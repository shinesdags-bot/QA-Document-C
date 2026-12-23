/* QA Document Control — Supabase backend adapter.
   Gives the dashboard the same load()/run() interface it had on Hark, backed by Supabase tables.
   Every read and write is checked again in the database by Row Level Security; this file only
   decides what to ask for. */
(function () {
  "use strict";
  var CFG = window.QA_CONFIG || {};
  var sb = window.supabase.createClient(CFG.url, CFG.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "mru-qa-auth" }
  });
  var BUCKET = "qa-files";
  var MAX_FILE = 25 * 1048576, MAX_TOTAL = 1024 * 1048576;
  var TYPES = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
    gif: "image/gif", webp: "image/webp", bmp: "image/bmp", heic: "image/heic", heif: "image/heif", tif: "image/tiff", tiff: "image/tiff" };
  var ROLE_RANK = { viewer: 1, editor: 2, admin: 3 };

  var last = null;   // what the server held at the last load or save, for diffing
  var me = null;

  function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
  function chk(r) {
    if (r && r.error) {
      var m = r.error.message || "Request failed";
      if (/JWT|not authenticated|401/i.test(m)) throw err("sign_in", m);
      var e = new Error(m); e.refusal = true; e.pg = r.error.code; throw e;
    }
    return r ? r.data : null;
  }
  function refused(e) { return { outcome: "refused", refusal: (e && e.message) || "Not allowed." }; }
  function extOf(n) { var m = /\.([A-Za-z0-9]{1,8})$/.exec(n || ""); return m ? m[1].toLowerCase() : ""; }
  function label(p) { return p.full_name ? p.full_name + " (" + p.email + ")" : p.email; }
  /* The plant's calendar day (Nigeria): the database uses the same day for archive and retention rules. */
  function today() {
    try {
      var parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
      var g = {}; parts.forEach(function (x) { g[x.type] = x.value; });
      if (g.year && g.month && g.day) return g.year + "-" + g.month + "-" + g.day;
    } catch (e) { /* fall back to the device day */ }
    var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function isArchivedRow(expiry) { return !!expiry && today() > expiry; }

  async function session() { var r = await sb.auth.getSession(); return r.data && r.data.session; }

  /* v8: a document's notes are not selectable from the table (PIN-locked records keep them private);
     they come from doc_private(), which only returns notes the caller may see. */
  var DOC_COLS = "id,code,name,cat,freq,owner,due,status,pct,prio,updated,sort,updated_at,updated_by,batch_code,expiry_date,sale_date,retain_until";
  async function fetchAll(table, order, asc, limit, cols) {
    var pageSize = 1000, rows = [], start = 0;
    while (true) {
      var q = sb.from(table).select(cols || "*");
      if (order) q = q.order(order, { ascending: asc !== false });
      if (limit) q = q.limit(Math.min(limit - rows.length, pageSize));
      else q = q.range(start, start + pageSize - 1);
      var page = chk(await q) || [];
      rows = rows.concat(page);
      if (limit || page.length < pageSize) return rows;
      start += pageSize;
    }
  }

  /* ---------- load: one round of reads, assembled into the dashboard record ---------- */
  async function load() {
    var s = await session();
    if (!s) throw err("sign_in", "Sign in first.");
    var p = chk(await sb.from("profiles").select("*").eq("id", s.user.id).maybeSingle());
    if (!p) return { access: "pending", name: "", email: s.user.email, requested: true };
    if (!ROLE_RANK[p.role]) return { access: p.role === "removed" ? "removed" : "pending", name: p.full_name, email: p.email, requested: true };
    me = { id: p.id, name: p.full_name, email: p.email, role: p.role, owner: !!p.is_owner, label: label(p) };

    var res = await Promise.all([
      fetchAll("categories", "sort"), fetchAll("documents", "sort", true, 0, DOC_COLS), fetchAll("document_history", "created_at"),
      fetchAll("files", "uploaded_at", false), fetchAll("activity_log", "id", false, 300), fetchAll("settings"),
      fetchAll("audit_folder"), fetchAll("audit_sessions", "t", false), sb.rpc("doc_private")
    ]);
    var priv = chk(res[8]) || {};
    var lockedIds = {}; (priv.locked || []).forEach(function (id) { lockedIds[id] = true; });
    var privNotes = priv.notes || {}, unlocked = priv.unlocked || {};
    var cats = res[0], docs = res[1], hist = res[2], files = res[3], acts = res[4], settings = res[5], audit = res[6][0], sessions = res[7];
    var set = {}; settings.forEach(function (r) { set[r.key] = r.value; });
    function refs(docId, cycle) {
      return files.filter(function (f) { return f.doc_id === docId && (f.cycle || "") === (cycle || ""); })
        .map(function (f) { return { id: f.id, name: f.name, size: Number(f.size) || 0, type: f.type }; });
    }
    var state = {
      version: 2, inspection: set.inspection || "", seq: Number(set.seq) || docs.length,
      cats: cats.map(function (c) { return { code: c.code, name: c.name, short: c.short, color: c.color, icon: c.icon }; }),
      docs: docs.map(function (d) {
        return { id: d.id, code: d.code, name: d.name, cat: d.cat, freq: d.freq, owner: d.owner, due: d.due, status: d.status, pct: d.pct,
          prio: d.prio, notes: privNotes[d.id] || "", updated: d.updated, files: refs(d.id, ""),
          locked: !!lockedIds[d.id], unlockedUntil: unlocked[d.id] || "",
          batch: d.batch_code || "", expiry: d.expiry_date || "", sale: d.sale_date || "", retain: d.retain_until || "",
          history: hist.filter(function (h) { return h.doc_id === d.id; }).map(function (h) { return { cycle: h.cycle, done: h.done, by: h.by, files: refs(d.id, h.cycle) }; }) };
      }),
      log: acts.map(function (l) { return { t: Number(l.t), msg: l.msg, by: l.by }; }),
      audit: audit ? { name: audit.name, auditor: audit.auditor, date: audit.date, items: audit.items || [] } : { name: "Audit day", items: [] },
      sessions: sessions.map(function (x) { return { t: Number(x.t), name: x.name, auditor: x.auditor, date: x.date, items: x.items || [], by: x.created_by }; })
    };
    var retention = null;
    try { var rs = await sb.rpc("retention_status"); if (!rs.error) retention = rs.data; } catch (e) { /* shown as unknown */ }
    var used = Number(priv.used) >= 0 ? Number(priv.used) : files.reduce(function (a, f) { return a + (Number(f.size) || 0); }, 0);
    var out = {
      access: "ok", anonymous: false, me: me, state: state, retention: retention, today: today(),
      files: files.map(function (f) { return { id: f.id, name: f.name, size: Number(f.size) || 0, type: f.type, docId: f.doc_id, docCode: f.doc_code, cycle: f.cycle, by: f.uploaded_by, at: f.uploaded_at }; }),
      storage: { used: used, maxFile: MAX_FILE, maxTotal: MAX_TOTAL, chunkBytes: MAX_FILE, types: Object.keys(TYPES) }
    };
    remember(state, files);
    if (me.role === "admin") Object.assign(out, await adminData());
    return out;
  }

  async function adminData() {
    var r = await Promise.all([fetchAll("profiles", "created_at", false), fetchAll("invites", "added_at", false), fetchAll("access_log", "t", false, 300)]);
    var profiles = r[0], invites = r[1], log = r[2];
    var owner = profiles.filter(function (p) { return p.is_owner; })[0] || null;
    return {
      owner: owner ? { email: owner.email, name: owner.full_name } : null,
      users: profiles.filter(function (p) { return ROLE_RANK[p.role] && !p.is_owner; }).map(function (p) {
        return { id: p.id, email: p.email, role: p.role, name: p.full_name, linked: true, addedBy: p.approved_by, added: p.approved_at || p.created_at };
      }).concat(invites.map(function (i) { return { id: null, email: i.email, role: i.role, name: "", linked: false, addedBy: i.added_by, added: i.added_at }; })),
      requests: profiles.filter(function (p) { return p.role === "pending"; }).map(function (p) { return { ref: p.id, name: p.full_name, email: p.email, requested: p.created_at }; }),
      accessLog: log.map(function (l) { return { t: l.t, who: l.who, role: l.role, kind: l.kind, detail: l.detail }; })
    };
  }

  /* ---------- diffing: rows as the server stores them ---------- */
  function rowsOf(state) {
    var R = { cats: {}, docs: {}, hist: {}, links: {}, logs: {}, sessions: {}, audit: null, settings: {} };
    (state.cats || []).forEach(function (c, i) { R.cats[c.code] = { code: c.code, name: c.name, short: c.short || c.name, color: c.color, icon: c.icon || "folder", sort: i }; });
    (state.docs || []).forEach(function (d, i) {
      R.docs[d.id] = { id: d.id, code: d.code || "", name: d.name, cat: d.cat || "", freq: d.freq || "One-off", owner: d.owner || "", due: d.due || "",
        status: d.status || "Not started", pct: Math.max(0, Math.min(100, Math.round(+d.pct || 0))), prio: d.prio || "Normal", notes: d.notes || "", updated: d.updated || "", sort: i,
        batch_code: String(d.batch || "").slice(0, 80), expiry_date: isDate(d.expiry) ? d.expiry : null, sale_date: isDate(d.sale) ? d.sale : null };
      (d.files || []).forEach(function (f) { if (f && f.id) R.links[f.id] = { doc_id: d.id, doc_code: d.code || "", cycle: "" }; });
      (d.history || []).forEach(function (h) {
        var id = d.id + "|" + h.cycle + "|" + h.done;
        R.hist[id] = { id: id, doc_id: d.id, cycle: h.cycle, done: h.done };
        (h.files || []).forEach(function (f) { if (f && f.id) R.links[f.id] = { doc_id: d.id, doc_code: d.code || "", cycle: h.cycle || "" }; });
      });
    });
    (state.log || []).forEach(function (l) { R.logs[l.t + "|" + l.msg] = { t: Math.round(+l.t) || Date.now(), msg: String(l.msg).slice(0, 1000) }; });
    (state.sessions || []).forEach(function (s) {
      var t = Math.round(+s.t) || 0; if (!t) return;
      R.sessions[String(t)] = { id: String(t), t: t, name: s.name || "Audit day", auditor: s.auditor || "", date: s.date || "", items: s.items || [] };
    });
    var a = state.audit || {};
    R.audit = { id: 1, name: a.name || "Audit day", auditor: a.auditor || "", date: a.date || "", items: a.items || [] };
    R.settings = { inspection: state.inspection || "", seq: Number(state.seq) || 0 };
    return R;
  }
  function remember(state, files) {
    last = rowsOf(state);
    last.fileLinks = {};
    (files || []).forEach(function (f) { last.fileLinks[f.id] = { doc_id: f.doc_id, doc_code: f.doc_code, cycle: f.cycle || "" }; });
  }
  function isDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || ""); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function changed(now, before) { return Object.keys(now).filter(function (k) { return !before[k] || !same(now[k], before[k]); }).map(function (k) { return now[k]; }); }
  function gone(now, before) { return Object.keys(before).filter(function (k) { return !now[k]; }); }

  async function saveState(input) {
    if (!me || !ROLE_RANK[me.role] || me.role === "viewer") throw Object.assign(new Error("Your role (viewer) cannot edit documents."), { refusal: true });
    var R = rowsOf(input.state || {}), L = last;
    var removedDocs = gone(R.docs, L.docs);
    /* Retention lock: the database decides (and logs blocked attempts) before anything is written. */
    for (var r0 = 0; r0 < removedDocs.length; r0++) {
      var why = chk(await sb.rpc("doc_delete_check", { p_doc: removedDocs[r0] }));
      if (why) throw Object.assign(new Error(why), { refusal: true, resync: true });
    }
    if (removedDocs.length && me.role !== "admin") throw Object.assign(new Error("Only an Admin can delete documents or restore a backup that removes them."), { refusal: true, resync: true });
    /* Archived records are read-only: never send them (the database refuses them anyway). */
    function live(id) { return !(L.docs[id] && isArchivedRow(L.docs[id].expiry_date)); }

    var setRows = [];
    if (R.settings.inspection !== L.settings.inspection) setRows.push({ key: "inspection", value: R.settings.inspection });
    if (R.settings.seq !== L.settings.seq) setRows.push({ key: "seq", value: R.settings.seq });
    if (setRows.length) chk(await sb.from("settings").upsert(setRows));

    var c = changed(R.cats, L.cats);
    if (c.length) chk(await sb.from("categories").upsert(c));
    var d = changed(R.docs, L.docs).filter(function (x) { return live(x.id); });
    if (d.length) chk(await sb.rpc("upsert_documents", { p_rows: d }));   // v8: notes are not selectable, so no table upsert
    var h = changed(R.hist, L.hist).filter(function (x) { return live(x.doc_id); });
    if (h.length) chk(await sb.from("document_history").upsert(h, { ignoreDuplicates: true }));

    // Files follow their document and cycle (roll-over moves them into the completed cycle).
    var relink = Object.keys(R.links).filter(function (id) { return L.fileLinks[id] && !same(R.links[id], L.fileLinks[id]) && live(R.links[id].doc_id) && live(L.fileLinks[id].doc_id); });
    for (var i = 0; i < relink.length; i++) chk(await sb.from("files").update(R.links[relink[i]]).eq("id", relink[i]));

    var newLogs = Object.keys(R.logs).filter(function (k) { return !L.logs[k]; }).map(function (k) { return R.logs[k]; })
      .sort(function (a, b) { return a.t - b.t; });
    if (newLogs.length) chk(await sb.from("activity_log").insert(newLogs));
    if (!same(R.audit, L.audit)) chk(await sb.from("audit_folder").upsert(R.audit));
    var ns = Object.keys(R.sessions).filter(function (k) { return !L.sessions[k]; }).map(function (k) { return R.sessions[k]; });
    if (ns.length) chk(await sb.from("audit_sessions").upsert(ns, { ignoreDuplicates: true }));

    if (me.role === "admin") {
      var gh = gone(R.hist, L.hist).filter(function (id) { return removedDocs.indexOf(L.hist[id].doc_id) < 0; });
      if (gh.length) chk(await sb.from("document_history").delete().in("id", gh));
      if (removedDocs.length) {
        var fl = chk(await sb.from("files").select("id").in("doc_id", removedDocs));
        for (var j = 0; j < fl.length; j++) await fileFn(fl[j].id, "delete");
        chk(await sb.from("documents").delete().in("id", removedDocs));
      }
      var gc = gone(R.cats, L.cats);
      if (gc.length) chk(await sb.from("categories").delete().in("code", gc));
    }
    var fileLinks = L.fileLinks;
    relink.forEach(function (id) { fileLinks[id] = R.links[id]; });
    /* Archived rows stay as the server has them, so they are never re-sent. */
    Object.keys(L.docs).forEach(function (id) { if (!live(id) && R.docs[id]) R.docs[id] = L.docs[id]; });
    last = R; last.fileLinks = fileLinks;
    return { outcome: "saved" };
  }

  /* ---------- files ---------- */
  async function fileFn(id, kind, pin) {
    var body = { file: id, kind: kind }; if (pin) body.pin = String(pin);
    var r = await sb.functions.invoke("file-url", { body: body });
    if (r.error) {
      var msg = r.error.message, pinReq = false, out = false;
      try { var b = await r.error.context.json(); if (b && b.error) { msg = b.error; pinReq = !!b.pin_required; out = !!b.locked_out; } } catch (e) { /* keep message */ }
      throw Object.assign(new Error(msg), { refusal: true, pinRequired: pinReq, lockedOut: out });
    }
    return r.data;
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  }
  function safeName(n) { return String(n || "file").replace(/[\u0000-\u001f\u007f/\\#?%*:|"<>]/g, "_").replace(/^\.+/, "").trim().slice(0, 150) || "file"; }

  /* Uploads straight into the private bucket; the database records and logs it. */
  async function upload(file, docId, cycle, onProgress) {
    var name = safeName(file.name), ext = extOf(name), type = TYPES[ext];
    if (!type) throw new Error("Only PDF, Word (.docx), Excel (.xlsx) and image files can be uploaded.");
    if (file.size > MAX_FILE) throw new Error("Files can be up to 25 MB each.");
    var id = uuid(), path = "docs/" + docId + "/" + (cycle || "current") + "/" + id + "/" + name;
    if (onProgress) onProgress(0.1);
    var r = await sb.storage.from(BUCKET).upload(path, file, { contentType: type, upsert: false });
    if (r.error) throw new Error(/row-level security|403|Unauthorized/i.test(r.error.message) ? "Your role cannot upload files." : r.error.message);
    if (onProgress) onProgress(1);
    var f = null;
    for (var i = 0; i < 5 && !f; i++) {
      f = chk(await sb.from("files").select("*").eq("id", id).maybeSingle());
      if (!f) await new Promise(function (res) { setTimeout(res, 400); });
    }
    if (!f) throw new Error("The upload didn't finish – try again.");
    if (last) last.fileLinks[f.id] = { doc_id: f.doc_id, doc_code: f.doc_code, cycle: f.cycle || "" };
    return { id: f.id, name: f.name, size: Number(f.size) || file.size, type: f.type || type, docId: f.doc_id, docCode: f.doc_code, cycle: f.cycle, by: f.uploaded_by, at: f.uploaded_at };
  }
  async function fetchFile(id, kind, pin) {
    var d = await fileFn(id, kind === "download" ? "download" : "view", pin);
    var res = await fetch(d.url);
    if (!res.ok) throw new Error("The file didn't arrive – try again.");
    return await res.blob();
  }
  async function fileDeleteCheck(id) { return chk(await sb.rpc("file_delete_check", { p_file: id })); }
  async function deleteFile(id) {
    var why = await fileDeleteCheck(id);
    if (why) throw Object.assign(new Error(why), { refusal: true });
    await fileFn(id, "delete"); if (last) delete last.fileLinks[id];
  }
  /* Admin backup: the database returns records + file list and logs the export; files come through file-url. */
  async function backupManifest() { return chk(await sb.rpc("backup_manifest")); }
  async function fileUrl(id) { return await fileFn(id, "download"); }

  /* ---------- v8: per-document PIN ---------- */
  /* After a successful unlock the record's notes and files are known: keep the save baseline in step,
     so the next save neither re-sends them nor treats the files as moved. */
  function noteUnlock(docId, res) {
    if (!last || !res || !res.ok) return;
    if (last.docs[docId]) last.docs[docId].notes = res.notes || "";
    (res.files || []).forEach(function (f) { last.fileLinks[f.id] = { doc_id: f.docId, doc_code: f.docCode, cycle: f.cycle || "" }; });
  }
  async function unlock(docId, pin) {
    var res = chk(await sb.rpc("unlock_document", { p_doc: docId, p_pin: String(pin || "") }));
    noteUnlock(docId, res);
    return res;
  }
  async function setPin(docId, pin) { return chk(await sb.rpc("set_document_pin", { p_doc: docId, p_pin: pin ? String(pin) : null })); }

  /* ---------- the Hark-style action interface the dashboard calls ---------- */
  async function run(action, input) {
    input = input || {};
    try {
      switch (action) {
        case "check_in":
          if (me) chk(await sb.rpc("log_access", { p_kind: "open", p_detail: "Signed in to the QA Document Control" }));
          return { outcome: "saved" };
        case "log_access":
          chk(await sb.rpc("log_access", { p_kind: input.kind === "download" ? "view" : input.kind || "view", p_detail: String(input.file || "") + (input.doc ? " · " + input.doc : "") }));
          return { outcome: "saved" };
        case "save_state": return await saveState(input);
        case "check_delete": return { outcome: "saved", reason: chk(await sb.rpc("doc_delete_check", { p_doc: input.id })) || "" };
        case "check_file_delete": return { outcome: "saved", reason: (await fileDeleteCheck(input.id)) || "" };
        case "retention_status": return { outcome: "saved", retention: chk(await sb.rpc("retention_status")) };
        case "log_retention": chk(await sb.rpc("log_retention_event", { p_kind: input.kind, p_detail: String(input.detail || "").slice(0, 500) })); return { outcome: "saved" };
        case "unlock": return { outcome: "saved", unlock: await unlock(input.id, input.pin) };
        case "set_pin": return { outcome: "saved", pin: await setPin(input.id, input.pin) };
        case "unarchive": chk(await sb.rpc("admin_unarchive", { p_doc: input.id, p_expiry: input.expiry })); break;
        case "set_user": chk(await sb.rpc("admin_set_user", { p_email: input.email, p_role: input.role })); break;
        case "remove_user": chk(await sb.rpc("admin_remove", { p_user: input.id || null, p_email: input.email || "" })); break;
        case "approve_request": chk(await sb.rpc("admin_approve", { p_user: input.ref, p_role: input.role })); break;
        case "deny_request": chk(await sb.rpc("admin_deny", { p_user: input.ref })); break;
        default: return { outcome: "refused", refusal: "Unknown action " + action };
      }
      return { outcome: "saved", data: await load() };
    } catch (e) {
      if (e && e.code === "sign_in") throw e;
      if (e && e.refusal) { var rf = refused(e); if (e.resync) rf.resync = true; return rf; }
      if (e && /fetch|network/i.test(e.message || "")) throw err("network", e.message);
      return refused(e);
    }
  }

  window.QA = { sb: sb, load: load, run: run, upload: upload, fetchFile: fetchFile, deleteFile: deleteFile, backupManifest: backupManifest, fileUrl: fileUrl, unlock: unlock, setPin: setPin,
    today: today, isArchived: isArchivedRow, me: function () { return me; } };
  window.Hark = Object.assign(window.Hark || {}, {
    app: {
      load: function () { return load().then(function (d) { return { outcome: "saved", data: d }; }); },
      run: run
    }
  });
})();
