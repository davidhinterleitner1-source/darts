/* ============================================================
   DARTS APP – Bedienung & Feinschliff
   Hell/Dunkel & Schriftgröße · Vibration · Caller-Stimme &
   eigene Ansagen · Soundpakete · Einführung beim ersten Start
   ============================================================ */

/* ---------------- Darstellung ---------------- */
const FONT_SIZES = { normal: ['Normal', 1], large: ['Groß', 1.12], xl: ['Sehr groß', 1.25] };
function applyLook() {
  const st = (typeof APP !== 'undefined' && APP && APP.settings) || {};
  const t = st.theme || 'dark';
  const sysLight = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches;
  const light = t === 'light' || (t === 'auto' && sysLight);
  const root = document.documentElement;
  root.dataset.theme = light ? 'light' : 'dark';
  root.style.setProperty('--zoom', (FONT_SIZES[st.fontSize] || FONT_SIZES.normal)[1]);
  root.dataset.fs = FONT_SIZES[st.fontSize] ? st.fontSize : 'normal';   // für Layout-Anpassungen bei großer Schrift
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = light ? '#f4f2ee' : '#07080c';
  if (typeof nativeStatusBar === 'function') nativeStatusBar(light);
}
if (window.matchMedia) {
  const mq = matchMedia('(prefers-color-scheme: light)');
  const fn = () => { if (APP && APP.settings && APP.settings.theme === 'auto') applyLook(); };
  if (mq.addEventListener) mq.addEventListener('change', fn); else if (mq.addListener) mq.addListener(fn);
}
function setLook(k, v) { APP.settings[k] = v; saveApp(); applyLook(); go('profile'); }

/* ---------------- Vibration ---------------- */
// Android: Vibration-API. iPhone (ab iOS 18): kurzer haptischer Tick über einen versteckten Schalter.
let hapLabel = null;
function iosTick() {
  if (!hapLabel) {
    hapLabel = document.createElement('label');
    hapLabel.setAttribute('aria-hidden', 'true');
    hapLabel.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0';
    const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
    hapLabel.appendChild(i); document.body.appendChild(hapLabel);
  }
  hapLabel.click();
}
const HAPTIC = { tap: [8, 1], hit: [18, 1], big: [[35, 50, 35, 50, 70], 3], bust: [[60, 60, 60], 2], win: [[40, 60, 40, 60, 140], 4] };
function haptic(kind) {
  if (!setting('haptics')) return;
  const h = HAPTIC[kind] || HAPTIC.tap;
  try {
    if (navigator.vibrate) { navigator.vibrate(h[0]); return; }
    for (let k = 0; k < h[1]; k++) setTimeout(iosTick, k * 120);
  } catch (e) { }
}
function hapticSupportText() {
  if (navigator.vibrate) return 'Dein Gerät unterstützt Vibration.';
  return /iPhone|iPad/.test(navigator.userAgent) ? 'Auf dem iPhone gibt es kurze Haptik-Ticks (ab iOS 18) – kräftige Vibrationsmuster erlaubt Apple Web-Apps nicht.' : 'Dieser Browser unterstützt keine Vibration.';
}

/* ---------------- Caller: Sprache, Stimme, eigene Ansagen ---------------- */
const DE_CALL = [
  [/^One hundred and eighty!$/, 'Hundertachtzig!'],
  [/^No score$/, 'Kein Score'],
  [/^Game shot, and the match!$/, 'Match gewonnen!'],
  [/^Game shot, and the set!$/, 'Satz gewonnen!'],
  [/^Game shot, and the leg!$/, 'Leg gewonnen!'],
  [/^Game shot!$/, 'Gecheckt!'],
  [/^Game over$/, 'Spiel vorbei'],
  [/^Halved$/, 'Halbiert'],
  [/^(\d+) marks?$/, (m, n) => n === '1' ? 'Eine Markierung' : `${n} Markierungen`],
  [/^(.+), you require (\d+)$/, '$1, du brauchst $2'],
  [/^(.+) wins, (.+)!$/, (m, a, b) => `${a} gewinnt, ${b.replace(/ to /g, ' zu ')}!`],
  [/^(.+) wins!$/, '$1 gewinnt!'],
  [/^And the winner of the (.+) is (.+)!$/, 'Turniersieg bei $1: $2!'],
  [/^Ladies and gentlemen! (.+)$/, (m, r) => `Meine Damen und Herren! ${r.replace(/\. Versus\. /g, '. Gegen. ')}`],
];
function callerText(t) {
  if (callerLangCode() !== 'de') return t;
  for (const [re, rep] of DE_CALL) if (re.test(t)) return t.replace(re, rep);
  return t;
}
function callerLangCode() { return 'en'; } // nur ein Caller: Harry, Englisch
function callerVoices() {
  if (!('speechSynthesis' in window)) return [];
  const lang = callerLangCode();
  return speechSynthesis.getVoices().filter(v => v.lang && v.lang.toLowerCase().startsWith(lang));
}
// Stimme nach Einstellung wählen (ersetzt die Automatik, wenn gesetzt)
function chooseVoice() {
  const all = 'speechSynthesis' in window ? speechSynthesis.getVoices() : [];
  const name = setting('voiceName');
  if (name) { const v = all.find(x => x.name === name); if (v) return v; }
  if (callerLangCode() === 'de') return all.find(v => /^de/i.test(v.lang) && /male|markus|yannick|martin|stefan/i.test(v.name)) || all.find(v => /^de/i.test(v.lang)) || null;
  return null; // Standard-Automatik (britischer Caller)
}
const CALL_CLIPS = [
  ['gameon', 'Game on', 'Vor dem ersten Wurf', /^Game on!$/],
  ['180', 'Hundertachtzig', 'Bei einer 180', /^One hundred and eighty!$/],
  ['leg', 'Game shot (Leg/Satz)', 'Leg oder Satz gewonnen, Checkout im Training', /^Game shot(, and the (leg|set))?!$/],
  ['match', 'Game shot and the match', 'Match gewonnen', /^Game shot, and the match!$/],
  ['noscore', 'No score', 'Null Punkte oder überworfen', /^No score$/],
];
let clipAudio = null;
function callerClip(t) {
  if (!setting('ownCalls')) return false;
  const c = CALL_CLIPS.find(x => x[3].test(t));
  if (!c) return false;
  const url = AUDIO_URLS['call_' + c[0]];
  if (!url) return false;
  try { if (clipAudio) clipAudio.pause(); clipAudio = new Audio(url); clipAudio.play().catch(() => { }); } catch (e) { return false; }
  return true;
}
function preloadCalls() { CALL_CLIPS.forEach(c => loadWalkon('call_' + c[0])); }
function testCaller() {
  const was = APP.settings.caller; APP.settings.caller = true;
  speak('Game on!');
  setTimeout(() => speak('One hundred and eighty!'), 900);
  setTimeout(() => { speak('Game shot, and the leg!'); APP.settings.caller = was; }, 2600);
}
let recState = null;
async function recordCall(key) {
  if (recState) return stopRecord();
  if (!navigator.mediaDevices || !window.MediaRecorder) return toast('Aufnehmen wird von diesem Browser nicht unterstützt – du kannst aber eine Audiodatei wählen.');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mr = new MediaRecorder(stream), chunks = [];
    mr.ondataavailable = e => e.data.size && chunks.push(e.data);
    mr.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(chunks, { type: mr.mimeType || 'audio/mp4' });
      recState = null;
      if (blob.size > 500) { await saveWalkon('call_' + key, blob); APP.settings.ownCalls = true; saveApp(); toast('Ansage gespeichert'); }
      callerSetup();
    };
    recState = { key, mr, t: setTimeout(stopRecord, 4000) };
    mr.start();
    callerSetup();
  } catch (e) { recState = null; toast('Kein Zugriff aufs Mikrofon'); }
}
function stopRecord() { if (!recState) return; clearTimeout(recState.t); try { recState.mr.stop(); } catch (e) { recState = null; } }
async function pickCallFile(key, f) { if (!f) return; await saveWalkon('call_' + key, f); APP.settings.ownCalls = true; saveApp(); toast('Ansage gespeichert'); callerSetup(); }
async function delCall(key) { await saveWalkon('call_' + key, null); callerSetup(); }
function playCall(key) { const u = AUDIO_URLS['call_' + key]; if (u) { if (clipAudio) clipAudio.pause(); clipAudio = new Audio(u); clipAudio.play().catch(() => { }); } }
async function studioOffline(btn) {
  btn.disabled = true;
  const n = await studioDownload(undefined, (d, t) => { btn.textContent = `Speichere … ${d}/${t}`; });
  localStorage.setItem('dc_calls_off', '1');
  btn.textContent = `${n} Ansagen offline gespeichert`; toast('Caller ist offline verfügbar');
}
function callerSetup() {
  const ix = typeof studioIndex === 'function' ? studioIndex('en') : false;
  if (ix === null) setTimeout(() => { const h = $('#modal h2'); if (h && h.textContent === 'Caller' && !$('#modal').classList.contains('hidden')) callerSetup(); }, 500);
  modal(`<h2>Caller</h2>
    <div class="caller-card">${ic('mic', 22)}<div><b>Harry</b><small>Aufgenommene Ansagen · KI-Stimme von elevenlabs.io · Englisch wie im TV</small></div></div>
    <p class="hint">${ix && ix.keys ? `${ix.keys.length} Ansagen: alle Scores, Restpunkte, Game on, Game shot und mehr.` : ix === null ? 'Ansagen werden geladen …' : 'Die Ansagen konnten nicht geladen werden – prüfe die Internetverbindung.'}</p>
    <div class="sg-list">${sgSwitch('mic', 'c-red', 'Caller-Ansagen', 'Scores werden angesagt', APP.settings.caller, 'APP.settings.caller=this.checked;saveApp()')}</div>
    <button class="btn block" style="margin-top:12px" onclick="testCaller()">${ic('play', 16)} Probe hören</button>
    ${ix && ix.keys ? `<button class="btn block" style="margin-top:8px" id="stdl" onclick="studioOffline(this)">${ic('save', 16)} ${localStorage.getItem('dc_calls_off') ? 'Offline gespeichert – erneut speichern' : 'Für offline speichern'}</button>` : ''}
    ${typeof studioDiagHTML === 'function' ? studioDiagHTML() : ''}
    <button class="btn primary block" style="margin-top:14px" onclick="closeModal()">Fertig</button>`);
}

/* ---------------- Soundpakete ---------------- */
const SOUND_PACKS = { classic: 'Klassisch', pub: 'Kneipe', arcade: 'Arcade', soft: 'Dezent' };
let noiseBuf = null;
function noise(ctx) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function tone(ctx, type, f0, f1, t, dur, vol, at = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t + at); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + at + dur);
  g.gain.setValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(0.001, t + at + dur);
  o.connect(g); g.connect(ctx.destination); o.start(t + at); o.stop(t + at + dur + 0.05);
}
function burst(ctx, t, dur, vol, freq, at = 0, q = 1) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise(ctx); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + Math.min(0.02, dur / 3)); g.gain.exponentialRampToValueAtTime(0.001, t + at + dur);
  s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(t + at); s.stop(t + at + dur + 0.05);
}
// gibt true zurück, wenn das Paket den Sound übernommen hat
function sfxPack(kind) {
  const p = setting('soundPack') || 'classic';
  if (p === 'classic') return false;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const c = actx, t = c.currentTime;
    if (p === 'pub') {
      if (kind === 'dart') { burst(c, t, 0.09, 0.5, 900, 0, 0.8); tone(c, 'sine', 140, 60, t, 0.1, 0.25); }
      else if (kind === 'ko') { burst(c, t, 0.25, 0.22, 500, 0, 0.7); tone(c, 'triangle', 392, 98, t, 0.45, 0.12); }
      else if (kind === 'win') { burst(c, t, 1.4, 0.18, 1400, 0, 0.4); burst(c, t, 1.2, 0.12, 700, 0.15, 0.5); tone(c, 'triangle', 523, 0, t, 0.25, 0.05, 0.1); tone(c, 'triangle', 784, 0, t, 0.4, 0.05, 0.3); }
      else burst(c, t, 0.05, 0.2, 2500, 0, 2);
    } else if (p === 'arcade') {
      if (kind === 'dart') { tone(c, 'square', 880, 440, t, 0.06, 0.06); }
      else if (kind === 'ko') tone(c, 'square', 660, 110, t, 0.4, 0.05);
      else if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(c, 'square', f, 0, t, 0.12, 0.06, i * 0.09));
      else tone(c, 'square', 1200, 0, t, 0.04, 0.04);
    } else if (p === 'soft') {
      if (kind === 'dart') tone(c, 'sine', 330, 200, t, 0.07, 0.12);
      else if (kind === 'ko') tone(c, 'sine', 520, 130, t, 0.45, 0.1);
      else if (kind === 'win') { tone(c, 'sine', 523, 0, t, 0.5, 0.06); tone(c, 'sine', 784, 0, t, 0.6, 0.05, 0.15); }
      else tone(c, 'sine', 700, 0, t, 0.04, 0.03);
    }
    return true;
  } catch (e) { return false; }
}
function previewPack(k) {
  const was = APP.settings.soundPack, ws = APP.settings.sounds;
  APP.settings.soundPack = k; APP.settings.sounds = true;
  sfx('dart'); setTimeout(() => sfx('dart'), 220); setTimeout(() => sfx('win'), 600);
  setTimeout(() => { APP.settings.soundPack = was; APP.settings.sounds = ws; }, 700);
}

/* ---------------- Einstellungen im Profil ---------------- */
function prefsSectionHTML() { return `<div class="sec">Darstellung</div>` + prefsLookHTML() + `<div class="sec">Caller, Sound & Vibration</div>` + prefsSoundHTML(); }
function prefsLookHTML() {
  const st = APP.settings, th = st.theme || 'dark', fs = st.fontSize || 'normal';
  const thm = (k, t) => `<button class="thm ${th === k ? 'on' : ''}" onclick="setLook('theme','${k}')"><span class="thm-pv pv-${k}"><i></i><i></i><i></i></span><b>${t}</b></button>`;
  return `<div class="sgrp"><div class="sg-h">Farbschema</div><div class="thm-row">${thm('dark', 'Dunkel')}${thm('light', 'Hell')}${thm('auto', 'Wie das Handy')}</div></div>
    <div class="sgrp"><div class="sg-h">Schriftgröße</div><div class="fs-row">${Object.entries(FONT_SIZES).map(([k, [t, f]]) => `<button class="${fs === k ? 'on' : ''}" onclick="setLook('fontSize','${k}')"><b style="font-size:${Math.round(17 * f)}px">Aa</b><small>${t}</small></button>`).join('')}</div>
    <p class="sg-foot">Gilt für Menüs, Listen und Statistiken. Im Match gibt es zusätzlich die Großanzeige.</p></div>`;
}
function prefsSoundHTML() {
  const st = APP.settings, set = (k, x = '') => `APP.settings.${k}=this.checked;saveApp();${x}`;
  return sgGroup('Caller', [sgLink('mic', 'c-red', 'Harry', `Englisch wie im TV · Ansagen ${st.caller ? 'an' : 'aus'}`, 'callerSetup()')])
    + `<div class="sgrp"><div class="sg-h">Soundpaket <span>Antippen zum Anhören</span></div><div class="pack-row">${Object.entries(SOUND_PACKS).map(([k, t]) => `<button class="${(st.soundPack || 'classic') === k ? 'on' : ''}" onclick="APP.settings.soundPack='${k}';saveApp();previewPack('${k}');go('profile')"><i>${ic('play', 12)}</i><b>${t}</b></button>`).join('')}</div></div>`
    + sgGroup('Atmosphäre', [
      sgSwitch('phone', 'c-blue', 'Vibration bei Treffern', esc(hapticSupportText()), st.haptics, set('haptics', "if(this.checked)haptic('big')")),
      sgSwitch('tv', 'c-purple', 'TV-Kommentator', 'Einblendungen in Karriere-Matches: Finishes, Breaks, Matchdarts, andere Boards', st.commentary !== false, set('commentary')),
      sgSwitch('users', 'c-gold', 'Publikum', 'Jubel, Applaus und Raunen in Karriere-Matches – je größer die Bühne, desto lauter', st.crowd !== false, set('crowd', "if(this.checked&&typeof crowd==='function')crowd('roar',0.8)"))])
    + sgGroup('Hilfe', [sgLink('info', 'c-gray', 'Einführung ansehen', 'Die wichtigsten Funktionen in einer Minute', 'showTutorial()')]);
}

/* ---------------- Einführung ---------------- */
const TUTORIAL = [
  { ic: 'target', t: 'Willkommen', x: 'Du wirfst am echten Board – die App zählt, ruft die Scores aus und führt deine Statistik. Gegner sind Bots in jeder Stärke oder Freunde am selben Handy.' },
  { ic: 'play', t: 'Spielen', x: 'Im X01 tippst du nach jeder Aufnahme den Score ein – oder jeden Dart einzeln für Trefferbild und Doppelquote. Tippe aufs Mikrofon und sag den Score einfach an.' },
  { ic: 'train', t: 'Training & Tagesplan', x: `${Object.keys(TRAININGS).length} Trainingsspiele vom Around the Clock bis zum Doppel-Rundlauf – jedes mit Rekord und Verlauf. Jeden Tag gibt es drei Aufgaben – erfülle sie und baue deine Serie aus.` },
  { ic: 'trophy', t: 'Karriere', x: 'Von der Q-School bis zum WM-Titel: Jedes Match spielst du selbst. Dein echtes Training hebt deine Karriere-Form, Sponsoren, Fans und Medien begleiten dich.' },
  { ic: 'chart', t: 'Statistik', x: 'Trefferbild auf der Scheibe, Fortschritt Woche für Woche und eine Analyse, die dir sagt, woran du arbeiten solltest.' },
  { ic: 'user', t: 'Dein Stil', x: 'Unter Profil stellst du Hell oder Dunkel, die Schriftgröße, den Caller (auch mit eigenen Ansagen), Sounds und Vibration ein. Deine Daten werden automatisch gesichert.' },
];
let tutI = 0;
function showTutorial(i = 0) {
  tutI = i;
  const s = TUTORIAL[i], last = i === TUTORIAL.length - 1;
  modal(`<div class="tut">
    <div class="tut-ic">${ic(s.ic, 40)}</div>
    <span class="kicker">${i + 1} / ${TUTORIAL.length}</span><h2>${esc(s.t)}</h2><p>${esc(s.x)}</p>
    <div class="tut-dots">${TUTORIAL.map((_, k) => `<i class="${k === i ? 'on' : ''}" onclick="showTutorial(${k})"></i>`).join('')}</div>
    <div class="row">${i ? `<button class="btn" onclick="showTutorial(${i - 1})">Zurück</button>` : '<button class="btn" onclick="closeModal()">Überspringen</button>'}
      <button class="btn primary" onclick="${last ? "APP.settings.tutorialDone=true;saveApp();closeModal()" : `showTutorial(${i + 1})`}">${last ? "Los geht's" : 'Weiter'}</button></div></div>`);
}
