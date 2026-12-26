/* QA · Incoming receipts — the QA receipt gate. Every supplier receipt recorded in Inventory waits here until QA passes
   (all or part) or rejects it; only the passed quantity is posted to stock. Uses the QA app's own roles
   (public.profiles: viewer reads, editor/admin decide) and the same sign-in (storage key "mru-qa-auth").
   Every decision is checked again by the database (inv_qa_decide). */
(function () {
  "use strict";
  var CFG = window.QA_CONFIG || {};
  var sb = window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "mru-qa-auth" } });
  var D = null, ui = { filter: "all", q: "" }, loads = 0;
  var ROLE = { viewer: "QA Viewer", editor: "QA Editor", admin: "QA Admin" };
  var ST = { awaiting_qa: ["Awaiting QA", "#7B2CBF"], passed: ["Passed", "#2E7D32"], partial: ["Partly passed", "#E07800"], rejected: ["Rejected", "#D32F2F"], cancelled: ["Withdrawn", "#78909C"] };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ic(id) { return '<svg class="ic"><use href="#' + id + '"/></svg>'; }
  function n(x) { return Number(x) || 0; }
  function r3(x) { return Math.round(n(x) * 1000) / 1000; }
  function nf(x, m) { return n(x).toLocaleString("en-NG", { maximumFractionDigits: m == null ? 3 : m }); }
  function fq(q, u) { q = r3(q); if (u === "crate") return nf(q) + (Math.abs(q) === 1 ? " crate" : " crates"); if (q !== 0 && Math.abs(q) < 1) return nf(q * 1000, 0) + " g"; return nf(q) + " kg"; }
  function lagos(ts) { return ts ? new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ts)) : ""; }
  function day(d) { return d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—"; }
  function lagosDay(ts) { return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(ts)); }
  function chip(t, c) { return '<span class="chip" style="--c:' + c + '">' + esc(t) + "</span>"; }
  function stChip(s) { var x = ST[s] || [s, "#607D8B"]; return chip(x[0], x[1]); }
  function who(s) { return String(s || "").replace(/ \(.*\)$/, ""); }
  function toast(msg, kind) { var t = $("#toast"); t.className = "toast" + (kind ? " toast--" + kind : ""); t.textContent = msg; clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.add("hidden"); }, kind === "err" ? 9000 : 4500); }
  function friendly(e) { return (e && e.message ? e.message : String(e)).replace(/^ERROR:\s*/, ""); }
  function dlg(title, html, onMount) { var d = $("#dlg"); $("#dlgTitle").textContent = title; $("#dlgBody").innerHTML = html; if (!d.open) d.showModal(); if (onMount) onMount($("#dlgBody")); }
  function closeDlg() { var d = $("#dlg"); if (d.open) d.close(); }
  $("#dlgX").addEventListener("click", closeDlg);
  async function busy(btn, fn) { if (btn) { btn.disabled = true; var t = btn.innerHTML; btn.innerHTML = "Working…"; } try { return await fn(); } finally { if (btn) { btn.disabled = false; btn.innerHTML = t; } } }
  function expChip(d, today) {
    if (!d) return '<span class="muted">no expiry</span>';
    var left = Math.round((new Date(d + "T12:00:00Z") - new Date(today + "T12:00:00Z")) / 864e5);
    return day(d) + " " + chip(left < 0 ? "expired" : left === 0 ? "today" : left + "d", left < 0 ? "#D32F2F" : left <= 3 ? "#C2185B" : "#2E7D32");
  }
  function kpi(label, v, sub, color, icon) {
    return '<div class="kpi" style="--c:' + color + ';cursor:default"><div class="kpi__top"><span class="kpi__label">' + esc(label) + '</span><span class="kpi__ic">' + ic(icon) + '</span></div><div class="kpi__v">' + v + '</div><div class="kpi__s">' + esc(sub) + "</div></div>";
  }

  async function load() {
    var s = (await sb.auth.getSession()).data.session;
    if (!s) return { access: "signin" };
    var p = await sb.from("profiles").select("full_name,email,role").eq("id", s.user.id).maybeSingle();
    var prof = p.data || { email: s.user.email, role: "pending" };
    if (!ROLE[prof.role]) return { access: "pending", prof: prof };
    var r = await sb.rpc("inv_qa_receipts", { p_days: 60 });
    if (r.error) throw r.error;
    return { access: "ok", prof: prof, data: r.data };
  }

  function view() {
    var d = D.data, rs = d.receipts || [], t = d.today, can = d.can_decide;
    var wait = rs.filter(function (r) { return r.status === "awaiting_qa"; }), done = rs.filter(function (r) { return r.status !== "awaiting_qa"; });
    var todayDone = done.filter(function (r) { return r.decided_at && lagosDay(r.decided_at) === t; });
    var q = ui.q.trim().toLowerCase();
    var list = done.filter(function (r) { return (ui.filter === "all" || r.status === ui.filter) && (!q || (r.code + " " + r.product + " " + r.supplier + " " + r.lot).toLowerCase().indexOf(q) >= 0); });
    return '<div class="ph"><div class="ph__ic">' + ic("i-shield") + '</div><div><h1>Incoming receipts</h1><p>Every supplier receipt recorded in Inventory is held here until QA decides. Only the quantity you pass is added to stock (batch and location as recorded); rejected quantity never enters stock and is logged.' + (can ? "" : " <b>You can view; a QA Editor or QA Admin decides.</b>") + "</p></div></div>" +
      (wait.length ? '<div class="banners"><div class="banner banner--violet">' + ic("i-clock") + "<span><b>" + wait.length + " receipt" + (wait.length > 1 ? "s" : "") + " waiting for QA.</b> The stock is on hold in Inventory until you pass or reject it.</span></div></div>" : "") +
      '<div class="kpis" style="grid-template-columns:repeat(4,1fr)">' +
        kpi("Awaiting QA", nf(wait.length, 0), wait.length ? "oldest " + lagos(wait.slice().sort(function (a, b) { return a.created_at < b.created_at ? -1 : 1; })[0].created_at) : "nothing waiting", wait.length ? "#7B2CBF" : "#2E7D32", "i-clock") +
        kpi("Passed today", nf(todayDone.filter(function (r) { return r.status === "passed"; }).length, 0), "fully passed", "#2E7D32", "i-check") +
        kpi("Partly passed today", nf(todayDone.filter(function (r) { return r.status === "partial"; }).length, 0), "part rejected", "#E07800", "i-scale") +
        kpi("Rejected today", nf(todayDone.filter(function (r) { return r.status === "rejected"; }).length, 0), "never entered stock", "#D32F2F", "i-ban") +
      "</div>" +
      '<div class="panel" style="border-top:4px solid #7B2CBF;margin-bottom:16px"><div class="panel__h">' + ic("i-clock") + "Awaiting QA<small>" + wait.length + "</small></div>" +
      (wait.length ? '<table class="tbl" id="wT"><thead><tr><th>Receipt</th><th>Product</th><th class="r">Quantity</th><th>To location</th><th>Lot · supplier</th><th>Dates</th><th>Recorded by</th>' + (can ? '<th class="r">QA decision</th>' : "") + "</tr></thead><tbody>" +
        wait.map(function (r) {
          return '<tr><td class="mono"><b>' + esc(r.code) + "</b></td><td><b>" + esc(r.product) + '</b><div><span class="cat" style="--c:' + esc(r.color) + '"><i></i>' + esc(r.category) + '</span></div></td><td class="r num"><b>' + esc(fq(r.qty, r.unit)) + "</b></td><td>" + esc(r.location) +
            '</td><td><span class="mono">' + esc(r.lot) + "</span>" + (r.supplier ? '<div class="muted">' + esc(r.supplier) + "</div>" : "") + "</td><td>" + (r.production_date ? '<div class="muted">prod. ' + day(r.production_date) + "</div>" : "") + expChip(r.expiry_date, t) +
            "</td><td>" + esc(who(r.created_by)) + '<div class="muted">' + esc(lagos(r.created_at)) + "</div>" + (r.note ? '<div class="muted">' + esc(r.note) + "</div>" : "") + "</td>" +
            (can ? '<td><div class="rbtns"><button class="btn btn--ok btn--sm" data-pass="' + r.id + '">' + ic("i-check") + 'Pass all</button><button class="btn btn--sm" data-dec="' + r.id + '">Partial / reject…</button></div></td>' : "") + "</tr>";
        }).join("") + "</tbody></table>" : '<div class="empty">No receipts waiting. New Stock In records from Inventory appear here.</div>') + "</div>" +
      '<div class="panel"><div class="panel__h">' + ic("i-log") + "Decisions · last 60 days<small>" + done.length + "</small></div>" +
      '<div class="tools"><div class="seg" style="margin:0">' + [["all", "All"], ["passed", "Passed"], ["partial", "Partly passed"], ["rejected", "Rejected"], ["cancelled", "Withdrawn"]].map(function (s) { return '<button data-f="' + s[0] + '" class="' + (ui.filter === s[0] ? "on" : "") + '">' + s[1] + "</button>"; }).join("") + '</div><input class="in grow" id="dQ" placeholder="Search receipt, product, supplier, lot…" value="' + esc(ui.q) + '" /></div>' +
      (list.length ? '<div class="tblwrap" style="max-height:520px"><table class="tbl"><thead><tr><th>Receipt</th><th>Product</th><th class="r">Received</th><th class="r">Passed</th><th class="r">Rejected</th><th>Status</th><th>Reason · QA note</th><th>Decided</th></tr></thead><tbody>' +
        list.map(function (r) {
          return '<tr><td class="mono">' + esc(r.code) + "</td><td><b>" + esc(r.product) + '</b><div class="muted">' + esc(r.location) + " · lot " + esc(r.lot) + '</div></td><td class="r num">' + esc(fq(r.qty, r.unit)) + '</td><td class="r num pos">' + (n(r.passed_qty) ? esc(fq(r.passed_qty, r.unit)) : "—") + '</td><td class="r num' + (n(r.rejected_qty) ? " neg" : "") + '">' + (n(r.rejected_qty) ? esc(fq(r.rejected_qty, r.unit)) : "—") +
            "</td><td>" + stChip(r.status) + "</td><td>" + esc(r.reason) + (r.qa_note ? '<div class="muted">' + esc(r.qa_note) + "</div>" : "") + "</td><td>" + esc(who(r.decided_by)) + '<div class="muted">' + esc(lagos(r.decided_at)) + "</div></td></tr>";
        }).join("") + "</tbody></table></div>" : '<div class="empty">No decisions match.</div>') + "</div>";
  }
  function after() {
    $$("[data-f]").forEach(function (b) { b.addEventListener("click", function () { ui.filter = b.dataset.f; paint(); }); });
    var q = $("#dQ"); if (q) q.addEventListener("change", function () { ui.q = q.value; paint(); });
    $$("[data-pass]").forEach(function (b) { b.addEventListener("click", function () { var r = find(+b.dataset.pass); decideDialog(r, "pass"); }); });
    $$("[data-dec]").forEach(function (b) { b.addEventListener("click", function () { decideDialog(find(+b.dataset.dec), "partial"); }); });
  }
  function find(id) { return D.data.receipts.filter(function (r) { return r.id === id; })[0]; }
  function decideDialog(r, mode) {
    if (!r) return;
    dlg("QA decision · " + r.code,
      '<div class="detail"><div><b>Product</b>' + esc(r.product) + "</div><div><b>Received</b>" + esc(fq(r.qty, r.unit)) + "</div><div><b>Location</b>" + esc(r.location) + "</div><div><b>Lot</b>" + esc(r.lot) + "</div>" +
      "<div><b>Supplier</b>" + esc(r.supplier || "—") + "</div><div><b>Production</b>" + day(r.production_date) + "</div><div><b>Expiry</b>" + day(r.expiry_date) + "</div><div><b>Recorded by</b>" + esc(who(r.created_by)) + "</div></div>" +
      '<div class="choice"><label style="--c:#2E7D32"><input type="radio" name="qd" value="pass"' + (mode === "pass" ? " checked" : "") + " /> Pass all</label>" +
      '<label style="--c:#E07800"><input type="radio" name="qd" value="partial"' + (mode === "partial" ? " checked" : "") + " /> Pass part</label>" +
      '<label style="--c:#D32F2F"><input type="radio" name="qd" value="reject" /> Reject all</label></div>' +
      '<div class="form" style="grid-template-columns:1fr 2fr"><label class="f" id="qdQw">Quantity passed <span class="hint">(' + (r.unit === "crate" ? "crates" : "kg") + ", of " + esc(fq(r.qty, r.unit)) + ')</span><input class="in num" id="qdQ" type="number" min="0" step="' + (r.unit === "crate" ? "1" : "0.001") + '" max="' + r3(r.qty) + '" /><span class="hint" id="qdQH"></span></label>' +
      '<label class="f">Reason <span class="hint" id="qdRH"></span><input class="in" id="qdR" maxlength="300" placeholder="e.g. 9 °C on arrival, off-colour, packaging damaged" /></label>' +
      '<label class="f span3">QA note <span class="hint">(optional — checks done: temperature, colour, smell, packaging, documents)</span><input class="in" id="qdN" maxlength="500" /></label></div>' +
      '<div class="formfoot"><button class="btn btn--primary" id="qdGo">' + ic("i-shield") + 'Record decision</button><button class="btn" id="qdX">Cancel</button><span class="hint" id="qdSum"></span></div>', function (b) {
        function mode_() { return ($("input[name=qd]:checked", b) || {}).value; }
        function sync(modeChanged) {
          var m = mode_(), q = $("#qdQ", b);
          $("#qdQw", b).style.display = m === "partial" ? "" : "none";
          if (modeChanged) q.value = m === "pass" ? r3(r.qty) : m === "reject" ? 0 : "";
          var pq = m === "pass" ? r3(r.qty) : m === "reject" ? 0 : r3(q.value), rq = r3(r.qty - pq);
          $("#qdRH", b).textContent = m === "pass" ? "(optional)" : "(required)";
          $("#qdQH", b).textContent = m === "partial" && q.value !== "" ? "rejected: " + fq(rq, r.unit) : "";
          $("#qdSum", b).innerHTML = m === "pass" ? "Adds <b>" + esc(fq(r.qty, r.unit)) + "</b> to stock at " + esc(r.location) + "." : m === "reject" ? "Nothing is added to stock; <b>" + esc(fq(r.qty, r.unit)) + "</b> logged as rejected." : (q.value === "" ? "Enter the quantity that passes." : "Adds <b>" + esc(fq(pq, r.unit)) + "</b> to stock; <b>" + esc(fq(rq, r.unit)) + "</b> rejected.");
        }
        $$("input[name=qd]", b).forEach(function (x) { x.addEventListener("change", function () { sync(true); }); });
        $("#qdQ", b).addEventListener("input", function () { sync(false); });
        sync(true);
        $("#qdX", b).addEventListener("click", closeDlg);
        $("#qdGo", b).addEventListener("click", function (e) {
          busy(e.currentTarget, async function () {
            var m = mode_(), pq = m === "pass" ? null : m === "reject" ? 0 : $("#qdQ", b).value === "" ? NaN : +$("#qdQ", b).value;
            if (m === "partial" && !(pq > 0 && pq < n(r.qty))) { toast("Enter a passed quantity above 0 and below " + fq(r.qty, r.unit) + " (or choose Pass all / Reject all).", "err"); return; }
            var res = await sb.rpc("inv_qa_decide", { p_id: r.id, p_pass_qty: pq, p_reason: $("#qdR", b).value, p_qa_note: $("#qdN", b).value });
            if (res.error) { toast(friendly(res.error), "err"); return; }
            closeDlg();
            var x = res.data;
            toast(x.status === "passed" ? r.code + " passed: " + fq(x.passed, r.unit) + " " + r.product + " added to stock." : x.status === "rejected" ? r.code + " rejected: nothing added to stock." : r.code + ": " + fq(x.passed, r.unit) + " passed into stock, " + fq(x.rejected, r.unit) + " rejected.", x.status === "rejected" ? "err" : "ok");
            await reload();
          });
        });
      });
  }
  function paint() {
    var m = $("#main");
    try { m.innerHTML = view(); after(); } catch (e) { console.error(e); m.innerHTML = '<div class="panel"><div class="msg msg--err">' + esc(friendly(e)) + "</div></div>"; }
  }
  function gate(mode, info) {
    $("#app").classList.add("hidden"); $("#gate").classList.remove("hidden");
    var msg = info ? '<div class="msg msg--' + (info.kind || "info") + '">' + esc(info.text) + "</div>" : "", h;
    if (mode === "pending") {
      h = "<h2>No QA access</h2><p>You are signed in as " + esc((D && D.prof && D.prof.email) || "") + ". Incoming receipts are for approved QA staff (QA Viewer, Editor or Admin). Ask the QA Admin to approve you in QA Document Control.</p>" + msg +
        '<button class="btn btn--primary btn--block" id="gR">Check again</button><button class="btn btn--block" id="gO">Sign out</button><div class="gate__switch"><a href="../">Go to QA Document Control</a></div>';
    } else {
      h = "<h2>Sign in</h2><p>Use your QA Document Control account.</p>" + msg + '<form id="gf" class="stack" style="gap:12px"><label class="f">Email<input class="in" id="gE" type="email" autocomplete="username" required /></label>' +
        '<label class="f">Password<input class="in" id="gP" type="password" autocomplete="current-password" required /></label><button class="btn btn--primary btn--block" type="submit">Sign in</button></form>' +
        '<div class="gate__switch"><a href="../">Create an account or reset your password in QA Document Control</a></div>';
    }
    $("#gateBody").innerHTML = h;
    var f = $("#gf");
    if (f) f.addEventListener("submit", async function (e) {
      e.preventDefault(); var btn = $("button[type=submit]", f); btn.disabled = true;
      var r = await sb.auth.signInWithPassword({ email: $("#gE").value.trim(), password: $("#gP").value });
      btn.disabled = false;
      if (r.error) { gate("signin", { kind: "err", text: friendly(r.error) }); return; }
      await reload();
    });
    var gr = $("#gR"); if (gr) gr.addEventListener("click", function () { reload(); });
    var go = $("#gO"); if (go) go.addEventListener("click", async function () { await sb.auth.signOut(); gate("signin"); });
  }
  async function reload() {
    try {
      D = await load();
      if (D.access !== "ok") { gate(D.access); return; }
      $("#gate").classList.add("hidden"); $("#app").classList.remove("hidden");
      $("#whoName").textContent = D.prof.full_name || D.prof.email;
      $("#whoRole").textContent = ROLE[D.prof.role] || D.prof.role;
      $("#footInfo").textContent = "Signed in as " + D.prof.email + " · Lagos time (WAT) · decisions are permanent and logged in Inventory’s activity log";
      paint(); loads++;
    } catch (e) {
      if (/JWT|401|not authenticated/i.test(friendly(e))) { gate("signin", { kind: "info", text: "Your session ended. Sign in again." }); return; }
      $("#gate").classList.add("hidden"); $("#app").classList.remove("hidden");
      $("#main").innerHTML = '<div class="panel"><div class="msg msg--err">' + esc(friendly(e)) + "</div></div>";
    }
  }
  $("#btnOut").addEventListener("click", async function () { await sb.auth.signOut(); D = null; gate("signin"); });
  $("#btnRefresh").addEventListener("click", function (e) { busy(e.currentTarget, reload); });
  setInterval(function () { if (D && D.access === "ok" && !$("#dlg").open) reload(); }, 90000);
  reload();
  window.__qar = { get D() { return D; }, get loads() { return loads; }, reload: reload };
})();
