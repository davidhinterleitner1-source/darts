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
    settings: { caller: true, sounds: true, speed: 'normal', dblTrack: true, wake: true, bigView: false, dartInput: false, voice: false,
      theme: 'dark', fontSize: 'normal', haptics: true, soundPack: 'classic', callerLang: 'en', voiceName: '', voiceRate: 1, voicePitch: 0.85, ownCalls: false, callerPack: 'studio', commentary: true, crowd: true },
    activeMatch: null, activeCricket: null, activeParty: null, lastSetup: null,
    plan: {}          // pid → täglicher Trainingsplan & Serie
  };
}
function loadApp() {
  let t = null;
  try { t = localStorage.getItem(APP_KEY); APP = t ? JSON.parse(t) : defaultApp(); }
  catch (e) {
    // unlesbare Daten nicht still überschreiben: Rohfassung aufheben, damit nichts verloren geht
    if (t) try { localStorage.setItem(APP_KEY + '_unlesbar', t); } catch (_) { }
    APP = defaultApp();
  }
  APP = Object.assign(defaultApp(), APP);
  APP.settings = Object.assign(defaultApp().settings, APP.settings);
  try { const L = JSON.parse(localStorage.getItem(APP_LIVE_KEY) || 'null'); if (L) for (const f of LIVE_FIELDS) if (L[f]) APP[f] = L[f]; } catch (e) { }
  // früher zählten Legs unter 9 Darts (101/301) als Neun-Darter und bestes Leg – das bereinigen
  for (const s of Object.values(APP.stats || {})) { const C = s && s.x01; if (C && C.bestLeg && C.bestLeg < 9) { C.bestLeg = 0; C.nine = 0; } }
}
// laufende Spiele liegen in einem eigenen kleinen Eintrag – nach jeder Aufnahme wird nur der geschrieben
const APP_LIVE_KEY = 'dartsApp_live';
const LIVE_FIELDS = ['activeMatch', 'activeCricket', 'activeParty'];
function liveTrim(g) { return g && Array.isArray(g.undo) && g.undo.length > 5 ? Object.assign({}, g, { undo: g.undo.slice(-5) }) : g; }
function saveApp() {
  const keep = {};
  for (const f of LIVE_FIELDS) { keep[f] = APP[f]; APP[f] = null; }
  try { localStorage.setItem(APP_KEY, JSON.stringify(APP)); } catch (e) { console.warn(e); }
  finally { Object.assign(APP, keep); }
  saveAppLive();
}
function saveAppLive() {
  try {
    if (!LIVE_FIELDS.some(f => APP[f])) return localStorage.removeItem(APP_LIVE_KEY);
    const o = {}; for (const f of LIVE_FIELDS) o[f] = liveTrim(APP[f]);
    localStorage.setItem(APP_LIVE_KEY, JSON.stringify(o));
  } catch (e) { console.warn(e); }
}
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
  if (M.p.some(p => p.team)) entry.teams = true;
  const units = [];
  M.p.forEach((pl, i) => {
    entry.players.push({ name: pl.name, pid: pl.pid ?? null, bot: !!pl.bot, a: +statAvg(M.stats[i]).toFixed(1), won: M.winner === i, team: pl.team ? pl.team.map(t => ({ name: t.name, pid: t.pid ?? null, bot: !!t.bot })) : undefined });
    if (pl.team) pl.team.forEach((t, k) => units.push([t, M.ms && M.ms[i] ? M.ms[i][k] : null, M.winner === i]));
    else units.push([pl, M.stats[i], M.winner === i]);
  });
  units.forEach(([pl, st, won]) => {
    if (!st) return;
    const avg = statAvg(st);
    if (pl.bot || pl.pid == null) return;
    const P_ = pStats(pl.pid), C = P_.x01;
    if (typeof planEvent === 'function') planEvent(pl.pid, { kind: 'x01', won, avg, tons: st.s100 + st.s140 + st.s180 });
    C.matches++; if (won) C.wins++;
    C.legs += M.legWinners.length; C.legsWon += st.legsWon;
    for (const k of ['points', 'darts', 'f9p', 'f9d', 's100', 's140', 's180', 'coHit', 'coAtt', 'nine']) C[k] += st[k];
    C.hiCo = Math.max(C.hiCo, st.hiCo);
    C.hiScore = Math.max(C.hiScore || 0, st.hiScore);
    if (M.start === 501 && st.bestLeg && (!C.bestLeg || st.bestLeg < C.bestLeg)) C.bestLeg = st.bestLeg;
    C.hiAvg = Math.max(C.hiAvg, avg);
    if (st.pr) C.pr = prMerge(C.pr || {}, st.pr);
    C.dd = mergeDd(C.dd || {}, st.dd); C.sc = (C.sc || [0, 0, 0]).map((x, k) => x + ((st.sc || [])[k] || 0));
    if (st.seg) C.seg = segMerge(C.seg, st.seg);
    if (st.darts >= 9) {
      P_.avgs.push({ a: +avg.toFixed(1), w: won, at: Date.now(), f9: +statF9(st).toFixed(1), co: [st.coHit, st.coAtt] });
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
  junior:   { name: 'Nachwuchs-Challenge', icon: 'S+D', desc: 'Shanghai auf 10–15, dann alle Doppel mit je einem Dart, dann Shanghai auf 15–20. Wie viele Punkte schaffst du?', unit: 'Punkte', better: 'high' },
  c121:     { name: '121 mit Leben', icon: '♥121', desc: 'Start bei 121, 9 Darts pro Versuch. In 6 Darts gecheckt = neuer Sicherungspunkt. 3 Fehlversuche und Schluss.', unit: 'Checkouts', better: 'high' },
  catch40:  { name: 'Catch 40', icon: 'C40', desc: 'Finishes von 61 bis 100 mit je 6 Darts. 2 Darts = 3 Punkte, 3 Darts = 2, 4–6 Darts = 1.', unit: 'Punkte', better: 'high' },
  coquiz:   { name: 'Checkout-Wissen', icon: '?', desc: 'Ohne Werfen: 10 Fragen zu Finish-Wegen – welcher erste Dart, welcher Rest ist besser, was ist checkbar? Jede Antwort mit Erklärung.', unit: 'Richtig', better: 'high', quiz: true },
  dblrace:  { name: 'Doppel-Rundlauf', icon: '⏱D', desc: 'D1 bis D20 und Bull der Reihe nach – gegen die Uhr. Wie weit kommst du in 3 Minuten?', unit: 'Ziele', better: 'high' },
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
  if (typeof planEvent === 'function') planEvent(pid, { kind: 'train', game, value });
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
  // alle Schlüssel mit diesem Anfang (z. B. 'face:') – null, wenn der Browser das nicht kann
  keys(prefix) { return this.tx('readonly', s => s.getAllKeys ? s.getAllKeys(IDBKeyRange.bound(prefix, prefix + '\uffff')) : null); },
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
let walkonAudio = null, walkonTimer = null;
const WALKON_MAX = 40000;   // länger läuft kein Walk-on – danach wird ausgeblendet
function playWalkon(key, start = 0) {
  stopWalkon(true);
  const url = AUDIO_URLS[key];
  if (!url) return false;
  const a = new Audio(url);
  a.currentTime = +start || 0;
  try { a.volume = 0; } catch (e) { }
  a.play().catch(() => { });
  let v = 0;
  const iv = setInterval(() => { v = Math.min(1, v + 0.08); try { a.volume = v; } catch (e) { } if (v >= 1) clearInterval(iv); }, 80);
  walkonAudio = a;
  walkonTimer = setTimeout(() => { if (walkonAudio === a) stopWalkon(); }, WALKON_MAX);
  return true;
}
function stopWalkon(now) {
  clearTimeout(walkonTimer); walkonTimer = null;
  const a = walkonAudio; walkonAudio = null;
  if (!a) return;
  if (now) { a.pause(); return; }
  // iPhone ignoriert die Lautstärke aus dem Code – deshalb nach fester Zeit sicher anhalten
  let k = 0; const v0 = a.volume || 1;
  const iv = setInterval(() => { k++; try { a.volume = Math.max(0, v0 * (1 - k / 14)); } catch (e) { } if (k >= 14) { clearInterval(iv); a.pause(); } }, 80);
}


/* ---------------- Bildschirm bleibt an (Wake Lock) ---------------- */
let WAKE = null, WANT_AWAKE = false;
async function setAwake(on) {
  WANT_AWAKE = !!on && setting('wake');
  const ka = typeof nativePlugin === 'function' ? nativePlugin('KeepAwake') : null;
  if (ka) return Promise.resolve(WANT_AWAKE ? ka.keepAwake() : ka.allowSleep()).catch(() => { });
  try {
    if (WANT_AWAKE && !WAKE && 'wakeLock' in navigator) {
      WAKE = await navigator.wakeLock.request('screen');
      WAKE.addEventListener('release', () => { WAKE = null; });
    } else if (!WANT_AWAKE && WAKE) { const w = WAKE; WAKE = null; await w.release(); }
  } catch (e) { WAKE = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && WANT_AWAKE && !WAKE) setAwake(true); });

/* ---------------- Spracheingabe (Deutsch) ---------------- */
const VOICE = { on: false, rec: null, mute: false, last: '' };
function voiceSupported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
function voiceBtn() {
  if (!voiceSupported()) return '';
  return `<button class="micbtn ${VOICE.on ? 'on' : ''}" onclick="toggleVoice()" title="Spracheingabe">${ic('mic')}</button>`;
}
function toggleVoice() {
  if (VOICE.on) { voiceStop(); toast('Spracheingabe aus'); }
  else { voiceStart(); }
  document.querySelectorAll('.micbtn').forEach(b => b.classList.toggle('on', VOICE.on));
}
function voiceStart() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Spracheingabe wird von diesem Browser nicht unterstützt');
  const rec = new SR();
  rec.lang = setting('voiceLang') === 'en' ? 'en-GB' : 'de-DE'; rec.continuous = true; rec.interimResults = false; rec.maxAlternatives = 3;
  rec.onresult = e => {
    for (let k = e.resultIndex; k < e.results.length; k++) {
      if (!e.results[k].isFinal) continue;
      const alts = Array.from(e.results[k]).map(a => a.transcript.trim());
      voiceDispatch(alts);
    }
  };
  rec.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { VOICE.on = false; toast('Mikrofon nicht erlaubt – bitte in den Einstellungen freigeben'); document.querySelectorAll('.micbtn').forEach(b => b.classList.remove('on')); }
  };
  rec.onend = () => { if (VOICE.on) setTimeout(() => { try { rec.start(); } catch (e) { } }, 250); };
  try { rec.start(); VOICE.rec = rec; VOICE.on = true; toast(setting('voiceLang') === 'en' ? 'Spracheingabe an – sag z. B. „one forty“' : 'Spracheingabe an – sag z. B. „hundertvierzig“'); }
  catch (e) { toast('Spracheingabe konnte nicht gestartet werden'); }
}
function voiceStop() { VOICE.on = false; try { VOICE.rec && VOICE.rec.stop(); } catch (e) { } VOICE.rec = null; }
function voiceHeard(t, ok) {
  const el = document.createElement('div'); el.className = 'heard ' + (ok ? 'ok' : 'no'); el.textContent = (ok ? '' : '? ') + t;
  document.body.appendChild(el); setTimeout(() => el.remove(), 1600);
}
// Verteilt das Gesagte an den aktiven Bildschirm
function voiceDispatch(alts) {
  if (VOICE.mute) return;
  for (const t of alts) {
    let ok = false;
    const opts = document.querySelectorAll('#modal:not(.hidden) .opt-grid button[data-v]');
    if (opts.length) {
      const n = deNum(t);
      const b = [...opts].find(x => +x.dataset.v === n);
      if (b) { b.click(); ok = true; }
    } else if (typeof AM !== 'undefined' && AM) ok = x01Voice(t);
    else if (typeof CG !== 'undefined' && CG) ok = cricketVoice(t);
    else if (typeof PG !== 'undefined' && PG) ok = partyVoice(t);
    else if (typeof TR !== 'undefined' && TR) ok = trainingVoice(t);
    if (ok) { voiceHeard(t, true); return; }
  }
  voiceHeard(alts[0] || '', false);
}
// Befehle
function voiceCmd(t) {
  t = t.toLowerCase();
  if (/zurück|rückgängig|undo|korrigier|falsch|\bback\b|wrong|mistake|correct(ion)?\b/.test(t)) return 'undo';
  if (/^(check|checkout|gecheckt|aus|game ?shot|ausgecheckt|fertig)\b/.test(t) || /\bcheck(out)?\b/.test(t)) return 'check';
  if (/no ?score|kein(e)? ?(score|punkte)|nichts|^null$|^bust|überworfen|^nothing$|^zero$|^nought$/.test(t)) return 'zero';
  return null;
}
// Deutsche Zahlwörter → Zahl (0–180), auch „140“, „einhundertachtzig“, „hundert vierzig“
const DE_U = { null: 0, ein: 1, eins: 1, eine: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 };
const DE_T = { zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 };
const DE_Z = { zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
function below100(t) {
  if (t in DE_U) return DE_U[t]; if (t in DE_T) return DE_T[t]; if (t in DE_Z) return DE_Z[t];
  const u = t.indexOf('und');
  if (u > 0) { const a = DE_U[t.slice(0, u)], b = DE_Z[t.slice(u + 3)]; if (a != null && b != null) return a + b; }
  return null;
}
// Zahl aus Gesprochenem – erst Deutsch, dann Englisch („one forty“, „ton eighty“, „twenty six“)
function deNum(text) {
  const m = mixNum(text); if (m != null) return m;
  const n = deNumDE(text); return n != null ? n : enNum(text);
}
// Was die iPhone-Erkennung aus englischen Scores macht: „1:40“, „1.40“, „1 40“, „one 40“, „ton 40“, „a hundred 40“
function mixNum(text) {
  const t = String(text).toLowerCase().trim();
  let m = t.match(/^1\s*[:.,]?\s*([2-8]\d)$/);
  if (m) return 100 + +m[1];
  m = t.match(/^(?:one|ton|a hundred|one hundred|hundred)\s+(?:and\s+)?(\d{1,2})$/);
  if (m) return 100 + +m[1];
  return null;
}
function deNumDE(text) {
  const raw = String(text).toLowerCase();
  const dig = raw.match(/\d+/);
  if (dig) return +dig[0];
  let t = raw.replace(/punkte?|darts?|bitte|score/g, '').replace(/[^a-zäöüß]/g, '');
  if (!t) return null;
  let n = 0;
  const h = t.indexOf('hundert');
  if (h >= 0) {
    const pre = t.slice(0, h);
    if (pre === '' || pre === 'ein' || pre === 'eins' || pre === 'einen') n = 100; else return null;
    t = t.slice(h + 7);
    if (t.startsWith('und')) t = t.slice(3);
    if (!t) return n;
  }
  const r = below100(t);
  return r == null ? null : n + r;
}
const EN_N = { zero: 0, nil: 0, nought: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
function enNum(text) {
  const w = String(text).toLowerCase().replace(/-/g, ' ').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(x => x && !/^(and|points?|score|darts?|please|a)$/.test(x));
  if (!w.length) return null;
  let n = 0, i = 0;
  if (w[0] === 'ton') { n = 100; i = 1; }
  else if (w[0] === 'hundred') { n = 100; i = 1; }
  else if (w[0] === 'one' && w[1] === 'hundred') { n = 100; i = 2; }
  else if (w[0] === 'one' && w.length > 1 && EN_N[w[1]] >= 10) { n = 100; i = 1; }   // „one forty“ = 140
  let r = 0, any = false;
  for (; i < w.length; i++) {
    const v = EN_N[w[i]]; if (v == null) return null;
    if (any && (r < 20 || r % 10 !== 0 || v >= 10)) return null;
    r += v; any = true;
  }
  return !any && !n ? null : n + r;
}
// Einzelne Darts aus Sprache: „Triple zwanzig, Single fünf, Doppel sechzehn“, „Bull“, „daneben“
function parseDarts(text, cricket) {
  const toks = String(text).toLowerCase().replace(/[,.;]/g, ' ').split(/\s+/).filter(Boolean);
  const out = []; let m = null;
  for (let k = 0; k < toks.length; k++) {
    const w = toks[k];
    if (/^(triple|treble|tripel|dreifach|t)$/.test(w)) { m = 3; continue; }
    if (/^(doppel|double|doppelt|d)$/.test(w)) { m = 2; continue; }
    if (/^(single|einfach|s)$/.test(w)) { m = 1; continue; }
    if (/^(daneben|vorbei|miss|missed|outside|null|nichts|kein)$/.test(w)) { out.push({ m: 0, n: 0 }); m = null; continue; }
    if (/^(bull|bullseye|bulls)$/.test(w)) { out.push(m === 1 ? { m: 1, n: 25 } : { m: 2, n: 25 }); m = null; continue; }
    const tm = w.match(/^([tds])(\d+)$/);
    if (tm) { out.push({ m: { t: 3, d: 2, s: 1 }[tm[1]], n: +tm[2] }); m = null; continue; }
    let n = deNum(w);
    if (n == null && toks[k + 1]) { n = deNum(w + toks[k + 1]); if (n != null) k++; }
    if (n == null) continue;
    if (n === 25 || n === 50) { out.push({ m: n === 50 ? 2 : 1, n: 25 }); m = null; continue; }
    if (n >= 1 && n <= 20) { out.push({ m: m || 1, n }); m = null; }
  }
  return out.slice(0, 3);
}
