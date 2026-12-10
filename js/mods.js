/* ============================================================
   DARTS – Mods & Spieler-Editor
   Ein Mod ist eine Datei mit Spielern (Reihenfolge = Rangliste),
   Nachwuchs, Turnier- und Sponsorennamen, Siegerlisten, Fotos und
   Logos. Mods liegen nur auf diesem Gerät (IndexedDB) und gelten für
   die Karriere, die sie nutzt (S.mod). Mods ohne Spieler sind
   Fotopakete: Ihre Fotos gelten überall, wo ein Name passt.
   Eigene Fotos (Spieler-Editor, „Fotos & Logos“) haben Vorrang.
   Dateiformat und CSV-Spalten: MODS.md
   ============================================================ */
const MOD_TYPE = 'darts-mod', MOD_FORMAT = 1;
const MOD_MAX = { players: 400, reserve: 400, faces: 1500, logos: 200, mb: 150 };
const MOD_IMG = new RegExp('^data:image/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$');
const MOD_NL = String.fromCharCode(10), MOD_CR = String.fromCharCode(13), MOD_TAB = String.fromCharCode(9);
const MOD_DOC = 'https://github.com/davidhinterleitner1-source/darts/blob/main/MODS.md';
let MODS = [];             // installierte Mods (Kurzinfos, Datei 'mods:list')
let MODS_READY = false;
let MOD_CUR;               // Kader-Mod, dessen Fotos gerade geladen sind (null = keiner)
let MOD_TOK = 0;           // Ladevorgang (ältere Ergebnisse werden verworfen)
let MOD_PEND = null;       // Mod, der gerade installiert werden soll
let MOD_FILE = null;       // fertige Datei zum Teilen { name, text }
let MODS_BACK = 'menu';    // wohin „Zurück“ auf der Mods-Seite führt
let MOD_BUSY = 0;          // läuft gerade eine Installation? (dann nicht aufräumen)
const MOD_FACES = { car: {}, pack: {} }, MOD_LOGOS = { car: {}, pack: {} }, MOD_SRC = { car: {}, pack: {} };
function modFace(k) { return MOD_FACES.car[k] || MOD_FACES.pack[k] || null; }
function modLogo(k) { return MOD_LOGOS.car[k] || MOD_LOGOS.pack[k] || null; }
function modHasLogos() { for (const m of [MOD_LOGOS.car, MOD_LOGOS.pack]) for (const k in m) return true; return false; }
const modInfo = id => MODS.find(m => m.id === id) || null;
const modRef = m => ({ id: m.id, name: m.name, v: m.version || '1.0' });

/* ---------------- Prüfen & Aufräumen (Mods kommen von überall her) ---------------- */
// Text ohne Steuerzeichen und ohne < > " ` \ – Apostrophe werden typografisch (’)
function modStr(s, max = 40) {
  let o = '';
  for (const ch of String(s == null ? '' : s).normalize('NFC')) {
    const c = ch.codePointAt(0);
    if (c < 32 || c === 127) { o += ' '; continue; }
    if (c === 34 || c === 60 || c === 62 || c === 92 || c === 96) continue;
    o += c === 39 ? '’' : ch;
  }
  return o.replace(/ {2,}/g, ' ').trim().slice(0, max).trim();
}
function modNum(v, lo, hi) {
  if (v == null || v === '' || typeof v === 'object') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return isFinite(n) ? clamp(n, lo, hi) : null;
}
// Spaltenname vereinheitlichen: „Mentalität“ → „mentalitaet“, „Stärke“ → „staerke“
function modColKey(h) {
  return String(h || '').normalize('NFC').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z]/g, '');
}
function modSlug(s) {
  const t = String(s || '').normalize('NFC').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFKD');
  let o = '';
  for (const ch of t) { const c = ch.charCodeAt(0); if (c >= 0x300 && c <= 0x36f) continue; o += /[a-z0-9]/.test(ch) ? ch : '-'; }
  return o.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '') || 'mod';
}
const MOD_ISO2 = { DE: 'GER', NL: 'NED', GB: 'ENG', UK: 'ENG', AT: 'AUT', BE: 'BEL', CH: 'SUI', US: 'USA', AU: 'AUS', IE: 'IRL', PL: 'POL', SE: 'SWE', JP: 'JPN', PT: 'POR',
  CZ: 'CZE', CA: 'CAN', NZ: 'NZL', FR: 'FRA', HU: 'HUN', PH: 'PHI', LV: 'LAT', DK: 'DEN', ES: 'ESP', IT: 'ITA', LT: 'LTU', HR: 'CRO', ZA: 'RSA', NO: 'NOR', FI: 'FIN',
  HK: 'HKG', CN: 'CHN', SG: 'SGP', GI: 'GIB', EE: 'EST', SK: 'SVK', SI: 'SLO', RO: 'ROU', BR: 'BRA', AR: 'ARG', IN: 'IND', MY: 'MAS', TH: 'THA', KR: 'KOR', BH: 'BRN' };
function modCountry(c) {
  const raw = String(c || '').trim(), k = raw.toUpperCase().replace(/[^A-Z]/g, '');
  if (k.length === 3) return k;
  if (k.length === 2 && MOD_ISO2[k]) return MOD_ISO2[k];
  if (raw.length > 3) { const n = modColKey(raw); for (const [code, v] of Object.entries(COUNTRIES)) if (v && v.name && modColKey(v.name) === n) return code; }
  return 'ENG';
}
// Spalten- bzw. Feldnamen, die als dasselbe gelten (vereinheitlicht wie modColKey)
const MOD_COLS = {
  name: ['name', 'spieler', 'player', 'spielername'], nick: ['nick', 'spitzname', 'nickname'], country: ['country', 'land', 'nation', 'laendercode', 'nationalitaet'],
  born: ['born', 'geburtsjahr', 'jahrgang'], age: ['age', 'alter'], avg: ['avg', 'average', 'staerke', 'schnitt', 'durchschnitt'],
  doppel: ['doppel', 'dbl', 'doubles'], mentalitaet: ['mentalitaet', 'men', 'mental', 'nerven'], konstanz: ['konstanz', 'kon', 'consistency'],
  titles: ['titles', 'titel'], majors: ['majors'], wc: ['wc', 'wm', 'wmtitel'], typ: ['typ', 'type', 'gruppe'] };
function modPlayer(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const m = {};
  for (const src of [r.werte && typeof r.werte === 'object' ? r.werte : {}, r]) for (const k in src) { const v = src[k]; if (v != null && typeof v !== 'object') m[modColKey(k)] = v; }
  const get = f => { for (const a of MOD_COLS[f]) if (m[a] != null && m[a] !== '') return m[a]; return null; };
  const name = modStr(get('name'));
  if (!name || faceKey(name).length < 2) return null;
  const o = { name };
  const nick = modStr(get('nick')); if (nick) o.nick = nick;
  o.country = modCountry(get('country'));
  const born = modNum(get('born'), 1930, 2025);
  if (born) o.born = Math.round(born); else { const age = modNum(get('age'), 14, 80); if (age) o.age = Math.round(age); }
  const avg = modNum(get('avg'), 40, 110); if (avg) o.avg = +avg.toFixed(1);
  const werte = {};
  for (const k of ['doppel', 'mentalitaet', 'konstanz']) { const v = modNum(get(k), 1, 20); if (v != null) werte[k] = Math.round(v); }
  if (Object.keys(werte).length) o.werte = werte;
  for (const k of ['titles', 'majors', 'wc']) { const v = modNum(get(k), 0, 500); if (v) o[k] = Math.round(v); }
  return o;
}
function modEvents(e) {
  if (!e || typeof e !== 'object') return null;
  const o = {};
  for (const [k, v] of Object.entries(e)) {
    if (typeof v === 'string' && (EV[k] || k === 'plo')) { const s = modStr(v, 50); if (s) o[k] = s; }
    else if (Array.isArray(v) && /^[a-z]{2,8}List$/.test(k)) { const L = v.slice(0, 40).map(x => modStr(x, 50)); if (L.some(Boolean)) o[k] = L; }
  }
  return Object.keys(o).length ? o : null;
}
function modSponsors(s) {
  if (!s || typeof s !== 'object') return null;
  const o = {};
  for (const k of ['darts', 'main', 'partner']) if (Array.isArray(s[k])) { const L = s[k].slice(0, 30).map(x => modStr(x, 40)).filter(Boolean); if (L.length >= 2) o[k] = L; }
  return Object.keys(o).length ? o : null;
}
function modHistory(h) {
  if (!h || typeof h !== 'object') return null;
  const o = {};
  for (const [k, rows] of Object.entries(h)) {
    if (!(EV[k] || k === 'plo') || !Array.isArray(rows)) continue;
    const L = rows.slice(0, 40).map(r => Array.isArray(r) ? [Math.round(+r[0]), modStr(r[1])] : null).filter(r => r && r[0] > 1900 && r[0] < 2200 && r[1]);
    if (L.length) o[k] = L;
  }
  return Object.keys(o).length ? o : null;
}
// Kader-Teil eines Mods (auch alte Kaderdateien): doppelte Namen fliegen raus
function modClean(j) {
  j = j && typeof j === 'object' ? j : {};
  const list = Array.isArray(j) ? j : Array.isArray(j.players) ? j.players : [];
  const seen = new Set(), uniq = L => L.map(modPlayer).filter(p => { if (!p) return false; const k = faceKey(p.name); if (seen.has(k)) return false; seen.add(k); return true; });
  const players = uniq(list.slice(0, MOD_MAX.players)), reserve = Array.isArray(j.reserve) ? uniq(j.reserve.slice(0, MOD_MAX.reserve)) : [];
  return { players, reserve, events: modEvents(j.events), sponsors: modSponsors(j.sponsors), history: modHistory(j.history) };
}
function modFacesOf(j) {
  const out = [];
  if (j && j.faces && typeof j.faces === 'object') for (const [n, u] of Object.entries(j.faces)) {
    const nm = modStr(n);
    if (nm && faceKey(nm) && typeof u === 'string' && u.length < 4e6 && MOD_IMG.test(u)) out.push([nm, u]);
  }
  return out;
}
function modLogosOf(j) {
  const out = [];
  if (j && j.logos && typeof j.logos === 'object') for (const [k0, u] of Object.entries(j.logos)) {
    const k = String(k0).replace(/[^a-z0-9:]/gi, '').slice(0, 20);
    if (k && typeof u === 'string' && u.length < 2e6 && MOD_IMG.test(u)) out.push([k, u]);
  }
  return out;
}
function modMeta(m, fallback) {
  m = m && typeof m === 'object' ? m : {};
  const fb = modStr(String(fallback || '').replace(/[-_]+/g, ' '), 40);
  const name = modStr(m.name, 40) || (fb ? fb[0].toUpperCase() + fb.slice(1) : '') || 'Mein Mod';
  return { id: m.id ? modSlug(m.id) : modSlug(name), name, author: modStr(m.author || m.autor, 40), version: modStr(m.version, 12) || '1.0',
    desc: modStr(m.description || m.beschreibung, 240), date: modStr(m.date, 10) };
}

/* ---------------- Dateien lesen: Mod, alte Kader- und Fotodateien, CSV, Bilder ---------------- */
async function modText(f) {
  const buf = await f.arrayBuffer();
  let t;
  try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch (e) { t = new TextDecoder('windows-1252').decode(buf); } // Excel speichert CSV oft so
  return t.charCodeAt(0) === 0xFEFF ? t.slice(1) : t;
}
function modCSVRows(text, d) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === d) { row.push(cell); cell = ''; }
    else if (c === MOD_NL) { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== MOD_CR) cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim()));
}
function modParseCSV(text) {
  const nl = text.indexOf(MOD_NL), first = nl >= 0 ? text.slice(0, nl) : text;
  const d = [';', ',', MOD_TAB].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  let rows = modCSVRows(text, d);
  let head = (rows[0] || []).map(modColKey);
  if (head.some(h => MOD_COLS.name.includes(h))) rows = rows.slice(1);
  else head = ['name', 'nick', 'country', 'born', 'avg', 'doppel', 'mentalitaet', 'konstanz']; // ohne Kopfzeile: feste Reihenfolge
  const players = [], reserve = [];
  for (const r of rows) {
    const o = {};
    head.forEach((h, i) => { if (h && r[i] != null && String(r[i]).trim() !== '') o[h] = String(r[i]).trim(); });
    const t = modColKey(MOD_COLS.typ.map(k => o[k]).find(Boolean) || '');
    (/^(nachwuchs|reserve|talent)/.test(t) ? reserve : players).push(o);
  }
  return modClean({ players, reserve });
}
async function modReadFiles(files) {
  const acc = { meta: null, fname: '', players: [], reserve: [], events: null, sponsors: null, history: null, faces: [], logos: [], notes: [] };
  const have = new Set();
  const add = c => {
    for (const [L, to] of [[c.players, acc.players], [c.reserve, acc.reserve]]) for (const p of L) { const k = faceKey(p.name); if (!have.has(k)) { have.add(k); to.push(p); } }
    acc.events = acc.events || c.events; acc.sponsors = acc.sponsors || c.sponsors; acc.history = acc.history || c.history;
  };
  for (const f of files) {
    const nm = String(f.name || 'Datei'), base = nm.replace(/\.[^.]+$/, ''), show = `„${modStr(nm, 60)}“`;
    if (/\.json$/i.test(nm) || f.type === 'application/json') {
      let j;
      try { j = JSON.parse(await modText(f)); } catch (e) { acc.notes.push(`${show} ist keine gültige Datei.`); continue; }
      if (!j || typeof j !== 'object') { acc.notes.push(`${show} ist keine gültige Datei.`); continue; }
      if (j._type === 'darts-app' || j._type === 'darts-raw') { acc.notes.push(`${show} ist eine Sicherungsdatei – die lädst du unter Profil → Daten.`); continue; }
      if (j.calendar && j.players) { acc.notes.push(`${show} ist ein Spielstand, kein Mod.`); continue; }
      if (j._type === MOD_TYPE && !acc.meta) acc.meta = j.mod || {};
      if (!acc.fname && j._type !== 'darts-faces') acc.fname = base.replace(/\.darts-mod$/i, '');
      const c = modClean(j); add(c);
      const fc = modFacesOf(j), lg = modLogosOf(j);
      acc.faces.push(...fc); acc.logos.push(...lg);
      if (!c.players.length && !c.reserve.length && !fc.length && !lg.length) acc.notes.push(`In ${show} stehen keine Spieler und keine Fotos.`);
    } else if (/\.(csv|txt)$/i.test(nm) || /csv/i.test(f.type)) {
      const c = modParseCSV(await modText(f));
      if (!c.players.length && !c.reserve.length) acc.notes.push(`In ${show} wurden keine Spieler gefunden. Erste Zeile: Spaltennamen, mindestens „name“.`);
      if (!acc.fname) acc.fname = base;
      add(c);
    } else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(nm)) {
      const n = modStr(base.replace(/[_-]+/g, ' '));
      if (n && faceKey(n)) acc.faces.push([n, f]); else acc.notes.push(`${show}: Aus dem Dateinamen lässt sich kein Spielername lesen.`);
    } else acc.notes.push(`${show}: unbekannter Dateityp.`);
  }
  // Nur ein Foto je Name (das letzte gewinnt), Logos ebenso
  const one = L => [...new Map(L.map(x => [faceKey(x[0]) || x[0], x])).values()];
  acc.faces = one(acc.faces); acc.logos = [...new Map(acc.logos.map(x => [x[0], x])).values()];
  return acc;
}

/* ---------------- Speicher (IndexedDB über MEDIA) ---------------- */
async function modsLoad() { try { MODS = ((await MEDIA.get('mods:list')) || []).filter(m => m && m.id); } catch (e) { MODS = []; } return MODS; }
async function modRecord(id) { try { return (await MEDIA.get('mod:' + id)) || null; } catch (e) { return null; } }
async function modImgBlob(src, face) {
  // Fotos aus dieser App sind schon klein – nicht noch einmal umrechnen
  if (face && src instanceof Blob && !(typeof File !== 'undefined' && src instanceof File) && src.type === 'image/jpeg' && src.size < 150000) return src;
  if (!face) {
    const b = typeof src === 'string' ? await dataBlob(src) : src;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(b.type) || b.size > 1.5e6) throw new Error('Logo ungültig');
    return b;
  }
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  try { return await faceShrink(url); } finally { if (typeof src !== 'string') URL.revokeObjectURL(url); }
}
// Mod speichern (neu oder als Update). faces: [[Name, dataURL | Datei | Blob]], logos: [[Schlüssel, …]]
async function modStore(meta, data, faces, logos, prog) {
  const id = meta.id, old = await modRecord(id);
  const faceList = [], logoKeys = [], seen = new Set();
  let size = 0, done = 0, bad = 0;
  const total = faces.length + logos.length;
  const wake = typeof faceWake === 'function' ? await faceWake(true) : null;
  MOD_BUSY++;
  try {
    for (const [n, src] of faces) {
      const k = faceKey(n);
      if (k && !seen.has(k)) {
        try { const b = await modImgBlob(src, true); await MEDIA.put(`mface:${id}:${k}`, b); faceList.push([k, n]); seen.add(k); size += b.size; }
        catch (e) { bad++; }
      }
      done++; if (prog && (done % 4 === 0 || done === total)) prog(done, total);
    }
    for (const [k, src] of logos) {
      try { const b = await modImgBlob(src, false); await MEDIA.put(`mlogo:${id}:${k}`, b); if (!logoKeys.includes(k)) logoKeys.push(k); size += b.size; }
      catch (e) { bad++; }
      done++; if (prog && (done % 4 === 0 || done === total)) prog(done, total);
    }
  } finally { MOD_BUSY--; if (typeof faceWake === 'function') await faceWake(false, wake); }
  // Bilder einer älteren Fassung, die es nicht mehr gibt
  if (old) {
    for (const [k] of old.faceList || []) if (!seen.has(k)) { try { await MEDIA.del(`mface:${id}:${k}`); } catch (e) { } }
    for (const k of old.logoKeys || []) if (!logoKeys.includes(k)) { try { await MEDIA.del(`mlogo:${id}:${k}`); } catch (e) { } }
  }
  const D = { players: data.players || [], reserve: data.reserve || [], events: data.events || null, sponsors: data.sponsors || null, history: data.history || null };
  const at = Date.now();
  await MEDIA.put('mod:' + id, { meta, ...D, faceList, logoKeys, at });
  const top = D.players.map(p => faceKey(p.name)).find(k => seen.has(k));
  const info = { id, name: meta.name, author: meta.author || '', version: meta.version || '1.0', desc: meta.desc || '', at,
    n: D.players.length, r: D.reserve.length, f: faceList.length, l: logoKeys.length, ev: !!(D.events || D.sponsors), hist: !!D.history,
    cover: top || (faceList[0] && faceList[0][0]) || null, size: size + JSON.stringify(D).length };
  MODS = MODS.filter(m => m.id !== id).concat(info);
  await MEDIA.put('mods:list', MODS);
  if (!info.n || MOD_CUR === id) { MOD_CUR = undefined; await modReloadMedia(); } else modSync();
  return { info, bad };
}
async function modRemove(id) {
  const rec = await modRecord(id), keys = new Set();
  if (rec) { (rec.faceList || []).forEach(([k]) => keys.add(`mface:${id}:${k}`)); (rec.logoKeys || []).forEach(k => keys.add(`mlogo:${id}:${k}`)); }
  try { ((await MEDIA.keys(`mface:${id}:`)) || []).forEach(k => keys.add(k)); ((await MEDIA.keys(`mlogo:${id}:`)) || []).forEach(k => keys.add(k)); } catch (e) { }
  for (const k of keys) { try { await MEDIA.del(k); } catch (e) { } }
  try { await MEDIA.del('mod:' + id); } catch (e) { }
  MODS = MODS.filter(m => m.id !== id);
  await MEDIA.put('mods:list', MODS);
  MOD_CUR = undefined; await modReloadMedia();
}
// Reste abgebrochener Installationen entfernen (Bilder ohne Mod)
async function modCleanup() {
  if (MOD_BUSY) return;
  try {
    const ids = new Set(MODS.map(m => m.id));
    for (const pre of ['mface:', 'mlogo:']) for (const k of (await MEDIA.keys(pre)) || []) { const id = String(k).split(':')[1]; if (!ids.has(id)) await MEDIA.del(k); }
  } catch (e) { }
}

/* ---------------- Fotos & Logos der Mods bereitstellen ---------------- */
async function modLoadInto(slot, ids, tok) {
  const F = {}, L = {}, SRC = {};
  for (const id of ids) {
    const rec = await modRecord(id); if (!rec) continue;
    await Promise.all((rec.faceList || []).map(async ([k]) => {
      if (F[k]) return;
      const sk = `mface:${id}:${k}`, b = await MEDIA.get(sk).catch(() => null);
      if (b && !F[k]) { F[k] = URL.createObjectURL(b); SRC[k] = sk; }
    }));
    await Promise.all((rec.logoKeys || []).map(async k => {
      if (L[k]) return;
      const sk = `mlogo:${id}:${k}`, b = await MEDIA.get(sk).catch(() => null);
      if (b && !L[k]) { L[k] = URL.createObjectURL(b); SRC['logo:' + k] = sk; }
    }));
  }
  if (tok != null && tok !== MOD_TOK) { Object.values(F).concat(Object.values(L)).forEach(u => URL.revokeObjectURL(u)); return false; }
  Object.values(MOD_FACES[slot]).concat(Object.values(MOD_LOGOS[slot])).forEach(u => URL.revokeObjectURL(u));
  MOD_FACES[slot] = F; MOD_LOGOS[slot] = L; MOD_SRC[slot] = SRC;
  return true;
}
// Welcher Kader-Mod gehört zur geladenen Karriere?
function modWanted() {
  const id = typeof S !== 'undefined' && S && S.mod && S.mod.id, m = id && modInfo(id);
  return m && m.n ? id : null;
}
async function modReloadMedia() {
  const tok = ++MOD_TOK;
  await modLoadInto('pack', MODS.filter(m => !m.n && (m.f || m.l)).map(m => m.id), tok);
  const want = modWanted();
  if (await modLoadInto('car', want ? [want] : [], tok)) { MOD_CUR = want; modRerender(); }
}
// Nach jedem Laden einer Karriere: die passenden Mod-Fotos bereitstellen
function modSync() {
  if (!MODS_READY) return;
  const want = modWanted();
  if (want === MOD_CUR) return;
  MOD_CUR = want;
  const tok = ++MOD_TOK;
  modLoadInto('car', want ? [want] : [], tok).then(ok => { if (ok) modRerender(); });
}
async function modBoot() {
  await modsLoad();
  MODS_READY = true;
  if (!MODS.length) { MOD_CUR = null; return; }
  await modReloadMedia();
}
// Bildschirm neu zeichnen, damit nachgeladene Fotos erscheinen – nie im Match oder mit offenem Fenster
function modRerender() {
  if ((typeof AM !== 'undefined' && AM) || !$('#modal') || !$('#modal').classList.contains('hidden')) return;
  if (document.querySelector('.page.sqed')) return renderSquadEditor();
  if (document.querySelector('.page.mods')) return renderMods();
  if (typeof S !== 'undefined' && S && NAV === 'career' && document.querySelector('#app .chead')) renderHub();
}
function modRefresh() {
  if (document.querySelector('.page.sqed')) return renderSquadEditor();
  if (document.querySelector('.page.mods')) return renderMods();
  if (typeof S !== 'undefined' && S && NAV === 'career') renderHub();
}

/* ---------------- Mod in eine Karriere übernehmen ---------------- */
async function modUse(id) {
  if (!S) return;
  const rec = await modRecord(id);
  if (!rec) return toast('Mod nicht gefunden');
  closeModal();
  if (!rec.players.length) return toast(`Fotopaket „${esc(rec.meta.name)}“<small>Die Fotos gelten schon für alle Spieler mit passendem Namen.</small>`);
  confirmRoster({ list: rec.players, history: rec.history, events: rec.events, sponsors: rec.sponsors, reserve: rec.reserve, mod: modRef(rec.meta) });
}
// Nach dem Übernehmen eines Mods (ui.js: rosterMerge / rosterReplace)
function modAfterApply(r, replaced) {
  if (replaced) {
    // Spieler hinter dem Mod-Kader behalten sonst Namen aus dem alten Mod
    const keys = new Set(r.list.map(x => faceKey(x && x.name)));
    modFictional(S.players.filter(p => !p.user && !keys.has(faceKey(p.name)) && !isGenName(p.name)));
    if (!r.history) modFictionalHonours();
  }
  modCalNames();
  savePhotos(); save();
  modSync();
}
// Erfundene Namen vergeben (für „Zu erfundenen Spielern“ und beim Wechsel auf einen kleineren Mod)
function modFictional(list) {
  const used = new Set(S.players.map(p => p.nick).filter(Boolean));
  const nick = () => { const L = NICKNAMES.filter(x => !used.has(x)), n = L.length ? R.pick(L) : R.pick(NICKNAMES); used.add(n); return n; };
  for (const p of list) {
    p.name = uniqueName(p.country);
    p.nick = nick();
    delete PHOTOS[ck(p.id)];
    if (S.recs) for (const rec of Object.values(S.recs)) if (rec && rec.id === p.id) rec.n = p.name;
  }
  return list.length;
}
// Siegerlisten: frühere Sieger, die nicht im Feld sind, bekommen ebenfalls erfundene Namen
function modFictionalHonours() {
  const lands = Object.keys(COUNTRIES).filter(hasNamePool), map = new Map();
  for (const rows of Object.values(S.honours || {})) for (const x of rows || []) {
    if (!x || x.w != null || !x.wn || isGenName(x.wn)) continue;
    if (!map.has(x.wn)) map.set(x.wn, uniqueName(R.pick(lands)));
    x.wn = map.get(x.wn);
  }
}
// Turniernamen im laufenden Kalender an die aktuellen Namen anpassen
function modCalNames() {
  if (!S || !S.calendar) return;
  let fresh; try { fresh = genCalendar(); } catch (e) { return; }
  const key = e => e.kw + ':' + e.wd + ':' + e.type, names = new Map(fresh.map(e => [key(e), e.name]));
  const T = S.activeTour, cur = T ? S.calendar[T.evIdx] : null;
  for (const ev of S.calendar) { const n = names.get(key(ev)); if (n && ev !== cur) ev.name = n; }
}
function modToStandard() {
  if (!S) return 0;
  const n = modFictional(S.players.filter(p => !p.user && !isGenName(p.name)));
  modFictionalHonours();
  S.reserve = []; S.eventNames = null; S.sponsorNames = null; S.realNames = false; S.mod = null;
  modCalNames(); savePhotos(); save(); modSync();
  return n;
}
function modStdAsk() {
  const n = S.players.filter(p => !p.user && !isGenName(p.name)).length;
  modal(`<span class="kicker">Diese Karriere</span><h2>Zu erfundenen Spielern?</h2>
    <p>${n} Spieler mit echten oder eigenen Namen bekommen erfundene Namen. Turnier- und Sponsorennamen werden wieder neutral, der Nachwuchs aus dem Mod entfällt.</p>
    <p class="mut small">Rangliste, Ergebnisse, Titel und deine Karriere bleiben. Eigene Fotos bleiben gespeichert, passen dann aber zu keinem Spieler mehr.</p>
    <div class="stack-btns"><button class="btn primary block" onclick="closeModal();toast(modToStandard()+' Spieler umbenannt');modRefresh()">Zurücksetzen</button>
    <button class="btn ghost block" onclick="closeModal()">Abbrechen</button></div>`);
}

/* ---------------- Karriere → Mod ---------------- */
function modCareerData(o = {}) {
  const yr = seasonYear();
  const pl = p => {
    const a = typeof playerAttrs === 'function' ? playerAttrs(p) : null, x = { name: p.name };
    if (p.nick) x.nick = p.nick;
    x.country = p.country; x.born = p.born || (yr - (p.age || 25)); x.avg = +(+p.avg || 60).toFixed(1);
    if (a) x.werte = { doppel: a.dbl, mentalitaet: a.men, konstanz: a.kon };
    if (p.titles) x.titles = p.titles; if (p.majors) x.majors = p.majors; if (p.wc) x.wc = p.wc;
    return x;
  };
  const players = activePlayers().filter(p => !p.user).sort((a, b) => oom(b) - oom(a) || b.avg - a.avg).slice(0, MOD_MAX.players).map(pl);
  const h = {};
  for (const [t, rows] of Object.entries(S.honours || {})) {
    const L = (rows || []).filter(x => x && x.wn != null).map(x => [x.y, x.w != null ? (P(x.w) && !P(x.w).user ? P(x.w).name : '') : x.wn]).filter(x => x[1]);
    if (L.length) h[t] = L.slice(0, 40);
  }
  return modClean({ players, reserve: o.reserve ? S.reserve || [] : [], events: o.events ? S.eventNames : null, sponsors: o.events ? S.sponsorNames : null,
    history: Object.keys(h).length ? h : null });
}
// Fotos zu Namen einsammeln: eigene Fotos, Mod-Fotos, alte Karriere-Fotos
async function modCollectFaces(names) {
  const byKey = new Map(S.players.map(p => [faceKey(p.name), p.id])), out = [];
  for (const n of names) {
    const k = faceKey(n); if (!k) continue;
    let b = null;
    const sk = FACES[k] ? 'face:' + k : MOD_SRC.car[k] || MOD_SRC.pack[k];
    if (sk) b = await MEDIA.get(sk).catch(() => null);
    const id = byKey.get(k);
    if (!b && id != null && PHOTOS[ck(id)]) b = await dataBlob(PHOTOS[ck(id)]).catch(() => null);
    if (b) out.push([n, b]);
  }
  return out;
}
async function modCollectLogos() {
  const out = [], keys = new Set([...LOGO_LIST, ...Object.keys(MOD_LOGOS.car), ...Object.keys(MOD_LOGOS.pack)]);
  for (const k of keys) {
    const sk = LOGOS[k] ? 'logo:' + k : MOD_SRC.car['logo:' + k] || MOD_SRC.pack['logo:' + k];
    const b = sk ? await MEDIA.get(sk).catch(() => null) : null;
    if (b) out.push([k, b]);
  }
  return out;
}
async function modFileText(meta, d, faces, logos) {
  const out = { _type: MOD_TYPE, format: MOD_FORMAT, _hinweis: 'Mod für Darts Career. Installieren: Karriere → Mods → Mod installieren. Format: MODS.md',
    mod: { id: meta.id, name: meta.name, version: meta.version || '1.0' } };
  if (meta.author) out.mod.author = meta.author;
  if (meta.desc) out.mod.description = meta.desc;
  out.mod.date = meta.date || ymd();
  out.players = d.players || [];
  if (d.reserve && d.reserve.length) out.reserve = d.reserve;
  if (d.events) out.events = d.events;
  if (d.sponsors) out.sponsors = d.sponsors;
  if (d.history) out.history = d.history;
  if (faces.length) { out.faces = {}; for (const [n, b] of faces) out.faces[n] = typeof b === 'string' ? b : await readAs(b, 'readAsDataURL'); }
  if (logos.length) { out.logos = {}; for (const [k, b] of logos) out.logos[k] = typeof b === 'string' ? b : await readAs(b, 'readAsDataURL'); }
  return JSON.stringify(out);
}
const modFileName = m => `${modSlug(m.name)}-${modSlug(m.version || '1') || '1'}.darts-mod.json`;
function modNextVer(m) {
  if (!m || !m.v) return '1.0';
  const p = String(m.v).match(/^(.*?)(\d+)$/);
  return p ? p[1] + (+p[2] + 1) : m.v;
}

/* ---------------- Oberfläche: Bausteine ---------------- */
function fmtMB(b) { return b >= 1e6 ? (b / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB'; }
function modTags(m) {
  const t = [];
  if (m.n) t.push(`${m.n} Spieler`);
  if (m.r) t.push(`${m.r} Nachwuchs`);
  if (m.f) t.push(m.f === 1 ? '1 Foto' : `${m.f} Fotos`);
  if (m.l) t.push(m.l === 1 ? '1 Logo' : `${m.l} Logos`);
  if (m.ev) t.push('Turniernamen');
  if (m.hist) t.push('Siegerlisten');
  return t.map(x => `<span>${x}</span>`).join('');
}
function modCover(m, size = 52) {
  const h = hueOf(m.name || m.id);
  return `<div class="md-cover" style="width:${size}px;height:${size}px;background:linear-gradient(145deg,hsl(${h},45%,34%),hsl(${(h + 40) % 360},50%,18%))"${m.cover ? ` data-cv="${esc(m.id)}"` : ''}>
    <b style="font-size:${Math.round(size * 0.36)}px">${esc(initials(m.name))}</b></div>`;
}
// Titelbilder (erstes Foto des Mods) nachladen
async function modCoverFill() {
  for (const el of document.querySelectorAll('.md-cover[data-cv]')) {
    const m = modInfo(el.dataset.cv); if (!m || !m.cover || el.querySelector('img')) continue;
    const b = await MEDIA.get(`mface:${m.id}:${m.cover}`).catch(() => null);
    if (b && el.isConnected) { const u = URL.createObjectURL(b); el.innerHTML = `<img src="${u}" alt="">`; el.querySelector('img').onload = () => URL.revokeObjectURL(u); }
  }
}
function modCareerLabel() {
  if (!S) return '';
  if (S.mod) return 'Mod: ' + S.mod.name;
  const act = activePlayers().filter(p => !p.user), gen = act.filter(p => isGenName(p.name)).length;
  return gen >= act.length ? 'Erfundene Spieler' : 'Eigener Kader';
}
function modProg(t, done, total) {
  const pct = total ? Math.round(done / total * 100) : 0;
  if (!$('#md_prog')) modal(`<div class="md-prog" id="md_prog"><div class="md-spin">${boardSVG(56)}</div><b id="md_pt"></b><div class="md-bar"><i id="md_pb"></i></div><small>Bitte die App geöffnet lassen</small></div>`);
  $('#modal').dataset.lock = '1';
  $('#md_pt').textContent = t; $('#md_pb').style.width = pct + '%';
}
function modError(t, e) {
  closeModal();
  modal(`<h2>${t}</h2><p class="mut">${esc(e && e.message ? e.message : 'Unbekannter Fehler')}</p><p class="hint">Ist der Speicher des Geräts voll? Unter Profil → Daten siehst du, wie viel Platz belegt ist.</p>
    <button class="btn block" onclick="closeModal()">Schließen</button>`);
}

/* ---------------- Mods-Seite ---------------- */
function renderMods(back) {
  if (back) MODS_BACK = back;
  if (MODS_BACK === 'hub' && !S) MODS_BACK = 'menu';
  NAV = 'career';
  const goBack = MODS_BACK === 'hub' ? "MORE_TAB='squad';TAB='more';renderHub()" : MODS_BACK === 'ed' ? 'renderSquadEditor()' : 'renderCareerMenu()';
  const list = [...MODS].sort((a, b) => (b.n ? 1 : 0) - (a.n ? 1 : 0) || b.at - a.at);
  const inCar = id => S && S.mod && S.mod.id === id;
  const card = m => `<button class="md-card ${inCar(m.id) ? 'on' : ''}" onclick="modDetail('${m.id}')">${modCover(m)}
      <div class="md-body"><b>${esc(m.name)}</b><small>${m.n ? 'Kader-Mod' : 'Fotopaket'} · Version ${esc(m.version)}${m.author ? ' · von ' + esc(m.author) : ''}</small><div class="md-tags">${modTags(m)}</div></div>
      ${inCar(m.id) ? '<em class="md-badge">Aktiv</em>' : `<i class="sg-chev">${ic('back', 15)}</i>`}</button>`;
  let h = '';
  if (S) {
    const act = activePlayers().filter(p => !p.user), withF = act.filter(edHasPhoto).length, gen = act.filter(p => isGenName(p.name)).length;
    const miss = S.mod && !modInfo(S.mod.id);
    h += `<div class="md-cur"><span class="kicker">Diese Karriere · ${esc(U().name)}</span><b>${esc(S.mod ? S.mod.name : modCareerLabel())}</b>
      <small>${S.mod ? (miss ? 'Dieser Mod ist auf diesem Gerät nicht installiert – installiere die Datei, dann sind auch die Fotos da.' : 'Version ' + esc(S.mod.v || '') + ' · ') : gen >= act.length ? 'Vom Spiel erfundene Namen · ' : ''}${miss ? '' : `${withF} von ${act.length} Spielern mit Foto`}</small>
      <div class="md-acts"><button class="btn sm" onclick="renderSquadEditor()">${ic('edit', 15)} Spieler-Editor</button><button class="btn sm" onclick="modExportDialog()">${ic('ul', 15)} Als Mod speichern</button></div>
      ${gen < act.length ? `<button class="md-std" onclick="modStdAsk()">Zurück zu erfundenen Spielern</button>` : ''}</div>`;
  }
  h += `<div class="sec">Installiert<span>${MODS.length ? MODS.length + ' · ' + fmtMB(MODS.reduce((a, m) => a + (m.size || 0), 0)) : ''}</span></div>`;
  h += list.length ? `<div class="md-list">${list.map(card).join('')}</div>`
    : `<div class="md-empty">${ic('users', 26)}<b>Noch keine Mods</b><span>Ein Mod bringt eigene Spieler, Fotos und Turniernamen ins Spiel. Installiere eine Mod-Datei oder speichere deinen eigenen Kader als Mod.</span></div>`;
  h += `<div class="stack-btns"><button class="btn primary block" onclick="$('#modimp').click()">${ic('plus', 16)} Mod installieren</button>
      <button class="btn block" onclick="modHelp()">${ic('info', 16)} So baust du einen Mod</button></div>
    <input id="modimp" type="file" multiple accept=".json,.csv,.txt,application/json,text/csv,image/*" class="hidden" onchange="modInstallFiles(this.files);this.value=''">`;
  if (typeof facesDialog === 'function') h += `<div class="sec">Eigene Bilder</div>` + sgGroup('', [sgLink('photo', 'c-purple', 'Fotos & Logos', FACE_LIST.length || LOGO_LIST.length ? `${FACE_LIST.length === 1 ? '1 Foto' : FACE_LIST.length + ' Fotos'}${LOGO_LIST.length ? ` · ${LOGO_LIST.length === 1 ? '1 Logo' : LOGO_LIST.length + ' Logos'}` : ''} auf diesem Gerät` : 'Bilder einzeln oder als Foto-Datei laden', 'facesDialog()')],
    'Eigene Fotos haben Vorrang vor Fotos aus Mods.');
  h += `<p class="hint md-legal">Mods, Fotos und Logos bleiben nur auf diesem Gerät. Teile nur Inhalte, an denen du die Rechte hast – besonders bei Fotos echter Personen.</p>`;
  show(`<div class="page mods"><div class="pagehead"><button class="iconbtn" onclick="${goBack}" aria-label="Zurück">${ic('back')}</button><div class="t"><span class="kicker">Spieler, Fotos & Turniere</span><h1>Mods</h1></div></div>${h}</div>`);
  modCoverFill();
  if (MODS_READY) modCleanup();
}
async function modDetail(id) {
  const m = modInfo(id), rec = await modRecord(id);
  if (!m || !rec) return toast('Mod nicht gefunden');
  const inCar = S && S.mod && S.mod.id === id;
  const top = rec.players.slice(0, 5), pv = {};
  await Promise.all(top.map(async p => { const b = await MEDIA.get(`mface:${id}:${faceKey(p.name)}`).catch(() => null); if (b) pv[p.name] = URL.createObjectURL(b); }));
  const av = p => pv[p.name] ? `<img class="av" src="${pv[p.name]}" style="width:36px;height:36px" alt="">` : avatar({ name: p.name }, 36);
  modal(`<div class="md-head">${modCover(m, 58)}<div><span class="kicker">${m.n ? 'Kader-Mod' : 'Fotopaket'} · Version ${esc(m.version)}</span><h2>${esc(m.name)}</h2>
      <small class="mut">${m.author ? 'von ' + esc(m.author) + ' · ' : ''}installiert am ${new Date(m.at).toLocaleDateString('de-DE')} · ${fmtMB(m.size || 0)}</small></div></div>
    ${m.desc ? `<p class="md-desc">${esc(m.desc)}</p>` : ''}
    <div class="md-tags big">${modTags(m)}</div>
    ${!m.n ? '<p class="hint">Ein Fotopaket hat keine eigenen Spieler. Seine Fotos erscheinen bei allen Spielern, deren Name passt – in jeder Karriere.</p>' : ''}
    ${top.length ? `<div class="sec">Spitze der Rangliste</div><div class="list md-top">${top.map((p, i) => `<div class="li"><span class="rk">${i + 1}</span>${av(p)}<div class="nmc"><b>${esc(p.name)}</b><small>${flagOf(p.country)} ${esc(p.nick || (COUNTRIES[p.country] || {}).name || p.country)}</small></div>${p.avg ? `<span class="ed-val"><b>${f1(p.avg)}</b><small>Ø</small></span>` : ''}</div>`).join('')}</div>` : ''}
    <div class="stack-btns">
      ${S && m.n ? `<button class="btn primary block" onclick="modUse('${id}')">${ic('users', 16)} ${inCar ? 'Fehlende Spieler ergänzen' : 'In diese Karriere übernehmen'}</button>` : ''}
      ${m.n ? `<button class="btn block" onclick="modNewCareer('${id}')">${ic('plus', 16)} Neue Karriere mit diesem Mod</button>` : ''}
      <button class="btn block" onclick="modShare('${id}')">${ic('ul', 16)} Datei teilen</button>
      <button class="btn danger block" onclick="modDelTap(this,'${id}')">${ic('trash', 16)} Löschen</button>
      <button class="btn ghost block" onclick="closeModal()">Schließen</button></div>`);
  modCoverFill();
  for (const u of Object.values(pv)) setTimeout(() => URL.revokeObjectURL(u), 4000);
}
function modDelTap(b, id) {
  if (!b.dataset.armed) {
    b.dataset.armed = '1';
    b.innerHTML = S && S.mod && S.mod.id === id ? 'Wirklich? Die Karriere behält die Namen, nur die Fotos fehlen' : 'Wirklich löschen? Tippe noch einmal';
    return;
  }
  closeModal();
  modRemove(id).then(() => { toast('Mod gelöscht'); modRefresh(); }).catch(e => modError('Löschen fehlgeschlagen', e));
}
function modNewCareer(id) {
  closeModal();
  const free = [1, 2, 3].find(n => !hasSlot(n));
  if (!free) return modal(`<h2>Alle Plätze belegt</h2><p class="mut">Für eine neue Karriere brauchst du einen freien Speicherplatz. Lösche dafür einen Spielstand.</p>
    <div class="stack-btns"><button class="btn primary block" onclick="closeModal();renderCareerMenu()">Zu den Spielständen</button><button class="btn ghost block" onclick="closeModal()">Abbrechen</button></div>`);
  if (S) save();
  renderCreate(free);
  setTimeout(() => { const s = $('#c_roster'); if (s) { s.value = 'mod:' + id; s.dispatchEvent(new Event('change')); } }, 60);
}
async function modShare(id) {
  const rec = await modRecord(id);
  if (!rec) return toast('Mod nicht gefunden');
  modProg('Datei wird vorbereitet …', 0, 1);
  try {
    const faces = [], logos = [];
    for (const [k, n] of rec.faceList || []) { const b = await MEDIA.get(`mface:${id}:${k}`).catch(() => null); if (b) faces.push([n, b]); }
    for (const k of rec.logoKeys || []) { const b = await MEDIA.get(`mlogo:${id}:${k}`).catch(() => null); if (b) logos.push([k, b]); }
    MOD_FILE = { name: modFileName(rec.meta), text: await modFileText(rec.meta, rec, faces, logos) };
    closeModal();
    modReadySheet(modInfo(id) || { name: rec.meta.name, version: rec.meta.version }, 'Bereit zum Teilen');
  } catch (e) { modError('Datei konnte nicht erstellt werden', e); }
}
function modReadySheet(m, title) {
  modal(`<span class="kicker">${esc(title)}</span><h2>${esc(m.name)}</h2>
    <div class="md-tags big">${modTags(m)}</div>
    <p class="hint">Datei: ${esc(MOD_FILE ? MOD_FILE.name : '')} · ${MOD_FILE ? fmtMB(MOD_FILE.text.length) : ''}. Wer sie bekommt, installiert sie unter <b>Karriere → Mods → Mod installieren</b>.</p>
    <p class="hint">Teile nur Inhalte, an denen du die Rechte hast – besonders bei Fotos echter Personen.</p>
    <div class="stack-btns"><button class="btn primary block" onclick="modShareNow()">${ic('ul', 16)} Datei teilen</button>
    <button class="btn ghost block" onclick="MOD_FILE=null;closeModal();modRefresh()">Fertig</button></div>`);
}
function modShareNow() {
  if (!MOD_FILE) return;
  shareFile(MOD_FILE.name, MOD_FILE.text, 'Darts-Mod').then(r => { if (r === 'shared') toast('Mod übergeben'); else if (r === 'download') toast('Datei gespeichert'); });
}

/* ---------------- Installieren ---------------- */
async function modInstallFiles(files) {
  files = [...(files || [])];
  if (!files.length) return;
  const total = files.reduce((a, f) => a + (f.size || 0), 0);
  if (total > MOD_MAX.mb * 1e6) return toast(`Zu groß: ${fmtMB(total)}<small>Höchstens ${MOD_MAX.mb} MB auf einmal</small>`);
  modProg('Dateien werden gelesen …', 0, 0);
  let acc;
  try { acc = await modReadFiles(files); } catch (e) { return modError('Dateien konnten nicht gelesen werden', e); }
  closeModal();
  const d = { players: acc.players.slice(0, MOD_MAX.players), reserve: acc.reserve.slice(0, MOD_MAX.reserve), events: acc.events, sponsors: acc.sponsors, history: acc.history };
  const faces = acc.faces.slice(0, MOD_MAX.faces), logos = acc.logos.slice(0, MOD_MAX.logos);
  if (!d.players.length && !d.reserve.length && !faces.length && !logos.length)
    return modal(`<h2>Kein Mod gefunden</h2>${acc.notes.length ? acc.notes.slice(0, 6).map(t => `<p class="mut">${esc(t)}</p>`).join('') : '<p class="mut">In den gewählten Dateien stehen keine Spieler und keine Fotos.</p>'}
      <p class="hint">Möglich sind Mod-Dateien (.json), Spieler-Tabellen (.csv) und Fotos, die wie die Spieler heißen.</p><button class="btn block" onclick="closeModal()">Schließen</button>`);
  if (!d.players.length && d.reserve.length) { d.players = d.reserve; d.reserve = []; }
  MOD_PEND = { meta: modMeta(acc.meta, acc.fname || (faces.length ? 'Fotopaket' : '')), fixedId: !!(acc.meta && acc.meta.id), data: d, faces, logos, notes: acc.notes };
  modInstallSheet();
}
function modInstallSheet() {
  const p = MOD_PEND, m = p.meta, d = p.data, old = modInfo(m.id);
  const tags = modTags({ n: d.players.length, r: d.reserve.length, f: p.faces.length, l: p.logos.length, ev: !!(d.events || d.sponsors), hist: !!d.history });
  modal(`<span class="kicker">${old ? 'Update' : 'Neuer Mod'}</span><h2>Mod installieren</h2>
    <div class="md-tags big">${tags}</div>
    ${!d.players.length ? '<p class="hint">Ohne Spieler ist das ein <b>Fotopaket</b>: Die Fotos erscheinen bei allen Spielern, deren Name passt.</p>' : ''}
    <label>Name</label><input id="mi_name" maxlength="40" value="${esc(m.name)}" oninput="modInstallOld()">
    <div class="row2"><div><label>Von</label><input id="mi_author" maxlength="40" placeholder="optional" value="${esc(m.author)}"></div>
      <div><label>Version</label><input id="mi_ver" maxlength="12" value="${esc(m.version)}"></div></div>
    ${m.desc ? `<p class="md-desc">${esc(m.desc)}</p>` : ''}
    <p class="hint" id="mi_old">${old ? `Ersetzt „${esc(old.name)}“ (Version ${esc(old.version)}) auf diesem Gerät.` : ''}</p>
    ${p.notes.length ? `<div class="md-notes">${p.notes.slice(0, 6).map(t => `<p>${esc(t)}</p>`).join('')}${p.notes.length > 6 ? `<p>… und ${p.notes.length - 6} weitere Hinweise</p>` : ''}</div>` : ''}
    ${p.faces.length ? `<p class="hint">${p.faces.length === 1 ? 'Das Foto wird' : p.faces.length + ' Fotos werden'} auf 256 × 256 Pixel verkleinert. Das dauert einen Moment.</p>` : ''}
    <div class="stack-btns"><button class="btn primary block" onclick="modInstallGo()">${ic('dl', 16)} Installieren</button>
    <button class="btn ghost block" onclick="MOD_PEND=null;closeModal()">Abbrechen</button></div>`);
}
function modInstallId() {
  const p = MOD_PEND; if (!p) return null;
  return p.fixedId ? p.meta.id : modSlug(modStr($('#mi_name').value, 40) || p.meta.name);
}
function modInstallOld() {
  const old = modInfo(modInstallId()), el = $('#mi_old');
  if (el) el.innerHTML = old ? `Ersetzt „${esc(old.name)}“ (Version ${esc(old.version)}) auf diesem Gerät.` : '';
}
async function modInstallGo() {
  const p = MOD_PEND; if (!p) return;
  const meta = { ...p.meta, id: modInstallId(), name: modStr($('#mi_name').value, 40) || p.meta.name, author: modStr($('#mi_author').value, 40), version: modStr($('#mi_ver').value, 12) || '1.0' };
  MOD_PEND = null;
  modProg('Mod wird installiert …', 0, 1);
  let res;
  try { res = await modStore(meta, p.data, p.faces, p.logos, (d, t) => modProg(`Bilder werden gespeichert … ${d}/${t}`, d, t)); }
  catch (e) { return modError('Installieren fehlgeschlagen', e); }
  closeModal();
  const m = res.info, use = S && m.n && !(S.mod && S.mod.id === m.id);
  modal(`<span class="kicker">Installiert</span><h2>${esc(m.name)}</h2><div class="md-tags big">${modTags(m)}</div>
    ${res.bad ? `<p class="hint">${res.bad === 1 ? 'Ein Bild ließ sich nicht lesen und fehlt.' : res.bad + ' Bilder ließen sich nicht lesen und fehlen.'}</p>` : ''}
    ${!m.n ? '<p class="hint">Die Fotos gelten ab sofort für alle Spieler mit passendem Namen.</p>' : S && S.mod && S.mod.id === m.id ? '<p class="hint">Diese Karriere nutzt den Mod schon. Neue Spieler aus dem Update holst du mit „Fehlende Spieler ergänzen“.</p>' : ''}
    <div class="stack-btns">
      ${use ? `<button class="btn primary block" onclick="modUse('${m.id}')">${ic('users', 16)} In diese Karriere übernehmen</button>` : ''}
      ${S && S.mod && S.mod.id === m.id ? `<button class="btn primary block" onclick="modUse('${m.id}')">${ic('users', 16)} Fehlende Spieler ergänzen</button>` : ''}
      ${m.n ? `<button class="btn ${use ? '' : 'primary'} block" onclick="modNewCareer('${m.id}')">${ic('plus', 16)} Neue Karriere mit diesem Mod</button>` : ''}
      <button class="btn ghost block" onclick="closeModal();modRefresh()">Fertig</button></div>`);
}

/* ---------------- Als Mod speichern (aus der Karriere) ---------------- */
let MOD_EXP = null;
function modExportDialog() {
  if (!S) return;
  const act = activePlayers().filter(p => !p.user), withF = act.filter(edHasPhoto).length, res = (S.reserve || []).length;
  const hasEv = !!(S.eventNames || S.sponsorNames || LOGO_LIST.length || modHasLogos()), m = S.mod, info = m && modInfo(m.id);
  modal(`<span class="kicker">Aus dieser Karriere</span><h2>Als Mod speichern</h2>
    <p class="mut small">${act.length} Spieler mit ihrem heutigen Stand: Rangliste, Stärke, Werte und Jahrgang. Deine eigene Karriere ist nicht dabei.</p>
    <label>Name des Mods</label><input id="mx_name" maxlength="40" value="${esc(m ? m.name : 'Mein Kader')}">
    <div class="row2"><div><label>Von</label><input id="mx_author" maxlength="40" placeholder="dein Name" value="${esc((info && info.author) || APP.modAuthor || '')}"></div>
      <div><label>Version</label><input id="mx_ver" maxlength="12" value="${esc(modNextVer(m))}"></div></div>
    <label>Beschreibung</label><input id="mx_desc" maxlength="200" placeholder="optional" value="${esc((info && info.desc) || '')}">
    <div class="md-opts">
      <label class="md-chk"><input type="checkbox" id="mx_faces" ${withF ? 'checked' : 'disabled'}><span><b>Fotos</b><small>${withF ? `${withF} von ${act.length} Spielern ${withF === 1 ? 'hat' : 'haben'} eins` : 'Noch keine Fotos'}</small></span></label>
      ${hasEv ? '<label class="md-chk"><input type="checkbox" id="mx_events" checked><span><b>Turniere &amp; Sponsoren</b><small>eigene Namen und Logos</small></span></label>' : ''}
      ${res ? `<label class="md-chk"><input type="checkbox" id="mx_res" checked><span><b>Nachwuchs</b><small>${res === 1 ? '1 Talent, das noch auf die Tour kommt' : res + ' Talente, die noch auf die Tour kommen'}</small></span></label>` : ''}
    </div>
    <p class="hint" id="mx_warn"></p>
    <div class="stack-btns"><button class="btn primary block" id="mx_go" onclick="modExportGo()">${ic('save', 16)} Speichern</button>
    <button class="btn ghost block" onclick="closeModal()">Abbrechen</button></div>`);
}
function modExportGo() {
  const name = modStr($('#mx_name').value, 40);
  if (!name) return toast('Bitte gib dem Mod einen Namen');
  const o = { name, author: modStr($('#mx_author').value, 40), version: modStr($('#mx_ver').value, 12) || '1.0', desc: modStr($('#mx_desc').value, 240),
    faces: !!($('#mx_faces') && $('#mx_faces').checked), events: !!($('#mx_events') && $('#mx_events').checked), reserve: !!($('#mx_res') && $('#mx_res').checked) };
  o.id = S.mod && modSlug(S.mod.name) === modSlug(name) ? S.mod.id : modSlug(name);
  const clash = modInfo(o.id), btn = $('#mx_go');
  // Gleichnamiger fremder Mod: erst nach zweitem Tippen ersetzen
  if (clash && !(S.mod && S.mod.id === o.id) && btn && !btn.dataset.armed) {
    btn.dataset.armed = '1'; btn.innerHTML = `${ic('save', 16)} Ersetzen`;
    $('#mx_warn').innerHTML = `Es gibt schon einen Mod „${esc(clash.name)}“ (Version ${esc(clash.version)}). Nochmal tippen ersetzt ihn – oder wähle einen anderen Namen.`;
    return;
  }
  APP.modAuthor = o.author; saveApp();
  modExportRun(o);
}
async function modExportRun(o) {
  modProg('Mod wird erstellt …', 0, 1);
  try {
    const data = modCareerData({ reserve: o.reserve, events: o.events });
    const meta = { id: o.id, name: o.name, author: o.author, version: o.version, desc: o.desc, date: ymd() };
    const faces = o.faces ? await modCollectFaces([...data.players, ...data.reserve].map(p => p.name)) : [];
    const logos = o.events ? await modCollectLogos() : [];
    const res = await modStore(meta, data, faces, logos, (d, t) => modProg(`Fotos werden gespeichert … ${d}/${t}`, d, t));
    S.mod = modRef(meta); save();
    MOD_CUR = undefined; modSync();
    modProg('Datei wird vorbereitet …', 1, 1);
    MOD_FILE = { name: modFileName(meta), text: await modFileText(meta, data, faces, logos) };
    closeModal();
    modReadySheet(res.info, 'Gespeichert');
  } catch (e) { modError('Speichern fehlgeschlagen', e); }
}

/* ---------------- Tabelle (CSV) für Excel ---------------- */
function modCSVText(d) {
  const q = v => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const line = (p, typ) => [p.name, p.nick || '', p.country, p.born || '', p.avg != null ? String(p.avg).replace('.', ',') : '',
    p.werte && p.werte.doppel || '', p.werte && p.werte.mentalitaet || '', p.werte && p.werte.konstanz || '', p.titles || '', p.majors || '', p.wc || '', typ].map(q).join(';');
  const head = 'name;spitzname;land;geburtsjahr;average;doppel;mentalitaet;konstanz;titel;majors;wm;typ';
  return String.fromCharCode(0xFEFF) + [head, ...d.players.map(p => line(p, '')), ...d.reserve.map(p => line(p, 'nachwuchs'))].join(MOD_CR + MOD_NL) + MOD_CR + MOD_NL;
}
function modSampleData() {
  return { players: [
    { name: 'Max Muster', nick: 'Der Hammer', country: 'GER', born: 1994, avg: 96.5, werte: { doppel: 15, mentalitaet: 14, konstanz: 13 } },
    { name: 'Jan Voorbeeld', nick: 'Tulpe', country: 'NED', born: 1989, avg: 94.2, werte: { doppel: 13, mentalitaet: 12, konstanz: 15 } },
    { name: 'Tom Example', country: 'ENG', born: 2001, avg: 91.8 }],
    reserve: [{ name: 'Leo Talent', country: 'AUT', born: 2008, avg: 78, werte: { doppel: 9, mentalitaet: 10, konstanz: 8 } }] };
}
function modCSVShare() {
  const d = S ? modCareerData({ reserve: true }) : modSampleData();
  shareFile(S ? `darts-spieler-${ymd()}.csv` : 'darts-spieler-vorlage.csv', modCSVText(d), 'Spieler-Tabelle', 'text/csv')
    .then(r => { if (r === 'download') toast('Tabelle gespeichert<small>In Excel öffnen, ausfüllen, als CSV speichern</small>'); });
}
function modHelp() {
  modal(`<span class="kicker">Mods</span><h2>So baust du einen Mod</h2>
    <div class="md-steps">
      <div><i>1</i><p><b>Am Handy</b>Starte eine Karriere und öffne den <b>Spieler-Editor</b> (Mehr → Mods). Ändere Namen, Nationen, Stärken und Fotos. Dann <b>Als Mod speichern</b> – fertig ist eine Datei zum Teilen.</p></div>
      <div><i>2</i><p><b>Am PC mit Excel</b>Lade die Tabelle als Vorlage, trage eine Zeile pro Spieler ein (Reihenfolge = Rangliste) und speichere sie als CSV. Benenne Fotos wie die Spieler, z. B. „Max Muster.jpg“. Wähle dann Tabelle und Fotos zusammen bei <b>Mod installieren</b>.</p></div>
      <div><i>3</i><p><b>Für Profis</b>Das ganze Format – auch Turniernamen, Sponsoren, Siegerlisten und Logos – steht in der Anleitung MODS.md.</p></div>
    </div>
    <p class="hint">Spalten der Tabelle: name, spitzname, land (z. B. GER), geburtsjahr, average (40–110), doppel, mentalitaet, konstanz (je 1–20), typ („nachwuchs“ für Talente). Nur „name“ ist Pflicht.</p>
    <div class="stack-btns"><button class="btn block" onclick="modCSVShare()">${ic('grid', 16)} ${S ? 'Tabelle mit allen Spielern' : 'Tabelle als Vorlage'}</button>
      <a class="btn block" href="${MOD_DOC}" target="_blank" rel="noopener">${ic('info', 16)} Anleitung MODS.md öffnen</a>
      <button class="btn ghost block" onclick="closeModal()">Schließen</button></div>`);
}

/* ---------------- Spieler-Editor (Liste) ---------------- */
const EDQ = { q: '', f: 'all', lim: 80 };
function edHasPhoto(p) { return !!(PHOTOS[ck(p.id)] || faceUrl(p.name)); }
function edPlayers() { return activePlayers().filter(p => !p.user).sort((a, b) => oom(b) - oom(a) || b.avg - a.avg); }
function edChipsHTML(L) {
  const c = { all: L.length, nofoto: L.filter(p => !edHasPhoto(p)).length, gen: L.filter(p => isGenName(p.name)).length };
  return [['all', 'Alle'], ['nofoto', 'Ohne Foto'], ['gen', 'Erfunden']].map(([k, t]) =>
    `<button class="chip ${EDQ.f === k ? 'on' : ''}" onclick="EDQ.f='${k}';EDQ.lim=80;edListRender()">${t} <em>${c[k]}</em></button>`).join('');
}
function edRowsHTML(L) {
  const q = faceKey(EDQ.q);
  let rows = L.map((p, i) => [p, i + 1]);
  if (EDQ.f === 'nofoto') rows = rows.filter(([p]) => !edHasPhoto(p));
  if (EDQ.f === 'gen') rows = rows.filter(([p]) => isGenName(p.name));
  if (q) rows = rows.filter(([p]) => faceKey(p.name).includes(q) || faceKey(p.nick).includes(q) || faceKey(p.country) === q || faceKey((COUNTRIES[p.country] || {}).name).includes(q));
  const n = rows.length;
  const html = rows.slice(0, EDQ.lim).map(([p, r]) => `<button class="li click ed-row" onclick="editPlayer(${p.id},'ed')"><span class="rk">${r}</span>${avatar(p, 40)}
      <div class="nmc"><b>${esc(p.name)}</b><small><span class="fl">${flagOf(p.country)}</span> ${esc((COUNTRIES[p.country] || {}).name || p.country)}${p.nick ? ' · ' + esc(p.nick) : ''}</small></div>
      <span class="ed-val"><b>${f1(p.avg)}</b><small>Ø</small></span></button>`).join('');
  const empty = q ? 'Kein Spieler gefunden.' : EDQ.f === 'nofoto' ? 'Alle Spieler haben ein Foto.' : 'Keine vom Spiel erfundenen Spieler mehr.';
  return (html || `<div class="li mut small">${empty}</div>`)
    + (n > EDQ.lim ? `<div class="li rank-more"><button class="btn sm" onclick="EDQ.lim+=100;edListRender()">Weitere ${Math.min(100, n - EDQ.lim)}</button><button class="btn sm" onclick="EDQ.lim=${n};edListRender()">Alle ${n}</button></div>` : '');
}
function edListRender() {
  const L = edPlayers(), el = $('#ed_list'), ch = $('#ed_chips');
  if (el) el.innerHTML = edRowsHTML(L);
  if (ch) ch.innerHTML = edChipsHTML(L);
}
function renderSquadEditor() {
  if (!S) return renderCareerMenu();
  NAV = 'career';
  const L = edPlayers();
  show(`<div class="page sqed"><div class="pagehead"><button class="iconbtn" onclick="MORE_TAB='squad';TAB='more';renderHub()" aria-label="Zurück">${ic('back')}</button>
      <div class="t"><span class="kicker">${esc(modCareerLabel())}</span><h1>Spieler-Editor</h1></div></div>
    <p class="hint ed-intro">Tippe auf einen Spieler, um Name, Nation, Stärke und Foto zu ändern. Reihenfolge = Weltrangliste.</p>
    <div class="ed-search"><input class="rk-search" type="search" placeholder="Spieler oder Land suchen …" value="${esc(EDQ.q)}" oninput="EDQ.q=this.value;EDQ.lim=80;edListRender()"></div>
    <div class="chips ed-chips" id="ed_chips">${edChipsHTML(L)}</div>
    <div class="list ed-list" id="ed_list">${edRowsHTML(L)}</div>
    <div class="sec">Mehr</div>
    ${sgGroup('', [
      sgLink('photo', 'c-purple', 'Viele Fotos auf einmal', 'Bilder, die wie die Spieler heißen', "$('#ed_fimp').click()"),
      sgLink('ul', 'c-green', 'Als Mod speichern', 'Kader und Fotos als Datei teilen', 'modExportDialog()'),
      sgLink('grid', 'c-blue', 'Tabelle für Excel', 'alle Spieler als CSV-Datei', 'modCSVShare()'),
      sgLink('users', 'c-gold', 'Mods', MODS.length ? `${MODS.length} installiert` : 'installieren und wechseln', "renderMods('ed')")])}
    <input id="ed_fimp" type="file" accept="image/*,.json,application/json" multiple class="hidden" onchange="importFaces(this.files);this.value=''"></div>`);
}

/* ---------------- Spieler-Editor (Foto) ---------------- */
// Herkunft des Fotos, das gerade angezeigt wird
function edPhotoSrc(p) {
  const k = faceKey(p.name);
  if (PHOTOS[ck(p.id)] || FACES[k]) return 'Eigenes Foto';
  if (MOD_FACES.car[k]) return `Foto aus dem Mod „${esc(S.mod ? S.mod.name : '')}“`;
  if (MOD_FACES.pack[k]) return 'Foto aus einem Fotopaket';
  return 'Noch kein Foto';
}
function edOwnPhoto(p) { return !!(PHOTOS[ck(p.id)] || FACES[faceKey(p.name)]); }
async function edOwnDelete(name) {
  const k = faceKey(name); if (!k || !FACES[k]) return;
  try { await MEDIA.del('face:' + k); } catch (e) { }
  URL.revokeObjectURL(FACES[k]); delete FACES[k];
  FACE_LIST = FACE_LIST.filter(x => x !== k);
  try { await MEDIA.put('faces:list', FACE_LIST); } catch (e) { }
}
// Vorschau im Bearbeiten-Fenster: Name eingegeben, Foto entfernt oder neu gewählt
function edPreview(id) {
  if (EDC) return;
  const p = P(id), el = $('#e_av'), nm = ($('#e_name') && $('#e_name').value.trim()) || p.name;
  if (!el) return;
  if (p.user) { el.innerHTML = editPhoto === null ? avatar({ name: nm, user: true }, 96) : avatar(p, 96); return; }
  if (editPhoto === null) { const u = modFace(faceKey(nm)); el.innerHTML = u ? `<img class="av" src="${u}" style="width:96px;height:96px" alt="">` : avatar({ name: nm }, 96); }
  else el.innerHTML = PHOTOS[ck(id)] ? avatar(p, 96) : avatar({ name: nm }, 96);
  const s = $('#e_psrc');
  if (s) s.innerHTML = editPhoto === null ? 'Wird beim Speichern entfernt' : edPhotoSrc({ id, name: nm });
}
function edNameInput(id) {
  const v = $('#e_name').value.trim(), k = faceKey(v);
  const dup = !!k && S.players.some(q => q.id !== id && faceKey(q.name) === k);
  $('#e_nmw').classList.toggle('hidden', !dup);
  edPreview(id);
}
function edPhotoRemove(id) {
  edCropReset();
  editPhoto = null;
  const b = $('#e_prm'); if (b) b.remove();
  edPreview(id);
}

/* ---------------- Foto zuschneiden: ziehen, Regler oder zwei Finger ---------------- */
let EDC = null;
function edCropReset() { EDC = null; }
function edCropActive() { return !!EDC; }
function edCropStart(file) {
  if (!file) return;
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const w0 = img.naturalWidth, h0 = img.naturalHeight;
    if (!w0 || !h0) return toast('Bild konnte nicht gelesen werden');
    // Bild in ein Canvas übernehmen (große Handyfotos dabei verkleinern) – das Canvas wird direkt angezeigt
    const k = Math.min(1, 1400 / Math.max(w0, h0)), src = document.createElement('canvas');
    src.width = Math.round(w0 * k); src.height = Math.round(h0 * k);
    src.getContext('2d').drawImage(img, 0, 0, src.width, src.height);
    const w = src.width, h = src.height;
    const box = Math.min(240, Math.round(window.innerWidth - 120)), s0 = box / Math.min(w, h);
    EDC = { src, w, h, s0, z: 1, box, x: (box - w * s0) / 2, y: h > w ? -(h * s0 - box) * 0.12 : (box - h * s0) / 2, pts: new Map() };
    editPhoto = undefined;
    const el = $('#e_av'); if (!el) return;
    el.innerHTML = `<div class="crop" id="e_crop" style="width:${box}px;height:${box}px"><i class="crop-ring"></i></div>
      <div class="crop-z">${ic('minus', 16)}<input type="range" id="e_zoom" min="1" max="4" step="0.01" value="1" oninput="edCropZoom(+this.value)" aria-label="Zoom">${ic('plus', 16)}</div>`;
    const c = $('#e_crop');
    src.style.width = w + 'px'; src.style.height = h + 'px';
    c.prepend(src);
    c.addEventListener('pointerdown', edCropDown); c.addEventListener('pointermove', edCropMove);
    c.addEventListener('pointerup', edCropUp); c.addEventListener('pointercancel', edCropUp);
    const s = $('#e_psrc'); if (s) s.textContent = 'Ziehen zum Verschieben · Regler oder zwei Finger zum Zoomen';
    edCropDraw();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Bild konnte nicht gelesen werden'); };
  img.src = url;
}
function edCropDraw() {
  if (!EDC) return;
  const s = EDC.s0 * EDC.z;
  EDC.x = clamp(EDC.x, EDC.box - EDC.w * s, 0); EDC.y = clamp(EDC.y, EDC.box - EDC.h * s, 0);
  const im = document.querySelector('#e_crop canvas');
  if (im) im.style.transform = `translate(${EDC.x}px,${EDC.y}px) scale(${s})`;
}
function edCropZoom(z, cx, cy) {
  if (!EDC) return;
  z = clamp(z, 1, 4);
  if (cx == null) { cx = EDC.box / 2; cy = EDC.box / 2; }
  const f = z / EDC.z; // Punkt unter dem Finger bzw. in der Mitte bleibt stehen
  EDC.x = cx - (cx - EDC.x) * f; EDC.y = cy - (cy - EDC.y) * f; EDC.z = z;
  const r = $('#e_zoom'); if (r && Math.abs(+r.value - z) > 0.001) r.value = z;
  edCropDraw();
}
function edCropDown(e) {
  if (!EDC) return;
  e.preventDefault();
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { }
  EDC.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
}
function edCropMove(e) {
  if (!EDC || !EDC.pts.has(e.pointerId)) return;
  e.preventDefault();
  const ids = [...EDC.pts.keys()], before = ids.map(i => EDC.pts.get(i));
  EDC.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const after = ids.map(i => EDC.pts.get(i));
  if (ids.length === 1) { EDC.x += after[0].x - before[0].x; EDC.y += after[0].y - before[0].y; return edCropDraw(); }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const m0 = mid(before[0], before[1]), m1 = mid(after[0], after[1]), d0 = dist(before[0], before[1]), d1 = dist(after[0], after[1]);
  EDC.x += m1.x - m0.x; EDC.y += m1.y - m0.y;
  const r = e.currentTarget.getBoundingClientRect();
  if (d0 > 8) edCropZoom(EDC.z * d1 / d0, m1.x - r.left, m1.y - r.top); else edCropDraw();
}
function edCropUp(e) { if (EDC) EDC.pts.delete(e.pointerId); }
function edCropCanvas(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, size);
  grd.addColorStop(0, '#3a3d44'); grd.addColorStop(1, '#1c1e22');
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  const s = EDC.s0 * EDC.z;
  g.drawImage(EDC.src, -EDC.x / s, -EDC.y / s, EDC.box / s, EDC.box / s, 0, 0, size, size);
  return c;
}
function edCropBlob(size = 256) { return new Promise((ok, no) => edCropCanvas(size).toBlob(b => b ? ok(b) : no(new Error('Bild konnte nicht umgewandelt werden')), 'image/jpeg', 0.86)); }
function edCropData(size = 192) { return edCropCanvas(size).toDataURL('image/jpeg', 0.82); }

if (typeof module !== 'undefined') module.exports = {};
