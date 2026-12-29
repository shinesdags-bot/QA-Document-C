/* Street Suya — app shell: boot, sign-in, PIN lock, header, routing, helpers, POS. Other screens are in views.js. */
(function () {
  "use strict";
  var SS = window.SS, CFG = window.SUYA_CONFIG;
  var store, S = window.APP = {
    profile: null, actor: null, branch: null, view: "pos", cart: [], discount: null, posCat: null, lastActive: Date.now(), viewState: {}
  };
  var F = ["admin", "ceo", "accountant"];
  function with_(x) { return F.concat(x); }
  /* screens and who opens them: one definition (logic.js SS.SCREENS), also used by the Roles & access matrix */
  var SC = SS.SCREENS;
  var VIEWS = [
    ["pos", "🍢 POS", SC.pos],
    ["desk", "🗂️ Manager's Desk", SC.desk],
    ["inventory", "📦 Inventory", SC.inventory],
    ["purchases", "🚚 Purchases", SC.purchases],
    ["transfers", "🔁 Transfers", SC.transfers],
    ["customers", "💳 Customers", SC.customers],
    ["expenses", "🧾 Expenses", SC.expenses],
    ["finance", "💰 Finance", SC.finance],
    ["reports", "📑 Reports", SC.reports],
    ["ceo", "📊 CEO", SC.ceo],
    ["qa", "✅ QA", SC.qa],
    ["menu", "📋 Menu", SC.menu],
    ["staff", "👥 Staff", SC.staff],
    ["access", "🔐 Roles & access", SC.access, "hidden"],   // opened from Manager's Desk / Staff
    ["alerts", "🔔 Alerts", SC.alerts, "hidden"],   // opened from the bell
    ["summaries", "🌙 Daily summaries", SC.summaries, "hidden"]   // v1.5: opened from the CEO screen / the nightly alert
  ];
  var ROLE_LABEL = { admin: "Admin", ceo: "CEO", accountant: "Accountant", manager: "Manager", supervisor: "Supervisor", cashier: "Cashier",
    qa_manager: "QA Manager", qa_assistant: "QA Assistant", customer_rep: "Customer Rep", inventory_officer: "Inventory Officer", purchaser: "Purchaser" };
  function isFull(r) { return F.indexOf(r && r.role !== undefined ? r.role : r) >= 0; }
  var PALETTE = ["#E11D2E", "#7C3AED", "#0EA5E9", "#16A34A", "#EA580C", "#DB2777", "#0F766E", "#CA8A04", "#4F46E5", "#9333EA"];

  /* ================= helpers ================= */
  function esc(s) { return s == null ? "" : String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function N(n) { return SS.naira(n); }
  function role() { return S.actor ? S.actor.role : null; }
  function can(roles) { return !!S.actor && roles.indexOf(S.actor.role) >= 0; }
  function isLight(c) { c = (c || "").replace("#", ""); if (c.length !== 6) return false; var r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16); return (r * 299 + g * 587 + b * 114) / 1000 > 170; }
  function initials(n) { return (n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0].toUpperCase(); }).join(""); }
  function colourFor(m) { if (m.colour) return m.colour; var h = 0; (m.id || "").split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return PALETTE[h % PALETTE.length]; }
  function memberName(id) { var m = id && store.get("members", id); return m ? (m.full_name || m.email || "Staff") : (id ? "Staff" : ""); }
  function branchName(id) { var b = id && store.get("branches", id); return b ? b.name : (id || ""); }
  function ing(id) { return store.get("ingredients", id) || { id: id, name: id, unit: "" }; }
  function today() { return SS.lagosDay(); }
  function nowIso() { return new Date().toISOString(); }
  function fmtTime(iso) { return iso ? SS.lagosTime(iso) : ""; }
  function fmtDate(day) { if (!day) return ""; var d = new Date(day + "T12:00:00Z"); return d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" }); }
  function fmtDT(iso) { return iso ? new Date(iso).toLocaleString("en-GB", { timeZone: SS.TZ, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""; }
  function toast(msg, kind) {
    var t = document.createElement("div"); t.className = "toast " + (kind || ""); t.textContent = msg; $("#toasts").appendChild(t);
    setTimeout(function () { t.remove(); }, kind === "err" ? 5200 : 2800);
  }
  function modal(title, body, foot, cls) {
    closeModal();
    var o = document.createElement("div"); o.className = "overlay"; o.id = "overlay";
    o.innerHTML = '<div class="modal ' + (cls || "") + '"><div class="modal-h"><h3>' + title + '</h3><button class="x" data-act="close-modal" aria-label="Close">✕</button></div>' +
      '<div class="modal-b">' + body + "</div>" + (foot ? '<div class="modal-f">' + foot + "</div>" : "") + "</div>";
    document.body.appendChild(o);
    var f = o.querySelector("input:not([type=hidden]):not([readonly]),select,textarea"); if (f && !o.querySelector("[data-nofocus]")) setTimeout(function () { try { f.focus(); } catch (e) {} }, 30);
    return o;
  }
  function closeModal() { var o = $("#overlay"); if (o) o.remove(); }
  function val(sel, el) { var e = $(sel, el || document); return e ? e.value : ""; }
  function num(sel, el) { var v = val(sel, el); return v === "" ? null : +v; }
  async function write(changes) { return store.write(changes, S.actor && S.actor.id); }
  function act(kind, text, ref, branch) {
    return { table: "activity", row: { id: SS.uuid(), branch_id: branch === undefined ? S.branch : branch, at: nowIso(), kind: kind, text: text, ref_id: ref || null } };
  }
  function nextNumber(prefix) {
    var dev = store.getMeta("device"); dev.seq = (dev.seq || 0) + 1; store.setMeta("device", dev);
    var d = today().replace(/-/g, "").slice(2);
    return prefix + "-" + d + "-" + dev.short + String(dev.seq).padStart(4, "0");
  }
  async function hashPin(pin, memberId) {
    var enc = new TextEncoder();
    var key = await crypto.subtle.importKey("raw", enc.encode(String(pin)), "PBKDF2", false, ["deriveBits"]);
    var bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode("street-suya:" + memberId), iterations: 60000, hash: "SHA-256" }, key, 256);
    return "pbkdf2$" + Array.prototype.map.call(new Uint8Array(bits), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }
  function allBranches() { return store.all("branches").sort(function (a, b) { return a.sort - b.sort; }); }
  function allowedBranches(m) { m = m || S.actor; if (!m) return []; var all = allBranches(); if (isFull(m) || m.role === "qa_manager") return all; /* v1.6: QA Manager works in every branch (QA + purchase money) */ var l = m.branches || (m.branch_id ? [m.branch_id] : []); return all.filter(function (b) { return l.indexOf(b.id) >= 0; }); }
  function branchesVisible() { return allowedBranches(S.actor); }
  function worksAt(m, b) { return isFull(m) || (m.branches || []).indexOf(b) >= 0 || m.branch_id === b; }
  function staffOfBranch(b) {
    return store.all("members", function (m) { return m.status === "active" && worksAt(m, b); })
      .sort(function (x, y) { return (isFull(x) ? 0 : 1) - (isFull(y) ? 0 : 1) || (x.full_name || "").localeCompare(y.full_name || ""); });
  }
  /* approvers for a void / discount at branch b: Admin/CEO/Accountant, managers and supervisors who work there (with a PIN) */
  function managersOf(b) { return store.all("members", function (m) { return m.status === "active" && m.pin_hash && (isFull(m) || ((m.role === "manager" || m.role === "supervisor") && worksAt(m, b))); }); }
  function limits() { var s = store.get("settings", "limits"); return Object.assign({ supervisor_discount_pct: 10, supervisor_discount_max: 5000, supervisor_void_max: 20000, offline_redeem_cap: 20000, offline_balance_max_age_h: 24 }, (s && s.value) || {}); }

  window.UI = { esc: esc, $: $, $$: $$, N: N, role: role, can: can, isLight: isLight, initials: initials, colourFor: colourFor, memberName: memberName,
    branchName: branchName, ing: ing, today: today, nowIso: nowIso, fmtTime: fmtTime, fmtDate: fmtDate, fmtDT: fmtDT, toast: toast, modal: modal,
    closeModal: closeModal, val: val, num: num, write: write, act: act, nextNumber: nextNumber, hashPin: hashPin, branchesVisible: branchesVisible,
    staffOfBranch: staffOfBranch, managersOf: managersOf, ROLE_LABEL: ROLE_LABEL, isFull: isFull, F: F, allBranches: allBranches, allowedBranches: allowedBranches, worksAt: worksAt, limits: limits, VIEWS: VIEWS, PALETTE: PALETTE, askManager: askManager, render: render,
    printHtml: printHtml, receiptHtml: receiptHtml, go: go, store: function () { return store; },
    myAlerts: myAlerts, unreadCount: unreadCount, alertRows: alertRows, markRead: markRead, drawBell: drawBell, itemsMap: itemsMap, branchOnHand: branchOnHand, is86: is86, photoSrc: photoSrc };

  /* ================= boot ================= */
  async function boot() {
    store = window.SuyaStore.make();
    await store.open();
    window.STORE = store;
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(function () {});
    store.on(onStatus);
    document.addEventListener("click", onClick);
    document.addEventListener("input", function (e) { var a = e.target.getAttribute && e.target.getAttribute("data-input"); if (a && INPUT[a]) INPUT[a](e.target, e); });
    document.addEventListener("change", function (e) { var a = e.target.getAttribute && e.target.getAttribute("data-change"); if (a && CHANGE[a]) CHANGE[a](e.target, e); });
    ["pointerdown", "keydown"].forEach(function (ev) { document.addEventListener(ev, function () { S.lastActive = Date.now(); }, true); });
    setInterval(function () { if (S.actor && Date.now() - S.lastActive > 20 * 60000 && !S.cart.length) lock("Locked after 20 minutes idle."); }, 30000);
    window.addEventListener("hashchange", function () { var v = (location.hash || "").slice(1).split("?")[0]; if (v && v !== S.view) { S.view = v; render(); } });
    S.profile = store.getMeta("profile") || null;
    await refreshProfile();
    route();
  }
  async function refreshProfile() {
    if (!navigator.onLine) return;
    var sess = await store.session();
    if (!sess) {
      // a stored session that could not be refreshed (flaky network) keeps the cached profile: the device keeps working offline
      var raw = null; try { raw = localStorage.getItem(CFG.storageKey); } catch (e) {}
      if (!raw) S.profile = null;
      return;
    }
    try {
      var j = await store.join();
      S.profile = { user_id: sess.user.id, email: sess.user.email, member: j.member, has_pin: j.has_pin, confirmed: j.confirmed, at: nowIso() };
      await store.setMeta("profile", S.profile);
    } catch (e) { console.warn("join failed", e); }
  }
  function route() {
    var p = S.profile;
    if (!p) return signInScreen();
    if (!p.confirmed) return messageScreen("Confirm your email", "We sent a confirmation link to <b>" + esc(p.email) + "</b>. Open it, then come back here.", true);
    var m = p.member || {};
    if (m.status === "removed") return messageScreen("Access removed", "Your Street Suya access was removed. Ask the CEO if this is a mistake.", true);
    if (m.status !== "active") return messageScreen("Waiting for approval", "Thanks, <b>" + esc(p.email) + "</b>. The CEO or your branch manager will approve your Street Suya account and give you a role. Tap <b>Check again</b> once they have.", true);
    var devB = store.getMeta("branch");
    var okB = isFull(m) ? null : (m.branches || []);
    S.branch = devB && (!okB || okB.indexOf(devB) >= 0) ? devB : (okB && okB[0]) || m.branch_id || devB || "utako";
    if (navigator.onLine) store.sync().then(function () { if (!S.actor) lockScreen(); });
    lockScreen();
  }

  /* ================= sign-in ================= */
  /* v1.6.2: Meats 'R' Us shared chrome. All-apps button (-> /apps/ launcher) and the XPLICITDAGS developer credit.
     The credit shows on the sign-in / PIN screens and under every screen except the POS sale screen (never over the till). */
  var ALLAPPS_BTN = '<a class="mru-allapps" id="mruAllApps" href="../apps/" title="All Meats \'R\' Us apps" aria-label="All apps"><svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="2"/><circle cx="9" cy="3" r="2"/><circle cx="15" cy="3" r="2"/><circle cx="3" cy="9" r="2"/><circle cx="9" cy="9" r="2"/><circle cx="15" cy="9" r="2"/><circle cx="3" cy="15" r="2"/><circle cx="9" cy="15" r="2"/><circle cx="15" cy="15" r="2"/></svg></a>';
  var XD_CREDIT = '<footer class="xd-credit" aria-label="Developer credit"><div class="xd-credit__pill"><img src="xd-mark.png" alt="XD" width="192" height="116"><div><b>Built by XPLICITDAGS</b><small>Creator · Developer · Programmer</small></div></div></footer>';
  function gate(inner, cls) {
    /* v1.3: full-bleed night-grill hero behind the sign-in / PIN screens (img/vibe/hero-grill.webp, precached by sw.js) */
    document.getElementById("app").innerHTML = '<div class="gate hero-gate' + (cls ? " " + cls : "") + '"><div class="gate-card"><div class="gate-side"><div class="gs-top"><img src="logo.png" alt="Street Suya logo">' +
      '<div class="gs-kicker">Abuja · Utako · Garki</div><h1>Street Suya<br><span class="y">Grilled to fire.</span></h1><div class="gs-tag">Street Suya · Grilled to fire</div></div>' +
      '<div class="gs-bottom"><div class="gs-pill">🔥 Retail &amp; POS</div><div class="small">Works offline. Sales, stock and receipts keep going without internet and sync when you are back online.</div>' +
      '<div class="tiny gs-by">By Meats \'R\' Us — we\'ve got meat.</div></div></div><div class="gate-main">' + inner + "</div></div>" + XD_CREDIT + "</div>";
  }
  function signInScreen(mode) {
    mode = mode || "in";
    var off = !navigator.onLine;
    gate('<h2>' + (mode === "up" ? "Create your account" : mode === "reset" ? "Reset password" : "Sign in") + '</h2>' +
      '<p class="muted">' + (mode === "up" ? "Use your work email. The CEO or your manager approves new accounts." : "Same account as Meats 'R' Us QA and Inventory.") + "</p>" +
      (off ? '<div class="banner amber">You are offline. Sign in once with internet on this device; after that it works offline with your PIN.</div>' : "") +
      '<form id="authf" class="col" style="max-width:420px;margin-top:10px">' +
      (mode === "up" ? '<label class="f">Full name<input class="in" name="name" required autocomplete="name"></label>' : "") +
      '<label class="f">Email<input class="in" type="email" name="email" required autocomplete="username"></label>' +
      (mode !== "reset" ? '<label class="f">Password<input class="in" type="password" name="password" minlength="8" required autocomplete="' + (mode === "up" ? "new-password" : "current-password") + '"></label>' : "") +
      '<button class="btn red lg" type="submit"' + (off ? " disabled" : "") + ">" + (mode === "up" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in") + "</button>" +
      '<div id="autherr" class="small" style="color:var(--red-d)"></div>' +
      '<div class="row small">' + (mode !== "in" ? '<button type="button" class="btn link" data-act="auth-mode" data-mode="in">Back to sign in</button>' :
        '<button type="button" class="btn link" data-act="auth-mode" data-mode="up">New staff? Create account</button><span class="grow"></span><button type="button" class="btn link" data-act="auth-mode" data-mode="reset">Forgot password?</button>') +
      "</div></form>");
    $("#authf").addEventListener("submit", async function (e) {
      e.preventDefault();
      var fd = new FormData(e.target), em = (fd.get("email") || "").trim(), pw = fd.get("password");
      var btn = e.target.querySelector("button[type=submit]"); btn.disabled = true; $("#autherr").textContent = "";
      try {
        var r;
        var redirect = location.origin + location.pathname;
        if (mode === "up") r = await store.sb.auth.signUp({ email: em, password: pw, options: { data: { full_name: fd.get("name") }, emailRedirectTo: redirect } });
        else if (mode === "reset") r = await store.sb.auth.resetPasswordForEmail(em, { redirectTo: redirect });
        else r = await store.sb.auth.signInWithPassword({ email: em, password: pw });
        if (r.error) throw r.error;
        if (mode === "reset") { $("#autherr").style.color = "var(--green)"; $("#autherr").textContent = "If that email has an account, a reset link is on its way."; btn.disabled = false; return; }
        if (mode === "up" && !(r.data && r.data.session)) { messageScreen("Check your email", "We sent a confirmation link to <b>" + esc(em) + "</b>. Open it, then sign in here.", false); return; }
        await refreshProfile(); route();
      } catch (err) { $("#autherr").textContent = err.message || String(err); btn.disabled = false; }
    });
  }
  function messageScreen(title, html, withActions) {
    gate("<h2>" + title + '</h2><p class="mt">' + html + '</p><div class="row mt">' + (withActions ? '<button class="btn red" data-act="check-again">Check again</button>' : '<button class="btn red" data-act="auth-mode" data-mode="in">Sign in</button>') +
      '<button class="btn ghost" data-act="sign-out">Sign out</button></div>');
  }

  /* ================= PIN lock ================= */
  var pinState = { who: null, digits: "", first: null };
  function lockScreen(msg) {
    S.actor = null; closeModal();
    var me = S.profile.member, b = S.branch;
    var staff = staffOfBranch(b);
    if (!staff.some(function (x) { return x.id === me.id; })) staff.unshift(store.get("members", me.id) || me);
    var st = store.status();
    var lb = allowedBranches(me); if (!lb.length) lb = allBranches();
    var bsel = lb.length < 2 ? '<span class="branch-chip">📍 ' + esc(branchName(b)) + "</span>" :
      '<div class="seg">' + lb.map(function (x) { return '<button class="' + (x.id === b ? "on" : "") + '" data-act="lock-branch" data-id="' + x.id + '">📍 ' + esc(x.name) + "</button>"; }).join("") + "</div>";
    gate('<div class="row"><h2 class="grow">Who is using this till?</h2>' + bsel + "</div>" + '<div class="tiny muted mt8">This device is at <b>' + esc(branchName(b)) + "</b>. Sales, shifts and stock are recorded there.</div>" +
      (msg ? '<div class="banner blue mt">' + esc(msg) + "</div>" : "") +
      '<div class="small muted mt8">' + (st.online ? "Online" : "Offline") + (st.pending ? " · " + st.pending + " waiting to sync" : "") + " · Signed in on this device as " + esc(S.profile.email) + "</div>" +
      '<div class="staff-grid">' + staff.map(function (m) {
        var nopin = !m.pin_hash && m.id !== me.id;
        return '<button class="staff' + (nopin ? " nopin" : "") + (pinState.who === m.id ? " sel" : "") + '" data-act="pick-staff" data-id="' + esc(m.id) + '"' + (nopin ? " disabled title=\"No PIN set yet: sign in once as this person to set it\"" : "") + ">" +
          '<div class="avatar" style="background:' + colourFor(m) + '">' + esc(initials(m.full_name || m.email)) + "</div>" + esc(m.full_name || m.email) +
          '<div class="tiny muted">' + esc(ROLE_LABEL[m.role] || "") + (nopin ? " · no PIN yet" : "") + "</div></button>";
      }).join("") + "</div>" +
      '<div id="pinbox"></div>' +
      '<div class="row mt small"><span class="grow"></span><button class="btn link" data-act="sign-out">Sign out of this device</button></div>', "lock-dark");
    if (pinState.who) showPinPad();
  }
  function showPinPad() {
    var m = store.get("members", pinState.who) || (S.profile.member.id === pinState.who ? S.profile.member : null);
    if (!m) return;
    var setting = !m.pin_hash;
    var title = setting ? (pinState.first ? "Enter the same PIN again" : "Choose your 4-digit PIN") : "Enter PIN for " + esc(m.full_name || m.email);
    $("#pinbox").innerHTML = '<div class="center mt"><b>' + title + '</b><div class="pindots">' + [0, 1, 2, 3].map(function (i) { return '<i class="' + (i < pinState.digits.length ? "on" : "") + '"></i>'; }).join("") +
      '</div><div id="pinerr" class="small" style="color:var(--red-d);min-height:20px;margin-top:6px"></div><div class="pinpad">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (d) { return '<button data-act="pin-digit" data-d="' + d + '">' + d + "</button>"; }).join("") +
      '<button data-act="pin-clear">⌫</button><button data-act="pin-digit" data-d="0">0</button><button class="ok" data-act="pin-ok">OK</button></div></div>';
  }
  async function pinOk() {
    var m = store.get("members", pinState.who) || S.profile.member;
    if (pinState.digits.length !== 4) return;
    var h = await hashPin(pinState.digits, m.id);
    if (!m.pin_hash) {
      if (!pinState.first) { pinState.first = pinState.digits; pinState.digits = ""; return showPinPad(); }
      if (pinState.first !== pinState.digits) { pinState.first = null; pinState.digits = ""; showPinPad(); $("#pinerr").textContent = "PINs did not match. Start again."; return; }
      S.actor = Object.assign({}, m, { pin_hash: h });
      await write([{ table: "members", row: { id: m.id, pin_hash: h } }]);
      toast("PIN saved. Use it to unlock this till.", "ok");
    } else if (h !== m.pin_hash) {
      pinState.digits = ""; showPinPad(); $("#pinerr").textContent = "Wrong PIN."; return;
    } else S.actor = m;
    pinState = { who: null, digits: "", first: null };
    if (!worksAt(S.actor, S.branch)) {
      var ab = allowedBranches(S.actor);
      if (!ab.length) { S.actor = null; lockScreen("You are not assigned to a branch yet. Ask your manager."); return; }
      S.branch = ab[0].id; await store.setMeta("branch", S.branch);
      toast("You work at " + ab.map(function (x) { return x.name; }).join(" / ") + ": switched this device to " + ab[0].name + ".", "ok");
    }
    S.lastActive = Date.now();
    await write([act("unlock", (S.actor.full_name || S.actor.email) + " started using the till", null)]);
    var allowed = VIEWS.filter(function (v) { return can(v[2]); });
    var want = (location.hash || "").slice(1).split("?")[0];
    S.view = allowed.some(function (v) { return v[0] === want; }) ? want : (allowed[0] ? allowed[0][0] : "qa");
    render();
  }
  function lock(msg) { pinState = { who: null, digits: "", first: null }; lockScreen(msg); }

  /* ================= shell ================= */
  function go(v) { S.view = v; if (location.hash.slice(1) !== v) history.replaceState(null, "", "#" + v); render(); }
  function render() {
    if (!S.actor) return;
    if (!VIEWS.some(function (v) { return v[0] === S.view && can(v[2]); })) S.view = (VIEWS.filter(function (v) { return can(v[2]); })[0] || ["qa"])[0];
    var a = S.actor, bs = branchesVisible();
    var multi = bs.length > 1;
    var app = document.getElementById("app");
    app.innerHTML = '<header class="top">' + ALLAPPS_BTN + '<div class="brand"><img src="logo.png" alt=""><div><b>STREET SUYA</b><span>Meats \'R\' Us</span></div></div>' +
      '<span class="spacer"></span><nav class="nav">' + VIEWS.filter(function (v) { return can(v[2]) && !v[3]; }).map(function (v) { return '<a href="#' + v[0] + '" data-act="go" data-v="' + v[0] + '" class="' + (S.view === v[0] ? "on" : "") + '">' + v[1] + "</a>"; }).join("") + "</nav>" +
      (multi ? '<select class="branch-sel" data-change="branch" title="Branch this device is working for">' + bs.map(function (b) { return '<option value="' + b.id + '"' + (b.id === S.branch ? " selected" : "") + ">📍 " + esc(b.name) + (b.is_central ? " ★" : "") + "</option>"; }).join("") + "</select>"
        : '<span class="branch-chip">' + esc(branchName(S.branch)) + "</span>") +
      '<button id="bell" class="bell" data-act="go" data-v="alerts" title="Alerts"></button>' +
      '<button id="syncpill" class="pill" data-act="sync-panel"></button>' +
      '<div class="who"><div class="avatar" style="background:' + colourFor(a) + '">' + esc(initials(a.full_name || a.email)) + '</div><div class="small" style="line-height:1.1"><b>' + esc((a.full_name || a.email || "").split(" ")[0]) +
      '</b><br><span style="color:#bbb">' + esc(ROLE_LABEL[a.role]) + '</span></div>' + (window.V15 ? window.V15.installBtn() : "") + '<button class="btn-x" data-act="lock">Switch</button></div></header><main id="main"></main>' + XD_CREDIT;
    onStatus(store.status());
    renderView();
  }
  function renderView() {
    var main = $("#main"); if (!main) return;
    try {
      main.className = S.view === "pos" ? "pos-main" : "";
      document.body.classList.toggle("on-pos", S.view === "pos");
      if (S.view === "pos") renderPOS(main);
      else if (window.VIEWS && window.VIEWS[S.view]) window.VIEWS[S.view](main);
      else main.innerHTML = "<p>Unknown screen</p>";
    } catch (e) { console.error(e); main.innerHTML = '<div class="banner red">Something went wrong drawing this screen: ' + esc(e.message) + "</div>"; }
  }
  var lastPending = -1, rerenderT = null, lastPosSig = "";
  /* what the POS tiles show that sync can change (direct-sale stock, 86, prices): redraw the tiles only when it changed */
  function posSig() {
    try { var oh = branchOnHand(); return S.branch + "|" + store.all("menu_items").map(function (m) { var x = SS.sellState(m, { onHand: oh, unavailable: is86(m.id) }); return m.id + (x.ok ? 1 : 0) + (x.stock == null ? "" : x.stock) + (m.price || ""); }).join(","); } catch (e) { return ""; }
  }
  /* ---------- alerts (per user, read/unread; made by the server, mirrored on this device so they also work offline) ---------- */
  function myAlerts(memberId) {
    var id = memberId || (S.actor && S.actor.id);
    return store.all("alerts", function (a) { return a.member_id === id; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  }
  function unreadCount() { return myAlerts().filter(function (a) { return !a.read_at; }).length; }
  function drawBell() {
    var b = $("#bell"); if (!b) return;
    var n = unreadCount();
    b.className = "bell" + (n ? " on" : "") + (S.view === "alerts" ? " sel" : "");
    b.innerHTML = "🔔" + (n ? '<span class="badge">' + (n > 99 ? "99+" : n) + "</span>" : "");
    b.title = n ? n + " unread alert" + (n > 1 ? "s" : "") : "No unread alerts";
  }
  /* local copies of the alerts the server will create for a purchase step (same ids → the server's copy wins, nothing doubles) */
  function alertRows(ids, po, step, title, body) {
    var seen = {}, now = nowIso();
    return ids.filter(function (m) { if (!m || seen[m] || (S.actor && m === S.actor.id)) return false; seen[m] = 1; return true; }).map(function (m) {
      return { table: "alerts", row: { id: po.id + ":" + step + ":" + m, member_id: m, branch_id: po.branch_id, kind: "purchase", title: title, body: body || "", ref_table: "purchase_orders", ref_id: po.id, at: now, read_at: null } };
    });
  }
  async function markRead(ids) {
    var now = nowIso(), ch = [];
    ids.forEach(function (id) { var a = store.get("alerts", id); if (a && !a.read_at && S.actor && a.member_id === S.actor.id) ch.push({ table: "alerts", row: { id: id, read_at: now } }); });
    if (ch.length) await write(ch);
    drawBell();
  }
  function onStatus(st) {
    drawBell();
    var p = $("#syncpill");
    if (p) {
      var cls = !st.online ? "sync-off" : st.lastError ? "sync-err" : st.pending ? "sync-wait" : "sync-ok";
      var txt = !st.online ? "Offline" + (st.pending ? " · " + st.pending + " waiting to sync" : "") :
        st.syncing ? "Syncing…" + (st.pending ? " " + st.pending : "") : st.lastError ? "Sync problem" + (st.pending ? " · " + st.pending + " waiting" : "") :
        st.pending ? st.pending + " waiting to sync" : "Online · synced";
      p.className = "pill " + cls; p.innerHTML = '<span class="dot"></span>' + esc(txt) + (st.issues ? ' <span class="chip red">' + st.issues + " refused</span>" : "");
    }
    // redraw passive screens when new data arrives (not while someone types or a dialog is open)
    if (S.actor && !st.syncing && lastPending !== -2) {
      clearTimeout(rerenderT);
      rerenderT = setTimeout(function () {
        var ae = document.activeElement, typing = ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && $("#main") && $("#main").contains(ae);
        if (!$("#overlay") && !typing && S.view !== "pos") renderView();
        else if (S.view === "pos" && !$("#overlay")) { var sig = posSig(); if (sig !== lastPosSig) refreshTiles(); else renderCartOnly(); }
      }, 400);
    }
    lastPending = st.pending;
  }

  /* ================= events ================= */
  var ACT = window.ACT = {}, INPUT = window.INPUT = {}, CHANGE = window.CHANGE = {};
  async function onClick(e) {
    var el = e.target.closest("[data-act]"); if (!el) return;
    var a = el.getAttribute("data-act");
    if (el.tagName === "A") e.preventDefault();
    if (ACT[a]) { try { await ACT[a](el, e); } catch (err) { console.error(err); toast(err.message || String(err), "err"); } }
  }
  ACT["close-modal"] = function () { closeModal(); };
  ACT.go = function (el) { go(el.getAttribute("data-v")); };
  ACT.lock = function () { if (S.cart.length && !confirm("The cart is not empty. Switch user anyway? The cart is kept.")) return; lock(); };
  ACT["auth-mode"] = function (el) { signInScreen(el.getAttribute("data-mode")); };
  ACT["check-again"] = async function () { await refreshProfile(); if (!S.profile) return signInScreen(); route(); };
  ACT["sign-out"] = async function () {
    var n = store.status().pending;
    if (n && !confirm(n + " changes on this device have not synced yet. They stay saved here and sync after the next sign-in. Sign out anyway?")) return;
    if (!n && !confirm("Sign out of this device?")) return;
    try { await store.sb.auth.signOut({ scope: "local" }); } catch (e) {}
    S.profile = null; S.actor = null; await store.setMeta("profile", null);
    signInScreen();
  };
  ACT["pick-staff"] = function (el) { pinState = { who: el.getAttribute("data-id"), digits: "", first: null }; $$(".staff").forEach(function (x) { x.classList.toggle("sel", x === el); }); showPinPad(); };
  ACT["pin-digit"] = function (el) { if (pinState.digits.length < 4) pinState.digits += el.getAttribute("data-d"); showPinPad(); if (pinState.digits.length === 4) pinOk(); };
  ACT["pin-clear"] = function () { pinState.digits = pinState.digits.slice(0, -1); showPinPad(); };
  ACT["pin-ok"] = function () { pinOk(); };
  ACT["lock-branch"] = function (el) { S.branch = el.getAttribute("data-id"); store.setMeta("branch", S.branch); lockScreen(); };
  CHANGE.branch = function (el) {
    if (S.cart.length && !confirm("Switching branch clears the current order. Continue?")) { el.value = S.branch; return; }
    S.branch = el.value; store.setMeta("branch", S.branch); S.cart = []; S.discount = null; S.customer = null; render(); toast("This device now records for " + branchName(S.branch) + ".", "ok");
  };
  document.addEventListener("keydown", function (e) {
    if (!S.actor && $("#pinbox") && pinState.who) {
      if (/^[0-9]$/.test(e.key)) ACT["pin-digit"]({ getAttribute: function () { return e.key; } });
      else if (e.key === "Backspace") ACT["pin-clear"]();
    }
    if (e.key === "Escape") closeModal();
  });

  /* ---------- manager approval (PIN) ---------- */
  function askManager(reason, cb) {
    var opts = typeof cb === "object" ? cb : { done: cb }; cb = opts.done;
    function fits(m) { if (isFull(m) || m.role === "manager") return true; if (m.role !== "supervisor") return false; return opts.supervisorOk ? opts.supervisorOk(m) : true; }
    if (fits(S.actor) && worksAt(S.actor, S.branch)) return cb(S.actor);
    var ms = managersOf(S.branch).filter(fits);
    if (!ms.length) return toast("No " + (opts.supervisorOk ? "manager" : "manager or supervisor") + " with a PIN for this branch on this device yet.", "err");
    var o = modal("Approval needed", '<p class="muted">' + esc(reason) + '</p><label class="f">Manager<select class="in" id="mgr">' + ms.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.full_name || m.email) + " · " + ROLE_LABEL[m.role] + "</option>"; }).join("") +
      '</select></label><label class="f mt">PIN<input class="in" id="mgrpin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]*" autocomplete="off"></label><div id="mgrerr" class="small mt8" style="color:var(--red-d)"></div>',
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="mgrok">Approve</button>', "narrow");
    async function go2() {
      var m = store.get("members", val("#mgr", o)); var h = await hashPin(val("#mgrpin", o), m.id);
      if (h !== m.pin_hash) { $("#mgrerr", o).textContent = "Wrong PIN."; $("#mgrpin", o).value = ""; return; }
      closeModal(); cb(m);
    }
    $("#mgrok", o).onclick = go2; $("#mgrpin", o).addEventListener("keydown", function (e) { if (e.key === "Enter") go2(); });
  }

  /* ================= POS ================= */
  function tillId() { return store.getMeta("device").short; }
  function openShift() { return store.all("shifts", function (s) { return s.branch_id === S.branch && s.till === tillId() && s.status === "open"; })[0] || null; }
  function catList() { return store.all("categories").sort(function (a, b) { return a.sort - b.sort; }); }
  function itemsMap() { var m = {}; store.all("menu_items").forEach(function (x) { m[x.id] = x; }); return m; }
  function branchOnHand(b) { return SS.onHand(store.all("stock_moves"), b || S.branch); }
  function is86(itemId, b) { var a = store.get("menu_availability", (b || S.branch) + ":" + itemId); return !!(a && a.unavailable && !a.deleted); }
  function cartQty(itemId) { return S.cart.reduce(function (a, l) { return a + (l.item_id === itemId ? l.qty : 0); }, 0); }
  function sellNow(m, oh) { return SS.sellState(m, { onHand: oh || branchOnHand(), unavailable: is86(m.id), inCart: cartQty(m.id) }); }
  function itemsOf(cat) { return store.all("menu_items", function (m) { return m.category_id === cat && m.active !== false; }).sort(function (a, b) { return a.sort - b.sort; }); }
  /* v1.5 POS (Dags' reference, Dec 28): dark charcoal + ember glow, orange accent; KPI strip, slim hero, category pills, dark photo cards,
     order panel with thumbnails + steppers, bottom bar. Behaviour (payment, approvals, cards, offline queue, receipts, branch) unchanged. */
  function posKpis() {
    var sh = openShift(), finance = SS.SCREENS.finance.indexOf(role()) >= 0;
    var live = SS.liveSales(store.all("sales", function (x) { return x.branch_id === S.branch && x.source !== "legacy"; }));
    var d = today(), y = SS.addDays(d, -1), cut = new Date(Date.now() - 86400000).toISOString();
    function sum(list) { return { r: SS.round(list.reduce(function (a, x) { return a + (+x.total || 0); }, 0)), n: list.length }; }
    function pct(a, b) { if (!b) return null; return Math.round(1000 * (a - b) / b) / 10; }
    if (!finance) {
      if (!sh) return null;
      var mine = sum(live.filter(function (x) { return x.shift_id === sh.id; }));
      return { scope: "Your shift · till " + sh.till, cards: [["🛒", "Shift sales", N(mine.r), null], ["🧾", "Shift orders", String(mine.n), null]] };
    }
    var td = live.filter(function (x) { return x.day === d; }), yd = live.filter(function (x) { return x.day === y && (x.at || "") <= cut; });
    var a = sum(td), b = sum(yd);
    var costs = SS.unitCosts(store.all("ingredients"), store.all("stock_moves")), rl = store.all("recipe_lines");
    var g = SS.summary({ sales: td, recipeLines: rl, costs: costs, branch: S.branch, from: d, to: d }), gy = SS.summary({ sales: yd, recipeLines: rl, costs: costs, branch: S.branch, from: y, to: y });
    return { scope: branchName(S.branch) + " · today vs same time yesterday", cards: [["🛒", "Today's sales", N(a.r), pct(a.r, b.r)], ["📦", "Orders", String(a.n), pct(a.n, b.n)],
      ["💰", "Gross est.", N(g.gross), pct(g.gross, gy.gross), g.cogs ? "after recipe cost " + N(g.cogs) : "no recipe costs yet = sales"]] };
  }
  function renderPOS(main) {
    lastPosSig = posSig();
    var cats = catList();
    if (!S.posCat || (S.posCat !== "all" && !cats.some(function (c) { return c.id === S.posCat; }))) S.posCat = "all";
    var inCart = {}; S.cart.forEach(function (l) { inCart[l.item_id] = (inCart[l.item_id] || 0) + l.qty; });
    var k = posKpis(), sh = openShift();
    var items = S.posCat === "all" ? cats.reduce(function (a, c) { return a.concat(itemsOf(c.id)); }, []) : itemsOf(S.posCat);
    var catOf = {}; cats.forEach(function (c) { catOf[c.id] = c; });
    var hd = $("header.top"); if (hd) document.documentElement.style.setProperty("--hdr", hd.offsetHeight + "px");
    main.innerHTML = '<div class="pos dark' + (k ? "" : " nokpi") + '">' +
      '<div class="pos-head">' + (k ? '<div class="kpis" title="' + esc(k.scope) + '">' + k.cards.map(function (c) {
          return '<div class="pk"><span class="pk-i" aria-hidden="true">' + c[0] + '</span><div><span class="pk-l">' + esc(c[1]) + '</span><b class="pk-v">' + esc(c[2]) + "</b>" +
            (c[3] == null ? (c[4] ? '<small class="pk-s">' + esc(c[4]) + "</small>" : "") : '<small class="pk-d ' + (c[3] >= 0 ? "up" : "down") + '">' + (c[3] >= 0 ? "↑ " : "↓ ") + Math.abs(c[3]) + "%</small>") + "</div></div>"; }).join("") +
          "</div>" : "") +
        '<div class="pos-hero"><div class="ph-t"><b>Street Suya</b><span>Grilled to fire · ' + esc(branchName(S.branch)) + '</span>' + (k ? '<small>' + esc(k.scope) + "</small>" : "") + '</div><div class="ph-badge">Hot. Fresh.<br>Delicious!</div></div></div>' +
      '<nav class="pills"><button class="cat' + (S.posCat === "all" ? " on" : "") + '" data-act="pos-cat" data-id="all">All Items</button>' + cats.map(function (c) {
        return '<button class="cat' + (c.id === S.posCat ? " on" : "") + '" data-act="pos-cat" data-id="' + c.id + '">' + esc(c.name) + "</button>"; }).join("") + "</nav>" +
      '<section class="tiles">' + (function (oh) { return items.map(function (m) {
        var cat = catOf[m.category_id] || {};
        var ss = SS.sellState(m, { onHand: oh, unavailable: is86(m.id), inCart: 0 }), left = ss.stock == null ? null : SS.round(ss.stock - (inCart[m.id] || 0), 4);
        var ok = ss.ok, canAdd = ok && (left == null || left > 0);
        return '<button class="tile' + (ok ? "" : " off") + (canAdd ? "" : " full") + '" data-act="pos-add" data-id="' + m.id + '"' + (ok ? "" : " disabled") + ">" +
          '<div class="ph">' + (m.photo ? '<img src="' + esc(photoSrc(m.photo)) + '" alt="" loading="lazy">' : '<span class="emo">' + emojiFor(m, cat) + "</span>") +
          (inCart[m.id] ? '<span class="q">' + inCart[m.id] + "</span>" : "") + (m.variant ? '<span class="var">' + esc(m.variant) + "</span>" : "") +
          (ss.reason === "86" ? '<span class="soldout">86 · unavailable</span>' : ss.reason === "out" ? '<span class="soldout">Out of stock</span>' : "") +
          (ss.stock != null && ss.ok ? '<span class="stk' + (left <= 3 ? " low" : "") + '">' + SS.qtyFmt(Math.max(0, left)) + " left</span>" : "") + "</div>" +
          '<div class="tb"><div class="n">' + esc(m.name) + "</div>" +
          '<div class="tf"><span class="p">' + (ss.reason === "price" ? "Price needed" : N(m.price)) + '</span>' + (canAdd ? '<span class="add">Add +</span>' : "") + "</div></div></button>";
      }).join(""); })(branchOnHand()) + '</section><aside class="cart" id="cart"></aside>' +
      '<footer class="pos-bar"><span class="pb-ready">' + readyHtml() + "</span>" +
        '<span class="pb-tag">Street Suya — a taste you\'ll love</span>' +
        '<button class="pb-btn" data-act="pos-recent">🧾 Recent sales</button><button class="pb-btn" data-act="pos-print-last"' + (lastSale() ? "" : " disabled") + '>🖨 Print Receipt</button>' +
        '<button class="pb-btn" data-act="pos-new-order">↻ New Order</button><button class="pb-btn" data-act="shift-close"' + (sh ? "" : " disabled") + ">💰 Close shift</button></footer></div>";
    renderCart();
  }
  function readyHtml() { var sh = openShift(), p = store.status().pending; return "<i>✓</i>" + (sh ? (S.cart.length ? "Order in progress…" : "Ready for next sale…") : "Open the till to start selling") + (p ? ' <span class="pb-sync">' + p + " waiting to sync</span>" : ""); }
  function lastSale() { var t = tillId(); return store.all("sales", function (x) { return x.branch_id === S.branch && x.till === t && x.source !== "legacy"; }).sort(function (a, b) { return (a.at || "") < (b.at || "") ? 1 : -1; })[0] || null; }
  ACT["pos-print-last"] = function () { var s = lastSale(); if (!s) return toast("No sale on this till yet.", "err"); showReceipt(s, false); };
  ACT["pos-new-order"] = function () { if (S.cart.length && !confirm("Clear the current order and start a new one?")) return; S.cart = []; S.discount = null; S.customer = null; refreshTiles(); };
  function photoSrc(p) { return !p ? "" : /^data:image\//.test(p) ? p : "img/" + p; }
  function emojiFor(m, cat) {
    var n = (m.name || "").toLowerCase();
    if (/tea/.test(n)) return "🍵"; if (/yogurt/.test(n)) return "🥛"; if (/cheese/.test(n)) return "🧀"; if (/sausage/.test(n)) return "🌭";
    if (/tamarind|ginger|tigernut|zobo|lemon/.test(n)) return "🧃"; if (/water/.test(n)) return "💧"; if (/drink/.test(n)) return "🥤";
    return /drink/i.test(cat.name || "") ? "🥤" : "🍢";
  }
  function renderCartOnly() { if ($("#cart")) { renderCart(); $$(".tile .q").forEach(function () {}); } }
  function renderCart() {
    var el = $("#cart"); if (!el) return;
    var sh = openShift(), rd = $(".pb-ready"); if (rd) rd.innerHTML = readyHtml();
    var t = SS.cartTotals(S.cart, S.discount), n = S.cart.reduce(function (a, l) { return a + l.qty; }, 0);
    var head = '<div class="cart-h"><span class="ch-ico" aria-hidden="true">🛒</span><b>Current Order (' + n + ')</b>' + (sh && S.cart.length ? '<button class="ch-clear" data-act="cart-clear">🗑 Clear</button>' : "") + "</div>" +
      '<div class="cart-sub">' + (sh ? "Till " + esc(sh.till) + " · shift since " + fmtTime(sh.opened_at) + " · " + esc(branchName(S.branch)) : "No shift open · " + esc(branchName(S.branch))) + "</div>";
    if (!sh) {
      el.innerHTML = head + '<div class="cart-lines"><div class="empty-cart"><div class="ec-art ec-grill" aria-hidden="true"></div><h3>Open the till</h3><p>Count the cash float in the drawer to start selling.</p>' +
        '<label class="f" style="text-align:left">Opening float (₦)<input class="in" id="float" type="number" min="0" step="50" value="0" inputmode="numeric"></label>' +
        '<button class="btn red lg mt" style="width:100%" data-act="shift-open">Open shift</button></div></div>';
      return;
    }
    var cu = S.customer && store.get("customers", S.customer.customer_id), cd = S.customer && S.customer.card_id && store.get("cards", S.customer.card_id);
    var custbar = cu ? '<div class="custbar on"><span class="grow"><b>👤 ' + esc(cu.full_name || cu.phone) + "</b>" + (cd ? ' <span class="chip ' + ({ gold: "yellow", platinum: "black" }[cd.tier] || "red") + '">' + esc(cd.tier) + " · " + esc(cd.number) + "</span> " +
        '<span class="small">Balance ' + N(SS.cardBalance(store.all("card_txns"), cd.id)) + "</span>" : "") + '</span><button class="btn sm ghost" data-act="pos-customer-clear">✕</button></div>'
      : '<button class="custbar" data-act="pos-customer">👤 Add customer / membership card</button>';
    var mi = itemsMap();
    el.innerHTML = head + custbar + '<div class="cart-lines">' + (S.cart.length ? S.cart.map(function (l, i) {
      var m = mi[l.item_id] || {};
      return '<div class="cl"><span class="th">' + (m.photo ? '<img src="' + esc(photoSrc(m.photo)) + '" alt="">' : '<span>' + emojiFor(m, {}) + "</span>") + "</span>" +
        '<div class="cl-n"><div class="nm">' + esc(l.name) + (l.variant ? ' <span class="cl-v">(' + esc(l.variant) + ")</span>" : "") + '</div><div class="pr">' + N(l.price * l.qty) + (l.qty > 1 ? ' <span class="cl-each">' + N(l.price) + " each</span>" : "") + "</div></div>" +
        '<div class="qty"><button data-act="cart-dec" data-i="' + i + '" aria-label="One less">−</button><span>' + l.qty + '</span><button data-act="cart-inc" data-i="' + i + '" aria-label="One more">+</button></div>' +
        '<button class="cl-x" data-act="cart-del" data-i="' + i + '" aria-label="Remove ' + esc(l.name) + '">✕</button></div>';
    }).join("") : '<div class="empty-cart"><div class="ec-art" aria-hidden="true"></div><b>Fresh off the grill</b><br>Tap items to add them to the order.</div>') + "</div>" +
      '<div class="cart-f"><div class="sumrow"><span>Subtotal</span><b>' + N(t.subtotal) + "</b></div>" +
      '<div class="sumrow disc"><span>Discount' + (S.discount && S.discount.reason ? " · " + esc(S.discount.reason) : "") + '</span><b>' + (t.discount ? "−" + N(t.discount) : N(0)) + "</b></div>" +
      '<div class="sumrow total"><span>Total</span><span>' + N(t.total) + "</span></div>" +
      '<div class="row mt8"><button class="btn sm" data-act="pos-discount"' + (S.cart.length ? "" : " disabled") + '>% Discount</button><span class="grow"></span><span class="tiny">' + n + " item" + (n === 1 ? "" : "s") + "</span></div>" +
      '<button class="paybtn" data-act="pos-pay"' + (S.cart.length ? "" : " disabled") + '><span class="pb-bag" aria-hidden="true">🛍</span>Checkout' + (S.cart.length ? " " + N(t.total) : "") + ' <span aria-hidden="true">→</span></button></div>';
  }
  function refreshTiles() { lastPosSig = posSig(); if (S.view === "pos") { var sc = $(".tiles") ? $(".tiles").scrollTop : 0; renderPOS($("#main")); if ($(".tiles")) $(".tiles").scrollTop = sc; } }
  ACT["pos-cat"] = function (el) { S.posCat = el.getAttribute("data-id"); refreshTiles(); if ($(".tiles")) $(".tiles").scrollTop = 0; };
  ACT["pos-add"] = function (el) {
    var m = store.get("menu_items", el.getAttribute("data-id")), ss = sellNow(m);
    if (!ss.ok) return toast(ss.reason === "price" ? "This item has no price yet. A manager sets it on the Manager's Desk." : ss.reason === "86" ? SS.itemLabel(m) + " is marked unavailable (86) at this branch." : SS.itemLabel(m) + (cartQty(m.id) ? ": no more in stock (all " + cartQty(m.id) + " are in the cart)." : " is out of stock. It becomes sellable when a purchase is confirmed into stock."), "err");
    if (!openShift()) return toast("Open the shift first.", "err");
    var l = S.cart.find(function (x) { return x.item_id === m.id; });
    if (l) l.qty++; else S.cart.push({ item_id: m.id, name: m.name, variant: m.variant || "", price: +m.price, qty: 1 });
    refreshTiles();
  };
  ACT["cart-inc"] = function (el) { var l = S.cart[+el.getAttribute("data-i")], m = store.get("menu_items", l.item_id); if (m && !sellNow(m).ok) return toast(SS.itemLabel(m) + ": no more in stock.", "err"); l.qty++; refreshTiles(); };
  ACT["cart-dec"] = function (el) { var l = S.cart[+el.getAttribute("data-i")]; l.qty--; if (l.qty <= 0) S.cart.splice(+el.getAttribute("data-i"), 1); if (!S.cart.length) S.discount = null; refreshTiles(); };
  ACT["cart-del"] = function (el) { S.cart.splice(+el.getAttribute("data-i"), 1); if (!S.cart.length) S.discount = null; refreshTiles(); };
  ACT["cart-clear"] = function () { S.cart = []; S.discount = null; S.customer = null; refreshTiles(); };
  ACT["pos-customer-clear"] = function () { S.customer = null; refreshTiles(); };
  ACT["pos-customer"] = function () {
    var o = modal("Customer / membership card", '<input class="in" id="csearch" placeholder="Search name, phone or card number" autocomplete="off" style="font-size:18px"><div id="cres" class="mt8"></div>' +
      '<details class="mt"><summary class="btn sm">+ New customer</summary><div class="grid2 mt8"><label class="f">Full name<input class="in" id="cn"></label><label class="f">Phone<input class="in" id="cp" inputmode="tel"></label></div>' +
      '<button class="btn red mt8" id="cadd">Save customer</button></details>', null, "");
    function draw() {
      var q = val("#csearch", o).trim().toLowerCase();
      var cards = store.all("cards"), cs = store.all("customers").filter(function (c) {
        if (!q) return true; var cn = cards.filter(function (k) { return k.customer_id === c.id; }).map(function (k) { return k.number.toLowerCase(); }).join(" ");
        return (c.full_name || "").toLowerCase().indexOf(q) >= 0 || (c.phone || "").replace(/\D/g, "").indexOf(q.replace(/\D/g, "") || "~") >= 0 || cn.indexOf(q) >= 0;
      }).slice(0, 12);
      $("#cres", o).innerHTML = cs.length ? cs.map(function (c) {
        var ks = cards.filter(function (k) { return k.customer_id === c.id && k.status === "active"; });
        return '<div class="row cpick"><div class="grow"><b>' + esc(c.full_name) + '</b> <span class="small muted">' + esc(c.phone || "") + "</span></div>" +
          ks.map(function (k) { return '<button class="btn sm yellow" data-c="' + c.id + '" data-k="' + k.id + '">💳 ' + esc(k.tier) + " " + esc(k.number) + " · " + N(SS.cardBalance(store.all("card_txns"), k.id)) + "</button>"; }).join("") +
          '<button class="btn sm" data-c="' + c.id + '">Select</button></div>';
      }).join("") : '<p class="muted small">No customer found.</p>';
      $$("[data-c]", o).forEach(function (b) { b.onclick = function () { S.customer = { customer_id: b.getAttribute("data-c"), card_id: b.getAttribute("data-k") || null }; closeModal(); refreshTiles(); }; });
    }
    $("#csearch", o).oninput = draw; draw();
    $("#cadd", o).onclick = async function () {
      var n = val("#cn", o).trim(), ph = val("#cp", o).trim(); if (!n) return toast("Enter the customer's name.", "err");
      var c = { id: SS.uuid(), full_name: n, phone: ph, created_branch: S.branch, source: "pos" };
      await write([{ table: "customers", row: c }]); S.customer = { customer_id: c.id, card_id: null }; closeModal(); refreshTiles(); toast("Customer saved.", "ok");
    };
  };
  /* membership redemption check (see SS.canRedeem for the rule) */
  async function checkRedeem(cardId, amount) {
    var L = limits(), card = store.get("cards", cardId) || {}, st = store.status(), server = null;
    if (navigator.onLine) {
      try { var r = await Promise.race([store.sb.rpc("card_balance", { p_card: cardId }), new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timeout")); }, 6000); })]);
        if (!r.error && r.data) server = +r.data.balance + store.outbox().filter(function (o) { return o.table === "card_txns" && o.row.card_id === cardId; }).reduce(function (a, o) { return a + (+o.row.amount); }, 0); /* + this device's unsynced card moves */ } catch (e) { server = null; }
    }
    var offToday = store.all("card_txns", function (t) { return t.card_id === cardId && t.offline && t.day === today() && t.kind === "redeem"; }).reduce(function (a, t) { return a - (+t.amount); }, 0);
    return SS.canRedeem({ amount: amount, online: server != null, serverBalance: server, localBalance: SS.cardBalance(store.all("card_txns"), cardId), lastSync: st.lastSync || store.getMeta("lastSync"),
      maxAgeH: L.offline_balance_max_age_h, cap: L.offline_redeem_cap, offlineToday: offToday, status: card.status });
  }
  ACT["shift-open"] = async function () {
    var f = +val("#float") || 0;
    var sh = { id: SS.uuid(), branch_id: S.branch, till: tillId(), opened_by: S.actor.id, opened_at: nowIso(), opening_float: f, status: "open" };
    await write([{ table: "shifts", row: sh }, act("shift", "Shift opened on till " + sh.till + " with float " + N(f), sh.id)]);
    toast("Shift open. Happy selling!", "ok"); refreshTiles();
  };
  ACT["pos-discount"] = function () {
    var t = SS.cartTotals(S.cart);
    var o = modal("Discount", '<div class="row"><label class="f grow">Type<select class="in" id="dtype"><option value="amount">Amount (₦)</option><option value="percent">Percent (%)</option></select></label>' +
      '<label class="f grow">Value<input class="in" id="dval" type="number" min="0" inputmode="decimal"></label></div><label class="f mt">Reason<input class="in" id="dreason" placeholder="e.g. Regular customer, staff meal"></label>' +
      '<p class="small muted">Subtotal ' + N(t.subtotal) + ". " + (isFull(S.actor) || role() === "manager" ? "" : "A supervisor (up to " + limits().supervisor_discount_pct + "% / " + N(limits().supervisor_discount_max) + ") or a manager approves with their PIN.") + "</p>",
      (S.discount ? '<button class="btn" id="drem">Remove discount</button>' : "") + '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="dok">Apply</button>', "narrow");
    if ($("#drem", o)) $("#drem", o).onclick = function () { S.discount = null; closeModal(); refreshTiles(); };
    $("#dok", o).onclick = function () {
      var d = { type: val("#dtype", o), value: +val("#dval", o) || 0, reason: val("#dreason", o).trim() };
      if (!d.value) return toast("Enter a discount value.", "err");
      if (!d.reason) return toast("Give a reason for the discount.", "err");
      if (d.type === "percent" && d.value > 100) return toast("Percent must be 100 or less.", "err");
      closeModal();
      var dt = SS.cartTotals(S.cart, d), L = limits(), pct = dt.subtotal ? 100 * dt.discount / dt.subtotal : 0;
      askManager("Discount of " + (d.type === "percent" ? d.value + "%" : N(d.value)) + " (" + N(dt.discount) + ") — " + d.reason, {
        supervisorOk: function () { return pct <= L.supervisor_discount_pct + 0.001 && dt.discount <= L.supervisor_discount_max; },
        done: function (m) { d.by = m.id; S.discount = d; refreshTiles(); toast("Discount applied (approved by " + (m.full_name || m.email) + ")", "ok"); } });
    };
  };
  ACT["pos-pay"] = function () {
    var t = SS.cartTotals(S.cart, S.discount); if (!S.cart.length) return;
    var ps = { method: "cash", split: [{ method: "cash", amount: "" }, { method: "transfer", amount: "" }] };
    var o = modal("Take payment", '<div class="center"><div class="muted">Amount due</div><div class="bigtotal">' + N(t.total) + "</div></div>" +
      '<div class="methods mt">' + [["cash", "💵", "Cash"], ["transfer", "📲", "Transfer"], ["card", "🏧", "POS card"]].concat(S.customer && S.customer.card_id ? [["member", "💳", "Member card"]] : []).concat([["split", "➗", "Split"]]).map(function (x) {
        return '<button class="method' + (x[0] === "cash" ? " on" : "") + '" data-m="' + x[0] + '"><span class="ic">' + x[1] + "</span>" + x[2] + "</button>"; }).join("") + "</div>" +
      '<div id="paybody" class="mt"></div>', '<button class="btn" data-act="close-modal">Back</button><button class="btn red lg" id="payok">Complete sale</button>', "");
    function body() {
      var b = $("#paybody", o);
      if (ps.method === "cash") {
        var notes = [t.total]; [500, 1000, 2000, 5000, 10000, 20000].forEach(function (n) { var v = Math.ceil(t.total / n) * n; if (notes.indexOf(v) < 0 && v > t.total && notes.length < 6) notes.push(v); });
        b.innerHTML = '<label class="f">Cash received (₦)<input class="in" id="tend" type="number" min="0" inputmode="numeric" value="' + t.total + '" style="font-size:26px;font-weight:800"></label>' +
          '<div class="quick mt8">' + notes.map(function (n) { return '<button data-q="' + n + '">' + N(n) + "</button>"; }).join("") + '</div><div class="mt" style="font-size:22px;font-weight:850">Change: <span id="chg">₦0</span></div>';
        var upd = function () { var c = (+val("#tend", o) || 0) - t.total; $("#chg", o).textContent = c >= 0 ? N(c) : "short " + N(-c); };
        $("#tend", o).oninput = upd; $$(".quick button", o).forEach(function (q) { q.onclick = function () { $("#tend", o).value = q.getAttribute("data-q"); upd(); }; }); upd();
      } else if (ps.method === "split") {
        b.innerHTML = '<div id="splits"></div><button class="btn sm mt8" id="addsplit">+ Add payment</button><div class="mt" style="font-size:18px;font-weight:800" id="splitleft"></div>';
        var draw = function () {
          $("#splits", o).innerHTML = ps.split.map(function (p, i) {
            return '<div class="row mt8"><select class="in" data-i="' + i + '" data-k="method" style="width:180px">' + [["cash", "Cash"], ["transfer", "Transfer"], ["card", "POS card"]].concat(S.customer && S.customer.card_id ? [["member", "Member card"]] : []).map(function (m) { return '<option value="' + m[0] + '"' + (p.method === m[0] ? " selected" : "") + ">" + m[1] + "</option>"; }).join("") +
              '</select><input class="in" type="number" min="0" inputmode="numeric" placeholder="Amount" data-i="' + i + '" data-k="amount" value="' + (p.amount === "" ? "" : p.amount) + '">' + (ps.split.length > 2 ? '<button class="btn sm" data-rm="' + i + '">✕</button>' : "") + "</div>";
          }).join("");
          var paid = ps.split.reduce(function (a, p) { return a + (+p.amount || 0); }, 0), left = t.total - paid;
          $("#splitleft", o).innerHTML = left > 0 ? 'Still due: <span style="color:var(--red-d)">' + N(left) + "</span>" : left < 0 ? "Change: " + N(-left) + ' <span class="small muted">(only from cash)</span>' : '<span style="color:var(--green)">Fully paid ✓</span>';
          $$("#splits [data-k]", o).forEach(function (inp) { inp.oninput = inp.onchange = function () { ps.split[+inp.getAttribute("data-i")][inp.getAttribute("data-k")] = inp.getAttribute("data-k") === "amount" ? (inp.value === "" ? "" : +inp.value) : inp.value; if (inp.tagName === "SELECT") draw(); else { var pd = ps.split.reduce(function (a, p) { return a + (+p.amount || 0); }, 0), lf = t.total - pd; $("#splitleft", o).innerHTML = lf > 0 ? 'Still due: <span style="color:var(--red-d)">' + N(lf) + "</span>" : lf < 0 ? "Change: " + N(-lf) : '<span style="color:var(--green)">Fully paid ✓</span>'; } }; });
          $$("[data-rm]", o).forEach(function (x) { x.onclick = function () { ps.split.splice(+x.getAttribute("data-rm"), 1); draw(); }; });
        };
        $("#addsplit", o).onclick = function () { ps.split.push({ method: "card", amount: "" }); draw(); }; draw();
      } else {
        if (ps.method === "member") { var cb = SS.cardBalance(store.all("card_txns"), S.customer.card_id);
          b.innerHTML = '<div class="banner ' + (cb >= t.total ? "green" : "amber") + '">Membership card balance ' + N(cb) + (navigator.onLine ? " (checked with the server when you complete)" : " (last synced; offline limit " + N(limits().offline_redeem_cap) + " per card per day)") + ". " + (cb < t.total ? "Use Split to pay the rest another way." : "") + "</div>"; return; }
        b.innerHTML = '<div class="banner blue">' + (ps.method === "transfer" ? "Confirm the transfer of <b>" + N(t.total) + "</b> has arrived before completing." : "Charge <b>" + N(t.total) + "</b> on the POS card terminal, then complete.") + "</div>";
      }
    }
    $$(".method", o).forEach(function (mb) { mb.onclick = function () { ps.method = mb.getAttribute("data-m"); $$(".method", o).forEach(function (x) { x.classList.toggle("on", x === mb); }); body(); }; });
    body();
    $("#payok", o).onclick = async function () {
      var pays;
      if (ps.method === "cash") { var tend = +val("#tend", o) || 0; pays = [{ method: "cash", amount: tend }]; }
      else if (ps.method === "split") pays = ps.split.filter(function (p) { return +p.amount > 0; }).map(function (p) { return { method: p.method, amount: +p.amount }; });
      else pays = [{ method: ps.method, amount: t.total }];
      var r = SS.settle(t.total, pays);
      if (!r.ok) return toast(r.message, "err");
      var btn = this; btn.disabled = true;
      var mem = r.payments.filter(function (p) { return p.method === "member"; }).reduce(function (a, p) { return a + p.amount; }, 0);
      if (mem > 0) {
        var chk = await checkRedeem(S.customer.card_id, mem);
        if (!chk.ok) { btn.disabled = false; return toast(chk.message, "err"); }
        r.offlineCard = !!chk.offline;
      }
      var sale = await completeSale(t, r);
      closeModal(); showReceipt(sale, true);
    };
  };
  async function completeSale(t, r) {
    var sh = openShift(); var now = nowIso(); var br = store.get("branches", S.branch);
    var sale = { id: SS.uuid(), branch_id: S.branch, number: nextNumber(br ? br.code : "SS"), shift_id: sh && sh.id, till: tillId(), at: now, day: SS.lagosDay(now),
      staff_id: S.actor.id, customer_id: S.customer ? S.customer.customer_id : null, card_id: S.customer ? S.customer.card_id : null, source: "pos", lines: S.cart.map(function (l) { return Object.assign({}, l, { total: SS.round(l.price * l.qty) }); }), subtotal: t.subtotal,
      discount: t.discount, discount_reason: S.discount ? S.discount.reason : "", discount_by: S.discount ? S.discount.by : null,
      total: t.total, payments: r.payments, change_due: r.change, status: "paid" };
    var moves = SS.saleMoves(sale, store.all("recipe_lines"), "sale", itemsMap());
    var extra = [], mem = (r.payments || []).filter(function (p) { return p.method === "member"; }).reduce(function (a, p) { return a + p.amount; }, 0);
    if (mem > 0) extra.push({ table: "card_txns", row: { id: sale.id + ":redeem", card_id: sale.card_id, branch_id: S.branch, kind: "redeem", amount: -SS.round(mem), method: "pos", sale_id: sale.id, shift_id: sale.shift_id, at: now, day: sale.day, offline: !!r.offlineCard, note: sale.number } });
    await write([{ table: "sales", row: sale }].concat(moves.map(function (m) { return { table: "stock_moves", row: m }; })).concat(extra));
    S.cart = []; S.discount = null; S.customer = null; refreshTiles();
    return sale;
  }

  /* ---------- receipts ---------- */
  function receiptHtml(sale, width) {
    var br = store.get("branches", sale.branch_id) || {};
    var meth = { cash: "Cash", transfer: "Transfer", card: "POS card", member: "Membership card" };
    var r = function (l, rr, cls) { return '<div class="r ' + (cls || "") + '"><span>' + l + "</span><span>" + rr + "</span></div>"; };
    return '<div class="receipt ' + (width === 58 ? "w58" : "") + '"><img class="lg" src="logo-receipt.png" alt=""><div class="c b">STREET SUYA</div><div class="c">by Meats \'R\' Us</div>' +
      '<div class="c">' + esc(br.name || "") + " branch" + (br.address ? "<br>" + esc(br.address) : "") + (br.phone ? "<br>" + esc(br.phone) : "") + "</div><hr>" +
      r("Receipt", esc(sale.number)) + r(new Date(sale.at).toLocaleDateString("en-GB", { timeZone: SS.TZ, day: "2-digit", month: "short", year: "numeric" }), fmtTime(sale.at)) + r("Served by", esc(memberName(sale.staff_id))) + "<hr>" +
      (sale.lines || []).map(function (l) { return '<div class="b">' + esc(l.name) + (l.variant ? " " + esc(l.variant) : "") + "</div>" + r("&nbsp;&nbsp;" + l.qty + " × " + N(l.price), N(l.price * l.qty)); }).join("") + "<hr>" +
      r("Subtotal", N(sale.subtotal)) + (+sale.discount ? r("Discount", "−" + N(sale.discount)) : "") + r("TOTAL", N(sale.total), "tot") +
      (sale.payments || []).map(function (p) { return r(meth[p.method] || p.method, N(p.amount)); }).join("") +
      ((sale.payments || []).some(function (p) { return p.tendered; }) ? r("Cash tendered", N((sale.payments.find(function (p) { return p.tendered; }) || {}).tendered)) : "") +
      (+sale.change_due ? r("Change", N(sale.change_due), "b") : "") +
      (sale.status === "void" || sale.status === "refunded" ? '<div class="c b" style="font-size:16px;margin-top:4px">*** ' + sale.status.toUpperCase() + " ***</div>" : "") +
      (sale.reprint ? '<div class="c">REPRINT</div>' : "") + '<hr><div class="c">' + esc(br.receipt_footer || "Thank you!") + "</div><div class=\"c tiny\">Prices include VAT where applicable</div></div>";
  }
  function printHtml(html, width) {
    var pa = $("#print-area"); pa.innerHTML = html;
    var ps = $("#page-size"); if (!ps) { ps = document.createElement("style"); ps.id = "page-size"; document.head.appendChild(ps); }
    ps.textContent = width ? "@media print{@page{size:" + width + "mm auto;margin:0}}" : "@media print{@page{size:A4;margin:12mm}}";
    var imgs = $$("img", pa), left = imgs.length;
    var doPrint = function () { setTimeout(function () { window.print(); }, 60); };
    if (!left) return doPrint();
    imgs.forEach(function (im) { if (im.complete) { if (--left === 0) doPrint(); } else im.onload = im.onerror = function () { if (--left === 0) doPrint(); }; });
  }
  function showReceipt(sale, fresh) {
    var w = store.getMeta("paperWidth") || 80;
    var o = modal(fresh ? "Sale complete ✓" : "Receipt " + esc(sale.number), (fresh && +sale.change_due ? '<div class="banner green" style="font-size:22px">Give change: ' + N(sale.change_due) + "</div>" : "") +
      '<div class="row mb"><span class="small muted">Paper</span><button class="btn sm' + (w === 80 ? " black" : "") + '" data-w="80">80 mm</button><button class="btn sm' + (w === 58 ? " black" : "") + '" data-w="58">58 mm</button><span class="grow"></span><label class="small row" style="gap:6px"><input type="checkbox" id="autop"' + (store.getMeta("autoPrint") ? " checked" : "") + "> Print automatically after each sale</label></div>" +
      '<div id="rprev" style="background:#eee;padding:16px;border-radius:12px">' + receiptHtml(sale, w) + "</div>",
      '<button class="btn" id="rcopy">Copy as text (ESC/POS)</button><button class="btn yellow" id="rprint">🖨️ Print receipt</button><button class="btn red" data-act="close-modal">' + (fresh ? "New sale" : "Close") + "</button>", "");
    $$("[data-w]", o).forEach(function (b) { b.onclick = function () { w = +b.getAttribute("data-w"); store.setMeta("paperWidth", w); $("#rprev", o).innerHTML = receiptHtml(sale, w); $$("[data-w]", o).forEach(function (x) { x.classList.toggle("black", x === b); }); }; });
    $("#autop", o).onchange = function () { store.setMeta("autoPrint", this.checked); };
    $("#rprint", o).onclick = function () { printHtml(receiptHtml(Object.assign({}, sale, { reprint: !fresh }), w), w); if (!fresh) write([act("reprint", "Receipt " + sale.number + " reprinted", sale.id)]); };
    $("#rcopy", o).onclick = function () {
      var txt = SS.receiptText(sale, store.get("branches", sale.branch_id), memberName(sale.staff_id), w === 58 ? 32 : 48);
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast("Receipt text copied", "ok"); }, function () { modal("Receipt text", '<pre style="font-size:12px">' + esc(txt) + "</pre>"); });
    };
    if (fresh && store.getMeta("autoPrint")) printHtml(receiptHtml(sale, w), w);
  }
  window.UI.showReceipt = showReceipt;

  ACT["pos-recent"] = function () {
    var list = store.all("sales", function (s) { return s.branch_id === S.branch && s.day >= SS.addDays(today(), -1); }).sort(function (a, b) { return b.at < a.at ? -1 : 1; }).slice(0, 80);
    var chip = { paid: '<span class="chip green">Paid</span>', void_requested: '<span class="chip amber">Void requested</span>', void: '<span class="chip red">Void</span>', refunded: '<span class="chip red">Refunded</span>' };
    modal("Recent sales — " + esc(branchName(S.branch)), list.length ? '<table class="t"><tr><th>Receipt</th><th>Time</th><th>Items</th><th>Cashier</th><th class="num">Total</th><th>Status</th><th></th></tr>' + list.map(function (s) {
      return "<tr><td>" + esc(s.number) + "</td><td>" + fmtTime(s.at) + (s.day !== today() ? ' <span class="tiny muted">' + fmtDate(s.day) + "</span>" : "") + '</td><td class="small">' + esc((s.lines || []).map(function (l) { return l.qty + "× " + l.name + (l.variant ? " " + l.variant : ""); }).join(", ")) +
        "</td><td>" + esc(memberName(s.staff_id)) + '</td><td class="num"><b>' + N(s.total) + "</b></td><td>" + (chip[s.status] || s.status) + '</td><td class="nowrap"><button class="btn sm" data-act="sale-reprint" data-id="' + s.id + '">Reprint</button> ' +
        (s.status === "paid" || s.status === "void_requested" ? '<button class="btn sm" data-act="sale-void" data-id="' + s.id + '">Void</button>' : "") + "</td></tr>";
    }).join("") + "</table>" : '<p class="muted">No sales yet today.</p>', null, "wide");
  };
  ACT["sale-reprint"] = function (el) { showReceipt(store.get("sales", el.getAttribute("data-id")), false); };
  ACT["sale-void"] = function (el) {
    var s = store.get("sales", el.getAttribute("data-id"));
    var o = modal("Void " + esc(s.number), '<p>Total <b>' + N(s.total) + "</b>. Voiding puts the stock back and removes the sale from takings.</p>" +
      '<label class="f">Reason<input class="in" id="vreason" placeholder="e.g. Wrong item rung, customer cancelled"></label>' +
      '<label class="f mt">Refund<select class="in" id="vkind"><option value="void">Void (no money taken / money returned)</option><option value="refunded">Refund (money returned later)</option></select></label>',
      '<button class="btn" data-act="close-modal">Cancel</button>' + (isFull(S.actor) || role() === "manager" ? "" : '<button class="btn" id="vreq">Send to Manager\'s Desk</button>') + '<button class="btn red" id="vok">' + (isFull(S.actor) || role() === "manager" ? "Void now" : "Approve now (PIN)") + "</button>", "narrow");
    if ($("#vreq", o)) $("#vreq", o).onclick = async function () {
      var reason = val("#vreason", o).trim(); if (!reason) return toast("Give a reason.", "err");
      await write([{ table: "sales", row: Object.assign({}, s, { status: "void_requested", void_reason: reason, void_requested_by: S.actor.id }) }, act("void", "Void requested for " + s.number + ": " + reason, s.id, s.branch_id)]);
      closeModal(); toast("Sent to the Manager's Desk for approval.", "ok");
    };
    $("#vok", o).onclick = function () {
      var reason = val("#vreason", o).trim(), kind = val("#vkind", o); if (!reason) return toast("Give a reason.", "err");
      closeModal();
      askManager("Void " + s.number + " (" + N(s.total) + "): " + reason, { supervisorOk: function () { return +s.total <= limits().supervisor_void_max; },
        done: function (m) { doVoid(s, kind, reason, m.id).then(function () { toast("Sale voided, stock returned.", "ok"); }); } });
    };
  };
  async function doVoid(s, kind, reason, approver) {
    var v = Object.assign({}, s, { status: kind || "void", void_reason: reason || s.void_reason, void_by: approver, void_at: nowIso() });
    var moves = SS.saleMoves(v, store.all("recipe_lines"), "void", itemsMap());
    var mem = (s.payments || []).filter(function (p) { return p.method === "member"; }).reduce(function (a, p) { return a + (+p.amount); }, 0);
    if (mem > 0 && s.card_id) moves.push({ __card: true, id: s.id + ":refund", card_id: s.card_id, branch_id: s.branch_id, kind: "refund", amount: SS.round(mem), method: "pos", sale_id: s.id, at: nowIso(), day: today(), note: s.number + " void" });
    await write([{ table: "sales", row: v }].concat(moves.map(function (m) { if (m.__card) { delete m.__card; return { table: "card_txns", row: m }; } return { table: "stock_moves", row: m }; })).concat([act("void", "Sale " + s.number + " " + (kind || "void") + " (" + N(s.total) + "), approved by " + memberName(approver) + ": " + reason, s.id, s.branch_id)]));
  }
  window.UI.doVoid = doVoid;

  ACT["shift-close"] = function () {
    var sh = openShift(); if (!sh) return toast("No open shift on this till.", "err");
    var c = SS.shiftCash(sh, store.all("sales"), store.all("expenses"), store.all("card_txns"));
    var o = modal("Close shift — till " + esc(sh.till), '<div class="grid2"><div class="kpi"><div class="l">Sales</div><div class="v">' + N(c.total) + '</div><div class="s">' + c.sales + " orders</div></div>" +
      '<div class="kpi" style="--c:var(--green)"><div class="l">Expected cash in drawer</div><div class="v">' + N(c.expected) + '</div><div class="s">float ' + N(sh.opening_float) + " + cash " + N(c.byMethod.cash) + (c.topupCash ? " + card top-ups " + N(c.topupCash) : "") + (c.cashExpenses ? " − expenses " + N(c.cashExpenses) : "") + "</div></div></div>" +
      '<p class="small muted mt8">Transfer ' + N(c.byMethod.transfer) + " · POS card " + N(c.byMethod.card) + "</p>" +
      '<label class="f mt">Cash counted (₦)<input class="in" id="counted" type="number" min="0" inputmode="numeric" style="font-size:24px;font-weight:800"></label><div id="varx" class="mt8" style="font-size:18px;font-weight:800"></div>' +
      '<label class="f mt">Note<input class="in" id="cnote" placeholder="Optional"></label>',
      '<button class="btn" data-act="close-modal">Cancel</button><button class="btn red" id="cok">Close shift &amp; print report</button>', "");
    $("#counted", o).oninput = function () { var v = (+this.value || 0) - c.expected; $("#varx", o).innerHTML = this.value === "" ? "" : v === 0 ? '<span class="up">Balanced ✓</span>' : v > 0 ? '<span class="up">Over by ' + N(v) + "</span>" : '<span class="down">Short by ' + N(-v) + "</span>"; };
    $("#cok", o).onclick = async function () {
      var counted = num("#counted", o); if (counted == null) return toast("Count the cash and enter it.", "err");
      var closed = Object.assign({}, sh, { status: "closed", closed_by: S.actor.id, closed_at: nowIso(), counted_cash: counted, expected_cash: c.expected, variance: SS.round(counted - c.expected), totals: c, note: val("#cnote", o) });
      await write([{ table: "shifts", row: closed }, act("shift", "Shift closed on till " + sh.till + ": expected " + N(c.expected) + ", counted " + N(counted) + ", variance " + N(counted - c.expected), sh.id)]);
      closeModal(); refreshTiles(); toast("Shift closed.", "ok");
      printHtml(shiftReportHtml(closed), store.getMeta("paperWidth") || 80);
    };
  };
  function shiftReportHtml(sh) {
    var c = sh.totals || {}, br = store.get("branches", sh.branch_id) || {}, r = function (l, v) { return '<div class="r"><span>' + l + "</span><span>" + v + "</span></div>"; };
    return '<div class="receipt"><div class="c b">STREET SUYA — SHIFT REPORT</div><div class="c">' + esc(br.name || "") + " · Till " + esc(sh.till) + "</div><hr>" +
      r("Opened", fmtDT(sh.opened_at)) + r("By", esc(memberName(sh.opened_by))) + r("Closed", fmtDT(sh.closed_at)) + r("By", esc(memberName(sh.closed_by))) + "<hr>" +
      r("Orders", c.sales || 0) + r("Sales total", N(c.total)) + r("Cash", N((c.byMethod || {}).cash)) + r("Transfer", N((c.byMethod || {}).transfer)) + r("POS card", N((c.byMethod || {}).card)) + "<hr>" +
      r("Member card", N((c.byMethod || {}).member)) + (c.topups ? r("Card top-ups", N(c.topups)) + r("  of which cash", N(c.topupCash)) : "") + "<hr>" + r("Opening float", N(sh.opening_float)) + r("Cash expenses", N(c.cashExpenses)) + r("Expected cash", N(sh.expected_cash)) + r("Counted cash", N(sh.counted_cash)) + '<div class="r tot"><span>Variance</span><span>' + N(sh.variance) + "</span></div><hr>" +
      '<div class="c">Signature: ____________</div></div>';
  }
  window.UI.shiftReportHtml = shiftReportHtml;

  /* ---------- sync panel ---------- */
  ACT["sync-panel"] = function () {
    var st = store.status(), ob = store.outbox(), is = store.issues(), dev = store.getMeta("device");
    modal("Sync", '<div class="grid3"><div class="kpi"><div class="l">Connection</div><div class="v" style="font-size:20px">' + (st.online ? "Online" : "Offline") + '</div></div><div class="kpi" style="--c:var(--yellow)"><div class="l">Waiting to sync</div><div class="v">' + st.pending +
      '</div></div><div class="kpi" style="--c:var(--green)"><div class="l">Last synced</div><div class="v" style="font-size:18px">' + (st.lastSync ? fmtDT(st.lastSync) : "—") + "</div></div></div>" +
      (st.lastError ? '<div class="banner red mt">Last attempt: ' + esc(st.lastError) + " — retrying automatically.</div>" : "") +
      (is.length ? '<h3 class="mt">Refused by the server</h3><p class="small muted">These changes were not accepted (usually a permission rule). The server\'s version is kept.</p><table class="t">' + is.map(function (i) {
        return "<tr><td>" + esc(i.table) + '</td><td class="small">' + esc(i.reason) + '</td><td class="small">' + fmtDT(i.at) + '</td><td><button class="btn sm" data-act="issue-clear" data-id="' + esc(i.op_id) + '">Dismiss</button></td></tr>'; }).join("") + "</table>" : "") +
      (ob.length ? '<h3 class="mt">Waiting</h3><table class="t">' + ob.slice(0, 40).map(function (o) { return "<tr><td>" + esc(o.table) + '</td><td class="small">' + fmtDT(o.at) + "</td></tr>"; }).join("") + "</table>" + (ob.length > 40 ? '<p class="small muted">…and ' + (ob.length - 40) + " more</p>" : "") : "") +
      '<p class="small muted mt">Device till code <b>' + esc(dev.short) + "</b> · everything you do is saved on this device first and sent to the server when online. Install: browser menu → “Install app” / “Add to Home Screen”.</p>",
      '<button class="btn" data-act="close-modal">Close</button><button class="btn red" id="syncnow">Sync now</button>', "");
    $("#syncnow").onclick = async function () { this.disabled = true; var r = await store.sync(); toast(r.ok ? "Synced." : r.offline ? "Offline — will sync when back online." : "Sync problem: " + (r.error || r.reason), r.ok ? "ok" : "err"); closeModal(); };
  };
  ACT["issue-clear"] = async function (el) { await store.clearIssue(el.getAttribute("data-id")); ACT["sync-panel"](); };

  window.addEventListener("load", function () { boot().catch(function (e) { console.error(e); document.getElementById("app").innerHTML = '<div class="banner red" style="margin:40px">Could not start: ' + esc(e.message) + "</div>"; }); });
})();
