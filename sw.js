// Offline-Cache: App-Dateien werden gespeichert, damit das Spiel ohne Internet läuft.
const VERSION = 'dc-v33';
const FILES = ['./', './index.html', './style.css', './manifest.webmanifest',
  './js/core.js', './js/career.js', './js/app.js', './js/ui.js', './js/match.js', './js/home.js', './js/training.js', './js/cricket.js', './js/wcup.js',
  './js/story.js', './js/party.js', './js/plan.js', './js/cup.js', './js/insights.js', './js/pro.js', './js/prefs.js', './js/tv.js', './js/paths.js', './js/brand.js', './js/extras.js', './js/attrs.js', './js/world.js', './js/board.js', './js/storage.js', './js/backup.js',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))));
  self.clients.claim();
});
// Netzwerk zuerst (Updates kommen sofort an), sonst Cache
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone();
    if (r.ok && new URL(e.request.url).origin === location.origin) caches.open(VERSION).then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request)));
});
