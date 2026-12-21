/* =========================================================
   DARTS – Sprache (Deutsch / English)
   Die App ist auf Deutsch geschrieben. Für Englisch wird angezeigter Text zur Laufzeit übersetzt:
   Textknoten, title/placeholder/aria-label, Rückfragen (confirm/alert/prompt) und auf Canvas gezeichnete Schrift.
   Wörterbuch: js/i18n-en.js (I18N_EN, erzeugt aus tools/i18n). Schlüssel mit {0}, {1} … sind Muster.
   Auswahl: localStorage dc_lang; ohne Auswahl entscheidet die Gerätesprache.
   ========================================================= */
const LANG = (() => {
  try { const l = localStorage.getItem('dc_lang'); if (l === 'de' || l === 'en') return l; } catch (e) { }
  if (typeof navigator === 'undefined') return 'de';
  return /^de\b/i.test((navigator.languages && navigator.languages[0]) || navigator.language || 'de') ? 'de' : 'en';
})();
if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = LANG;
// Englisch: Zahlen und Daten im englischen Format (6,050 € · 21/12/2026)
if (LANG === 'en') for (const [o, f] of [[Number.prototype, 'toLocaleString'], [Date.prototype, 'toLocaleDateString'], [Date.prototype, 'toLocaleString'], [Date.prototype, 'toLocaleTimeString']]) {
  const orig = o[f];
  o[f] = function (loc, opt) { return orig.call(this, typeof loc === 'string' && /^de/i.test(loc) ? 'en-GB' : loc, opt); };
}
function setLang(l) { try { localStorage.setItem('dc_lang', l); } catch (e) { } location.reload(); }

const I18N = { exact: new Map(), pre: new Map(), suf: new Map(), any: [], words: new Map(), cache: new Map(), ready: false };
function i18nInit() {
  if (I18N.ready || typeof I18N_EN === 'undefined') return;
  I18N.ready = true;
  for (const [k, v] of Object.entries(I18N_EN)) {
    if (v !== 1 && v !== k) i18nAdd(k, v, 0);
    else if (!/\{\w+\}/.test(k)) I18N.exact.set(k, k);   // bleibt bewusst gleich (z. B. „Training“) – kein Muster darüber
  }
  for (const L of [...I18N.pre.values(), ...I18N.suf.values(), I18N.any]) L.sort((a, b) => b.lit - a.lit);
}
function i18nAdd(k, v, d) {
  if (!/\{\w+\}/.test(k)) { if (!d || !I18N.exact.has(k)) { I18N.exact.set(k, v); if (!/\s/.test(k)) I18N.words.set(k, v); } return; }
  // „{0} Spieler hinzufügen“: oft ist {0} ein Symbol (eigenes Element) → auch den Text ohne Rand-Platzhalter kennen
  const lead = /^\{(\w+)\}\s*/.exec(k), trail = /\s*\{(\w+)\}$/.exec(k);
  if (!d && lead && v.startsWith('{' + lead[1] + '}') && !new RegExp('\\{' + lead[1] + '\\b').test(v.slice(3))) i18nAdd(k.slice(lead[0].length), v.slice(lead[1].length + 2).trim(), 1);
  if (!d && trail && v.endsWith('{' + trail[1] + '}') && !new RegExp('\\{' + trail[1] + '\\b').test(v.slice(0, -3))) i18nAdd(k.slice(0, k.length - trail[0].length), v.slice(0, v.length - trail[1].length - 2).trim(), 1);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = k.split(/\{(\w+)\}/), idx = [];
  let re = '^';
  parts.forEach((p, j) => { if (j % 2) { re += '(.*?)'; idx.push(p); } else re += esc(p); });
  const P = { re: new RegExp(re + '$'), v, idx, lit: parts.filter((_, j) => !(j % 2)).join('').length, alt: [...v.matchAll(/\{(\w+):/g)].map(x => idx.indexOf(x[1])) };
  if (P.lit < 2) return;
  const head = parts[0], tail = parts[parts.length - 1];
  if (head.length >= 2) { const b = head.slice(0, 2); (I18N.pre.get(b) || I18N.pre.set(b, []).get(b)).push(P); }
  else if (tail.length >= 2) { const b = tail.slice(-2); (I18N.suf.get(b) || I18N.suf.set(b, []).get(b)).push(P); }
  else I18N.any.push(P);
}
// deutsche Satzteile in einem Platzhalter (Namen mit Umlaut zählen nicht)
const I18N_DEW = /\b(und|die|das|dem|ein|eine|einen|einem|nicht|mit|für|ist|du|dich|dir|dein|deine|deinen|noch|oder|auf|bei|wird|kein|keine|zu|zum|zur|im|von|vom|sich|hat|sind|war|wurde|gewinnt|verliert|schlägt|gegen|nach|vor|über|unter|seit|bis|schon|jetzt|heute|immer|wieder|auch|nur|sehr|mehr|alle|jede|jeder|jedes|Spieler|Spiele|Siege?|Punkte|Woche|Wochen|Saison|Saisons|Runde|Gegner|Turnier|Turniere|Titel|Platz)\b/;
const I18N_DE = /[äöüßÄÖÜ]|\b(und|der|die|das|ein|eine|nicht|mit|für|ist|du|dein|deine|noch|oder|auf|bei|wird|kein|keine|Spiel|Spieler|Sieg|Siege|Punkte|Woche|Runde|Gegner)\b/;
// Zerlegung zusammengesetzter Texte – von grob nach fein
const I18N_SEPS = [/(\n+)/, /(\s+[·|]\s+|^·\s+|\s+·$)/, /((?<=[.!?…])\s+(?=[A-ZÄÖÜ„"(0-9]))/, /(\s+[–—]\s+)/, /(:\s+)/, /(,\s+)/, /(\s*\(|\)\s*)/, /(\s+\/\s+)/];
function trCore(c, depth = 0) {
  const hit = I18N.exact.get(c); if (hit != null) return hit;
  // in Großbuchstaben erzeugte Texte („ENTSCHEIDUNGSLEG“)
  if (c.length > 2 && c === c.toUpperCase() && /[A-ZÄÖÜ]{3}/.test(c)) {
    if (!I18N.upper) { I18N.upper = new Map(); for (const [k, v] of I18N.exact) if (k !== k.toUpperCase()) I18N.upper.set(k.toUpperCase(), v.toUpperCase()); }
    const u = I18N.upper.get(c); if (u != null) return u;
  }
  if (depth > 7) return null;
  const cands = [...(I18N.pre.get(c.slice(0, 2)) || []), ...(I18N.suf.get(c.slice(-2)) || []), ...I18N.any];
  for (const P of cands) {
    const m = P.re.exec(c); if (!m) continue;
    // {1:s}-Platzhalter sind nur kurze Endungen (Mehrzahl-e, -s, -en)
    if (P.alt.some(i => i >= 0 && !/^[a-zäöüß]{0,3}$/.test(m[i + 1]))) continue;
    // jeden Platzhalter übersetzen; bleibt darin Deutsches übrig, passt das Muster nicht
    const tg = []; let bad = false;
    for (let j = 1; j < m.length && !bad; j++) {
      const g = m[j], gt = g.trim();
      if (!gt) { tg.push(g); continue; }
      const t = trCore(gt, depth + 1);
      if (I18N_DEW.test(t == null ? gt : t)) bad = true;
      tg.push(t == null ? g : g.replace(gt, t));
    }
    if (bad) continue;
    // {1:s} = Endung: „s“, wenn im Deutschen etwas angehängt war (Mehrzahl), sonst nichts; {1:} = weglassen
    return P.v.replace(/\{(\w+)(?::([^}]*))?\}/g, (_, n, alt) => { const i = P.idx.indexOf(n); if (i < 0) return ''; const g = m[i + 1]; if (alt != null) return g.trim() ? alt : ''; return tg[i]; });
  }
  // Symbol/Flagge vorne: „🇩🇪 Deutschland“ → „🇩🇪 “ + „Deutschland“
  const sy = /^([^\p{L}\p{N}„"(]+\s)([\s\S]*\p{L}[\s\S]*)$/u.exec(c);
  if (sy) { const t = trCore(sy[2], depth + 1); if (t != null) return sy[1] + t; }
  // Satzzeichen am Ende: „Netzwerker.“ → „Netzwerker“ + „.“
  const pe = /^([\s\S]*?[^.!?:…\s])([.!?:…]+)$/.exec(c);
  if (pe) { const h = trCore(pe[1], depth + 1); if (h != null && !/[.!?:…]$/.test(h) && !I18N_DEW.test(h)) return h + pe[2]; }
  // zusammengesetzte Zeilen in Teile zerlegen (Zeilen, ·, Sätze, –, :, Komma, Klammern, /)
  let part = null;
  for (const sep of I18N_SEPS) {
    const segs = c.split(sep); if (segs.length < 2) continue;
    let ch = false, left = false;
    const out = segs.map((s, j) => { if (j % 2 || !s.trim()) return s; const t = trCore(s, depth + 1); if (t != null) ch = true; const r = t == null ? s : t; if (I18N_DEW.test(r)) left = true; return r; });
    if (ch && !left) return out.join('');
    if (ch && part == null) part = out.join('');
  }
  if (part != null) return part;
  if (depth) return null;
  if (!I18N_DE.test(c) && !I18N_DEW.test(c)) return null;
  let ch = false;
  const out = c.replace(/[A-Za-zÄÖÜäöüß][\wÄÖÜäöüß-]*/g, w => { const t = I18N.words.get(w); if (t != null) { ch = true; return t; } return w; });
  return ch ? out : null;
}
// Mehrzeiliger Text (Briefe): als Ganzes übersetzen, danach die Absätze wieder setzen
function trLines(core) {
  const flat = core.replace(/\s+/g, ' ');
  const x = trCore(flat);
  if (x == null) return trCore(core);
  const parts = core.split(/(\n+)/), paras = parts.filter((_, j) => !(j % 2)).map(p => p.replace(/\s+/g, ' ').trim());
  const sents = s => s.split(/(?<=[.!?…])\s+/).filter(Boolean);
  let rest = x.trim(); const outP = [];
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i]; if (!p) { outP.push(''); continue; }
    if (i === paras.length - 1) { outP.push(rest); rest = ''; break; }
    // Anrede „Hallo Max,“
    if (/^\S+(\s\S+){0,2},$/.test(p)) { const k = rest.indexOf(','); if (k < 0) return x; outP.push(rest.slice(0, k + 1)); rest = rest.slice(k + 1).trim(); continue; }
    const n = sents(p).length, es = sents(rest);
    if (es.length <= n) return x;
    outP.push(es.slice(0, n).join(' ')); rest = es.slice(n).join(' ');
  }
  if (rest) return x;
  let k = 0; return parts.map((s, j) => j % 2 ? s : outP[k++] || '').join('');
}
// Text übersetzen (Leerraum am Rand bleibt erhalten)
function tr(t) {
  if (LANG !== 'en' || !t || typeof t !== 'string') return t;
  if (!I18N.ready) i18nInit();
  const c0 = I18N.cache.get(t); if (c0 !== undefined) return c0;
  // Dezimalkomma → Punkt („+0,0“ → „+0.0“, „12,5 %“ → „12.5 %“)
  const t1 = /\d,\d/.test(t) ? t.replace(/(^|[^\d,.])(\d+),(\d{1,2})(?![\d,])/g, '$1$2.$3') : t;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t1);
  let r = t1;
  if (m[2] && /[A-Za-zÄÖÜäöüß]{2}/.test(m[2])) {
    const x = /\n/.test(m[2]) ? trLines(m[2].replace(/\u00AD/g, '').replace(/[ \t]+/g, ' ')) : trCore(m[2].replace(/\u00AD/g, '').replace(/\s+/g, ' '));
    if (x != null) r = m[1] + x + m[3];
  }
  if (I18N.cache.size > 20000) I18N.cache.clear();
  I18N.cache.set(t, r);
  return r;
}

/* ---------------- DOM übersetzen ---------------- */
const I18N_ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'data-tip'];
const I18N_SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);
function i18nSkip(el) { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { if (I18N_SKIP.has(e.tagName) || e.isContentEditable || (e.dataset && 'notr' in e.dataset)) return true; } return false; }
function i18nText(n) {
  const v = n.nodeValue; if (!v || n.__tr === v) return;
  if (n.parentElement && i18nSkip(n.parentElement)) return;
  const t = tr(v); n.__tr = t; if (t !== v) n.nodeValue = t;
}
function i18nEl(el) {
  if (el.nodeType !== 1 || I18N_SKIP.has(el.tagName)) return;
  for (const a of I18N_ATTRS) { const v = el.getAttribute(a); if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }
  if (el.tagName === 'INPUT' && /^(button|submit)$/i.test(el.type) && el.value) el.value = tr(el.value);
}
function i18nTree(root) {
  if (!root) return;
  if (root.nodeType === 3) return i18nText(root);
  if (root.nodeType !== 1 && root.nodeType !== 11) return;
  if (root.nodeType === 1) { if (i18nSkip(root)) return; i18nEl(root); }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeType === 1 && I18N_SKIP.has(n.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? i18nText(n) : i18nEl(n);
}
function i18nStart() {
  if (LANG !== 'en') return;
  i18nInit();
  i18nTree(document.body);
  document.title = tr(document.title);
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') i18nText(m.target);
      else if (m.type === 'attributes') i18nEl(m.target);
      else m.addedNodes.forEach(i18nTree);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
}
if (LANG === 'en' && typeof window !== 'undefined' && typeof document !== 'undefined') {
  // Rückfragen und auf Canvas gezeichnete Schrift (Teilen-Bilder, Showreel, Szenen)
  for (const f of ['confirm', 'alert']) { const o = window[f].bind(window); window[f] = m => o(tr(String(m))); }
  { const o = window.prompt.bind(window); window.prompt = (m, d) => o(tr(String(m)), d); }
  if (window.CanvasRenderingContext2D) for (const f of ['fillText', 'strokeText', 'measureText']) { const o = CanvasRenderingContext2D.prototype[f]; CanvasRenderingContext2D.prototype[f] = function (t, ...a) { return o.call(this, tr(String(t)), ...a); }; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', i18nStart); else i18nStart();
}
