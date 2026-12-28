/* Street Suya v1.5 (Dec 28, 2026): install as an app, nightly CEO closing summaries, reorder/par levels + "Running low",
   low-stock draft purchase list (reviewed and raised by a Purchaser; the v1.1 approval flow then applies unchanged). */
(function () {
  "use strict";
  var U = window.UI, SS = window.SS, S = window.APP, ACT = window.ACT, V = U.V;
  var esc = U.esc, $ = U.$, $$ = U.$$, N = U.N;
  function st() { return U.store(); }
  function all(t, fn) { return st().all(t, fn); }
  function get(t, id) { return st().get(t, id); }
  function role() { return S.actor && S.actor.role; }
  function has(list) { return (list || []).indexOf(role()) >= 0; }
  function bname(id) { return U.branchName(id); }
  function rerender() { var m = $("#main"); if (m && window.VIEWS[S.view]) window.VIEWS[S.view](m); }
  function q(x, unit) { return x == null ? '<span class="muted">—</span>' : SS.qtyFmt(x, unit); }
  function pctHtml(p) { return p == null ? '<span class="muted">—</span>' : '<span class="' + (p >= 0 ? "up" : "down") + '">' + (p >= 0 ? "▲ " : "▼ ") + Math.abs(p) + "%</span>"; }

  /* ================= 1. install as an app ================= */
  var deferred = null, installed = false;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; refreshInstall(); });
  window.addEventListener("appinstalled", function () { installed = true; deferred = null; refreshInstall(); U.toast("Street Suya is installed. Open it from your home screen or Start menu.", "ok"); });
  function standalone() { return !!((window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true); }
  function isIOS() { var ua = navigator.userAgent || ""; return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); }
  function installMode() { if (standalone() || installed) return null; if (deferred) return "prompt"; if (isIOS()) return "ios"; return null; }
  function installBtn() { return '<button class="btn-x install-btn' + (installMode() ? "" : " hidden") + '" data-act="install-app" title="Install Street Suya as an app on this device">⬇ Install app</button>'; }
  function refreshInstall() { $$(".install-btn").forEach(function (b) { b.classList.toggle("hidden", !installMode()); }); }
  ACT["install-app"] = async function () {
    var m = installMode();
    if (m === "prompt") {
      var d = deferred; d.prompt();
      try { var r = await d.userChoice; if (r && r.outcome === "accepted") U.toast("Installing Street Suya…", "ok"); } catch (e) {}
      deferred = null; refreshInstall();
    } else if (m === "ios") iosGuide();
    else U.toast("Street Suya is already installed on this device.", "ok");
  };
  var SHARE_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>';
  function iosGuide() {
    U.modal("Install Street Suya on this iPhone",
      '<div class="ios-guide"><div class="ig-app"><img src="icons/apple-touch-icon-180.png" alt=""><div><b>Street Suya</b><span>Opens full screen like an app · works offline</span></div></div>' +
      '<ol class="ig-steps"><li><span class="ig-n">1</span><span>In <b>Safari</b>, tap the <b>Share</b> button <span class="ig-ico">' + SHARE_SVG + '</span> in the toolbar.</span></li>' +
      '<li><span class="ig-n">2</span><span>Scroll down and tap <b>Add to Home Screen</b> <span class="ig-ico">＋</span></span></li>' +
      '<li><span class="ig-n">3</span><span>Keep the name <b>Street Suya</b> and tap <b>Add</b>. Open it from the home screen icon.</span></li></ol>' +
      '<p class="small muted">On an iPhone this only works from Safari. Your sign-in, till and the data already synced stay on this phone.</p></div>',
      '<button class="btn orange" data-act="close-modal">Got it</button>', "narrow ios-big");
  }

  /* ================= 2. nightly closing summaries (CEO, Admin, Accountant) ================= */
  function sums() { return all("daily_summaries").sort(function (a, b) { return a.day < b.day ? 1 : -1; }); }
  function canBuild() { return has(["ceo", "admin"]); }
  function ceoCard() {
    var s = sums()[0];
    return '<div class="card mt ds-card"><h3>🌙 Closing summary' + (s ? " · " + esc(U.fmtDate(s.day)) : "") + '<span class="grow"></span><button class="btn sm" data-act="go" data-v="summaries">All nights →</button></h3>' +
      (s ? '<ul class="ds-heads">' + (s.headlines || []).map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("") + '</ul><button class="btn sm orange" data-act="ds-open" data-id="' + esc(s.id) + '">Open the full summary</button>'
        : '<p class="muted">The first closing summary is built tonight at 00:10 (Lagos) for the day that ended, and you get a bell alert.</p>') + "</div>";
  }
  function money(v) { return N(v || 0); }
  function sec(id, title, body) { return '<section class="rsec" id="' + id + '"><h3>' + title + "</h3>" + body + "</section>"; }
  function T(head, rows, empty) {
    if (!rows.length) return '<p class="muted small">' + (empty || "None.") + "</p>";
    return '<table class="t rt"><tr>' + head.map(function (h) { return "<th" + (/^(₦|Qty|Orders|Amount|Total|Variance|Expected|Counted|Discount|On hand|Level|Need|Short|Sent|Received|Requested|Days)/.test(h) || /Utako|Garki|Both/.test(h) ? ' class="num"' : "") + ">" + h + "</th>"; }).join("") + "</tr>" +
      rows.map(function (r) { return "<tr>" + r.map(function (c, i) { return "<td" + (/^(₦|Qty|Orders|Amount|Total|Variance|Expected|Counted|Discount|On hand|Level|Need|Short|Sent|Received|Requested|Days)/.test(head[i]) || /Utako|Garki|Both/.test(head[i]) ? ' class="num"' : "") + ">" + (c == null ? "" : c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>";
  }
  function summaryHtml(s) {
    var d = s.data || {}, a = d.all || {}, nm = d.names || {}, order = U.allBranches().map(function (b) { return b.id; }),
      bs = Object.keys(d.branches || {}).sort(function (x, y) { var i = order.indexOf(x), j = order.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); }), cols = [["Both branches", a]].concat(bs.map(function (b) { return [nm[b] || b, d.branches[b]]; }));
    function row(label, f) { return [label].concat(cols.map(function (c) { return f(c[1] || {}); })); }
    var est = function (x) { return x.estimate || {}; };
    var kp = T(["", "Both branches"].concat(bs.map(function (b) { return nm[b] || b; })), [
      row("Net sales", function (x) { return "<b>" + money(x.net_sales) + "</b>"; }),
      row("Orders", function (x) { return x.orders || 0; }),
      row("Average ticket", function (x) { return money(x.avg_ticket); }),
      row("vs last " + esc(d.weekday || "week") + " (" + money(0).slice(0, 1) + ")", function (x) { var l = x.last_week || {}; return money(l.net_sales) + " " + pctHtml(l.sales_pct); }),
      row("Orders vs last " + esc(d.weekday || "week"), function (x) { var l = x.last_week || {}; return (l.orders || 0) + " " + pctHtml(l.orders_pct); }),
      row("vs yesterday", function (x) { var l = x.yesterday || {}; return money(l.net_sales) + " " + pctHtml(l.sales_pct); }),
      row("Orders vs yesterday", function (x) { var l = x.yesterday || {}; return (l.orders || 0) + " " + pctHtml(l.orders_pct); }),
      row("Discounts given", function (x) { return money(x.discounts); }),
      row("Voids / refunds", function (x) { return money(x.void_total) + " (" + (x.voids || []).length + ")"; }),
      row("Cash variance (closed shifts)", function (x) { var v = +x.cash_variance || 0; return '<span class="' + (v < 0 ? "down" : v > 0 ? "up" : "") + '">' + money(v) + "</span>"; }),
      row("Expenses approved today · direct", function (x) { return money(x.expenses_approved_direct); }),
      row("Expenses approved today · indirect", function (x) { return money(x.expenses_approved_indirect); }),
      row("Expenses awaiting approval", function (x) { var p = x.expenses_pending || {}; return money(p.amount) + " (" + (p.count || 0) + ")"; }),
      row("Gross estimate", function (x) { var e = est(x); return "<b>" + money(e.gross) + "</b>" + (e.gross_margin_pct != null ? ' <span class="muted small">' + e.gross_margin_pct + "%</span>" : ""); }),
      row("Net estimate", function (x) { var e = est(x); return "<b>" + money(e.net) + "</b>" + (e.net_margin_pct != null ? ' <span class="muted small">' + e.net_margin_pct + "%</span>" : ""); })
    ]);
    var methods = {}; cols.forEach(function (c) { Object.keys((c[1] || {}).payments || {}).forEach(function (m) { methods[m] = 1; }); });
    var pay = T(["Method", "Both branches"].concat(bs.map(function (b) { return nm[b] || b; })), Object.keys(methods).map(function (m) { return row(esc(SS.METHOD_LABEL[m] || m), function (x) { return money((x.payments || {})[m]); }); }), "No payments.");
    var top = '<div class="grid' + Math.min(3, cols.length) + '">' + cols.map(function (c) { return '<div><h4>' + esc(c[0]) + "</h4>" + T(["#", "Item", "Qty", "₦ Revenue"], ((c[1] || {}).top_items || []).map(function (t, i) { return [i + 1, esc(t.name), SS.qtyFmt(t.qty), money(t.revenue)]; }), "No sales.") + "</div>"; }).join("") + "</div>";
    var voids = T(["Sale", "Branch", "Total", "Status", "Reason", "Asked by", "Approved by"], (a.voids || []).map(function (v) { return [esc(v.number), esc(nm[v.branch] || v.branch), money(v.total), esc(v.status), esc(v.reason), esc(v.requested_by), esc(v.approved_by || "—")]; }), "No voids or refunds.") +
      T(["Sale", "Branch", "Discount", "Reason", "Approved by"], (a.discount_list || []).map(function (v) { return [esc(v.number), esc(nm[v.branch] || v.branch), money(v.discount), esc(v.reason), esc(v.approved_by || "—")]; }), "No discounts.");
    var shifts = T(["Till", "Branch", "Opened by", "Closed by", "Expected", "Counted", "Variance"], (a.shifts || []).map(function (x) { return [esc(x.till), esc(nm[x.branch] || x.branch), esc(x.opened_by), esc(x.closed_by), money(x.expected), money(x.counted), '<b class="' + (+x.variance < 0 ? "down" : +x.variance > 0 ? "up" : "") + '">' + money(x.variance) + "</b>"]; }), "No shift was closed this day.");
    var exps = T(["Expense", "Kind", "Category", "Description", "Amount", "Approved by"], (a.expenses_approved || []).map(function (e) { return [esc(e.number), esc(e.kind), esc(SS.expCatLabel(e.category)), esc(e.description), money(e.amount), esc(e.approved_by)]; }), "No expense was approved this day.") +
      '<p class="small">Awaiting approval now: <b>' + ((a.expenses_pending || {}).count || 0) + "</b> (" + money((a.expenses_pending || {}).amount) + ")</p>";
    var estT = T(["", "Both branches"].concat(bs.map(function (b) { return nm[b] || b; })), [
      row("Net sales", function (x) { return money(est(x).net_sales); }), row("− Direct expenses (dated today)", function (x) { return money(est(x).direct_expenses); }),
      row("− Purchases confirmed into stock", function (x) { return money(est(x).purchases); }), row("= Gross estimate", function (x) { return "<b>" + money(est(x).gross) + "</b>"; }),
      row("− Indirect expenses (dated today)", function (x) { return money(est(x).indirect_expenses); }), row("= Net estimate", function (x) { return "<b>" + money(est(x).net) + "</b>"; })]) +
      '<p class="tiny muted">Same basis as the financial report: approved/paid expenses dated this day (shared bills by their split) and purchase lists confirmed into stock on their purchase day. Recipe cost is not used.</p>';
    var stock = '<div class="grid' + Math.max(1, Math.min(3, bs.length)) + '">' + bs.map(function (b) { return '<div><h4>' + esc(nm[b] || b) + "</h4>" + T(["Item", "Status", "On hand", "Level", "Days left", "Need"], (d.branches[b].stock || []).map(function (x) { return [esc(x.name), '<span class="chip ' + (x.status === "low" ? "amber" : "red") + '">' + esc(x.status) + "</span>", SS.qtyFmt(x.on_hand, x.unit), x.level == null ? "—" : SS.qtyFmt(x.level, x.unit), x.days_left == null ? "—" : x.days_left, SS.qtyFmt(x.need, x.unit)]; }), "Nothing low or out.") + "</div>"; }).join("") + "</div>";
    var stages = [["draft", "Draft (not raised)"], ["pending_approval", "Pending approval"], ["approved", "Approved · to buy"], ["purchased", "Bought · awaiting QA"], ["qa_passed", "QA passed · awaiting inventory"], ["stocked_today", "Confirmed into stock today"]];
    var pur = T(["Stage", "Both branches"].concat(bs.map(function (b) { return nm[b] || b; })), stages.map(function (sg) { return row(sg[1], function (x) { return ((x.purchases || {})[sg[0]]) || 0; }); }));
    var qa = T(["Branch", "QA check failed", "Note"], ((a.qa || {}).fails || []).map(function (f) { return [esc(nm[f.branch] || f.branch), esc(f.kind), esc(f.note)]; }), "No QA check failed.") +
      T(["Branch", "NCR raised", "Status"], ((a.qa || {}).ncrs_raised || []).map(function (n) { return [esc(nm[n.branch] || n.branch), esc(n.description), esc(n.status)]; }), "No non-conformance raised.") +
      '<p class="small">QA checks logged: <b>' + ((a.qa || {}).checks || 0) + "</b> · NCRs open now: <b>" + ((a.qa || {}).ncrs_open || 0) + "</b></p>";
    var trf = T(["Transfer", "From → to", "Item", "Requested", "Sent", "Received", "Short"], [].concat.apply([], (a.transfer_shortfalls || []).map(function (t) { return (t.items || []).map(function (i) { return [esc(t.number), esc((nm[t.from] || t.from) + " → " + (nm[t.to] || t.to)), esc(i.name), SS.qtyFmt(i.requested), SS.qtyFmt(i.sent), SS.qtyFmt(i.received), "<b>" + SS.qtyFmt(i.short) + "</b>"]; }); })), "No transfer arrived short.");
    return '<div class="rep ds-rep"><div class="rep-head"><img src="logo.png" alt=""><div><h2>Closing summary · ' + esc(U.fmtDate(s.day)) + " " + esc(String(s.day).slice(0, 4)) + '</h2><div class="small muted">Street Suya · Utako + Garki · built ' + esc(U.fmtDT(s.generated_at)) + " (" + esc({ cron: "nightly job", "self-heal": "on next use", manual: "on demand", test: "test" }[s.source] || s.source) + ")</div></div></div>" +
      sec("ds-head", "Headlines", '<ul class="ds-heads">' + (s.headlines || []).map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("") + "</ul>") +
      sec("ds-kpi", "Sales and money", kp) + sec("ds-pay", "Payment mix", pay) + sec("ds-top", "Top 5 items", top) + sec("ds-void", "Voids and discounts (who approved)", voids) +
      sec("ds-shift", "Shifts closed and cash variance", shifts) + sec("ds-exp", "Expenses approved today", exps) + sec("ds-est", "Gross and net estimate", estT) +
      sec("ds-stock", "Low and out-of-stock items (when the summary was built)", stock) + sec("ds-po", "Purchases pending at each stage", pur) + sec("ds-qa", "QA fails and NCRs", qa) + sec("ds-trf", "Transfer shortfalls", trf) + "</div>";
  }
  function summariesView(main) {
    var day = S.viewState.dsDay, list = sums(), stt = st().status(), lastSync = stt.lastSync ? U.fmtDT(stt.lastSync) : "never";
    var note = stt.online ? "" : '<div class="banner amber">Offline · showing the summaries this device had at its last sync (' + esc(lastSync) + ").</div>";
    if (day) {
      var s = get("daily_summaries", day);
      main.innerHTML = V.pageH("🌙 Closing summary", "Built every night at 00:10 (Lagos) for the day that ended. CEO, Admin and Accountant are alerted.",
        '<button class="btn" data-act="ds-back">← All nights</button>' + (s ? '<button class="btn" data-act="ds-csv">⬇ CSV</button><button class="btn red" data-act="ds-print">🖨 Print / Save as PDF</button>' : "") +
        (s && canBuild() ? '<button class="btn" data-act="ds-rebuild" data-day="' + esc(day) + '">↻ Rebuild</button>' : "")) + note +
        (s ? '<div class="card" id="dsrep">' + summaryHtml(s) + "</div>" : '<div class="card"><p class="muted">That summary is not on this device yet. Sync when online.</p></div>');
      return;
    }
    main.innerHTML = V.pageH("🌙 Daily summaries", "One closing summary per night for both branches · readable offline after sync · Print / PDF and CSV",
      canBuild() ? '<button class="btn orange" data-act="ds-build-today">Build today so far</button>' : "") + note +
      '<div class="card">' + (list.length ? '<table class="t"><tr><th>Night</th><th class="num">Both · net sales</th><th class="num">Orders</th><th>vs same day last week</th>' +
        U.allBranches().map(function (b) { return '<th class="num">' + esc(b.name) + "</th>"; }).join("") + "<th>Headline</th><th></th></tr>" + list.map(function (s) {
          var a = (s.data || {}).all || {}, br = (s.data || {}).branches || {};
          return '<tr class="ds-row"><td><b>' + esc(U.fmtDate(s.day)) + '</b><div class="tiny muted">' + esc(s.day) + "</div></td><td class=\"num\"><b>" + money(a.net_sales) + '</b></td><td class="num">' + (a.orders || 0) + "</td><td>" + pctHtml((a.last_week || {}).sales_pct) + "</td>" +
            U.allBranches().map(function (b) { return '<td class="num">' + money((br[b.id] || {}).net_sales) + "</td>"; }).join("") + '<td class="small">' + esc((s.headlines || [])[2] || "") + '</td><td><button class="btn sm" data-act="ds-open" data-id="' + esc(s.id) + '">Open</button></td></tr>';
        }).join("") + "</table>" : V.emptyBrand("No closing summary yet. The first one is built tonight at 00:10 (Lagos) for today, and arrives as a bell alert.", "stall-lights.webp")) + "</div>";
  }
  ACT["ds-open"] = function (el) { S.viewState.dsDay = el.getAttribute("data-id"); U.go("summaries"); };
  ACT["ds-back"] = function () { S.viewState.dsDay = null; rerender(); };
  ACT["ds-print"] = function () { var r = $("#dsrep"); if (r) U.printHtml('<div class="rep rep-print">' + r.innerHTML + "</div>"); };
  ACT["ds-csv"] = function () {
    var r = $("#dsrep"), s = get("daily_summaries", S.viewState.dsDay); if (!r || !s) return;
    var rows = [["Street Suya closing summary", s.day, "built " + s.generated_at]];
    Array.prototype.forEach.call(r.querySelectorAll("section.rsec"), function (sct) {
      rows.push([]); rows.push([(sct.querySelector("h3") || {}).textContent || ""]);
      Array.prototype.forEach.call(sct.querySelectorAll("li"), function (li) { rows.push([li.textContent]); });
      Array.prototype.forEach.call(sct.querySelectorAll("h4, table"), function (tb) { if (tb.tagName === "H4") { rows.push([tb.textContent]); return; } Array.prototype.forEach.call(tb.rows, function (tr) { rows.push(Array.prototype.map.call(tr.cells, function (c) { return c.textContent.replace(/\s+/g, " ").trim(); })); }); rows.push([]); });
    });
    V.download("street-suya-closing-summary-" + s.day + ".csv", SS.csv(rows));
  };
  async function buildDay(day) {
    if (!navigator.onLine) return U.toast("Building a summary needs internet. The nightly job builds it anyway.", "err");
    var r = await st().sb.rpc("daily_summary_now", { p_day: day });
    if (r.error) return U.toast(r.error.message, "err");
    await st().sync(); S.viewState.dsDay = day; U.toast("Summary for " + U.fmtDate(day) + " built.", "ok"); rerender();
  }
  ACT["ds-build-today"] = function () { buildDay(U.today()); };
  ACT["ds-rebuild"] = function (el) { buildDay(el.getAttribute("data-day")); };

  /* ================= 3. reorder levels, Running low, draft purchase list ================= */
  /* the plan needs every branch's stock (Garki's needs are bought by Utako). A device that syncs both branches computes it itself (offline too);
     a one-branch device uses the server's plan (suya.reorder_plan) when online, kept for offline, else its own partial view. */
  var srvPlan = null, srvAt = 0, srvBusy = false;
  function seesAll() { var bs = U.allBranches(); return U.isFull(S.actor) || bs.every(function (b) { return U.worksAt(S.actor, b.id); }); }
  function localPlan() { return SS.reorderPlan({ moves: all("stock_moves"), ingredients: all("ingredients"), levels: all("reorder_levels"), branches: all("branches"), purchaseOrders: all("purchase_orders"), today: U.today() }); }
  function plan() {
    if (seesAll()) return localPlan();
    if (!srvPlan) { var c = st().getMeta("reorderPlan"); if (c && c.data && c.data.day === U.today()) { srvPlan = c.data; srvAt = c.at || 0; } }
    if (navigator.onLine && !srvBusy && Date.now() - srvAt > 60000) {
      srvBusy = true;
      st().sb.rpc("reorder_plan").then(function (r) { srvBusy = false; if (r.error || !r.data) return; srvPlan = r.data; srvAt = Date.now(); st().setMeta("reorderPlan", { at: srvAt, data: r.data }); if (S.view === "inventory") rerender(); }).catch(function () { srvBusy = false; });
    }
    return srvPlan || localPlan();
  }
  function canLevels(b) { return has(SS.RULES.reorder_edit) && U.worksAt(S.actor, b); }
  function canDraft() { return has(SS.RULES.draft_list); }
  var ORDER = { negative: 0, out: 1, low: 2, ok: 3, no_level: 4 };
  function runningLowHtml(b) {
    var p = plan(), rows = p.branches[b] || {}, central = p.central, isC = b === central, cname = bname(central);
    var list = Object.keys(rows).map(function (k) { return rows[k]; }).filter(function (x) { return x.low || x.status === "negative" || x.buy > 0 || x.transfer > 0; })
      .sort(function (a, c) { return (ORDER[a.status] - ORDER[c.status]) || ((a.days_left == null ? 1e9 : a.days_left) - (c.days_left == null ? 1e9 : c.days_left)) || (a.name < c.name ? -1 : 1); });
    var draft = all("purchase_orders", function (x) { return x.status === "draft" && x.branch_id === central; })[0];
    var head = '<div class="card mb running-low"><h3>⚠️ Running low — ' + esc(bname(b)) + ' <span class="chip ' + (list.length ? "amber" : "green") + '">' + list.length + '</span><span class="grow"></span>' +
      (draft ? '<button class="btn sm" data-act="po-open" data-id="' + esc(draft.id) + '">📝 Open draft (' + (draft.lines || []).length + ")</button>" : "") +
      (canDraft() ? '<button class="btn sm orange" data-act="draft-build">📝 Draft purchase list</button>' : "") + "</h3>" +
      '<p class="small muted">Reorder level and par come from what you set, or else from the last 14 days\' usage (sales through recipes, direct-sale items, waste and staff use) × lead days (default 2); par = 2 × that. Items with no history stay blank until you set them. ' +
      (isC ? esc(cname) + " buys for itself and for the branches it supplies." : esc(bname(b)) + " draws from " + esc(cname) + ": shortfalls are sent from " + esc(cname) + "'s spare first, and " + esc(cname) + " buys the rest.") + "</p>";
    if (!list.length) return head + '<p class="muted">Nothing is at or below its reorder level.</p></div>';
    var th = '<table class="t"><tr><th>Item</th><th>Status</th><th class="num">On hand</th><th class="num">Reorder at</th><th class="num">Par</th><th class="num">Use / day</th><th class="num">Days left</th><th class="num">Suggested</th>' +
      (isC ? '<th class="num">Incl. for other branches</th>' : '<th class="num">Transfer from ' + esc(cname) + '</th><th class="num">' + esc(cname) + " buys</th>") + "<th></th></tr>";
    return head + th + list.map(function (x) {
      var lvlTag = function (v, set) { return v == null ? '<span class="muted">—</span>' : SS.qtyFmt(v, x.unit) + (set == null ? ' <span class="tiny muted" title="suggested from usage">sugg.</span>' : ""); };
      return '<tr class="rl-row" data-ing="' + esc(x.ingredient_id) + '"><td><b>' + esc(x.name) + '</b></td><td><span class="chip ' + (x.status === "low" ? "amber" : x.status === "ok" || x.status === "no_level" ? "" : "red") + '">' + esc(x.status === "no_level" ? "for others" : x.status) + "</span></td>" +
        '<td class="num"><b>' + SS.qtyFmt(x.on_hand, x.unit) + '</b></td><td class="num">' + lvlTag(x.level, x.set_level) + '</td><td class="num">' + lvlTag(x.par, x.set_par) + '</td><td class="num">' + (x.avg_daily == null ? '<span class="muted">no history</span>' : SS.qtyFmt(SS.round(x.avg_daily, 2), x.unit)) +
        '</td><td class="num">' + (x.days_left == null ? '<span class="muted">—</span>' : x.days_left) + '</td><td class="num"><b>' + SS.qtyFmt(isC ? x.buy : x.need, x.unit) + "</b></td>" +
        (isC ? '<td class="num">' + (x.for_others ? SS.qtyFmt(x.for_others, x.unit) : "") + "</td>" : '<td class="num">' + (x.transfer ? SS.qtyFmt(x.transfer, x.unit) : "—") + '</td><td class="num">' + (x.from_central ? SS.qtyFmt(x.from_central, x.unit) : "—") + "</td>") +
        "<td>" + (canLevels(b) ? '<button class="btn sm" data-act="inv-level" data-id="' + esc(x.ingredient_id) + '">Levels</button>' : "") + "</td></tr>";
    }).join("") + "</table></div>";
  }
  // per-item levels (replaces the v1 "Reorder level" prompt): reorder level, par, lead days; blank = use the suggestion
  ACT["inv-level"] = function (el) {
    var b = S.branch, i = get("ingredients", el.getAttribute("data-id")); if (!i) return;
    if (!canLevels(b)) return U.toast("Only Managers, Inventory Officers, Admin or the CEO set reorder levels.", "err");
    var id = b + ":" + i.id, cur = get("reorder_levels", id) || {}, x = (plan().branches[b] || {})[i.id] || {};
    var o = U.modal("Levels — " + esc(i.name) + " · " + esc(bname(b)),
      '<p class="small muted">On hand <b>' + q(x.on_hand, i.unit) + "</b> · uses about <b>" + (x.avg_daily == null ? "— (no history in 14 days)" : SS.qtyFmt(SS.round(x.avg_daily, 2), i.unit) + "/day") + "</b>. Leave a box empty to use the suggestion.</p>" +
      '<div class="grid3"><label class="f">Reorder level (min)<input class="in" id="rl" type="number" min="0" step="any" value="' + (cur.level != null ? +cur.level : "") + '" placeholder="' + (x.suggested_level != null ? "sugg. " + x.suggested_level : "no history") + '"></label>' +
      '<label class="f">Par level (target)<input class="in" id="rp" type="number" min="0" step="any" value="' + (cur.par != null ? +cur.par : "") + '" placeholder="' + (x.suggested_par != null ? "sugg. " + x.suggested_par : "no history") + '"></label>' +
      '<label class="f">Lead days<input class="in" id="rd" type="number" min="0.5" max="60" step="0.5" value="' + (cur.lead_days != null ? +cur.lead_days : "") + '" placeholder="2"></label></div>' +
      '<p class="tiny muted">Suggested reorder = average daily use × lead days; par = 2 × that, rounded up to the unit (' + esc(i.unit) + ").</p>",
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn" id="rsug">Use suggestions</button><button class="btn red" id="rok">Save</button>', "narrow");
    async function save(lv, pr, ld) {
      if (lv != null && pr != null && pr < lv) return U.toast("Par (target) cannot be below the reorder level.", "err");
      if (ld != null && (ld < 0.5 || ld > 60)) return U.toast("Lead time is between half a day and 60 days.", "err");
      await U.write([{ table: "reorder_levels", row: { id: id, branch_id: b, ingredient_id: i.id, level: lv, par: pr, lead_days: ld, deleted: false } }]);
      U.closeModal(); U.toast("Levels saved for " + bname(b) + ".", "ok"); rerender();
    }
    $("#rok", o).onclick = function () { save(U.num("#rl", o), U.num("#rp", o), U.num("#rd", o)); };
    $("#rsug", o).onclick = function () { save(null, null, U.num("#rd", o)); };
  };
  ACT["draft-build"] = async function () {
    if (!canDraft()) return U.toast("Your role cannot draft the purchase list.", "err");
    if (!navigator.onLine) return U.toast("Drafting the list needs internet (the nightly job drafts it too). Running low still shows offline.", "err");
    await st().sync();
    var r = await st().sb.rpc("draft_purchase_list");
    if (r.error) return U.toast(r.error.message, "err");
    await st().sync();
    var d = r.data || {};
    if (!d.id) { U.toast("Nothing is low enough to buy right now.", "ok"); return rerender(); }
    U.toast("Draft list ready: " + d.items + " item" + (d.items === 1 ? "" : "s") + (d.result === "added" ? " (" + d.added + " new added to your edits)" : ""), "ok");
    rerender(); draftOpen(d.id);
  };
  function draftOpen(id) {
    var p = get("purchase_orders", id); if (!p) return;
    var can = SS.poCan("draft", S.actor, p), b = p.branch_id, pl = plan(), rows = pl.branches[b] || {};
    var lines = (p.lines || []).map(function (l) { return Object.assign({}, l, { est_cost: l.est_cost == null ? "" : l.est_cost }); });
    var o = U.modal("Draft purchase list — " + esc(bname(b)) + ' <span class="chip black">not raised</span>',
      '<div class="banner amber small">Suggested from low stock' + (p.draft_updated_at ? " · updated " + esc(U.fmtDT(p.draft_updated_at)) : "") + (p.draft_edited_by ? " · edited by " + esc(U.memberName(p.draft_edited_by)) : "") +
      ". Nothing is bought until a Purchaser raises it and an Accountant or Manager approves it (never the person who raised it).</div>" +
      (can ? '<div class="grid2"><label class="f">Supplier<select class="in" id="ps">' + all("suppliers").map(function (s) { return '<option value="' + s.id + '"' + (s.id === p.supplier_id ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("") +
        '</select></label><label class="f">Needed by<input class="in" id="pd" type="date" value="' + (p.expected_date || U.today()) + '"></label></div>' : "") +
      '<div id="dl" class="mt"></div>' + (can ? '<button class="btn sm mt8" id="dadd">+ Item</button>' : "") + '<div class="mt right" style="font-size:20px;font-weight:850" id="dtot"></div>' +
      (can ? '<label class="f mt">Note<input class="in" id="pn" value="' + esc(p.note || "") + '"></label>' : '<p class="small muted mt">A Purchaser (or Manager, Admin, CEO) reviews, edits and raises this list.</p>'),
      can ? '<button class="btn" id="ddis">Discard draft</button><span class="grow"></span><button class="btn" id="dsave">Save draft</button><button class="btn red" id="draise">Raise for approval</button>' : '<button class="btn" data-act="close-modal">Close</button>', "wide");
    function opts(sel) { return all("ingredients", function (i) { return i.active !== false; }).sort(function (a, c) { return (a.sort || 0) - (c.sort || 0); }).map(function (i) { return '<option value="' + i.id + '"' + (i.id === sel ? " selected" : "") + ">" + esc(i.name) + " (" + esc(i.unit) + ")</option>"; }).join(""); }
    function draw() {
      $("#dl", o).innerHTML = '<table class="t"><tr><th>Item</th><th class="num">On hand</th><th class="num">Reorder / par</th><th class="num">For other branches</th><th class="num">Quantity</th><th class="num">Unit cost (₦)</th><th class="num">Line</th><th></th></tr>' + lines.map(function (l, i) {
        var u = U.ing(l.ingredient_id), x = rows[l.ingredient_id] || {};
        return '<tr class="dl-row"><td>' + (can ? '<select class="in sm" data-i="' + i + '" data-k="ingredient_id">' + opts(l.ingredient_id) + "</select>" : "<b>" + esc(u.name) + "</b>") + (l.suggested ? ' <span class="tiny muted">suggested</span>' : "") +
          '</td><td class="num">' + q(x.on_hand, u.unit) + '</td><td class="num">' + q(x.level, u.unit) + " / " + q(x.par, u.unit) + '</td><td class="num">' + (l.for_others ? SS.qtyFmt(l.for_others, u.unit) : "") + "</td>" +
          '<td class="num">' + (can ? '<input class="in sm" style="width:100px" type="number" min="0" step="any" data-i="' + i + '" data-k="qty" value="' + l.qty + '">' : SS.qtyFmt(l.qty, u.unit)) + "</td>" +
          '<td class="num">' + (can ? '<input class="in sm" style="width:120px" type="number" min="0" step="any" data-i="' + i + '" data-k="est_cost" value="' + l.est_cost + '" placeholder="unknown">' : (l.est_cost === "" ? "—" : N(l.est_cost))) + "</td>" +
          '<td class="num" id="dlt' + i + '">' + N((+l.qty || 0) * (+l.est_cost || 0)) + "</td><td>" + (can ? '<button class="btn sm" data-rm="' + i + '">✕</button>' : "") + "</td></tr>"; }).join("") + "</table>";
      tot();
      $$("[data-k]", o).forEach(function (e) { e.oninput = e.onchange = function () { var i = +e.getAttribute("data-i"), l = lines[i], k = e.getAttribute("data-k"); l[k] = k === "ingredient_id" ? e.value : (e.value === "" ? "" : +e.value); if (k === "ingredient_id") l.suggested = false; if ($("#dlt" + i, o)) $("#dlt" + i, o).textContent = N((+l.qty || 0) * (+l.est_cost || 0)); tot(); }; });
      $$("[data-rm]", o).forEach(function (e) { e.onclick = function () { lines.splice(+e.getAttribute("data-rm"), 1); draw(); }; });
    }
    function tot() { $("#dtot", o).textContent = lines.length + " item" + (lines.length === 1 ? "" : "s") + " · estimate " + N(lines.reduce(function (a, l) { return a + (+l.qty || 0) * (+l.est_cost || 0); }, 0)); }
    draw();
    if (!can) return;
    $("#dadd", o).onclick = function () { lines.push({ ingredient_id: "ing-beef", qty: "", est_cost: "" }); draw(); };
    function clean() {
      var seen = {}, out = [];
      for (var i = 0; i < lines.length; i++) { var l = lines[i]; if (!(+l.qty > 0)) continue; if (seen[l.ingredient_id]) return "Each item appears once on a list."; seen[l.ingredient_id] = 1;
        out.push(Object.assign({}, l, { qty: SS.round(+l.qty, 4), est_cost: l.est_cost === "" ? null : +l.est_cost })); }
      return out;
    }
    async function save(status) {
      var ls = clean(); if (typeof ls === "string") return U.toast(ls, "err");
      if (status === "pending_approval" && !ls.length) return U.toast("Add at least one item with a quantity.", "err");
      var np = Object.assign({}, p, { supplier_id: U.val("#ps", o), expected_date: U.val("#pd", o), note: U.val("#pn", o), lines: ls, total: SS.poTotals(ls).est, status: status });
      var ch = [];
      if (status === "pending_approval") {
        np.number = U.nextNumber("PL"); np.created_by = S.actor.id; np.raised_at = U.nowIso();
        ch = U.alertRows(SS.poAudience(all("members"), b, S.actor.id), np, "raised", "Purchase list " + np.number + " needs approval", (S.actor.full_name || "Staff") + " raised " + np.number + " for " + bname(b) + " (from the low-stock draft) · est. " + N(np.total));
      } else np.draft_edited_by = S.actor.id;
      await U.write([{ table: "purchase_orders", row: np }].concat(ch));
      U.closeModal(); U.toast(status === "pending_approval" ? "Raised for approval. Approvers have been alerted." : "Draft saved. It is not raised yet.", "ok"); rerender();
    }
    $("#dsave", o).onclick = function () { save("draft"); };
    $("#draise", o).onclick = function () { save("pending_approval"); };
    $("#ddis", o).onclick = async function () { if (!confirm("Discard this draft? The nightly job drafts a fresh one if stock is still low.")) return; await U.write([{ table: "purchase_orders", row: Object.assign({}, p, { status: "cancelled" }) }]); U.closeModal(); rerender(); };
  }

  window.VIEWS.summaries = summariesView;
  window.V15 = { installBtn: installBtn, installMode: installMode, refreshInstall: refreshInstall, standalone: standalone, iosGuide: iosGuide, ceoCard: ceoCard,
    summaryHtml: summaryHtml, runningLowHtml: runningLowHtml, draftOpen: draftOpen, plan: plan };
})();
