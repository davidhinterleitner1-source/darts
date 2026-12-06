/* ============================================================
   DARTS – Turnier-Logos
   Zeichnet für jedes Turnier ein eigenes Logo (SVG): eigene Form,
   Farbe und eigenes Symbol je Turnierart, Serien mit Nummer,
   Euro-Tour- und Global-Series-Turniere mit Landesfarben.
   Der Text kommt aus dem Turniernamen im Spiel. Importierte Logos
   (js/faces.js) haben Vorrang.
   ============================================================ */
const LOGO_SHAPES = {
  circle: '<circle cx="50" cy="50" r="46"/>',
  shield: '<path d="M50 4 L90 16 V48 C90 74 72 90 50 97 C28 90 10 74 10 48 V16 Z"/>',
  hex: '<path d="M50 3 L91 26 V74 L50 97 L9 74 V26 Z"/>',
  square: '<rect x="5" y="5" width="90" height="90" rx="18"/>',
};
const LOGO_MOTIFS = {
  crown: c => `<path d="M33 41 L29 21 L40 30 L50 16 L60 30 L71 21 L67 41 Z" fill="${c}"/><circle cx="29" cy="20" r="2.6" fill="${c}"/><circle cx="50" cy="15" r="2.6" fill="${c}"/><circle cx="71" cy="20" r="2.6" fill="${c}"/>`,
  trophy: c => `<path d="M39 16 H61 V24 C61 32 56 36 50 36 C44 36 39 32 39 24 Z" fill="${c}"/><path d="M39 19 H33 C33 26 36 29 40 29 M61 19 H67 C67 26 64 29 60 29" fill="none" stroke="${c}" stroke-width="2.4"/><rect x="47.5" y="36" width="5" height="4" fill="${c}"/><rect x="42" y="40" width="16" height="3.4" rx="1" fill="${c}"/>`,
  star: c => `<polygon points="50,14 54.4,25.9 67.1,26.4 57.1,34.3 60.6,46.6 50,39.5 39.4,46.6 42.9,34.3 32.9,26.4 45.6,25.9" fill="${c}"/>`,
  flame: c => `<path d="M50 13 C56 22 64 26 62 36 C61 42 56 45 50 45 C44 45 38 41 38 35 C38 29 42 27 44 22 C46 27 48 29 50 29 C50 24 48 19 50 13 Z" fill="${c}"/>`,
  target: c => `<circle cx="50" cy="30" r="14" fill="none" stroke="${c}" stroke-width="3"/><circle cx="50" cy="30" r="8" fill="none" stroke="${c}" stroke-width="3"/><circle cx="50" cy="30" r="2.8" fill="${c}"/>`,
  laurel: c => `<path d="M38 44 C30 38 29 26 34 17 M62 44 C70 38 71 26 66 17" fill="none" stroke="${c}" stroke-width="2.6"/>` +
    [[33, 22], [31, 29], [32, 36], [36, 41]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.6" ry="1.8" fill="${c}" transform="rotate(-50 ${x} ${y})"/><ellipse cx="${100 - x}" cy="${y}" rx="3.6" ry="1.8" fill="${c}" transform="rotate(50 ${100 - x} ${y})"/>`).join('') +
    `<text x="50" y="36" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="17" fill="${c}">M</text>`,
  globe: c => `<circle cx="50" cy="30" r="14" fill="none" stroke="${c}" stroke-width="2.6"/><ellipse cx="50" cy="30" rx="6" ry="14" fill="none" stroke="${c}" stroke-width="2"/><path d="M36.5 25 H63.5 M36.5 35 H63.5" stroke="${c}" stroke-width="2"/>`,
  stars: c => [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i / 8 * Math.PI * 2; return `<circle cx="${(50 + Math.cos(a) * 13).toFixed(1)}" cy="${(30 + Math.sin(a) * 13).toFixed(1)}" r="2.3" fill="${c}"/>`; }).join('') + `<circle cx="50" cy="30" r="5" fill="${c}"/>`,
  bolt: c => `<polygon points="54,13 38,33 48,33 44,47 62,25 52,25" fill="${c}"/>`,
  dart: c => `<path d="M33 43 L59 19" stroke="${c}" stroke-width="3.4" stroke-linecap="round"/><path d="M57 21 L67 13 L65 23 Z M59 19 L69 18 L62 26 Z" fill="${c}"/><circle cx="33" cy="43" r="2.4" fill="${c}"/>`,
  school: c => `<path d="M30 27 L50 18 L70 27 L50 36 Z" fill="${c}"/><path d="M38 31 V39 C44 44 56 44 62 39 V31" fill="none" stroke="${c}" stroke-width="2.6"/>`,
};
const LOGO_FLAGS = {
  BEL: ['#111', '#FDDA24', '#EF3340'], GER: ['#111', '#DD0000', '#FFCE00'], AUT: ['#ED2939', '#fff', '#ED2939'], NED: ['#AE1C28', '#fff', '#21468B'],
  HUN: ['#CE2939', '#fff', '#477050'], SUI: ['#DA291C', '#fff', '#DA291C'], BHR: ['#fff', '#CE1126', '#CE1126'], USA: ['#B22234', '#fff', '#3C3B6E'],
  CAN: ['#D80621', '#fff', '#D80621'], AUS: ['#012169', '#fff', '#E4002B'], NZL: ['#111', '#fff', '#111'], DEN: ['#C8102E', '#fff', '#C8102E'],
  POL: ['#fff', '#DC143C'], CZE: ['#fff', '#D7141A', '#11457E'], SVK: ['#fff', '#0B4EA2', '#EE1C25'], NOR: ['#BA0C2F', '#fff', '#00205B'],
  SWE: ['#006AA7', '#FECC00', '#006AA7'], FIN: ['#fff', '#003580', '#fff'], LAT: ['#9E3039', '#fff', '#9E3039'], ENG: ['#fff', '#CE1124', '#fff'],
  SCO: ['#0065BD', '#fff', '#0065BD'], IRL: ['#169B62', '#fff', '#FF883E'], ESP: ['#AA151B', '#F1BF00', '#AA151B'], FRA: ['#0055A4', '#fff', '#EF4135'],
};
// Gastgeberland aus dem Turniernamen (z. B. „Austrian …“) – sonst aus der Stadt
const LOGO_HOSTS = [[/^Belgian|^Flanders/, 'BEL'], [/^Austrian/, 'AUT'], [/^Dutch/, 'NED'], [/^Hungarian/, 'HUN'], [/^Swiss/, 'SUI'], [/^Czech/, 'CZE'],
  [/^Slovak/, 'SVK'], [/^Pol(ish|and)/, 'POL'], [/^Danish|^Nordic/, 'DEN'], [/^German|^Baltic|^International|^European/, 'GER'], [/^Bahrain/, 'BHR'],
  [/^US\b|^American/, 'USA'], [/^Australian/, 'AUS'], [/^New Zealand/, 'NZL']];
const LOGO_GOLD = '#f5c542', LOGO_SILVER = '#d9dee5';
const LOGO_STYLE = {
  wc: { shape: 'shield', c1: '#4b1f74', c2: '#16072b', rim: LOGO_GOLD, accent: LOGO_GOLD, motif: 'crown' },
  matchplay: { shape: 'circle', c1: '#0d6b45', c2: '#032b1b', rim: LOGO_GOLD, accent: LOGO_GOLD, motif: 'trophy' },
  gp: { shape: 'hex', c1: '#0f5aa0', c2: '#061f3a', rim: '#9fe870', accent: '#9fe870', motif: 'target' },
  open: { shape: 'circle', c1: '#d9480f', c2: '#5c1a03', rim: '#ffd8a8', accent: '#ffe066', motif: 'flame' },
  gs: { shape: 'shield', c1: '#8f1d1d', c2: '#2b0808', rim: LOGO_SILVER, accent: LOGO_SILVER, motif: 'star' },
  ec: { shape: 'square', c1: '#1e40af', c2: '#0a1645', rim: LOGO_GOLD, accent: LOGO_GOLD, motif: 'stars' },
  finals: { shape: 'hex', c1: '#3b4656', c2: '#0f141c', rim: LOGO_SILVER, accent: LOGO_SILVER, motif: 'trophy' },
  masters: { shape: 'shield', c1: '#a86a06', c2: '#3a2302', rim: '#fff3bf', accent: '#fff3bf', motif: 'laurel' },
  wsf: { shape: 'circle', c1: '#0f766e', c2: '#042f2c', rim: LOGO_GOLD, accent: LOGO_GOLD, motif: 'globe' },
  wcup: { shape: 'circle', c1: '#1d4ed8', c2: '#7f1d1d', rim: '#fff', accent: '#fff', motif: 'globe' },
  plo: { shape: 'hex', c1: '#7c3aed', c2: '#22093f', rim: LOGO_GOLD, accent: LOGO_GOLD, motif: 'bolt' },
  pl: { shape: 'hex', c1: '#6d28d9', c2: '#1e0b3d', rim: '#c4b5fd', accent: '#fff' },
  pc: { shape: 'square', c1: '#b91c1c', c2: '#3f0a0a', rim: '#fecaca', accent: '#fff' },
  ct: { shape: 'square', c1: '#0369a1', c2: '#062f4a', rim: '#bae6fd', accent: '#fff' },
  dt: { shape: 'square', c1: '#15803d', c2: '#052e16', rim: '#bbf7d0', accent: '#fff' },
  qs: { shape: 'circle', c1: '#334155', c2: '#111827', rim: '#94a3b8', accent: '#e2e8f0', motif: 'school' },
};

const logoEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function logoText(t, y, size, maxW) {
  const fit = t.length * size * 0.62 > maxW ? ` textLength="${maxW}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<text x="50" y="${y}" text-anchor="middle" font-family="Arial Black, Arial, Helvetica, sans-serif" font-weight="900" font-size="${size}" fill="#fff"${fit}>${logoEsc(t)}</text>`;
}
function logoSVG(o) {
  const shape = LOGO_SHAPES[o.shape] || LOGO_SHAPES.circle;
  const top = o.num != null ? logoText(String(o.num), 44, 30, 40).replace('fill="#fff"', `fill="${o.accent}"`) : (LOGO_MOTIFS[o.motif] || LOGO_MOTIFS.star)(o.accent);
  const band = o.flag ? `<g clip-path="url(#k)">${o.flag.map((c, i) => `<rect x="${(i * 100 / o.flag.length).toFixed(2)}" y="77" width="${(100 / o.flag.length + .5).toFixed(2)}" height="9" fill="${c}"/>`).join('')}</g>` : '';
  const W = { circle: 64, shield: 60, hex: 62, square: 74 }[o.shape] || 64;
  const ty = o.l2 ? [58, 71] : [64];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.c1}"/><stop offset="1" stop-color="${o.c2}"/></linearGradient><clipPath id="k">${shape}</clipPath></defs>` +
    `<g fill="url(#g)">${shape}</g>${band}<g clip-path="url(#k)"><path d="M0 0 H100 V34 C70 42 30 42 0 34 Z" fill="#fff" opacity=".06"/></g>` +
    `<g fill="none" stroke="${o.rim}" stroke-width="4">${shape}</g>${top}` +
    logoText(o.l1, ty[0], o.l2 ? 10.5 : 12, W) + (o.l2 ? logoText(o.l2, ty[1], 10.5, W) : '') + `</svg>`;
}
// Namen auf höchstens zwei Zeilen verteilen („Rhein Open“ → RHEIN / OPEN)
function logoLines(s) {
  const w = String(s || '').toUpperCase().replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (w.length <= 1) return [w[0] || ''];
  const di = w.indexOf('DARTS'); if (di > 0) return [w.slice(0, di).join(' '), w.slice(di).join(' ')];
  let best = 1, bv = 1e9;
  for (let i = 1; i < w.length; i++) { const v = Math.max(w.slice(0, i).join(' ').length, w.slice(i).join(' ').length); if (v < bv) { bv = v; best = i; } }
  return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
}
// Position des Turniers innerhalb seiner Serie in dieser Saison (0, 1, 2 …)
function logoIndex(ev) {
  if (typeof S === 'undefined' || !S || !S.calendar) return -1;
  return S.calendar.filter(e => e.type === ev.type).indexOf(ev);
}
function logoHost(ev, label) {
  for (const [re, c] of LOGO_HOSTS) if (re.test(label)) return c;
  if (ev.region && ev.region[0]) return ev.region[0];
  const c = typeof CITY !== 'undefined' && ev.city && CITY[ev.city];
  return c ? c[2] : null;
}
const LOGO_CACHE = new Map();
function genLogo(ev) {
  if (!ev || !ev.type || !LOGO_STYLE[ev.type] && !['et', 'ws'].includes(ev.type)) return null;
  const t = ev.type, name = String(ev.name || ''), idx = logoIndex(ev);
  const key = t + '|' + idx + '|' + name + '|' + (ev.night || '');
  if (LOGO_CACHE.has(key)) return LOGO_CACHE.get(key);
  const numM = name.match(/(\d+)\s*$/), num = ev.night || (numM ? +numM[1] : null);
  const label = name.includes(' · ') ? name.split(' · ').slice(1).join(' ') : name;
  let o;
  if (t === 'pl') { const lg = typeof evName === 'function' ? evName('pl', 'Elite League') : 'Elite League'; o = { ...LOGO_STYLE.pl, num, l1: lg.toUpperCase(), l2: num ? 'ABEND ' + num : '' }; }
  else if (t === 'plo') { const lg = typeof evName === 'function' ? evName('pl', 'Elite League') : 'Elite League'; o = { ...LOGO_STYLE.plo, l1: lg.toUpperCase(), l2: 'PLAY-OFFS' }; }
  else if (['pc', 'ct', 'dt'].includes(t)) { const [a, b] = logoLines(name.replace(/\s*\d+\s*$/, '')); o = { ...LOGO_STYLE[t], num, l1: a, l2: b }; }
  else if (t === 'qs') o = { ...LOGO_STYLE.qs, l1: 'Q-SCHOOL' };
  else if (t === 'et' || t === 'ws') {
    const [a, b] = logoLines(label), h = t === 'et' ? ((Math.max(idx, 0) * 31 + 200) % 360) : [8, 220, 40, 190][Math.max(idx, 0) % 4];
    o = t === 'et'
      ? { shape: 'square', c1: `hsl(${h},55%,34%)`, c2: `hsl(${h},60%,12%)`, rim: '#fff', accent: '#fff', motif: 'dart', l1: a, l2: b }
      : { shape: 'circle', c1: `hsl(${h},60%,32%)`, c2: `hsl(${h},65%,11%)`, rim: LOGO_GOLD, accent: LOGO_GOLD, motif: 'globe', l1: a, l2: b };
    o.flag = LOGO_FLAGS[logoHost(ev, label)] || null;
  } else { const [a, b] = logoLines(name); o = { ...LOGO_STYLE[t], l1: a, l2: b }; }
  if (!o.l2) delete o.l2;
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logoSVG(o));
  LOGO_CACHE.set(key, url);
  return url;
}
if (typeof module !== 'undefined') module.exports = { genLogo, logoLines, logoSVG };
