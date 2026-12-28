/* Street Suya — pure business logic (no DOM, no network). Used by the app (window.SS) and by node tests. */
(function (root) {
  "use strict";
  var TZ = "Africa/Lagos";

  function lagosDay(d) {
    d = d ? new Date(d) : new Date();
    try {
      var p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
      var g = {}; p.forEach(function (x) { g[x.type] = x.value; });
      return g.year + "-" + g.month + "-" + g.day;
    } catch (e) { return new Date(d.getTime() + 3600e3).toISOString().slice(0, 10); }
  }
  function lagosHour(d) {
    try { return +new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date(d)); }
    catch (e) { return (new Date(d).getUTCHours() + 1) % 24; }
  }
  function lagosTime(d) {
    try { return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(d)); }
    catch (e) { return ""; }
  }
  function addDays(day, n) { var d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function round(n, dp) { var f = Math.pow(10, dp == null ? 2 : dp); return Math.round((+n || 0) * f) / f; }
  function naira(n, opts) {
    if (n == null || n === "" || isNaN(n)) return "—";
    var v = Math.round(+n);
    var s = Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (v < 0 ? "−" : "") + "₦" + s;
  }
  function qtyFmt(q, unit) {
    q = round(q, 3);
    var s = (Math.abs(q) >= 100 ? round(q, 1) : q).toLocaleString("en-NG", { maximumFractionDigits: 3 });
    return unit ? s + " " + unit : s;
  }
  function uuid() {
    if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16);
    });
  }
  function itemLabel(mi) { return mi ? mi.name + (mi.variant ? " (" + mi.variant + ")" : "") : "?"; }
  function sellable(mi) { return !!mi && mi.active !== false && !mi.deleted && mi.price != null && +mi.price > 0; }

  /* ---------- cart / sale ---------- */
  function cartTotals(lines, discount) {
    var subtotal = 0;
    (lines || []).forEach(function (l) { subtotal += (+l.price || 0) * (+l.qty || 0); });
    subtotal = round(subtotal);
    var d = discount || { type: "amount", value: 0 };
    var disc = d.type === "percent" ? round(subtotal * Math.min(100, Math.max(0, +d.value || 0)) / 100) : Math.min(subtotal, Math.max(0, +d.value || 0));
    disc = round(disc);
    return { subtotal: subtotal, discount: disc, total: round(subtotal - disc) };
  }
  /* payments: [{method, amount, tendered}] ; cash may be over-tendered (change) */
  function settle(total, payments) {
    var paid = 0, cash = 0;
    (payments || []).forEach(function (p) { paid += +p.amount || 0; if (p.method === "cash") cash += +p.amount || 0; });
    paid = round(paid);
    var change = round(Math.max(0, paid - total));
    if (change > cash + 0.001) return { ok: false, paid: paid, change: 0, message: "Only cash can be over-paid (change)." };
    if (paid + 0.001 < total) return { ok: false, paid: paid, change: 0, due: round(total - paid), message: "Still due: " + naira(total - paid) };
    // record cash net of change
    var left = change, out = (payments || []).map(function (p) { return Object.assign({}, p); });
    for (var i = out.length - 1; i >= 0 && left > 0; i--) {
      if (out[i].method === "cash") { var take = Math.min(left, out[i].amount); out[i].tendered = out[i].tendered || out[i].amount; out[i].amount = round(out[i].amount - take); left = round(left - take); }
    }
    out = out.filter(function (p) { return p.amount > 0 || p.method === "cash"; });
    return { ok: true, paid: paid, change: change, payments: out };
  }

  /* ---------- recipes → stock ---------- */
  function recipeIndex(recipeLines) {
    var idx = {};
    (recipeLines || []).forEach(function (r) { if (r.deleted) return; (idx[r.menu_item_id] = idx[r.menu_item_id] || []).push(r); });
    return idx;
  }
  /* quantities to deduct for a sale's lines: {ingredient_id: qty} (positive numbers).
     items (optional): menu items by id; a direct-sale item takes 1 of its own stock item per unit sold, a made item follows its recipe. */
  function usageFor(lines, recipeLines, items) {
    var idx = recipeIndex(recipeLines), use = {};
    (lines || []).forEach(function (l) {
      var mi = items && (items.get ? items.get(l.item_id) : items[l.item_id]);
      if (mi && mi.item_type === "direct" && mi.stock_item_id) { use[mi.stock_item_id] = round((use[mi.stock_item_id] || 0) + (+l.qty), 4); return; }
      (idx[l.item_id] || []).forEach(function (r) { use[r.ingredient_id] = round((use[r.ingredient_id] || 0) + (+r.qty) * (+l.qty), 4); });
    });
    return use;
  }
  /* stock moves for a sale (sign -1) or its void (sign +1). Deterministic ids → a retried/duplicated sync never double-deducts. */
  function saleMoves(sale, recipeLines, kind, items) {
    kind = kind || "sale";
    var sign = kind === "sale" ? -1 : 1, use = usageFor(sale.lines, recipeLines, items), out = [];
    Object.keys(use).sort().forEach(function (ing) {
      out.push({ id: sale.id + ":" + kind + ":" + ing, branch_id: sale.branch_id, ingredient_id: ing, qty: round(sign * use[ing], 4),
        kind: kind, day: kind === "sale" ? sale.day : lagosDay(), at: kind === "sale" ? sale.at : new Date().toISOString(), ref_id: sale.id, note: sale.number });
    });
    return out;
  }

  /* ---------- POS: can this item be sold right now at this branch? ----------
     ctx: { onHand: {ingredient_id: qty} for the branch, unavailable: bool (86), inCart: qty already in the cart }
     → { ok, reason: "price"|"86"|"out"|null, stock: number|null (direct items: units left after the cart) } */
  function sellState(mi, ctx) {
    ctx = ctx || {};
    if (!sellable(mi)) return { ok: false, reason: "price", stock: null };
    if (ctx.unavailable) return { ok: false, reason: "86", stock: null };
    if (mi.item_type === "direct" && mi.stock_item_id) {
      var left = round(((ctx.onHand || {})[mi.stock_item_id] || 0) - (+ctx.inCart || 0), 4);
      return { ok: left > 0, reason: left > 0 ? null : "out", stock: left };
    }
    return { ok: true, reason: null, stock: null };
  }

  /* ---------- purchases: purchase list → approval → purchase → QA → inventory (same rules as the server's suya.po_role) ---------- */
  var PO_ROLES = {
    raise: ["purchaser", "manager", "admin", "ceo"],
    approve: ["accountant", "manager", "admin", "ceo"],
    purchase: ["purchaser", "manager", "admin", "ceo"],
    qa: ["qa_manager", "admin", "ceo"],
    stock: ["inventory_officer", "manager", "admin", "ceo"],
    draft: ["purchaser", "manager", "admin", "ceo"]          // v1.5: review / edit / raise the low-stock draft (= raise)
  };
  var PO_FLOW = ["pending_approval", "approved", "purchased", "qa_passed", "stocked"];
  var PO_LABEL = { draft: "Draft · not raised", pending_approval: "Pending approval", approved: "Approved · to buy", declined: "Rejected", purchased: "Bought · awaiting QA", qa_passed: "QA passed · awaiting inventory",
    qa_failed: "QA failed", stocked: "In stock", cancelled: "Cancelled" };
  function worksAtB(m, b) { return ["admin", "ceo", "accountant"].indexOf(m.role) >= 0 || (m.branches || []).indexOf(b) >= 0 || m.branch_id === b; }
  /* may member m do step on purchase list po now? → null or the reason */
  function poBlock(step, m, po) {
    if (!m) return "Sign in first.";
    if ((PO_ROLES[step] || []).indexOf(m.role) < 0) return "Your role cannot do this step.";
    if (m.role !== "qa_manager" && po && po.branch_id && !worksAtB(m, po.branch_id)) return "Not your branch.";
    var st = po ? po.status : null;
    if (step === "raise") return null;
    if (step === "draft") return st === "draft" ? null : "Not a draft.";
    if (step === "approve") { if (st !== "pending_approval") return "Not waiting for approval."; if (po.created_by === m.id) return "You cannot approve your own purchase list."; return null; }
    if (step === "purchase") { if (st !== "approved") return "Not approved yet."; if (!po.disbursed_at) return FUNDS_WAIT; return null; } // v1.6.1: list → approval → disbursement → purchase
    if (step === "qa") return st === "purchased" ? null : "Not waiting for QA.";
    if (step === "stock") return st === "qa_passed" ? null : "QA must pass the delivery first.";
    return "Unknown step.";
  }
  function poCan(step, m, po) { return poBlock(step, m, po) === null; }
  /* v1.6.1 (Dags, 28 Dec: "purchase list, approval then disbursement"): an approved list cannot be bought until its money is disbursed (server: suya._push_purchase_v16) */
  var FUNDS_WAIT = "Waiting for funds: the QA Manager must disburse the purchase money before the purchase can be recorded.";
  function poWaitingFunds(po) { return !!po && po.status === "approved" && !po.disbursed_at; }
  /* the step is mine except that the money is not out yet → show "Record purchase" disabled */
  function poFundsLocked(step, m, po) { return step === "purchase" && poWaitingFunds(po) && poBlock(step, m, Object.assign({}, po, { disbursed_at: "x" })) === null; }
  /* v1.6 purchase money: the QA Manager (Accountant / Admin as fallback) gives out the cash or transfer, records top-ups and the change returned.
     Same rules as the server's suya._push_po_funds. kind = disburse | topup | change_returned; to = member who receives the money (disburse/topup). */
  var FUND_ROLES = ["qa_manager", "accountant", "admin"];
  function poFunds(po) {
    po = po || {};
    var given = round((+po.disbursed_amount || 0) + (+po.topup_total || 0)), spent = po.actual_total == null ? null : round(+po.actual_total),
      returned = round(+po.change_returned || 0), bal = spent == null ? null : round(given - spent);
    var due = spent == null ? 0 : Math.max(round(bal - returned), 0), over = spent == null ? 0 : Math.max(-bal, 0);
    return { given: given, spent: spent, balance: bal, returned: returned, change_due: due, overspend: over, disbursed: !!po.disbursed_at,
      settled: spent != null && given > 0 && due === 0 && bal >= 0 };
  }
  function fundBlock(kind, m, po, to, amount) {
    if (!m) return "Sign in first.";
    if (FUND_ROLES.indexOf(m.role) < 0) return "Only the QA Manager (or the Accountant / Admin) gives out purchase money.";
    if (m.role !== "qa_manager" && po && po.branch_id && !worksAtB(m, po.branch_id)) return "Not your branch.";
    if (["disburse", "topup", "change_returned"].indexOf(kind) < 0) return "Unknown money step.";
    if (!po || ["draft", "pending_approval", "declined", "cancelled"].indexOf(po.status) >= 0) return "Money is given out only for an approved list.";
    if (amount != null && !(+amount > 0)) return "Enter an amount above ₦0.";
    if ((kind === "disburse" || kind === "topup") && to != null) {
      if (!to) return "Choose who received the money.";
      if ((to.id || to) === m.id) return "You cannot give purchase money to yourself.";
    }
    var f = poFunds(po);
    if (kind === "disburse") return po.disbursed_at ? "Money was already given out for this list: record a top-up instead." : null;
    if (!po.disbursed_at) return "Give out the money first (Disburse funds).";
    if (kind === "topup") return null;
    if (po.actual_total == null) return "Record the purchase first: the change is known once the actual cost is in.";
    if (f.change_due <= 0) return "No change is due on this list.";
    if (amount != null && +amount > f.change_due + 1e-9) return "More than the change due.";
    return null;
  }
  function fundCan(kind, m, po) { return fundBlock(kind, m, po) === null; }
  /* "ready to disburse" goes to every active QA Manager; with none, to the Accountants and Admins */
  function fundAudience(members, actorId) {
    var act = (members || []).filter(function (m) { return m.status === "active" && !m.deleted; });
    var qa = act.filter(function (m) { return m.role === "qa_manager"; });
    return (qa.length ? qa : act.filter(function (m) { return m.role === "accountant" || m.role === "admin"; })).map(function (m) { return m.id; }).filter(function (id) { return id !== actorId; }).sort();
  }
  /* stock item categories (v1.6): the purchase-list picker filters by these */
  var STOCK_CATS = ["Raw materials", "Meat", "Drinks", "Packaging", "Bakery & dairy", "Consumables", "Other"];
  var KIND_CAT = { produce: "Raw materials", spice: "Raw materials", dry: "Raw materials", meat: "Meat", drink: "Drinks", packaging: "Packaging", bakery: "Bakery & dairy", dairy: "Bakery & dairy", consumable: "Consumables" };
  function ingCategory(i) { return (i && i.category) || KIND_CAT[(i && i.kind) || ""] || "Other"; }
  function normName(s) { return String(s || "").trim().replace(/\s+/g, " ").toLowerCase(); }
  /* a new stock item may not repeat an existing name (server: suya._allowed) */
  function dupStockName(ings, name) { var n = normName(name); return (ings || []).filter(function (i) { return !i.deleted && normName(i.name) === n; })[0] || null; }
  /* who is alerted when a list is raised: Admin, CEO, Accountant, QA Manager, and Managers of that branch (never the actor) */
  function poAudience(members, branch, actorId) {
    return (members || []).filter(function (m) { return m.status === "active" && !m.deleted && m.id !== actorId &&
      (["admin", "ceo", "accountant", "qa_manager"].indexOf(m.role) >= 0 || (m.role === "manager" && (m.branches || []).indexOf(branch) >= 0)); })
      .map(function (m) { return m.id; }).sort();
  }
  function branchRoles(members, branch, roles, actorId) {
    return (members || []).filter(function (m) { return m.status === "active" && !m.deleted && m.id !== actorId && roles.indexOf(m.role) >= 0 &&
      ((m.branches || []).indexOf(branch) >= 0 || m.role === "qa_manager"); }).map(function (m) { return m.id; }).sort();
  }
  function poTotals(lines) {
    var est = 0, act = 0;
    (lines || []).forEach(function (l) { est += (+l.qty || 0) * (+l.est_cost || 0); act += (+l.actual_qty || 0) * (+l.actual_cost || 0); });
    return { est: round(est), actual: round(act) };
  }
  /* inventory confirmation: short = missing at the store after QA (passed − confirmed) + not delivered (bought − received).
     Goods QA rejected are not short (they have a non-conformance). Same rule as the server. */
  function lineShort(l) {
    var rec = l.received_qty != null ? +l.received_qty : (+l.actual_qty || 0);
    return round(Math.max(0, (+l.passed_qty || 0) - (+l.confirmed_qty || 0)) + Math.max(0, (+l.actual_qty || 0) - rec), 4);
  }
  function poShort(lines) { return (lines || []).some(function (l) { return lineShort(l) > 0; }); }

  /* ---------- stock ledger ---------- */
  function onHand(moves, branch) {
    var m = {};
    (moves || []).forEach(function (x) { if (x.deleted || (branch && x.branch_id !== branch)) return; m[x.ingredient_id] = round((m[x.ingredient_id] || 0) + (+x.qty), 4); });
    return m;
  }
  /* daily sheet for a branch and Lagos day: opening = everything before the day (carried forward), closing = opening + in − out */
  function dailySheet(moves, branch, day, ingredients) {
    var rows = {};
    (ingredients || []).forEach(function (i) { rows[i.id] = { ingredient_id: i.id, opening: 0, stock_in: 0, stock_out: 0, closing: 0, by: {} }; });
    (moves || []).forEach(function (x) {
      if (x.deleted || x.branch_id !== branch || x.day > day) return;
      var r = rows[x.ingredient_id] || (rows[x.ingredient_id] = { ingredient_id: x.ingredient_id, opening: 0, stock_in: 0, stock_out: 0, closing: 0, by: {} });
      var q = +x.qty;
      if (x.day < day) r.opening += q;
      else { if (q >= 0) r.stock_in += q; else r.stock_out += -q; r.by[x.kind] = round((r.by[x.kind] || 0) + q, 4); }
    });
    Object.keys(rows).forEach(function (k) {
      var r = rows[k]; r.opening = round(r.opening, 4); r.stock_in = round(r.stock_in, 4); r.stock_out = round(r.stock_out, 4);
      r.closing = round(r.opening + r.stock_in - r.stock_out, 4);
    });
    return rows;
  }
  /* unit cost: latest purchase price received for the ingredient, else the manual cost */
  function unitCosts(ingredients, moves) {
    var c = {}, at = {};
    (ingredients || []).forEach(function (i) { if (i.cost != null) c[i.id] = +i.cost; });
    (moves || []).forEach(function (m) {
      if (m.kind === "purchase" && m.unit_cost != null && +m.unit_cost > 0 && (!at[m.ingredient_id] || m.at > at[m.ingredient_id])) {
        at[m.ingredient_id] = m.at; c[m.ingredient_id] = +m.unit_cost;
      }
    });
    return c;
  }
  function stockValue(moves, branch, costs) {
    var oh = onHand(moves, branch), v = 0;
    Object.keys(oh).forEach(function (k) { if (oh[k] > 0 && costs[k] != null) v += oh[k] * costs[k]; });
    return round(v);
  }
  function lowStock(moves, branch, ingredients, levels) {
    var oh = onHand(moves, branch), lv = {}, out = [];
    (levels || []).forEach(function (l) { if (l.branch_id === branch && !l.deleted) lv[l.ingredient_id] = +l.level; });
    (ingredients || []).forEach(function (i) {
      if (i.deleted || i.active === false) return;
      var q = oh[i.id] || 0, L = lv[i.id] || 0;
      if (q < 0) out.push({ ingredient: i, qty: q, level: L, status: "negative" });
      else if (L > 0 && q <= L) out.push({ ingredient: i, qty: q, level: L, status: q <= 0 ? "out" : "low" });
    });
    return out;
  }

  /* ---------- money ---------- */
  function liveSales(sales) { return (sales || []).filter(function (s) { return !s.deleted && (s.status === "paid" || s.status === "void_requested"); }); }
  function inRange(day, from, to) { return (!from || day >= from) && (!to || day <= to); }
  function saleCogs(sale, recipeLines, costs) {
    var use = usageFor(sale.lines, recipeLines), c = 0, missing = false;
    Object.keys(use).forEach(function (k) { if (costs[k] == null) missing = true; else c += use[k] * costs[k]; });
    return { cogs: round(c), missing: missing };
  }
  function summary(o) {
    // o: {sales, expenses, recipeLines, costs, branch, from, to}
    var res = { revenue: 0, discounts: 0, count: 0, cogs: 0, cogsMissing: false, expenses: 0, byMethod: { cash: 0, transfer: 0, card: 0, member: 0 },
      byDay: {}, byHour: {}, items: {}, voids: 0, voidValue: 0 };
    (o.sales || []).forEach(function (s) {
      if (s.deleted || (o.branch && s.branch_id !== o.branch) || !inRange(s.day, o.from, o.to)) return;
      if (s.status === "void" || s.status === "refunded") { res.voids++; res.voidValue += +s.total; return; }
      res.count++; res.revenue += +s.total; res.discounts += +s.discount || 0;
      (s.payments || []).forEach(function (p) { res.byMethod[p.method] = (res.byMethod[p.method] || 0) + (+p.amount || 0); });
      var d = res.byDay[s.day] || (res.byDay[s.day] = { revenue: 0, count: 0, cogs: 0 }); d.revenue += +s.total; d.count++;
      var h = lagosHour(s.at); res.byHour[h] = (res.byHour[h] || 0) + (+s.total);
      (s.lines || []).forEach(function (l) {
        var it = res.items[l.item_id] || (res.items[l.item_id] = { item_id: l.item_id, name: l.name + (l.variant ? " (" + l.variant + ")" : ""), qty: 0, revenue: 0 });
        it.qty += +l.qty; it.revenue += (+l.price) * (+l.qty);
      });
      if (o.recipeLines && s.source !== "legacy") { var c = saleCogs(s, o.recipeLines, o.costs || {}); res.cogs += c.cogs; d.cogs += c.cogs; if (c.missing) res.cogsMissing = true; }
    });
    // v1.4: only approved/paid expenses count; a shared bill counts its branch share
    (o.expenses || []).forEach(function (e) {
      if (e.deleted || !inRange(e.day, o.from, o.to) || !expTouches(e, o.branch) || (e.status && e.status !== "approved" && e.status !== "paid")) return;
      var a = expShare(e, o.branch); res.expenses += a;
      var d = res.byDay[e.day] || (res.byDay[e.day] = { revenue: 0, count: 0, cogs: 0 }); d.expenses = (d.expenses || 0) + a;
    });
    res.revenue = round(res.revenue); res.cogs = round(res.cogs); res.expenses = round(res.expenses);
    res.gross = round(res.revenue - res.cogs); res.net = round(res.gross - res.expenses);
    res.legacy = (o.sales || []).filter(function (s) { return s.source === "legacy" && (!o.branch || s.branch_id === o.branch) && inRange(s.day, o.from, o.to); }).length;
    res.topItems = Object.keys(res.items).map(function (k) { return res.items[k]; }).sort(function (a, b) { return b.revenue - a.revenue; });
    return res;
  }
  /* expected cash in the till for a shift: float + cash taken − cash expenses paid from the till during the shift */
  function shiftCash(shift, sales, expenses, cardTxns) {
    var cash = 0, n = 0, byMethod = { cash: 0, transfer: 0, card: 0, member: 0 }, total = 0, topCash = 0, topups = 0;
    (cardTxns || []).forEach(function (t) { if (t.shift_id === shift.id && t.kind === "topup" && !t.deleted) { topups += +t.amount; if (t.method === "cash") topCash += +t.amount; } });
    (sales || []).forEach(function (s) {
      if (s.shift_id !== shift.id || s.deleted || !(s.status === "paid" || s.status === "void_requested")) return;
      n++; total += +s.total;
      (s.payments || []).forEach(function (p) { byMethod[p.method] = (byMethod[p.method] || 0) + (+p.amount || 0); if (p.method === "cash") cash += +p.amount || 0; });
    });
    var exp = 0;
    (expenses || []).forEach(function (e) { if (e.shift_id === shift.id && e.method === "cash" && !e.deleted && e.status !== "cancelled") exp += +e.amount; });   // cash that left the till (a withdrawn entry never did)
    return { sales: n, total: round(total), byMethod: byMethod, cashExpenses: round(exp), topups: round(topups), topupCash: round(topCash), expected: round((+shift.opening_float || 0) + cash + topCash - exp) };
  }

  /* ---------- QA rules ---------- */
  var QA_KINDS = {
    receiving: { label: "Receiving check", icon: "🚚" },
    fridge: { label: "Fridge temperature", icon: "🧊", limit: "≤ 5 °C" },
    freezer: { label: "Freezer temperature", icon: "❄️", limit: "≤ −18 °C" },
    cook_temp: { label: "Grill cook temperature", icon: "🔥", limit: "core ≥ 75 °C" },
    oil: { label: "Oil change / quality", icon: "🛢️", limit: "TPM ≤ 24 %" },
    cleaning: { label: "Cleaning checklist", icon: "🧽" },
    hygiene: { label: "Staff hygiene", icon: "🧼" },
    pest: { label: "Pest control", icon: "🪤" }
  };
  var DAILY_REQUIRED = ["fridge", "freezer", "cook_temp", "cleaning", "hygiene"];
  function qaResult(kind, d) {
    d = d || {};
    function num(v) { return v === "" || v == null ? null : +v; }
    switch (kind) {
      case "fridge": return num(d.temp) != null && num(d.temp) <= 5 ? "pass" : "fail";
      case "freezer": return num(d.temp) != null && num(d.temp) <= -18 ? "pass" : "fail";
      case "cook_temp": return num(d.temp) != null && num(d.temp) >= 75 ? "pass" : "fail";
      case "oil": return (d.tpm == null || d.tpm === "" || num(d.tpm) <= 24) && d.condition !== "bad" ? "pass" : "fail";
      case "receiving":
        var t = num(d.temp), lim = d.storage === "frozen" ? -15 : d.storage === "ambient" ? 999 : 5;
        return (t == null || t <= lim) && d.packaging !== false && d.in_date !== false && d.smell !== false ? "pass" : "fail";
      case "cleaning": case "hygiene":
        return Object.keys(d.items || {}).every(function (k) { return d.items[k] === true; }) ? "pass" : "fail";
      case "pest": return d.evidence ? "fail" : "pass";
    }
    return "pass";
  }

  /* ---------- CSV / receipt text ---------- */
  function csv(rows) {
    return rows.map(function (r) {
      return r.map(function (v) { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",");
    }).join("\r\n");
  }
  /* plain monospace receipt (ESC/POS-friendly): 48 cols for 80 mm, 32 for 58 mm */
  function receiptText(sale, branch, staffName, width) {
    var W = width || 48;
    function pad(l, r) { l = String(l); r = String(r); var sp = W - l.length - r.length; if (sp < 1) { l = l.slice(0, W - r.length - 1); sp = 1; } return l + Array(sp + 1).join(" ") + r; }
    function center(s) { s = String(s).slice(0, W); var p = Math.floor((W - s.length) / 2); return Array(p + 1).join(" ") + s; }
    function money(n) { return naira(n).replace("₦", "N"); }
    var L = [], line = Array(W + 1).join("-");
    L.push(center("STREET SUYA")); L.push(center("by Meats 'R' Us")); L.push(center((branch && branch.name ? branch.name + " branch" : "")));
    if (branch && branch.address) L.push(center(branch.address));
    L.push(line);
    L.push(pad("Receipt " + sale.number, ""));
    L.push(pad(new Date(sale.at).toLocaleString("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }), ""));
    L.push(pad("Served by: " + (staffName || ""), ""));
    L.push(line);
    (sale.lines || []).forEach(function (l) {
      var name = l.name + (l.variant ? " " + l.variant : "");
      L.push(pad(name, ""));
      L.push(pad("  " + l.qty + " x " + money(l.price), money(l.price * l.qty)));
    });
    L.push(line);
    L.push(pad("Subtotal", money(sale.subtotal)));
    if (+sale.discount) L.push(pad("Discount", "-" + money(sale.discount)));
    L.push(pad("TOTAL", money(sale.total)));
    (sale.payments || []).forEach(function (p) {
      var m = { cash: "Cash", transfer: "Transfer", card: "POS card", member: "Membership card" }[p.method] || p.method;
      L.push(pad(m + (p.tendered && p.tendered !== p.amount ? " (tendered " + money(p.tendered) + ")" : ""), money(p.amount)));
    });
    if (+sale.change_due) L.push(pad("Change", money(sale.change_due)));
    if (sale.status === "void" || sale.status === "refunded") L.push(center("*** " + sale.status.toUpperCase() + " ***"));
    L.push(line);
    L.push(center((branch && branch.receipt_footer) || "Thank you!"));
    return L.join("\n");
  }

  /* ---------- membership cards ---------- */
  function cardBalance(txns, cardId) {
    var b = 0; (txns || []).forEach(function (t) { if (t.card_id === cardId && !t.deleted) b += +t.amount; }); return round(b);
  }
  /* Redemption rule. Online: the server balance (suya.card_balance) must cover the amount.
     Offline: the balance last synced (no older than maxAgeH hours) minus this device's unsynced redemptions must cover it,
     and offline redemptions on this card from this device are capped at `cap` naira per day (limits the risk of the
     same card being spent at both branches while both are offline). */
  function canRedeem(o) {
    // o: {amount, online, serverBalance, localBalance, lastSync, now, maxAgeH, cap, offlineToday, status}
    var amt = +o.amount || 0;
    if (o.status && o.status !== "active") return { ok: false, message: "This card is " + o.status + "." };
    if (amt <= 0) return { ok: false, message: "Enter an amount." };
    if (o.online && o.serverBalance != null) {
      return amt <= o.serverBalance + 0.001 ? { ok: true, balance: o.serverBalance } : { ok: false, message: "Card balance is only " + naira(o.serverBalance) + "." };
    }
    var age = o.lastSync ? ((o.now ? +new Date(o.now) : Date.now()) - +new Date(o.lastSync)) / 3600e3 : Infinity;
    if (age > (o.maxAgeH || 24)) return { ok: false, message: "Offline and this device has not synced card balances in " + (o.maxAgeH || 24) + " h. Take another payment method." };
    if (amt > (+o.localBalance || 0) + 0.001) return { ok: false, message: "Card balance (last synced) is only " + naira(o.localBalance) + "." };
    if ((+o.offlineToday || 0) + amt > (o.cap || 20000) + 0.001) return { ok: false, message: "Offline card payments are limited to " + naira(o.cap || 20000) + " per card per day. Take the rest another way." };
    return { ok: true, offline: true, balance: o.localBalance };
  }

  /* ================= v1.4 (Dec 28, 2026): expenses, P&L, reports, roles & access ================= */
  /* expense categories — same ids as the server's suya.exp_categories() (sql/08) */
  var EXP_CATS = {
    direct: [["meat_ingredients", "Meat & ingredients (bought outside purchase lists)"], ["charcoal", "Charcoal"], ["cooking_gas", "Cooking gas"],
      ["packaging", "Packaging & takeaway bags"], ["spices", "Spices & seasoning"], ["day_labour", "Casual / kitchen day labour"],
      ["transport_goods", "Delivery / transport of goods"], ["other_direct", "Other direct cost"]],
    indirect: [["electricity", "Electricity / NEPA prepaid"], ["diesel", "Generator diesel / fuel"], ["water", "Water"], ["internet", "Internet / data"],
      ["rent", "Rent"], ["maint_equipment", "Maintenance · equipment"], ["maint_building", "Maintenance · building"], ["maint_generator", "Maintenance · generator servicing"],
      ["cleaning", "Cleaning / sanitation"], ["security", "Security"], ["waste", "Waste disposal"], ["licences", "Licences, levies & permits"],
      ["salaries", "Salaries & wages"], ["bank_charges", "Bank charges"], ["other", "Other overhead"]]
  };
  var EXP_CAT_LABEL = { purchase: "Stock purchases (purchase lists)" };
  Object.keys(EXP_CATS).forEach(function (k) { EXP_CATS[k].forEach(function (c) { EXP_CAT_LABEL[c[0]] = c[1]; }); });
  function expCatLabel(id) { return EXP_CAT_LABEL[id] || String(id || "Other").replace(/_/g, " "); }
  var EXP_STATUS = { pending: "Awaiting approval", approved: "Approved · to pay", rejected: "Rejected", paid: "Paid", cancelled: "Withdrawn" };
  var METHOD_LABEL = { cash: "Cash", transfer: "Transfer", card: "POS card", member: "Member card" };

  /* ---------- role rules: the role sets the server enforces (suya._allowed, po_role, can_edit_menu, exp_role, sale_approver_role) ---------- */
  var FULL = ["admin", "ceo", "accountant"];
  var ROLES = ["admin", "ceo", "accountant", "manager", "supervisor", "cashier", "qa_manager", "qa_assistant", "customer_rep", "inventory_officer", "purchaser"];
  var POS_ROLES = ["manager", "supervisor", "cashier", "customer_rep"];
  function F_(x) { return FULL.concat(x); }
  var RULES = {
    sale: F_(POS_ROLES), sale_approve: F_(["manager", "supervisor"]), shifts: F_(POS_ROLES),
    stock_adjust: F_(["manager", "inventory_officer"]), transfers: F_(["manager", "inventory_officer"]),
    qa_record: F_(["qa_manager", "qa_assistant", "manager", "supervisor"]), ncr_close: F_(["qa_manager"]),
    customers: F_(POS_ROLES), cards: F_(["customer_rep", "manager"]), menu: F_(["manager"]),
    staff: F_(["manager"]), settings: F_(["manager"]),
    exp_direct: ["manager", "supervisor", "purchaser", "inventory_officer", "accountant", "admin", "ceo"],
    exp_indirect: ["manager", "accountant", "admin", "ceo"],
    exp_approve: ["accountant", "admin", "ceo"],
    exp_pay: ["accountant", "admin"],
    reorder_edit: ["manager", "inventory_officer", "admin", "ceo"],                        // v1.5 suya.reorder_role
    draft_list: ["purchaser", "inventory_officer", "manager", "admin", "ceo"],            // v1.5 suya.draft_role
    rawmat_new: ["purchaser", "manager", "admin", "ceo", "accountant"],                   // v1.6 suya.rawmat_role / _allowed (new Raw material)
    po_disburse: FUND_ROLES.slice(),                                                       // v1.6 suya.fund_role
    summaries: ["ceo", "admin", "accountant"]                                             // v1.5 suya.summary_role (RLS)
  };
  /* who opens which screen (app.js builds its menu from this) */
  var SCREENS = {
    pos: F_(POS_ROLES),
    desk: F_(["manager", "supervisor"]),
    inventory: F_(["manager", "supervisor", "inventory_officer", "purchaser", "qa_manager"]),
    purchases: F_(["manager", "purchaser", "inventory_officer", "qa_manager", "qa_assistant"]),
    transfers: F_(["manager", "inventory_officer"]),
    customers: F_(POS_ROLES),
    expenses: RULES.exp_direct.slice(),
    finance: F_(["manager"]),
    reports: FULL.slice(),
    ceo: FULL.slice(),
    qa: F_(["manager", "supervisor", "qa_manager", "qa_assistant"]),
    menu: F_(["manager"]),
    staff: F_(["manager"]),
    access: F_(["manager"]),
    alerts: ROLES.slice(),
    summaries: ["ceo", "admin", "accountant"]
  };
  var REPORTS = { business: ["admin", "ceo"], finance: ["accountant", "ceo", "admin"] };
  function has(list, r) { return (list || []).indexOf(r) >= 0; }
  function lvl(role, rec, appr) {
    if (!rec && !appr) return "None";
    if (has(FULL, role)) return "Full";
    if (rec && appr) return "Full";
    return appr ? "Approve" : "Record";
  }
  /* every screen/action in the Roles & access matrix. act(role) → [record, approve] mirrors the server's suya.access_matrix();
     screen = the screen whose opening gives "View"; server:false = a read-only screen gated in the app (its data is protected by branch RLS). */
  var ACCESS_ACTIONS = [
    { id: "pos_sell", label: "POS · sell", group: "Sales", screen: "pos", act: function (r) { return [has(RULES.sale, r), false]; } },
    { id: "void_discount", label: "Void / discount", group: "Sales", screen: "pos", act: function (r) { return [has(RULES.sale, r), has(RULES.sale_approve, r)]; }, note: { supervisor: "approves within the approval limits set on Manager's Desk", cashier: "asks for approval", customer_rep: "asks for approval" } },
    { id: "shifts", label: "Shifts / till", group: "Sales", screen: "pos", act: function (r) { return [has(RULES.shifts, r), false]; } },
    { id: "inventory", label: "Inventory (adjust, waste, stock-take)", group: "Stock", screen: "inventory", act: function (r) { return [has(RULES.stock_adjust, r), false]; } },
    { id: "transfers", label: "Transfers Utako → Garki", group: "Stock", screen: "transfers", act: function (r) { return [has(RULES.transfers, r), false]; } },
    { id: "po_raise", label: "Purchases · raise list", group: "Purchases", screen: "purchases", act: function (r) { return [has(PO_ROLES.raise, r), false]; } },
    { id: "po_approve", label: "Purchases · approve", group: "Purchases", screen: "purchases", act: function (r) { return [false, has(PO_ROLES.approve, r)]; }, note: { all: "never their own list" } },
    { id: "po_buy", label: "Purchases · record purchase", group: "Purchases", screen: "purchases", act: function (r) { return [has(PO_ROLES.purchase, r), false]; } },
    { id: "po_receive", label: "Purchases · QA receive", group: "Purchases", screen: "purchases", act: function (r) { return [false, has(PO_ROLES.qa, r)]; } },
    { id: "po_confirm", label: "Purchases · confirm into stock", group: "Purchases", screen: "purchases", act: function (r) { return [false, has(PO_ROLES.stock, r)]; } },
    { id: "qa", label: "QA checks & NCRs", group: "Quality", screen: "qa", act: function (r) { return [has(RULES.qa_record, r), has(RULES.ncr_close, r)]; }, note: { qa_manager: "closes NCRs, passes/fails deliveries" } },
    { id: "menu_edit", label: "Menu, prices & recipes", group: "Menu", screen: "menu", act: function (r) { return has(RULES.menu, r) ? [true, true] : [false, false]; } },
    { id: "customers", label: "Customers & membership cards", group: "Customers", screen: "customers", act: function (r) { return [has(RULES.customers, r), has(RULES.cards, r)]; }, note: { cashier: "adds customers, takes card payments", supervisor: "adds customers, takes card payments" } },
    { id: "exp_direct", label: "Expenses · record direct", group: "Expenses", screen: "expenses", act: function (r) { return [has(RULES.exp_direct, r), false]; } },
    { id: "exp_indirect", label: "Expenses · record indirect", group: "Expenses", screen: "finance", act: function (r) { return [has(RULES.exp_indirect, r), false]; } },
    { id: "exp_approve", label: "Expenses · approve / reject", group: "Expenses", screen: "expenses", act: function (r) { return [false, has(RULES.exp_approve, r)]; }, note: { all: "never their own; the Accountant's own go to CEO/Admin" } },
    { id: "exp_pay", label: "Expenses · mark paid", group: "Expenses", screen: "expenses", act: function (r) { return [has(RULES.exp_pay, r), false]; } },
    { id: "finance", label: "Finance screen", group: "Money", server: false, act: function (r) { return has(FULL, r) ? "Full" : has(SCREENS.finance, r) ? "View" : "None"; }, note: { manager: "own branch only" } },
    { id: "report_business", label: "CEO business report", group: "Money", server: false, act: function (r) { return has(REPORTS.business, r) ? "View" : "None"; } },
    { id: "report_finance", label: "Financial report (P&L)", group: "Money", server: false, act: function (r) { return has(REPORTS.finance, r) ? "View" : "None"; } },
    { id: "staff", label: "Staff management", group: "Admin", screen: "staff", act: function (r) { return [false, has(RULES.staff, r)]; }, note: { manager: "approves sign-ups; manages junior staff of their branches", ceo: "cannot make Admins", accountant: "cannot make Admins" } },
    { id: "settings", label: "Settings & limits", group: "Admin", act: function (r) { return [has(RULES.settings, r), false]; }, note: { manager: "approval limits only" } },
    { id: "summaries", label: "Nightly closing summaries", group: "Money", serverView: true, act: function (r) { return has(RULES.summaries, r) ? "View" : "None"; }, note: { ceo: "alerted every night", admin: "alerted every night", accountant: "alerted every night" } },
    { id: "reorder_edit", label: "Reorder & par levels", group: "Stock", screen: "inventory", act: function (r) { return [has(RULES.reorder_edit, r), false]; } },
    { id: "rawmat_new", label: "Purchases · add a new raw material", group: "Purchases", screen: "purchases", act: function (r) { return [has(RULES.rawmat_new, r), false]; }, note: { purchaser: "new stock items as Raw materials only (logged in the change log)" } },
    { id: "po_disburse", label: "Purchases · disburse funds", group: "Purchases", screen: "purchases", act: function (r) { return [has(RULES.po_disburse, r), false]; }, note: { qa_manager: "gives the purchase money, records top-ups and change returned", accountant: "fallback when there is no QA Manager", admin: "fallback", all: "never to themselves" } },
    { id: "draft_list", label: "Draft purchase list (low stock)", group: "Purchases", screen: "purchases", act: function (r) { return [has(RULES.draft_list, r), false]; }, note: { all: "a draft is never raised by itself: a Purchaser raises it and the normal approval applies" } }
  ];
  var ROLE_DESC = {
    admin: "Owner account: everything in both branches, including making other Admins.",
    ceo: "Runs the business: everything in both branches, approves, sees every report.",
    accountant: "Money: approves and pays expenses, approves purchase lists, Finance and the financial report (no QA or stock steps).",
    manager: "Runs a branch: POS, approvals, stock, transfers, menu and prices, staff of their branch, branch finance and expenses.",
    supervisor: "Shift lead: POS, approves voids/discounts within limits, QA checks, records direct expenses.",
    cashier: "Sells on the POS, runs their own shift, adds customers and takes card payments.",
    qa_manager: "Food safety in every branch: QA checks, passes or fails deliveries, closes NCRs; disburses purchase money in both branches (sees every purchase list).",
    qa_assistant: "Logs QA and receiving checks, raises NCRs.",
    customer_rep: "Customers and membership cards (issue, top up), complaints; can take POS orders.",
    inventory_officer: "Stock: counts, waste, transfers, confirms QA-passed purchases into stock, records direct expenses.",
    purchaser: "Raises purchase lists (incl. raw materials, can add a new one) and records what was bought; records direct expenses (e.g. charcoal, gas)."
  };
  /* {role: {action: level}} — Full / Approve / Record / View / None */
  function accessMatrix() {
    var out = {};
    ROLES.forEach(function (r) {
      var row = out[r] = {};
      ACCESS_ACTIONS.forEach(function (a) {
        var x = a.act(r);
        if (typeof x === "string") { row[a.id] = x; return; }
        var L = lvl(r, x[0], x[1]);
        if (L === "None" && a.screen && has(SCREENS[a.screen], r)) L = "View";
        row[a.id] = L;
      });
    });
    return out;
  }
  /* the acting part only (what the server's suya.access_matrix() returns): View → None */
  function accessActing() {
    var m = accessMatrix(), out = {};
    Object.keys(m).forEach(function (r) { out[r] = {}; ACCESS_ACTIONS.forEach(function (a) { if (a.server === false) return; out[r][a.id] = m[r][a.id] === "View" && !a.serverView ? "None" : m[r][a.id]; }); });
    return out;
  }
  function accessDiff(server) {
    var mine = accessActing(), d = [];
    Object.keys(mine).forEach(function (r) { Object.keys(mine[r]).forEach(function (k) { var s = server && server[r] ? server[r][k] : undefined; if (s !== mine[r][k]) d.push({ role: r, action: k, app: mine[r][k], server: s }); }); });
    return d;
  }

  /* ---------- expense steps (same rules as suya._push_expense) ---------- */
  function expBlock(step, m, e, recorderRole) {
    if (!m) return "Sign in first.";
    if (step === "direct" || step === "indirect") return has(RULES["exp_" + step], m.role) ? null : "Your role cannot record " + step + " expenses.";
    if (!e) return "Unknown expense.";
    if (step === "edit") return e.status === "pending" && e.recorded_by === m.id ? null : "Only the person who recorded it edits it while it waits.";
    if (step === "cancel") return e.status !== "pending" ? "Only a pending expense can be withdrawn." : (e.recorded_by === m.id || has(RULES.exp_approve, m.role)) ? null : "Only the person who recorded it withdraws it.";
    if (step === "approve") {
      if (e.status !== "pending") return "Not waiting for approval.";
      if (e.recorded_by === m.id) return "You cannot approve or reject your own expense.";
      if (!has(RULES.exp_approve, m.role)) return "Only the Accountant (or CEO, Admin) approves expenses.";
      if (recorderRole === "accountant" && m.role !== "ceo" && m.role !== "admin") return "An expense the Accountant recorded is approved by the CEO or Admin.";
      return null;
    }
    if (step === "pay") { if (e.status !== "approved") return "Approve it before marking it paid."; return has(RULES.exp_pay, m.role) ? null : "Only the Accountant (or Admin) marks expenses paid."; }
    return "Unknown step.";
  }
  function expCan(step, m, e, recorderRole) { return expBlock(step, m, e, recorderRole) === null; }
  function expAudience(members, actorId) {
    return (members || []).filter(function (m) { return m.status === "active" && !m.deleted && m.id !== actorId && has(["accountant", "ceo", "admin"], m.role); }).map(function (m) { return m.id; }).sort();
  }
  function expPayers(members, actorId) {
    return (members || []).filter(function (m) { return m.status === "active" && !m.deleted && m.id !== actorId && has(RULES.exp_pay, m.role); }).map(function (m) { return m.id; }).sort();
  }
  function evenSplit(branchIds) {
    var n = branchIds.length, out = {}, left = 100;
    branchIds.forEach(function (b, i) { var v = i === n - 1 ? left : round(100 / n, 2); out[b] = v; left = round(left - v, 2); });
    return out;
  }
  function splitOk(split) {
    if (!split || typeof split !== "object") return false;
    var s = 0, ok = true; Object.keys(split).forEach(function (k) { var v = +split[k]; if (isNaN(v) || v < 0) ok = false; s += v; });
    return ok && Math.abs(s - 100) <= 0.01;
  }
  /* the part of an expense that belongs to a branch (shared bills split by %, the rest of the cent to the last branch) */
  function expShare(e, branch) {
    if (!branch) return round(+e.amount);
    if (!e.shared) return e.branch_id === branch ? round(+e.amount) : 0;
    var sp = e.split || {}; return round(+e.amount * (+sp[branch] || 0) / 100);
  }
  function expTouches(e, branch) { return !branch || (e.shared ? (+((e.split || {})[branch]) || 0) > 0 : e.branch_id === branch); }
  function expCounts(e) { return e && !e.deleted && (e.status === "approved" || e.status === "paid"); }
  /* approved purchases (confirmed into stock) as read-only direct-expense lines, at their actual cost, dated the day they were bought */
  function purchaseLines(pos) {
    return (pos || []).filter(function (p) { return !p.deleted && p.status === "stocked"; }).map(function (p) {
      var amt = p.actual_total != null ? +p.actual_total : poTotals(p.lines).actual;
      return { id: "po:" + p.id, po_id: p.id, from_purchase: true, kind: "direct", category: "purchase", branch_id: p.branch_id, shared: false,
        day: lagosDay(p.purchased_at || p.stocked_at || p.created_at), amount: round(amt), number: p.number, description: "Purchase list " + p.number,
        payee: p.supplier_id || "", method: "", status: "paid", recorded_by: p.purchased_by || p.created_by, decision_by: p.approval_by };
    });
  }
  /* due dates of a recurring bill up to `today` (mirror of suya._next_due / expense_generate) */
  function nextDue(day, freq, dueDay) {
    if (freq === "weekly") return addDays(day, 7);
    var y = +day.slice(0, 4), m = +day.slice(5, 7); m++; if (m > 12) { m = 1; y++; }
    var last = new Date(Date.UTC(y, m, 0)).getUTCDate(), d = Math.min(dueDay || +day.slice(8, 10), last);
    return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }
  function dueDates(t, today) {
    var out = [], d = t.next_due, i = 0;
    if (!t.active || t.deleted || !d) return out;
    while (d <= today && i++ < 60) { out.push(d); d = nextDue(d, t.frequency, t.due_day); }
    return out;
  }
  function recurringId(t, day) { return "rec-" + t.id + "-" + day.replace(/-/g, ""); }

  /* ---------- P&L (cash-basis expenses, by the day they were incurred) ---------- */
  function pnl(o) {
    // o: {sales, expenses, purchases(purchase_orders), branch, from, to, branches:[ids]}
    var br = o.branch || null, res = { grossSales: 0, discounts: 0, voids: 0, voidCount: 0, revenue: 0, orders: 0, legacy: 0, direct: 0, indirect: 0, purchases: 0,
      byCat: {}, byBranch: {}, pending: [], unpaid: [], rejected: 0, lines: [] };
    (o.branches || []).forEach(function (b) { res.byBranch[b] = { revenue: 0, direct: 0, indirect: 0, gross: 0, net: 0 }; });
    (o.sales || []).forEach(function (s) {
      if (s.deleted || (br && s.branch_id !== br) || !inRange(s.day, o.from, o.to)) return;
      if (s.status === "void" || s.status === "refunded") { res.voids += +s.total || 0; res.voidCount++; return; }
      res.orders++; if (s.source === "legacy") res.legacy++;
      var sub = s.subtotal != null && +s.subtotal > 0 ? +s.subtotal : (+s.total || 0) + (+s.discount || 0);
      res.grossSales += sub; res.discounts += +s.discount || 0; res.revenue += +s.total || 0;
      if (res.byBranch[s.branch_id]) res.byBranch[s.branch_id].revenue += +s.total || 0;
    });
    var exps = (o.expenses || []).concat(purchaseLines(o.purchases));
    exps.forEach(function (e) {
      if (e.deleted || !inRange(e.day, o.from, o.to) || !expTouches(e, br)) return;
      var amt = expShare(e, br);
      if (e.status === "pending") { res.pending.push(e); return; }
      if (e.status === "rejected") { res.rejected += amt; return; }
      if (!expCounts(e)) return;
      if (e.status === "approved") res.unpaid.push(e);
      res.lines.push(e);
      res[e.kind === "indirect" ? "indirect" : "direct"] += amt;
      if (e.from_purchase) res.purchases += amt;
      var c = res.byCat[e.category] || (res.byCat[e.category] = { category: e.category, kind: e.kind, amount: 0, count: 0 }); c.amount += amt; c.count++;
      Object.keys(res.byBranch).forEach(function (b) { var part = expShare(e, b); if (part) res.byBranch[b][e.kind === "indirect" ? "indirect" : "direct"] += part; });
    });
    ["grossSales", "discounts", "voids", "revenue", "direct", "indirect", "purchases", "rejected"].forEach(function (k) { res[k] = round(res[k]); });
    res.gross = round(res.revenue - res.direct); res.net = round(res.gross - res.indirect);
    res.grossPct = res.revenue ? round(100 * res.gross / res.revenue, 1) : null;
    res.netPct = res.revenue ? round(100 * res.net / res.revenue, 1) : null;
    Object.keys(res.byBranch).forEach(function (b) { var x = res.byBranch[b]; ["revenue", "direct", "indirect"].forEach(function (k) { x[k] = round(x[k]); }); x.gross = round(x.revenue - x.direct); x.net = round(x.gross - x.indirect); });
    res.byCatList = Object.keys(res.byCat).map(function (k) { var c = res.byCat[k]; c.amount = round(c.amount); return c; }).sort(function (a, b) { return b.amount - a.amount; });
    res.pendingTotal = round(res.pending.reduce(function (a, e) { return a + expShare(e, br); }, 0));
    res.unpaidTotal = round(res.unpaid.reduce(function (a, e) { return a + expShare(e, br); }, 0));
    return res;
  }
  /* report date ranges (Lagos days) */
  function weekStart(day) { var d = new Date(day + "T12:00:00Z"), w = (d.getUTCDay() + 6) % 7; return addDays(day, -w); }
  function period(preset, today, from, to) {
    if (preset === "today") return { from: today, to: today, label: "Today" };
    if (preset === "week") return { from: weekStart(today), to: today, label: "This week" };
    if (preset === "month") return { from: today.slice(0, 8) + "01", to: today, label: "This month" };
    if (preset === "last_month") { var lm = addDays(today.slice(0, 8) + "01", -1); return { from: lm.slice(0, 8) + "01", to: lm, label: "Last month" }; }
    return { from: from || today, to: to || today, label: "Custom" };
  }
  /* the same span one month earlier (month-on-month) */
  function prevMonthRange(from, to) {
    function back(day) { var y = +day.slice(0, 4), m = +day.slice(5, 7) - 1; if (m < 1) { m = 12; y--; } var last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return y + "-" + String(m).padStart(2, "0") + "-" + String(Math.min(+day.slice(8, 10), last)).padStart(2, "0"); }
    return { from: back(from), to: back(to) };
  }
  function pct(a, b) { return b ? round(100 * (a - b) / Math.abs(b), 1) : null; }
  /* short "headlines" written from the numbers */
  function headlines(o) {
    // o: {pnl, prev, topItem, bottomItem, branchRev:{name: amount}, voids, discounts, lowCount, qaFail, ncrOpen, pendingCount, cardTopups, shortTransfers}
    var h = [], p = o.pnl;
    var ch = pct(p.revenue, o.prev ? o.prev.revenue : 0);
    h.push("Net revenue " + naira(p.revenue) + " from " + p.orders + " order" + (p.orders === 1 ? "" : "s") + (ch != null ? " (" + (ch >= 0 ? "up " : "down ") + Math.abs(ch) + "% on the month before)" : "") + ".");
    var names = Object.keys(o.branchRev || {});
    if (names.length > 1) { names.sort(function (a, b) { return o.branchRev[b] - o.branchRev[a]; }); var tot = names.reduce(function (a, n) { return a + o.branchRev[n]; }, 0); if (tot > 0) h.push(names[0] + " led with " + naira(o.branchRev[names[0]]) + " (" + Math.round(100 * o.branchRev[names[0]] / tot) + "% of sales)."); }
    if (p.revenue) h.push("Gross profit " + naira(p.gross) + " (" + p.grossPct + "%), net profit " + naira(p.net) + " (" + p.netPct + "%) after " + naira(p.direct + p.indirect) + " approved expenses.");
    else if (p.direct + p.indirect) h.push("No sales in this period against " + naira(p.direct + p.indirect) + " approved expenses.");
    if (o.topItem) h.push("Best seller: " + o.topItem.name + " (" + o.topItem.qty + " sold, " + naira(o.topItem.revenue) + ").");
    if (p.pending.length) h.push(p.pending.length + " expense" + (p.pending.length === 1 ? "" : "s") + " (" + naira(p.pendingTotal) + ") still awaiting approval: not counted above.");
    if (p.voidCount || p.discounts) h.push("Voids " + p.voidCount + " (" + naira(p.voids) + "), discounts " + naira(p.discounts) + ".");
    if (o.ncrOpen || o.qaFail) h.push("QA: " + (o.qaFail || 0) + " failed check" + (o.qaFail === 1 ? "" : "s") + ", " + (o.ncrOpen || 0) + " open NCR" + (o.ncrOpen === 1 ? "" : "s") + ".");
    if (o.lowCount) h.push(o.lowCount + " stock item" + (o.lowCount === 1 ? " is" : "s are") + " low or out.");
    if (o.shortTransfers) h.push(o.shortTransfers + " transfer" + (o.shortTransfers === 1 ? "" : "s") + " Utako → Garki arrived short.");
    return h;
  }

  /* ================= v1.5 (Dec 28, 2026): reorder levels + low-stock suggestions (mirror of suya.reorder_plan, sql/09) ================= */
  function unitStep(u) { u = String(u || "").toLowerCase(); return u === "kg" || u === "l" ? 0.5 : u === "g" || u === "ml" ? 50 : 1; }
  function unitUp(q, u) { if (q == null) return null; if (q <= 0) return 0; var s = unitStep(u); return round(Math.ceil(round(q / s, 6)) * s, 4); }
  function unitDown(q, u) { if (q == null) return null; if (q <= 0) return 0; var s = unitStep(u); return round(Math.floor(round(q / s, 6)) * s, 4); }
  var USAGE_KINDS = ["sale", "void", "waste", "use"];
  /* o: { moves, ingredients, levels (reorder_levels rows), branches, purchaseOrders, today } → { day, central, branches: {b: {ing: row}} }
     usage = −(sale + void + waste + use) over the 14 full days before today; level = avg × lead days (default 2), par = avg × lead × 2,
     both rounded UP to the unit; no history → blank. A branch that is not central gets a transfer from central's spare (above central's
     own reorder level) first; whatever is still missing is bought by central together with its own need. */
  function reorderPlan(o) {
    var d = o.today || lagosDay(), from = addDays(d, -14), res = {}, central = null;
    var bs = (o.branches || []).filter(function (b) { return !b.deleted; }).sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
    bs.forEach(function (b) { if (b.is_central && !central) central = b.id; });
    var ings = (o.ingredients || []).filter(function (i) { return !i.deleted && i.active !== false; });
    var oh = {}, us = {}, un = {}, lv = {}, cost = {}, costAt = {};
    (o.moves || []).forEach(function (m) {
      if (m.deleted) return; var k = m.branch_id + ":" + m.ingredient_id;
      oh[k] = round((oh[k] || 0) + (+m.qty), 4);
      if (USAGE_KINDS.indexOf(m.kind) >= 0 && m.day >= from && m.day < d) { us[k] = round((us[k] || 0) - (+m.qty), 4); un[k] = (un[k] || 0) + 1; }
    });
    (o.levels || []).forEach(function (l) { if (!l.deleted) lv[l.branch_id + ":" + l.ingredient_id] = l; });
    (o.purchaseOrders || []).forEach(function (p) {
      if (p.deleted || ["purchased", "qa_passed", "stocked"].indexOf(p.status) < 0) return;
      var at = p.purchased_at || p.updated_at || "";
      (p.lines || []).forEach(function (l) { if (l.actual_cost == null || l.actual_cost === "") return; if (!costAt[l.ingredient_id] || at > costAt[l.ingredient_id]) { costAt[l.ingredient_id] = at; cost[l.ingredient_id] = +l.actual_cost; } });
    });
    bs.forEach(function (b) {
      var row = res[b.id] = {};
      ings.forEach(function (i) {
        var k = b.id + ":" + i.id, L = lv[k] || {}, q = oh[k] || 0, avg = un[k] ? Math.max(us[k], 0) / 14 : null, lead = L.lead_days != null ? +L.lead_days : 2;
        var x = { ingredient_id: i.id, name: i.name, unit: i.unit, on_hand: q, avg_daily: avg == null ? null : round(avg, 4), lead_days: lead,
          suggested_level: avg == null ? null : unitUp(avg * lead, i.unit), suggested_par: avg == null ? null : unitUp(avg * lead * 2, i.unit),
          set_level: L.level != null ? +L.level : null, set_par: L.par != null ? +L.par : null, last_cost: cost[i.id] != null ? cost[i.id] : null };
        x.level = x.set_level != null ? x.set_level : x.suggested_level;
        x.par = x.set_par != null ? x.set_par : x.suggested_par != null ? x.suggested_par : x.level != null ? unitUp(x.level * 2, i.unit) : null;
        x.days_left = avg > 0 ? round(Math.max(q, 0) / avg, 1) : null;
        x.low = x.level != null && q <= x.level;
        x.status = q < 0 ? "negative" : x.level == null ? "no_level" : q <= 0 ? "out" : q <= x.level ? "low" : "ok";
        x.need = x.low ? unitUp(Math.max(x.par - q, 0), i.unit) : 0;
        x.transfer = 0; x.transfer_out = 0; x.from_central = 0; x.buy = 0; x.for_others = 0;
        row[i.id] = x;
      });
    });
    bs.forEach(function (b) {
      if (b.id === central) return;
      Object.keys(res[b.id]).forEach(function (k) {
        var g = res[b.id][k], rem = g.need;
        if (central && rem > 0) {
          var c = res[central][k], spare = Math.max(0, c.on_hand - (c.level || 0) - c.transfer_out), tr = unitDown(Math.min(rem, spare), g.unit);
          g.transfer = tr; rem = round(rem - tr, 4); c.transfer_out = round(c.transfer_out + tr, 4); c.for_others = round(c.for_others + rem, 4);
        }
        g.from_central = rem;
      });
    });
    if (central) Object.keys(res[central]).forEach(function (k) {
      var c = res[central][k], ohc = c.on_hand - c.transfer_out;
      var own = c.level != null && ohc <= c.level ? Math.max(c.par - ohc, 0) : 0;
      c.buy = unitUp(own + c.for_others, c.unit);
    });
    return { day: d, central: central, branches: res };
  }
  /* the lines a draft purchase list gets (central branch, buy > 0), sorted by name — same as suya._draft_lists */
  function draftLines(plan) {
    if (!plan.central) return [];
    var rows = plan.branches[plan.central] || {};
    return Object.keys(rows).map(function (k) { return rows[k]; }).filter(function (x) { return x.buy > 0; }).sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; })
      .map(function (x) { return { ingredient_id: x.ingredient_id, qty: x.buy, est_cost: x.last_cost, suggested: true, for_others: x.for_others, on_hand: x.on_hand, level: x.level, par: x.par }; });
  }

  var api = {
    TZ: TZ, lagosDay: lagosDay, lagosHour: lagosHour, lagosTime: lagosTime, addDays: addDays, round: round, naira: naira, qtyFmt: qtyFmt, uuid: uuid,
    itemLabel: itemLabel, sellable: sellable, cartTotals: cartTotals, settle: settle, usageFor: usageFor, saleMoves: saleMoves,
    onHand: onHand, dailySheet: dailySheet, unitCosts: unitCosts, stockValue: stockValue, lowStock: lowStock, liveSales: liveSales,
    saleCogs: saleCogs, summary: summary, shiftCash: shiftCash, QA_KINDS: QA_KINDS, DAILY_REQUIRED: DAILY_REQUIRED, qaResult: qaResult,
    csv: csv, receiptText: receiptText, cardBalance: cardBalance, canRedeem: canRedeem,
    sellState: sellState, PO_ROLES: PO_ROLES, FUND_ROLES: FUND_ROLES, poFunds: poFunds, fundBlock: fundBlock, fundCan: fundCan, fundAudience: fundAudience, STOCK_CATS: STOCK_CATS, ingCategory: ingCategory, dupStockName: dupStockName, PO_FLOW: PO_FLOW, PO_LABEL: PO_LABEL, poBlock: poBlock, poCan: poCan, FUNDS_WAIT: FUNDS_WAIT, poWaitingFunds: poWaitingFunds, poFundsLocked: poFundsLocked, poAudience: poAudience, branchRoles: branchRoles, poTotals: poTotals, poShort: poShort, lineShort: lineShort,
    EXP_CATS: EXP_CATS, expCatLabel: expCatLabel, EXP_STATUS: EXP_STATUS, METHOD_LABEL: METHOD_LABEL, ROLES: ROLES, FULL: FULL, RULES: RULES, SCREENS: SCREENS, REPORTS: REPORTS,
    ACCESS_ACTIONS: ACCESS_ACTIONS, ROLE_DESC: ROLE_DESC, accessMatrix: accessMatrix, accessActing: accessActing, accessDiff: accessDiff,
    expBlock: expBlock, expCan: expCan, expAudience: expAudience, expPayers: expPayers, evenSplit: evenSplit, splitOk: splitOk, expShare: expShare, expTouches: expTouches,
    expCounts: expCounts, purchaseLines: purchaseLines, nextDue: nextDue, dueDates: dueDates, recurringId: recurringId, pnl: pnl, period: period, weekStart: weekStart,
    prevMonthRange: prevMonthRange, pct: pct, headlines: headlines,
    unitStep: unitStep, unitUp: unitUp, unitDown: unitDown, reorderPlan: reorderPlan, draftLines: draftLines
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SS = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
