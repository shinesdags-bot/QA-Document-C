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
  /* v1.3: photo hero banner (Desk + CEO) and branded empty states. Images in img/vibe/ are precached by sw.js. */
  function greeting() { var h = (new Date().getUTCHours() + 1) % 24; return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }
  function heroBanner(o) {
    var who = S.actor ? String(S.actor.full_name || S.actor.email || "").split(/[ @]/)[0] : "";
    return '<section class="hero-banner" style="--img:url(img/vibe/' + o.img + ')' + (o.pos ? ";--pos:" + o.pos : "") + '"><div class="hb-text"><div class="hb-kicker">' + o.kicker + "</div>" +
      "<h2>" + esc(greeting()) + (who ? ", " + esc(who) : "") + '</h2><div class="hb-sub">' + o.sub + "</div>" + (o.right ? '<div class="hb-actions">' + o.right + "</div>" : "") + "</div>" +
      '<div class="hb-stats">' + o.stats.map(function (x) { return '<div class="hb-stat"><span>' + x[0] + "</span><b>" + x[1] + "</b>" + (x[2] ? "<small>" + x[2] + "</small>" : "") + "</div>"; }).join("") + "</div></section>";
  }
  function emptyBrand(text, img) { return '<div class="empty-brand"><span class="eb-img" style="background-image:url(img/vibe/' + (img || "suya-paper.webp") + ')" aria-hidden="true"></span><div>' + text + "</div></div>"; }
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
    var exps = all("expenses", function (e) { return SS.expTouches(e, b) && e.day === d && e.status !== "cancelled"; });
    var ncr = all("qa_ncrs", function (n) { return n.branch_id === b && n.status === "open"; });
    var trf = all("transfers", function (t) { return (t.branch_id === b || t.from_branch === b) && (t.status === "requested" || t.status === "dispatched"); });
    var pos = all("purchase_orders", function (p) { return p.branch_id === b && PO_NEXT[p.status] && p.status !== "pending_approval"; });
    var off86 = all("menu_availability", function (x) { return x.branch_id === b && x.unavailable; });
    var comp = all("complaints", function (c) { return c.branch_id === b && c.status === "open"; });
    var todo = [];
    up.forEach(function (m) { todo.push('<li><span class="chip red">Price</span><span class="grow"><b>' + esc(SS.itemLabel(m)) + "</b> has no price and cannot be sold.</span>" + (is("manager") ? '<button class="btn sm red" data-act="desk-price" data-id="' + m.id + '">Set price</button>' : "") + "</li>"); });
    voids.forEach(function (s) { todo.push('<li><span class="chip amber">Void</span><span class="grow"><b>' + esc(s.number) + "</b> " + N(s.total) + " · " + esc(s.void_reason || "") + ' <span class="small muted">by ' + esc(U.memberName(s.void_requested_by)) + "</span></span>" +
      '<button class="btn sm" data-act="desk-void-no" data-id="' + s.id + '">Reject</button><button class="btn sm red" data-act="desk-void-yes" data-id="' + s.id + '">Approve void</button></li>'); });
    if (pend.length && is("manager")) todo.push('<li><span class="chip blue">Staff</span><span class="grow">' + pend.length + " sign-up" + (pend.length > 1 ? "s" : "") + " waiting for approval</span><button class=\"btn sm\" data-act=\"go\" data-v=\"staff\">Open Staff</button></li>");
    pos.forEach(function (p) { var st = PO_NEXT[p.status], mine = myStep(p); todo.push('<li><span class="chip ' + (PO_CHIP[p.status] || "amber") + '">Purchase</span><span class="grow"><b>' + esc(p.number) + "</b> " + esc(SS.PO_LABEL[p.status]) + (SS.poWaitingFunds(p) ? ' <span class="chip amber">Waiting for funds</span>' : "") + ' <span class="small muted">· next: ' + (mine ? "you" : esc(nextWho(p))) + '</span></span>' + (mine ? "" : lockedBuyBtn(p)) + '<button class="btn sm' + (mine ? " red" : "") + '" data-act="po-open" data-id="' + p.id + '">' + (mine ? PO_BTN[mine] : "Open") + "</button></li>"); });
    all("purchase_orders", function (p) { return p.branch_id === b && p.shortfall && p.stocked_at && p.stocked_at > SS.addDays(d, -7); }).forEach(function (p) { todo.push('<li><span class="chip red">Short</span><span class="grow">Purchase <b>' + esc(p.number) + "</b> arrived short of what was bought.</span><button class=\"btn sm\" data-act=\"po-open\" data-id=\"" + p.id + "\">Open</button></li>"); });
    off86.forEach(function (x) { var m = get("menu_items", x.menu_item_id); if (m) todo.push('<li><span class="chip black">86</span><span class="grow"><b>' + esc(SS.itemLabel(m)) + "</b> is marked unavailable here.</span>" + (is("manager") ? '<button class="btn sm" data-act="mi-86" data-id="' + m.id + '">Back on sale</button>' : "") + "</li>"); });
    trf.forEach(function (t) { todo.push('<li><span class="chip blue">Transfer</span><span class="grow"><b>' + esc(t.number) + "</b> " + esc(bname(t.from_branch)) + " → " + esc(bname(t.branch_id)) + " · " + t.status + '</span><button class="btn sm" data-act="go" data-v="transfers">Open</button></li>'); });
    ncr.forEach(function (n) { todo.push('<li><span class="chip red">NCR</span><span class="grow">' + esc(n.description) + '</span><button class="btn sm" data-act="go" data-v="qa">Open QA</button></li>'); });
    comp.forEach(function (c) { todo.push('<li><span class="chip amber">Complaint</span><span class="grow">' + esc(c.text) + '</span><button class="btn sm" data-act="go" data-v="customers">Open</button></li>'); });
    if (all("recipe_lines", function (r) { return r.needs_review; }).length && is("manager")) todo.push('<li><span class="chip yellow">Recipes</span><span class="grow">Draft recipes need review so stock deductions are right.</span><button class="btn sm" data-act="go" data-v="menu">Review</button></li>');

    var onDuty = {}; shifts.forEach(function (s) { onDuty[s.opened_by] = s; });
    all("activity", function (a) { return a.branch_id === b && a.kind === "unlock" && a.at && SS.lagosDay(a.at) === d; }).forEach(function (a) { if (!onDuty[a.actor]) onDuty[a.actor] = onDuty[a.actor] || { lastSeen: a.at }; });

    main.innerHTML = heroBanner({ img: "stall-lights.webp", pos: "center 12%", kicker: "Manager's Desk · " + esc(bname(b)), sub: "Today " + U.fmtDate(d) + " · everything that needs a decision, in one place",
        stats: [["Sales today", N(sum.revenue), sum.count + " order" + (sum.count === 1 ? "" : "s")], ["Tills open", shifts.length, shifts.length ? shifts.map(function (s) { return "Till " + esc(s.till); }).join(", ") : "none yet"], ["To do", todo.length, todo.length ? "waiting on you" : "all clear"]] }) +
      '<div class="grid4">' + kpi("Sales today", N(sum.revenue), sum.count + " orders", "var(--red)") + kpi("Open shifts", shifts.length, shifts.map(function (s) { return "Till " + esc(s.till); }).join(", ") || "none", "var(--yellow)") +
      kpi("Low stock", low.length, low.length ? esc(low.slice(0, 3).map(function (x) { return x.ingredient.name; }).join(", ")) : "all fine", "#7C3AED") + kpi("Expenses today", N(sum.expenses), exps.length + " entries", "#0EA5E9") + "</div>" +
      '<div class="mt">' + poApprovalCard(b) + "</div>" + (window.EXP && SS.SCREENS.expenses.indexOf(role()) >= 0 ? '<div class="mt">' + window.EXP.approvalCard(b) + "</div>" : "") +
      '<div class="grid2 mt"><div class="card"><h3>📝 To do <span class="chip ' + (todo.length ? "red" : "green") + '" style="margin-left:auto">' + todo.length + "</span></h3>" + (todo.length ? '<ul class="list-plain">' + todo.join("") + "</ul>" : emptyBrand("<b>Nothing waiting.</b><br>The grill is hot and the desk is clear. 🎉", "suya-paper.webp")) + "</div>" +
      '<div class="col"><div class="card"><h3>👥 Staff on duty</h3>' + (Object.keys(onDuty).length ? '<ul class="list-plain">' + Object.keys(onDuty).map(function (id) {
        var m = get("members", id) || {}, s = onDuty[id];
        return '<li><div class="avatar" style="background:' + U.colourFor(m) + '">' + esc(U.initials(m.full_name || m.email)) + '</div><span class="grow"><b>' + esc(m.full_name || "Staff") + '</b> <span class="small muted">' + esc(U.ROLE_LABEL[m.role] || "") + "</span></span>" +
          (s.till ? '<span class="chip green">Till ' + esc(s.till) + " since " + U.fmtTime(s.opened_at) + "</span>" : '<span class="small muted">seen ' + U.fmtTime(s.lastSeen) + "</span>") + "</li>"; }).join("") + "</ul>" : emptyBrand("<b>No one on the till yet today.</b><br>Staff appear here when they open a shift or unlock a till.", "stall-lights.webp")) + "</div>" +
      '<div class="card"><h3>📉 Low stock</h3>' + (low.length ? '<table class="t"><tr><th>Ingredient</th><th class="num">On hand</th><th class="num">Reorder at</th><th></th></tr>' + low.map(function (x) {
        return "<tr><td>" + esc(x.ingredient.name) + '</td><td class="num">' + SS.qtyFmt(x.qty, x.ingredient.unit) + '</td><td class="num">' + SS.qtyFmt(x.level, x.ingredient.unit) + "</td><td>" + chipStatus(x.status === "negative" ? "rejected" : x.status === "out" ? "void" : "pending").replace(/>[^<]*</, ">" + x.status + "<") + "</td></tr>"; }).join("") + "</table>" : '<p class="muted">Nothing below its reorder level. Set reorder levels in Inventory.</p>') + "</div></div></div>" +
      '<div class="grid2 mt"><div class="card"><h3>💸 Expenses today' + (SS.expCan("direct", S.actor) ? '<button class="btn sm red" style="margin-left:auto" data-act="exp-new" data-k="direct">+ Direct expense</button>' : "") + (SS.expCan("indirect", S.actor) ? '<button class="btn sm" data-act="exp-new" data-k="indirect">+ Indirect</button>' : "") + "</h3>" + expTable(exps) + "</div>" +
      '<div class="card"><h3>🏷️ Menu prices' + (is("manager") ? '<button class="btn sm" style="margin-left:auto" data-act="go" data-v="menu">All items</button>' : "") + '</h3><div class="small muted mb">One price list for both branches. Items without a price cannot be sold.</div>' +
      '<table class="t"><tr><th>Item</th><th class="num">Price</th><th></th></tr>' + all("menu_items", function (m) { return m.active !== false; }).sort(function (a, b) { return (a.price == null ? -1 : 0) - (b.price == null ? -1 : 0) || a.sort - b.sort; }).slice(0, 12).map(function (m) {
        return "<tr><td>" + esc(SS.itemLabel(m)) + '</td><td class="num">' + (m.price == null ? '<span class="chip red">not set</span>' : N(m.price)) + "</td><td>" + (is("manager") ? '<button class="btn sm" data-act="desk-price" data-id="' + m.id + '">Edit</button>' : "") + "</td></tr>"; }).join("") + "</table></div></div>" +
      (is("manager") ? '<div class="card mt"><h3>⚙️ Approval limits<button class="btn sm" style="margin-left:auto" data-act="go" data-v="access">🔐 Roles &amp; access</button></h3>' + limitsForm() + "</div>" : "");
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
    return list.length ? '<table class="t"><tr><th>Day</th><th>Category</th><th>Description</th><th>Paid by</th><th class="num">Amount</th><th>Status</th></tr>' + list.sort(function (a, b) { return a.day < b.day ? 1 : -1; }).map(function (e) {
      return '<tr data-act="exp-open" data-id="' + esc(e.id) + '" style="cursor:pointer"><td>' + U.fmtDate(e.day) + "</td><td>" + esc(SS.expCatLabel(e.category)) + (e.shared ? ' <span class="chip yellow">shared</span>' : "") + '</td><td class="small">' + esc(e.description || e.note || "") + "</td><td>" + esc(SS.METHOD_LABEL[e.method] || e.method) + '</td><td class="num">' + N(e.shared ? SS.expShare(e, S.branch) : e.amount) + '</td><td><span class="chip ' + ({ pending: "amber", approved: "blue", rejected: "red", paid: "green" }[e.status] || "") + '">' + esc(SS.EXP_STATUS[e.status] || e.status || "") + "</span></td></tr>"; }).join("") + "</table>" : '<p class="muted">No expenses.</p>';
  }
  ACT["exp-add"] = function () { return ACT["exp-new"]({ getAttribute: function () { return "direct"; } }); };
  ACT["exp-add-v1"] = function () {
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
      await W([{ table: "menu_items", row: Object.assign({}, m, { price: p }) }, act("price", SS.itemLabel(m) + " price " + (m.price == null ? "set to " : "changed " + N(m.price) + " → ") + N(p), m.id)]);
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
        (window.V15 ? window.V15.runningLowHtml(b) : "") +
        (ings.some(function (i) { return i.needs_review; }) ? '<div class="banner amber">Ingredient list and recipes are a draft (needs review). Check them in Menu → Recipes so stock deductions are right.</div>' : "") +
        '<div class="card"><table class="t"><tr><th>Ingredient</th><th>Kind</th><th class="num">On hand</th><th class="num">Reorder at</th><th class="num">Unit cost</th><th class="num">Value</th><th>Status</th><th></th></tr>' + ings.map(function (i) {
          var q = oh[i.id] || 0, L = lv[i.id] ? +lv[i.id].level : 0, sts = q < 0 ? '<span class="chip red">negative</span>' : L > 0 && q <= 0 ? '<span class="chip red">out</span>' : L > 0 && q <= L ? '<span class="chip amber">low</span>' : '<span class="chip green">ok</span>';
          return "<tr><td><b>" + esc(i.name) + '</b></td><td class="small muted">' + esc(i.kind) + '</td><td class="num"><b>' + SS.qtyFmt(q, i.unit) + '</b></td><td class="num">' + (L ? SS.qtyFmt(L, i.unit) : '<span class="muted">—</span>') + '</td><td class="num">' + (c[i.id] != null ? N(c[i.id]) : '<span class="muted">—</span>') +
            '</td><td class="num">' + (c[i.id] != null && q > 0 ? N(q * c[i.id]) : "") + "</td><td>" + sts + "</td><td>" + (SS.RULES.reorder_edit.indexOf(role()) >= 0 && U.worksAt(S.actor, b) ? '<button class="btn sm" data-act="inv-level" data-id="' + i.id + '">Levels</button>' : "") + "</td></tr>"; }).join("") + "</table></div>";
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

  /* ======================= PURCHASES: purchase list → approval → purchase → QA → inventory ======================= */
  var PO_NEXT = { draft: "draft", pending_approval: "approve", approved: "purchase", purchased: "qa", qa_passed: "stock" };
  var PO_WHO = { draft: "Purchaser (review & raise)", approve: "Accountant / Manager", purchase: "Purchaser", qa: "QA Manager", stock: "Inventory Officer" };
  var PO_BTN = { draft: "Review & raise", approve: "Approve / reject", purchase: "Record purchase", qa: "QA check", stock: "Confirm into stock", disburse: "Disburse funds", settle: "Settle money" };
  var PO_CHIP = { draft: "black", pending_approval: "amber", approved: "blue", declined: "red", purchased: "blue", qa_passed: "yellow", qa_failed: "red", stocked: "green", cancelled: "" };
  function poChip(s) { return '<span class="chip ' + (PO_CHIP[s] || "") + '">' + esc(SS.PO_LABEL[s] || String(s || "").replace(/_/g, " ")) + "</span>"; }
  /* v1.6 money step for me: the QA Manager disburses / settles; Accountant & Admin only when there is no active QA Manager (fallback) */
  function hasQaMgr() { return all("members", function (m) { return m.role === "qa_manager" && m.status === "active" && !m.deleted; }).length > 0; }
  function fundStep(p) {
    if (!S.actor || SS.FUND_ROLES.indexOf(role()) < 0 || (role() !== "qa_manager" && hasQaMgr())) return null;
    var f = SS.poFunds(p);
    if (p.status === "approved" && !p.disbursed_at) return SS.fundCan("disburse", S.actor, p) ? "disburse" : null;
    if (p.disbursed_at && f.spent != null && (f.change_due > 0 || f.overspend > 0) && ["declined", "cancelled"].indexOf(p.status) < 0) return "settle";
    return null;
  }
  function nextWho(p) { var st = PO_NEXT[p.status]; return SS.poWaitingFunds(p) ? "QA Manager (funds) → Purchaser" : PO_WHO[st]; }
  /* v1.6.1: "Record purchase" shown but disabled while the list waits for funds */
  function lockedBuyBtn(p) { return SS.poFundsLocked("purchase", S.actor, p) ? '<button class="btn sm" disabled data-locked="purchase" title="' + esc(SS.FUNDS_WAIT) + '">Record purchase</button> ' : ""; }
  function myStep(p) { var step = PO_NEXT[p.status]; return step && SS.poCan(step, S.actor, p) ? step : fundStep(p); }
  function poVisible(p, b) { return p.branch_id === b || role() === "qa_manager"; }
  function fundChip(p) {
    var f = SS.poFunds(p);
    if (p.disbursed_at) {
      if (f.spent != null && f.overspend > 0) return ' <span class="chip red">overspent ' + N(f.overspend) + "</span>";
      if (f.spent != null && f.change_due > 0) return ' <span class="chip amber">change due ' + N(f.change_due) + "</span>";
      return ' <span class="chip green">' + (f.settled ? "money settled" : N(f.given) + " disbursed") + "</span>";
    }
    return SS.poWaitingFunds(p) ? ' <span class="chip amber" data-wait-funds="1">Waiting for funds</span>' : "";
  }
  function roleName(id) { var m = get("members", id); return m ? (U.ROLE_LABEL[m.role] || m.role) : ""; }
  function poItems(p) { return (p.lines || []).map(function (l) { var u = U.ing(l.ingredient_id); return SS.qtyFmt(l.actual_qty != null ? l.actual_qty : l.qty, u.unit) + " " + u.name; }).join(", "); }
  function purchases(main) {
    var b = S.branch, tab = vs("poTab", "lists"), f = S.viewState.poF;
    var head = pageH("Purchases — " + esc(bname(b)), "Purchase list → approval → purchase made → QA check → inventory approval. Goods enter stock only after Inventory confirms them.",
      (window.V15 && SS.RULES.draft_list.indexOf(role()) >= 0 ? '<button class="btn" data-act="draft-build">📝 Draft purchase list</button>' : "") + (SS.poCan("raise", S.actor, { branch_id: b }) ? '<button class="btn red" data-act="po-new">+ Raise purchase list</button>' : "")) + tabsHtml("poTab", [["lists", "Purchase lists"], ["suppliers", "Suppliers"]]);
    if (tab === "suppliers") {
      main.innerHTML = head + '<div class="card"><div class="row mb"><span class="grow"></span>' + (is("manager", "purchaser") ? '<button class="btn sm" data-act="sup-edit">+ Supplier</button>' : "") + '</div><table class="t"><tr><th>Supplier</th><th>Phone</th><th>Notes</th><th></th></tr>' + all("suppliers").map(function (s) {
        return "<tr><td><b>" + esc(s.name) + "</b>" + (s.is_default_meat ? ' <span class="chip red">default</span>' : "") + "</td><td>" + esc(s.phone) + '</td><td class="small">' + esc(s.notes) + "</td><td>" + (is("manager", "purchaser") ? '<button class="btn sm" data-act="sup-edit" data-id="' + s.id + '">Edit</button>' : "") + "</td></tr>"; }).join("") + "</table></div>";
      return;
    }
    var mine = all("purchase_orders", function (p) { return poVisible(p, b) && PO_NEXT[p.status]; });
    var groups = [["todo", "For me", function (p) { return !!myStep(p); }], ["draft", "Drafts"], ["pending_approval", "Pending approval"], ["approved", "Approved · to buy"], ["purchased", "Awaiting QA"],
      ["qa_passed", "Awaiting inventory"], ["stocked", "In stock"], ["closed", "Rejected / failed / cancelled", function (p) { return ["declined", "qa_failed", "cancelled"].indexOf(p.status) >= 0; }], ["all", "All", function () { return true; }]];
    var fn = function (g) { return g[2] || function (p) { return p.status === g[0]; }; };
    var base = all("purchase_orders", function (p) { return poVisible(p, b) && SS.PO_LABEL[p.status]; });
    if (!f) f = base.some(function (p) { return myStep(p); }) ? "todo" : "all";
    var g = groups.filter(function (x) { return x[0] === f; })[0] || groups[0];
    var list = base.filter(fn(g)).sort(function (x, y) { return (x.raised_at || x.created_at) < (y.raised_at || y.created_at) ? 1 : -1; });
    var todoN = mine.filter(function (p) { return myStep(p); }).length;
    main.innerHTML = head +
      (todoN ? '<div class="banner amber">👉 ' + todoN + " purchase list" + (todoN > 1 ? "s wait" : " waits") + " for you.</div>" : "") +
      '<div class="pl-filters">' + groups.map(function (x) { var n = base.filter(fn(x)).length; return '<button class="' + (x[0] === g[0] ? "on" : "") + '" data-act="po-filter" data-v="' + x[0] + '">' + x[1] + (n && x[0] !== "all" && x[0] !== "stocked" && x[0] !== "closed" ? '<span class="n">' + n + "</span>" : "") + "</button>"; }).join("") + "</div>" +
      '<div class="card"><table class="t"><tr><th>List</th><th>Raised</th><th>Supplier</th><th>Items</th><th class="num">Estimate</th><th class="num">Actual</th><th>Status</th><th>Next</th><th></th></tr>' + (list.length ? list.map(function (p) {
        var sup = get("suppliers", p.supplier_id) || {}, step = PO_NEXT[p.status], me = myStep(p);
        return '<tr class="' + (p.shortfall ? "short" : "") + '"><td><b>' + esc(p.number) + "</b>" + (p.branch_id !== b ? ' <span class="chip">' + esc(bname(p.branch_id)) + "</span>" : "") + '</td><td class="small">' + U.fmtDT(p.raised_at || p.created_at) + "<br>" + esc(U.memberName(p.created_by)) + "</td><td>" + esc(sup.name || "") + '</td><td class="small">' + esc(poItems(p)) +
          '</td><td class="num">' + N(p.total) + '</td><td class="num">' + (p.actual_total != null ? N(p.actual_total) : "—") + "</td><td>" + poChip(p.status) + (p.shortfall ? ' <span class="chip red">short</span>' : "") + fundChip(p) + '</td><td class="small">' + (me ? "<b>You</b>" : step ? esc(nextWho(p)) : "—") +
          '</td><td class="nowrap">' + (me ? "" : lockedBuyBtn(p)) + '<button class="btn sm' + (me ? " red" : "") + '" data-act="po-open" data-id="' + p.id + '">' + (me ? PO_BTN[me] : "Open") + "</button></td></tr>"; }).join("") : '<tr><td colspan="9" class="muted">' + (g[0] === "todo" ? "Nothing waits for you." : "No purchase lists here yet.") + "</td></tr>") + "</table></div>";
  }
  ACT["po-filter"] = function (el) { S.viewState.poF = el.getAttribute("data-v"); rerender(); };
  ACT["sup-edit"] = function (el) {
    var id = el.getAttribute("data-id"), s = id ? get("suppliers", id) : { id: SS.uuid(), name: "", phone: "", notes: "" };
    var o = U.modal(id ? "Edit supplier" : "New supplier", '<label class="f">Name<input class="in" id="sn" value="' + esc(s.name) + '"></label><label class="f mt">Phone<input class="in" id="sp" value="' + esc(s.phone) + '"></label><label class="f mt">Notes<input class="in" id="so" value="' + esc(s.notes) + '"></label>', '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="sok">Save</button>', "narrow");
    $("#sok", o).onclick = async function () { var n = U.val("#sn", o).trim(); if (!n) return U.toast("Name?", "err"); await W([{ table: "suppliers", row: Object.assign({}, s, { name: n, phone: U.val("#sp", o), notes: U.val("#so", o) }) }]); U.closeModal(); rerender(); };
  };
  ACT["po-new"] = function () {
    var def = all("suppliers", function (s) { return s.is_default_meat; })[0];
    poEdit({ id: SS.uuid(), branch_id: S.branch, number: U.nextNumber("PL"), supplier_id: def ? def.id : null, status: "pending_approval", lines: [], total: 0, created_by: S.actor.id }, true);
  };
  /* v1.6: stock items grouped by category (Raw materials first) for the purchase-list line selects */
  function ingOptsCat(sel) {
    var ings = all("ingredients", function (i) { return i.active !== false || i.id === sel; });
    return SS.STOCK_CATS.map(function (c) {
      var l = ings.filter(function (i) { return SS.ingCategory(i) === c; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
      return l.length ? '<optgroup label="' + esc(c) + '">' + l.map(function (i) { return '<option value="' + i.id + '"' + (i.id === sel ? " selected" : "") + ">" + esc(i.name) + " (" + esc(i.unit) + ")</option>"; }).join("") + "</optgroup>" : "";
    }).join("");
  }
  function poEdit(p, isNew) {
    var lines = (p.lines || []).map(function (l) { return { ingredient_id: l.ingredient_id, qty: l.qty, est_cost: l.est_cost == null ? "" : l.est_cost }; });
    if (!lines.length) lines.push({ ingredient_id: "ing-beef", qty: "", est_cost: "", blank: true });
    var canNewRaw = SS.RULES.rawmat_new.indexOf(role()) >= 0, rmOnly = ["purchaser"].indexOf(role()) >= 0;
    var picker = '<div class="card mt8 po-picker"><div class="row" style="gap:8px;flex-wrap:wrap"><b>Add items</b><select class="in sm" id="pcat" style="width:auto"><option value="">All categories</option>' +
      SS.STOCK_CATS.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("") + '</select><input class="in sm" id="psearch" placeholder="Search stock items… (e.g. sugar, yaji, cabbage)" style="flex:1;min-width:220px">' +
      (canNewRaw ? '<button class="btn sm" id="pnew" type="button">+ New raw material</button>' : "") + '</div><div id="pres" class="pick-res mt8"></div>' +
      (canNewRaw ? '<div id="rmform" class="mt8" style="display:none"><div class="grid4"><label class="f">Name<input class="in" id="rmname" maxlength="80" placeholder="e.g. Garlic"></label><label class="f">Unit<select class="in" id="rmunit">' + UNITS.map(function (u) { return "<option" + (u === "kg" ? " selected" : "") + ">" + u + "</option>"; }).join("") + '</select></label><label class="f">Category<select class="in" id="rmcat"' + (rmOnly ? " disabled" : "") + ">" + SS.STOCK_CATS.map(function (c) { return "<option" + (c === "Raw materials" ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + '</select></label><div class="f" style="justify-content:flex-end"><button class="btn red" id="rmok" type="button">Create &amp; add</button></div></div><div class="small muted">Creates the stock item for both branches (logged in the menu change log). It enters stock only through this purchase flow.</div></div>' : "") + "</div>";
    var o = U.modal((isNew ? "Raise purchase list " : "Edit purchase list ") + esc(p.number) + " — " + esc(bname(p.branch_id)),
      '<div class="grid2"><label class="f">Supplier<select class="in" id="ps">' + all("suppliers").map(function (s) { return '<option value="' + s.id + '"' + (s.id === p.supplier_id ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("") +
      '</select></label><label class="f">Needed by<input class="in" id="pd" type="date" value="' + (p.expected_date || U.today()) + '"></label></div>' + picker + '<div id="pl" class="mt"></div><button class="btn sm mt8" id="padd">+ Item</button><div class="mt right" style="font-size:20px;font-weight:850" id="ptot"></div>' +
      '<label class="f mt">Note<input class="in" id="pn" value="' + esc(p.note || "") + '" placeholder="Why, for what, any brand…"></label><div class="small muted mt8">Sends an alert to the CEO, Accountant, Admin, QA Manager and the ' + esc(bname(p.branch_id)) + " Manager. Nothing is bought until an Accountant or Manager approves.</div>",
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="pok">' + (isNew ? "Raise list for approval" : "Save changes") + "</button>", "wide");
    function draw() {
      $("#pl", o).innerHTML = '<table class="t"><tr><th>Item</th><th class="num">Quantity</th><th class="num">Est. unit cost (₦)</th><th class="num">Est. line</th><th></th></tr>' + lines.map(function (l, i) {
        return '<tr><td><select class="in sm" data-i="' + i + '" data-k="ingredient_id">' + ingOptsCat(l.ingredient_id) + '</select> <span class="chip small">' + esc(SS.ingCategory(U.ing(l.ingredient_id))) + '</span></td><td class="num"><input class="in sm" style="width:110px" type="number" min="0" step="any" data-i="' + i + '" data-k="qty" value="' + l.qty + '"></td><td class="num"><input class="in sm" style="width:130px" type="number" min="0" step="any" data-i="' + i + '" data-k="est_cost" value="' + l.est_cost + '"></td><td class="num" id="plt' + i + '">' + N((+l.qty || 0) * (+l.est_cost || 0)) + '</td><td><button class="btn sm" data-rm="' + i + '">✕</button></td></tr>'; }).join("") + "</table>";
      sums();
      // update totals in place (no redraw while typing, so focus never jumps)
      $$("#pl [data-k]", o).forEach(function (e) { e.oninput = e.onchange = function () { var i = +e.getAttribute("data-i"), l = lines[i], k = e.getAttribute("data-k"); l[k] = k === "ingredient_id" ? e.value : (e.value === "" ? "" : +e.value); delete l.blank; if (k === "ingredient_id") draw(); if ($("#plt" + i, o)) $("#plt" + i, o).textContent = N((+l.qty || 0) * (+l.est_cost || 0)); sums(); }; });
      $$("[data-rm]", o).forEach(function (e) { e.onclick = function () { lines.splice(+e.getAttribute("data-rm"), 1); draw(); }; });
    }
    function sums() { $("#ptot", o).textContent = "Estimate " + N(lines.reduce(function (a, l) { return a + (+l.qty || 0) * (+l.est_cost || 0); }, 0)); }
    function addLine(id) {
      var have = lines.filter(function (l) { return l.ingredient_id === id && !l.blank; })[0];
      if (!have) { if (lines.length === 1 && lines[0].blank && lines[0].qty === "") lines[0] = { ingredient_id: id, qty: "", est_cost: "" }; else lines.push({ ingredient_id: id, qty: "", est_cost: "" }); }
      draw(); var i = lines.map(function (l) { return l.ingredient_id; }).indexOf(id); var q = $('#pl input[data-i="' + i + '"][data-k=qty]', o); if (q) q.focus();
    }
    function results() {
      var c = U.val("#pcat", o), term = String(U.val("#psearch", o) || "").trim().toLowerCase();
      var l = all("ingredients", function (i) { return i.active !== false && !i.deleted && (!c || SS.ingCategory(i) === c) && (!term || i.name.toLowerCase().indexOf(term) >= 0); }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
      $("#pres", o).innerHTML = l.length ? l.slice(0, 40).map(function (i) { return '<button type="button" class="btn sm pick" data-pick="' + i.id + '">' + esc(i.name) + ' <span class="muted">' + esc(i.unit) + "</span></button>"; }).join(" ") + (l.length > 40 ? ' <span class="small muted">+' + (l.length - 40) + " more: search</span>" : "")
        : '<span class="small muted">No stock item matches.' + (canNewRaw ? " Add it with “+ New raw material”." : "") + "</span>";
      $$("[data-pick]", o).forEach(function (e) { e.onclick = function () { addLine(e.getAttribute("data-pick")); }; });
    }
    $("#pcat", o).onchange = results; $("#psearch", o).oninput = results; results();
    if ($("#pnew", o)) $("#pnew", o).onclick = function () { var f = $("#rmform", o); f.style.display = f.style.display === "none" ? "block" : "none"; if (f.style.display === "block") { $("#rmname", o).value = U.val("#psearch", o) || ""; $("#rmname", o).focus(); } };
    if ($("#rmok", o)) $("#rmok", o).onclick = async function () {
      var n = U.val("#rmname", o).trim().replace(/\s+/g, " "), unit = U.val("#rmunit", o), cat = rmOnly ? "Raw materials" : U.val("#rmcat", o);
      if (!n) return U.toast("Give the raw material a name.", "err");
      var dup = SS.dupStockName(all("ingredients"), n);
      if (dup) { U.toast("“" + dup.name + "” already exists: added it to the list.", "err"); addLine(dup.id); return; }
      var row = { id: "ing-" + SS.uuid().slice(0, 8), name: n, unit: unit, kind: "raw", category: cat, cost: null, active: true, sort: 300, needs_review: false, deleted: false };
      await W([{ table: "ingredients", row: row }, act("menu", "New raw material: " + n + " (" + unit + ", " + cat + ") added from purchase list " + p.number, row.id, p.branch_id)]);
      $("#rmform", o).style.display = "none"; $("#rmname", o).value = ""; U.toast("Added “" + n + "” to stock items.", "ok"); results(); addLine(row.id);
    };
    draw(); $("#padd", o).onclick = function () { lines.push({ ingredient_id: "ing-beef", qty: "", est_cost: "" }); draw(); };
    $("#pok", o).onclick = async function () {
      var merged = {}, order = [];
      lines.forEach(function (l) { if (!(+l.qty > 0)) return; if (!merged[l.ingredient_id]) { merged[l.ingredient_id] = { ingredient_id: l.ingredient_id, qty: 0, est_cost: l.est_cost === "" ? null : +l.est_cost }; order.push(l.ingredient_id); } merged[l.ingredient_id].qty = SS.round(merged[l.ingredient_id].qty + +l.qty, 4); });
      var ls = order.map(function (k) { return merged[k]; });
      if (!ls.length) return U.toast("Add at least one item with a quantity.", "err");
      var np = Object.assign({}, p, { supplier_id: U.val("#ps", o), expected_date: U.val("#pd", o), note: U.val("#pn", o), lines: ls, total: SS.poTotals(ls).est, status: "pending_approval", raised_at: p.raised_at || U.nowIso() });
      var ch = [{ table: "purchase_orders", row: np }];
      if (isNew) ch = ch.concat(U.alertRows(SS.poAudience(all("members"), np.branch_id, S.actor.id), np, "raised", "Purchase list " + np.number + " needs approval",
        (S.actor.full_name || "Staff") + " raised " + np.number + " for " + bname(np.branch_id) + " · est. " + N(np.total)));
      await W(ch); U.closeModal(); U.toast(isNew ? "Purchase list raised. Approvers have been alerted." : "Saved.", "ok"); rerender();
    };
  }
  function poSteps(p) {
    var idx = SS.PO_FLOW.indexOf(p.status), labels = ["Raised", "Approved", "Purchased", "QA passed", "In stock"];
    var bad = p.status === "declined" ? 1 : p.status === "qa_failed" ? 3 : -1;
    if (p.status === "declined") idx = 1; if (p.status === "qa_failed") idx = 3; if (p.status === "cancelled") idx = p.approval_at ? 2 : 1;
    return '<div class="steps">' + labels.map(function (l, i) {
      var cls = i === bad ? "bad" : (i < idx || (p.status === "stocked" && i === idx)) ? "done" : i === idx && bad < 0 && p.status !== "cancelled" ? "cur" : "";
      return '<div class="s ' + cls + '">' + (i === 1 && p.status === "declined" ? "Rejected" : i === 3 && p.status === "qa_failed" ? "QA failed" : l) + "</div>"; }).join("") + "</div>";
  }
  function compressPhoto(file) {
    return new Promise(function (res, rej) {
      var rd = new FileReader();
      rd.onload = function () {
        var im = new Image();
        im.onload = function () {
          var mx = 1100, sc = Math.min(1, mx / Math.max(im.width, im.height)), cv = document.createElement("canvas");
          cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
          var q = 0.72, out = cv.toDataURL("image/jpeg", q); while (out.length > 380000 && q > 0.3) { q -= 0.12; out = cv.toDataURL("image/jpeg", q); }
          res(out);
        };
        im.onerror = function () { rej(new Error("That file is not a photo.")); }; im.src = rd.result;
      };
      rd.onerror = function () { rej(rd.error); }; rd.readAsDataURL(file);
    });
  }
  ACT["po-open"] = function (el) { poOpen(el.getAttribute("data-id")); };
  function poOpen(id) {
    var p = get("purchase_orders", id); if (!p) return U.toast("That purchase list is not on this device yet.", "err");
    if (p.status === "draft" && window.V15) return window.V15.draftOpen(id);
    var sup = get("suppliers", p.supplier_id) || {}, step = myStep(p), who = function (x) { return esc(U.memberName(x)); };
    var buyLocked = !step && SS.poFundsLocked("purchase", S.actor, p);
    var canEdit = p.status === "pending_approval" && (p.created_by === S.actor.id || full() || role() === "manager");
    var canCancel = (p.status === "pending_approval" || p.status === "approved") && (p.created_by === S.actor.id || SS.PO_ROLES.approve.indexOf(role()) >= 0);
    var stage = SS.PO_FLOW.indexOf(p.status); if (p.status === "qa_failed") stage = 3; if (p.status === "declined" || p.status === "cancelled") stage = p.purchased_at ? 2 : 0;
    var showBought = stage >= 2 || step === "purchase", showQA = stage >= 3 || step === "qa", showStock = p.status === "stocked" || step === "stock";
    var rows = (p.lines || []).map(function (l, i) {
      var u = U.ing(l.ingredient_id), short = l.confirmed_qty != null && SS.lineShort(l) > 0;
      var bought = step === "purchase" ? '<input class="in sm" style="width:90px" type="number" min="0" step="any" id="aq' + i + '" value="' + l.qty + '">' : l.actual_qty != null ? SS.qtyFmt(l.actual_qty) : "";
      var cost = step === "purchase" ? '<input class="in sm" style="width:110px" type="number" min="0" step="any" id="ac' + i + '" value="' + (l.est_cost == null ? "" : l.est_cost) + '">' : l.actual_cost != null ? N(l.actual_cost) : "";
      var recv = step === "qa" ? '<input class="in sm" style="width:90px" type="number" min="0" step="any" id="rq' + i + '" value="' + (l.actual_qty || 0) + '">' : l.received_qty != null ? SS.qtyFmt(l.received_qty) : "";
      var pass = step === "qa" ? '<input class="in sm" style="width:90px" type="number" min="0" step="any" id="qq' + i + '" value="' + (l.actual_qty || 0) + '">' : l.passed_qty != null ? SS.qtyFmt(l.passed_qty) : "";
      var qn = step === "qa" ? '<input class="in sm" style="width:130px" id="qn' + i + '" placeholder="note">' : esc(l.qa_note || "");
      var conf = step === "stock" ? '<input class="in sm" style="width:90px" type="number" min="0" step="any" id="cq' + i + '" data-max="' + (l.passed_qty || 0) + '" data-bought="' + (l.actual_qty || 0) + '" value="' + (l.passed_qty || 0) + '">' : l.confirmed_qty != null ? SS.qtyFmt(l.confirmed_qty) + (short ? ' <span class="chip red">short ' + SS.qtyFmt(SS.lineShort(l)) + "</span>" : "") : "";
      return '<tr class="' + (short ? "short" : "") + '"><td><b>' + esc(u.name) + '</b> <span class="small muted">' + esc(u.unit) + '</span></td><td class="num">' + SS.qtyFmt(l.qty) + '</td><td class="num">' + (l.est_cost != null ? N(l.est_cost) : "—") + "</td>" +
        (showBought ? '<td class="num">' + bought + '</td><td class="num">' + cost + "</td>" : "") + (showQA ? '<td class="num">' + recv + '</td><td class="num">' + pass + "</td><td>" + qn + "</td>" : "") + (showStock ? '<td class="num">' + conf + "</td>" : "") + "</tr>";
    }).join("");
    var hist = [];
    hist.push("Raised by <b>" + who(p.created_by) + "</b> " + U.fmtDT(p.raised_at || p.created_at));
    if (p.approval_at) hist.push((p.status === "declined" ? '<span class="down">Rejected</span>' : "Approved") + " by <b>" + who(p.approval_by) + "</b> " + U.fmtDT(p.approval_at) + (p.approval_reason ? " · “" + esc(p.approval_reason) + "”" : ""));
    (p.funds || []).forEach(function (x) {
      var by = "<b>" + esc(x.by_name || U.memberName(x.by)) + "</b> (" + esc(x.by_role || roleName(x.by)) + ")";
      if (x.kind === "disburse") hist.push('<span class="fund-line">Disbursed ' + N(x.amount) + " by " + by + " at " + U.fmtDT(x.at) + " · " + esc(SS.METHOD_LABEL[x.method] || x.method) + " to <b>" + esc(x.to_name || U.memberName(x.to)) + "</b>" + (x.note ? " · “" + esc(x.note) + "”" : "") + "</span>");
      else if (x.kind === "topup") hist.push("Top-up " + N(x.amount) + " by " + by + " at " + U.fmtDT(x.at) + " · " + esc(SS.METHOD_LABEL[x.method] || x.method) + " to <b>" + esc(x.to_name || U.memberName(x.to)) + "</b>" + (x.note ? " · “" + esc(x.note) + "”" : ""));
      else if (x.kind === "change_returned") hist.push("Change returned " + N(x.amount) + " · confirmed by " + by + " at " + U.fmtDT(x.at) + (x.note ? " · “" + esc(x.note) + "”" : ""));
    });
    if (p.disbursed_at && !(p.funds || []).length) hist.push('<span class="fund-line">Disbursed ' + N(p.disbursed_amount) + " by <b>" + who(p.disbursed_by) + "</b> (" + esc(roleName(p.disbursed_by)) + ") at " + U.fmtDT(p.disbursed_at) + " to <b>" + who(p.disbursed_to) + "</b></span>");
    if (p.purchased_at) hist.push("Bought by <b>" + who(p.purchased_by) + "</b> " + U.fmtDT(p.purchased_at) + " · " + N(p.actual_total));
    if (p.qa_at) hist.push("QA " + (p.status === "qa_failed" ? '<span class="down">failed</span>' : "passed") + " by <b>" + who(p.qa_by) + "</b> " + U.fmtDT(p.qa_at) + (p.ncr_id ? ' · <span class="chip red">NCR raised</span>' : ""));
    if (p.stocked_at) hist.push("Confirmed into stock by <b>" + who(p.stocked_by) + "</b> " + U.fmtDT(p.stocked_at) + (p.shortfall ? ' · <span class="chip red">received less than bought</span>' : ""));
    if (p.cancelled_at) hist.push("Cancelled by <b>" + who(p.cancelled_by) + "</b> " + U.fmtDT(p.cancelled_at));
    var tot = SS.poTotals(p.lines);
    var body = poSteps(p) + '<div class="row mb"><span class="chip">📍 ' + esc(bname(p.branch_id)) + "</span><b>" + esc(sup.name || "") + "</b>" + poChip(p.status) + '<span class="grow"></span><span class="small muted">Needed by ' + U.fmtDate(p.expected_date) + "</span></div>" +
      '<table class="t"><tr><th>Item</th><th class="num">Requested</th><th class="num">Est. unit</th>' + (showBought ? '<th class="num">Bought</th><th class="num">Unit cost</th>' : "") + (showQA ? '<th class="num">Received</th><th class="num">Passed QA</th><th>QA note</th>' : "") + (showStock ? '<th class="num">Into stock</th>' : "") + "</tr>" + rows +
      '<tr><td colspan="3" class="right"><b>Estimate ' + N(p.total) + "</b></td>" + (showBought ? '<td colspan="2" class="num"><b id="acttot">' + (p.actual_total != null ? N(p.actual_total) : "") + "</b></td>" : "") + (showQA ? "<td colspan=3></td>" : "") + (showStock ? "<td></td>" : "") + "</tr></table>" +
      (p.note ? '<p class="small"><b>Note:</b> ' + esc(p.note) + "</p>" : "") +
      '<ul class="list-plain small mt8">' + hist.map(function (h) { return "<li>" + h + "</li>"; }).join("") + "</ul>" +
      (p.receipt_photo ? '<div class="mt8"><div class="small muted">Receipt</div><a href="' + p.receipt_photo + '" target="_blank" rel="noopener"><img class="receipt-ph" src="' + p.receipt_photo + '" alt="Receipt photo"></a></div>' : "") +
      fundsCard(p) +
      (step === "approve" ? '<div class="card mt"><h3>✅ Your decision</h3><label class="f">Reason (required to reject)<textarea class="in" id="apr" rows="2" placeholder="e.g. approved for the weekend / buy next week"></textarea></label></div>' : "") +
      (p.status === "pending_approval" && p.created_by === S.actor.id ? '<div class="banner blue mt">Waiting for an Accountant or Manager. You cannot approve your own list.</div>' : "") +
      (step === "purchase" ? '<div class="card mt"><h3>🧾 Purchase made</h3><div class="small muted">Enter what was actually bought and paid. Put 0 for anything not bought.</div>' + '<div class="banner blue mt8" id="fbal"></div>' + '<label class="f mt8">Receipt photo (optional)<input class="in" type="file" accept="image/*" capture="environment" id="rph"></label><img id="rphv" class="receipt-ph mt8" style="display:none" alt=""></div>' : "") +
      (buyLocked ? '<div class="card mt" id="buylock"><h3>🧾 Purchase made</h3><div class="banner amber mt8">🔒 Waiting for funds. Recording the purchase (actual cost + receipt) unlocks once the purchase money is disbursed.</div></div>' : "") +
      (step === "qa" ? '<div class="card mt"><h3>🚚 Receiving QA check (Street Suya QA)</h3><div class="grid4"><label class="f">Storage<select class="in" id="qs"><option value="chilled">Chilled (≤ 5 °C)</option><option value="frozen">Frozen (≤ −15 °C)</option><option value="ambient">Ambient</option></select></label><label class="f">Temperature (°C)<input class="in" id="qt" type="number" step="0.1"></label>' +
        '<label class="f">Packaging intact<select class="in" id="qp"><option value="1">Yes</option><option value="0">No</option></select></label><label class="f">In date / smell OK<select class="in" id="qd"><option value="1">Yes</option><option value="0">No</option></select></label></div><div class="small muted mt8">Passed goods then wait for the Inventory Officer to confirm them into ' + esc(bname(p.branch_id)) + " stock. Anything rejected raises a non-conformance.</div></div>" : "") +
      (step === "stock" ? '<div class="banner blue mt">Count what is physically in the store. Only these quantities enter ' + esc(bname(p.branch_id)) + ' stock (and make direct-sale items sellable). <span id="shortw"></span></div>' : "");
    var foot = '<button class="btn" data-act="close-modal">Close</button>' + (canEdit ? '<button class="btn" id="poedit">Edit list</button>' : "") + (canCancel ? '<button class="btn" id="pocan">Cancel list</button>' : "") +
      (step === "approve" ? '<button class="btn" id="porej" style="color:var(--red-d)">Reject</button><button class="btn green" id="poapr">Approve</button>' : "") +
      (step === "purchase" ? '<button class="btn red" id="pobuy">Save purchase made</button>' : "") +
      (buyLocked ? '<button class="btn red" id="pobuy-locked" disabled title="' + esc(SS.FUNDS_WAIT) + '">Record purchase</button>' : "") +
      (step === "qa" ? '<button class="btn" id="poqf" style="color:var(--red-d)">Fail QA (reject all)</button><button class="btn green" id="poqp">Pass QA</button>' : "") +
      (step === "stock" ? '<button class="btn green" id="postk">Approve into stock</button>' : "");
    var o = U.modal("Purchase list " + esc(p.number), body, foot, "wide");
    fundsWire(p, o);
    // mark this list's alerts read for me
    U.markRead(U.myAlerts().filter(function (a) { return a.ref_id === p.id && !a.read_at; }).map(function (a) { return a.id; }));
    var me = S.actor.full_name || "Staff", aud = function () { return SS.poAudience(all("members"), p.branch_id, S.actor.id); };
    async function save(np, alerts) { np = Object.assign({}, np); delete np.fund_op; await W([{ table: "purchase_orders", row: np }].concat(alerts || [])); U.closeModal(); rerender(); }
    if ($("#poedit", o)) $("#poedit", o).onclick = function () { poEdit(p, false); };
    if ($("#pocan", o)) $("#pocan", o).onclick = async function () { if (!confirm("Cancel purchase list " + p.number + "?")) return;
      await save(Object.assign({}, p, { status: "cancelled", cancelled_by: S.actor.id, cancelled_at: U.nowIso() }), U.alertRows(aud().concat([p.created_by]), p, "cancelled", "Purchase list " + p.number + " cancelled", me + " cancelled " + p.number)); U.toast("Cancelled.", "ok"); };
    function decide(ok) {
      var reason = U.val("#apr", o).trim();
      if (!ok && reason.length < 3) { U.toast("Give a reason for rejecting.", "err"); $("#apr", o).focus(); return; }
      save(Object.assign({}, p, { status: ok ? "approved" : "declined", approval_by: S.actor.id, approval_at: U.nowIso(), approval_reason: reason }),
        U.alertRows(aud().concat([p.created_by]), p, "decision", "Purchase list " + p.number + (ok ? " approved" : " rejected"), me + (ok ? " approved " : " rejected ") + p.number + (reason ? ": " + reason : ""))
          .concat(ok ? U.alertRows(SS.fundAudience(all("members"), S.actor.id), p, "disburse", "Ready to disburse: " + p.number, me + " approved " + p.number + " for " + bname(p.branch_id) + " · est. " + N(p.total) + ". Give the purchase money to the Purchaser.") : []))
        .then(function () { U.toast(ok ? "Approved. The purchaser has been told." : "Rejected. The purchaser has been told.", ok ? "ok" : "err"); });
    }
    if ($("#poapr", o)) $("#poapr", o).onclick = function () { decide(true); };
    if ($("#porej", o)) $("#porej", o).onclick = function () { decide(false); };
    var photo = null;
    if ($("#rph", o)) $("#rph", o).onchange = async function () { var fl = this.files && this.files[0]; if (!fl) return; try { photo = await compressPhoto(fl); $("#rphv", o).src = photo; $("#rphv", o).style.display = "block"; } catch (e) { U.toast(e.message, "err"); } };
    if ($("#pobuy", o)) {
      var upd = function () { var tt = p.lines.reduce(function (a, l, i) { return a + (+U.val("#aq" + i, o) || 0) * (+U.val("#ac" + i, o) || 0); }, 0); $("#acttot", o).textContent = N(tt);
        var fb = $("#fbal", o); if (fb) { var f = SS.poFunds(Object.assign({}, p, { actual_total: tt })); fb.innerHTML = "Money given " + N(f.given) + " − spent " + N(tt) + " = " + (f.overspend > 0 ? '<b class="down">overspent ' + N(f.overspend) + "</b> (the QA Manager records a top-up)" : "<b>change to return " + N(f.change_due) + "</b>"); } };
      $$("[id^=aq],[id^=ac]", o).forEach(function (e) { e.oninput = upd; }); upd();
      $("#pobuy", o).onclick = async function () {
        var ls = p.lines.map(function (l, i) { return Object.assign({}, l, { actual_qty: Math.max(0, +U.val("#aq" + i, o) || 0), actual_cost: U.val("#ac" + i, o) === "" ? null : Math.max(0, +U.val("#ac" + i, o)) }); });
        var cur = get("purchase_orders", p.id) || p, why = SS.poBlock("purchase", S.actor, cur); if (why) return U.toast(why, "err");
        if (!ls.some(function (l) { return l.actual_qty > 0; })) return U.toast("Record at least one item bought (or cancel the list).", "err");
        var tt = SS.poTotals(ls).actual;
        await save(Object.assign({}, p, { status: "purchased", lines: ls, actual_total: tt, purchased_by: S.actor.id, purchased_at: U.nowIso(), receipt_photo: photo || p.receipt_photo || null }),
          U.alertRows(SS.branchRoles(all("members"), p.branch_id, ["qa_manager", "qa_assistant", "inventory_officer", "manager"], S.actor.id).concat([p.created_by]), p, "purchased", "Purchase " + p.number + " bought: QA check on delivery", me + " bought " + p.number + " for " + N(tt) + ". QA checks it on delivery."));
        U.toast("Purchase recorded. QA checks it on delivery.", "ok");
      };
    }
    async function qa(failAll) {
      var data = { storage: U.val("#qs", o), temp: U.val("#qt", o), packaging: U.val("#qp", o) === "1", in_date: U.val("#qd", o) === "1", smell: U.val("#qd", o) === "1", po: p.number };
      var res = SS.qaResult("receiving", data), now = U.nowIso();
      if (res === "fail" && !failAll && !confirm("The receiving check FAILS (temperature / packaging / date). Pass the goods anyway?")) return;
      var ls = p.lines.map(function (l, i) { var rq = Math.max(0, +U.val("#rq" + i, o) || 0); return Object.assign({}, l, { received_qty: rq, passed_qty: failAll ? 0 : Math.min(rq, Math.max(0, +U.val("#qq" + i, o) || 0)), qa_note: U.val("#qn" + i, o) }); });
      var anyPass = ls.some(function (l) { return l.passed_qty > 0; });
      if (!failAll && !anyPass) { if (!confirm("Nothing passed. Record the delivery as FAILED?")) return; failAll = true; }
      var anyFail = failAll || ls.some(function (l) { return l.passed_qty < l.received_qty || l.received_qty < (+l.actual_qty || 0); });
      var st2 = failAll ? "qa_failed" : "qa_passed";
      var chk = { id: SS.uuid(), branch_id: p.branch_id, day: U.today(), at: now, kind: "receiving", data: data, result: failAll ? "fail" : res, ref_id: p.id, note: p.number };
      var ch = [{ table: "qa_checks", row: chk }, { table: "purchase_orders", row: Object.assign({}, p, { status: st2, lines: ls, qa_by: S.actor.id, qa_at: now, qa_check_id: chk.id, ncr_id: anyFail ? p.id + ":ncr" : null }) }];
      if (anyFail) ch.push({ table: "qa_ncrs", row: { id: p.id + ":ncr", branch_id: p.branch_id, check_id: chk.id, kind: "receiving", raised_at: now, status: "open",
        description: "Delivery " + p.number + (failAll ? " failed QA: nothing enters stock. " : " partly rejected at QA. ") + ls.filter(function (l) { return failAll || l.passed_qty < l.received_qty; }).map(function (l) { return U.ing(l.ingredient_id).name + " " + l.passed_qty + "/" + l.received_qty + (l.qa_note ? " (" + l.qa_note + ")" : ""); }).join("; ") } });
      ch = ch.concat(failAll ? U.alertRows(aud().concat([p.created_by]), p, "qa", "Purchase " + p.number + " failed QA", me + " failed " + p.number + " at QA. Non-conformance raised; nothing enters stock.")
        : U.alertRows(SS.branchRoles(all("members"), p.branch_id, ["inventory_officer", "manager"], S.actor.id).concat([p.created_by]), p, "qa", "Purchase " + p.number + " passed QA: confirm into stock", me + " passed " + p.number + " at QA" + (anyFail ? " (part rejected, NCR raised)" : "") + ". Inventory confirms the quantities."));
      await W(ch); U.closeModal(); U.toast(failAll ? "QA failed: NCR raised, nothing enters stock." : "QA passed. Inventory confirms it into stock next.", failAll ? "err" : "ok"); rerender();
    }
    if ($("#poqp", o)) $("#poqp", o).onclick = function () { qa(false); };
    if ($("#poqf", o)) $("#poqf", o).onclick = function () { if (confirm("Fail the whole delivery? Nothing will enter stock.")) qa(true); };
    if ($("#postk", o)) {
      var chkShort = function () { var s = p.lines.filter(function (l, i) { return SS.lineShort(Object.assign({}, l, { confirmed_qty: +U.val("#cq" + i, o) || 0 })) > 0; }); $("#shortw", o).innerHTML = s.length ? '<b class="down">Short: ' + esc(s.map(function (l) { return U.ing(l.ingredient_id).name; }).join(", ")) + " — will be flagged.</b>" : ""; };
      $$("[id^=cq]", o).forEach(function (e) { e.oninput = chkShort; }); chkShort();
      $("#postk", o).onclick = async function () {
        var bad = null, now = U.nowIso();
        var ls = p.lines.map(function (l, i) { var c = Math.max(0, +U.val("#cq" + i, o) || 0); if (c > (+l.passed_qty || 0) + 1e-9) bad = U.ing(l.ingredient_id).name; var nl = Object.assign({}, l, { confirmed_qty: c }); nl.short_qty = SS.lineShort(nl); nl.short = nl.short_qty > 0; return nl; });
        if (bad) return U.toast(bad + ": cannot confirm more than QA passed.", "err");
        var short = SS.poShort(ls);
        var ch = [{ table: "purchase_orders", row: Object.assign({}, p, { status: "stocked", lines: ls, stocked_by: S.actor.id, stocked_at: now, shortfall: short }) }];
        ls.forEach(function (l) { if (l.confirmed_qty > 0) ch.push({ table: "stock_moves", row: { id: p.id + ":purchase:" + l.ingredient_id, branch_id: p.branch_id, ingredient_id: l.ingredient_id, qty: l.confirmed_qty, kind: "purchase", day: U.today(), at: now, ref_id: p.id, unit_cost: l.actual_cost, note: p.number } }); });
        ch = ch.concat(U.alertRows((short ? aud() : []).concat([p.created_by]), p, "stocked", "Purchase " + p.number + " in stock" + (short ? " — SHORT" : ""), me + " confirmed " + p.number + " into " + bname(p.branch_id) + " stock" + (short ? ". Received less than was bought." : ".")));
        await W(ch); U.closeModal(); U.toast(short ? "In stock — shortfall flagged." : "In stock. Direct-sale items are sellable now.", short ? "err" : "ok"); rerender();
      };
    }
  }
  /* ---------- v1.6 purchase money: disburse → (top-up) → change returned (server: suya._push_po_funds) ---------- */
  function lagosLocalNow() { return new Date(Date.now() + 3600e3).toISOString().slice(0, 16); }
  function fromLagosLocal(v) { if (!v) return U.nowIso(); var d = new Date(v + ":00+01:00"); return isNaN(d) ? U.nowIso() : d.toISOString(); }
  function receivers(p) {
    return all("members", function (m) { return m.status === "active" && !m.deleted && m.id !== S.actor.id && (U.isFull(m) || (m.branches || []).indexOf(p.branch_id) >= 0); })
      .sort(function (a, b) { var r = function (m) { return m.id === p.created_by ? 0 : m.role === "purchaser" ? 1 : m.role === "manager" ? 2 : 3; }; return r(a) - r(b) || ((a.full_name || "") < (b.full_name || "") ? -1 : 1); });
  }
  function fundsCard(p) {
    if (["draft", "pending_approval", "declined"].indexOf(p.status) >= 0) return "";
    if (p.status === "cancelled" && !p.disbursed_at) return "";
    var f = SS.poFunds(p), canD = SS.fundCan("disburse", S.actor, p), canT = SS.fundCan("topup", S.actor, p), canC = SS.fundCan("change_returned", S.actor, p);
    var mine = SS.FUND_ROLES.indexOf(role()) >= 0;
    if (!p.disbursed_at && !canD) return p.status === "approved" ? '<div class="banner amber mt" id="fundwait">💵 Waiting for funds: the QA Manager has not disbursed the purchase money yet. The purchase cannot be recorded until she does.</div>' : "";
    var h = '<div class="card mt funds-card"><h3>💵 Purchase money</h3>';
    if (p.disbursed_at) {
      h += '<div class="grid4 mb">' + kpi("Disbursed", N(p.disbursed_amount), esc(U.memberName(p.disbursed_by)) + " (" + esc(roleName(p.disbursed_by)) + ")", "#0EA5E9") + kpi("Top-ups", N(p.topup_total || 0), "", "#7C3AED") +
        kpi("Actually spent", f.spent == null ? "—" : N(f.spent), f.spent == null ? "not bought yet" : "from the purchase", "var(--red)") +
        (f.spent == null ? kpi("Balance", "—", "after the purchase", "#64748B") : f.overspend > 0 ? kpi("Overspent", N(f.overspend), "record a top-up", "var(--red)") :
          kpi("Change to return", N(f.change_due), f.settled ? "settled ✓" : f.returned ? N(f.returned) + " returned so far" : "", f.change_due > 0 ? "#EA580C" : "var(--green)")) + "</div>" +
        '<div class="small" id="fundline">Disbursed <b>' + N(p.disbursed_amount) + "</b> by <b>" + esc(U.memberName(p.disbursed_by)) + "</b> (" + esc(roleName(p.disbursed_by)) + ") at " + U.fmtDT(p.disbursed_at) + " · " +
        esc(SS.METHOD_LABEL[p.disburse_method] || p.disburse_method || "") + " to <b>" + esc(U.memberName(p.disbursed_to)) + "</b>" +
        (f.spent != null ? '<br><span id="fundbal">Given ' + N(f.given) + " − spent " + N(f.spent) + " = " + (f.overspend > 0 ? '<b class="down">overspent ' + N(f.overspend) + "</b>" : "change " + N(Math.max(f.balance, 0)) + (f.returned ? " · returned " + N(f.returned) : "") + (f.settled ? ' · <b class="up">settled ✓</b>' : "")) + "</span>" : "") + "</div>";
    } else h += '<div class="small muted">Approved · nothing disbursed yet. Record the cash or transfer you give the Purchaser for this list.</div>';
    var form = function (kind, title, amt, withTo, btn) {
      return '<div class="fund-form mt8" data-kind="' + kind + '"><b>' + title + '</b><div class="grid4 mt8"><label class="f">Amount (₦)<input class="in" type="number" min="0" step="any" id="fa-' + kind + '" value="' + (amt || "") + '"></label>' +
        '<label class="f">Method<select class="in" id="fm-' + kind + '"><option value="cash">Cash</option><option value="transfer">Transfer</option></select></label>' +
        '<label class="f">Date &amp; time<input class="in" type="datetime-local" id="ft-' + kind + '" value="' + lagosLocalNow() + '"></label>' +
        (withTo ? '<label class="f">Received by<select class="in" id="fw-' + kind + '">' + receivers(p).map(function (m) { return '<option value="' + m.id + '">' + esc(m.full_name || m.email) + " · " + esc(U.ROLE_LABEL[m.role] || m.role) + "</option>"; }).join("") + "</select></label>" : "") +
        '</div><label class="f mt8">Note (optional)<input class="in" id="fn-' + kind + '" maxlength="300" placeholder="e.g. cash from the safe, transfer ref…"></label><div class="right mt8"><button class="btn ' + (kind === "disburse" ? "red" : "") + '" id="fgo-' + kind + '">' + btn + "</button></div></div>";
    };
    if (canD) h += form("disburse", "Disburse funds", p.total, true, "Disburse funds");
    if (canC) h += form("change_returned", "Confirm change returned", f.change_due, false, "Change returned");
    if (canT && f.spent != null && f.overspend > 0) h += form("topup", "Record a top-up (overspent " + N(f.overspend) + ")", f.overspend, true, "Record top-up");
    else if (canT && !f.settled) h += '<div class="right mt8"><button class="btn sm" id="ftopshow">+ Top-up</button></div><div id="ftopbox" style="display:none">' + form("topup", "Record a top-up", "", true, "Record top-up") + "</div>";
    if (mine && !p.disbursed_at && !canD) h += '<div class="small muted mt8">' + esc(SS.fundBlock("disburse", S.actor, p) || "") + "</div>";
    return h + "</div>";
  }
  function fundsWire(p, o) {
    if ($("#ftopshow", o)) $("#ftopshow", o).onclick = function () { $("#ftopbox", o).style.display = "block"; this.style.display = "none"; };
    ["disburse", "topup", "change_returned"].forEach(function (kind) {
      var b = $("#fgo-" + kind, o); if (!b) return;
      b.onclick = async function () {
        var amt = +U.val("#fa-" + kind, o), to = kind === "change_returned" ? null : U.val("#fw-" + kind, o), at = fromLagosLocal(U.val("#ft-" + kind, o));
        var why = SS.fundBlock(kind, S.actor, p, kind === "change_returned" ? null : (to || ""), amt); if (why) return U.toast(why, "err");
        if (new Date(at) > new Date(Date.now() + 600e3)) return U.toast("The time cannot be in the future.", "err");
        var tom = to ? get("members", to) : null, fid = SS.uuid(), me = S.actor.full_name || "Staff", rl = U.ROLE_LABEL[role()] || role();
        var op = { id: fid, kind: kind, amount: amt, method: U.val("#fm-" + kind, o), at: at, to: to, to_name: tom ? (tom.full_name || tom.email) : null, note: U.val("#fn-" + kind, o).trim(), by: S.actor.id, by_name: me, by_role: rl };
        var np = Object.assign({}, p, { fund_op: op, funds: (p.funds || []).concat([op]) });
        if (kind === "disburse") Object.assign(np, { disbursed_amount: amt, disburse_method: op.method, disbursed_at: at, disbursed_by: S.actor.id, disbursed_to: to, disburse_note: op.note });
        if (kind === "topup") np.topup_total = SS.round((+p.topup_total || 0) + amt);
        if (kind === "change_returned") np.change_returned = SS.round((+p.change_returned || 0) + amt);
        var nm = function (n) { return "₦" + Math.round(n).toLocaleString("en-NG"); };
        var al = kind === "disburse" ? U.alertRows([to, p.created_by], p, "funds", "Funds disbursed for " + p.number, me + " (" + rl + ") gave " + nm(amt) + " (" + op.method + ") to " + op.to_name + " for " + p.number + ".")
          : kind === "topup" ? U.alertRows([to], p, "topup-" + fid.slice(0, 8), "Top-up for " + p.number, me + " (" + rl + ") topped up " + nm(amt) + " for " + p.number + ".")
          : U.alertRows([p.disbursed_to], p, "change-" + fid.slice(0, 8), "Change received for " + p.number, me + " (" + rl + ") confirmed " + nm(amt) + " change returned for " + p.number + ".");
        await W([{ table: "purchase_orders", row: np }].concat(al));
        U.closeModal(); U.toast(kind === "disburse" ? "Funds disbursed. " + (op.to_name || "The Purchaser") + " has been alerted." : kind === "topup" ? "Top-up recorded." : "Change returned recorded.", "ok"); rerender();
      };
    });
  }
  window.UI.poOpen = poOpen;

  /* ======================= ALERTS (bell) ======================= */
  function alertsView(main) {
    var list = U.myAlerts(), unread = list.filter(function (a) { return !a.read_at; }).length;
    main.innerHTML = pageH("🔔 Alerts", "Your alerts on this device · they also arrive offline once this till has synced", unread ? '<button class="btn" data-act="al-read-all">Mark all read</button>' : "") +
      '<div class="card" style="padding:0">' + (list.length ? '<ul class="alert-list">' + list.slice(0, 200).map(function (a) {
        var p = a.ref_table === "purchase_orders" ? get("purchase_orders", a.ref_id) : null, ex = a.ref_table === "daily_summaries" ? "🌙" : a.ref_table === "expenses" ? get("expenses", a.ref_id) : null;
        return '<li class="' + (a.read_at ? "" : "unread") + '" data-act="al-open" data-id="' + esc(a.id) + '">' + (a.read_at ? '<span style="width:10px"></span>' : '<span class="dot"></span>') + '<span class="ico">' + (/rejected|failed|SHORT|cancelled|withdrawn/.test(a.title) ? "⛔" : /approved|in stock|paid/.test(a.title) ? "✅" : /QA/.test(a.title) ? "🧪" : a.ref_table === "expenses" ? "💸" : "🧾") + '</span><span class="grow"><div class="ttl">' + esc(a.title) + '</div><div class="small muted">' + esc(a.body) + "</div></span>" +
          '<span class="small muted nowrap">' + (a.branch_id ? esc(bname(a.branch_id)) + " · " : "") + U.fmtDT(a.at) + "<br>" + (p ? poChip(p.status) : "") + (ex ? '<span class="chip ' + ({ pending: "amber", approved: "blue", rejected: "red", paid: "green" }[ex.status] || "") + '">' + esc(SS.EXP_STATUS[ex.status] || ex.status) + "</span>" : "") + "</span></li>"; }).join("") + "</ul>" : '<div style="padding:18px">' + emptyBrand("<b>No alerts yet.</b><br>Purchase lists, expenses and approvals that need you will land here, even offline.", "hero-grill.webp") + "</div>") + "</div>";
  }
  ACT["al-open"] = async function (el) { var a = get("alerts", el.getAttribute("data-id")); if (!a) return; await U.markRead([a.id]);
    if (a.ref_table === "daily_summaries") { S.viewState.dsDay = a.ref_id; return U.go("summaries"); } if (a.ref_table === "purchase_orders") poOpen(a.ref_id); rerender(); if (a.ref_table === "expenses" && window.EXP) window.EXP.open(a.ref_id); };
  ACT["al-read-all"] = async function () { await U.markRead(U.myAlerts().filter(function (a) { return !a.read_at; }).map(function (a) { return a.id; })); rerender(); };
  function poApprovalCard(branchFilter) {
    var pend = all("purchase_orders", function (p) { return p.status === "pending_approval" && (!branchFilter || p.branch_id === branchFilter); }).sort(function (a, b) { return (a.raised_at || "") < (b.raised_at || "") ? -1 : 1; });
    var un = U.myAlerts().filter(function (a) { return !a.read_at; });
    return '<div class="card"><h3>🧾 Purchase lists to approve <span class="chip ' + (pend.length ? "amber" : "green") + '" style="margin-left:auto">' + pend.length + '</span><button class="btn sm" data-act="go" data-v="alerts">🔔 ' + un.length + " unread</button></h3>" +
      (pend.length ? '<table class="t"><tr><th>List</th><th>Branch</th><th>Raised by</th><th>Items</th><th class="num">Estimate</th><th></th></tr>' + pend.map(function (p) {
        var can = SS.poCan("approve", S.actor, p);
        return "<tr><td><b>" + esc(p.number) + '</b><div class="tiny muted">' + U.fmtDT(p.raised_at || p.created_at) + "</div></td><td>" + esc(bname(p.branch_id)) + "</td><td>" + esc(U.memberName(p.created_by)) + '</td><td class="small">' + esc(poItems(p)) + '</td><td class="num">' + N(p.total) + '</td><td><button class="btn sm' + (can ? " green" : "") + '" data-act="po-open" data-id="' + p.id + '">' + (can ? "Approve / reject" : "View") + "</button></td></tr>"; }).join("") + "</table>"
        : '<p class="muted">No purchase list is waiting for approval.</p>') + "</div>";
  }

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
    var ftab = vs("fiTab", "overview"), ftabs = tabsHtml("fiTab", [["overview", "📈 Overview"], ["indirect", "🏢 Indirect expenses"], ["recurring", "🔁 Recurring bills"]], "overview");
    if (ftab !== "overview" && window.EXP) {
      main.innerHTML = pageH("Finance", ftab === "indirect" ? "Overheads: electricity / NEPA, diesel, water, internet, rent, maintenance, cleaning, security, waste, licences, salaries, bank charges. Each one waits for the Accountant's approval." : "Bills that repeat every week or month.",
        '<div class="row">' + (SS.REPORTS.finance.indexOf(role()) >= 0 ? '<button class="btn" data-act="go" data-v="reports">📑 Financial report</button>' : "") + "</div>") + ftabs + (ftab === "indirect" ? window.EXP.indirectHtml() : window.EXP.recurringHtml());
      return;
    }
    var t = U.today(), from = vs("finFrom", t.slice(0, 8) + "01"), to = vs("finTo", t), br = vs("finB", full() ? "" : S.branch);
    if (!full()) br = S.branch;
    var c = costs(), rl = all("recipe_lines");
    var sum = SS.summary({ sales: all("sales"), expenses: all("expenses"), recipeLines: rl, costs: c, branch: br || null, from: from, to: to });
    var days = Object.keys(sum.byDay).sort();
    var shifts = all("shifts", function (s) { return s.status === "closed" && (!br || s.branch_id === br) && s.closed_at && SS.lagosDay(s.closed_at) >= from && SS.lagosDay(s.closed_at) <= to; }).sort(function (a, b) { return a.closed_at < b.closed_at ? 1 : -1; });
    var exps = all("expenses", function (e) { return SS.expTouches(e, br || null) && e.day >= from && e.day <= to && e.status !== "cancelled"; });
    var topups = all("card_txns", function (x) { return x.kind === "topup" && (!br || x.branch_id === br) && x.day >= from && x.day <= to; }).reduce(function (a, x) { return a + +x.amount; }, 0);
    var pl = SS.pnl({ sales: all("sales"), expenses: all("expenses"), purchases: all("purchase_orders"), branch: br || null, from: from, to: to });
    main.innerHTML = pageH("Finance", "Revenue, costs and cash. Profit uses approved expenses (direct incl. purchases, then indirect); recipe COGS is an estimate from draft recipes.",
      '<div class="row">' + (full() ? '<select class="in" style="width:180px" data-change="fin-b">' + branchOpts(br, true) + "</select>" : '<span class="branch-chip">' + esc(bname(br)) + "</span>") +
      '<input class="in" type="date" style="width:160px" value="' + from + '" data-change="fin-from"><span>to</span><input class="in" type="date" style="width:160px" value="' + to + '" data-change="fin-to"><button class="btn" data-act="fin-csv">⬇ Sales CSV</button><button class="btn" data-act="fin-csv-day">⬇ Daily CSV</button></div>') +
      ftabs + (sum.legacy ? '<div class="banner blue">Includes ' + sum.legacy + " sales imported from the old app (recorded prices, no stock or COGS).</div>" : "") +
      (sum.cogsMissing ? '<div class="banner amber">Some ingredients have no cost yet, so COGS is understated. Costs come from QA-passed purchases (or set them in Menu → Ingredients).</div>' : "") +
      '<div class="grid4">' + kpi("Revenue", N(sum.revenue), sum.count + " orders · avg " + N(sum.count ? sum.revenue / sum.count : 0), "var(--red)") + kpi("COGS", N(sum.cogs), "from recipes", "#EA580C") + kpi("Gross profit", N(sum.gross), sum.revenue ? Math.round(100 * sum.gross / sum.revenue) + "% margin" : "", "var(--green)") +
      kpi("Net profit (approved expenses)", N(pl.net), "direct " + N(pl.direct) + " · indirect " + N(pl.indirect) + (pl.pending.length ? " · " + pl.pending.length + " awaiting approval" : ""), pl.net >= 0 ? "#0EA5E9" : "var(--red)") + "</div>" +
      '<div class="grid4 mt">' + kpi("Cash", N(sum.byMethod.cash), "", "#16A34A") + kpi("Transfer", N(sum.byMethod.transfer), "", "#2563EB") + kpi("POS card", N(sum.byMethod.card), "", "#7C3AED") + kpi("Membership card", N(sum.byMethod.member || 0), "card top-ups in period " + N(topups), "var(--yellow)") + "</div>" +
      '<div class="card mt"><h3>📈 Revenue by day</h3>' + (days.length ? bars(days.map(function (d) { return { label: d, short: d.slice(8), v: sum.byDay[d].revenue }; })) : '<p class="muted">No sales in this period.</p>') + "</div>" +
      '<div class="grid2 mt"><div class="card"><h3>📅 Daily</h3><table class="t"><tr><th>Day</th><th class="num">Orders</th><th class="num">Revenue</th><th class="num">COGS</th><th class="num">Expenses</th></tr>' + days.slice().reverse().map(function (d) { var x = sum.byDay[d]; return "<tr><td>" + U.fmtDate(d) + '</td><td class="num">' + x.count + '</td><td class="num">' + N(x.revenue) + '</td><td class="num">' + N(x.cogs) + '</td><td class="num">' + N(x.expenses || 0) + "</td></tr>"; }).join("") + "</table></div>" +
      '<div class="card"><h3>💰 Cash per shift</h3>' + (shifts.length ? '<table class="t"><tr><th>Closed</th><th>Branch · till</th><th>By</th><th class="num">Expected</th><th class="num">Counted</th><th class="num">Variance</th><th></th></tr>' + shifts.map(function (s) {
        return '<tr><td class="small">' + U.fmtDT(s.closed_at) + "</td><td>" + esc(bname(s.branch_id)) + " · " + esc(s.till) + "</td><td>" + esc(U.memberName(s.closed_by)) + '</td><td class="num">' + N(s.expected_cash) + '</td><td class="num">' + N(s.counted_cash) + '</td><td class="num ' + (+s.variance < 0 ? "down" : +s.variance > 0 ? "up" : "") + '">' + N(s.variance) + '</td><td><button class="btn sm" data-act="fin-shift" data-id="' + s.id + '">Print</button></td></tr>'; }).join("") + "</table>" : '<p class="muted">No closed shifts in this period.</p>') + "</div></div>" +
      (window.EXP ? '<div class="mt">' + window.EXP.approvalCard(br || null) + "</div>" : "") +
      '<div class="card mt"><h3>💸 Expenses in this period' + (SS.expCan("direct", S.actor) ? '<button class="btn sm red" style="margin-left:auto" data-act="exp-new" data-k="direct">+ Direct</button>' : "") + (SS.expCan("indirect", S.actor) ? '<button class="btn sm" data-act="exp-new" data-k="indirect">+ Indirect</button>' : "") + "</h3>" + expTable(exps) + "</div>";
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
    all("purchase_orders", function (p) { return p.shortfall && p.stocked_at && p.stocked_at > SS.addDays(t, -7); }).forEach(function (p) { alerts.push(["red", "🧾", "Purchase " + p.number + " (" + bname(p.branch_id) + ") arrived short"]); });
    all("purchase_orders", function (p) { return p.status === "qa_failed" && p.qa_at && p.qa_at > SS.addDays(t, -7); }).forEach(function (p) { alerts.push(["red", "🧪", "Purchase " + p.number + " (" + bname(p.branch_id) + ") failed QA"]); });
    var st0 = st().status();
    var tdAll = cols.reduce(function (a, x) { return { r: a.r + x.td.revenue, n: a.n + x.td.count }; }, { r: 0, n: 0 });
    main.innerHTML = heroBanner({ img: "hero-grill.webp", pos: "center 62%", kicker: "CEO dashboard · Street Suya", sub: "Both branches side by side · today " + U.fmtDate(t) + " · " + (st0.online ? "live (synced " + (st0.lastSync ? U.fmtTime(st0.lastSync) : "—") + ")" : "offline: showing what this device last synced") + ' · this till: <b>' + esc(bname(S.branch)) + "</b>",
        right: '<button class="btn yellow" data-act="go" data-v="summaries">🌙 Daily summaries</button><button class="btn yellow" data-act="go" data-v="reports">📑 Reports</button><button class="btn yellow" data-act="go" data-v="finance">Finance →</button>',
        stats: cols.map(function (x) { return [esc(x.b.name) + " today", N(x.td.revenue), x.td.count + " order" + (x.td.count === 1 ? "" : "s")]; }).concat([["Both branches", N(tdAll.r), tdAll.n + " order" + (tdAll.n === 1 ? "" : "s")]]) }) +
      '<div class="grid2">' + cols.map(function (x) {
        return '<div class="card branch-col" style="border-top:6px solid ' + x.col + '"><h3>📍 ' + esc(x.b.name) + (x.b.is_central ? ' <span class="chip black">central store</span>' : "") + '<span class="chip ' + (x.shiftsOpen ? "green" : "") + '">' + (x.shiftsOpen ? x.shiftsOpen + " till(s) open" : "closed") + "</span></h3>" +
          '<div class="grid3">' + kpi("Today", N(x.td.revenue), x.td.count + " orders", x.col) + kpi("This month", N(x.mo.revenue), x.mo.count + " orders", x.col) + kpi("Gross profit (month)", N(x.mo.gross), "COGS " + N(x.mo.cogs) + (x.mo.legacy ? " · " + x.mo.legacy + " imported sales have no cost data" : ""), "var(--green)") +
          kpi("Avg ticket today", N(x.td.count ? x.td.revenue / x.td.count : 0), "", "#0EA5E9") + kpi("Stock value", N(x.sv), x.low.length + " low", "#7C3AED") + kpi("QA today", x.qaDone + "/" + SS.DAILY_REQUIRED.length, x.qaFail ? '<span class="down">' + x.qaFail + " failed</span>" : "checks done", x.qaFail ? "var(--red)" : "var(--green)") + "</div>" +
          '<div class="small muted mt8">Today: cash ' + N(x.td.byMethod.cash) + " · transfer " + N(x.td.byMethod.transfer) + " · POS " + N(x.td.byMethod.card) + " · member " + N(x.td.byMethod.member || 0) + "</div></div>"; }).join("") + "</div>" +
      (window.V15 ? window.V15.ceoCard() : "") +
      '<div class="mt">' + poApprovalCard(null) + "</div>" + (window.EXP ? '<div class="mt">' + window.EXP.approvalCard(null) + "</div>" : "") +
      '<div class="grid2 mt"><div class="card"><h3>📊 Last 14 days</h3><div class="bars" style="height:170px">' + days.map(function (d, i) {
        var mx = Math.max.apply(null, daily[0].concat(daily[1] || [], [1]));
        return '<div class="b"><div class="duo">' + daily.map(function (arr, k) { return '<i title="' + esc(cols[k].b.name + " " + d + ": " + N(arr[i])) + '" style="height:' + Math.max(1, 100 * arr[i] / mx) + "%;background:" + cols[k].col + ';border-radius:4px 4px 0 0"></i>'; }).join("") + "</div></div>"; }).join("") +
        '</div><div class="bars-x">' + days.map(function (d) { return "<span>" + d.slice(8) + "</span>"; }).join("") + '</div><div class="legend">' + cols.map(function (x) { return '<span><i style="background:' + x.col + '"></i>' + esc(x.b.name) + "</span>"; }).join("") + "</div></div>" +
      '<div class="card"><h3>⏰ Today by hour</h3><div class="bars" style="height:170px">' + hours.map(function (h) {
        var mx = Math.max.apply(null, hourly.map(function (o) { return Math.max.apply(null, Object.keys(o).map(function (k) { return o[k]; }).concat([1])); }));
        return '<div class="b"><div class="duo">' + hourly.map(function (o, k) { return '<i title="' + esc(cols[k].b.name + " " + h + ":00 " + N(o[h] || 0)) + '" style="height:' + Math.max(1, 100 * (o[h] || 0) / mx) + "%;background:" + cols[k].col + ';border-radius:4px 4px 0 0"></i>'; }).join("") + "</div></div>"; }).join("") +
        '</div><div class="bars-x">' + hours.map(function (h) { return "<span>" + h + "</span>"; }).join("") + '</div><div class="legend">' + cols.map(function (x) { return '<span><i style="background:' + x.col + '"></i>' + esc(x.b.name) + "</span>"; }).join("") + "</div></div></div>" +
      '<div class="grid2 mt"><div class="card"><h3>🏆 Top items — last 30 days</h3><table class="t"><tr><th>#</th><th>Item</th><th class="num">Qty</th><th class="num">Revenue</th></tr>' + both.topItems.slice(0, 10).map(function (it, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.name) + '</td><td class="num">' + it.qty + '</td><td class="num"><b>' + N(it.revenue) + "</b></td></tr>"; }).join("") + "</table>" + (both.topItems.length ? "" : emptyBrand("<b>No sales in the last 30 days yet.</b><br>Best sellers show up here as the tills ring up orders.", "jollof-shawarma.webp")) + "</div>" +
      '<div class="card"><h3>🔔 Alerts <span class="chip ' + (alerts.length ? "red" : "green") + '" style="margin-left:auto">' + alerts.length + "</span></h3>" + (alerts.length ? '<ul class="list-plain">' + alerts.slice(0, 14).map(function (a) { return '<li><span style="font-size:18px">' + a[1] + '</span><span class="grow">' + esc(a[2]) + '</span><span class="chip ' + a[0] + '">' + (a[0] === "red" ? "act" : "watch") + "</span></li>"; }).join("") + "</ul>" : emptyBrand("<b>All clear.</b><br>Nothing needs your attention at either branch.", "suya-paper.webp")) + "</div></div>";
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
  // Product editing (v1.2): Managers + Admin/CEO/Accountant add/edit menu items, stock items and recipes, and switch them on/off
  // (never deleted). The server enforces the same rule (suya._allowed + suya._menu_check) and logs every change (suya.menu_changes).
  function canEditMenu() { return full() || role() === "manager"; }
  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "item"; }
  var UNITS = ["kg", "g", "L", "ml", "pcs", "bag", "crate", "bottle", "pack", "portion"];
  function unitOpts(sel) { var l = UNITS.indexOf(sel) < 0 && sel ? UNITS.concat([sel]) : UNITS; return l.map(function (u) { return "<option" + (u === (sel || "pcs") ? " selected" : "") + ">" + esc(u) + "</option>"; }).join(""); }
  function photoSrc(p) { return U.photoSrc(p); }
  function catOpts(sel) { return all("categories").sort(function (a, b) { return a.sort - b.sort; }).map(function (c) { return '<option value="' + c.id + '"' + (c.id === sel ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join(""); }
  function usedBy(ingId) {
    var direct = all("menu_items", function (m) { return m.item_type === "direct" && m.stock_item_id === ingId; });
    var rec = all("recipe_lines", function (r) { return r.ingredient_id === ingId; }).map(function (r) { return get("menu_items", r.menu_item_id); }).filter(Boolean);
    var seen = {}, out = []; direct.concat(rec).forEach(function (m) { if (!seen[m.id]) { seen[m.id] = 1; out.push(m); } }); return out;
  }
  var FIELD = { name: "Name", variant: "Size", description: "Description", category_id: "Category", price: "Price", item_type: "Type", stock_item_id: "Stock item", photo: "Photo", active: "On sale",
    unit: "Unit", kind: "Kind", cost: "Cost", qty: "Qty", ingredient_id: "Stock item", menu_item_id: "Item", deleted: "Removed", colour: "Colour", recipe_needs_review: "Recipe draft", needs_review: "Draft" };
  function fmtVal(k, v) {
    if (v == null || v === "") return "—";
    if (k === "price" || k === "cost") return N(v);
    if (k === "category_id") { var c = get("categories", v); return c ? c.name : v; }
    if (k === "stock_item_id" || k === "ingredient_id") return U.ing(v).name || v;
    if (k === "active") return v ? "on" : "off";
    if (k === "item_type") return v === "direct" ? "direct-sale" : "made";
    return String(v).length > 40 ? String(v).slice(0, 40) + "…" : String(v);
  }
  function menu(main) {
    var tab = vs("mnTab", "items"), cats = all("categories").sort(function (a, b) { return a.sort - b.sort; }), ed = canEditMenu();
    if (tab === "log" && !ed) tab = S.viewState.mnTab = "items";
    var btn = !ed ? "" : tab === "items" ? '<button class="btn red" data-act="mi-edit">+ New menu item</button>' : tab === "ingredients" ? '<button class="btn red" data-act="ing-edit">+ New stock item</button>' : "";
    var head = pageH("Menu, recipes & stock items", "One price list for both branches. " + (ed ? "Managers, Admin, CEO and Accountant add and edit items; every change is logged." : "Read-only for your role."), btn) +
      tabsHtml("mnTab", [["items", "Menu items"], ["recipes", "Recipes"], ["ingredients", "Stock items"]].concat(ed ? [["log", "Change log"]] : []));
    if (tab === "items") {
      var oh = U.branchOnHand(S.branch), showOff = vs("mnOff", false), nOff = all("menu_items", function (m) { return m.active === false; }).length;
      main.innerHTML = head + '<div class="banner blue">🥤 <span><b>Direct-sale</b> items (drinks and anything resold as-is) take 1 from their own stock item per sale and show “Out of stock” at 0. <b>Made</b> items follow their recipe. <b>86</b> marks an item unavailable at ' + esc(bname(S.branch)) + " only. <b>Switched-off</b> items leave the POS but stay in past sales.</span></div>" +
        (nOff ? '<label class="row small mb"><input type="checkbox" data-change="mn-off"' + (showOff ? " checked" : "") + "> Show " + nOff + " switched-off item" + (nOff > 1 ? "s" : "") + "</label>" : "") + cats.map(function (c) {
        var items = all("menu_items", function (m) { return m.category_id === c.id && (showOff || m.active !== false); }).sort(function (a, b) { return a.sort - b.sort; });
        return '<div class="card mb"><h3><span class="dotc" style="background:' + c.colour + '"></span>' + esc(c.name) + '</h3><table class="t"><tr><th style="width:70px"></th><th>Item</th><th>Sold as</th><th class="num">Price</th><th>On sale</th><th>At ' + esc(bname(S.branch)) + '</th><th></th></tr>' + items.map(function (m) {
          var direct = m.item_type === "direct" && m.stock_item_id, n86 = U.is86(m.id), q = direct ? (oh[m.stock_item_id] || 0) : null;
          return '<tr data-mi="' + esc(m.id) + '"' + (m.active === false ? ' class="muted"' : "") + "><td>" + (m.photo ? '<img class="thumb" src="' + esc(photoSrc(m.photo)) + '" alt="">' : '<span class="thumb e">🍢</span>') + "</td><td><b>" + esc(SS.itemLabel(m)) + '</b><div class="tiny muted">' + esc(m.description) + "</div></td><td>" +
            (direct ? '<span class="chip blue">Direct-sale</span> <span class="small">' + esc(U.ing(m.stock_item_id).name) + "</span>" : '<span class="chip">Made · recipe</span>') + '</td><td class="num">' + (m.price == null ? '<span class="chip red">not set</span>' : N(m.price)) + "</td><td>" + (m.active !== false ? '<span class="chip green">on</span>' : '<span class="chip">off</span>') + "</td><td>" +
            (m.active === false ? "" : n86 ? '<span class="chip black">86 · unavailable</span>' : direct ? (q > 0 ? '<span class="chip green">' + SS.qtyFmt(q) + " in stock</span>" : '<span class="chip red">out of stock</span>') : '<span class="chip green">available</span>') +
            '</td><td class="nowrap">' + (ed ? '<button class="btn sm red" data-act="mi-edit" data-id="' + m.id + '">Edit</button> ' + (m.active !== false ? '<button class="btn sm" data-act="mi-86" data-id="' + m.id + '">' + (n86 ? "Back on" : "86") + "</button> " : "") + '<button class="btn sm" data-act="mi-toggle" data-id="' + m.id + '">' + (m.active !== false ? "Switch off" : "Switch on") + "</button>" : "") + "</td></tr>"; }).join("") +
          (items.length ? "" : '<tr><td colspan="7" class="muted small">No items in this category yet.</td></tr>') + "</table></div>"; }).join("");
    } else if (tab === "recipes") {
      var items = all("menu_items", function (m) { return m.active !== false; }).sort(function (a, b) { return (a.category_id + a.sort) < (b.category_id + b.sort) ? -1 : 1; }), rl = all("recipe_lines"), c = costs();
      var nr = rl.filter(function (r) { return r.needs_review; }).length;
      main.innerHTML = head + (nr ? '<div class="banner amber">' + nr + " recipe lines are drafts (my estimates). Check each item's quantities and save it to mark it reviewed.</div>" : '<div class="banner green">All recipes reviewed.</div>') +
        '<div class="card"><table class="t"><tr><th>Item</th><th>Uses per portion</th><th class="num">Cost / portion</th><th class="num">Price</th><th class="num">Margin</th><th></th></tr>' + items.map(function (m) {
          var direct = m.item_type === "direct" && m.stock_item_id;
          var lines = direct ? [{ ingredient_id: m.stock_item_id, qty: 1 }] : rl.filter(function (r) { return r.menu_item_id === m.id; }), cost = 0, miss = false;
          lines.forEach(function (r) { if (c[r.ingredient_id] == null) miss = true; else cost += r.qty * c[r.ingredient_id]; });
          var review = !direct && lines.some(function (r) { return r.needs_review; });
          return "<tr><td><b>" + esc(SS.itemLabel(m)) + "</b>" + (direct ? ' <span class="chip blue">direct</span>' : review ? ' <span class="chip amber">draft</span>' : ' <span class="chip green">reviewed</span>') + '</td><td class="small">' + lines.map(function (r) { var i = U.ing(r.ingredient_id); return SS.qtyFmt(r.qty, i.unit) + " " + esc(i.name); }).join(" · ") +
            '</td><td class="num">' + (lines.length ? (miss ? '<span class="muted" title="Some ingredient costs unknown">≥ </span>' : "") + N(cost) : "") + '</td><td class="num">' + (m.price != null ? N(m.price) : "—") + '</td><td class="num">' + (m.price && !miss && lines.length ? Math.round(100 * (m.price - cost) / m.price) + "%" : "") + "</td><td>" + (ed ? '<button class="btn sm" data-act="mi-edit" data-id="' + m.id + '">Edit</button>' : "") + "</td></tr>"; }).join("") + "</table></div>";
    } else if (tab === "ingredients") {
      var ings = all("ingredients").sort(function (a, b) { return ((a.active === false) - (b.active === false)) || (a.sort || 0) - (b.sort || 0); }), cc = costs();
      main.innerHTML = head + '<div class="small muted mb">Stock items are what the stores hold: ingredients for made items and the bottles/packs sold as direct-sale items. Unit cost comes from the latest stocked purchase; until then the manual cost is used.</div><div class="card"><table class="t"><tr><th>Stock item</th><th>Unit</th><th>Category</th><th class="num">Manual cost</th><th class="num">Cost used</th><th>Used by</th><th></th></tr>' + ings.map(function (i) {
        var ub = usedBy(i.id);
        return "<tr" + (i.active === false ? ' class="muted"' : "") + "><td><b>" + esc(i.name) + "</b>" + (i.needs_review ? ' <span class="chip amber">draft</span>' : "") + (i.active === false ? ' <span class="chip">off</span>' : "") + "</td><td>" + esc(i.unit) + '</td><td class="small">' + esc(SS.ingCategory(i)) + '</td><td class="num">' + (i.cost != null ? N(i.cost) : "—") + '</td><td class="num">' + (cc[i.id] != null ? N(cc[i.id]) : "—") + '</td><td class="small">' + (ub.length ? esc(ub.slice(0, 3).map(SS.itemLabel).join(", ")) + (ub.length > 3 ? " +" + (ub.length - 3) : "") : '<span class="muted">—</span>') +
          '</td><td class="nowrap">' + (ed ? '<button class="btn sm" data-act="ing-edit" data-id="' + i.id + '">Edit</button>' : "") + "</td></tr>"; }).join("") + "</table></div>";
    } else {
      var log = all("menu_changes").sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 300);
      var TBL = { menu_items: "Menu item", ingredients: "Stock item", recipe_lines: "Recipe", categories: "Category" }, AC = { create: "green", edit: "blue", archive: "", restore: "green", remove: "red" };
      main.innerHTML = head + '<div class="small muted mb">Every product change by anyone, as recorded by the server (who, when, old → new). Changes made offline appear here once they sync.</div><div class="card"><table class="t"><tr><th>When</th><th>Who</th><th>What</th><th>Change</th><th class="num">Old price</th><th class="num">New price</th></tr>' +
        (log.length ? log.map(function (x) {
          var ch = x.changes || {}, det = Object.keys(ch).filter(function (k) { return k !== "id" && k !== "menu_item_id" && (k !== "price" || x.tbl !== "menu_items"); }).map(function (k) { var v = ch[k]; return "<b>" + esc(FIELD[k] || k) + "</b> " + (v && "old" in v ? esc(fmtVal(k, v.old)) + " → " : "") + esc(fmtVal(k, v && v.new)); }).join(" · ");
          return '<tr><td class="small nowrap">' + esc(U.fmtDT(x.at)) + "</td><td>" + esc(x.actor_name || U.memberName(x.actor)) + '<div class="tiny muted">' + esc(U.ROLE_LABEL[x.actor_role] || x.actor_role || "") + "</div></td><td><b>" + esc(x.item_name) + '</b><div class="tiny muted">' + esc(TBL[x.tbl] || x.tbl) + '</div></td><td class="small"><span class="chip ' + (AC[x.action] || "") + '">' + esc(x.action) + "</span> " + det +
            '</td><td class="num">' + (x.tbl === "menu_items" && ch.price ? (x.old_price != null ? N(x.old_price) : "—") : "") + '</td><td class="num">' + (x.tbl === "menu_items" && ch.price ? (x.new_price != null ? N(x.new_price) : "—") : "") + "</td></tr>"; }).join("") : '<tr><td colspan="6" class="muted">No changes yet.</td></tr>') + "</table></div>";
    }
  }
  CHANGE["mn-off"] = function (el) { S.viewState.mnOff = el.checked; rerender(); };
  ACT["mi-86"] = async function (el) {
    var m = get("menu_items", el.getAttribute("data-id")), id = S.branch + ":" + m.id, cur = get("menu_availability", id), on = !(cur && cur.unavailable);
    if (!is("manager")) return U.toast("Only managers mark items unavailable.", "err");
    await W([{ table: "menu_availability", row: { id: id, branch_id: S.branch, menu_item_id: m.id, unavailable: on, note: "" } }, act("menu", SS.itemLabel(m) + (on ? " marked 86 (unavailable)" : " back on sale") + " at " + bname(S.branch), m.id)]);
    U.toast(SS.itemLabel(m) + (on ? " is 86 at " : " is back on sale at ") + bname(S.branch) + ".", "ok"); rerender();
  };
  ACT["mi-toggle"] = async function (el) {
    if (!canEditMenu()) return U.toast("Only managers (and Admin, CEO, Accountant) edit products.", "err");
    var m = get("menu_items", el.getAttribute("data-id")), on = m.active === false;
    if (!on && !confirm("Switch off " + SS.itemLabel(m) + "? It leaves the POS at both branches (past sales keep it). You can switch it back on any time.")) return;
    await W([{ table: "menu_items", row: Object.assign({}, m, { active: on }) }, act("menu", SS.itemLabel(m) + (on ? " switched back on" : " switched off (removed from the POS)"), m.id)]);
    U.toast(SS.itemLabel(m) + (on ? " is back on the POS." : " is switched off."), "ok"); rerender();
  };
  ACT["mi-edit"] = function (el) {
    if (!canEditMenu()) return U.toast("Only managers (and Admin, CEO, Accountant) edit products.", "err");
    var id = el.getAttribute("data-id"), isNew = !id, cats = all("categories").sort(function (a, b) { return a.sort - b.sort; });
    var m = isNew ? { id: "mi-" + SS.uuid().slice(0, 8), name: "", variant: "", description: "", category_id: vs("mnLastCat", (cats[0] || {}).id), price: null, active: true, item_type: "made", stock_item_id: null, photo: null,
      sort: Math.max.apply(null, all("menu_items").map(function (x) { return +x.sort || 0; }).concat([0])) + 1, recipe_needs_review: false } : Object.assign({}, get("menu_items", id));
    var orig = Object.assign({}, m), lines = isNew ? [] : all("recipe_lines", function (r) { return r.menu_item_id === m.id; }).map(function (r) { return Object.assign({}, r); }), removed = [], photo = m.photo || null;
    var direct = m.item_type === "direct";
    var o = U.modal(isNew ? "New menu item" : "Edit — " + esc(SS.itemLabel(m)),
      '<div class="grid2"><label class="f">Name<input class="in" id="mn" maxlength="80" value="' + esc(m.name) + '"></label><label class="f">Size / variant (optional)<input class="in" id="mv" maxlength="40" value="' + esc(m.variant || "") + '" placeholder="e.g. Half, 50cl"></label>' +
      '<label class="f">Category<select class="in" id="mc">' + catOpts(m.category_id) + '<option value="__new">➕ New category…</option></select><input class="in mt8" id="mcn" maxlength="40" placeholder="New category name" style="display:none"></label>' +
      '<label class="f">Price (₦) — both branches<input class="in" id="mp" type="number" min="0" step="50" inputmode="numeric" value="' + (m.price == null ? "" : +m.price) + '" placeholder="empty = Price needed" style="font-weight:800"></label></div>' +
      '<label class="f mt">Description (shown on the POS tile)<input class="in" id="md" maxlength="300" value="' + esc(m.description || "") + '"></label>' +
      '<div class="row mt" style="gap:14px;align-items:center"><div id="mph" style="width:96px;height:72px;flex:none"></div><div class="grow"><div class="small"><b>Photo</b></div><input type="file" accept="image/*" id="mpf" class="small"><div class="tiny muted">Resized on this device; works offline.</div></div><button class="btn sm" id="mpr" type="button">Remove photo</button></div>' +
      '<div class="mt"><div class="small"><b>How it is sold</b></div><label class="row mt8"><input type="radio" name="mt" value="made"' + (direct ? "" : " checked") + '> <span><b>Made</b> — cooked/assembled here; each sale takes its recipe out of stock.</span></label>' +
      '<label class="row mt8"><input type="radio" name="mt" value="direct"' + (direct ? " checked" : "") + '> <span><b>Direct-sale</b> — resold as-is (drinks, packaged items); 1 stock item per sale, sellable while in stock.</span></label></div>' +
      '<div id="mdirect" class="mt"><div class="grid2"><label class="f">Stock item<select class="in" id="msi"><option value="__new">➕ New stock item (same name)</option>' + ingOpts(m.stock_item_id) + '</select></label><label class="f" id="msuw">Unit of the new stock item<select class="in" id="msu">' + unitOpts("pcs") + "</select></label></div></div>" +
      '<div id="mmade" class="mt"><div class="small"><b>Recipe</b> — stock used for ONE portion. Saving marks it reviewed.</div><div id="rl"></div><button class="btn sm mt8" id="radd" type="button">+ Recipe line</button></div>' +
      '<label class="row small mt"><input type="checkbox" id="ma"' + (m.active !== false ? " checked" : "") + "> On sale (shown on the POS at both branches)</label>",
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="mok">' + (isNew ? "Add item" : "Save changes") + "</button>", "wide");
    function drawPhoto() { $("#mph", o).innerHTML = photo ? '<img src="' + esc(photoSrc(photo)) + '" style="width:96px;height:72px;object-fit:cover;border-radius:10px">' : '<span class="thumb e" style="width:96px;height:72px">🍢</span>'; $("#mpr", o).style.display = photo ? "" : "none"; }
    function typeNow() { return ($$("[name=mt]", o).filter(function (x) { return x.checked; })[0] || {}).value || "made"; }
    function drawType() { var d = typeNow() === "direct"; $("#mdirect", o).style.display = d ? "" : "none"; $("#mmade", o).style.display = d ? "none" : ""; $("#msuw", o).style.display = U.val("#msi", o) === "__new" ? "" : "none"; }
    function drawLines() {
      $("#rl", o).innerHTML = lines.map(function (l, i) {
        return '<div class="row mt8" data-line="' + i + '"><select class="in" data-i="' + i + '" style="flex:1">' + (l.ingredient_id ? "" : '<option value="">Pick a stock item…</option>') + ingOpts(l.ingredient_id) + '<option value="__new"' + (l.ingredient_id === "__new" ? " selected" : "") + '>➕ New stock item…</option></select>' +
          (l.ingredient_id === "__new" ? '<input class="in" style="width:170px" data-nn="' + i + '" placeholder="Stock item name" value="' + esc(l.new_name || "") + '"><select class="in" style="width:90px" data-nu="' + i + '">' + unitOpts(l.new_unit || "kg") + "</select>" : "") +
          '<input class="in" style="width:110px" type="number" step="any" min="0" data-q="' + i + '" value="' + (l.qty || "") + '" placeholder="qty"><span class="small muted" style="width:44px">' + esc(l.ingredient_id === "__new" ? (l.new_unit || "kg") : U.ing(l.ingredient_id).unit || "") + '</span><button class="btn sm" type="button" data-rm="' + i + '">✕</button></div>'; }).join("") || '<div class="small muted mt8">No recipe lines yet.</div>';
      $$("[data-i]", o).forEach(function (e) { e.onchange = function () { var k = +e.getAttribute("data-i"), l = lines[k]; if (l.id && l.ingredient_id !== e.value) { removed.push(l); lines[k] = l = { ingredient_id: e.value, qty: l.qty }; } l.ingredient_id = e.value; drawLines(); }; });
      $$("[data-q]", o).forEach(function (e) { e.oninput = function () { lines[+e.getAttribute("data-q")].qty = e.value === "" ? null : +e.value; }; });
      $$("[data-nn]", o).forEach(function (e) { e.oninput = function () { lines[+e.getAttribute("data-nn")].new_name = e.value; }; });
      $$("[data-nu]", o).forEach(function (e) { e.onchange = function () { lines[+e.getAttribute("data-nu")].new_unit = e.value; drawLines(); }; });
      $$("[data-rm]", o).forEach(function (e) { e.onclick = function () { var l = lines.splice(+e.getAttribute("data-rm"), 1)[0]; if (l.id) removed.push(l); drawLines(); }; });
    }
    drawPhoto(); drawLines(); drawType();
    $$("[name=mt]", o).forEach(function (r) { r.onchange = drawType; }); $("#msi", o).onchange = drawType;
    $("#mc", o).onchange = function () { $("#mcn", o).style.display = U.val("#mc", o) === "__new" ? "" : "none"; };
    $("#radd", o).onclick = function () { lines.push({ ingredient_id: "", qty: null }); drawLines(); };
    $("#mpr", o).onclick = function () { photo = null; $("#mpf", o).value = ""; drawPhoto(); };
    $("#mpf", o).onchange = async function () {
      var f = this.files && this.files[0]; if (!f) return;
      try { photo = await squarePhoto(f); drawPhoto(); } catch (e) { U.toast(e.message || "Could not read that photo.", "err"); }
    };
    if (direct && !m.stock_item_id) $("#msi", o).value = "__new";
    if (!direct && m.stock_item_id) $("#msi", o).value = m.stock_item_id;
    $("#mok", o).onclick = async function () {
      var name = U.val("#mn", o).trim(), variant = U.val("#mv", o).trim(), cid = U.val("#mc", o), price = U.num("#mp", o), t = typeNow(), ch = [], newIngs = {};
      if (!name) return U.toast("Give the item a name.", "err");
      if (price != null && !(price > 0)) return U.toast("Price must be above ₦0 (or leave it empty for “Price needed”).", "err");
      if (price != null && price > 10000000) return U.toast("That price looks wrong.", "err");
      if (cid === "__new") {
        var cn = U.val("#mcn", o).trim(); if (!cn) return U.toast("Name the new category.", "err");
        var ex = all("categories", function (c) { return c.name.toLowerCase() === cn.toLowerCase(); })[0];
        if (ex) cid = ex.id; else {
          cid = "cat-" + slug(cn) + "-" + SS.uuid().slice(0, 4);
          ch.push({ table: "categories", row: { id: cid, name: cn, colour: U.PALETTE[all("categories").length % U.PALETTE.length], sort: Math.max.apply(null, all("categories").map(function (c) { return +c.sort || 0; }).concat([0])) + 1 } });
        }
      }
      var label = name + (variant ? " (" + variant + ")" : ""), sid = m.stock_item_id || null;
      if (t === "direct") {
        sid = U.val("#msi", o);
        if (sid === "__new") { sid = "ing-" + slug(name + " " + variant) + "-" + SS.uuid().slice(0, 4); ch.push({ table: "ingredients", row: { id: sid, name: label, unit: U.val("#msu", o), kind: "direct-sale", cost: null, active: true, needs_review: false, sort: 90 } }); }
        else if (!sid) return U.toast("Pick the stock item it is sold from.", "err");
      } else {
        var seen = {};
        for (var i = 0; i < lines.length; i++) {
          var l = lines[i];
          if (!l.ingredient_id) return U.toast("Pick a stock item on every recipe line (or remove the empty line).", "err");
          if (!(+l.qty > 0)) return U.toast("Every recipe line needs a quantity above 0.", "err");
          if (l.ingredient_id === "__new") {
            var nn = (l.new_name || "").trim(); if (!nn) return U.toast("Name the new stock item on the recipe line.", "err");
            var exi = all("ingredients", function (x) { return x.name.toLowerCase() === nn.toLowerCase(); })[0];
            if (exi) l.ingredient_id = exi.id; else {
              var nid = newIngs[nn.toLowerCase()] || ("ing-" + slug(nn) + "-" + SS.uuid().slice(0, 4));
              if (!newIngs[nn.toLowerCase()]) { newIngs[nn.toLowerCase()] = nid; ch.push({ table: "ingredients", row: { id: nid, name: nn, unit: l.new_unit || "kg", kind: "other", cost: null, active: true, needs_review: false, sort: 95 } }); }
              l.ingredient_id = nid;
            }
          }
          if (seen[l.ingredient_id]) return U.toast("Each stock item appears once in a recipe.", "err");
          seen[l.ingredient_id] = 1;
        }
      }
      var row = Object.assign({}, m, { name: name, variant: variant, description: U.val("#md", o).trim(), category_id: cid, price: price, item_type: t, stock_item_id: t === "direct" ? sid : (m.stock_item_id || null),
        photo: photo, active: $("#ma", o).checked, recipe_needs_review: t === "made" ? false : !!m.recipe_needs_review, deleted: false });
      ch.push({ table: "menu_items", row: row });
      if (t === "made") {
        removed.forEach(function (l) { ch.push({ table: "recipe_lines", row: Object.assign({}, l, { deleted: true }) }); });
        lines.forEach(function (l) { ch.push({ table: "recipe_lines", row: { id: l.id || "rl-" + m.id.replace(/^mi-/, "") + "--" + l.ingredient_id.replace(/^ing-/, "") + "-" + SS.uuid().slice(0, 4), menu_item_id: m.id, ingredient_id: l.ingredient_id, qty: +l.qty, needs_review: false, deleted: false } }); });
      }
      var what = isNew ? "New menu item " + label + (price != null ? " at " + N(price) : "") : (+orig.price || null) !== (price || null) ? label + " price " + (orig.price == null ? "set to " : N(orig.price) + " → ") + (price == null ? "cleared" : N(price)) : label + " edited";
      ch.push(act(isNew ? "menu" : (+orig.price || null) !== (price || null) ? "price" : "menu", what, m.id));
      S.viewState.mnLastCat = cid;
      await W(ch); U.closeModal(); U.toast(isNew ? label + " added." : "Saved.", "ok"); rerender();
    };
  };
  // square, small JPEG for a menu tile (≈ 400×400, < 120 KB) — the photo syncs to every till
  function squarePhoto(file) {
    return new Promise(function (res, rej) {
      var rd = new FileReader();
      rd.onload = function () {
        var im = new Image();
        im.onload = function () {
          var s = Math.min(im.width, im.height), cv = document.createElement("canvas"); cv.width = cv.height = Math.min(400, s);
          cv.getContext("2d").drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, cv.width, cv.height);
          var q = 0.8, out = cv.toDataURL("image/jpeg", q); while (out.length > 160000 && q > 0.3) { q -= 0.1; out = cv.toDataURL("image/jpeg", q); }
          res(out);
        };
        im.onerror = function () { rej(new Error("That file is not a photo.")); }; im.src = rd.result;
      };
      rd.onerror = function () { rej(rd.error); }; rd.readAsDataURL(file);
    });
  }
  ACT["ing-edit"] = function (el) {
    if (!canEditMenu()) return U.toast("Only managers (and Admin, CEO, Accountant) edit stock items.", "err");
    var id = el.getAttribute("data-id"), i = id ? Object.assign({}, get("ingredients", id)) : { id: "ing-" + SS.uuid().slice(0, 8), name: "", unit: "kg", kind: "other", cost: null, active: true, sort: 99, needs_review: false };
    var ub = id ? usedBy(id) : [];
    var o = U.modal(id ? "Edit stock item" : "New stock item", '<div class="grid2"><label class="f">Name<input class="in" id="in" maxlength="80" value="' + esc(i.name) + '"></label><label class="f">Unit<select class="in" id="iu">' + unitOpts(i.unit) +
      '</select></label><label class="f">Category<select class="in" id="icat">' + SS.STOCK_CATS.map(function (c) { return "<option" + (c === SS.ingCategory(i) ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + '</select></label><label class="f">Kind<input class="in" id="ik" maxlength="30" value="' + esc(i.kind || "") + '" placeholder="meat, produce, drink…"></label><label class="f">Manual cost per unit (₦)<input class="in" id="ic" type="number" min="0" step="any" value="' + (i.cost == null ? "" : i.cost) + '"></label></div>' +
      '<label class="row small mt"><input type="checkbox" id="ia"' + (i.active !== false ? " checked" : "") + "> Active (switch off instead of deleting — past stock moves keep it)</label>" +
      (ub.length ? '<div class="small muted mt">Used by: ' + esc(ub.map(SS.itemLabel).join(", ")) + "</div>" : ""),
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="iok">Save</button>', "");
    $("#iok", o).onclick = async function () {
      var n = U.val("#in", o).trim(), c = U.num("#ic", o), on = $("#ia", o).checked; if (!n) return U.toast("Give the stock item a name.", "err");
      if (!id && SS.dupStockName(all("ingredients"), n)) return U.toast("A stock item called “" + SS.dupStockName(all("ingredients"), n).name + "” already exists.", "err");
      if (c != null && c < 0) return U.toast("Cost cannot be negative.", "err");
      if (!on && i.active !== false) { var d = all("menu_items", function (m) { return m.active !== false && m.item_type === "direct" && m.stock_item_id === i.id; }); if (d.length) return U.toast("Switch off " + d.map(SS.itemLabel).join(", ") + " first: it is sold straight from this stock item.", "err"); }
      await W([{ table: "ingredients", row: Object.assign({}, i, { name: n, unit: U.val("#iu", o), category: U.val("#icat", o), kind: U.val("#ik", o).trim(), cost: c, active: on, needs_review: false, deleted: false }) }, act("menu", (id ? "Stock item edited: " : "New stock item: ") + n, i.id)]);
      U.closeModal(); U.toast("Saved.", "ok"); rerender();
    };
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
      '<button class="btn" data-act="go" data-v="access">🔐 Roles &amp; access</button><button class="btn" data-act="staff-till">+ Till-only staff (PIN, no email)</button><button class="btn red" data-act="staff-invite">+ Invite by email</button>') +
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

  /* v1.4: helpers shared with expenses.js / reports.js */
  window.UI.V = { pageH: pageH, tabsHtml: tabsHtml, kpi: kpi, emptyBrand: emptyBrand, heroBanner: heroBanner, download: download, compressPhoto: compressPhoto, bars: bars,
    rerender: rerender, chipStatus: chipStatus, costs: costs, poChip: poChip, PAL: U.PALETTE, BCOL: BCOL, unpriced: unpriced, openShifts: openShifts };
  window.VIEWS = { alerts: alertsView, desk: desk, inventory: inventory, purchases: purchases, transfers: transfers, customers: customers, finance: finance, ceo: ceo, qa: qa, menu: menu, staff: staff };
})();
