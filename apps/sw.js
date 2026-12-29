/* Meats 'R' Us app launcher service worker: the launcher opens with no internet. Cache-first with background refresh.
   Scope /apps/ only. Supabase calls are never cached. */
const VERSION = "1.0.1";
const CACHE = "mru-hub-v" + VERSION;
const B = ["qa", "inventory", "production", "procurement", "finance", "street-suya", "logistics", "crm", "hr", "ceo"].map((n) => "img/" + n + ".webp");
const FILES = ["./", "index.html", "config.js?v=" + VERSION, "supabase.js?v=" + VERSION, "hub.js?v=" + VERSION, "manifest.webmanifest",
  "favicon.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "img/mru-main-logo.png", "icon-maskable-512.png", "img/xd@2x.png"].concat(B);
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("mru-hub-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin || !u.pathname.includes("/apps/")) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(e.request, { ignoreSearch: u.pathname.endsWith("/") || u.pathname.endsWith(".html") });
    const net = fetch(e.request).then((r) => { if (r && r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net; if (r) return r;
    return (await c.match("./")) || Response.error();
  })());
});
