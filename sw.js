// Offline-Cache: App-Dateien werden gespeichert, damit das Spiel ohne Internet läuft.
const VERSION = 'dc-v108';
const AUDIO = 'dc-audio-1';
const LIB = 'dc-lib-1';   // Firebase-Bausteine (Konto, Online) – feste Version, ändern sich nie
const FILES = ['./', './index.html', './style.css', './manifest.webmanifest',
  './js/i18n-en.js', './js/i18n.js', './js/kv.js', './js/core.js', './js/career.js', './js/app.js', './js/ui.js', './js/match.js', './js/home.js', './js/training.js', './js/cricket.js', './js/wcup.js',
  './js/story.js', './js/party.js', './js/plan.js', './js/cup.js', './js/insights.js', './js/pro.js', './js/prefs.js', './js/calls.js', './js/faces.js', './js/mods.js', './js/logos.js', './js/tv.js', './js/paths.js', './js/brand.js', './js/gear.js', './js/life.js', './js/feel.js', './js/seasonplus.js', './js/extras.js', './js/attrs.js', './js/world.js', './js/board.js', './js/storage.js', './js/backup.js', './js/account.js', './js/social.js', './js/league.js', './js/live.js', './js/onboard.js', './js/moments.js', './js/ring.js', './js/camera.js', './js/about.js',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './datenschutz.html', './impressum.html'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== AUDIO && k !== LIB).map(k => caches.delete(k)))));
  self.clients.claim();
});
// Netzwerk zuerst (Updates kommen sofort an), sonst Cache
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Ansagen ändern sich nicht: Cache zuerst, eigener Speicher, der Updates überlebt
  if (/\/audio\/calls\/.+\.mp3$/.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(AUDIO).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  // Firebase-Bibliothek: Adresse enthält die Version → Cache zuerst (schnellerer Start, Konto auch offline bekannt)
  if (/^https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\//.test(e.request.url)) {
    e.respondWith(caches.open(LIB).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  // bei schlechtem Netz (Vereinsheim, Keller) nicht ewig warten: nach 3 s die gespeicherte Fassung nehmen,
  // die frische Datei landet trotzdem im Hintergrund im Speicher und gilt beim nächsten Start
  const same = new URL(e.request.url).origin === location.origin;
  // eigene Dateien immer beim Server nachfragen (no-cache = kurz prüfen, ob sich etwas geändert hat) –
  // sonst liefert der Browser bis zu 10 Minuten lang die alte Fassung aus seinem Zwischenspeicher, auch nach einem Update
  const net = (same ? fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' }) : fetch(e.request)).then(r => {   // Seitenaufrufe lassen sich nicht umbauen, deshalb dort nur die Adresse
    if (r.ok && same) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return r;
  });
  e.respondWith(caches.match(e.request).then(hit => {
    if (!hit) return net.catch(() => Response.error());
    return Promise.race([net.then(r => r.ok ? r : hit).catch(() => hit), new Promise(res => setTimeout(() => res(hit), 3000))]);
  }));
});
