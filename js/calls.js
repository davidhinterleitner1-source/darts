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
const STUDIO = { idx: {}, tried: {}, buf: new Map(), cur: null, el: null, log: [] };
const studioLang = () => (typeof callerLangCode === 'function' ? callerLangCode() : 'en');
const studioUrl = (lang, key) => `audio/calls/${lang}/${key}.mp3`;
function studioNote(m) { STUDIO.log.unshift(new Date().toTimeString().slice(0, 8) + ' ' + m); STUDIO.log.length = Math.min(STUDIO.log.length, 8); }
// Liste der vorhandenen Ansagen laden (einmal pro Sprache; nach einem Fehler neuer Versuch nach 20 s)
function studioIndex(lang = studioLang()) {
  const cur = STUDIO.idx[lang];
  if (cur || cur === null) return cur;
  if (cur === false && Date.now() - (STUDIO.tried[lang] || 0) < 20000) return false;
  STUDIO.tried[lang] = Date.now();
  STUDIO.idx[lang] = cur === false ? false : null;
  fetch(`audio/calls/${lang}/index.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null)
    .then(j => { STUDIO.idx[lang] = j && j.keys ? j : false; if (!j && lang === 'en') studioNote('Liste en nicht gefunden'); })
    .catch(e => { STUDIO.idx[lang] = false; studioNote('Liste ' + lang + ' Fehler: ' + e.message); });
  return STUDIO.idx[lang];
}
function studioOn() {
  const ix = studioIndex('en');
  return !!(ix && ix.keys);
}
function studioCtx() {
  if (typeof actx === 'undefined') return null;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state !== 'running') actx.resume().catch(() => { }); return actx; } catch (e) { return null; }
}
// Ein gemeinsames Audio-Element: einmal per Tipp freigeschaltet, darf es danach jederzeit spielen (iPhone)
function studioEl() {
  if (!STUDIO.el) { STUDIO.el = new Audio(); STUDIO.el.preload = 'auto'; STUDIO.el.setAttribute('playsinline', ''); }
  return STUDIO.el;
}
async function studioBuffer(lang, key) {
  const id = lang + '/' + key;
  if (STUDIO.buf.has(id)) { const b = STUDIO.buf.get(id); STUDIO.buf.delete(id); STUDIO.buf.set(id, b); return b; }
  const ctx = studioCtx(); if (!ctx) throw new Error('kein Web-Audio');
  const r = await fetch(studioUrl(lang, key)); if (!r.ok) throw new Error('Datei ' + r.status);
  const ab = await r.arrayBuffer();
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
const voiceMute = on => { if (typeof VOICE !== 'undefined') VOICE.mute = on; };
function studioPlayWA(b, key) {
  const ctx = studioCtx();
  if (!ctx || ctx.state !== 'running') throw new Error('Web-Audio ' + (ctx ? ctx.state : 'fehlt'));
  if (STUDIO.cur) { try { STUDIO.cur.stop(); } catch (e) { } }
  const src = ctx.createBufferSource(), g = ctx.createGain();
  g.gain.value = (typeof setting === 'function' && setting('callerVol') != null ? setting('callerVol') : 1) * (key === 's180' ? 1.35 : 1); // die 180 extra laut
  src.buffer = b; src.playbackRate.value = typeof setting === 'function' ? clamp(setting('voiceRate') || 1, 0.85, 1.15) : 1;
  src.connect(g); g.connect(ctx.destination);
  voiceMute(true);
  src.onended = () => { if (STUDIO.cur === src) STUDIO.cur = null; setTimeout(() => voiceMute(false), 350); };
  STUDIO.cur = src; src.start(0, b._from || 0, (b._to || b.duration) - (b._from || 0));
}
// Zweiter Weg: normales Audio-Element (spielt auf dem iPhone auch bei Lautlos-Schalter)
function studioPlayEl(lang, key) {
  const el = studioEl();
  if (STUDIO.cur) { try { STUDIO.cur.stop(); } catch (e) { } STUDIO.cur = null; }
  el.src = studioUrl(lang, key); el.volume = 1;
  voiceMute(true); el.onended = () => setTimeout(() => voiceMute(false), 350);
  return el.play();
}
// Spielt eine Ansage, wenn es dafür eine Aufnahme gibt. true = übernommen
function studioCall(t) {
  const lang = 'en', ix = studioIndex(lang);
  if (!ix || !ix.keys) { studioNote(`„${t}“ → stumm (Liste ${ix === null ? 'lädt noch' : 'fehlt'})`); return false; }
  const key = callKey(t);
  if (!key || !ix.keys.includes(key)) { studioNote(`„${t}“ → stumm (keine Aufnahme)`); return false; }
  const ctx = studioCtx(); // Audio sofort (noch im Tipp) freischalten
  const viaEl = err => studioPlayEl(lang, key).then(() => studioNote(`„${t}“ → Studio über Audio-Element${err ? ' (' + err + ')' : ''}`))
    .catch(e => studioNote(`„${t}“ → nicht abgespielt (${e.message || e})`));
  // Ist Web-Audio nicht freigegeben (iPhone ohne Tipp), gleich das Audio-Element nehmen
  if (!ctx || STUDIO.useEl) { viaEl(ctx ? '' : 'kein Web-Audio'); return true; }
  studioBuffer(lang, key).then(b => { studioPlayWA(b, key); studioNote(`„${t}“ → Studio`); })
    .catch(e => viaEl(e.message || String(e)));
  return true;
}
function studioDiagHTML() {
  const ix = STUDIO.idx.en, ctx = typeof actx !== 'undefined' ? actx : null;
  const row = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`;
  return `<details class="sdiag"><summary>Diagnose</summary>
    ${row('Version', 'Caller 3')}${row('Ansagen', setting('caller') ? 'an' : '<em>aus</em>')}
    ${row('Ansagen-Liste', ix ? ix.keys.length + ' Ansagen' : ix === null ? 'lädt …' : '<em>fehlt</em>')}
    ${row('Web-Audio', ctx ? ctx.state : 'noch nicht gestartet')}${row('Audio-Element', STUDIO.elOk ? 'freigeschaltet' : 'noch nicht')}
    <small>${STUDIO.log.length ? STUDIO.log.map(esc).join('<br>') : 'Noch keine Ansage – tippe auf „Probe hören“.'}</small></details>`;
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
  window.addEventListener('load', () => setTimeout(() => {
    try {
      studioIndex('en');
      // einmalig alle Ansagen im Hintergrund speichern, damit Harry auch offline spricht
      if (!localStorage.getItem('dc_calls_off') && navigator.onLine !== false) setTimeout(() => {
        if (STUDIO.idx.en && STUDIO.idx.en.keys) studioDownload('en').then(n => { if (n) localStorage.setItem('dc_calls_off', '1'); });
      }, 4000);
    } catch (e) { }
  }, 800));
  // iPhone: auch bei Lautlos-Schalter abspielen (wie Musik), und Audio bei der ersten Berührung freischalten
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
  const unlock = () => {
    const ctx = studioCtx(); if (!ctx) return;
    try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) { }
    if (!STUDIO.elOk) { const el = studioEl(); el.src = 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQxAADB8AhSmxhIIEVCSiJrDCQBTcu3UrAIwUdkRgQbFAZC1CQEwTJ9mjRvBA4UOLD8nKVOWfh+UlK3z/177OXrfOdKl7pyn3Xf//WreyTRUoAWgBgkOAGbZHBgG1OF6zM82DWbZaUmMBptgQhGjsyYqc9ae9XFz280948NMBWInljyzsNRFLPWdnZGWrddDsjK1unuSrVN9jJsK8KuQtQCtMBjCEtImISdNKJOopIpBFpNSMbIHCSRpRR5iakjTiyzLhchUUBwCgyKiweBv/7UsQbg8isVNoMPMjAAAA0gAAABEVFGmgqK////9bP/6XCykxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'; el.play().then(() => { STUDIO.elOk = true; }).catch(() => { }); }
    if (ctx.state === 'running' && STUDIO.elOk) ['touchend', 'pointerup', 'keydown'].forEach(ev => document.removeEventListener(ev, unlock, true));
  };
  ['touchend', 'pointerup', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, true));
}
