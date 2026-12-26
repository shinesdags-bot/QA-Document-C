/* Meats R Us Inventory — Supabase adapter. Every write is an RPC the database checks again (role + stock rules);
   this file only decides what to ask for. Works in the browser (window.INV) and in node tests (module.exports). */
(function (root) {
  "use strict";
  function make(createClient, CFG, opts) {
    opts = opts || {};
    var sb = opts.client || createClient(CFG.url, CFG.anonKey, {
      auth: { persistSession: opts.persist !== false, autoRefreshToken: opts.persist !== false, detectSessionInUrl: opts.persist !== false,
              storageKey: CFG.storageKey || "mru-inv-auth" }
    });

    function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
    function chk(r) {
      if (r && r.error) {
        var m = r.error.message || "Request failed";
        if (/JWT|not authenticated|401/i.test(m)) throw err("sign_in", "Your session ended. Sign in again.");
        var e = new Error(m.replace(/^.*?:\s(?=Refused)/, "")); e.refusal = true; e.pg = r.error.code; throw e;
      }
      return r ? r.data : null;
    }
    function today() {
      try {
        var parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
        var g = {}; parts.forEach(function (x) { g[x.type] = x.value; });
        if (g.year && g.month && g.day) return g.year + "-" + g.month + "-" + g.day;
      } catch (e) { /* fall through */ }
      var d = new Date(); return d.toISOString().slice(0, 10);
    }
    async function all(table, cols, build) {
      var q = sb.from(table).select(cols || "*");
      if (build) q = build(q);
      return chk(await q.range(0, 9999));
    }
    async function rpc(name, args) { return chk(await sb.rpc(name, args || {})); }

    async function session() { var r = await sb.auth.getSession(); return r.data && r.data.session; }

    /* One round of reads, assembled for the screens. */
    async function load() {
      var s = await session();
      if (!s) throw err("sign_in", "Sign in first.");
      var me = await rpc("inv_join");
      if (!me.confirmed) return { access: "unconfirmed", me: me };
      if (me.status === "removed") return { access: "removed", me: me };
      if (!me.approved || me.effective === "none") return { access: "pending", me: me };
      var sync = await rpc("inv_sync");
      var t = sync.today || today();
      var res = await Promise.all([
        all("inv_categories", "*", function (q) { return q.order("sort"); }),
        all("inv_locations", "*", function (q) { return q.order("sort"); }),
        all("inv_products", "*", function (q) { return q.order("name"); }),
        all("inv_batches", "*"),
        all("inv_stock", "*", function (q) { return q.gt("qty", 0); }),
        all("inv_daily_stock", "*", function (q) { return q.eq("day", t); }),
        all("inv_settings", "*"),
        rpc("inv_alerts"),
        rpc("inv_overview", { p_days: 14 }),
        all("inv_activity", "*", function (q) { return q.order("id", { ascending: false }).limit(400); }),
        all("inv_stocktakes", "*", function (q) { return q.order("id", { ascending: false }).limit(100); }),
        all("inv_movements", "*", function (q) { return q.order("id", { ascending: false }).limit(600); }),
        all("inv_receipts", "*", function (q) { return q.order("id", { ascending: false }).limit(300); }),
        all("mfg_transfers", "*,mfg_runs(code,run_date,recipe_name,stage)", function (q) { return q.order("id", { ascending: false }).limit(400); })
      ]);
      var out = {
        access: "ok", me: me, role: me.effective, today: t, sync: sync,
        categories: res[0], locations: res[1], products: res[2], batches: res[3], stock: res[4], daily: res[5],
        settings: {}, alerts: res[7], overview: res[8], activity: res[9], stocktakes: res[10], movements: res[11], members: [],
        receipts: res[12], transfers: res[13]
      };
      res[6].forEach(function (r) { out.settings[r.key] = r.value; });
      if (me.effective === "admin") out.members = await all("inv_members", "*", function (q) { return q.order("requested_at", { ascending: false }); });
      return out;
    }

    async function daily(day) { return all("inv_daily_stock", "*", function (q) { return q.eq("day", day); }); }
    async function dailyRange(from, to) { return all("inv_daily_stock", "*", function (q) { return q.gte("day", from).lte("day", to); }); }
    async function stocktakeLines(id) { return all("inv_stocktake_lines", "*", function (q) { return q.eq("stocktake_id", id); }); }
    async function movementsFor(productId) {
      return all("inv_movements", "*", function (q) { return q.eq("product_id", productId).order("id", { ascending: false }).limit(200); });
    }

    var api = {
      sb: sb, today: today, load: load, daily: daily, dailyRange: dailyRange, stocktakeLines: stocktakeLines, movementsFor: movementsFor, rpc: rpc,
      session: session,
      signIn: async function (email, password) { return chk(await sb.auth.signInWithPassword({ email: email, password: password })); },
      signUp: async function (email, password, name, redirect) {
        return chk(await sb.auth.signUp({ email: email, password: password, options: { data: { full_name: name || "" }, emailRedirectTo: redirect } }));
      },
      reset: async function (email, redirect) { return chk(await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect })); },
      setPassword: async function (pw) { return chk(await sb.auth.updateUser({ password: pw })); },
      signOut: async function () { await sb.auth.signOut(); },
      onAuth: function (fn) { return sb.auth.onAuthStateChange(fn); },
      // movements
      stockIn: function (a) { return rpc("inv_stock_in", { p_product: a.product, p_location: a.location, p_qty: a.qty, p_lot: a.lot || "", p_supplier: a.supplier || "",
        p_production: a.production || null, p_expiry: a.expiry || null, p_note: a.note || "" }); },
      stockOut: function (a) { return rpc("inv_stock_out", { p_product: a.product, p_location: a.location, p_qty: a.qty, p_type: a.type, p_batch: a.batch || null, p_note: a.note || "" }); },
      transfer: function (a) { return rpc("inv_transfer", { p_product: a.product, p_from: a.from, p_to: a.to, p_qty: a.qty, p_batch: a.batch || null, p_note: a.note || "" }); },
      adjust: function (a) { return rpc("inv_adjust", { p_product: a.product, p_location: a.location, p_delta: a.delta, p_reason: a.reason, p_batch: a.batch || null }); },
      // QA receipt gate + production transfers
      cancelReceipt: function (id, reason) { return rpc("inv_receipt_cancel", { p_id: id, p_reason: reason || "" }); },
      receiveTransfer: function (a) { return rpc("inv_receive_transfer", { p_id: a.id, p_qty: a.qty, p_location: a.location, p_expiry: a.expiry || null, p_reason: a.reason || "" }); },
      // master data
      addProduct: function (cat, name, reorder) { return rpc("inv_add_product", { p_category: cat, p_name: name, p_reorder: reorder || 0 }); },
      updateProduct: function (id, f) { return rpc("inv_update_product", { p_id: id, p_name: f.name == null ? null : f.name, p_reorder: f.reorder == null ? null : f.reorder, p_active: f.active == null ? null : f.active }); },
      addCategory: function (name, color) { return rpc("inv_add_category", { p_name: name, p_color: color }); },
      saveLocation: function (id, name, active) { return rpc("inv_save_location", { p_id: id || null, p_name: name, p_active: active !== false }); },
      setSetting: function (k, v) { return rpc("inv_set_setting", { p_key: k, p_value: v }); },
      verifyOpening: function (pid) { return rpc("inv_verify_opening", { p_product: pid }); },
      // stock-take
      stCreate: function (loc, cat, note) { return rpc("inv_stocktake_create", { p_location: loc, p_category: cat || null, p_note: note || "" }); },
      stCount: function (id, lines) { return rpc("inv_stocktake_count", { p_id: id, p_lines: lines }); },
      stSubmit: function (id) { return rpc("inv_stocktake_submit", { p_id: id }); },
      stDecide: function (id, approve, note) { return rpc("inv_stocktake_decide", { p_id: id, p_approve: !!approve, p_note: note || "" }); },
      // users
      setMember: function (uid, role) { return rpc("inv_admin_set", { p_user: uid, p_role: role }); },
      addMember: function (email, role) { return rpc("inv_admin_add", { p_email: email, p_role: role }); },
      removeMember: function (uid) { return rpc("inv_admin_remove", { p_user: uid }); }
    };
    return api;
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { make: make };
  else root.INV = make(root.supabase.createClient, root.INV_CONFIG || {});
})(typeof window !== "undefined" ? window : globalThis);
