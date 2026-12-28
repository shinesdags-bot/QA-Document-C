/* Street Suya v1.4 — Expenses: the direct-expense tab, indirect expenses + recurring bills (inside Finance), approval / payment,
   alerts and the change log. Rules mirror the server (sql/08 suya._push_expense); every write is local first and synced. */
(function () {
  "use strict";
  var U = window.UI, SS = window.SS, S = window.APP, ACT = window.ACT, CHANGE = window.CHANGE, V = U.V;
  var esc = U.esc, $ = U.$, $$ = U.$$, N = U.N;
  function st() { return U.store(); }
  function all(t, fn) { return st().all(t, fn); }
  function get(t, id) { return st().get(t, id); }
  function vs(k, d) { if (S.viewState[k] === undefined) S.viewState[k] = d; return S.viewState[k]; }
  function role() { return S.actor && S.actor.role; }
  function full() { return U.isFull(S.actor); }
  function bname(id) { return U.branchName(id); }
  function rerender() { V.rerender(); }
  function canRec(kind) { return SS.expCan(kind, S.actor); }
  function recRole(e) { var m = e && get("members", e.recorded_by); return m ? m.role : null; }
  function can(step, e) { return SS.expCan(step, S.actor, e, recRole(e)); }
  var CHIP = { pending: "amber", approved: "blue", rejected: "red", paid: "green", cancelled: "" };
  function chip(e) { return e.from_purchase ? '<span class="chip black">From purchase</span>' : '<span class="chip ' + (CHIP[e.status] || "") + '">' + esc(SS.EXP_STATUS[e.status] || e.status) + "</span>"; }
  function where(e) {
    if (!e.shared) return esc(bname(e.branch_id));
    return '<span class="chip yellow" title="Shared bill">Shared</span> <span class="tiny muted">' + Object.keys(e.split || {}).map(function (b) { return esc(bname(b)) + " " + (+e.split[b]) + "%"; }).join(" · ") + "</span>";
  }
  function myBranches() { return U.allowedBranches(S.actor).map(function (b) { return b.id; }); }
  /* which expenses this person may see on this device (the server's RLS is the real gate) */
  function visible(e) {
    if (!e || e.deleted) return false;
    if (full() || e.recorded_by === S.actor.id) return true;
    if (!SS.expCan(e.kind, S.actor)) return false;
    var mine = myBranches();
    return mine.indexOf(e.branch_id) >= 0 || (e.shared && Object.keys(e.split || {}).some(function (b) { return mine.indexOf(b) >= 0; }));
  }
  function expList(fn) { return all("expenses", function (e) { return visible(e) && (!fn || fn(e)); }); }
  function inBranch(e, b) { return !b || SS.expTouches(e, b); }
  function periodPick(prefix) {
    var t = U.today(), pre = vs(prefix + "P", "month"), p = SS.period(pre, t, vs(prefix + "F", t.slice(0, 8) + "01"), vs(prefix + "T", t));
    var html = '<select class="in" style="width:150px" data-change="exp-per" data-k="' + prefix + '">' + [["today", "Today"], ["week", "This week"], ["month", "This month"], ["last_month", "Last month"], ["custom", "Custom"]].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === pre ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select>" +
      (pre === "custom" ? '<input class="in" type="date" style="width:150px" value="' + p.from + '" data-change="exp-from" data-k="' + prefix + '"><span>to</span><input class="in" type="date" style="width:150px" value="' + p.to + '" data-change="exp-to" data-k="' + prefix + '">' : "");
    return { from: p.from, to: p.to, label: p.label, html: html };
  }
  CHANGE["exp-per"] = function (el) { S.viewState[el.getAttribute("data-k") + "P"] = el.value; rerender(); };
  CHANGE["exp-from"] = function (el) { S.viewState[el.getAttribute("data-k") + "F"] = el.value; rerender(); };
  CHANGE["exp-to"] = function (el) { S.viewState[el.getAttribute("data-k") + "T"] = el.value; rerender(); };
  CHANGE["exp-b"] = function (el) { S.viewState[el.getAttribute("data-k")] = el.value; rerender(); };
  function branchPick(key) {
    var bs = U.allowedBranches(S.actor);
    if (bs.length < 2) return { b: bs[0] ? bs[0].id : S.branch, html: '<span class="branch-chip">' + esc(bname(bs[0] ? bs[0].id : S.branch)) + "</span>" };
    var b = vs(key, "");
    return { b: b || null, html: '<select class="in" style="width:170px" data-change="exp-b" data-k="' + key + '"><option value="">Both branches</option>' + bs.map(function (x) { return '<option value="' + x.id + '"' + (x.id === b ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select>" };
  }
  function table(list, b, opts) {
    opts = opts || {};
    if (!list.length) return V.emptyBrand(opts.empty || "<b>No expenses here.</b><br>Recorded expenses wait for the Accountant's approval, then count in Finance and the reports.", opts.img || "stall-lights.webp");
    var tot = 0;
    var rows = list.sort(function (a, c) { return a.day < c.day ? 1 : a.day > c.day ? -1 : (a.recorded_at || "") < (c.recorded_at || "") ? 1 : -1; }).map(function (e) {
      var amt = b ? SS.expShare(e, b) : +e.amount; if (SS.expCounts(e) || e.from_purchase) tot += amt;
      return '<tr class="exp-row" data-act="exp-open" data-id="' + esc(e.id) + '"><td class="nowrap">' + U.fmtDate(e.day) + '<div class="tiny muted">' + esc(e.number || "") + "</div></td><td>" + esc(SS.expCatLabel(e.category)) +
        '<div class="small muted">' + esc(e.description || "") + "</div></td><td>" + where(e) + '</td><td class="small">' + esc(e.from_purchase ? ((get("suppliers", e.payee) || {}).name || "") : e.payee || "") + '</td><td class="small">' + esc(SS.METHOD_LABEL[e.paid_method || e.method] || "") +
        '</td><td class="small">' + esc(U.memberName(e.recorded_by)) + '</td><td class="num"><b>' + N(amt) + "</b>" + (b && e.shared ? '<div class="tiny muted">of ' + N(e.amount) + "</div>" : "") + "</td><td>" + chip(e) + (e.receipt_photo ? ' <span title="Receipt photo">📎</span>' : "") + "</td></tr>";
    }).join("");
    return '<table class="t exp-t"><tr><th>Date</th><th>Category · description</th><th>Branch</th><th>Payee</th><th>Paid by</th><th>Recorded by</th><th class="num">Amount</th><th>Status</th></tr>' + rows +
      (opts.total !== false ? '<tr class="tot"><td colspan="6" class="right"><b>Counted (approved, paid' + (opts.purchases ? ", purchases" : "") + ")</b></td><td class=\"num\"><b>" + N(tot) + "</b></td><td></td></tr>" : "") + "</table>";
  }

  /* ======================= EXPENSES TAB (direct) ======================= */
  function expensesView(main) {
    var tab = vs("exTab", "direct"), approver = SS.RULES.exp_approve.indexOf(role()) >= 0, payer = SS.RULES.exp_pay.indexOf(role()) >= 0;
    var pend = expList(function (e) { return e.status === "pending"; });
    var toApprove = pend.filter(function (e) { return can("approve", e); });
    var toPay = expList(function (e) { return e.status === "approved"; });
    var tabs = [["direct", "🔥 Direct expenses"], ["approvals", "⏳ Awaiting approval (" + pend.length + ")"], ["pay", "💳 To pay (" + toPay.length + ")"], ["log", "📜 Change log"]];
    var right = canRec("direct") ? '<button class="btn red" data-act="exp-new" data-k="direct">+ Direct expense</button>' : "";
    var head = V.pageH("🧾 Expenses", "Direct costs of making and selling food: meat & ingredients bought outside purchase lists, charcoal, gas, packaging, spices, day labour, transport of goods. Every entry waits for the Accountant's approval; approved purchase lists appear here automatically.", right) + V.tabsHtml("exTab", tabs, "direct");
    if (tab === "approvals") {
      main.innerHTML = head + '<div class="card">' + (approver ? '<div class="banner blue">You approve or reject expenses here. Nobody approves their own; the Accountant\'s own expenses go to the CEO or Admin.</div>' : '<div class="small muted mb">Expenses recorded at your branches that are waiting for the Accountant.</div>') +
        table(pend, null, { total: false, empty: "<b>Nothing waiting for approval.</b><br>New expenses land here and ring the Accountant's bell." }) + "</div>";
      return;
    }
    if (tab === "pay") {
      main.innerHTML = head + '<div class="card">' + (payer ? '<div class="banner blue">Approved and not paid yet. Open one to mark it paid (date and method).</div>' : "") + table(toPay, null, { total: false, empty: "<b>Nothing to pay.</b><br>Approved expenses appear here until the Accountant marks them paid." }) + "</div>";
      return;
    }
    if (tab === "log") { main.innerHTML = head + '<div class="card">' + logTable(all("expense_changes").filter(function (c) { var e = get("expenses", c.expense_id); return !e || visible(e); })) + "</div>"; return; }
    var bp = branchPick("exB"), pp = periodPick("exP"), b = bp.b;
    var exps = expList(function (e) { return e.kind === "direct" && inBranch(e, b) && e.day >= pp.from && e.day <= pp.to; });
    var pl = SS.purchaseLines(all("purchase_orders")).filter(function (e) { return inBranch(e, b) && e.day >= pp.from && e.day <= pp.to; });
    var appr = exps.filter(SS.expCounts), sumA = appr.reduce(function (a, e) { return a + SS.expShare(e, b); }, 0), sumP = pl.reduce(function (a, e) { return a + e.amount; }, 0);
    var waiting = exps.filter(function (e) { return e.status === "pending"; });
    var cats = {}; appr.concat(pl).forEach(function (e) { cats[e.category] = (cats[e.category] || 0) + SS.expShare(e, b); });
    main.innerHTML = head + '<div class="row mb">' + bp.html + pp.html + '<span class="grow"></span><button class="btn" data-act="exp-csv" data-k="direct">⬇ CSV</button></div>' +
      '<div class="grid4">' + V.kpi("Direct costs (counted)", N(sumA + sumP), pp.label + (b ? " · " + esc(bname(b)) : " · both branches"), "var(--red)") + V.kpi("From purchase lists", N(sumP), pl.length + " confirmed into stock", "#111") +
      V.kpi("Recorded & approved", N(sumA), appr.length + " entries", "var(--green)") + V.kpi("Awaiting approval", N(waiting.reduce(function (a, e) { return a + SS.expShare(e, b); }, 0)), waiting.length + " not counted yet", "var(--amber)") + "</div>" +
      (Object.keys(cats).length ? '<div class="card mt"><h3>📊 By category</h3>' + V.bars(Object.keys(cats).sort(function (x, y) { return cats[y] - cats[x]; }).map(function (k, i) { return { label: SS.expCatLabel(k), short: SS.expCatLabel(k).split(/[ (/]/)[0], v: cats[k], c: V.PAL[i % V.PAL.length] }; }), { h: 120 }) + "</div>" : "") +
      '<div class="card mt"><h3>📒 Direct expense ledger <span class="small muted" style="font-weight:600">· purchase lines are read-only (already approved in Purchases)</span></h3>' + table(exps.concat(pl), b, { purchases: true, empty: "<b>No direct expenses in this period.</b><br>Record charcoal, gas, packaging or a market run with “+ Direct expense”.", img: "hero-grill.webp" }) + "</div>";
  }
  function logTable(list) {
    if (!list.length) return '<p class="muted">No changes yet.</p>';
    var LBL = { record: "Recorded", edit: "Edited", approve: "Approved", reject: "Rejected", pay: "Paid", cancel: "Withdrawn", generate: "Recurring bill created", template_create: "Recurring bill set up", template_edit: "Recurring bill changed" };
    return '<table class="t"><tr><th>When</th><th>Expense</th><th>What</th><th>Details</th><th class="num">Amount</th><th>By</th></tr>' + list.sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 300).map(function (c) {
      var d = Object.keys(c.changes || {}).filter(function (k) { return ["id", "actor", "deleted", "split", "receipt_photo", "recorded_by", "recorded_at", "shift_id", "decision_at", "paid_at", "kind", "number", "template_id"].indexOf(k) < 0 || c.action === "edit"; }).slice(0, 6).map(function (k) {
        var v = c.changes[k]; if (v && typeof v === "object" && ("old" in v || "new" in v)) return esc(k) + ": " + esc(fmt(v.old)) + " → " + esc(fmt(v.new));
        return esc(k) + ": " + esc(fmt(v)); }).join("; ");
      return '<tr><td class="small nowrap">' + U.fmtDT(c.at) + "</td><td><b>" + esc(c.number || "") + '</b></td><td><span class="chip ' + ({ approve: "green", pay: "green", reject: "red", cancel: "" }[c.action] || "blue") + '">' + esc(LBL[c.action] || c.action) + '</span></td><td class="small">' + d + '</td><td class="num">' + N(c.amount) + '</td><td class="small">' + esc(c.actor_name) + ' <span class="muted">' + esc(U.ROLE_LABEL[c.actor_role] || c.actor_role || "") + "</span></td></tr>"; }).join("") + "</table>";
  }
  function fmt(v) { if (v == null) return "—"; if (typeof v === "object") return JSON.stringify(v); if (typeof v === "string" && SS.EXP_CATS && SS.expCatLabel(v) !== v.replace(/_/g, " ")) return SS.expCatLabel(v); return String(v); }

  /* ======================= INDIRECT (Finance → Indirect expenses) ======================= */
  function indirectHtml() {
    var bp = branchPick("inB"), pp = periodPick("inP"), b = bp.b;
    var exps = expList(function (e) { return e.kind === "indirect" && inBranch(e, b) && e.day >= pp.from && e.day <= pp.to; });
    var appr = exps.filter(SS.expCounts), waiting = exps.filter(function (e) { return e.status === "pending"; }), unpaid = exps.filter(function (e) { return e.status === "approved"; });
    var sh = appr.filter(function (e) { return e.shared; });
    var alloc = {}; U.allBranches().forEach(function (x) { alloc[x.id] = 0; }); appr.forEach(function (e) { Object.keys(alloc).forEach(function (k) { alloc[k] += SS.expShare(e, k); }); });
    return '<div class="row mb">' + bp.html + pp.html + '<span class="grow"></span><button class="btn" data-act="exp-csv" data-k="indirect">⬇ CSV</button>' + (canRec("indirect") ? '<button class="btn red" data-act="exp-new" data-k="indirect">+ Indirect expense / bill</button>' : "") + "</div>" +
      '<div class="grid4">' + V.kpi("Overheads (counted)", N(appr.reduce(function (a, e) { return a + SS.expShare(e, b); }, 0)), pp.label + (b ? " · " + esc(bname(b)) + " share" : " · both branches"), "#7C3AED") +
      U.allBranches().slice(0, 2).map(function (x) { return V.kpi(esc(x.name) + " share", N(alloc[x.id]), "incl. its part of " + sh.length + " shared bill" + (sh.length === 1 ? "" : "s"), x.id === "garki" ? "var(--yellow)" : "var(--red)"); }).join("") +
      V.kpi("Awaiting approval", N(waiting.reduce(function (a, e) { return a + SS.expShare(e, b); }, 0)), waiting.length + " · " + unpaid.length + " approved, unpaid", "var(--amber)") + "</div>" +
      '<div class="card mt"><h3>🏢 Indirect expenses <span class="small muted" style="font-weight:600">· electricity, diesel, water, internet, rent, maintenance, cleaning, security, waste, licences, salaries, bank charges</span></h3>' +
      table(exps, b, { empty: "<b>No indirect expenses in this period.</b><br>Record a NEPA token, diesel or a repair with “+ Indirect expense / bill”, or set up a recurring bill.", img: "stall-lights.webp" }) + "</div>";
  }
  function recurringHtml() {
    var t = U.today(), list = all("expense_templates", function (x) { return !x.deleted && (full() || x.created_by === S.actor.id || myBranches().indexOf(x.branch_id) >= 0); }).sort(function (a, b) { return (a.next_due || "") < (b.next_due || "") ? -1 : 1; });
    var can_ = canRec("indirect");
    return '<div class="row mb"><span class="small muted grow">A recurring bill (rent, weekly diesel estimate, salaries) becomes a <b>pending</b> bill on its due date (server at 00:05, or the next time a till syncs), then goes through approval and payment like any expense.</span>' + (can_ ? '<button class="btn red" data-act="tpl-edit">+ Recurring bill</button>' : "") + "</div>" +
      '<div class="card">' + (list.length ? '<table class="t"><tr><th>Bill</th><th>Branch</th><th>Every</th><th class="num">Amount</th><th>Next due</th><th>Status</th><th></th></tr>' + list.map(function (x) {
        var due = SS.dueDates(x, t);
        return "<tr><td><b>" + esc(x.description || SS.expCatLabel(x.category)) + '</b><div class="tiny muted">' + esc(SS.expCatLabel(x.category)) + (x.payee ? " · " + esc(x.payee) : "") + "</div></td><td>" + where(x) + "</td><td>" + (x.frequency === "weekly" ? "Week" : "Month" + (x.due_day ? " (day " + x.due_day + ")" : "")) +
          '</td><td class="num">' + N(x.amount) + "</td><td>" + U.fmtDate(x.next_due) + "</td><td>" + (x.active === false ? '<span class="chip">Off</span>' : due.length ? '<span class="chip amber">Due now · becomes pending on next sync</span>' : '<span class="chip green">On</span>') + "</td><td>" +
          (can_ ? '<button class="btn sm" data-act="tpl-edit" data-id="' + esc(x.id) + '">Edit</button>' : "") + "</td></tr>"; }).join("") + "</table>"
        : V.emptyBrand("<b>No recurring bills yet.</b><br>Set up rent, salaries or a weekly diesel estimate once; each one comes due as a pending bill.", "stall-lights.webp")) + "</div>";
  }

  /* ======================= approvals card (Desk, CEO, Finance) ======================= */
  function approvalCard(b) {
    var pend = expList(function (e) { return e.status === "pending" && inBranch(e, b); }).sort(function (a, c) { return (a.recorded_at || "") < (c.recorded_at || "") ? -1 : 1; });
    var unpaid = expList(function (e) { return e.status === "approved" && inBranch(e, b); });
    return '<div class="card"><h3>🧾 Expenses awaiting approval <span class="chip ' + (pend.length ? "amber" : "green") + '" style="margin-left:auto">' + pend.length + "</span>" + (unpaid.length ? '<span class="chip blue">' + unpaid.length + " to pay</span>" : "") + '<button class="btn sm" data-act="go" data-v="expenses">Open Expenses</button></h3>' +
      (pend.length ? '<table class="t"><tr><th>Expense</th><th>Branch</th><th>Recorded by</th><th>Category</th><th class="num">Amount</th><th></th></tr>' + pend.slice(0, 8).map(function (e) {
        var c = can("approve", e);
        return "<tr><td><b>" + esc(e.number || "") + '</b> <span class="chip ' + (e.kind === "indirect" ? "yellow" : "red") + '">' + (e.kind === "indirect" ? "indirect" : "direct") + '</span><div class="tiny muted">' + U.fmtDate(e.day) + "</div></td><td>" + where(e) + "</td><td>" + esc(U.memberName(e.recorded_by)) + '</td><td class="small">' + esc(SS.expCatLabel(e.category)) + (e.description ? " · " + esc(e.description) : "") +
          '</td><td class="num">' + N(e.amount) + '</td><td><button class="btn sm' + (c ? " green" : "") + '" data-act="exp-open" data-id="' + esc(e.id) + '">' + (c ? "Approve / reject" : "View") + "</button></td></tr>"; }).join("") + "</table>"
        : '<p class="muted">No expense is waiting for approval.</p>') + "</div>";
  }

  /* ======================= record / edit ======================= */
  function catOpts(kind, sel) { return SS.EXP_CATS[kind].map(function (c) { return '<option value="' + c[0] + '"' + (c[0] === sel ? " selected" : "") + ">" + esc(c[1]) + "</option>"; }).join(""); }
  function branchField(kind, e) {
    var bs = U.allowedBranches(S.actor), sharedOk = kind === "indirect" && bs.length > 1;
    var cur = e && e.shared ? "__shared" : (e ? e.branch_id : S.branch);
    var sp = (e && e.split) || SS.evenSplit(bs.map(function (b) { return b.id; }));
    return '<label class="f">Branch<select class="in" id="xb" data-change="exp-shared">' + bs.map(function (b) { return '<option value="' + b.id + '"' + (b.id === cur ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join("") +
      (sharedOk ? '<option value="__shared"' + (cur === "__shared" ? " selected" : "") + ">All branches (shared)</option>" : "") + "</select></label>" +
      (sharedOk ? '<div id="xsplit" class="split-box' + (cur === "__shared" ? "" : " hidden") + '"><div class="small muted">Split between branches (%), 50/50 by default</div><div class="row">' + bs.map(function (b) { return '<label class="f">' + esc(b.name) + ' %<input class="in xs" type="number" min="0" max="100" step="0.5" data-b="' + b.id + '" value="' + (+sp[b.id] || 0) + '" data-input="exp-split"></label>'; }).join("") + '<span id="xsum" class="chip green">100%</span></div></div>' : "");
  }
  CHANGE["exp-shared"] = function (el) { var box = $("#xsplit"); if (box) box.classList.toggle("hidden", el.value !== "__shared"); };
  window.INPUT["exp-split"] = function () { var s = 0; $$(".xs").forEach(function (i) { s += +i.value || 0; }); var c = $("#xsum"); if (c) { c.textContent = SS.round(s, 2) + "%"; c.className = "chip " + (Math.abs(s - 100) <= 0.01 ? "green" : "red"); } };
  ACT["exp-new"] = function (el) { expForm(el.getAttribute("data-k") || "direct", null); };
  function expForm(kind, e) {
    if (!e && !canRec(kind)) return U.toast("Your role cannot record " + kind + " expenses.", "err");
    var sh = all("shifts", function (s) { return s.branch_id === S.branch && s.status === "open" && s.till === st().getMeta("device").short; })[0];
    var title = (e ? "Edit " : "New ") + (kind === "indirect" ? "indirect expense / bill" : "direct expense");
    var o = U.modal(title, '<div class="grid2">' + branchField(kind, e) + '<label class="f">Date<input class="in" id="xd" type="date" value="' + (e ? e.day : U.today()) + '" max="' + U.today() + '"></label>' +
      '<label class="f">Category<select class="in" id="xc">' + catOpts(kind, e && e.category) + '</select></label><label class="f">Amount (₦)<input class="in" id="xa" type="number" min="0" inputmode="numeric" value="' + (e ? +e.amount : "") + '" style="font-weight:800"></label>' +
      '<label class="f">Payee / vendor<input class="in" id="xp" maxlength="120" value="' + esc(e ? e.payee : "") + '" placeholder="' + (kind === "indirect" ? "e.g. AEDC, landlord, Total filling station" : "e.g. Wuse market charcoal seller") + '"></label>' +
      '<label class="f">Paid by<select class="in" id="xm">' + [["cash", "Cash" + (sh ? " (from till " + esc(sh.till) + ")" : "")], ["transfer", "Transfer"], ["card", "POS card"]].map(function (m) { return '<option value="' + m[0] + '"' + (e && e.method === m[0] ? " selected" : "") + ">" + m[1] + "</option>"; }).join("") + "</select></label></div>" +
      '<label class="f mt8">Description<input class="in" id="xn" maxlength="300" value="' + esc(e ? e.description : "") + '" placeholder="' + (kind === "indirect" ? "e.g. NEPA prepaid token, December" : "e.g. 4 bags of charcoal") + '"></label>' +
      '<label class="f mt8">Receipt photo (optional)<input class="in" type="file" accept="image/*" capture="environment" id="xr"></label><img id="xrv" class="receipt-ph mt8"' + (e && e.receipt_photo ? ' src="' + e.receipt_photo + '"' : ' style="display:none"') + ' alt="">' +
      '<div class="banner amber mt8">Starts as <b>awaiting approval</b>: the Accountant (copies to CEO and Admin) gets an alert. It only counts in Finance and reports once approved.' + (st().status().online ? "" : " You are offline: it syncs and alerts when the internet is back.") + "</div>",
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="xok">' + (e ? "Save changes" : "Record expense") + "</button>", "");
    var photo = e ? e.receipt_photo || null : null;
    $("#xr", o).onchange = async function () { var f = this.files[0]; if (!f) return; try { photo = await V.compressPhoto(f); var im = $("#xrv", o); im.src = photo; im.style.display = ""; } catch (er) { U.toast(er.message, "err"); } };
    $("#xok", o).onclick = async function () {
      var a = U.num("#xa", o), bsel = U.val("#xb", o), shared = bsel === "__shared", split = null, day = U.val("#xd", o);
      if (!a || a <= 0) return U.toast("Enter the amount.", "err");
      if (!day) return U.toast("Give the date.", "err");
      if (day > U.today()) return U.toast("The date cannot be in the future.", "err");
      if (shared) { split = {}; $$(".xs", o).forEach(function (i) { split[i.getAttribute("data-b")] = +i.value || 0; }); if (!SS.splitOk(split)) return U.toast("The split must add up to 100%.", "err"); }
      var method = U.val("#xm", o);
      var row = Object.assign({}, e || { id: SS.uuid(), number: U.nextNumber("EX"), status: "pending", recorded_by: S.actor.id, recorded_at: U.nowIso(), kind: kind },
        { branch_id: shared ? (myBranches().indexOf(S.branch) >= 0 ? S.branch : myBranches()[0]) : bsel, shared: shared, split: split, day: day, category: U.val("#xc", o), amount: a,
          payee: U.val("#xp", o).trim(), method: method, description: U.val("#xn", o).trim(), receipt_photo: photo, shift_id: !e && method === "cash" && sh && !shared && bsel === sh.branch_id ? sh.id : (e ? e.shift_id : null) });
      var ch = [{ table: "expenses", row: row }];
      if (!e) ch = ch.concat(alertRows(SS.expAudience(all("members"), S.actor.id), row, "recorded", (kind === "indirect" ? "Indirect" : "Direct") + " expense " + row.number + " needs approval",
        (S.actor.full_name || "Staff") + " recorded " + N(a) + " · " + (row.description || SS.expCatLabel(row.category)) + (shared ? " · shared" : " · " + bname(row.branch_id))));
      await U.write(ch); U.closeModal(); U.toast(e ? "Saved." : "Recorded. Waiting for the Accountant's approval.", "ok"); rerender();
    };
  }
  /* local copies of the alerts the server creates (same ids, so nothing doubles) */
  function alertRows(ids, e, step, title, body) {
    var seen = {}, now = U.nowIso();
    return ids.filter(function (m) { if (!m || seen[m] || m === S.actor.id) return false; seen[m] = 1; return true; }).map(function (m) {
      return { table: "alerts", row: { id: e.id + ":" + step + ":" + m, member_id: m, branch_id: e.branch_id, kind: "expense", title: title, body: body || "", ref_table: "expenses", ref_id: e.id, at: now, read_at: null } };
    });
  }

  /* ======================= open: approve / reject / pay / withdraw ======================= */
  ACT["exp-open"] = function (el) { expOpen(el.getAttribute("data-id")); };
  function expOpen(id) {
    if (String(id).indexOf("po:") === 0) return U.poOpen(id.slice(3));
    var e = get("expenses", id); if (!e) return U.toast("That expense is not on this device yet.", "err");
    var who = function (m) { return esc(U.memberName(m) || "—"); };
    var hist = ["Recorded by <b>" + who(e.recorded_by) + "</b> " + U.fmtDT(e.recorded_at || e.created_at) + (e.template_id ? ' · <span class="chip">recurring bill</span>' : "")];
    if (e.decision_at) hist.push((e.status === "rejected" ? '<span class="down">Rejected</span>' : "Approved") + " by <b>" + who(e.decision_by) + "</b> " + U.fmtDT(e.decision_at) + (e.decision_reason ? " · “" + esc(e.decision_reason) + "”" : ""));
    if (e.paid_at) hist.push("Paid by <b>" + who(e.paid_by) + "</b> on " + U.fmtDate(e.paid_day) + " · " + esc(SS.METHOD_LABEL[e.paid_method] || e.paid_method || "") + (e.paid_ref ? " · ref " + esc(e.paid_ref) : ""));
    if (e.cancelled_at) hist.push("Withdrawn by <b>" + who(e.cancelled_by) + "</b> " + U.fmtDT(e.cancelled_at));
    var cA = can("approve", e), cP = can("pay", e), cE = can("edit", e), cC = can("cancel", e);
    var log = all("expense_changes", function (c) { return c.expense_id === e.id; });
    var body = (e.receipt_photo ? '<div class="exp-grid"><div>' : "") + '<div class="row mb"><span class="chip ' + (e.kind === "indirect" ? "yellow" : "red") + '">' + (e.kind === "indirect" ? "Indirect" : "Direct") + "</span>" + chip(e) + '<span class="grow"></span><span class="exp-amt">' + N(e.amount) + "</span></div>" +
      '<table class="t kv"><tr><th>Number</th><td>' + esc(e.number || "") + "</td><th>Date</th><td>" + U.fmtDate(e.day) + "</td></tr><tr><th>Category</th><td>" + esc(SS.expCatLabel(e.category)) + "</td><th>Branch</th><td>" + where(e) + "</td></tr>" +
      "<tr><th>Payee</th><td>" + esc(e.payee || "—") + "</td><th>Paid by</th><td>" + esc(SS.METHOD_LABEL[e.method] || e.method) + '</td></tr><tr><th>Description</th><td colspan="3">' + esc(e.description || "—") + "</td></tr></table>" +
      (e.shared ? '<div class="small muted mt8">Shared: ' + Object.keys(e.split || {}).map(function (b) { return esc(bname(b)) + " " + N(SS.expShare(e, b)) + " (" + (+e.split[b]) + "%)"; }).join(" · ") + "</div>" : "") +
      '<ul class="list-plain small mt8">' + hist.map(function (h) { return "<li>" + h + "</li>"; }).join("") + "</ul>" + (e.receipt_photo ? "</div>" +
      '<div><div class="small muted">Receipt</div><a href="' + e.receipt_photo + '" target="_blank" rel="noopener"><img class="receipt-ph exp-rc" src="' + e.receipt_photo + '" alt="Receipt photo"></a></div></div>' : "") +
      (cA ? '<div class="card mt"><h3>✅ Your decision</h3><label class="f">Reason (required to reject)<textarea class="in" id="xdr" rows="2" placeholder="e.g. no receipt / price too high / approved"></textarea></label></div>' : "") +
      (e.status === "pending" && !cA ? '<div class="banner blue mt">' + esc(SS.expBlock("approve", S.actor, e, recRole(e)) === "You cannot approve or reject your own expense." ? "Waiting for the Accountant (or CEO/Admin). You cannot approve your own expense." : recRole(e) === "accountant" ? "Recorded by the Accountant: the CEO or Admin approves it." : "Waiting for the Accountant's approval.") + "</div>" : "") +
      (cP ? '<div class="card mt"><h3>💳 Mark paid</h3><div class="grid3"><label class="f">Paid on<input class="in" type="date" id="xpd" value="' + U.today() + '" max="' + U.today() + '"></label><label class="f">Method<select class="in" id="xpm">' + ["cash", "transfer", "card"].map(function (m) { return '<option value="' + m + '"' + (m === e.method ? " selected" : "") + ">" + SS.METHOD_LABEL[m] + "</option>"; }).join("") + '</select></label><label class="f">Reference (optional)<input class="in" id="xpr" maxlength="120" placeholder="transfer ref / receipt no."></label></div></div>' : "") +
      (log.length ? '<details class="mt8"><summary class="small">Change log (' + log.length + ")</summary>" + logTable(log) + "</details>" : "");
    var foot = '<button class="btn" data-act="close-modal">Close</button>' + (cE ? '<button class="btn" id="xed">Edit</button>' : "") + (cC ? '<button class="btn" id="xcn">Withdraw</button>' : "") +
      (cA ? '<button class="btn" id="xrj" style="color:var(--red-d)">Reject</button><button class="btn green" id="xap">Approve</button>' : "") + (cP ? '<button class="btn green" id="xpay">Mark paid</button>' : "");
    var o = U.modal("Expense " + esc(e.number || ""), body, foot, "wide");
    var me = S.actor.full_name || "Staff";
    async function save(row, extra) { await U.write([{ table: "expenses", row: row }].concat(extra || [])); U.closeModal(); rerender(); }
    if (cE) $("#xed", o).onclick = function () { U.closeModal(); expForm(e.kind, e); };
    if (cC) $("#xcn", o).onclick = async function () { if (!confirm("Withdraw this expense?")) return; await save(Object.assign({}, e, { status: "cancelled", cancelled_by: S.actor.id, cancelled_at: U.nowIso() }), alertRows(SS.expAudience(all("members"), S.actor.id).concat([e.recorded_by]), e, "cancelled", (e.kind === "indirect" ? "Indirect" : "Direct") + " expense " + e.number + " withdrawn", me + " withdrew " + e.number)); U.toast("Withdrawn.", "ok"); };
    if (cA) {
      var decide = async function (stt) {
        var reason = U.val("#xdr", o).trim(); if (stt === "rejected" && reason.length < 3) return U.toast("Give a reason for rejecting the expense.", "err");
        var ids = [e.recorded_by].concat(stt === "approved" ? SS.expPayers(all("members"), S.actor.id) : []);
        await save(Object.assign({}, e, { status: stt, decision_by: S.actor.id, decision_at: U.nowIso(), decision_reason: reason }),
          alertRows(ids, e, "decision", (e.kind === "indirect" ? "Indirect" : "Direct") + " expense " + e.number + (stt === "approved" ? " approved" : " rejected"), me + (stt === "approved" ? " approved " : " rejected ") + e.number + " (" + N(e.amount) + ")" + (reason ? ": " + reason : "") + (stt === "approved" ? ". Ready to pay." : "")));
        U.toast(stt === "approved" ? "Approved." : "Rejected.", "ok");
      };
      $("#xap", o).onclick = function () { decide("approved"); }; $("#xrj", o).onclick = function () { decide("rejected"); };
    }
    if (cP) $("#xpay", o).onclick = async function () {
      var d = U.val("#xpd", o), m = U.val("#xpm", o); if (!d) return U.toast("Give the payment date.", "err");
      await save(Object.assign({}, e, { status: "paid", paid_by: S.actor.id, paid_at: U.nowIso(), paid_day: d, paid_method: m, paid_ref: U.val("#xpr", o).trim() }),
        alertRows([e.recorded_by], e, "paid", (e.kind === "indirect" ? "Indirect" : "Direct") + " expense " + e.number + " paid", me + " paid " + e.number + " (" + N(e.amount) + ", " + m + ")"));
      U.toast("Marked paid.", "ok");
    };
  }

  /* ======================= recurring bill template ======================= */
  ACT["tpl-edit"] = function (el) {
    var x = el.getAttribute("data-id") ? get("expense_templates", el.getAttribute("data-id")) : null;
    if (!canRec("indirect")) return U.toast("Only a Manager, the Accountant, Admin or CEO sets up recurring bills.", "err");
    var o = U.modal(x ? "Recurring bill" : "New recurring bill", '<div class="grid2">' + branchField("indirect", x) + '<label class="f">Category<select class="in" id="xc">' + catOpts("indirect", x ? x.category : "rent") + "</select></label>" +
      '<label class="f">Amount each time (₦)<input class="in" id="xa" type="number" min="0" value="' + (x ? +x.amount : "") + '"></label><label class="f">Every<select class="in" id="xf"><option value="monthly"' + (x && x.frequency === "weekly" ? "" : " selected") + '>Month</option><option value="weekly"' + (x && x.frequency === "weekly" ? " selected" : "") + ">Week</option></select></label>" +
      '<label class="f">' + (x ? "Next due" : "First due date") + '<input class="in" id="xdd" type="date" value="' + (x ? x.next_due : SS.addDays(U.today(), 1)) + '"></label><label class="f">Paid by<select class="in" id="xm">' + ["transfer", "cash", "card"].map(function (m) { return '<option value="' + m + '"' + (x && x.method === m ? " selected" : "") + ">" + SS.METHOD_LABEL[m] + "</option>"; }).join("") + "</select></label>" +
      '<label class="f">Description<input class="in" id="xn" maxlength="300" value="' + esc(x ? x.description : "") + '" placeholder="e.g. Shop rent, Garki"></label><label class="f">Payee<input class="in" id="xp" maxlength="120" value="' + esc(x ? x.payee : "") + '"></label></div>' +
      (x ? '<label class="row mt8"><input type="checkbox" id="xon"' + (x.active !== false ? " checked" : "") + "> On (switch off to stop it coming due)</label>" : ""),
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="xok">Save</button>', "");
    $("#xok", o).onclick = async function () {
      var a = U.num("#xa", o), bsel = U.val("#xb", o), shared = bsel === "__shared", split = null, nd = U.val("#xdd", o);
      if (!a || a <= 0) return U.toast("Enter the amount.", "err"); if (!nd) return U.toast("Give the due date.", "err");
      if (shared) { split = {}; $$(".xs", o).forEach(function (i) { split[i.getAttribute("data-b")] = +i.value || 0; }); if (!SS.splitOk(split)) return U.toast("The split must add up to 100%.", "err"); }
      var f = U.val("#xf", o);
      var row = Object.assign({}, x || { id: "tpl-" + SS.uuid().slice(0, 13), kind: "indirect", created_by: S.actor.id }, { branch_id: shared ? (myBranches().indexOf(S.branch) >= 0 ? S.branch : myBranches()[0]) : bsel, shared: shared, split: split,
        category: U.val("#xc", o), amount: a, frequency: f, next_due: nd, due_day: f === "monthly" ? +nd.slice(8, 10) : null, method: U.val("#xm", o), description: U.val("#xn", o).trim(), payee: U.val("#xp", o).trim(), active: x ? $("#xon", o).checked : true });
      await U.write([{ table: "expense_templates", row: row }]); U.closeModal(); U.toast("Recurring bill saved." + (nd <= U.today() ? " It is due: it becomes a pending bill when this till syncs." : ""), "ok"); rerender();
    };
  };

  /* ======================= CSV ======================= */
  ACT["exp-csv"] = function (el) {
    var kind = el.getAttribute("data-k"), pre = kind === "indirect" ? "in" : "ex", pp = periodPick(pre + "P"), b = branchPick(pre + "B").b;
    var list = expList(function (e) { return e.kind === kind && inBranch(e, b) && e.day >= pp.from && e.day <= pp.to; });
    if (kind === "direct") list = list.concat(SS.purchaseLines(all("purchase_orders")).filter(function (e) { return inBranch(e, b) && e.day >= pp.from && e.day <= pp.to; }));
    var rows = [["Number", "Date", "Kind", "Category", "Description", "Branch", "Shared split", "Payee", "Method", "Amount", b ? "Share for " + bname(b) : "Amount counted", "Status", "Recorded by", "Approved/rejected by", "Reason", "Paid on", "Paid method", "Source"]];
    list.forEach(function (e) { rows.push([e.number, e.day, e.kind, SS.expCatLabel(e.category), e.description, e.shared ? "Shared" : bname(e.branch_id), e.shared ? Object.keys(e.split || {}).map(function (k) { return bname(k) + " " + e.split[k] + "%"; }).join(" / ") : "", e.payee, SS.METHOD_LABEL[e.method] || e.method, e.amount, SS.expShare(e, b), e.from_purchase ? "From purchase" : (SS.EXP_STATUS[e.status] || e.status), U.memberName(e.recorded_by), U.memberName(e.decision_by), e.decision_reason || "", e.paid_day || "", e.paid_method || "", e.from_purchase ? "Purchase list" : e.template_id ? "Recurring bill" : "Recorded"]); });
    V.download("street-suya-" + kind + "-expenses-" + pp.from + "-to-" + pp.to + ".csv", SS.csv(rows));
  };

  window.VIEWS.expenses = expensesView;
  window.EXP = { indirectHtml: indirectHtml, recurringHtml: recurringHtml, approvalCard: approvalCard, open: expOpen, form: expForm, table: table, visible: visible, logTable: logTable };
})();
