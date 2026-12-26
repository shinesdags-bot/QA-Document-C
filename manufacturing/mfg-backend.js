/* Meats R Us Manufacturing — Supabase adapter. Every write is an RPC the database checks again (role + stock rules);
   this file only decides what to ask for. Works in the browser (window.MFG) and in node tests (module.exports). */
(function (root) {
  "use strict";
  function make(createClient, CFG, opts) {
    opts = opts || {};
    var sb = opts.client || createClient(CFG.url, CFG.anonKey, {
      auth: { persistSession: opts.persist !== false, autoRefreshToken: opts.persist !== false, detectSessionInUrl: opts.persist !== false,
              storageKey: CFG.storageKey || "mru-qa-auth" }
    });
    function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
    function chk(r) {
      if (r && r.error) {
        var m = r.error.message || "Request failed";
        if (/JWT|not authenticated|401/i.test(m)) throw err("sign_in", "Your session ended. Sign in again.");
        var e = new Error(m); e.refusal = true; e.pg = r.error.code; throw e;
      }
      return r ? r.data : null;
    }
    function today() {
      try {
        var parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
        var g = {}; parts.forEach(function (x) { g[x.type] = x.value; });
        if (g.year && g.month && g.day) return g.year + "-" + g.month + "-" + g.day;
      } catch (e) { /* fall through */ }
      return new Date().toISOString().slice(0, 10);
    }
    async function all(table, cols, build) {
      var q = sb.from(table).select(cols || "*");
      if (build) q = build(q);
      return chk(await q.range(0, 9999));
    }
    async function rpc(name, args) { return chk(await sb.rpc(name, args || {})); }
    async function session() { var r = await sb.auth.getSession(); return r.data && r.data.session; }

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
        all("inv_batches", "id,product_id,lot_no,expiry_date,received_at,supplier,production_date,mfg_run_id"),
        all("inv_stock", "*", function (q) { return q.gt("qty", 0); }),
        all("mfg_recipes", "*", function (q) { return q.order("sort").order("name"); }),
        all("mfg_recipe_lines", "*", function (q) { return q.order("sort"); }),
        all("mfg_runs", "*", function (q) { return q.order("id", { ascending: false }).limit(2000); }),
        all("mfg_transfers", "*", function (q) { return q.order("id", { ascending: false }).limit(3000); }),
        all("inv_settings", "*"),
        all("inv_activity", "*", function (q) { return q.in("kind", ["production", "production_in", "recipe", "blocked", "seed", "setting"]).order("id", { ascending: false }).limit(500); })
      ]);
      var minId = res[7].length ? res[7][res[7].length - 1].id : 0;
      var lines = res[7].length ? await Promise.all([
        all("mfg_run_inputs", "*", function (q) { return q.gte("run_id", minId).order("id"); }),
        all("mfg_run_outputs", "*", function (q) { return q.gte("run_id", minId).order("sort"); })
      ]) : [[], []];
      var out = { access: "ok", me: me, role: me.effective, today: t, categories: res[0], locations: res[1], products: res[2], batches: res[3], stock: res[4],
        recipes: res[5], recipeLines: res[6], runs: res[7], transfers: res[8], settings: {}, activity: res[10], inputs: lines[0], outputs: lines[1] };
      res[9].forEach(function (r) { out.settings[r.key] = r.value; });
      return out;
    }

    var api = {
      sb: sb, today: today, load: load, rpc: rpc, session: session,
      signIn: async function (email, password) { return chk(await sb.auth.signInWithPassword({ email: email, password: password })); },
      signUp: async function (email, password, name, redirect) {
        return chk(await sb.auth.signUp({ email: email, password: password, options: { data: { full_name: name || "" }, emailRedirectTo: redirect } }));
      },
      reset: async function (email, redirect) { return chk(await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect })); },
      setPassword: async function (pw) { return chk(await sb.auth.updateUser({ password: pw })); },
      signOut: async function () { await sb.auth.signOut(); },
      onAuth: function (fn) { return sb.auth.onAuthStateChange(fn); },
      // recipes
      saveRecipe: function (a) { return rpc("mfg_recipe_save", { p_id: a.id || null, p_name: a.name, p_stage: a.stage, p_expected: a.expected == null || a.expected === "" ? null : +a.expected,
        p_notes: a.notes || "", p_needs_review: !!a.needsReview, p_active: a.active !== false, p_lines: a.lines || [] }); },
      // runs
      saveRun: function (a) { return rpc("mfg_run_save", { p_id: a.id || null, p_recipe: a.recipe || null, p_note: a.note || "", p_inputs: (a.inputs || []).map(function (i) {
        return { product_id: +i.product, location_id: +i.location, batch_id: i.batch ? +i.batch : null, qty: +i.qty }; }) }); },
      startRun: function (id) { return rpc("mfg_run_start", { p_id: id }); },
      addInput: function (id, i) { return rpc("mfg_run_add_input", { p_id: id, p_product: +i.product, p_location: +i.location, p_batch: i.batch ? +i.batch : null, p_qty: +i.qty }); },
      completeRun: function (id, outputs, waste, note, send) { return rpc("mfg_run_complete", { p_id: id, p_outputs: (outputs || []).map(function (o) {
        return { product_id: +o.product, qty: +o.qty, byproduct: !!o.byproduct, note: o.note || "" }; }), p_waste: +waste || 0, p_note: note || "", p_send: !!send }); },
      sendRun: function (id) { return rpc("mfg_run_send", { p_id: id }); },
      cancelRun: function (id, reason) { return rpc("mfg_run_cancel", { p_id: id, p_reason: reason || "" }); },
      setTolerance: function (v) { return rpc("mfg_set_setting", { p_key: "mfg_low_yield_tolerance", p_value: +v }); }
    };
    return api;
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { make: make };
  else root.MFG = make(root.supabase.createClient, root.MFG_CONFIG || {});
})(typeof window !== "undefined" ? window : globalThis);
