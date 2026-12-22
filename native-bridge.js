/* QA Document Control native bridge: only runs inside the Android / iOS app (Capacitor).
   In a normal browser it does nothing.
   - Downloads (blob/data links with a download name) are saved to the app's files and handed
     to the system share sheet, so they can be saved to Files / Drive or opened in another app.
   - PDFs in the file viewer open in the system PDF viewer (Android's WebView can't show PDFs inline).
   - Android: file inputs offer "Take photo" (camera) as well as choosing files / photos.
   - Status bar navy; iOS draws a navy strip under the status bar. */
(function init(again) {
  var C = window.Capacitor;
  if (!C && !again) { document.addEventListener("DOMContentLoaded", function () { init(true); }); return; }
  if (!C || !C.isNativePlatform || !C.isNativePlatform() || window.__qaNative) return;
  window.__qaNative = true;
  var P = C.Plugins || {}, plat = C.getPlatform(), NAVY = "#0A2463";
  var FS = P.Filesystem, SH = P.Share, FO = P.FileOpener, CAM = P.Camera, SB = P.StatusBar;
  document.documentElement.classList.add("is-native", "is-native-" + plat);

  function q(fn) { try { var r = fn(); if (r && r.catch) r.catch(function () {}); return r; } catch (e) {} }
  q(function () { return SB && SB.setStyle({ style: "DARK" }); });
  if (plat === "android") { q(function () { return SB && SB.setBackgroundColor({ color: NAVY }); }); q(function () { return SB && SB.setOverlaysWebView({ overlay: false }); }); }

  /* ---- iOS: paint the status-bar area navy ---- */
  function iosChrome() {
    var vp = document.querySelector('meta[name="viewport"]');
    if (vp && !/viewport-fit/.test(vp.content)) vp.content += ", viewport-fit=cover";
    var st = document.createElement("style");
    st.textContent = "html.is-native-ios body{padding-bottom:env(safe-area-inset-bottom,0px)}" +
      "#qa-native-sb{position:fixed;left:0;right:0;top:0;height:env(safe-area-inset-top,0px);background:" + NAVY + ";z-index:2147483647;pointer-events:none}";
    document.head.appendChild(st);
    var d = document.createElement("div"); d.id = "qa-native-sb"; document.body.appendChild(d);
  }

  /* ---- toast ---- */
  var toastEl = null, toastT = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.setAttribute("role", "status");
      toastEl.style.cssText = "position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);max-width:86vw;background:" + NAVY + ";color:#fff;padding:12px 18px;border-radius:12px;font:600 14px -apple-system,system-ui,Roboto,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.3);z-index:2147483647;transition:opacity .2s";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg; toastEl.style.opacity = "1";
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.style.opacity = "0"; }, 3200);
  }

  /* ---- save a blob to the app's cache and return its native uri ---- */
  function toBase64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { var s = String(r.result); res(s.slice(s.indexOf(",") + 1)); };
      r.onerror = function () { rej(r.error); };
      r.readAsDataURL(blob);
    });
  }
  function safeName(n) { return String(n || "file").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").slice(0, 120) || "file"; }
  function saveBlob(blob, name) {
    if (!FS) return Promise.reject(new Error("Filesystem unavailable"));
    var path = "qa-files/" + Date.now() + "/" + safeName(name);
    return toBase64(blob).then(function (data) {
      return FS.writeFile({ path: path, data: data, directory: "CACHE", recursive: true });
    }).then(function (r) { return r.uri; });
  }
  function hrefBlob(href) { return fetch(href).then(function (r) { return r.blob(); }); }
  function mimeOf(name, blob) {
    if (blob && blob.type) return blob.type;
    var e = (String(name).split(".").pop() || "").toLowerCase();
    return { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", csv: "text/csv", json: "application/json",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }[e] || "application/octet-stream";
  }

  /* ---- downloads: <a download href="blob:..."> ---- */
  function nativeDownload(href, name) {
    var blob;
    return hrefBlob(href).then(function (b) { blob = b; return saveBlob(b, name); }).then(function (uri) {
      if (SH) return SH.share({ title: name, dialogTitle: "Save or open " + name, files: [uri] }).catch(function (e) {
        if (/cancel/i.test(String(e && (e.message || e)))) return;
        if (FO) return FO.open({ filePath: uri, contentType: mimeOf(name, blob), openWithDefault: true });
        throw e;
      });
      if (FO) return FO.open({ filePath: uri, contentType: mimeOf(name, blob), openWithDefault: true });
    }).catch(function (e) { toast("Couldn't save " + name + ": " + (e && e.message || e)); });
  }
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var href = this.getAttribute("href") || "";
    if (this.hasAttribute("download") && /^(blob|data):/.test(href)) { nativeDownload(this.href, this.getAttribute("download") || "download"); return; }
    return origClick.apply(this, arguments);
  };
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest("a[download]");
    if (!a) return;
    var href = a.getAttribute("href") || "";
    if (/^(blob|data):/.test(href)) { e.preventDefault(); nativeDownload(a.href, a.getAttribute("download") || "download"); }
  }, true);

  /* ---- viewer: PDFs open in the system viewer ---- */
  function openNative(href, name, type) {
    return hrefBlob(href).then(function (b) { return saveBlob(b, name).then(function (uri) {
      if (FO) return FO.open({ filePath: uri, contentType: type || mimeOf(name, b), openWithDefault: true });
      if (SH) return SH.share({ title: name, files: [uri] });
    }); }).catch(function (e) { if (!/cancel/i.test(String(e && (e.message || e)))) toast("Couldn't open " + name + ": " + (e && e.message || e)); });
  }
  function fixPdfFrames(root) {
    var frames = (root || document).querySelectorAll("iframe[src^='blob:']:not([data-qa-native])");
    [].forEach.call(frames, function (f) {
      f.setAttribute("data-qa-native", "1");
      var name = f.title || (document.getElementById("x-v-title") || {}).textContent || "document.pdf";
      if (!/\.pdf$/i.test(name)) name += ".pdf";
      var href = f.src;
      var box = document.createElement("div");
      box.style.cssText = "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:36px 16px;text-align:center;font:15px -apple-system,system-ui,Roboto,sans-serif";
      var p = document.createElement("p"); p.style.margin = "0"; p.textContent = "This PDF opens in your phone's PDF viewer.";
      var b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = "Open PDF";
      b.style.cssText = "background:" + NAVY + ";color:#fff;border:0;border-radius:10px;padding:12px 24px;font-weight:700;font-size:15px";
      b.addEventListener("click", function () { openNative(href, name, "application/pdf"); });
      box.appendChild(p); box.appendChild(b);
      f.replaceWith(box);
      openNative(href, name, "application/pdf");
    });
  }

  /* ---- Android: offer the camera for file inputs ---- */
  var bypass = false, sheet = null;
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }
  function acceptsImages(inp) { var a = (inp.accept || "").toLowerCase(); return !a || /image|\.jpe?g|\.png|\.heic|\.webp/.test(a); }
  function attachPhoto(inp) {
    CAM.getPhoto({ source: "CAMERA", resultType: "base64", quality: 85, correctOrientation: true, saveToGallery: false }).then(function (ph) {
      var fmt = (ph.format || "jpeg").toLowerCase(), bin = atob(ph.base64String), u = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      var d = new Date(), pad = function (n) { return ("0" + n).slice(-2); };
      var name = "photo-" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + "." + (fmt === "jpeg" ? "jpg" : fmt);
      var file = new File([u], name, { type: "image/" + fmt });
      var dt = new DataTransfer(); dt.items.add(file);
      inp.files = dt.files;
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.dispatchEvent(new Event("change", { bubbles: true }));
    }).catch(function (e) { if (!/cancel/i.test(String(e && (e.message || e)))) toast("Camera: " + (e && e.message || e)); });
  }
  function showSheet(inp) {
    closeSheet();
    sheet = document.createElement("div");
    sheet.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:2147483647;display:flex;align-items:flex-end;justify-content:center;font:16px Roboto,system-ui,sans-serif";
    var card = document.createElement("div");
    card.style.cssText = "background:#fff;width:100%;max-width:520px;border-radius:18px 18px 0 0;padding:10px 0 calc(12px + env(safe-area-inset-bottom,0px))";
    function row(label, fn) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = label;
      b.style.cssText = "display:block;width:100%;text-align:left;background:none;border:0;padding:16px 24px;font-size:16px;color:" + (fn ? NAVY : "#666") + ";font-weight:" + (fn ? 600 : 400);
      b.addEventListener("click", function () { closeSheet(); if (fn) fn(); });
      card.appendChild(b);
    }
    row("Take photo", function () { attachPhoto(inp); });
    row("Choose files or photos", function () { bypass = true; try { inp.click(); } finally { setTimeout(function () { bypass = false; }, 0); } });
    row("Cancel", null);
    sheet.appendChild(card);
    sheet.addEventListener("click", function (e) { if (e.target === sheet) closeSheet(); });
    document.body.appendChild(sheet);
  }
  if (plat === "android" && CAM) {
    document.addEventListener("click", function (e) {
      var inp = e.target;
      if (bypass || !inp || inp.tagName !== "INPUT" || inp.type !== "file" || inp.disabled || !acceptsImages(inp)) return;
      e.preventDefault(); e.stopPropagation();
      showSheet(inp);
    }, true);
  }

  function ready() {
    if (plat === "ios") iosChrome();
    fixPdfFrames(document);
    new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length) { fixPdfFrames(document); break; } })
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) ready(); else document.addEventListener("DOMContentLoaded", ready);
})(false);
