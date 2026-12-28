/* Street Suya — offline store.
   - All reads come from IndexedDB (mirrored in memory for speed).
   - Every write goes to IndexedDB + an outbox op (client UUID op_id, client_ts) in ONE transaction.
   - sync(): push outbox in order to suya.push (idempotent by op_id), then pull changes since the last cursor per table.
   - Retry with exponential back-off while offline or failing. */
(function (root) {
  "use strict";
  var TABLES = ["branches", "members", "categories", "menu_items", "ingredients", "reorder_levels", "recipe_lines", "suppliers",
    "stock_moves", "shifts", "sales", "expenses", "purchase_orders", "transfers", "stocktakes", "qa_checks", "qa_ncrs", "activity",
    "customers", "cards", "card_txns", "complaints", "alerts", "menu_availability", "menu_changes", "settings",
    "expense_templates", "expense_changes",   // v1.4
    "daily_summaries"];                         // v1.5 (RLS: CEO, Admin, Accountant; others pull nothing)
  var DB_NAME = "street-suya", DB_VER = 6;

  function make(opts) {
    opts = opts || {};
    var CFG = opts.config || root.SUYA_CONFIG;
    var idb = opts.indexedDB || root.indexedDB;
    var sb = opts.client || root.supabase.createClient(CFG.url, CFG.anonKey, {
      db: { schema: "suya" },
      auth: { storageKey: CFG.storageKey, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    var db = null, mem = {}, meta = {}, outbox = [], issues = [], listeners = [], seq = 0;
    var st = { online: root.navigator ? root.navigator.onLine !== false : true, syncing: false, lastSync: null, lastError: null, backoff: 0, signedIn: false };
    var timer = null;
    TABLES.forEach(function (t) { mem[t] = new Map(); });

    function req(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
    function txDone(tx) { return new Promise(function (res, rej) { tx.oncomplete = function () { res(); }; tx.onerror = tx.onabort = function () { rej(tx.error || new Error("IndexedDB transaction failed")); }; }); }

    async function open() {
      db = await new Promise(function (res, rej) {
        var r = idb.open(DB_NAME, DB_VER);
        r.onupgradeneeded = function () {
          var d = r.result;
          TABLES.forEach(function (t) { if (!d.objectStoreNames.contains(t)) d.createObjectStore(t, { keyPath: "id" }); });
          if (!d.objectStoreNames.contains("outbox")) d.createObjectStore("outbox", { keyPath: "op_id" });
          if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta", { keyPath: "key" });
          if (!d.objectStoreNames.contains("issues")) d.createObjectStore("issues", { keyPath: "op_id" });
        };
        r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
      });
      var names = TABLES.concat(["outbox", "meta", "issues"]);
      var tx = db.transaction(names, "readonly");
      var all = await Promise.all(names.map(function (n) { return req(tx.objectStore(n).getAll()); }));
      TABLES.forEach(function (t, i) { all[i].forEach(function (row) { mem[t].set(row.id, row); }); });
      outbox = all[TABLES.length].sort(function (a, b) { return a.seq - b.seq; });
      all[TABLES.length + 1].forEach(function (m) { meta[m.key] = m.value; });
      issues = all[TABLES.length + 2];
      seq = outbox.length ? outbox[outbox.length - 1].seq : 0;
      if (!meta.device) await setMeta("device", { id: uuid(), short: Math.random().toString(36).slice(2, 4).toUpperCase(), seq: 0 });
      emit();
    }
    function uuid() { return root.SS ? root.SS.uuid() : (root.crypto.randomUUID()); }

    async function setMeta(key, value) {
      meta[key] = value;
      var tx = db.transaction(["meta"], "readwrite"); tx.objectStore("meta").put({ key: key, value: value }); await txDone(tx);
    }
    function getMeta(key) { return meta[key]; }

    /* ---------- reads (memory mirror of IndexedDB) ---------- */
    function all(t, fn) { var out = []; mem[t].forEach(function (r) { if (!r.deleted && (!fn || fn(r))) out.push(r); }); return out; }
    function get(t, id) { return mem[t].get(id) || null; }

    /* ---------- writes: local first, queued for the server ---------- */
    // changes: [{table, row}] ; actor = members.id of the PIN-unlocked staff
    async function write(changes, actor) {
      if (!Array.isArray(changes)) changes = [changes];
      var now = new Date().toISOString();
      var tx = db.transaction(TABLES.concat(["outbox"]), "readwrite");
      var ops = [];
      changes.forEach(function (c) {
        var prev = mem[c.table].get(c.row.id);
        var row = Object.assign({}, prev || {}, c.row, { client_ts: now, actor: actor || null });
        if (!row.created_at) row.created_at = now;
        // members ops carry only the changed fields (the server applies them field by field); other tables send the whole row (last write wins)
        var opRow = c.table === "members" ? Object.assign({ id: row.id }, c.row, { client_ts: now }) : Object.assign({}, row);
        delete opRow.updated_at; delete opRow.created_at;
        if (c.table === "members") delete opRow.actor;
        tx.objectStore(c.table).put(row);
        mem[c.table].set(row.id, row);
        var op = { op_id: uuid(), seq: ++seq, table: c.table, row: opRow, actor: actor || null, at: now, tries: 0 };
        tx.objectStore("outbox").put(op); ops.push(op);
      });
      await txDone(tx);
      outbox = outbox.concat(ops);
      emit();
      soon(300);
      return changes.map(function (c) { return mem[c.table].get(c.row.id); });
    }

    /* ---------- session ---------- */
    async function session() {
      try { var r = await sb.auth.getSession(); return r.data && r.data.session; } catch (e) { return null; }
    }
    async function join() {
      var r = await sb.rpc("join");
      if (r.error) throw new Error(r.error.message);
      return r.data;
    }

    /* ---------- sync ---------- */
    function soon(ms) { clearTimeout(timer); timer = setTimeout(function () { sync().catch(function () {}); }, ms == null ? 500 : ms); }
    var running = null;
    async function sync() {
      if (running) return running;
      running = (async function () {
        st.online = root.navigator ? root.navigator.onLine !== false : true;
        if (!st.online) { emit(); return { ok: false, offline: true }; }
        var s = await session();
        st.signedIn = !!s;
        if (!s || !(meta.profile && meta.profile.member && meta.profile.member.status === "active")) { emit(); return { ok: false, reason: "no-session" }; }
        st.syncing = true; emit();
        try {
          await pushAll();
          await dueBills();
          await pullAll();
          st.lastSync = new Date().toISOString(); st.lastError = null; st.backoff = 0;
          await setMeta("lastSync", st.lastSync);
          return { ok: true };
        } catch (e) {
          st.lastError = e.message || String(e);
          st.backoff = Math.min(60000, st.backoff ? st.backoff * 2 : 2000);
          soon(st.backoff);
          return { ok: false, error: st.lastError };
        } finally { st.syncing = false; emit(); }
      })();
      try { return await running; } finally { running = null; if (outbox.length && st.online && !st.lastError) soon(250); /* changes made while this round ran */ }
    }
    /* v1.4: recurring bills that came due become pending expenses on the server (also done by a 00:05 cron). Cheap and idempotent; at most every 10 min per device. */
    var lastDue = 0;
    async function dueBills() {
      if (Date.now() - lastDue < 600000) return;
      lastDue = Date.now();
      try { await sb.rpc("expense_generate"); } catch (e) { /* the cron does it anyway */ }
      // v1.5 self-heal: if the 00:10 nightly close was missed, any device that syncs builds the missing closing summaries / low-stock draft
      try { await sb.rpc("close_heal"); } catch (e) { /* the cron does it anyway */ }
    }
    var refetch = [];
    async function pushAll() {
      while (outbox.length) {
        var batch = outbox.slice(0, 80);
        var r = await sb.rpc("push", { ops: batch.map(function (o) { return { op_id: o.op_id, table: o.table, row: o.row, actor: o.actor }; }) });
        if (r.error) throw new Error(r.error.message);
        var res = {}; (r.data || []).forEach(function (x) { res[x.op_id] = x; });
        var tx = db.transaction(["outbox", "issues"], "readwrite");
        var done = [];
        batch.forEach(function (o) {
          var x = res[o.op_id];
          if (!x) return;                                     // not answered: keep for next round
          tx.objectStore("outbox").delete(o.op_id); done.push(o.op_id);
          if (x.ok && x.result === "ignored") refetch.push([o.table, o.row.id]);   // the server keeps no such row (e.g. an alert it did not create): match it
          if (!x.ok) { refetch.push([o.table, o.row.id]); var iss = { op_id: o.op_id, table: o.table, row_id: o.row.id, reason: x.reason, at: new Date().toISOString(), row: o.row }; tx.objectStore("issues").put(iss); issues.push(iss); }
        });
        await txDone(tx);
        outbox = outbox.filter(function (o) { return done.indexOf(o.op_id) < 0; });
        emit();
        if (!done.length) throw new Error("Server did not accept the batch");
      }
      // a refused change: put the server's version back on this device (or drop the local-only row)
      while (refetch.length) {
        var rf = refetch.shift();
        if (outbox.some(function (o) { return o.table === rf[0] && o.row.id === rf[1]; })) continue;
        var g = await sb.from(rf[0]).select("*").eq("id", rf[1]).maybeSingle();
        if (g.error) continue;
        var tx2 = db.transaction([rf[0]], "readwrite");
        if (g.data) { tx2.objectStore(rf[0]).put(g.data); mem[rf[0]].set(rf[1], g.data); }
        else { tx2.objectStore(rf[0]).delete(rf[1]); mem[rf[0]].delete(rf[1]); }
        await txDone(tx2);
      }
    }
    async function pullAll() {
      var pending = {}; outbox.forEach(function (o) { pending[o.table + ":" + o.row.id] = 1; });
      var cursors = Object.assign({}, meta.cursors || {});
      async function pullTable(t) {
        for (var guard = 0; guard < 50; guard++) {
          var since = cursors[t] ? new Date(new Date(cursors[t]).getTime() - 120000).toISOString() : "1970-01-01T00:00:00Z";
          var qy = sb.from(t).select("*").gt("updated_at", since).order("updated_at", { ascending: true });
          var r = await qy.order(t === "settings" ? "key" : "id").range(0, 999);
          if (r.error) throw new Error(t + ": " + r.error.message);
          var rows = r.data || [];
          if (rows.length) {
            var tx = db.transaction([t], "readwrite"), os = tx.objectStore(t);
            rows.forEach(function (row) {
              if (t === "settings") row.id = row.key;
              if (pending[t + ":" + row.id]) return;            // a local change not yet pushed wins for now
              os.put(row); mem[t].set(row.id, row);
            });
            await txDone(tx);
            var last = rows[rows.length - 1].updated_at;
            if (cursors[t] && last <= cursors[t] && rows.length === 1000) break;
            cursors[t] = last;
          }
          if (rows.length < 1000) break;
        }
      }
      for (var i = 0; i < TABLES.length; i += 6) await Promise.all(TABLES.slice(i, i + 6).map(pullTable));   // 6 tables at a time
      await setMeta("cursors", cursors);
      emit();
    }
    async function clearIssue(opId) {
      var tx = db.transaction(["issues"], "readwrite"); tx.objectStore("issues").delete(opId); await txDone(tx);
      issues = issues.filter(function (i) { return i.op_id !== opId; }); emit();
    }
    /* wipe local data (sign-out of a device). Refuses while changes wait to sync unless forced. */
    async function wipe(force) {
      if (outbox.length && !force) throw new Error(outbox.length + " changes are still waiting to sync.");
      var names = TABLES.concat(["outbox", "issues"]);
      var tx = db.transaction(names, "readwrite"); names.forEach(function (n) { tx.objectStore(n).clear(); }); await txDone(tx);
      TABLES.forEach(function (t) { mem[t].clear(); }); outbox = []; issues = [];
      await setMeta("cursors", {}); await setMeta("profile", null);
      emit();
    }

    function status() { return Object.assign({}, st, { pending: outbox.length, issues: issues.length }); }
    function on(fn) { listeners.push(fn); }
    var emitT = null;
    function emit() { clearTimeout(emitT); emitT = setTimeout(function () { listeners.forEach(function (f) { try { f(status()); } catch (e) { console.error(e); } }); }, 30); }

    if (root.addEventListener) {
      root.addEventListener("online", function () { st.online = true; st.backoff = 0; emit(); soon(200); });
      root.addEventListener("offline", function () { st.online = false; emit(); });
      setInterval(function () { if (!st.syncing) sync().catch(function () {}); }, 45000);
    }

    return { TABLES: TABLES, sb: sb, open: open, all: all, get: get, write: write, sync: sync, soon: soon, session: session, join: join,
      setMeta: setMeta, getMeta: getMeta, status: status, on: on, outbox: function () { return outbox.slice(); },
      issues: function () { return issues.slice(); }, clearIssue: clearIssue, wipe: wipe };
  }
  root.SuyaStore = { make: make, TABLES: TABLES };
})(typeof globalThis !== "undefined" ? globalThis : this);
