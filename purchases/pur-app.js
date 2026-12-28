/* Meats R Us Purchases — screens. Reads the device snapshot (PUR.S); every change is a queued operation (PUR.queue) that the
   database re-checks. Buttons are shown from the server's permission answer (pur_join → can), never decided here alone. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var CFG = window.PUR_CONFIG || {};
  var TZ = "Africa/Lagos";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ic(id) { return '<svg class="ic"><use href="#' + id + '"/></svg>'; }
  function num(v) { return Number(v || 0); }
  function naira(v, kobo) {
    var n = num(v), whole = Math.abs(n - Math.round(n)) < 0.005;
    return "₦" + n.toLocaleString("en-NG", { minimumFractionDigits: whole && !kobo ? 0 : 2, maximumFractionDigits: 2 });
  }
  function qty(v) { var n = num(v); return n.toLocaleString("en-NG", { maximumFractionDigits: 3 }); }
  function dt(t) { if (!t) return ""; return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(t)); }
  function dshort(d) { if (!d) return ""; var x = new Date(String(d).length === 10 ? d + "T12:00:00Z" : d); return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" }).format(x); }
  function today() { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()); }
  function addDays(d, n) { var x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function toast(t, kind) { var el = $("#toast"); el.className = "toast" + (kind ? " toast--" + kind : ""); el.textContent = t; clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.add("hidden"); }, kind === "err" ? 7000 : 3800); }
  function S() { return PUR.S; }
  function can(a) { var s = S(); return !!(s && s.me && s.me.can && s.me.can[a]); }
  function roles() { var s = S(); return (s && s.me && s.me.roles) || []; }
  function meId() { return S() && S().me && S().me.user_id; }
  function vendorById(id) { return (S().vendors || []).find(function (v) { return v.id === id; }) || null; }
  function linesOf(id) { return (S().lines || []).filter(function (l) { return l.po_id === id; }).sort(function (a, b) { return a.line_no - b.line_no; }); }
  function lstatOf(id) { return (S().lstat || []).filter(function (l) { return l.po_id === id; }); }
  function aggOf(o) { var a = PUR.lineAgg(linesOf(o.id), lstatOf(o.id)); a.pendingReceive = !!o._pendingReceive; return a; }
  function stage(o) { return PUR.stageOf(o, aggOf(o)); }
  var STAGE_LABEL = {}; PUR.STAGES.forEach(function (s) { STAGE_LABEL[s[0]] = s[1]; });
  var STATUS_LABEL = { draft: "Draft", submitted: "Awaiting approval", approved: "Approved", rejected: "Rejected", sent: "Sent", receiving: "Receiving", received: "Received", billed: "Billed", paid: "Paid", cancelled: "Cancelled" };
  function stChip(o) { var s = stage(o); var lab = o.status === "cancelled" ? "Cancelled" : o.status === "paid" ? "Paid" : o.status === "billed" ? "Billed" : STAGE_LABEL[s]; return '<span class="chip chip--solid st-' + s + '">' + esc(lab) + "</span>" + (o._pending ? ' <span class="chip chip--low" title="Waiting to sync">⟳ sync</span>' : ""); }
  function officeTag(off) { return off ? '<span class="office' + (off === "Accountant" ? " acc" : "") + '">' + esc(off) + "</span>" : ""; }
  function approver(o) { return o.decided_by ? '<span class="who-ap">' + esc(o.decided_by) + " " + officeTag(o.decided_office) + "</span>" : '<span class="muted">—</span>'; }
  function lbl(o) { return o.po_number || o.number || "New list (syncing)"; }
  function isOwn(o) { return o.created_uid === meId() || o.submitted_uid === meId(); }
  function late(o) { var a = aggOf(o); return ["approved", "sent", "receiving"].indexOf(o.status) >= 0 && o.needed_by && o.needed_by < today() && a.shortLines > 0; }
  function unack(o) { return ["sent", "receiving"].indexOf(o.status) >= 0 && !o.acknowledged_at && o.sent_at && Date.now() - new Date(o.sent_at) > 48 * 3600e3; }
  function priceDiff(o) { return linesOf(o.id).some(function (l) { return l.invoice_price != null && num(l.invoice_price) !== num(l.unit_price); }) || (S().receipts || []).some(function (r) { var l = (S().lines || []).find(function (x) { return x.id === r.line_id; }); return r.po_id === o.id && r.delivered_price != null && l && num(r.delivered_price) !== num(l.unit_price); }); }
  function lastPrice(vendorId, productId, exceptPo) {
    var p = (S().prices || []).find(function (x) { return x.vendor_id === vendorId && x.product_id === Number(productId) && (!exceptPo || x.po_number !== exceptPo); });
    if (p) return { price: num(p.last_price), po: p.po_number, vendor: true };
    var any = (S().prices || []).filter(function (x) { return x.product_id === Number(productId) && (!exceptPo || x.po_number !== exceptPo); }).sort(function (a, b) { return String(b.price_at).localeCompare(String(a.price_at)); })[0];
    return any ? { price: num(any.last_price), po: any.po_number, vendor: false } : null;
  }

  // ---------------- dialog ----------------
  function dlg(title, html, onOpen) { $("#dlgTitle").textContent = title; $("#dlgBody").innerHTML = html; var d = $("#dlg"); if (!d.open) d.showModal(); if (onOpen) onOpen($("#dlgBody")); }
  function closeDlg() { var d = $("#dlg"); if (d.open) d.close(); }
  $("#dlgX").addEventListener("click", closeDlg);

  async function run(kind, args, label, okMsg) {
    var r = await PUR.queue(kind, args, label);
    if (r.queued) { toast((okMsg ? okMsg + " — " : "") + "saved on this device; it syncs when you're back online.", "ok"); render(); return true; }
    if (r.result && r.result.ok === false) { toast(r.result.error, "err"); render(); return false; }
    if (okMsg) toast(okMsg, "ok"); render(); return true;
  }

  // ---------------- header / tabs ----------------
  var TABS = [["board", "Purchase board", "i-cart"], ["new", "New purchase list", "i-plus", "draft"], ["vendors", "Vendors", "i-store"], ["alerts", "Alerts", "i-bell"], ["reports", "Reports", "i-chart", "reports"], ["roles", "Roles & access", "i-key"]];
  function route() { var h = location.hash.replace(/^#/, ""); var p = h.split("?"); var q = {}; (p[1] || "").split("&").forEach(function (kv) { if (kv) { var x = kv.split("="); q[x[0]] = decodeURIComponent(x[1] || ""); } }); return { v: p[0] || "board", q: q }; }
  function header() {
    var s = S(), me = s.me;
    $("#whoName").textContent = me.name || me.email;
    var SHORT = { admin: "Admin", ceo: "CEO", accountant: "Accountant", buyer: "Buyer", production_manager: "Prod. Mgr", store: "Store", qa: "QA", viewer: "Viewer" };
    var rs = (me.roles || []).filter(function (r) { return SHORT[r]; });
    if (rs.length > 1) rs = rs.filter(function (r) { return r !== "viewer"; });
    if (rs.indexOf("admin") >= 0) rs = rs.filter(function (r) { return r !== "store"; });
    $("#whoRole").innerHTML = rs.slice(0, 4).map(function (r) { return '<span class="rolechip" title="' + esc(PUR.ROLE_LABEL[r]) + '">' + esc(SHORT[r]) + "</span>"; }).join("");
    var unread = (s.alerts || []).filter(function (a) { return !a.read_at; }).length;
    var bn = $("#bellN"); bn.textContent = unread > 99 ? "99+" : unread; bn.classList.toggle("hidden", !unread);
    var r = route().v, awaiting = (s.orders || []).filter(function (o) { return o.status === "submitted"; }).length;
    $("#tabs").innerHTML = TABS.filter(function (t) { return !t[3] || can(t[3]); }).map(function (t) {
      var badge = t[0] === "board" && awaiting ? ' <span class="badge" title="Awaiting approval">' + awaiting + "</span>" : t[0] === "alerts" && unread ? ' <span class="badge">' + unread + "</span>" : "";
      return '<a href="#' + t[0] + '" class="' + (r === t[0] || (t[0] === "board" && r === "po") || (t[0] === "new" && r === "edit") || (t[0] === "vendors" && r === "vendor") ? "on" : "") + '">' + ic(t[2]) + esc(t[1]) + badge + "</a>";
    }).join("");
    pill();
    $("#footInfo").textContent = PUR.state.lastSync ? "Last synced " + dt(PUR.state.lastSync) + " WAT" : "";
  }
  function pill() {
    var p = $("#syncPill"), n = PUR.outbox.length, st = PUR.state;
    p.className = "pill" + (!st.online ? " pill--off" : st.error ? " pill--bad" : st.syncing ? " pill--busy" : "");
    $("span", p).textContent = !st.online ? "Offline" + (n ? " · " + n + " waiting to sync" : "") : st.syncing ? "Syncing…" : st.error ? "Sync problem" : n ? n + " waiting to sync" : "Online · synced";
    p.title = st.error || "Sync now";
  }
  $("#syncPill").addEventListener("click", function () { PUR.sync({ again: true }).then(render); });

  // ---------------- bell ----------------
  function alertRow(a) {
    var o = (S().orders || []).find(function (x) { return x.id === a.po_id; });
    return '<div class="al al--' + esc(a.kind) + (a.read_at ? "" : " unread") + '" data-al="' + esc(a.id) + '" data-po="' + esc(a.po_id || "") + '"><i></i><div><b>' + esc(a.title) + "</b><span>" + esc(a.body) + "</span><time>" + dt(a.created_at) + " WAT" + (o ? " · " + esc(STAGE_LABEL[stage(o)]) : "") + "</time></div></div>";
  }
  function bellPop() {
    var al = (S().alerts || []).slice(0, 30), pop = $("#bellPop");
    pop.innerHTML = "<header>" + ic("i-bell") + "Alerts" + '<button class="btn btn--sm" id="bpAll">Mark all read</button><a class="btn btn--sm" href="#alerts" id="bpOpen">Open</a></header>' +
      (al.length ? al.map(alertRow).join("") : '<div class="empty">No alerts yet.</div>');
    $$("[data-al]", pop).forEach(function (el) { el.addEventListener("click", function () { openAlert(el.dataset.al, el.dataset.po); pop.classList.add("hidden"); }); });
    $("#bpAll", pop).addEventListener("click", function (e) { e.stopPropagation(); run("mark_read", { all: true }, "Mark all alerts read"); pop.classList.add("hidden"); });
    $("#bpOpen", pop).addEventListener("click", function () { pop.classList.add("hidden"); });
  }
  function openAlert(id, po) {
    var a = (S().alerts || []).find(function (x) { return x.id === id; });
    if (a && !a.read_at) PUR.queue("mark_read", { ids: [id] }, "Read alert");
    if (po) location.hash = "#po?id=" + po; else render();
  }
  $("#bell").addEventListener("click", function (e) { e.stopPropagation(); var p = $("#bellPop"); if (p.classList.contains("hidden")) { bellPop(); p.classList.remove("hidden"); } else p.classList.add("hidden"); });
  document.addEventListener("click", function (e) { var p = $("#bellPop"); if (!p.contains(e.target)) p.classList.add("hidden"); });

  // ---------------- page head ----------------
  function ph(icon, title, sub, act) { return '<div class="ph"><div class="ph__ic">' + ic(icon) + "</div><div><h1>" + esc(title) + "</h1><p>" + sub + '</p></div><div class="ph__act">' + (act || "") + "</div></div>"; }
  function offNote() {
    var n = PUR.outbox.length, h = "";
    if (!PUR.state.online) h += '<div class="offnote">' + ic("i-warn") + "<span><b>Offline.</b> You are working from this device's copy (last synced " + esc(dt(PUR.state.lastSync) || "—") + " WAT). Drafts, approvals and other changes are kept here and sync by themselves when the internet is back" + (n ? " — " + n + " waiting." : ".") + "</span></div>";
    var is = PUR.issues.slice(0, 5);
    if (is.length) h += '<div class="banners issues">' + is.map(function (i) { return '<div class="banner banner--bad">' + ic("i-ban") + "<span><b>Not accepted by the server:</b> " + esc(i.label) + " — " + esc(i.error) + '</span><a data-clear="' + esc(i.op_id) + '">Dismiss</a></div>'; }).join("") + "</div>";
    return h;
  }
  function wireOff(root) { $$("[data-clear]", root).forEach(function (a) { a.addEventListener("click", function () { PUR.clearIssue(a.dataset.clear).then(render); }); }); }

  // ================= BOARD =================
  var boardTab = "open", boardQ = "", boardVendor = "";
  function viewBoard() {
    var s = S(), os = s.orders || [];
    var by = {}; PUR.STAGES.forEach(function (x) { by[x[0]] = []; });
    os.forEach(function (o) { by[stage(o)].push(o); });
    var month = today().slice(0, 7);
    var spendMonth = os.filter(function (o) { return o.decision === "approved" && o.status !== "cancelled" && o.decided_at && dtMonth(o.decided_at) === month; }).reduce(function (t, o) { return t + aggOf(o).total; }, 0);
    var awaitingVal = by.awaiting_approval.reduce(function (t, o) { return t + aggOf(o).total; }, 0);
    var mine = by.awaiting_approval.filter(function (o) { return can("approve") && !isOwn(o); }).length;
    var unackN = os.filter(unack).length, lateN = os.filter(late).length;
    var toBill = os.filter(function (o) { return (o.status === "receiving" || o.status === "received") && aggOf(o).awaiting === 0 && aggOf(o).passed > 0; }).length;
    var kpi = function (c, label, v, sub, tab, icn) { return '<button class="kpi ' + c + '" data-tab="' + tab + '"><div class="kpi__top"><span class="kpi__label">' + label + '</span><span class="kpi__ic">' + ic(icn) + '</span></div><div class="kpi__v">' + v + '</div><div class="kpi__s">' + sub + "</div></button>"; };
    var h = ph("i-cart", "Purchase board", "Every purchase list from draft to paid. The CEO is alerted on every submitted list; the CEO or the Accountant approves — never the person who raised it.",
      (can("draft") ? '<a class="btn btn--primary" href="#new">' + ic("i-plus") + "New purchase list</a>" : "")) + offNote();
    var ban = "";
    if (mine) ban += '<div class="banner banner--violet">' + ic("i-bell") + "<span><b>" + mine + " purchase list" + (mine > 1 ? "s" : "") + " waiting for your approval</b> (" + naira(awaitingVal) + " in total awaiting).</span><a data-tab=\"awaiting_approval\">Review</a></div>";
    if (lateN) ban += '<div class="banner banner--bad">' + ic("i-clock") + "<span><b>" + lateN + " late deliver" + (lateN > 1 ? "ies" : "y") + "</b> — past the needed-by date and not fully QA-passed.</span><a href=\"#alerts\">See list</a></div>";
    if (unackN) ban += '<div class="banner banner--warn">' + ic("i-send") + "<span><b>" + unackN + " PO" + (unackN > 1 ? "s" : "") + " not acknowledged</b> by the vendor 48 h after sending.</span><a href=\"#alerts\">See list</a></div>";
    if (ban) h += '<div class="banners">' + ban + "</div>";
    h += '<div class="kpis kpis--5">' +
      kpi("k-pink", "Awaiting approval", by.awaiting_approval.length, naira(awaitingVal), "awaiting_approval", "i-clock") +
      kpi("k-green", "Approved, not sent", by.approved.length, "send the PO to the vendor", "approved", "i-check") +
      kpi("k-blue", "Sent to vendors", by.sent.length, unackN + " not acknowledged", "sent", "i-send") +
      kpi("k-amber", "Awaiting QA", by.awaiting_qa.length, "nothing in stock until QA passes", "awaiting_qa", "i-shield") +
      kpi("k-teal", "Received · to bill", toBill, by.received.length + " received", "received", "i-in") +
      kpi("k-violet", "Approved this month", naira(spendMonth), new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: TZ }).format(new Date()), "billed_paid", "i-money") + "</div>";
    var tabs = [["open", "All open", "all"], ["every", "All", "all"]].concat(PUR.STAGES.map(function (x) { return [x[0], x[1], x[0]]; }));
    var openList = os.filter(function (o) { return ["rejected", "billed_paid"].indexOf(stage(o)) < 0 || o.status === "billed"; });
    h += '<div class="stabs">' + tabs.map(function (t) {
      var n = t[0] === "open" ? openList.length : t[0] === "every" ? os.length : by[t[0]].length;
      return '<button class="st-' + t[2] + (boardTab === t[0] ? " on" : "") + '" data-tab="' + t[0] + '"><i></i>' + esc(t[1]) + "<span>" + n + "</span></button>";
    }).join("") + "</div>";
    var list = boardTab === "open" ? openList : boardTab === "every" ? os.slice() : by[boardTab];
    var q = boardQ.toLowerCase();
    list = list.filter(function (o) {
      var v = vendorById(o.vendor_id);
      if (boardVendor && o.vendor_id !== boardVendor) return false;
      if (!q) return true;
      return [o.number, o.po_number, v && v.name, o.created_by, o.decided_by, o.notes].concat(linesOf(o.id).map(function (l) { return l.product_name; })).join(" ").toLowerCase().indexOf(q) >= 0;
    });
    h += '<div class="panel"><div class="tools"><input class="in grow" id="bq" placeholder="Search list / PO number, vendor, product, person…" value="' + esc(boardQ) + '" />' +
      '<select class="in" id="bv"><option value="">All vendors</option>' + (s.vendors || []).map(function (v) { return '<option value="' + v.id + '"' + (boardVendor === v.id ? " selected" : "") + ">" + esc(v.name) + "</option>"; }).join("") + "</select>" +
      '<span class="muted">' + list.length + " shown</span></div>";
    if (!list.length) h += '<div class="empty">' + (os.length ? "Nothing here." : "No purchase lists yet." + (can("draft") ? ' <a href="#new">Prepare the first one</a>.' : "")) + "</div>";
    else {
      h += '<div class="tblwrap"><table class="tbl"><thead><tr><th>List / PO</th><th>Vendor</th><th class="r">Lines</th><th class="r">Total</th><th>Needed by</th><th>Raised by</th><th>Status</th><th>Approved / rejected by</th><th>Flags</th><th>Updated</th></tr></thead><tbody>' +
        list.map(function (o) {
          var v = vendorById(o.vendor_id), a = aggOf(o), fl = "";
          if (late(o)) fl += '<span class="flag">Late</span>'; if (unack(o)) fl += '<span class="flag flag--warn">Not acknowledged</span>';
          if (["receiving", "received", "billed", "paid"].indexOf(o.status) >= 0 && a.shortLines && a.awaiting === 0) fl += '<span class="flag flag--warn">Short</span>';
          if (priceDiff(o)) fl += '<span class="flag flag--info">Price diff</span>';
          if (o.status === "submitted" && can("approve") && isOwn(o)) fl += '<span class="flag flag--info">Your list</span>';
          return '<tr class="click" data-po="' + o.id + '"><td><b class="mono">' + esc(o.po_number || o.number || "—") + "</b>" + (o.po_number ? '<div class="muted mono" style="font-size:11px">' + esc(o.number) + "</div>" : "") + "</td><td>" + esc(v ? v.name : "—") + (v && v.own_farm ? ' <span class="chip chip--live">own farm</span>' : "") +
            '</td><td class="r num">' + linesOf(o.id).length + '</td><td class="r num"><b>' + naira(a.total) + "</b></td><td>" + esc(dshort(o.needed_by)) + "</td><td>" + esc(o.created_by || "") + "</td><td>" + stChip(o) + "</td><td>" + approver(o) +
            (o.decided_at ? '<div class="muted" style="font-size:11.5px">' + dt(o.decided_at) + "</div>" : "") + "</td><td>" + fl + '</td><td class="muted" style="font-size:12px">' + dt(o.updated_at || o.created_at) + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }
    h += "</div>";
    $("#main").innerHTML = h; wireOff($("#main"));
    $$("[data-tab]").forEach(function (b) { b.addEventListener("click", function () { boardTab = b.dataset.tab; viewBoard(); }); });
    $$("[data-po]").forEach(function (tr) { tr.addEventListener("click", function () { location.hash = "#po?id=" + tr.dataset.po; }); });
    var bq = $("#bq"); bq.addEventListener("input", function () { boardQ = bq.value; var pos = bq.selectionStart; viewBoard(); var n = $("#bq"); n.focus(); n.setSelectionRange(pos, pos); });
    $("#bv").addEventListener("change", function () { boardVendor = $("#bv").value; viewBoard(); });
  }
  function dtMonth(t) { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).format(new Date(t)); }

  // ================= NEW / EDIT =================
  var form = null;
  function viewEdit(id) {
    var s = S();
    if (!can("draft")) { $("#main").innerHTML = ph("i-cart", "Purchase list", "You don't have a role that prepares purchase lists (Buyer, Production Manager or Admin).") ; return; }
    var o = id ? (s.orders || []).find(function (x) { return x.id === id; }) : null;
    if (id && !o) { $("#main").innerHTML = '<div class="empty">List not found on this device.</div>'; return; }
    if (o && o.status !== "draft") { location.hash = "#po?id=" + o.id; return; }
    if (!form || form.id !== (o ? o.id : form.id) || (!id && form.saved)) {
      form = o ? { id: o.id, vendor_id: o.vendor_id || "", needed_by: o.needed_by || "", notes: o.notes || "", suggested: !!o.suggested, lines: linesOf(o.id).map(function (l) { return { id: l.id, product_id: l.product_id, qty: num(l.qty), unit_price: num(l.unit_price), note: l.note || "", suggested: !!l.suggested }; }) }
        : { id: PUR.uuid(), vendor_id: "", needed_by: addDays(today(), 3), notes: "", suggested: false, lines: [{ id: PUR.uuid(), product_id: "", qty: "", unit_price: "" }], isNew: true };
    }
    var prods = (s.catalog && s.catalog.products || []).filter(function (p) { return p.active && !p.production_only; });
    var vendors = (s.vendors || []).filter(function (v) { return v.active || v.id === form.vendor_id; });
    var h = ph("i-cart", o ? "Edit draft " + (o.number || "") : "New purchase list", "Prepare the list, save it as a draft, then submit it. The CEO is alerted; the CEO or Accountant approves it. Nothing is sent automatically.",
      '<a class="btn" href="' + (o ? "#po?id=" + o.id : "#board") + '">Cancel</a>') + offNote();
    h += '<div class="panel"><div class="form"><label class="f">Vendor<select class="in" id="fV"><option value="">Choose vendor…</option>' + vendors.map(function (v) { return '<option value="' + v.id + '"' + (form.vendor_id === v.id ? " selected" : "") + ">" + esc(v.name) + (v.own_farm ? " (own farm)" : "") + "</option>"; }).join("") + "</select></label>" +
      '<label class="f">Needed by<input class="in" type="date" id="fN" min="' + today() + '" value="' + esc(form.needed_by) + '" /></label>' +
      '<label class="f">Deliver to<input class="in" value="Meats \'R\' Us Main warehouse: Receipts" disabled /></label>' +
      '<label class="f span3">Notes<textarea class="in" id="fNotes" placeholder="e.g. Delivery before 10 am, chilled truck">' + esc(form.notes) + "</textarea></label></div></div>";
    h += '<div class="panel" style="margin-top:16px"><div class="panel__h">' + ic("i-box") + "Lines<small>Products come from Inventory. Expected unit price starts at the last price paid.</small></div>" +
      '<datalist id="prodList">' + prods.map(function (p) { return '<option value="' + esc(p.name) + '">' + esc(p.category || "") + " · " + esc(p.unit) + "</option>"; }).join("") + "</datalist>" +
      '<table class="tbl lines"><thead><tr><th>#</th><th class="prodcell">Product</th><th class="r">Qty</th><th>Unit</th><th class="r">Expected unit price (₦)</th><th class="r">Line total</th><th>On hand</th><th></th></tr></thead><tbody>' +
      form.lines.map(function (l, i) {
        var p = PUR.productById(l.product_id), lp = p && form.vendor_id ? lastPrice(form.vendor_id, p.id) : (p ? lastPrice(null, p.id) : null);
        return '<tr data-i="' + i + '"><td class="muted">' + (i + 1) + '</td><td class="prodcell"><input class="in" list="prodList" data-f="product" value="' + esc(p ? p.name : "") + '" placeholder="Type a product…" />' +
          (l.suggested ? '<div class="smallnote">' + ic("i-bulb") + " suggested from low stock</div>" : "") + "</td>" +
          '<td class="r"><input class="in num" style="width:110px;text-align:right" type="number" min="0" step="0.001" data-f="qty" value="' + esc(l.qty) + '" /></td><td>' + esc(p ? p.unit : "") +
          '</td><td class="r"><input class="in num" style="width:150px;text-align:right" type="number" min="0" step="0.01" data-f="unit_price" value="' + esc(l.unit_price) + '" />' +
          (lp ? '<div class="smallnote">last ' + naira(lp.price) + (lp.vendor ? "" : " (other vendor)") + "</div>" : "") + '</td><td class="r num"><b>' + naira(num(l.qty) * num(l.unit_price)) + "</b></td><td class=\"muted\">" + (p ? qty(p.on_hand) + " " + esc(p.unit) + (num(p.reorder) > 0 ? " / reorder " + qty(p.reorder) : "") : "") +
          '</td><td><button class="btn btn--sm btn--danger" data-del="' + i + '" title="Remove line">' + ic("i-x") + "</button></td></tr>";
      }).join("") + "</tbody></table>" +
      '<div class="linefoot"><button class="btn" id="fAdd">' + ic("i-plus") + "Add line</button><button class=\"btn\" id=\"fSug\">" + ic("i-bulb") + "Suggest from low stock</button><span class=\"muted\" id=\"sugNote\"></span><span class=\"tot\" id=\"fTot\">Total " + naira(form.lines.reduce(function (t, l) { return t + num(l.qty) * num(l.unit_price); }, 0)) + "</span></div>" +
      '<div class="formfoot"><button class="btn" id="fSave">' + ic("i-check") + "Save draft</button><button class=\"btn btn--primary\" id=\"fSubmit\">" + ic("i-send") + "Submit for approval</button>" +
      '<span class="muted">Submitting alerts the CEO (always), the Accountant and Admin.</span></div></div>';
    $("#main").innerHTML = h; wireOff($("#main"));
    var m = $("#main");
    $("#fV").addEventListener("change", function () { form.vendor_id = $("#fV").value; form.lines.forEach(function (l) { if (l.product_id && !l.unit_price) { var lp = lastPrice(form.vendor_id, l.product_id); if (lp) l.unit_price = lp.price; } }); viewEdit(id); });
    $("#fN").addEventListener("change", function () { form.needed_by = $("#fN").value; });
    $("#fNotes").addEventListener("input", function () { form.notes = $("#fNotes").value; });
    $$("tr[data-i]", m).forEach(function (tr) {
      var l = form.lines[Number(tr.dataset.i)];
      $("[data-f=product]", tr).addEventListener("change", function (e) {
        var p = prods.find(function (x) { return x.name.toLowerCase() === e.target.value.trim().toLowerCase(); });
        if (!p) { toast("Pick a product from the Inventory list.", "err"); return; }
        l.product_id = p.id; if (!l.unit_price) { var lp = lastPrice(form.vendor_id, p.id); if (lp) l.unit_price = lp.price; } viewEdit(id);
      });
      ["qty", "unit_price"].forEach(function (f) { $("[data-f=" + f + "]", tr).addEventListener("change", function (e) { l[f] = e.target.value === "" ? "" : Number(e.target.value); viewEdit(id); }); });
    });
    $$("[data-del]", m).forEach(function (b) { b.addEventListener("click", function () { form.lines.splice(Number(b.dataset.del), 1); if (!form.lines.length) form.lines.push({ id: PUR.uuid(), product_id: "", qty: "", unit_price: "" }); viewEdit(id); }); });
    $("#fAdd").addEventListener("click", function () { form.lines.push({ id: PUR.uuid(), product_id: "", qty: "", unit_price: "" }); viewEdit(id); });
    $("#fSug").addEventListener("click", async function () {
      var list = null;
      try { if (PUR.state.online) list = await PUR.rpc("pur_low_stock", { p_vendor: form.vendor_id || null }); } catch (e) { list = null; }
      if (!list) list = localLowStock();
      var added = 0;
      list.forEach(function (x) {
        if (form.lines.some(function (l) { return Number(l.product_id) === x.product_id; })) return;
        form.lines = form.lines.filter(function (l) { return l.product_id; });
        var lp = lastPrice(form.vendor_id, x.product_id);
        form.lines.push({ id: PUR.uuid(), product_id: x.product_id, qty: num(x.qty), unit_price: x.unit_price != null ? num(x.unit_price) : (lp ? lp.price : ""), suggested: true }); added++;
      });
      if (added) form.suggested = true;
      viewEdit(id);
      $("#sugNote").textContent = added ? added + " line(s) added from products below their reorder level (2 × reorder − on hand − already on order). Review before submitting." :
        (list.length ? "Low-stock products are already on this list." : "No product is below its Inventory reorder level right now (reorder levels are set in Inventory → Stock).");
    });
    function collect() {
      var lines = form.lines.filter(function (l) { return l.product_id; }).map(function (l) { return { id: l.id, product_id: Number(l.product_id), qty: num(l.qty), unit_price: num(l.unit_price), note: l.note || "", suggested: !!l.suggested }; });
      return { id: form.id, vendor_id: form.vendor_id || null, needed_by: form.needed_by || null, notes: form.notes, suggested: form.suggested, lines: lines, client_ts: new Date().toISOString() };
    }
    async function save(submit) {
      var a = collect();
      if (!a.lines.length) { toast("Add at least one product line.", "err"); return; }
      if (a.lines.some(function (l) { return !(l.qty > 0); })) { toast("Every line needs a quantity above 0.", "err"); return; }
      if (submit) {
        if (!a.vendor_id) { toast("Choose a vendor before submitting.", "err"); return; }
        if (!a.needed_by) { toast("Set the needed-by date.", "err"); return; }
        if (a.lines.some(function (l) { return !(l.unit_price > 0); })) { toast("Every line needs an expected unit price before submitting.", "err"); return; }
      }
      var ok = await run("save_draft", a, "Save draft" + (a.vendor_id ? " for " + (vendorById(a.vendor_id) || {}).name : ""), submit ? null : "Draft saved");
      if (!ok) return;
      if (submit) { ok = await run("submit", { id: form.id }, "Submit list for approval", "Submitted — the CEO and Accountant have been alerted"); }
      form.saved = true; location.hash = "#po?id=" + a.id;
    }
    $("#fSave").addEventListener("click", function () { save(false); });
    $("#fSubmit").addEventListener("click", function () { save(true); });
  }
  function localLowStock() {
    var s = S(), onOrder = {};
    (s.orders || []).forEach(function (o) { if (["draft", "submitted", "approved", "sent", "receiving"].indexOf(o.status) >= 0) linesOf(o.id).forEach(function (l) { var st = lstatOf(o.id).find(function (x) { return x.line_id === l.id; }) || {}; onOrder[l.product_id] = (onOrder[l.product_id] || 0) + num(l.qty) - num(st.passed); }); });
    return (s.catalog.products || []).filter(function (p) { return p.active && !p.production_only && num(p.reorder) > 0 && num(p.on_hand) < num(p.reorder); }).map(function (p) {
      var q = 2 * num(p.reorder) - num(p.on_hand) - Math.max(onOrder[p.id] || 0, 0); q = p.unit === "kg" ? Math.ceil(q * 2) / 2 : Math.ceil(q);
      return { product_id: p.id, name: p.name, unit: p.unit, qty: q, unit_price: null };
    }).filter(function (x) { return x.qty > 0; });
  }

  // ================= DETAIL =================
  function steps(o) {
    var order = ["draft", "submitted", "approved", "sent", "awaiting_qa", "received", "billed", "paid"], names = ["Draft", "Awaiting approval", "Approved", "Sent", "Awaiting QA", "Received", "Billed", "Paid"];
    var st = stage(o), cur = { draft: 0, awaiting_approval: 1, approved: 2, sent: 3, awaiting_qa: 4, received: 5 }[st];
    if (o.status === "billed") cur = 6; if (o.status === "paid") cur = 7;
    var bad = o.status === "rejected" || o.status === "cancelled";
    if (bad) cur = o.status === "rejected" ? 1 : (o.po_number ? 2 : 1);
    return '<div class="stepper">' + names.map(function (n, i) {
      var c = i < cur ? "done" : i === cur ? (bad ? "bad" : (o.status === "paid" ? "done" : "cur")) : "";
      return '<div class="' + c + '">' + (i === cur && bad ? (o.status === "rejected" ? "Rejected" : "Cancelled") : n) + "</div>";
    }).join("") + "</div>";
  }
  function viewPO(id) {
    var s = S(), o = (s.orders || []).find(function (x) { return x.id === id; });
    if (!o) { $("#main").innerHTML = ph("i-cart", "Purchase list", "Not found on this device.") + '<a class="btn" href="#board">Back to board</a>'; return; }
    var v = vendorById(o.vendor_id) || {}, ls = linesOf(o.id), st = lstatOf(o.id), a = aggOf(o), recs = (s.receipts || []).filter(function (r) { return r.po_id === o.id; });
    var bill = (s.bills || []).find(function (b) { return b.po_id === o.id; }), appr = (s.approvals || []).filter(function (x) { return x.po_id === o.id; });
    var logs = (s.log || []).filter(function (l) { return l.po_id === o.id; }).sort(function (x, y) { return x.id - y.id; });
    var act = "";
    var own = isOwn(o), mineDraft = o.created_uid === meId() || roles().indexOf("admin") >= 0;
    if (o.status === "draft" && can("draft") && mineDraft) act += '<a class="btn" href="#edit?id=' + o.id + '">' + ic("i-edit") + 'Edit</a><button class="btn btn--primary" data-act="submit">' + ic("i-send") + "Submit for approval</button>";
    if (o.status === "rejected" && can("draft") && mineDraft) act += '<button class="btn" data-act="reopen">' + ic("i-edit") + "Reopen as draft</button>";
    if (o.status === "approved" && can("send")) act += '<button class="btn btn--primary" data-act="send">' + ic("i-send") + "Mark sent to vendor</button>";
    if (o.po_number || o.status !== "draft") act += '<button class="btn" data-act="print">' + ic("i-print") + (o.po_number ? "Print / PDF (A4)" : "Print list") + "</button>";
    if (o.po_number && o.status !== "cancelled") act += '<button class="btn" data-act="wa">' + ic("i-chat") + "WhatsApp text</button>";
    if (o.sent_at && !o.acknowledged_at && can("acknowledge") && o.status !== "cancelled") act += '<button class="btn" data-act="ack">' + ic("i-check") + "Vendor acknowledged</button>";
    if (["approved", "sent", "receiving"].indexOf(o.status) >= 0 && can("receive") && a.received - a.rejected < a.ordered) act += '<button class="btn btn--primary" data-act="receive">' + ic("i-in") + "Receive goods</button>";
    if (o.status === "receiving" && can("close") && a.awaiting === 0) act += '<button class="btn" data-act="close">' + ic("i-check") + "Close receiving</button>";
    if (["receiving", "received"].indexOf(o.status) >= 0 && can("bill") && !bill && a.awaiting === 0 && a.passed > 0) act += '<button class="btn btn--primary" data-act="bill">' + ic("i-money") + "Enter vendor bill</button>";
    if (o.status === "billed" && can("pay")) act += '<button class="btn btn--primary" data-act="pay">' + ic("i-money") + "Mark paid</button>";
    if ((["draft", "submitted", "rejected"].indexOf(o.status) >= 0 && ((o.created_uid === meId() && can("draft")) || can("cancel_any"))) || (["approved", "sent"].indexOf(o.status) >= 0 && can("cancel_any") && !recs.length)) act += '<button class="btn btn--danger" data-act="cancel">' + ic("i-ban") + "Cancel</button>";
    var h = ph("i-cart", (o.po_number ? o.po_number + " · " : "") + (o.number || "New list"), esc(v.name || "No vendor yet") + (v.own_farm ? " (own farm)" : "") + " · raised by " + esc(o.created_by || "") + " · " + dt(o.created_at) + " WAT", '<a class="btn" href="#board">Back</a>') + offNote();
    h += steps(o);
    // approval card
    if (o.status === "submitted") {
      var cAp = can("approve") && !own, offices = roles().filter(function (r) { return r === "ceo" || r === "accountant"; });
      h += '<div class="apcard apcard--wait">' + ic("i-clock") + "<div><h3>Awaiting approval — CEO or Accountant</h3><p>Submitted by " + esc(o.submitted_by) + " · " + dt(o.submitted_at) + " WAT · " + naira(a.total) + ". The CEO has been alerted.</p>" +
        (can("approve") && own ? "<p><b>You prepared or submitted this list, so you cannot approve it.</b> Another approver (CEO or Accountant) must decide.</p>" : "") + "</div>" +
        (cAp ? '<div class="apcard__act">' + (offices.length > 1 ? '<select class="in" id="apOff" style="width:auto">' + offices.map(function (r) { return '<option value="' + (r === "ceo" ? "CEO" : "Accountant") + '">as ' + (r === "ceo" ? "CEO" : "Accountant") + "</option>"; }).join("") + "</select>" : "") +
          '<button class="btn btn--danger" data-act="reject">' + ic("i-x") + 'Reject</button><button class="btn btn--ok" data-act="approve">' + ic("i-check") + "Approve</button></div>" : "") + "</div>";
    } else if (o.decision === "approved" && o.status !== "rejected") {
      h += '<div class="apcard apcard--ok">' + ic("i-shield") + "<div><h3>Approved by " + esc(o.decided_by) + " " + officeTag(o.decided_office) + "</h3><p>" + dt(o.decided_at) + " WAT · " + esc(o.po_number || "PO number on sync") + " · " + naira(a.total) +
        (o.status === "cancelled" ? " · <b>Cancelled</b> by " + esc(o.cancelled_by) + ": " + esc(o.cancel_reason) : "") + "</p></div></div>";
    } else if (o.status === "rejected") {
      h += '<div class="apcard apcard--bad">' + ic("i-ban") + "<div><h3>Rejected by " + esc(o.decided_by) + " " + officeTag(o.decided_office) + "</h3><p>" + dt(o.decided_at) + " WAT · Reason: <b>" + esc(o.reject_reason) + "</b>" + (mineDraft ? " — reopen it as a draft to change and resubmit." : "") + "</p></div></div>";
    } else if (o.status === "cancelled") {
      h += '<div class="apcard apcard--bad">' + ic("i-ban") + "<div><h3>Cancelled</h3><p>" + esc(o.cancelled_by) + " · " + dt(o.cancelled_at) + " WAT · " + esc(o.cancel_reason) + "</p></div></div>";
    } else if (o.status === "draft") {
      h += '<div class="apcard apcard--draft">' + ic("i-edit") + "<div><h3>Draft" + (o.revision > 1 ? " (revision " + o.revision + ")" : "") + "</h3><p>Not submitted yet. Submitting alerts the CEO (always), the Accountant and Admin.</p></div></div>";
    }
    if (act) h += '<div class="actions" style="margin-bottom:16px">' + act + "</div>";
    // lines
    var showRec = ["receiving", "received", "billed", "paid"].indexOf(o.status) >= 0 || recs.length;
    var side = "";
    h += '<div class="stack"><div class="panel"><div class="panel__h">' + ic("i-box") + "Lines<small>" + ls.length + " line(s) · total " + naira(a.total) + "</small></div><div class=\"tblwrap\"><table class=\"tbl\"><thead><tr><th>Product</th><th class=\"r\">Ordered</th><th class=\"r\">PO price</th><th class=\"r\">Line total</th>" +
      (showRec ? '<th class="r">Received</th><th class="r">QA passed</th><th class="r">Rejected</th><th class="r">Awaiting QA</th><th class="r">Short</th><th class="r">Invoice price</th>' : '<th class="r">Last price</th>') + "</tr></thead><tbody>" +
      ls.map(function (l) {
        var x = st.find(function (q) { return q.line_id === l.id; }) || {}, short = num(l.qty) - num(x.passed), lp = lastPrice(o.vendor_id, l.product_id, o.po_number);
        var dp = recs.filter(function (r) { return r.line_id === l.id && r.delivered_price != null && num(r.delivered_price) !== num(l.unit_price); });
        return "<tr><td>" + esc(l.product_name) + (l.suggested ? ' <span class="chip chip--info">low stock</span>' : "") + (dp.length ? '<div><span class="flag flag--info">Delivery note ' + naira(dp[0].delivered_price) + "</span></div>" : "") + '</td><td class="r num">' + qty(l.qty) + " " + esc(l.unit) + '</td><td class="r num">' + naira(l.unit_price) + '</td><td class="r num">' + naira(num(l.qty) * num(l.unit_price)) + "</td>" +
          (showRec ? '<td class="r num">' + qty(x.received) + '</td><td class="r num pos"><b>' + qty(x.passed) + '</b></td><td class="r num' + (num(x.rejected) ? " neg" : "") + '">' + qty(x.rejected) + '</td><td class="r num">' + qty(x.awaiting) + '</td><td class="r num' + (short > 0 ? " neg" : "") + '">' + (short > 0 ? qty(short) : "—") +
            '</td><td class="r num">' + (l.invoice_price != null ? naira(l.invoice_price) + (num(l.invoice_price) !== num(l.unit_price) ? ' <span class="flag">' + (num(l.invoice_price) > num(l.unit_price) ? "+" : "") + naira(num(l.invoice_price) - num(l.unit_price)) + "</span>" : "") : "—") + "</td>"
            : '<td class="r num">' + (lp ? naira(lp.price) + (lp.price && Math.abs(lp.price - num(l.unit_price)) / lp.price > 0.1 ? ' <span class="flag flag--warn">' + (num(l.unit_price) > lp.price ? "+" : "") + Math.round((num(l.unit_price) - lp.price) / lp.price * 100) + "%</span>" : "") : '<span class="muted">—</span>') + "</td>") + "</tr>";
      }).join("") + '</tbody><tfoot><tr><td>Total</td><td></td><td></td><td class="r">' + naira(a.total) + "</td>" + (showRec ? '<td class="r">' + qty(a.received) + '</td><td class="r">' + qty(a.passed) + '</td><td class="r">' + qty(a.rejected) + '</td><td class="r">' + qty(a.awaiting) + '</td><td></td><td></td>' : "<td></td>") + "</tr></tfoot></table></div>" +
      (showRec ? '<p class="smallnote">Only QA-passed quantities enter stock. QA-passed value at PO price: <b>' + naira(a.passedValue) + "</b>.</p>" : "") + "</div>";
    if (recs.length || o._pendingReceive) {
      h += '<div class="panel"><div class="panel__h">' + ic("i-shield") + "Inventory receipts (QA)<small><a href=\"../qa-receipts/\">Open QA · Incoming receipts →</a></small></div>" +
        (o._pendingReceive ? '<div class="offnote">' + ic("i-clock") + "A delivery recorded on this device is waiting to sync; its Inventory receipt is created when it reaches the server.</div>" : "") +
        '<table class="tbl"><thead><tr><th>Receipt</th><th>Product</th><th class="r">Qty</th><th>Location / lot</th><th>Status</th><th class="r">Passed</th><th class="r">Rejected</th><th>QA</th></tr></thead><tbody>' +
        recs.map(function (r) {
          var l = ls.find(function (x) { return x.id === r.line_id; }) || {}, c = { awaiting_qa: "chip--low", passed: "chip--ok", partial: "chip--violet", rejected: "chip--bad", cancelled: "chip--out" }[r.status] || "";
          return '<tr><td class="mono">' + esc(r.code) + '<div class="muted" style="font-size:11px">' + dt(r.created_at) + " · " + esc(String(r.received_by || "").replace(/ \(.*\)$/, "")) + "</div></td><td>" + esc(l.product_name) + '</td><td class="r num">' + qty(r.qty) + " " + esc(l.unit || "") + "</td><td>" + esc(r.location || "") + '<div class="muted mono" style="font-size:11px">' + esc(r.lot_no) + "</div></td><td><span class=\"chip " + c + "\">" + esc(String(r.status).replace("_", " ")) + '</span></td><td class="r num">' + (r.passed_qty != null ? qty(r.passed_qty) : "—") + '</td><td class="r num">' + (r.rejected_qty != null ? qty(r.rejected_qty) : "—") + "</td><td>" + esc(r.reason || "") + (r.decided_by ? '<div class="muted" style="font-size:11px">' + esc(String(r.decided_by).replace(/ \(.*\)$/, "")) + " · " + dt(r.decided_at) + "</div>" : "") + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }
    h += '<div class="panel"><div class="panel__h">' + ic("i-log") + "Change log<small>Permanent — every change, who, office and when (WAT)</small></div><div class=\"log\">" +
      (logs.length ? logs.map(function (l) { return "<div><time>" + dt(l.at) + "</time><b>" + esc(l.actor_name) + "<em>" + esc(l.actor_office) + "</em></b><span>" + esc(l.detail) + "</span></div>"; }).join("") : '<div><span class="muted">Shown after the first sync.</span></div>') + "</div></div></div>";
    var mainH = h.slice(h.lastIndexOf('<div class="stack"><div class="panel"><div class="panel__h">' + ic("i-box"))); h = h.slice(0, h.length - mainH.length);
    // info row
    h += '<div class="inforow"><div class="panel"><div class="panel__h">' + ic("i-store") + 'Vendor</div><dl class="kv"><dt>Name</dt><dd>' + esc(v.name || "—") + "</dd>" + (v.contact ? "<dt>Contact</dt><dd>" + esc(v.contact) + "</dd>" : "") + (v.phone ? "<dt>Phone</dt><dd>" + esc(v.phone) + "</dd>" : "") + (v.whatsapp ? "<dt>WhatsApp</dt><dd>" + esc(v.whatsapp) + "</dd>" : "") +
      "<dt>Needed by</dt><dd>" + esc(dshort(o.needed_by) || "—") + (late(o) ? ' <span class="flag">Late</span>' : "") + "</dd><dt>Deliver to</dt><dd>" + esc(o.deliver_to || "Meats 'R' Us Main warehouse: Receipts") + "</dd>" + (o.notes ? "<dt>Notes</dt><dd>" + esc(o.notes) + "</dd>" : "") + "</dl></div>";
    h += '<div class="panel"><div class="panel__h">' + ic("i-send") + 'PO</div><dl class="kv"><dt>PO number</dt><dd class="mono">' + esc(o.po_number || "after approval") + "</dd><dt>Sent</dt><dd>" + (o.sent_at ? dt(o.sent_at) + " · " + esc(o.sent_via) + "<br><span class=\"muted\">" + esc(o.sent_by) + "</span>" : "—") + "</dd><dt>Acknowledged</dt><dd>" + (o.acknowledged_at ? dt(o.acknowledged_at) + "<br><span class=\"muted\">" + esc(o.acknowledged_by) + (o.ack_note ? " · " + esc(o.ack_note) : "") + "</span>" : (unack(o) ? '<span class="flag flag--warn">Not acknowledged (48 h+)</span>' : "—")) + "</dd>" +
      (o.closed_at ? "<dt>Receiving closed</dt><dd>" + dt(o.closed_at) + "<br><span class=\"muted\">" + esc(o.closed_by) + (o.close_note ? " · " + esc(o.close_note) : "") + "</span></dd>" : "") + "</dl></div>";
    if (bill) {
      var diff = num(bill.amount) - num(bill.expected_amount);
      h += '<div class="panel"><div class="panel__h">' + ic("i-money") + 'Bill & payment</div><dl class="kv"><dt>Invoice</dt><dd>' + esc(bill.invoice_ref) + " · " + esc(dshort(bill.invoice_date)) + "</dd><dt>Amount</dt><dd><b>" + naira(bill.amount) + "</b></dd><dt>QA-passed × PO</dt><dd>" + naira(bill.expected_amount) + (Math.abs(diff) > 1 ? ' <span class="flag">' + (diff > 0 ? "+" : "") + naira(diff) + "</span>" : ' <span class="chip chip--ok">matches</span>') + "</dd>" +
        (bill.note ? "<dt>Note</dt><dd>" + esc(bill.note) + "</dd>" : "") + "<dt>Entered</dt><dd>" + esc(bill.entered_by) + "<br><span class=\"muted\">" + dt(bill.entered_at) + "</span></dd><dt>Paid</dt><dd>" + (bill.paid_at ? '<span class="chip chip--ok">Paid</span> ' + naira(bill.paid_amount) + " · " + esc(dshort(bill.paid_on)) + " · " + esc(bill.pay_method) + (bill.pay_ref ? " · " + esc(bill.pay_ref) : "") + "<br><span class=\"muted\">" + esc(bill.paid_by) + "</span>" : "Not yet") + "</dd></dl></div>";
    }
    if (appr.length) h += '<div class="panel"><div class="panel__h">' + ic("i-shield") + "Approval history</div>" + appr.map(function (x) { return '<div style="padding:7px 0;border-bottom:1px solid var(--line-2);font-size:13px"><span class="chip ' + (x.decision === "approved" ? "chip--ok" : "chip--bad") + '">' + esc(x.decision) + '</span> <span class="who-ap">' + esc(x.approver_name) + " " + officeTag(x.office) + '</span><div class="muted" style="font-size:12px">' + dt(x.at) + " WAT · rev " + x.revision + " · " + naira(x.total) + (x.reason ? " · " + esc(x.reason) : "") + "</div></div>"; }).join("") + "</div>";
    h += "</div>" + mainH;
    $("#main").innerHTML = h; wireOff($("#main"));
    $$("[data-act]").forEach(function (b) { b.addEventListener("click", function () { action(b.dataset.act, o); }); });
  }

  function action(k, o) {
    var v = vendorById(o.vendor_id) || {}, ls = linesOf(o.id);
    if (k === "submit") return run("submit", { id: o.id }, "Submit " + lbl(o), "Submitted — the CEO and Accountant have been alerted");
    if (k === "approve") { var off = $("#apOff") ? $("#apOff").value : (roles().indexOf("ceo") >= 0 ? "CEO" : "Accountant"); return run("approve", { id: o.id, office: off, revision: o.revision, client_ts: new Date().toISOString() }, "Approve " + lbl(o), "Approved as " + off); }
    if (k === "reject") return dlg("Reject " + lbl(o), '<form id="rf" class="stack"><label class="f">Reason (shown to the person who raised it)<textarea class="in" id="rR" required minlength="3"></textarea></label><div class="formfoot"><button class="btn btn--danger" type="submit">Reject list</button></div></form>', function (b) {
      $("#rf", b).addEventListener("submit", function (e) { e.preventDefault(); var r = $("#rR").value.trim(); if (r.length < 3) { toast("Give a reason.", "err"); return; } closeDlg(); var off = $("#apOff") ? $("#apOff").value : (roles().indexOf("ceo") >= 0 ? "CEO" : "Accountant"); run("reject", { id: o.id, office: off, reason: r, revision: o.revision, client_ts: new Date().toISOString() }, "Reject " + lbl(o), "Rejected"); }); });
    if (k === "reopen") return run("reopen", { id: o.id }, "Reopen " + lbl(o), "Reopened as a draft").then(function () { location.hash = "#edit?id=" + o.id; });
    if (k === "cancel") return dlg("Cancel " + lbl(o), '<form id="cf" class="stack"><label class="f">Reason<textarea class="in" id="cR" required></textarea></label><div class="formfoot"><button class="btn btn--danger" type="submit">Cancel list / PO</button></div></form>', function (b) {
      $("#cf", b).addEventListener("submit", function (e) { e.preventDefault(); closeDlg(); run("cancel", { id: o.id, reason: $("#cR").value.trim() }, "Cancel " + lbl(o), "Cancelled"); }); });
    if (k === "send") return dlg("Mark " + lbl(o) + " sent", '<form id="sf" class="stack"><label class="f">How was it sent?<select class="in" id="sV"><option value="whatsapp">WhatsApp</option><option value="print">Printed / handed over</option><option value="email">Email</option><option value="phone">Phone</option><option value="other">Other</option></select></label><div class="formfoot"><button class="btn btn--primary" type="submit">Mark sent</button><button class="btn" type="button" id="sWa">' + ic("i-chat") + "Copy WhatsApp text first</button></div></form>", function (b) {
      $("#sWa", b).addEventListener("click", function () { copy(waText(o)); });
      $("#sf", b).addEventListener("submit", function (e) { e.preventDefault(); closeDlg(); run("send", { id: o.id, via: $("#sV").value }, "Mark " + lbl(o) + " sent", "Marked sent"); }); });
    if (k === "ack") return dlg("Vendor acknowledged " + lbl(o), '<form id="af" class="stack"><label class="f">Note (optional, e.g. who confirmed, delivery date)<input class="in" id="aN" /></label><div class="formfoot"><button class="btn btn--primary" type="submit">Vendor acknowledged</button></div></form>', function (b) {
      $("#af", b).addEventListener("submit", function (e) { e.preventDefault(); closeDlg(); run("ack", { id: o.id, note: $("#aN").value.trim() }, "Vendor acknowledged " + lbl(o), "Recorded"); }); });
    if (k === "wa") { var t = waText(o); var wa = String(v.whatsapp || v.phone || "").replace(/[^\d]/g, ""); return dlg("WhatsApp text · " + lbl(o), '<div class="wa" id="waT">' + esc(t) + '</div><div class="formfoot"><button class="btn btn--primary" id="waC">' + ic("i-copy") + "Copy text</button>" + (wa ? '<a class="btn" target="_blank" rel="noopener" href="https://wa.me/' + wa + "?text=" + encodeURIComponent(t) + '">' + ic("i-chat") + "Open WhatsApp</a>" : '<span class="muted">Add the vendor\'s WhatsApp number to open a chat directly.</span>') + "</div>", function (b) { $("#waC", b).addEventListener("click", function () { copy(t); }); }); }
    if (k === "print") return printPO(o);
    if (k === "receive") {
      var locs = (S().catalog && S().catalog.locations) || [];
      return dlg("Receive goods · " + lbl(o), '<p class="smallnote" style="margin-top:0">Each line becomes an Inventory <b>Stock In receipt marked Awaiting QA</b>, linked to this PO. Nothing enters stock until QA passes it on <a href="../qa-receipts/">QA · Incoming receipts</a>.</p>' +
        '<form id="gf2"><table class="tbl"><thead><tr><th>Product</th><th class="r">Still due</th><th class="r">Received now</th><th>Location</th><th>Lot (optional)</th><th>Expiry</th><th class="r">Delivery-note price</th></tr></thead><tbody>' +
        ls.map(function (l) { var x = lstatOf(o.id).find(function (q) { return q.line_id === l.id; }) || {}; var due = Math.max(0, num(l.qty) - (num(x.received) - num(x.rejected)));
          return '<tr data-l="' + l.id + '"><td>' + esc(l.product_name) + '</td><td class="r num">' + qty(due) + " " + esc(l.unit) + '</td><td class="r"><input class="in num" style="width:100px;text-align:right" type="number" min="0" max="' + due + '" step="0.001" data-f="qty" value="' + (due || "") + '" ' + (due ? "" : "disabled") + ' /></td><td><select class="in" data-f="loc">' + locs.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + "</option>"; }).join("") +
            '</select></td><td><input class="in" style="width:120px" data-f="lot" /></td><td><input class="in" type="date" data-f="exp" min="' + today() + '" /></td><td class="r"><input class="in num" style="width:120px;text-align:right" type="number" min="0" step="0.01" data-f="price" placeholder="' + num(l.unit_price) + '" /></td></tr>'; }).join("") +
        '</tbody></table><div class="formfoot"><button class="btn btn--primary" type="submit">' + ic("i-in") + "Record delivery → Awaiting QA</button></div></form>", function (b) {
          $("#dlg").style.width = "1080px";
          $("#gf2", b).addEventListener("submit", function (e) {
            e.preventDefault();
            var lines = $$("tr[data-l]", b).map(function (tr) { return { line_id: tr.dataset.l, qty: num($("[data-f=qty]", tr).value), location_id: Number($("[data-f=loc]", tr).value), lot: $("[data-f=lot]", tr).value.trim(), expiry: $("[data-f=exp]", tr).value || null, delivered_price: $("[data-f=price]", tr).value === "" ? null : num($("[data-f=price]", tr).value) }; }).filter(function (x) { return x.qty > 0; });
            if (!lines.length) { toast("Enter a received quantity.", "err"); return; }
            closeDlg(); $("#dlg").style.width = ""; run("receive", { id: o.id, lines: lines }, "Receive goods on " + lbl(o), "Recorded — now awaiting QA");
          });
        });
    }
    if (k === "close") { var a = aggOf(o); return dlg("Close receiving · " + lbl(o), '<form id="clf" class="stack"><p style="margin:0">QA passed <b>' + qty(a.passed) + "</b> of <b>" + qty(a.ordered) + "</b> ordered." + (a.passed < a.ordered ? " The rest will be recorded as short." : "") + '</p><label class="f">Reason / note' + (a.passed < a.ordered ? " (required for a shortfall)" : "") + '<input class="in" id="clN" /></label><div class="formfoot"><button class="btn btn--primary" type="submit">Close receiving</button></div></form>', function (b) {
      $("#clf", b).addEventListener("submit", function (e) { e.preventDefault(); closeDlg(); run("close", { id: o.id, note: $("#clN").value.trim() }, "Close receiving " + lbl(o), "Receiving closed"); }); }); }
    if (k === "bill") {
      var ag = aggOf(o);
      return dlg("Vendor bill · " + lbl(o), '<form id="bf" class="stack"><div class="form"><label class="f">Invoice reference<input class="in" id="bR" required /></label><label class="f">Invoice date<input class="in" type="date" id="bD" max="' + today() + '" value="' + today() + '" required /></label><label class="f">Invoice amount (₦)<input class="in num" type="number" min="0" step="0.01" id="bA" required /></label></div>' +
        '<table class="tbl"><thead><tr><th>Product</th><th class="r">QA passed</th><th class="r">PO price</th><th class="r">Invoice unit price</th><th class="r">Expected</th></tr></thead><tbody>' +
        ls.map(function (l) { var x = lstatOf(o.id).find(function (q) { return q.line_id === l.id; }) || {}; return '<tr data-l="' + l.id + '"><td>' + esc(l.product_name) + '</td><td class="r num">' + qty(x.passed) + " " + esc(l.unit) + '</td><td class="r num">' + naira(l.unit_price) + '</td><td class="r"><input class="in num" style="width:130px;text-align:right" type="number" min="0" step="0.01" data-f="ip" placeholder="' + num(l.unit_price) + '" /></td><td class="r num">' + naira(num(x.passed) * num(l.unit_price)) + "</td></tr>"; }).join("") +
        '</tbody><tfoot><tr><td>Expected (QA-passed × PO price)</td><td></td><td></td><td></td><td class="r">' + naira(ag.passedValue) + '</td></tr></tfoot></table><div id="bDiff" class="smallnote"></div><label class="f">Note (required if the amount differs)<input class="in" id="bN" /></label>' +
        '<div class="formfoot"><button class="btn btn--primary" type="submit">' + ic("i-money") + "Save bill</button></div></form>", function (b) {
          $("#dlg").style.width = "860px";
          var upd = function () { var d = num($("#bA").value) - ag.passedValue; $("#bDiff").innerHTML = $("#bA").value ? (Math.abs(d) > 1 ? '<span class="flag">Difference ' + (d > 0 ? "+" : "") + naira(d) + "</span> vs QA-passed quantity × PO price — explain it in the note." : '<span class="chip chip--ok">Matches QA-passed quantity × PO price</span>') : ""; };
          $("#bA").addEventListener("input", upd);
          $("#bf", b).addEventListener("submit", function (e) {
            e.preventDefault(); var lp = {}; $$("tr[data-l]", b).forEach(function (tr) { var vv = $("[data-f=ip]", tr).value; if (vv !== "") lp[tr.dataset.l] = num(vv); });
            closeDlg(); $("#dlg").style.width = ""; run("bill", { id: o.id, invoice_ref: $("#bR").value.trim(), invoice_date: $("#bD").value, amount: num($("#bA").value), note: $("#bN").value.trim(), line_prices: lp }, "Enter bill on " + lbl(o), "Bill saved");
          });
        });
    }
    if (k === "pay") { var bl = (S().bills || []).find(function (x) { return x.po_id === o.id; }) || {}; return dlg("Mark paid · " + lbl(o), '<form id="pf" class="stack"><div class="form"><label class="f">Amount paid (₦)<input class="in num" type="number" min="0" step="0.01" id="pA" value="' + num(bl.amount) + '" /></label><label class="f">Paid on<input class="in" type="date" id="pD" max="' + today() + '" value="' + today() + '" /></label><label class="f">Method<select class="in" id="pM"><option value="transfer">Bank transfer</option><option value="cash">Cash</option><option value="cheque">Cheque</option><option value="pos">POS / card</option><option value="other">Other</option></select></label><label class="f span3">Payment reference<input class="in" id="pR" /></label></div><div class="formfoot"><button class="btn btn--primary" type="submit">Mark paid</button></div></form>', function (b) {
      $("#pf", b).addEventListener("submit", function (e) { e.preventDefault(); closeDlg(); run("pay", { id: o.id, amount: num($("#pA").value), paid_on: $("#pD").value, method: $("#pM").value, ref: $("#pR").value.trim() }, "Pay " + lbl(o), "Marked paid"); }); }); }
  }
  function copy(t) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast("Copied — paste it into WhatsApp.", "ok"); }, function () { toast("Select the text and copy it.", "err"); }); }
  function waText(o) {
    var v = vendorById(o.vendor_id) || {}, ls = linesOf(o.id), a = aggOf(o);
    return "*Meats 'R' Us — Purchase Order " + (o.po_number || o.number) + "*\n" +
      "To: " + (v.name || "") + "\nDate: " + dshort(o.decided_at || o.created_at) + "\nNeeded by: " + dshort(o.needed_by) + "\nDeliver to: " + (o.deliver_to || "Meats 'R' Us Main warehouse: Receipts") + "\n\n" +
      ls.map(function (l, i) { return (i + 1) + ". " + l.product_name + " — " + qty(l.qty) + " " + l.unit + " × " + naira(l.unit_price) + " = " + naira(num(l.qty) * num(l.unit_price)); }).join("\n") +
      "\n\n*Total: " + naira(a.total) + "*\n" + (o.decided_by ? "Approved by " + o.decided_by + " (" + o.decided_office + "), " + dt(o.decided_at) + " WAT\n" : "") + (o.notes ? "Note: " + o.notes + "\n" : "") +
      "\nPlease confirm you received this order and the delivery date. Goods are checked by QA on arrival; only passed quantities are paid for.\nThank you.";
  }
  function printPO(o) {
    var v = vendorById(o.vendor_id) || {}, ls = linesOf(o.id), a = aggOf(o), ok = o.decision === "approved" && o.status !== "cancelled";
    var title = ok ? "PURCHASE ORDER" : "PURCHASE LIST";
    $("#printDoc").innerHTML = '<div class="doc"><div class="doc__head"><img src="logo.png" alt="" /><div><h1>' + title + '</h1><div>Meats \'R\' Us · Abuja</div></div><div class="no"><b>' + esc(o.po_number || o.number) + "</b>" + (o.po_number ? "List " + esc(o.number) + "<br>" : "") + "Date: " + esc(dshort(o.decided_at || o.created_at)) + "</div></div>" +
      '<div class="doc__grid"><div class="doc__box"><h4>Vendor</h4><b>' + esc(v.name || "") + "</b>" + (v.contact ? "<br>" + esc(v.contact) : "") + (v.phone ? "<br>Tel " + esc(v.phone) : "") + (v.address ? "<br>" + esc(v.address) : "") + "</div>" +
      '<div class="doc__box"><h4>Deliver to</h4><b>' + esc(o.deliver_to || "Meats 'R' Us Main warehouse: Receipts") + "</b><br>Needed by: <b>" + esc(dshort(o.needed_by)) + "</b><br>Raised by: " + esc(o.created_by) + "</div></div>" +
      '<table><thead><tr><th>#</th><th>Product</th><th class="r">Qty</th><th>Unit</th><th class="r">Unit price</th><th class="r">Amount</th></tr></thead><tbody>' +
      ls.map(function (l, i) { return "<tr><td>" + (i + 1) + "</td><td>" + esc(l.product_name) + '</td><td class="r">' + qty(l.qty) + "</td><td>" + esc(l.unit) + '</td><td class="r">' + naira(l.unit_price, true) + '</td><td class="r">' + naira(num(l.qty) * num(l.unit_price), true) + "</td></tr>"; }).join("") +
      '</tbody><tfoot><tr><td></td><td colspan="4">Total</td><td class="r">' + naira(a.total, true) + "</td></tr></tfoot></table>" +
      (o.notes ? '<p><b>Notes:</b> ' + esc(o.notes) + "</p>" : "") +
      '<div class="doc__ap' + (ok ? "" : " not") + '">' + (ok ? "<b>APPROVED</b> by <b>" + esc(o.decided_by) + "</b> — office: <b>" + esc(o.decided_office) + "</b> — " + esc(dt(o.decided_at)) + " WAT" : "<b>NOT APPROVED</b> — status: " + esc(STATUS_LABEL[o.status] || o.status) + (o.status === "rejected" ? " by " + esc(o.decided_by) + " (" + esc(o.decided_office) + "): " + esc(o.reject_reason) : "") + ". Do not supply against this document.") + "</div>" +
      '<div class="doc__sig"><div>Raised by: ' + esc(o.created_by) + "</div><div>Approved: " + esc(o.decided_by || "") + (o.decided_office ? " (" + esc(o.decided_office) + ")" : "") + "</div><div>Vendor acknowledgement</div></div>" +
      '<div class="doc__foot">Goods are checked by Meats \'R\' Us QA on arrival; only QA-passed quantities are accepted into stock and paid. Printed ' + esc(dt(new Date().toISOString())) + " WAT from Meats R Us Purchases.</div></div>";
    document.body.classList.add("printing");
    setTimeout(function () { window.print(); }, 50);
  }
  window.addEventListener("afterprint", function () { document.body.classList.remove("printing"); });

  // ================= VENDORS =================
  function scoreOf(id) { return (S().scorecard || []).find(function (x) { return x.vendor_id === id; }) || {}; }
  function pctCell(v) { if (v == null) return '<span class="muted">—</span>'; var n = num(v); return '<span class="pct ' + (n >= 90 ? "good" : n >= 70 ? "mid" : "low") + '">' + n.toFixed(1) + "%</span>"; }
  function viewVendors() {
    var vs = (S().vendors || []).slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    var h = ph("i-store", "Vendors", "Suppliers with their scorecard: on-time % (first delivery on or before the needed-by date), QA pass % (QA-passed ÷ QA-decided quantity) and last price per product.",
      can("vendors") ? '<button class="btn btn--primary" id="vAdd">' + ic("i-plus") + "Add vendor</button>" : "") + offNote();
    h += '<div class="panel"><div class="tblwrap"><table class="tbl"><thead><tr><th>Vendor</th><th>Contact</th><th class="r">POs</th><th class="r">Delivered</th><th class="r">On-time</th><th class="r">QA pass</th><th class="r">Billed</th><th>Last PO</th><th>Status</th><th></th></tr></thead><tbody>' +
      vs.map(function (v) { var sc = scoreOf(v.id); return '<tr class="click" data-v="' + v.id + '"><td><b>' + esc(v.name) + "</b>" + (v.own_farm ? ' <span class="chip chip--live">own farm</span>' : "") + (v._pending ? ' <span class="chip chip--low">⟳ sync</span>' : "") + "</td><td>" + esc([v.contact, v.phone].filter(Boolean).join(" · ")) + '</td><td class="r num">' + num(sc.pos) + '</td><td class="r num">' + num(sc.delivered) + '</td><td class="r">' + pctCell(sc.on_time_pct) + '</td><td class="r">' + pctCell(sc.qa_pass_pct) + '</td><td class="r num">' + naira(sc.billed) + "</td><td>" + esc(sc.last_po_at ? dshort(sc.last_po_at) : "—") + "</td><td>" + (v.active ? '<span class="chip chip--ok">Active</span>' : '<span class="chip chip--out">Off</span>') + "</td><td>" + (can("vendors") ? '<button class="btn btn--sm" data-edit="' + v.id + '">' + ic("i-edit") + "Edit</button>" : "") + "</td></tr>"; }).join("") +
      "</tbody></table></div></div>";
    $("#main").innerHTML = h; wireOff($("#main"));
    if ($("#vAdd")) $("#vAdd").addEventListener("click", function () { vendorForm(null); });
    $$("[data-edit]").forEach(function (b) { b.addEventListener("click", function (e) { e.stopPropagation(); vendorForm(vendorById(b.dataset.edit)); }); });
    $$("tr[data-v]").forEach(function (tr) { tr.addEventListener("click", function () { location.hash = "#vendor?id=" + tr.dataset.v; }); });
  }
  function vendorForm(v) {
    v = v || {}; var f = function (k, l, t) { return '<label class="f">' + l + '<input class="in" id="vf_' + k + '" type="' + (t || "text") + '" value="' + esc(v[k] || "") + '" /></label>'; };
    dlg(v.id ? "Edit vendor" : "Add vendor", '<form id="vf"><div class="form">' + f("name", "Name") + f("contact", "Contact person") + f("phone", "Phone") + f("whatsapp", "WhatsApp number (e.g. 2348031234567)") + f("email", "Email", "email") + f("address", "Address") +
      '<label class="f span3">Notes<textarea class="in" id="vf_notes">' + esc(v.notes || "") + '</textarea></label><label class="f"><span><input type="checkbox" id="vf_own"' + (v.own_farm ? " checked" : "") + "/> Own farm (Meats 'R' Us)</span></label>" +
      '<label class="f"><span><input type="checkbox" id="vf_active"' + (v.id && !v.active ? "" : " checked") + '/> Active (can be chosen on new lists)</span></label></div><div class="formfoot"><button class="btn btn--primary" type="submit">Save vendor</button></div></form>', function (b) {
        $("#vf", b).addEventListener("submit", function (e) {
          e.preventDefault(); var a = { id: v.id || PUR.uuid(), own_farm: $("#vf_own").checked, active: $("#vf_active").checked };
          ["name", "contact", "phone", "whatsapp", "email", "address", "notes"].forEach(function (k) { a[k] = $("#vf_" + k).value.trim(); });
          if (a.name.length < 2) { toast("Enter the vendor name.", "err"); return; }
          closeDlg(); run("vendor_save", a, (v.id ? "Edit" : "Add") + " vendor " + a.name, "Vendor saved");
        });
      });
  }
  function viewVendor(id) {
    var v = vendorById(id); if (!v) { location.hash = "#vendors"; return; }
    var sc = scoreOf(id), prices = (S().prices || []).filter(function (p) { return p.vendor_id === id; }).sort(function (a, b) { return a.product_name.localeCompare(b.product_name); });
    var pos = (S().orders || []).filter(function (o) { return o.vendor_id === id; });
    var h = ph("i-store", v.name, (v.own_farm ? "Own farm · " : "") + esc([v.contact, v.phone, v.email].filter(Boolean).join(" · ") || "No contact details yet"), '<a class="btn" href="#vendors">Back</a>' + (can("vendors") ? '<button class="btn btn--primary" id="vE">' + ic("i-edit") + "Edit</button>" : ""));
    var k = function (c, l, val, sub) { return '<div class="kpi ' + c + '" style="cursor:default"><div class="kpi__top"><span class="kpi__label">' + l + '</span></div><div class="kpi__v">' + val + '</div><div class="kpi__s">' + sub + "</div></div>"; };
    h += '<div class="kpis" style="grid-template-columns:repeat(5,1fr)">' + k("k-navy", "POs", num(sc.pos), num(sc.delivered) + " with deliveries") + k("k-green", "On-time", sc.on_time_pct == null ? "—" : num(sc.on_time_pct).toFixed(1) + "%", num(sc.on_time) + " of " + num(sc.delivered) + " on time") +
      k("k-amber", "QA pass", sc.qa_pass_pct == null ? "—" : num(sc.qa_pass_pct).toFixed(1) + "%", qty(sc.qa_passed) + " of " + qty(sc.qa_decided) + " passed") + k("k-violet", "Billed", naira(sc.billed), "all time") + k("k-teal", "Last PO", sc.last_po_at ? dshort(sc.last_po_at) : "—", "") + "</div>";
    h += '<div class="grid2"><div class="panel"><div class="panel__h">' + ic("i-tag") + "Last price per product</div>" + (prices.length ? '<table class="tbl"><thead><tr><th>Product</th><th class="r">Last price</th><th class="r">PO price</th><th>PO</th><th>Date</th></tr></thead><tbody>' + prices.map(function (p) { return "<tr><td>" + esc(p.product_name) + '</td><td class="r num"><b>' + naira(p.last_price) + "</b> / " + esc(p.unit) + '</td><td class="r num">' + naira(p.po_price) + (p.invoice_price != null && num(p.invoice_price) !== num(p.po_price) ? ' <span class="flag">invoiced ' + naira(p.invoice_price) + "</span>" : "") + '</td><td class="mono">' + esc(p.po_number) + "</td><td>" + esc(dshort(p.price_at)) + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty">No approved POs yet.</div>') + "</div>" +
      '<div class="panel"><div class="panel__h">' + ic("i-cart") + "Purchase lists</div>" + (pos.length ? '<table class="tbl"><thead><tr><th>List / PO</th><th>Status</th><th class="r">Total</th><th>Approved by</th></tr></thead><tbody>' + pos.map(function (o) { return '<tr class="click" data-po="' + o.id + '"><td class="mono">' + esc(o.po_number || o.number) + "</td><td>" + stChip(o) + '</td><td class="r num">' + naira(aggOf(o).total) + "</td><td>" + approver(o) + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty">None yet.</div>') + "</div></div>";
    $("#main").innerHTML = h;
    if ($("#vE")) $("#vE").addEventListener("click", function () { vendorForm(v); });
    $$("[data-po]").forEach(function (tr) { tr.addEventListener("click", function () { location.hash = "#po?id=" + tr.dataset.po; }); });
  }

  // ================= ALERTS =================
  function viewAlerts() {
    var s = S(), al = s.alerts || [], os = s.orders || [];
    var lateL = os.filter(late), unackL = os.filter(unack);
    var h = ph("i-bell", "Alerts", "Your alerts (read/unread is yours only) plus late deliveries and POs the vendor has not acknowledged 48 h after sending.", '<button class="btn" id="aAll">' + ic("i-check") + "Mark all read</button>") + offNote();
    var row = function (o) { var v = vendorById(o.vendor_id) || {}; return '<tr class="click" data-po="' + o.id + '"><td class="mono"><b>' + esc(o.po_number || o.number) + "</b></td><td>" + esc(v.name) + "</td><td>" + esc(dshort(o.needed_by)) + "</td><td>" + (o.sent_at ? dt(o.sent_at) : "—") + "</td><td>" + stChip(o) + '</td><td class="r num">' + qty(aggOf(o).passed) + " / " + qty(aggOf(o).ordered) + "</td></tr>"; };
    var tbl = function (l) { return l.length ? '<table class="tbl"><thead><tr><th>PO</th><th>Vendor</th><th>Needed by</th><th>Sent</th><th>Status</th><th class="r">QA passed / ordered</th></tr></thead><tbody>' + l.map(row).join("") + "</tbody></table>" : '<div class="empty">None.</div>'; };
    h += '<div class="grid2" style="margin-bottom:16px"><div class="panel"><div class="panel__h">' + ic("i-clock") + "Late receipts<small>" + lateL.length + "</small></div>" + tbl(lateL) + '</div><div class="panel"><div class="panel__h">' + ic("i-send") + "Not acknowledged (48 h+)<small>" + unackL.length + "</small></div>" + tbl(unackL) + "</div></div>";
    h += '<div class="panel" style="padding:0;overflow:hidden"><div class="panel__h" style="padding:16px 18px 0">' + ic("i-bell") + "My alerts<small>" + al.filter(function (a) { return !a.read_at; }).length + " unread</small></div>" + (al.length ? al.map(alertRow).join("") : '<div class="empty">No alerts yet.</div>') + "</div>";
    $("#main").innerHTML = h; wireOff($("#main"));
    $("#aAll").addEventListener("click", function () { run("mark_read", { all: true }, "Mark all alerts read"); });
    $$("[data-al]", $("#main")).forEach(function (el) { el.addEventListener("click", function () { openAlert(el.dataset.al, el.dataset.po); }); });
    $$("tr[data-po]").forEach(function (tr) { tr.addEventListener("click", function () { location.hash = "#po?id=" + tr.dataset.po; }); });
  }

  // ================= REPORTS =================
  var rep = { period: "month", from: "", to: "" };
  function periodRange() {
    var t = today(), y = t.slice(0, 4), m = t.slice(0, 7);
    if (rep.period === "month") return [m + "-01", t];
    if (rep.period === "last") { var d = new Date(m + "-01T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() - 1); var lm = d.toISOString().slice(0, 7); return [lm + "-01", addDays(m + "-01", -1)]; }
    if (rep.period === "year") return [y + "-01-01", t];
    if (rep.period === "all") return ["2000-01-01", t];
    return [rep.from || m + "-01", rep.to || t];
  }
  function reportData() {
    var r = periodRange(), s = S();
    var pos = (s.orders || []).filter(function (o) { if (o.decision !== "approved" || o.status === "cancelled" || !o.decided_at) return false; var d = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(o.decided_at)); return d >= r[0] && d <= r[1]; });
    var byV = {}, byP = {}, byM = {}, tot = { approved: 0, billed: 0, paid: 0, passed: 0, n: pos.length };
    pos.forEach(function (o) {
      var v = vendorById(o.vendor_id) || { name: "?" }, a = aggOf(o), b = (s.bills || []).find(function (x) { return x.po_id === o.id; }), m = dtMonth(o.decided_at);
      tot.approved += a.total; tot.passed += a.passedValue; if (b) { tot.billed += num(b.amount); if (b.paid_at) tot.paid += num(b.paid_amount || b.amount); }
      var V = byV[v.name] = byV[v.name] || { name: v.name, pos: 0, approved: 0, billed: 0, paid: 0 }; V.pos++; V.approved += a.total; if (b) { V.billed += num(b.amount); if (b.paid_at) V.paid += num(b.paid_amount || b.amount); }
      var M = byM[m] = byM[m] || { month: m, pos: 0, approved: 0, billed: 0, paid: 0 }; M.pos++; M.approved += a.total; if (b) { M.billed += num(b.amount); if (b.paid_at) M.paid += num(b.paid_amount || b.amount); }
      linesOf(o.id).forEach(function (l) { var st = lstatOf(o.id).find(function (x) { return x.line_id === l.id; }) || {}; var P = byP[l.product_name] = byP[l.product_name] || { name: l.product_name, unit: l.unit, qty: 0, approved: 0, passed: 0, passedCost: 0 };
        P.qty += num(l.qty); P.approved += num(l.qty) * num(l.unit_price); P.passed += num(st.passed); P.passedCost += num(st.passed) * num(l.invoice_price != null ? l.invoice_price : l.unit_price); });
    });
    var sort = function (o, k) { return Object.keys(o).map(function (x) { return o[x]; }).sort(function (a, b) { return b[k] - a[k]; }); };
    return { range: r, tot: tot, vendors: sort(byV, "approved"), products: sort(byP, "approved"), months: Object.keys(byM).sort().map(function (k) { return byM[k]; }) };
  }
  function viewReports() {
    if (!can("reports")) { $("#main").innerHTML = ph("i-chart", "Reports", "Your role does not include reports."); return; }
    var d = reportData(), mx = function (l, k) { return Math.max.apply(null, l.map(function (x) { return x[k]; }).concat([1])); };
    var h = ph("i-chart", "Purchase reports", "Spend by vendor, product and month — approved purchase lists by approval date (WAT), with billed and paid amounts. Works offline from this device's copy.",
      '<button class="btn" id="rCsv">' + ic("i-dl") + 'CSV</button><button class="btn btn--primary" id="rPdf">' + ic("i-print") + "Print / PDF</button>") + offNote();
    h += '<div class="panel" style="margin-bottom:16px"><div class="tools" style="margin:0"><div class="seg" style="margin:0">' + [["month", "This month"], ["last", "Last month"], ["year", "This year"], ["all", "All time"], ["custom", "Custom"]].map(function (p) { return '<button data-p="' + p[0] + '" class="' + (rep.period === p[0] ? "on" : "") + '">' + p[1] + "</button>"; }).join("") + "</div>" +
      (rep.period === "custom" ? '<input class="in" type="date" id="rF" value="' + esc(d.range[0]) + '" /> to <input class="in" type="date" id="rT" value="' + esc(d.range[1]) + '" />' : "") + '<span class="muted">' + esc(dshort(d.range[0])) + " – " + esc(dshort(d.range[1])) + "</span></div></div>";
    var k = function (c, l, v, sub) { return '<div class="kpi ' + c + '" style="cursor:default"><div class="kpi__top"><span class="kpi__label">' + l + '</span></div><div class="kpi__v">' + v + '</div><div class="kpi__s">' + sub + "</div></div>"; };
    h += '<div class="kpis" style="grid-template-columns:repeat(5,1fr)">' + k("k-navy", "Approved POs", d.tot.n, "in the period") + k("k-blue", "Approved value", naira(d.tot.approved), "PO prices") + k("k-teal", "QA-passed value", naira(d.tot.passed), "at PO price") + k("k-violet", "Billed", naira(d.tot.billed), "vendor invoices") + k("k-green", "Paid", naira(d.tot.paid), naira(d.tot.billed - d.tot.paid) + " still to pay") + "</div>";
    var bar = function (v, m) { return '<div class="bar"><i style="width:' + Math.max(2, Math.round(v / m * 100)) + '%"></i></div>'; };
    h += '<div class="grid2"><div class="panel"><div class="panel__h">' + ic("i-store") + "Spend by vendor</div>" + (d.vendors.length ? '<table class="tbl"><thead><tr><th>Vendor</th><th class="r">POs</th><th class="r">Approved</th><th style="width:28%"></th><th class="r">Billed</th><th class="r">Paid</th></tr></thead><tbody>' + d.vendors.map(function (x) { return "<tr><td>" + esc(x.name) + '</td><td class="r num">' + x.pos + '</td><td class="r num"><b>' + naira(x.approved) + "</b></td><td>" + bar(x.approved, mx(d.vendors, "approved")) + '</td><td class="r num">' + naira(x.billed) + '</td><td class="r num">' + naira(x.paid) + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty">No approved purchases in this period.</div>') + "</div>" +
      '<div class="panel"><div class="panel__h">' + ic("i-cal") + "Spend by month</div>" + (d.months.length ? '<table class="tbl"><thead><tr><th>Month</th><th class="r">POs</th><th class="r">Approved</th><th style="width:30%"></th><th class="r">Billed</th><th class="r">Paid</th></tr></thead><tbody>' + d.months.map(function (x) { return "<tr><td>" + esc(new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(x.month + "-15T12:00:00Z"))) + '</td><td class="r num">' + x.pos + '</td><td class="r num"><b>' + naira(x.approved) + "</b></td><td>" + bar(x.approved, mx(d.months, "approved")) + '</td><td class="r num">' + naira(x.billed) + '</td><td class="r num">' + naira(x.paid) + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty">—</div>') + "</div></div>";
    h += '<div class="panel" style="margin-top:16px"><div class="panel__h">' + ic("i-box") + "Spend by product</div>" + (d.products.length ? '<table class="tbl"><thead><tr><th>Product</th><th class="r">Ordered</th><th class="r">Approved</th><th style="width:22%"></th><th class="r">QA passed</th><th class="r">QA-passed cost</th><th class="r">Avg price</th></tr></thead><tbody>' + d.products.map(function (x) { return "<tr><td>" + esc(x.name) + '</td><td class="r num">' + qty(x.qty) + " " + esc(x.unit) + '</td><td class="r num"><b>' + naira(x.approved) + "</b></td><td>" + bar(x.approved, mx(d.products, "approved")) + '</td><td class="r num">' + qty(x.passed) + '</td><td class="r num">' + naira(x.passedCost) + '</td><td class="r num">' + naira(x.qty ? x.approved / x.qty : 0) + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty">—</div>') + "</div>";
    $("#main").innerHTML = h; wireOff($("#main"));
    $$("[data-p]").forEach(function (b) { b.addEventListener("click", function () { rep.period = b.dataset.p; viewReports(); }); });
    if ($("#rF")) { $("#rF").addEventListener("change", function () { rep.from = $("#rF").value; viewReports(); }); $("#rT").addEventListener("change", function () { rep.to = $("#rT").value; viewReports(); }); }
    $("#rCsv").addEventListener("click", function () { csvReport(d); });
    $("#rPdf").addEventListener("click", function () { printReport(d); });
  }
  function csvReport(d) {
    var q = function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }, rows = [];
    rows.push(["Meats R Us purchase report", d.range[0] + " to " + d.range[1], "generated " + dt(new Date().toISOString()) + " WAT"]); rows.push([]);
    rows.push(["Section", "Name", "POs / qty", "Unit", "Approved (NGN)", "QA passed qty", "QA-passed cost (NGN)", "Billed (NGN)", "Paid (NGN)"]);
    d.vendors.forEach(function (x) { rows.push(["Vendor", x.name, x.pos, "", x.approved.toFixed(2), "", "", x.billed.toFixed(2), x.paid.toFixed(2)]); });
    d.products.forEach(function (x) { rows.push(["Product", x.name, x.qty, x.unit, x.approved.toFixed(2), x.passed, x.passedCost.toFixed(2), "", ""]); });
    d.months.forEach(function (x) { rows.push(["Month", x.month, x.pos, "", x.approved.toFixed(2), "", "", x.billed.toFixed(2), x.paid.toFixed(2)]); });
    rows.push(["Total", "", d.tot.n, "", d.tot.approved.toFixed(2), "", d.tot.passed.toFixed(2), d.tot.billed.toFixed(2), d.tot.paid.toFixed(2)]);
    var blob = new Blob(["\ufeff" + rows.map(function (r) { return r.map(q).join(","); }).join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "mru-purchases-" + d.range[0] + "-to-" + d.range[1] + ".csv"; document.body.appendChild(a); a.click(); a.remove();
  }
  function printReport(d) {
    var t = function (head, rows) { return "<table><thead><tr>" + head.map(function (x, i) { return "<th" + (i ? ' class="r"' : "") + ">" + x + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.map(function (r) { return "<tr>" + r.map(function (x, i) { return "<td" + (i ? ' class="r"' : "") + ">" + x + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>"; };
    $("#printDoc").innerHTML = '<div class="doc"><div class="doc__head"><img src="logo.png" alt="" /><div><h1>PURCHASE REPORT</h1><div>Meats \'R\' Us · ' + esc(dshort(d.range[0])) + " – " + esc(dshort(d.range[1])) + '</div></div><div class="no">Approved POs: <b>' + d.tot.n + "</b>Generated " + esc(dt(new Date().toISOString())) + " WAT</div></div>" +
      t(["Approved value", "QA-passed value", "Billed", "Paid", "To pay"], [[naira(d.tot.approved), naira(d.tot.passed), naira(d.tot.billed), naira(d.tot.paid), naira(d.tot.billed - d.tot.paid)]].map(function (r) { return r; })) +
      "<h2>Spend by vendor</h2>" + t(["Vendor", "POs", "Approved", "Billed", "Paid"], d.vendors.map(function (x) { return [esc(x.name), x.pos, naira(x.approved), naira(x.billed), naira(x.paid)]; })) +
      "<h2>Spend by product</h2>" + t(["Product", "Ordered", "Approved", "QA passed", "QA-passed cost"], d.products.map(function (x) { return [esc(x.name), qty(x.qty) + " " + esc(x.unit), naira(x.approved), qty(x.passed), naira(x.passedCost)]; })) +
      "<h2>Spend by month</h2>" + t(["Month", "POs", "Approved", "Billed", "Paid"], d.months.map(function (x) { return [x.month, x.pos, naira(x.approved), naira(x.billed), naira(x.paid)]; })) +
      '<div class="doc__foot">Approved purchase lists by approval date (Africa/Lagos). Approved value at PO prices; QA-passed cost at invoice price where entered.</div></div>';
    document.body.classList.add("printing"); setTimeout(function () { window.print(); }, 50);
  }

  // ================= ROLES & ACCESS =================
  function viewRoles() {
    var s = S(), M = s.matrix;
    var h = ph("i-key", "Roles & access", "Generated from the database rules every action is checked against (the same function the server enforces).", (can("roles") ? "" : "")) + offNote();
    if (M) {
      h += '<div class="panel"><div class="panel__h">' + ic("i-shield") + "Who can do what<small>" + esc(M.rule) + "</small></div><div class=\"tblwrap\" style=\"max-height:none\"><table class=\"tbl matrix\" id=\"matrix\"><thead><tr><th>Action</th>" + M.columns.map(function (c) { return "<th title=\"" + esc(c.note || "") + "\">" + esc(c.label) + (c.note ? " *" : "") + "</th>"; }).join("") + "</tr></thead><tbody>" +
        M.rows.map(function (r) { return "<tr><td>" + esc(r.label) + "</td>" + M.columns.map(function (c) { return "<td>" + (r.cells[c.key] ? '<span class="yes">✓</span>' : '<span class="no">—</span>') + "</td>"; }).join("") + "</tr>"; }).join("") +
        "</tbody></table></div><p class=\"smallnote\">* " + M.columns.filter(function (c) { return c.note; }).map(function (c) { return esc(c.label) + ": " + esc(c.note); }).join(" · ") + ". Inventory roles are managed in Inventory → Users; QA roles in QA Document Control. Purchase roles (Admin, CEO, Accountant, Buyer, Viewer) are managed below by an Admin.</p></div>";
    }
    if (can("roles")) {
      var mem = s.members || [];
      h += '<div class="panel" style="margin-top:16px"><div class="panel__h">' + ic("i-users") + "Purchase roles<small>Admin only · a person can hold several roles; nobody approves their own list</small></div>" +
        '<form id="addM" class="tools"><input class="in grow" id="mE" type="email" placeholder="Add an existing account by email (they must sign up first)" /><button class="btn" type="submit">' + ic("i-plus") + "Add as Viewer</button></form>" +
        '<table class="tbl"><thead><tr><th>Person</th><th>Purchase roles</th><th>Status</th><th>Effective (incl. Inventory / QA)</th><th></th></tr></thead><tbody>' +
        mem.map(function (m) { return '<tr data-u="' + m.user_id + '"><td><b>' + esc(m.full_name || m.email) + '</b><div class="muted" style="font-size:12px">' + esc(m.email) + (m.is_owner ? " · owner" : "") + "</div></td><td>" + ["admin", "ceo", "accountant", "buyer", "viewer"].map(function (r) { return '<label class="rolecb"><input type="checkbox" value="' + r + '"' + ((m.roles || []).indexOf(r) >= 0 ? " checked" : "") + (m.is_owner && r === "admin" ? " disabled" : "") + " />" + PUR.ROLE_LABEL[r] + "</label>"; }).join("") +
          '</td><td><select class="in" style="width:auto" data-f="st"' + (m.is_owner ? " disabled" : "") + ">" + ["active", "pending", "removed"].map(function (x) { return "<option" + (m.status === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></td><td class=\"muted\" style=\"font-size:12px\">" + esc(((s.effective || {})[m.user_id] || []).map(function (r) { return PUR.ROLE_LABEL[r] || r; }).join(", ") || "none") + '</td><td><button class="btn btn--sm btn--primary" data-save>Save</button></td></tr>'; }).join("") + "</tbody></table></div>";
    }
    $("#main").innerHTML = h; wireOff($("#main"));
    $$("tr[data-u]").forEach(function (tr) {
      $("[data-save]", tr).addEventListener("click", function () {
        var rs = $$("input[type=checkbox]", tr).filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
        run("set_roles", { user_id: tr.dataset.u, roles: rs, status: $("[data-f=st]", tr).value }, "Set roles", "Roles saved");
      });
    });
    if ($("#addM")) $("#addM").addEventListener("submit", function (e) { e.preventDefault(); var em = $("#mE").value.trim(); if (!em) return; run("set_roles", { email: em, roles: ["viewer"], status: "active" }, "Add " + em, "Added — tick their roles and Save"); });
  }

  // ================= gate / boot =================
  var gateMode = "signin";
  function here() { return location.origin + location.pathname; }
  function gate(mode, info) {
    gateMode = mode || gateMode;
    $("#app").classList.add("hidden"); $("#gate").classList.remove("hidden");
    var msg = info ? '<div class="msg msg--' + (info.kind || "info") + '">' + esc(info.text) + "</div>" : "", h = "", me = (S() && S().me) || {};
    if (gateMode === "signin") h = "<h2>Sign in</h2><p>Same account as QA Document Control and Inventory.</p>" + msg + '<form id="gf" class="stack" style="gap:12px"><label class="f">Email<input class="in" id="gE" type="email" autocomplete="username" required /></label><label class="f">Password<input class="in" id="gP" type="password" autocomplete="current-password" required /></label><button class="btn btn--primary btn--block" type="submit">Sign in</button></form><div class="gate__links"><a data-mode="signup">Create an account</a><a data-mode="forgot">Forgot password?</a></div><div class="gate__switch"><a href="../">QA Document Control</a> · <a href="../inventory/">Inventory</a></div>';
    else if (gateMode === "signup") h = "<h2>Create an account</h2><p>After you confirm your email, an Admin gives you a Purchases role.</p>" + msg + '<form id="gf" class="stack" style="gap:12px"><label class="f">Full name<input class="in" id="gN" required /></label><label class="f">Email<input class="in" id="gE" type="email" required /></label><label class="f">Password (at least 8 characters)<input class="in" id="gP" type="password" minlength="8" required /></label><button class="btn btn--primary btn--block" type="submit">Create account</button></form><div class="gate__links"><a data-mode="signin">Back to sign in</a></div>';
    else if (gateMode === "forgot") h = "<h2>Reset password</h2>" + msg + '<form id="gf" class="stack" style="gap:12px"><label class="f">Email<input class="in" id="gE" type="email" required /></label><button class="btn btn--primary btn--block" type="submit">Send reset link</button></form><div class="gate__links"><a data-mode="signin">Back to sign in</a></div>';
    else if (gateMode === "setpw") h = "<h2>Set a new password</h2>" + msg + '<form id="gf" class="stack" style="gap:12px"><label class="f">New password<input class="in" id="gP" type="password" minlength="8" required /></label><button class="btn btn--primary btn--block" type="submit">Save password</button></form>';
    else h = "<h2>" + (gateMode === "unconfirmed" ? "Confirm your email" : "Waiting for a Purchases role") + "</h2><p>" + (gateMode === "unconfirmed" ? "Open the confirmation link we emailed you, then sign in again." : "You're signed in as " + esc(me.email || "") + ". An Admin gives you a Purchases role (Buyer, Accountant, CEO or Viewer) on Roles & access; Inventory and QA roles also give access.") + "</p>" + msg + '<button class="btn btn--primary btn--block" id="gReload">Check again</button><button class="btn btn--block" id="gOut">Sign out</button>';
    $("#gateBody").innerHTML = h;
    $$("[data-mode]").forEach(function (a) { a.addEventListener("click", function () { gate(a.dataset.mode); }); });
    if ($("#gReload")) $("#gReload").addEventListener("click", start);
    if ($("#gOut")) $("#gOut").addEventListener("click", async function () { await PUR.signOut(); gate("signin"); });
    var f = $("#gf");
    if (f) f.addEventListener("submit", async function (e) {
      e.preventDefault(); var btn = $("button[type=submit]", f); btn.disabled = true;
      try {
        if (gateMode === "signin") { await PUR.signIn($("#gE").value.trim(), $("#gP").value); await start(); }
        else if (gateMode === "signup") { await PUR.signUp($("#gE").value.trim(), $("#gP").value, $("#gN").value.trim(), here()); gate("signin", { kind: "ok", text: "Check your email to confirm your account, then sign in." }); }
        else if (gateMode === "forgot") { await PUR.reset($("#gE").value.trim(), here()); gate("signin", { kind: "ok", text: "If that email has an account, a reset link is on its way." }); }
        else if (gateMode === "setpw") { await PUR.setPassword($("#gP").value); history.replaceState(null, "", here()); await start(); }
      } catch (er) { gate(gateMode, { kind: "err", text: /Invalid login/i.test(er.message) ? "Wrong email or password." : er.message }); }
    });
  }

  function render() {
    var s = S();
    if (!s || !s.me) return;
    if (!s.me.can || !s.me.can.view) { gate(s.me.confirmed === false ? "unconfirmed" : "pending"); return; }
    $("#gate").classList.add("hidden"); $("#app").classList.remove("hidden");
    header();
    var r = route();
    if (r.v === "board") viewBoard();
    else if (r.v === "new") viewEdit(null);
    else if (r.v === "edit") viewEdit(r.q.id);
    else if (r.v === "po") viewPO(r.q.id);
    else if (r.v === "vendors") viewVendors();
    else if (r.v === "vendor") viewVendor(r.q.id);
    else if (r.v === "alerts") viewAlerts();
    else if (r.v === "reports") viewReports();
    else if (r.v === "roles") viewRoles();
    else viewBoard();
  }
  window.addEventListener("hashchange", function () { if (route().v === "new") form = null; render(); window.scrollTo(0, 0); });
  var lastRenderSig = "";
  PUR.on(function () {
    if (!S() || !S().me) return;
    if ($("#app").classList.contains("hidden")) return;
    pill(); header();
    // re-render the page when data changed and the user is not typing in a form or a dialog
    var sig = (S().loadedAt || "") + "|" + PUR.outbox.length + "|" + PUR.issues.length;
    var typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (sig !== lastRenderSig && !$("#dlg").open && !typing && ["new", "edit"].indexOf(route().v) < 0) { lastRenderSig = sig; render(); }
  });

  async function start() {
    var cached = await PUR.loadCache();
    if (cached && cached.me && cached.me.can && cached.me.can.view) render();
    var sess = await PUR.session();
    if (!sess) {
      if (cached && cached.me && !navigator.onLine) { PUR.state.online = false; render(); toast("Offline — showing this device's copy.", ""); return; }
      gate("signin"); return;
    }
    if (/type=recovery/.test(location.hash)) { gate("setpw"); return; }
    try { await PUR.sync({ again: true }); if (PUR.state.error && !cached) throw new Error(PUR.state.error); }
    catch (e) { if (!cached) { gate("signin", { kind: "err", text: e.message }); return; } }
    if (!S() || !S().me) { if (!navigator.onLine) { $("#main").innerHTML = '<div class="empty">Offline and nothing saved on this device yet. Connect once to load purchases.</div>'; $("#app").classList.remove("hidden"); return; } gate("signin"); return; }
    render();
  }
  $("#btnOut").addEventListener("click", async function () {
    if (PUR.outbox.length && !confirm(PUR.outbox.length + " change(s) have not synced yet and will be lost. Sign out anyway?")) return;
    await PUR.signOut(); gate("signin");
  });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) navigator.serviceWorker.register("sw.js").catch(function () {});
  window.PURAPP = { render: render, waText: waText };
  start();
})();
