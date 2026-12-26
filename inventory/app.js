/* Meats R Us Inventory — dashboard UI. Data rules are enforced by the database; this file renders and asks. */
(function () {
  "use strict";
  var INV = window.INV, CFG = window.INV_CONFIG || {};
  var D = null;                 // last load()
  var M = {};                   // derived maps
  var charts = {};
  var ui = { cat: "all", q: "", status: "all", recTab: "in", recProduct: "", batchFilter: "onhand", day: "", repDay: "", repMoving: false,
             stSel: null, actKind: "all", actQ: "" };
  var RANK = { viewer: 1, inventory_officer: 2, production_manager: 3, admin: 4 };
  var ROLE_LABEL = { viewer: "Viewer", inventory_officer: "Inventory Officer", production_manager: "Production Manager", admin: "Admin" };
  var SCREENS = [
    { id: "overview", label: "Overview", ic: "i-home", min: 1 },
    { id: "stock", label: "Stock", ic: "i-box", min: 1 },
    { id: "record", label: "Record Movement", ic: "i-swap", min: 2 },
    { id: "qa", label: "Awaiting QA", ic: "i-shield", min: 1 },
    { id: "incoming", label: "From Production", ic: "i-truck", min: 1 },
    { id: "batches", label: "Batches & Expiry", ic: "i-tag", min: 1 },
    { id: "daily", label: "Daily Stock", ic: "i-cal", min: 1 },
    { id: "stocktake", label: "Stock-take", ic: "i-clip", min: 1 },
    { id: "alerts", label: "Alerts", ic: "i-bell", min: 1 },
    { id: "reports", label: "Reports", ic: "i-chart", min: 1, hideFor: ["inventory_officer"] },
    { id: "locations", label: "Locations", ic: "i-pin", min: 1 },
    { id: "users", label: "Users & Access", ic: "i-users", min: 4 },
    { id: "activity", label: "Activity Log", ic: "i-log", min: 1 }
  ];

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
  function fmtQ(q, unit) {
    q = r3(q);
    if (unit === "crate") return nf(q) + (Math.abs(q) === 1 ? " crate" : " crates");
    if (q !== 0 && Math.abs(q) < 1) return nf(q * 1000, 0) + " g";
    return nf(q) + " kg";
  }
  function fmtSigned(q, unit) { q = r3(q); return (q > 0 ? "+" : q < 0 ? "−" : "") + fmtQ(Math.abs(q), unit); }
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
  function daysBetween(a, b) { return Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 86400000); }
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

  // ------------------------------------------------------------------ derived data
  function derive() {
    M = { cat: {}, prod: {}, loc: {}, batch: {}, onHand: {}, byProdLoc: {}, byBatch: {}, daily: {}, subs: [], root: null, expiredProd: {}, expiringProd: {} };
    D.categories.forEach(function (c) { M.cat[c.id] = c; if (!c.parent_id) M.root = c; });
    M.subs = D.categories.filter(function (c) { return c.parent_id; }).sort(function (a, b) { return a.sort - b.sort || a.name.localeCompare(b.name); });
    D.products.forEach(function (p) { M.prod[p.id] = p; M.onHand[p.id] = 0; });
    D.locations.forEach(function (l) { M.loc[l.id] = l; });
    D.batches.forEach(function (b) { M.batch[b.id] = b; M.byBatch[b.id] = 0; });
    D.stock.forEach(function (s) {
      var q = n(s.qty); M.onHand[s.product_id] = r3((M.onHand[s.product_id] || 0) + q);
      var k = s.product_id + ":" + s.location_id; M.byProdLoc[k] = r3((M.byProdLoc[k] || 0) + q);
      M.byBatch[s.batch_id] = r3((M.byBatch[s.batch_id] || 0) + q);
    });
    D.daily.forEach(function (r) { M.daily[r.product_id] = r; });
    var nd = expiryDays();
    D.batches.forEach(function (b) {
      if (!b.expiry_date || !(M.byBatch[b.id] > 0)) return;
      var left = daysBetween(D.today, b.expiry_date);
      if (left < 0) M.expiredProd[b.product_id] = true; else if (left <= nd) M.expiringProd[b.product_id] = true;
    });
  }
  function expiryDays() { return n(D.settings.expiry_days) || 3; }
  function catOf(p) { return M.cat[p.category_id] || { name: "?", color: "#607D8B" }; }
  function catChip(c) { return '<span class="cat" style="--c:' + esc(c.color) + '"><i></i>' + esc(c.name) + "</span>"; }
  function status(p) {
    var oh = M.onHand[p.id] || 0;
    if (!p.active) return { k: "out", t: "Archived" };
    if (M.expiredProd[p.id]) return { k: "bad", t: "Expired stock" };
    if (oh <= 0) return { k: "out", t: "Out of stock" };
    if (n(p.reorder_level) > 0 && oh <= n(p.reorder_level)) return { k: "low", t: "Low · reorder" };
    if (M.expiringProd[p.id]) return { k: "exp", t: "Expiring soon" };
    return { k: "ok", t: "In stock" };
  }
  function stChip(s) { return '<span class="chip chip--' + s.k + '">' + esc(s.t) + "</span>"; }
  function batchesAt(pid, lid) {
    return D.stock.filter(function (s) { return s.product_id === pid && s.location_id === lid && n(s.qty) > 0; })
      .map(function (s) { return { b: M.batch[s.batch_id], qty: n(s.qty) }; })
      .sort(function (x, y) {
        var a = x.b.expiry_date, b = y.b.expiry_date;
        if (a && b && a !== b) return a < b ? -1 : 1;
        if (a && !b) return -1; if (!a && b) return 1;
        return x.b.received_at < y.b.received_at ? -1 : x.b.received_at > y.b.received_at ? 1 : x.b.id - y.b.id;
      });
  }
  function productOptions(sel, onlyActive) {
    var h = '<option value="">Choose a product…</option>';
    M.subs.forEach(function (c) {
      var ps = D.products.filter(function (p) { return p.category_id === c.id && (!onlyActive || p.active); });
      if (!ps.length) return;
      h += '<optgroup label="' + esc(c.name) + '">' + ps.map(function (p) {
        return '<option value="' + p.id + '"' + (String(sel) === String(p.id) ? " selected" : "") + ">" + esc(p.name) + " — " + esc(fmtQ(M.onHand[p.id] || 0, p.unit)) + "</option>";
      }).join("") + "</optgroup>";
    });
    return h;
  }
  function locOptions(sel, pid, onlyActive, withQty) {
    return D.locations.filter(function (l) { return !onlyActive || l.active; }).map(function (l) {
      var q = pid ? (M.byProdLoc[pid + ":" + l.id] || 0) : 0, p = M.prod[pid];
      return '<option value="' + l.id + '"' + (String(sel) === String(l.id) ? " selected" : "") + ">" + esc(l.name) + (withQty && p ? " — " + esc(fmtQ(q, p.unit)) : "") + (l.active ? "" : " (out of use)") + "</option>";
    }).join("");
  }
  function subOptions(sel) { return M.subs.map(function (c) { return '<option value="' + c.id + '"' + (String(sel) === String(c.id) ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join(""); }
  function alertCount() {
    var a = D.alerts || {};
    return (a.expired || []).length + (a.expiring || []).length + (a.low || []).length + (a.blocked || []).length;
  }
  function unitWord(u) { return u === "crate" ? "crates" : "kg"; }

  // ------------------------------------------------------------------ shell / routing
  function screenOk(s) { return rank() >= s.min && !(s.hideFor && s.hideFor.indexOf(D.role) >= 0); }
  function renderTabs(cur) {
    var ac = alertCount();
    $("#tabs").innerHTML = SCREENS.filter(screenOk).map(function (s) {
      var aq = (D.alerts.awaiting_qa || []).length, inc = (D.alerts.incoming || []).length;
      var badge = s.id === "alerts" && ac ? '<span class="badge">' + ac + "</span>" : s.id === "users" && pendingCount() ? '<span class="badge">' + pendingCount() + "</span>"
        : s.id === "qa" && aq ? '<span class="badge" style="background:#7B2CBF">' + aq + "</span>" : s.id === "incoming" && inc ? '<span class="badge" style="background:#E07800">' + inc + "</span>" : "";
      return '<a href="#' + s.id + '" class="' + (s.id === cur ? "on" : "") + '">' + ic(s.ic) + esc(s.label) + badge + "</a>";
    }).join("");
  }
  function pendingCount() { return (D.members || []).filter(function (m) { return m.status === "pending"; }).length; }
  function route() {
    if (!D || D.access !== "ok") return;
    var id = (location.hash || "#overview").slice(1).split("?")[0];
    var s = SCREENS.filter(function (x) { return x.id === id; })[0];
    if (!s || !screenOk(s)) { s = SCREENS[0]; if (location.hash && location.hash.indexOf("access_token") < 0) history.replaceState(null, "", "#overview"); }
    renderTabs(s.id);
    Object.keys(charts).forEach(function (k) { try { charts[k].destroy(); } catch (e) {} delete charts[k]; });
    var main = $("#main");
    try { main.innerHTML = VIEWS[s.id](); if (AFTER[s.id]) AFTER[s.id](main); }
    catch (e) { console.error(e); main.innerHTML = '<div class="panel"><div class="msg msg--err">Could not draw this screen: ' + esc(friendly(e)) + "</div></div>"; }
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  function ph(icon, title, sub, actions) {
    return '<div class="ph"><div class="ph__ic">' + ic(icon) + '</div><div><h1>' + esc(title) + "</h1>" + (sub ? "<p>" + sub + "</p>" : "") + "</div>" +
      (actions ? '<div class="ph__act">' + actions + "</div>" : "") + "</div>";
  }

  // ------------------------------------------------------------------ views
  var VIEWS = {}, AFTER = {};

  /* ---------------- Overview ---------------- */
  function banners(compact) {
    var a = D.alerts || {}, h = "";
    if ((a.awaiting_qa || []).length) h += '<div class="banner banner--violet">' + ic("i-shield") + '<span><b>' + a.awaiting_qa.length + " receipt" + (a.awaiting_qa.length > 1 ? "s" : "") + " awaiting QA</b> (" + esc(a.awaiting_qa.map(function (x) { return fmtQ(x.qty, x.unit) + " " + x.product; }).slice(0, 3).join(", ")) + (a.awaiting_qa.length > 3 ? "…" : "") + ") — on hold, not in stock until QA passes them.</span><a href=\"#qa\">Awaiting QA</a></div>";
    if ((a.incoming || []).length) h += '<div class="banner banner--warn">' + ic("i-truck") + '<span><b>' + a.incoming.length + " transfer" + (a.incoming.length > 1 ? "s" : "") + " from Production</b> waiting for you to confirm receipt — not in stock until received.</span><a href=\"#incoming\">Receive</a></div>";
    if ((a.expired || []).length) h += '<div class="banner banner--bad">' + ic("i-ban") + '<span><b>' + a.expired.length + " expired batch" + (a.expired.length > 1 ? "es" : "") + "</b> still on hand — issue as waste or quarantine.</span><a href=\"#alerts\">Review</a></div>";
    if ((a.expiring || []).length) h += '<div class="banner banner--warn">' + ic("i-clock") + '<span><b>' + a.expiring.length + " batch" + (a.expiring.length > 1 ? "es" : "") + "</b> expire within " + a.expiry_days + " day" + (a.expiry_days > 1 ? "s" : "") + " — sell or use first (FIFO).</span><a href=\"#batches\">See batches</a></div>";
    if ((a.low || []).length) h += '<div class="banner banner--violet">' + ic("i-warn") + '<span><b>' + a.low.length + " product" + (a.low.length > 1 ? "s" : "") + "</b> at or below reorder level.</span><a href=\"#alerts\">Reorder list</a></div>";
    if ((a.blocked || []).length) h += '<div class="banner banner--info">' + ic("i-ban") + '<span><b>' + a.blocked.length + " movement" + (a.blocked.length > 1 ? "s" : "") + "</b> refused in the last 7 days because stock would have gone negative.</span><a href=\"#alerts\">Details</a></div>";
    if (!compact && (a.opening_to_verify || []).length) h += '<div class="banner banner--info">' + ic("i-scale") + '<span><b>Opening balances to verify:</b> ' + a.opening_to_verify.length + " products were negative in Odoo and opened at 0.</span><a href=\"#alerts\">Verify</a></div>";
    return h ? '<div class="banners">' + h + "</div>" : "";
  }
  VIEWS.overview = function () {
    var kg = 0, cr = 0, inT = 0, outT = 0, inC = 0, outC = 0, active = 0;
    D.products.forEach(function (p) {
      if (p.active) active++;
      var oh = M.onHand[p.id] || 0, d = M.daily[p.id] || {};
      if (p.unit === "crate") { cr += oh; inC += n(d.stock_in); outC += n(d.stock_out); } else { kg += oh; inT += n(d.stock_in); outT += n(d.stock_out); }
    });
    var a = D.alerts || {}, ac = alertCount();
    var verify = a.opening_to_verify || [];
    var acts = D.activity.slice(0, 9).map(actRow).join("");
    return ph("i-home", "Overview", fmtDay(D.today, true) + " · Lagos · day closes automatically at midnight", '<a class="btn btn--primary" href="#record">' + ic("i-plus") + "Record movement</a>") +
      banners() +
      '<div class="kpis">' +
        kpi("Products", nf(active, 0), "", M.subs.length + " sub-categories", "#1E6FE0", "i-box", "#stock") +
        kpi("On hand", nf(kg, 1), "kg", "all kg products", "#0A2463", "i-snow", "#stock") +
        kpi("Eggs", nf(cr, 0), "crates", "counted in crates", "#E0A800", "i-egg", "#stock") +
        kpi("In today", nf(inT, 1), "kg", inC ? "+ " + nf(inC) + " crates" : "receipts", "#2E7D32", "i-in", "#daily") +
        kpi("Out today", nf(outT, 1), "kg", outC ? "+ " + nf(outC) + " crates" : "issues, sales, waste", "#E07800", "i-out", "#daily") +
        kpi("Alerts", nf(ac, 0), "", ac ? "need attention" : "all clear", ac ? "#D32F2F" : "#2E7D32", "i-bell", "#alerts") +
      "</div>" +
      '<div class="grid3 charts">' +
        '<div class="panel"><div class="panel__h">' + ic("i-chart") + "Stock by category<small>kg on hand (eggs in crates excluded)</small></div><div class=\"chartbox\"><canvas id=\"chCat\"></canvas></div></div>" +
        '<div class="panel"><div class="panel__h">' + ic("i-swap") + "In vs out · last 14 days<small>kg</small></div><div class=\"chartbox\"><canvas id=\"chIO\"></canvas></div></div>" +
        '<div class="panel"><div class="panel__h">' + ic("i-out") + "Top movers · 14 days<small>quantity out</small></div><div class=\"chartbox\"><canvas id=\"chTop\"></canvas></div></div>" +
      "</div>" +
      '<div class="grid2" style="margin-top:16px">' +
        '<div class="panel"><div class="panel__h">' + ic("i-scale") + "Opening balances to verify<small>Odoo allowed negative stock; ours cannot</small></div>" +
          (verify.length ? '<p class="muted" style="margin:0 0 10px">These products were <b>negative in Odoo</b> on 25 Dec 2026 and were opened at <b>0</b>. Count them and record a Stock In or stock-take, then mark verified.</p>' +
            '<table class="tbl"><thead><tr><th>Product</th><th>Category</th><th class="r">Odoo on hand</th><th class="r">Opened at</th>' + (can("production_manager") ? "<th></th>" : "") + "</tr></thead><tbody>" +
            verify.map(function (v) {
              var p = M.prod[v.product_id] || { unit: "kg" };
              var c = M.subs.filter(function (s) { return s.name === v.category; })[0] || { color: "#607D8B", name: v.category };
              return "<tr><td>" + esc(v.product) + "</td><td>" + catChip(c) + '</td><td class="r num neg">' + esc(fmtQ(v.odoo, p.unit)) + '</td><td class="r num">0</td>' +
                (can("production_manager") ? '<td class="r"><button class="btn btn--sm" data-verify="' + v.product_id + '">' + ic("i-check") + "Verified</button></td>" : "") + "</tr>";
            }).join("") + "</tbody></table>"
            : '<div class="empty">All opening balances verified.</div>') +
        "</div>" +
        '<div class="panel"><div class="panel__h">' + ic("i-log") + 'Recent activity<small><a href="#activity">All activity</a></small></div><div class="actlist">' + (acts || '<div class="empty">No activity yet.</div>') + "</div></div>" +
      "</div>";
  };
  function kpi(label, v, unit, sub, color, icon, href) {
    return '<a class="kpi" style="--c:' + color + ';text-decoration:none;color:inherit" href="' + href + '"><div class="kpi__top"><span class="kpi__label">' + esc(label) + '</span><span class="kpi__ic">' + ic(icon) + "</span></div>" +
      '<div class="kpi__v">' + v + (unit ? "<small>" + unit + "</small>" : "") + '</div><div class="kpi__s">' + esc(sub) + "</div></a>";
  }
  AFTER.overview = function (root) {
    $$("[data-verify]", root).forEach(function (b) {
      b.addEventListener("click", function () { busy(b, async function () { try { await INV.verifyOpening(+b.dataset.verify); toast("Marked verified.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); });
    });
    if (!window.Chart) return;
    Chart.defaults.font.family = "Geist, -apple-system, Arial, sans-serif"; Chart.defaults.color = "#5B6880";
    var cats = M.subs.filter(function (c) { return c.name.toLowerCase() !== "egg"; });
    var vals = cats.map(function (c) { return r3(D.products.filter(function (p) { return p.category_id === c.id; }).reduce(function (s, p) { return s + (M.onHand[p.id] || 0); }, 0)); });
    charts.cat = new Chart($("#chCat"), { type: "bar", data: { labels: cats.map(function (c) { return c.name; }), datasets: [{ data: vals, backgroundColor: cats.map(function (c) { return c.color; }), borderRadius: 6 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (x) { return fmtQ(x.raw, "kg"); } } } }, scales: { y: { beginAtZero: true, grid: { color: "#EEF2F8" } }, x: { grid: { display: false } } } } });
    var se = (D.overview && D.overview.series) || [];
    charts.io = new Chart($("#chIO"), { type: "bar", data: { labels: se.map(function (x) { return fmtDay(x.day).slice(0, 6); }),
      datasets: [{ label: "In", data: se.map(function (x) { return n(x.in_kg); }), backgroundColor: "#2E7D32", borderRadius: 4 }, { label: "Out", data: se.map(function (x) { return n(x.out_kg); }), backgroundColor: "#E07800", borderRadius: 4 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 12 } } }, scales: { y: { beginAtZero: true, grid: { color: "#EEF2F8" } }, x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } } } } });
    var top = (D.overview && D.overview.top_out) || [];
    if (!top.length) { $("#chTop").parentNode.innerHTML = '<div class="empty" style="padding-top:90px">No stock out recorded in the last 14 days yet.</div>'; return; }
    charts.top = new Chart($("#chTop"), { type: "bar", data: { labels: top.map(function (t) { return t.product; }),
      datasets: [{ data: top.map(function (t) { return n(t.qty); }), backgroundColor: top.map(function (t) { var p = M.prod[t.product_id]; return p ? catOf(p).color : "#1E6FE0"; }), borderRadius: 5 }] },
      options: { indexAxis: "y", maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (x) { return fmtQ(x.raw, top[x.dataIndex].unit); } } } }, scales: { x: { beginAtZero: true, grid: { color: "#EEF2F8" } }, y: { grid: { display: false } } } } });
  };
  function actRow(a) {
    return '<div class="act"><time>' + esc(lagos(a.at)) + "</time><div>" + esc(a.detail) + "<small>" + esc(a.who) + "</small></div></div>";
  }

  /* ---------------- Stock ---------------- */
  VIEWS.stock = function () {
    var counts = { all: D.products.length };
    D.products.forEach(function (p) { counts[p.category_id] = (counts[p.category_id] || 0) + 1; });
    var tree = '<div class="panel tree"><h3>Product categories</h3>' +
      '<button data-cat="all" class="' + (ui.cat === "all" ? "on" : "") + '" style="--c:' + esc(M.root ? M.root.color : "#0A2463") + '"><i></i><b>' + esc(M.root ? M.root.name : "Animal Products") + "</b><span>" + counts.all + "</span></button>" +
      M.subs.map(function (c) { return '<button class="sub ' + (String(ui.cat) === String(c.id) ? "on" : "") + '" data-cat="' + c.id + '" style="--c:' + esc(c.color) + '"><i></i>' + esc(c.name) + "<span>" + (counts[c.id] || 0) + "</span></button>"; }).join("") +
      (can("production_manager") ? '<div style="padding:10px 6px 4px"><button class="btn btn--sm" id="addSub" style="width:100%;justify-content:center;display:flex">' + ic("i-plus") + "Add sub-category</button></div>" : "") +
      "</div>";
    var cur = ui.cat === "all" ? null : M.cat[ui.cat];
    return ph("i-box", "Stock", "Products by category, like Odoo: on hand now and today’s movement. Click a product for batches, locations and history.",
        (can("inventory_officer") ? '<button class="btn btn--primary" id="addProd">' + ic("i-plus") + "Add product</button>" : "")) +
      '<div class="stockgrid">' + tree + '<div class="panel">' +
        '<div class="tools"><input class="in grow" id="stQ" placeholder="Search products…" value="' + esc(ui.q) + '" />' +
        '<select class="in" id="stS"><option value="all">All statuses</option><option value="ok">In stock</option><option value="low">Low · reorder</option><option value="out">Out of stock</option><option value="exp">Expiring soon</option><option value="bad">Expired stock</option></select>' +
        '<span class="muted" id="stCount"></span></div>' +
        '<div class="tblwrap"><table class="tbl" id="stT"><thead><tr><th>Product</th><th>Category</th><th class="r">On hand</th><th class="r">In today</th><th class="r">Out today</th><th>Unit</th><th class="r">Reorder</th><th>Status</th></tr></thead><tbody></tbody></table></div>' +
        (cur ? '<p class="hint" style="margin:10px 2px 0">Showing ' + esc(cur.name) + (cur.name.toLowerCase() === "egg" ? " · counted in crates" : " · weights in kg (grams below 1 kg)") + "</p>" : "") +
      "</div></div>";
  };
  AFTER.stock = function (root) {
    $("#stS").value = ui.status;
    function draw() {
      var q = ui.q.trim().toLowerCase();
      var rows = D.products.filter(function (p) {
        if (ui.cat !== "all" && String(p.category_id) !== String(ui.cat)) return false;
        if (q && p.name.toLowerCase().indexOf(q) < 0 && catOf(p).name.toLowerCase().indexOf(q) < 0) return false;
        if (ui.status !== "all" && status(p).k !== ui.status) return false;
        return true;
      }).sort(function (a, b) { return catOf(a).sort - catOf(b).sort || a.name.localeCompare(b.name); });
      $("#stCount").textContent = rows.length + " product" + (rows.length === 1 ? "" : "s");
      $("#stT tbody").innerHTML = rows.length ? rows.map(function (p) {
        var d = M.daily[p.id] || {}, oh = M.onHand[p.id] || 0;
        return '<tr class="click" data-p="' + p.id + '"><td><b>' + esc(p.name) + "</b>" + (p.production_only ? ' <span class="chip chip--violet" title="Intermediate made and used by Manufacturing; cannot be sold">production only</span>' : "") + "</td><td>" + catChip(catOf(p)) + '</td><td class="r num"><b>' + esc(fmtQ(oh, p.unit)) + "</b></td>" +
          '<td class="r num pos">' + (n(d.stock_in) ? esc(fmtQ(d.stock_in, p.unit)) : '<span class="muted">—</span>') + '</td><td class="r num">' + (n(d.stock_out) ? esc(fmtQ(d.stock_out, p.unit)) : '<span class="muted">—</span>') + "</td>" +
          "<td>" + esc(p.unit === "crate" ? "Crate" : "kg") + '</td><td class="r num">' + (n(p.reorder_level) ? esc(fmtQ(p.reorder_level, p.unit)) : '<span class="muted">off</span>') + "</td><td>" + stChip(status(p)) + "</td></tr>";
      }).join("") : '<tr><td colspan="8" class="empty">No products match.</td></tr>';
    }
    draw();
    $("#stQ").addEventListener("input", function (e) { ui.q = e.target.value; draw(); });
    $("#stS").addEventListener("change", function (e) { ui.status = e.target.value; draw(); });
    $$("[data-cat]", root).forEach(function (b) { b.addEventListener("click", function () { ui.cat = b.dataset.cat === "all" ? "all" : +b.dataset.cat; route(); }); });
    $("#stT").addEventListener("click", function (e) { var tr = e.target.closest("tr[data-p]"); if (tr) productDialog(+tr.dataset.p); });
    var ap = $("#addProd"); if (ap) ap.addEventListener("click", addProductDialog);
    var as = $("#addSub"); if (as) as.addEventListener("click", addSubDialog);
  };
  function addProductDialog() {
    var pre = ui.cat !== "all" ? ui.cat : (M.subs[0] || {}).id;
    dlg("Add product", '<div class="form" style="grid-template-columns:1fr 1fr">' +
      '<label class="f">Sub-category<select class="in" id="apC">' + subOptions(pre) + "</select></label>" +
      '<label class="f">Product name<input class="in" id="apN" maxlength="120" placeholder="e.g. Beef Shin" /></label>' +
      (can("production_manager") ? '<label class="f">Reorder level <span class="hint" id="apU">kg · 0 = off</span><input class="in" id="apR" type="number" min="0" step="0.001" value="0" /></label>' : '<p class="hint span2">A Production Manager or Admin sets reorder levels.</p>') +
      '<p class="hint span2" id="apHint"></p></div><div class="formfoot"><button class="btn btn--primary" id="apGo">' + ic("i-plus") + 'Add product</button><button class="btn" id="apX">Cancel</button></div>', function (b) {
      function hint() { var c = M.cat[$("#apC", b).value]; var egg = c && c.name.toLowerCase() === "egg"; $("#apHint", b).textContent = egg ? "Egg products are counted in crates." : "Counted in kg (enter up to 3 decimals; amounts under 1 kg show in grams)."; if ($("#apU", b)) $("#apU", b).textContent = (egg ? "crates" : "kg") + " · 0 = off"; }
      hint(); $("#apC", b).addEventListener("change", hint);
      $("#apX", b).addEventListener("click", closeDlg);
      $("#apGo", b).addEventListener("click", function (e) {
        busy(e.currentTarget, async function () {
          try { await INV.addProduct(+$("#apC", b).value, $("#apN", b).value, $("#apR", b) ? +$("#apR", b).value : 0); closeDlg(); toast("Product added.", "ok"); await reload(); }
          catch (er) { toast(friendly(er), "err"); }
        });
      });
    });
  }
  function addSubDialog() {
    var colors = ["#00897B", "#5E35B1", "#C0CA33", "#6D4C41", "#F4511E", "#3949AB", "#00ACC1", "#8D6E63"];
    dlg("Add sub-category", '<div class="form" style="grid-template-columns:1fr 1fr"><label class="f">Name (under Animal Products)<input class="in" id="asN" maxlength="60" placeholder="e.g. Pork" /></label>' +
      '<label class="f">Colour<input class="in" id="asC" type="color" value="' + colors[M.subs.length % colors.length] + '" style="height:38px;padding:3px" /></label></div>' +
      '<div class="formfoot"><button class="btn btn--primary" id="asGo">' + ic("i-plus") + 'Add</button><button class="btn" id="asX">Cancel</button></div>', function (b) {
      $("#asX", b).addEventListener("click", closeDlg);
      $("#asGo", b).addEventListener("click", function (e) {
        busy(e.currentTarget, async function () {
          try { await INV.addCategory($("#asN", b).value, $("#asC", b).value.toUpperCase()); closeDlg(); toast("Sub-category added.", "ok"); await reload(); } catch (er) { toast(friendly(er), "err"); }
        });
      });
    });
  }
  async function productDialog(pid) {
    var p = M.prod[pid]; if (!p) return;
    var rows = D.stock.filter(function (s) { return s.product_id === pid && n(s.qty) > 0; }).map(function (s) { return { b: M.batch[s.batch_id], l: M.loc[s.location_id], q: n(s.qty) }; })
      .sort(function (a, b) { return (a.b.expiry_date || "9999") < (b.b.expiry_date || "9999") ? -1 : 1; });
    var d = M.daily[pid] || {};
    var html = '<div style="display:flex;gap:10px;align-items:center;margin-bottom:12px">' + catChip(catOf(p)) + stChip(status(p)) + '<span class="muted" style="margin-left:auto">Unit: ' + (p.unit === "crate" ? "crates" : "kg") + "</span></div>" +
      '<div class="kpis" style="grid-template-columns:repeat(4,1fr)">' +
        kpi("On hand", esc(fmtQ(M.onHand[pid] || 0, p.unit)), "", "all locations", "#0A2463", "i-snow", "#stock") +
        kpi("Opening today", esc(fmtQ(d.opening || 0, p.unit)), "", "carried from yesterday", "#1E6FE0", "i-cal", "#daily") +
        kpi("In today", esc(fmtQ(d.stock_in || 0, p.unit)), "", "receipts", "#2E7D32", "i-in", "#daily") +
        kpi("Out today", esc(fmtQ(d.stock_out || 0, p.unit)), "", "adjust " + fmtSigned(d.adjustments || 0, p.unit), "#E07800", "i-out", "#daily") +
      "</div>" +
      '<div class="panel__h">' + ic("i-tag") + "Batches by location<small>FIFO order: earliest expiry first</small></div>" +
      (rows.length ? '<table class="tbl"><thead><tr><th>Lot</th><th>Location</th><th>Supplier</th><th>Expiry</th><th class="r">Qty</th></tr></thead><tbody>' + rows.map(function (r) {
        return '<tr><td class="mono">' + esc(r.b.lot_no) + "</td><td>" + esc(r.l ? r.l.name : "?") + "</td><td>" + esc(r.b.supplier || "—") + "</td><td>" + expChip(r.b.expiry_date) + '</td><td class="r num"><b>' + esc(fmtQ(r.q, p.unit)) + "</b></td></tr>";
      }).join("") + "</tbody></table>" : '<div class="empty">No stock on hand.</div>') +
      (can("production_manager") ? '<div class="panel__h" style="margin-top:18px">' + ic("i-adj") + 'Edit product</div><div class="form"><label class="f">Name<input class="in" id="pdN" value="' + esc(p.name) + '" /></label>' +
        '<label class="f">Reorder level (' + unitWord(p.unit) + ', 0 = off)<input class="in" id="pdR" type="number" min="0" step="0.001" value="' + r3(p.reorder_level) + '" /></label>' +
        '<label class="f">Status<select class="in" id="pdA"><option value="1"' + (p.active ? " selected" : "") + '>Active</option><option value="0"' + (!p.active ? " selected" : "") + '>Archived</option></select></label></div>' +
        '<div class="formfoot"><button class="btn btn--primary" id="pdSave">Save changes</button></div>' : "") +
      '<div class="panel__h" style="margin-top:18px">' + ic("i-log") + 'Recent movements</div><div id="pdMov" class="muted">Loading…</div>' +
      (can("inventory_officer") ? '<div class="formfoot"><a class="btn btn--primary" href="#record" data-go="in">' + ic("i-in") + 'Stock In</a><a class="btn" href="#record" data-go="out">' + ic("i-out") + "Stock Out</a><a class=\"btn\" href=\"#record\" data-go=\"transfer\">" + ic("i-swap") + "Transfer</a></div>" : "");
    dlg(p.name, html, function (b) {
      $$("[data-go]", b).forEach(function (a) { a.addEventListener("click", function () { ui.recTab = a.dataset.go; ui.recProduct = pid; closeDlg(); }); });
      var sv = $("#pdSave", b);
      if (sv) sv.addEventListener("click", function () {
        busy(sv, async function () {
          try { await INV.updateProduct(pid, { name: $("#pdN", b).value, reorder: +$("#pdR", b).value, active: $("#pdA", b).value === "1" }); toast("Saved.", "ok"); closeDlg(); await reload(); }
          catch (e) { toast(friendly(e), "err"); }
        });
      });
    });
    try {
      var mv = await INV.movementsFor(pid);
      var box = $("#pdMov"); if (!box) return;
      box.className = "";
      box.innerHTML = mv.length ? '<table class="tbl"><thead><tr><th>When</th><th>Type</th><th>Lot</th><th>Where</th><th class="r">Qty</th><th>By</th></tr></thead><tbody>' + mv.slice(0, 40).map(function (m) { return movRow(m, p); }).join("") + "</tbody></table>" : '<div class="empty">No movements yet.</div>';
    } catch (e) { var bx = $("#pdMov"); if (bx) bx.textContent = friendly(e); }
  }
  function movKind(m) {
    var map = { in: [m.subtype === "production" ? "In · from production" : "Stock In · QA passed", "ok"], out: ["Out · " + (m.subtype === "production" ? "production use" : m.subtype), m.subtype === "waste" || m.subtype === "damage" ? "bad" : "low"], transfer: ["Transfer", "info"],
      adjust: [m.subtype === "stocktake" ? "Stock-take adj." : "Adjustment", "violet"], opening: ["Opening (Odoo)", "closed"] };
    var k = map[m.kind] || [m.kind, "info"]; return '<span class="chip chip--' + k[1] + '">' + esc(k[0]) + "</span>";
  }
  function movRow(m, p) {
    p = p || M.prod[m.product_id] || { unit: "kg", name: "?" };
    var b = M.batch[m.batch_id], where = m.kind === "transfer" ? (M.loc[m.from_location_id] || {}).name + " → " + (M.loc[m.to_location_id] || {}).name : ((M.loc[m.to_location_id || m.from_location_id] || {}).name || "");
    var q = m.kind === "transfer" ? fmtQ(m.qty, p.unit) : fmtSigned(m.kind === "opening" ? m.qty : m.delta, p.unit);
    return "<tr><td>" + esc(lagos(m.at)) + "</td><td>" + movKind(m) + '</td><td class="mono">' + esc(b ? b.lot_no : "—") + "</td><td>" + esc(where) + '</td><td class="r num ' + (n(m.delta) < 0 ? "neg" : n(m.delta) > 0 ? "pos" : "") + '">' + esc(q) + "</td><td>" + esc((m.who || "").replace(/ \(.*\)$/, "")) + "</td></tr>";
  }
  function expChip(d) {
    if (!d) return '<span class="muted">no expiry</span>';
    var left = daysBetween(D.today, d);
    var k = left < 0 ? "bad" : left <= expiryDays() ? "exp" : left <= 14 ? "low" : "ok";
    var t = left < 0 ? "expired " + (-left) + "d ago" : left === 0 ? "expires today" : left + " day" + (left === 1 ? "" : "s") + " left";
    return fmtDay(d) + ' <span class="chip chip--' + k + '">' + t + "</span>";
  }

  /* ---------------- Record Movement ---------------- */
  VIEWS.record = function () {
    var tabs = [["in", "Stock In", "i-in", "#2E7D32"], ["out", "Stock Out", "i-out", "#E07800"], ["transfer", "Transfer", "i-swap", "#1E6FE0"]];
    if (can("production_manager")) tabs.push(["adjust", "Adjustment", "i-adj", "#7B2CBF"]);
    if (!tabs.some(function (t) { return t[0] === ui.recTab; })) ui.recTab = "in";
    var today = D.movements.filter(function (m) { return m.day === D.today && m.kind !== "opening"; }).slice(0, 25);
    return ph("i-swap", "Record movement", "Every movement is checked by the server: nothing can take stock below zero for a product, batch or location.") +
      '<div class="seg">' + tabs.map(function (t) { return '<button data-tab="' + t[0] + '" style="--c:' + t[3] + '" class="' + (ui.recTab === t[0] ? "on" : "") + '">' + ic(t[2]) + t[1] + "</button>"; }).join("") + "</div>" +
      '<div class="grid2" style="grid-template-columns:1.35fr 1fr"><div class="panel" id="recForm"></div>' +
      '<div class="panel"><div class="panel__h">' + ic("i-log") + "Today’s movements<small>" + fmtDay(D.today) + "</small></div>" +
      (today.length ? '<div class="tblwrap" style="max-height:560px"><table class="tbl"><thead><tr><th>When</th><th>Product</th><th>Type</th><th class="r">Qty</th></tr></thead><tbody>' + today.map(function (m) {
        var p = M.prod[m.product_id] || { unit: "kg", name: "?" };
        return "<tr><td>" + esc(lagos(m.at, { day: undefined, month: undefined })) + "</td><td>" + esc(p.name) + "</td><td>" + movKind(m) + '</td><td class="r num ' + (n(m.delta) < 0 ? "neg" : n(m.delta) > 0 ? "pos" : "") + '">' + esc(m.kind === "transfer" ? fmtQ(m.qty, p.unit) : fmtSigned(m.delta, p.unit)) + "</td></tr>";
      }).join("") + "</tbody></table></div>" : '<div class="empty">Nothing recorded yet today.</div>') + "</div></div>";
  };
  AFTER.record = function (root) {
    $$("[data-tab]", root).forEach(function (b) { b.addEventListener("click", function () { ui.recTab = b.dataset.tab; route(); }); });
    drawRecForm();
  };
  function qtyField(id, unit, label) {
    return '<label class="f">' + esc(label || "Quantity") + ' <span class="hint" data-unit>(' + (unit === "crate" ? "crates" : "kg, up to 3 decimals") + ')</span><input class="in num" id="' + id + '" type="number" min="0" step="' + (unit === "crate" ? "1" : "0.001") + '" placeholder="0" /><span class="hint" id="' + id + 'H"></span></label>';
  }
  function drawRecForm() {
    var box = $("#recForm"); if (!box) return;
    var t = ui.recTab, pid = ui.recProduct ? +ui.recProduct : "", p = M.prod[pid];
    var unit = p ? p.unit : "kg";
    var h = "";
    var prodSel = '<label class="f span2">Product<select class="in" id="rP">' + productOptions(pid, t === "in") + "</select></label>";
    if (t === "in") {
      h = '<div class="panel__h">' + ic("i-in") + "Stock In · supplier receipt → QA check</div>" +
        '<div class="msg msg--info" style="margin-bottom:12px">' + ic("i-shield").replace('class="ic"', 'class="ic" style="width:15px;height:15px;vertical-align:-3px"') + " Every incoming receipt must pass <b>QA</b> before it enters stock. Submitting creates an <b>Awaiting QA</b> receipt; QA passes (all or part) or rejects it in the QA app, and only the passed quantity is added to stock. Production transfers are received under <a href=\"#incoming\">From Production</a>.</div><div class=\"form\">" + prodSel +
        '<label class="f">Cold room / location<select class="in" id="rL">' + locOptions(ui.recLoc || (D.locations[0] || {}).id, pid, true, true) + "</select></label>" +
        qtyField("rQ", unit) +
        '<label class="f">Batch / lot no.<input class="in" id="rLot" maxlength="80" placeholder="auto if blank" /></label>' +
        '<label class="f">Supplier<input class="in" id="rSup" maxlength="120" placeholder="e.g. Kano abattoir" /></label>' +
        '<label class="f">Production / slaughter date<input class="in" id="rPd" type="date" max="' + D.today + '" /></label>' +
        '<label class="f">Expiry date<input class="in" id="rEx" type="date" min="' + D.today + '" /></label>' +
        '<label class="f">Note<input class="in" id="rN" maxlength="300" placeholder="optional" /></label></div>' +
        '<div class="formfoot"><button class="btn btn--primary" id="rGo">' + ic("i-shield") + 'Submit for QA</button><span class="hint">Held as “Awaiting QA”. Added to stock (and today’s “In”) only when QA passes it.</span></div>';
    } else if (t === "out") {
      h = '<div class="panel__h">' + ic("i-out") + "Stock Out · issue, sale, production use, waste or damage</div><div class=\"form\">" + prodSel +
        '<label class="f">From location<select class="in" id="rL">' + locOptions(ui.recLoc || firstLocWith(pid), pid, false, true) + "</select></label>" +
        '<label class="f">Type<select class="in" id="rT"><option value="sale">Sale</option><option value="issue">Issue</option><option value="production">Production use</option><option value="waste">Waste</option><option value="damage">Damage</option></select></label>' +
        qtyField("rQ", unit) +
        '<div class="span3"><span class="hint">Batch — FIFO: the earliest-expiry batch is used first</span><div class="batchpick" id="rB"></div></div>' +
        '<label class="f span3">Reason / note <span class="hint">(required for waste and damage)</span><input class="in" id="rN" maxlength="300" /></label></div>' +
        '<div class="formfoot"><button class="btn btn--primary" id="rGo">' + ic("i-out") + 'Record Stock Out</button><span class="avail" id="rAv"></span></div>';
    } else if (t === "transfer") {
      h = '<div class="panel__h">' + ic("i-swap") + "Transfer between locations</div><div class=\"form\">" + prodSel +
        '<label class="f">From<select class="in" id="rL">' + locOptions(ui.recLoc || firstLocWith(pid), pid, false, true) + "</select></label>" +
        '<label class="f">To<select class="in" id="rTo">' + locOptions(null, pid, true, true) + "</select></label>" + qtyField("rQ", unit) +
        '<div class="span3"><span class="hint">Batch (FIFO default)</span><div class="batchpick" id="rB"></div></div>' +
        '<label class="f span3">Note<input class="in" id="rN" maxlength="300" placeholder="optional" /></label></div>' +
        '<div class="formfoot"><button class="btn btn--primary" id="rGo">' + ic("i-swap") + 'Record transfer</button><span class="avail" id="rAv"></span></div>';
    } else {
      h = '<div class="panel__h">' + ic("i-adj") + "Adjustment · Production Manager / Admin</div><div class=\"form\">" + prodSel +
        '<label class="f">Location<select class="in" id="rL">' + locOptions(ui.recLoc || firstLocWith(pid), pid, false, true) + "</select></label>" +
        '<label class="f">Direction<select class="in" id="rDir"><option value="-1">− Remove (shrinkage, correction)</option><option value="1">+ Add (found stock, correction)</option></select></label>' +
        qtyField("rQ", unit) +
        '<div class="span3"><span class="hint">Batch (for removals; FIFO default)</span><div class="batchpick" id="rB"></div></div>' +
        '<label class="f span3">Reason <span class="hint">(required)</span><input class="in" id="rN" maxlength="300" placeholder="e.g. weighing correction after recount" /></label></div>' +
        '<div class="formfoot"><button class="btn btn--primary" id="rGo">' + ic("i-adj") + 'Post adjustment</button><span class="avail" id="rAv"></span></div>';
    }
    box.innerHTML = h;
    function refresh() {
      var pid2 = +$("#rP").value || "", p2 = M.prod[pid2], lid = +($("#rL") || {}).value;
      var u = p2 ? p2.unit : "kg";
      $$("[data-unit]", box).forEach(function (s) { s.textContent = "(" + (u === "crate" ? "crates" : "kg, up to 3 decimals") + ")"; });
      var q = $("#rQ"); q.step = u === "crate" ? "1" : "0.001";
      var qh = $("#rQH"); var v = +q.value; qh.textContent = v > 0 && u === "kg" ? "= " + fmtQ(v, "kg") + (v >= 1 ? " (" + nf(v * 1000, 0) + " g)" : "") : "";
      var bx = $("#rB");
      if (bx && p2 && lid) {
        var bs = batchesAt(pid2, lid);
        bx.innerHTML = bs.length ? '<label class="fifo"><input type="radio" name="rb" value="" checked /><span><b>FIFO (automatic)</b> — earliest expiry first, splits across batches if needed</span><span></span><span></span></label>' +
          bs.map(function (x, i) { return '<label class="' + (i === 0 ? "fifo" : "") + '"><input type="radio" name="rb" value="' + x.b.id + '" /><span class="mono">' + esc(x.b.lot_no) + (i === 0 ? ' <span class="chip chip--info">FIFO next</span>' : "") + "</span><span>" + expChip(x.b.expiry_date) + '</span><span class="num"><b>' + esc(fmtQ(x.qty, u)) + "</b></span></label>"; }).join("")
          : '<div class="muted" style="padding:8px">No stock of this product at this location.</div>';
      } else if (bx) bx.innerHTML = '<div class="muted" style="padding:8px">Choose a product and location.</div>';
      var av = $("#rAv"); if (av) av.innerHTML = p2 && lid ? "Available here: <b>" + esc(fmtQ(M.byProdLoc[pid2 + ":" + lid] || 0, u)) + "</b>" : "Choose a product";
    }
    $("#rP").addEventListener("change", function () { ui.recProduct = $("#rP").value; ui.recLoc = null; drawRecForm(); });
    if ($("#rL")) $("#rL").addEventListener("change", function () { ui.recLoc = $("#rL").value; refresh(); });
    $("#rQ").addEventListener("input", refresh);
    refresh();
    $("#rGo").addEventListener("click", function (e) {
      var btn = e.currentTarget;
      busy(btn, async function () {
        var pid2 = +$("#rP").value; if (!pid2) { toast("Choose a product.", "err"); return; }
        var qty = +$("#rQ").value, lid = +$("#rL").value, sel = $("input[name=rb]:checked"), batch = sel && sel.value ? +sel.value : null, note = ($("#rN") || {}).value || "";
        var res;
        try {
          if (t === "in") res = await INV.stockIn({ product: pid2, location: lid, qty: qty, lot: $("#rLot").value, supplier: $("#rSup").value, production: $("#rPd").value || null, expiry: $("#rEx").value || null, note: note });
          else if (t === "out") res = await INV.stockOut({ product: pid2, location: lid, qty: qty, type: $("#rT").value, batch: batch, note: note });
          else if (t === "transfer") res = await INV.transfer({ product: pid2, from: lid, to: +$("#rTo").value, qty: qty, batch: batch, note: note });
          else res = await INV.adjust({ product: pid2, location: lid, delta: qty * +$("#rDir").value, reason: note, batch: batch });
        } catch (er) { toast(friendly(er), "err"); return; }
        if (res && res.ok === false) { toast(res.message, "err"); await reload(true); return; }
        var p2 = M.prod[pid2];
        if (t === "in" && res && res.gated) { toast("Submitted for QA as " + res.code + ": " + fmtQ(qty, p2.unit) + " " + p2.name + " — on hold, not in stock until QA passes it.", "ok"); ui.recLoc = lid; await reload(); return; }
        toast({ in: "Stock In recorded", out: "Stock Out recorded", transfer: "Transfer recorded", adjust: "Adjustment posted" }[t] + ": " + fmtQ(qty, p2.unit) + " " + p2.name + (res && res.lot ? " · lot " + res.lot : ""), "ok");
        ui.recLoc = lid; await reload();
      });
    });
  }
  function firstLocWith(pid) {
    if (!pid) return (D.locations[0] || {}).id;
    var best = D.locations.filter(function (l) { return (M.byProdLoc[pid + ":" + l.id] || 0) > 0; })[0];
    return (best || D.locations[0] || {}).id;
  }

  /* ---------------- Batches & Expiry ---------------- */
  VIEWS.batches = function () {
    var f = ui.batchFilter, nd = expiryDays();
    var list = D.batches.map(function (b) { return { b: b, p: M.prod[b.product_id], q: M.byBatch[b.id] || 0, left: b.expiry_date ? daysBetween(D.today, b.expiry_date) : null }; })
      .filter(function (x) {
        if (!x.p) return false;
        if (f === "onhand") return x.q > 0;
        if (f === "expiring") return x.q > 0 && x.left != null && x.left >= 0 && x.left <= nd;
        if (f === "expired") return x.q > 0 && x.left != null && x.left < 0;
        return true;
      }).sort(function (a, b) { return (a.b.expiry_date || "9999") < (b.b.expiry_date || "9999") ? -1 : (a.b.expiry_date || "9999") > (b.b.expiry_date || "9999") ? 1 : a.p.name.localeCompare(b.p.name); });
    var segs = [["onhand", "On hand"], ["expiring", "Expiring ≤ " + nd + " days"], ["expired", "Expired on hand"], ["all", "All lots"]];
    return ph("i-tag", "Batches & expiry", "Every receipt is a batch with its lot number, dates and supplier. Stock Out uses the earliest-expiry batch first (FIFO).") +
      '<div class="seg">' + segs.map(function (s) { return '<button data-bf="' + s[0] + '" class="' + (f === s[0] ? "on" : "") + '">' + esc(s[1]) + "</button>"; }).join("") + "</div>" +
      '<div class="panel"><div class="tblwrap"><table class="tbl"><thead><tr><th>Product</th><th>Category</th><th>Lot</th><th>Supplier</th><th>Produced</th><th>Expiry</th><th>Where</th><th class="r">On hand</th></tr></thead><tbody>' +
      (list.length ? list.map(function (x) {
        var where = D.stock.filter(function (s) { return s.batch_id === x.b.id && n(s.qty) > 0; }).map(function (s) { return esc((M.loc[s.location_id] || {}).name) + " " + esc(fmtQ(s.qty, x.p.unit)); }).join("<br>");
        return '<tr class="click" data-p="' + x.p.id + '"><td><b>' + esc(x.p.name) + "</b></td><td>" + catChip(catOf(x.p)) + '</td><td class="mono">' + esc(x.b.lot_no) + "</td><td>" + esc(x.b.supplier || "—") + "</td><td>" + (x.b.production_date ? fmtDay(x.b.production_date) : '<span class="muted">—</span>') +
          "</td><td>" + expChip(x.b.expiry_date) + "</td><td>" + (where || '<span class="muted">—</span>') + '</td><td class="r num"><b>' + esc(fmtQ(x.q, x.p.unit)) + "</b></td></tr>";
      }).join("") : '<tr><td colspan="8" class="empty">No batches in this view.</td></tr>') + "</tbody></table></div>" +
      '<p class="hint" style="margin:10px 2px 0">Opening balances from Odoo are lot <span class="mono">OPENING-20261225</span> (no expiry recorded).</p></div>';
  };
  AFTER.batches = function (root) {
    $$("[data-bf]", root).forEach(function (b) { b.addEventListener("click", function () { ui.batchFilter = b.dataset.bf; route(); }); });
    $$("tr[data-p]", root).forEach(function (tr) { tr.addEventListener("click", function () { productDialog(+tr.dataset.p); }); });
  };

  /* ---------------- Daily Stock ---------------- */
  function dailyTable(rows, opts) {
    opts = opts || {};
    var by = {}; rows.forEach(function (r) { by[r.product_id] = r; });
    var html = "", tot = { kg: { o: 0, i: 0, x: 0, a: 0, c: 0 }, crate: { o: 0, i: 0, x: 0, a: 0, c: 0 } };
    M.subs.forEach(function (c) {
      var ps = D.products.filter(function (p) { return p.category_id === c.id && by[p.id]; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      if (opts.moving) ps = ps.filter(function (p) { var r = by[p.id]; return n(r.stock_in) || n(r.stock_out) || n(r.adjustments); });
      if (!ps.length) return;
      var st = { o: 0, i: 0, x: 0, a: 0, c: 0 }, u = ps[0].unit;
      var body = ps.map(function (p) {
        var r = by[p.id];
        st.o += n(r.opening); st.i += n(r.stock_in); st.x += n(r.stock_out); st.a += n(r.adjustments); st.c += n(r.closing);
        return "<tr><td>" + esc(p.name) + '</td><td class="r num">' + esc(fmtQ(r.opening, p.unit)) + '</td><td class="r num pos">' + (n(r.stock_in) ? esc(fmtQ(r.stock_in, p.unit)) : '<span class="muted">—</span>') +
          '</td><td class="r num">' + (n(r.stock_out) ? esc(fmtQ(r.stock_out, p.unit)) : '<span class="muted">—</span>') + '</td><td class="r num ' + (n(r.adjustments) < 0 ? "neg" : n(r.adjustments) > 0 ? "pos" : "") + '">' + (n(r.adjustments) ? esc(fmtSigned(r.adjustments, p.unit)) : '<span class="muted">—</span>') +
          '</td><td class="r num"><b>' + esc(fmtQ(r.closing, p.unit)) + "</b></td></tr>";
      }).join("");
      var T = tot[u]; T.o += st.o; T.i += st.i; T.x += st.x; T.a += st.a; T.c += st.c;
      html += '<tr class="grp" style="--c:' + esc(c.color) + '"><td colspan="6">' + catChip(c) + ' <span class="muted" style="font-weight:400">· ' + ps.length + " products · " + (u === "crate" ? "crates" : "kg") + "</span></td></tr>" + body +
        '<tr class="sub"><td>Subtotal ' + esc(c.name) + '</td><td class="r num">' + esc(fmtQ(st.o, u)) + '</td><td class="r num">' + esc(fmtQ(st.i, u)) + '</td><td class="r num">' + esc(fmtQ(st.x, u)) + '</td><td class="r num">' + esc(fmtSigned(st.a, u)) + '</td><td class="r num">' + esc(fmtQ(st.c, u)) + "</td></tr>";
    });
    var foot = '<tfoot><tr><td>Total (kg products)</td><td class="r num">' + esc(fmtQ(tot.kg.o, "kg")) + '</td><td class="r num">' + esc(fmtQ(tot.kg.i, "kg")) + '</td><td class="r num">' + esc(fmtQ(tot.kg.x, "kg")) + '</td><td class="r num">' + esc(fmtSigned(tot.kg.a, "kg")) + '</td><td class="r num">' + esc(fmtQ(tot.kg.c, "kg")) + "</td></tr>" +
      '<tr><td>Total (eggs, crates)</td><td class="r num">' + esc(fmtQ(tot.crate.o, "crate")) + '</td><td class="r num">' + esc(fmtQ(tot.crate.i, "crate")) + '</td><td class="r num">' + esc(fmtQ(tot.crate.x, "crate")) + '</td><td class="r num">' + esc(fmtSigned(tot.crate.a, "crate")) + '</td><td class="r num">' + esc(fmtQ(tot.crate.c, "crate")) + "</td></tr></tfoot>";
    return { html: '<table class="tbl"><thead><tr><th>Product</th><th class="r">Opening</th><th class="r">Stock in</th><th class="r">Stock out</th><th class="r">Adjustments</th><th class="r">Closing</th></tr></thead><tbody>' +
      (html || '<tr><td colspan="6" class="empty">No figures for this day.</td></tr>') + "</tbody>" + foot + "</table>", tot: tot };
  }
  VIEWS.daily = function () {
    if (!ui.day) ui.day = D.today;
    return ph("i-cal", "Daily stock · opening & closing", "Closing = opening + in − out ± adjustments, kept live by the database. At midnight (Lagos) the day closes and its closing becomes tomorrow’s opening.") +
      '<div class="panel"><div class="dayhead noprint"><button class="btn btn--sm" id="dPrev">‹ Previous day</button><input class="in" type="date" id="dDay" max="' + D.today + '" value="' + ui.day + '" style="width:170px" />' +
      '<button class="btn btn--sm" id="dNext">Next day ›</button><button class="btn btn--sm" id="dToday">Today</button><span id="dState" style="margin-left:auto"></span></div>' +
      '<div class="bigdate" id="dTitle"></div><div id="dBody" style="margin-top:10px"><div class="loading">Loading…</div></div></div>';
  };
  AFTER.daily = function () {
    function go(d) { if (d > D.today) d = D.today; ui.day = d; $("#dDay").value = d; draw(); }
    $("#dPrev").addEventListener("click", function () { go(addDays(ui.day, -1)); });
    $("#dNext").addEventListener("click", function () { go(addDays(ui.day, 1)); });
    $("#dToday").addEventListener("click", function () { go(D.today); });
    $("#dDay").addEventListener("change", function (e) { if (e.target.value) go(e.target.value); });
    async function draw() {
      var d = ui.day;
      $("#dTitle").textContent = fmtDay(d, true);
      var rows;
      try { rows = d === D.today ? D.daily : await INV.daily(d); } catch (e) { $("#dBody").innerHTML = '<div class="msg msg--err">' + esc(friendly(e)) + "</div>"; return; }
      if (ui.day !== d) return;
      var closed = rows.length && rows.every(function (r) { return r.closed; });
      $("#dState").innerHTML = !rows.length ? "" : closed ? '<span class="chip chip--closed chip--solid">Closed · read-only</span>' : '<span class="chip chip--live chip--solid">Live · closes at midnight (Lagos)</span>';
      if (!rows.length) {
        var gl = String(D.settings.go_live || "").replace(/"/g, "");
        $("#dBody").innerHTML = '<div class="empty">' + (d < gl ? "Inventory started on " + fmtDay(gl, true) + " (opening balances from Odoo). There are no figures before that day." :
          D.role === "inventory_officer" ? "Inventory Officers see today and yesterday. Ask a Production Manager or Admin for older days." : "No figures for this day.") + "</div>";
        return;
      }
      $("#dBody").innerHTML = '<div class="tblwrap" style="max-height:none">' + dailyTable(rows).html + "</div>";
    }
    draw();
  };

  /* ---------------- Reports / Daily summary ---------------- */
  VIEWS.reports = function () {
    if (!ui.repDay) ui.repDay = D.today;
    return ph("i-chart", "Reports · daily summary", "Opening, in, out and closing per product and category for any day. Print it or export CSV.",
        '<button class="btn" id="rpPrint">' + ic("i-print") + 'Print</button><button class="btn btn--primary" id="rpCsv">' + ic("i-dl") + "Export CSV</button>") +
      '<div class="panel"><div class="dayhead noprint"><label class="f" style="grid-auto-flow:column;align-items:center;gap:8px">Day <input class="in" type="date" id="rpDay" max="' + D.today + '" value="' + ui.repDay + '" style="width:170px" /></label>' +
      '<label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" id="rpMov"' + (ui.repMoving ? " checked" : "") + " /> Only products that moved</label><span id=\"rpState\" style=\"margin-left:auto\"></span></div>" +
      '<div class="printhead"><img src="mru-inventory-logo.webp" alt="" /><div><b style="font-size:18px">Meats R Us Inventory — Daily stock summary</b><div id="rpPH"></div></div></div>' +
      '<div id="rpCards"></div><div id="rpBody"><div class="loading">Loading…</div></div></div>';
  };
  AFTER.reports = function () {
    var cache = null;
    async function draw() {
      var d = ui.repDay;
      var rows; try { rows = d === D.today ? D.daily : await INV.daily(d); } catch (e) { $("#rpBody").innerHTML = '<div class="msg msg--err">' + esc(friendly(e)) + "</div>"; return; }
      cache = rows;
      var closed = rows.length && rows.every(function (r) { return r.closed; });
      $("#rpState").innerHTML = !rows.length ? "" : closed ? '<span class="chip chip--closed chip--solid">Closed day</span>' : '<span class="chip chip--live chip--solid">Today · live figures</span>';
      $("#rpPH").textContent = fmtDay(d, true) + (closed ? " · closed" : " · live (printed " + lagos(new Date().toISOString()) + ")");
      if (!rows.length) { $("#rpCards").innerHTML = ""; $("#rpBody").innerHTML = '<div class="empty">No figures for ' + esc(fmtDay(d, true)) + ".</div>"; return; }
      var t = dailyTable(rows, { moving: ui.repMoving });
      var by = {}; rows.forEach(function (r) { by[r.product_id] = r; });
      $("#rpCards").innerHTML = '<div class="kpis" style="grid-template-columns:repeat(' + M.subs.length + ',1fr)">' + M.subs.map(function (c) {
        var ps = D.products.filter(function (p) { return p.category_id === c.id && by[p.id]; }), u = ps[0] ? ps[0].unit : "kg";
        var cl = ps.reduce(function (s, p) { return s + n(by[p.id].closing); }, 0), i = ps.reduce(function (s, p) { return s + n(by[p.id].stock_in); }, 0), o = ps.reduce(function (s, p) { return s + n(by[p.id].stock_out); }, 0);
        return '<div class="kpi" style="--c:' + esc(c.color) + ';cursor:default"><div class="kpi__label">' + esc(c.name) + '</div><div class="kpi__v" style="font-size:20px">' + esc(fmtQ(cl, u)) + '</div><div class="kpi__s">in ' + esc(fmtQ(i, u)) + " · out " + esc(fmtQ(o, u)) + "</div></div>";
      }).join("") + "</div>";
      $("#rpBody").innerHTML = '<div class="tblwrap" style="max-height:none">' + t.html + "</div>";
    }
    $("#rpDay").addEventListener("change", function (e) { if (e.target.value) { ui.repDay = e.target.value > D.today ? D.today : e.target.value; draw(); } });
    $("#rpMov").addEventListener("change", function (e) { ui.repMoving = e.target.checked; draw(); });
    $("#rpPrint").addEventListener("click", function () { window.print(); });
    $("#rpCsv").addEventListener("click", function () {
      if (!cache || !cache.length) { toast("No figures for this day.", "err"); return; }
      var by = {}; cache.forEach(function (r) { by[r.product_id] = r; });
      var out = [["Date", "Category", "Sub-category", "Product", "Unit", "Opening", "Stock in", "Stock out", "Adjustments", "Closing", "Day status"]];
      M.subs.forEach(function (c) {
        D.products.filter(function (p) { return p.category_id === c.id && by[p.id]; }).sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (p) {
          var r = by[p.id];
          if (ui.repMoving && !(n(r.stock_in) || n(r.stock_out) || n(r.adjustments))) return;
          out.push([ui.repDay, M.root ? M.root.name : "Animal Products", c.name, p.name, p.unit, r3(r.opening), r3(r.stock_in), r3(r.stock_out), r3(r.adjustments), r3(r.closing), r.closed ? "closed" : "live"]);
        });
      });
      download("meats-r-us-daily-stock-" + ui.repDay + ".csv", csv(out));
    });
    draw();
  };

  /* ---------------- Stock-take ---------------- */
  VIEWS.stocktake = function () {
    var list = D.stocktakes;
    var stc = { open: "info", submitted: "low", approved: "ok", rejected: "out" };
    return ph("i-clip", "Stock-take", "Count a location (optionally one category), enter what is physically there and see the variance. A Production Manager or Admin approves it, which posts the adjustments.") +
      '<div class="grid2" style="grid-template-columns:330px 1fr;align-items:start"><div class="stack">' +
      (can("inventory_officer") ? '<div class="panel"><div class="panel__h">' + ic("i-plus") + 'New count sheet</div><div class="form" style="grid-template-columns:1fr">' +
        '<label class="f">Location<select class="in" id="nsL">' + locOptions(null, null, true, false) + "</select></label>" +
        '<label class="f">Category<select class="in" id="nsC"><option value="">All sub-categories</option>' + subOptions(null) + "</select></label>" +
        '<label class="f">Note<input class="in" id="nsN" maxlength="300" placeholder="optional" /></label></div><div class="formfoot"><button class="btn btn--primary" id="nsGo">Start count sheet</button></div></div>' : "") +
      '<div class="panel"><div class="panel__h">' + ic("i-clip") + "Count sheets</div>" + (list.length ? '<div class="actlist">' + list.map(function (s) {
        return '<div class="act click" style="grid-template-columns:1fr auto;cursor:pointer' + (ui.stSel === s.id ? ";background:#F1F7FF" : "") + '" data-st="' + s.id + '"><div><b>#' + s.id + " · " + esc((M.loc[s.location_id] || {}).name) + "</b><small>" + esc(s.category_id ? (M.cat[s.category_id] || {}).name : "All sub-categories") + " · " + esc(lagos(s.created_at)) + '</small></div><span class="chip chip--' + stc[s.status] + '">' + esc(s.status) + "</span></div>";
      }).join("") + "</div>" : '<div class="empty">No stock-takes yet.</div>') + "</div></div>" +
      '<div class="panel" id="stSheet"><div class="empty">Choose or start a count sheet.</div></div></div>';
  };
  AFTER.stocktake = function (root) {
    var go = $("#nsGo");
    if (go) go.addEventListener("click", function () {
      busy(go, async function () {
        try { var id = await INV.stCreate(+$("#nsL").value, $("#nsC").value ? +$("#nsC").value : null, $("#nsN").value); ui.stSel = id; toast("Count sheet #" + id + " started.", "ok"); await reload(); }
        catch (e) { toast(friendly(e), "err"); }
      });
    });
    $$("[data-st]", root).forEach(function (el) { el.addEventListener("click", function () { ui.stSel = +el.dataset.st; route(); }); });
    if (ui.stSel) drawSheet(ui.stSel);
  };
  async function drawSheet(id) {
    var s = D.stocktakes.filter(function (x) { return x.id === id; })[0], box = $("#stSheet");
    if (!s || !box) return;
    box.innerHTML = '<div class="loading">Loading count sheet…</div>';
    var lines; try { lines = await INV.stocktakeLines(id); } catch (e) { box.innerHTML = '<div class="msg msg--err">' + esc(friendly(e)) + "</div>"; return; }
    lines.sort(function (a, b) { var pa = M.prod[a.product_id], pb = M.prod[b.product_id]; return catOf(pa).sort - catOf(pb).sort || pa.name.localeCompare(pb.name); });
    var editable = s.status === "open" && can("inventory_officer");
    var counted = lines.filter(function (l) { return l.counted_qty != null; }).length;
    var withVar = lines.filter(function (l) { return l.counted_qty != null && n(l.variance) !== 0; }).length;
    box.innerHTML = '<div class="panel__h">' + ic("i-clip") + "Count sheet #" + s.id + " · " + esc((M.loc[s.location_id] || {}).name) + "<small>" + esc(s.status) + " · started by " + esc((s.created_by || "").replace(/ \(.*\)$/, "")) + "</small></div>" +
      '<p class="muted" style="margin:0 0 10px">' + counted + " of " + lines.length + " lines counted · " + withVar + " with variance" + (s.decided_by ? " · decided by " + esc(s.decided_by.replace(/ \(.*\)$/, "")) + " " + esc(lagos(s.decided_at)) : "") + (s.note ? " · " + esc(s.note) : "") + "</p>" +
      '<div class="tblwrap" style="max-height:560px"><table class="tbl"><thead><tr><th>Product</th><th class="r">System</th><th class="r" style="width:150px">Counted</th><th class="r">Variance</th><th class="r">Var %</th>' + (s.status === "approved" ? '<th class="r">Posted</th>' : "") + "</tr></thead><tbody>" +
      lines.map(function (l) {
        var p = M.prod[l.product_id], v = l.counted_qty == null ? null : n(l.variance), cls = v == null ? "" : v < 0 ? "neg" : v > 0 ? "pos" : "";
        return '<tr data-l="' + l.product_id + '"><td>' + esc(p.name) + ' <span class="muted">· ' + esc(catOf(p).name) + '</span></td><td class="r num">' + esc(fmtQ(l.system_qty, p.unit)) + "</td>" +
          '<td class="r">' + (editable ? '<input class="in num" style="text-align:right;width:130px" type="number" min="0" step="' + (p.unit === "crate" ? "1" : "0.001") + '" data-cnt="' + l.product_id + '" data-sys="' + n(l.system_qty) + '" data-u="' + p.unit + '" value="' + (l.counted_qty == null ? "" : r3(l.counted_qty)) + '" />' : (l.counted_qty == null ? '<span class="muted">not counted</span>' : esc(fmtQ(l.counted_qty, p.unit)))) + "</td>" +
          '<td class="r num ' + cls + '" data-var>' + (v == null ? "—" : esc(fmtSigned(v, p.unit))) + '</td><td class="r num ' + cls + '" data-pct>' + (l.variance_pct == null ? "—" : (n(l.variance_pct) > 0 ? "+" : "") + nf(l.variance_pct, 2) + "%") + "</td>" +
          (s.status === "approved" ? '<td class="r num">' + (l.posted_delta == null ? "—" : esc(fmtSigned(l.posted_delta, p.unit))) + "</td>" : "") + "</tr>";
      }).join("") + "</tbody></table></div>" +
      '<div class="formfoot">' +
        (editable ? '<button class="btn" id="stSave">Save counts</button><button class="btn btn--primary" id="stSubmit">Submit for approval</button>' : "") +
        (s.status === "submitted" && can("production_manager") ? '<input class="in" id="stNote" placeholder="Decision note (optional)" style="max-width:280px" /><button class="btn btn--ok" id="stOk">' + ic("i-check") + 'Approve &amp; post adjustments</button><button class="btn btn--danger" id="stNo">Reject</button>' : "") +
        (s.status === "submitted" && !can("production_manager") ? '<span class="hint">Waiting for a Production Manager or Admin to approve.</span>' : "") +
        (s.status === "approved" ? '<span class="hint">Approved: variances were posted as stock-take adjustments (see Activity Log).</span>' : "") +
      "</div>";
    $$("[data-cnt]", box).forEach(function (inp) {
      inp.addEventListener("input", function () {
        var tr = inp.closest("tr"), sys = +inp.dataset.sys, u = inp.dataset.u;
        if (inp.value === "") { $("[data-var]", tr).textContent = "—"; $("[data-pct]", tr).textContent = "—"; return; }
        var v = r3(+inp.value - sys), pct = sys === 0 ? (+inp.value === 0 ? 0 : 100) : Math.round(v / sys * 10000) / 100;
        $("[data-var]", tr).textContent = fmtSigned(v, u); $("[data-var]", tr).className = "r num " + (v < 0 ? "neg" : v > 0 ? "pos" : "");
        $("[data-pct]", tr).textContent = (pct > 0 ? "+" : "") + nf(pct, 2) + "%"; $("[data-pct]", tr).className = "r num " + (v < 0 ? "neg" : v > 0 ? "pos" : "");
      });
    });
    function counts() { return $$("[data-cnt]", box).map(function (i) { return { product_id: +i.dataset.cnt, counted: i.value === "" ? null : +i.value }; }); }
    var sv = $("#stSave", box), sb = $("#stSubmit", box), okb = $("#stOk", box), no = $("#stNo", box);
    if (sv) sv.addEventListener("click", function () { busy(sv, async function () { try { await INV.stCount(id, counts()); toast("Counts saved.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); });
    if (sb) sb.addEventListener("click", function () { busy(sb, async function () { try { await INV.stCount(id, counts()); await INV.stSubmit(id); toast("Submitted for approval.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); });
    if (okb) okb.addEventListener("click", function () { busy(okb, async function () { try { var r = await INV.stDecide(id, true, $("#stNote").value); toast("Approved: " + r.posted + " adjustment(s) posted.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); });
    if (no) no.addEventListener("click", function () { busy(no, async function () { try { await INV.stDecide(id, false, $("#stNote").value); toast("Stock-take rejected.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); });
  }

  /* ---------------- Alerts ---------------- */
  VIEWS.alerts = function () {
    var a = D.alerts || {};
    function sec(title, icon, color, items, cols, row, empty) {
      return '<div class="panel" style="border-top:4px solid ' + color + '"><div class="panel__h">' + ic(icon) + esc(title) + "<small>" + items.length + "</small></div>" +
        (items.length ? '<table class="tbl"><thead><tr>' + cols.map(function (c) { return "<th" + (c[1] ? ' class="r"' : "") + ">" + c[0] + "</th>"; }).join("") + "</tr></thead><tbody>" + items.map(row).join("") + "</tbody></table>" : '<div class="empty">' + empty + "</div>") + "</div>";
    }
    return ph("i-bell", "Alerts", "Worked out automatically from live stock: low stock, expiring and expired batches, and refused movements.",
        can("production_manager") ? '<label class="f" style="grid-auto-flow:column;align-items:center;gap:8px;color:var(--navy)">Expiry warning (days)<input class="in" id="alN" type="number" min="1" max="60" value="' + (a.expiry_days || 3) + '" style="width:80px" /></label><button class="btn" id="alSave">Save</button>' : '<span class="muted">Expiry warning: ' + (a.expiry_days || 3) + " days</span>") +
      banners(true) +
      '<div class="grid2">' +
      sec("Expired stock on hand", "i-ban", "#D32F2F", a.expired || [], [["Product"], ["Lot"], ["Expired"], ["Qty", 1]], function (x) {
        return "<tr><td><b>" + esc(x.product) + '</b></td><td class="mono">' + esc(x.lot) + '</td><td><span class="chip chip--bad">' + fmtDay(x.expiry) + " · " + x.days + 'd ago</span></td><td class="r num">' + esc(fmtQ(x.qty, x.unit)) + "</td></tr>";
      }, "No expired stock on hand.") +
      sec("Expiring within " + (a.expiry_days || 3) + " days", "i-clock", "#E07800", a.expiring || [], [["Product"], ["Lot"], ["Expiry"], ["Qty", 1]], function (x) {
        return "<tr><td><b>" + esc(x.product) + '</b></td><td class="mono">' + esc(x.lot) + '</td><td><span class="chip chip--exp">' + fmtDay(x.expiry) + " · " + (x.days === 0 ? "today" : x.days + "d") + '</span></td><td class="r num">' + esc(fmtQ(x.qty, x.unit)) + "</td></tr>";
      }, "Nothing expiring soon.") +
      sec("Low stock · reorder", "i-warn", "#7B2CBF", a.low || [], [["Product"], ["On hand", 1], ["Reorder level", 1]], function (x) {
        return "<tr><td><b>" + esc(x.product) + '</b></td><td class="r num ' + (n(x.on_hand) <= 0 ? "neg" : "") + '">' + esc(fmtQ(x.on_hand, x.unit)) + '</td><td class="r num">' + esc(fmtQ(x.reorder, x.unit)) + "</td></tr>";
      }, "No product is at or below its reorder level. (Reorder levels are set per product on the Stock screen; 0 = off.)") +
      sec("Refused movements · last 7 days", "i-ban", "#1E6FE0", a.blocked || [], [["When"], ["Who"], ["What was refused"]], function (x) {
        return "<tr><td>" + esc(lagos(x.at)) + "</td><td>" + esc((x.who || "").replace(/ \(.*\)$/, "")) + "</td><td>" + esc(x.detail) + "</td></tr>";
      }, "No refused movements.") +
      "</div>" +
      '<div class="panel" style="margin-top:16px"><div class="panel__h">' + ic("i-scale") + "Opening balances to verify<small>" + (a.opening_to_verify || []).length + "</small></div>" +
      ((a.opening_to_verify || []).length ? '<p class="muted" style="margin:0 0 8px">Odoo showed these as negative on 25 Dec 2026; they opened here at 0. ' + (can("production_manager") ? "Mark each one verified once it has been counted." : "") + "</p>" +
        '<div style="display:flex;flex-wrap:wrap;gap:8px">' + a.opening_to_verify.map(function (v) {
          var p = M.prod[v.product_id] || { unit: "kg" };
          return '<span class="chip chip--info" style="font-size:12.5px;padding:5px 10px">' + esc(v.product) + " · Odoo " + esc(fmtQ(v.odoo, p.unit)) + (can("production_manager") ? ' <button class="btn btn--sm" style="min-height:22px;padding:1px 8px" data-verify="' + v.product_id + '">verified</button>' : "") + "</span>";
        }).join("") + "</div>" : '<div class="empty">All verified.</div>') + "</div>";
  };
  AFTER.alerts = function (root) {
    var s = $("#alSave");
    if (s) s.addEventListener("click", function () { busy(s, async function () { try { await INV.setSetting("expiry_days", +$("#alN").value); toast("Expiry warning updated.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); });
    $$("[data-verify]", root).forEach(function (b) { b.addEventListener("click", function () { busy(b, async function () { try { await INV.verifyOpening(+b.dataset.verify); toast("Marked verified.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); }); });
  };


  /* ---------------- Awaiting QA (receipt gate) ---------------- */
  var RC_ST = { awaiting_qa: ["Awaiting QA", "#7B2CBF"], passed: ["Passed", "#2E7D32"], partial: ["Partly passed", "#E07800"], rejected: ["Rejected", "#D32F2F"], cancelled: ["Withdrawn", "#78909C"] };
  function rcChip(s) { var x = RC_ST[s] || [s, "#607D8B"]; return '<span class="chip" style="--c:' + x[1] + '">' + esc(x[0]) + "</span>"; }
  VIEWS.qa = function () {
    var rs = D.receipts || [], wait = rs.filter(function (r) { return r.status === "awaiting_qa"; }), done = rs.filter(function (r) { return r.status !== "awaiting_qa"; });
    var waitKg = wait.reduce(function (s, r) { var p = M.prod[r.product_id]; return s + (p && p.unit === "kg" ? n(r.qty) : 0); }, 0);
    return ph("i-shield", "Awaiting QA", "Supplier receipts on hold. Nothing here is in stock: QA passes (all or part) or rejects each receipt in the QA app, and only the passed quantity is posted to the batch and location recorded.",
        can("inventory_officer") ? '<a class="btn btn--primary" href="#record">' + ic("i-plus") + "New Stock In</a>" : "") +
      '<div class="kpis" style="grid-template-columns:repeat(4,1fr)">' +
        kpi("On hold", nf(wait.length, 0), "", wait.length ? fmtQ(waitKg, "kg") + " awaiting QA" : "nothing waiting", wait.length ? "#7B2CBF" : "#2E7D32", "i-shield", "#qa") +
        kpi("Passed", nf(done.filter(function (r) { return r.status === "passed"; }).length, 0), "", "fully passed (recent)", "#2E7D32", "i-check", "#qa") +
        kpi("Partly passed", nf(done.filter(function (r) { return r.status === "partial"; }).length, 0), "", "part rejected", "#E07800", "i-scale", "#qa") +
        kpi("Rejected", nf(done.filter(function (r) { return r.status === "rejected"; }).length, 0), "", "never entered stock", "#D32F2F", "i-ban", "#qa") +
      "</div>" +
      '<div class="panel" style="border-top:4px solid #7B2CBF;margin-bottom:16px"><div class="panel__h">' + ic("i-clock") + "On hold · awaiting QA<small>" + wait.length + "</small></div>" +
      (wait.length ? '<table class="tbl"><thead><tr><th>Receipt</th><th>Product</th><th class="r">Qty</th><th>To location</th><th>Lot · supplier</th><th>Expiry</th><th>Submitted</th>' + (can("inventory_officer") ? "<th></th>" : "") + "</tr></thead><tbody>" + wait.map(function (r) {
        var p = M.prod[r.product_id] || { unit: "kg", name: "?" };
        return '<tr><td class="mono"><b>' + esc(r.code) + "</b></td><td><b>" + esc(p.name) + "</b><div>" + catChip(catOf(p)) + '</div></td><td class="r num"><b>' + esc(fmtQ(r.qty, p.unit)) + "</b></td><td>" + esc((M.loc[r.location_id] || {}).name) + '</td><td><span class="mono">' + esc(r.lot_no) + "</span>" + (r.supplier ? '<div class="muted">' + esc(r.supplier) + "</div>" : "") + "</td><td>" + (r.expiry_date ? expChip(r.expiry_date) : '<span class="muted">—</span>') +
          "</td><td>" + esc(lagos(r.created_at)) + '<div class="muted">' + esc((r.created_by || "").replace(/ \(.*\)$/, "")) + "</div></td>" + (can("inventory_officer") ? '<td class="r"><button class="btn btn--sm btn--danger" data-wd="' + r.id + '">Withdraw</button></td>' : "") + "</tr>";
      }).join("") + "</tbody></table>" : '<div class="empty">No receipts on hold. Stock In submissions appear here until QA decides.</div>') + "</div>" +
      '<div class="panel"><div class="panel__h">' + ic("i-log") + "Decided<small>latest " + done.length + "</small></div>" +
      (done.length ? '<div class="tblwrap" style="max-height:480px"><table class="tbl"><thead><tr><th>Receipt</th><th>Product</th><th class="r">Received</th><th class="r">Passed</th><th class="r">Rejected</th><th>Status</th><th>Reason / QA note</th><th>Decided</th></tr></thead><tbody>' + done.map(function (r) {
        var p = M.prod[r.product_id] || { unit: "kg", name: "?" };
        return '<tr><td class="mono">' + esc(r.code) + "</td><td>" + esc(p.name) + '</td><td class="r num">' + esc(fmtQ(r.qty, p.unit)) + '</td><td class="r num pos">' + (r.passed_qty != null && n(r.passed_qty) ? esc(fmtQ(r.passed_qty, p.unit)) : "—") + '</td><td class="r num' + (n(r.rejected_qty) ? " neg" : "") + '">' + (n(r.rejected_qty) ? esc(fmtQ(r.rejected_qty, p.unit)) : "—") + "</td><td>" + rcChip(r.status) +
          "</td><td>" + esc(r.reason) + (r.qa_note ? '<div class="muted">' + esc(r.qa_note) + "</div>" : "") + "</td><td>" + esc(lagos(r.decided_at)) + '<div class="muted">' + esc((r.decided_by || "").replace(/ \(.*\)$/, "")) + "</div></td></tr>";
      }).join("") + "</tbody></table></div>" : '<div class="empty">No decisions yet.</div>') + "</div>";
  };
  AFTER.qa = function (root) {
    $$("[data-wd]", root).forEach(function (b) { b.addEventListener("click", function () {
      var why = prompt("Withdraw this receipt before QA? Give a reason (e.g. entered twice)."); if (!why) return;
      busy(b, async function () { try { await INV.cancelReceipt(+b.dataset.wd, why); toast("Receipt withdrawn. Nothing was added to stock.", "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } });
    }); });
  };

  /* ---------------- Incoming from Production ---------------- */
  VIEWS.incoming = function () {
    var ts = D.transfers || [], pend = ts.filter(function (t) { return t.status === "pending"; }), recd = ts.filter(function (t) { return t.status === "received"; }).slice(0, 60);
    var pendKg = pend.reduce(function (s, t) { return s + n(t.qty_sent); }, 0), rk = can("inventory_officer");
    var groups = {}; pend.slice().sort(function (a, b) { return a.id - b.id; }).forEach(function (t) { var k = t.run_id; (groups[k] = groups[k] || []).push(t); });
    return ph("i-truck", "Incoming from Production", "Outputs of completed production runs. They are added to stock only when you confirm receipt (quantity and location; give a reason if it differs). Each receipt becomes a new batch traced to its run — no QA check needed for production.",
        '<a class="btn" href="' + esc(CFG.mfgUrl || "../manufacturing/") + '">' + ic("i-swap") + "Open Manufacturing</a>") +
      '<div class="kpis" style="grid-template-columns:repeat(3,1fr)">' +
        kpi("Waiting for receipt", nf(pend.length, 0), "", pend.length ? fmtQ(pendKg, "kg") + " sent by Production" : "nothing waiting", pend.length ? "#E07800" : "#2E7D32", "i-truck", "#incoming") +
        kpi("Runs waiting", nf(Object.keys(groups).length, 0), "", "production runs", "#1E6FE0", "i-box", "#incoming") +
        kpi("Received today", nf(recd.filter(function (t) { return t.received_at && lagos(t.received_at, { hour: undefined, minute: undefined, year: "numeric" }) === lagos(new Date().toISOString(), { hour: undefined, minute: undefined, year: "numeric" }); }).reduce(function (s, t) { return s + n(t.received_qty); }, 0), 1), "kg", "confirmed today", "#2E7D32", "i-check", "#incoming") +
      "</div>" +
      (pend.length ? Object.keys(groups).map(function (k) {
        var g = groups[k], run = g[0].mfg_runs || {};
        return '<div class="panel" style="margin-bottom:14px;border-top:4px solid #E07800"><div class="panel__h">' + ic("i-box") + '<span class="mono">' + esc(run.code || "#" + k) + "</span> · " + esc(run.recipe_name || "") + "<small>run date " + esc(fmtDay(run.run_date)) + " · sent " + esc(lagos(g[0].sent_at)) + " by " + esc((g[0].sent_by || "").replace(/ \(.*\)$/, "")) + "</small></div>" +
          '<table class="tbl"><thead><tr><th>Product</th><th class="r">Sent</th>' + (rk ? "<th></th>" : "<th>Status</th>") + "</tr></thead><tbody>" + g.map(function (t) {
            var p = M.prod[t.product_id] || { unit: "kg", name: "?" };
            return "<tr><td><b>" + esc(p.name) + "</b> " + (p.production_only ? '<span class="chip chip--violet">production only</span>' : "") + '</td><td class="r num"><b>' + esc(fmtQ(t.qty_sent, p.unit)) + "</b></td><td class=\"r\">" + (rk ? '<button class="btn btn--ok btn--sm" data-recv="' + t.id + '">' + ic("i-check") + "Receive…</button>" : '<span class="chip chip--low">pending receipt</span>') + "</td></tr>";
          }).join("") + "</tbody></table></div>";
      }).join("") : '<div class="panel" style="margin-bottom:16px"><div class="empty">Nothing waiting from Production.</div></div>') +
      '<div class="panel"><div class="panel__h">' + ic("i-log") + "Recently received<small>" + recd.length + "</small></div>" +
      (recd.length ? '<div class="tblwrap" style="max-height:420px"><table class="tbl"><thead><tr><th>Received</th><th>Run</th><th>Product</th><th class="r">Sent</th><th class="r">Received</th><th>Location · lot</th><th>By</th></tr></thead><tbody>' + recd.map(function (t) {
        var p = M.prod[t.product_id] || { unit: "kg", name: "?" }, run = t.mfg_runs || {}, diff = n(t.received_qty) !== n(t.qty_sent);
        return "<tr><td>" + esc(lagos(t.received_at)) + '</td><td class="mono">' + esc(run.code || "") + "</td><td>" + esc(p.name) + '</td><td class="r num">' + esc(fmtQ(t.qty_sent, p.unit)) + '</td><td class="r num' + (diff ? " neg" : " pos") + '"><b>' + esc(fmtQ(t.received_qty, p.unit)) + "</b>" + (diff ? '<div class="muted" style="font-weight:400">' + esc(t.reason) + "</div>" : "") + "</td><td>" + esc((M.loc[t.location_id] || {}).name || "") + (t.lot_no ? ' · <span class="mono">' + esc(t.lot_no) + "</span>" : "") + (t.expiry_date ? '<div class="muted">exp ' + esc(fmtDay(t.expiry_date)) + "</div>" : "") + "</td><td>" + esc((t.received_by || "").replace(/ \(.*\)$/, "")) + "</td></tr>";
      }).join("") + "</tbody></table></div>" : '<div class="empty">No production received yet.</div>') + "</div>";
  };
  AFTER.incoming = function (root) {
    $$("[data-recv]", root).forEach(function (b) { b.addEventListener("click", function () { receiveDialog((D.transfers || []).filter(function (t) { return t.id === +b.dataset.recv; })[0]); }); });
  };
  function receiveDialog(t) {
    if (!t) return;
    var p = M.prod[t.product_id] || { unit: "kg", name: "?" }, run = t.mfg_runs || {};
    dlg("Receive from production · " + (run.code || ""), '<p class="muted" style="margin:0 0 12px"><b>' + esc(p.name) + "</b> — Production sent <b>" + esc(fmtQ(t.qty_sent, p.unit)) + "</b> (run " + esc(run.code || "") + ", " + esc(run.recipe_name || "") + "). Stock is added now, as a new batch: lot <span class=\"mono\">" + esc(run.code || "") + "-n</span>, production date " + esc(fmtDay(run.run_date)) + ".</p>" +
      '<div class="form" style="grid-template-columns:1fr 1fr 1fr"><label class="f">Quantity received <span class="hint">(kg)</span><input class="in num" id="rvQ" type="number" min="0" step="0.001" value="' + esc(r3(t.qty_sent)) + '" /></label>' +
      '<label class="f">Into location<select class="in" id="rvL">' + locOptions((D.locations[0] || {}).id, null, true, false) + "</select></label>" +
      '<label class="f">Expiry date <span class="hint">(optional)</span><input class="in" id="rvE" type="date" min="' + esc(D.today) + '" /></label>' +
      '<label class="f span3">Reason <span class="hint" id="rvH">(required only if the quantity differs from what was sent)</span><input class="in" id="rvR" maxlength="300" placeholder="e.g. re-weighed at the cold room" /></label></div>' +
      '<div class="formfoot"><button class="btn btn--ok" id="rvGo">' + ic("i-check") + 'Confirm receipt</button><button class="btn" id="rvX">Cancel</button></div>', function (b) {
        $("#rvX", b).addEventListener("click", closeDlg);
        $("#rvQ", b).addEventListener("input", function () { var d = r3($("#rvQ", b).value) !== r3(t.qty_sent); $("#rvH", b).innerHTML = d ? '<b class="neg">(required: differs from the ' + esc(fmtQ(t.qty_sent, p.unit)) + " sent)</b>" : "(required only if the quantity differs from what was sent)"; });
        $("#rvGo", b).addEventListener("click", function (e) {
          busy(e.currentTarget, async function () {
            try {
              var res = await INV.receiveTransfer({ id: t.id, qty: +$("#rvQ", b).value, location: +$("#rvL", b).value, expiry: $("#rvE", b).value || null, reason: $("#rvR", b).value });
              closeDlg(); toast("Received " + fmtQ(+$("#rvQ", b).value, p.unit) + " " + p.name + (res.lot ? " · lot " + res.lot : "") + ".", "ok"); await reload();
            } catch (er) { toast(friendly(er), "err"); }
          });
        });
      });
  }

  /* ---------------- Locations ---------------- */
  VIEWS.locations = function () {
    var edit = can("production_manager");
    return ph("i-pin", "Locations", "Cold rooms, freezers and stores. Stock is held per product, batch and location.", edit ? '<button class="btn btn--primary" id="lcAdd">' + ic("i-plus") + "Add location</button>" : "") +
      '<div class="panel"><table class="tbl"><thead><tr><th>Location</th><th class="r">Products held</th><th class="r">kg held</th><th class="r">Egg crates</th><th>Status</th>' + (edit ? "<th></th>" : "") + "</tr></thead><tbody>" +
      D.locations.map(function (l) {
        var kg = 0, cr = 0, prods = {};
        D.stock.forEach(function (s) { if (s.location_id !== l.id || !(n(s.qty) > 0)) return; var p = M.prod[s.product_id]; prods[s.product_id] = 1; if (p && p.unit === "crate") cr += n(s.qty); else kg += n(s.qty); });
        return "<tr><td><b>" + esc(l.name) + '</b></td><td class="r num">' + Object.keys(prods).length + '</td><td class="r num">' + esc(fmtQ(kg, "kg")) + '</td><td class="r num">' + esc(fmtQ(cr, "crate")) + "</td><td>" + (l.active ? '<span class="chip chip--ok">In use</span>' : '<span class="chip chip--out">Out of use</span>') + "</td>" +
          (edit ? '<td class="r"><button class="btn btn--sm" data-lc="' + l.id + '">Edit</button></td>' : "") + "</tr>";
      }).join("") + "</tbody></table></div>";
  };
  AFTER.locations = function (root) {
    function edit(l) {
      dlg(l ? "Edit location" : "Add location", '<div class="form" style="grid-template-columns:1fr 1fr"><label class="f">Name<input class="in" id="lcN" maxlength="60" value="' + esc(l ? l.name : "") + '" /></label>' +
        '<label class="f">Status<select class="in" id="lcA"><option value="1">In use</option><option value="0"' + (l && !l.active ? " selected" : "") + ">Out of use</option></select></label></div>" +
        '<div class="formfoot"><button class="btn btn--primary" id="lcGo">Save</button><button class="btn" id="lcX">Cancel</button></div>', function (b) {
        $("#lcX", b).addEventListener("click", closeDlg);
        $("#lcGo", b).addEventListener("click", function (e) { busy(e.currentTarget, async function () { try { await INV.saveLocation(l ? l.id : null, $("#lcN", b).value, $("#lcA", b).value === "1"); closeDlg(); toast("Location saved.", "ok"); await reload(); } catch (er) { toast(friendly(er), "err"); } }); });
      });
    }
    var a = $("#lcAdd"); if (a) a.addEventListener("click", function () { edit(null); });
    $$("[data-lc]", root).forEach(function (b) { b.addEventListener("click", function () { edit(M.loc[+b.dataset.lc]); }); });
  };

  /* ---------------- Users & Access ---------------- */
  VIEWS.users = function () {
    var ms = D.members || [];
    var pend = ms.filter(function (m) { return m.status === "pending"; }), act = ms.filter(function (m) { return m.status === "active"; }), rem = ms.filter(function (m) { return m.status === "removed"; });
    function roleSel(id, cur, dis) { return '<select class="in" style="width:auto" data-role="' + id + '"' + (dis ? " disabled" : "") + ">" + ["admin", "production_manager", "inventory_officer", "viewer"].map(function (r) { return '<option value="' + r + '"' + (cur === r ? " selected" : "") + ">" + ROLE_LABEL[r] + "</option>"; }).join("") + "</select>"; }
    return ph("i-users", "Users & access", "Same sign-in as QA Document Control. These roles also apply in Manufacturing. QA receipt decisions use the QA app roles (Editor/Admin). Inventory access and role are separate: new people appear here as pending until you approve them.") +
      '<div class="panel" style="margin-bottom:16px;border-top:4px solid #E07800"><div class="panel__h">' + ic("i-clock") + "Waiting for approval<small>" + pend.length + "</small></div>" +
      (pend.length ? '<table class="tbl"><thead><tr><th>Person</th><th>Requested</th><th>Role</th><th></th></tr></thead><tbody>' + pend.map(function (m) {
        return "<tr><td><b>" + esc(m.full_name || m.email) + '</b><div class="muted">' + esc(m.email) + "</div></td><td>" + esc(lagos(m.requested_at)) + "</td><td>" + roleSel(m.user_id, "inventory_officer") + '</td><td class="r"><button class="btn btn--ok btn--sm" data-approve="' + m.user_id + '">Approve</button> <button class="btn btn--danger btn--sm" data-remove="' + m.user_id + '">Decline</button></td></tr>';
      }).join("") + "</tbody></table>" : '<div class="empty">No pending requests.</div>') + "</div>" +
      '<div class="grid2" style="grid-template-columns:1.6fr 1fr;align-items:start"><div class="panel"><div class="panel__h">' + ic("i-users") + "People with access<small>" + act.length + "</small></div>" +
      '<table class="tbl"><thead><tr><th>Person</th><th>Role</th><th>Approved</th><th></th></tr></thead><tbody>' + act.map(function (m) {
        return "<tr><td><b>" + esc(m.full_name || m.email) + "</b>" + (m.is_owner ? ' <span class="chip chip--closed">Owner</span>' : "") + '<div class="muted">' + esc(m.email) + "</div></td><td>" + roleSel(m.user_id, m.role, m.is_owner) + "</td><td>" + esc(m.approved_by ? m.approved_by.replace(/ \(.*\)$/, "") : "") + '<div class="muted">' + esc(lagos(m.approved_at)) + "</div></td>" +
          '<td class="r">' + (m.is_owner ? "" : '<button class="btn btn--sm" data-save="' + m.user_id + '">Save role</button> <button class="btn btn--danger btn--sm" data-remove="' + m.user_id + '">Remove</button>') + "</td></tr>";
      }).join("") + "</tbody></table>" +
      (rem.length ? '<p class="muted" style="margin:12px 0 0">Removed / declined: ' + rem.map(function (m) { return esc(m.email) + ' <a href="javascript:void 0" data-restore="' + m.user_id + '">restore as viewer</a>'; }).join(" · ") + "</p>" : "") + "</div>" +
      '<div class="panel"><div class="panel__h">' + ic("i-plus") + "Add someone who already has an account</div>" +
      '<p class="muted" style="margin:0 0 10px">For staff who use QA Document Control (or created an account) but have not opened Inventory yet.</p><div class="form" style="grid-template-columns:1fr">' +
      '<label class="f">Email<input class="in" id="umE" type="email" placeholder="name@meatsrus.ng" /></label><label class="f">Role' + roleSel("new", "inventory_officer").replace('data-role="new"', 'id="umR"') + "</label></div>" +
      '<div class="formfoot"><button class="btn btn--primary" id="umGo">Give access</button></div>' +
      '<div class="panel__h" style="margin-top:16px">' + ic("i-check") + 'What each role can do</div><table class="tbl"><tbody>' +
      "<tr><td><b>Viewer</b></td><td>Read-only: every screen and report (Inventory and Manufacturing), no changes.</td></tr>" +
      "<tr><td><b>Inventory Officer</b></td><td>Stock In (submitted to QA), Stock Out, transfers, receive production transfers, stock-take counts, add products. Daily figures for today and yesterday.</td></tr>" +
      "<tr><td><b>Production Manager</b></td><td>All of the above + runs production and edits recipes (Manufacturing), adjustments, approve stock-take variances, reorder levels, locations, sub-categories, full history and reports.</td></tr>" +
      "<tr><td><b>Admin</b></td><td>Everything, including users and access.</td></tr></tbody></table></div></div>";
  };
  AFTER.users = function (root) {
    function act(btn, fn, msg) { busy(btn, async function () { try { await fn(); toast(msg, "ok"); await reload(); } catch (e) { toast(friendly(e), "err"); } }); }
    $$("[data-approve]", root).forEach(function (b) { b.addEventListener("click", function () { var id = b.dataset.approve; act(b, function () { return INV.setMember(id, $('[data-role="' + id + '"]', root).value); }, "Approved."); }); });
    $$("[data-save]", root).forEach(function (b) { b.addEventListener("click", function () { var id = b.dataset.save; act(b, function () { return INV.setMember(id, $('[data-role="' + id + '"]', root).value); }, "Role saved."); }); });
    $$("[data-remove]", root).forEach(function (b) { b.addEventListener("click", function () { if (!confirm("Remove Inventory access for this person? (Their QA access is not affected.)")) return; act(b, function () { return INV.removeMember(b.dataset.remove); }, "Access removed."); }); });
    $$("[data-restore]", root).forEach(function (b) { b.addEventListener("click", function () { act(null, function () { return INV.setMember(b.dataset.restore, "viewer"); }, "Restored as Viewer."); }); });
    $("#umGo").addEventListener("click", function (e) { act(e.currentTarget, function () { return INV.addMember($("#umE").value, $("#umR").value); }, "Access given."); });
  };

  /* ---------------- Activity ---------------- */
  VIEWS.activity = function () {
    var kinds = {}; D.activity.forEach(function (a) { kinds[a.kind] = 1; });
    return ph("i-log", "Activity log", "Every action: who, when and what. Permanent — entries cannot be edited or deleted.", '<button class="btn" id="acCsv">' + ic("i-dl") + "Export CSV</button>") +
      '<div class="panel"><div class="tools"><input class="in grow" id="acQ" placeholder="Search activity…" value="' + esc(ui.actQ) + '" /><select class="in" id="acK"><option value="all">All kinds</option>' +
      Object.keys(kinds).sort().map(function (k) { return '<option value="' + esc(k) + '"' + (ui.actKind === k ? " selected" : "") + ">" + esc(k.replace("_", " ")) + "</option>"; }).join("") + '</select><span class="muted" id="acCount"></span></div>' +
      '<div class="tblwrap"><table class="tbl" id="acT"><thead><tr><th style="width:130px">When (Lagos)</th><th>Who</th><th>Role</th><th>Kind</th><th>What</th></tr></thead><tbody></tbody></table></div><p class="hint" style="margin:8px 2px 0">Latest 400 entries.</p></div>';
  };
  AFTER.activity = function () {
    var kc = { stock_in: "ok", stock_out: "low", transfer: "info", adjust: "violet", blocked: "bad", stocktake: "info", rollover: "closed", access: "live", product: "info", location: "info", category: "info", setting: "info", seed: "closed", opening: "info", qa_receipt: "violet", production: "info", production_in: "ok", recipe: "live" };
    function rows() {
      var q = ui.actQ.trim().toLowerCase();
      return D.activity.filter(function (a) { return (ui.actKind === "all" || a.kind === ui.actKind) && (!q || (a.detail + " " + a.who).toLowerCase().indexOf(q) >= 0); });
    }
    function draw() {
      var r = rows(); $("#acCount").textContent = r.length + " entries";
      $("#acT tbody").innerHTML = r.length ? r.map(function (a) {
        return "<tr><td>" + esc(lagos(a.at)) + "</td><td>" + esc(a.who) + "</td><td>" + esc(ROLE_LABEL[a.role] || a.role || "—") + '</td><td><span class="chip chip--' + (kc[a.kind] || "info") + '">' + esc(a.kind.replace("_", " ")) + "</span></td><td>" + esc(a.detail) + "</td></tr>";
      }).join("") : '<tr><td colspan="5" class="empty">No entries.</td></tr>';
    }
    draw();
    $("#acQ").addEventListener("input", function (e) { ui.actQ = e.target.value; draw(); });
    $("#acK").addEventListener("change", function (e) { ui.actKind = e.target.value; draw(); });
    $("#acCsv").addEventListener("click", function () { download("meats-r-us-inventory-activity-" + D.today + ".csv", csv([["When (Lagos)", "Who", "Role", "Kind", "What"]].concat(rows().map(function (a) { return [lagos(a.at, { year: "numeric" }), a.who, a.role, a.kind, a.detail]; })))); });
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
      h = "<h2>Sign in</h2><p>Use the same account as QA Document Control. No inventory data is shown until you sign in and an Admin has approved you.</p>" + msg +
        '<form id="gf" class="stack" style="gap:12px"><label class="f">Email<input class="in" id="gE" type="email" autocomplete="username" required /></label>' +
        '<label class="f">Password<input class="in" id="gP" type="password" autocomplete="current-password" required /></label>' +
        '<button class="btn btn--primary btn--block" type="submit">Sign in</button></form>' +
        '<div class="gate__links"><a data-mode="signup">Create an account</a><a data-mode="forgot">Forgot password?</a></div>' +
        '<div class="gate__switch"><a href="' + esc(CFG.qaUrl || "../") + '">Go to QA Document Control</a></div>';
    } else if (gateMode === "signup") {
      h = "<h2>Create an account</h2><p>After you confirm your email, an Admin approves your Inventory access and role.</p>" + msg +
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
    } else if (gateMode === "pending" || gateMode === "removed" || gateMode === "unconfirmed") {
      var me = (D && D.me) || {};
      var t = gateMode === "pending" ? ["Waiting for approval", "You’re signed in as " + (me.email || "") + ". An Inventory Admin has been notified on their Users screen and will assign your role. This page updates when you reload."]
        : gateMode === "removed" ? ["No Inventory access", "Your Inventory access was removed or declined. Ask an Admin if you need it back. (QA Document Control access is separate.)"]
        : ["Confirm your email", "Open the confirmation link we emailed you, then sign in again."];
      h = "<h2>" + t[0] + "</h2><p>" + esc(t[1]) + "</p>" + msg + '<button class="btn btn--primary btn--block" id="gReload">Check again</button><button class="btn btn--block" id="gOut">Sign out</button>' +
        '<div class="gate__switch"><a href="' + esc(CFG.qaUrl || "../") + '">Go to QA Document Control</a></div>';
    }
    b.innerHTML = h;
    $$("[data-mode]", b).forEach(function (a) { a.addEventListener("click", function () { gate(a.dataset.mode); }); });
    var rl = $("#gReload"); if (rl) rl.addEventListener("click", function () { start(); });
    var go = $("#gOut"); if (go) go.addEventListener("click", async function () { await INV.signOut(); D = null; gate("signin"); });
    var f = $("#gf");
    if (f) f.addEventListener("submit", async function (e) {
      e.preventDefault();
      var btn = $("button[type=submit]", f); btn.disabled = true;
      try {
        if (gateMode === "signin") { await INV.signIn($("#gE").value.trim(), $("#gP").value); await start(); }
        else if (gateMode === "signup") { await INV.signUp($("#gE").value.trim(), $("#gP").value, $("#gN").value.trim(), here()); gate("signin", { kind: "ok", text: "Check your email to confirm your account, then sign in." }); }
        else if (gateMode === "forgot") { await INV.reset($("#gE").value.trim(), here()); gate("signin", { kind: "ok", text: "If that email has an account, a reset link is on its way." }); }
        else if (gateMode === "setpw") { await INV.setPassword($("#gP").value); history.replaceState(null, "", here() + "#overview"); await start(); toast("Password saved.", "ok"); }
      } catch (er) { gate(gateMode, { kind: "err", text: friendly(er) }); }
      finally { btn.disabled = false; }
    });
  }

  // ------------------------------------------------------------------ boot
  var loads = 0;
  async function reload(quiet) {
    try {
      D = await INV.load();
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
    $("#topSub").innerHTML = esc(M.root ? M.root.name : "Animal Products") + " · " + D.products.length + " products · <em>" + esc(fmtDay(D.today, true)) + "</em>";
    $("#footInfo").textContent = "Signed in as " + D.me.email + " · day closes at 00:00 Lagos (WAT) · figures in kg (grams under 1 kg), eggs in crates";
    $("#qaLink").href = CFG.qaUrl || "../";
    if ($("#mfgLink")) $("#mfgLink").href = CFG.mfgUrl || "../manufacturing/";
  }
  async function start() {
    var s = await INV.session();
    if (!s) { gate("signin"); return; }
    await reload();
  }
  $("#btnOut").addEventListener("click", async function () { await INV.signOut(); D = null; gate("signin"); });
  $("#btnRefresh").addEventListener("click", function (e) { busy(e.currentTarget, function () { return reload(); }); });
  INV.onAuth(function (ev) { if (ev === "PASSWORD_RECOVERY") gate("setpw"); });
  // day change / quiet refresh: re-read when the Lagos day rolls over, and every 2 minutes on glance screens
  setInterval(function () {
    if (!D || D.access !== "ok" || $("#dlg").open) return;
    var scr = (location.hash || "#overview").slice(1);
    if (INV.today() !== D.today || ["overview", "stock", "alerts", "batches", "activity"].indexOf(scr) >= 0) reload(true);
  }, 120000);
  if (/type=recovery/.test(location.hash)) { setTimeout(function () { gate("setpw"); }, 400); }
  else start();
  window.__inv = { get D() { return D; }, get loads() { return loads; }, M: function () { return M; }, reload: reload };
})();
