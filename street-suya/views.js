/* Street Suya — screens other than the POS: Manager's Desk, Inventory, Purchases, Transfers, Customers & cards,
   Finance, CEO dashboard, QA, Menu & recipes, Staff. Every write goes through UI.write (local first, then synced). */
(function () {
  "use strict";
  var U = window.UI, SS = window.SS, S = window.APP, ACT = window.ACT, CHANGE = window.CHANGE, INPUT = window.INPUT;
  var esc = U.esc, $ = U.$, $$ = U.$$, N = U.N;
  function st() { return U.store(); }
  function all(t, fn) { return st().all(t, fn); }
  function get(t, id) { return st().get(t, id); }
  function vs(k, d) { if (S.viewState[k] === undefined) S.viewState[k] = d; return S.viewState[k]; }
  function full() { return U.isFull(S.actor); }
  function role() { return S.actor && S.actor.role; }
  function is() { return Array.prototype.slice.call(arguments).indexOf(role()) >= 0 || full(); }
  function rerender() { var m = $("#main"); if (m && window.VIEWS[S.view]) window.VIEWS[S.view](m); }
  function pageH(title, sub, right) {
    return '<div class="page-h"><div class="grow"><h2>' + title + "</h2>" + (sub ? '<div class="small muted">' + sub + "</div>" : "") + "</div>" + (right || "") + "</div>";
  }
  function tabsHtml(key, list, def) {
    var cur = vs(key, def || list[0][0]);
    return '<div class="tabs">' + list.map(function (t) { return '<button class="' + (t[0] === cur ? "on" : "") + '" data-act="tab" data-k="' + key + '" data-v="' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</div>";
  }
  ACT.tab = function (el) { S.viewState[el.getAttribute("data-k")] = el.getAttribute("data-v"); rerender(); };
  function kpi(label, value, sub, colour) { return '<div class="kpi" style="--c:' + (colour || "var(--red)") + '"><div class="l">' + label + '</div><div class="v">' + value + "</div>" + (sub ? '<div class="s">' + sub + "</div>" : "") + "</div>"; }
  function bars(items, opts) {
    opts = opts || {}; var max = Math.max.apply(null, items.map(function (x) { return x.v; }).concat([1]));
    return '<div class="bars" style="height:' + (opts.h || 150) + 'px">' + items.map(function (x) {
      return '<div class="b" title="' + esc(x.label + ": " + (opts.money === false ? x.v : N(x.v))) + '"><i style="height:' + Math.max(1, 100 * x.v / max) + "%;background:" + (x.c || "var(--red)") + '"></i></div>'; }).join("") +
      '</div><div class="bars-x">' + items.map(function (x) { return "<span>" + esc(x.short || x.label) + "</span>"; }).join("") + "</div>";
  }
  function bname(id) { return U.branchName(id); }
  function branchOpts(selected, withAll) {
    return (withAll ? '<option value="">Both branches</option>' : "") + U.branchesVisible().map(function (b) { return '<option value="' + b.id + '"' + (b.id === selected ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join("");
  }
  function ingOpts(sel) {
    return all("ingredients", function (i) { return i.active !== false; }).sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); })
      .map(function (i) { return '<option value="' + i.id + '"' + (i.id === sel ? " selected" : "") + ">" + esc(i.name) + " (" + esc(i.unit) + ")</option>"; }).join("");
  }
  function costs() { return SS.unitCosts(all("ingredients"), all("stock_moves")); }
  function download(name, text, type) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + text], { type: type || "text/csv" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 100);
  }
  function chipStatus(s) {
    var m = { paid: "green", passed: "green", received: "green", closed: "green", resolved: "green", active: "green", posted: "green",
      void_requested: "amber", awaiting_qa: "amber", requested: "amber", dispatched: "blue", ordered: "blue", draft: "", open: "amber", pending: "amber", invited: "blue",
      partial: "amber", rejected: "red", void: "red", refunded: "red", cancelled: "", removed: "red", blocked: "red", lost: "red" };
    return '<span class="chip ' + (m[s] || "") + '">' + esc(String(s || "").replace(/_/g, " ")) + "</span>";
  }
  function unpriced() { return all("menu_items", function (m) { return m.active !== false && (m.price == null || +m.price <= 0); }); }
  function openShifts(b) { return all("shifts", function (s) { return s.status === "open" && (!b || s.branch_id === b); }); }
  function act(kind, text, ref, branch) { return U.act(kind, text, ref, branch); }
  async function W(changes) { return U.write(changes); }

  /* ======================= MANAGER'S DESK ======================= */
  function desk(main) {
    var b = S.branch, d = U.today();
    var sum = SS.summary({ sales: all("sales"), expenses: all("expenses"), branch: b, from: d, to: d });
    var voids = all("sales", function (s) { return s.branch_id === b && s.status === "void_requested"; });
    var pend = all("members", function (m) { return m.status === "pending"; });
    var low = SS.lowStock(all("stock_moves"), b, all("ingredients"), all("reorder_levels"));
    var shifts = openShifts(b);
    var up = unpriced();
    var exps = all("expenses", function (e) { return e.branch_id === b && e.day === d; });
    var ncr = all("qa_ncrs", function (n) { return n.branch_id === b && n.status === "open"; });
    var trf = all("transfers", function (t) { return (t.branch_id === b || t.from_branch === b) && (t.status === "requested" || t.status === "dispatched"); });
    var pos = all("purchase_orders", function (p) { return p.branch_id === b && p.status === "awaiting_qa"; });
    var comp = all("complaints", function (c) { return c.branch_id === b && c.status === "open"; });
    var todo = [];
    up.forEach(function (m) { todo.push('<li><span class="chip red">Price</span><span class="grow"><b>' + esc(SS.itemLabel(m)) + "</b> has no price and cannot be sold.</span>" + (is("manager") ? '<button class="btn sm red" data-act="desk-price" data-id="' + m.id + '">Set price</button>' : "") + "</li>"); });
    voids.forEach(function (s) { todo.push('<li><span class="chip amber">Void</span><span class="grow"><b>' + esc(s.number) + "</b> " + N(s.total) + " · " + esc(s.void_reason || "") + ' <span class="small muted">by ' + esc(U.memberName(s.void_requested_by)) + "</span></span>" +
      '<button class="btn sm" data-act="desk-void-no" data-id="' + s.id + '">Reject</button><button class="btn sm red" data-act="desk-void-yes" data-id="' + s.id + '">Approve void</button></li>'); });
    if (pend.length && is("manager")) todo.push('<li><span class="chip blue">Staff</span><span class="grow">' + pend.length + " sign-up" + (pend.length > 1 ? "s" : "") + " waiting for approval</span><button class=\"btn sm\" data-act=\"go\" data-v=\"staff\">Open Staff</button></li>");
    pos.forEach(function (p) { todo.push('<li><span class="chip amber">QA</span><span class="grow">Delivery <b>' + esc(p.number) + "</b> is waiting for the QA Manager before it enters stock.</span><button class=\"btn sm\" data-act=\"go\" data-v=\"purchases\">Open</button></li>"); });
    trf.forEach(function (t) { todo.push('<li><span class="chip blue">Transfer</span><span class="grow"><b>' + esc(t.number) + "</b> " + esc(bname(t.from_branch)) + " → " + esc(bname(t.branch_id)) + " · " + t.status + '</span><button class="btn sm" data-act="go" data-v="transfers">Open</button></li>'); });
    ncr.forEach(function (n) { todo.push('<li><span class="chip red">NCR</span><span class="grow">' + esc(n.description) + '</span><button class="btn sm" data-act="go" data-v="qa">Open QA</button></li>'); });
    comp.forEach(function (c) { todo.push('<li><span class="chip amber">Complaint</span><span class="grow">' + esc(c.text) + '</span><button class="btn sm" data-act="go" data-v="customers">Open</button></li>'); });
    if (all("recipe_lines", function (r) { return r.needs_review; }).length && is("manager")) todo.push('<li><span class="chip yellow">Recipes</span><span class="grow">Draft recipes need review so stock deductions are right.</span><button class="btn sm" data-act="go" data-v="menu">Review</button></li>');

    var onDuty = {}; shifts.forEach(function (s) { onDuty[s.opened_by] = s; });
    all("activity", function (a) { return a.branch_id === b && a.kind === "unlock" && a.at && SS.lagosDay(a.at) === d; }).forEach(function (a) { if (!onDuty[a.actor]) onDuty[a.actor] = onDuty[a.actor] || { lastSeen: a.at }; });

    main.innerHTML = pageH("Manager's Desk — " + esc(bname(b)), "Today " + U.fmtDate(d) + " · everything that needs a decision, in one place") +
      '<div class="grid4">' + kpi("Sales today", N(sum.revenue), sum.count + " orders", "var(--red)") + kpi("Open shifts", shifts.length, shifts.map(function (s) { return "Till " + esc(s.till); }).join(", ") || "none", "var(--yellow)") +
      kpi("Low stock", low.length, low.length ? esc(low.slice(0, 3).map(function (x) { return x.ingredient.name; }).join(", ")) : "all fine", "#7C3AED") + kpi("Expenses today", N(sum.expenses), exps.length + " entries", "#0EA5E9") + "</div>" +
      '<div class="grid2 mt"><div class="card"><h3>📝 To do <span class="chip ' + (todo.length ? "red" : "green") + '" style="margin-left:auto">' + todo.length + "</span></h3>" + (todo.length ? '<ul class="list-plain">' + todo.join("") + "</ul>" : '<p class="muted">Nothing waiting. 🎉</p>') + "</div>" +
      '<div class="col"><div class="card"><h3>👥 Staff on duty</h3>' + (Object.keys(onDuty).length ? '<ul class="list-plain">' + Object.keys(onDuty).map(function (id) {
        var m = get("members", id) || {}, s = onDuty[id];
        return '<li><div class="avatar" style="background:' + U.colourFor(m) + '">' + esc(U.initials(m.full_name || m.email)) + '</div><span class="grow"><b>' + esc(m.full_name || "Staff") + '</b> <span class="small muted">' + esc(U.ROLE_LABEL[m.role] || "") + "</span></span>" +
          (s.till ? '<span class="chip green">Till ' + esc(s.till) + " since " + U.fmtTime(s.opened_at) + "</span>" : '<span class="small muted">seen ' + U.fmtTime(s.lastSeen) + "</span>") + "</li>"; }).join("") + "</ul>" : '<p class="muted">No one has opened a shift yet today.</p>') + "</div>" +
      '<div class="card"><h3>📉 Low stock</h3>' + (low.length ? '<table class="t"><tr><th>Ingredient</th><th class="num">On hand</th><th class="num">Reorder at</th><th></th></tr>' + low.map(function (x) {
        return "<tr><td>" + esc(x.ingredient.name) + '</td><td class="num">' + SS.qtyFmt(x.qty, x.ingredient.unit) + '</td><td class="num">' + SS.qtyFmt(x.level, x.ingredient.unit) + "</td><td>" + chipStatus(x.status === "negative" ? "rejected" : x.status === "out" ? "void" : "pending").replace(/>[^<]*</, ">" + x.status + "<") + "</td></tr>"; }).join("") + "</table>" : '<p class="muted">Nothing below its reorder level. Set reorder levels in Inventory.</p>') + "</div></div></div>" +
      '<div class="grid2 mt"><div class="card"><h3>💸 Expenses today' + (is("manager") ? '<button class="btn sm red" style="margin-left:auto" data-act="exp-add">+ Expense</button>' : "") + "</h3>" + expTable(exps) + "</div>" +
      '<div class="card"><h3>🏷️ Menu prices' + (is("manager") ? '<button class="btn sm" style="margin-left:auto" data-act="go" data-v="menu">All items</button>' : "") + '</h3><div class="small muted mb">One price list for both branches. Items without a price cannot be sold.</div>' +
      '<table class="t"><tr><th>Item</th><th class="num">Price</th><th></th></tr>' + all("menu_items", function (m) { return m.active !== false; }).sort(function (a, b) { return (a.price == null ? -1 : 0) - (b.price == null ? -1 : 0) || a.sort - b.sort; }).slice(0, 12).map(function (m) {
        return "<tr><td>" + esc(SS.itemLabel(m)) + '</td><td class="num">' + (m.price == null ? '<span class="chip red">not set</span>' : N(m.price)) + "</td><td>" + (is("manager") ? '<button class="btn sm" data-act="desk-price" data-id="' + m.id + '">Edit</button>' : "") + "</td></tr>"; }).join("") + "</table></div></div>" +
      (is("manager") ? '<div class="card mt"><h3>⚙️ Approval limits</h3>' + limitsForm() + "</div>" : "");
  }
  function limitsForm() {
    var L = U.limits();
    return '<div class="grid4"><label class="f">Supervisor max discount (%)<input class="in" id="l1" type="number" value="' + L.supervisor_discount_pct + '"></label><label class="f">Supervisor max discount (₦)<input class="in" id="l2" type="number" value="' + L.supervisor_discount_max + '"></label>' +
      '<label class="f">Supervisor max void (₦)<input class="in" id="l3" type="number" value="' + L.supervisor_void_max + '"></label><label class="f">Offline card spend cap / card / day (₦)<input class="in" id="l4" type="number" value="' + L.offline_redeem_cap + '"></label></div>' +
      '<div class="row mt8"><span class="small muted grow">Above these limits a manager must approve. Saving needs internet.</span><button class="btn sm red" data-act="limits-save">Save limits</button></div>';
  }
  ACT["limits-save"] = async function () {
    var L = U.limits(); var v = Object.assign({}, L, { supervisor_discount_pct: +U.val("#l1"), supervisor_discount_max: +U.val("#l2"), supervisor_void_max: +U.val("#l3"), offline_redeem_cap: +U.val("#l4") });
    if (!navigator.onLine) return U.toast("Needs internet.", "err");
    var r = await st().sb.rpc("set_setting", { p_key: "limits", p_value: v }); if (r.error) return U.toast(r.error.message, "err");
    await st().sync(); U.toast("Limits saved.", "ok");
  };
  function expTable(list) {
    return list.length ? '<table class="t"><tr><th>Day</th><th>Category</th><th>Note</th><th>Paid</th><th class="num">Amount</th></tr>' + list.sort(function (a, b) { return a.day < b.day ? 1 : -1; }).map(function (e) {
      return "<tr><td>" + U.fmtDate(e.day) + "</td><td>" + esc(e.category) + '</td><td class="small">' + esc(e.note) + "</td><td>" + esc(e.method) + '</td><td class="num">' + N(e.amount) + "</td></tr>"; }).join("") + "</table>" : '<p class="muted">No expenses.</p>';
  }
  ACT["exp-add"] = function () {
    var sh = all("shifts", function (s) { return s.branch_id === S.branch && s.status === "open" && s.till === st().getMeta("device").short; })[0];
    var o = U.modal("New expense — " + esc(bname(S.branch)), '<div class="grid2"><label class="f">Category<select class="in" id="ec">' + ["Gas / charcoal", "Fuel / generator", "Transport", "Market purchase", "Repairs", "Cleaning", "Salaries / wages", "Rent", "Utilities", "Packaging", "Other"].map(function (c) { return "<option>" + c + "</option>"; }).join("") +
      '</select></label><label class="f">Amount (₦)<input class="in" id="ea" type="number" min="0" inputmode="numeric"></label><label class="f">Paid by<select class="in" id="em"><option value="cash">Cash' + (sh ? " (from till " + esc(sh.till) + ")" : "") + '</option><option value="transfer">Transfer</option><option value="card">Card</option></select></label>' +
      '<label class="f">Day<input class="in" id="ed" type="date" value="' + U.today() + '"></label></div><label class="f mt">Note<input class="in" id="en"></label>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="eok">Save</button>', "");
    $("#eok", o).onclick = async function () {
      var a = U.num("#ea", o); if (!a || a <= 0) return U.toast("Enter the amount.", "err");
      var e = { id: SS.uuid(), branch_id: S.branch, day: U.val("#ed", o), category: U.val("#ec", o), amount: a, method: U.val("#em", o), note: U.val("#en", o), shift_id: U.val("#em", o) === "cash" && sh ? sh.id : null };
      await W([{ table: "expenses", row: e }, act("expense", "Expense " + N(a) + " · " + e.category, e.id)]); U.closeModal(); U.toast("Expense saved.", "ok"); rerender();
    };
  };
  ACT["desk-price"] = function (el) {
    var m = get("menu_items", el.getAttribute("data-id"));
    var o = U.modal("Price — " + esc(SS.itemLabel(m)), '<label class="f">Price (₦), both branches<input class="in" id="pp" type="number" min="0" inputmode="numeric" value="' + (m.price == null ? "" : +m.price) + '" style="font-size:24px;font-weight:800"></label>' +
      (m.price == null ? '<p class="small muted">Until a price is set this item shows as “Price needed” on the POS and cannot be sold.</p>' : ""), '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="pok">Save price</button>', "narrow");
    $("#pok", o).onclick = async function () {
      var p = U.num("#pp", o); if (p == null || p <= 0) return U.toast("Enter a price above 0.", "err");
      await W([{ table: "menu_items", row: Object.assign({}, m, { price: p }) }, act("price", SS.itemLabel(m) + " price " + (m.price == null ? "set to " : "changed " + N(m.price) + " → ") + N(p), m.id, null)]);
      U.closeModal(); U.toast("Price saved.", "ok"); rerender();
    };
  };
  ACT["desk-void-yes"] = function (el) {
    var s = get("sales", el.getAttribute("data-id"));
    U.askManager("Approve void of " + s.number + " (" + N(s.total) + "): " + (s.void_reason || ""), { supervisorOk: function () { return +s.total <= U.limits().supervisor_void_max; },
      done: async function (m) { await U.doVoid(s, "void", s.void_reason, m.id); U.toast("Void approved; stock returned.", "ok"); rerender(); } });
  };
  ACT["desk-void-no"] = async function (el) {
    var s = get("sales", el.getAttribute("data-id"));
    await W([{ table: "sales", row: Object.assign({}, s, { status: "paid" }) }, act("void", "Void request for " + s.number + " rejected", s.id, s.branch_id)]); U.toast("Void request rejected.", "ok"); rerender();
  };

  /* ======================= INVENTORY ======================= */
  function inventory(main) {
    var b = S.branch, tab = vs("invTab", "stock");
    var head = pageH("Inventory — " + esc(bname(b)), "By ingredient. Sales deduct stock through recipes. Opening and closing roll over at Lagos midnight.",
      is("manager", "inventory_officer") ? '<button class="btn" data-act="inv-move" data-k="waste">🗑️ Waste</button><button class="btn" data-act="inv-move" data-k="use">🍳 Staff meal / use</button><button class="btn" data-act="inv-move" data-k="opening">➕ Opening / adjust</button>' : "") +
      tabsHtml("invTab", [["stock", "Stock on hand"], ["daily", "Daily sheet"], ["count", "Stock-take"], ["moves", "Movements"]]);
    var ings = all("ingredients", function (i) { return i.active !== false; }).sort(function (x, y) { return (x.sort || 0) - (y.sort || 0); });
    var moves = all("stock_moves"), c = costs();
    if (tab === "stock") {
      var oh = SS.onHand(moves, b), lv = {}; all("reorder_levels", function (l) { return l.branch_id === b; }).forEach(function (l) { lv[l.ingredient_id] = l; });
      var val = SS.stockValue(moves, b, c), low = SS.lowStock(moves, b, ings, all("reorder_levels"));
      var neg = ings.filter(function (i) { return (oh[i.id] || 0) < 0; });
      main.innerHTML = head + '<div class="grid4 mb">' + kpi("Stock value", N(val), "at latest purchase cost", "var(--green)") + kpi("Ingredients", ings.length, "tracked", "#0EA5E9") + kpi("Low / out", low.length, "at or below reorder level", "var(--red)") + kpi("Negative", neg.length, neg.length ? "sold more than recorded — do a stock-take" : "none", "#EA580C") + "</div>" +
        (ings.some(function (i) { return i.needs_review; }) ? '<div class="banner amber">Ingredient list and recipes are a draft (needs review). Check them in Menu → Recipes so stock deductions are right.</div>' : "") +
        '<div class="card"><table class="t"><tr><th>Ingredient</th><th>Kind</th><th class="num">On hand</th><th class="num">Reorder at</th><th class="num">Unit cost</th><th class="num">Value</th><th>Status</th><th></th></tr>' + ings.map(function (i) {
          var q = oh[i.id] || 0, L = lv[i.id] ? +lv[i.id].level : 0, sts = q < 0 ? '<span class="chip red">negative</span>' : L > 0 && q <= 0 ? '<span class="chip red">out</span>' : L > 0 && q <= L ? '<span class="chip amber">low</span>' : '<span class="chip green">ok</span>';
          return "<tr><td><b>" + esc(i.name) + '</b></td><td class="small muted">' + esc(i.kind) + '</td><td class="num"><b>' + SS.qtyFmt(q, i.unit) + '</b></td><td class="num">' + (L ? SS.qtyFmt(L, i.unit) : '<span class="muted">—</span>') + '</td><td class="num">' + (c[i.id] != null ? N(c[i.id]) : '<span class="muted">—</span>') +
            '</td><td class="num">' + (c[i.id] != null && q > 0 ? N(q * c[i.id]) : "") + "</td><td>" + sts + "</td><td>" + (is("manager", "inventory_officer") ? '<button class="btn sm" data-act="inv-level" data-id="' + i.id + '">Reorder level</button>' : "") + "</td></tr>"; }).join("") + "</table></div>";
    } else if (tab === "daily") {
      var day = vs("invDay", U.today()), sheet = SS.dailySheet(moves, b, day, ings);
      main.innerHTML = head + '<div class="row mb"><label class="f" style="width:200px">Day<input class="in" type="date" value="' + day + '" max="' + U.today() + '" data-change="inv-day"></label><span class="grow small muted">Opening = previous day\'s closing. ' + (day === U.today() ? "Today is live until Lagos midnight." : "Closed day.") + "</span>" +
        '<button class="btn" data-act="inv-daily-csv">⬇ CSV</button></div><div class="card"><table class="t"><tr><th>Ingredient</th><th class="num">Opening</th><th class="num">In</th><th class="num">Out</th><th class="num">Closing</th><th>Detail</th></tr>' + ings.map(function (i) {
          var r = sheet[i.id]; return "<tr><td>" + esc(i.name) + '</td><td class="num">' + SS.qtyFmt(r.opening, i.unit) + '</td><td class="num up">' + (r.stock_in ? "+" + SS.qtyFmt(r.stock_in) : "") + '</td><td class="num down">' + (r.stock_out ? "−" + SS.qtyFmt(r.stock_out) : "") + '</td><td class="num"><b>' + SS.qtyFmt(r.closing, i.unit) + '</b></td><td class="small muted">' +
            Object.keys(r.by).map(function (k) { return k + " " + SS.qtyFmt(r.by[k]); }).join(" · ") + "</td></tr>"; }).join("") + "</table></div>";
    } else if (tab === "count") {
      var drafts = all("stocktakes", function (x) { return x.branch_id === b; }).sort(function (x, y) { return x.created_at < y.created_at ? 1 : -1; });
      main.innerHTML = head + '<div class="row mb"><span class="grow small muted">Count what is physically there. Posting sets the system stock to your count (the difference is recorded as a stock-take adjustment).</span>' +
        (is("manager", "inventory_officer") ? '<button class="btn red" data-act="st-new">+ New stock-take</button>' : "") + '</div><div class="card"><table class="t"><tr><th>Day</th><th>Status</th><th class="num">Lines counted</th><th>By</th><th></th></tr>' + (drafts.length ? drafts.map(function (x) {
          return "<tr><td>" + U.fmtDate(x.day) + "</td><td>" + chipStatus(x.status) + '</td><td class="num">' + (x.lines || []).filter(function (l) { return l.counted != null; }).length + "</td><td>" + esc(U.memberName(x.posted_by || x.actor)) + '</td><td><button class="btn sm" data-act="st-open" data-id="' + x.id + '">' + (x.status === "draft" ? "Continue" : "View") + "</button></td></tr>"; }).join("") : '<tr><td colspan="5" class="muted">No stock-takes yet.</td></tr>') + "</table></div>";
    } else {
      var list = moves.filter(function (m) { return m.branch_id === b; }).sort(function (x, y) { return x.at < y.at ? 1 : -1; }).slice(0, 300);
      main.innerHTML = head + '<div class="card"><table class="t"><tr><th>When</th><th>Ingredient</th><th>Kind</th><th class="num">Qty</th><th>Ref</th><th>By</th></tr>' + (list.length ? list.map(function (m) {
        var i = U.ing(m.ingredient_id); return "<tr><td class=\"small\">" + U.fmtDT(m.at) + "</td><td>" + esc(i.name) + "</td><td>" + esc(m.kind.replace("_", " ")) + '</td><td class="num ' + (m.qty < 0 ? "down" : "up") + '">' + (m.qty > 0 ? "+" : "") + SS.qtyFmt(m.qty, i.unit) + '</td><td class="small">' + esc(m.note || "") + '</td><td class="small">' + esc(U.memberName(m.actor)) + "</td></tr>"; }).join("") : '<tr><td colspan="6" class="muted">No movements yet. Record opening stock to start.</td></tr>') + "</table></div>";
    }
  }
  CHANGE["inv-day"] = function (el) { S.viewState.invDay = el.value; rerender(); };
  ACT["inv-daily-csv"] = function () {
    var day = vs("invDay", U.today()), ings = all("ingredients"), sh = SS.dailySheet(all("stock_moves"), S.branch, day, ings);
    download("street-suya-" + S.branch + "-stock-" + day + ".csv", SS.csv([["Branch", "Day", "Ingredient", "Unit", "Opening", "In", "Out", "Closing"]].concat(ings.map(function (i) { var r = sh[i.id]; return [bname(S.branch), day, i.name, i.unit, r.opening, r.stock_in, r.stock_out, r.closing]; }))));
  };
  ACT["inv-level"] = function (el) {
    var i = get("ingredients", el.getAttribute("data-id")), id = S.branch + ":" + i.id, cur = get("reorder_levels", id);
    var o = U.modal("Reorder level — " + esc(i.name), '<label class="f">Warn when ' + esc(bname(S.branch)) + " stock is at or below (" + esc(i.unit) + ')<input class="in" id="rl" type="number" min="0" step="any" value="' + (cur ? +cur.level : "") + '"></label>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="rok">Save</button>', "narrow");
    $("#rok", o).onclick = async function () { await W([{ table: "reorder_levels", row: { id: id, branch_id: S.branch, ingredient_id: i.id, level: U.num("#rl", o) || 0 } }]); U.closeModal(); rerender(); };
  };
  ACT["inv-move"] = function (el) {
    var k = el.getAttribute("data-k"), t = { waste: "Record waste", use: "Staff meal / kitchen use", opening: "Opening stock / adjustment" }[k];
    var o = U.modal(t + " — " + esc(bname(S.branch)), '<div class="grid2"><label class="f">Ingredient<select class="in" id="mi">' + ingOpts() + '</select></label><label class="f">' + (k === "opening" ? "Quantity to add (negative to remove)" : "Quantity") + '<input class="in" id="mq" type="number" step="any" inputmode="decimal"></label></div>' +
      '<label class="f mt">Reason / note<input class="in" id="mn" placeholder="' + (k === "waste" ? "e.g. burnt, spoiled, dropped" : "") + '"></label>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="mok">Save</button>', "");
    $("#mok", o).onclick = async function () {
      var q = U.num("#mq", o), n = U.val("#mn", o).trim(); if (!q) return U.toast("Enter a quantity.", "err"); if (k !== "opening" && !n) return U.toast("Give a reason.", "err");
      var qty = k === "opening" ? q : -Math.abs(q), i = U.ing(U.val("#mi", o));
      var m = { id: SS.uuid(), branch_id: S.branch, ingredient_id: i.id, qty: qty, kind: k === "opening" ? (all("stock_moves", function (x) { return x.branch_id === S.branch && x.ingredient_id === i.id; }).length ? "adjust" : "opening") : k, day: U.today(), at: U.nowIso(), note: n };
      await W([{ table: "stock_moves", row: m }, act("stock", t + ": " + i.name + " " + SS.qtyFmt(qty, i.unit) + (n ? " (" + n + ")" : ""), m.id)]); U.closeModal(); U.toast("Saved.", "ok"); rerender();
    };
  };
  ACT["st-new"] = async function () {
    var x = { id: SS.uuid(), branch_id: S.branch, day: U.today(), status: "draft", lines: all("ingredients", function (i) { return i.active !== false; }).map(function (i) { return { ingredient_id: i.id, counted: null }; }) };
    await W([{ table: "stocktakes", row: x }]); stOpen(x.id);
  };
  ACT["st-open"] = function (el) { stOpen(el.getAttribute("data-id")); };
  function stOpen(id) {
    var x = get("stocktakes", id), oh = SS.onHand(all("stock_moves"), x.branch_id), posted = x.status === "posted";
    var o = U.modal("Stock-take " + U.fmtDate(x.day) + " — " + esc(bname(x.branch_id)), '<table class="t"><tr><th>Ingredient</th><th class="num">System</th><th class="num">Counted</th><th class="num">Variance</th></tr>' + x.lines.map(function (l, ix) {
      var i = U.ing(l.ingredient_id), sys = posted ? l.system : (oh[l.ingredient_id] || 0);
      return "<tr><td>" + esc(i.name) + ' <span class="tiny muted">' + esc(i.unit) + '</span></td><td class="num">' + SS.qtyFmt(sys) + '</td><td class="num">' + (posted ? SS.qtyFmt(l.counted) : '<input class="in sm" style="width:110px;text-align:right" type="number" step="any" inputmode="decimal" data-ix="' + ix + '" value="' + (l.counted == null ? "" : l.counted) + '">') +
        '</td><td class="num" id="sv' + ix + '">' + (l.counted == null ? "" : SS.qtyFmt(l.counted - sys)) + "</td></tr>"; }).join("") + "</table>",
      posted ? '<button class="btn" data-act="close-modal">Close</button>' : '<button class="btn" id="stsave">Save draft</button><button class="btn red" id="stpost">Post stock-take</button>', "wide");
    if (posted) return;
    $$("[data-ix]", o).forEach(function (inp) { inp.oninput = function () { var ix = +inp.getAttribute("data-ix"), l = x.lines[ix]; l.counted = inp.value === "" ? null : +inp.value; $("#sv" + ix, o).textContent = l.counted == null ? "" : SS.qtyFmt(l.counted - (oh[l.ingredient_id] || 0)); }; });
    $("#stsave", o).onclick = async function () { await W([{ table: "stocktakes", row: x }]); U.closeModal(); U.toast("Draft saved.", "ok"); rerender(); };
    $("#stpost", o).onclick = async function () {
      var counted = x.lines.filter(function (l) { return l.counted != null; }); if (!counted.length) return U.toast("Count at least one ingredient.", "err");
      if (!confirm("Post " + counted.length + " counted lines? Stock is set to your counts.")) return;
      var oh2 = SS.onHand(all("stock_moves"), x.branch_id), ch = [];
      x.lines.forEach(function (l) { if (l.counted == null) return; l.system = oh2[l.ingredient_id] || 0; l.variance = SS.round(l.counted - l.system, 4);
        if (l.variance) ch.push({ table: "stock_moves", row: { id: x.id + ":st:" + l.ingredient_id, branch_id: x.branch_id, ingredient_id: l.ingredient_id, qty: l.variance, kind: "stocktake", day: U.today(), at: U.nowIso(), ref_id: x.id, note: "Stock-take " + x.day } }); });
      await W([{ table: "stocktakes", row: Object.assign({}, x, { status: "posted", posted_by: S.actor.id, posted_at: U.nowIso() }) }].concat(ch).concat([act("stocktake", "Stock-take posted: " + counted.length + " lines, " + ch.length + " adjusted", x.id)]));
      U.closeModal(); U.toast("Stock-take posted.", "ok"); rerender();
    };
  }

  /* ======================= PURCHASES (with QA gate) ======================= */
  function purchases(main) {
    var b = S.branch, tab = vs("poTab", "orders");
    var head = pageH("Purchases — " + esc(bname(b)), "Order from Meats 'R' Us (default) or others. Every delivery passes Street Suya QA before it enters stock.",
      is("manager", "purchaser") ? '<button class="btn red" data-act="po-new">+ New purchase order</button>' : "") + tabsHtml("poTab", [["orders", "Purchase orders"], ["suppliers", "Suppliers"]]);
    if (tab === "suppliers") {
      main.innerHTML = head + '<div class="card"><div class="row mb"><span class="grow"></span>' + (is("manager", "purchaser") ? '<button class="btn sm" data-act="sup-edit">+ Supplier</button>' : "") + '</div><table class="t"><tr><th>Supplier</th><th>Phone</th><th>Notes</th><th></th></tr>' + all("suppliers").map(function (s) {
        return "<tr><td><b>" + esc(s.name) + "</b>" + (s.is_default_meat ? ' <span class="chip red">default meat</span>' : "") + "</td><td>" + esc(s.phone) + '</td><td class="small">' + esc(s.notes) + "</td><td>" + (is("manager", "purchaser") ? '<button class="btn sm" data-act="sup-edit" data-id="' + s.id + '">Edit</button>' : "") + "</td></tr>"; }).join("") + "</table></div>";
      return;
    }
    var list = all("purchase_orders", function (p) { return p.branch_id === b || (role() === "qa_manager" && !b); }).sort(function (x, y) { return x.created_at < y.created_at ? 1 : -1; });
    var qaWait = all("purchase_orders", function (p) { return p.status === "awaiting_qa" && (p.branch_id === b || role() === "qa_manager"); });
    main.innerHTML = head + (qaWait.length ? '<div class="banner amber">⏳ ' + qaWait.length + " deliver" + (qaWait.length > 1 ? "ies are" : "y is") + " waiting for QA" + (role() === "qa_manager" || full() ? " — open to pass or reject." : " (QA Manager decides).") + "</div>" : "") +
      '<div class="card"><table class="t"><tr><th>PO</th><th>Supplier</th><th>Lines</th><th class="num">Total</th><th>Status</th><th>Updated</th><th></th></tr>' + (list.length ? list.map(function (p) {
        var sup = get("suppliers", p.supplier_id) || {};
        return "<tr><td><b>" + esc(p.number) + "</b>" + (p.branch_id !== b ? ' <span class="chip">' + esc(bname(p.branch_id)) + "</span>" : "") + "</td><td>" + esc(sup.name || "") + '</td><td class="small">' + esc((p.lines || []).map(function (l) { return SS.qtyFmt(l.qty, U.ing(l.ingredient_id).unit) + " " + U.ing(l.ingredient_id).name; }).join(", ")) +
          '</td><td class="num">' + N(p.total) + "</td><td>" + chipStatus(p.status) + '</td><td class="small">' + U.fmtDT(p.qa_at || p.received_at || p.ordered_at || p.created_at) + '</td><td><button class="btn sm" data-act="po-open" data-id="' + p.id + '">Open</button></td></tr>'; }).join("") : '<tr><td colspan="7" class="muted">No purchase orders yet.</td></tr>') + "</table></div>";
  }
  ACT["sup-edit"] = function (el) {
    var id = el.getAttribute("data-id"), s = id ? get("suppliers", id) : { id: SS.uuid(), name: "", phone: "", notes: "" };
    var o = U.modal(id ? "Edit supplier" : "New supplier", '<label class="f">Name<input class="in" id="sn" value="' + esc(s.name) + '"></label><label class="f mt">Phone<input class="in" id="sp" value="' + esc(s.phone) + '"></label><label class="f mt">Notes<input class="in" id="so" value="' + esc(s.notes) + '"></label>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="sok">Save</button>', "narrow");
    $("#sok", o).onclick = async function () { var n = U.val("#sn", o).trim(); if (!n) return U.toast("Name?", "err"); await W([{ table: "suppliers", row: Object.assign({}, s, { name: n, phone: U.val("#sp", o), notes: U.val("#so", o) }) }]); U.closeModal(); rerender(); };
  };
  ACT["po-new"] = function () {
    var def = all("suppliers", function (s) { return s.is_default_meat; })[0];
    var p = { id: SS.uuid(), branch_id: S.branch, number: U.nextNumber("PO"), supplier_id: def ? def.id : null, status: "draft", lines: [], total: 0, created_by: S.actor.id };
    poEdit(p, true);
  };
  function poEdit(p, isNew) {
    var lines = (p.lines || []).map(function (l) { return Object.assign({}, l); }); if (!lines.length) lines.push({ ingredient_id: "ing-beef", qty: "", unit_cost: "" });
    var o = U.modal((isNew ? "New purchase order " : "Edit ") + esc(p.number), '<div class="grid2"><label class="f">Supplier<select class="in" id="ps">' + all("suppliers").map(function (s) { return '<option value="' + s.id + '"' + (s.id === p.supplier_id ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("") +
      '</select></label><label class="f">Expected delivery<input class="in" id="pd" type="date" value="' + (p.expected_date || U.today()) + '"></label></div><div id="pl" class="mt"></div><button class="btn sm mt8" id="padd">+ Line</button><div class="mt right" style="font-size:20px;font-weight:850" id="ptot"></div>' +
      '<label class="f mt">Note<input class="in" id="pn" value="' + esc(p.note || "") + '"></label>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn" id="psave">Save draft</button><button class="btn red" id="pord">Save &amp; mark ordered</button>', "wide");
    function draw() {
      $("#pl", o).innerHTML = '<table class="t"><tr><th>Ingredient</th><th class="num">Qty</th><th class="num">Unit cost (₦)</th><th class="num">Line</th><th></th></tr>' + lines.map(function (l, i) {
        return '<tr><td><select class="in sm" data-i="' + i + '" data-k="ingredient_id">' + ingOpts(l.ingredient_id) + '</select></td><td class="num"><input class="in sm" style="width:110px" type="number" step="any" data-i="' + i + '" data-k="qty" value="' + l.qty + '"></td><td class="num"><input class="in sm" style="width:130px" type="number" step="any" data-i="' + i + '" data-k="unit_cost" value="' + (l.unit_cost == null ? "" : l.unit_cost) + '"></td><td class="num">' + N((+l.qty || 0) * (+l.unit_cost || 0)) + '</td><td><button class="btn sm" data-rm="' + i + '">✕</button></td></tr>'; }).join("") + "</table>";
      $("#ptot", o).textContent = "Total " + N(lines.reduce(function (a, l) { return a + (+l.qty || 0) * (+l.unit_cost || 0); }, 0));
      $$("[data-k]", o).forEach(function (e) { e.onchange = function () { var l = lines[+e.getAttribute("data-i")], k = e.getAttribute("data-k"); l[k] = k === "ingredient_id" ? e.value : (e.value === "" ? "" : +e.value); draw(); }; });
      $$("[data-rm]", o).forEach(function (e) { e.onclick = function () { lines.splice(+e.getAttribute("data-rm"), 1); draw(); }; });
    }
    draw(); $("#padd", o).onclick = function () { lines.push({ ingredient_id: "ing-beef", qty: "", unit_cost: "" }); draw(); };
    async function save(order) {
      var ls = lines.filter(function (l) { return +l.qty > 0; }).map(function (l) { return { ingredient_id: l.ingredient_id, qty: +l.qty, unit_cost: l.unit_cost === "" ? null : +l.unit_cost }; });
      if (!ls.length) return U.toast("Add at least one line with a quantity.", "err");
      var np = Object.assign({}, p, { supplier_id: U.val("#ps", o), expected_date: U.val("#pd", o), note: U.val("#pn", o), lines: ls, total: SS.round(ls.reduce(function (a, l) { return a + l.qty * (l.unit_cost || 0); }, 0)) });
      if (order) { np.status = "ordered"; np.ordered_by = S.actor.id; np.ordered_at = U.nowIso(); }
      await W([{ table: "purchase_orders", row: np }, act("purchase", "PO " + np.number + (order ? " ordered" : " saved") + " · " + N(np.total), np.id)]); U.closeModal(); U.toast("Saved.", "ok"); rerender();
    }
    $("#psave", o).onclick = function () { save(false); }; $("#pord", o).onclick = function () { save(true); };
  }
  ACT["po-open"] = function (el) {
    var p = get("purchase_orders", el.getAttribute("data-id")), sup = get("suppliers", p.supplier_id) || {};
    var canEdit = is("manager", "purchaser") && (p.status === "draft" || p.status === "ordered");
    var canRecv = is("manager", "purchaser", "inventory_officer") && p.status === "ordered";
    var canQA = (role() === "qa_manager" || full()) && p.status === "awaiting_qa";
    var body = '<div class="row mb"><span class="chip">' + esc(bname(p.branch_id)) + "</span><b>" + esc(sup.name || "") + "</b>" + chipStatus(p.status) + '<span class="grow"></span><span class="small muted">Expected ' + U.fmtDate(p.expected_date) + "</span></div>" +
      '<table class="t"><tr><th>Ingredient</th><th class="num">Ordered</th><th class="num">Unit cost</th><th class="num">Received</th><th class="num">Passed QA</th><th>QA note</th></tr>' + p.lines.map(function (l, i) {
        var u = U.ing(l.ingredient_id);
        return "<tr><td>" + esc(u.name) + '</td><td class="num">' + SS.qtyFmt(l.qty, u.unit) + '</td><td class="num">' + (l.unit_cost != null ? N(l.unit_cost) : "—") + '</td><td class="num">' + (canRecv ? '<input class="in sm" style="width:100px" type="number" step="any" id="rq' + i + '" value="' + l.qty + '">' : l.received_qty != null ? SS.qtyFmt(l.received_qty) : "") +
          '</td><td class="num">' + (canQA ? '<input class="in sm" style="width:100px" type="number" step="any" id="qq' + i + '" value="' + (l.received_qty != null ? l.received_qty : l.qty) + '">' : l.passed_qty != null ? SS.qtyFmt(l.passed_qty) : "") + "</td><td>" + (canQA ? '<input class="in sm" id="qn' + i + '">' : esc(l.qa_note || "")) + "</td></tr>"; }).join("") + "</table>" +
      (p.note ? '<p class="small muted">' + esc(p.note) + "</p>" : "") +
      (canRecv ? '<div class="banner blue mt">Count what arrived. Goods then wait for QA before they enter stock.</div>' : "") +
      (canQA ? '<div class="card mt"><h3>🚚 Receiving QA check</h3><div class="grid4"><label class="f">Storage<select class="in" id="qs"><option value="chilled">Chilled (≤ 5 °C)</option><option value="frozen">Frozen (≤ −15 °C)</option><option value="ambient">Ambient</option></select></label><label class="f">Temperature (°C)<input class="in" id="qt" type="number" step="0.1"></label>' +
        '<label class="f">Packaging intact<select class="in" id="qp"><option value="1">Yes</option><option value="0">No</option></select></label><label class="f">In date / smell OK<select class="in" id="qd"><option value="1">Yes</option><option value="0">No</option></select></label></div><div class="small muted mt8">Passed quantities enter ' + esc(bname(p.branch_id)) + " stock. Anything not passed is rejected and a non-conformance is raised.</div></div>" : "") +
      (p.qa_by ? '<p class="small mt">QA by <b>' + esc(U.memberName(p.qa_by)) + "</b> " + U.fmtDT(p.qa_at) + (p.qa_note ? " · " + esc(p.qa_note) : "") + "</p>" : "");
    var foot = '<button class="btn" data-act="close-modal">Close</button>' + (canEdit ? '<button class="btn" id="poedit">Edit</button>' : "") + (is("manager", "purchaser") && (p.status === "draft" || p.status === "ordered") ? '<button class="btn" id="pocan">Cancel PO</button>' : "") +
      (canRecv ? '<button class="btn red" id="porecv">Record delivery</button>' : "") + (canQA ? '<button class="btn" id="porej">Reject all</button><button class="btn green" id="popass">Pass QA → stock</button>' : "");
    var o = U.modal("Purchase " + esc(p.number), body, foot, "wide");
    if ($("#poedit", o)) $("#poedit", o).onclick = function () { poEdit(p, false); };
    if ($("#pocan", o)) $("#pocan", o).onclick = async function () { if (!confirm("Cancel this PO?")) return; await W([{ table: "purchase_orders", row: Object.assign({}, p, { status: "cancelled" }) }]); U.closeModal(); rerender(); };
    if ($("#porecv", o)) $("#porecv", o).onclick = async function () {
      var ls = p.lines.map(function (l, i) { return Object.assign({}, l, { received_qty: +U.val("#rq" + i, o) || 0 }); });
      await W([{ table: "purchase_orders", row: Object.assign({}, p, { lines: ls, status: "awaiting_qa", received_by: S.actor.id, received_at: U.nowIso() }) }, act("purchase", "Delivery for " + p.number + " received; waiting for QA", p.id, p.branch_id)]);
      U.closeModal(); U.toast("Delivery recorded. QA Manager decides next.", "ok"); rerender();
    };
    async function decide(rejectAll) {
      var data = { storage: U.val("#qs", o), temp: U.val("#qt", o), packaging: U.val("#qp", o) === "1", in_date: U.val("#qd", o) === "1", smell: U.val("#qd", o) === "1", po: p.number };
      var res = SS.qaResult("receiving", data), now = U.nowIso();
      if (res === "fail" && !rejectAll && !confirm("The receiving check FAILS (temperature/packaging/date). Pass the goods anyway?")) return;
      var ls = p.lines.map(function (l, i) { var rq = l.received_qty != null ? l.received_qty : l.qty; var pq = rejectAll ? 0 : Math.min(rq, Math.max(0, +U.val("#qq" + i, o) || 0)); return Object.assign({}, l, { passed_qty: pq, qa_note: U.val("#qn" + i, o) }); });
      var passedAll = ls.every(function (l) { return l.passed_qty >= (l.received_qty != null ? l.received_qty : l.qty); }), none = ls.every(function (l) { return !l.passed_qty; });
      var status = none ? "rejected" : passedAll ? "passed" : "partial";
      var chk = { id: SS.uuid(), branch_id: p.branch_id, day: U.today(), at: now, kind: "receiving", data: data, result: none ? "fail" : res, ref_id: p.id, note: p.number };
      var ch = [{ table: "qa_checks", row: chk }, { table: "purchase_orders", row: Object.assign({}, p, { lines: ls, status: status, qa_by: S.actor.id, qa_at: now, qa_check_id: chk.id }) }];
      ls.forEach(function (l) { if (l.passed_qty > 0) ch.push({ table: "stock_moves", row: { id: p.id + ":purchase:" + l.ingredient_id, branch_id: p.branch_id, ingredient_id: l.ingredient_id, qty: l.passed_qty, kind: "purchase", day: U.today(), at: now, ref_id: p.id, unit_cost: l.unit_cost, note: p.number } }); });
      if (status !== "passed") ch.push({ table: "qa_ncrs", row: { id: SS.uuid(), branch_id: p.branch_id, check_id: chk.id, kind: "receiving", raised_at: now, description: "Delivery " + p.number + " " + status + ": " + ls.filter(function (l) { return l.passed_qty < (l.received_qty != null ? l.received_qty : l.qty); }).map(function (l) { return U.ing(l.ingredient_id).name + " " + (l.qa_note || ""); }).join("; "), status: "open" } });
      ch.push(act("qa", "QA " + status + " for delivery " + p.number, p.id, p.branch_id));
      await W(ch); U.closeModal(); U.toast(status === "rejected" ? "Delivery rejected; NCR raised." : "Passed goods are now in stock.", status === "rejected" ? "err" : "ok"); rerender();
    }
    if ($("#popass", o)) $("#popass", o).onclick = function () { decide(false); };
    if ($("#porej", o)) $("#porej", o).onclick = function () { if (confirm("Reject the whole delivery?")) decide(true); };
  };

  /* ======================= TRANSFERS ======================= */
  function transfers(main) {
    var b = S.branch, central = all("branches", function (x) { return x.is_central; })[0] || { id: "utako" };
    var list = all("transfers", function (t) { return t.branch_id === b || t.from_branch === b; }).sort(function (x, y) { return x.created_at < y.created_at ? 1 : -1; });
    main.innerHTML = pageH("Transfers — " + esc(bname(b)), esc(central.name || "Utako") + " is the central store. Garki requests → Utako dispatches → Garki receives. Shortfalls are flagged.",
      b !== central.id ? '<button class="btn red" data-act="tr-new">+ Request stock from ' + esc(central.name) + "</button>" : '<button class="btn" data-act="tr-new">+ Send stock to a branch</button>') +
      '<div class="card"><table class="t"><tr><th>No.</th><th>Route</th><th>Lines</th><th>Status</th><th>Flag</th><th>Updated</th><th></th></tr>' + (list.length ? list.map(function (t) {
        return "<tr><td><b>" + esc(t.number) + "</b></td><td>" + esc(bname(t.from_branch)) + " → " + esc(bname(t.branch_id)) + '</td><td class="small">' + esc(t.lines.map(function (l) { return SS.qtyFmt(l.req_qty) + " " + U.ing(l.ingredient_id).name; }).join(", ")) + "</td><td>" + chipStatus(t.status) + "</td><td>" + (t.discrepancy ? '<span class="chip red">shortfall</span>' : "") +
          '</td><td class="small">' + U.fmtDT(t.received_at || t.dispatched_at || t.requested_at) + '</td><td><button class="btn sm" data-act="tr-open" data-id="' + t.id + '">Open</button></td></tr>'; }).join("") : '<tr><td colspan="7" class="muted">No transfers yet.</td></tr>') + "</table></div>";
  }
  ACT["tr-new"] = function () {
    var central = all("branches", function (x) { return x.is_central; })[0], others = U.allBranches().filter(function (x) { return x.id !== central.id; });
    var toB = S.branch === central.id ? others[0].id : S.branch, lines = [{ ingredient_id: "ing-beef", req_qty: "" }];
    var o = U.modal("Transfer request", '<div class="row"><b>' + esc(central.name) + "</b> → <select class=\"in\" id=\"tb\" style=\"width:200px\">" + others.map(function (x) { return '<option value="' + x.id + '"' + (x.id === toB ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + '</select></div><div id="tl" class="mt"></div><button class="btn sm mt8" id="tadd">+ Line</button><label class="f mt">Note<input class="in" id="tn"></label>',
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="tok">Send request</button>', "");
    function draw() {
      $("#tl", o).innerHTML = lines.map(function (l, i) { return '<div class="row mt8"><select class="in" data-i="' + i + '" data-k="ingredient_id">' + ingOpts(l.ingredient_id) + '</select><input class="in" style="width:140px" type="number" step="any" placeholder="Qty" data-i="' + i + '" data-k="req_qty" value="' + l.req_qty + '"><button class="btn sm" data-rm="' + i + '">✕</button></div>'; }).join("");
      $$("[data-k]", o).forEach(function (e) { e.onchange = function () { lines[+e.getAttribute("data-i")][e.getAttribute("data-k")] = e.getAttribute("data-k") === "req_qty" ? +e.value : e.value; }; });
      $$("[data-rm]", o).forEach(function (e) { e.onclick = function () { lines.splice(+e.getAttribute("data-rm"), 1); draw(); }; });
    }
    draw(); $("#tadd", o).onclick = function () { lines.push({ ingredient_id: "ing-beef", req_qty: "" }); draw(); };
    $("#tok", o).onclick = async function () {
      var ls = lines.filter(function (l) { return +l.req_qty > 0; }); if (!ls.length) return U.toast("Add a quantity.", "err");
      var t = { id: SS.uuid(), branch_id: U.val("#tb", o), from_branch: central.id, number: U.nextNumber("TR"), status: "requested", lines: ls, note: U.val("#tn", o), requested_by: S.actor.id, requested_at: U.nowIso() };
      await W([{ table: "transfers", row: t }, act("transfer", "Transfer " + t.number + " requested", t.id, t.branch_id)]); U.closeModal(); U.toast("Request sent to " + central.name + ".", "ok"); rerender();
    };
  };
  ACT["tr-open"] = function (el) {
    var t = get("transfers", el.getAttribute("data-id"));
    var canDisp = t.status === "requested" && U.worksAt(S.actor, t.from_branch) && is("manager", "inventory_officer");
    var canRecv = t.status === "dispatched" && U.worksAt(S.actor, t.branch_id) && is("manager", "inventory_officer");
    var oh = SS.onHand(all("stock_moves"), t.from_branch);
    var o = U.modal("Transfer " + esc(t.number), '<div class="row mb"><b>' + esc(bname(t.from_branch)) + " → " + esc(bname(t.branch_id)) + "</b>" + chipStatus(t.status) + (t.discrepancy ? '<span class="chip red">shortfall</span>' : "") + "</div>" +
      '<table class="t"><tr><th>Ingredient</th><th class="num">Requested</th>' + (canDisp ? '<th class="num">' + esc(bname(t.from_branch)) + " on hand</th>" : "") + '<th class="num">Sent</th><th class="num">Received</th></tr>' + t.lines.map(function (l, i) {
        var u = U.ing(l.ingredient_id);
        return "<tr><td>" + esc(u.name) + '</td><td class="num">' + SS.qtyFmt(l.req_qty, u.unit) + "</td>" + (canDisp ? '<td class="num">' + SS.qtyFmt(oh[l.ingredient_id] || 0) + "</td>" : "") + '<td class="num">' + (canDisp ? '<input class="in sm" style="width:100px" type="number" step="any" id="ts' + i + '" value="' + l.req_qty + '">' : l.sent_qty != null ? SS.qtyFmt(l.sent_qty) : "") +
          '</td><td class="num">' + (canRecv ? '<input class="in sm" style="width:100px" type="number" step="any" id="tr' + i + '" value="' + l.sent_qty + '">' : l.recv_qty != null ? '<span class="' + (l.recv_qty < l.sent_qty ? "down" : "") + '">' + SS.qtyFmt(l.recv_qty) + "</span>" : "") + "</td></tr>"; }).join("") + "</table>" +
      '<p class="small muted">Requested by ' + esc(U.memberName(t.requested_by)) + " " + U.fmtDT(t.requested_at) + (t.dispatched_by ? " · sent by " + esc(U.memberName(t.dispatched_by)) + " " + U.fmtDT(t.dispatched_at) : "") + (t.received_by ? " · received by " + esc(U.memberName(t.received_by)) + " " + U.fmtDT(t.received_at) : "") + "</p>",
      '<button class="btn" data-act="close-modal">Close</button>' + (canDisp ? '<button class="btn" id="tcan">Cancel</button><button class="btn red" id="tdis">Dispatch</button>' : "") + (canRecv ? '<button class="btn green" id="trec">Confirm received</button>' : ""), "wide");
    if (canDisp) {
      $("#tcan", o).onclick = async function () { await W([{ table: "transfers", row: Object.assign({}, t, { status: "cancelled" }) }]); U.closeModal(); rerender(); };
      $("#tdis", o).onclick = async function () {
        var now = U.nowIso(), ls = t.lines.map(function (l, i) { return Object.assign({}, l, { sent_qty: Math.max(0, +U.val("#ts" + i, o) || 0) }); });
        var ch = [{ table: "transfers", row: Object.assign({}, t, { lines: ls, status: "dispatched", dispatched_by: S.actor.id, dispatched_at: now, discrepancy: ls.some(function (l) { return l.sent_qty < l.req_qty; }) }) }];
        ls.forEach(function (l) { if (l.sent_qty > 0) ch.push({ table: "stock_moves", row: { id: t.id + ":out:" + l.ingredient_id, branch_id: t.from_branch, ingredient_id: l.ingredient_id, qty: -l.sent_qty, kind: "transfer_out", day: U.today(), at: now, ref_id: t.id, note: t.number } }); });
        ch.push(act("transfer", "Transfer " + t.number + " dispatched", t.id, t.from_branch));
        await W(ch); U.closeModal(); U.toast("Dispatched. Stock left " + bname(t.from_branch) + ".", "ok"); rerender();
      };
    }
    if (canRecv) $("#trec", o).onclick = async function () {
      var now = U.nowIso(), ls = t.lines.map(function (l, i) { return Object.assign({}, l, { recv_qty: Math.max(0, +U.val("#tr" + i, o) || 0) }); });
      var short = ls.some(function (l) { return l.recv_qty < (l.sent_qty || 0) || (l.sent_qty || 0) < l.req_qty; });
      var ch = [{ table: "transfers", row: Object.assign({}, t, { lines: ls, status: "received", received_by: S.actor.id, received_at: now, discrepancy: short }) }];
      ls.forEach(function (l) { if (l.recv_qty > 0) ch.push({ table: "stock_moves", row: { id: t.id + ":in:" + l.ingredient_id, branch_id: t.branch_id, ingredient_id: l.ingredient_id, qty: l.recv_qty, kind: "transfer_in", day: U.today(), at: now, ref_id: t.id, note: t.number } }); });
      ch.push(act(short ? "alert" : "transfer", "Transfer " + t.number + " received" + (short ? " WITH SHORTFALL" : ""), t.id, t.branch_id));
      await W(ch); U.closeModal(); U.toast(short ? "Received — shortfall flagged to managers." : "Received into stock.", short ? "err" : "ok"); rerender();
    };
  };

  /* ======================= CUSTOMERS & MEMBERSHIP CARDS ======================= */
  var TIERS = { classic: "Classic", gold: "Gold", platinum: "Platinum" };
  function customers(main) {
    var tab = vs("cuTab", "cards"), canCard = is("manager", "customer_rep"), q = (vs("cuQ", "") || "").toLowerCase();
    var head = pageH("Customers & membership", "Cards work at both branches. Top up here; customers pay with their card balance at the POS.",
      (canCard ? '<button class="btn yellow" data-act="card-new">💳 Issue card</button>' : "") + '<button class="btn" data-act="cust-edit">+ Customer</button>' + (is("manager", "customer_rep", "supervisor") ? '<button class="btn" data-act="comp-new">+ Complaint</button>' : "")) +
      tabsHtml("cuTab", [["cards", "Membership cards"], ["customers", "Customers"], ["complaints", "Complaints"]]);
    var tx = all("card_txns");
    if (tab === "cards") {
      var cards = all("cards").sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
      main.innerHTML = head + '<div class="tier-row">' + ["classic", "gold", "platinum"].map(function (t) {
        var n = cards.filter(function (c) { return c.tier === t; }).length, bal = cards.filter(function (c) { return c.tier === t; }).reduce(function (a, c) { return a + SS.cardBalance(tx, c.id); }, 0);
        return '<div class="tier"><img src="img/card-' + t + '.jpg" alt="' + TIERS[t] + ' card"><div><b>' + TIERS[t] + "</b><div class=\"small muted\">" + n + " cards · balances " + N(bal) + "</div></div></div>"; }).join("") + "</div>" +
        '<div class="card mt"><table class="t"><tr><th>Card</th><th>Tier</th><th>Customer</th><th class="num">Balance</th><th>Status</th><th>Issued</th><th></th></tr>' + (cards.length ? cards.map(function (c) {
          var cu = get("customers", c.customer_id) || {};
          return "<tr><td><b>" + esc(c.number) + '</b></td><td><span class="chip ' + ({ gold: "yellow", platinum: "black" }[c.tier] || "red") + '">' + TIERS[c.tier] + "</span></td><td>" + esc(cu.full_name || "") + ' <span class="small muted">' + esc(cu.phone || "") + '</span></td><td class="num"><b>' + N(SS.cardBalance(tx, c.id)) + "</b></td><td>" + chipStatus(c.status) + '</td><td class="small">' + esc(bname(c.issued_branch)) + " " + U.fmtDT(c.issued_at) + '</td><td class="nowrap">' +
            (canCard && c.status === "active" ? '<button class="btn sm yellow" data-act="card-topup" data-id="' + c.id + '">Top up</button> ' : "") + '<button class="btn sm" data-act="card-open" data-id="' + c.id + '">History</button></td></tr>'; }).join("") : '<tr><td colspan="7" class="muted">No cards yet. Issue the first one.</td></tr>') + "</table></div>";
    } else if (tab === "customers") {
      var cs = all("customers").filter(function (c) { return !q || (c.full_name + " " + c.phone + " " + c.email).toLowerCase().indexOf(q) >= 0; });
      var sales = all("sales");
      main.innerHTML = head + '<input class="in mb" style="max-width:420px" placeholder="Search customers" value="' + esc(vs("cuQ", "")) + '" data-input="cu-q"><div class="card"><table class="t"><tr><th>Name</th><th>Phone</th><th>Email</th><th>From</th><th class="num">Orders</th><th>Cards</th><th></th></tr>' + (cs.length ? cs.map(function (c) {
        var n = sales.filter(function (s) { return s.customer_id === c.id; }).length, ks = all("cards", function (k) { return k.customer_id === c.id; });
        return "<tr><td><b>" + esc(c.full_name) + "</b>" + (c.source === "legacy" ? ' <span class="chip">old app</span>' : "") + "</td><td>" + esc(c.phone) + '</td><td class="small">' + esc(c.email) + "</td><td>" + esc(bname(c.created_branch)) + '</td><td class="num">' + n + "</td><td>" + ks.map(function (k) { return '<span class="chip yellow">' + esc(k.number) + "</span>"; }).join(" ") +
          '</td><td><button class="btn sm" data-act="cust-edit" data-id="' + c.id + '">Edit</button></td></tr>'; }).join("") : '<tr><td colspan="7" class="muted">No customers.</td></tr>') + "</table></div>";
    } else {
      var list = all("complaints", function (c) { return U.worksAt(S.actor, c.branch_id); }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
      main.innerHTML = head + '<div class="card"><table class="t"><tr><th>When</th><th>Branch</th><th>Customer</th><th>Complaint</th><th>Status</th><th>Resolution</th><th></th></tr>' + (list.length ? list.map(function (c) {
        var cu = get("customers", c.customer_id) || {};
        return '<tr><td class="small">' + U.fmtDT(c.at) + "</td><td>" + esc(bname(c.branch_id)) + "</td><td>" + esc(cu.full_name || "") + "</td><td>" + esc(c.text) + "</td><td>" + chipStatus(c.status) + '</td><td class="small">' + esc(c.resolution) + "</td><td>" + (c.status === "open" && is("manager", "customer_rep", "supervisor") ? '<button class="btn sm" data-act="comp-resolve" data-id="' + c.id + '">Resolve</button>' : "") + "</td></tr>"; }).join("") : '<tr><td colspan="7" class="muted">No complaints logged.</td></tr>') + "</table></div>";
    }
  }
  INPUT["cu-q"] = function (el) { S.viewState.cuQ = el.value; clearTimeout(INPUT._t); INPUT._t = setTimeout(function () { rerender(); var i = $("[data-input=cu-q]"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); };
  function custOpts(sel) { return '<option value="">— choose —</option>' + all("customers").sort(function (a, b) { return (a.full_name || "").localeCompare(b.full_name || ""); }).map(function (c) { return '<option value="' + c.id + '"' + (c.id === sel ? " selected" : "") + ">" + esc(c.full_name) + " " + esc(c.phone || "") + "</option>"; }).join(""); }
  ACT["cust-edit"] = function (el) {
    var id = el.getAttribute("data-id"), c = id ? get("customers", id) : { id: SS.uuid(), full_name: "", phone: "", email: "", address: "", created_branch: S.branch, source: "app" };
    var o = U.modal(id ? "Edit customer" : "New customer", '<div class="grid2"><label class="f">Full name<input class="in" id="cn" value="' + esc(c.full_name) + '"></label><label class="f">Phone<input class="in" id="cp" inputmode="tel" value="' + esc(c.phone) + '"></label><label class="f">Email<input class="in" id="ce" value="' + esc(c.email) + '"></label><label class="f">Address<input class="in" id="ca" value="' + esc(c.address) + '"></label></div>' +
      '<label class="row small mt"><input type="checkbox" id="cm"' + (c.marketing_consent ? " checked" : "") + "> Agrees to receive offers</label>", '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="cok">Save</button>', "");
    $("#cok", o).onclick = async function () { var n = U.val("#cn", o).trim(); if (!n) return U.toast("Name?", "err"); await W([{ table: "customers", row: Object.assign({}, c, { full_name: n, phone: U.val("#cp", o).trim(), email: U.val("#ce", o).trim(), address: U.val("#ca", o), marketing_consent: $("#cm", o).checked }) }]); U.closeModal(); U.toast("Saved.", "ok"); rerender(); };
  };
  function nextCardNo() { var n = all("cards").length + 1, d = st().getMeta("device").short; return "SS" + d + String(Date.now()).slice(-5) + String(n).padStart(2, "0"); }
  ACT["card-new"] = function () {
    var o = U.modal("Issue membership card", '<div class="tier-pick">' + ["classic", "gold", "platinum"].map(function (t, i) { return '<label class="tp"><input type="radio" name="tier" value="' + t + '"' + (i === 0 ? " checked" : "") + '><img src="img/card-' + t + '.jpg" alt=""><b>' + TIERS[t] + "</b></label>"; }).join("") + "</div>" +
      '<div class="grid2 mt"><label class="f">Customer<select class="in" id="kc">' + custOpts() + '</select></label><label class="f">Card number<input class="in" id="kn" value="' + nextCardNo() + '"></label><label class="f">Opening top-up (₦)<input class="in" id="ka" type="number" min="0" value="0"></label><label class="f">Paid by<select class="in" id="km"><option value="cash">Cash</option><option value="transfer">Transfer</option><option value="card">POS card</option></select></label></div>' +
      '<p class="small muted">No customer yet? Add them first under Customers (or from the POS).</p>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn yellow" id="kok">Issue card</button>', "");
    $("#kok", o).onclick = async function () {
      var cu = U.val("#kc", o), no = U.val("#kn", o).trim(); if (!cu) return U.toast("Choose the customer.", "err"); if (!no) return U.toast("Card number?", "err");
      if (all("cards", function (k) { return k.number === no; }).length) return U.toast("That card number already exists.", "err");
      var k = { id: SS.uuid(), number: no, customer_id: cu, tier: ($("input[name=tier]:checked", o) || {}).value || "classic", status: "active", issued_branch: S.branch, issued_by: S.actor.id, issued_at: U.nowIso() };
      var ch = [{ table: "cards", row: k }], a = U.num("#ka", o) || 0;
      if (a > 0) ch.push(topupRow(k.id, a, U.val("#km", o), "Opening top-up"));
      ch.push(act("card", "Card " + no + " (" + k.tier + ") issued" + (a ? " with " + N(a) : ""), k.id));
      await W(ch); U.closeModal(); U.toast("Card issued.", "ok"); rerender();
    };
  };
  function topupRow(cardId, amount, method, note) {
    var sh = all("shifts", function (s) { return s.branch_id === S.branch && s.status === "open" && s.till === st().getMeta("device").short; })[0];
    return { table: "card_txns", row: { id: SS.uuid(), card_id: cardId, branch_id: S.branch, kind: "topup", amount: SS.round(amount), method: method, shift_id: sh ? sh.id : null, at: U.nowIso(), day: U.today(), note: note || "" } };
  }
  ACT["card-topup"] = function (el) {
    var k = get("cards", el.getAttribute("data-id")), cu = get("customers", k.customer_id) || {};
    var o = U.modal("Top up " + esc(k.number), '<div class="row mb"><img src="img/card-' + k.tier + '.jpg" style="width:150px;border-radius:10px"><div><b>' + esc(cu.full_name || "") + '</b><div class="muted">Balance ' + N(SS.cardBalance(all("card_txns"), k.id)) + "</div></div></div>" +
      '<div class="grid2"><label class="f">Amount (₦)<input class="in" id="ta" type="number" min="0" inputmode="numeric" style="font-size:22px;font-weight:800"></label><label class="f">Paid by<select class="in" id="tm"><option value="cash">Cash</option><option value="transfer">Transfer</option><option value="card">POS card</option></select></label></div><p class="small muted">Cash top-ups count in this till\'s expected cash.</p>',
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn yellow" id="tok">Top up</button>', "narrow");
    $("#tok", o).onclick = async function () { var a = U.num("#ta", o); if (!a || a <= 0) return U.toast("Amount?", "err"); await W([topupRow(k.id, a, U.val("#tm", o)), act("card", "Card " + k.number + " topped up " + N(a), k.id)]); U.closeModal(); U.toast("Topped up.", "ok"); rerender(); };
  };
  ACT["card-open"] = function (el) {
    var k = get("cards", el.getAttribute("data-id")), tx = all("card_txns", function (t) { return t.card_id === k.id; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    var o = U.modal("Card " + esc(k.number), '<div class="row mb"><img src="img/card-' + k.tier + '.jpg" style="width:180px;border-radius:12px"><div class="grow"><div class="muted">Balance</div><div class="bigtotal">' + N(SS.cardBalance(all("card_txns"), k.id)) + "</div>" + chipStatus(k.status) + "</div></div>" +
      '<table class="t"><tr><th>When</th><th>Branch</th><th>Kind</th><th>Ref</th><th class="num">Amount</th></tr>' + tx.map(function (t) { return '<tr><td class="small">' + U.fmtDT(t.at) + "</td><td>" + esc(bname(t.branch_id)) + "</td><td>" + esc(t.kind) + (t.offline ? ' <span class="chip amber">offline</span>' : "") + '</td><td class="small">' + esc(t.note || "") + '</td><td class="num ' + (t.amount < 0 ? "down" : "up") + '">' + N(t.amount) + "</td></tr>"; }).join("") + "</table>",
      '<button class="btn" data-act="close-modal">Close</button>' + (is("manager", "customer_rep") ? '<button class="btn" id="kblk">' + (k.status === "active" ? "Block card" : "Re-activate") + "</button>" : ""), "");
    if ($("#kblk", o)) $("#kblk", o).onclick = async function () { await W([{ table: "cards", row: Object.assign({}, k, { status: k.status === "active" ? "blocked" : "active" }) }]); U.closeModal(); rerender(); };
  };
  ACT["comp-new"] = function () {
    var o = U.modal("Log complaint — " + esc(bname(S.branch)), '<label class="f">Customer (optional)<select class="in" id="pc">' + custOpts() + '</select></label><label class="f mt">Channel<select class="in" id="ph"><option>in person</option><option>phone</option><option>WhatsApp</option><option>social media</option></select></label><label class="f mt">Complaint<textarea class="in" id="pt" rows="3"></textarea></label>',
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="pok">Save</button>', "");
    $("#pok", o).onclick = async function () { var t = U.val("#pt", o).trim(); if (!t) return U.toast("Describe the complaint.", "err"); var c = { id: SS.uuid(), branch_id: S.branch, customer_id: U.val("#pc", o) || null, channel: U.val("#ph", o), text: t, at: U.nowIso(), status: "open" }; await W([{ table: "complaints", row: c }, act("complaint", "Complaint logged: " + t.slice(0, 80), c.id)]); U.closeModal(); rerender(); };
  };
  ACT["comp-resolve"] = function (el) {
    var c = get("complaints", el.getAttribute("data-id"));
    var o = U.modal("Resolve complaint", "<p>" + esc(c.text) + '</p><label class="f">What was done<textarea class="in" id="pr" rows="3"></textarea></label>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn green" id="pok">Resolve</button>', "narrow");
    $("#pok", o).onclick = async function () { var r = U.val("#pr", o).trim(); if (!r) return U.toast("Describe the resolution.", "err"); await W([{ table: "complaints", row: Object.assign({}, c, { status: "resolved", resolution: r, resolved_by: S.actor.id, resolved_at: U.nowIso() }) }]); U.closeModal(); rerender(); };
  };

  /* ======================= FINANCE ======================= */
  function finance(main) {
    var t = U.today(), from = vs("finFrom", t.slice(0, 8) + "01"), to = vs("finTo", t), br = vs("finB", full() ? "" : S.branch);
    if (!full()) br = S.branch;
    var c = costs(), rl = all("recipe_lines");
    var sum = SS.summary({ sales: all("sales"), expenses: all("expenses"), recipeLines: rl, costs: c, branch: br || null, from: from, to: to });
    var days = Object.keys(sum.byDay).sort();
    var shifts = all("shifts", function (s) { return s.status === "closed" && (!br || s.branch_id === br) && s.closed_at && SS.lagosDay(s.closed_at) >= from && SS.lagosDay(s.closed_at) <= to; }).sort(function (a, b) { return a.closed_at < b.closed_at ? 1 : -1; });
    var exps = all("expenses", function (e) { return (!br || e.branch_id === br) && e.day >= from && e.day <= to; });
    var topups = all("card_txns", function (x) { return x.kind === "topup" && (!br || x.branch_id === br) && x.day >= from && x.day <= to; }).reduce(function (a, x) { return a + +x.amount; }, 0);
    main.innerHTML = pageH("Finance", "Revenue, costs and cash. Prices are the menu board; COGS uses draft recipes × latest purchase cost.",
      '<div class="row">' + (full() ? '<select class="in" style="width:180px" data-change="fin-b">' + branchOpts(br, true) + "</select>" : '<span class="branch-chip">' + esc(bname(br)) + "</span>") +
      '<input class="in" type="date" style="width:160px" value="' + from + '" data-change="fin-from"><span>to</span><input class="in" type="date" style="width:160px" value="' + to + '" data-change="fin-to"><button class="btn" data-act="fin-csv">⬇ Sales CSV</button><button class="btn" data-act="fin-csv-day">⬇ Daily CSV</button></div>') +
      (sum.legacy ? '<div class="banner blue">Includes ' + sum.legacy + " sales imported from the old app (recorded prices, no stock or COGS).</div>" : "") +
      (sum.cogsMissing ? '<div class="banner amber">Some ingredients have no cost yet, so COGS is understated. Costs come from QA-passed purchases (or set them in Menu → Ingredients).</div>' : "") +
      '<div class="grid4">' + kpi("Revenue", N(sum.revenue), sum.count + " orders · avg " + N(sum.count ? sum.revenue / sum.count : 0), "var(--red)") + kpi("COGS", N(sum.cogs), "from recipes", "#EA580C") + kpi("Gross profit", N(sum.gross), sum.revenue ? Math.round(100 * sum.gross / sum.revenue) + "% margin" : "", "var(--green)") +
      kpi("Net after expenses", N(sum.net), "expenses " + N(sum.expenses), sum.net >= 0 ? "#0EA5E9" : "var(--red)") + "</div>" +
      '<div class="grid4 mt">' + kpi("Cash", N(sum.byMethod.cash), "", "#16A34A") + kpi("Transfer", N(sum.byMethod.transfer), "", "#2563EB") + kpi("POS card", N(sum.byMethod.card), "", "#7C3AED") + kpi("Membership card", N(sum.byMethod.member || 0), "card top-ups in period " + N(topups), "var(--yellow)") + "</div>" +
      '<div class="card mt"><h3>📈 Revenue by day</h3>' + (days.length ? bars(days.map(function (d) { return { label: d, short: d.slice(8), v: sum.byDay[d].revenue }; })) : '<p class="muted">No sales in this period.</p>') + "</div>" +
      '<div class="grid2 mt"><div class="card"><h3>📅 Daily</h3><table class="t"><tr><th>Day</th><th class="num">Orders</th><th class="num">Revenue</th><th class="num">COGS</th><th class="num">Expenses</th></tr>' + days.slice().reverse().map(function (d) { var x = sum.byDay[d]; return "<tr><td>" + U.fmtDate(d) + '</td><td class="num">' + x.count + '</td><td class="num">' + N(x.revenue) + '</td><td class="num">' + N(x.cogs) + '</td><td class="num">' + N(x.expenses || 0) + "</td></tr>"; }).join("") + "</table></div>" +
      '<div class="card"><h3>💰 Cash per shift</h3>' + (shifts.length ? '<table class="t"><tr><th>Closed</th><th>Branch · till</th><th>By</th><th class="num">Expected</th><th class="num">Counted</th><th class="num">Variance</th><th></th></tr>' + shifts.map(function (s) {
        return '<tr><td class="small">' + U.fmtDT(s.closed_at) + "</td><td>" + esc(bname(s.branch_id)) + " · " + esc(s.till) + "</td><td>" + esc(U.memberName(s.closed_by)) + '</td><td class="num">' + N(s.expected_cash) + '</td><td class="num">' + N(s.counted_cash) + '</td><td class="num ' + (+s.variance < 0 ? "down" : +s.variance > 0 ? "up" : "") + '">' + N(s.variance) + '</td><td><button class="btn sm" data-act="fin-shift" data-id="' + s.id + '">Print</button></td></tr>'; }).join("") + "</table>" : '<p class="muted">No closed shifts in this period.</p>') + "</div></div>" +
      '<div class="card mt"><h3>💸 Expenses' + (is("manager") ? '<button class="btn sm red" style="margin-left:auto" data-act="exp-add">+ Expense</button>' : "") + "</h3>" + expTable(exps) + "</div>";
  }
  CHANGE["fin-b"] = function (el) { S.viewState.finB = el.value; rerender(); };
  CHANGE["fin-from"] = function (el) { S.viewState.finFrom = el.value; rerender(); };
  CHANGE["fin-to"] = function (el) { S.viewState.finTo = el.value; rerender(); };
  ACT["fin-shift"] = function (el) { U.printHtml(U.shiftReportHtml(get("shifts", el.getAttribute("data-id"))), st().getMeta("paperWidth") || 80); };
  function finSales() { var from = vs("finFrom"), to = vs("finTo"), br = full() ? vs("finB", "") : S.branch; return all("sales", function (s) { return (!br || s.branch_id === br) && s.day >= from && s.day <= to; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; }); }
  ACT["fin-csv"] = function () {
    var rows = [["Branch", "Day", "Time", "Receipt", "Status", "Source", "Item", "Variant", "Qty", "Price", "Line total", "Sale total", "Discount", "Payments", "Staff", "Customer"]];
    finSales().forEach(function (s) { (s.lines || []).forEach(function (l) { rows.push([bname(s.branch_id), s.day, U.fmtTime(s.at), s.number, s.status, s.source || "pos", l.name, l.variant, l.qty, l.price, l.price * l.qty, s.total, s.discount, (s.payments || []).map(function (p) { return p.method + " " + p.amount; }).join(" + "), U.memberName(s.staff_id) || s.note || "", (get("customers", s.customer_id) || {}).full_name || ""]); }); });
    download("street-suya-sales-" + vs("finFrom") + "-to-" + vs("finTo") + ".csv", SS.csv(rows));
  };
  ACT["fin-csv-day"] = function () {
    var br = full() ? vs("finB", "") : S.branch, rows = [["Branch", "Day", "Orders", "Revenue", "Cash", "Transfer", "POS card", "Member card", "COGS", "Expenses"]];
    (br ? [br] : U.allBranches().map(function (b) { return b.id; })).forEach(function (b) {
      var x = SS.summary({ sales: all("sales"), expenses: all("expenses"), recipeLines: all("recipe_lines"), costs: costs(), branch: b, from: vs("finFrom"), to: vs("finTo") });
      Object.keys(x.byDay).sort().forEach(function (d) { var y = SS.summary({ sales: all("sales"), expenses: all("expenses"), recipeLines: all("recipe_lines"), costs: costs(), branch: b, from: d, to: d });
        rows.push([bname(b), d, y.count, y.revenue, y.byMethod.cash, y.byMethod.transfer, y.byMethod.card, y.byMethod.member || 0, y.cogs, y.expenses]); });
    });
    download("street-suya-daily-" + vs("finFrom") + "-to-" + vs("finTo") + ".csv", SS.csv(rows));
  };

  /* ======================= CEO DASHBOARD ======================= */
  var BCOL = { utako: "#E11D2E", garki: "#F59E0B" };
  function ceo(main) {
    var t = U.today(), m0 = t.slice(0, 8) + "01", d30 = SS.addDays(t, -29), bs = U.allBranches(), c = costs(), rl = all("recipe_lines");
    var sales = all("sales"), exps = all("expenses"), moves = all("stock_moves");
    var cols = bs.map(function (b) {
      var td = SS.summary({ sales: sales, expenses: exps, branch: b.id, from: t, to: t });
      var mo = SS.summary({ sales: sales, expenses: exps, recipeLines: rl, costs: c, branch: b.id, from: m0, to: t });
      var low = SS.lowStock(moves, b.id, all("ingredients"), all("reorder_levels"));
      var req = SS.DAILY_REQUIRED, done = {}; all("qa_checks", function (q) { return q.branch_id === b.id && q.day === t; }).forEach(function (q) { done[q.kind] = done[q.kind] === "fail" ? "fail" : q.result; });
      var qaDone = req.filter(function (k) { return done[k]; }).length, qaFail = req.filter(function (k) { return done[k] === "fail"; }).length;
      var shiftsOpen = openShifts(b.id).length, ncr = all("qa_ncrs", function (n) { return n.branch_id === b.id && n.status === "open"; }).length;
      var sv = SS.stockValue(moves, b.id, c);
      return { b: b, td: td, mo: mo, low: low, qaDone: qaDone, qaFail: qaFail, shiftsOpen: shiftsOpen, ncr: ncr, sv: sv, col: BCOL[b.id] || "#7C3AED" };
    });
    var both = SS.summary({ sales: sales, expenses: exps, recipeLines: rl, costs: c, from: d30, to: t });
    var hours = []; for (var h = 8; h <= 23; h++) hours.push(h);
    var hourly = cols.map(function (x) { return SS.summary({ sales: sales, branch: x.b.id, from: t, to: t }).byHour; });
    var days = []; for (var i = 13; i >= 0; i--) days.push(SS.addDays(t, -i));
    var daily = cols.map(function (x) { var s = SS.summary({ sales: sales, branch: x.b.id, from: days[0], to: t }); return days.map(function (d) { return (s.byDay[d] || {}).revenue || 0; }); });
    var alerts = [];
    unpriced().forEach(function (m) { alerts.push(["red", "💲", SS.itemLabel(m) + " has no price (not sellable)"]); });
    cols.forEach(function (x) {
      if (x.low.length) alerts.push(["amber", "📉", x.b.name + ": " + x.low.length + " ingredient(s) low/out"]);
      if (x.ncr) alerts.push(["red", "⚠️", x.b.name + ": " + x.ncr + " open QA non-conformance(s)"]);
      if (x.qaDone < SS.DAILY_REQUIRED.length) alerts.push(["amber", "✅", x.b.name + ": " + (SS.DAILY_REQUIRED.length - x.qaDone) + " daily QA check(s) not done yet"]);
    });
    all("sales", function (s) { return s.status === "void_requested"; }).forEach(function (s) { alerts.push(["amber", "🧾", "Void requested " + s.number + " (" + N(s.total) + ") at " + bname(s.branch_id)]); });
    all("transfers", function (x) { return x.discrepancy && x.status === "received" && x.received_at > SS.addDays(t, -7); }).forEach(function (x) { alerts.push(["red", "🔁", "Transfer " + x.number + " arrived short"]); });
    all("shifts", function (s) { return s.status === "closed" && Math.abs(+s.variance) >= 1000 && s.closed_at > SS.addDays(t, -7); }).forEach(function (s) { alerts.push(["red", "💰", "Cash " + (s.variance < 0 ? "short " : "over ") + N(Math.abs(s.variance)) + " on till " + s.till + " (" + bname(s.branch_id) + ")"]); });
    all("activity", function (a) { return a.kind === "alert" && a.at > SS.addDays(t, -7); }).forEach(function (a) { alerts.push(["red", "🔔", a.text]); });
    var st0 = st().status();
    main.innerHTML = pageH("CEO dashboard", "Both branches side by side · today " + U.fmtDate(t) + " · " + (st0.online ? "live (synced " + (st0.lastSync ? U.fmtTime(st0.lastSync) : "—") + ")" : "offline: showing what this device last synced"),
      '<button class="btn" data-act="go" data-v="finance">Finance →</button>') +
      '<div class="grid2">' + cols.map(function (x) {
        return '<div class="card branch-col" style="border-top:6px solid ' + x.col + '"><h3>📍 ' + esc(x.b.name) + (x.b.is_central ? ' <span class="chip black">central store</span>' : "") + '<span class="chip ' + (x.shiftsOpen ? "green" : "") + '">' + (x.shiftsOpen ? x.shiftsOpen + " till(s) open" : "closed") + "</span></h3>" +
          '<div class="grid3">' + kpi("Today", N(x.td.revenue), x.td.count + " orders", x.col) + kpi("This month", N(x.mo.revenue), x.mo.count + " orders", x.col) + kpi("Gross profit (month)", N(x.mo.gross), "COGS " + N(x.mo.cogs) + (x.mo.legacy ? " · " + x.mo.legacy + " imported sales have no cost data" : ""), "var(--green)") +
          kpi("Avg ticket today", N(x.td.count ? x.td.revenue / x.td.count : 0), "", "#0EA5E9") + kpi("Stock value", N(x.sv), x.low.length + " low", "#7C3AED") + kpi("QA today", x.qaDone + "/" + SS.DAILY_REQUIRED.length, x.qaFail ? '<span class="down">' + x.qaFail + " failed</span>" : "checks done", x.qaFail ? "var(--red)" : "var(--green)") + "</div>" +
          '<div class="small muted mt8">Today: cash ' + N(x.td.byMethod.cash) + " · transfer " + N(x.td.byMethod.transfer) + " · POS " + N(x.td.byMethod.card) + " · member " + N(x.td.byMethod.member || 0) + "</div></div>"; }).join("") + "</div>" +
      '<div class="grid2 mt"><div class="card"><h3>📊 Last 14 days</h3><div class="bars" style="height:170px">' + days.map(function (d, i) {
        var mx = Math.max.apply(null, daily[0].concat(daily[1] || [], [1]));
        return '<div class="b"><div class="duo">' + daily.map(function (arr, k) { return '<i title="' + esc(cols[k].b.name + " " + d + ": " + N(arr[i])) + '" style="height:' + Math.max(1, 100 * arr[i] / mx) + "%;background:" + cols[k].col + ';border-radius:4px 4px 0 0"></i>'; }).join("") + "</div></div>"; }).join("") +
        '</div><div class="bars-x">' + days.map(function (d) { return "<span>" + d.slice(8) + "</span>"; }).join("") + '</div><div class="legend">' + cols.map(function (x) { return '<span><i style="background:' + x.col + '"></i>' + esc(x.b.name) + "</span>"; }).join("") + "</div></div>" +
      '<div class="card"><h3>⏰ Today by hour</h3><div class="bars" style="height:170px">' + hours.map(function (h) {
        var mx = Math.max.apply(null, hourly.map(function (o) { return Math.max.apply(null, Object.keys(o).map(function (k) { return o[k]; }).concat([1])); }));
        return '<div class="b"><div class="duo">' + hourly.map(function (o, k) { return '<i title="' + esc(cols[k].b.name + " " + h + ":00 " + N(o[h] || 0)) + '" style="height:' + Math.max(1, 100 * (o[h] || 0) / mx) + "%;background:" + cols[k].col + ';border-radius:4px 4px 0 0"></i>'; }).join("") + "</div></div>"; }).join("") +
        '</div><div class="bars-x">' + hours.map(function (h) { return "<span>" + h + "</span>"; }).join("") + '</div><div class="legend">' + cols.map(function (x) { return '<span><i style="background:' + x.col + '"></i>' + esc(x.b.name) + "</span>"; }).join("") + "</div></div></div>" +
      '<div class="grid2 mt"><div class="card"><h3>🏆 Top items — last 30 days</h3><table class="t"><tr><th>#</th><th>Item</th><th class="num">Qty</th><th class="num">Revenue</th></tr>' + both.topItems.slice(0, 10).map(function (it, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.name) + '</td><td class="num">' + it.qty + '</td><td class="num"><b>' + N(it.revenue) + "</b></td></tr>"; }).join("") + (both.topItems.length ? "" : '<tr><td colspan="4" class="muted">No sales yet.</td></tr>') + "</table></div>" +
      '<div class="card"><h3>🔔 Alerts <span class="chip ' + (alerts.length ? "red" : "green") + '" style="margin-left:auto">' + alerts.length + "</span></h3>" + (alerts.length ? '<ul class="list-plain">' + alerts.slice(0, 14).map(function (a) { return '<li><span style="font-size:18px">' + a[1] + '</span><span class="grow">' + esc(a[2]) + '</span><span class="chip ' + a[0] + '">' + (a[0] === "red" ? "act" : "watch") + "</span></li>"; }).join("") + "</ul>" : '<p class="muted">All clear.</p>') + "</div></div>";
  }

  /* ======================= QA ======================= */
  var QA_FORMS = {
    fridge: [["unit", "Fridge", "text", "Fridge 1"], ["temp", "Temperature °C", "number"]],
    freezer: [["unit", "Freezer", "text", "Freezer 1"], ["temp", "Temperature °C", "number"]],
    cook_temp: [["item", "Product", "text", "Beef suya"], ["temp", "Core temperature °C", "number"]],
    oil: [["fryer", "Fryer", "text", "Fryer 1"], ["changed", "Oil changed today", "yesno"], ["tpm", "TPM % (if tester)", "number"], ["condition", "Condition", "select", "good|ok|bad"]],
    cleaning: [["items", "Checklist", "checks", "Grill & skewers cleaned|Prep surfaces sanitised|Floors mopped|Bins emptied|Fridges wiped|Hand-wash station stocked"]],
    hygiene: [["items", "Checklist", "checks", "Clean uniform & apron|Hair covered|No jewellery|Hands washed / gloves|No sick staff on duty|Nails short & clean"]],
    pest: [["evidence", "Signs of pests (droppings, insects, damage)?", "yesno"], ["action", "Action / bait points checked", "text"]],
    receiving: [["supplier", "Supplier", "text", "Meats 'R' Us"], ["storage", "Storage", "select", "chilled|frozen|ambient"], ["temp", "Temperature °C", "number"], ["packaging", "Packaging intact", "yesno"], ["in_date", "In date", "yesno"], ["smell", "Colour / smell OK", "yesno"]]
  };
  function qa(main) {
    var t = U.today(), bs = role() === "qa_manager" || full() ? U.allBranches() : U.branchesVisible();
    var b = S.branch, day = vs("qaDay", t);
    var checks = all("qa_checks", function (q) { return q.branch_id === b && q.day === day; });
    var last = {}; checks.forEach(function (q) { if (!last[q.kind] || q.at > last[q.kind].at) last[q.kind] = q; });
    var ncrs = all("qa_ncrs", function (n) { return bs.some(function (x) { return x.id === n.branch_id; }); }).sort(function (a, b2) { return (a.status === "open" ? 0 : 1) - (b2.status === "open" ? 0 : 1) || (a.raised_at < b2.raised_at ? 1 : -1); });
    var canLog = is("qa_manager", "qa_assistant", "manager", "supervisor");
    main.innerHTML = pageH("Street Suya QA — " + esc(bname(b)), "Daily HACCP checks. Required every day: " + SS.DAILY_REQUIRED.map(function (k) { return SS.QA_KINDS[k].label.toLowerCase(); }).join(", ") + ". Ready to link to Meats 'R' Us QA later.",
      '<input class="in" type="date" style="width:170px" value="' + day + '" max="' + t + '" data-change="qa-day">') +
      (bs.length > 1 ? '<div class="small muted mb">Other branch today: ' + bs.filter(function (x) { return x.id !== b; }).map(function (x) {
        var n = SS.DAILY_REQUIRED.filter(function (k) { return all("qa_checks", function (q) { return q.branch_id === x.id && q.day === t && q.kind === k; }).length; }).length;
        return esc(x.name) + " " + n + "/" + SS.DAILY_REQUIRED.length + " required checks done"; }).join(" · ") + " (switch branch at the top)</div>" : "") +
      '<div class="grid4">' + Object.keys(SS.QA_KINDS).map(function (k) {
        var q = last[k], req = SS.DAILY_REQUIRED.indexOf(k) >= 0, cls = q ? q.result : req ? "due" : "";
        return '<button class="qa-tile ' + cls + '" data-act="qa-log" data-k="' + k + '"' + (canLog && day === t ? "" : " disabled") + '><span class="ic">' + SS.QA_KINDS[k].icon + "</span><b>" + SS.QA_KINDS[k].label + '</b><span class="small muted">' + (SS.QA_KINDS[k].limit || "&nbsp;") + "</span>" +
          '<span class="small">' + (q ? (q.result === "pass" ? "✅ Pass" : "❌ Fail") + " · " + U.fmtTime(q.at) + " · " + esc(U.memberName(q.actor)) : req ? "⏳ Due today" : "Optional") + "</span></button>"; }).join("") + "</div>" +
      '<div class="grid2 mt"><div class="card"><h3>📋 Checks on ' + U.fmtDate(day) + "</h3>" + (checks.length ? '<table class="t"><tr><th>Time</th><th>Check</th><th>Reading</th><th>Result</th><th>By</th></tr>' + checks.sort(function (a, b2) { return a.at < b2.at ? 1 : -1; }).map(function (q) {
        var d = q.data || {}; var rd = d.temp != null && d.temp !== "" ? d.temp + " °C" : d.items ? Object.keys(d.items).filter(function (x) { return d.items[x]; }).length + "/" + Object.keys(d.items).length + " ticked" : d.tpm ? "TPM " + d.tpm + "%" : d.evidence != null ? (d.evidence ? "signs found" : "none") : "";
        return '<tr><td class="small">' + U.fmtTime(q.at) + "</td><td>" + SS.QA_KINDS[q.kind].icon + " " + SS.QA_KINDS[q.kind].label + '</td><td class="small">' + esc(rd) + "</td><td>" + chipStatus(q.result === "pass" ? "passed" : "rejected").replace(/>[^<]*</, ">" + q.result + "<") + '</td><td class="small">' + esc(U.memberName(q.actor)) + "</td></tr>"; }).join("") + "</table>" : '<p class="muted">No checks recorded.</p>') + "</div>" +
      '<div class="card"><h3>⚠️ Non-conformances' + (canLog ? '<button class="btn sm red" style="margin-left:auto" data-act="ncr-new">+ Raise</button>' : "") + "</h3>" + (ncrs.length ? '<table class="t"><tr><th>Raised</th><th>Branch</th><th>Issue</th><th>Status</th><th></th></tr>' + ncrs.slice(0, 30).map(function (n) {
        return '<tr><td class="small">' + U.fmtDT(n.raised_at) + "</td><td>" + esc(bname(n.branch_id)) + '</td><td class="small">' + esc(n.description) + (n.corrective_action ? '<div class="tiny muted">Action: ' + esc(n.corrective_action) + "</div>" : "") + "</td><td>" + chipStatus(n.status) + "</td><td>" + (n.status === "open" && (role() === "qa_manager" || full()) ? '<button class="btn sm" data-act="ncr-close" data-id="' + n.id + '">Close</button>' : "") + "</td></tr>"; }).join("") + "</table>" : '<p class="muted">None. 👍</p>') + "</div></div>";
  }
  CHANGE["qa-day"] = function (el) { S.viewState.qaDay = el.value; rerender(); };
  ACT["qa-log"] = function (el) {
    var k = el.getAttribute("data-k"), K = SS.QA_KINDS[k], f = QA_FORMS[k];
    var o = U.modal(K.icon + " " + K.label + " — " + esc(bname(S.branch)), (K.limit ? '<div class="banner blue">Limit: ' + K.limit + "</div>" : "") + f.map(function (x) {
      if (x[2] === "checks") return '<div class="col">' + x[3].split("|").map(function (c, i) { return '<label class="row check"><input type="checkbox" data-ck="' + esc(c) + '"> ' + esc(c) + "</label>"; }).join("") + "</div>";
      if (x[2] === "yesno") return '<label class="f mt8">' + x[1] + '<select class="in" data-q="' + x[0] + '"><option value="">—</option><option value="1">Yes</option><option value="0">No</option></select></label>';
      if (x[2] === "select") return '<label class="f mt8">' + x[1] + '<select class="in" data-q="' + x[0] + '">' + x[3].split("|").map(function (v) { return "<option>" + v + "</option>"; }).join("") + "</select></label>";
      return '<label class="f mt8">' + x[1] + '<input class="in" data-q="' + x[0] + '" type="' + (x[2] === "number" ? "number" : "text") + '" step="0.1" inputmode="' + (x[2] === "number" ? "decimal" : "text") + '" value="' + esc(x[3] || "") + '"></label>';
    }).join("") + '<label class="f mt8">Note / corrective action<input class="in" id="qnote"></label><div id="qres" class="mt8" style="font-weight:850;font-size:18px"></div>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="qok">Save check</button>', "");
    function data() {
      var d = {}; $$("[data-q]", o).forEach(function (e) { var v = e.value; d[e.getAttribute("data-q")] = e.tagName === "SELECT" && (v === "1" || v === "0") ? v === "1" : v; });
      if ($$("[data-ck]", o).length) { d.items = {}; $$("[data-ck]", o).forEach(function (e) { d.items[e.getAttribute("data-ck")] = e.checked; }); }
      if (k === "oil" && d.condition) d.condition = d.condition; return d;
    }
    function upd() { var r = SS.qaResult(k, data()); $("#qres", o).innerHTML = r === "pass" ? '<span class="up">✅ Pass</span>' : '<span class="down">❌ Fail — a non-conformance will be raised</span>'; }
    o.addEventListener("input", upd); o.addEventListener("change", upd); upd();
    $("#qok", o).onclick = async function () {
      var d = data(), r = SS.qaResult(k, d), now = U.nowIso(), note = U.val("#qnote", o);
      var q = { id: SS.uuid(), branch_id: S.branch, day: U.today(), at: now, kind: k, data: d, result: r, note: note };
      var ch = [{ table: "qa_checks", row: q }];
      if (r === "fail") ch.push({ table: "qa_ncrs", row: { id: SS.uuid(), branch_id: S.branch, check_id: q.id, kind: k, raised_at: now, description: K.label + " failed" + (d.temp ? " (" + d.temp + " °C)" : "") + (note ? ": " + note : ""), corrective_action: note, status: "open" } });
      await W(ch); U.closeModal(); U.toast(r === "pass" ? "Check saved ✅" : "Failed check saved; NCR raised.", r === "pass" ? "ok" : "err"); rerender();
    };
  };
  ACT["ncr-new"] = function () {
    var o = U.modal("Raise non-conformance — " + esc(bname(S.branch)), '<label class="f">What went wrong<textarea class="in" id="nd" rows="3"></textarea></label><label class="f mt">Immediate action<input class="in" id="na"></label>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="nok">Raise</button>', "");
    $("#nok", o).onclick = async function () { var d = U.val("#nd", o).trim(); if (!d) return U.toast("Describe it.", "err"); await W([{ table: "qa_ncrs", row: { id: SS.uuid(), branch_id: S.branch, kind: "other", raised_at: U.nowIso(), description: d, corrective_action: U.val("#na", o), status: "open" } }]); U.closeModal(); rerender(); };
  };
  ACT["ncr-close"] = function (el) {
    var n = get("qa_ncrs", el.getAttribute("data-id"));
    var o = U.modal("Close non-conformance", "<p>" + esc(n.description) + '</p><label class="f">Corrective action taken<input class="in" id="ca" value="' + esc(n.corrective_action || "") + '"></label><label class="f mt">Verification<input class="in" id="cv" placeholder="How you confirmed it is fixed"></label>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn green" id="cok">Close NCR</button>', "narrow");
    $("#cok", o).onclick = async function () { var v = U.val("#cv", o).trim(); if (!v) return U.toast("Add the verification.", "err"); await W([{ table: "qa_ncrs", row: Object.assign({}, n, { status: "closed", corrective_action: U.val("#ca", o), verification: v, closed_by: S.actor.id, closed_at: U.nowIso() }) }]); U.closeModal(); rerender(); };
  };

  /* ======================= MENU & RECIPES ======================= */
  function menu(main) {
    var tab = vs("mnTab", "items"), cats = all("categories").sort(function (a, b) { return a.sort - b.sort; });
    var head = pageH("Menu, recipes & ingredients", "Prices follow the menu board and apply to both branches. Recipes decide what each sale takes out of stock.") +
      tabsHtml("mnTab", [["items", "Menu items"], ["recipes", "Recipes"], ["ingredients", "Ingredients"]]);
    if (tab === "items") {
      main.innerHTML = head + cats.map(function (c) {
        return '<div class="card mb"><h3><span class="dotc" style="background:' + c.colour + '"></span>' + esc(c.name) + '</h3><table class="t"><tr><th style="width:70px"></th><th>Item</th><th>Description</th><th class="num">Price</th><th>On sale</th><th></th></tr>' + all("menu_items", function (m) { return m.category_id === c.id; }).sort(function (a, b) { return a.sort - b.sort; }).map(function (m) {
          return '<tr><td>' + (m.photo ? '<img class="thumb" src="img/' + esc(m.photo) + '" alt="">' : '<span class="thumb e">🍢</span>') + "</td><td><b>" + esc(SS.itemLabel(m)) + '</b></td><td class="small muted">' + esc(m.description) + '</td><td class="num">' + (m.price == null ? '<span class="chip red">not set</span>' : N(m.price)) + "</td><td>" + (m.active !== false ? '<span class="chip green">yes</span>' : '<span class="chip">hidden</span>') +
            '</td><td class="nowrap"><button class="btn sm" data-act="desk-price" data-id="' + m.id + '">Price</button> <button class="btn sm" data-act="mi-toggle" data-id="' + m.id + '">' + (m.active !== false ? "Hide" : "Show") + "</button></td></tr>"; }).join("") + "</table></div>"; }).join("");
    } else if (tab === "recipes") {
      var items = all("menu_items").sort(function (a, b) { return (a.category_id + a.sort) < (b.category_id + b.sort) ? -1 : 1; }), rl = all("recipe_lines"), c = costs();
      var nr = rl.filter(function (r) { return r.needs_review; }).length;
      main.innerHTML = head + (nr ? '<div class="banner amber">' + nr + " recipe lines are drafts (my estimates). Check each item's quantities and press “Mark reviewed”.</div>" : '<div class="banner green">All recipes reviewed.</div>') +
        '<div class="card"><table class="t"><tr><th>Item</th><th>Uses per portion</th><th class="num">Cost / portion</th><th class="num">Price</th><th class="num">Margin</th><th></th></tr>' + items.map(function (m) {
          var lines = rl.filter(function (r) { return r.menu_item_id === m.id; }), cost = 0, miss = false;
          lines.forEach(function (r) { if (c[r.ingredient_id] == null) miss = true; else cost += r.qty * c[r.ingredient_id]; });
          var review = lines.some(function (r) { return r.needs_review; });
          return "<tr><td><b>" + esc(SS.itemLabel(m)) + "</b>" + (review ? ' <span class="chip amber">draft</span>' : ' <span class="chip green">reviewed</span>') + '</td><td class="small">' + lines.map(function (r) { var i = U.ing(r.ingredient_id); return SS.qtyFmt(r.qty, i.unit) + " " + esc(i.name); }).join(" · ") +
            '</td><td class="num">' + (lines.length ? (miss ? '<span class="muted" title="Some ingredient costs unknown">≥ </span>' : "") + N(cost) : "") + '</td><td class="num">' + (m.price != null ? N(m.price) : "—") + '</td><td class="num">' + (m.price && !miss && lines.length ? Math.round(100 * (m.price - cost) / m.price) + "%" : "") + '</td><td><button class="btn sm" data-act="rc-edit" data-id="' + m.id + '">Edit</button></td></tr>'; }).join("") + "</table></div>";
    } else {
      var ings = all("ingredients").sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); }), cc = costs();
      main.innerHTML = head + '<div class="row mb"><span class="grow small muted">Unit cost is taken from the latest QA-passed purchase; until then the manual cost below is used.</span><button class="btn red" data-act="ing-edit">+ Ingredient</button></div><div class="card"><table class="t"><tr><th>Ingredient</th><th>Unit</th><th>Kind</th><th class="num">Manual cost</th><th class="num">Cost used</th><th></th></tr>' + ings.map(function (i) {
        return "<tr><td><b>" + esc(i.name) + "</b>" + (i.needs_review ? ' <span class="chip amber">draft</span>' : "") + (i.active === false ? ' <span class="chip">inactive</span>' : "") + "</td><td>" + esc(i.unit) + '</td><td class="small">' + esc(i.kind) + '</td><td class="num">' + (i.cost != null ? N(i.cost) : "—") + '</td><td class="num">' + (cc[i.id] != null ? N(cc[i.id]) : "—") + '</td><td><button class="btn sm" data-act="ing-edit" data-id="' + i.id + '">Edit</button></td></tr>'; }).join("") + "</table></div>";
    }
  }
  ACT["mi-toggle"] = async function (el) { var m = get("menu_items", el.getAttribute("data-id")); await W([{ table: "menu_items", row: Object.assign({}, m, { active: m.active === false }) }]); rerender(); };
  ACT["rc-edit"] = function (el) {
    var m = get("menu_items", el.getAttribute("data-id")), lines = all("recipe_lines", function (r) { return r.menu_item_id === m.id; }).map(function (r) { return Object.assign({}, r); }), removed = [];
    var o = U.modal("Recipe — " + esc(SS.itemLabel(m)), '<p class="small muted">Quantity of each ingredient used for ONE portion sold.</p><div id="rl"></div><button class="btn sm mt8" id="radd">+ Ingredient</button>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn green" id="rok">Save &amp; mark reviewed</button>', "");
    function draw() {
      $("#rl", o).innerHTML = lines.map(function (l, i) { return '<div class="row mt8"><select class="in" data-i="' + i + '">' + ingOpts(l.ingredient_id) + '</select><input class="in" style="width:130px" type="number" step="any" data-q="' + i + '" value="' + l.qty + '"><span class="small muted" style="width:40px">' + esc(U.ing(l.ingredient_id).unit) + '</span><button class="btn sm" data-rm="' + i + '">✕</button></div>'; }).join("");
      $$("[data-i]", o).forEach(function (e) { e.onchange = function () { var l = lines[+e.getAttribute("data-i")]; if (l.id && l.ingredient_id !== e.value) { removed.push(l); lines[+e.getAttribute("data-i")] = l = { ingredient_id: e.value, qty: l.qty }; } l.ingredient_id = e.value; draw(); }; });
      $$("[data-q]", o).forEach(function (e) { e.oninput = function () { lines[+e.getAttribute("data-q")].qty = +e.value; }; });
      $$("[data-rm]", o).forEach(function (e) { e.onclick = function () { var l = lines.splice(+e.getAttribute("data-rm"), 1)[0]; if (l.id) removed.push(l); draw(); }; });
    }
    draw(); $("#radd", o).onclick = function () { lines.push({ ingredient_id: "ing-beef", qty: 0 }); draw(); };
    $("#rok", o).onclick = async function () {
      var ch = removed.map(function (l) { return { table: "recipe_lines", row: Object.assign({}, l, { deleted: true }) }; });
      lines.forEach(function (l) { ch.push({ table: "recipe_lines", row: Object.assign({}, l, { id: l.id || "rl-" + m.id.replace(/^mi-/, "") + "--" + l.ingredient_id.replace(/^ing-/, "") + "-" + SS.uuid().slice(0, 4), menu_item_id: m.id, qty: +l.qty || 0, needs_review: false, deleted: false }) }); });
      ch.push({ table: "menu_items", row: Object.assign({}, m, { recipe_needs_review: false }) }); ch.push(act("recipe", "Recipe reviewed: " + SS.itemLabel(m), m.id, null));
      await W(ch); U.closeModal(); U.toast("Recipe saved.", "ok"); rerender();
    };
  };
  ACT["ing-edit"] = function (el) {
    var id = el.getAttribute("data-id"), i = id ? get("ingredients", id) : { id: "ing-" + SS.uuid().slice(0, 8), name: "", unit: "kg", kind: "other", cost: null, active: true, sort: 99 };
    var o = U.modal(id ? "Edit ingredient" : "New ingredient", '<div class="grid2"><label class="f">Name<input class="in" id="in" value="' + esc(i.name) + '"></label><label class="f">Unit<select class="in" id="iu">' + ["kg", "g", "L", "pcs", "bag", "crate", "bottle", "pack"].map(function (u) { return "<option" + (u === i.unit ? " selected" : "") + ">" + u + "</option>"; }).join("") +
      '</select></label><label class="f">Kind<input class="in" id="ik" value="' + esc(i.kind || "") + '"></label><label class="f">Manual cost per unit (₦)<input class="in" id="ic" type="number" step="any" value="' + (i.cost == null ? "" : i.cost) + '"></label></div><label class="row small mt"><input type="checkbox" id="ia"' + (i.active !== false ? " checked" : "") + "> Active</label>",
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="iok">Save</button>', "");
    $("#iok", o).onclick = async function () { var n = U.val("#in", o).trim(); if (!n) return U.toast("Name?", "err"); await W([{ table: "ingredients", row: Object.assign({}, i, { name: n, unit: U.val("#iu", o), kind: U.val("#ik", o), cost: U.num("#ic", o), active: $("#ia", o).checked, needs_review: false }) }]); U.closeModal(); rerender(); };
  };

  /* ======================= STAFF ======================= */
  var MGR_ROLES = ["supervisor", "cashier", "customer_rep", "inventory_officer", "purchaser", "qa_assistant"];
  var OLD_USERS = [["Joseph Dags", "admin", "Admin (that is you — already set up as the owner account)"], ["Harara Musa", "qa_manager", "QA Manager"], ["Grace Bijimi", "cashier", "Cashier"]];
  function rolesICanGive() { if (role() === "admin") return Object.keys(U.ROLE_LABEL); if (full()) return Object.keys(U.ROLE_LABEL).filter(function (r) { return r !== "admin"; }); return MGR_ROLES; }
  function staff(main) {
    var ms = all("members").sort(function (a, b) { var o = { pending: 0, invited: 1, active: 2, removed: 3 }; return (o[a.status] - o[b.status]) || (a.full_name || "").localeCompare(b.full_name || ""); });
    if (!full()) ms = ms.filter(function (m) { return m.status === "pending" || (m.branches || []).some(function (b) { return U.worksAt(S.actor, b); }); });
    var pend = ms.filter(function (m) { return m.status === "pending"; });
    main.innerHTML = pageH("Staff & access", "Admin, CEO and Accountant see both branches. Everyone else works at the branches ticked for them; cashiers can work at both.",
      '<button class="btn" data-act="staff-till">+ Till-only staff (PIN, no email)</button><button class="btn red" data-act="staff-invite">+ Invite by email</button>') +
      (pend.length ? '<div class="banner amber">' + pend.length + " new sign-up" + (pend.length > 1 ? "s" : "") + " waiting for approval.</div>" : "") +
      '<div class="card"><table class="t"><tr><th>Name</th><th>Email</th><th>Role</th><th>Branches</th><th>PIN</th><th>Status</th><th></th></tr>' + ms.map(function (m) {
        return '<tr><td><div class="row" style="gap:8px"><div class="avatar" style="background:' + U.colourFor(m) + ';width:30px;height:30px;font-size:12px">' + esc(U.initials(m.full_name || m.email)) + "</div><b>" + esc(m.full_name || "—") + "</b>" + (m.is_owner ? ' <span class="chip black">owner</span>' : "") + '</div></td><td class="small">' + esc(m.email || "till only") + "</td><td>" + esc(U.ROLE_LABEL[m.role] || "—") +
          "</td><td>" + (U.isFull(m) ? '<span class="chip black">all</span>' : (m.branches || []).map(function (b) { return '<span class="chip yellow">' + esc(bname(b)) + "</span>"; }).join(" ")) + "</td><td>" + (m.pin_hash ? "✓" : '<span class="muted">—</span>') + "</td><td>" + chipStatus(m.status) + "</td><td>" +
          (m.is_owner && role() !== "admin" ? "" : '<button class="btn sm' + (m.status === "pending" ? " red" : "") + '" data-act="staff-edit" data-id="' + m.id + '">' + (m.status === "pending" ? "Approve" : "Edit") + "</button>") + "</td></tr>"; }).join("") + "</table></div>" +
      '<div class="card mt"><h3>👋 People from the old app — invite them</h3><p class="small muted">Passwords were not copied. Invite each person by email (or add them as till-only staff); they get the role you pick when they sign up.</p><ul class="list-plain">' + OLD_USERS.map(function (u) { return "<li><b>" + esc(u[0]) + '</b><span class="grow small muted">' + esc(u[2]) + "</span></li>"; }).join("") + "</ul></div>";
  }
  function staffForm(m, o) {
    var roles = rolesICanGive(), cur = m.role || (roles.indexOf("cashier") >= 0 ? "cashier" : roles[0]);
    var myB = full() ? U.allBranches() : U.allowedBranches(S.actor);
    var bl = m.branches && m.branches.length ? m.branches : (cur === "cashier" ? U.allBranches().map(function (b) { return b.id; }) : [S.branch]);
    return '<div class="grid2"><label class="f">Full name<input class="in" id="sfn" value="' + esc(m.full_name || "") + '"></label><label class="f">Role<select class="in" id="sfr">' + roles.map(function (r) { return '<option value="' + r + '"' + (r === cur ? " selected" : "") + ">" + U.ROLE_LABEL[r] + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="f mt"><b class="small">Works at (allowed branches)</b><div class="row mt8" id="sfb">' + U.allBranches().map(function (b) { var dis = myB.every(function (x) { return x.id !== b.id; }); return '<label class="row check"><input type="checkbox" value="' + b.id + '"' + (bl.indexOf(b.id) >= 0 ? " checked" : "") + (dis ? " disabled" : "") + "> " + esc(b.name) + "</label>"; }).join("") +
      '</div><div class="tiny muted mt8">Admin, CEO and Accountant always see both branches. Cashiers default to both.</div></div>';
  }
  function readStaffForm(o) {
    var r = U.val("#sfr", o), bs = $$("#sfb input:checked", o).map(function (e) { return e.value; });
    if (U.isFull(r)) bs = U.allBranches().map(function (b) { return b.id; });
    return { full_name: U.val("#sfn", o).trim(), role: r, branches: bs, branch_id: bs[0] || null };
  }
  function bindRoleDefault(o) { $("#sfr", o).onchange = function () { if (this.value === "cashier") $$("#sfb input", o).forEach(function (e) { if (!e.disabled) e.checked = true; }); }; }
  ACT["staff-edit"] = function (el) {
    var m = get("members", el.getAttribute("data-id"));
    var o = U.modal((m.status === "pending" ? "Approve " : "Edit ") + esc(m.full_name || m.email), '<p class="small muted">' + esc(m.email || "Till-only staff") + "</p>" + staffForm(m, null) +
      (m.status === "active" && m.pin_hash ? '<label class="row small mt"><input type="checkbox" id="sfp"> Reset PIN (they choose a new one next time)</label>' : ""),
      '<button class="btn" data-act="close-modal">Cancel</button>' + (m.is_owner ? "" : '<button class="btn" id="sfx">' + (m.status === "removed" ? "Restore" : m.status === "pending" ? "Decline" : "Remove access") + "</button>") + '<button class="btn red" id="sfok">' + (m.status === "pending" ? "Approve" : "Save") + "</button>", "");
    bindRoleDefault(o);
    $("#sfok", o).onclick = async function () {
      var f = readStaffForm(o); if (!f.branches.length) return U.toast("Tick at least one branch.", "err");
      var row = Object.assign({ id: m.id }, f, { status: m.status === "removed" || m.status === "pending" ? "active" : m.status });
      if ($("#sfp", o) && $("#sfp", o).checked) row.pin_hash = null;
      await W([{ table: "members", row: row }]); U.closeModal(); U.toast(m.status === "pending" ? "Approved. Syncs when online." : "Saved.", "ok"); rerender();
    };
    if ($("#sfx", o)) $("#sfx", o).onclick = async function () { if (!confirm("Are you sure?")) return; await W([{ table: "members", row: { id: m.id, role: m.role || "cashier", status: m.status === "removed" ? "active" : "removed" } }]); U.closeModal(); rerender(); };
  };
  ACT["staff-invite"] = function () {
    var o = U.modal("Invite staff by email", '<label class="f">Email<input class="in" id="sfe" type="email"></label><div class="mt">' + staffForm({}, null) + '</div><p class="small muted">They create their account with this email on the Street Suya sign-in page (“New staff? Create account”) and get this role straight away.</p>',
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="sfok">Save invite</button>', "");
    bindRoleDefault(o);
    $("#sfok", o).onclick = async function () {
      var e = U.val("#sfe", o).trim().toLowerCase(), f = readStaffForm(o); if (!/^\S+@\S+\.\S+$/.test(e)) return U.toast("Enter a valid email.", "err"); if (!f.branches.length) return U.toast("Tick a branch.", "err");
      if (!f.full_name) return U.toast("Enter their name.", "err");
      await W([{ table: "members", row: Object.assign({ id: SS.uuid(), email: e, status: "invited" }, f) }]); U.closeModal(); U.toast("Invite saved. Tell them to sign up with " + e + ".", "ok"); rerender();
    };
  };
  ACT["staff-till"] = function () {
    var o = U.modal("Till-only staff", '<p class="small muted">For staff without email: they only unlock shared tills with a PIN on devices where a manager is signed in.</p>' + staffForm({}, null) +
      '<label class="f mt">Starting PIN (4 digits — they can keep it)<input class="in" id="sfpin" inputmode="numeric" maxlength="4" pattern="[0-9]*" type="password"></label>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="sfok">Add</button>', "");
    bindRoleDefault(o);
    $("#sfok", o).onclick = async function () {
      var f = readStaffForm(o), pin = U.val("#sfpin", o); if (!f.full_name) return U.toast("Name?", "err"); if (!/^\d{4}$/.test(pin)) return U.toast("PIN must be 4 digits.", "err"); if (!f.branches.length) return U.toast("Tick a branch.", "err");
      var id = SS.uuid(), h = await U.hashPin(pin, id);
      await W([{ table: "members", row: Object.assign({ id: id, status: "active", pin_hash: h }, f) }]); U.closeModal(); U.toast("Added.", "ok"); rerender();
    };
  };

  window.VIEWS = { desk: desk, inventory: inventory, purchases: purchases, transfers: transfers, customers: customers, finance: finance, ceo: ceo, qa: qa, menu: menu, staff: staff };
})();
