// Henter altid nyeste version, når der er net, og bruger den gemte kopi uden net.
const CACHE = 'lektieapp';
const FILES = ['./', 'index.html', 'style.css', 'data.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await fetch(e.request.url, { cache: 'no-cache' });
      if (r.ok) await cache.put(e.request.url, r.clone());
      return r;
    } catch {
      return (await cache.match(e.request.url, { ignoreSearch: true })) || Response.error();
    }
  })());
});
