/* ============================================================
   DARTS APP – Datensicherheit
   1) Automatische Sicherungen im Gerätespeicher (IndexedDB, gzip)
   2) Sicherungsdatei teilen/laden (iPhone: „In Dateien sichern“)
   3) Online-Abgleich Handy ↔ PC über ein geheimes GitHub-Gist,
      Ende-zu-Ende verschlüsselt (PBKDF2 → AES-GCM) – der Server
      sieht nur Zufallsdaten. Token und Passwort gibt nur der Nutzer ein.
   ============================================================ */

const SYNC_KEY = 'dartsSync_v1';            // eigener Schlüssel: wird von Wiederherstellungen nicht überschrieben
const SYNC_HDR = 'darts-sync.json';
const SYNC_PART = i => `darts-sync-${i}.txt`;
const SYNC_ITER = 600000;
const SYNC_CHUNK = 900000;                  // < 1 MB pro Datei, damit die Gist-API nichts abschneidet
const GH_API = 'https://api.github.com';
const SYNC = { busy: false, applying: false, quiet: 0, timer: null, bTimer: null, lastCheck: 0, status: '' };
let SYNCM = loadSyncMeta();

function loadSyncMeta() { try { return Object.assign({ changedAt: 0 }, JSON.parse(localStorage.getItem(SYNC_KEY) || '{}')); } catch (e) { return { changedAt: 0 }; } }
function saveSyncMeta() { try { localStorage.setItem(SYNC_KEY, JSON.stringify(SYNCM)); } catch (e) { } }
function syncOn() { return !!(SYNCM.token && SYNCM.gistId) || !!SYNCM.uid; }
function autoSync() { return syncOn() && (SYNCM.uid ? true : !!SYNCM.auto); }   // mit Konto immer automatisch
function gistOn() { return !!(SYNCM.token && SYNCM.gistId); }
function deviceGuess() {
  const u = navigator.userAgent;
  return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows-PC' : /Mac/.test(u) ? 'Mac' : 'Gerät';
}

/* ---------------- Änderungen mitbekommen ---------------- */
function markChanged() {
  if (SYNC.applying || SYNC.quiet) return;
  SYNCM.changedAt = Date.now(); saveSyncMeta();
  clearTimeout(SYNC.bTimer); SYNC.bTimer = setTimeout(() => backupMaybe(), 8000);
  if (autoSync()) {
    clearTimeout(SYNC.timer);
    const wait = SYNCM.uid ? 15000 : Math.max(45000, 5 * 60000 - (Date.now() - (SYNCM.pushAt || 0)));
    SYNC.timer = setTimeout(syncWhenIdle, wait);
  }
}
// während eines Spiels nicht hochladen (jede Aufnahme speichert) – erst wenn das Spiel vorbei ist
function syncWhenIdle() {
  clearTimeout(SYNC.timer);
  if (gameOnScreen() && document.visibilityState === 'visible') { SYNC.timer = setTimeout(syncWhenIdle, 20000); return; }
  syncNow(false);
}
(function wrapSaves() {
  for (const fn of ['saveApp', 'save', 'savePhotos', 'writeMeta']) {
    const orig = window[fn];
    if (typeof orig !== 'function') continue;
    window[fn] = function (...a) { const r = orig.apply(this, a); markChanged(); return r; };
  }
})();

/* ---------------- Daten sammeln & anwenden ---------------- */
// Die Kamera-Einrichtung gehört zum Gerät: Ein geladener Stand bringt sie nur mit, wenn es hier noch keine gibt – sonst wäre am PC
// der Kamera-Ring weg, sobald am Handy weitergespielt wurde. Und sie ist kein Spielstand: Kameras einrichten macht dieses Gerät nicht „neuer“
const DEV_SET = ['camMulti', 'camCal', 'camAuto'];
function collectBackup() {
  SYNC.quiet++;
  try {
    if (typeof S !== 'undefined' && S) save();
    const slots = {};
    for (let i = 1; i <= SLOT_COUNT; i++) { const t = kvGet(SLOT_KEY(i)); if (t) slots[i] = JSON.parse(t); }
    return { _type: 'darts-app', v: 3, at: Date.now(), app: { ...APP, activeMatch: null, activeCricket: null, activeParty: null }, slots, meta: readMeta(), photos: PHOTOS };
  } finally { SYNC.quiet--; }
}
function backupSummary(d) {
  const slots = Object.keys(d.slots || {});
  const meta = d.meta || {};
  return { profiles: (d.app && d.app.profiles || []).length, careers: slots.length, games: (d.app && d.app.history || []).length,
    seasons: slots.map(i => meta[i] && meta[i].year).filter(Boolean) };
}
function sumText(s) {
  if (!s) return '';
  return `${s.profiles} Profil${s.profiles === 1 ? '' : 'e'} · ${s.careers ? s.careers + ' Karriere' + (s.careers > 1 ? 'n' : '') + (s.seasons.length ? ' (' + s.seasons.join(', ') + ')' : '') : 'keine Karriere'} · ${s.games} Spiele`;
}
function applyBackup(d) {
  if (!d || d._type !== 'darts-app') throw new Error('Keine Darts-Sicherung');
  // alles oder nichts: alte Einträge merken, bei vollem Speicher zurückschreiben
  const keys = [APP_KEY, PHOTO_KEY, META_KEY];
  for (let i = 1; i <= SLOT_COUNT; i++) keys.push(SLOT_KEY(i));
  const old = {};
  for (const k of keys) old[k] = kvGet(k);
  const put = (k, v) => { try { kvSet(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch (e) { return false; } };
  SYNC.applying = true;
  try {
    // Karrieren zuerst (größter Brocken), damit der Platz der alten Stände frei wird
    for (let i = 1; i <= SLOT_COUNT; i++) kvDel(SLOT_KEY(i));
    const slots = d.slots || (d.career ? { 1: d.career } : {});
    let ok = true;
    for (const [i, sv] of Object.entries(slots)) {
      if (put(SLOT_KEY(i), sv)) continue;
      if (typeof compactState === 'function') compactState(sv, true);   // wie beim normalen Speichern verkleinern
      if (!put(SLOT_KEY(i), sv)) { ok = false; break; }
    }
    const app = Object.assign(defaultApp(), d.app);
    app.settings = Object.assign(defaultApp().settings, app.settings);
    for (const k of DEV_SET) if (APP && APP.settings && APP.settings[k] != null) app.settings[k] = APP.settings[k];
    ok = ok && put(META_KEY, d.meta || {}) && put(APP_KEY, app) && put(PHOTO_KEY, d.photos || {});
    if (!ok) {
      for (const k of keys) kvDel(k);
      for (const k of keys) if (old[k] != null) put(k, old[k]);
      throw new SyncErr('full', 'Speicher voll – der neue Stand passt nicht auf dieses Gerät. Dein bisheriger Stand ist unverändert.');
    }
    // erst jetzt den Speicher im Arbeitsspeicher umstellen; laufende Spiele verwerfen – der neue Stand gilt
    AM = null; CG = null; PG = null; TR = null;
    if (typeof setAwake === 'function') setAwake(false);
    APP = app;
    PHOTOS = d.photos || {};
    for (let i = 1; i <= SLOT_COUNT; i++) kvDel(LIVE_SLOT(i));
    try { localStorage.removeItem(APP_LIVE_KEY); } catch (e) { }
    unloadCareer();
    for (let i = 1; i <= SLOT_COUNT; i++) if (hasSlot(i) && loadSlot(i)) { save(); unloadCareer(); }
    if (typeof applyLook === 'function') applyLook();
  } finally { SYNC.applying = false; }
}

/* ---------------- Komprimieren & Kodieren ---------------- */
async function gzipStr(str) {
  if (typeof CompressionStream === 'undefined') return null;
  const s = new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function gunzipBytes(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(s).text();
}
async function packJSON(obj) {
  const json = JSON.stringify(obj);
  const gz = await gzipStr(json);
  return gz ? { enc: 'gz', bytes: gz, size: json.length } : { enc: 'raw', bytes: new TextEncoder().encode(json), size: json.length };
}
async function unpackJSON(enc, u8) { return JSON.parse(enc === 'gz' ? await gunzipBytes(u8) : new TextDecoder().decode(u8)); }
function toB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function fromB64(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
// Fingerabdruck des Spielstands ohne flüchtige Zeitstempel und Kamera-Einrichtung – verhindert unnötiges Hin- und Herladen
async function stateHash(d) {
  const st = (d.app && d.app.settings) || {}, app = DEV_SET.some(k => k in st) ? { ...d.app, settings: Object.fromEntries(Object.entries(st).filter(([k]) => !DEV_SET.includes(k))) } : d.app;
  const meta = Object.fromEntries(Object.entries(d.meta || {}).map(([k, v]) => [k, v && typeof v === 'object' ? { ...v, updated: 0 } : v]));
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([app, d.slots, d.photos, meta])));
  return toB64(new Uint8Array(buf));
}
function fmtKB(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
function fmtDT(t) { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
function agoText(t) {
  if (!t) return 'noch nie';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'gerade eben'; if (m < 60) return `vor ${m} Min.`;
  const h = Math.round(m / 60); if (h < 24) return `vor ${h} Std.`;
  const d = Math.round(h / 24); return `vor ${d} Tag${d === 1 ? '' : 'en'}`;
}

/* ---------------- Gerätespeicher (IndexedDB) ---------------- */
const BDB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('dartsBackup', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('snaps', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('keys'); };
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async run(store, mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode), req = fn(t.objectStore(store));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  },
  all() { return this.run('snaps', 'readonly', s => s.getAll()); },
  get(id) { return this.run('snaps', 'readonly', s => s.get(id)); },
  add(rec) { return this.run('snaps', 'readwrite', s => s.add(rec)); },
  del(id) { return this.run('snaps', 'readwrite', s => s.delete(id)); },
  getKey(k) { return this.run('keys', 'readonly', s => s.get(k)); },
  setKey(k, v) { return this.run('keys', 'readwrite', s => s.put(v, k)); },
  delKey(k) { return this.run('keys', 'readwrite', s => s.delete(k)); },
};
async function snapshotNow(reason = 'Automatisch') {
  if (typeof indexedDB === 'undefined' || !APP || !APP.profiles.length) return null;
  try {
    const d = collectBackup();
    const p = await packJSON(d);
    const id = await BDB.add({ at: Date.now(), reason, enc: p.enc, bytes: p.bytes, size: p.bytes.length, raw: p.size, sum: backupSummary(d) });
    SYNCM.lastBackupAt = Date.now(); saveSyncMeta();
    await pruneSnaps();
    if (navigator.storage && navigator.storage.persist && !SYNCM.persistAsked) { SYNCM.persistAsked = true; saveSyncMeta(); navigator.storage.persist().catch(() => {}); }
    return id;
  } catch (e) { console.warn('Sicherung fehlgeschlagen', e); return null; }
}
// behalten: die 5 neuesten + je eine pro Tag für bis zu 14 Tage
async function pruneSnaps() {
  const all = (await BDB.all()).sort((a, b) => b.at - a.at);
  const keep = new Set(), days = new Set();
  all.forEach((s, i) => {
    const d = ymd(new Date(s.at));
    if (i < 5) { keep.add(s.id); days.add(d); }
    else if (!days.has(d) && days.size < 14) { keep.add(s.id); days.add(d); }
  });
  for (const s of all) if (!keep.has(s.id)) await BDB.del(s.id);
}
function backupMaybe(force) {
  if (typeof WIPING !== 'undefined' && WIPING) return; // „Alle Daten löschen“ läuft
  const last = SYNCM.lastBackupAt || 0, now = Date.now();
  const dirty = (SYNCM.changedAt || 0) > last;
  if (force || (dirty && now - last > 30 * 60000) || now - last > 24 * 3600000) return snapshotNow(force || 'Automatisch');
  return Promise.resolve(null);
}
async function restoreSnap(id) {
  const rec = await BDB.get(id);
  if (!rec) return toast('Sicherung nicht gefunden');
  if (!confirm(`Stand vom ${fmtDT(rec.at)} wiederherstellen?\n\nDer jetzige Stand wird vorher automatisch gesichert.`)) return;
  try {
    const d = await unpackJSON(rec.enc, rec.bytes);
    await snapshotNow('Vor Wiederherstellung');
    applyBackup(d);
    closeModal(); toast('Sicherung wiederhergestellt'); go('play');
  } catch (e) { toast(e instanceof SyncErr ? esc(e.message) : 'Sicherung konnte nicht gelesen werden'); }
}
async function showSnapshots() {
  let all = [];
  try { all = (await BDB.all()).sort((a, b) => b.at - a.at); } catch (e) { }
  modal(`<h2>Automatische Sicherungen</h2>
    <p class="hint">Die App sichert deinen Stand selbstständig auf diesem Gerät: spätestens alle 24 Stunden und nach dem Spielen. Behalten werden die 5 neuesten und je eine pro Tag für zwei Wochen.</p>
    <div class="list snaplist">${all.length ? all.map(s => `<div class="li"><div class="nmc"><b>${fmtDT(s.at)}</b><small>${esc(s.reason)} · ${esc(sumText(s.sum))} · ${fmtKB(s.size)}</small></div><button class="btn sm" onclick="restoreSnap(${s.id})">Laden</button></div>`).join('') : '<div class="li mut small">Noch keine Sicherung vorhanden.</div>'}</div>
    <button class="btn block" onclick="snapshotNow('Manuell').then(id=>{toast(id?'Sicherung angelegt':'Sicherung fehlgeschlagen');showSnapshots()})">${ic('save', 16)} Jetzt Sicherung anlegen</button>
    <button class="btn ghost block" onclick="closeModal()">Schließen</button>`);
}

/* ---------------- Datei teilen / laden ---------------- */
function markExported() { SYNCM.lastExportAt = Date.now(); saveSyncMeta(); }
// Datei weitergeben: in der iPhone-App über das Teilen-Menü (Capacitor), sonst Web-Teilen oder Download.
// Ergebnis: 'shared', 'cancel' oder 'download'
async function shareFile(name, text, title, mime = 'application/json') {
  const fsP = typeof nativePlugin === 'function' ? nativePlugin('Filesystem') : null, shP = typeof nativePlugin === 'function' ? nativePlugin('Share') : null;
  if (fsP && shP) {
    try {
      const r = await fsP.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
      await shP.share({ title, files: [r.uri] });
      return 'shared';
    } catch (e) { if (/cancel/i.test(String(e && (e.message || e)))) return 'cancel'; }
  }
  const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare && typeof File !== 'undefined') {
    const file = new File([text], name, { type: mime });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title }); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'download';
}
async function shareBackup() {
  const r = await shareFile(`darts-sicherung-${ymd()}.json`, JSON.stringify(collectBackup()), 'Darts-Sicherung');
  if (r === 'cancel') return;
  markExported();
  if (r === 'shared') toast('Sicherung übergeben');
}
function importBackupFile(file) {
  if (!file) return;
  file.text().then(async t => {
    let d;
    try { d = JSON.parse(t); if (!d || (d._type !== 'darts-app' && d._type !== 'darts-raw')) throw new Error(); } catch (e) { return toast('Ungültige Datei'); }
    // Rettungsdatei aus dem Rettungsmodus: Rohdaten zurückschreiben und neu starten
    if (d._type === 'darts-raw') {
      if (typeof applyRawBackup !== 'function' || !confirm(`Rettungsdatei${d.at ? ' vom ' + fmtDT(d.at) : ''} laden? Die aktuellen Daten werden ersetzt.`)) return;
      await snapshotNow('Vor Import');
      try { applyRawBackup(d); location.reload(); } catch (e) { toast('Rettungsdatei konnte nicht geladen werden'); }
      return;
    }
    if (!confirm(`Alle aktuellen Daten durch diese Sicherung ersetzen?\n\n${sumText(backupSummary(d))}${d.at ? '\nStand: ' + fmtDT(d.at) : ''}\n\nDer jetzige Stand wird vorher automatisch gesichert.`)) return;
    await snapshotNow('Vor Import');
    try { applyBackup(d); toast('Sicherung geladen'); go('play'); } catch (e) { toast(e instanceof SyncErr ? esc(e.message) : 'Sicherung konnte nicht geladen werden'); }
  });
}
// Erinnerung, wenn lange nichts außerhalb des Geräts gesichert wurde
function backupReminderHTML() {
  if (syncOn()) return '';
  const meaningful = APP.history.length >= 3 || (typeof anySlot === 'function' && anySlot());
  if (!meaningful) return '';
  const last = SYNCM.lastExportAt || 0, snooze = SYNCM.remindAt || 0, now = Date.now();
  if (now - last < 14 * 86400000 || now < snooze) return '';
  return `<div class="remind"><div><span class="kicker">Datensicherung</span><b>${last ? 'Letzte Sicherungsdatei ' + agoText(last) : 'Noch keine Sicherung außerhalb des Geräts'}</b>
    <small>Werden die Safari-Daten gelöscht, ist sonst alles weg. Eine Datei in iCloud oder der Online-Abgleich schützt deinen Stand.</small></div>
    <div class="row"><button class="btn sm" onclick="SYNCM.remindAt=Date.now()+7*86400000;saveSyncMeta();renderPlay()">Später</button><button class="btn sm primary" onclick="shareBackup().then(()=>renderPlay())">Jetzt sichern</button></div></div>`;
}

/* ---------------- Verschlüsselung ---------------- */
async function deriveSyncKey(password, saltB64, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: fromB64(saltB64), iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function aesEnc(key, u8) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, u8); return { iv: toB64(iv), ct: new Uint8Array(ct) }; }
async function aesDec(key, ivB64, u8) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(ivB64) }, key, u8)); }
async function makeCheck(key) { const e = await aesEnc(key, new TextEncoder().encode('darts-ok')); return { iv: e.iv, ct: toB64(e.ct) }; }
async function verifyCheck(key, chk) {
  try { return new TextDecoder().decode(await aesDec(key, chk.iv, fromB64(chk.ct))) === 'darts-ok'; } catch (e) { return false; }
}
async function loadSyncKey() { try { return await BDB.getKey('sync'); } catch (e) { return null; } }

/* ---------------- GitHub-Gist ---------------- */
class SyncErr extends Error { constructor(code, msg) { super(msg); this.code = code; } }
async function gh(path, opt = {}) {
  let r;
  try {
    r = await fetch(GH_API + path, { method: opt.method || 'GET', body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: 'Bearer ' + SYNCM.token, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
  } catch (e) { throw new SyncErr('net', 'Keine Verbindung zum Internet'); }
  if (r.status === 401) throw new SyncErr('auth', 'Token ungültig oder abgelaufen');
  if (r.status === 404 && opt.allow404) return null;
  if (r.status === 403 || r.status === 404) throw new SyncErr('perm', 'Der Token darf keine Gists bearbeiten (Berechtigung „gist“ fehlt)');
  if (r.status === 422) throw new SyncErr('http', 'GitHub hat die Daten abgelehnt (zu groß?)');
  if (!r.ok) throw new SyncErr('http', `GitHub antwortet mit Fehler ${r.status}`);
  return r.status === 204 ? null : r.json();
}
async function gistFile(f) {
  if (!f) return null;
  if (!f.truncated && f.content != null) return f.content;
  const r = await fetch(f.raw_url, { cache: 'no-store' });
  if (!r.ok) throw new SyncErr('http', 'Online-Stand konnte nicht vollständig geladen werden');
  return r.text();
}
async function findSyncGist() {
  for (let page = 1; page <= 5; page++) {
    const list = await gh(`/gists?per_page=100&page=${page}`);
    const g = (list || []).find(x => x.files && x.files[SYNC_HDR]);
    if (g) return g.id;
    if (!list || list.length < 100) break;
  }
  return null;
}
async function readRemote() {
  if (!SYNCM.gistId) return null;
  const g = await gh('/gists/' + SYNCM.gistId, { allow404: true });
  if (!g) { SYNCM.gistId = null; return null; }   // Gist wurde gelöscht → beim Hochladen neu anlegen
  if (!g.files || !g.files[SYNC_HDR]) return null;
  const hdr = JSON.parse(await gistFile(g.files[SYNC_HDR]));
  return { g, hdr };
}
async function downloadRemote(rem, key) {
  const parts = [];
  for (let i = 1; i <= rem.hdr.parts; i++) {
    const c = await gistFile(rem.g.files[SYNC_PART(i)]);
    if (c == null) throw new SyncErr('http', 'Online-Stand ist unvollständig');
    parts.push(c.trim());
  }
  let plain;
  try { plain = await aesDec(key, rem.hdr.iv, fromB64(parts.join(''))); }
  catch (e) { throw new SyncErr('key', 'Entschlüsseln fehlgeschlagen – falsches Passwort?'); }
  return unpackJSON(rem.hdr.enc, plain);
}
async function pushRemote(k, oldParts = 0) {
  const d = collectBackup();
  const hash = await stateHash(d);
  const p = await packJSON(d);
  const e = await aesEnc(k.key, p.bytes);
  const b64 = toB64(e.ct), parts = [];
  for (let i = 0; i < b64.length; i += SYNC_CHUNK) parts.push(b64.slice(i, i + SYNC_CHUNK));
  const hdr = { app: 'darts-app', v: 1, savedAt: Date.now(), device: SYNCM.device || deviceGuess(), salt: k.salt, iter: k.iter, iv: e.iv, enc: p.enc, parts: parts.length, check: k.check };
  const files = { [SYNC_HDR]: { content: JSON.stringify(hdr) } };
  parts.forEach((c, i) => files[SYNC_PART(i + 1)] = { content: c });
  for (let i = parts.length + 1; i <= oldParts; i++) files[SYNC_PART(i)] = null;
  let g;
  if (SYNCM.gistId) g = await gh('/gists/' + SYNCM.gistId, { method: 'PATCH', body: { files } });
  else g = await gh('/gists', { method: 'POST', body: { description: 'Darts-App · verschlüsselter Abgleich', public: false, files } });
  SYNCM.gistId = g.id;
  SYNCM.remoteAt = hdr.savedAt; SYNCM.remoteDevice = hdr.device;
  SYNCM.lastSyncAt = SYNCM.pushAt = Date.now(); SYNCM.conflict = null; SYNCM.syncHash = hash;
  markExported();
  saveSyncMeta();
  return hdr;
}
async function pullRemote(rem, k) {
  const d = await downloadRemote(rem, k.key);
  await snapshotNow('Vor Abgleich');
  applyBackup(d);
  SYNCM.remoteAt = rem.hdr.savedAt; SYNCM.remoteDevice = rem.hdr.device;
  SYNCM.lastSyncAt = Date.now(); SYNCM.conflict = null;
  SYNCM.syncHash = await stateHash(collectBackup());
  saveSyncMeta();
}
function gameOnScreen() {
  return (typeof SOC !== 'undefined' && SOC.live) || (typeof AM !== 'undefined' && AM) || (typeof CG !== 'undefined' && CG) || (typeof PG !== 'undefined' && PG) || (typeof TR !== 'undefined' && TR) || (typeof CAM !== 'undefined' && CAM.page);   // Kamera-Einrichtung nicht durch Abgleich verlassen
}
// Abgleich: manual = vom Nutzer ausgelöst (darf nachfragen)
async function syncNow(manual) {
  if (SYNCM.uid && typeof acctSyncNow === 'function') return acctSyncNow(manual);   // Konto (account.js)
  if (!syncOn() || SYNC.busy) return;
  if (!navigator.onLine && !manual) return;
  SYNC.busy = true; SYNC.lastCheck = Date.now(); syncStatus('Abgleich läuft …');
  try {
    const k = await loadSyncKey();
    if (!k) throw new SyncErr('key', 'Bitte das Abgleich-Passwort neu eingeben');
    const rem = await readRemote();
    let dirty = (SYNCM.changedAt || 0) > (SYNCM.lastSyncAt || 0);
    // nur Zeitstempel geändert, Inhalt gleich → nichts zu tun
    if (dirty && SYNCM.syncHash && (await stateHash(collectBackup())) === SYNCM.syncHash) { dirty = false; SYNCM.lastSyncAt = Date.now(); saveSyncMeta(); }
    if (!rem) { await pushRemote(k); syncStatus('Hochgeladen'); }
    else if (rem.hdr.salt !== k.salt) throw new SyncErr('key', 'Das Passwort wurde auf einem anderen Gerät geändert – bitte neu verbinden');
    else if (rem.hdr.savedAt === SYNCM.remoteAt) {
      if (dirty) { await pushRemote(k, rem.hdr.parts); syncStatus('Hochgeladen'); if (manual) toast('Stand hochgeladen'); }
      else { syncStatus('Alles aktuell'); if (manual) toast('Alles aktuell'); }
    } else if (!dirty) {
      if (!manual && gameOnScreen()) { syncStatus('Neuer Online-Stand – wird nach dem Spiel geladen'); return; }
      await pullRemote(rem, k);
      toast(`Neuerer Stand von ${esc(rem.hdr.device || 'anderem Gerät')} geladen`);
      go(NAV === 'profile' ? 'profile' : 'play');
      syncStatus('Online-Stand geladen');
    } else {
      SYNCM.conflict = { at: rem.hdr.savedAt, device: rem.hdr.device }; saveSyncMeta();
      syncStatus('Konflikt – bitte entscheiden');
      if (manual) showConflict(rem, k);
      else toast('Abgleich: auf beiden Geräten wurde gespielt – bitte unter Profil → Daten entscheiden');
    }
  } catch (e) {
    syncStatus(e.message || 'Fehler beim Abgleich');
    if (manual || e.code === 'auth' || e.code === 'key') toast(esc(e.message || 'Abgleich fehlgeschlagen'));
    if (!(e instanceof SyncErr)) console.warn(e);
  } finally { SYNC.busy = false; refreshSyncBox(); }
}
function showConflict(rem, k, first) {
  modal(`<h2>Welcher Stand gilt?</h2>
    <p class="hint">${first ? 'Online gibt es bereits einen Spielstand. Wähle, ob dieses Gerät ihn übernimmt oder ob dein Stand von hier hochgeladen wird.' : 'Seit dem letzten Abgleich wurde auf beiden Geräten gespielt. Ein Zusammenführen ist nicht möglich – wähle, welcher Stand bleibt. Der andere wird ersetzt.'}</p>
    <div class="list"><div class="li"><div class="nmc"><b>Online · ${esc(rem.hdr.device || 'anderes Gerät')}</b><small>gespeichert ${fmtDT(rem.hdr.savedAt)}</small></div></div>
      <div class="li"><div class="nmc"><b>Dieses Gerät · ${esc(SYNCM.device || deviceGuess())}</b><small>zuletzt geändert ${fmtDT(SYNCM.changedAt)} · ${esc(sumText(backupSummary(collectBackup())))}</small></div></div></div>
    <button class="btn primary block" onclick="resolveConflict('pull')">Online-Stand laden</button>
    <button class="btn block" onclick="resolveConflict('push')">Dieses Gerät hochladen</button>
    <button class="btn ghost block" onclick="closeModal()">Später entscheiden</button>
    <p class="hint">Beim Laden wird der Stand dieses Geräts vorher automatisch gesichert (Profil → Daten → Automatische Sicherungen).</p>`);
}
async function resolveConflict(how) {
  closeModal();
  if (SYNC.busy) return;
  if (SYNCM.uid && typeof acctResolve === 'function') return acctResolve(how);
  SYNC.busy = true; syncStatus(how === 'pull' ? 'Lade Online-Stand …' : 'Lade hoch …');
  try {
    const k = await loadSyncKey(); const rem = await readRemote();
    if (how === 'pull' && rem) { await pullRemote(rem, k); toast('Online-Stand geladen'); go('play'); }
    else { await pushRemote(k, rem ? rem.hdr.parts : 0); toast('Stand hochgeladen'); }
    syncStatus('Alles aktuell');
  } catch (e) { toast(esc(e.message || 'Abgleich fehlgeschlagen')); syncStatus(e.message || 'Fehler'); }
  finally { SYNC.busy = false; refreshSyncBox(); }
}

/* ---------------- Einrichten & Trennen ---------------- */
function syncSetup() {
  modal(`<h2>Online-Abgleich einrichten</h2>
    <p class="hint">Deine Daten werden auf diesem Gerät mit deinem Passwort verschlüsselt und als geheimes Gist in deinem GitHub-Konto abgelegt. Auf dem zweiten Gerät gibst du denselben Token und dasselbe Passwort ein.</p>
    <details class="howto"><summary>So bekommst du einen Token (einmalig)</summary><ol>
      <li>Kostenloses Konto auf <b>github.com</b> anlegen bzw. anmelden.</li>
      <li><a href="https://github.com/settings/tokens/new?scopes=gist&description=Darts-Abgleich" target="_blank" rel="noopener">Diesen Link öffnen</a> – „gist“ ist schon angehakt, sonst nichts.</li>
      <li>Ablaufdatum wählen, unten auf <b>Generate token</b> tippen.</li>
      <li>Den Token (beginnt mit <code>ghp_</code>) kopieren und hier einfügen.</li></ol>
      <p>Alternativ ein „Fine-grained token“ mit der Kontoberechtigung <b>Gists: Read and write</b>.</p></details>
    <label>GitHub-Token</label><input id="sy_token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ghp_…">
    <label>Abgleich-Passwort (mind. 8 Zeichen)</label><input id="sy_pw" type="password" autocomplete="new-password">
    <label>Passwort wiederholen</label><input id="sy_pw2" type="password" autocomplete="new-password">
    <label>Name dieses Geräts</label><input id="sy_dev" maxlength="24" value="${esc(SYNCM.device || deviceGuess())}">
    <div class="switch" style="margin-top:10px"><span>Automatisch abgleichen<small>beim Öffnen und nach dem Spielen</small></span><input id="sy_auto" type="checkbox" checked></div>
    <p class="hint">Das Passwort wird nirgends gespeichert und kann nicht wiederhergestellt werden. Der Token bleibt nur auf diesem Gerät.</p>
    <div id="sy_msg" class="hint redt"></div>
    <div class="row"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" id="sy_go" onclick="syncConnect()">Verbinden</button></div>`);
}
async function syncConnect() {
  const token = $('#sy_token').value.trim(), pw = $('#sy_pw').value, pw2 = $('#sy_pw2').value;
  const msg = t => { $('#sy_msg').textContent = t; };
  if (!/^[A-Za-z0-9_]{20,255}$/.test(token)) return msg('Bitte einen gültigen Token einfügen.');
  if (pw.length < 8) return msg('Das Passwort braucht mindestens 8 Zeichen.');
  if (pw !== pw2) return msg('Die Passwörter stimmen nicht überein.');
  if (!(window.crypto && crypto.subtle)) return msg('Dieser Browser unterstützt keine Verschlüsselung (nur über https möglich).');
  const btn = $('#sy_go'); btn.disabled = true; btn.textContent = 'Verbinde …';
  const prev = { ...SYNCM };
  SYNCM.token = token; SYNCM.device = $('#sy_dev').value.trim() || deviceGuess(); SYNCM.auto = $('#sy_auto').checked;
  SYNCM.gistId = null; SYNCM.remoteAt = null; SYNCM.lastSyncAt = 0;
  SYNC.busy = true;
  try {
    SYNCM.gistId = await findSyncGist();
    const rem = await readRemote();
    let k;
    if (rem) {
      k = { key: await deriveSyncKey(pw, rem.hdr.salt, rem.hdr.iter || SYNC_ITER), salt: rem.hdr.salt, iter: rem.hdr.iter || SYNC_ITER, check: rem.hdr.check };
      if (!rem.hdr.check || !(await verifyCheck(k.key, rem.hdr.check))) throw new SyncErr('key', 'Das Passwort passt nicht zum vorhandenen Online-Stand.');
      await BDB.setKey('sync', k);
      saveSyncMeta(); SYNC.busy = false;
      closeModal();
      toast('Verbunden');
      showConflict(rem, k, true);   // erste Verbindung: Nutzer entscheidet, welcher Stand gilt
    } else {
      const salt = toB64(crypto.getRandomValues(new Uint8Array(16)));
      k = { key: await deriveSyncKey(pw, salt, SYNC_ITER), salt, iter: SYNC_ITER };
      k.check = await makeCheck(k.key);
      await BDB.setKey('sync', k);
      await pushRemote(k);
      SYNC.busy = false;
      closeModal(); toast('Online-Abgleich eingerichtet – Stand hochgeladen');
    }
    syncStatus('Verbunden');
    go('profile');
  } catch (e) {
    // alten Zustand vollständig zurück (Änderungszeit bleibt erhalten)
    SYNCM = Object.assign({}, prev, { changedAt: Math.max(prev.changedAt || 0, SYNCM.changedAt || 0) }); saveSyncMeta();
    msg(e.message || 'Verbindung fehlgeschlagen');
    btn.disabled = false; btn.textContent = 'Verbinden';
  } finally { SYNC.busy = false; }
}
async function syncDisconnect() {
  if (!confirm('Online-Abgleich auf diesem Gerät beenden?\n\nDer Online-Stand bleibt in deinem GitHub-Konto erhalten. Token und Schlüssel werden von diesem Gerät gelöscht.')) return;
  for (const k of ['token', 'gistId', 'remoteAt', 'remoteDevice', 'lastSyncAt', 'pushAt', 'conflict', 'auto']) delete SYNCM[k];
  saveSyncMeta();
  try { await BDB.delKey('sync'); } catch (e) { }
  toast('Abgleich beendet'); go('profile');
}

/* ---------------- Anzeige in Profil → Daten ---------------- */
function syncStatus(t) { SYNC.status = t; const el = document.getElementById('sy_status'); if (el) el.textContent = t; }
function dataSectionHTML() {
  const on = syncOn();
  return `${typeof storageHTML === 'function' ? storageHTML() : ''}<div class="sgrp"><div class="sg-h">Datensicherung</div><div class="sg-list">
      ${sgStat('Automatische Sicherung', agoText(SYNCM.lastBackupAt), 'bk_last')}
      ${sgStat('Sicherungsdatei', agoText(SYNCM.lastExportAt), '', SYNCM.lastExportAt ? '' : 'warn')}
      ${sgStat('Speicher geschützt', '…', 'bk_persist')}</div>
      <div class="sg-list">
      ${sgLink('ul', 'c-green', 'Sicherungsdatei erstellen', 'auf dem iPhone „In Dateien sichern“ → iCloud Drive', 'shareBackup()')}
      ${sgLink('dl', 'c-blue', 'Sicherungsdatei laden', 'Stand aus einer Datei wiederherstellen', "$('#impall').click()")}
      ${sgLink('clock', 'c-gray', 'Automatische Sicherungen', 'ältere Stände auf diesem Gerät', 'showSnapshots()', '<span id="bk_count"></span>')}</div>
      <input id="impall" type="file" accept=".json,application/json" class="hidden" onchange="importBackupFile(this.files[0])">
      <p class="sg-foot">Automatische Sicherungen liegen im App-Speicher dieses Geräts – sie helfen bei Fehlern und versehentlichem Überschreiben. Gegen das Löschen der Safari-Daten hilft nur eine Kopie außerhalb: die Sicherungsdatei oder der Online-Abgleich.</p></div>
    <div class="sgrp"><div class="sg-h">${gistOn() ? 'Online-Abgleich' : 'Konto & Abgleich'} <span>iPhone ↔ PC</span></div><div class="sg-list syncbox" id="syncbox">${syncBoxInner(on)}</div></div>`;
}
function syncBoxInner(on = syncOn()) {
  if (typeof acctBoxHTML === 'function' && !gistOn()) return acctBoxHTML();
  if (!on) return `<div class="sg-pad"><div class="sg-tip flat">${sgIc('cloud', 'c-blue')}<p>Spiele auf dem iPhone und am PC mit demselben Stand. Die Daten werden verschlüsselt in einem geheimen Gist deines GitHub-Kontos abgelegt – nur mit deinem Passwort lesbar.</p></div>
    <button class="btn primary block" onclick="syncSetup()">Abgleich einrichten</button></div>`;
  return `${sgStat('Status', esc(SYNC.status || (SYNCM.conflict ? 'Konflikt – bitte entscheiden' : 'Verbunden')), 'sy_status', SYNCM.conflict ? 'warn' : 'ok')}
    ${sgStat('Letzter Abgleich', agoText(SYNCM.lastSyncAt))}
    ${sgStat('Online-Stand', SYNCM.remoteAt ? esc(SYNCM.remoteDevice || '?') + ' · ' + fmtDT(SYNCM.remoteAt) : '–')}
    ${sgStat('Dieses Gerät', esc(SYNCM.device || deviceGuess()))}
    ${sgSwitch('clock', 'c-green', 'Automatisch abgleichen', 'beim Öffnen und nach dem Spielen', SYNCM.auto, 'SYNCM.auto=this.checked;saveSyncMeta()')}
    <div class="sg-pad"><button class="btn primary block" onclick="syncNow(true)">Jetzt abgleichen</button>
    <button class="btn ghost block" onclick="syncDisconnect()">Abgleich auf diesem Gerät beenden</button></div>`;
}
function refreshSyncBox() { const el = document.getElementById('syncbox'); if (el) el.innerHTML = syncBoxInner(); }
async function fillDataSection() {
  try {
    const el = document.getElementById('bk_persist');
    if (el) el.textContent = navigator.storage && navigator.storage.persisted ? ((await navigator.storage.persisted()) ? 'ja' : 'nein') : 'unbekannt';
    const n = (await BDB.all()).length, c = document.getElementById('bk_count');
    if (c) c.textContent = `(${n})`;
  } catch (e) { }
}

/* ---------------- Start ---------------- */
function backupInit() {
  if (!SYNCM.device) { SYNCM.device = deviceGuess(); saveSyncMeta(); }
  setTimeout(() => backupMaybe(), 4000);
  if (autoSync()) setTimeout(() => syncNow(false), 2500);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      backupMaybe();
      if (autoSync() && (SYNCM.changedAt || 0) > (SYNCM.lastSyncAt || 0)) syncNow(false);
    } else if (autoSync() && Date.now() - SYNC.lastCheck > 2 * 60000) syncWhenIdle();
  });
  // mit Konto: jede Minute kurz nachsehen, ob ein anderes Gerät etwas Neues hat (1 kleiner Lesezugriff)
  setInterval(() => { if (SYNCM.uid && document.visibilityState === 'visible' && !SYNC.busy && !gameOnScreen()) syncNow(false); }, 60000);
  window.addEventListener('online', () => { if (autoSync()) syncNow(false); });
}
