/* ============================================================
   DARTS APP – Profile, App-Einstellungen, Statistiken, Trainings-Rekorde
   (unabhängig vom Karrieremodus)
   ============================================================ */

const APP_KEY = 'dartsApp_v1';
let APP = null;

function defaultApp() {
  return {
    v: 1, profiles: [], main: null, nextPid: 1,
    stats: {},        // pid → {x01: Statistik, avgs: [{a, w, at}]}
    records: {},      // pid → {spiel: {best, plays, last, hist: []}}
    history: [],      // letzte lokale Matches
    settings: { caller: true, sounds: true, speed: 'normal', dblTrack: true },
    activeMatch: null, activeCricket: null, lastSetup: null
  };
}
function loadApp() {
  try { const t = localStorage.getItem(APP_KEY); APP = t ? JSON.parse(t) : defaultApp(); }
  catch (e) { APP = defaultApp(); }
  APP = Object.assign(defaultApp(), APP);
  APP.settings = Object.assign(defaultApp().settings, APP.settings);
}
function saveApp() { try { localStorage.setItem(APP_KEY, JSON.stringify(APP)); } catch (e) { console.warn(e); } }
function setting(k) { return APP ? APP.settings[k] : true; }

/* ---------------- Profile ---------------- */
function addProfile(o) {
  const pid = APP.nextPid++;
  const p = { pid, name: o.name, nick: o.nick || '', country: o.country || 'GER', photoKey: 'p' + pid, created: Date.now() };
  APP.profiles.push(p);
  if (APP.main == null) APP.main = pid;
  saveApp();
  return p;
}
function profile(pid) { return APP.profiles.find(p => p.pid === pid) || null; }
function mainProfile() { return profile(APP.main) || APP.profiles[0] || null; }
function deleteProfile(pid) {
  APP.profiles = APP.profiles.filter(p => p.pid !== pid);
  delete APP.stats[pid]; delete APP.records[pid]; delete PHOTOS['p' + pid];
  if (APP.main === pid) APP.main = APP.profiles[0]?.pid ?? null;
  savePhotos(); saveApp();
}
function pStats(pid) {
  const s = APP.stats[pid] || (APP.stats[pid] = { x01: newCareerStats(), avgs: [] });
  return s;
}
function profileAvg(pid) {
  const a = pStats(pid).avgs.slice(-10);
  return a.length ? a.reduce((x, y) => x + y.a, 0) / a.length : 0;
}

/* ---------------- Lokale Matches auswerten ---------------- */
function recordLocalMatch(M) {
  const names = M.p.map(p => p.name);
  const entry = { at: Date.now(), fmt: fmtText(M.fmt), start: M.start, names, score: scoreText(M), winner: M.p[M.winner]?.name, players: [] };
  M.p.forEach((pl, i) => {
    const st = M.stats[i];
    const avg = statAvg(st);
    entry.players.push({ name: pl.name, pid: pl.pid ?? null, bot: !!pl.bot, a: +avg.toFixed(1), won: M.winner === i });
    if (pl.bot || pl.pid == null) return;
    const P_ = pStats(pl.pid), C = P_.x01;
    const won = M.winner === i;
    C.matches++; if (won) C.wins++;
    C.legs += M.legWinners.length; C.legsWon += st.legsWon;
    for (const k of ['points', 'darts', 'f9p', 'f9d', 's100', 's140', 's180', 'coHit', 'coAtt', 'nine']) C[k] += st[k];
    C.hiCo = Math.max(C.hiCo, st.hiCo);
    C.hiScore = Math.max(C.hiScore || 0, st.hiScore);
    if (st.bestLeg && (!C.bestLeg || st.bestLeg < C.bestLeg)) C.bestLeg = st.bestLeg;
    C.hiAvg = Math.max(C.hiAvg, avg);
    if (st.darts >= 9) {
      P_.avgs.push({ a: +avg.toFixed(1), w: won, at: Date.now() });
      if (P_.avgs.length > 200) P_.avgs.shift();
      // Hauptprofil: fließt in den Form-Average der Karriere ein
      if (typeof S !== 'undefined' && S && pl.pid === APP.main) {
        S.recentAvgs.push(+avg.toFixed(2)); if (S.recentAvgs.length > 30) S.recentAvgs.shift(); save();
      }
    }
  });
  APP.history.unshift(entry);
  if (APP.history.length > 100) APP.history.length = 100;
  saveApp();
}

/* ---------------- Trainingsspiele ---------------- */
const TRAININGS = {
  atc:      { name: 'Around the Clock', icon: 'ATC', desc: 'Triff 1 bis 20 und Bull der Reihe nach – so schnell wie möglich.', unit: 'Darts', better: 'low' },
  bobs:     { name: "Bob's 27", icon: '27', desc: 'Doppel D1–D20 und Bull. Treffer bringen Punkte, Fehlrunden kosten. Unter 0 ist Schluss.', unit: 'Punkte', better: 'high' },
  checkout: { name: 'Checkout-Leiter', icon: '121', desc: '9 Darts pro Versuch. Geschafft = Ziel +1, sonst −1. Wie hoch kommst du?', unit: 'Höchstes Finish', better: 'high' },
  scoring:  { name: 'Scoring', icon: 'T20', desc: 'Nur Punkte machen: Wirf eine feste Zahl Aufnahmen und miss deinen Average.', unit: 'Average', better: 'high' },
  doubles:  { name: 'Doppel-Training', icon: 'D', desc: '20 Doppel mit je 3 Darts – deine Trefferquote zählt.', unit: 'Quote %', better: 'high' },
};
function trainRec(pid, game) {
  const r = APP.records[pid] || (APP.records[pid] = {});
  return r[game] || (r[game] = { best: null, plays: 0, last: null, hist: [] });
}
// value = Hauptwert für Rekorde; returns true bei neuem Rekord
function recordTraining(pid, game, value, detail) {
  const r = trainRec(pid, game);
  const better = TRAININGS[game].better === 'low' ? (a, b) => a < b : (a, b) => a > b;
  const isBest = r.best == null || better(value, r.best);
  if (isBest) r.best = value;
  r.plays++; r.last = value;
  r.hist.push({ v: value, at: Date.now(), d: detail || '' });
  if (r.hist.length > 100) r.hist.shift();
  saveApp();
  return isBest;
}

/* ---------------- Mediendateien (Walk-on-Songs) im IndexedDB-Speicher ---------------- */
const MEDIA = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('dartsMedia', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('files', mode), st = t.objectStore('files');
      const req = fn(st);
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    });
  },
  put(k, v) { return this.tx('readwrite', s => s.put(v, k)); },
  get(k) { return this.tx('readonly', s => s.get(k)); },
  del(k) { return this.tx('readwrite', s => s.delete(k)); },
};
const AUDIO_URLS = {};
async function loadWalkon(key) {
  if (!key) return null;
  if (AUDIO_URLS[key] !== undefined) return AUDIO_URLS[key];
  try { const b = await MEDIA.get(key); AUDIO_URLS[key] = b ? URL.createObjectURL(b) : null; }
  catch (e) { AUDIO_URLS[key] = null; }
  return AUDIO_URLS[key];
}
async function saveWalkon(key, file) {
  if (AUDIO_URLS[key]) URL.revokeObjectURL(AUDIO_URLS[key]);
  delete AUDIO_URLS[key];
  if (file) await MEDIA.put(key, file); else await MEDIA.del(key);
  return loadWalkon(key);
}
function preloadWalkons() {
  (APP.profiles || []).forEach(p => loadWalkon('walkon_p' + p.pid));
  for (let i = 1; i <= 3; i++) loadWalkon('walkon_c' + i);
}
let walkonAudio = null;
function playWalkon(key, start = 0) {
  stopWalkon(true);
  const url = AUDIO_URLS[key];
  if (!url) return false;
  const a = new Audio(url);
  a.currentTime = +start || 0;
  a.volume = 0;
  a.play().catch(() => { });
  let v = 0;
  const iv = setInterval(() => { v = Math.min(1, v + 0.08); a.volume = v; if (v >= 1) clearInterval(iv); }, 80);
  walkonAudio = a;
  return true;
}
function stopWalkon(now) {
  const a = walkonAudio; walkonAudio = null;
  if (!a) return;
  if (now) { a.pause(); return; }
  const iv = setInterval(() => { a.volume = Math.max(0, a.volume - 0.07); if (a.volume <= 0.01) { clearInterval(iv); a.pause(); } }, 80);
}
