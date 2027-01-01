/* Meats 'R' Us CEO Overview v1.0.0: its own sign-in, then one read-only dashboard fed by public.ceo_overview(). */
(function () {
  "use strict";
  var CFG = window.CEO_CONFIG;
  var sb = window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: CFG.storageKey } });
  var app = document.getElementById("app");
  var TZ = "Africa/Lagos";
  var period = localStorage.getItem("ceo-period") || "today";
  var timer = null, me = null, last = null, loading = false;
  var COL = { utako: "#2D8CFF", garki: "#8FB8FF" };
  var LINKS = { suya: "../street-suya/", inv: "../inventory/", mfg: "../manufacturing/", pur: "../purchases/", fin: "../finance/", claims: "../finance/#/claims", qa: "../qa-receipts/" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function naira(v, dp) { v = num(v); return (v < 0 ? "−" : "") + "₦" + Math.abs(v).toLocaleString("en-NG", { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 }); }
  function nairaShort(v) { v = num(v); var a = Math.abs(v); if (a >= 1e9) return "₦" + (v / 1e9).toFixed(1) + "B"; if (a >= 1e6) return "₦" + (v / 1e6).toFixed(1) + "M"; if (a >= 1e3) return "₦" + Math.round(v / 1e3) + "k"; return naira(v); }
  function kg(v) { return num(v).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kg"; }
  function int(v) { return num(v).toLocaleString("en-NG"); }
  function $(s) { return app.querySelector(s); }
  function lagosParts(d) { var p = {}; new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d || new Date()).forEach(function (x) { p[x.type] = x.value; }); return p; }
  function lagosToday() { var p = lagosParts(); return p.year + "-" + p.month + "-" + p.day; }
  function addDays(iso, n) { var d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function range(p) {
    var t = lagosToday();
    if (p === "week") { var wd = new Date(t + "T12:00:00Z").getUTCDay(); return [addDays(t, -((wd + 6) % 7)), t]; }
    if (p === "month") return [t.slice(0, 8) + "01", t];
    return [t, t];
  }
  function fmtDay(iso, opt) { return new Date(iso + "T12:00:00Z").toLocaleDateString("en-NG", Object.assign({ timeZone: "UTC" }, opt || { weekday: "long", day: "numeric", month: "long", year: "numeric" })); }
  function nowTime() { return new Date().toLocaleTimeString("en-NG", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }); }
  function here() { return location.origin + location.pathname; }

  /* ---------- sign-in ---------- */
  function gate(mode, m) {
    stop();
    var msg = m ? '<div class="msg ' + (m.kind || "err") + '">' + esc(m.text) + "</div>" : "";
    var body;
    if (mode === "forgot") body = "<h2>Reset password</h2>" + msg + '<form id="gf" class="stack"><label class="f">Email<input class="in" id="gE" type="email" autocomplete="username" required></label><button class="btn btn--primary btn--block" type="submit">Send reset link</button></form><div class="glinks"><a data-mode="signin">Back to sign in</a></div>';
    else if (mode === "setpw") body = "<h2>Choose a new password</h2>" + msg + '<form id="gf" class="stack"><label class="f">New password<input class="in" id="gP" type="password" autocomplete="new-password" minlength="8" required></label><button class="btn btn--primary btn--block" type="submit">Save password</button></form>';
    else body = "<h2>Sign in</h2><p>Same account as QA, Inventory, Purchases and Finance.</p>" + msg + '<form id="gf" class="stack" data-form="signin"><label class="f">Email<input class="in" id="gE" type="email" autocomplete="username" required></label><label class="f">Password<input class="in" id="gP" type="password" autocomplete="current-password" required></label><button class="btn btn--primary btn--block" type="submit">Sign in</button></form><div class="glinks"><a data-mode="forgot">Forgot password?</a><a href="../apps/">All apps</a></div>';
    app.innerHTML = '<div class="gate"><div class="gcard"><div class="ghead"><img src="logo.png" alt="Meats \'R\' Us"><h1>CEO Overview</h1><p>Every part of the business, in one view.</p></div><div class="gbody">' + body + "</div></div></div>";
    app.querySelectorAll("[data-mode]").forEach(function (a) { a.onclick = function () { gate(a.getAttribute("data-mode")); }; });
    var f = $("#gf"); var first = f.querySelector("input"); if (first) first.focus();
    f.onsubmit = async function (e) {
      e.preventDefault(); var btn = f.querySelector("button"); btn.disabled = true; btn.textContent = "Please wait…";
      try {
        if (mode === "forgot") { var r1 = await sb.auth.resetPasswordForEmail($("#gE").value.trim(), { redirectTo: here() }); if (r1.error) throw r1.error; gate("signin", { kind: "ok", text: "If that email has an account, a reset link is on its way." }); }
        else if (mode === "setpw") { var r2 = await sb.auth.updateUser({ password: $("#gP").value }); if (r2.error) throw r2.error; history.replaceState(null, "", here()); start(); }
        else { var r3 = await sb.auth.signInWithPassword({ email: $("#gE").value.trim(), password: $("#gP").value }); if (r3.error) throw r3.error; start(); }
      } catch (err) { gate(mode, { text: (err && err.message) || "Something went wrong. Please try again." }); }
    };
  }

  async function signOut() { stop(); await sb.auth.signOut(); gate("signin", { kind: "ok", text: "You are signed out." }); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }

  async function start() {
    var s = (await sb.auth.getSession()).data.session;
    if (!s) return gate("signin");
    var r = await sb.rpc("ceo_me");
    if (r.error) return gate("signin", { text: r.error.message });
    me = r.data || {};
    if (!me.allowed) return notAllowed(s.user.email);
    shell(); load(); stop(); timer = setInterval(load, 60000);
  }

  function notAllowed(email) {
    app.innerHTML = '<div class="na"><img src="logo.png" alt=""><h2>Not authorised</h2><p>The CEO Overview is for the CEO and administrators only. You are signed in as <b>' + esc(email) + "</b>.</p><p>Ask an administrator to give you the CEO or Admin role in Street Suya, Inventory, Purchases or Finance.</p>" +
      '<p style="margin-top:22px;display:flex;gap:10px;justify-content:center"><a class="btn" href="../apps/">All apps</a><button class="btn btn--primary" id="so">Sign out</button></p></div>';
    $("#so").onclick = signOut;
  }

  /* ---------- dashboard ---------- */
  var ICON = {
    suya: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h2l2.4 12.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L21 7H6"/><circle cx="10" cy="20.5" r="1"/><circle cx="17" cy="20.5" r="1"/></svg>',
    inv: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg>',
    mfg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21V10l6 4V10l6 4V6l6 4v11z"/></svg>',
    pur: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h6"/></svg>',
    fin: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="13" rx="2"/><path d="M2 10h20M6 15h3"/></svg>'
  };
  var DOTS = '<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="2"/><circle cx="9" cy="3" r="2"/><circle cx="15" cy="3" r="2"/><circle cx="3" cy="9" r="2"/><circle cx="9" cy="9" r="2"/><circle cx="15" cy="9" r="2"/><circle cx="3" cy="15" r="2"/><circle cx="9" cy="15" r="2"/><circle cx="15" cy="15" r="2"/></svg>';

  function shell() {
    var ini = String(me.name || "?").split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
    var h = new Date().toLocaleString("en-NG", { timeZone: TZ, hour: "numeric", hour12: false });
    var hello = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
    app.innerHTML = '<div class="wrap">' +
      '<header class="top"><a class="brand" href="./"><img src="logo.png" alt="Meats \'R\' Us"><div><b>CEO Overview</b><span>Meats \'R\' Us</span></div></a><div class="sp"></div>' +
      '<span class="live" id="live"><i class="dot"></i><span id="liveTxt">Live</span></span>' +
      '<a class="allapps" href="../apps/" title="All Meats \'R\' Us apps" aria-label="All apps">' + DOTS + "</a>" +
      '<span class="who"><span class="av">' + esc(ini) + '</span><span><b>' + esc(me.name || "") + "</b><small>" + esc(me.role || "") + "</small></span></span>" +
      '<button class="btn" id="so">Sign out</button></header>' +
      '<section class="hero"><div><div class="date" id="dateLine"></div><h1>' + hello + ", " + esc(String(me.name || "").split(" ")[0]) + '</h1><p id="periodLine"></p></div>' +
      '<div class="seg" id="seg"><button data-p="today">Today</button><button data-p="week">This week</button><button data-p="month">This month</button></div></section>' +
      '<div id="err"></div><div id="dash"><div class="empty"><b>Loading the business…</b></div></div>' +
      '<footer class="foot"><span>CEO Overview v' + esc(CFG.version) + ' · read-only · figures in Lagos time</span><span id="stamp"></span></footer></div>';
    $("#so").onclick = signOut;
    app.querySelectorAll("#seg button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.p === period);
      b.onclick = function () { period = b.dataset.p; localStorage.setItem("ceo-period", period); app.querySelectorAll("#seg button").forEach(function (x) { x.classList.toggle("on", x === b); }); load(); };
    });
  }

  async function load() {
    if (loading) return; loading = true;
    var rg = range(period);
    try {
      var r = await sb.rpc("ceo_overview", { p_from: rg[0], p_to: rg[1] });
      if (r.error) {
        if (/not authori/i.test(r.error.message)) { stop(); var s = (await sb.auth.getSession()).data.session; return notAllowed(s ? s.user.email : ""); }
        if (/jwt|auth/i.test(r.error.message) && !(await sb.auth.getSession()).data.session) return gate("signin", { text: "Your session ended. Please sign in again." });
        throw r.error;
      }
      last = r.data; $("#err").innerHTML = ""; render(last);
      $("#live").classList.remove("off"); $("#liveTxt").textContent = "Live · updated " + nowTime();
    } catch (e) {
      $("#live").classList.add("off"); $("#liveTxt").textContent = "Offline · retrying";
      $("#err").innerHTML = '<div class="msg err err-banner">Could not refresh: ' + esc((e && e.message) || "network error") + (last ? ". Showing the last figures." : "") + "</div>";
    } finally { loading = false; }
  }

  function row(l, v, cls) { return "<div><span>" + l + "</span><b" + (cls ? ' class="' + cls + '"' : "") + ">" + v + "</b></div>"; }
  function kcard(key, c, label, big, sub, rows) {
    return '<a class="card kcard" style="--c:' + c + '" href="' + LINKS[key] + '"><span class="go">Open ↗</span><div class="lab"><span class="ic">' + ICON[key] + "</span>" + label + '</div><div class="big">' + big + '</div><div class="sub">' + sub + '</div><div class="rows">' + rows + "</div></a>";
  }
  function alertBox(n, label, sub, href, lvl) {
    n = num(n); var cls = n > 0 ? (lvl === "bad" ? "al bad" : "al hot") : "al";
    return '<a class="' + cls + '" href="' + href + '"><i>' + int(n) + "</i><span>" + label + "<small>" + sub + "</small></span></a>";
  }

  function render(d) {
    var S = d.sales || {}, I = d.inventory || {}, P = d.production || {}, U = d.purchases || {}, F = d.finance || {};
    var plabel = period === "today" ? "Today" : period === "week" ? "This week" : "This month";
    $("#dateLine").textContent = fmtDay(d.today);
    $("#periodLine").textContent = plabel + (d.from === d.to ? " · " + fmtDay(d.from, { day: "numeric", month: "short" }) : " · " + fmtDay(d.from, { day: "numeric", month: "short" }) + " – " + fmtDay(d.to, { day: "numeric", month: "short", year: "numeric" }));
    $("#stamp").textContent = "Refreshes every 60 s · last " + nowTime() + " WAT";
    var pending = num(U.awaiting_approval) + num(F.claims_pending) + num(S.expenses_pending) + num(F.journals_pending) + num(F.invoices_awaiting_approval);
    var low = (F.money || []).filter(function (m) { return num(m.low) > 0 && num(m.balance) < num(m.low); }).length;

    var alerts = '<div class="alerts">' +
      alertBox(I.low_stock, "Low stock", "below reorder level", LINKS.inv, "warn") +
      alertBox(I.expiring_soon, "Expiring soon", "within " + int(I.expiry_days) + " days", LINKS.inv, "warn") +
      alertBox(I.expired, "Expired in stock", "remove or write off", LINKS.inv, "bad") +
      alertBox(I.awaiting_qa, "Awaiting QA", kg(I.awaiting_qa_kg) + " at the gate", LINKS.qa, "warn") +
      alertBox(pending, "Pending approvals", "POs, claims, expenses", num(U.awaiting_approval) ? LINKS.pur : LINKS.claims, "warn") +
      alertBox(num(P.transfers_pending) + low, "Transfers / low cash", "to receive · under limit", num(P.transfers_pending) ? LINKS.mfg : LINKS.fin, "warn") + "</div>";

    var net = num(F.income) - num(F.expense);
    var kpis = '<div class="grid g5">' +
      kcard("suya", "#2D8CFF", "Street Suya", naira(S.revenue), num(S.orders) ? int(S.orders) + " orders · avg " + naira(S.avg_ticket) : "No sales yet " + (period === "today" ? "today" : "this period"),
        row("Branch expenses", naira(S.expenses)) + row("Discounts", naira(S.discounts)) + row("Open shifts", int(S.open_shifts))) +
      kcard("inv", "#1E6FE0", "Inventory", kg(I.kg_on_hand), num(I.products_in_stock) ? int(I.products_in_stock) + " products in stock" : "Nothing on hand yet",
        row("Est. value", num(I.est_value) ? naira(I.est_value) : "—") + row("In / out", kg(I.moved_in).replace(" kg", "") + " / " + kg(I.moved_out)) + row("Awaiting QA", int(I.awaiting_qa))) +
      kcard("mfg", "#5AA2FF", "Production", int(P.runs) + " run" + (num(P.runs) === 1 ? "" : "s"), num(P.kg_in) ? kg(P.kg_in) + " in → " + kg(P.kg_out) + " out" : "No runs completed " + (period === "today" ? "today" : "yet"),
        row("Avg yield", P.avg_yield == null ? "—" : num(P.avg_yield).toFixed(1) + "%") + row("Low-yield runs", int(P.low_yield), num(P.low_yield) ? "neg" : "") + row("Transfers to receive", int(P.transfers_pending))) +
      kcard("pur", "#3B7BE8", "Purchases", naira(U.approved_value), "approved " + plabel.toLowerCase(),
        row("Awaiting approval", int(U.awaiting_approval) + (num(U.awaiting_approval_value) ? " · " + nairaShort(U.awaiting_approval_value) : "")) + row("Open POs", int(U.open_pos)) + row("Paid in period", naira(U.paid))) +
      kcard("fin", "#0A63D6", "Finance", naira(F.cash_total), "cash & bank now",
        row("Income", naira(F.income)) + row("Expenses", naira(F.expense)) + row("Net", naira(net), net > 0 ? "pos" : net < 0 ? "neg" : "")) +
      "</div>";

    var br = S.branches || [], tot = br.reduce(function (a, b) { return a + num(b.revenue); }, 0);
    var bhtml = '<div class="branches">' + br.map(function (b) {
      var share = tot ? Math.round(num(b.revenue) * 100 / tot) : 0;
      return '<div class="bx"><h4>' + esc(b.name) + "<small>" + (tot ? share + "% of sales" : "—") + '</small></h4><div class="rv">' + naira(b.revenue) + '</div><div class="mini"><div>Orders<b>' + int(b.orders) + "</b></div><div>Avg ticket<b>" + naira(b.avg_ticket) + "</b></div><div>Expenses<b>" + naira(b.expenses) + "</b></div></div></div>";
    }).join("") + "</div>" +
      '<div class="share">' + (tot ? br.map(function (b) { return '<i style="width:' + (num(b.revenue) * 100 / tot) + "%;background:" + (COL[b.id] || "#5C6887") + '"></i>'; }).join("") : "") + "</div>" +
      '<div class="legend">' + br.map(function (b) { return '<span><i style="background:' + (COL[b.id] || "#5C6887") + '"></i>' + esc(b.name) + "</span>"; }).join("") + "</div>" +
      '<div class="chart">' + chart(S, br, d) + "</div>";

    var items = S.top_items || [], maxI = items.reduce(function (a, b) { return Math.max(a, num(b.revenue)); }, 0);
    var ihtml = items.length ? '<div class="list">' + items.map(function (it, i) {
      return '<div class="li"><i>' + (i + 1) + "</i><span>" + esc(it.name) + ' <small style="color:var(--muted)">× ' + int(it.qty) + "</small></span><b>" + naira(it.revenue) + '</b><div class="bar"><u style="width:' + (maxI ? num(it.revenue) * 100 / maxI : 0) + '%"></u></div></div>';
    }).join("") + "</div>" : '<div class="empty"><b>No sales yet ' + (period === "today" ? "today" : "this period") + "</b>Best sellers will appear here as soon as the tills ring.</div>";

    var mhtml = '<div class="money">' + ((F.money || []).length ? F.money.map(function (m) {
      var lowc = num(m.low) > 0 && num(m.balance) < num(m.low);
      return '<div class="mrow"><span>' + esc(m.name) + "<small>" + esc(m.kind) + '</small></span><b class="' + (lowc || num(m.balance) < 0 ? "neg" : "") + '">' + naira(m.balance) + "</b></div>";
    }).join("") : '<div class="empty">No money accounts set up.</div>') + "</div>" +
      '<div class="pl"><div>Receivables<b>' + naira(F.receivables) + "</b></div><div>Bills due<b>" + naira(num(F.bills_due) + num(U.unpaid_bills)) + "</b></div><div>Claims pending<b>" + int(F.claims_pending) + (num(F.claims_pending_value) ? " · " + nairaShort(F.claims_pending_value) : "") + "</b></div></div>";

    var lows = I.low_stock_items || [];
    var lhtml = lows.length ? '<div class="list">' + lows.map(function (x) {
      return '<div class="li"><i style="background:var(--warn);color:#1A1204">!</i><span>' + esc(x.name) + "</span><b>" + num(x.qty).toFixed(2) + " / " + num(x.reorder).toFixed(2) + " " + esc(x.unit || "") + "</b></div>";
    }).join("") + "</div>" : '<div class="empty"><b>All stock above reorder levels</b>Nothing needs reordering right now.</div>';

    $("#dash").innerHTML = alerts + kpis +
      '<div class="grid g2" style="margin-top:16px"><div class="card"><h3>Branches · Utako vs Garki<a href="' + LINKS.suya + '">Open Street Suya ↗</a></h3>' + bhtml + "</div>" +
      '<div class="card"><h3>Top sellers · ' + plabel.toLowerCase() + '<a href="' + LINKS.suya + '">Menu ↗</a></h3>' + ihtml + "</div></div>" +
      '<div class="grid g3" style="margin-top:16px"><div class="card"><h3>Cash & bank<a href="' + LINKS.fin + '">Finance ↗</a></h3>' + mhtml + "</div>" +
      '<div class="card"><h3>Stock to reorder<a href="' + LINKS.inv + '">Inventory ↗</a></h3>' + lhtml + "</div>" +
      '<div class="card"><h3>Waiting on someone</h3><div class="money">' +
        wrow("Purchase orders to approve", U.awaiting_approval, LINKS.pur) + wrow("Expense claims to approve", F.claims_pending, LINKS.claims) +
        wrow("Claims to reimburse", F.claims_to_reimburse, LINKS.claims) + wrow("Branch expenses to approve", S.expenses_pending, LINKS.suya) +
        wrow("Journals to approve", F.journals_pending, LINKS.fin) + wrow("Receipts awaiting QA", I.awaiting_qa, LINKS.qa) +
        wrow("Production transfers to receive", P.transfers_pending, LINKS.mfg) + wrow("Runs in progress", P.runs_active, LINKS.mfg) +
      "</div></div></div>";
  }
  function wrow(l, n, href) { n = num(n); return '<a class="mrow" style="text-decoration:none" href="' + href + '"><span>' + l + '</span><b style="color:' + (n ? "var(--warn)" : "var(--faint)") + '">' + int(n) + "</b></a>"; }

  function chart(S, br, d) {
    var keys = [], byKey = {};
    if (S.series_kind === "hour") { for (var h = 6; h <= 23; h++) keys.push(("0" + h).slice(-2)); }
    else { for (var k = d.from; k <= d.to; k = addDays(k, 1)) keys.push(k); }
    (S.series || []).forEach(function (p) { if (keys.indexOf(p.k) < 0) keys.push(p.k); (byKey[p.k] = byKey[p.k] || {})[p.branch] = num(p.v); });
    keys.sort();
    var ids = br.map(function (b) { return b.id; });
    var max = 0; keys.forEach(function (k) { var t = 0; ids.forEach(function (i) { t += (byKey[k] || {})[i] || 0; }); max = Math.max(max, t); });
    if (!max) return '<div class="empty" style="padding:40px 10px"><b>No sales yet ' + (period === "today" ? "today" : "this period") + "</b>The chart fills in as sales come through from both branches.</div>";
    var W = 760, H = 220, L = 56, B = 24, T = 10, cw = (W - L - 8) / keys.length, bw = Math.max(4, Math.min(34, cw * .62));
    var svg = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none">';
    for (var g = 0; g <= 4; g++) { var y = T + (H - T - B) * g / 4; svg += '<line x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="rgba(255,255,255,.06)"/><text x="' + (L - 8) + '" y="' + (y + 4) + '" fill="#5C6887" font-size="10.5" text-anchor="end">' + nairaShort(max * (4 - g) / 4) + "</text>"; }
    var every = Math.ceil(keys.length / 12);
    keys.forEach(function (k, i) {
      var x = L + i * cw + (cw - bw) / 2, base = H - B;
      ids.forEach(function (id) { var v = (byKey[k] || {})[id] || 0; if (!v) return; var hh = (H - T - B) * v / max; base -= hh; svg += '<rect x="' + x + '" y="' + base + '" width="' + bw + '" height="' + hh + '" rx="2" fill="' + (COL[id] || "#5C6887") + '"><title>' + esc(k) + " · " + esc(id) + " · " + naira(v) + "</title></rect>"; });
      if (i % every === 0) svg += '<text x="' + (x + bw / 2) + '" y="' + (H - 7) + '" fill="#5C6887" font-size="10.5" text-anchor="middle">' + (S.series_kind === "hour" ? k + ":00" : fmtDay(k, { day: "numeric", month: "short" })) + "</text>";
    });
    return svg + "</svg>";
  }

  sb.auth.onAuthStateChange(function (ev) { if (ev === "PASSWORD_RECOVERY") gate("setpw"); if (ev === "SIGNED_OUT") { stop(); } });
  if (/type=recovery/.test(location.hash)) gate("setpw"); else start();
})();
