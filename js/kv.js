/* ============================================================
   DARTS – großer Speicher für Karrieren und Fotos
   Karriere-Spielstände und Fotos liegen in IndexedDB (viel mehr Platz als
   die ~5 MB von localStorage). Beim Start wird alles in den Arbeitsspeicher
   geladen – Lesen bleibt dadurch sofort und synchron, Schreiben geht im
   Hintergrund in die Datenbank. Ohne IndexedDB (z. B. im Selbsttest) läuft
   alles wie bisher über localStorage.
   ============================================================ */

const KV = { db: null, on: false, cache: new Map(), busy: new Set(), pend: new Map(), failed: false, size: new Map() };
const KV_MARK = 'darts_kv';   // gesetzt, sobald die Daten umgezogen sind
function kvBig(k) { return /^dartsCareer_(slot\d+|live\d+|photos)$/.test(k); }

function kvGet(k) {
  if (KV.on && kvBig(k)) return KV.cache.has(k) ? KV.cache.get(k) : null;
  return localStorage.getItem(k);
}
// wirft wie localStorage, wenn der kleine Speicher voll ist; der große Speicher wirft nicht
function kvSet(k, v) {
  if (KV.on && kvBig(k)) { KV.cache.set(k, v); kvWrite(k, v); return; }
  localStorage.setItem(k, v);
}
function kvDel(k) {
  if (KV.on && kvBig(k)) { KV.cache.delete(k); kvWrite(k, null); return; }
  localStorage.removeItem(k);
}
function kvKeys() { return KV.on ? [...KV.cache.keys()] : []; }

/* Karriere-Spielstände gepackt ablegen (gzip, etwa 10× kleiner). Im Arbeitsspeicher bleibt der Text –
   gepackt wird nur auf dem Weg in die Datenbank, entpackt einmal beim Start. */
const KV_GZ = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined' && typeof Response !== 'undefined';
const kvPackable = (k, v) => KV_GZ && typeof v === 'string' && v.length >= 20000 && /^dartsCareer_(slot|live)\d+$/.test(k);
async function kvPack(v) {
  const b = await new Response(new Blob([v]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  return { gz: new Uint8Array(b), n: v.length };
}
async function kvUnpack(v) {
  if (!v || typeof v !== 'object' || !v.gz) return v;
  return new Response(new Blob([v.gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
const kvBytes = v => v == null ? 0 : typeof v === 'string' ? v.length : v.gz ? v.gz.byteLength : 0;
// je Schlüssel höchstens ein Schreibvorgang gleichzeitig – der jeweils neueste Stand gewinnt
function kvWrite(k, v) {
  if (KV.busy.has(k)) { KV.pend.set(k, v); return; }
  KV.busy.add(k);
  if (kvPackable(k, v)) { kvPack(v).then(p => kvPut(k, p), () => kvPut(k, v)); return; }
  kvPut(k, v);
}
function kvPut(k, v) {
  let t;
  try {
    t = KV.db.transaction('kv', 'readwrite');
    const s = t.objectStore('kv');
    v == null ? s.delete(k) : s.put(v, k);
    if (v == null) KV.size.delete(k); else KV.size.set(k, kvBytes(v));
  } catch (e) { KV.busy.delete(k); return kvFail(e); }
  const next = () => {
    KV.busy.delete(k);
    if (KV.pend.has(k)) { const nv = KV.pend.get(k); KV.pend.delete(k); kvWrite(k, nv); }
  };
  t.oncomplete = next;
  t.onerror = t.onabort = () => { next(); kvFail(t.error); };
}
function kvFail(e) {
  console.warn('Gerätespeicher', e);
  if (KV.failed) return;
  KV.failed = true;
  if (typeof toast === 'function') toast('Speichern im Gerätespeicher fehlgeschlagen – bitte eine Sicherung erstellen');
}
function kvIdle() { return !KV.busy.size && !KV.pend.size; }

function kvOpen() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('dartsStore', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('blockiert'));
  });
}
function kvLoadAll(db) {
  return new Promise((res, rej) => {
    const out = new Map(), t = db.transaction('kv', 'readonly'), s = t.objectStore('kv');
    const rq = s.openCursor();
    rq.onsuccess = () => { const c = rq.result; if (c) { out.set(c.key, c.value); c.continue(); } };
    t.oncomplete = () => res(out);
    t.onerror = t.onabort = () => rej(t.error);
  });
}
function kvPutMany(db, entries) {
  return new Promise((res, rej) => {
    const t = db.transaction('kv', 'readwrite'), s = t.objectStore('kv');
    for (const [k, v] of entries) s.put(v, k);
    t.oncomplete = () => res();
    t.onerror = t.onabort = () => rej(t.error);
  });
}
const kvTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('Zeitüberschreitung')), ms))]);

// beim Start: Datenbank öffnen, alles laden, Altbestand aus localStorage umziehen
async function kvInit() {
  if (typeof indexedDB === 'undefined') return;
  let db, data;
  for (let attempt = 0; attempt < 2 && !data; attempt++) {
    try {
      db = await kvTimeout(kvOpen(), 4000);
      data = await kvTimeout(kvLoadAll(db), 6000);
    } catch (e) { console.warn('Gerätespeicher öffnen', e); try { db && db.close(); } catch (e2) { } db = null; }
  }
  if (!data) {
    // schon umgezogen, aber jetzt nicht lesbar → nicht mit leerem Stand weitermachen
    if (localStorage.getItem(KV_MARK)) throw new Error('Der Gerätespeicher mit deinen Karrieren konnte nicht geöffnet werden. Bitte die App komplett schließen und neu öffnen.');
    return;   // nie umgezogen → wie bisher localStorage
  }
  // Altbestand: in localStorage liegende Karrieren/Fotos übernehmen (localStorage ist neuer, falls beides existiert)
  const move = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (kvBig(k)) move.push([k, localStorage.getItem(k)]); }
  if (move.length) {
    try { await kvTimeout(kvPutMany(db, move), 10000); }
    catch (e) { console.warn('Umzug in den Gerätespeicher', e); try { db.close(); } catch (e2) { } if (!localStorage.getItem(KV_MARK)) return; throw e; }
    for (const [k, v] of move) data.set(k, v);
  }
  // gepackte Spielstände entpacken
  for (const [k, v] of [...data]) {
    KV.size.set(k, kvBytes(v));
    if (v && typeof v === 'object' && v.gz) {
      try { data.set(k, await kvUnpack(v)); }
      catch (e) { console.warn('Entpacken', k, e); try { db.close(); } catch (e2) { } throw new Error('Ein Spielstand im Gerätespeicher ließ sich nicht lesen. Bitte die App neu öffnen – hilft das nicht, eine Sicherung laden.'); }
    }
  }
  KV.db = db; KV.cache = data; KV.on = true;
  try { localStorage.setItem(KV_MARK, '1'); } catch (e) { }
  for (const [k] of move) localStorage.removeItem(k);   // erst nach erfolgreichem Schreiben Platz freigeben
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
}
