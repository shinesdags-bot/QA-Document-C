/* Meats R Us Manufacturing — dashboard UI. Data rules are enforced by the database; this file renders and asks. */
(function () {
  "use strict";
  var X = window.MFG, CFG = window.MFG_CONFIG || {};
  var D = null, M = {}, charts = {};
  var ui = { runFilter: "all", runQ: "", recFilter: "all", repFrom: "", repTo: "", actQ: "", draft: null, complete: {} };
  var RANK = { viewer: 1, inventory_officer: 2, production_manager: 3, admin: 4 };
  var ROLE_LABEL = { viewer: "Viewer", inventory_officer: "Inventory Officer", production_manager: "Production Manager", admin: "Admin" };
  var SCREENS = [
    { id: "overview", label: "Overview", ic: "i-home", min: 1 },
    { id: "runs", label: "Production Runs", ic: "i-factory", min: 1 },
    { id: "newrun", label: "New Run", ic: "i-plus", min: 3 },
    { id: "recipes", label: "Recipes", ic: "i-book", min: 1 },
    { id: "yield", label: "Yield & Waste", ic: "i-gauge", min: 1, hideFor: ["inventory_officer"] },
    { id: "activity", label: "Activity", ic: "i-log", min: 1 },
    { id: "run", label: "Run", ic: "i-factory", min: 1, hidden: true }
  ];
  var STATUS = {
    draft: { t: "Draft", c: "#78909C" }, in_progress: { t: "In progress", c: "#1E6FE0" }, completed: { t: "Completed", c: "#7B2CBF" },
    sent: { t: "Sent to Inventory", c: "#E07800" }, received: { t: "Received", c: "#2E7D32" }, cancelled: { t: "Cancelled", c: "#90A4AE" }
  };
  var STAGE = { breakdown: { t: "Breakdown", s: "carcass / whole → parts", c: "#0A2463" }, cut: { t: "Cutting", s: "parts → finished cuts", c: "#00897B" } };

  // ------------------------------------------------------------------ helpers
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ic(id) { return '<svg class="ic"><use href="#' + id + '"/></svg>'; }
  function rank() { return D ? (RANK[D.role] || 0) : 0; }
  function can(min) { return rank() >= RANK[min]; }
  function n(x) { return Number(x) || 0; }
  function r3(x) { return Math.round(n(x) * 1000) / 1000; }
  function nf(x, max) { return n(x).toLocaleString("en-NG", { maximumFractionDigits: max == null ? 3 : max }); }
  function kg(q) { q = r3(q); if (q !== 0 && Math.abs(q) < 1) return nf(q * 1000, 0) + " g"; return nf(q) + " kg"; }
  function pct(v, d) { return v == null || v === "" ? "—" : nf(v, d == null ? 1 : d) + "%"; }
  function lagos(ts, opt) {
    if (!ts) return "";
    return new Intl.DateTimeFormat("en-GB", Object.assign({ timeZone: "Africa/Lagos", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }, opt || {})).format(new Date(ts));
  }
  function fmtDay(d, long) {
    if (!d) return "—";
    var x = new Date(d + "T12:00:00Z");
    return x.toLocaleDateString("en-GB", long ? { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" } : { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
  }
  function addDays(d, k) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); }
  function toast(msg, kind) {
    var t = $("#toast"); t.className = "toast" + (kind ? " toast--" + kind : ""); t.textContent = msg;
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.add("hidden"); }, kind === "err" ? 9000 : 4500);
  }
  function friendly(e) { return (e && e.message ? e.message : String(e)).replace(/^ERROR:\s*/, ""); }
  function dlg(title, html, onMount) {
    var d = $("#dlg"); $("#dlgTitle").textContent = title; $("#dlgBody").innerHTML = html;
    if (!d.open) d.showModal();
    if (onMount) onMount($("#dlgBody"));
  }
  function closeDlg() { var d = $("#dlg"); if (d.open) d.close(); }
  $("#dlgX").addEventListener("click", closeDlg);
  async function busy(btn, fn) {
    if (btn) { btn.disabled = true; var t = btn.innerHTML; btn.innerHTML = "Working…"; }
    try { return await fn(); }
    finally { if (btn) { btn.disabled = false; btn.innerHTML = t; } }
  }
  function csv(rows) {
    return rows.map(function (r) { return r.map(function (c) { var s = String(c == null ? "" : c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(","); }).join("\r\n");
  }
  function download(name, text) {
    var b = new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }), a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function chip(t, c, solid) { return '<span class="chip' + (solid ? " chip--solid" : "") + '" style="--c:' + c + '">' + esc(t) + "</span>"; }
  function stChip(s) { var x = STATUS[s] || { t: s, c: "#607D8B" }; return chip(x.t, x.c); }
  function stageChip(s) { var x = STAGE[s] || STAGE.cut; return chip(x.t, x.c); }

  // ------------------------------------------------------------------ derived data
  function derive() {
    M = { cat: {}, prod: {}, loc: {}, batch: {}, recipe: {}, run: {}, inputs: {}, outputs: {}, transfers: {}, rlines: {}, byProdLoc: {}, onHand: {} };
    D.categories.forEach(function (c) { M.cat[c.id] = c; });
    M.subs = D.categories.filter(function (c) { return c.parent_id; }).sort(function (a, b) { return a.sort - b.sort || a.name.localeCompare(b.name); });
    D.products.forEach(function (p) { M.prod[p.id] = p; M.onHand[p.id] = 0; });
    D.locations.forEach(function (l) { M.loc[l.id] = l; });
    D.batches.forEach(function (b) { M.batch[b.id] = b; });
    D.stock.forEach(function (s) { var k = s.product_id + ":" + s.location_id; M.byProdLoc[k] = (M.byProdLoc[k] || 0) + n(s.qty); M.onHand[s.product_id] = (M.onHand[s.product_id] || 0) + n(s.qty); });
    D.recipes.forEach(function (r) { M.recipe[r.id] = r; M.rlines[r.id] = []; });
    D.recipeLines.forEach(function (l) { (M.rlines[l.recipe_id] = M.rlines[l.recipe_id] || []).push(l); });
    D.runs.forEach(function (r) { M.run[r.id] = r; M.inputs[r.id] = []; M.outputs[r.id] = []; M.transfers[r.id] = []; });
    D.inputs.forEach(function (i) { if (M.inputs[i.run_id]) M.inputs[i.run_id].push(i); });
    D.outputs.forEach(function (o) { if (M.outputs[o.run_id]) M.outputs[o.run_id].push(o); });
    D.transfers.slice().sort(function (a, b) { return a.id - b.id; }).forEach(function (t) { if (M.transfers[t.run_id]) M.transfers[t.run_id].push(t); });
    M.pending = D.transfers.filter(function (t) { return t.status === "pending"; });
    M.tol = n(D.settings.mfg_low_yield_tolerance === undefined ? 5 : D.settings.mfg_low_yield_tolerance);
  }
  function pname(id) { var p = M.prod[id]; return p ? p.name : "?"; }
  function catOf(p) { return (p && M.cat[p.category_id]) || { name: "?", color: "#607D8B" }; }
  function speciesOf(recipe) {
    var out = (M.rlines[recipe.id] || []).filter(function (l) { return l.role === "output"; })[0];
    return out ? catOf(M.prod[out.product_id]) : { name: "Other", color: "#607D8B", sort: 999 };
  }
  function kgProducts() { return D.products.filter(function (p) { return p.unit === "kg" && p.active; }); }
  function productOptions(sel, filter) {
    var h = '<option value="">— choose product —</option>';
    M.subs.forEach(function (c) {
      var ps = kgProducts().filter(function (p) { return p.category_id === c.id && (!filter || filter(p)); }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      if (!ps.length) return;
      h += '<optgroup label="' + esc(c.name) + '">' + ps.map(function (p) {
        return '<option value="' + p.id + '"' + (String(sel) === String(p.id) ? " selected" : "") + ">" + esc(p.name) + (p.production_only ? " · production only" : "") + "</option>";
      }).join("") + "</optgroup>";
    });
    return h;
  }
  function locOptions(sel, pid) {
    return D.locations.filter(function (l) { return l.active; }).map(function (l) {
      var q = pid ? (M.byProdLoc[pid + ":" + l.id] || 0) : null;
      return '<option value="' + l.id + '"' + (String(sel) === String(l.id) ? " selected" : "") + ">" + esc(l.name) + (pid ? " · " + kg(q) : "") + "</option>";
    }).join("");
  }
  function bestLoc(pid) {
    var l = D.locations.filter(function (x) { return x.active && (M.byProdLoc[pid + ":" + x.id] || 0) > 0; })[0];
    return (l || D.locations[0] || {}).id;
  }
  function batchesAt(pid, lid) {
    return D.stock.filter(function (s) { return s.product_id === +pid && s.location_id === +lid && n(s.qty) > 0; })
      .map(function (s) { return { b: M.batch[s.batch_id] || { id: s.batch_id, lot_no: "?" }, qty: n(s.qty) }; })
      .sort(function (x, y) { var ex = x.b.expiry_date || "9999", ey = y.b.expiry_date || "9999"; return ex < ey ? -1 : ex > ey ? 1 : (x.b.received_at || "") < (y.b.received_at || "") ? -1 : 1; });
  }
  function batchOptions(pid, lid, sel) {
    var bs = pid && lid ? batchesAt(pid, lid) : [];
    return '<option value="">FIFO (automatic)' + (bs[0] ? " → " + esc(bs[0].b.lot_no) : "") + "</option>" + bs.map(function (x, i) {
      return '<option value="' + x.b.id + '"' + (String(sel) === String(x.b.id) ? " selected" : "") + ">" + esc(x.b.lot_no) + " · " + (x.b.expiry_date ? "exp " + fmtDay(x.b.expiry_date) : "no expiry") + " · " + kg(x.qty) + (i === 0 ? " (FIFO next)" : "") + "</option>";
    }).join("");
  }
  function runYield(r) { return r.yield_pct == null ? null : n(r.yield_pct); }
  function yieldColor(r) {
    if (r.yield_pct == null) return "#90A4AE";
    if (r.low_yield) return "#D32F2F";
    if (r.expected_yield_pct != null && n(r.yield_pct) < n(r.expected_yield_pct)) return "#E07800";
    return "#2E7D32";
  }
  function doneRuns(from, to) {
    return D.runs.filter(function (r) { return ["completed", "sent", "received"].indexOf(r.status) >= 0 && r.run_date && (!from || r.run_date >= from) && (!to || r.run_date <= to); });
  }
  function agg(runs) {
    var a = { runs: runs.length, kin: 0, kout: 0, waste: 0, loss: 0, low: 0 };
    runs.forEach(function (r) { a.kin += n(r.kg_in); a.kout += n(r.kg_out); a.waste += n(r.waste_kg); a.loss += n(r.loss_kg); if (r.low_yield) a.low++; });
    a.yield = a.kin > 0 ? a.kout / a.kin * 100 : null;
    a.wastePct = a.kin > 0 ? a.waste / a.kin * 100 : null;
    return a;
  }

  // ------------------------------------------------------------------ shell / routing
  function screenOk(s) { return rank() >= s.min && !(s.hideFor && s.hideFor.indexOf(D.role) >= 0); }
  function renderTabs(cur) {
    var inprog = D.runs.filter(function (r) { return r.status === "in_progress"; }).length;
    $("#tabs").innerHTML = SCREENS.filter(function (s) { return screenOk(s) && !s.hidden; }).map(function (s) {
      var on = s.id === cur || (cur === "run" && s.id === "runs");
      var badge = s.id === "runs" && inprog ? '<span class="badge" style="background:#1E6FE0">' + inprog + "</span>" : "";
      return '<a href="#' + s.id + '" class="' + (on ? "on" : "") + '">' + ic(s.ic) + esc(s.label) + badge + "</a>";
    }).join("");
  }
  function hashParts() { var h = (location.hash || "#overview").slice(1); var p = h.split("?"); var q = {}; (p[1] || "").split("&").forEach(function (kv) { var a = kv.split("="); if (a[0]) q[a[0]] = decodeURIComponent(a[1] || ""); }); return { id: p[0], q: q }; }
  function route() {
    if (!D || D.access !== "ok") return;
    var hp = hashParts();
    var s = SCREENS.filter(function (x) { return x.id === hp.id; })[0];
    if (!s || !screenOk(s)) { s = SCREENS[0]; if (location.hash && location.hash.indexOf("access_token") < 0) history.replaceState(null, "", "#overview"); }
    renderTabs(s.id);
    Object.keys(charts).forEach(function (k) { try { charts[k].destroy(); } catch (e) {} delete charts[k]; });
    var main = $("#main");
    try { main.innerHTML = VIEWS[s.id](hp.q); if (AFTER[s.id]) AFTER[s.id](main, hp.q); }
    catch (e) { console.error(e); main.innerHTML = '<div class="panel"><div class="msg msg--err">Could not draw this screen: ' + esc(friendly(e)) + "</div></div>"; }
    if (!route.keepScroll) window.scrollTo(0, 0);
    route.keepScroll = false;
  }
  window.addEventListener("hashchange", route);
  function ph(icon, title, sub, actions) {
    return '<div class="ph"><div class="ph__ic">' + ic(icon) + '</div><div><h1>' + esc(title) + "</h1>" + (sub ? "<p>" + sub + "</p>" : "") + "</div>" +
      (actions ? '<div class="ph__act">' + actions + "</div>" : "") + "</div>";
  }
  function kpi(label, v, unit, sub, color, icon, href) {
    return '<a class="kpi" style="--c:' + color + ';text-decoration:none;color:inherit" href="' + href + '"><div class="kpi__top"><span class="kpi__label">' + esc(label) + '</span><span class="kpi__ic">' + ic(icon) + "</span></div>" +
      '<div class="kpi__v">' + v + (unit ? "<small>" + unit + "</small>" : "") + '</div><div class="kpi__s">' + esc(sub) + "</div></a>";
  }
  function actRow(a) { return '<div class="act"><time>' + esc(lagos(a.at)) + "</time><div>" + esc(a.detail) + "<small>" + esc((a.who || "").replace(/ \(.*\)$/, "")) + "</small></div></div>"; }
  function runLink(r) { return '<a class="rowlink mono" href="#run?id=' + r.id + '">' + esc(r.code) + "</a>"; }

  var VIEWS = {}, AFTER = {};

  /* ---------------- Overview ---------------- */
  VIEWS.overview = function () {
    var t = D.today, todays = D.runs.filter(function (r) { return r.run_date === t && r.status !== "cancelled"; });
    var a = agg(doneRuns(t, t));
    var kinToday = todays.reduce(function (s, r) { return s + n(r.kg_in); }, 0);
    var inprog = D.runs.filter(function (r) { return r.status === "in_progress"; });
    var drafts = D.runs.filter(function (r) { return r.status === "draft"; });
    var awaitingSend = D.runs.filter(function (r) { return r.status === "completed"; });
    var lows = doneRuns(addDays(t, -6), t).filter(function (r) { return r.low_yield; });
    var review = D.recipes.filter(function (r) { return r.active && r.needs_review; });
    var pendKg = M.pending.reduce(function (s, x) { return s + n(x.qty_sent); }, 0);
    var b = "";
    if (lows.length) b += '<div class="banner banner--bad">' + ic("i-flag") + "<span><b>" + lows.length + " low-yield run" + (lows.length > 1 ? "s" : "") + "</b> in the last 7 days (more than " + nf(M.tol, 1) + " points below the recipe’s expected yield).</span><a href=\"#yield\">Review</a></div>";
    if (M.pending.length) b += '<div class="banner banner--warn">' + ic("i-truck") + "<span><b>" + M.pending.length + " transfer" + (M.pending.length > 1 ? "s" : "") + " (" + kg(pendKg) + ")</b> waiting for Inventory to confirm receipt — not in stock until received.</span><a href=\"" + esc(CFG.invUrl || "../inventory/") + '#incoming">Open Inventory</a></div>';
    if (awaitingSend.length) b += '<div class="banner banner--violet">' + ic("i-check") + "<span><b>" + awaitingSend.length + " completed run" + (awaitingSend.length > 1 ? "s" : "") + "</b> not yet sent to Inventory.</span><a href=\"#runs\">Send</a></div>";
    if (review.length && can("production_manager")) b += '<div class="banner banner--info">' + ic("i-book") + "<span><b>" + review.length + " recipe" + (review.length > 1 ? "s" : "") + " need review</b> — seeded from Odoo without inputs’ quantities or expected yields. Set the expected yield so low-yield runs can be flagged.</span><a href=\"#recipes\">Recipes</a></div>";
    var acts = D.activity.filter(function (x) { return x.kind === "production" || x.kind === "production_in" || x.kind === "recipe"; }).slice(0, 8).map(actRow).join("");
    return ph("i-factory", "Manufacturing overview", fmtDay(t, true) + " · Lagos · two stages: breakdown (carcass/whole → parts) and cutting (parts → finished cuts)",
        can("production_manager") ? '<a class="btn btn--primary" href="#newrun">' + ic("i-plus") + "New production run</a>" : "") +
      (b ? '<div class="banners">' + b + "</div>" : "") +
      '<div class="kpis">' +
        kpi("Runs today", nf(todays.length, 0), "", inprog.length + " in progress · " + drafts.length + " draft", "#1E6FE0", "i-factory", "#runs") +
        kpi("Kg in today", nf(kinToday, 1), "kg", "consumed from Inventory", "#0A2463", "i-in", "#runs") +
        kpi("Kg out today", nf(a.kout, 1), "kg", "completed runs", "#2E7D32", "i-out", "#runs") +
        kpi("Yield today", a.yield == null ? "—" : nf(a.yield, 1), a.yield == null ? "" : "%", a.runs ? "weighted, " + a.runs + " completed" : "no completed run yet", a.low ? "#D32F2F" : "#00897B", "i-gauge", "#yield") +
        kpi("Waste today", nf(a.waste, 1), "kg", a.wastePct == null ? "trim / waste recorded" : nf(a.wastePct, 1) + "% of input", "#E07800", "i-trash", "#yield") +
        kpi("Pending transfers", nf(M.pending.length, 0), "", M.pending.length ? kg(pendKg) + " awaiting receipt" : "nothing waiting", M.pending.length ? "#7B2CBF" : "#2E7D32", "i-truck", "#runs") +
      "</div>" +
      '<div class="grid3 charts">' +
        '<div class="panel"><div class="panel__h">' + ic("i-chart") + "Kg in vs out · 14 days<small>completed runs</small></div><div class=\"chartbox\"><canvas id=\"chIO\"></canvas></div></div>" +
        '<div class="panel"><div class="panel__h">' + ic("i-gauge") + "Yield % · 14 days<small>weighted by kg in</small></div><div class=\"chartbox\"><canvas id=\"chY\"></canvas></div></div>" +
        '<div class="panel"><div class="panel__h">' + ic("i-book") + "Yield by recipe · 30 days<small>vs expected</small></div><div class=\"chartbox\"><canvas id=\"chR\"></canvas></div></div>" +
      "</div>" +
      '<div class="grid2" style="margin-top:16px;grid-template-columns:1.5fr 1fr">' +
        '<div class="panel"><div class="panel__h">' + ic("i-factory") + "Today’s runs<small>" + fmtDay(t) + "</small></div>" + runTable(todays.concat(inprog.filter(function (r) { return r.run_date !== t; })).concat(drafts), true) + "</div>" +
        '<div class="stack"><div class="panel"><div class="panel__h">' + ic("i-flag") + "Low-yield flags · 7 days<small>" + lows.length + "</small></div>" +
          (lows.length ? '<table class="tbl"><thead><tr><th>Run</th><th>Recipe</th><th class="r">Yield</th><th class="r">Expected</th></tr></thead><tbody>' + lows.map(function (r) {
            return "<tr><td>" + runLink(r) + "</td><td>" + esc(r.recipe_name) + '</td><td class="r num neg"><b>' + pct(r.yield_pct) + '</b></td><td class="r num">' + pct(r.expected_yield_pct) + "</td></tr>"; }).join("") + "</tbody></table>"
            : '<div class="empty">No low-yield runs. (Runs are flagged only when the recipe has an expected yield.)</div>') + "</div>" +
        '<div class="panel"><div class="panel__h">' + ic("i-log") + 'Recent production activity<small><a href="#activity">All</a></small></div><div class="actlist">' + (acts || '<div class="empty">No production yet.</div>') + "</div></div></div>" +
      "</div>";
  };
  function runTable(runs, compact) {
    if (!runs.length) return '<div class="empty">No runs' + (compact ? " today" : "") + "." + (compact && can("production_manager") ? ' <a href="#newrun">Start one</a>.' : "") + "</div>";
    return '<div class="tblwrap" style="max-height:' + (compact ? 420 : 640) + 'px"><table class="tbl"><thead><tr><th>Run</th><th>Date</th><th>Recipe</th><th>Stage</th><th>Status</th><th class="r">Kg in</th><th class="r">Kg out</th><th class="r">Waste</th><th class="r">Yield</th>' + (compact ? "" : "<th>Transfers</th>") + "</tr></thead><tbody>" +
      runs.map(function (r) {
        var tr = M.transfers[r.id] || [], pend = tr.filter(function (t) { return t.status === "pending"; }).length;
        return '<tr class="click" data-run="' + r.id + '"><td>' + runLink(r) + "</td><td>" + (r.run_date ? fmtDay(r.run_date).slice(0, 6) : '<span class="muted">—</span>') + "</td><td>" + esc(r.recipe_name) + "</td><td>" + stageChip(r.stage) + "</td><td>" + stChip(r.status) +
          '</td><td class="r num">' + (n(r.kg_in) ? kg(r.kg_in) : "—") + '</td><td class="r num">' + (r.yield_pct != null ? kg(r.kg_out) : "—") + '</td><td class="r num">' + (r.yield_pct != null ? kg(r.waste_kg) : "—") +
          '</td><td class="r num"><b style="color:' + yieldColor(r) + '">' + pct(r.yield_pct) + "</b>" + (r.low_yield ? " " + ic("i-flag").replace('class="ic"', 'class="ic" style="width:14px;height:14px;color:#D32F2F;vertical-align:-2px"') : "") + "</td>" +
          (compact ? "" : "<td>" + (tr.length ? (pend ? chip(pend + " pending", "#E07800") : chip("all received", "#2E7D32")) : '<span class="muted">—</span>') + "</td>") + "</tr>";
      }).join("") + "</tbody></table></div>";
  }
  function daySeries(days) {
    var out = [];
    for (var i = days - 1; i >= 0; i--) {
      var d = addDays(D.today, -i), a = agg(doneRuns(d, d));
      out.push({ d: d, kin: a.kin, kout: a.kout, waste: a.waste, y: a.yield });
    }
    return out;
  }
  AFTER.overview = function (root) {
    $$("tr[data-run]", root).forEach(function (tr) { tr.addEventListener("click", function (e) { if (e.target.closest("a")) return; location.hash = "#run?id=" + tr.dataset.run; }); });
    if (!window.Chart) return;
    Chart.defaults.font.family = "Geist, -apple-system, Arial, sans-serif"; Chart.defaults.color = "#5B6880";
    var se = daySeries(14), labels = se.map(function (x) { return fmtDay(x.d).slice(0, 6); });
    charts.io = new Chart($("#chIO"), { type: "bar", data: { labels: labels, datasets: [
      { label: "In", data: se.map(function (x) { return r3(x.kin); }), backgroundColor: "#0A2463", borderRadius: 4 },
      { label: "Out", data: se.map(function (x) { return r3(x.kout); }), backgroundColor: "#2D8CFF", borderRadius: 4 },
      { label: "Waste", data: se.map(function (x) { return r3(x.waste); }), backgroundColor: "#E07800", borderRadius: 4 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 12 } } }, scales: { y: { beginAtZero: true, grid: { color: "#EEF2F8" } }, x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } } } } });
    charts.y = new Chart($("#chY"), { type: "line", data: { labels: labels, datasets: [{ label: "Yield %", data: se.map(function (x) { return x.y == null ? null : Math.round(x.y * 10) / 10; }), borderColor: "#00897B", backgroundColor: "#00897B22", fill: true, tension: .3, spanGaps: true, pointRadius: 4, pointBackgroundColor: "#00897B" }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (x) { return x.raw + "%"; } } } }, scales: { y: { min: 0, max: 100, grid: { color: "#EEF2F8" }, ticks: { callback: function (v) { return v + "%"; } } }, x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } } } } });
    var rs = byRecipe(doneRuns(addDays(D.today, -29), D.today)).slice(0, 8);
    if (!rs.length) { $("#chR").parentNode.innerHTML = '<div class="empty" style="padding-top:90px">No completed runs in the last 30 days yet.</div>'; }
    else charts.r = new Chart($("#chR"), { type: "bar", data: { labels: rs.map(function (x) { return x.name; }), datasets: [
        { label: "Actual", data: rs.map(function (x) { return x.yield == null ? 0 : Math.round(x.yield * 10) / 10; }), backgroundColor: rs.map(function (x) { return x.expected != null && x.yield < x.expected - M.tol ? "#D32F2F" : "#1E6FE0"; }), borderRadius: 5 },
        { label: "Expected", data: rs.map(function (x) { return x.expected; }), backgroundColor: "#0A246333", borderRadius: 5 }] },
      options: { indexAxis: "y", maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 12 } } }, scales: { x: { min: 0, max: 100, grid: { color: "#EEF2F8" } }, y: { grid: { display: false }, ticks: { callback: shortLabel } } } } });
  };
  function shortLabel(v) { var t = this.getLabelForValue ? this.getLabelForValue(v) : String(v); return t.length > 24 ? t.slice(0, 23) + "…" : t; }
  function byRecipe(runs) {
    var g = {};
    runs.forEach(function (r) { var k = r.recipe_id || "adhoc"; (g[k] = g[k] || { name: r.recipe_id && M.recipe[r.recipe_id] ? M.recipe[r.recipe_id].name : r.recipe_name, runs: [] }).runs.push(r); });
    return Object.keys(g).map(function (k) {
      var a = agg(g[k].runs), rc = M.recipe[k];
      return { id: k, name: g[k].name, stage: rc ? rc.stage : g[k].runs[0].stage, runs: a.runs, kin: a.kin, kout: a.kout, waste: a.waste, loss: a.loss, yield: a.yield, wastePct: a.wastePct, low: a.low, expected: rc && rc.expected_yield_pct != null ? n(rc.expected_yield_pct) : null };
    }).sort(function (a, b) { return b.kin - a.kin; });
  }

  /* ---------------- Production runs ---------------- */
  VIEWS.runs = function () {
    var f = ui.runFilter, q = ui.runQ.trim().toLowerCase();
    var counts = { all: D.runs.length }; D.runs.forEach(function (r) { counts[r.status] = (counts[r.status] || 0) + 1; });
    var list = D.runs.filter(function (r) { return (f === "all" || r.status === f) && (!q || (r.code + " " + r.recipe_name + " " + r.note).toLowerCase().indexOf(q) >= 0); });
    var segs = [["all", "All"], ["draft", "Draft"], ["in_progress", "In progress"], ["completed", "Completed"], ["sent", "Sent to Inventory"], ["received", "Received"], ["cancelled", "Cancelled"]];
    return ph("i-factory", "Production runs", "Draft → In progress (inputs consumed from Inventory) → Completed (actual kg out + waste) → Sent to Inventory (pending) → Received.",
        can("production_manager") ? '<a class="btn btn--primary" href="#newrun">' + ic("i-plus") + "New run</a>" : "") +
      '<div class="seg">' + segs.map(function (s) { var c = STATUS[s[0]] ? STATUS[s[0]].c : "#0A2463"; return '<button data-rf="' + s[0] + '" style="--c:' + c + '" class="' + (f === s[0] ? "on" : "") + '">' + esc(s[1]) + ' <span class="num" style="opacity:.75">' + (counts[s[0]] || 0) + "</span></button>"; }).join("") + "</div>" +
      '<div class="panel"><div class="tools"><input class="in grow" id="rnQ" placeholder="Search run code, recipe or note…" value="' + esc(ui.runQ) + '" /><span class="muted">' + list.length + " run" + (list.length === 1 ? "" : "s") + "</span></div>" + runTable(list, false) + "</div>";
  };
  AFTER.runs = function (root) {
    $$("[data-rf]", root).forEach(function (b) { b.addEventListener("click", function () { ui.runFilter = b.dataset.rf; route(); }); });
    var q = $("#rnQ"); q.addEventListener("change", function () { ui.runQ = q.value; route(); });
    q.addEventListener("keydown", function (e) { if (e.key === "Enter") { ui.runQ = q.value; route(); } });
    $$("tr[data-run]", root).forEach(function (tr) { tr.addEventListener("click", function (e) { if (e.target.closest("a")) return; location.hash = "#run?id=" + tr.dataset.run; }); });
  };

  /* ---------------- input line editor (new run / draft / add input) ---------------- */
  function inLine(l, i) {
    return '<div class="line line--in" data-li="' + i + '">' +
      '<label class="f">Input product<select class="in" data-k="product">' + productOptions(l.product) + "</select></label>" +
      '<label class="f">From location<select class="in" data-k="location">' + locOptions(l.location, l.product) + "</select></label>" +
      '<label class="f">Batch<select class="in" data-k="batch">' + batchOptions(l.product, l.location, l.batch) + "</select></label>" +
      '<label class="f">Actual kg in<input class="in num" data-k="qty" type="number" min="0" step="0.001" placeholder="0.000" value="' + esc(l.qty || "") + '" /></label>' +
      '<button class="x" type="button" data-del="' + i + '" title="Remove line">×</button></div>';
  }
  function bindLines(box, lines, redraw, onChange) {
    $$("[data-li]", box).forEach(function (row) {
      var i = +row.dataset.li;
      $$("[data-k]", row).forEach(function (el) {
        el.addEventListener(el.tagName === "INPUT" ? "input" : "change", function () {
          var k = el.dataset.k; lines[i][k] = el.type === "checkbox" ? el.checked : el.value;
          if (k === "product") { lines[i].location = lines[i].product ? bestLoc(+lines[i].product) : ""; lines[i].batch = ""; redraw(); return; }
          if (k === "location") { lines[i].batch = ""; redraw(); return; }
          if (onChange) onChange();
        });
      });
    });
    $$("[data-del]", box).forEach(function (b) { b.addEventListener("click", function () { lines.splice(+b.dataset.del, 1); redraw(); }); });
  }

  /* ---------------- New run ---------------- */
  function newDraft(recipeId) {
    var d = { id: null, recipe: recipeId || "", note: "", inputs: [] };
    if (recipeId) (M.rlines[recipeId] || []).filter(function (l) { return l.role === "input"; }).forEach(function (l) { d.inputs.push({ product: String(l.product_id), location: String(bestLoc(l.product_id)), batch: "", qty: "" }); });
    if (!d.inputs.length) d.inputs.push({ product: "", location: String((D.locations[0] || {}).id || ""), batch: "", qty: "" });
    return d;
  }
  function recipeOptions(sel) {
    var h = '<option value="">Ad-hoc run (no recipe)</option>';
    ["breakdown", "cut"].forEach(function (st) {
      var rs = D.recipes.filter(function (r) { return r.active && r.stage === st; });
      if (rs.length) h += '<optgroup label="' + STAGE[st].t + " · " + STAGE[st].s + '">' + rs.map(function (r) { return '<option value="' + r.id + '"' + (String(sel) === String(r.id) ? " selected" : "") + ">" + esc(r.name) + (r.needs_review ? " (needs review)" : "") + "</option>"; }).join("") + "</optgroup>";
    });
    return h;
  }
  function recipeSummary(rid) {
    var r = M.recipe[rid]; if (!r) return '<div class="muted">Ad-hoc run: pick any inputs; you choose the outputs when you complete the run.</div>';
    var ls = M.rlines[rid] || [];
    return '<div class="rcard"><div class="flow">' + stageChip(r.stage) +
      (ls.filter(function (l) { return l.role === "input"; }).map(function (l) { return '<span class="pill">' + esc(pname(l.product_id)) + "</span>"; }).join("") || '<span class="muted">no typical input set</span>') +
      '<span class="arrow">→</span>' + ls.filter(function (l) { return l.role === "output"; }).map(function (l) { return '<span class="pill ' + (l.byproduct ? "pill--by" : "pill--out") + '">' + esc(pname(l.product_id)) + (l.byproduct ? " · by-product" : "") + "</span>"; }).join("") + "</div>" +
      '<div class="muted" style="font-size:12.5px">Expected yield: <b>' + pct(r.expected_yield_pct) + "</b>" + (r.needs_review ? ' · <span class="chip chip--low">needs review</span>' : "") + (r.notes ? " · " + esc(r.notes) : "") + "</div></div>";
  }
  VIEWS.newrun = function (q) {
    if (q && q.edit && M.run[+q.edit]) {
      var r = M.run[+q.edit];
      if (!ui.draft || ui.draft.id !== r.id) ui.draft = { id: r.id, recipe: r.recipe_id || "", note: r.note, inputs: (M.inputs[r.id] || []).map(function (i) { return { product: String(i.product_id), location: String(i.location_id), batch: i.batch_id ? String(i.batch_id) : "", qty: String(r3(i.qty)) }; }) };
    } else if (!ui.draft || ui.draft.id || (q && q.recipe && String(ui.draft.recipe) !== String(q.recipe))) ui.draft = newDraft(q && q.recipe ? +q.recipe : "");
    var d = ui.draft, r0 = d.id ? M.run[d.id] : null;
    return ph("i-plus", d.id ? "Edit draft " + r0.code : "New production run", "Pick a recipe (or run ad-hoc), choose the inputs from Inventory and enter the actual kg going in. Starting the run consumes them from stock (FIFO unless you pick a batch) — refused if there is not enough.") +
      '<div class="grid2" style="grid-template-columns:1.6fr 1fr;align-items:start"><div class="panel">' +
        '<div class="form" style="grid-template-columns:1.2fr 1fr"><label class="f">Recipe<select class="in" id="nrR">' + recipeOptions(d.recipe) + "</select></label>" +
        '<label class="f">Note<input class="in" id="nrN" maxlength="300" placeholder="optional — e.g. batch from Kano delivery" value="' + esc(d.note) + '" /></label></div>' +
        '<div id="nrSum" style="margin:12px 0"></div>' +
        '<div class="panel__h" style="margin-top:6px">' + ic("i-in") + "Inputs from Inventory<small>actual kg in</small></div><div class=\"lines\" id=\"nrL\"></div>" +
        '<button class="btn btn--sm" id="nrAdd" style="margin-top:10px">' + ic("i-plus") + "Add input line</button>" +
        '<div class="sumbar" style="margin-top:14px" id="nrTot"></div>' +
        '<div class="formfoot"><button class="btn btn--primary" id="nrStart">' + ic("i-play") + "Save &amp; start run (consume inputs)</button><button class=\"btn\" id=\"nrSave\">Save as draft</button>" +
        (d.id ? '<a class="btn" href="#run?id=' + d.id + '">Back to run</a>' : "") + "</div></div>" +
      '<div class="stack"><div class="panel"><div class="panel__h">' + ic("i-check") + "How a run works</div><ol style=\"margin:0;padding-left:18px;display:grid;gap:7px;font-size:13px\">" +
        "<li><b>Start</b> — inputs are taken out of Inventory now (movement “production”, counts as stock out today). All lines or none.</li>" +
        "<li><b>Complete</b> — enter the actual kg out for each output (by-products allowed) and the waste/trim. Yield and loss are worked out.</li>" +
        "<li><b>Send to Inventory</b> — outputs become pending transfers. They are <b>not</b> in stock until an Inventory Officer confirms receipt (new batch traced to this run).</li></ol></div>" +
        '<div class="panel"><div class="panel__h">' + ic("i-gauge") + "Low-yield flag</div><p class=\"muted\" style=\"margin:0\">A completed run is flagged when its yield is more than <b>" + nf(M.tol, 1) + " percentage points</b> below the recipe’s expected yield.</p></div></div></div>";
  };
  AFTER.newrun = function () {
    var d = ui.draft;
    function drawLines() {
      $("#nrL").innerHTML = d.inputs.map(inLine).join("") || '<div class="muted">No inputs yet.</div>';
      bindLines($("#nrL"), d.inputs, drawLines, totals); totals();
    }
    function totals() {
      var t = d.inputs.reduce(function (s, l) { return s + n(l.qty); }, 0), short = [];
      d.inputs.forEach(function (l) { if (l.product && l.location && n(l.qty) > (M.byProdLoc[l.product + ":" + l.location] || 0) + 1e-9) short.push(pname(+l.product)); });
      $("#nrTot").innerHTML = "<span>Total kg in: <b>" + kg(t) + "</b></span><span>" + d.inputs.length + " line" + (d.inputs.length === 1 ? "" : "s") + "</span>" +
        (short.length ? '<span class="neg"><b>Not enough stock:</b> ' + esc(short.join(", ")) + " — the server will refuse to start.</span>" : '<span class="pos">Stock available for every line</span>');
    }
    $("#nrSum").innerHTML = recipeSummary(d.recipe);
    $("#nrR").addEventListener("change", function () {
      var keepNote = $("#nrN").value, id = d.id;
      ui.draft = newDraft($("#nrR").value ? +$("#nrR").value : ""); ui.draft.note = keepNote; ui.draft.id = id; d = ui.draft;
      $("#nrSum").innerHTML = recipeSummary(d.recipe); drawLines();
    });
    $("#nrN").addEventListener("input", function () { d.note = $("#nrN").value; });
    $("#nrAdd").addEventListener("click", function () { d.inputs.push({ product: "", location: String((D.locations[0] || {}).id || ""), batch: "", qty: "" }); drawLines(); });
    drawLines();
    function payload() {
      var lines = d.inputs.filter(function (l) { return l.product || n(l.qty); });
      for (var i = 0; i < lines.length; i++) { if (!lines[i].product) throw new Error("Choose a product on every input line."); if (!(n(lines[i].qty) > 0)) throw new Error("Enter the actual kg in for " + pname(+lines[i].product) + "."); }
      return { id: d.id, recipe: d.recipe ? +d.recipe : null, note: d.note, inputs: lines };
    }
    async function save(start, btn) {
      await busy(btn, async function () {
        var p; try { p = payload(); if (start && !p.inputs.length) throw new Error("Add at least one input before starting."); } catch (e) { toast(friendly(e), "err"); return; }
        var id;
        try { id = await X.saveRun(p); } catch (e) { toast(friendly(e), "err"); return; }
        if (start) {
          var res;
          try { res = await X.startRun(id); } catch (e) { toast(friendly(e), "err"); ui.draft = null; await reload(); location.hash = "#run?id=" + id; return; }
          if (res && res.ok === false) { toast(res.message + " The run was saved as a draft.", "err"); ui.draft = null; await reload(true); location.hash = "#run?id=" + id; return; }
          toast("Run started: " + kg(res.kg_in) + " consumed from Inventory.", "ok");
        } else toast("Draft saved.", "ok");
        ui.draft = null; await reload(true); location.hash = "#run?id=" + id;
      });
    }
    $("#nrStart").addEventListener("click", function (e) { save(true, e.currentTarget); });
    $("#nrSave").addEventListener("click", function (e) { save(false, e.currentTarget); });
  };

  /* ---------------- Run detail ---------------- */
  function stepper(r) {
    var order = ["draft", "in_progress", "completed", "sent", "received"], idx = order.indexOf(r.status);
    var when = { draft: r.created_at, in_progress: r.started_at, completed: r.completed_at, sent: r.sent_at, received: r.received_at };
    if (r.status === "cancelled") return '<div class="stepper"><div class="step done"><b>1</b><span>Draft<small>' + esc(lagos(r.created_at)) + '</small></span></div><div class="step cancel cur"><b>×</b><span>Cancelled<small>' + esc(lagos(r.cancelled_at)) + " · " + esc(r.cancel_reason) + "</small></span></div></div>";
    return '<div class="stepper">' + order.map(function (s, i) {
      var cls = i < idx ? "done" : i === idx ? (s === "received" ? "done cur" : "cur") : "";
      return '<div class="step ' + cls + '"><b>' + (i < idx || s === "received" && i === idx ? "✓" : i + 1) + "</b><span>" + STATUS[s].t + "<small>" + (when[s] ? esc(lagos(when[s])) : "&nbsp;") + "</small></span></div>";
    }).join("") + "</div>";
  }
  VIEWS.run = function (q) {
    var r = M.run[+q.id];
    if (!r) return ph("i-factory", "Run not found", "") + '<div class="panel"><div class="empty">This run does not exist or is older than the loaded history. <a href="#runs">All runs</a></div></div>';
    var ins = M.inputs[r.id] || [], outs = M.outputs[r.id] || [], trs = M.transfers[r.id] || [], pm = can("production_manager");
    var acts = { draft: pm ? '<a class="btn" href="#newrun?edit=' + r.id + '">' + ic("i-edit") + 'Edit draft</a><button class="btn btn--danger" id="rdCancel">Cancel draft</button><button class="btn btn--primary" id="rdStart">' + ic("i-play") + "Start run (consume inputs)</button>" : "",
      in_progress: pm ? '<button class="btn" id="rdAdd">' + ic("i-plus") + 'Add input</button><a class="btn btn--primary" href="#run?id=' + r.id + '&complete=1">' + ic("i-check") + "Complete run</a>" : "",
      completed: pm ? '<button class="btn btn--primary" id="rdSend">' + ic("i-truck") + "Send to Inventory</button>" : "" }[r.status] || "";
    var exp = r.expected_yield_pct != null ? n(r.expected_yield_pct) : null, y = runYield(r);
    var yieldPanel = r.yield_pct == null ? "" :
      '<div class="panel" style="margin-bottom:16px"><div class="panel__h">' + ic("i-gauge") + "Yield &amp; loss<small>computed when the run was completed</small></div>" +
        '<div class="yieldbox">' +
        [["Kg in", kg(r.kg_in), "#0A2463"], ["Kg out", kg(r.kg_out) + (n(r.kg_out) !== n(r.kg_main) ? ' <small class="muted">(' + kg(r.kg_main) + " main)</small>" : ""), "#2D8CFF"], ["Waste / trim", kg(r.waste_kg) + ' <small class="muted">' + pct(n(r.waste_kg) / n(r.kg_in) * 100) + "</small>", "#E07800"],
         ["Unaccounted loss", kg(r.loss_kg) + ' <small class="muted">' + pct(n(r.loss_kg) / n(r.kg_in) * 100) + "</small>", "#7B2CBF"], ["Yield", '<span style="color:' + yieldColor(r) + '">' + pct(y) + "</span>" + (exp != null ? ' <small class="muted">expected ' + pct(exp) + "</small>" : ' <small class="muted">no expected yield</small>'), yieldColor(r)]]
          .map(function (k) { return '<div class="kpi" style="--c:' + k[2] + ';cursor:default"><span class="kpi__label">' + k[0] + '</span><div class="kpi__v" style="font-size:21px">' + k[1] + "</div></div>"; }).join("") + "</div>" +
        '<div class="ybar" title="Yield vs expected"><i style="width:' + Math.min(100, y) + "%;background:" + yieldColor(r) + '"></i>' + (exp != null ? '<u style="left:calc(' + exp + '% - 1px)" title="expected"></u>' : "") + "</div>" +
        (r.low_yield ? '<div class="banner banner--bad" style="margin-top:12px">' + ic("i-flag") + "<span><b>Low yield:</b> " + pct(y) + " is more than " + nf(M.tol, 1) + " points below the expected " + pct(exp) + ". Check trimming, weighing and the input quality.</span></div>" : "") + "</div>";
    var tl = D.activity.filter(function (a) { return a.data && (+a.data.run_id === r.id); }).map(function (a) { return "<div><time>" + esc(lagos(a.at)) + "</time><span>" + esc(a.detail.replace(r.code + " · " + r.recipe_name + ": ", "")) + ' <span class="muted">— ' + esc((a.who || "").replace(/ \(.*\)$/, "")) + "</span></span></div>"; }).join("");
    return '<div class="ph"><div class="ph__ic">' + ic("i-factory") + '</div><div><h1><span class="mono" style="font-size:21px">' + esc(r.code) + "</span> · " + esc(r.recipe_name) + "</h1><p>" + stageChip(r.stage) + " " + stChip(r.status) +
        (r.run_date ? " · run date " + fmtDay(r.run_date) : "") + " · created by " + esc((r.created_by || "").replace(/ \(.*\)$/, "")) + (r.note ? " · " + esc(r.note) : "") + '</p></div><div class="ph__act"><a class="btn" href="#runs">All runs</a>' + acts + "</div></div>" +
      stepper(r) + (q.complete && r.status === "in_progress" && pm ? '<div id="cmpBox"></div>' : "") + yieldPanel +
      '<div class="grid2" style="align-items:start">' +
        '<div class="panel"><div class="panel__h">' + ic("i-in") + "Inputs<small>" + (r.status === "draft" ? "planned — consumed when the run starts" : kg(r.kg_in) + " consumed from Inventory") + "</small></div>" +
          (ins.length ? '<table class="tbl"><thead><tr><th>Product</th><th>From</th><th>Batch</th><th class="r">Kg</th></tr></thead><tbody>' + ins.map(function (i) {
            var lots = i.taken ? i.taken.map(function (t) { var b = M.batch[t.batch_id]; return '<span class="mono">' + esc(b ? b.lot_no : "#" + t.batch_id) + "</span> " + kg(t.qty); }).join("<br>") : (i.batch_id ? '<span class="mono">' + esc((M.batch[i.batch_id] || {}).lot_no || "") + "</span>" : '<span class="muted">FIFO</span>');
            return "<tr><td><b>" + esc(pname(i.product_id)) + "</b></td><td>" + esc((M.loc[i.location_id] || {}).name) + "</td><td>" + lots + '</td><td class="r num">' + kg(i.qty) + "</td></tr>";
          }).join("") + "</tbody></table>" : '<div class="empty">No inputs yet.</div>') + "</div>" +
        '<div class="panel"><div class="panel__h">' + ic("i-out") + "Outputs<small>" + (outs.length ? kg(r.kg_out) + " out" : "entered when the run is completed") + "</small></div>" +
          (outs.length ? '<table class="tbl"><thead><tr><th>Product</th><th>Type</th><th class="r">Kg out</th><th class="r">Share of input</th></tr></thead><tbody>' + outs.map(function (o) {
            return "<tr><td><b>" + esc(pname(o.product_id)) + "</b>" + (o.note ? '<div class="muted">' + esc(o.note) + "</div>" : "") + "</td><td>" + (o.byproduct ? chip("by-product", "#E07800") : chip("main", "#2E7D32")) + '</td><td class="r num">' + kg(o.qty) + '</td><td class="r num">' + pct(n(o.qty) / n(r.kg_in) * 100) + "</td></tr>";
          }).join("") + "</tbody></table>" : '<div class="empty">—</div>') + "</div>" +
      "</div>" +
      '<div class="grid2" style="margin-top:16px;align-items:start">' +
        '<div class="panel"><div class="panel__h">' + ic("i-truck") + "Transfers to Inventory<small>stock is added only when Inventory confirms receipt</small></div>" +
          (trs.length ? '<table class="tbl"><thead><tr><th>Product</th><th class="r">Sent</th><th>Status</th><th class="r">Received</th><th>Location · lot</th></tr></thead><tbody>' + trs.map(function (t) {
            var diff = t.status === "received" && n(t.received_qty) !== n(t.qty_sent);
            return "<tr><td><b>" + esc(pname(t.product_id)) + '</b></td><td class="r num">' + kg(t.qty_sent) + "</td><td>" + (t.status === "pending" ? chip("Pending receipt", "#E07800") : chip("Received", "#2E7D32")) +
              '</td><td class="r num' + (diff ? " neg" : "") + '">' + (t.status === "received" ? kg(t.received_qty) : "—") + "</td><td>" + (t.status === "received" ? esc((M.loc[t.location_id] || {}).name || "") + (t.lot_no ? ' · <span class="mono">' + esc(t.lot_no) + "</span>" : "") + (t.expiry_date ? " · exp " + fmtDay(t.expiry_date) : "") +
              (t.reason ? '<div class="muted">' + esc(t.reason) + "</div>" : "") + '<div class="muted">' + esc((t.received_by || "").replace(/ \(.*\)$/, "")) + " · " + esc(lagos(t.received_at)) + "</div>" : '<span class="muted">waiting for Inventory</span>') + "</td></tr>";
          }).join("") + "</tbody></table>" : '<div class="empty">' + (r.status === "completed" ? "Not sent yet." : "Created when the run is sent to Inventory.") + "</div>") + "</div>" +
        '<div class="panel"><div class="panel__h">' + ic("i-log") + "Run log</div><div class=\"tl\">" + (tl || '<div class="empty">No entries.</div>') + "</div></div>" +
      "</div>";
  };
  AFTER.run = function (root, q) {
    var r = M.run[+q.id]; if (!r) return;
    var st = $("#rdStart");
    if (st) st.addEventListener("click", function () {
      if (!confirm("Start " + r.code + "? The inputs (" + kg((M.inputs[r.id] || []).reduce(function (s, i) { return s + n(i.qty); }, 0)) + ") will be taken out of Inventory now.")) return;
      busy(st, async function () {
        try { var res = await X.startRun(r.id); if (res && res.ok === false) { toast(res.message, "err"); await reload(true); return; } toast("Run started: " + kg(res.kg_in) + " consumed from Inventory.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); }
      });
    });
    var cn = $("#rdCancel");
    if (cn) cn.addEventListener("click", function () { var why = prompt("Why cancel this draft?"); if (!why) return; busy(cn, async function () { try { await X.cancelRun(r.id, why); toast("Draft cancelled.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); });
    var sd = $("#rdSend");
    if (sd) sd.addEventListener("click", function () { busy(sd, async function () { try { var k = await X.sendRun(r.id); toast(k + " transfer(s) sent to Inventory — pending receipt.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); });
    var ad = $("#rdAdd");
    if (ad) ad.addEventListener("click", function () { addInputDialog(r); });
    if ($("#cmpBox")) drawComplete(r);
  };
  function addInputDialog(r) {
    var lines = [{ product: "", location: String((D.locations[0] || {}).id || ""), batch: "", qty: "" }];
    dlg("Add input to " + r.code, '<p class="muted" style="margin:0 0 10px">The extra input is consumed from Inventory immediately.</p><div class="lines" id="aiL"></div><div class="formfoot"><button class="btn btn--primary" id="aiGo">' + ic("i-in") + 'Consume &amp; add</button><button class="btn" id="aiX">Cancel</button></div>', function (b) {
      function draw() { $("#aiL", b).innerHTML = inLine(lines[0], 0).replace(/<button class="x"[^>]*>×<\/button>/, "<span></span>"); bindLines($("#aiL", b), lines, draw); }
      draw();
      $("#aiX", b).addEventListener("click", closeDlg);
      $("#aiGo", b).addEventListener("click", function (e) {
        busy(e.currentTarget, async function () {
          var l = lines[0]; if (!l.product || !(n(l.qty) > 0)) { toast("Choose a product and enter the kg.", "err"); return; }
          try { var res = await X.addInput(r.id, l); if (res && res.ok === false) { toast(res.message, "err"); return; } closeDlg(); toast("Input added: kg in now " + kg(res.kg_in) + ".", "ok"); await reload(); } catch (er) { toast(friendly(er), "err"); }
        });
      });
    });
  }
  function drawComplete(r) {
    var st = ui.complete[r.id];
    if (!st) {
      var outs = r.recipe_id ? (M.rlines[r.recipe_id] || []).filter(function (l) { return l.role === "output"; }) : [];
      st = ui.complete[r.id] = { outputs: outs.length ? outs.map(function (l) { return { product: String(l.product_id), qty: "", byproduct: l.byproduct, note: "" }; }) : [{ product: "", qty: "", byproduct: false, note: "" }], waste: "", note: "" };
    }
    var box = $("#cmpBox");
    box.innerHTML = '<div class="panel" style="margin-bottom:16px;border-top:4px solid #7B2CBF"><div class="panel__h">' + ic("i-check") + "Complete " + esc(r.code) + "<small>enter the ACTUAL weights</small></div>" +
      '<div class="lines" id="cmL"></div><button class="btn btn--sm" id="cmAdd" style="margin-top:10px">' + ic("i-plus") + "Add output / by-product</button>" +
      '<div class="form" style="grid-template-columns:1fr 2fr;margin-top:14px"><label class="f">Waste / trim (kg)<input class="in num" id="cmW" type="number" min="0" step="0.001" value="' + esc(st.waste) + '" placeholder="0.000" /></label>' +
      '<label class="f">Note<input class="in" id="cmN" maxlength="300" value="' + esc(st.note) + '" placeholder="optional" /></label></div>' +
      '<div class="sumbar" style="margin-top:14px" id="cmSum"></div>' +
      '<div class="formfoot"><button class="btn btn--primary" id="cmSend">' + ic("i-truck") + 'Complete &amp; send to Inventory</button><button class="btn" id="cmOnly">Complete only</button><a class="btn" href="#run?id=' + r.id + '">Cancel</a>' +
      '<span class="hint">Outputs go to Inventory as pending transfers; they are added to stock when Inventory confirms receipt.</span></div></div>';
    function outLine(o, i) {
      return '<div class="line line--out" data-li="' + i + '"><label class="f">Output product<select class="in" data-k="product">' + productOptions(o.product) + "</select></label>" +
        '<label class="f">Actual kg out<input class="in num" data-k="qty" type="number" min="0" step="0.001" placeholder="0.000" value="' + esc(o.qty) + '" /></label>' +
        '<label class="chk"><input type="checkbox" data-k="byproduct"' + (o.byproduct ? " checked" : "") + " /> By-product</label>" +
        '<label class="f">Note<input class="in" data-k="note" maxlength="200" value="' + esc(o.note) + '" /></label><button class="x" type="button" data-del="' + i + '" title="Remove">×</button></div>';
    }
    function draw() {
      $("#cmL").innerHTML = st.outputs.map(outLine).join("");
      $$("[data-li]", $("#cmL")).forEach(function (row) {
        var i = +row.dataset.li;
        $$("[data-k]", row).forEach(function (el) { el.addEventListener(el.type === "checkbox" || el.tagName === "SELECT" ? "change" : "input", function () { st.outputs[i][el.dataset.k] = el.type === "checkbox" ? el.checked : el.value; sum(); }); });
      });
      $$("[data-del]", $("#cmL")).forEach(function (b) { b.addEventListener("click", function () { st.outputs.splice(+b.dataset.del, 1); draw(); }); });
      sum();
    }
    function sum() {
      var out = st.outputs.reduce(function (s, o) { return s + n(o.qty); }, 0), w = n(st.waste), kin = n(r.kg_in);
      var y = kin ? out / kin * 100 : 0, loss = kin - out - w, exp = r.expected_yield_pct != null ? n(r.expected_yield_pct) : null;
      var low = exp != null && y < exp - M.tol;
      $("#cmSum").innerHTML = "<span>Kg in <b>" + kg(kin) + "</b></span><span>Kg out <b>" + kg(out) + "</b></span><span>Waste <b>" + kg(w) + "</b></span><span>Unaccounted loss <b class=\"" + (loss < -0.0005 ? "neg" : "") + "\">" + kg(loss) + "</b></span>" +
        '<span>Yield <b style="color:' + (low ? "#D32F2F" : "#2E7D32") + '">' + (kin ? pct(y) : "—") + "</b>" + (exp != null ? " (expected " + pct(exp) + ")" : "") + "</span>" + (low ? '<span class="neg"><b>Will be flagged low-yield</b></span>' : "") +
        (out + w > kin * 1.05 ? '<span class="neg"><b>Out + waste is more than went in — check the weights.</b></span>' : "");
    }
    $("#cmW").addEventListener("input", function () { st.waste = $("#cmW").value; sum(); });
    $("#cmN").addEventListener("input", function () { st.note = $("#cmN").value; });
    $("#cmAdd").addEventListener("click", function () { st.outputs.push({ product: "", qty: "", byproduct: true, note: "" }); draw(); });
    draw();
    function go(send, btn) {
      busy(btn, async function () {
        var outs = st.outputs.filter(function (o) { return o.product && n(o.qty) > 0; });
        if (!outs.length) { toast("Enter the actual kg out for at least one output.", "err"); return; }
        try {
          var res = await X.completeRun(r.id, outs, st.waste, st.note, send);
          delete ui.complete[r.id];
          toast("Completed: yield " + pct(res.yield_pct) + (res.low_yield ? " — LOW YIELD flagged" : "") + (send ? ". Sent to Inventory (pending receipt)." : "."), res.low_yield ? "err" : "ok");
          history.replaceState(null, "", "#run?id=" + r.id); await reload();
        } catch (e) { toast(friendly(e), "err"); }
      });
    }
    $("#cmSend").addEventListener("click", function (e) { go(true, e.currentTarget); });
    $("#cmOnly").addEventListener("click", function (e) { go(false, e.currentTarget); });
  }

  /* ---------------- Recipes ---------------- */
  VIEWS.recipes = function () {
    var f = ui.recFilter, pm = can("production_manager");
    var since = addDays(D.today, -29), stats = {};
    byRecipe(doneRuns(since, D.today)).forEach(function (x) { stats[x.id] = x; });
    var list = D.recipes.filter(function (r) { return f === "all" ? r.active : f === "review" ? r.active && r.needs_review : f === "archived" ? !r.active : r.active && r.stage === f; });
    var groups = {};
    list.forEach(function (r) { var c = speciesOf(r); (groups[c.name] = groups[c.name] || { c: c, rs: [] }).rs.push(r); });
    var segs = [["all", "Active"], ["breakdown", "Breakdown"], ["cut", "Cutting"], ["review", "Needs review"], ["archived", "Archived"]];
    var cnt = { all: D.recipes.filter(function (r) { return r.active; }).length, review: D.recipes.filter(function (r) { return r.active && r.needs_review; }).length, archived: D.recipes.filter(function (r) { return !r.active; }).length,
      breakdown: D.recipes.filter(function (r) { return r.active && r.stage === "breakdown"; }).length, cut: D.recipes.filter(function (r) { return r.active && r.stage === "cut"; }).length };
    return ph("i-book", "Recipes", "Reusable production recipes: typical input(s) → output product(s) and the expected yield. Quantities are entered on each run. Seeded from the Odoo BOM list — review each one.",
        (pm ? '<label class="f" style="grid-auto-flow:column;align-items:center;gap:8px;color:var(--navy)">Low-yield flag (points below expected)<input class="in" id="tolV" type="number" min="0" max="50" step="0.5" value="' + M.tol + '" style="width:80px" /></label><button class="btn" id="tolS">Save</button><button class="btn btn--primary" id="rcAdd">' + ic("i-plus") + "Add recipe</button>" : '<span class="muted">Low-yield flag: ' + nf(M.tol, 1) + " points below expected</span>")) +
      '<div class="seg">' + segs.map(function (s) { return '<button data-rcf="' + s[0] + '" class="' + (f === s[0] ? "on" : "") + '">' + s[1] + ' <span class="num" style="opacity:.75">' + (cnt[s[0]] || 0) + "</span></button>"; }).join("") + "</div>" +
      (Object.keys(groups).length ? Object.keys(groups).sort(function (a, b) { return (groups[a].c.sort || 0) - (groups[b].c.sort || 0); }).map(function (k) {
        var g = groups[k];
        return '<div class="panel" style="margin-bottom:16px;border-top:4px solid ' + esc(g.c.color) + '"><div class="panel__h"><span class="cat" style="--c:' + esc(g.c.color) + '"><i></i></span>' + esc(k) + "<small>" + g.rs.length + " recipe" + (g.rs.length === 1 ? "" : "s") + "</small></div>" +
          '<table class="tbl"><thead><tr><th style="width:24%">Recipe</th><th>Stage</th><th>Typical input → output</th><th class="r">Expected yield</th><th class="r">Actual · 30 d</th><th class="r">Runs</th><th></th></tr></thead><tbody>' +
          g.rs.map(function (r) {
            var ls = M.rlines[r.id] || [], s = stats[r.id];
            var flow = '<div class="flow">' + (ls.filter(function (l) { return l.role === "input"; }).map(function (l) { return '<span class="pill">' + esc(pname(l.product_id)) + "</span>"; }).join("") || '<span class="chip chip--low">input not set</span>') +
              '<span class="arrow">→</span>' + ls.filter(function (l) { return l.role === "output"; }).map(function (l) { return '<span class="pill ' + (l.byproduct ? "pill--by" : "pill--out") + '">' + esc(pname(l.product_id)) + "</span>"; }).join("") + "</div>";
            return "<tr><td><b>" + esc(r.name) + "</b>" + (r.needs_review ? ' <span class="chip chip--low">needs review</span>' : "") + (!r.active ? ' <span class="chip chip--out">archived</span>' : "") + (r.odoo_ref ? '<div class="muted" style="font-size:11.5px">Odoo: ' + esc(r.odoo_ref) + "</div>" : "") + "</td><td>" + stageChip(r.stage) + "</td><td>" + flow +
              (r.notes ? '<div class="muted" style="font-size:11.5px;margin-top:4px">' + esc(r.notes) + "</div>" : "") + '</td><td class="r num">' + pct(r.expected_yield_pct) + '</td><td class="r num">' + (s ? '<b style="color:' + (r.expected_yield_pct != null && s.yield < n(r.expected_yield_pct) - M.tol ? "#D32F2F" : "#2E7D32") + '">' + pct(s.yield) + "</b>" : '<span class="muted">—</span>') +
              '</td><td class="r num">' + (s ? s.runs : 0) + '</td><td class="r" style="white-space:nowrap">' + (pm && r.active ? '<a class="btn btn--sm" href="#newrun?recipe=' + r.id + '">' + ic("i-play") + "Run</a> " : "") + (pm ? '<button class="btn btn--sm" data-edit="' + r.id + '">' + ic("i-edit") + "Edit</button>" : "") + "</td></tr>";
          }).join("") + "</tbody></table></div>";
      }).join("") : '<div class="panel"><div class="empty">No recipes here.</div></div>');
  };
  AFTER.recipes = function (root) {
    $$("[data-rcf]", root).forEach(function (b) { b.addEventListener("click", function () { ui.recFilter = b.dataset.rcf; route(); }); });
    $$("[data-edit]", root).forEach(function (b) { b.addEventListener("click", function () { recipeDialog(M.recipe[+b.dataset.edit]); }); });
    var a = $("#rcAdd"); if (a) a.addEventListener("click", function () { recipeDialog(null); });
    var ts = $("#tolS"); if (ts) ts.addEventListener("click", function () { busy(ts, async function () { try { await X.setTolerance($("#tolV").value); toast("Low-yield flag updated.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); });
  };
  function recipeDialog(r) {
    var ls = r ? (M.rlines[r.id] || []) : [];
    var st = { inputs: ls.filter(function (l) { return l.role === "input"; }).map(function (l) { return String(l.product_id); }),
      outputs: ls.filter(function (l) { return l.role === "output"; }).map(function (l) { return { product: String(l.product_id), byproduct: l.byproduct }; }) };
    if (!st.outputs.length) st.outputs.push({ product: "", byproduct: false });
    dlg(r ? "Edit recipe" : "Add recipe",
      '<div class="form" style="grid-template-columns:2fr 1fr 1fr"><label class="f">Name<input class="in" id="rN" maxlength="120" value="' + esc(r ? r.name : "") + '" /></label>' +
      '<label class="f">Stage<select class="in" id="rS"><option value="breakdown">Breakdown (carcass/whole → parts)</option><option value="cut"' + (r && r.stage === "cut" ? " selected" : "") + ">Cutting (parts → finished cuts)</option></select></label>" +
      '<label class="f">Expected yield %<input class="in num" id="rY" type="number" min="1" max="100" step="0.1" value="' + esc(r && r.expected_yield_pct != null ? n(r.expected_yield_pct) : "") + '" placeholder="not set" /></label></div>' +
      '<div class="panel__h" style="margin-top:14px">' + ic("i-in") + "Typical inputs<small>suggested on a new run; editable per run</small></div><div class=\"lines\" id=\"rIn\"></div><button class=\"btn btn--sm\" id=\"rInAdd\" style=\"margin-top:8px\">" + ic("i-plus") + "Add input</button>" +
      '<div class="panel__h" style="margin-top:14px">' + ic("i-out") + "Outputs<small>main product(s) and by-products</small></div><div class=\"lines\" id=\"rOut\"></div><button class=\"btn btn--sm\" id=\"rOutAdd\" style=\"margin-top:8px\">" + ic("i-plus") + "Add output</button>" +
      '<div class="form" style="grid-template-columns:2fr 1fr 1fr;margin-top:14px"><label class="f">Notes<input class="in" id="rNo" maxlength="1000" value="' + esc(r ? r.notes : "") + '" /></label>' +
      '<label class="chk"><input type="checkbox" id="rR"' + (!r || r.needs_review ? " checked" : "") + " /> Needs review</label>" +
      '<label class="chk"><input type="checkbox" id="rA"' + (!r || r.active ? " checked" : "") + " /> Active</label></div>" +
      '<div class="formfoot"><button class="btn btn--primary" id="rGo">Save recipe</button><button class="btn" id="rX">Cancel</button>' + (r && r.odoo_ref ? '<span class="hint">Odoo reference: ' + esc(r.odoo_ref) + "</span>" : "") + "</div>", function (b) {
        function draw() {
          $("#rIn", b).innerHTML = st.inputs.map(function (p, i) { return '<div class="line" style="grid-template-columns:1fr 34px" data-ri="' + i + '"><select class="in">' + productOptions(p) + '</select><button class="x" type="button" data-rid="' + i + '">×</button></div>'; }).join("") || '<div class="muted">No typical input (it is chosen on each run).</div>';
          $("#rOut", b).innerHTML = st.outputs.map(function (o, i) { return '<div class="line" style="grid-template-columns:1fr 140px 34px" data-ro="' + i + '"><select class="in">' + productOptions(o.product) + '</select><label class="chk"><input type="checkbox"' + (o.byproduct ? " checked" : "") + ' /> By-product</label><button class="x" type="button" data-rod="' + i + '">×</button></div>'; }).join("");
          $$("[data-ri]", b).forEach(function (row) { $("select", row).addEventListener("change", function (e) { st.inputs[+row.dataset.ri] = e.target.value; }); });
          $$("[data-ro]", b).forEach(function (row) { var i = +row.dataset.ro; $("select", row).addEventListener("change", function (e) { st.outputs[i].product = e.target.value; }); $("input", row).addEventListener("change", function (e) { st.outputs[i].byproduct = e.target.checked; }); });
          $$("[data-rid]", b).forEach(function (x) { x.addEventListener("click", function () { st.inputs.splice(+x.dataset.rid, 1); draw(); }); });
          $$("[data-rod]", b).forEach(function (x) { x.addEventListener("click", function () { st.outputs.splice(+x.dataset.rod, 1); draw(); }); });
        }
        draw();
        $("#rInAdd", b).addEventListener("click", function () { st.inputs.push(""); draw(); });
        $("#rOutAdd", b).addEventListener("click", function () { st.outputs.push({ product: "", byproduct: true }); draw(); });
        $("#rX", b).addEventListener("click", closeDlg);
        $("#rGo", b).addEventListener("click", function (e) {
          busy(e.currentTarget, async function () {
            var lines = st.inputs.filter(Boolean).map(function (p) { return { product_id: +p, role: "input" }; }).concat(st.outputs.filter(function (o) { return o.product; }).map(function (o) { return { product_id: +o.product, role: "output", byproduct: !!o.byproduct }; }));
            try {
              await X.saveRecipe({ id: r ? r.id : null, name: $("#rN", b).value, stage: $("#rS", b).value, expected: $("#rY", b).value, notes: $("#rNo", b).value, needsReview: $("#rR", b).checked, active: $("#rA", b).checked, lines: lines });
              closeDlg(); toast("Recipe saved.", "ok"); await reload();
            } catch (er) { toast(friendly(er), "err"); }
          });
        });
      });
  }

  /* ---------------- Yield & Waste ---------------- */
  VIEWS.yield = function () {
    if (!ui.repTo) ui.repTo = D.today;
    if (!ui.repFrom) ui.repFrom = addDays(D.today, -29);
    return ph("i-gauge", "Yield & waste", "Completed runs by recipe, output product and day. Yield = all outputs ÷ kg in; waste = trim recorded; loss = what is unaccounted for (drip, moisture, weighing).",
        '<label class="f" style="grid-auto-flow:column;align-items:center;gap:6px;color:var(--navy)">From<input class="in" type="date" id="yF" value="' + ui.repFrom + '" max="' + D.today + '" /></label>' +
        '<label class="f" style="grid-auto-flow:column;align-items:center;gap:6px;color:var(--navy)">To<input class="in" type="date" id="yT" value="' + ui.repTo + '" max="' + D.today + '" /></label>' +
        '<button class="btn" id="yCsv">' + ic("i-dl") + 'CSV</button><button class="btn" id="yPrint">' + ic("i-print") + "Print</button>") +
      '<div class="printhead"><img src="mru-production-logo.png" alt="" /><div><b>Meats R Us · Yield &amp; waste</b><div>' + fmtDay(ui.repFrom) + " – " + fmtDay(ui.repTo) + "</div></div></div><div id=\"yBody\"></div>";
  };
  AFTER.yield = function () {
    function draw() {
      Object.keys(charts).forEach(function (k) { try { charts[k].destroy(); } catch (e) {} delete charts[k]; });
      var runs = doneRuns(ui.repFrom, ui.repTo), a = agg(runs), rec = byRecipe(runs);
      var prod = {}; runs.forEach(function (r) { (M.outputs[r.id] || []).forEach(function (o) { var p = prod[o.product_id] = prod[o.product_id] || { id: o.product_id, qty: 0, runs: {}, by: 0 }; p.qty += n(o.qty); p.runs[r.id] = 1; if (o.byproduct) p.by += n(o.qty); }); });
      var inKgByProd = {}; runs.forEach(function (r) { (M.inputs[r.id] || []).forEach(function (i) { inKgByProd[i.product_id] = (inKgByProd[i.product_id] || 0) + n(i.qty); }); });
      var days = {}; runs.forEach(function (r) { (days[r.run_date] = days[r.run_date] || []).push(r); });
      var dayRows = Object.keys(days).sort().reverse().map(function (d) { var x = agg(days[d]); x.d = d; return x; });
      $("#yBody").innerHTML = '<div class="kpis">' +
          kpi("Completed runs", nf(a.runs, 0), "", fmtDay(ui.repFrom).slice(0, 6) + " – " + fmtDay(ui.repTo).slice(0, 6), "#1E6FE0", "i-factory", "#runs") +
          kpi("Kg in", nf(a.kin, 1), "kg", "consumed", "#0A2463", "i-in", "#yield") +
          kpi("Kg out", nf(a.kout, 1), "kg", "all outputs", "#2D8CFF", "i-out", "#yield") +
          kpi("Average yield", a.yield == null ? "—" : nf(a.yield, 1), a.yield == null ? "" : "%", "weighted by kg in", "#00897B", "i-gauge", "#yield") +
          kpi("Waste", nf(a.waste, 1), "kg", a.wastePct == null ? "—" : nf(a.wastePct, 1) + "% of input · loss " + kg(a.loss), "#E07800", "i-trash", "#yield") +
          kpi("Low-yield runs", nf(a.low, 0), "", a.low ? "below expected" : "none", a.low ? "#D32F2F" : "#2E7D32", "i-flag", "#yield") +
        "</div>" +
        '<div class="grid2 charts"><div class="panel"><div class="panel__h">' + ic("i-gauge") + 'Yield by day<small>%</small></div><div class="chartbox"><canvas id="chYD"></canvas></div></div>' +
        '<div class="panel"><div class="panel__h">' + ic("i-trash") + 'Where the kg went<small>by recipe</small></div><div class="chartbox"><canvas id="chWR"></canvas></div></div></div>' +
        '<div class="panel" style="margin-top:16px"><div class="panel__h">' + ic("i-book") + "By recipe</div>" + (rec.length ? '<table class="tbl"><thead><tr><th>Recipe</th><th>Stage</th><th class="r">Runs</th><th class="r">Kg in</th><th class="r">Kg out</th><th class="r">Waste</th><th class="r">Loss</th><th class="r">Yield</th><th class="r">Expected</th><th class="r">Low</th></tr></thead><tbody>' +
          rec.map(function (x) { var bad = x.expected != null && x.yield < x.expected - M.tol; return "<tr><td><b>" + esc(x.name) + "</b></td><td>" + stageChip(x.stage) + '</td><td class="r num">' + x.runs + '</td><td class="r num">' + kg(x.kin) + '</td><td class="r num">' + kg(x.kout) + '</td><td class="r num">' + kg(x.waste) + ' <span class="muted">' + pct(x.wastePct) + '</span></td><td class="r num">' + kg(x.loss) + '</td><td class="r num"><b style="color:' + (bad ? "#D32F2F" : "#2E7D32") + '">' + pct(x.yield) + '</b></td><td class="r num">' + pct(x.expected) + '</td><td class="r num' + (x.low ? " neg" : "") + '">' + x.low + "</td></tr>"; }).join("") +
          "</tbody><tfoot><tr><td colspan=\"2\">Total</td><td class=\"r\">" + a.runs + '</td><td class="r">' + kg(a.kin) + '</td><td class="r">' + kg(a.kout) + '</td><td class="r">' + kg(a.waste) + '</td><td class="r">' + kg(a.loss) + '</td><td class="r">' + pct(a.yield) + '</td><td></td><td class="r">' + a.low + "</td></tr></tfoot></table>" : '<div class="empty">No completed runs in this period.</div>') + "</div>" +
        '<div class="grid2" style="margin-top:16px;align-items:start"><div class="panel"><div class="panel__h">' + ic("i-out") + "By output product</div>" + (Object.keys(prod).length ? '<table class="tbl"><thead><tr><th>Product</th><th class="r">Runs</th><th class="r">Kg produced</th><th class="r">of which by-product</th></tr></thead><tbody>' +
          Object.keys(prod).map(function (k) { return prod[k]; }).sort(function (x, y) { return y.qty - x.qty; }).map(function (p) { return "<tr><td><b>" + esc(pname(p.id)) + '</b></td><td class="r num">' + Object.keys(p.runs).length + '</td><td class="r num">' + kg(p.qty) + '</td><td class="r num">' + (p.by ? kg(p.by) : "—") + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty">—</div>') +
          (Object.keys(inKgByProd).length ? '<div class="panel__h" style="margin-top:14px">' + ic("i-in") + 'Inputs consumed</div><table class="tbl"><tbody>' + Object.keys(inKgByProd).sort(function (x, y) { return inKgByProd[y] - inKgByProd[x]; }).map(function (k) { return "<tr><td>" + esc(pname(+k)) + '</td><td class="r num">' + kg(inKgByProd[k]) + "</td></tr>"; }).join("") + "</tbody></table>" : "") + "</div>" +
        '<div class="panel"><div class="panel__h">' + ic("i-cal") + "By day</div>" + (dayRows.length ? '<table class="tbl"><thead><tr><th>Day</th><th class="r">Runs</th><th class="r">Kg in</th><th class="r">Kg out</th><th class="r">Waste</th><th class="r">Yield</th></tr></thead><tbody>' +
          dayRows.map(function (x) { return "<tr><td>" + fmtDay(x.d) + '</td><td class="r num">' + x.runs + '</td><td class="r num">' + kg(x.kin) + '</td><td class="r num">' + kg(x.kout) + '</td><td class="r num">' + kg(x.waste) + '</td><td class="r num"><b>' + pct(x.yield) + "</b></td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty">—</div>') + "</div></div>";
      if (!window.Chart) return;
      var dl = dayRows.slice().reverse();
      if (dl.length) charts.yd = new Chart($("#chYD"), { type: "line", data: { labels: dl.map(function (x) { return fmtDay(x.d).slice(0, 6); }), datasets: [{ label: "Yield %", data: dl.map(function (x) { return Math.round(x.yield * 10) / 10; }), borderColor: "#1E6FE0", backgroundColor: "#1E6FE022", fill: true, tension: .3, pointRadius: 4 }] },
        options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100, grid: { color: "#EEF2F8" } }, x: { grid: { display: false } } } } });
      else $("#chYD").parentNode.innerHTML = '<div class="empty" style="padding-top:90px">No completed runs in this period.</div>';
      var rr = rec.slice(0, 8);
      if (rr.length) charts.wr = new Chart($("#chWR"), { type: "bar", data: { labels: rr.map(function (x) { return x.name; }), datasets: [
          { label: "Out", data: rr.map(function (x) { return r3(x.kout); }), backgroundColor: "#2D8CFF" }, { label: "Waste", data: rr.map(function (x) { return r3(x.waste); }), backgroundColor: "#E07800" }, { label: "Loss", data: rr.map(function (x) { return r3(Math.max(x.loss, 0)); }), backgroundColor: "#7B2CBF" }] },
        options: { indexAxis: "y", maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 12 } } }, scales: { x: { stacked: true, grid: { color: "#EEF2F8" } }, y: { stacked: true, grid: { display: false }, ticks: { callback: shortLabel } } } } });
      else $("#chWR").parentNode.innerHTML = '<div class="empty" style="padding-top:90px">—</div>';
    }
    draw();
    $("#yF").addEventListener("change", function (e) { if (e.target.value) { ui.repFrom = e.target.value; draw(); } });
    $("#yT").addEventListener("change", function (e) { if (e.target.value) { ui.repTo = e.target.value > D.today ? D.today : e.target.value; draw(); } });
    $("#yPrint").addEventListener("click", function () { window.print(); });
    $("#yCsv").addEventListener("click", function () {
      var rows = [["Run", "Run date", "Recipe", "Stage", "Status", "Kg in", "Kg out", "Main kg", "Waste kg", "Loss kg", "Yield %", "Expected %", "Low yield", "Outputs"]];
      doneRuns(ui.repFrom, ui.repTo).forEach(function (r) {
        rows.push([r.code, r.run_date, r.recipe_name, r.stage, r.status, r3(r.kg_in), r3(r.kg_out), r3(r.kg_main), r3(r.waste_kg), r3(r.loss_kg), r.yield_pct, r.expected_yield_pct == null ? "" : r.expected_yield_pct, r.low_yield ? "yes" : "",
          (M.outputs[r.id] || []).map(function (o) { return pname(o.product_id) + " " + r3(o.qty) + " kg" + (o.byproduct ? " (by-product)" : ""); }).join("; ")]);
      });
      download("meats-r-us-yield-" + ui.repFrom + "-to-" + ui.repTo + ".csv", csv(rows));
    });
  };

  /* ---------------- Activity ---------------- */
  VIEWS.activity = function () {
    return ph("i-log", "Production activity", "Runs, recipes, receipts of production into Inventory and refused attempts. Permanent — entries cannot be edited or deleted.", '<button class="btn" id="acCsv">' + ic("i-dl") + "Export CSV</button>") +
      '<div class="panel"><div class="tools"><input class="in grow" id="acQ" placeholder="Search activity…" value="' + esc(ui.actQ) + '" /><span class="muted" id="acCount"></span></div>' +
      '<div class="tblwrap"><table class="tbl" id="acT"><thead><tr><th style="width:130px">When (Lagos)</th><th>Who</th><th>Kind</th><th>What</th></tr></thead><tbody></tbody></table></div></div>';
  };
  AFTER.activity = function () {
    var kc = { production: ["Production", "#1E6FE0"], production_in: ["Received", "#2E7D32"], recipe: ["Recipe", "#00897B"], blocked: ["Refused", "#D32F2F"], seed: ["Setup", "#0A2463"], setting: ["Setting", "#7B2CBF"] };
    function rows() {
      var q = ui.actQ.trim().toLowerCase();
      return D.activity.filter(function (a) {
        if (a.kind === "blocked" && !/run /i.test(a.detail)) return false;
        if (a.kind === "seed" && !/Manufacturing/.test(a.detail)) return false;
        if (a.kind === "setting" && !/yield/i.test(a.detail)) return false;
        return !q || (a.detail + " " + a.who).toLowerCase().indexOf(q) >= 0;
      });
    }
    function draw() {
      var r = rows(); $("#acCount").textContent = r.length + " entries";
      $("#acT tbody").innerHTML = r.length ? r.map(function (a) { var k = kc[a.kind] || [a.kind, "#607D8B"];
        return "<tr><td>" + esc(lagos(a.at)) + "</td><td>" + esc(a.who) + "</td><td>" + chip(k[0], k[1]) + "</td><td>" + esc(a.detail) + "</td></tr>"; }).join("") : '<tr><td colspan="4" class="empty">No entries.</td></tr>';
    }
    draw();
    $("#acQ").addEventListener("input", function (e) { ui.actQ = e.target.value; draw(); });
    $("#acCsv").addEventListener("click", function () { download("meats-r-us-production-activity-" + D.today + ".csv", csv([["When (Lagos)", "Who", "Kind", "What"]].concat(rows().map(function (a) { return [lagos(a.at, { year: "numeric" }), a.who, a.kind, a.detail]; })))); });
  };

  // ------------------------------------------------------------------ gate (sign-in)
  var gateMode = "signin";
  function here() { return location.origin + location.pathname; }
  function gate(mode, info) {
    gateMode = mode || gateMode;
    $("#app").classList.add("hidden"); $("#gate").classList.remove("hidden");
    var b = $("#gateBody"), h = "";
    var msg = info ? '<div class="msg msg--' + (info.kind || "info") + '">' + esc(info.text) + "</div>" : "";
    if (gateMode === "signin") {
      h = "<h2>Sign in</h2><p>Same account as QA Document Control and Inventory. Production data is shown only after you sign in and an Admin has approved your Inventory role.</p>" + msg +
        '<form id="gf" class="stack" style="gap:12px"><label class="f">Email<input class="in" id="gE" type="email" autocomplete="username" required /></label>' +
        '<label class="f">Password<input class="in" id="gP" type="password" autocomplete="current-password" required /></label>' +
        '<button class="btn btn--primary btn--block" type="submit">Sign in</button></form>' +
        '<div class="gate__links"><a data-mode="signup">Create an account</a><a data-mode="forgot">Forgot password?</a></div>' +
        '<div class="gate__switch"><a href="' + esc(CFG.qaUrl || "../") + '">QA Document Control</a> · <a href="' + esc(CFG.invUrl || "../inventory/") + '">Inventory</a></div>';
    } else if (gateMode === "signup") {
      h = "<h2>Create an account</h2><p>After you confirm your email, an Admin approves your access and role (Users &amp; Access in Inventory).</p>" + msg +
        '<form id="gf" class="stack" style="gap:12px"><label class="f">Full name<input class="in" id="gN" autocomplete="name" required /></label>' +
        '<label class="f">Email<input class="in" id="gE" type="email" autocomplete="username" required /></label>' +
        '<label class="f">Password (at least 8 characters)<input class="in" id="gP" type="password" autocomplete="new-password" minlength="8" required /></label>' +
        '<button class="btn btn--primary btn--block" type="submit">Create account</button></form><div class="gate__links"><a data-mode="signin">Back to sign in</a></div>';
    } else if (gateMode === "forgot") {
      h = "<h2>Reset password</h2><p>We’ll email you a link to set a new password.</p>" + msg +
        '<form id="gf" class="stack" style="gap:12px"><label class="f">Email<input class="in" id="gE" type="email" required /></label><button class="btn btn--primary btn--block" type="submit">Send reset link</button></form>' +
        '<div class="gate__links"><a data-mode="signin">Back to sign in</a></div>';
    } else if (gateMode === "setpw") {
      h = "<h2>Set a new password</h2>" + msg + '<form id="gf" class="stack" style="gap:12px"><label class="f">New password (at least 8 characters)<input class="in" id="gP" type="password" minlength="8" autocomplete="new-password" required /></label><button class="btn btn--primary btn--block" type="submit">Save password</button></form>';
    } else {
      var me = (D && D.me) || {};
      var t = gateMode === "pending" ? ["Waiting for approval", "You’re signed in as " + (me.email || "") + ". An Admin assigns your role on the Inventory Users screen (the same role is used here)."]
        : gateMode === "removed" ? ["No access", "Your Inventory/Manufacturing access was removed or declined. Ask an Admin if you need it back."]
        : ["Confirm your email", "Open the confirmation link we emailed you, then sign in again."];
      h = "<h2>" + t[0] + "</h2><p>" + esc(t[1]) + "</p>" + msg + '<button class="btn btn--primary btn--block" id="gReload">Check again</button><button class="btn btn--block" id="gOut">Sign out</button>';
    }
    b.innerHTML = h;
    $$("[data-mode]", b).forEach(function (a) { a.addEventListener("click", function () { gate(a.dataset.mode); }); });
    var rl = $("#gReload"); if (rl) rl.addEventListener("click", function () { start(); });
    var go = $("#gOut"); if (go) go.addEventListener("click", async function () { await X.signOut(); D = null; gate("signin"); });
    var f = $("#gf");
    if (f) f.addEventListener("submit", async function (e) {
      e.preventDefault();
      var btn = $("button[type=submit]", f); btn.disabled = true;
      try {
        if (gateMode === "signin") { await X.signIn($("#gE").value.trim(), $("#gP").value); await start(); }
        else if (gateMode === "signup") { await X.signUp($("#gE").value.trim(), $("#gP").value, $("#gN").value.trim(), here()); gate("signin", { kind: "ok", text: "Check your email to confirm your account, then sign in." }); }
        else if (gateMode === "forgot") { await X.reset($("#gE").value.trim(), here()); gate("signin", { kind: "ok", text: "If that email has an account, a reset link is on its way." }); }
        else if (gateMode === "setpw") { await X.setPassword($("#gP").value); history.replaceState(null, "", here() + "#overview"); await start(); toast("Password saved.", "ok"); }
      } catch (er) { gate(gateMode, { kind: "err", text: friendly(er) }); }
      finally { btn.disabled = false; }
    });
  }

  // ------------------------------------------------------------------ boot
  var loads = 0;
  async function reload(quiet) {
    try {
      D = await X.load();
      if (D.access !== "ok") { gate(D.access); return; }
      derive(); paintShell(); route(); loads++;
    } catch (e) {
      if (e.code === "sign_in") { gate("signin", quiet ? null : { kind: "info", text: friendly(e) }); return; }
      toast(friendly(e), "err");
    }
  }
  function paintShell() {
    $("#gate").classList.add("hidden"); $("#app").classList.remove("hidden");
    $("#whoName").textContent = D.me.name || D.me.email;
    $("#whoRole").textContent = ROLE_LABEL[D.role] || D.role;
    var active = D.recipes.filter(function (r) { return r.active; }).length;
    $("#topSub").innerHTML = "Production · " + active + " recipes · <em>" + esc(fmtDay(D.today, true)) + "</em>";
    $("#footInfo").textContent = "Signed in as " + D.me.email + " · Lagos time (WAT) · weights in kg (grams under 1 kg) · inputs leave Inventory when a run starts; outputs enter Inventory when received";
    $("#qaLink").href = CFG.qaUrl || "../"; $("#invLink").href = CFG.invUrl || "../inventory/";
  }
  async function start() {
    var s = await X.session();
    if (!s) { gate("signin"); return; }
    await reload();
  }
  $("#btnOut").addEventListener("click", async function () { await X.signOut(); D = null; gate("signin"); });
  $("#btnRefresh").addEventListener("click", function (e) { busy(e.currentTarget, function () { return reload(); }); });
  X.onAuth(function (ev) { if (ev === "PASSWORD_RECOVERY") gate("setpw"); });
  setInterval(function () {
    if (!D || D.access !== "ok" || $("#dlg").open) return;
    var scr = hashParts().id;
    if (X.today() !== D.today || ["overview", "runs"].indexOf(scr) >= 0) { route.keepScroll = true; reload(true); }
  }, 120000);
  if (/type=recovery/.test(location.hash)) { setTimeout(function () { gate("setpw"); }, 400); }
  else start();
  window.__mfg = { get D() { return D; }, get loads() { return loads; }, M: function () { return M; }, reload: reload };
})();
