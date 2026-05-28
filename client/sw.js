// Service Worker — cacheo del app shell para operación offline-first (ADR-10).
// Estrategia: app shell cache-first; API siempre network-only (datos transaccionales).
const CACHE = 'sed-shell-v1';
const SHELL = [
  '/', '/index.html',
  '/css/tokens.css', '/css/app.css',
  '/js/app.js', '/js/api.js', '/js/store.js', '/js/ui.js',
  '/js/idb.js', '/js/sync.js',
  '/js/views/home.js', '/js/views/login.js', '/js/views/exam.js',
  '/js/views/admin.js', '/js/views/reports.js', '/js/views/governance.js',
  '/manifest.webmanifest', '/assets/favicon.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;            // mutaciones siempre a la red
  if (url.pathname.startsWith('/api/')) return;       // API network-only

  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request)
        .then((res) => {
          if (res.ok && url.origin === location.origin) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => caches.match('/index.html')); // fallback SPA offline
    })
  );
});
