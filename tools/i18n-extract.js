/* Holt alle angezeigten Texte aus dem Code (js/*.js + index.html) für die Übersetzung.
   Aufruf: node tools/i18n-extract.js            → tools/i18n/strings.json (alle Textstellen)
           node tools/i18n-extract.js missing    → listet Textstellen ohne Eintrag in js/i18n-en.js
   Schlüssel = Text mit Platzhaltern {0}, {1} … an den Stellen von ${…} bzw. {wort}. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SKIP = new Set(['i18n.js', 'i18n-en.js', 'logos.js', 'faces.js']);
const PH = '\u0001';

// ---------- kleiner JS-Lexer: Strings, Template-Literale (verschachtelt), Kommentare, Regex ----------
function lex(src, out) {
  let i = 0, prev = '';
  const n = src.length;
  const regexOk = () => !prev || /[(,=:[!&|?{};+\-*%<>~^]$/.test(prev) || /\b(return|typeof|case|in|of|delete|void|throw|new|else|do)$/.test(prev);
  function readStr(q) { let s = ''; i++; while (i < n && src[i] !== q) { if (src[i] === '\\') { s += unesc(src[i + 1]); i += 2; } else if (src[i] === '\n') break; else s += src[i++]; } i++; return s; }
  function unesc(c) { return c === 'n' ? '\n' : c === 't' ? '\t' : c === 'u' ? '' : c; }
  function readTpl() {   // gibt Skelett zurück (Ausdrücke = PH) und liest Ausdrücke rekursiv
    let s = ''; i++;
    while (i < n && src[i] !== '`') {
      if (src[i] === '\\') { s += unesc(src[i + 1]); i += 2; }
      else if (src[i] === '$' && src[i + 1] === '{') { i += 2; readCode(true); s += PH; }
      else s += src[i++];
    }
    i++; return s;
  }
  function readCode(inExpr) {
    let depth = 0;
    while (i < n) {
      const c = src[i], d = src[i + 1];
      if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && d === '*') { i = src.indexOf('*/', i + 2); i = i < 0 ? n : i + 2; continue; }
      if (c === '\'' || c === '"') { out.push({ s: readStr(c), q: 1 }); prev = 'x'; continue; }
      if (c === '`') { out.push({ s: readTpl(), q: 2 }); prev = 'x'; continue; }
      if (c === '/' && regexOk()) { i++; let cls = false; while (i < n) { const x = src[i]; if (x === '\\') { i += 2; continue; } if (x === '[') cls = true; else if (x === ']') cls = false; else if (x === '/' && !cls) break; else if (x === '\n') break; i++; } i++; while (/[a-z]/i.test(src[i] || '')) i++; prev = 'x'; continue; }
      if (c === '{') depth++;
      if (c === '}') { if (inExpr && depth === 0) { i++; return; } depth--; }
      if (!/\s/.test(c)) { const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i, i + 40)); if (m) { prev = m[0]; i += m[0].length; continue; } prev = c; }
      i++;
    }
  }
  readCode(false);
}
const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&shy;': '', '&rarr;': '→', '&times;': '×', '&middot;': '·', '&ndash;': '–', '&hellip;': '…' };
const decode = s => s.replace(/&[#\w]+;/g, e => ENT[e] ?? e);
// Text aus einem Skelett: Attribute (title/placeholder/aria-label/alt) + Textstücke zwischen Tags
function pieces(sk, isTpl) {
  const res = [];
  sk = sk.replace(/\{[a-zäöü]+\}/gi, m => /^\{\d+\}$/.test(m) ? m : PH);   // {event}-Platzhalter aus Textbausteinen
  for (const m of sk.matchAll(/\b(?:title|placeholder|aria-label|alt|data-tip)="([^"]*)"/g)) res.push(m[1]);
  const looksHtml = /<\/?[a-z][^>]*>/i.test(sk) || /^\s*</.test(sk);
  const parts = looksHtml ? sk.split(/<(?:[^>"']|"[^"]*"|'[^']*')*>/) : [sk];
  for (const p of parts) res.push(p);
  return res;
}
function norm(t) {
  t = decode(t).replace(/\s+/g, ' ').trim();
  t = t.replace(new RegExp(`${PH}(?:${PH})+`, 'g'), PH);   // direkt aneinander → ein Platzhalter
  return t;
}
function keep(t, q) {
  const lit = t.split(PH).join(' ');
  if (!/[A-Za-zÄÖÜäöüß]{2,}/.test(lit)) return false;
  if (/="|^[Mm]\s?-?\d|^rgba?\(|url\(#|^[\w.$]+\(.*\)\s*;?$|\('|;\s*(saveApp|go|render)|^[#.\[][\w-]|^\w+\.\w+(\.\w+)*\s*=/.test(t)) return false;   // Attribute, SVG-Pfade, Farben, Aufrufe
  if (/=>|\bfunction\b|\breturn\b|;\s*$|^\s*[.#][\w-]+\s*\{|\bvar\(--|^[\w-]+:[\w-]|\$\(|\.js\b|\.png\b|\.mp3\b|^https?:/.test(t)) return false;
  if (!/\s/.test(lit.trim())) {   // einzelnes Wort: Bezeichner/Klassen/Schlüssel ausfiltern
    const w = lit.trim();
    if (/^[a-z0-9_.\-]+$/.test(w) && !/[äöüß]/.test(w)) return false;    // klein geschrieben → meist Code
    if (/[_#\/\\@]|^[A-Z0-9_]+$|[a-z][A-Z]/.test(w)) return false;          // KONSTANTE, camelCase, Pfade
  }
  if (/^[a-z-]+(\s[a-z-]+)*$/.test(lit.trim()) && !/[äöüß]/.test(lit) && q !== 2) {   // "btn ghost block" – CSS-Klassen
    const words = lit.trim().split(' '); if (words.every(w => w.length < 14 && !/^(und|oder|mit|der|die|das|ein|eine|im|am|zum|zur|vom|bei|auf|für|noch|nicht|kein|du|dein|ist|sind|wird)$/.test(w))) return false;
  }
  return true;
}
function toKey(t) { let k = 0; return t.replace(new RegExp(PH, 'g'), () => `{${k++}}`); }

function extract() {
  const files = fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js') && !SKIP.has(f)).map(f => 'js/' + f);
  const map = new Map();
  const add = (t, f, q) => { t = norm(t); if (!t || !keep(t, q)) return; const k = toKey(t); const e = map.get(k) || { k, n: 0, f: new Set() }; e.n++; e.f.add(f); map.set(k, e); };
  for (const f of files) {
    const out = []; lex(fs.readFileSync(path.join(ROOT, f), 'utf8'), out);
    for (const x of out) for (const p of pieces(x.s, x.q === 2)) add(p, f, x.q);
  }
  // index.html: Text außerhalb von <script>/<style> + Inline-Skripte
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const noScr = html.replace(/<script[\s\S]*?<\/script>/g, m => { const out = []; lex(m.replace(/^<script[^>]*>|<\/script>$/g, ''), out); out.forEach(x => pieces(x.s, x.q === 2).forEach(p => add(p, 'index.html', x.q))); return ''; }).replace(/<style[\s\S]*?<\/style>/g, '');
  for (const p of pieces(noScr, true)) add(p, 'index.html', 2);
  return [...map.values()].map(e => ({ k: e.k, n: e.n, f: [...e.f].join(',') }));
}

if (require.main === module) {
  const list = extract();
  if (process.argv[2] === 'missing') {
    const ctx = {}; require('vm').runInNewContext(fs.readFileSync(path.join(ROOT, 'js', 'i18n-en.js'), 'utf8') + ';this.D=I18N_EN;', ctx);
    const D = ctx.D || {};
    const miss = list.filter(e => !(e.k in D));
    const file = process.argv[3];
    const sel = file ? miss.filter(e => e.f.split(',').includes(file)) : miss;
    console.log(JSON.stringify(sel.map(e => e.k), null, 0).replace(/","/g, '",\n"'));
    console.error(`${sel.length} offen (${miss.length} gesamt, ${list.length} Textstellen)`);
  } else {
    fs.mkdirSync(path.join(__dirname, 'i18n'), { recursive: true });
    fs.writeFileSync(path.join(__dirname, 'i18n', 'strings.json'), JSON.stringify(list, null, 0).replace(/\},\{/g, '},\n{'));
    const by = {}; list.forEach(e => e.f.split(',').forEach(f => by[f] = (by[f] || 0) + 1));
    console.log(list.length + ' Textstellen', Object.entries(by).sort((a, b) => b[1] - a[1]).map(([f, c]) => f.replace('js/', '') + ':' + c).join(' '));
  }
}
module.exports = { extract };
