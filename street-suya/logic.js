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
  /* quantities to deduct for a sale's lines: {ingredient_id: qty} (positive numbers) */
  function usageFor(lines, recipeLines) {
    var idx = recipeIndex(recipeLines), use = {};
    (lines || []).forEach(function (l) {
      (idx[l.item_id] || []).forEach(function (r) { use[r.ingredient_id] = round((use[r.ingredient_id] || 0) + (+r.qty) * (+l.qty), 4); });
    });
    return use;
  }
  /* stock moves for a sale (sign -1) or its void (sign +1). Deterministic ids → a retried/duplicated sync never double-deducts. */
  function saleMoves(sale, recipeLines, kind) {
    kind = kind || "sale";
    var sign = kind === "sale" ? -1 : 1, use = usageFor(sale.lines, recipeLines), out = [];
    Object.keys(use).sort().forEach(function (ing) {
      out.push({ id: sale.id + ":" + kind + ":" + ing, branch_id: sale.branch_id, ingredient_id: ing, qty: round(sign * use[ing], 4),
        kind: kind, day: kind === "sale" ? sale.day : lagosDay(), at: kind === "sale" ? sale.at : new Date().toISOString(), ref_id: sale.id, note: sale.number });
    });
    return out;
  }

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
    (o.expenses || []).forEach(function (e) {
      if (e.deleted || (o.branch && e.branch_id !== o.branch) || !inRange(e.day, o.from, o.to)) return;
      res.expenses += +e.amount;
      var d = res.byDay[e.day] || (res.byDay[e.day] = { revenue: 0, count: 0, cogs: 0 }); d.expenses = (d.expenses || 0) + (+e.amount);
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
    (expenses || []).forEach(function (e) { if (e.shift_id === shift.id && e.method === "cash" && !e.deleted) exp += +e.amount; });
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

  var api = {
    TZ: TZ, lagosDay: lagosDay, lagosHour: lagosHour, lagosTime: lagosTime, addDays: addDays, round: round, naira: naira, qtyFmt: qtyFmt, uuid: uuid,
    itemLabel: itemLabel, sellable: sellable, cartTotals: cartTotals, settle: settle, usageFor: usageFor, saleMoves: saleMoves,
    onHand: onHand, dailySheet: dailySheet, unitCosts: unitCosts, stockValue: stockValue, lowStock: lowStock, liveSales: liveSales,
    saleCogs: saleCogs, summary: summary, shiftCash: shiftCash, QA_KINDS: QA_KINDS, DAILY_REQUIRED: DAILY_REQUIRED, qaResult: qaResult,
    csv: csv, receiptText: receiptText, cardBalance: cardBalance, canRedeem: canRedeem
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SS = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
