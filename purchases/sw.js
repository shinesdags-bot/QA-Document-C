/* Meats R Us Purchases service worker: the app shell opens with no internet; data comes from the device cache (IndexedDB)
   and queued changes sync when back online. Supabase calls are never cached. Scope: /purchases/ only. */
const VERSION = "1.0.3";
const CACHE = "mru-pur-v" + VERSION;
const FILES = ["./", "index.html", "config.js?v=" + VERSION, "supabase.js?v=" + VERSION, "pur-store.js?v=" + VERSION, "pur-app.js?v=" + VERSION,
  "logo.png", "favicon.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "manifest.webmanifest", "xd-mark.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("mru-pur-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin || !u.pathname.includes("/purchases/")) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request, { ignoreSearch: u.pathname.endsWith("/") || u.pathname.endsWith(".html") });
    const net = fetch(e.request).then((r) => { if (r && r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net; if (r) return r;
    return (await c.match("./")) || Response.error();
  })());
});
