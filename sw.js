// Blistra service worker: the app opens even offline.
// Network first (so updates arrive at once), cached copy as fallback.
// Only this site's own files are cached; Firebase traffic is never touched.
const CACHE = "blistra-v3.7.1";
const SHELL = ["./", "index.html", "css/blistra.css", "js/main.js", "manifest.webmanifest", "img/icon.svg", "img/icon-192.png",
  "fonts/atkinson-hyperlegible-latin-400-normal.woff2", "fonts/atkinson-hyperlegible-latin-700-normal.woff2", "fonts/bricolage-grotesque-latin-wght-normal.woff2"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  // heavy files that rarely change (3D engine, 3D model, fonts, pictures): from the cache at once,
  // refreshed in the background for next time
  if (/\/(vendor|fonts|img)\//.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then(c => c.match(e.request).then(hit => {
      const net = fetch(e.request).then(r => { if (r.ok && r.type === "basic") c.put(e.request, r.clone()); return r; });
      return hit ? (net.catch(() => {}), hit) : net;
    })));
    return;
  }
  // page code: always ask the server if there is something newer (a quick "not modified" when not),
  // so a new version never mixes with old files from the browser cache
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then(r => { if (r.ok && r.type === "basic") { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(cs => (cs.length ? cs[0].focus() : self.clients.openWindow("./"))));
});
