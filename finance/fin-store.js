/* Meats R Us Finance — data layer. One Supabase sign-in for every Meats R Us app (storageKey mru-qa-auth).
   Reads: fin_load() snapshot, cached in IndexedDB for offline READING. Writes: fin_push(ops) — need internet (v1);
   every op carries a uuid op_id so a retried click never posts twice. */
(function (root) {
  "use strict";
  var CFG = root.FIN_CONFIG || {};
  var sb = root.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: CFG.storageKey || "mru-qa-auth" } });
  var DB = "mru-finance", listeners = [];
  function idb() {
    return new Promise(function (res, rej) {
      if (!root.indexedDB) return rej(new Error("no indexedDB"));
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("kv"); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  async function kvGet(k) { try { var d = await idb(); return await new Promise(function (res) { var q = d.transaction("kv").objectStore("kv").get(k); q.onsuccess = function () { res(q.result); }; q.onerror = function () { res(null); }; }); } catch (e) { return null; } }
  async function kvSet(k, v) { try { var d = await idb(); await new Promise(function (res) { var t = d.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = res; t.onerror = res; }); } catch (e) {} }
  async function kvClear() { try { var d = await idb(); await new Promise(function (res) { var t = d.transaction("kv", "readwrite"); t.objectStore("kv").clear(); t.oncomplete = res; t.onerror = res; }); } catch (e) {} }
  function chk(r) { if (r.error) throw new Error(r.error.message || String(r.error)); return r.data; }
  function uuid() { return (root.crypto && crypto.randomUUID) ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }); }
  var FIN = {
    sb: sb, S: null, state: { online: navigator.onLine, busy: false, error: "", fromCache: false },
    uuid: uuid,
    on: function (fn) { listeners.push(fn); },
    emit: function () { listeners.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); },
    loadCache: async function () { var c = await kvGet("snap"); if (c && c.me) { FIN.S = c; FIN.state.fromCache = true; } return c; },
    session: async function () { var r = await sb.auth.getSession(); return r.data && r.data.session; },
    refresh: async function () {
      if (!navigator.onLine) { FIN.state.online = false; FIN.emit(); return FIN.S; }
      FIN.state.busy = true; FIN.emit();
      try {
        var me = chk(await sb.rpc("fin_join"));
        var snap = null;
        if (me.can && me.can.view) snap = chk(await sb.rpc("fin_load"));
        FIN.S = Object.assign({}, snap || {}, { me: me, loadedAt: new Date().toISOString() });
        FIN.state.online = true; FIN.state.error = ""; FIN.state.fromCache = false;
        await kvSet("snap", FIN.S);
      } catch (e) {
        FIN.state.error = e.message; if (/fetch|network/i.test(e.message)) FIN.state.online = false;
      } finally { FIN.state.busy = false; FIN.emit(); }
      return FIN.S;
    },
    // one write = one op; resolves to the server's answer or throws with its message
    run: async function (kind, args, opId) {
      if (!navigator.onLine) throw new Error("You're offline — saving needs internet. Nothing was changed.");
      var r = chk(await sb.rpc("fin_push", { p_ops: [{ op_id: opId || uuid(), kind: kind, args: args || {} }] }));
      var x = r && r[0];
      if (!x || x.ok === false) throw new Error((x && x.error) || "Not accepted by the server.");
      return x;
    },
    rpc: async function (fn, args) { return chk(await sb.rpc(fn, args || {})); },
    signIn: async function (e, p) { return chk(await sb.auth.signInWithPassword({ email: e, password: p })); },
    signUp: async function (e, p, n, redirect) { return chk(await sb.auth.signUp({ email: e, password: p, options: { data: { full_name: n || "" }, emailRedirectTo: redirect } })); },
    reset: async function (e, redirect) { return chk(await sb.auth.resetPasswordForEmail(e, { redirectTo: redirect })); },
    setPassword: async function (p) { return chk(await sb.auth.updateUser({ password: p })); },
    signOut: async function () { await kvClear(); FIN.S = null; try { await sb.auth.signOut(); } catch (e) {} }
  };
  root.addEventListener("online", function () { FIN.state.online = true; FIN.refresh(); });
  root.addEventListener("offline", function () { FIN.state.online = false; FIN.emit(); });
  root.FIN = FIN;
})(window);
