/* ============================================================
   DARTS – Studio-Caller
   Fertig aufgenommene Ansagen (audio/calls/<sprache>/<key>.mp3),
   erzeugt mit tools/make-calls.js. Wird in Browser und Node genutzt:
   die Ansage-Liste (CALL_SET) teilt sich App und Generator.
   ============================================================ */

/* ---------- Zahlen als Wörter ---------- */
const EN_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function enWords(n) {
  if (n < 20) return EN_ONES[n];
  if (n < 100) return EN_TENS[Math.floor(n / 10)] + (n % 10 ? '-' + EN_ONES[n % 10] : '');
  return 'one hundred' + (n % 100 ? ' and ' + enWords(n % 100) : '');
}
const DE_UNITS = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'];
const DE_TEENS = ['zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const DE_TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
function deWords(n) {
  if (n === 0) return 'null';
  if (n === 1) return 'eins';
  if (n < 10) return DE_UNITS[n];
  if (n < 20) return DE_TEENS[n - 10];
  if (n < 100) return (n % 10 ? DE_UNITS[n % 10] + 'und' : '') + DE_TENS[Math.floor(n / 10)];
  return 'hundert' + (n % 100 ? deWords(n % 100) : '');
}
const capFirst = s => s[0].toUpperCase() + s.slice(1);

/* ---------- Alle Ansagen: key → [englisch, deutsch] ---------- */
const BOGEY = [159, 162, 163, 165, 166, 168, 169];
function buildCallSet() {
  const set = {};
  for (let n = 0; n <= 180; n++) {
    if (n === 0) set.s0 = ['No score.', 'Kein Score.'];
    else if (n === 180) set.s180 = ['One hundred and eighty!', 'Hundertachtzig!'];
    else set['s' + n] = n >= 100 ? [capFirst(enWords(n)) + '!', capFirst(deWords(n)) + '!'] : [capFirst(enWords(n)) + '.', capFirst(deWords(n)) + '.'];
  }
  for (let n = 2; n <= 170; n++) if (!BOGEY.includes(n)) set['r' + n] = [`You require ${enWords(n)}.`, `Du brauchst ${deWords(n)}.`];
  for (let n = 1; n <= 9; n++) set['m' + n] = n === 1 ? ['One mark.', 'Eine Markierung.'] : [capFirst(enWords(n)) + ' marks.', capFirst(deWords(n)) + ' Markierungen.'];
  Object.assign(set, {
    gameon: ['Game on!', 'Game on!'],
    leg: ['Game shot, and the leg!', 'Game shot – und das Leg!'],
    set: ['Game shot, and the set!', 'Game shot – und der Satz!'],
    match: ['Game shot, and the match!', 'Game shot – und das Match!'],
    shot: ['Game shot!', 'Gecheckt!'],
    bullagain: ['Both in the bull! Throw again.', 'Beide im Bull! Noch einmal werfen.'],
    bullwon: ['You have won the bull.', 'Du hast das Ausbullen gewonnen.'],
    time: ['Time!', 'Zeit!'],
    over: ['Game over.', 'Spiel vorbei.'],
    shanghai: ['Shanghai!', 'Shanghai!'],
    halved: ['Halved.', 'Halbiert.'],
    killer: ['Killer!', 'Killer!'],
  });
  return set;
}
const CALL_SET = buildCallSet();

// Text einer speak()-Ansage (immer englisch im Code) → Clip-Schlüssel, sonst null
const CALL_FIXED = {
  'Game on!': 'gameon', 'Game shot, and the leg!': 'leg', 'Game shot, and the set!': 'set', 'Game shot, and the match!': 'match',
  'Game shot!': 'shot', 'Both in the bull! Throw again.': 'bullagain', 'You have won the bull.': 'bullwon', 'Time!': 'time',
  'Game over': 'over', 'Shanghai!': 'shanghai', 'Halved': 'halved', 'Killer!': 'killer', 'No score': 's0', 'One hundred and eighty!': 's180',
};
function callKey(t) {
  if (CALL_FIXED[t]) return CALL_FIXED[t];
  let m;
  if ((m = /^(\d{1,3})$/.exec(t)) && CALL_SET['s' + m[1]]) return 's' + m[1];
  if ((m = /, you require (\d+)$/.exec(t)) && CALL_SET['r' + m[1]]) return 'r' + m[1];
  if ((m = /^(\d) marks?$/.exec(t)) && CALL_SET['m' + m[1]]) return 'm' + m[1];
  return null;
}

if (typeof module !== 'undefined') module.exports = { CALL_SET, callKey, enWords, deWords };

/* ---------- Abspielen im Browser ---------- */
const STUDIO = { idx: {}, buf: new Map(), cur: null };
const studioLang = () => (typeof callerLangCode === 'function' ? callerLangCode() : 'en');
const studioUrl = (lang, key) => `audio/calls/${lang}/${key}.mp3`;
// Liste der vorhandenen Ansagen laden (einmal pro Sprache)
function studioIndex(lang = studioLang()) {
  if (STUDIO.idx[lang] !== undefined) return STUDIO.idx[lang];
  STUDIO.idx[lang] = null;
  fetch(`audio/calls/${lang}/index.json`).then(r => r.ok ? r.json() : null).then(j => { STUDIO.idx[lang] = j && j.keys ? j : false; }).catch(() => { STUDIO.idx[lang] = false; });
  return null;
}
function studioOn() {
  if (typeof setting !== 'function' || setting('callerPack') === 'device') return false;
  const ix = studioIndex();
  return !!(ix && ix.keys);
}
function studioCtx() {
  if (typeof actx === 'undefined') return null;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; } catch (e) { return null; }
}
async function studioBuffer(lang, key) {
  const id = lang + '/' + key;
  if (STUDIO.buf.has(id)) { const b = STUDIO.buf.get(id); STUDIO.buf.delete(id); STUDIO.buf.set(id, b); return b; }
  const ctx = studioCtx(); if (!ctx) throw new Error('kein Audio');
  const ab = await (await fetch(studioUrl(lang, key))).arrayBuffer();
  const b = await new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no));
  // Stille am Anfang und Ende abschneiden (beim Abspielen), damit die Ansage sofort kommt und schnell endet
  const d = b.getChannelData(0), thr = 0.02; let i = 0, j = d.length - 1;
  while (i < d.length && Math.abs(d[i]) < thr) i++;
  while (j > i && Math.abs(d[j]) < thr) j--;
  b._from = Math.max(0, i / b.sampleRate - 0.03); b._to = Math.min(b.duration, j / b.sampleRate + 0.12);
  STUDIO.buf.set(id, b);
  while (STUDIO.buf.size > 40) STUDIO.buf.delete(STUDIO.buf.keys().next().value); // nur die letzten 40 im Speicher
  return b;
}
// Spielt eine Ansage, wenn es dafür eine Aufnahme gibt. true = übernommen
function studioCall(t) {
  if (!studioOn()) return false;
  studioCtx(); // Audio sofort (noch im Tipp) freischalten – iPhone spielt sonst nichts ab
  const key = callKey(t), lang = studioLang(), ix = STUDIO.idx[lang];
  if (!key || !ix.keys.includes(key)) return false;
  studioBuffer(lang, key).then(b => {
    const ctx = studioCtx(); if (!ctx) return;
    if (STUDIO.cur) { try { STUDIO.cur.stop(); } catch (e) { } }
    const src = ctx.createBufferSource(), g = ctx.createGain();
    g.gain.value = (typeof setting === 'function' && setting('callerVol') != null ? setting('callerVol') : 1) * (key === 's180' ? 1.35 : 1); // die 180 extra laut
    src.buffer = b; src.playbackRate.value = typeof setting === 'function' ? clamp(setting('voiceRate') || 1, 0.85, 1.15) : 1;
    src.connect(g); g.connect(ctx.destination);
    if (typeof VOICE !== 'undefined') VOICE.mute = true;
    src.onended = () => { if (STUDIO.cur === src) STUDIO.cur = null; setTimeout(() => { if (typeof VOICE !== 'undefined') VOICE.mute = false; }, 350); };
    STUDIO.cur = src; src.start(0, b._from || 0, (b._to || b.duration) - (b._from || 0));
  }).catch(() => { // Datei fehlt oder offline nicht gespeichert: Gerätestimme springt ein
    if (typeof speakDevice === 'function') speakDevice(t);
  });
  return true;
}
// Alle Ansagen einer Sprache vorab laden, damit sie offline klappen
async function studioDownload(lang = studioLang(), onProg) {
  const ix = STUDIO.idx[lang]; if (!ix || !ix.keys) return 0;
  let done = 0;
  const q = ix.keys.slice();
  const worker = async () => { while (q.length) { const k = q.shift(); try { await fetch(studioUrl(lang, k)); } catch (e) { } done++; if (onProg) onProg(done, ix.keys.length); } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return done;
}
// Liste schon beim Start holen, damit die erste Ansage nicht auf die Gerätestimme fällt
if (typeof window !== 'undefined') {
  window.addEventListener('load', () => setTimeout(() => { try { studioIndex('en'); studioIndex('de'); } catch (e) { } }, 800));
  // iPhone: auch bei Lautlos-Schalter abspielen (wie Musik), und Audio bei der ersten Berührung freischalten
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
  const unlock = () => {
    const ctx = studioCtx(); if (!ctx) return;
    try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) { }
    if (ctx.state === 'running') ['touchend', 'pointerup', 'keydown'].forEach(ev => document.removeEventListener(ev, unlock, true));
  };
  ['touchend', 'pointerup', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, true));
}
