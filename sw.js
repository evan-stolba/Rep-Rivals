// Service worker: lets the app open and work with no signal (e.g. in a gym basement).
// Bump CACHE when app files change so phones pick up the new version.
const CACHE = 'reprivals-v19';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'exercises.js', 'body.js', 'icons.js', 'plan.js', 'config.js', 'cloud.js', 'manifest.json', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's own cache so the offline copy is always the newest version
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Network first (so updates show up), fall back to the cached copy when offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const own = new URL(e.request.url).origin === self.location.origin;
  // Our own files: fetch by URL with cache 'no-cache' so the server is always asked for the newest version.
  // (Passing options together with a page-navigation request isn't allowed, so we fetch by URL instead.)
  const net = own ? fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(e.request);
  e.respondWith(
    net
      .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});
