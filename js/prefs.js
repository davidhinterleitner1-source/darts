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
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = light ? '#f4f2ee' : '#0e0f11';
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
function callerLangCode() {
  const raw = setting('callerLang') === 'de' ? 'de' : 'en';
  // Studio-Caller gibt es nur auf Englisch: dann spricht der Caller komplett Englisch
  if (raw === 'de' && setting('callerPack') !== 'device' && typeof studioIndex === 'function' && studioIndex('de') === false && studioIndex('en')) return 'en';
  return raw;
}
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
  btn.textContent = `${n} Ansagen offline gespeichert`; toast('Studio-Caller ist offline verfügbar');
}
function callerSetup() {
  const st = APP.settings, vs = callerVoices();
  const voiceOpts = `<option value="">Automatisch${callerLangCode() === 'en' ? ' (britischer Caller)' : ''}</option>` + vs.map(v => `<option value="${esc(v.name)}" ${st.voiceName === v.name ? 'selected' : ''}>${esc(v.name)} · ${esc(v.lang)}</option>`).join('');
  const ix = typeof studioIndex === 'function' ? studioIndex() : false, pack = st.callerPack === 'device' ? 'device' : 'studio';
  const studioDeMissing = typeof studioIndex === 'function' && studioIndex('de') === false;
  if (ix === null) setTimeout(() => { const h = $('#modal h2'); if (h && h.textContent === 'Caller' && !$('#modal').classList.contains('hidden')) callerSetup(); }, 500);
  const studioInfo = ix === null ? 'Studio-Ansagen werden gesucht …'
    : ix && ix.keys ? `${ix.keys.length} aufgenommene Ansagen · KI-Stimme „${esc(ix.voice || 'Studio')}“. Namen sagt weiterhin die Gerätestimme.`
    : 'Für diese Sprache sind noch keine Studio-Ansagen da – es spricht die Gerätestimme.';
  modal(`<h2>Caller</h2>
    <label class="nomt">Ansagen</label><div class="chips">${[['studio', 'Studio-Caller'], ['device', 'Gerätestimme']].map(([k, t]) => `<button class="chip ${pack === k ? 'on' : ''}" onclick="APP.settings.callerPack='${k}';saveApp();callerSetup()">${t}</button>`).join('')}</div>
    ${pack === 'studio' ? `<p class="hint">${studioInfo}</p>${ix && ix.keys ? `<button class="btn block" id="stdl" onclick="studioOffline(this)">${ic('save', 16)} Für offline speichern</button>` : ''}` : ''}
    <label>Sprache der Ansagen</label><div class="chips">${[['en', 'Englisch (wie im TV)'], ['de', 'Deutsch']].map(([k, t]) => `<button class="chip ${callerLangCode() === k ? 'on' : ''}" onclick="APP.settings.callerLang='${k}';${k === 'de' && studioDeMissing ? "APP.settings.callerPack='device';" : ''}APP.settings.voiceName='';saveApp();voice=null;callerSetup()">${t}${k === 'de' && studioDeMissing && pack === 'studio' ? ' (nur Gerätestimme)' : ''}</button>`).join('')}</div>
    <label>${pack === 'studio' ? 'Gerätestimme (für Namen)' : 'Stimme'}</label><select onchange="APP.settings.voiceName=this.value;saveApp();voice=null">${voiceOpts}</select>
    ${vs.length ? '' : '<p class="hint">Keine passende Stimme gefunden – das Gerät nutzt seine Standardstimme.</p>'}
    <label>Tempo · <span id="vr">${(st.voiceRate || 1).toFixed(2).replace('.', ',')}</span></label><input type="range" min="0.7" max="1.3" step="0.05" value="${st.voiceRate || 1}" oninput="APP.settings.voiceRate=+this.value;$('#vr').textContent=(+this.value).toFixed(2).replace('.',',');saveApp()">
    <label>Tonhöhe · <span id="vp">${(st.voicePitch ?? 0.85).toFixed(2).replace('.', ',')}</span></label><input type="range" min="0.5" max="1.5" step="0.05" value="${st.voicePitch ?? 0.85}" oninput="APP.settings.voicePitch=+this.value;$('#vp').textContent=(+this.value).toFixed(2).replace('.',',');saveApp()">
    <button class="btn block" onclick="testCaller()">${ic('play', 16)} Probe hören</button>
    <div class="sec">Eigene Ansagen</div>
    <div class="switch nomt"><span>Eigene Aufnahmen verwenden<small>Statt der Computerstimme – zum Beispiel deine eigene Stimme oder die eines Freundes</small></span><input type="checkbox" ${st.ownCalls ? 'checked' : ''} onchange="APP.settings.ownCalls=this.checked;saveApp()"></div>
    <div class="list callclips">${CALL_CLIPS.map(([k, t, d]) => {
      const has = !!AUDIO_URLS['call_' + k], rec = recState && recState.key === k;
      return `<div class="li"><div class="nmc"><b>„${esc(t)}“</b><small>${esc(d)}${has ? ' · aufgenommen' : ''}</small></div>
        ${has ? `<button class="iconbtn sm" onclick="playCall('${k}')" title="Anhören">${ic('play', 14)}</button><button class="iconbtn sm" onclick="delCall('${k}')" title="Löschen">${ic('trash', 14)}</button>` : ''}
        <button class="btn sm ${rec ? 'primary' : ''}" onclick="recordCall('${k}')">${rec ? 'Stopp' : has ? 'Neu' : 'Aufnehmen'}</button>
        <button class="iconbtn sm" onclick="$('#cf_${k}').click()" title="Datei wählen">${ic('plus', 14)}</button><input id="cf_${k}" type="file" accept="audio/*" class="hidden" onchange="pickCallFile('${k}',this.files[0])"></div>`;
    }).join('')}</div>
    <p class="hint">Eine Aufnahme dauert höchstens 4 Sekunden. Alles bleibt auf deinem Gerät. Zahlen (Scores, Restpunkte) sagt weiterhin die gewählte Stimme an.</p>
    <button class="btn primary block" onclick="stopRecord();closeModal();go('profile')">Fertig</button>`);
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
      else if (kind === 'win') { burst(c, t, 1.4, 0.18, 1400, 0, 0.4); burst(c, t, 1.2, 0.12, 700, 0.15, 0.5); tone(c, 'triangle', 523, 0, t, 0.25, 0.05, 0.1); tone(c, 'triangle', 784, 0, t, 0.4, 0.05, 0.3); }
      else burst(c, t, 0.05, 0.2, 2500, 0, 2);
    } else if (p === 'arcade') {
      if (kind === 'dart') { tone(c, 'square', 880, 440, t, 0.06, 0.06); }
      else if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(c, 'square', f, 0, t, 0.12, 0.06, i * 0.09));
      else tone(c, 'square', 1200, 0, t, 0.04, 0.04);
    } else if (p === 'soft') {
      if (kind === 'dart') tone(c, 'sine', 330, 200, t, 0.07, 0.12);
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
function prefsSectionHTML() {
  const st = APP.settings;
  const chip = (k, cur, val, label) => `<button class="chip ${cur === val ? 'on' : ''}" onclick="setLook('${k}','${val}')">${label}</button>`;
  return `<div class="sec">Darstellung</div><div class="card">
      <label class="nomt">Farbschema</label><div class="chips">${chip('theme', st.theme || 'dark', 'dark', 'Dunkel')}${chip('theme', st.theme || 'dark', 'light', 'Hell')}${chip('theme', st.theme || 'dark', 'auto', 'Wie das Handy')}</div>
      <label>Schriftgröße</label><div class="chips">${Object.entries(FONT_SIZES).map(([k, [t]]) => chip('fontSize', st.fontSize || 'normal', k, t)).join('')}</div>
      <p class="hint">Die Schriftgröße gilt für Menüs, Listen und Statistiken. Im Match gibt es zusätzlich die Großanzeige.</p>
    </div>
    <div class="sec">Caller, Sound & Vibration</div><div class="card">
      <button class="rowbtn" onclick="callerSetup()">${ic('mic', 18)}<span>Caller einstellen</span><small>${callerLangCode() === 'de' ? 'Deutsch' : 'Englisch'}${st.ownCalls ? ' · eigene Ansagen' : ''}</small></button>
      <label>Soundpaket</label><div class="chips">${Object.entries(SOUND_PACKS).map(([k, t]) => `<button class="chip ${(st.soundPack || 'classic') === k ? 'on' : ''}" onclick="APP.settings.soundPack='${k}';saveApp();previewPack('${k}');go('profile')">${t}</button>`).join('')}</div>
      <div class="switch"><span>Vibration bei Treffern<small>${esc(hapticSupportText())}</small></span><input type="checkbox" ${st.haptics ? 'checked' : ''} onchange="APP.settings.haptics=this.checked;saveApp();if(this.checked)haptic('big')"></div>
      <div class="switch"><span>TV-Kommentator<small>Einblendungen in Karriere-Matches: Finishes, Breaks, Matchdarts, andere Boards</small></span><input type="checkbox" ${st.commentary !== false ? 'checked' : ''} onchange="APP.settings.commentary=this.checked;saveApp()"></div>
      <div class="switch"><span>Publikum<small>Jubel, Applaus und Raunen in Karriere-Matches – je größer die Bühne, desto lauter</small></span><input type="checkbox" ${st.crowd !== false ? 'checked' : ''} onchange="APP.settings.crowd=this.checked;saveApp();if(this.checked&&typeof crowd==='function')crowd('roar',0.8)"></div>
    </div>
    <button class="rowbtn" style="margin-top:10px" onclick="showTutorial()">${ic('play', 18)}<span>Einführung ansehen</span><small>Die wichtigsten Funktionen in einer Minute</small></button>`;
}

/* ---------------- Einführung ---------------- */
const TUTORIAL = [
  { ic: 'target', t: 'Willkommen', x: 'Du wirfst am echten Board – die App zählt, ruft die Scores aus und führt deine Statistik. Gegner sind Bots in jeder Stärke oder Freunde am selben Handy.' },
  { ic: 'play', t: 'Spielen', x: 'Im X01 tippst du nach jeder Aufnahme den Score ein – oder jeden Dart einzeln für Trefferbild und Doppelquote. Tippe aufs Mikrofon und sag den Score einfach an.' },
  { ic: 'train', t: 'Training & Tagesplan', x: 'Fünf Trainingsspiele vom Around the Clock bis zur Checkout-Leiter. Jeden Tag gibt es drei Aufgaben – erfülle sie und baue deine Serie aus.' },
  { ic: 'trophy', t: 'Karriere', x: 'Von der Q-School bis zum WM-Titel: Jedes Match spielst du selbst. Dein echtes Training hebt deine Karriere-Form, Pausen halten dich fit, Sponsoren und Medien begleiten dich.' },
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
