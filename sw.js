// Keeps a copy of the site so it opens without internet. The newest files are
// taken from the network first. Account data never passes through here.
const CACHE = 'amol-safar-v1';
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'vendor/firebase.js', 'fonts/Amiri-Regular.ttf',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'js/main.js', 'js/config.js', 'js/core.js', 'js/model.js', 'js/account.js',
  'js/bn-web.js', 'js/gen/bn.js', 'js/gen/library.js', 'js/gen/places.js', 'js/data/store.js', 'js/data/repo.js',
  'js/data/report.js', 'js/data/merge.js', 'js/data/sync.js', 'js/data/firebase.js', 'js/ui/dom.js', 'js/ui/today.js',
  'js/ui/progress.js', 'js/ui/more.js', 'js/ui/auth.js', 'js/ui/painter.js', 'js/ui/export.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return response;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
