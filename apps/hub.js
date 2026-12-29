/* Meats 'R' Us app launcher (/apps/). One page that groups every office app. Same Supabase sign-in as every other app
   (session key "mru-qa-auth", same origin). Signed out: the launcher still shows, with a Sign in button.
   Badge counts are read with the user's own session from the existing alert tables only (Purchases pur_*, Finance fin_*,
   Street Suya suya.alerts); any failure just leaves the badge off. */
(function () {
  "use strict";
  var CFG = window.HUB_CONFIG;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  /* ---------- bespoke icons (no official badge yet): a shield in the same shape as the office badges ---------- */
  var GLYPH = {
    mart: '<path d="M3 9.5 4.6 4h14.8L21 9.5"/><path d="M3 9.5c0 1.4 1.1 2.5 2.5 2.5S8 10.9 8 9.5c0 1.4 1.1 2.5 2.5 2.5h3c1.4 0 2.5-1.1 2.5-2.5 0 1.4 1.1 2.5 2.5 2.5S21 10.9 21 9.5"/><path d="M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/>',
    sales: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/><path d="m4 7 6-4 6 6 5-3"/>',
    contacts: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><circle cx="12" cy="10" r="3"/><path d="M7.5 17.5c.9-2 2.6-3 4.5-3s3.6 1 4.5 3"/>',
    payroll: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>',
    expenses: '<path d="M6 2.8h12v18.4l-2.4-1.5-2.4 1.5-2.4-1.5-2.4 1.5L6 19.7z"/><path d="M9 7.5h6M9 11h6M9 14.5h3.5"/>',
    attendance: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9.5 2.5h5"/>',
    timeoff: '<path d="M12 21V11"/><path d="M3 11a9 9 0 0 1 18 0z"/><path d="M12 2.5v-.5M9 21h6"/>',
    approvals: '<path d="M8 3h8v4a4 4 0 0 1-8 0z" transform="translate(0 .5)"/><path d="M4 21h16M6 17.5h12l-1-3.5H7z"/><path d="m9.5 7.8 1.8 1.8 3.4-3.6"/>',
    documents: '<path d="M14 2.8H6.5A1.5 1.5 0 0 0 5 4.3v15.4a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V7.8z"/><path d="M14 2.8v5h5"/><path d="M8.5 13h7M8.5 16.5h7M8.5 9.5h3"/>'
  };
  var SHIELD = "M60 4C80 4 95 11 103 21v13l11 8v22l-11 8c-4 19-21 31-43 34-22-3-39-15-43-34L6 64V42l11-8V21C25 11 40 4 60 4z";
  function shield(id, c, glyph) {
    var g = "g" + id;
    return '<svg viewBox="0 0 120 110" aria-hidden="true"><defs>' +
      '<linearGradient id="' + g + 'r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6DC93"/><stop offset=".45" stop-color="#C69A3E"/><stop offset="1" stop-color="#8A6524"/></linearGradient>' +
      '<linearGradient id="' + g + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c + '" stop-opacity="1"/><stop offset="1" stop-color="' + c + '" stop-opacity=".62"/></linearGradient>' +
      '<linearGradient id="' + g + 's" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + SHIELD + '" fill="url(#' + g + 'r)"/>' +
      '<path d="' + SHIELD + '" transform="translate(60 55) scale(.88) translate(-60 -55)" fill="#0B0F1A"/>' +
      '<path d="' + SHIELD + '" transform="translate(60 55) scale(.84) translate(-60 -55)" fill="url(#' + g + 'f)"/>' +
      '<path d="M22 26C30 15 44 10 60 10s30 5 38 16v8H22z" fill="url(#' + g + 's)"/>' +
      '<g fill="#F6DC93"><path d="m50 19 1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.4-2.5 1.4.6-2.8-2.1-1.9 2.8-.3z"/><path d="m60 15 1.5 3.2 3.4.4-2.5 2.3.7 3.4-3.1-1.8-3.1 1.8.7-3.4-2.5-2.3 3.4-.4z"/><path d="m70 19 1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.4-2.5 1.4.6-2.8-2.1-1.9 2.8-.3z"/></g>' +
      '<g transform="translate(39 33) scale(1.75)" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + GLYPH[glyph] + "</g>" +
      '<path d="M44 86h32" stroke="#F6DC93" stroke-width="1.6" stroke-linecap="round" opacity=".85"/><circle cx="60" cy="93" r="1.8" fill="#F6DC93"/></svg>';
  }

  /* ---------- the apps ---------- */
  // badge: an official office badge (img/*.webp); svg: bespoke shield. href = live app; soon = note shown on tap.
  var GROUPS = [
    ["Operations", "From farm to cold room", [
      { id: "qa", name: "QA Document Control", sub: "Certificates & checks", href: "../", badge: "qa", c: "#2D7BEF" },
      { id: "receipts", name: "Receipts QA", sub: "Check every delivery", href: "../qa-receipts/", badge: "qa", chip: "Receipts", c: "#2D8CFF" },
      { id: "inventory", name: "Inventory", sub: "Stock & counts", href: "../inventory/", badge: "inventory", c: "#3557B7" },
      { id: "manufacturing", name: "Manufacturing", sub: "Production & yields", href: "../manufacturing/", badge: "production", c: "#C42C46" },
      { id: "purchases", name: "Purchases", sub: "Lists & approvals", href: "../purchases/", badge: "procurement", c: "#2F8A4F", count: "pur" },
      { id: "logistics", name: "Logistics", sub: "Dispatch & deliveries", soon: "Dispatch planning, vehicles, drivers and proof of delivery to every mart and customer.", badge: "logistics", c: "#9B2342" },
      { id: "marts", name: "Meat Marts", sub: "Retail outlets", soon: "Point of sale and stock for the Meat Marts, supplied from Inventory.", svg: "mart", c: "#D9466F" }
    ]],
    ["Money", "Every naira in view", [
      { id: "finance", name: "Finance", sub: "Invoices, bills & banks", href: "../finance/", badge: "finance", c: "#7646E0", count: "fin" },
      { id: "expenses", name: "Expenses", sub: "<b>in Finance</b> · claims", href: "../finance/#/claims", svg: "expenses", c: "#8B5CF6" },
      { id: "payroll", name: "Payroll", sub: "Salaries & payslips", soon: "Monthly salaries, PAYE and pension deductions and payslips, paid from Finance.", svg: "payroll", c: "#B7862C" }
    ]],
    ["Sales & customers", "Grill, marts and buyers", [
      { id: "suya", name: "Street Suya POS", sub: "Utako & Garki tills", href: "../street-suya/", badge: "street-suya", c: "#E53935", count: "suya" },
      { id: "sales", name: "Sales", sub: "Orders & quotations", soon: "Quotations and sales orders for marts and bulk buyers, turning into Finance invoices.", svg: "sales", c: "#E0A526" },
      { id: "crm", name: "CRM Marketing", sub: "Leads & campaigns", soon: "Leads, follow-ups and marketing campaigns for the Meats 'R' Us brands.", badge: "crm", c: "#14929B" },
      { id: "contacts", name: "Customers", sub: "Contacts & accounts", soon: "One shared customer book for Sales, Finance and Street Suya.", svg: "contacts", c: "#0EA5A4" }
    ]],
    ["People", "The team behind it", [
      { id: "hr", name: "Human Resources", sub: "Employees & records", soon: "Employee records, contracts, departments and documents.", badge: "hr", c: "#E07024" },
      { id: "attendance", name: "Attendance", sub: "Clock in & out", soon: "Clock-in and clock-out by branch, with late and absence reports.", svg: "attendance", c: "#0891B2" },
      { id: "timeoff", name: "Time Off", sub: "Leave requests", soon: "Leave requests and approvals, with balances per employee.", svg: "timeoff", c: "#F59E0B" }
    ]],
    ["Workspace", "Oversight & sign-off", [
      { id: "ceo", name: "CEO Overview", sub: "Street Suya CEO view", href: "../street-suya/#ceo", badge: "ceo", c: "#D42A36" },
      { id: "approvals", name: "Approvals", sub: "One inbox to sign off", soon: "A central approvals inbox: purchase lists, expenses, credit notes and journals from every app in one place.", svg: "approvals", c: "#10B981" },
      { id: "documents", name: "Documents", sub: "Shared files", soon: "Company documents and templates shared across offices.", svg: "documents", c: "#7C8DB5" }
    ]]
  ];
  var ALL = []; GROUPS.forEach(function (g) { g[2].forEach(function (a) { ALL.push(a); }); });

  function icon(a, big) {
    if (a.badge) return '<img src="img/' + a.badge + '.webp" alt="" width="320" height="270" decoding="async"' + (big ? "" : ' loading="eager"') + ">";
    return shield(a.id + (big ? "b" : ""), a.c, a.svg);
  }
  function tile(a) {
    var inner = '<div class="ico">' + icon(a) + (a.chip ? '<span class="chip chip--sub">' + esc(a.chip) + "</span>" : "") + "</div>" +
      '<div class="name">' + esc(a.name) + '</div><div class="sub" data-sub="' + a.id + '">' + a.sub + "</div>" +
      (a.soon ? '<span class="chip chip--soon">Soon</span>' : "") +
      (a.count ? '<span class="count" data-count="' + a.count + '" hidden></span>' : "") + '<i class="bar"></i>';
    var data = ' data-id="' + a.id + '" data-q="' + esc((a.name + " " + a.sub.replace(/<[^>]+>/g, "")).toLowerCase()) + '" style="--c:' + a.c + '"';
    return a.soon ? '<button type="button" class="tile soon"' + data + ' aria-label="' + esc(a.name) + ' (coming soon)">' + inner + "</button>"
      : '<a class="tile" href="' + a.href + '"' + data + ">" + inner + "</a>";
  }
  // Rows of groups on a 7-column grid (156 px tiles): Operations | Sales & customers + Workspace | Money + People
  var ROWS = [["Operations"], ["Sales & customers", "Workspace"], ["Money", "People"]];
  function grp(name) { var g = GROUPS.filter(function (x) { return x[0] === name; })[0]; return '<section class="group" data-group><h2>' + esc(g[0]) + " <em>" + esc(g[1]) + '</em></h2><div class="grid">' + g[2].map(tile).join("") + "</div></section>"; }
  $("#groups").innerHTML = ROWS.map(function (r) { return '<div class="row" data-row>' + r.map(grp).join("") + "</div>"; }).join("");

  /* ---------- date, greeting, connection ---------- */
  var TZ = "Africa/Lagos";
  function lagosHour() { return +new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()); }
  function part() { var h = lagosHour(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }
  $("#today").textContent = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  function net() { var on = navigator.onLine !== false; $("#net").classList.toggle("off", !on); $("#netTxt").textContent = on ? "Online" : "Offline"; }
  window.addEventListener("online", net); window.addEventListener("offline", net); net();

  /* ---------- stats ---------- */
  var waiting = null;
  function stats() {
    var live = ALL.filter(function (a) { return !a.soon; }).length, soon = ALL.length - live;
    $("#stats").innerHTML =
      '<div class="stat"><i style="background:rgba(52,211,153,.14);color:#6EE7B7">' + svgI('<path d="M5 12.5 10 17l9-10"/>') + "</i><div><b>" + live + "</b><span>Apps live today</span></div></div>" +
      '<div class="stat"><i style="background:rgba(212,176,98,.14);color:#F2D58E">' + svgI('<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>') + "</i><div><b>" + soon + "</b><span>Coming soon</span></div></div>" +
      '<div class="stat"><i style="background:rgba(244,63,94,.14);color:#FDA4AF">' + svgI('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>') + "</i><div><b>" + (waiting == null ? "—" : waiting) + "</b><span>" + (session ? "Waiting for you" : "Sign in to see what waits") + "</span></div></div>" +
      '<div class="stat"><i style="background:rgba(45,140,255,.14);color:#8FC1FF">' + svgI('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>') + '</i><div><b id="clock">' + clock() + "</b><span>Abuja time (WAT)</span></div></div>";
  }
  function clock() { return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()); }
  setInterval(function () { var c = document.getElementById("clock"); if (c) c.textContent = clock(); $("#greet").textContent = part() + ($("#greet").textContent.indexOf(",") > 0 ? $("#greet").textContent.slice($("#greet").textContent.indexOf(",")) : ""); }, 20000);
  function svgI(p) { return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; }

  /* ---------- search ---------- */
  $("#q").addEventListener("input", function () {
    var q = this.value.trim().toLowerCase(), any = false;
    document.querySelectorAll(".tile").forEach(function (t) { var hit = !q || t.getAttribute("data-q").indexOf(q) >= 0; t.classList.toggle("hide", !hit); any = any || hit; });
    document.querySelectorAll("[data-group]").forEach(function (g) { g.style.display = g.querySelector(".tile:not(.hide)") ? "" : "none"; });
    document.querySelectorAll("[data-row]").forEach(function (r) { r.style.display = r.querySelector(".tile:not(.hide)") ? "" : "none"; });
    $("#empty").style.display = any ? "none" : "block";
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); $("#q").focus(); }
    if (e.key === "Escape") closeAll();
  });

  /* ---------- "Soon" note + sign-in dialog ---------- */
  function closeAll() { document.querySelectorAll(".scrim").forEach(function (s) { s.classList.remove("on"); }); }
  document.querySelectorAll(".scrim").forEach(function (s) { s.addEventListener("click", function (e) { if (e.target === s || e.target.closest("[data-close]")) closeAll(); }); });
  $("#groups").addEventListener("click", function (e) {
    var t = e.target.closest(".tile.soon"); if (!t) return;
    var a = ALL.filter(function (x) { return x.id === t.getAttribute("data-id"); })[0];
    $("#noteCard").innerHTML = '<button type="button" class="x" data-close aria-label="Close"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<div class="note-head"><div class="ico">' + icon(a, true) + '</div><div><span class="chip chip--soon" style="position:static;display:inline-block;margin-bottom:8px">Coming soon</span><h3 id="noteTitle">' + esc(a.name) + "</h3></div></div>" +
      "<p>" + esc(a.soon) + "</p><p style=\"margin:0\"><small>It will open here on the same sign-in as every other Meats 'R' Us app.</small></p>" +
      '<div class="row" style="margin-top:18px"><span class="spacer" style="flex:1"></span><button type="button" class="btn btn--gold" data-close>Got it</button></div>';
    $("#noteScrim").classList.add("on");
    var b = $("#noteCard .btn--gold"); if (b) b.focus();
  });

  /* ---------- Supabase session (shared with every app) ---------- */
  var sb = null, session = null;
  try {
    sb = window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { storageKey: CFG.storageKey, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  } catch (e) { sb = null; }

  function firstName(u) {
    var m = (u && u.user_metadata) || {}, full = String(m.full_name || m.name || "").trim();
    if (/\bdags\b/i.test(full)) return "Dags";               // Shines Dags goes by Dags
    if (full) return full.split(/\s+/)[0];
    var e = String((u && u.email) || "").split("@")[0].replace(/[._-]+/g, " ").trim();
    if (/dags/i.test(e)) return "Dags";
    return e ? e.charAt(0).toUpperCase() + e.slice(1).split(" ")[0] : "";
  }
  function initials(u) {
    var m = (u && u.user_metadata) || {}, full = String(m.full_name || u.email || "?").trim();
    return full.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join("") || "?";
  }
  function drawAccount() {
    var u = session && session.user, fn = u ? firstName(u) : "";
    $("#greet").textContent = part() + (fn ? ", " + fn : "");
    $("#lede").innerHTML = u ? "Every office, one place. <b>" + ALL.filter(function (a) { return !a.soon; }).length + " apps</b> are open to you on this sign-in." : "Every office, one place. <b>Sign in</b> once to open every Meats 'R' Us app.";
    $("#acct").innerHTML = u
      ? '<div class="who"><div class="avatar">' + esc(initials(u)) + '</div><div class="nm">' + esc((u.user_metadata && u.user_metadata.full_name) || u.email) + '<small>Signed in · all apps</small></div><button type="button" class="btn btn--ghost" id="out">Sign out</button></div>'
      : '<button type="button" class="btn btn--gold" id="signIn">' + svgI('<path d="M15 3h3a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-3M10 17l5-5-5-5M15 12H3"/>') + "Sign in</button>";
    var si = $("#signIn"); if (si) si.addEventListener("click", function () { $("#signErr").textContent = ""; $("#signScrim").classList.add("on"); setTimeout(function () { $("#em").focus(); }, 30); });
    var so = $("#out"); if (so) so.addEventListener("click", async function () { if (!confirm("Sign out of every Meats 'R' Us app on this device?")) return; try { await sb.auth.signOut(); } catch (e) {} session = null; waiting = null; clearCounts(); drawAccount(); stats(); });
    stats();
  }
  $("#signForm").addEventListener("submit", async function (e) {
    e.preventDefault(); if (!sb) { $("#signErr").textContent = "Sign-in is not available right now. Check your connection."; return; }
    var go = $("#signGo"); go.disabled = true; go.textContent = "Signing in…"; $("#signErr").textContent = "";
    try {
      var r = await sb.auth.signInWithPassword({ email: $("#em").value.trim(), password: $("#pw").value });
      if (r.error) throw r.error;
      session = r.data.session; closeAll(); $("#pw").value = ""; drawAccount(); counts();
    } catch (err) { $("#signErr").textContent = /invalid/i.test(err.message || "") ? "That email and password don't match. Try again." : (navigator.onLine === false ? "You're offline. Connect to sign in." : (err.message || "Could not sign in.")); }
    go.disabled = false; go.textContent = "Sign in";
  });

  /* ---------- badge counts (cheap reads, own session, existing tables only) ---------- */
  function clearCounts() { document.querySelectorAll("[data-count]").forEach(function (b) { b.hidden = true; }); }
  function setCount(k, n, title) { var b = document.querySelector('[data-count="' + k + '"]'); if (!b) return; if (n > 0) { b.textContent = n > 99 ? "99+" : String(n); b.title = title || ""; b.hidden = false; } else b.hidden = true; }
  function timed(p) { return Promise.race([Promise.resolve(p), new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timeout")); }, 8000); })]); }
  async function counts() {
    if (!sb || !session || navigator.onLine === false) return;
    var uid = session.user.id, tot = 0, got = false;
    var pur = (async function () {
      var a = await timed(sb.rpc("pur_pending_count")), b = await timed(sb.from("pur_alerts").select("id", { count: "exact", head: true }).eq("user_id", uid).is("read_at", null));
      var mine = (!a.error && a.data && +a.data.mine_to_approve) || 0, unread = (!b.error && b.count) || 0;
      if (a.error && b.error) return; got = true;
      var n = Math.max(mine, unread); tot += n;
      setCount("pur", n, (mine ? mine + " list" + (mine > 1 ? "s" : "") + " waiting for your approval" : "") + (unread ? (mine ? " · " : "") + unread + " unread alert" + (unread > 1 ? "s" : "") : ""));
      if (mine) $('[data-sub="purchases"]').innerHTML = "<b>" + mine + " to approve</b> · POs";
    })();
    var fin = (async function () {
      var r = await timed(sb.rpc("fin_pending_count")); if (r.error || !r.data) return; got = true;
      var n = +r.data.unread || 0; tot += n; setCount("fin", n, n + " unread Finance alert" + (n > 1 ? "s" : ""));
    })();
    var suya = (async function () {
      var s = sb.schema("suya"), m = await timed(s.from("members").select("id").eq("user_id", uid).eq("deleted", false));
      if (m.error || !m.data || !m.data.length) return;
      var r = await timed(s.from("alerts").select("id", { count: "exact", head: true }).in("member_id", m.data.map(function (x) { return x.id; })).is("read_at", null).eq("deleted", false));
      if (r.error) return; got = true;
      var n = r.count || 0; tot += n; setCount("suya", n, n + " unread Street Suya alert" + (n > 1 ? "s" : ""));
    })();
    await Promise.all([pur, fin, suya].map(function (p) { return p.catch(function () {}); }));
    waiting = got ? tot : null; stats();
  }

  stats(); drawAccount();
  if (sb) {
    sb.auth.getSession().then(function (r) { session = (r && r.data && r.data.session) || null; drawAccount(); counts(); }).catch(function () {});
    sb.auth.onAuthStateChange(function (ev, s) { if (ev === "SIGNED_OUT") { session = null; clearCounts(); waiting = null; drawAccount(); } else if (s && (!session || s.user.id !== session.user.id)) { session = s; drawAccount(); counts(); } });
    window.addEventListener("online", counts);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") counts(); });
  }

  /* ---------- offline shell ---------- */
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) navigator.serviceWorker.register("sw.js").catch(function () {});
})();
