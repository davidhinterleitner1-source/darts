/* ============================================================
   Englisch-Lückensuche (ohne Browser)
   Spielt wie test-career.js Saisons durch – mit Sprache Englisch –
   sammelt alle erzeugten Texte (HTML-Bausteine, Nachrichten, Post,
   Feed, Interviews) und listet, was nach der Übersetzung noch
   deutsch aussieht.

   Aufruf:  node tools/i18n-gaps.js [Saisons] [Average]
   ============================================================ */
const fs = require('fs'), vm = require('vm'), path = require('path');
const SEASONS = +(process.argv[2] || 2), AVG = +(process.argv[3] || 70);
const ROOT = path.join(__dirname, '..');
const T = fs.readFileSync(path.join(__dirname, 'test-career.js'), 'utf8');
const FILES = eval(T.match(/const FILES = (\[[^\]]*\])/)[1]);
const STUBS = T.match(/const STUBS = `([\s\S]*?)`;/)[1];
let SEASON_CODE = T.match(/const playSeason = `([\s\S]*?)`;\nfor/)[1];
SEASON_CODE = SEASON_CODE.replace(/\$\{AVG\}/g, AVG);

const store = { dc_lang: 'en' };
const localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
  key: i => Object.keys(store)[i] ?? null, get length() { return Object.keys(store).length; } };
const MEDIA = { put: async () => { }, get: async () => null, del: async () => { }, keys: async () => [] };
const ctx = { localStorage, console, Math, Date, JSON, Set, Map, Object, Array, Number, String, Error, Promise, Blob, TextDecoder, MEDIA,
  URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} }, setTimeout: f => { try { f(); } catch (e) { } return 0; } };
vm.createContext(ctx);
const src = FILES.map(f => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8')).join('\n');
vm.runInContext(src + STUBS + '\nthis.__get = () => ({ S });', ctx);
const out = [];
ctx.toast = m => out.push(String(m));
const run = code => vm.runInContext(code, ctx);

// HTML-erzeugende Funktionen mitschneiden
const names = Object.keys(ctx).filter(k => typeof ctx[k] === 'function' && /HTML$|^hub[A-Z]|^render|^open|^show|Page$|^career(Records)?$/.test(k));
for (const n of names) {
  const f = ctx[n];
  ctx[n] = function (...a) { const r = f.apply(this, a); if (typeof r === 'string') out.push(r); return r; };
}
const modal0 = ctx.modal; ctx.modal = h => { out.push(String(h)); return modal0(h); };

run(`newCareer({ name: 'Test Spieler', nick: '', country: 'GER', home: 'Berlin', walkon: '', estAvg: ${AVG}, diff: 'standard', startCard: true, birth: '2000-05-17', arm: 'R', age: 26, mode: 'card' }, 1);`);
ctx.__errs = [];
for (let s = 0; s < SEASONS; s++) { try { run(SEASON_CODE); } catch (e) { console.log('Saison ' + (s + 1) + ': ' + e.message); break; } }
// Seiten einmal komplett erzeugen
try { run(`for (const t of ['home','cal','rank','stats','more','pro','brand','gear','life','tl','mail']) { TAB = t; try { ({home:hubHome,cal:hubCalendar,rank:hubRankings,stats:hubStats,more:hubMore,pro:hubPro,brand:hubBrand,gear:hubGear,life:hubLife,tl:hubTimeline,mail:hubInbox})[t](); } catch (e) {} }
  for (const k of Object.keys(PRO_PAGES)) try { PRO_PAGES[k](); } catch (e) {}`); } catch (e) { console.log(e.message); }
// Texte im Spielstand (Nachrichten, Post, Feed …)
const S = ctx.__get().S;
(function walk(o, d) { if (d > 6 || !o) return; if (typeof o === 'string') { if (o.length > 3) out.push(o); return; } if (typeof o !== 'object') return; for (const k in o) { if (k === 'players' || k === 'hist') continue; walk(o[k], d + 1); } })(S, 0);

// Textstücke herauslösen, übersetzen, Deutsches melden
const ent = s => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const DE = /[äöüßÄÖÜ]|\b(und|der|die|das|ein|eine|nicht|mit|für|ist|du|dein|deine|noch|oder|auf|bei|wird|kein|keine|Spieler|Sieg|Siege|Punkte|Woche|Runde|Gegner|Saison|Titel|Platz|gewinnt|verliert|gegen|aus|im|zum|zur|vom|den|dem|des|sich|sind|hat|wurde|nach|vor|über|unter|seit|bis|noch|schon|jetzt|heute|morgen|immer|wieder|auch|nur|sehr|mehr|weniger|alle|jede|jeder|jedes)\b/;
const tr = s => run('tr(' + JSON.stringify(s) + ')');
const gaps = new Map();
for (const h of out) {
  const parts = [];
  if (/<[a-z!/]/i.test(h)) {
    h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/\s(?:title|placeholder|aria-label|alt|data-tip)="([^"]*)"/g, (_, v) => { parts.push(v); return ''; })
      .split(/<[^>]*>/).forEach(p => parts.push(p));
  } else parts.push(h);
  for (let p of parts) {
    p = ent(p).replace(/\s+/g, ' ').trim();
    if (!p || p.length < 2 || !/[A-Za-zÄÖÜäöü]{2}/.test(p)) continue;
    if (/^(data:|https?:|[#.]?[a-z-]+\(|[\w-]+:\s)/.test(p)) continue;
    const t = tr(p);
    if (DE.test(t)) gaps.set(p, [(gaps.has(p) ? gaps.get(p)[0] : 0) + 1, t]);
  }
}
const list = [...gaps.entries()].sort((a, b) => b[1][0] - a[1][0]);
const file = process.argv[4] || path.join(__dirname, 'i18n', 'gaps.txt');
fs.writeFileSync(file, list.map(([k, [n, t]]) => n + '\t' + k + (t !== k ? '\n\t⇒ ' + t : '')).join('\n') + '\n');
console.log(list.length + ' Lücken → ' + path.relative(ROOT, file));
