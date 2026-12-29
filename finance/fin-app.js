/* Meats R Us Finance — screens. Reads the snapshot (FIN.S) from fin_load(); every change is one fin_push op that the database
   re-checks (roles, no self-approval, balances). Buttons follow the server's permission answer (fin_join → can). */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var TZ = "Africa/Lagos";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ic(id) { return '<svg class="ic"><use href="#' + id + '"/></svg>'; }
  function num(v) { return Number(v || 0); }
  function r2(v) { return Math.round(num(v) * 100) / 100; }
  function naira(v, kobo) { var n = num(v), whole = Math.abs(n - Math.round(n)) < 0.005; return (n < 0 ? "−" : "") + "₦" + Math.abs(n).toLocaleString("en-NG", { minimumFractionDigits: whole && !kobo ? 0 : 2, maximumFractionDigits: 2 }); }
  function nshort(v) { var n = num(v), a = Math.abs(n), s = n < 0 ? "−" : ""; if (a >= 1e9) return s + "₦" + (a / 1e9).toFixed(1).replace(/\.0$/, "") + "bn"; if (a >= 1e6) return s + "₦" + (a / 1e6).toFixed(1).replace(/\.0$/, "") + "m"; if (a >= 1e3) return s + "₦" + Math.round(a / 1e3) + "k"; return s + "₦" + Math.round(a); }
  function qty(v) { return num(v).toLocaleString("en-NG", { maximumFractionDigits: 3 }); }
  function dt(t) { if (!t) return ""; return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(t)) + " WAT"; }
  function dshort(d) { if (!d) return ""; var x = new Date(String(d).length === 10 ? d + "T12:00:00Z" : d); return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" }).format(x); }
  function today() { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); }
  function addDays(d, n) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function daysBetween(a, b) { return Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5); }
  function monthKey(d) { return String(d).slice(0, 7); }
  function monthName(k, long) { var x = new Date(k + "-15T12:00:00Z"); return new Intl.DateTimeFormat("en-GB", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit" }).format(x).replace(" ", long ? " " : " '"); }
  function monthStart(d) { return String(d).slice(0, 8) + "01"; }
  function monthEnd(d) { var x = new Date(String(d).slice(0, 7) + "-01T12:00:00Z"); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(0); return x.toISOString().slice(0, 10); }
  function prevMonth(d) { var x = new Date(String(d).slice(0, 7) + "-01T12:00:00Z"); x.setUTCMonth(x.getUTCMonth() - 1); return x.toISOString().slice(0, 10); }
  function pctChg(a, b) { if (!b) return null; return (a - b) / Math.abs(b) * 100; }
  function toast(t, kind) { var el = $("#toast"); el.className = "toast" + (kind ? " toast--" + kind : ""); el.textContent = t; clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.add("hidden"); }, kind === "err" ? 7000 : 3800); }
  function S() { return FIN.S; }
  function can(a) { var s = S(); return !!(s && s.me && s.me.can && s.me.can[a]); }
  function roles() { var s = S(); return (s && s.me && s.me.roles) || []; }
  function meId() { return S() && S().me && S().me.user_id; }
  function list(k) { return (S() && S()[k]) || []; }
  function byId(k, id) { return list(k).find(function (x) { return x.id === id; }) || null; }
  function cust(id) { return byId("customers", id); }
  function custName(id) { var c = cust(id); return c ? c.name : "—"; }
  function spName(id) { var s = byId("salespeople", id); return s ? s.name : ""; }
  function moneyName(id) { var m = byId("money_accounts", id); return m ? m.name : id || "—"; }
  function accName(code) { var a = list("accounts").find(function (x) { return x.code === code; }); return a ? a.name : code; }
  function vendName(id) { var v = list("vendors").find(function (x) { return x.id === id; }); return v ? v.name : ""; }
  var ROLE_LABEL = { admin: "Admin", ceo: "CEO", accountant: "Accountant", sales: "Sales / Invoicing" };
  var INV_ST = { draft: "Draft", posted: "Sent", part_paid: "Part-paid", paid: "Paid", cancelled: "Cancelled", awaiting_approval: "Waiting for CEO", rejected: "Rejected" };
  function stChip(st, label) { return '<span class="st st-' + esc(st) + '">' + esc(label || st) + "</span>"; }
  function isOverdue(i) { return i.kind === "invoice" && (i.status === "posted" || i.status === "part_paid") && i.due_date && i.due_date < today() && num(i.due) > 0.005; }
  function invChip(i) { return stChip(i.status, INV_ST[i.status] || i.status) + (isOverdue(i) ? " " + stChip("overdue", "Overdue " + daysBetween(i.due_date, today()) + "d") : ""); }
  function bucket(due) { var d = daysBetween(due, today()); return d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4; }
  var BUCKETS = ["Not due yet", "1–30 days late", "31–60 days late", "61–90 days late", "Over 90 days late"];
  function sorted(arr, f) { return arr.slice().sort(f); }
  function csvCell(v) { var s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function downloadCSV(name, rows) {
    var b = new Blob(["\ufeff" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ================= ledger maths (posted entries only) =================
  function postedJ() { return list("journals").filter(function (j) { return j.status === "posted"; }); }
  function accType(code) { var a = list("accounts").find(function (x) { return x.code === code; }); return a ? a.type : ""; }
  function accGrp(code) { var a = list("accounts").find(function (x) { return x.code === code; }); return a ? a.grp : ""; }
  // net movement (debit − credit) per account for jdate in [from, to] (either may be null)
  function movement(from, to) {
    var m = {};
    postedJ().forEach(function (j) {
      if ((from && j.date < from) || (to && j.date > to)) return;
      (j.lines || []).forEach(function (l) { m[l[1]] = (m[l[1]] || 0) + num(l[2]) - num(l[3]); });
    });
    return m;
  }
  function pnl(from, to) {
    var m = movement(from, to), o = { sales: 0, returns: 0, other: 0, cogs: 0, opex: 0, byAcc: {} };
    Object.keys(m).forEach(function (c) {
      var t = accType(c), g = accGrp(c);
      if (t === "income") { var v = -m[c]; o.byAcc[c] = v; if (g === "contra_income") o.returns += -v; else if (g === "other_income") o.other += v; else o.sales += v; }
      else if (t === "expense") { o.byAcc[c] = m[c]; if (g === "cogs") o.cogs += m[c]; else o.opex += m[c]; }
    });
    o.income = o.sales - o.returns + o.other; o.netSales = o.sales - o.returns;
    o.gross = o.netSales - o.cogs; o.expenses = o.cogs + o.opex; o.profit = o.income - o.expenses;
    return o;
  }
  function balances(to) { return movement(null, to); }
  function moneyBal(id, to) { var m = byId("money_accounts", id); if (!m) return 0; if (!to && m.balance != null) return num(m.balance); return num(balances(to)[m.code]); }
  function moneyTotal(to) { return list("money_accounts").reduce(function (s, m) { return s + moneyBal(m.id, to); }, 0); }
  function receivable(to) { return num(balances(to)["1100"]); }
  function payables(to) { var b = balances(to); return -num(b["2000"]) - num(b["2100"]); }
  // invoices (posted / part / paid) net of credit notes, for sales tables
  function salesRows(from, to) {
    var rows = [];
    list("invoices").forEach(function (i) {
      if (["posted", "part_paid", "paid"].indexOf(i.status) < 0) return;
      if ((from && i.invoice_date < from) || (to && i.invoice_date > to)) return;
      var sign = i.kind === "credit_note" ? -1 : 1;
      list("lines").filter(function (l) { return l.invoice_id === i.id; }).forEach(function (l) {
        rows.push({ inv: i, line: l, customer: custName(i.customer_id), salesperson: spName(i.salesperson_id) || "Not set", product: l.description, amount: sign * num(l.amount), qty: sign * num(l.qty) });
      });
    });
    return rows;
  }
  function groupSum(rows, key) {
    var m = {}; rows.forEach(function (r) { var k = r[key] || "—"; m[k] = (m[k] || 0) + r.amount; });
    return Object.keys(m).map(function (k) { return { name: k, amount: m[k] }; }).sort(function (a, b) { return b.amount - a.amount; });
  }
  function openInvoices() { return list("invoices").filter(function (i) { return i.kind === "invoice" && (i.status === "posted" || i.status === "part_paid") && num(i.due) > 0.005; }); }
  function poBillsOpen() { return list("po_bills").filter(function (b) { return !b.is_paid; }); }
  function billsOpen() { return list("bills").filter(function (b) { return b.status === "open" || b.status === "part_paid"; }); }
  function suyaSum(from, to, branch) {
    var su = S().suya || { sales: [], expenses: [] }, s = 0, n = 0, e = 0;
    (su.sales || []).forEach(function (d) { if (d.day >= from && d.day <= to && (!branch || d.branch === branch)) { s += num(d.total); n += num(d.orders); } });
    (su.expenses || []).forEach(function (d) { if (d.day >= from && d.day <= to && (!branch || d.branch === branch)) e += num(d.amount); });
    return { sales: s, orders: n, expenses: e };
  }

  // ================= business health (last 90 days) =================
  function health() {
    var t = today(), f = addDays(t, -89), p = pnl(f, t), b = balances(t), o = [];
    var cur = moneyTotal() + num(b["1100"]) + num(b["1200"]) + num(b["1300"]);
    var liab = -num(b["2000"]) - num(b["2100"]) - num(b["2200"]) - num(b["2300"]);
    var cashOut = p.expenses / 3;
    function band(v, g, a, higherBetter) { if (v == null || !isFinite(v)) return "none"; return higherBetter ? (v >= g ? "green" : v >= a ? "amber" : "red") : (v <= g ? "green" : v <= a ? "amber" : "red"); }
    var gm = p.netSales > 0 ? p.gross / p.netSales * 100 : null;
    o.push({ key: "gross", name: "Gross margin", v: gm, fmt: gm == null ? "—" : gm.toFixed(1) + "%", st: band(gm, 30, 15, true), max: 60,
      plain: "Of every ₦100 we sell, how much is left after paying for the meat and goods.", tip: "Green 30%+, amber 15–30%, red below 15%." });
    var nm = p.income > 0 ? p.profit / p.income * 100 : null;
    o.push({ key: "net", name: "Net margin", v: nm, fmt: nm == null ? "—" : nm.toFixed(1) + "%", st: band(nm, 10, 0, true), max: 30,
      plain: "Of every ₦100 we earn, how much is profit after ALL costs.", tip: "Green 10%+, amber 0–10%, red is a loss." });
    var cr = liab > 0 ? cur / liab : (cur > 0 ? 99 : null);
    o.push({ key: "current", name: "Current ratio", v: cr, fmt: cr == null ? "—" : cr >= 99 ? "No debts" : cr.toFixed(2) + "×", st: cr == null ? "none" : band(cr, 1.5, 1, true), max: 3,
      plain: "Money we have and are owed, for every ₦1 we owe soon.", tip: "Green 1.5× or more, amber 1–1.5×, red below 1×." });
    var sales90 = p.netSales, dd = sales90 > 0 ? num(b["1100"]) / sales90 * 90 : null;
    o.push({ key: "debtor", name: "Debtor days", v: dd, fmt: dd == null ? "—" : Math.round(dd) + " days", st: band(dd, 30, 60, false), max: 120,
      plain: "How long customers take, on average, to pay us.", tip: "Green 30 days or less, amber 31–60, red over 60." });
    var buys = p.expenses, pd = buys > 0 ? -num(b["2000"]) / buys * 90 : null;
    o.push({ key: "payable", name: "Payable days", v: pd, fmt: pd == null ? "—" : Math.round(pd) + " days", st: band(pd, 45, 75, false), max: 120,
      plain: "How long we take, on average, to pay vendors.", tip: "Green 45 days or less, amber 46–75, red over 75 (vendors may stop supplying)." });
    var rw = cashOut > 0 ? moneyTotal() / cashOut : null;
    o.push({ key: "runway", name: "Cash runway", v: rw, fmt: rw == null ? "—" : rw.toFixed(1) + " months", st: band(rw, 3, 1, true), max: 6,
      plain: "How many months our bank + cash would cover our usual spending.", tip: "Green 3+ months, amber 1–3, red under 1 month." });
    return o;
  }
  function gaugeSVG(h) {
    var frac = h.v == null || !isFinite(h.v) ? 0 : Math.max(0, Math.min(1, h.v / h.max));
    var col = { green: "#1B8A4C", amber: "#D98A00", red: "#D32F2F", none: "#B8B0CC" }[h.st];
    var a = Math.PI * (1 - frac), x = 64 + 52 * Math.cos(a), y = 68 - 52 * Math.sin(a);
    return '<svg viewBox="0 0 128 76" aria-hidden="true"><path d="M12 68 A52 52 0 0 1 116 68" fill="none" stroke="#EEEAF6" stroke-width="12" stroke-linecap="round"/>'
      + (frac > 0 ? '<path d="M12 68 A52 52 0 0 1 ' + x.toFixed(1) + " " + y.toFixed(1) + '" fill="none" stroke="' + col + '" stroke-width="12" stroke-linecap="round"/>' : "")
      + '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="5" fill="#fff" stroke="' + col + '" stroke-width="3"/></svg>';
  }
  var ST_WORD = { green: "Good", amber: "Watch", red: "Act now", none: "Not enough data yet" };
  function healthHTML() {
    return '<div class="health">' + health().map(function (h) {
      return '<div class="hg h-' + h.st + '" data-health="' + h.key + '">' + gaugeSVG(h) + '<div><h4>' + esc(h.name) + '<span class="st">' + ST_WORD[h.st] + "</span></h4><div class=\"v\">" + esc(h.fmt) + "</div><p>" + esc(h.plain) + '</p><p class="smallnote">' + esc(h.tip) + "</p></div></div>";
    }).join("") + "</div>";
  }

  // ================= header / router =================
  function route() { var h = location.hash.replace(/^#\/?/, ""), p = h.split("?"), q = {}; (p[1] || "").split("&").forEach(function (kv) { if (!kv) return; var x = kv.split("="); q[decodeURIComponent(x[0])] = decodeURIComponent(x[1] || ""); }); return { v: p[0] || "home", q: q }; }
  function go(h) { location.hash = "#/" + h; }
  function tabsFor() {
    var t = [["home", "Home"], ["customers", "Customers"]];
    if (can("view_money")) t.push(["vendors", "Vendors"]); else t.push(["claims", "My expenses"]);
    if (can("view_money")) t.push(["money", "Bank & cash"]);
    if (can("reports")) t.push(["reports", "Reports"]);
    if (can("view_money")) t.push(["health", "Business health"]);
    if (can("accountant_view")) t.push(["ledger", "Accountant view"]);
    t.push(["alerts", "Alerts"]);
    t.push(["roles", "Roles & access"]);
    return t;
  }
  function header() {
    var s = S(), me = s.me || {}, r = route().v.split("/")[0];
    $("#whoName").textContent = me.name || me.email || "";
    $("#whoRole").innerHTML = (me.roles || []).map(function (x) { return '<span class="rolechip">' + esc(ROLE_LABEL[x] || x) + "</span>"; }).join("");
    $("#tabs").innerHTML = tabsFor().map(function (t) { return '<a href="#/' + t[0] + '" class="' + (r === t[0] || (r === "invoice" && t[0] === "customers") || (r === "account" && t[0] === "money") ? "on" : "") + '">' + esc(t[1]) + "</a>"; }).join("");
    var n = list("alerts").filter(function (a) { return !a.read_at; }).length;
    $("#bellN").textContent = n; $("#bellN").classList.toggle("hidden", !n);
    pill();
    $("#footInfo").textContent = s.loadedAt ? "Figures as of " + dt(s.loadedAt) + (FIN.state.fromCache ? " (saved on this device)" : "") : "";
  }
  function pill() {
    var p = $("#syncPill"), st = FIN.state;
    p.className = "pill" + (!navigator.onLine || !st.online ? " pill--off" : st.busy ? " pill--busy" : "");
    $("span", p).textContent = !navigator.onLine || !st.online ? "Offline · reading only" : st.busy ? "Refreshing…" : "Online";
  }
  function offnote() { return !navigator.onLine || !FIN.state.online ? '<div class="offnote">' + ic("i-bell") + "You're offline — showing the figures saved on this device (" + dt(S().loadedAt) + "). Saving changes needs internet.</div>" : ""; }

  // dialogs
  function dlg(title, body, wire) {
    $("#dlgTitle").textContent = title; $("#dlgBody").innerHTML = body; var d = $("#dlg"); if (!d.open) d.showModal(); if (wire) wire($("#dlgBody"));
  }
  function closeDlg() { var d = $("#dlg"); if (d.open) d.close(); }
  $("#dlgX").addEventListener("click", closeDlg);
  async function run(kind, args, okMsg, btn, opId) {
    if (btn) btn.disabled = true;
    try { var r = await FIN.run(kind, args, opId); toast(okMsg || "Saved", "ok"); closeDlg(); await FIN.refresh(); render(); return r; }
    catch (e) { toast(e.message, "err"); var m = $("#dlgBody .msg--err"); if (m && $("#dlg").open) { m.textContent = e.message; m.classList.remove("hidden"); } throw e; }
    finally { if (btn) btn.disabled = false; }
  }
  function moneyOpts(sel) { return list("money_accounts").map(function (m) { return '<option value="' + m.id + '"' + (m.id === sel ? " selected" : "") + ">" + esc(m.name) + "</option>"; }).join(""); }
  function accOpts(filter, sel) { return list("accounts").filter(filter).map(function (a) { return '<option value="' + a.code + '"' + (a.code === sel ? " selected" : "") + ">" + esc(a.name) + "</option>"; }).join(""); }
  function expPick(a) { return a.pick; }
  function errBox() { return '<div class="msg msg--err hidden"></div>'; }

  // ================= HOME =================
  function chg(a, b, invert) {
    var p = pctChg(a, b); if (p == null) return '<span class="chg">new this month</span>';
    var up = p >= 0; return '<span class="chg">' + (up ? "▲ " : "▼ ") + Math.abs(p).toFixed(0) + "% vs last month</span>";
  }
  function bigCard(cls, icon, label, val, sub, goTo) {
    return '<button class="bc ' + cls + '"' + (goTo ? ' data-go="' + goTo + '"' : "") + '><div class="lab">' + ic(icon) + esc(label) + '</div><div class="val">' + val + '</div><div class="sub">' + sub + "</div></button>";
  }
  function invoicedByMonth(n) {
    var t = today(), keys = [], k = monthStart(t);
    for (var i = 0; i < n; i++) { keys.unshift(monthKey(k)); k = prevMonth(k); }
    var m = {}; keys.forEach(function (x) { m[x] = 0; });
    list("invoices").forEach(function (i) { if (["posted", "part_paid", "paid"].indexOf(i.status) < 0) return; var mk = monthKey(i.invoice_date); if (mk in m) m[mk] += (i.kind === "credit_note" ? -1 : 1) * num(i.subtotal); });
    return keys.map(function (x) { return { k: x, v: m[x] }; });
  }
  function barChart(data, curKey) {
    var max = Math.max.apply(null, data.map(function (d) { return d.v; }).concat([1])), step = niceStep(max / 4), top = step * 4;
    var y = []; for (var i = 4; i >= 0; i--) y.push(nshort(step * i));
    return '<div class="chart"><div class="yax">' + y.map(function (v) { return "<span>" + v + "</span>"; }).join("") + '</div><div class="plot">'
      + data.map(function (d) { var h = Math.max(0, d.v) / top * 100; return '<div class="col' + (d.k === curKey ? " cur" : "") + '" style="--h:' + h.toFixed(1) + '%" title="' + esc(monthName(d.k, true) + ": " + naira(d.v)) + '">' + (d.v ? "<em>" + nshort(d.v) + "</em>" : "") + '<u style="height:' + h.toFixed(1) + '%"></u></div>'; }).join("")
      + '</div><div class="xax">' + data.map(function (d) { return "<span>" + monthName(d.k) + "</span>"; }).join("") + "</div></div>";
  }
  function niceStep(x) { if (x <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(x))), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
  function rankList(rows, cls, empty) {
    if (!rows.length) return '<div class="empty" style="padding:18px">' + esc(empty) + "</div>";
    var max = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.amount); }).concat([1]));
    return '<div class="rank ' + cls + '">' + rows.slice(0, 5).map(function (r, i) { return "<div><i>" + (i + 1) + "</i><span>" + esc(r.name) + "</span><b>" + naira(r.amount) + '</b><div class="barline"><u style="width:' + (Math.abs(r.amount) / max * 100).toFixed(1) + '%"></u></div></div>'; }).join("") + "</div>";
  }
  function viewHome() {
    var t = today(), ms = monthStart(t), pms = prevMonth(ms), pme = monthEnd(pms), me = S().me || {};
    var first = (me.name || "").split(" ")[0] || "there", hr = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()));
    var hi = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
    var h = offnote() + '<div class="hello"><div><h1>' + hi + ", " + esc(first) + '</h1><p>Here is how Meats R Us money looks today, ' + dshort(t) + ".</p></div><div class=\"acts\">"
      + (can("invoice") ? '<button class="btn btn--primary" data-act="newinv">' + ic("f-plus") + "New invoice</button>" : "")
      + (can("receive") ? '<button class="btn" data-act="pay">' + ic("f-in") + "Record payment</button>" : "")
      + (can("bills") ? '<button class="btn" data-act="bill">' + ic("f-doc") + "Enter a bill</button>" : "")
      + (can("claim") ? '<button class="btn" data-act="claim">' + ic("f-cash") + "Claim expense</button>" : "") + "</div></div>";
    var oi = openInvoices(), owed = oi.reduce(function (s, i) { return s + num(i.due); }, 0), od = oi.filter(isOverdue), odAmt = od.reduce(function (s, i) { return s + num(i.due); }, 0);
    if (!can("view_money")) {
      var mine = list("invoices").filter(function (i) { return i.kind === "invoice" && i.invoice_date >= ms && ["posted", "part_paid", "paid"].indexOf(i.status) >= 0; });
      var paidM = list("receipts").filter(function (p) { return p.paid_on >= ms; }).reduce(function (s, p) { return s + num(p.amount); }, 0);
      h += '<div class="cards cards--4">' + bigCard("c-income", "f-doc", "Invoiced this month", naira(mine.reduce(function (s, i) { return s + num(i.total); }, 0)), mine.length + " invoice" + (mine.length === 1 ? "" : "s"), "customers")
        + bigCard("c-profit", "f-in", "Payments received this month", naira(paidM), "into all accounts", "customers?tab=payments")
        + bigCard("c-owed", "f-wallet", "Money customers owe us", naira(owed), oi.length + " unpaid invoice" + (oi.length === 1 ? "" : "s"), "customers?tab=aging")
        + bigCard("c-owe", "i-bell", "Overdue", naira(odAmt), od.length + " invoice" + (od.length === 1 ? "" : "s") + " past due date", "customers?tab=invoices&f=overdue") + "</div>";
      h += overdueCard(od);
      $("#main").innerHTML = h; wireHome(); return;
    }
    var pc = pnl(ms, t), pp = pnl(pms, pme), pay = payables(), nextBill = sorted(billsOpen().map(function (b) { return b.due_date; }).concat(poBillsOpen().map(function (b) { return b.due_date; })), function (a, b) { return a < b ? -1 : 1; })[0];
    h += '<div class="cards cards--4">'
      + bigCard("c-income", "f-up", "Income this month", naira(pc.income), chg(pc.income, pp.income) + " &nbsp;Last month " + nshort(pp.income), "reports?r=pl")
      + bigCard("c-owed", "f-wallet", "Money owed to us", naira(receivable()), oi.length + " unpaid invoice" + (oi.length === 1 ? "" : "s") + (odAmt ? " · <b>" + nshort(odAmt) + " overdue</b>" : ""), "customers?tab=aging")
      + bigCard("c-exp", "f-out", "Expenses this month", naira(pc.expenses), chg(pc.expenses, pp.expenses) + " &nbsp;Last month " + nshort(pp.expenses), "reports?r=pl")
      + bigCard("c-owe", "f-doc", "Money we owe", naira(pay), (billsOpen().length + poBillsOpen().length) + " unpaid bill" + ((billsOpen().length + poBillsOpen().length) === 1 ? "" : "s") + (nextBill ? " · next due " + dshort(nextBill) : ""), "vendors")
      + "</div>";
    // money accounts + street suya
    h += '<div class="sech"><h2>Bank &amp; cash</h2><p>Live balances from every payment, bill and transfer.</p><a class="r btn btn--sm" href="#/money">Open Bank &amp; cash</a></div><div class="cards cards--5">';
    list("money_accounts").forEach(function (m) { h += moneyCard(m, true); });
    var su = suyaSum(ms, t), sup = suyaSum(pms, pme), ut = suyaSum(ms, t, "utako"), gk = suyaSum(ms, t, "garki");
    h += '<button class="bc c-suya" data-go="reports?r=suya"><div class="lab">' + ic("f-fire") + 'Street Suya</div><div class="val">' + naira(su.sales) + '</div><div class="mini"><div>Utako<b>' + nshort(ut.sales) + "</b></div><div>Garki<b>" + nshort(gk.sales) + '</b></div></div><div class="sub" style="margin-top:8px"><span class="accent">This month</span> · ' + chg(su.sales, sup.sales).replace(" vs last month", "") + " · expenses " + nshort(su.expenses) + "</div></button>";
    h += "</div>";
    // chart + profit
    var prof = pc.profit;
    h += '<div class="sech"><h2>Invoiced by month</h2><p>Sales invoiced to customers (before VAT, after credit notes). Street Suya is shown on its own card.</p></div>'
      + '<div class="cards cards--2"><div class="wcard">' + barChart(invoicedByMonth(12), monthKey(t)) + "</div>"
      + '<div class="cards" style="grid-template-rows:1fr 1fr">' + bigCard(prof >= 0 ? "c-profit" : "c-loss", "f-heart", prof >= 0 ? "Profit this month" : "Loss this month", naira(prof), "Income " + nshort(pc.income) + " − expenses " + nshort(pc.expenses), "reports?r=pl")
      + bigCard("c-cash", "f-bank", "All bank & cash", naira(moneyTotal()), "Zenith + Opay + Moniepoint + Cash", "money") + "</div></div>";
    // top lists
    var ys = t.slice(0, 4) + "-01-01", rows = salesRows(ys, t);
    h += '<div class="sech"><h2>Best this year</h2><p>From invoices sent since 1 Jan.</p></div><div class="cards cards--3">'
      + '<div class="wcard r-green"><h3><span class="dot"></span>Top customers</h3>' + rankList(groupSum(rows, "customer"), "r-green", "No invoices yet this year.") + "</div>"
      + '<div class="wcard r-blue"><h3><span class="dot"></span>Top products</h3>' + rankList(groupSum(rows, "product"), "r-blue", "No invoices yet this year.") + "</div>"
      + '<div class="wcard r-orange"><h3><span class="dot"></span>Top salespeople</h3>' + rankList(groupSum(rows, "salesperson"), "r-orange", "No invoices yet this year.") + "</div></div>";
    h += overdueCard(od);
    h += '<div class="sech"><h2>Business health</h2><p>Last 90 days, in plain words. Green = good, amber = watch, red = act now.</p><a class="r btn btn--sm" href="#/health">More detail</a></div>' + healthHTML();
    $("#main").innerHTML = h; wireHome();
  }
  function moneyCard(m, compact) {
    var bal = num(m.balance), low = num(m.low_balance) > 0 && bal < num(m.low_balance);
    var icn = m.kind === "cash" ? "f-cash" : m.kind === "wallet" ? "f-wallet" : "f-bank";
    return '<div class="bc c-' + esc(m.id) + '" data-go="account?id=' + esc(m.id) + '" role="link" tabindex="0"><div class="lab">' + ic(icn) + esc(m.name) + (low ? '<span class="low">Low</span>' : "") + '</div><div class="val' + (naira(bal).length > 12 ? " sm" : "") + '">' + naira(bal) + '</div><div class="sub">'
      + (m.opening_date ? "Opening " + nshort(m.opening_balance) + " on " + dshort(m.opening_date) : "No opening balance yet") + (num(m.low_balance) ? " · alert below " + nshort(m.low_balance) : "") + "</div>"
      + (compact ? "" : '<div class="btnrow">' + (can("money") ? '<button data-mact="open" data-m="' + m.id + '">Opening balance</button><button data-mact="low" data-m="' + m.id + '">Low alert</button>' : "") + '<button data-mact="txns" data-m="' + m.id + '">Transactions</button></div>') + "</div>";
  }
  function overdueCard(od) {
    var rows = sorted(od, function (a, b) { return a.due_date < b.due_date ? -1 : 1; }).slice(0, 8);
    return '<div class="sech"><h2>Overdue invoices</h2><p>Customers who are late paying.</p><a class="r btn btn--sm" href="#/customers?tab=aging">Aging</a></div><div class="wcard" style="padding:0">'
      + (rows.length ? '<table class="tbl"><thead><tr><th>Invoice</th><th>Customer</th><th>Due date</th><th>Days late</th><th>Salesperson</th><th class="r">Still owed</th></tr></thead><tbody>'
        + rows.map(function (i) { return '<tr class="click" data-inv="' + i.id + '"><td class="mono">' + esc(i.number) + "</td><td>" + esc(custName(i.customer_id)) + "</td><td>" + dshort(i.due_date) + "</td><td>" + stChip("overdue", daysBetween(i.due_date, today()) + " days") + "</td><td>" + esc(spName(i.salesperson_id)) + '</td><td class="r num"><b>' + naira(i.due) + "</b></td></tr>"; }).join("") + "</tbody></table>"
        : '<div class="empty" style="padding:22px">Nothing overdue. 🎉</div>') + "</div>";
  }
  function wireHome() {
    $$("[data-go]").forEach(function (b) { b.addEventListener("click", function (e) { if (e.target.closest("[data-mact]")) return; go(b.dataset.go); }); });
    $$("[data-inv]").forEach(function (r) { r.addEventListener("click", function () { go("invoice?id=" + r.dataset.inv); }); });
    $$("[data-act]").forEach(function (b) { b.addEventListener("click", function () { quick(b.dataset.act); }); });
  }
  function quick(a) {
    if (a === "newinv") go("invoice?id=new");
    else if (a === "pay") pickInvoiceToPay();
    else if (a === "bill") billForm();
    else if (a === "claim") claimForm();
    else if (a === "transfer") transferForm();
  }
  function viewHealth() {
    var h = offnote() + '<div class="hello"><div><h1>Business health</h1><p>Six simple checks on the last 90 days (' + dshort(addDays(today(), -89)) + " – " + dshort(today()) + "). Street Suya has its own figures on Home and in Reports.</p></div></div>" + healthHTML();
    var p = pnl(addDays(today(), -89), today()), b = balances(today());
    h += '<div class="sech"><h2>The numbers behind them</h2></div><div class="wcard"><dl class="kv">'
      + "<dt>Sales (after credit notes)</dt><dd>" + naira(p.netSales) + "</dd><dt>Cost of goods</dt><dd>" + naira(p.cogs) + "</dd><dt>Running costs</dt><dd>" + naira(p.opex) + "</dd><dt>Profit</dt><dd>" + naira(p.profit) + "</dd>"
      + "<dt>Bank &amp; cash today</dt><dd>" + naira(moneyTotal()) + "</dd><dt>Customers owe us</dt><dd>" + naira(b["1100"]) + "</dd><dt>We owe vendors</dt><dd>" + naira(-num(b["2000"])) + "</dd><dt>Staff to reimburse</dt><dd>" + naira(-num(b["2100"])) + "</dd><dt>VAT &amp; tax to remit</dt><dd>" + naira(-num(b["2200"]) - num(b["2300"])) + "</dd></dl></div>";
    $("#main").innerHTML = h;
  }

  // ================= CUSTOMERS =================
  function subtabs(base, cur, items) { return '<div class="subtabs">' + items.map(function (t) { return '<a href="#/' + base + "?tab=" + t[0] + '" class="' + (cur === t[0] ? "on" : "") + '">' + esc(t[1]) + (t[2] != null ? "<span>" + t[2] + "</span>" : "") + "</a>"; }).join("") + "</div>"; }
  function viewCustomers(q) {
    var tab = q.tab || "invoices", invs = list("invoices").filter(function (i) { return i.kind === "invoice"; }), cns = list("invoices").filter(function (i) { return i.kind === "credit_note"; });
    var h = offnote() + '<div class="hello"><div><h1>Customers</h1><p>Invoices, credit notes, payments and who owes us what.</p></div><div class="acts">'
      + (can("invoice") ? '<button class="btn btn--primary" id="bNewInv">' + ic("f-plus") + "New invoice</button>" : "")
      + (can("receive") ? '<button class="btn" id="bPay">' + ic("f-in") + "Record payment</button>" : "")
      + (can("customers") ? '<button class="btn" id="bNewCust">' + ic("f-plus") + "New customer</button>" : "") + "</div></div>";
    h += subtabs("customers", tab, [["invoices", "Invoices", invs.length], ["credits", "Credit notes", cns.length], ["payments", "Payments", list("receipts").length], ["list", "Customers", list("customers").length], ["aging", "Aging"], ["salespeople", "Salespeople", list("salespeople").length]]);
    if (tab === "invoices") h += invoiceTable(invs, q);
    else if (tab === "credits") h += creditTable(cns);
    else if (tab === "payments") h += paymentTable();
    else if (tab === "list") h += customerTable();
    else if (tab === "aging") h += agingView();
    else if (tab === "salespeople") h += salespeopleView();
    $("#main").innerHTML = h;
    if ($("#bNewInv")) $("#bNewInv").onclick = function () { go("invoice?id=new"); };
    if ($("#bPay")) $("#bPay").onclick = pickInvoiceToPay;
    if ($("#bNewCust")) $("#bNewCust").onclick = function () { customerForm(null); };
    $$("[data-inv]").forEach(function (r) { r.addEventListener("click", function () { go("invoice?id=" + r.dataset.inv); }); });
    $$("[data-cust]").forEach(function (r) { r.addEventListener("click", function () { customerForm(r.dataset.cust); }); });
    $$("[data-cn]").forEach(function (b) { b.addEventListener("click", function (e) { e.stopPropagation(); decideCredit(b.dataset.cn, b.dataset.do); }); });
    var f = $("#invFilter"); if (f) { var apply = function () { var v = $("#invQ").value.toLowerCase(), st = $("#invSt").value; $$("#invBody tr").forEach(function (tr) { tr.classList.toggle("hidden", (v && tr.dataset.s.indexOf(v) < 0) || (st && tr.dataset.st.split(" ").indexOf(st) < 0)); }); }; $("#invQ").oninput = apply; $("#invSt").onchange = apply; apply(); }
    if ($("#spAdd")) $("#spAdd").onsubmit = function (e) { e.preventDefault(); var n = $("#spName").value.trim(); if (n) run("salesperson_save", { name: n }, "Salesperson added", $("button", e.target)).catch(function () {}); };
    if ($("#csvAging")) $("#csvAging").onclick = function () { downloadCSV("receivables-aging-" + today() + ".csv", agingRows()); };
  }
  function invoiceTable(invs, q) {
    var st = q.f || "";
    var rows = sorted(invs, function (a, b) { return (b.invoice_date + b.created_at) > (a.invoice_date + a.created_at) ? 1 : -1; });
    return '<div class="toolbar" id="invFilter"><input class="in" id="invQ" placeholder="Search number, customer, salesperson…" style="width:320px" /><select class="in" id="invSt"><option value="">All statuses</option>'
      + [["draft", "Draft"], ["posted", "Sent"], ["part_paid", "Part-paid"], ["paid", "Paid"], ["overdue", "Overdue"], ["cancelled", "Cancelled"]].map(function (o) { return '<option value="' + o[0] + '"' + (st === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>"
      + '<div class="wcard" style="padding:0">' + (rows.length ? '<table class="tbl"><thead><tr><th>Number</th><th>Customer</th><th>Invoice date</th><th>Due date</th><th>Salesperson</th><th class="r">Total</th><th class="r">Still owed</th><th>Status</th></tr></thead><tbody id="invBody">'
        + rows.map(function (i) { return '<tr class="click" data-inv="' + i.id + '" data-st="' + i.status + (isOverdue(i) ? " overdue" : "") + '" data-s="' + esc(((i.number || "draft") + " " + custName(i.customer_id) + " " + spName(i.salesperson_id)).toLowerCase()) + '"><td class="mono">' + esc(i.number || "Draft") + "</td><td>" + esc(custName(i.customer_id)) + "</td><td>" + dshort(i.invoice_date) + "</td><td>" + dshort(i.due_date) + "</td><td>" + esc(spName(i.salesperson_id)) + '</td><td class="r num">' + naira(i.total) + '</td><td class="r num">' + (["posted", "part_paid"].indexOf(i.status) >= 0 ? "<b>" + naira(i.due) + "</b>" : "—") + "</td><td>" + invChip(i) + "</td></tr>"; }).join("") + "</tbody></table>"
        : '<div class="empty" style="padding:30px">No invoices yet.' + (can("invoice") ? " Press <b>New invoice</b> to raise the first one (it will be MRU-INV-000001)." : "") + "</div>") + "</div>";
  }
  function creditTable(cns) {
    var rows = sorted(cns, function (a, b) { return b.created_at > a.created_at ? 1 : -1; }), thr = num((S().settings || {}).credit_threshold || 100000);
    return '<p class="smallnote">Credit notes reduce what a customer owes on an invoice. Over ' + naira(thr) + " they need the CEO's approval (never the person who raised it). Raise one from the invoice page.</p>"
      + '<div class="wcard" style="padding:0">' + (rows.length ? '<table class="tbl"><thead><tr><th>Number</th><th>On invoice</th><th>Customer</th><th>Date</th><th>Reason</th><th class="r">Amount</th><th>Status</th><th>Approved by</th><th></th></tr></thead><tbody>'
        + rows.map(function (c) { var o = byId("invoices", c.origin_id) || {}; var mine = c.created_uid === meId(); return '<tr class="click" data-inv="' + c.origin_id + '"><td class="mono">' + esc(c.number) + '</td><td class="mono">' + esc(o.number || "") + "</td><td>" + esc(custName(c.customer_id)) + "</td><td>" + dshort(c.invoice_date) + "</td><td>" + esc(c.notes) + '</td><td class="r num">' + naira(c.total) + "</td><td>" + stChip(c.status, INV_ST[c.status]) + "</td><td>" + (c.decided_by ? esc(c.decided_by) + ' <span class="ofbadge">' + esc(c.decided_office) + "</span>" : "—") + "</td><td>"
          + (c.status === "awaiting_approval" && can("approve_credit") ? (mine ? '<span class="smallnote">Yours — someone else approves</span>' : '<button class="btn btn--sm btn--ok" data-cn="' + c.id + '" data-do="approve">Approve</button> <button class="btn btn--sm" data-cn="' + c.id + '" data-do="reject">Reject</button>') : "") + "</td></tr>"; }).join("") + "</tbody></table>"
        : '<div class="empty" style="padding:30px">No credit notes.</div>') + "</div>";
  }
  function decideCredit(id, how) {
    if (how === "approve") { if (confirm("Approve this credit note? It will reduce what the customer owes.")) run("credit_approve", { id: id }, "Credit note approved").catch(function () {}); return; }
    dlg("Reject credit note", '<form class="stack" id="f">' + errBox() + '<label class="f">Reason<input class="in" id="why" required minlength="3" /></label><div class="formfoot"><button class="btn btn--danger">Reject</button></div></form>', function (b) {
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("credit_reject", { id: id, reason: $("#why", b).value }, "Credit note rejected", $("button", e.target)).catch(function () {}); };
    });
  }
  function paymentTable() {
    var rows = list("receipts");
    return '<div class="wcard" style="padding:0">' + (rows.length ? '<table class="tbl"><thead><tr><th>Number</th><th>Date</th><th>Customer</th><th>Invoice</th><th>Into</th><th>Method / ref</th><th>Recorded by</th><th class="r">Amount</th></tr></thead><tbody>'
      + rows.map(function (p) { var i = byId("invoices", p.invoice_id) || {}; return '<tr class="click" data-inv="' + p.invoice_id + '"><td class="mono">' + esc(p.number) + "</td><td>" + dshort(p.paid_on) + "</td><td>" + esc(custName(p.customer_id)) + '</td><td class="mono">' + esc(i.number || "") + "</td><td>" + esc(moneyName(p.money_id)) + "</td><td>" + esc(p.method) + (p.ref ? " · " + esc(p.ref) : "") + "</td><td>" + esc(p.created_by) + '</td><td class="r num"><b>' + naira(p.amount) + "</b></td></tr>"; }).join("") + "</tbody></table>"
      : '<div class="empty" style="padding:30px">No customer payments recorded yet.</div>') + "</div>";
  }
  function custBalance(id) { return openInvoices().filter(function (i) { return i.customer_id === id; }).reduce(function (s, i) { return s + num(i.due); }, 0); }
  function customerTable() {
    var rows = sorted(list("customers"), function (a, b) { return custBalance(b.id) - custBalance(a.id) || a.name.localeCompare(b.name); });
    return '<div class="wcard" style="padding:0">' + (rows.length ? '<table class="tbl"><thead><tr><th>Customer</th><th>Phone</th><th>Payment terms</th><th class="r">Invoices</th><th class="r">Overdue</th><th class="r">Balance owed</th><th></th></tr></thead><tbody>'
      + rows.map(function (c) { var inv = list("invoices").filter(function (i) { return i.customer_id === c.id && i.kind === "invoice" && i.status !== "cancelled"; }), od = openInvoices().filter(function (i) { return i.customer_id === c.id && isOverdue(i); }).reduce(function (s, i) { return s + num(i.due); }, 0);
        return '<tr class="click" data-cust="' + c.id + '"><td><b>' + esc(c.name) + "</b>" + (c.active ? "" : ' <span class="st st-cancelled">inactive</span>') + "</td><td>" + esc(c.phone) + "</td><td>" + (c.terms_days ? c.terms_days + " days" : "Pay on receipt") + '</td><td class="r">' + inv.length + '</td><td class="r num">' + (od ? '<span class="neg">' + naira(od) + "</span>" : "—") + '</td><td class="r num"><b>' + naira(custBalance(c.id)) + "</b></td><td>" + (can("customers") ? '<span class="smallnote">Edit</span>' : "") + "</td></tr>"; }).join("") + "</tbody></table>"
      : '<div class="empty" style="padding:30px">No customers yet.' + (can("customers") ? " Add them with <b>New customer</b> (e.g. MART WUSE, RIVER PARK MART, LSG Sky Chef)." : "") + "</div>") + "</div>";
  }
  function agingRows() {
    var out = [["Customer", BUCKETS[0], BUCKETS[1], BUCKETS[2], BUCKETS[3], BUCKETS[4], "Total"]], m = {};
    openInvoices().forEach(function (i) { var k = custName(i.customer_id); m[k] = m[k] || [0, 0, 0, 0, 0]; m[k][bucket(i.due_date)] += num(i.due); });
    Object.keys(m).sort().forEach(function (k) { out.push([k].concat(m[k].map(r2)).concat([r2(m[k].reduce(function (a, b) { return a + b; }, 0))])); });
    return out;
  }
  function agingCards(items, dueKey, amtKey) {
    var b = [0, 0, 0, 0, 0], n = [0, 0, 0, 0, 0];
    items.forEach(function (i) { var k = bucket(i[dueKey]); b[k] += num(i[amtKey]); n[k]++; });
    return '<div class="aging">' + b.map(function (v, k) { return '<div class="ag' + k + '"><span>' + BUCKETS[k] + "</span><b>" + naira(v) + "</b><em>" + n[k] + " item" + (n[k] === 1 ? "" : "s") + "</em></div>"; }).join("") + "</div>";
  }
  function agingView() {
    var oi = openInvoices(), rows = agingRows();
    return '<div class="toolbar"><b style="color:var(--purple)">Money customers owe us, by how late it is</b><div class="r"><button class="btn btn--sm" id="csvAging">' + ic("f-csv") + "CSV</button></div></div>" + agingCards(oi, "due_date", "due")
      + '<div class="wcard" style="padding:0">' + (rows.length > 1 ? '<table class="tbl"><thead><tr>' + rows[0].map(function (c, k) { return "<th" + (k ? ' class="r"' : "") + ">" + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>"
        + rows.slice(1).map(function (r) { return "<tr>" + r.map(function (c, k) { return k ? '<td class="r num">' + (c ? naira(c) : "—") + "</td>" : "<td><b>" + esc(c) + "</b></td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>" : '<div class="empty" style="padding:30px">Nobody owes us anything right now.</div>') + "</div>";
  }
  function salespeopleView() {
    var ys = today().slice(0, 4) + "-01-01", g = groupSum(salesRows(ys, today()), "salesperson");
    return (can("customers") ? '<form class="toolbar" id="spAdd"><input class="in" id="spName" placeholder="Salesperson name (e.g. Roseline Oguns Ranti)" style="width:340px" required /><button class="btn btn--primary">' + ic("f-plus") + "Add salesperson</button></form>" : "")
      + '<div class="wcard" style="padding:0">' + (list("salespeople").length ? '<table class="tbl"><thead><tr><th>Salesperson</th><th class="r">Invoiced this year</th></tr></thead><tbody>' + list("salespeople").map(function (s) { var x = g.find(function (r) { return r.name === s.name; }); return "<tr><td><b>" + esc(s.name) + '</b></td><td class="r num">' + naira(x ? x.amount : 0) + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty" style="padding:30px">No salespeople yet.</div>') + "</div>";
  }
  function customerForm(id) {
    var c = id ? cust(id) : {}, ro = !can("customers");
    dlg(id ? c.name : "New customer", '<form class="stack" id="f">' + errBox() + '<label class="f">Name<input class="in" id="cN" required minlength="2" value="' + esc(c.name || "") + '"' + (ro ? " disabled" : "") + ' /></label><div class="grid2"><label class="f">Phone<input class="in" id="cP" value="' + esc(c.phone || "") + '" /></label><label class="f">Email<input class="in" id="cE" type="email" value="' + esc(c.email || "") + '" /></label></div>'
      + '<label class="f">Address<input class="in" id="cA" value="' + esc(c.address || "") + '" /></label><div class="grid2"><label class="f">Payment terms<select class="in" id="cT">' + [0, 7, 14, 15, 30, 45, 60, 90].map(function (d) { return '<option value="' + d + '"' + (num(c.terms_days) === d ? " selected" : "") + ">" + (d ? d + " days" : "Pay on receipt") + "</option>"; }).join("") + "</select></label>"
      + (id ? '<label class="f">Status<select class="in" id="cAct"><option value="true">Active</option><option value="false"' + (c.active === false ? " selected" : "") + ">Inactive</option></select></label>" : "<span></span>") + "</div>"
      + '<label class="f">Notes<input class="in" id="cNo" value="' + esc(c.notes || "") + '" /></label>' + (id ? '<p class="smallnote">Balance owed: <b>' + naira(custBalance(id)) + "</b></p>" : "") + (ro ? "" : '<div class="formfoot"><button class="btn btn--primary">Save customer</button></div>') + "</form>", function (b) {
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("customer_save", { id: id || FIN.uuid(), name: $("#cN", b).value, phone: $("#cP", b).value, email: $("#cE", b).value, address: $("#cA", b).value, terms_days: $("#cT", b).value, notes: $("#cNo", b).value, active: $("#cAct", b) ? $("#cAct", b).value === "true" : true }, "Customer saved", $("button", e.target)).catch(function () {}); };
    });
  }

  // ----- invoice editor / detail -----
  var edit = null;
  function viewInvoice(q) {
    if (q.id === "new" || (byId("invoices", q.id) && byId("invoices", q.id).status === "draft" && can("invoice") && q.edit !== "0")) return invoiceEditor(q.id);
    var i = byId("invoices", q.id); if (!i) { $("#main").innerHTML = '<div class="empty">Invoice not found.</div>'; return; }
    var c = cust(i.customer_id) || {}, lines = list("lines").filter(function (l) { return l.invoice_id === i.id; });
    var pays = list("receipts").filter(function (p) { return p.invoice_id === i.id; }), cns = list("invoices").filter(function (x) { return x.origin_id === i.id; });
    var open = ["posted", "part_paid"].indexOf(i.status) >= 0;
    var h = offnote() + '<div class="hello"><div><h1>' + esc(i.number || "Draft invoice") + " " + invChip(i) + "</h1><p>" + esc(c.name || "") + " · " + dshort(i.invoice_date) + (i.due_date ? " · due " + dshort(i.due_date) : "") + '</p></div><div class="acts">'
      + (i.status === "draft" && can("invoice") ? '<a class="btn" href="#/invoice?id=' + i.id + '">Edit</a><button class="btn btn--primary" id="bSend">' + ic("f-check") + "Send invoice</button>" : "")
      + '<button class="btn" id="bPrint">' + ic("f-print") + "Print / PDF</button>"
      + (open && can("receive") ? '<button class="btn btn--primary" id="bRecv">' + ic("f-in") + "Record payment</button>" : "")
      + (["posted", "part_paid", "paid"].indexOf(i.status) >= 0 && can("credit_note") && num(i.due) > 0 ? '<button class="btn" id="bCN">Credit note</button>' : "")
      + (open && can("cancel_invoice") && !pays.length && !cns.some(function (x) { return x.status === "posted" || x.status === "awaiting_approval"; }) ? '<button class="btn btn--danger" id="bCancel">Cancel invoice</button>' : "")
      + '<a class="btn" href="#/customers">Back</a></div></div>';
    h += '<div class="cards cards--4" style="margin-bottom:16px">' + bigCard("c-owed", "f-doc", "Invoice total", naira(i.total), "VAT " + naira(i.vat)) + bigCard("c-income", "f-in", "Paid", naira(i.paid), pays.length + " payment" + (pays.length === 1 ? "" : "s"))
      + bigCard("c-profit", "f-swap", "Credited", naira(i.credited), cns.filter(function (x) { return x.status === "posted"; }).length + " credit note(s)") + bigCard(num(i.due) > 0 && isOverdue(i) ? "c-owe" : "c-cash", "f-wallet", "Still owed", naira(i.due), isOverdue(i) ? daysBetween(i.due_date, today()) + " days late" : i.status === "paid" ? "Fully settled" : "due " + dshort(i.due_date)) + "</div>";
    h += '<div class="detail"><div class="wcard" style="padding:0"><table class="tbl"><thead><tr><th>#</th><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">VAT</th><th class="r">Amount</th></tr></thead><tbody>'
      + lines.map(function (l) { return "<tr><td>" + l.line_no + "</td><td>" + esc(l.description) + '</td><td class="r num">' + qty(l.qty) + " " + esc(l.unit) + '</td><td class="r num">' + naira(l.unit_price) + '</td><td class="r num">' + (l.vat ? naira(l.vat_amount) : "—") + '</td><td class="r num">' + naira(l.amount) + "</td></tr>"; }).join("")
      + '</tbody><tfoot><tr><td colspan="5" class="r">Subtotal</td><td class="r num">' + naira(i.subtotal) + '</td></tr><tr><td colspan="5" class="r">VAT 7.5%</td><td class="r num">' + naira(i.vat) + '</td></tr><tr><td colspan="5" class="r"><b>Total</b></td><td class="r num"><b>' + naira(i.total) + "</b></td></tr></tfoot></table></div>"
      + '<div class="stack"><div class="wcard"><h3>Details</h3><dl class="kv"><dt>Customer</dt><dd>' + esc(c.name || "") + "</dd><dt>Salesperson</dt><dd>" + esc(spName(i.salesperson_id) || "—") + "</dd><dt>Payment terms</dt><dd>" + (i.terms_days ? i.terms_days + " days" : "On receipt") + "</dd><dt>Raised by</dt><dd>" + esc(i.created_by) + "</dd>"
      + (i.posted_by ? "<dt>Sent by</dt><dd>" + esc(i.posted_by) + "<br><span class=smallnote>" + dt(i.posted_at) + "</span></dd>" : "") + (i.cancelled_by ? "<dt>Cancelled</dt><dd>" + esc(i.cancelled_by) + ": " + esc(i.cancel_reason) + "</dd>" : "") + (i.notes ? "<dt>Notes</dt><dd>" + esc(i.notes) + "</dd>" : "") + "</dl></div>"
      + '<div class="wcard"><h3>Payments</h3>' + (pays.length ? pays.map(function (p) { return '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line-2)"><span><span class="mono">' + esc(p.number) + "</span><br><span class=smallnote>" + dshort(p.paid_on) + " · " + esc(moneyName(p.money_id)) + (p.ref ? " · " + esc(p.ref) : "") + "</span></span><b>" + naira(p.amount) + "</b></div>"; }).join("") : '<p class="smallnote">No payments yet.</p>') + "</div>"
      + (cns.length ? '<div class="wcard"><h3>Credit notes</h3>' + cns.map(function (x) { return '<div style="padding:5px 0;border-bottom:1px solid var(--line-2)"><span class="mono">' + esc(x.number) + "</span> " + stChip(x.status, INV_ST[x.status]) + " <b style=float:right>" + naira(x.total) + "</b><br><span class=smallnote>" + esc(x.notes) + (x.decided_by ? " · " + esc(x.decided_by) + " (" + esc(x.decided_office) + ")" : "") + "</span></div>"; }).join("") + "</div>" : "")
      + '<div class="wcard"><h3>Change log</h3><div class="log" id="ilog"><span class="smallnote">Loading…</span></div></div></div></div>';
    $("#main").innerHTML = h;
    $("#bPrint").onclick = function () { printInvoice(i); };
    if ($("#bSend")) $("#bSend").onclick = function () { run("invoice_post", { id: i.id }, "Invoice sent", $("#bSend")).catch(function () {}); };
    if ($("#bRecv")) $("#bRecv").onclick = function () { payForm(i); };
    if ($("#bCN")) $("#bCN").onclick = function () { creditForm(i); };
    if ($("#bCancel")) $("#bCancel").onclick = function () {
      dlg("Cancel " + i.number, '<form class="stack" id="f">' + errBox() + '<p>The sale is reversed in the books. Use this only for invoices raised by mistake.</p><label class="f">Reason<input class="in" id="why" required minlength="3" /></label><div class="formfoot"><button class="btn btn--danger">Cancel invoice</button></div></form>', function (b) {
        $("#f", b).onsubmit = function (e) { e.preventDefault(); run("invoice_cancel", { id: i.id, reason: $("#why", b).value }, "Invoice cancelled", $("button", e.target)).catch(function () {}); };
      });
    };
    loadLog("invoice", i.id, "#ilog");
  }
  async function loadLog(t, id, sel) {
    try { var rows = await FIN.rpc("fin_log_recent", { p_ref_type: t, p_ref_id: id }); var el = $(sel); if (!el) return;
      el.innerHTML = rows.length ? rows.map(function (r) { return "<div><time>" + dt(r.at) + "</time><b>" + esc(r.actor_name) + (r.actor_office ? " <em>" + esc(r.actor_office) + "</em>" : "") + "</b><span>" + esc(r.detail) + "</span></div>"; }).join("") : '<span class="smallnote">No changes yet.</span>';
    } catch (e) { var el2 = $(sel); if (el2) el2.innerHTML = '<span class="smallnote">Change log needs internet.</span>'; }
  }
  function invoiceEditor(id) {
    var i = id === "new" ? null : byId("invoices", id);
    if (!edit || edit.id !== (i ? i.id : "new")) {
      edit = { id: i ? i.id : "new", realId: i ? i.id : FIN.uuid(), op: FIN.uuid(), customer_id: i ? i.customer_id : "", invoice_date: i ? i.invoice_date : today(), terms_days: i ? i.terms_days : "", due_date: i ? i.due_date : "", salesperson_id: i ? i.salesperson_id || "" : "", notes: i ? i.notes : "",
        lines: i ? list("lines").filter(function (l) { return l.invoice_id === i.id; }).map(function (l) { return { product_id: l.product_id || "", description: l.description, qty: l.qty, unit: l.unit, unit_price: l.unit_price, vat: l.vat }; }) : [{ product_id: "", description: "", qty: 1, unit: "kg", unit_price: "", vat: false }] };
    }
    var e = edit;
    var h = offnote() + '<div class="hello"><div><h1>' + (i ? "Edit draft invoice" : "New invoice") + "</h1><p>Save as a draft, then <b>Send</b> to give it its number (MRU-INV-…) and put it in the books. VAT 7.5% is off unless you tick it on a line.</p></div><div class=\"acts\"><a class=\"btn\" href=\"#/customers\">Back</a></div></div>"
      + '<div class="wcard"><div class="grid3x"><label class="f">Customer <select class="in" id="eC"><option value="">Choose…</option>' + sorted(list("customers").filter(function (c) { return c.active || c.id === e.customer_id; }), function (a, b) { return a.name.localeCompare(b.name); }).map(function (c) { return '<option value="' + c.id + '"' + (c.id === e.customer_id ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") + '</select><a class="smallnote" id="eNewC" href="javascript:void 0">+ New customer</a></label>'
      + '<label class="f">Invoice date<input class="in" type="date" id="eD" max="' + today() + '" value="' + esc(e.invoice_date) + '" /></label><label class="f">Salesperson<select class="in" id="eS"><option value="">—</option>' + list("salespeople").filter(function (s) { return s.active; }).map(function (s) { return '<option value="' + s.id + '"' + (s.id === e.salesperson_id ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("") + "</select></label>"
      + '<label class="f">Payment terms<select class="in" id="eT"><option value="">Customer default</option>' + [0, 7, 14, 15, 30, 45, 60, 90].map(function (d) { return '<option value="' + d + '"' + (String(e.terms_days) === String(d) ? " selected" : "") + ">" + (d ? d + " days" : "On receipt") + "</option>"; }).join("") + '</select></label><label class="f">Or due date<input class="in" type="date" id="eDue" value="' + esc(e.due_date || "") + '" /></label><label class="f">Notes<input class="in" id="eN" value="' + esc(e.notes) + '" /></label></div></div>'
      + '<div class="wcard" style="margin-top:14px"><table class="tbl linesed"><thead><tr><th>Product (optional)</th><th class="desc">Description</th><th>Qty</th><th>Unit</th><th>Unit price ₦</th><th>VAT 7.5%</th><th class="r">Amount</th><th></th></tr></thead><tbody id="eL"></tbody></table>'
      + '<div style="display:flex;gap:16px;margin-top:12px;align-items:flex-start"><button class="btn" id="eAdd">' + ic("f-plus") + 'Add line</button><div class="totbox" id="eTot"></div></div>' + errBox() + '<div class="formfoot" style="margin-top:12px"><button class="btn" id="eSave">Save draft</button><button class="btn btn--primary" id="eSend">' + ic("f-check") + "Save &amp; send</button>"
      + (i ? '<button class="btn btn--danger" id="eDel" style="margin-right:auto">Delete draft</button>' : "") + "</div></div>";
    $("#main").innerHTML = h;
    function drawLines() {
      $("#eL").innerHTML = e.lines.map(function (l, k) {
        return '<tr data-k="' + k + '"><td><select class="in" data-f="product_id" style="width:200px"><option value="">—</option>' + list("products").map(function (p) { return '<option value="' + p.id + '"' + (String(p.id) === String(l.product_id) ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + "</select></td>"
          + '<td class="desc"><input class="in" data-f="description" value="' + esc(l.description) + '" placeholder="e.g. Beef carcass" style="width:100%" /></td><td><input class="in num" data-f="qty" type="number" step="0.001" min="0" value="' + esc(l.qty) + '" style="width:90px" /></td><td><input class="in" data-f="unit" value="' + esc(l.unit) + '" style="width:60px" /></td>'
          + '<td><input class="in num" data-f="unit_price" type="number" step="0.01" min="0" value="' + esc(l.unit_price) + '" style="width:130px" /></td><td style="text-align:center"><input type="checkbox" data-f="vat"' + (l.vat ? " checked" : "") + ' /></td><td class="r num" data-amt>' + naira(r2(num(l.qty) * num(l.unit_price))) + '</td><td><button class="btn btn--sm" data-rm title="Remove line">×</button></td></tr>';
      }).join(""); tot();
      $$("#eL tr").forEach(function (tr) {
        var l = e.lines[Number(tr.dataset.k)];
        $$("[data-f]", tr).forEach(function (inp) {
          inp.addEventListener(inp.tagName === "SELECT" || inp.type === "checkbox" ? "change" : "input", function () {
            var f = inp.dataset.f; l[f] = inp.type === "checkbox" ? inp.checked : inp.value;
            if (f === "product_id" && inp.value) { var p = list("products").find(function (x) { return String(x.id) === inp.value; }); if (p) { if (!l.description) l.description = p.name; l.unit = p.unit; $("[data-f=description]", tr).value = l.description; $("[data-f=unit]", tr).value = l.unit; } }
            $("[data-amt]", tr).textContent = naira(r2(num(l.qty) * num(l.unit_price))); tot();
          });
        });
        $("[data-rm]", tr).onclick = function () { if (e.lines.length > 1) { e.lines.splice(Number(tr.dataset.k), 1); drawLines(); } };
      });
    }
    function tot() { var s = 0, v = 0; e.lines.forEach(function (l) { var a = r2(num(l.qty) * num(l.unit_price)); s += a; if (l.vat) v += r2(a * 0.075); }); $("#eTot").innerHTML = "<div><span>Subtotal</span><b>" + naira(s) + "</b></div><div><span>VAT 7.5%</span><b>" + naira(v) + '</b></div><div class="grand"><span>Total</span><span>' + naira(s + v) + "</span></div>"; }
    drawLines();
    [["eC", "customer_id"], ["eD", "invoice_date"], ["eS", "salesperson_id"], ["eT", "terms_days"], ["eDue", "due_date"], ["eN", "notes"]].forEach(function (x) { $("#" + x[0]).addEventListener("change", function () { e[x[1]] = $("#" + x[0]).value; if (x[0] === "eT") { e.due_date = ""; $("#eDue").value = ""; } }); });
    $("#eAdd").onclick = function () { e.lines.push({ product_id: "", description: "", qty: 1, unit: "kg", unit_price: "", vat: false }); drawLines(); };
    $("#eNewC").onclick = function () { customerForm(null); };
    function args() { return { id: e.realId, customer_id: e.customer_id, invoice_date: e.invoice_date, terms_days: e.terms_days, due_date: e.due_date, salesperson_id: e.salesperson_id, notes: e.notes, lines: e.lines.map(function (l) { return { product_id: l.product_id || null, description: l.description, qty: l.qty, unit: l.unit, unit_price: l.unit_price, vat: !!l.vat }; }) }; }
    async function save(send) {
      var b = send ? $("#eSend") : $("#eSave"); b.disabled = true;
      try { await FIN.run("invoice_save", args()); e.op = FIN.uuid();
        if (send) { var r = await FIN.run("invoice_post", { id: e.realId }); toast("Sent: " + r.number, "ok"); } else toast("Draft saved", "ok");
        var idd = e.realId; edit = null; await FIN.refresh(); go("invoice?id=" + idd + "&edit=0");
      } catch (er) { toast(er.message, "err"); var m = $("#main .msg--err"); m.textContent = er.message; m.classList.remove("hidden"); }
      finally { b.disabled = false; }
    }
    $("#eSave").onclick = function () { save(false); }; $("#eSend").onclick = function () { save(true); };
    if ($("#eDel")) $("#eDel").onclick = function () { if (confirm("Delete this draft?")) FIN.run("invoice_cancel", { id: e.realId }).then(function () { edit = null; toast("Draft deleted", "ok"); return FIN.refresh(); }).then(function () { go("customers"); }).catch(function (er) { toast(er.message, "err"); }); };
  }
  function pickInvoiceToPay() {
    var oi = sorted(openInvoices(), function (a, b) { return a.due_date < b.due_date ? -1 : 1; });
    if (!oi.length) { toast("No unpaid invoices to record a payment against."); return; }
    dlg("Record a customer payment", '<div class="stack"><label class="f">Which invoice?<select class="in" id="pI">' + oi.map(function (i) { return '<option value="' + i.id + '">' + esc(i.number + " · " + custName(i.customer_id) + " · owes " + naira(i.due)) + "</option>"; }).join("") + '</select></label><div class="formfoot"><button class="btn btn--primary" id="pGo">Next</button></div></div>', function (b) {
      $("#pGo", b).onclick = function () { payForm(byId("invoices", $("#pI", b).value)); };
    });
  }
  function payForm(i) {
    var op = FIN.uuid(), pid = FIN.uuid();
    dlg("Payment for " + i.number, '<form class="stack" id="f">' + errBox() + '<p>' + esc(custName(i.customer_id)) + " still owes <b>" + naira(i.due) + '</b>. Part payments are fine.</p><div class="grid2"><label class="f">Amount received ₦<input class="in num" id="pA" type="number" step="0.01" min="0.01" max="' + num(i.due) + '" value="' + num(i.due) + '" required /></label><label class="f">Into account<select class="in" id="pM">' + moneyOpts("zenith") + "</select></label></div>"
      + '<div class="grid2"><label class="f">Date received<input class="in" id="pD" type="date" max="' + today() + '" value="' + today() + '" required /></label><label class="f">Method<select class="in" id="pMe"><option value="transfer">Bank transfer</option><option value="pos">POS</option><option value="cash">Cash</option><option value="cheque">Cheque</option><option value="other">Other</option></select></label></div>'
      + '<label class="f">Reference (optional)<input class="in" id="pR" placeholder="Bank ref / teller no." /></label><div class="formfoot"><button class="btn btn--primary">' + ic("f-check") + "Record payment</button></div></form>", function (b) {
      $("#pMe", b).onchange = function () { if ($("#pMe", b).value === "cash") $("#pM", b).value = "cash"; };
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("receive", { id: pid, invoice_id: i.id, amount: $("#pA", b).value, money_id: $("#pM", b).value, paid_on: $("#pD", b).value, method: $("#pMe", b).value, ref: $("#pR", b).value }, "Payment recorded", $("button", e.target), op).catch(function () {}); };
    });
  }
  function creditForm(i) {
    var thr = num((S().settings || {}).credit_threshold || 100000), cid = FIN.uuid(), op = FIN.uuid();
    dlg("Credit note on " + i.number, '<form class="stack" id="f">' + errBox() + "<p>Reduces what " + esc(custName(i.customer_id)) + " owes (now " + naira(i.due) + "). Over <b>" + naira(thr) + "</b> it waits for the CEO's approval.</p>"
      + '<div class="grid2"><label class="f">Amount ₦<input class="in num" id="cA" type="number" step="0.01" min="0.01" max="' + num(i.due) + '" required /></label><label class="f">Date<input class="in" id="cD" type="date" max="' + today() + '" value="' + today() + '" /></label></div>'
      + '<label class="f">Reason<input class="in" id="cR" required minlength="3" placeholder="e.g. returned spoiled carcass, short weight" /></label><label class="rolecb"><input type="checkbox" id="cV" /> Includes VAT 7.5%</label><div class="formfoot"><button class="btn btn--primary">Raise credit note</button></div></form>', function (b) {
      $("#f", b).onsubmit = function (e) {
        e.preventDefault(); var amt = num($("#cA", b).value), vat = $("#cV", b).checked, base = vat ? r2(amt / 1.075) : amt;
        run("credit_note", { id: cid, invoice_id: i.id, date: $("#cD", b).value, reason: $("#cR", b).value, lines: [{ description: "Credit: " + $("#cR", b).value, qty: 1, unit_price: base, vat: vat }] }, amt > thr ? "Credit note sent to the CEO for approval" : "Credit note posted", $("button", e.target), op).catch(function () {});
      };
    });
  }

  // ================= VENDORS =================
  function poDue(b) { return num(b.amount) - num(b.paid_amount); }
  function viewVendors(q) {
    var tab = q.tab || "bills", claims = list("expenses");
    var h = offnote() + '<div class="hello"><div><h1>Vendors</h1><p>Bills to pay (from Purchases and others), refunds and staff expense claims.</p></div><div class="acts">'
      + (can("bills") ? '<button class="btn btn--primary" id="bBill">' + ic("f-plus") + "Other bill</button><button class=\"btn\" id=\"bRef\">Vendor refund</button>" : "")
      + (can("claim") ? '<button class="btn" id="bClaim">' + ic("f-cash") + "Claim expense</button>" : "") + "</div></div>";
    h += subtabs("vendors", tab, [["bills", "Bills to pay", poBillsOpen().length + billsOpen().length], ["paid", "Paid bills"], ["refunds", "Refunds", list("refunds").length], ["claims", "Employee expenses", claims.filter(function (e) { return e.status === "submitted" || e.status === "approved"; }).length], ["aging", "Payables aging"], ["list", "Vendors"]]);
    if (tab === "bills") h += billsView(false);
    else if (tab === "paid") h += billsView(true);
    else if (tab === "refunds") h += refundsView();
    else if (tab === "claims") h += claimsView(claims);
    else if (tab === "aging") h += payAgingView();
    else if (tab === "list") h += vendorList();
    $("#main").innerHTML = h; wireVendors();
  }
  function wireVendors() {
    if ($("#bBill")) $("#bBill").onclick = function () { billForm(); };
    if ($("#bRef")) $("#bRef").onclick = refundForm;
    if ($("#bClaim")) $("#bClaim").onclick = claimForm;
    $$("[data-paypo]").forEach(function (b) { b.onclick = function () { payPOForm(list("po_bills").find(function (x) { return x.po_id === b.dataset.paypo; })); }; });
    $$("[data-paybill]").forEach(function (b) { b.onclick = function () { payBillForm(byId("bills", b.dataset.paybill)); }; });
    $$("[data-cancelbill]").forEach(function (b) { b.onclick = function () { var bl = byId("bills", b.dataset.cancelbill); dlg("Cancel " + bl.number, '<form class="stack" id="f">' + errBox() + '<label class="f">Reason<input class="in" id="why" required minlength="3" /></label><div class="formfoot"><button class="btn btn--danger">Cancel bill</button></div></form>', function (d) { $("#f", d).onsubmit = function (e) { e.preventDefault(); run("bill_cancel", { id: bl.id, reason: $("#why", d).value }, "Bill cancelled", $("button", e.target)).catch(function () {}); }; }); }; });
    $$("[data-exp]").forEach(function (b) { b.onclick = function () { expenseAction(b.dataset.exp, b.dataset.do); }; });
    $$("[data-photo]").forEach(function (b) { b.onclick = async function () { try { var ph = await FIN.rpc("fin_expense_photo", { p_id: b.dataset.photo }); dlg("Receipt", ph ? '<img src="' + esc(ph) + '" style="max-width:100%" />' : "No photo."); } catch (e) { toast(e.message, "err"); } }; });
    if ($("#csvPay")) $("#csvPay").onclick = function () { downloadCSV("payables-aging-" + today() + ".csv", payAgingRows()); };
  }
  function allBills(paid) {
    var rows = [];
    list("po_bills").forEach(function (b) { if (!!b.is_paid === paid) rows.push({ src: "po", id: b.po_id, number: b.po_number, ref: b.invoice_ref, who: b.vendor, date: b.invoice_date, due: b.due_date, amount: num(b.amount), paid: num(b.paid_amount), owed: b.is_paid ? 0 : num(b.amount), what: "Purchase order (from Purchases)", paidOn: b.paid_on, by: b.entered_by, money: b.money_id, raw: b }); });
    list("bills").forEach(function (b) { if (b.status === "cancelled" && !paid) return; var isPaid = b.status === "paid" || b.status === "cancelled"; if (isPaid !== paid) return; rows.push({ src: "bill", id: b.id, number: b.number, ref: b.ref, who: b.vendor || b.payee, date: b.bill_date, due: b.due_date, amount: num(b.amount), paid: num(b.paid), owed: num(b.amount) - num(b.paid), what: accName(b.account_code) + (b.description ? " · " + b.description : ""), status: b.status, raw: b }); });
    return sorted(rows, function (a, b) { return paid ? (b.date > a.date ? 1 : -1) : (a.due < b.due ? -1 : 1); });
  }
  function billsView(paid) {
    var rows = allBills(paid), tot = rows.reduce(function (s, r) { return s + r.owed; }, 0);
    var h = paid ? "" : '<div class="cards cards--4" style="margin-bottom:16px">' + bigCard("c-owe", "f-doc", "Total to pay", naira(tot), rows.length + " bill" + (rows.length === 1 ? "" : "s"))
      + bigCard("c-exp", "i-bell", "Overdue", naira(rows.filter(function (r) { return r.due < today(); }).reduce(function (s, r) { return s + r.owed; }, 0)), rows.filter(function (r) { return r.due < today(); }).length + " past due date")
      + bigCard("c-owed", "f-swap", "Due in 3 days", naira(rows.filter(function (r) { return r.due >= today() && r.due <= addDays(today(), 3); }).reduce(function (s, r) { return s + r.owed; }, 0)), "plan the cash")
      + bigCard("c-profit", "f-out", "Staff to reimburse", naira(list("expenses").filter(function (e) { return e.status === "approved"; }).reduce(function (s, e) { return s + num(e.amount); }, 0)), "approved claims not yet paid") + "</div>";
    h += '<p class="smallnote">Purchase-order bills come straight from the Purchases app (entered there by the Accountant after QA). Paying one here uses the Purchases payment step, so both apps always agree. PO bills are due ' + num((S().settings || {}).po_terms_days || 30) + " days after the vendor's invoice date.</p>";
    return h + '<div class="wcard" style="padding:0">' + (rows.length ? '<table class="tbl"><thead><tr><th>Bill</th><th>Vendor</th><th>For</th><th>Bill date</th><th>' + (paid ? "Paid on" : "Due") + '</th><th class="r">Amount</th><th class="r">' + (paid ? "Paid" : "Still to pay") + "</th><th></th></tr></thead><tbody>"
      + rows.map(function (r) { var late = !paid && r.due < today(); return "<tr><td><span class=mono>" + esc(r.number) + "</span>" + (r.ref ? "<br><span class=smallnote>vendor ref " + esc(r.ref) + "</span>" : "") + "</td><td>" + esc(r.who) + "</td><td>" + esc(r.what) + "</td><td>" + dshort(r.date) + "</td><td>" + (paid ? dshort(r.paidOn || "") || (r.status === "cancelled" ? stChip("cancelled", "Cancelled") : "—") : dshort(r.due) + (late ? " " + stChip("overdue", daysBetween(r.due, today()) + "d late") : "")) + '</td><td class="r num">' + naira(r.amount) + '</td><td class="r num"><b>' + naira(paid ? r.paid : r.owed) + "</b></td><td>"
        + (!paid && can("pay_bills") ? (r.src === "po" ? '<button class="btn btn--sm btn--primary" data-paypo="' + r.id + '">Pay</button>' : '<button class="btn btn--sm btn--primary" data-paybill="' + r.id + '">Pay</button>' + (r.paid ? "" : ' <button class="btn btn--sm" data-cancelbill="' + r.id + '">Cancel</button>')) : (r.src === "po" ? '<a class="smallnote" href="../purchases/#/po?id=' + r.id + '">Open in Purchases</a>' : "")) + "</td></tr>"; }).join("") + "</tbody></table>"
      : '<div class="empty" style="padding:30px">' + (paid ? "No paid bills yet." : "No bills waiting to be paid.") + "</div>") + "</div>";
  }
  function payAgingRows() {
    var out = [["Vendor", BUCKETS[0], BUCKETS[1], BUCKETS[2], BUCKETS[3], BUCKETS[4], "Total"]], m = {};
    allBills(false).forEach(function (r) { m[r.who] = m[r.who] || [0, 0, 0, 0, 0]; m[r.who][bucket(r.due)] += r.owed; });
    Object.keys(m).sort().forEach(function (k) { out.push([k].concat(m[k].map(r2)).concat([r2(m[k].reduce(function (a, b) { return a + b; }, 0))])); });
    return out;
  }
  function payAgingView() {
    var rows = payAgingRows();
    return '<div class="toolbar"><b style="color:var(--purple)">Money we owe vendors, by how late it is</b><div class="r"><button class="btn btn--sm" id="csvPay">' + ic("f-csv") + "CSV</button></div></div>" + agingCards(allBills(false), "due", "owed")
      + '<div class="wcard" style="padding:0">' + (rows.length > 1 ? '<table class="tbl"><thead><tr>' + rows[0].map(function (c, k) { return "<th" + (k ? ' class="r"' : "") + ">" + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.slice(1).map(function (r) { return "<tr>" + r.map(function (c, k) { return k ? '<td class="r num">' + (c ? naira(c) : "—") + "</td>" : "<td><b>" + esc(c) + "</b></td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>" : '<div class="empty" style="padding:30px">We owe nothing right now.</div>') + "</div>";
  }
  function vendorList() {
    var owe = {}; allBills(false).forEach(function (r) { owe[r.who] = (owe[r.who] || 0) + r.owed; });
    var paidY = {}, ys = today().slice(0, 4); allBills(true).forEach(function (r) { if (String(r.paidOn || r.date).slice(0, 4) === ys) paidY[r.who] = (paidY[r.who] || 0) + r.paid; });
    return '<p class="smallnote">Vendors are managed in the Purchases app (one list for the whole platform).</p><div class="wcard" style="padding:0"><table class="tbl"><thead><tr><th>Vendor</th><th class="r">Paid this year</th><th class="r">We owe</th></tr></thead><tbody>'
      + list("vendors").map(function (v) { return "<tr><td><b>" + esc(v.name) + "</b>" + (v.own_farm ? ' <span class="st st-approved">own farm</span>' : "") + '</td><td class="r num">' + naira(paidY[v.name] || 0) + '</td><td class="r num"><b>' + naira(owe[v.name] || 0) + "</b></td></tr>"; }).join("") + "</tbody></table></div>";
  }
  function refundsView() {
    var rows = list("refunds");
    return '<div class="wcard" style="padding:0">' + (rows.length ? '<table class="tbl"><thead><tr><th>Number</th><th>Date</th><th>Vendor</th><th>Reason</th><th>Into</th><th>Booked against</th><th class="r">Amount</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td class="mono">' + esc(r.number) + "</td><td>" + dshort(r.received_on) + "</td><td>" + esc(r.vendor || r.payee) + "</td><td>" + esc(r.reason) + "</td><td>" + esc(moneyName(r.money_id)) + "</td><td>" + esc(accName(r.account_code)) + '</td><td class="r num"><b>' + naira(r.amount) + "</b></td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty" style="padding:30px">No vendor refunds yet.</div>') + "</div>";
  }
  var EXP_ST = { submitted: "Waiting for approval", approved: "Approved · to reimburse", rejected: "Rejected", reimbursed: "Reimbursed", withdrawn: "Withdrawn" };
  function claimsView(claims) {
    var rows = sorted(claims, function (a, b) { return b.created_at > a.created_at ? 1 : -1; });
    return '<p class="smallnote">Claim → approve (Accountant, CEO or Admin — never your own) → reimburse (Accountant or Admin, never your own).</p><div class="wcard" style="padding:0">' + (rows.length ? '<table class="tbl"><thead><tr><th>Number</th><th>Who</th><th>Spent on</th><th>For</th><th class="r">Amount</th><th>Status</th><th>Decided by</th><th></th></tr></thead><tbody>'
      + rows.map(function (e) { var mine = e.claimant_uid === meId(), btns = "";
        if (e.status === "submitted" && can("approve_expense") && !mine) btns = '<button class="btn btn--sm btn--ok" data-exp="' + e.id + '" data-do="approve">Approve</button> <button class="btn btn--sm" data-exp="' + e.id + '" data-do="reject">Reject</button>';
        else if (e.status === "submitted" && mine) btns = '<button class="btn btn--sm" data-exp="' + e.id + '" data-do="withdraw">Withdraw</button>' + (can("approve_expense") ? ' <span class="smallnote">someone else approves</span>' : "");
        else if (e.status === "approved" && can("reimburse") && !mine) btns = '<button class="btn btn--sm btn--primary" data-exp="' + e.id + '" data-do="reimburse">Reimburse</button>';
        return '<tr><td class="mono">' + esc(e.number) + "</td><td>" + esc(e.claimant_name) + "</td><td>" + dshort(e.spent_on) + "</td><td>" + esc(accName(e.account_code)) + "<br><span class=smallnote>" + esc(e.description) + "</span>" + (e.has_photo ? ' <a href="javascript:void 0" data-photo="' + e.id + '" class="smallnote">receipt</a>' : "") + '</td><td class="r num"><b>' + naira(e.amount) + "</b></td><td>" + stChip(e.status, EXP_ST[e.status]) + "</td><td>" + (e.decided_by ? esc(e.decided_by) + ' <span class="ofbadge">' + esc(e.decided_office) + "</span>" + (e.reject_reason ? "<br><span class=smallnote>" + esc(e.reject_reason) + "</span>" : "") : "—") + (e.reimbursed_by ? "<br><span class=smallnote>Paid by " + esc(e.reimbursed_by) + " from " + esc(moneyName(e.money_id)) + "</span>" : "") + "</td><td>" + btns + "</td></tr>"; }).join("") + "</tbody></table>"
      : '<div class="empty" style="padding:30px">No expense claims yet.</div>') + "</div>";
  }
  function viewClaims() { var h = offnote() + '<div class="hello"><div><h1>My expenses</h1><p>Money you spent for the business and want back.</p></div><div class="acts"><button class="btn btn--primary" id="bClaim">' + ic("f-plus") + "Claim expense</button></div></div>" + claimsView(list("expenses")); $("#main").innerHTML = h; wireVendors(); }
  function expenseAction(id, how) {
    if (how === "approve") { run("expense_approve", { id: id }, "Claim approved").catch(function () {}); return; }
    if (how === "withdraw") { if (confirm("Withdraw this claim?")) run("expense_withdraw", { id: id }, "Claim withdrawn").catch(function () {}); return; }
    if (how === "reject") { dlg("Reject claim", '<form class="stack" id="f">' + errBox() + '<label class="f">Reason<input class="in" id="why" required minlength="3" /></label><div class="formfoot"><button class="btn btn--danger">Reject</button></div></form>', function (b) { $("#f", b).onsubmit = function (e) { e.preventDefault(); run("expense_reject", { id: id, reason: $("#why", b).value }, "Claim rejected", $("button", e.target)).catch(function () {}); }; }); return; }
    var x = byId("expenses", id), op = FIN.uuid();
    dlg("Reimburse " + x.claimant_name, '<form class="stack" id="f">' + errBox() + "<p>" + esc(x.number) + " · " + naira(x.amount) + " · " + esc(x.description) + '</p><div class="grid2"><label class="f">Pay from<select class="in" id="rM">' + moneyOpts("cash") + '</select></label><label class="f">Date<input class="in" type="date" id="rD" max="' + today() + '" value="' + today() + '" /></label></div><label class="f">Reference<input class="in" id="rR" /></label><div class="formfoot"><button class="btn btn--primary">Reimburse ' + naira(x.amount) + "</button></div></form>", function (b) {
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("expense_reimburse", { id: id, money_id: $("#rM", b).value, paid_on: $("#rD", b).value, ref: $("#rR", b).value }, "Reimbursed", $("button", e.target), op).catch(function () {}); };
    });
  }
  function readPhoto(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader(); fr.onload = function () { var im = new Image(); im.onload = function () { var s = Math.min(1, 1000 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL("image/jpeg", 0.7)); }; im.onerror = rej; im.src = fr.result; }; fr.onerror = rej; fr.readAsDataURL(file);
    });
  }
  function claimForm() {
    var id = FIN.uuid(), op = FIN.uuid();
    dlg("Claim an expense", '<form class="stack" id="f">' + errBox() + '<div class="grid2"><label class="f">Amount ₦<input class="in num" id="xA" type="number" step="0.01" min="0.01" required /></label><label class="f">Date spent<input class="in" type="date" id="xD" max="' + today() + '" value="' + today() + '" /></label></div><label class="f">What for<select class="in" id="xC">' + accOpts(function (a) { return a.pick && a.type === "expense"; }, "6850") + '</select></label><label class="f">Description<input class="in" id="xS" required minlength="3" placeholder="e.g. Taxi to deliver to LSG Sky Chef" /></label><label class="f">Receipt photo (optional)<input class="in" type="file" accept="image/*" id="xP" /></label><div class="formfoot"><button class="btn btn--primary">Submit claim</button></div></form>', function (b) {
      $("#f", b).onsubmit = async function (e) { e.preventDefault(); var ph = ""; try { if ($("#xP", b).files[0]) ph = await readPhoto($("#xP", b).files[0]); } catch (er) {} run("expense_claim", { id: id, amount: $("#xA", b).value, spent_on: $("#xD", b).value, account_code: $("#xC", b).value, description: $("#xS", b).value, receipt_photo: ph }, "Claim submitted — approvers alerted", $("button", e.target), op).catch(function () {}); };
    });
  }
  function vendorSelect(idSel) { return '<select class="in" id="' + idSel + '"><option value="">— not a Purchases vendor (type below) —</option>' + list("vendors").map(function (v) { return '<option value="' + v.id + '">' + esc(v.name) + "</option>"; }).join("") + "</select>"; }
  function billForm() {
    var id = FIN.uuid(), op = FIN.uuid();
    dlg("Other bill (not from a PO)", '<form class="stack" id="f">' + errBox() + '<p class="smallnote">Rent, diesel, NEPA, repairs… Bills for goods on a purchase order come from Purchases automatically.</p><label class="f">Vendor' + vendorSelect("bV") + '</label><label class="f">…or who is it from<input class="in" id="bP" placeholder="e.g. Landlord, AEDC, diesel depot" /></label>'
      + '<div class="grid2"><label class="f">What for<select class="in" id="bC">' + accOpts(function (a) { return a.pick; }, "6200") + '</select></label><label class="f">Amount ₦<input class="in num" id="bA" type="number" step="0.01" min="0.01" required /></label></div>'
      + '<div class="grid3"><label class="f">Bill date<input class="in" type="date" id="bD" max="' + today() + '" value="' + today() + '" /></label><label class="f">Due date<input class="in" type="date" id="bDue" value="' + addDays(today(), 7) + '" /></label><label class="f">Vendor ref<input class="in" id="bR" /></label></div><label class="f">Description<input class="in" id="bS" /></label><div class="formfoot"><button class="btn btn--primary">Save bill</button></div></form>', function (b) {
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("bill_save", { id: id, vendor_id: $("#bV", b).value || null, payee: $("#bP", b).value, account_code: $("#bC", b).value, amount: $("#bA", b).value, bill_date: $("#bD", b).value, due_date: $("#bDue", b).value, ref: $("#bR", b).value, description: $("#bS", b).value }, "Bill saved", $("button", e.target), op).catch(function () {}); };
    });
  }
  function payBillForm(bl) {
    var op = FIN.uuid(), pid = FIN.uuid(), due = num(bl.amount) - num(bl.paid);
    dlg("Pay " + bl.number, '<form class="stack" id="f">' + errBox() + "<p>" + esc(bl.vendor || bl.payee) + " · still to pay <b>" + naira(due) + '</b>. Part payments are fine.</p><div class="grid2"><label class="f">Amount ₦<input class="in num" id="pA" type="number" step="0.01" min="0.01" max="' + due + '" value="' + due + '" /></label><label class="f">Pay from<select class="in" id="pM">' + moneyOpts("zenith") + '</select></label></div><div class="grid2"><label class="f">Date<input class="in" type="date" id="pD" max="' + today() + '" value="' + today() + '" /></label><label class="f">Reference<input class="in" id="pR" /></label></div><div class="formfoot"><button class="btn btn--primary">Pay</button></div></form>', function (b) {
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("bill_pay", { id: pid, bill_id: bl.id, amount: $("#pA", b).value, money_id: $("#pM", b).value, paid_on: $("#pD", b).value, ref: $("#pR", b).value }, "Payment recorded", $("button", e.target), op).catch(function () {}); };
    });
  }
  function payPOForm(pb) {
    var op = FIN.uuid(), pr = (S().me || {}).pur_roles || [];
    var okPur = pr.indexOf("accountant") >= 0 || pr.indexOf("admin") >= 0;
    dlg("Pay " + pb.po_number, '<form class="stack" id="f">' + errBox() + "<p>" + esc(pb.vendor) + " · vendor invoice " + esc(pb.invoice_ref) + " · <b>" + naira(pb.amount) + "</b></p><p class=\"smallnote\">This uses the Purchases payment step: the PO turns <b>Paid</b> in Purchases too, and Finance books it from the account you choose." + (okPur ? "" : ' <b class="neg">You need the Accountant or Admin role in Purchases to pay PO bills.</b>') + '</p><div class="grid2"><label class="f">Amount ₦<input class="in num" id="pA" type="number" step="0.01" min="0.01" value="' + num(pb.amount) + '" /></label><label class="f">Pay from<select class="in" id="pM">' + moneyOpts("zenith") + '</select></label></div><div class="grid2"><label class="f">Date<input class="in" type="date" id="pD" max="' + today() + '" value="' + today() + '" /></label><label class="f">Reference<input class="in" id="pR" /></label></div><div class="formfoot"><button class="btn btn--primary">Pay PO bill</button></div></form>', function (b) {
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("pay_po", { po_id: pb.po_id, amount: $("#pA", b).value, money_id: $("#pM", b).value, paid_on: $("#pD", b).value, ref: $("#pR", b).value }, "Paid — Purchases updated too", $("button", e.target), op).catch(function () {}); };
    });
  }
  function refundForm() {
    var id = FIN.uuid(), op = FIN.uuid();
    dlg("Vendor refund (money back)", '<form class="stack" id="f">' + errBox() + '<label class="f">Vendor' + vendorSelect("fV") + '</label><label class="f">…or who refunded<input class="in" id="fP" /></label><div class="grid2"><label class="f">Amount ₦<input class="in num" id="fA" type="number" step="0.01" min="0.01" required /></label><label class="f">Received into<select class="in" id="fM">' + moneyOpts("zenith") + '</select></label></div><div class="grid2"><label class="f">Reduces<select class="in" id="fC">' + accOpts(function (a) { return a.type === "expense"; }, "5000") + '</select></label><label class="f">Date<input class="in" type="date" id="fD" max="' + today() + '" value="' + today() + '" /></label></div><label class="f">Reason<input class="in" id="fR" required minlength="3" placeholder="e.g. overcharge returned, rejected goods" /></label><div class="formfoot"><button class="btn btn--primary">Record refund</button></div></form>', function (b) {
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("refund", { id: id, vendor_id: $("#fV", b).value || null, payee: $("#fP", b).value, amount: $("#fA", b).value, money_id: $("#fM", b).value, account_code: $("#fC", b).value, received_on: $("#fD", b).value, reason: $("#fR", b).value }, "Refund recorded", $("button", e.target), op).catch(function () {}); };
    });
  }

  // ================= BANK & CASH =================
  function viewMoney() {
    var h = offnote() + '<div class="hello"><div><h1>Bank &amp; cash</h1><p>Zenith Bank, Opay, Moniepoint and Cash. Every payment, bill, claim and transfer moves these balances automatically.</p></div><div class="acts">'
      + (can("money") ? '<button class="btn btn--primary" id="bTrf">' + ic("f-swap") + "Move money</button>" : "") + "</div></div>";
    h += '<div class="money-grid">' + list("money_accounts").map(function (m) { return moneyCard(m, false); }).join("") + "</div>";
    h += '<div class="cards cards--3" style="margin-top:16px">' + bigCard("c-profit", "f-bank", "All bank & cash", naira(moneyTotal()), "four accounts together")
      + bigCard("c-income", "f-in", "Money in this month", naira(flow(monthStart(today()), today()).inn), "payments, refunds, transfers in")
      + bigCard("c-exp", "f-out", "Money out this month", naira(flow(monthStart(today()), today()).out), "bills, claims, transfers out") + "</div>";
    var trs = list("transfers");
    h += '<div class="sech"><h2>Transfers between accounts</h2></div><div class="wcard" style="padding:0">' + (trs.length ? '<table class="tbl"><thead><tr><th>Number</th><th>Date</th><th>From</th><th>To</th><th>Note</th><th>By</th><th class="r">Bank charge</th><th class="r">Amount</th></tr></thead><tbody>' + trs.map(function (t) { return '<tr><td class="mono">' + esc(t.number) + "</td><td>" + dshort(t.moved_on) + "</td><td>" + esc(moneyName(t.from_id)) + "</td><td>" + esc(moneyName(t.to_id)) + "</td><td>" + esc(t.note) + "</td><td>" + esc(t.created_by) + '</td><td class="r num">' + (num(t.fee) ? naira(t.fee, true) : "—") + '</td><td class="r num"><b>' + naira(t.amount) + "</b></td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty" style="padding:24px">No transfers yet.</div>') + "</div>";
    $("#main").innerHTML = h; wireMoneyCards();
    if ($("#bTrf")) $("#bTrf").onclick = transferForm;
  }
  function flow(from, to) {
    var codes = list("money_accounts").map(function (m) { return m.code; }), inn = 0, out = 0;
    postedJ().forEach(function (j) { if (j.date < from || j.date > to || j.source === "transfer" || j.source === "opening") return; (j.lines || []).forEach(function (l) { if (codes.indexOf(l[1]) >= 0) { inn += num(l[2]); out += num(l[3]); } }); });
    return { inn: inn, out: out };
  }
  function wireMoneyCards() {
    $$("[data-go]").forEach(function (b) { b.addEventListener("click", function (e) { if (e.target.closest("[data-mact]")) return; go(b.dataset.go); }); });
    $$("[data-mact]").forEach(function (b) { b.addEventListener("click", function (e) { e.stopPropagation(); var m = byId("money_accounts", b.dataset.m); if (b.dataset.mact === "open") openingForm(m); else if (b.dataset.mact === "low") lowForm(m); else go("account?id=" + m.id); }); });
  }
  function openingForm(m) {
    dlg("Opening balance · " + m.name, '<form class="stack" id="f">' + errBox() + '<p>The amount in ' + esc(m.name) + ' on the day Finance starts. Changing it later posts only the difference (the old figure stays in the history).</p><div class="grid2"><label class="f">Opening balance ₦<input class="in num" id="oA" type="number" step="0.01" value="' + num(m.opening_balance) + '" required /></label><label class="f">As at date<input class="in" type="date" id="oD" max="' + today() + '" value="' + (m.opening_date || today()) + '" /></label></div><div class="formfoot"><button class="btn btn--primary">Save opening balance</button></div></form>', function (b) {
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("opening", { money_id: m.id, amount: $("#oA", b).value, date: $("#oD", b).value }, "Opening balance saved", $("button", e.target)).catch(function () {}); };
    });
  }
  function lowForm(m) {
    dlg("Low-balance alert · " + m.name, '<form class="stack" id="f">' + errBox() + '<p>Alert the Accountant, CEO and Admin (once a day) when the balance drops below this. 0 = off.</p><label class="f">Alert below ₦<input class="in num" id="lA" type="number" step="1" min="0" value="' + num(m.low_balance) + '" /></label><div class="formfoot"><button class="btn btn--primary">Save</button></div></form>', function (b) {
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("money_settings", { money_id: m.id, low_balance: $("#lA", b).value }, "Alert level saved", $("button", e.target)).catch(function () {}); };
    });
  }
  function transferForm() {
    var id = FIN.uuid(), op = FIN.uuid();
    dlg("Move money between accounts", '<form class="stack" id="f">' + errBox() + '<div class="grid2"><label class="f">From<select class="in" id="tF">' + moneyOpts("zenith") + '</select></label><label class="f">To<select class="in" id="tT">' + moneyOpts("cash") + '</select></label></div><div class="grid3"><label class="f">Amount ₦<input class="in num" id="tA" type="number" step="0.01" min="0.01" required /></label><label class="f">Bank charge ₦<input class="in num" id="tC" type="number" step="0.01" min="0" value="0" /></label><label class="f">Date<input class="in" type="date" id="tD" max="' + today() + '" value="' + today() + '" /></label></div><label class="f">Note<input class="in" id="tN" placeholder="e.g. Cash for Kuje market" /></label><div class="formfoot"><button class="btn btn--primary">Move money</button></div></form>', function (b) {
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("transfer", { id: id, from_id: $("#tF", b).value, to_id: $("#tT", b).value, amount: $("#tA", b).value, fee: $("#tC", b).value, moved_on: $("#tD", b).value, note: $("#tN", b).value }, "Money moved", $("button", e.target), op).catch(function () {}); };
    });
  }
  var SRC_LABEL = { invoice: "Invoice", invoice_cancel: "Invoice cancelled", credit_note: "Credit note", receipt: "Customer payment", bill: "Bill", bill_cancel: "Bill cancelled", bill_payment: "Bill paid", pur_bill: "PO bill (Purchases)", pur_payment: "PO paid (Purchases)", pur_settle: "PO settled", refund: "Vendor refund", expense: "Expense claim", expense_reimburse: "Claim reimbursed", transfer: "Transfer", opening: "Opening balance", manual: "Manual entry" };
  function acctTxns(code) {
    var rows = [];
    postedJ().forEach(function (j) { (j.lines || []).forEach(function (l) { if (l[1] === code) rows.push({ j: j, line: l, amt: num(l[2]) - num(l[3]) }); }); });
    rows.sort(function (a, b) { return a.j.date < b.j.date ? -1 : a.j.date > b.j.date ? 1 : (a.line[0] - b.line[0]); });
    var run_ = 0; rows.forEach(function (r) { run_ += r.amt; r.bal = run_; });
    return rows.reverse();
  }
  function viewAccount(q) {
    var m = byId("money_accounts", q.id); if (!m) { go("money"); return; }
    var rows = acctTxns(m.code), bl = list("bank_lines").filter(function (b) { return b.money_id === m.id; }), tab = q.tab || "txns";
    var h = offnote() + '<div class="hello"><div><h1>' + esc(m.name) + '</h1><p>Every naira in and out of this account.</p></div><div class="acts"><a class="btn" href="#/money">Back</a></div></div>';
    h += '<div class="cards cards--4" style="margin-bottom:16px">' + moneyCard(m, false).replace('data-go="account?id=' + m.id + '"', "") + bigCard("c-income", "f-in", "Money in (all time)", naira(rows.filter(function (r) { return r.amt > 0; }).reduce(function (s, r) { return s + r.amt; }, 0)), rows.filter(function (r) { return r.amt > 0; }).length + " entries")
      + bigCard("c-exp", "f-out", "Money out (all time)", naira(-rows.filter(function (r) { return r.amt < 0; }).reduce(function (s, r) { return s + r.amt; }, 0)), rows.filter(function (r) { return r.amt < 0; }).length + " entries")
      + bigCard(bl.filter(function (b) { return b.status === "unmatched"; }).length ? "c-owe" : "c-profit", "f-check", "Bank statement", bl.filter(function (b) { return b.status === "matched"; }).length + " / " + bl.length + " matched", bl.filter(function (b) { return b.status === "unmatched"; }).length + " unmatched · " + bl.filter(function (b) { return b.status === "suggested"; }).length + " to confirm") + "</div>";
    h += subtabs("account?id=" + m.id + "&", tab, [["txns", "Transactions", rows.length], ["recon", "Reconcile", bl.filter(function (b) { return b.status === "suggested" || b.status === "unmatched"; }).length]]).replace(/\?id=([^&"]+)&\?tab=/g, "?id=$1&tab=");
    if (tab === "txns") {
      h += '<div class="toolbar"><div class="r"><button class="btn btn--sm" id="csvT">' + ic("f-csv") + "CSV</button></div></div>" + '<div class="wcard" style="padding:0">' + (rows.length ? '<table class="tbl"><thead><tr><th>Date</th><th>Entry</th><th>What</th><th>Details</th><th class="r">In</th><th class="r">Out</th><th class="r">Balance</th></tr></thead><tbody>'
        + rows.map(function (r) { return "<tr><td>" + dshort(r.j.date) + '</td><td class="mono">' + esc(r.j.number) + "</td><td>" + esc(SRC_LABEL[r.j.source] || r.j.source) + "</td><td>" + esc(r.j.memo) + '</td><td class="r num pos">' + (r.amt > 0 ? naira(r.amt, true) : "") + '</td><td class="r num neg">' + (r.amt < 0 ? naira(-r.amt, true) : "") + '</td><td class="r num"><b>' + naira(r.bal, true) + "</b></td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty" style="padding:24px">No transactions yet. Set the opening balance first.</div>') + "</div>";
    } else h += reconView(m, rows, bl);
    $("#main").innerHTML = h; wireMoneyCards();
    if ($("#csvT")) $("#csvT").onclick = function () { downloadCSV(m.id + "-transactions-" + today() + ".csv", [["Date", "Entry", "What", "Details", "In", "Out", "Balance"]].concat(rows.slice().reverse().map(function (r) { return [r.j.date, r.j.number, SRC_LABEL[r.j.source] || r.j.source, r.j.memo, r.amt > 0 ? r2(r.amt) : "", r.amt < 0 ? r2(-r.amt) : "", r2(r.bal)]; }))); };
    wireRecon(m, rows);
  }
  function reconView(m, rows, bl) {
    var matchedJL = {}; bl.forEach(function (b) { if (b.journal_line_id && (b.status === "matched" || b.status === "suggested")) matchedJL[b.journal_line_id] = b; });
    var notOnStmt = rows.filter(function (r) { return !matchedJL[r.line[0]]; });
    var h = (can("reconcile") ? '<div class="wcard" style="margin-bottom:16px"><h3>Upload a bank statement (CSV)</h3><p class="smallnote">Export the statement from ' + esc(m.name) + " as CSV. We read the date, description, amount (or debit/credit columns) and reference, then match each line to the books by amount and date (±3 days). You confirm each match.</p>"
      + '<div class="toolbar"><input type="file" accept=".csv,text/csv" id="stF" class="in" /><button class="btn btn--primary" id="stGo">Upload &amp; match</button><button class="btn" id="stAuto">Match again</button></div><div id="stPrev" class="smallnote"></div></div>' : "");
    var order = { suggested: 0, unmatched: 1, matched: 2, ignored: 3 };
    var lines = sorted(bl, function (a, b) { return order[a.status] - order[b.status] || (a.line_date < b.line_date ? -1 : 1); });
    h += '<div class="wcard" style="padding:0"><table class="tbl"><thead><tr><th>Statement date</th><th>Description</th><th class="r">Amount</th><th>Status</th><th>Matches book entry</th><th></th></tr></thead><tbody>'
      + (lines.length ? lines.map(function (b) { var r = rows.find(function (x) { return x.line[0] === b.journal_line_id; });
        var btn = can("reconcile") ? (b.status === "suggested" ? '<button class="btn btn--sm btn--ok" data-rc="confirm" data-id="' + b.id + '">Confirm</button> <button class="btn btn--sm" data-rc="unmatch" data-id="' + b.id + '">Not this</button>' : b.status === "unmatched" ? '<button class="btn btn--sm" data-rc="pick" data-id="' + b.id + '">Match…</button> <button class="btn btn--sm" data-rc="ignore" data-id="' + b.id + '">Ignore</button>' : '<button class="btn btn--sm" data-rc="unmatch" data-id="' + b.id + '">Undo</button>') : "";
        return "<tr><td>" + dshort(b.line_date) + "</td><td>" + esc(b.description) + (b.ref ? " <span class=smallnote>" + esc(b.ref) + "</span>" : "") + '</td><td class="r num ' + (num(b.amount) < 0 ? "neg" : "pos") + '">' + naira(b.amount, true) + "</td><td>" + stChip(b.status, { suggested: "Suggested match", unmatched: "Not in the books", matched: "Matched", ignored: "Ignored" }[b.status]) + "</td><td>" + (r ? '<span class="mono">' + esc(r.j.number) + "</span> " + dshort(r.j.date) + "<br><span class=smallnote>" + esc(r.j.memo) + "</span>" : "—") + "</td><td>" + btn + "</td></tr>"; }).join("") : '<tr><td colspan="6"><div class="empty" style="padding:20px">No statement uploaded yet.</div></td></tr>') + "</tbody></table></div>";
    h += '<div class="sech"><h2>In the books but not on any statement</h2><p>' + notOnStmt.length + " entries — check these against the bank.</p></div>";
    return h;
  }
  function parseCSV(text) {
    var rows = [], row = [], cell = "", q = false;
    for (var i = 0; i < text.length; i++) { var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true; else if (c === "," || c === ";" || c === "\t") { row.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c; }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim(); }); });
  }
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function parseDate(s) {
    s = String(s || "").trim(); var m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2);
    if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) { var y = m[3].length === 2 ? "20" + m[3] : m[3]; return y + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2); }
    if ((m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s,-]+(\d{2,4})/))) { var y2 = m[3].length === 2 ? "20" + m[3] : m[3], mo = MON[m[2].toLowerCase()]; if (mo) return y2 + "-" + ("0" + mo).slice(-2) + "-" + ("0" + m[1]).slice(-2); }
    return null;
  }
  function money_(s) { s = String(s || "").replace(/[₦,\s]|NGN/gi, ""); if (!s) return 0; var neg = /^\(.*\)$/.test(s) || /DR$/i.test(s); s = s.replace(/[()]|DR$|CR$/gi, ""); var n = Number(s); return isFinite(n) ? (neg ? -Math.abs(n) : n) : 0; }
  function statementRows(text) {
    var t = parseCSV(text); if (t.length < 2) throw new Error("The CSV has no rows.");
    var hi = t.findIndex(function (r) { return r.some(function (c) { return /date/i.test(c); }); }); if (hi < 0) throw new Error("Could not find a header row with a Date column.");
    var hd = t[hi].map(function (c) { return String(c).toLowerCase(); }), f = function (re) { return hd.findIndex(function (c) { return re.test(c); }); };
    var cD = f(/date/), cDe = f(/desc|narr|detail|remark|particular/), cA = f(/^amount|amount$/), cDr = f(/debit|withdraw|money out|dr\b/), cCr = f(/credit|deposit|lodg|money in|cr\b/), cR = f(/ref/);
    var out = [];
    t.slice(hi + 1).forEach(function (r) { var d = parseDate(r[cD]); if (!d) return; var amt = cA >= 0 ? money_(r[cA]) : money_(r[cCr]) - Math.abs(money_(r[cDr])); if (!amt) return; out.push({ date: d, description: cDe >= 0 ? r[cDe] : "", amount: r2(amt), ref: cR >= 0 ? r[cR] : "" }); });
    if (!out.length) throw new Error("No dated amounts found in the CSV.");
    return out;
  }
  function wireRecon(m, rows) {
    var parsed = null, sid = FIN.uuid();
    if ($("#stF")) $("#stF").onchange = function () { var file = $("#stF").files[0]; if (!file) return; var fr = new FileReader(); fr.onload = function () { try { parsed = statementRows(String(fr.result)); $("#stPrev").innerHTML = "Read <b>" + parsed.length + "</b> lines from " + esc(file.name) + " (" + dshort(parsed[0].date) + " – " + dshort(parsed[parsed.length - 1].date) + "). Press Upload &amp; match."; } catch (e) { parsed = null; $("#stPrev").innerHTML = '<span class="neg">' + esc(e.message) + "</span>"; } }; fr.readAsText(file); };
    if ($("#stGo")) $("#stGo").onclick = function () { if (!parsed) { toast("Choose a CSV statement first.", "err"); return; } run("statement_import", { id: sid, money_id: m.id, file_name: ($("#stF").files[0] || {}).name, rows: parsed }, "Statement uploaded — check the suggested matches", $("#stGo")).catch(function () {}); };
    if ($("#stAuto")) $("#stAuto").onclick = function () { var b = list("bank_lines").find(function (x) { return x.money_id === m.id; }); if (!b) { toast("Upload a statement first."); return; } run("recon", { id: b.id, action: "automatch" }, "Matched again", $("#stAuto")).catch(function () {}); };
    $$("[data-rc]").forEach(function (b) { b.onclick = function () {
      var bl = byId("bank_lines", b.dataset.id);
      if (b.dataset.rc !== "pick") { run("recon", { id: bl.id, action: b.dataset.rc }, "Saved").catch(function () {}); return; }
      var used = {}; list("bank_lines").forEach(function (x) { if (x.journal_line_id && x.status !== "ignored" && x.status !== "unmatched") used[x.journal_line_id] = 1; });
      var cands = rows.filter(function (r) { return !used[r.line[0]] && r2(r.amt) === r2(bl.amount); });
      dlg("Match " + naira(bl.amount, true) + " on " + dshort(bl.line_date), cands.length ? '<div class="stack">' + errBox() + '<label class="f">Book entry with the same amount<select class="in" id="cj">' + cands.map(function (r) { return '<option value="' + r.line[0] + '">' + esc(dshort(r.j.date) + " · " + r.j.number + " · " + r.j.memo) + "</option>"; }).join("") + '</select></label><div class="formfoot"><button class="btn btn--primary" id="cgo">Match</button></div></div>' : "<p>No book entry on " + esc(m.name) + " has exactly this amount. If the bank is right, the Accountant records it (e.g. bank charges as a manual entry or a bill), then press Match again.</p>", function (d) {
        if ($("#cgo", d)) $("#cgo", d).onclick = function () { run("recon", { id: bl.id, action: "confirm", journal_line_id: $("#cj", d).value }, "Matched", $("#cgo", d)).catch(function () {}); };
      });
    }; });
  }

  // ================= REPORTS =================
  var REPORTS = [["pl", "Profit & loss"], ["bs", "Balance sheet"], ["cf", "Cash flow"], ["ar", "Receivables aging"], ["ap", "Payables aging"], ["sales", "Sales"], ["suya", "Street Suya"]];
  function period(q) {
    var t = today(), p = q.p || "month", f, to = t;
    if (p === "month") f = monthStart(t);
    else if (p === "last") { f = prevMonth(monthStart(t)); to = monthEnd(f); }
    else if (p === "year") f = t.slice(0, 4) + "-01-01";
    else if (p === "90") f = addDays(t, -89);
    else { f = q.from || monthStart(t); to = q.to || t; }
    var len = daysBetween(f, to) + 1, pf, pt;
    if (p === "month" || p === "last") { pf = prevMonth(monthStart(f)); pt = p === "month" ? addDays(pf, daysBetween(f, to)) : monthEnd(pf); if (pt > monthEnd(pf)) pt = monthEnd(pf); }
    else if (p === "year") { pf = (Number(t.slice(0, 4)) - 1) + "-01-01"; pt = (Number(t.slice(0, 4)) - 1) + to.slice(4); }
    else { pt = addDays(f, -1); pf = addDays(pt, -(len - 1)); }
    return { p: p, from: f, to: to, pfrom: pf, pto: pt };
  }
  function cmp(a, b) { var d = a - b, p = pctChg(a, b); return '<td class="r num">' + naira(b) + '</td><td class="r num ' + (d >= 0 ? "pos" : "neg") + '">' + (p == null ? "—" : (d >= 0 ? "▲ " : "▼ ") + Math.abs(p).toFixed(0) + "%") + "</td>"; }
  function reportData(r, P) {
    var T = [];
    if (r === "pl") {
      var a = pnl(P.from, P.to), b = pnl(P.pfrom, P.pto), rows = [];
      var accs = list("accounts").filter(function (x) { return x.type === "income" || x.type === "expense"; });
      rows.push({ cls: "h", c: ["Money in (income)"] });
      accs.filter(function (x) { return x.type === "income"; }).forEach(function (x) { var va = num(a.byAcc[x.code]), vb = num(b.byAcc[x.code]); if (va || vb) rows.push({ cls: "ind", c: [x.name + (x.grp === "contra_income" ? " (less)" : ""), x.grp === "contra_income" ? -va : va, x.grp === "contra_income" ? -vb : vb] }); });
      rows.push({ cls: "t", c: ["Total income", a.income, b.income] });
      rows.push({ cls: "h", c: ["Cost of goods (meat, livestock, packaging)"] });
      accs.filter(function (x) { return x.grp === "cogs"; }).forEach(function (x) { var va = num(a.byAcc[x.code]), vb = num(b.byAcc[x.code]); if (va || vb) rows.push({ cls: "ind", c: [x.name, va, vb] }); });
      rows.push({ cls: "t", c: ["Gross profit" + (a.netSales ? " (" + (a.gross / a.netSales * 100).toFixed(1) + "% margin)" : ""), a.gross + a.other, b.gross + b.other] });
      rows.push({ cls: "h", c: ["Running costs"] });
      accs.filter(function (x) { return x.grp === "opex"; }).forEach(function (x) { var va = num(a.byAcc[x.code]), vb = num(b.byAcc[x.code]); if (va || vb) rows.push({ cls: "ind", c: [x.name, va, vb] }); });
      rows.push({ cls: "t", c: ["Total running costs", a.opex, b.opex] });
      rows.push({ cls: "t", c: [(a.profit >= 0 ? "Net profit" : "Net loss") + (a.income ? " (" + (a.profit / a.income * 100).toFixed(1) + "% margin)" : ""), a.profit, b.profit] });
      T.push({ title: "Profit & loss · Meats R Us", head: ["", P.from + " – " + P.to, "Previous " + P.pfrom + " – " + P.pto, "Change"], pl: true, rows: rows });
      var sa = suyaSum(P.from, P.to), sb = suyaSum(P.pfrom, P.pto), sr = [];
      (S().suya ? S().suya.branches : []).forEach(function (br) { var x = suyaSum(P.from, P.to, br.id), y = suyaSum(P.pfrom, P.pto, br.id); sr.push({ cls: "ind", c: [br.name + " sales", x.sales, y.sales] }); });
      sr.push({ cls: "t", c: ["Street Suya sales", sa.sales, sb.sales] }); sr.push({ cls: "ind", c: ["Street Suya approved expenses", sa.expenses, sb.expenses] }); sr.push({ cls: "t", c: ["Street Suya after expenses", sa.sales - sa.expenses, sb.sales - sb.expenses] });
      T.push({ title: "Street Suya · separate income line (read from the Street Suya app; not in the Meats R Us books)", head: ["", "This period", "Previous", "Change"], pl: true, rows: sr });
    } else if (r === "bs") {
      var bal = balances(P.to), all = pnl(null, P.to), rows2 = [], sumT = { asset: 0, liability: 0, equity: 0 };
      ["asset", "liability", "equity"].forEach(function (ty) {
        rows2.push({ cls: "h", c: [{ asset: "What we own (assets)", liability: "What we owe (liabilities)", equity: "Owners' share (equity)" }[ty]] });
        list("accounts").filter(function (x) { return x.type === ty; }).forEach(function (x) { var v = (ty === "asset" ? 1 : -1) * num(bal[x.code]); if (Math.abs(v) >= 0.005) { rows2.push({ cls: "ind", c: [x.name, v] }); sumT[ty] += v; } });
        if (ty === "equity") { rows2.push({ cls: "ind", c: ["Profit to date (not yet moved to retained)", all.profit] }); sumT.equity += all.profit; }
        rows2.push({ cls: "t", c: ["Total " + { asset: "assets", liability: "liabilities", equity: "equity" }[ty], sumT[ty]] });
      });
      rows2.push({ cls: "t", c: ["Liabilities + equity", sumT.liability + sumT.equity] });
      T.push({ title: "Balance sheet at " + P.to + (Math.abs(sumT.asset - sumT.liability - sumT.equity) < 0.01 ? " · balances ✓" : " · DOES NOT BALANCE"), head: ["", "Amount"], pl: true, rows: rows2 });
    } else if (r === "cf") {
      var rows3 = [], before = addDays(P.from, -1);
      list("money_accounts").forEach(function (m) {
        var op = num(balances(before)[m.code]), inn = 0, out = 0;
        postedJ().forEach(function (j) { if (j.date < P.from || j.date > P.to) return; (j.lines || []).forEach(function (l) { if (l[1] === m.code) { inn += num(l[2]); out += num(l[3]); } }); });
        rows3.push([m.name, op, inn, out, op + inn - out]);
      });
      var tot = rows3.reduce(function (s, x) { return [s[0], s[1] + x[1], s[2] + x[2], s[3] + x[3], s[4] + x[4]]; }, ["All accounts", 0, 0, 0, 0]); rows3.push(tot);
      T.push({ title: "Cash flow by account · " + P.from + " – " + P.to, head: ["Account", "Start", "Money in", "Money out", "End"], rows: rows3, total: true });
      var kinds = {}, codes = list("money_accounts").map(function (m) { return m.code; });
      postedJ().forEach(function (j) { if (j.date < P.from || j.date > P.to) return; var net = 0; (j.lines || []).forEach(function (l) { if (codes.indexOf(l[1]) >= 0) net += num(l[2]) - num(l[3]); }); if (Math.abs(net) < 0.005) return; var k = SRC_LABEL[j.source] || j.source; kinds[k] = (kinds[k] || 0) + net; });
      T.push({ title: "Where the money came from and went", head: ["Kind", "Net in (+) / out (−)"], rows: Object.keys(kinds).sort().map(function (k) { return [k, kinds[k]]; }) });
    } else if (r === "ar") {
      T.push({ title: "Receivables aging at " + today(), head: agingRows()[0], rows: agingRows().slice(1), total: false });
      T.push({ title: "Unpaid invoices", head: ["Invoice", "Customer", "Due", "Days late", "Still owed"], rows: sorted(openInvoices(), function (a, b) { return a.due_date < b.due_date ? -1 : 1; }).map(function (i) { return [i.number, custName(i.customer_id), i.due_date, Math.max(0, daysBetween(i.due_date, today())), num(i.due)]; }) });
    } else if (r === "ap") {
      T.push({ title: "Payables aging at " + today(), head: payAgingRows()[0], rows: payAgingRows().slice(1) });
      T.push({ title: "Unpaid bills", head: ["Bill", "Vendor", "Due", "Days late", "Still to pay"], rows: allBills(false).map(function (b) { return [b.number, b.who, b.due, Math.max(0, daysBetween(b.due, today())), b.owed]; }) });
    } else if (r === "sales") {
      var sr2 = salesRows(P.from, P.to);
      T.push({ title: "Sales by customer · " + P.from + " – " + P.to, head: ["Customer", "Amount (before VAT)"], rows: groupSum(sr2, "customer").map(function (x) { return [x.name, x.amount]; }) });
      T.push({ title: "Sales by product", head: ["Product", "Amount (before VAT)"], rows: groupSum(sr2, "product").map(function (x) { return [x.name, x.amount]; }) });
      T.push({ title: "Sales by salesperson", head: ["Salesperson", "Amount (before VAT)"], rows: groupSum(sr2, "salesperson").map(function (x) { return [x.name, x.amount]; }) });
    } else if (r === "suya") {
      var su = S().suya || { sales: [], expenses: [], branches: [] }, days = {};
      (su.sales || []).forEach(function (d) { if (d.day < P.from || d.day > P.to) return; days[d.day] = days[d.day] || {}; days[d.day][d.branch] = num(d.total); });
      var brs = su.branches || [];
      T.push({ title: "Street Suya sales by day · " + P.from + " – " + P.to + " (read only)", head: ["Day"].concat(brs.map(function (b) { return b.name; })).concat(["Both"]), rows: Object.keys(days).sort().reverse().map(function (d) { var vals = brs.map(function (b) { return num(days[d][b.id]); }); return [d].concat(vals).concat([vals.reduce(function (a, b) { return a + b; }, 0)]); }) });
      var mon = {}; (su.sales || []).forEach(function (d) { var k = monthKey(d.day); mon[k] = mon[k] || {}; mon[k][d.branch] = (mon[k][d.branch] || 0) + num(d.total); });
      T.push({ title: "Street Suya sales by month", head: ["Month"].concat(brs.map(function (b) { return b.name; })).concat(["Both"]), rows: Object.keys(mon).sort().reverse().map(function (k) { var vals = brs.map(function (b) { return num(mon[k][b.id]); }); return [monthName(k, true)].concat(vals).concat([vals.reduce(function (a, b) { return a + b; }, 0)]); }) });
      var ex = {}; (su.expenses || []).forEach(function (d) { if (d.day < P.from || d.day > P.to) return; var k = d.category + "|" + d.branch; ex[k] = (ex[k] || 0) + num(d.amount); });
      T.push({ title: "Street Suya approved expenses", head: ["Category", "Branch", "Amount"], rows: Object.keys(ex).sort().map(function (k) { var p = k.split("|"); return [p[0].replace(/_/g, " "), p[1], ex[k]]; }) });
    }
    return T;
  }
  function tableHTML(t) {
    if (t.pl) return '<div class="wcard" style="padding:0;margin-bottom:16px"><h3 style="padding:14px 16px 0">' + esc(t.title) + '</h3><table class="tbl pl"><thead><tr>' + t.head.map(function (h, k) { return "<th" + (k ? ' class="r"' : "") + ">" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>"
      + t.rows.map(function (r) { if (r.c.length === 1) return '<tr class="' + r.cls + '"><td colspan="' + t.head.length + '">' + esc(r.c[0]) + "</td></tr>"; return '<tr class="' + r.cls + '"><td>' + esc(r.c[0]) + '</td><td class="r num">' + naira(r.c[1]) + "</td>" + (t.head.length > 2 ? cmp(r.c[1], r.c[2]) : "") + "</tr>"; }).join("") + "</tbody></table></div>";
    return '<div class="wcard" style="padding:0;margin-bottom:16px"><h3 style="padding:14px 16px 0">' + esc(t.title) + '</h3><table class="tbl"><thead><tr>' + t.head.map(function (h, k) { return "<th" + (k ? ' class="r"' : "") + ">" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>"
      + (t.rows.length ? t.rows.map(function (r, i) { return "<tr" + (t.total && i === t.rows.length - 1 ? ' style="font-weight:800"' : "") + ">" + r.map(function (c, k) { return k === 0 ? "<td><b>" + esc(c) + "</b></td>" : '<td class="r num">' + (typeof c === "number" && !/days late/i.test(t.head[k]) ? naira(c) : esc(c)) + "</td>"; }).join("") + "</tr>"; }).join("") : '<tr><td colspan="' + t.head.length + '" class="muted">Nothing in this period.</td></tr>') + "</tbody></table></div>";
  }
  function viewReports(q) {
    var r = q.r || "pl", P = period(q), T = reportData(r, P);
    var h = offnote() + '<div class="hello"><div><h1>Reports</h1><p>Plain-words reports from the books. Pick a period; each report compares with the one before it where it makes sense.</p></div><div class="acts"><button class="btn" id="rCsv">' + ic("f-csv") + 'CSV</button><button class="btn btn--primary" id="rPrint">' + ic("f-print") + "Print / PDF</button></div></div>";
    h += '<div class="subtabs">' + REPORTS.map(function (x) { return '<a href="#/reports?r=' + x[0] + "&p=" + P.p + (P.p === "custom" ? "&from=" + P.from + "&to=" + P.to : "") + '" class="' + (x[0] === r ? "on" : "") + '">' + x[1] + "</a>"; }).join("") + "</div>";
    h += '<div class="toolbar"><select class="in" id="rP">' + [["month", "This month"], ["last", "Last month"], ["90", "Last 90 days"], ["year", "This year"], ["custom", "Custom dates"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === P.p ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>"
      + '<input class="in" type="date" id="rF" value="' + P.from + '"' + (P.p === "custom" ? "" : " disabled") + ' /><span>to</span><input class="in" type="date" id="rT" value="' + P.to + '"' + (P.p === "custom" ? "" : " disabled") + ' /><span class="smallnote">' + dshort(P.from) + " – " + dshort(P.to) + (["pl"].indexOf(r) >= 0 ? " · compared with " + dshort(P.pfrom) + " – " + dshort(P.pto) : "") + "</span></div>";
    h += T.map(tableHTML).join("");
    $("#main").innerHTML = h;
    var nav = function () { var p = $("#rP").value; go("reports?r=" + r + "&p=" + p + (p === "custom" ? "&from=" + $("#rF").value + "&to=" + $("#rT").value : "")); };
    $("#rP").onchange = nav; $("#rF").onchange = nav; $("#rT").onchange = nav;
    $("#rCsv").onclick = function () { var rows = []; T.forEach(function (t) { rows.push([t.title]); rows.push(t.head); t.rows.forEach(function (x) { rows.push(t.pl ? x.c.map(function (c, k) { return k ? r2(c) : c; }) : x.map(function (c) { return typeof c === "number" ? r2(c) : c; })); }); rows.push([]); }); downloadCSV("mru-finance-" + r + "-" + P.from + "-to-" + P.to + ".csv", rows); };
    $("#rPrint").onclick = function () { printDoc('<div class="doc">' + docHead((REPORTS.find(function (x) { return x[0] === r; }) || [])[1], dshort(P.from) + " – " + dshort(P.to)) + T.map(function (t) { return '<div class="pb"><h2>' + esc(t.title) + "</h2>" + tableHTML(t).replace(/class="wcard"[^>]*>/, ">").replace(/<h3[^>]*>.*?<\/h3>/, "").replace(/class="tbl( pl)?"/, "") + "</div>"; }).join("") + '<div class="doc__foot">Printed ' + dt(new Date().toISOString()) + " by " + esc((S().me || {}).name || "") + " · Meats 'R' Us Finance v" + esc(FIN_CONFIG.version) + "</div></div>"); };
  }

  // ================= PRINT =================
  function docHead(title, sub, right) { return '<div class="doc__head"><img src="logo.png" alt="Meats \'R\' Us Finance" /><div><h1>' + esc(title) + '</h1><div class="sub">Meats \'R\' Us · Abuja, Nigeria' + (sub ? " · " + esc(sub) : "") + "</div></div>" + (right ? '<div class="no">' + right + "</div>" : "") + "</div>"; }
  function printDoc(html) {
    $("#printDoc").innerHTML = html; document.body.classList.add("printing");
    var imgs = $$("#printDoc img"), left = imgs.length, done = function () { setTimeout(function () { window.print(); }, 60); };
    if (!left) done(); else imgs.forEach(function (im) { if (im.complete) { if (--left === 0) done(); } else im.onload = im.onerror = function () { if (--left === 0) done(); }; });
  }
  window.addEventListener("afterprint", function () { document.body.classList.remove("printing"); });
  function printInvoice(i) {
    var c = cust(i.customer_id) || {}, lines = list("lines").filter(function (l) { return l.invoice_id === i.id; }), pays = list("receipts").filter(function (p) { return p.invoice_id === i.id; });
    var h = '<div class="doc">' + docHead(i.status === "draft" ? "DRAFT INVOICE" : "INVOICE", "Finance", "<b>" + esc(i.number || "DRAFT") + "</b>Date " + dshort(i.invoice_date) + "<br>Due " + dshort(i.due_date))
      + '<div class="doc__grid"><div class="doc__box"><h4>Bill to</h4><b>' + esc(c.name || "") + "</b><br>" + esc(c.address || "") + (c.phone ? "<br>" + esc(c.phone) : "") + (c.email ? "<br>" + esc(c.email) : "") + '</div><div class="doc__box"><h4>Details</h4>Payment terms: ' + (i.terms_days ? i.terms_days + " days" : "on receipt") + "<br>Salesperson: " + esc(spName(i.salesperson_id) || "—") + "<br>Status: " + esc(INV_ST[i.status] || i.status) + "</div></div>"
      + '<table><thead><tr><th>#</th><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">VAT</th><th class="r">Amount</th></tr></thead><tbody>' + lines.map(function (l) { return "<tr><td>" + l.line_no + "</td><td>" + esc(l.description) + '</td><td class="r">' + qty(l.qty) + " " + esc(l.unit) + '</td><td class="r">' + naira(l.unit_price, true) + '</td><td class="r">' + (l.vat ? naira(l.vat_amount, true) : "—") + '</td><td class="r">' + naira(l.amount, true) + "</td></tr>"; }).join("")
      + '</tbody><tfoot><tr><td colspan="5" class="r">Subtotal</td><td class="r">' + naira(i.subtotal, true) + '</td></tr><tr><td colspan="5" class="r">VAT 7.5%</td><td class="r">' + naira(i.vat, true) + '</td></tr><tr><td colspan="5" class="r">TOTAL</td><td class="r">' + naira(i.total, true) + "</td></tr></tfoot></table>"
      + (i.status !== "draft" ? '<div class="doc__paid' + (num(i.due) > 0 ? " doc__due" : "") + '">' + (num(i.due) > 0 ? "<b>Amount due: " + naira(i.due, true) + "</b> by " + dshort(i.due_date) + (num(i.paid) ? " (paid so far " + naira(i.paid, true) + ")" : "") : "<b>PAID IN FULL</b>") + (pays.length ? "<br>Payments: " + pays.map(function (p) { return esc(p.number) + " " + dshort(p.paid_on) + " " + naira(p.amount, true); }).join(" · ") : "") + "</div>" : "")
      + '<div class="doc__foot">Pay to Meats \'R\' Us — Zenith Bank, Opay or Moniepoint (quote ' + esc(i.number || "the invoice number") + "). Thank you for your business. · Printed " + dt(new Date().toISOString()) + "</div></div>";
    printDoc(h);
  }

  // ================= ACCOUNTANT VIEW =================
  function viewLedger(q) {
    var tab = q.tab || "journals", js = list("journals"), pend = js.filter(function (j) { return j.status === "pending"; });
    var h = offnote() + '<div class="hello"><div><h1>Accountant view</h1><p>The double-entry books behind every screen. Entries post automatically from invoices, payments, bills, claims and transfers; manual entries need the CEO or an Admin to approve.</p></div><div class="acts">'
      + (can("manual_journal") ? '<button class="btn btn--primary" id="bMJ">' + ic("f-plus") + "Manual entry</button>" : "") + "</div></div>";
    h += subtabs("ledger", tab, [["journals", "Journal entries", js.length], ["pending", "Waiting for approval", pend.length], ["coa", "Chart of accounts", list("accounts").length], ["tb", "Trial balance"]]);
    if (tab === "journals" || tab === "pending") {
      var rows = tab === "pending" ? pend : js.slice(0, 400);
      h += '<div class="wcard" style="padding:0">' + (rows.length ? '<table class="tbl"><thead><tr><th>Entry</th><th>Date</th><th>From</th><th>Memo</th><th>Lines (account · debit · credit)</th><th>Status</th><th></th></tr></thead><tbody>'
        + rows.map(function (j) { var mine = j.by_uid === meId(); return '<tr><td class="mono">' + esc(j.number) + "</td><td>" + dshort(j.date) + "</td><td>" + esc(SRC_LABEL[j.source] || j.source) + "<br><span class=smallnote>" + esc(j.by) + "</span></td><td>" + esc(j.memo) + (j.reject_reason ? "<br><span class=neg>" + esc(j.reject_reason) + "</span>" : "") + '</td><td class="jl">' + (j.lines || []).map(function (l) { return esc(l[1] + " " + accName(l[1])) + " · " + (num(l[2]) ? "Dr " + naira(l[2], true) : "Cr " + naira(l[3], true)); }).join("<br>") + "</td><td>" + stChip(j.status === "pending" ? "pending" : j.status === "rejected" ? "rejected" : "paid", j.status === "pending" ? "Waiting" : j.status === "rejected" ? "Rejected" : "Posted") + (j.decided_by ? "<br><span class=smallnote>" + esc(j.decided_by) + " (" + esc(j.decided_office) + ")</span>" : "") + "</td><td>"
          + (j.status === "pending" && can("approve_journal") ? (mine ? '<span class="smallnote">Yours — someone else approves</span>' : '<button class="btn btn--sm btn--ok" data-jd="approve" data-id="' + j.id + '">Approve</button> <button class="btn btn--sm" data-jd="reject" data-id="' + j.id + '">Reject</button>') : "") + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty" style="padding:24px">' + (tab === "pending" ? "Nothing waiting." : "No entries yet.") + "</div>") + "</div>";
    } else if (tab === "coa") {
      var bal = balances(null);
      h += '<div class="wcard" style="padding:0"><table class="tbl"><thead><tr><th>Code</th><th>Account</th><th>Type</th><th>In plain words</th><th class="r">Balance</th></tr></thead><tbody>' + list("accounts").map(function (a) { var v = num(bal[a.code]) * (a.type === "asset" || a.type === "expense" ? 1 : -1); return '<tr><td class="mono">' + a.code + "</td><td><b>" + esc(a.name) + "</b></td><td>" + esc(a.type) + '</td><td class="smallnote">' + esc(a.plain) + '</td><td class="r num">' + naira(v, true) + "</td></tr>"; }).join("") + "</tbody></table></div>";
    } else {
      var b2 = balances(null), d = 0, c = 0;
      var rows2 = list("accounts").map(function (a) { var v = num(b2[a.code]); if (v > 0) d += v; else c -= v; return [a, v]; }).filter(function (x) { return Math.abs(x[1]) >= 0.005; });
      h += '<div class="wcard" style="padding:0"><table class="tbl"><thead><tr><th>Code</th><th>Account</th><th class="r">Debit</th><th class="r">Credit</th></tr></thead><tbody>' + rows2.map(function (x) { return '<tr><td class="mono">' + x[0].code + "</td><td>" + esc(x[0].name) + '</td><td class="r num">' + (x[1] > 0 ? naira(x[1], true) : "") + '</td><td class="r num">' + (x[1] < 0 ? naira(-x[1], true) : "") + "</td></tr>"; }).join("")
        + '</tbody><tfoot><tr><td></td><td><b>Totals ' + (Math.abs(d - c) < 0.01 ? "— balanced ✓" : "— NOT BALANCED") + '</b></td><td class="r num"><b>' + naira(d, true) + '</b></td><td class="r num"><b>' + naira(c, true) + "</b></td></tr></tfoot></table></div>";
    }
    $("#main").innerHTML = h;
    if ($("#bMJ")) $("#bMJ").onclick = manualForm;
    $$("[data-jd]").forEach(function (b) { b.onclick = function () {
      if (b.dataset.jd === "approve") { if (confirm("Approve and post this entry?")) run("journal_approve", { id: b.dataset.id }, "Entry approved and posted").catch(function () {}); return; }
      dlg("Reject entry", '<form class="stack" id="f">' + errBox() + '<label class="f">Reason<input class="in" id="why" required minlength="3" /></label><div class="formfoot"><button class="btn btn--danger">Reject</button></div></form>', function (d) { $("#f", d).onsubmit = function (e) { e.preventDefault(); run("journal_reject", { id: b.dataset.id, reason: $("#why", d).value }, "Entry rejected", $("button", e.target)).catch(function () {}); }; });
    }; });
  }
  function manualForm() {
    var id = FIN.uuid(), op = FIN.uuid(), lines = [{ account: "", debit: "", credit: "", note: "" }, { account: "", debit: "", credit: "", note: "" }];
    var opts = function (sel) { return '<option value="">Choose…</option>' + list("accounts").map(function (a) { return '<option value="' + a.code + '"' + (a.code === sel ? " selected" : "") + ">" + a.code + " · " + esc(a.name) + "</option>"; }).join(""); };
    function body() { return '<form class="stack" id="f">' + errBox() + '<p class="smallnote">Use for corrections, depreciation, loans, tax remittances… It waits for the CEO or an Admin (never you) to approve before it counts.</p><div class="grid2"><label class="f">Date<input class="in" type="date" id="mD" max="' + today() + '" value="' + today() + '" /></label><label class="f">What and why<input class="in" id="mM" required minlength="3" /></label></div><table class="tbl linesed"><thead><tr><th>Account</th><th>Debit ₦</th><th>Credit ₦</th><th>Note</th></tr></thead><tbody>'
      + lines.map(function (l, k) { return '<tr data-k="' + k + '"><td><select class="in" data-f="account">' + opts(l.account) + '</select></td><td><input class="in num" type="number" step="0.01" min="0" data-f="debit" value="' + esc(l.debit) + '" style="width:120px" /></td><td><input class="in num" type="number" step="0.01" min="0" data-f="credit" value="' + esc(l.credit) + '" style="width:120px" /></td><td><input class="in" data-f="note" value="' + esc(l.note) + '" /></td></tr>'; }).join("")
      + '</tbody></table><div class="toolbar"><button type="button" class="btn btn--sm" id="mAdd">+ Line</button><b id="mTot" class="r"></b></div><div class="formfoot"><button class="btn btn--primary">Send for approval</button></div></form>'; }
    function wire(b) {
      var tot = function () { var d = 0, c = 0; lines.forEach(function (l) { d += num(l.debit); c += num(l.credit); }); $("#mTot", b).innerHTML = "Debits " + naira(d, true) + " · Credits " + naira(c, true) + (Math.abs(d - c) < 0.005 && d > 0 ? ' <span class="pos">balanced ✓</span>' : ' <span class="neg">must be equal</span>'); };
      $$("[data-f]", b).forEach(function (inp) { inp.addEventListener("input", function () { lines[Number(inp.closest("tr").dataset.k)][inp.dataset.f] = inp.value; tot(); }); inp.addEventListener("change", function () { lines[Number(inp.closest("tr").dataset.k)][inp.dataset.f] = inp.value; tot(); }); });
      $("#mAdd", b).onclick = function () { var dd = $("#mD", b).value, mm = $("#mM", b).value; lines.push({ account: "", debit: "", credit: "", note: "" }); $("#dlgBody").innerHTML = body(); $("#mD", b).value = dd; $("#mM", b).value = mm; wire($("#dlgBody")); };
      $("#f", b).onsubmit = function (e) { e.preventDefault(); run("manual_journal", { id: id, date: $("#mD", b).value, memo: $("#mM", b).value, lines: lines.filter(function (l) { return l.account; }) }, "Sent to the CEO / Admin for approval", $("button.btn--primary", e.target), op).catch(function () {}); };
      tot();
    }
    dlg("Manual journal entry", body(), wire);
  }

  // ================= ALERTS / ROLES =================
  function viewAlerts() {
    var al = list("alerts");
    var h = offnote() + '<div class="hello"><div><h1>Alerts</h1><p>Overdue invoices, bills due within 3 days, low balances and approvals waiting for you.</p></div><div class="acts">' + (al.some(function (a) { return !a.read_at; }) ? '<button class="btn" id="aAll">Mark all read</button>' : "") + "</div></div>";
    var waits = [];
    if (can("approve_credit")) list("invoices").filter(function (c) { return c.status === "awaiting_approval" && c.created_uid !== meId(); }).forEach(function (c) { waits.push(["Credit note " + c.number + " · " + naira(c.total), "customers?tab=credits"]); });
    if (can("approve_journal")) list("journals").filter(function (j) { return j.status === "pending" && j.by_uid !== meId(); }).forEach(function (j) { waits.push(["Journal entry " + j.number + " · " + j.memo, "ledger?tab=pending"]); });
    if (can("approve_expense")) list("expenses").filter(function (e) { return e.status === "submitted" && e.claimant_uid !== meId(); }).forEach(function (e) { waits.push(["Expense claim " + e.number + " · " + e.claimant_name + " · " + naira(e.amount), "vendors?tab=claims"]); });
    if (can("reimburse")) list("expenses").filter(function (e) { return e.status === "approved" && e.claimant_uid !== meId(); }).forEach(function (e) { waits.push(["Reimburse " + e.claimant_name + " · " + naira(e.amount), "vendors?tab=claims"]); });
    h += '<div class="cards cards--2" style="grid-template-columns:1fr 1fr"><div class="wcard"><h3><span class="dot" style="--c:#B5175B"></span>Waiting for you<span class="r">' + waits.length + "</span></h3>" + (waits.length ? waits.map(function (w) { return '<div class="al unread" data-go="' + w[1] + '"><i></i><div><b>' + esc(w[0]) + "</b></div></div>"; }).join("") : '<p class="smallnote">Nothing waiting for your approval.</p>') + "</div>"
      + '<div class="wcard" style="padding:0"><h3 style="padding:14px 16px 0">My alerts</h3>' + (al.length ? al.map(alertRow).join("") : '<p class="smallnote" style="padding:0 16px 14px">No alerts.</p>') + "</div></div>";
    $("#main").innerHTML = h; wireAlerts($("#main"));
    if ($("#aAll")) $("#aAll").onclick = function () { run("mark_read", { all: true }, "All read").catch(function () {}); };
  }
  function alertGo(a) { return a.ref_type === "invoice" || a.ref_type === "credit_note" ? (a.ref_type === "invoice" ? "invoice?id=" + a.ref_id : "customers?tab=credits") : a.ref_type === "expense" ? (can("view_money") ? "vendors?tab=claims" : "claims") : a.ref_type === "journal" ? "ledger?tab=pending" : a.ref_type === "money" ? "account?id=" + a.ref_id : a.ref_type === "bill" ? "vendors" : "home"; }
  function alertRow(a) { return '<div class="al' + (a.read_at ? "" : " unread") + '" data-al="' + esc(a.id) + '" data-go="' + esc(alertGo(a)) + '"><i></i><div><b>' + esc(a.title) + "</b><span>" + esc(a.body) + "</span><time>" + dt(a.created_at) + "</time></div></div>"; }
  function wireAlerts(root) { $$("[data-go]", root).forEach(function (el) { el.onclick = function () { if (el.dataset.al && el.classList.contains("unread")) FIN.run("mark_read", { ids: [el.dataset.al] }).then(function () { FIN.refresh(); }).catch(function () {}); $("#bellPop").classList.add("hidden"); go(el.dataset.go); }; }); }
  $("#bell").addEventListener("click", function (e) { e.stopPropagation(); var p = $("#bellPop"); if (!p.classList.contains("hidden")) { p.classList.add("hidden"); return; } var al = list("alerts").slice(0, 30); p.innerHTML = '<header>Alerts<a class="btn btn--sm" href="#/alerts">See all</a></header>' + (al.length ? al.map(alertRow).join("") : '<p class="smallnote" style="padding:14px">No alerts.</p>'); p.classList.remove("hidden"); wireAlerts(p); });
  document.addEventListener("click", function (e) { if (!e.target.closest("#bellPop")) $("#bellPop").classList.add("hidden"); });

  async function viewRoles() {
    var h = offnote() + '<div class="hello"><div><h1>Roles &amp; access</h1><p>Who can do what in Finance. The table comes from the database — the same rules every save is checked against.</p></div></div><div id="mx"><div class="loading">Loading…</div></div>';
    if (can("roles")) {
      var mem = list("members");
      h += '<div class="sech"><h2>People</h2><p>Accountant, CEO and Admin roles given in Purchases count here too. Sales / Invoicing is Finance-only.</p></div><div class="wcard" style="padding:0"><table class="tbl"><thead><tr><th>Person</th><th>Finance roles</th><th>From Purchases</th><th>Status</th><th></th></tr></thead><tbody>'
        + mem.map(function (m) { return '<tr data-u="' + m.user_id + '"><td><b>' + esc(m.full_name || m.email) + "</b><br><span class=smallnote>" + esc(m.email) + (m.is_owner ? " · owner" : "") + "</span></td><td>" + ["admin", "ceo", "accountant", "sales"].map(function (r) { return '<label class="rolecb"><input type="checkbox" value="' + r + '"' + ((m.roles || []).indexOf(r) >= 0 ? " checked" : "") + " /> " + ROLE_LABEL[r] + "</label>"; }).join("") + "</td><td>" + ((m.pur_roles || []).filter(function (r) { return ["admin", "ceo", "accountant"].indexOf(r) >= 0; }).map(function (r) { return '<span class="rolechip">' + ROLE_LABEL[r] + "</span>"; }).join(" ") || "—") + '</td><td><select class="in" data-f="st"><option value="active">Active</option><option value="pending"' + (m.status === "pending" ? " selected" : "") + '>Pending</option><option value="removed"' + (m.status === "removed" ? " selected" : "") + '>Removed</option></select></td><td><button class="btn btn--sm btn--primary" data-save>Save</button></td></tr>'; }).join("")
        + '</tbody></table></div><form class="toolbar" id="addM" style="margin-top:12px"><input class="in" id="mE" type="email" placeholder="Add someone who already has an account (email)" style="width:360px" /><select class="in" id="mR"><option value="sales">Sales / Invoicing</option><option value="accountant">Accountant</option><option value="ceo">CEO</option><option value="admin">Admin</option></select><button class="btn">Add</button></form>';
      var st = S().settings || {};
      h += '<div class="sech"><h2>Settings</h2><p>Admin only.</p></div><div class="wcard"><form class="grid3x" id="setF"><label class="f">Credit notes above this need the CEO ₦<input class="in num" id="sT" type="number" min="0" value="' + num(st.credit_threshold || 100000) + '" /></label><label class="f">PO bills are due after (days)<input class="in num" id="sD" type="number" min="0" max="365" value="' + num(st.po_terms_days || 30) + '" /></label><label class="f">PO bills paid in Purchases come out of<select class="in" id="sM">' + moneyOpts(st.po_default_money || "zenith") + '</select></label><div class="formfoot" style="grid-column:1/-1"><button class="btn btn--primary">Save settings</button></div></form></div>'
        + '<div class="sech"><h2>Odoo history import</h2></div><div class="stub"><b>Coming next.</b> When the Odoo export (invoices + payments CSV, about 10,000 rows) is ready, it will be loaded here as opening history. Nothing is imported in v1 — Finance starts empty, with only the 4 money accounts and the chart of accounts.</div>';
    }
    $("#main").innerHTML = h;
    try {
      var M = await FIN.rpc("fin_access_matrix"), mism = 0;
      M.rows.forEach(function (r) { M.columns.forEach(function (c) { if (FIN_ROLES.can(r.key, c.roles) !== r.cells[c.key]) mism++; }); });
      $("#mx").innerHTML = '<div class="wcard" style="padding:0"><table class="tbl matrix"><thead><tr><th>What</th>' + M.columns.map(function (c) { return "<th>" + esc(c.label) + "</th>"; }).join("") + "</tr></thead><tbody>" + M.rows.map(function (r) { return "<tr><td>" + esc(r.label) + "</td>" + M.columns.map(function (c) { return "<td>" + (r.cells[c.key] ? '<span class="yes">✓</span>' : '<span class="no">–</span>') + "</td>"; }).join("") + "</tr>"; }).join("") + '</tbody></table><p class="smallnote" style="padding:10px 16px">' + esc(M.rule) + " App ↔ server check: " + (mism ? '<b class="neg">' + mism + " mismatch(es)</b>" : '<b class="pos">0 mismatches</b>') + ".</p></div>";
    } catch (e) { $("#mx").innerHTML = '<div class="offnote">The live roles table needs internet.</div>'; }
    $$("tr[data-u]").forEach(function (tr) { $("[data-save]", tr).onclick = function () { var rs = $$("input[type=checkbox]", tr).filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); run("set_roles", { user_id: tr.dataset.u, roles: rs, status: $("[data-f=st]", tr).value }, "Roles saved", $("[data-save]", tr)).catch(function () {}); }; });
    if ($("#addM")) $("#addM").onsubmit = function (e) { e.preventDefault(); var em = $("#mE").value.trim(); if (em) run("set_roles", { email: em, roles: [$("#mR").value], status: "active" }, "Added " + em).catch(function () {}); };
    if ($("#setF")) $("#setF").onsubmit = function (e) { e.preventDefault(); run("settings", { credit_threshold: $("#sT").value, po_terms_days: $("#sD").value, po_default_money: $("#sM").value }, "Settings saved", $("button", e.target)).catch(function () {}); };
  }

  // ================= gate / boot =================
  var gateMode = "signin";
  function here() { return location.origin + location.pathname; }
  function gate(mode, info) {
    gateMode = mode || gateMode;
    $("#app").classList.add("hidden"); $("#gate").classList.remove("hidden");
    var msg = info ? '<div class="msg msg--' + (info.kind || "info") + '">' + esc(info.text) + "</div>" : "", h = "", me = (S() && S().me) || {};
    if (gateMode === "signin") h = "<h2>Sign in</h2><p>Same account as QA, Inventory and Purchases.</p>" + msg + '<form id="gf" class="stack" style="gap:12px"><label class="f">Email<input class="in" id="gE" type="email" autocomplete="username" required /></label><label class="f">Password<input class="in" id="gP" type="password" autocomplete="current-password" required /></label><button class="btn btn--primary btn--block" type="submit">Sign in</button></form><div class="gate__links"><a data-mode="signup">Create an account</a><a data-mode="forgot">Forgot password?</a></div><div class="gate__switch"><a href="../">QA Document Control</a> · <a href="../purchases/">Purchases</a></div>';
    else if (gateMode === "signup") h = "<h2>Create an account</h2><p>After you confirm your email, an Admin gives you a Finance role.</p>" + msg + '<form id="gf" class="stack" style="gap:12px"><label class="f">Full name<input class="in" id="gN" required /></label><label class="f">Email<input class="in" id="gE" type="email" required /></label><label class="f">Password (at least 8 characters)<input class="in" id="gP" type="password" minlength="8" required /></label><button class="btn btn--primary btn--block" type="submit">Create account</button></form><div class="gate__links"><a data-mode="signin">Back to sign in</a></div>';
    else if (gateMode === "forgot") h = "<h2>Reset password</h2>" + msg + '<form id="gf" class="stack" style="gap:12px"><label class="f">Email<input class="in" id="gE" type="email" required /></label><button class="btn btn--primary btn--block" type="submit">Send reset link</button></form><div class="gate__links"><a data-mode="signin">Back to sign in</a></div>';
    else if (gateMode === "setpw") h = "<h2>Set a new password</h2>" + msg + '<form id="gf" class="stack" style="gap:12px"><label class="f">New password<input class="in" id="gP" type="password" minlength="8" required /></label><button class="btn btn--primary btn--block" type="submit">Save password</button></form>';
    else h = "<h2>" + (gateMode === "unconfirmed" ? "Confirm your email" : "Waiting for a Finance role") + "</h2><p>" + (gateMode === "unconfirmed" ? "Open the confirmation link we emailed you, then sign in again." : "You're signed in as " + esc(me.email || "") + ". An Admin gives you a Finance role (Accountant, CEO, Sales / Invoicing or Admin) on Roles & access.") + "</p>" + msg + '<button class="btn btn--primary btn--block" id="gReload">Check again</button><button class="btn btn--block" id="gOut">Sign out</button>';
    $("#gateBody").innerHTML = h;
    $$("[data-mode]").forEach(function (a) { a.addEventListener("click", function () { gate(a.dataset.mode); }); });
    if ($("#gReload")) $("#gReload").addEventListener("click", start);
    if ($("#gOut")) $("#gOut").addEventListener("click", async function () { await FIN.signOut(); gate("signin"); });
    var f = $("#gf");
    if (f) f.addEventListener("submit", async function (e) {
      e.preventDefault(); var btn = $("button[type=submit]", f); btn.disabled = true;
      try {
        if (gateMode === "signin") { await FIN.signIn($("#gE").value.trim(), $("#gP").value); await start(); }
        else if (gateMode === "signup") { await FIN.signUp($("#gE").value.trim(), $("#gP").value, $("#gN").value.trim(), here()); gate("signin", { kind: "ok", text: "Check your email to confirm your account, then sign in." }); }
        else if (gateMode === "forgot") { await FIN.reset($("#gE").value.trim(), here()); gate("signin", { kind: "ok", text: "If that email has an account, a reset link is on its way." }); }
        else if (gateMode === "setpw") { await FIN.setPassword($("#gP").value); history.replaceState(null, "", here()); await start(); }
      } catch (er) { gate(gateMode, { kind: "err", text: /Invalid login/i.test(er.message) ? "Wrong email or password." : er.message }); }
    });
  }
  function render() {
    var s = S();
    if (!s || !s.me) return;
    if (!s.me.can || !s.me.can.view) { gate(s.me.confirmed === false ? "unconfirmed" : "pending"); return; }
    $("#gate").classList.add("hidden"); $("#app").classList.remove("hidden");
    header();
    var r = route(), v = r.v;
    try {
      if (v === "home") viewHome();
      else if (v === "customers") viewCustomers(r.q);
      else if (v === "invoice") viewInvoice(r.q);
      else if (v === "vendors" && can("view_money")) viewVendors(r.q);
      else if (v === "claims") viewClaims();
      else if (v === "money" && can("view_money")) viewMoney();
      else if (v === "account" && can("view_money")) viewAccount(r.q);
      else if (v === "reports" && can("reports")) viewReports(r.q);
      else if (v === "health" && can("view_money")) viewHealth();
      else if (v === "ledger" && can("accountant_view")) viewLedger(r.q);
      else if (v === "alerts") viewAlerts();
      else if (v === "roles") viewRoles();
      else viewHome();
    } catch (e) { console.error(e); $("#main").innerHTML = '<div class="msg msg--err">Something went wrong showing this page: ' + esc(e.message) + "</div>"; }
  }
  window.addEventListener("hashchange", function () { if (route().v !== "invoice") edit = null; render(); window.scrollTo(0, 0); });
  FIN.on(function () { if (S() && S().me && !$("#app").classList.contains("hidden")) { pill(); header(); } });
  $("#syncPill").addEventListener("click", async function () { await FIN.refresh(); render(); });
  async function start() {
    var cached = await FIN.loadCache();
    if (cached && cached.me && cached.me.can && cached.me.can.view) render();
    var sess = await FIN.session();
    if (!sess) {
      if (cached && cached.me && !navigator.onLine) { FIN.state.online = false; render(); toast("Offline — showing this device's copy.", ""); return; }
      gate("signin"); return;
    }
    if (/type=recovery/.test(location.hash)) { gate("setpw"); return; }
    await FIN.refresh();
    if (FIN.state.error && !cached) { gate("signin", { kind: "err", text: FIN.state.error }); return; }
    if (!S() || !S().me) { if (!navigator.onLine) { $("#main").innerHTML = '<div class="empty">Offline and nothing saved on this device yet. Connect once to load Finance.</div>'; $("#app").classList.remove("hidden"); return; } gate("signin"); return; }
    render();
    setInterval(function () { if (navigator.onLine && !document.hidden && !$("#dlg").open && route().v !== "invoice") FIN.refresh().then(function () { var a = document.activeElement; if (!a || !/INPUT|TEXTAREA|SELECT/.test(a.tagName)) render(); }); }, 120000);
  }
  $("#btnOut").addEventListener("click", async function () { await FIN.signOut(); gate("signin"); });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) navigator.serviceWorker.register("sw.js").catch(function () {});
  window.FINAPP = { render: render, health: health, pnl: pnl, balances: balances, statementRows: statementRows, reportData: reportData, period: period };
  start();
})();
