/* Street Suya v1.4 — Reports (CEO business report, Accountant financial report: screen, A4 print / PDF, CSV) and the Roles & access matrix.
   Everything is computed on the device from synced data, so reports also work offline ("as of last sync"). */
(function () {
  "use strict";
  var U = window.UI, SS = window.SS, S = window.APP, ACT = window.ACT, CHANGE = window.CHANGE, V = U.V;
  var esc = U.esc, N = U.N;
  function st() { return U.store(); }
  function all(t, fn) { return st().all(t, fn); }
  function get(t, id) { return st().get(t, id); }
  function vs(k, d) { if (S.viewState[k] === undefined) S.viewState[k] = d; return S.viewState[k]; }
  function role() { return S.actor && S.actor.role; }
  function bname(id) { return U.branchName(id); }
  function pc(x) { return x == null ? "—" : (Math.round(x * 10) / 10).toFixed(1) + "%"; }
  function delta(a, b) { var p = SS.pct(a, b); return p == null ? '<span class="muted">—</span>' : '<span class="' + (p >= 0 ? "up" : "down") + '">' + (p >= 0 ? "▲ " : "▼ ") + Math.abs(p) + "%</span>"; }
  function asOf() {
    var s = st().status(), last = s.lastSync || st().getMeta("lastSync");
    return (s.online ? "Live data" : "Offline") + " · as of last sync " + (last ? U.fmtDT(last) : "never") + (s.pending ? " · " + s.pending + " change(s) on this device not synced yet" : "");
  }
  var NUMH = /₦|%|^#$|^(Qty|Orders|Count|Value|Voids|Low \/ out|Shifts closed|Requested|Sent|Received|Short|Change|Revenue change)$/;
  function T(head, rows, opts) {
    opts = opts || {};
    if (!rows.length) return '<p class="muted small">' + (opts.empty || "Nothing in this period.") + "</p>";
    return '<table class="t rt"><tr>' + head.map(function (h) { return "<th" + (NUMH.test(h) ? ' class="num"' : "") + ">" + h + "</th>"; }).join("") + "</tr>" +
      rows.map(function (r) { return "<tr" + (r.cls ? ' class="' + r.cls + '"' : "") + ">" + (r.cells || r).map(function (c, i) { return "<td" + (head[i] && NUMH.test(head[i]) ? ' class="num"' : "") + ">" + (c == null ? "" : c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>";
  }
  function sec(id, title, body) { return '<section class="rsec" id="' + id + '"><h3>' + title + "</h3>" + body + "</section>"; }

  /* ---------- the data both reports use ---------- */
  function gather(from, to, br) {
    var sales = all("sales"), exps = all("expenses"), pos = all("purchase_orders"), bs = U.allBranches().map(function (b) { return b.id; });
    var p = SS.pnl({ sales: sales, expenses: exps, purchases: pos, branch: br, from: from, to: to, branches: bs });
    var pr = SS.prevMonthRange(from, to), prev = SS.pnl({ sales: sales, expenses: exps, purchases: pos, branch: br, from: pr.from, to: pr.to, branches: bs });
    var inS = sales.filter(function (s) { return !s.deleted && (!br || s.branch_id === br) && s.day >= from && s.day <= to; });
    var live = inS.filter(function (s) { return s.status !== "void" && s.status !== "refunded"; });
    return { from: from, to: to, br: br, bs: bs, sales: inS, live: live, pnl: p, prev: prev, prevRange: pr };
  }
  var byName = null;
  function catOf(itemId, name) {
    var m = get("menu_items", itemId);
    if (!m && name) {   // imported old-app lines: match the menu item by name
      if (!byName) { byName = {}; all("menu_items").forEach(function (x) { byName[String(x.name).toLowerCase().trim()] = x; }); }
      m = byName[String(name).toLowerCase().trim()];
    }
    var c = m && get("categories", m.category_id); return c ? c.name : (String(itemId || "").indexOf("legacy") === 0 ? "Imported (not on today's menu)" : "Other");
  }
  function items(live) {
    byName = null;
    var it = {};
    live.forEach(function (s) { (s.lines || []).forEach(function (l) { var k = l.item_id || l.name; var x = it[k] || (it[k] = { name: l.name + (l.variant ? " (" + l.variant + ")" : ""), qty: 0, revenue: 0, cat: catOf(l.item_id, l.name) }); x.qty += +l.qty || 0; x.revenue += (+l.price || 0) * (+l.qty || 0); }); });
    return Object.keys(it).map(function (k) { return it[k]; }).sort(function (a, b) { return b.revenue - a.revenue; });
  }

  /* ======================= REPORTS SCREEN ======================= */
  function reportsView(main) {
    var mayB = SS.REPORTS.business.indexOf(role()) >= 0, mayF = SS.REPORTS.finance.indexOf(role()) >= 0;
    var tabs = []; if (mayB) tabs.push(["business", "📊 Business report"]); if (mayF) tabs.push(["finance", "🧮 Financial report"]);
    if (!tabs.length) { main.innerHTML = '<div class="banner red">Reports are for the CEO, Admin and Accountant.</div>'; return; }
    var tab = vs("rpTab", tabs[0][0]); if (!tabs.some(function (t) { return t[0] === tab; })) tab = S.viewState.rpTab = tabs[0][0];
    var t = U.today(), pre = vs("rpP", "month"), per = SS.period(pre, t, vs("rpF", t.slice(0, 8) + "01"), vs("rpT", t)), br = vs("rpB", "") || null;
    var ctl = '<div class="row wrap rp-ctl no-print"><select class="in" style="width:150px" data-change="rp-p">' + [["today", "Today"], ["week", "This week"], ["month", "This month"], ["last_month", "Last month"], ["custom", "Custom"]].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === pre ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select>" +
      (pre === "custom" ? '<input class="in" type="date" style="width:150px" value="' + per.from + '" data-change="rp-f"><span>to</span><input class="in" type="date" style="width:150px" value="' + per.to + '" data-change="rp-t">' : "") +
      '<select class="in" style="width:170px" data-change="rp-b"><option value="">Utako + Garki</option>' + U.allBranches().map(function (b) { return '<option value="' + b.id + '"' + (b.id === br ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join("") + "</select>" +
      '<span class="grow"></span><button class="btn" data-act="rp-csv">⬇ CSV</button><button class="btn red" data-act="rp-print">🖨 Print / Save as PDF</button></div>';
    var html = tab === "business" ? businessHtml(per, br) : financeHtml(per, br);
    S.viewState.rpLast = { tab: tab, per: per, br: br };
    main.innerHTML = V.pageH("📑 Reports", "Street Suya · " + esc(per.label) + " " + U.fmtDate(per.from) + " – " + U.fmtDate(per.to) + " · " + (br ? esc(bname(br)) : "both branches") + ' · <span class="chip ' + (st().status().online ? "green" : "amber") + '">' + esc(asOf()) + "</span>") +
      V.tabsHtml("rpTab", tabs, tabs[0][0]) + ctl + '<div class="rep" id="rep">' + html + "</div>";
  }
  CHANGE["rp-p"] = function (el) { S.viewState.rpP = el.value; V.rerender(); };
  CHANGE["rp-f"] = function (el) { S.viewState.rpF = el.value; V.rerender(); };
  CHANGE["rp-t"] = function (el) { S.viewState.rpT = el.value; V.rerender(); };
  CHANGE["rp-b"] = function (el) { S.viewState.rpB = el.value; V.rerender(); };
  function docHead(title, per, br) {
    return '<div class="rep-head"><img src="logo.png" alt=""><div class="grow"><div class="rep-kicker">Street Suya · Meats \'R\' Us</div><h2>' + title + '</h2><div class="small">' + esc(per.label) + ": " + U.fmtDate(per.from) + " – " + U.fmtDate(per.to) + " · " + (br ? esc(bname(br)) : "Utako + Garki") +
      '</div></div><div class="small right">Prepared ' + U.fmtDT(U.nowIso()) + "<br>by " + esc(S.actor.full_name || "") + " (" + esc(U.ROLE_LABEL[role()] || "") + ")<br>" + esc(asOf()) + "</div></div>";
  }

  /* ---------- P&L block (both reports) ---------- */
  function plTable(d) {
    var p = d.pnl, q = d.prev, cats = p.byCatList;
    var dir = cats.filter(function (c) { return c.kind !== "indirect"; }), ind = cats.filter(function (c) { return c.kind === "indirect"; });
    function row(label, v, pv, cls, pctv) { return { cls: cls, cells: [label, N(v), pctv != null ? pc(pctv) : "", pv != null ? N(pv) : "", pv != null ? delta(v, pv) : ""] }; }
    var rows = [row("Gross sales (menu prices)", p.grossSales, q.grossSales), row("less discounts", -p.discounts, -q.discounts, "sub"), row("<b>Net revenue</b> (voids excluded)", p.revenue, q.revenue, "strong", p.revenue ? 100 : null)];
    dir.forEach(function (c) { rows.push(row("&nbsp;&nbsp;" + esc(SS.expCatLabel(c.category)) + (c.category === "purchase" ? ' <span class="chip black">From purchase</span>' : ""), -c.amount, null, "sub", p.revenue ? -100 * c.amount / p.revenue : null)); });
    rows.push(row("less <b>direct expenses</b>", -p.direct, -q.direct, "", p.revenue ? -100 * p.direct / p.revenue : null));
    rows.push(row("<b>Gross profit</b>", p.gross, q.gross, "strong", p.grossPct));
    ind.forEach(function (c) { rows.push(row("&nbsp;&nbsp;" + esc(SS.expCatLabel(c.category)), -c.amount, null, "sub", p.revenue ? -100 * c.amount / p.revenue : null)); });
    rows.push(row("less <b>indirect expenses</b>", -p.indirect, -q.indirect, "", p.revenue ? -100 * p.indirect / p.revenue : null));
    rows.push(row("<b>Net profit</b>", p.net, q.net, "strong total", p.netPct));
    return T(["", "₦ this period", "% of revenue", "₦ month before", "Change"], rows) +
      '<div class="small muted mt8">Only approved or paid expenses count; ' + p.pending.length + " awaiting approval (" + N(p.pendingTotal) + ") are listed separately. Month before = " + U.fmtDate(d.prevRange.from) + " – " + U.fmtDate(d.prevRange.to) + ". Voids: " + p.voidCount + " (" + N(p.voids) + ")." +
      (p.legacy ? " Includes " + p.legacy + " sales imported from the old app." : "") + (d.br ? " Shared bills count at this branch's split." : "") + "</div>";
  }

  /* ======================= CEO BUSINESS REPORT ======================= */
  function businessHtml(per, br) {
    var d = gather(per.from, per.to, br), p = d.pnl, bs = U.allBranches().filter(function (b) { return !br || b.id === br; });
    var it = items(d.live);
    var byB = bs.map(function (b) {
      var ss = d.sales.filter(function (s) { return s.branch_id === b.id; }), lv = ss.filter(function (s) { return s.status !== "void" && s.status !== "refunded"; });
      var rev = lv.reduce(function (a, s) { return a + +s.total; }, 0), disc = lv.reduce(function (a, s) { return a + (+s.discount || 0); }, 0), vd = ss.filter(function (s) { return s.status === "void" || s.status === "refunded"; });
      return { b: b, orders: lv.length, rev: rev, disc: disc, voids: vd.length, voidV: vd.reduce(function (a, s) { return a + +s.total; }, 0), gross: rev + disc };
    });
    var days = {}; d.live.forEach(function (s) { (days[s.day] = days[s.day] || {})[s.branch_id] = ((days[s.day] || {})[s.branch_id] || 0) + +s.total; });
    var dayKeys = Object.keys(days).sort();
    var cats = {}; it.forEach(function (x) { var c = cats[x.cat] || (cats[x.cat] = { qty: 0, revenue: 0 }); c.qty += x.qty; c.revenue += x.revenue; });
    var meth = {}; d.live.forEach(function (s) { (s.payments || []).forEach(function (pm) { meth[pm.method] = (meth[pm.method] || 0) + (+pm.amount || 0); }); });
    var vds = d.sales.filter(function (s) { return s.status === "void" || s.status === "refunded" || (+s.discount || 0) > 0; });
    // cashiers
    var cs = {}; d.sales.forEach(function (s) { var k = s.staff_id || ("note:" + (s.note || "Imported")); var c = cs[k] || (cs[k] = { name: s.staff_id ? U.memberName(s.staff_id) : (s.note || "Imported (old app)"), orders: 0, rev: 0, voids: 0, disc: 0 });
      if (s.status === "void" || s.status === "refunded") c.voids++; else { c.orders++; c.rev += +s.total; c.disc += +s.discount || 0; } });
    var shifts = all("shifts", function (s) { return (!br || s.branch_id === br) && s.opened_at && SS.lagosDay(s.opened_at) >= per.from && SS.lagosDay(s.opened_at) <= per.to; }).sort(function (a, b) { return a.opened_at < b.opened_at ? 1 : -1; });
    // stock
    var moves = all("stock_moves"), costs = V.costs(), ings = all("ingredients"), lv = all("reorder_levels");
    var stock = bs.map(function (b) { var low = SS.lowStock(moves, b.id, ings, lv); return { b: b, value: SS.stockValue(moves, b.id, costs), low: low }; });
    var waste = moves.filter(function (m) { return !m.deleted && m.kind === "waste" && (!br || m.branch_id === br) && m.day >= per.from && m.day <= per.to; });
    var wasteV = waste.reduce(function (a, m) { return a + Math.abs(+m.qty) * (costs[m.ingredient_id] || 0); }, 0);
    var trf = all("transfers", function (t) { return (!br || t.branch_id === br || t.from_branch === br) && (SS.lagosDay(t.requested_at || t.created_at) >= per.from && SS.lagosDay(t.requested_at || t.created_at) <= per.to); });
    var trRows = []; trf.forEach(function (t) { (t.lines || []).forEach(function (l) { var sh = l.sent_qty != null && l.received_qty != null ? SS.round(+l.sent_qty - +l.received_qty, 3) : null; trRows.push([esc(t.number), esc(bname(t.from_branch)) + " → " + esc(bname(t.branch_id)), esc(U.ing(l.ingredient_id).name), SS.qtyFmt(l.req_qty || 0), l.sent_qty != null ? SS.qtyFmt(l.sent_qty) : "—", l.received_qty != null ? SS.qtyFmt(l.received_qty) : "—", sh ? '<b class="down">' + SS.qtyFmt(sh) + "</b>" : "0", esc(t.status)]); }); });
    // purchases pipeline
    var pos = all("purchase_orders", function (x) { return !x.deleted && (!br || x.branch_id === br); });
    var pipe = {}; pos.forEach(function (x) { var k = x.status; var y = pipe[k] || (pipe[k] = { n: 0, est: 0, act: 0 }); y.n++; y.est += +x.total || 0; y.act += +x.actual_total || 0; });
    var posIn = pos.filter(function (x) { var dd = SS.lagosDay(x.raised_at || x.created_at); return dd >= per.from && dd <= per.to; });
    // QA
    var qc = all("qa_checks", function (q) { return !q.deleted && (!br || q.branch_id === br) && q.day >= per.from && q.day <= per.to; });
    var qPass = qc.filter(function (q) { return q.result === "pass"; }).length, qFail = qc.filter(function (q) { return q.result === "fail"; }).length;
    var ncrs = all("qa_ncrs", function (n) { return !n.deleted && (!br || n.branch_id === br); });
    var ncrNew = ncrs.filter(function (n) { var dd = SS.lagosDay(n.raised_at || n.created_at); return dd >= per.from && dd <= per.to; }), ncrOpen = ncrs.filter(function (n) { return n.status !== "closed"; });
    // cards
    var tx = all("card_txns", function (x) { return !x.deleted && (!br || x.branch_id === br) && x.day >= per.from && x.day <= per.to; });
    var cardsNew = all("cards", function (c) { var dd = SS.lagosDay(c.issued_at || c.created_at); return dd >= per.from && dd <= per.to && (!br || c.issued_branch === br); });
    var bal = all("card_txns").reduce(function (a, x) { return a + (x.deleted ? 0 : +x.amount); }, 0);
    var top = tx.filter(function (x) { return x.kind === "topup"; }).reduce(function (a, x) { return a + +x.amount; }, 0), red = tx.filter(function (x) { return x.kind === "redeem"; }).reduce(function (a, x) { return a - +x.amount; }, 0);
    var heads = SS.headlines({ pnl: p, prev: d.prev, topItem: it[0], branchRev: byB.reduce(function (a, x) { a[x.b.name] = x.rev; return a; }, {}), lowCount: stock.reduce(function (a, x) { return a + x.low.length; }, 0), qaFail: qFail, ncrOpen: ncrOpen.length,
      shortTransfers: trf.filter(function (t) { return t.discrepancy; }).length });
    var maxDay = Math.max.apply(null, dayKeys.map(function (k) { return Object.keys(days[k]).reduce(function (a, b) { return a + days[k][b]; }, 0); }).concat([1]));
    return docHead("CEO business report", per, br) +
      sec("r-head", "📰 Headlines", '<ul class="heads">' + heads.map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("") + "</ul>") +
      '<div class="grid4 rk">' + V.kpi("Net revenue", N(p.revenue), p.orders + " orders · " + delta(p.revenue, d.prev.revenue) + " vs month before", "var(--red)") + V.kpi("Gross profit", N(p.gross), pc(p.grossPct) + " margin", "var(--green)") +
        V.kpi("Net profit", N(p.net), pc(p.netPct) + " margin", p.net >= 0 ? "#0EA5E9" : "var(--red)") + V.kpi("Awaiting approval", N(p.pendingTotal), p.pending.length + " expenses not counted", "var(--amber)") + "</div>" +
      sec("r-sales", "💰 Sales and net revenue by branch", T(["Branch", "Orders", "Gross ₦", "Discounts ₦", "Voids", "Net revenue ₦", "Avg ticket ₦"], byB.map(function (x) { return [esc(x.b.name), x.orders, N(x.gross), N(x.disc), x.voids + " (" + N(x.voidV) + ")", "<b>" + N(x.rev) + "</b>", N(x.orders ? x.rev / x.orders : 0)]; })) +
        (dayKeys.length ? '<div class="rbars">' + dayKeys.map(function (k) { var tot = Object.keys(days[k]).reduce(function (a, b) { return a + days[k][b]; }, 0); return '<div class="rb" title="' + esc(k + " " + N(tot)) + '">' + bs.map(function (b) { return '<i style="height:' + (100 * (days[k][b.id] || 0) / maxDay) + "%;background:" + (V.BCOL[b.id] || "#7C3AED") + '"></i>'; }).join("") + "<span>" + k.slice(8) + "</span></div>"; }).join("") + "</div>" : "") +
        T(["Day"].concat(bs.map(function (b) { return esc(b.name) + " ₦"; })).concat(bs.length > 1 ? ["Both ₦"] : []), dayKeys.map(function (k) { var r = [U.fmtDate(k)].concat(bs.map(function (b) { return N(days[k][b.id] || 0); })); if (bs.length > 1) r.push("<b>" + N(bs.reduce(function (a, b) { return a + (days[k][b.id] || 0); }, 0)) + "</b>"); return r; }), { empty: "No sales in this period." })) +
      '<div class="grid2">' + sec("r-top", "🏆 Top items", T(["#", "Item", "Qty", "Revenue ₦"], it.slice(0, 10).map(function (x, i) { return [i + 1, esc(x.name), x.qty, N(x.revenue)]; }))) +
        sec("r-bottom", "🐢 Bottom items (sold least)", T(["Item", "Qty", "Revenue ₦"], it.slice(-5).reverse().map(function (x) { return [esc(x.name), x.qty, N(x.revenue)]; }))) + "</div>" +
      '<div class="grid2">' + sec("r-cat", "🍽️ Sales by category", T(["Category", "Qty", "Revenue ₦", "% of sales"], Object.keys(cats).sort(function (a, b) { return cats[b].revenue - cats[a].revenue; }).map(function (k) { return [esc(k), cats[k].qty, N(cats[k].revenue), pc(p.grossSales ? 100 * cats[k].revenue / p.grossSales : 0)]; }))) +
        sec("r-pay", "💳 Sales by payment method", T(["Method", "Amount ₦", "% of sales"], Object.keys(meth).sort(function (a, b) { return meth[b] - meth[a]; }).map(function (k) { return [esc(SS.METHOD_LABEL[k] || k), N(meth[k]), pc(p.revenue ? 100 * meth[k] / p.revenue : 0)]; }))) + "</div>" +
      sec("r-void", "🧾 Voids and discounts (who approved)", T(["Receipt", "Branch", "Day", "What", "Amount ₦", "Reason", "Approved by"], vds.map(function (s) { var v = s.status === "void" || s.status === "refunded";
        return [esc(s.number), esc(bname(s.branch_id)), U.fmtDate(s.day), v ? '<span class="chip red">' + esc(s.status) + "</span>" : '<span class="chip yellow">discount</span>', N(v ? s.total : s.discount), esc(v ? s.void_reason : s.discount_reason), esc(U.memberName(v ? s.void_by : s.discount_by) || "—")]; }), { empty: "No voids or discounts in this period." })) +
      sec("r-staff", "👤 Cashier and shift performance", T(["Staff", "Orders", "Revenue ₦", "Avg ticket ₦", "Discounts ₦", "Voids"], Object.keys(cs).map(function (k) { return cs[k]; }).sort(function (a, b) { return b.rev - a.rev; }).map(function (c) { return [esc(c.name), c.orders, N(c.rev), N(c.orders ? c.rev / c.orders : 0), N(c.disc), c.voids]; })) +
        T(["Opened", "Branch · till", "By", "Status", "Expected ₦", "Counted ₦", "Variance ₦"], shifts.map(function (s) { return [U.fmtDT(s.opened_at), esc(bname(s.branch_id)) + " · " + esc(s.till), esc(U.memberName(s.opened_by)), esc(s.status), s.status === "closed" ? N(s.expected_cash) : "open", s.status === "closed" ? N(s.counted_cash) : "", s.status === "closed" ? '<span class="' + (+s.variance < 0 ? "down" : "") + '">' + N(s.variance) + "</span>" : ""]; }), { empty: "No shifts in this period." })) +
      sec("r-stock", "📦 Stock position, low stock, wastage and transfers", T(["Branch", "Stock value ₦", "Low / out", "Items"], stock.map(function (x) { return [esc(x.b.name), N(x.value), x.low.length, esc(x.low.slice(0, 8).map(function (l) { return l.ingredient.name + " " + SS.qtyFmt(l.qty, l.ingredient.unit); }).join(", "))]; })) +
        '<div class="small mt8">Wastage in period: <b>' + waste.length + "</b> entries, about <b>" + N(wasteV) + "</b> at latest cost.</div>" +
        T(["Transfer", "Route", "Item", "Requested", "Sent", "Received", "Short", "Status"], trRows, { empty: "No transfers Utako → Garki in this period." })) +
      sec("r-po", "🚚 Purchases pipeline", T(["Stage", "Count", "Estimate ₦", "Actual ₦"], SS.PO_FLOW.concat(["declined", "qa_failed", "cancelled"]).filter(function (k) { return pipe[k]; }).map(function (k) { return [esc(SS.PO_LABEL[k] || k), pipe[k].n, N(pipe[k].est), N(pipe[k].act)]; }), { empty: "No purchase lists yet." }) +
        '<div class="small mt8">' + posIn.length + " list(s) raised in this period; " + pos.filter(function (x) { return x.shortfall; }).length + " arrived short overall.</div>") +
      '<div class="grid2">' + sec("r-qa", "✅ QA pass / fail and NCRs", T(["", "Count"], [["Checks passed", qPass], ["Checks failed", qFail], ["NCRs raised in period", ncrNew.length], ["NCRs open now", ncrOpen.length]])) +
        sec("r-cards", "💳 Membership cards", T(["", "Value"], [["Cards issued", cardsNew.length], ["Top-ups ₦", N(top)], ["Redeemed ₦", N(red)], ["Balance on all cards now ₦", N(bal)]])) + "</div>" +
      sec("r-pl", "🧮 Profit and loss summary", plTable(d)) +
      '<div class="page-break"></div>' + sec("r-access", "🔐 Appendix: roles and access", accessHtml(true));
  }

  /* ======================= ACCOUNTANT FINANCIAL REPORT ======================= */
  function financeHtml(per, br) {
    var d = gather(per.from, per.to, br), p = d.pnl, bs = U.allBranches();
    var shared = p.lines.filter(function (e) { return e.shared; });
    // reconciliation per branch: sales by method vs shift cash counts
    var rec = bs.filter(function (b) { return !br || b.id === br; }).map(function (b) {
      var lv = d.live.filter(function (s) { return s.branch_id === b.id; }), m = { cash: 0, transfer: 0, card: 0, member: 0 };
      lv.forEach(function (s) { (s.payments || []).forEach(function (x) { m[x.method] = (m[x.method] || 0) + (+x.amount || 0); }); });
      var sh = all("shifts", function (s) { return s.branch_id === b.id && s.status === "closed" && s.closed_at && SS.lagosDay(s.closed_at) >= per.from && SS.lagosDay(s.closed_at) <= per.to; });
      var exp = sh.reduce(function (a, s) { return a + (+s.expected_cash || 0); }, 0), cnt = sh.reduce(function (a, s) { return a + (+s.counted_cash || 0); }, 0), fl = sh.reduce(function (a, s) { return a + (+s.opening_float || 0); }, 0);
      var topCash = all("card_txns", function (x) { return x.branch_id === b.id && x.kind === "topup" && x.method === "cash" && x.day >= per.from && x.day <= per.to; }).reduce(function (a, x) { return a + +x.amount; }, 0);
      var tillExp = all("expenses", function (e) { return e.branch_id === b.id && e.method === "cash" && e.shift_id && e.status !== "cancelled" && e.day >= per.from && e.day <= per.to; }).reduce(function (a, e) { return a + +e.amount; }, 0);
      var legacyCash = lv.filter(function (s) { return s.source === "legacy"; }).reduce(function (a, s) { return a + (s.payments || []).filter(function (x) { return x.method === "cash"; }).reduce(function (q, x) { return q + +x.amount; }, 0); }, 0);
      return { b: b, m: m, shifts: sh.length, exp: exp, cnt: cnt, fl: fl, topCash: topCash, tillExp: tillExp, legacyCash: legacyCash };
    });
    // 6 calendar months ending with the report month
    var months = [], end = per.to.slice(0, 7);
    for (var i = 5; i >= 0; i--) { var y = +end.slice(0, 4), mo = +end.slice(5, 7) - i; while (mo < 1) { mo += 12; y--; } var k = y + "-" + String(mo).padStart(2, "0"); months.push(k); }
    var mrows = months.map(function (k) { var last = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate(); var x = SS.pnl({ sales: all("sales"), expenses: all("expenses"), purchases: all("purchase_orders"), branch: br, from: k + "-01", to: k + "-" + String(last).padStart(2, "0") }); return { k: k, x: x }; });
    return docHead("Financial report", per, br) +
      '<div class="grid4 rk">' + V.kpi("Net revenue", N(p.revenue), delta(p.revenue, d.prev.revenue) + " vs month before", "var(--red)") + V.kpi("Gross profit", N(p.gross), pc(p.grossPct) + " gross margin", "var(--green)") +
        V.kpi("Net profit", N(p.net), pc(p.netPct) + " net margin", p.net >= 0 ? "#0EA5E9" : "var(--red)") + V.kpi("Unpaid / pending", N(p.unpaidTotal) + " / " + N(p.pendingTotal), p.unpaid.length + " approved unpaid · " + p.pending.length + " awaiting approval", "var(--amber)") + "</div>" +
      sec("f-pl", "🧮 Profit and loss", plTable(d)) +
      '<div class="grid2">' + sec("f-cat", "📊 Expenses by category", T(["Category", "Kind", "Count", "Amount ₦", "% of revenue"], p.byCatList.map(function (c) { return [esc(SS.expCatLabel(c.category)), c.kind, c.count, N(c.amount), pc(p.revenue ? 100 * c.amount / p.revenue : null)]; }), { empty: "No approved expenses in this period." })) +
        sec("f-br", "📍 By branch (shared bills split)", T(["Branch", "Revenue ₦", "Direct ₦", "Gross ₦", "Indirect ₦", "Net ₦"], bs.filter(function (b) { return !br || b.id === br; }).map(function (b) { var x = p.byBranch[b.id] || {}; return [esc(b.name), N(x.revenue), N(x.direct), N(x.gross), N(x.indirect), "<b>" + N(x.net) + "</b>"]; }))) + "</div>" +
      sec("f-shared", "🤝 Shared bills and their split", T(["Expense", "Category", "Amount ₦"].concat(bs.map(function (b) { return esc(b.name) + " share ₦"; })), shared.map(function (e) { return [esc(e.number) + '<div class="tiny muted">' + esc(e.description || "") + "</div>", esc(SS.expCatLabel(e.category)), N(e.amount)].concat(bs.map(function (b) { return N(SS.expShare(e, b.id)) + ' <span class="tiny muted">' + (+((e.split || {})[b.id]) || 0) + "%</span>"; })); }), { empty: "No shared bills in this period." })) +
      sec("f-rec", "💵 Cash, transfer and card reconciliation", T(["Branch", "Cash sales ₦", "Transfer ₦", "POS card ₦", "Member card ₦", "Shifts closed", "Expected cash ₦", "Counted cash ₦", "Variance ₦"], rec.map(function (r) {
        return [esc(r.b.name), N(r.m.cash), N(r.m.transfer), N(r.m.card), N(r.m.member || 0), r.shifts, N(r.exp), N(r.cnt), '<b class="' + (r.cnt - r.exp < 0 ? "down" : "") + '">' + N(r.cnt - r.exp) + "</b>"]; })) +
        '<div class="small muted mt8">Expected cash per shift = opening float + cash sales + cash card top-ups − cash expenses paid from the till. In this period: floats ' + N(rec.reduce(function (a, r) { return a + r.fl; }, 0)) + ", cash top-ups " + N(rec.reduce(function (a, r) { return a + r.topCash; }, 0)) + ", till-paid expenses " + N(rec.reduce(function (a, r) { return a + r.tillExp; }, 0)) +
        (rec.some(function (r) { return r.legacyCash; }) ? ". Imported old-app sales (" + N(rec.reduce(function (a, r) { return a + r.legacyCash; }, 0)) + " cash) have no shift counts." : ".") + " Transfers and POS card takings should match the bank / POS terminal statements for the same days.</div>") +
      sec("f-pend", "⏳ Awaiting approval (not counted)", T(["Expense", "Date", "Kind", "Category", "Branch", "Recorded by", "Amount ₦"], p.pending.map(function (e) { return [esc(e.number), U.fmtDate(e.day), e.kind, esc(SS.expCatLabel(e.category)), e.shared ? "Shared" : esc(bname(e.branch_id)), esc(U.memberName(e.recorded_by)), N(br ? SS.expShare(e, br) : e.amount)]; }), { empty: "Nothing awaiting approval." })) +
      sec("f-unpaid", "💳 Approved, not paid yet", T(["Expense", "Date", "Category", "Payee", "Approved by", "Amount ₦"], p.unpaid.map(function (e) { return [esc(e.number), U.fmtDate(e.day), esc(SS.expCatLabel(e.category)), esc(e.payee || ""), esc(U.memberName(e.decision_by)), N(br ? SS.expShare(e, br) : e.amount)]; }), { empty: "Everything approved has been paid." })) +
      sec("f-mom", "📅 Month on month", T(["Month", "Net revenue ₦", "Direct ₦", "Gross ₦", "Gross %", "Indirect ₦", "Net ₦", "Net %", "Revenue change"], mrows.map(function (r, i) { var x = r.x; return [new Date(r.k + "-15T12:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric" }), N(x.revenue), N(x.direct), N(x.gross), pc(x.grossPct), N(x.indirect), "<b>" + N(x.net) + "</b>", pc(x.netPct), i ? delta(x.revenue, mrows[i - 1].x.revenue) : ""]; })));
  }

  /* ---------- print / CSV ---------- */
  ACT["rp-print"] = function () {
    var r = document.getElementById("rep"); if (!r) return;
    U.printHtml('<div class="rep rep-print">' + r.innerHTML + "</div>");
  };
  ACT["rp-csv"] = function () {
    var r = document.getElementById("rep"), last = S.viewState.rpLast || {}; if (!r) return;
    var rows = [["Street Suya " + (last.tab === "business" ? "CEO business report" : "Financial report"), last.per ? last.per.from + " to " + last.per.to : "", last.br ? bname(last.br) : "Utako + Garki", asOf()]];
    Array.prototype.forEach.call(r.querySelectorAll("section.rsec"), function (sct) {
      rows.push([]); rows.push([(sct.querySelector("h3") || {}).textContent || ""]);
      Array.prototype.forEach.call(sct.querySelectorAll("li"), function (li) { rows.push([li.textContent]); });
      Array.prototype.forEach.call(sct.querySelectorAll("table"), function (tb) { Array.prototype.forEach.call(tb.rows, function (tr) { rows.push(Array.prototype.map.call(tr.cells, function (c) { return c.textContent.replace(/\s+/g, " ").trim(); })); }); rows.push([]); });
    });
    V.download("street-suya-" + (last.tab === "business" ? "business" : "financial") + "-report-" + (last.per ? last.per.from + "-to-" + last.per.to : U.today()) + ".csv", SS.csv(rows));
  };

  /* ======================= ROLES & ACCESS ======================= */
  var LV = { Full: "full", Approve: "appr", Record: "rec", View: "view", None: "none" }, AB = { Full: "Full", Approve: "Appr", Record: "Rec", View: "View", None: "—" };
  function accessHtml(compact) {
    var m = SS.accessMatrix(), acts = SS.ACCESS_ACTIONS, groups = [];
    acts.forEach(function (a) { if (groups.indexOf(a.group) < 0) groups.push(a.group); });
    return '<div class="acc-legend small"><span class="lv full">Full</span> does it and approves it · <span class="lv appr">Appr</span> Approve: decides on others\' entries · <span class="lv rec">Rec</span> Record: enters it · <span class="lv view">View</span> sees it · <span class="lv none">—</span> None: no access. <span class="muted">Built from the same rules the server enforces' + (compact ? "" : " (checked live below)") + ". * = rule note.</span></div>" +
      '<div class="acc-wrap"><table class="acc"><tr><th class="acc-role">Role</th>' + acts.map(function (a) { return '<th title="' + esc(a.group) + '"><span>' + esc(a.label) + (a.server === false ? " †" : "") + "</span></th>"; }).join("") + "</tr>" +
      SS.ROLES.map(function (r) { return '<tr><th class="acc-role">' + esc(U.ROLE_LABEL[r]) + "</th>" + acts.map(function (a) { var L = m[r][a.id], n = a.note && (a.note[r] || (L !== "None" && L !== "View" && a.note.all)); return '<td class="lv ' + LV[L] + '" data-l="' + L + '"' + (n ? ' title="' + esc(n) + '"' : "") + ">" + AB[L] + (n ? "*" : "") + "</td>"; }).join("") + "</tr>"; }).join("") + "</table></div>" +
      '<div class="small muted mt8">† screen gated in the app; the data behind it is protected per branch by the server. Notes: ' + acts.filter(function (a) { return a.note; }).map(function (a) { return "<b>" + esc(a.label) + "</b>: " + Object.keys(a.note).map(function (k) { return (k === "all" ? "everyone" : esc(U.ROLE_LABEL[k])) + " " + esc(a.note[k]); }).join("; "); }).join(" · ") + ".</div>" +
      '<table class="t rt mt8"><tr><th>Role</th><th>What they do</th></tr>' + SS.ROLES.map(function (r) { return "<tr><td><b>" + esc(U.ROLE_LABEL[r]) + "</b></td><td>" + esc(SS.ROLE_DESC[r]) + "</td></tr>"; }).join("") + "</table>";
  }
  function accessView(main) {
    var chk = S.viewState.accChk;
    main.innerHTML = V.pageH("🔐 Roles & access", "Who can open and do what in Street Suya. Admin, CEO, Accountant and Managers can read this page; Admin/CEO/Accountant and Managers change people's roles on the Staff screen.",
      '<div class="row"><button class="btn" data-act="go" data-v="staff">👥 Staff</button><button class="btn red" data-act="acc-check">Check against the server</button></div>') +
      (chk ? (chk.error ? '<div class="banner amber">' + esc(chk.error) + "</div>" : chk.diff.length ? '<div class="banner red">The server enforces something different in ' + chk.diff.length + " place(s): " + esc(chk.diff.map(function (x) { return U.ROLE_LABEL[x.role] + " · " + x.action + ": app " + x.app + ", server " + x.server; }).join("; ")) + "</div>"
        : '<div class="banner green">✓ Checked ' + U.fmtDT(chk.at) + ": every cell matches what the server enforces.</div>") : "") +
      '<div class="card">' + accessHtml(false) + "</div>";
  }
  ACT["acc-check"] = async function () {
    if (!navigator.onLine) { S.viewState.accChk = { error: "Offline: the check needs internet. The matrix shown is the app's copy of the rules.", at: U.nowIso() }; return V.rerender(); }
    var r = await st().sb.rpc("access_matrix");
    S.viewState.accChk = r.error ? { error: r.error.message, at: U.nowIso() } : { diff: SS.accessDiff(r.data), at: U.nowIso() };
    V.rerender();
  };

  window.VIEWS.reports = reportsView;
  window.VIEWS.access = accessView;
  window.REPORTS = { businessHtml: businessHtml, financeHtml: financeHtml, accessHtml: accessHtml };
})();
