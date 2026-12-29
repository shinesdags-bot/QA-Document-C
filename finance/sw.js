/* Meats R Us Finance service worker: the app shell opens with no internet and shows the last figures saved on this device
   (IndexedDB). Saving changes needs internet in v1. Supabase calls are never cached. Scope: /finance/ only. */
const VERSION = "1.0.1";
const CACHE = "mru-fin-v" + VERSION;
const FILES = ["./", "index.html", "config.js?v=" + VERSION, "supabase.js?v=" + VERSION, "fin-roles.js?v=" + VERSION, "fin-store.js?v=" + VERSION, "fin-app.js?v=" + VERSION,
  "logo.png", "favicon.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "manifest.webmanifest", "xd-mark.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("mru-fin-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin || !u.pathname.includes("/finance/")) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request, { ignoreSearch: u.pathname.endsWith("/") || u.pathname.endsWith(".html") });
    const net = fetch(e.request).then((r) => { if (r && r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net; if (r) return r;
    return (await c.match("./")) || Response.error();
  })());
});
