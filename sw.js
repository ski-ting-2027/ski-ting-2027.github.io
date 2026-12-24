// Keeps the app itself working with no signal. That includes our own map.
const V = 'skiting-11';
const SHELL = ['./', 'index.html', 'app.js', 'data.js', 'map.js', 'map/ski.json', 'map/base-00.webp', 'map/base-01.webp', 'map/base-02.webp', 'map/base-03.webp', 'map/base-10.webp', 'map/base-11.webp', 'map/base-12.webp', 'map/base-13.webp', 'map/base-20.webp', 'map/base-21.webp', 'map/base-22.webp', 'map/base-23.webp', 'map/height.bin', 'map/pano-00.webp', 'map/pano-01.webp', 'map/pano-02.webp', 'map/pano-10.webp', 'map/pano-11.webp', 'map/pano-12.webp', 'map/pano-20.webp', 'map/pano-21.webp', 'map/pano-22.webp', 'config.js', 'manifest.webmanifest', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/supabase.js', 'vendor/barlow-latin-400-normal.woff2', 'vendor/barlow-latin-500-normal.woff2', 'vendor/barlow-latin-600-normal.woff2', 'vendor/barlow-latin-700-normal.woff2', 'vendor/barlow-condensed-latin-700-normal.woff2', 'icons/192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!hit) return net;
    net.catch(() => {});
    return Promise.race([net.catch(() => hit), new Promise((r) => setTimeout(() => r(hit), 2500))]);
  })());
});
