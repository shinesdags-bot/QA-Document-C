/* Meats R Us Purchases — data layer: Supabase adapter + device cache (IndexedDB) + offline outbox.
   Every write is an operation {op_id, kind, args} sent to public.pur_push, which re-checks every rule and is idempotent per op_id:
   an operation made offline waits in the outbox and is sent exactly once in effect, however many times it is re-sent. */
(function (root) {
  "use strict";
  var CFG = root.PUR_CONFIG || {};
  var sb = root.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: CFG.storageKey || "mru-qa-auth" } });

  // ---------------- IndexedDB key/value ----------------
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      var r = indexedDB.open("mru-purchases", 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("kv"); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  async function kget(k) { var d = await db(); return new Promise(function (res, rej) { var q = d.transaction("kv").objectStore("kv").get(k); q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; }); }
  async function kset(k, v) { var d = await db(); return new Promise(function (res, rej) { var t = d.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = function () { res(); }; t.onerror = function () { rej(t.error); }; }); }
  async function kdel(k) { var d = await db(); return new Promise(function (res) { var t = d.transaction("kv", "readwrite"); t.objectStore("kv").delete(k); t.oncomplete = function () { res(); }; }); }

  function uuid() { return (root.crypto && crypto.randomUUID) ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, function (c) { return (c ^ (Math.random() * 16) >> c / 4).toString(16); }); }
  function chk(r) { if (r && r.error) { var e = new Error(r.error.message || "Request failed"); e.code = r.error.code; throw e; } return r ? r.data : null; }
  async function all(table, cols, build) { var q = sb.from(table).select(cols || "*"); if (build) q = build(q); return chk(await q.range(0, 9999)); }
  async function rpc(n, a) { return chk(await sb.rpc(n, a || {})); }

  // ---------------- pure rules (mirror the SQL view pur_board) ----------------
  var STAGES = [["draft", "Draft"], ["awaiting_approval", "Awaiting approval"], ["approved", "Approved"], ["sent", "Sent"], ["awaiting_qa", "Awaiting QA"], ["received", "Received"], ["billed_paid", "Billed / Paid"], ["rejected", "Rejected"]];
  function stageOf(o, agg) {
    agg = agg || {};
    switch (o.status) {
      case "draft": return "draft";
      case "submitted": return "awaiting_approval";
      case "approved": return "approved";
      case "rejected": case "cancelled": return "rejected";
      case "sent": return "sent";
      case "receiving": return (agg.awaiting > 0 || agg.pendingReceive) ? "awaiting_qa" : "received";
      case "received": return "received";
      case "billed": case "paid": return "billed_paid";
    }
    return "draft";
  }
  function lineAgg(lines, lstat) {
    var by = {}; (lstat || []).forEach(function (s) { by[s.line_id] = s; });
    var a = { ordered: 0, received: 0, passed: 0, rejected: 0, awaiting: 0, total: 0, passedValue: 0, shortLines: 0 };
    lines.forEach(function (l) {
      var s = by[l.id] || {}; var q = Number(l.qty), p = Number(s.passed || 0);
      a.ordered += q; a.received += Number(s.received || 0); a.passed += p; a.rejected += Number(s.rejected || 0); a.awaiting += Number(s.awaiting || 0);
      a.total += Math.round(q * Number(l.unit_price) * 100) / 100; a.passedValue += Math.round(p * Number(l.unit_price) * 100) / 100;
      if (p < q) a.shortLines++;
    });
    return a;
  }
  var ROLE_LABEL = { admin: "Admin", ceo: "CEO", accountant: "Accountant", buyer: "Buyer", production_manager: "Production Manager", store: "Inventory (store)", qa: "QA", viewer: "Viewer" };

  // ---------------- snapshot (everything the screens read) ----------------
  var S = null;           // current data
  var outbox = [];        // queued operations
  var issues = [];        // refused operations (shown to the user)
  var listeners = [];
  var state = { online: navigator.onLine, syncing: false, lastSync: null, error: null };
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); }

  async function loadCache() {
    S = (await kget("snapshot")) || null; outbox = (await kget("outbox")) || []; issues = (await kget("issues")) || [];
    state.lastSync = (await kget("lastSync")) || null;
    return S;
  }
  async function persist() { await kset("snapshot", S); await kset("outbox", outbox); await kset("issues", issues); }

  async function session() { try { var r = await sb.auth.getSession(); return r.data && r.data.session; } catch (e) { return null; } }

  async function loadServer() {
    var me = await rpc("pur_join");
    if (!me.confirmed || me.status === "removed" || !me.can.view) { S = { me: me }; await kset("snapshot", S); return S; }
    try { await rpc("pur_check_alerts"); } catch (e) { /* not fatal */ }
    var res = await Promise.all([
      rpc("pur_catalog"),
      all("pur_orders", "*", function (q) { return q.order("created_at", { ascending: false }); }),
      all("pur_order_lines", "*", function (q) { return q.order("line_no"); }),
      all("pur_vendors", "*", function (q) { return q.order("name"); }),
      all("pur_vendor_scorecard", "*"),
      all("pur_vendor_prices", "*"),
      all("pur_approvals", "*", function (q) { return q.order("id"); }),
      all("pur_bills", "*"),
      all("pur_receipts", "*", function (q) { return q.order("receipt_id"); }),
      all("pur_line_status", "*"),
      all("pur_alerts", "*", function (q) { return q.order("created_at", { ascending: false }).limit(400); }),
      all("pur_log", "*", function (q) { return q.order("id", { ascending: false }).limit(3000); }),
      rpc("pur_access_matrix"),
      me.can.roles ? all("pur_members", "*", function (q) { return q.order("requested_at", { ascending: false }); }) : Promise.resolve([]),
      me.can.roles ? rpc("pur_members_effective") : Promise.resolve({})
    ]);
    S = { me: me, catalog: res[0], orders: res[1], lines: res[2], vendors: res[3], scorecard: res[4], prices: res[5], approvals: res[6], bills: res[7],
          receipts: res[8], lstat: res[9], alerts: res[10], log: res[11], matrix: res[12], members: res[13], effective: res[14], loadedAt: new Date().toISOString() };
    // re-apply operations still waiting in the outbox (so the screen shows them until they sync)
    outbox.forEach(function (op) { applyLocal(op); });
    state.lastSync = S.loadedAt; await kset("lastSync", state.lastSync);
    await persist();
    return S;
  }

  // ---------------- local (optimistic) effects of an operation ----------------
  function applyLocal(op) {
    if (!S || !S.orders) return;
    var a = op.args || {}, me = S.me || {}, now = op.at || new Date().toISOString();
    var o = a.id ? S.orders.find(function (x) { return x.id === a.id; }) : null;
    var pend = function (x) { x._pending = true; x.updated_at = now; };
    switch (op.kind) {
      case "save_draft":
        if (!o) { o = { id: a.id, number: null, po_number: null, status: "draft", created_uid: me.user_id, created_by: me.name, created_at: now, revision: 1 }; S.orders.unshift(o); }
        o.vendor_id = a.vendor_id || null; o.needed_by = a.needed_by || null; o.notes = a.notes || ""; o.suggested = !!a.suggested; pend(o);
        S.lines = S.lines.filter(function (l) { return l.po_id !== a.id; }).concat((a.lines || []).map(function (l, i) {
          var p = productById(l.product_id) || {}; return { id: l.id, po_id: a.id, line_no: i + 1, product_id: l.product_id, product_name: p.name || "", unit: p.unit || "kg", qty: l.qty, unit_price: l.unit_price, note: l.note || "", suggested: !!l.suggested };
        }));
        break;
      case "submit": if (o) { o.status = "submitted"; o.submitted_uid = me.user_id; o.submitted_by = me.name; o.submitted_at = now; pend(o); } break;
      case "approve": case "reject":
        if (o) { o.status = op.kind === "approve" ? "approved" : "rejected"; o.decision = o.status; o.decided_uid = me.user_id; o.decided_by = me.name; o.decided_office = a.office; o.decided_at = a.client_ts || now; o.reject_reason = a.reason || ""; pend(o); }
        break;
      case "reopen": if (o) { o.status = "draft"; o.revision = (o.revision || 1) + 1; o.decision = null; o.decided_by = ""; o.decided_office = null; o.decided_at = null; pend(o); } break;
      case "cancel": if (o) { o.status = "cancelled"; o.cancel_reason = a.reason; o.cancelled_by = me.name; o.cancelled_at = now; pend(o); } break;
      case "send": if (o) { o.status = "sent"; o.sent_at = now; o.sent_by = me.name; o.sent_via = a.via; pend(o); } break;
      case "ack": if (o) { o.acknowledged_at = now; o.acknowledged_by = me.name; o.ack_note = a.note || ""; pend(o); } break;
      case "receive": if (o) { o.status = "receiving"; o._pendingReceive = true; pend(o); } break;
      case "close": if (o) { o.status = "received"; o.closed_at = now; o.closed_by = me.name; o.close_note = a.note || ""; pend(o); } break;
      case "bill": if (o) { o.status = "billed"; pend(o); S.bills = S.bills.filter(function (b) { return b.po_id !== o.id; }).concat([{ po_id: o.id, invoice_ref: a.invoice_ref, invoice_date: a.invoice_date, amount: a.amount, note: a.note || "", entered_by: me.name, entered_at: now, _pending: true }]); } break;
      case "pay": if (o) { o.status = "paid"; pend(o); var b = S.bills.find(function (x) { return x.po_id === o.id; }); if (b) { b.paid_at = now; b.paid_on = a.paid_on; b.pay_method = a.method; b.pay_ref = a.ref || ""; b.paid_by = me.name; b.paid_amount = a.amount || b.amount; } } break;
      case "vendor_save":
        var v = S.vendors.find(function (x) { return x.id === a.id; });
        if (!v) { v = { id: a.id, active: true, own_farm: false }; S.vendors.push(v); }
        Object.keys(a).forEach(function (k) { if (k !== "id") v[k] = a[k]; }); v._pending = true; break;
      case "mark_read": S.alerts.forEach(function (al) { if (al.user_id === me.user_id && !al.read_at && (a.all || (a.ids || []).indexOf(al.id) >= 0)) al.read_at = now; }); break;
      case "set_roles": var m = (S.members || []).find(function (x) { return x.user_id === a.user_id; }); if (m) { m.roles = a.roles; m.status = a.status || "active"; m._pending = true; } break;
    }
  }
  function productById(id) { return S && S.catalog ? S.catalog.products.find(function (p) { return p.id === Number(id); }) : null; }

  // ---------------- queue + sync ----------------
  async function queue(kind, args, label) {
    var op = { op_id: uuid(), kind: kind, args: args, at: new Date().toISOString(), label: label || kind };
    outbox.push(op); applyLocal(op); await persist(); emit();
    var inbox = function () { return outbox.some(function (o) { return o.op_id === op.op_id; }); };
    await sync({ again: true });
    if (inbox() && state.online && !state.error) await sync({ again: true });
    return { op: op, result: opResults[op.op_id] || null, queued: inbox() };
  }
  var syncing = null;
  async function sync(opts) {
    if (syncing) { await syncing; if (!(opts && opts.again)) return { results: lastResults }; while (syncing) await syncing; }
    syncing = (async function () {
      state.syncing = true; emit();
      var results = [];
      try {
        if (!navigator.onLine) throw Object.assign(new Error("offline"), { offline: true });
        var s = await session(); if (!s) throw Object.assign(new Error("Sign in again to sync."), { signin: true });
        while (outbox.length) {
          var batch = outbox.slice(0, 50).map(function (o) { return { op_id: o.op_id, kind: o.kind, args: o.args }; });
          var r = await rpc("pur_push", { p_ops: batch });
          r.forEach(function (x) {
            var op = outbox.find(function (o) { return o.op_id === x.op_id; });
            if (x.ok === false && op) issues.unshift({ op_id: op.op_id, label: op.label, kind: op.kind, error: x.error, at: new Date().toISOString() });
            results.push(x); opResults[x.op_id] = x;
          });
          var done = r.map(function (x) { return x.op_id; });
          outbox = outbox.filter(function (o) { return done.indexOf(o.op_id) < 0; });
          await kset("outbox", outbox); await kset("issues", issues.slice(0, 50));
        }
        await loadServer();
        state.online = true; state.error = null;
      } catch (e) {
        if (e.offline || /Failed to fetch|NetworkError|network/i.test(e.message)) { state.online = false; state.error = null; }
        else state.error = e.message;
      } finally { state.syncing = false; lastResults = results; emit(); }
      return { results: results };
    })();
    var out = await syncing; syncing = null; return out;
  }
  var lastResults = [], opResults = {};
  root.addEventListener("online", function () { state.online = true; sync(); });
  root.addEventListener("offline", function () { state.online = false; emit(); });
  setInterval(function () { if (navigator.onLine && (outbox.length || Date.now() - new Date(state.lastSync || 0) > 120000)) sync(); }, 45000);

  root.PUR = {
    sb: sb, uuid: uuid, rpc: rpc, session: session, kget: kget, kset: kset,
    get S() { return S; }, get outbox() { return outbox; }, get issues() { return issues; }, state: state,
    on: function (f) { listeners.push(f); },
    loadCache: loadCache, loadServer: loadServer, sync: sync, queue: queue, applyLocal: applyLocal,
    clearIssue: async function (id) { issues = issues.filter(function (i) { return i.op_id !== id; }); await kset("issues", issues); emit(); },
    stageOf: stageOf, lineAgg: lineAgg, STAGES: STAGES, ROLE_LABEL: ROLE_LABEL, productById: productById,
    signIn: async function (e, p) { return chk(await sb.auth.signInWithPassword({ email: e, password: p })); },
    signUp: async function (e, p, n, redirect) { return chk(await sb.auth.signUp({ email: e, password: p, options: { data: { full_name: n || "" }, emailRedirectTo: redirect } })); },
    reset: async function (e, redirect) { return chk(await sb.auth.resetPasswordForEmail(e, { redirectTo: redirect })); },
    setPassword: async function (p) { return chk(await sb.auth.updateUser({ password: p })); },
    signOut: async function () { await sb.auth.signOut(); S = null; outbox = []; issues = []; await kdel("snapshot"); await kdel("outbox"); await kdel("issues"); await kdel("lastSync"); },
    onAuth: function (fn) { return sb.auth.onAuthStateChange(fn); }
  };
})(window);
