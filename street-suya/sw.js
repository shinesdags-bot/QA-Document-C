/* Street Suya service worker: the whole app is cached so tills open with no internet.
   App files: cache-first with background refresh. Supabase API calls are never cached (the app's own IndexedDB holds data). */
var VERSION = "ss-v1.6.2";
var FILES = ["./", "index.html", "app.css?v=1.6.2", "config.js?v=1.6.2", "supabase.js", "logic.js?v=1.6.2", "store.js?v=1.6.2", "app.js?v=1.6.2", "views.js?v=1.6.2", "expenses.js?v=1.6.2", "reports.js?v=1.6.2", "v15.js?v=1.6.2",
  "manifest.webmanifest", "logo.png", "logo-receipt.png", "favicon.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon-180.png", "xd-mark.png",
  "img/balangu.jpg",  "img/burger-combo.jpg",  "img/card-classic.jpg",  "img/card-gold.jpg",  "img/card-platinum.jpg",  "img/cheesesteak-burger.jpg",  "img/chicken-burger.jpg",  "img/chicken-wings.jpg",  "img/coleslaw.jpg",  "img/drinks-bottles.jpg",  "img/fries.jpg",  "img/gizzard.jpg",  "img/green-drink.jpg",  "img/grill-combo.jpg",  "img/grill-hero.jpg",  "img/jollof-kombo.jpg",  "img/liver.jpg",  "img/plantain.jpg",  "img/rice-combo.jpg",  "img/shawarma-feature.jpg",  "img/shawarma.jpg",  "img/suya-plated.jpg",  "img/suya-rice.jpg",  "img/tozo.jpg",  "img/turkey-wings.jpg",  "img/water-biyam.jpg",  "img/zobo-drink.jpg",
  "img/vibe/hero-grill.webp", "img/vibe/stall-lights.webp", "img/vibe/suya-paper.webp", "img/vibe/jollof-shawarma.webp", "img/vibe/grill-strip.webp"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf("ss-") === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(e.request, { ignoreSearch: false }).then(function (hit) {
      var net = fetch(e.request).then(function (r) { if (r && r.ok) c.put(e.request, r.clone()); return r; }).catch(function () { return hit || c.match("index.html"); });
      return hit || net;
    });
  }));
});
