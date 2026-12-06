/* ============================================================
   Studio-Caller erzeugen (ElevenLabs)
   Macht aus allen Ansagen (js/calls.js) MP3-Dateien unter
   audio/calls/<sprache>/. Bereits vorhandene Dateien werden
   übersprungen – ein abgebrochener Lauf lässt sich fortsetzen.

   Den Schlüssel trägst du selbst ein, er wird nirgends gespeichert:
     $env:ELEVENLABS_API_KEY = "dein-schlüssel"
     node tools/make-calls.js en              (Englisch)
     node tools/make-calls.js de              (Deutsch)
     node tools/make-calls.js all             (beide)

   Optionen:
     --voice "Name"     Stimme aus deiner ElevenLabs-Bibliothek (Name oder ID)
     --voices           listet deine verfügbaren Stimmen und endet
     --test             erzeugt nur 6 Proben nach audio/calls/<sprache>/_probe/
     --dry              zählt nur Ansagen und Zeichen, ruft nichts ab
     --force            erzeugt alles neu (auch vorhandene Dateien)
     --model ID         Modell (Standard: eleven_v3; eleven_multilingual_v2 als Alternative)
     --only s180,match  nur diese Ansagen
     --takes 3          mehrere Versionen nach _probe/ (s180_1.mp3 …) zum Aussuchen
   Bitte keine Stimme verwenden, die einen echten Caller nachahmt.
   ============================================================ */
const fs = require('fs'), path = require('path');
const { CALL_SET } = require('../js/calls.js');

const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf('--' + n); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const langArg = (args.find(a => !a.startsWith('--') && ['en', 'de', 'all'].includes(a)) || 'en');
const LANGS = langArg === 'all' ? ['en', 'de'] : [langArg];
const KEY = process.env.ELEVENLABS_API_KEY;
const MODEL = opt('model') || 'eleven_v3';
const DEFAULT_VOICE = { en: 'Harry', de: 'Harry' };
const API = 'https://api.elevenlabs.io/v1';
const ROOT = path.join(__dirname, '..', 'audio', 'calls');
const FORMAT = 'mp3_44100_64';

const V3 = /^eleven_v3/.test(MODEL);
// Die 180 wird geschrien: lang gezogen, laut, voller Emotion.
// eleven_v3 versteht Regie-Tags wie [shouting]; ältere Modelle reagieren auf Großschrift und Dehnung.
const SHOUT = {
  s180: { en: ['[shouting] [excited] ONE HUNDRED AND EIGHTYYYYY!!!', 'ONE HUNDRED AND EIGHTYYYYY!!!'], de: ['[shouting] [excited] HUNDERTACHTZIIIIG!!!', 'HUNDERTACHTZIIIIG!!!'] },
};
function textFor(key, lang) {
  const sh = SHOUT[key] && SHOUT[key][lang];
  if (sh) return V3 ? sh[0] : sh[1];
  return CALL_SET[key][lang === 'de' ? 1 : 0];
}
// Ansagen mit mehr Schwung: kurze Zahlen ruhig, große Scores und Checkouts laut, die 180 völlig entfesselt
function settingsFor(key) {
  const shout = !!SHOUT[key];
  const big = shout || key === 'match' || key === 'leg' || key === 'set' || key === 'gameon' || /^s1\d\d$/.test(key);
  if (V3) return { stability: shout ? 0 : 0.5, similarity_boost: 0.8, use_speaker_boost: true }; // v3 kennt nur 0 / 0,5 / 1
  return { stability: shout ? 0.15 : big ? 0.3 : 0.5, similarity_boost: 0.8, style: shout ? 0.95 : big ? 0.45 : 0.2, use_speaker_boost: true };
}

async function api(p, init = {}) {
  for (let a = 0; a < 5; a++) {
    const r = await fetch(API + p, { ...init, headers: { 'xi-api-key': KEY, ...(init.headers || {}) } });
    if (r.status === 429 || r.status >= 500) { await new Promise(ok => setTimeout(ok, 2000 * (a + 1))); continue; }
    if (!r.ok) { const t = await r.text(); throw new Error(`ElevenLabs ${r.status}: ${t.slice(0, 300)}`); }
    return r;
  }
  throw new Error('ElevenLabs antwortet nicht (zu viele Versuche)');
}
async function voices() { return (await (await api('/voices')).json()).voices || []; }
async function findVoice(want) {
  const vs = await voices();
  const v = vs.find(x => x.voice_id === want) || vs.find(x => x.name.toLowerCase() === String(want).toLowerCase())
    || vs.find(x => x.name.toLowerCase().startsWith(String(want).toLowerCase()));
  if (!v) throw new Error(`Stimme "${want}" nicht gefunden. Verfügbar: ${vs.map(x => x.name).join(', ')}`);
  return v;
}
async function tts(voiceId, text, key) {
  const r = await api(`/text-to-speech/${voiceId}?output_format=${FORMAT}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: MODEL, voice_settings: settingsFor(key) }),
  });
  return Buffer.from(await r.arrayBuffer());
}

(async () => {
  const keys = Object.keys(CALL_SET);
  if (opt('dry')) {
    for (const L of LANGS) { const i = L === 'de' ? 1 : 0; console.log(`${L}: ${keys.length} Ansagen, ${keys.reduce((s, k) => s + textFor(k, L).length, 0)} Zeichen`); }
    return;
  }
  if (!KEY) { console.error('Kein Schlüssel. In PowerShell zuerst:  $env:ELEVENLABS_API_KEY = "dein-schlüssel"'); process.exit(1); }
  if (opt('voices')) { for (const v of await voices()) console.log(`${v.name.padEnd(28)} ${v.voice_id}  ${(v.labels && Object.values(v.labels).join(', ')) || ''}`); return; }

  for (const L of LANGS) {
    const i = L === 'de' ? 1 : 0;
    const v = await findVoice(opt('voice') || DEFAULT_VOICE[L]);
    const takes = Math.max(1, +opt('takes') || 1), only = typeof opt('only') === 'string' ? opt('only').split(',') : null;
    const test = !!opt('test') || takes > 1;
    const dir = test ? path.join(ROOT, L, '_probe') : path.join(ROOT, L);
    fs.mkdirSync(dir, { recursive: true });
    const base = only || (test ? ['gameon', 's60', 's140', 's180', 'r32', 'match'] : keys);
    // mehrere Versionen: s180_1.mp3, s180_2.mp3 … zum Aussuchen
    const list = takes > 1 ? base.flatMap(k => Array.from({ length: takes }, (_, t) => k + '_' + (t + 1))) : base;
    const todo = list.filter(k => opt('force') || test || !fs.existsSync(path.join(dir, k + '.mp3')));
    const chars = todo.reduce((s, k) => s + textFor(k.replace(/_\d+$/, ''), L).length, 0);
    console.log(`\n${L === 'de' ? 'Deutsch' : 'Englisch'} · Stimme ${v.name} · ${todo.length} von ${list.length} Ansagen · ca. ${chars} Zeichen`);
    let n = 0;
    const q = todo.slice();
    const worker = async () => {
      while (q.length) {
        const k = q.shift();
        const kk = k.replace(/_\d+$/, '');
        const buf = await tts(v.voice_id, textFor(kk, L), kk);
        // Proben tragen den Stimmennamen, damit sich Vergleiche nicht überschreiben
        fs.writeFileSync(path.join(dir, (test ? v.name.split(/[\s-]/)[0].toLowerCase() + '_' : '') + k + '.mp3'), buf);
        n++; process.stdout.write(`\r  ${n}/${todo.length}  ${k.padEnd(10)}`);
      }
    };
    await Promise.all([worker(), worker()]);
    if (!test) {
      const have = keys.filter(k => fs.existsSync(path.join(dir, k + '.mp3')));
      fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ voice: v.name, model: MODEL, made: new Date().toISOString().slice(0, 10), keys: have }));
      console.log(`\n  fertig: ${have.length} Dateien in audio/calls/${L}/`);
    } else console.log(`\n  Proben liegen in audio/calls/${L}/_probe/ – zum Anhören einfach doppelklicken.`);
  }
})().catch(e => { console.error('\nFehler: ' + e.message); process.exit(1); });
