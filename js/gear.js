/* ============================================================
   DARTS – Team & Ausrüstung nach Maß
   Wechselnde Coaches und Manager (alle paar Wochen neue Kandidaten) ·
   Dart-Schrank & Kleiderschrank (mehrere Sets) · Dart-Editor (Barrel, Optik,
   Spitze, Schaft, Flights) · Trikot-Editor (Farben, Muster, Schnitt, Logo, Rücken) · Marken-Wappen
   ============================================================ */

/* ---------------- Zufall mit Startwert: der Markt sieht bei jedem Öffnen gleich aus ---------------- */
function gRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function gHash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const gPick = (rnd, a) => a[Math.floor(rnd() * a.length)];
const gBetween = (rnd, lo, hi, d = 2) => +(lo + (hi - lo) * rnd()).toFixed(d);
// Marktfenster: alle `len` Wochen kommen neue Kandidaten
function mktWindow(len) { const w = weekNo(curKw()); return { win: Math.floor(w / len), left: (Math.floor(w / len) + 1) * len - w }; }

/* ---------------- Namen (frei erfunden) ---------------- */
const TEAM_NAMES = {
  GER: [['Uwe', 'Jörg', 'Frank', 'Holger', 'Ralf', 'Bernd', 'Dirk', 'Sabine', 'Katrin', 'Petra', 'Heike', 'Thorsten', 'Andrea', 'Volker'], ['Kessler', 'Brandt', 'Vogel', 'Haase', 'Krämer', 'Böhm', 'Ritter', 'Franke', 'Wendt', 'Lorenz', 'Kuhlmann', 'Seifert', 'Ostermann', 'Riedel']],
  AUT: [['Gerhard', 'Manfred', 'Christl', 'Hannes', 'Herbert', 'Monika'], ['Gruber', 'Pichler', 'Moser', 'Hofer', 'Leitner', 'Wimmer']],
  NED: [['Pieter', 'Jeroen', 'Sander', 'Ruud', 'Femke', 'Wouter', 'Joost', 'Marijke'], ['Aalderink', 'Verhoef', 'Brinkman', 'Smeets', 'Wijnands', 'Hoekstra', 'van Dalen', 'Kok']],
  ENG: [['Dean', 'Gary', 'Steve', 'Lee', 'Wayne', 'Karen', 'Tony', 'Neil', 'Julie', 'Graham'], ['Harlow', 'Pritchard', 'Coles', 'Bramley', 'Whitfield', 'Ashby', 'Mercer', 'Hurst', 'Pendleton', 'Oakes']],
  SCO: [['Callum', 'Ewan', 'Morag', 'Alasdair'], ['McAlister', 'Lennox', 'Buchanan', 'Drummond']],
  IRL: [['Declan', 'Siobhan', 'Ciaran', 'Niamh'], ['Doyle', 'Quinn', 'Brennan', 'Kavanagh']],
  BEL: [['Kris', 'Lien', 'Geert', 'Wim'], ['Peeters', 'Janssens', 'Claes', 'Maes']],
  WAL: [['Rhys', 'Gareth', 'Bethan'], ['Pryce', 'Llewellyn', 'Vaughan']],
};
function staffName(rnd, taken, home) {
  const ks = Object.keys(TEAM_NAMES);
  for (let i = 0; i < 20; i++) {
    const c = home && TEAM_NAMES[home] && rnd() < 0.45 ? home : gPick(rnd, ks), L = TEAM_NAMES[c];
    const n = gPick(rnd, L[0]) + ' ' + gPick(rnd, L[1]);
    if (!taken.has(n)) { taken.add(n); return { n, ctry: c }; }
  }
  return { n: 'Alex Berger', ctry: 'GER' };
}

/* ---------------- Coaches: alle 6 Wochen neue Kandidaten ---------------- */
const COACH_TIERS = {
  club: { role: 'Vereinstrainer', fee: [110, 200], mult: [1.22, 1.35], wk: [0.1, 0.18], age: [46, 68],
    bio: ['Kennt die Hallen der Region wie kein Zweiter.', 'Ruhig, geduldig und immer am Board, wenn du ihn brauchst.', 'Hat schon viele Talente zu ihren ersten Titeln geführt.'] },
  youth: { role: 'Landestrainer', fee: [250, 420], mult: [1.35, 1.5], wk: [0.15, 0.24], crisis: [0.8, 0.9], age: [38, 58],
    bio: ['Betreut die Landesauswahl und arbeitet mit Trainingsplänen.', 'Setzt auf Technik und klare Routinen.', 'Analysiert jede Aufnahme – nichts bleibt dem Zufall überlassen.'] },
  mental: { role: 'Mentalcoach', fee: [420, 700], mult: [1.12, 1.25], wk: [0.18, 0.26], crisis: [0.4, 0.5], press: [1.5, 1.7], age: [34, 56],
    bio: ['Arbeitet mit Atemtechnik und Visualisierung.', 'Hilft dir, auf der großen Bühne ruhig zu bleiben.', 'Kommt aus dem Spitzensport und kennt den Druck vor vollen Hallen.'] },
  double: { role: 'Doppel-Spezialist', fee: [480, 760], mult: [1.55, 1.72], wk: [0.28, 0.4], age: [40, 62],
    bio: ['Lebt für das Finishing: Doppel, Doppel, Doppel.', 'Bringt dir Checkout-Wege bei, an die du nie gedacht hättest.', 'Seine Schüler gelten als die kältesten Finisher der Tour.'] },
  expro: { role: 'Ex-Profi', fee: [560, 880], mult: [1.5, 1.68], wk: [0.25, 0.35], crisis: [0.65, 0.75], press: [1.25, 1.35], age: [42, 64],
    bio: ['War selbst jahrelang auf der Tour und kennt jeden Trick.', 'Stand früher selbst in TV-Finals.', 'Weiß genau, wie sich ein Entscheidungsleg anfühlt.'] },
  elite: { role: 'Top-Coach', fee: [1900, 2700], mult: [1.9, 2.1], wk: [0.45, 0.55], crisis: [0.45, 0.55], press: [1.4, 1.6], age: [45, 66],
    bio: ['Betreut Weltklasse-Spieler und ist entsprechend gefragt.', 'Hat mehrere Major-Sieger geformt.', 'Nimmt nur Spieler, an die er wirklich glaubt.'] },
};
function makeCoach(rnd, k, id, taken) {
  const T = COACH_TIERS[k], who = staffName(rnd, taken, U().country);
  const c = { id, k, n: who.n, ctry: who.ctry, role: T.role, age: Math.round(gBetween(rnd, T.age[0], T.age[1], 0)),
    fee: Math.round(gBetween(rnd, T.fee[0], T.fee[1], 0) / 10) * 10, mult: gBetween(rnd, T.mult[0], T.mult[1]), wk: gBetween(rnd, T.wk[0], T.wk[1]), bio: gPick(rnd, T.bio) };
  if (T.crisis) c.crisis = gBetween(rnd, T.crisis[0], T.crisis[1]);
  if (T.press) c.press = gBetween(rnd, T.press[0], T.press[1]);
  c.d = coachEffects(c).join(' · ');
  return c;
}
function coachEffects(c) {
  const e = [`Training +${Math.round((c.mult - 1) * 100)} % Form`];
  if (c.crisis) e.push(`Krisen ${Math.round((1 - c.crisis) * 100)} % kürzer`);
  if (c.press) e.push(`Presse +${Math.round((c.press - 1) * 100)} %`);
  return e;
}
function coachMarket() {
  const { win, left } = mktWindow(6), rnd = gRng(gHash(U().name + ':coach') ^ Math.imul(win, 2654435761));
  const taken = new Set(), cur = typeof coachOf === 'function' ? coachOf() : null;
  if (cur) taken.add(cur.n);
  const tiers = ['club', gPick(rnd, ['youth', 'club', 'youth']), gPick(rnd, ['mental', 'double', 'expro']), gPick(rnd, ['expro', 'elite', 'elite', 'double'])];
  return { left, list: tiers.map((k, i) => makeCoach(rnd, k, `c${win}_${i}`, taken)) };
}

/* ---------------- Manager: alle 8 Wochen neue Angebote ---------------- */
const MGR_TIERS = [
  { k: 'local', t: 'Lokale Agentur', need: 0, cut: [0.06, 0.09], boost: [1.08, 1.14], reach: [1.1, 1.25], show: [1.05, 1.15] },
  { k: 'region', t: 'Regionale Agentur', need: 12, cut: [0.1, 0.13], boost: [1.17, 1.24], reach: [1.3, 1.45], show: [1.15, 1.3] },
  { k: 'nat', t: 'Sportmanagement', need: 25, cut: [0.13, 0.17], boost: [1.25, 1.35], reach: [1.45, 1.65], show: [1.25, 1.45] },
  { k: 'intl', t: 'Internationale Agentur', need: 45, cut: [0.17, 0.21], boost: [1.38, 1.5], reach: [1.7, 2], show: [1.5, 1.7] },
  { k: 'world', t: 'Weltklasse-Agentur', need: 65, cut: [0.2, 0.24], boost: [1.5, 1.65], reach: [2, 2.3], show: [1.7, 1.9] },
];
const MGR_TRAITS = [
  { t: 'Harter Verhandler', boost: 0.06, cut: 0.02, d: 'Holt bei Sponsoren das Maximum heraus, nimmt dafür etwas mehr.' },
  { t: 'Show-Profi', show: 0.2, boost: -0.03, d: 'Beste Kontakte zu Galas und Events – Showkämpfe bringen deutlich mehr.' },
  { t: 'Netzwerker', reach: 0.25, d: 'Kennt jeden Veranstalter: spürbar mehr Anfragen.' },
  { t: 'Fairer Partner', cut: -0.03, boost: -0.02, d: 'Nimmt weniger Provision als die Konkurrenz.' },
  { t: 'Allrounder', d: 'Solide in allen Bereichen, keine Schwächen.' },
];
const AGENCY_NAMES = ['Nordlicht Management', 'Oche Agency', 'Treble Twenty Talents', 'Bullseye Sports Group', 'Doublestar Management', 'Highfield Agency', 'Arrowline Sports', 'Checkout Company', 'Maximum Management', 'Wolfram Talente', 'Flightpath Sports', 'Bühnenlicht Management'];
function makeMgr(rnd, tier, id, taken) {
  const who = staffName(rnd, taken, U().country), tr = gPick(rnd, MGR_TRAITS), last = who.n.split(' ').slice(-1)[0];
  let role;
  for (let i = 0; i < 12 && (!role || taken.has(role)); i++) role = rnd() < 0.5 ? gPick(rnd, AGENCY_NAMES) : gPick(rnd, [`${last} Sportmanagement`, `${last} & Partner`, `Agentur ${last}`, `${last} Sports Group`]);
  taken.add(role);
  const v = key => gBetween(rnd, tier[key][0], tier[key][1]) + (tr[key] || 0);
  const m = { id, k: tier.k, tier: tier.t, n: who.n, ctry: who.ctry, role, trait: tr.t, need: tier.need,
    cut: +clamp(v('cut'), 0.04, 0.26).toFixed(3), boost: +v('boost').toFixed(2), reach: +v('reach').toFixed(2), show: +v('show').toFixed(2), d: tr.d };
  return m;
}
function mgrMarket() {
  const { win, left } = mktWindow(8), rnd = gRng(gHash(U().name + ':mgr') ^ Math.imul(win, 2246822519));
  const pop = popOf(), taken = new Set(), cur = typeof mgrOf === 'function' ? mgrOf() : null;
  if (cur) { taken.add(cur.n); taken.add(cur.role); }
  const ok = MGR_TIERS.filter(t => t.need <= pop), top = ok[ok.length - 1], above = MGR_TIERS[MGR_TIERS.indexOf(top) + 1];
  const tiers = [gPick(rnd, ok), top, above || gPick(rnd, ok), gPick(rnd, MGR_TIERS.slice(0, Math.min(MGR_TIERS.length, MGR_TIERS.indexOf(top) + 3)))];
  return { left, list: tiers.map((t, i) => makeMgr(rnd, t, `m${win}_${i}`, taken)).sort((a, b) => a.need - b.need) };
}

/* ---------------- Farben ---------------- */
const GEAR_COLORS = ['#16181f', '#4a4f5c', '#c0c6cf', '#f4f2ee', '#e8453c', '#a3201a', '#ff7a1a', '#f0b323', '#ffe16b', '#24a85a', '#0f5c34', '#17a8a0', '#7fd6f0', '#3d7fe0', '#1d3b8f', '#9b6cf2', '#e0559a', '#8a6414'];
const gHex = c => /^#[0-9a-f]{6}$/i.test(String(c)) ? String(c).toLowerCase() : '#888888';
function gMix(c, t, k) {
  const ch = s => { const n = parseInt(gHex(s).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const x = ch(c), y = ch(t);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('');
}
const gLight = c => { const n = parseInt(gHex(c).slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (r * 299 + g * 587 + b * 114) / 1000 > 150; };
const gNum = v => String(v).replace('.', ',');

/* ---------------- Darts: Bausteine ---------------- */
const DART_MAT = { 80: { p: 60, edge: 0 }, 85: { p: 180, edge: 0.005 }, 90: { p: 380, edge: 0.01 }, 95: { p: 800, edge: 0.015 }, 97: { p: 1400, edge: 0.02 } };
const DART_SHAPES = { straight: ['Gerade', 0], torpedo: ['Torpedo', 20], bomb: ['Bombe', 20], taper: ['Tropfen', 20], scallop: ['Sanduhr', 30], front: ['Frontlastig', 30] };
const DART_GRIPS = { smooth: ['Glatt', 0], ring: ['Ringe', 20], double: ['Doppelring', 25], micro: ['Micro', 30], knurl: ['Rändel', 30], wave: ['Welle', 35], shark: ['Shark', 40], pixel: ['Pixel', 40] };
const DART_ZONES = { full: 'Ganz', front: 'Vorne', middle: 'Mitte', rear: 'Hinten' };
const DART_DEPTH = { 1: ['Leicht', 0], 2: ['Mittel', 10], 3: ['Aggressiv', 20] };
const DART_COATS = { silver: ['Silber', 0, ['#f4f6f8', '#9aa3ad', '#5d6670']], black: ['Schwarz', 60, ['#5a5f68', '#23262c', '#0c0d10']], gold: ['Gold', 120, ['#fff1b8', '#d6a634', '#8a6414']],
  blue: ['Titan-Blau', 80, ['#bfe0ff', '#3d7fe0', '#173f7a']], red: ['Rot', 80, ['#ffc4bd', '#e8453c', '#7c1712']], green: ['Grün', 80, ['#c3f2d4', '#24a85a', '#0f4d29']],
  purple: ['Lila', 80, ['#e2d2ff', '#8a5be0', '#3d2172']], copper: ['Kupfer', 90, ['#ffd9c2', '#c8733f', '#6b3315']], rainbow: ['Regenbogen', 150, null], custom: ['Eigene Farbe', 100, null] };
const DART_FINISH = { gloss: ['Glänzend', 0], matt: ['Matt', 30], brushed: ['Gebürstet', 40] };
const DART_ACC = { none: ['Keiner', 0], rings: ['Ringe', 40], front: ['Vorne', 40], rear: ['Hinten', 40], stripe: ['Streifen', 40] };
const DART_PLEN = { 26: '26 mm', 30: '30 mm', 34: '34 mm', 38: '38 mm', 42: '42 mm' };
const DART_POINT = { smooth: ['Glatt', 0], grooved: ['Geriffelt', 15], facet: ['Diamant', 30] };
const DART_PCOL = { silver: 'Silber', black: 'Schwarz', gold: 'Gold' };
const DART_SHAFT = { xs: ['Extra kurz', 28], s: ['Kurz', 34], is: ['Mittelkurz', 40], m: ['Mittel', 46], l: ['Lang', 54] };
const DART_SMAT = { nylon: ['Nylon', 0], alu: ['Alu', 15], carbon: ['Carbon', 30], titan: ['Titan', 45] };
const DART_SPIN = { fix: 'Fest', spin: 'Drehkopf' };
const DART_FLIGHTS = { std: 'Standard', small: 'Klein', slim: 'Slim', pear: 'Pear', kite: 'Kite', fan: 'Fantail' };
const DART_FPAT = { solid: 'Uni', split: 'Geteilt', stripe: 'Streifen', check: 'Karo', dots: 'Punkte', ring: 'Zielscheibe', star: 'Stern', flame: 'Flamme', bolt: 'Blitz', init: 'Initialen' };
const DART_FTHK = { 75: ['Dünn', 0], 100: ['Standard', 5], 150: ['Extra stark', 15] };
const DART_DEF = { name: '', g: 22, len: 47, dia: 7, w: 80, shape: 'straight', grip: 'ring', zone: 'full', depth: 2, coat: 'silver', cc: '#3d7fe0', finish: 'gloss', acc: 'none', ac: '#e8453c', eng: '',
  plen: 30, ptype: 'smooth', pcol: 'silver', shaft: 'm', smat: 'nylon', sc: '#16181f', spin: 'fix', fl: 'std', fpat: 'split', f1: '#e8453c', f2: '#16181f', fthk: 100 };
const DART_ENUM = { w: DART_MAT, shape: DART_SHAPES, grip: DART_GRIPS, zone: DART_ZONES, depth: DART_DEPTH, coat: DART_COATS, finish: DART_FINISH, acc: DART_ACC, plen: DART_PLEN, ptype: DART_POINT,
  pcol: DART_PCOL, shaft: DART_SHAFT, smat: DART_SMAT, spin: DART_SPIN, fl: DART_FLIGHTS, fpat: DART_FPAT, fthk: DART_FTHK };
const DART_NUMS = ['g', 'len', 'dia', 'w', 'depth', 'plen', 'fthk'];
const DART_PRESETS = [
  ['Klassiker', { g: 22, len: 47, dia: 7, w: 90, shape: 'straight', grip: 'ring', zone: 'full', depth: 2, coat: 'silver', finish: 'gloss', acc: 'none', fl: 'std', fpat: 'solid', f1: '#16181f', smat: 'nylon', sc: '#16181f', shaft: 'm' }],
  ['Schwergewicht', { g: 26, len: 50, dia: 7.6, w: 95, shape: 'torpedo', grip: 'shark', zone: 'front', depth: 3, coat: 'black', finish: 'matt', acc: 'rings', ac: '#e8453c', fl: 'std', fpat: 'flame', f1: '#16181f', f2: '#e8453c', smat: 'carbon', sc: '#e8453c', shaft: 'm' }],
  ['Leichtgewicht', { g: 18, len: 44, dia: 6.4, w: 97, shape: 'bomb', grip: 'micro', zone: 'middle', depth: 2, coat: 'blue', finish: 'gloss', acc: 'none', fl: 'slim', fpat: 'stripe', f1: '#3d7fe0', f2: '#f4f2ee', smat: 'alu', sc: '#3d7fe0', shaft: 's' }],
  ['Frontlader', { g: 24, len: 40, dia: 7.2, w: 95, shape: 'front', grip: 'knurl', zone: 'front', depth: 2, coat: 'silver', finish: 'brushed', acc: 'rear', ac: '#24a85a', fl: 'kite', fpat: 'split', f1: '#24a85a', f2: '#16181f', smat: 'titan', shaft: 'is' }],
  ['Gold-Edition', { g: 23, len: 50, dia: 6.8, w: 97, shape: 'taper', grip: 'pixel', zone: 'full', depth: 2, coat: 'gold', finish: 'gloss', acc: 'stripe', ac: '#16181f', fl: 'pear', fpat: 'star', f1: '#16181f', f2: '#f0b323', smat: 'alu', sc: '#f0b323', shaft: 'm' }],
  ['Regenbogen', { g: 21, len: 48, dia: 7, w: 90, shape: 'scallop', grip: 'wave', zone: 'full', depth: 2, coat: 'rainbow', finish: 'gloss', acc: 'none', fl: 'fan', fpat: 'dots', f1: '#9b6cf2', f2: '#ffe16b', smat: 'titan', shaft: 'm' }],
];
function dartNorm(x) {
  const d = Object.assign({}, DART_DEF, x || {});
  for (const [k, M] of Object.entries(DART_ENUM)) if (!(String(d[k]) in M)) d[k] = DART_DEF[k];
  for (const k of DART_NUMS) d[k] = +d[k];
  d.g = +clamp(Math.round(d.g * 2) / 2, 14, 32).toFixed(1); d.len = Math.round(clamp(d.len, 36, 58)); d.dia = +clamp(d.dia, 5.8, 8.6).toFixed(1);
  for (const k of ['cc', 'ac', 'sc', 'f1', 'f2']) d[k] = gHex(d[k]);
  d.name = String(d.name || '').slice(0, 22); d.eng = String(d.eng || '').slice(0, 10);
  return d;
}

/* ---------------- Trikot: Bausteine ---------------- */
const SHIRT_PAT = { plain: 'Uni', stripes: 'Streifen', pin: 'Nadelstreifen', hoops: 'Ringel', diag: 'Diagonal', check: 'Karo', sash: 'Schärpe', chevron: 'Chevron', split: 'Geteilt', fade: 'Verlauf', flames: 'Flammen', bolt: 'Blitze', waves: 'Wellen', dots: 'Punkte', camo: 'Camouflage' };
const SHIRT_PC = { c2: 'Zweitfarbe', c3: 'Akzent' };
const SHIRT_SIDE = { none: 'Keine', c2: 'Zweitfarbe', c3: 'Akzent' };
const SHIRT_COLLAR = { polo: 'Polo', round: 'Rund', v: 'V-Ausschnitt', henley: 'Knopfleiste', mandarin: 'Stehkragen' };
const SHIRT_CC = { c1: 'Grundfarbe', c2: 'Zweitfarbe', c3: 'Akzent' };
const SHIRT_SLEEVE = { short: 'Kurz', long: 'Lang' };
const SHIRT_LOGO = { mono: 'Monogramm', dart: 'Dart', star: 'Stern', crown: 'Krone', bolt: 'Blitz', target: 'Zielscheibe', none: 'Keins' };
const SHIRT_LPOS = { l: 'Links', m: 'Mitte', r: 'Rechts' };
const SHIRT_LSIZE = { 1: 'Klein', 2: 'Mittel', 3: 'Groß' };
const SHIRT_CHEST = { none: 'Keiner', sponsor: 'Sponsor', text: 'Eigener Text' };
const SHIRT_FLAG = { on: 'An', off: 'Aus' };
const SHIRT_FONT = { block: 'Block', italic: 'Kursiv', narrow: 'Schmal' };
const SHIRT_INK = { auto: 'Automatisch', c2: 'Zweitfarbe', c3: 'Akzent' };
const SHIRT_DEF = { title: '', c1: '#16181f', c2: '#e8453c', c3: '#f4f2ee', pat: 'flames', pc: 'c2', side: 'none', collar: 'polo', colc: 'c2', sleeve: 'short', slc: 'c1', cuff: 'c2',
  logo: 'mono', lpos: 'l', lsize: 2, chest: 'none', ctext: '', flag: 'on', back: '', num: '', font: 'block', ink: 'auto' };
const SHIRT_ENUM = { pat: SHIRT_PAT, pc: SHIRT_PC, side: SHIRT_SIDE, collar: SHIRT_COLLAR, colc: SHIRT_CC, sleeve: SHIRT_SLEEVE, slc: SHIRT_CC, cuff: SHIRT_CC, logo: SHIRT_LOGO, lpos: SHIRT_LPOS,
  lsize: SHIRT_LSIZE, chest: SHIRT_CHEST, flag: SHIRT_FLAG, font: SHIRT_FONT, ink: SHIRT_INK };
const SHIRT_PRESETS = [
  ['Inferno', { c1: '#16181f', c2: '#e8453c', c3: '#f0b323', pat: 'flames', pc: 'c2', side: 'none', collar: 'polo', colc: 'c2', slc: 'c1', cuff: 'c2' }],
  ['Oranje', { c1: '#ff7a1a', c2: '#16181f', c3: '#f4f2ee', pat: 'pin', pc: 'c2', side: 'c2', collar: 'v', colc: 'c2', slc: 'c2', cuff: 'c3' }],
  ['Royal', { c1: '#1d3b8f', c2: '#f0b323', c3: '#f4f2ee', pat: 'sash', pc: 'c2', side: 'none', collar: 'mandarin', colc: 'c2', slc: 'c1', cuff: 'c2' }],
  ['Eis', { c1: '#f4f2ee', c2: '#7fd6f0', c3: '#1d3b8f', pat: 'bolt', pc: 'c2', side: 'c3', collar: 'round', colc: 'c3', slc: 'c2', cuff: 'c3' }],
  ['Dschungel', { c1: '#0f5c34', c2: '#24a85a', c3: '#ffe16b', pat: 'camo', pc: 'c2', side: 'none', collar: 'henley', colc: 'c3', slc: 'c1', cuff: 'c3' }],
  ['Neon', { c1: '#16181f', c2: '#e0559a', c3: '#7fd6f0', pat: 'waves', pc: 'c2', side: 'c3', collar: 'polo', colc: 'c3', slc: 'c1', cuff: 'c2' }],
];
function shirtNorm(x) {
  const s = Object.assign({}, SHIRT_DEF, x || {});
  if (x && x.sleeve && !(x.sleeve in SHIRT_SLEEVE)) { s.slc = x.sleeve; s.sleeve = 'short'; } // alte Spielstände: sleeve war die Ärmelfarbe
  for (const [k, M] of Object.entries(SHIRT_ENUM)) if (!(String(s[k]) in M)) s[k] = SHIRT_DEF[k];
  s.lsize = +s.lsize;
  for (const k of ['c1', 'c2', 'c3']) s[k] = gHex(s[k]);
  s.title = String(s.title || '').slice(0, 20); s.back = String(s.back || '').slice(0, 14); s.ctext = String(s.ctext || '').slice(0, 16); s.num = String(s.num || '').replace(/\D/g, '').slice(0, 3);
  return s;
}

/* ---------------- Sammlung: Dart-Schrank und Kleiderschrank ---------------- */
const GEAR_MAX = 12;
function gearMig(P) {
  if (!P) return;
  P.gearId = P.gearId || 0;
  if (!Array.isArray(P.darts)) {
    let d = P.dart;
    if (d === undefined) { const old = (P.equip || {}).darts, ow = P.owned || {}; d = old === 'sig' && ow['darts:sig'] ? { w: 97, g: 23, coat: 'black' } : old === 'pro' && ow['darts:pro'] ? { w: 90 } : null; }
    P.darts = []; P.dartOn = null;
    if (d) { const id = ++P.gearId; P.darts.push({ id, d: dartNorm(d), paid: 0, at: seasonYear() }); P.dartOn = id; }
    delete P.dart;
  }
  if (!Array.isArray(P.shirts)) {
    let s = P.shirt;
    if (s === undefined) s = (P.equip || {}).outfit === 'stage' && (P.owned || {})['outfit:stage'] ? {} : null;
    P.shirts = []; P.shirtOn = null;
    if (s) { const id = ++P.gearId; P.shirts.push({ id, s: shirtNorm(s), paid: 0, at: seasonYear() }); P.shirtOn = id; }
    delete P.shirt;
  }
}
function gearList(kind) { const P = pro(); gearMig(P); return kind === 'dart' ? P.darts : P.shirts; }
function gearCount(kind) { return S && S.pro ? gearList(kind).length : 0; }
function gearGet(kind, id) { return gearList(kind).find(x => x.id === id) || null; }
function gearActive(kind) { const P = pro(); gearMig(P); return gearGet(kind, kind === 'dart' ? P.dartOn : P.shirtOn); }
function dartSpec() { const a = gearActive('dart'); return dartNorm(a ? a.d : null); }
function shirtSpec() { const a = gearActive('shirt'); return shirtNorm(a ? a.s : null); }
function dartSponsored() { return typeof activeSponsor === 'function' && !!activeSponsor('darts'); }

/* ---------------- Darts: Preis, Werte, Texte ---------------- */
const DART_BARREL = ['g', 'len', 'dia', 'w', 'shape', 'grip', 'zone', 'depth', 'coat', 'cc', 'finish', 'acc', 'ac', 'eng'];
function dartBarrelPrice(d) {
  let p = DART_MAT[d.w].p + DART_SHAPES[d.shape][1] + DART_GRIPS[d.grip][1] + DART_DEPTH[d.depth][1] + DART_COATS[d.coat][1] + DART_FINISH[d.finish][1] + DART_ACC[d.acc][1] + (d.eng ? 30 : 0);
  if (dartSponsored()) p = Math.max(0, p - DART_MAT[90].p);
  return p;
}
function dartAccPrice(d) { return 10 + DART_POINT[d.ptype][1] + DART_SMAT[d.smat][1] + DART_FTHK[d.fthk][1]; }
// neuer Satz: alles · Umbau: Barrel neu oder nur Zubehör (Spitzen, Schäfte, Flights)
function dartPrice(d, cur) {
  d = dartNorm(d);
  if (!cur) return dartBarrelPrice(d) + dartAccPrice(d);
  cur = dartNorm(cur);
  if (DART_BARREL.some(k => String(d[k]) !== String(cur[k]))) return dartBarrelPrice(d) + dartAccPrice(d);
  const acc = Object.keys(DART_DEF).filter(k => !DART_BARREL.includes(k) && k !== 'name');
  return acc.some(k => String(d[k]) !== String(cur[k])) ? dartAccPrice(d) : 0;
}
function dartEdge(d) { return DART_MAT[Math.max(dartNorm(d).w, dartSponsored() ? 90 : 0)].edge; }
function dartName(d) { return (d && d.name || '').trim() || (typeof sigName === 'function' ? sigName() : 'Eigene Darts'); }
function dartSpecText(d) { d = dartNorm(d); return `${gNum(d.g)} g · ${d.len} mm · Ø ${gNum(d.dia.toFixed(1))} mm · ${d.w} %`; }
function dartStats(d) {
  d = dartNorm(d);
  const gb = { smooth: 10, ring: 45, double: 50, micro: 55, knurl: 65, wave: 50, shark: 80, pixel: 75 }[d.grip], zk = { full: 1, front: 0.85, middle: 0.75, rear: 0.7 }[d.zone];
  const grip = gb * zk + d.depth * 8;
  const ctrl = 34 + (d.g - 14) * 2.2 + (d.len - 36) * 0.6 + grip * 0.15 - Math.abs(d.dia - 7) * 6 + (d.shape === 'front' ? 6 : d.shape === 'bomb' ? 3 : 0);
  const fly = { std: 70, small: 45, slim: 35, pear: 60, kite: 66, fan: 80 }[d.fl] + { xs: -15, s: -7, is: 0, m: 6, l: 12 }[d.shaft] + (d.fthk - 100) / 10 + (d.spin === 'spin' ? 4 : 0);
  const prec = 26 + (d.w - 80) * 2 + (8.6 - d.dia) * 12 + { smooth: 0, grooved: 6, facet: 10 }[d.ptype] + (d.plen - 26) * 0.4;
  return [['Kontrolle', ctrl], ['Grip', grip], ['Flug', fly], ['Präzision', prec]].map(([t, v]) => [t, Math.round(clamp(v, 5, 99))]);
}
function dartFeel(d) {
  d = dartNorm(d);
  const w = d.g <= 19 ? 'Leicht und schnell' : d.g <= 24 ? 'Allround-Gewicht' : 'Schwer und stabil';
  const cg = d.shape === 'front' || d.shape === 'torpedo' ? 'Schwerpunkt vorne' : d.shape === 'taper' ? 'Schwerpunkt hinten' : 'Schwerpunkt mittig';
  const sl = d.dia <= 6.6 ? 'schlank – gruppiert eng' : d.dia >= 7.8 ? 'dick – liegt satt in der Hand' : 'mittlere Stärke';
  return `${w}, ${cg}, ${sl}`;
}
function dartItem() {
  const a = gearActive('dart'), e = dartEdge(a ? a.d : null);
  if (!a) return { id: 'std', n: dartSponsored() ? 'Darts von deinem Ausrüster' : 'Standard-Darts 22 g', d: dartSponsored() ? 'Gestellt von deinem Ausrüster: Gegner spielen 1 % schwächer gegen dich.' : 'Solide Einsteiger-Darts.', edge: e };
  return { id: 'custom', n: `„${dartName(a.d)}“`, d: `${dartSpecText(a.d)}${e ? ` · Gegner spielen ${gNum(e * 100)} % schwächer gegen dich` : ''}`, edge: e };
}

/* ---------------- Trikot: Preis, Texte ---------------- */
function shirtPrice(s, cur) { return cur ? (JSON.stringify(shirtNorm(cur)) === JSON.stringify(shirtNorm(s)) ? 0 : 120) : 350; }
function shirtBack(s) { const u = U(); return ((s.back || '').trim() || u.nick || u.name.split(' ').slice(-1)[0]).toUpperCase().slice(0, 14); }
function shirtChest(s) {
  if (s.chest === 'text') return (s.ctext || '').trim();
  if (s.chest === 'sponsor') { const sp = typeof activeSponsor === 'function' ? activeSponsor('main') : null; return sp ? sp.name : 'Dein Sponsor'; }
  return '';
}
function shirtName(x) { const t = x && x.s && String(x.s.title || '').trim(); return t || `Trikot ${SHIRT_PAT[shirtNorm(x && x.s).pat]}`; }
function shirtItem() {
  const a = gearActive('shirt');
  return a ? { id: 'custom', n: 'Eigenes Bühnen-Trikot', d: 'Dein Design mit eigenem Logo: Popularität wächst 15 % schneller.', pop: 1.15 } : { id: 'std', n: 'Standard-Trikot', d: 'Noch ohne eigenes Design.' };
}
// Markenfarben = Farben des aktiven Trikots
function brandColors() { const s = shirtSpec(); return [s.c1, s.c2, s.c3]; }

/* ---------------- Zeichnung: Dart ---------------- */
let gUid = 0;
const DART_PROF = { straight: () => 1, torpedo: t => 1.12 - 0.3 * t, bomb: t => 0.72 + 0.4 * Math.sin(Math.PI * t), taper: t => 0.82 + 0.3 * t, scallop: t => 1 - 0.2 * Math.sin(Math.PI * t), front: t => 1.18 - 0.5 * Math.pow(t, 1.4) };
const DART_ZONE_T = { full: [0.12, 0.88], front: [0.08, 0.52], middle: [0.3, 0.7], rear: [0.48, 0.92] };
const STAR_D = 'M0-12l3.5 7.6 8.3.9-6.2 5.6 1.8 8.2L0 6.1l-7.4 4.2 1.8-8.2-6.2-5.6 8.3-.9z';
function dartArtSVG(d0, opt = {}) {
  const d = dartNorm(d0), u = 'g' + (++gUid), cy = 40;
  const pl = 30 + (d.plen - 26) * 2.2, x0 = 4 + pl, L = 86 + (d.len - 36) * 3.2, R = d.dia * 1.15 - 0.6 + (d.g - 22) * 0.1;
  const prof = DART_PROF[d.shape], ends = t => Math.min(1, t / 0.06, (1 - t) / 0.06) * 0.25 + 0.75;
  const pts = Array.from({ length: 31 }, (_, i) => { const t = i / 30; return [x0 + t * L, R * prof(t) * (t < 0.06 || t > 0.94 ? ends(t) : 1)]; });
  const barrel = `M${pts.map(([x, r]) => `${x.toFixed(1)},${(cy - r).toFixed(1)}`).join(' L')} L${pts.slice().reverse().map(([x, r]) => `${x.toFixed(1)},${(cy + r).toFixed(1)}`).join(' L')}Z`;
  // Beschichtung + Oberfläche
  let co = d.coat === 'custom' ? [gMix(d.cc, '#ffffff', 0.55), d.cc, gMix(d.cc, '#000000', 0.6)] : DART_COATS[d.coat][2];
  if (co && d.finish === 'matt') co = [gMix(co[0], co[1], 0.55), co[1], gMix(co[2], co[1], 0.35)];
  const fillDef = co ? `<linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${co[0]}"/><stop offset=".45" stop-color="${co[1]}"/><stop offset="1" stop-color="${co[2]}"/></linearGradient>`
    : `<linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8453c"/><stop offset=".25" stop-color="#f0b323"/><stop offset=".5" stop-color="#24a85a"/><stop offset=".75" stop-color="#3d7fe0"/><stop offset="1" stop-color="#9b6cf2"/></linearGradient>`;
  // Akzent
  const acc = { rings: `<rect x="${x0 + L * 0.1}" y="${cy - 20}" width="5" height="40"/><rect x="${x0 + L * 0.86}" y="${cy - 20}" width="5" height="40"/>`,
    front: `<rect x="${x0}" y="${cy - 20}" width="${L * 0.2}" height="40"/>`, rear: `<rect x="${x0 + L * 0.8}" y="${cy - 20}" width="${L * 0.2}" height="40"/>`,
    stripe: `<rect x="${x0}" y="${cy - 1.7}" width="${L}" height="3.4"/>` }[d.acc] || '';
  // Grip in seiner Zone
  const [za, zb] = DART_ZONE_T[d.zone], gx0 = x0 + L * za, gx1 = x0 + L * zb, op = [0, 0.22, 0.32, 0.44][d.depth];
  let grip = '';
  const step = (s, f) => { for (let x = gx0; x < gx1; x += s) grip += f(x); };
  if (d.grip === 'ring') step(6, x => `<rect x="${x.toFixed(1)}" y="${cy - 20}" width="2.2" height="40"/>`);
  if (d.grip === 'double') step(9, x => `<rect x="${x.toFixed(1)}" y="${cy - 20}" width="1.4" height="40"/><rect x="${(x + 2.8).toFixed(1)}" y="${cy - 20}" width="1.4" height="40"/>`);
  if (d.grip === 'micro') step(2.6, x => `<rect x="${x.toFixed(1)}" y="${cy - 20}" width=".9" height="40"/>`);
  if (d.grip === 'shark') step(8, x => `<path d="M${x.toFixed(1)} ${cy - 20}l5 20-5 20h2.4l5-20-5-20z"/>`);
  if (d.grip === 'knurl') step(4, x => `<path d="M${x.toFixed(1)} ${cy - 20}l10 40M${(x + 10).toFixed(1)} ${cy - 20}l-10 40" stroke="#000" stroke-opacity="${op}" stroke-width=".8" fill="none"/>`);
  if (d.grip === 'pixel') step(4.2, (x, i) => { let s = ''; for (let y = cy - 18; y < cy + 18; y += 4.2) s += `<rect x="${(x + ((y - cy) / 4.2 & 1 ? 2.1 : 0)).toFixed(1)}" y="${y.toFixed(1)}" width="2.2" height="2.2"/>`; return s; });
  if (d.grip === 'wave') step(6, x => `<path d="M${x.toFixed(1)} ${cy - 20}q3 5 0 10t0 10t0 10t0 10" stroke="#000" stroke-opacity="${op}" stroke-width="1.3" fill="none"/>`);
  const brushed = d.finish === 'brushed' ? Array.from({ length: 9 }, (_, i) => `<rect x="${x0}" y="${(cy - R * 1.2 + i * R * 0.3).toFixed(1)}" width="${L}" height=".35" fill="#fff" opacity=".22"/>`).join('') : '';
  const engT = { full: 0.5, front: 0.74, middle: 0.5, rear: 0.27 }[d.zone];
  const eng = d.eng ? `<text x="${(x0 + L * engT).toFixed(1)}" y="${cy + 2.3}" text-anchor="middle" font-size="${Math.min(7, R * 0.9).toFixed(1)}" font-weight="800" letter-spacing=".5" font-family="Arial" fill="${gLight(co ? co[1] : '#888888') ? 'rgba(0,0,0,.6)' : 'rgba(255,255,255,.8)'}">${esc(d.eng.toUpperCase())}</text>` : '';
  // Spitze
  const pc = { silver: ['#f6f8fa', '#a7afb8', '#59616b'], black: ['#6b7078', '#2a2d33', '#0b0c0f'], gold: ['#fff0b0', '#d0a030', '#7a5a10'] }[d.pcol];
  const pdec = d.ptype === 'grooved' ? Array.from({ length: 6 }, (_, i) => `<rect x="${(x0 - 8 - i * 3.2).toFixed(1)}" y="${cy - 3}" width=".8" height="6" fill="#000" opacity=".35"/>`).join('')
    : d.ptype === 'facet' ? Array.from({ length: 7 }, (_, i) => `<circle cx="${(x0 - 6 - i * 3).toFixed(1)}" cy="${cy + (i & 1 ? -0.8 : 0.8)}" r=".55" fill="#fff" opacity=".85"/>`).join('') : '';
  // Schaft
  const sh = DART_SHAFT[d.shaft][1], xs = x0 + L, xf = xs + sh;
  const sFill = d.smat === 'alu' ? `url(#${u}s)` : d.smat === 'carbon' ? `url(#${u}k)` : d.smat === 'titan' ? `url(#${u}t)` : d.sc;
  const sDefs = `<linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${gMix(d.sc, '#ffffff', 0.6)}"/><stop offset=".5" stop-color="${d.sc}"/><stop offset="1" stop-color="${gMix(d.sc, '#000000', 0.5)}"/></linearGradient>
    <linearGradient id="${u}t" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6a7cff"/><stop offset=".5" stop-color="#b06cff"/><stop offset="1" stop-color="#f0c060"/></linearGradient>
    <pattern id="${u}k" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="3" fill="#1a1c20"/><rect width="1.5" height="3" fill="${d.sc}" opacity=".55"/></pattern>`;
  // Flight
  const fw = { std: [44, 30], small: [34, 22], slim: [48, 16], pear: [40, 26], kite: [46, 30], fan: [42, 28] }[d.fl];
  const fr = xf + (d.fl === 'fan' || d.fl === 'kite' ? 10 : 8);
  const wing = s => d.fl === 'pear' ? `M${xf - 32} ${cy}C${xf - 20} ${cy + s * 6} ${xf - 6} ${cy + s * fw[1]} ${fr} ${cy + s * fw[1]}L${fr} ${cy}Z`
    : d.fl === 'kite' ? `M${xf - 34} ${cy}L${xf - 6} ${cy + s * fw[1]}L${fr} ${cy + s * fw[1] * 0.75}L${fr} ${cy}Z`
      : d.fl === 'fan' ? `M${xf - fw[0] + 8} ${cy}L${xf - 4} ${cy + s * fw[1] * 0.62}L${fr} ${cy + s * fw[1]}L${fr} ${cy}Z`
        : `M${xf - fw[0] + 8} ${cy}L${xf - 8} ${cy + s * fw[1]}L${fr} ${cy + s * fw[1]}L${fr} ${cy}Z`;
  const fx0 = xf - fw[0], c2 = d.f2, both = f => [-1, 1].map(f).join('');
  const fpat = {
    split: `<rect x="${fx0}" y="${cy - 40}" width="${fw[0] / 2 + 8}" height="80" fill="${c2}"/>`,
    stripe: [0, 1, 2].map(i => `<rect x="${fx0 + 6 + i * 13}" y="${cy - 40}" width="5" height="80" fill="${c2}"/>`).join(''),
    check: Array.from({ length: 100 }, (_, i) => { const cx = i % 10, ry = Math.floor(i / 10); return (cx + ry) & 1 ? `<rect x="${fx0 + cx * 7}" y="${cy - 35 + ry * 7}" width="7" height="7" fill="${c2}"/>` : ''; }).join(''),
    dots: Array.from({ length: 80 }, (_, i) => { const cx = i % 8, ry = Math.floor(i / 8); return `<circle cx="${fx0 + 4 + cx * 7 + (ry & 1 ? 3.5 : 0)}" cy="${cy - 33 + ry * 7.4}" r="1.9" fill="${c2}"/>`; }).join(''),
    ring: both(s => `<g transform="translate(${xf - 6} ${cy + s * fw[1] * 0.52})"><circle r="10" fill="none" stroke="${c2}" stroke-width="2.4"/><circle r="5" fill="none" stroke="${c2}" stroke-width="2.4"/><circle r="1.6" fill="${c2}"/></g>`),
    star: both(s => `<path transform="translate(${xf - 10} ${cy + s * fw[1] * 0.52}) scale(.6)" d="${STAR_D}" fill="${c2}"/>`),
    flame: both(s => `<path d="M${fx0} ${cy}C${fx0 + 12} ${cy + s * 4} ${fx0 + 14} ${cy + s * 16} ${fx0 + 24} ${cy + s * 12}C${fx0 + 22} ${cy + s * 22} ${fx0 + 34} ${cy + s * 24} ${fr} ${cy + s * 30}L${fr} ${cy}Z" fill="${c2}"/>`),
    bolt: both(s => `<path d="M${xf - 20} ${cy + s * 3}L${xf - 4} ${cy + s * 3}L${xf - 12} ${cy + s * 13}L${xf + 2} ${cy + s * 13}L${xf - 18} ${cy + s * 32}L${xf - 12} ${cy + s * 18}L${xf - 24} ${cy + s * 18}Z" fill="${c2}"/>`),
    init: both(s => `<text x="${xf - 8}" y="${cy + s * fw[1] * 0.5 + 4}" text-anchor="middle" font-size="12" font-weight="800" font-family="Arial" fill="${c2}">${esc(initials(U().name))}</text>`),
  }[d.fpat] || '';
  const fsw = { 75: 0.6, 100: 0.8, 150: 1.4 }[d.fthk], W = Math.round(fr + 6);
  return `<svg class="dart-svg" viewBox="0 0 ${W} 80"${opt.w ? ` width="${opt.w}"` : ''} aria-hidden="true"><defs>${fillDef}${sDefs}
    <linearGradient id="${u}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pc[0]}"/><stop offset=".5" stop-color="${pc[1]}"/><stop offset="1" stop-color="${pc[2]}"/></linearGradient>
    <linearGradient id="${u}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
    <clipPath id="${u}c"><path d="${barrel}"/></clipPath><clipPath id="${u}z"><rect x="${gx0.toFixed(1)}" y="0" width="${(gx1 - gx0).toFixed(1)}" height="80"/></clipPath><clipPath id="${u}f"><path d="${wing(-1)}"/><path d="${wing(1)}"/></clipPath></defs>
    <path d="M4 ${cy}L${x0 + 2} ${cy - 2.6}L${x0 + 2} ${cy + 2.6}Z" fill="url(#${u}p)"/>${pdec}
    <g clip-path="url(#${u}f)"><rect x="${fx0}" y="${cy - 40}" width="${fw[0] + 20}" height="80" fill="${d.f1}"/>${fpat}</g>
    <path d="${wing(-1)}" fill="none" stroke="rgba(0,0,0,.4)" stroke-width="${fsw}"/><path d="${wing(1)}" fill="none" stroke="rgba(0,0,0,.4)" stroke-width="${fsw}"/>
    <rect x="${xs - 2}" y="${cy - 3.4}" width="${sh + 4}" height="6.8" rx="2" fill="${sFill}" stroke="rgba(0,0,0,.4)" stroke-width=".6"/>
    <rect x="${xs + sh * 0.15}" y="${cy - 2.2}" width="${sh * 0.7}" height="1.4" rx=".7" fill="#fff" opacity="${d.smat === 'nylon' ? 0.22 : 0.4}"/>
    ${d.spin === 'spin' ? `<rect x="${xf - 7}" y="${cy - 4.2}" width="4" height="8.4" rx="1.2" fill="${gMix(d.sc, '#ffffff', 0.45)}" stroke="rgba(0,0,0,.4)" stroke-width=".5"/>` : ''}
    <path d="${barrel}" fill="url(#${u}b)"/>
    <g clip-path="url(#${u}c)">${acc ? `<g fill="${d.ac}">${acc}</g><path d="${barrel}" fill="url(#${u}h)"/>` : ''}${brushed}<g clip-path="url(#${u}z)" fill="#000" fill-opacity="${op}">${grip}</g>${eng}</g>
    <path d="${barrel}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width=".7"/>
    ${d.finish === 'gloss' ? `<path d="M${(x0 + L * 0.08).toFixed(1)} ${(cy - R * 0.55).toFixed(1)}H${(x0 + L * 0.92).toFixed(1)}" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".38"/>` : ''}</svg>`;
}

/* ---------------- Zeichnung: Trikot ---------------- */
function shirtSVG(s0, side = 'front', opt = {}) {
  const s = shirtNorm(s0), u = 's' + (++gUid), c1 = s.c1, c2 = s.c2, c3 = s.c3, col = k => s[k];
  const long = s.sleeve === 'long';
  const body = long ? 'M30 14 L46 8 Q60 15 74 8 L90 14 L104 22 L116 96 L102 99 L92 52 L92 124 Q60 129 28 124 L28 52 L18 99 L4 96 L16 22 Z'
    : 'M30 14 L46 8 Q60 15 74 8 L90 14 L114 30 L104 52 L92 46 L92 124 Q60 129 28 124 L28 46 L16 52 L6 30 Z';
  const torso = 'M28 20 L92 20 L92 124 Q60 129 28 124 Z';
  const p = col(s.pc), o = s.pc === 'c2' ? c3 : c2;
  const pat = {
    plain: '', fade: `<rect width="120" height="130" fill="url(#${u}g)"/>`,
    stripes: [34, 50, 66, 82].map(x => `<rect x="${x}" y="0" width="7" height="130" fill="${p}"/>`).join(''),
    pin: Array.from({ length: 11 }, (_, i) => `<rect x="${30 + i * 6}" y="0" width="1.3" height="130" fill="${p}"/>`).join(''),
    hoops: [34, 58, 82, 106].map(y => `<rect x="0" y="${y}" width="120" height="11" fill="${p}"/>`).join(''),
    diag: Array.from({ length: 9 }, (_, i) => `<path d="M${-40 + i * 22} 130 L${10 + i * 22} 0 L${20 + i * 22} 0 L${-30 + i * 22} 130 Z" fill="${p}"/>`).join(''),
    check: Array.from({ length: 72 }, (_, i) => { const x = i % 6, y = Math.floor(i / 6); return (x + y) & 1 ? `<rect x="${28 + x * 11}" y="${18 + y * 9}" width="11" height="9" fill="${p}" opacity=".9"/>` : ''; }).join(''),
    sash: `<path d="M18 30 L44 18 L104 118 L78 130 Z" fill="${p}"/>`,
    chevron: `<path d="M20 52 L60 78 L100 52 L100 70 L60 96 L20 70 Z" fill="${p}"/>`,
    split: `<rect x="60" y="0" width="60" height="130" fill="${p}"/>`,
    flames: `<path d="M20 130 L20 92 C28 100 30 82 36 72 C38 86 44 90 46 80 C50 66 56 62 56 50 C64 62 62 78 70 82 C72 72 78 68 80 58 C86 70 84 86 90 92 C94 86 98 90 100 96 L100 130 Z" fill="${p}"/><path d="M28 130 L28 108 C34 112 36 100 40 94 C44 104 48 104 50 96 C54 88 58 86 60 78 C64 88 64 98 70 100 C74 94 76 90 78 84 C82 94 82 104 86 108 L92 104 L92 130 Z" fill="${o}" opacity=".55"/>`,
    bolt: `<path d="M38 22 L52 22 L44 56 L56 56 L34 110 L40 68 L28 68 Z" fill="${p}"/><path d="M80 40 L90 40 L84 64 L93 64 L76 104 L80 74 L72 74 Z" fill="${p}" opacity=".8"/>`,
    waves: [40, 62, 84, 106].map(y => `<path d="M20 ${y} q10 -7 20 0 t20 0 t20 0 t20 0 t20 0 v6 q-10 7 -20 0 t-20 0 t-20 0 t-20 0 t-20 0 z" fill="${p}"/>`).join(''),
    dots: Array.from({ length: 60 }, (_, i) => { const x = i % 6, y = Math.floor(i / 6); return `<circle cx="${33 + x * 11 + (y & 1 ? 5.5 : 0)}" cy="${26 + y * 10}" r="${(1 + y * 0.42).toFixed(2)}" fill="${p}"/>`; }).join(''),
    camo: [[36, 34, 12, 8], [70, 30, 14, 9], [52, 58, 16, 10], [34, 84, 13, 9], [80, 76, 12, 10], [58, 106, 15, 9], [86, 112, 10, 8]].map(([x, y, rx, ry], i) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${i * 37} ${x} ${y})" fill="${i & 1 ? o : p}" opacity="${i & 1 ? 0.7 : 1}"/>`).join(''),
  }[s.pat] || '';
  const sideP = s.side !== 'none' ? `<rect x="28" y="40" width="6" height="90" fill="${col(s.side)}"/><rect x="86" y="40" width="6" height="90" fill="${col(s.side)}"/>` : '';
  const cc = col(s.colc);
  const collar = s.collar === 'polo' ? `<path d="M46 8 Q60 15 74 8 L72 24 L60 30 L48 24 Z" fill="${cc}" stroke="rgba(0,0,0,.25)" stroke-width=".6"/>${side === 'front' ? `<path d="M60 30 L60 44" stroke="${c3}" stroke-width="1.4"/><circle cx="60" cy="36" r="1.1" fill="${c3}"/><circle cx="60" cy="41" r="1.1" fill="${c3}"/>` : ''}`
    : s.collar === 'v' ? `<path d="M46 8 Q60 15 74 8 L60 ${side === 'front' ? 30 : 16} Z" fill="${side === 'front' ? 'rgba(0,0,0,.45)' : cc}"/><path d="M46 8 L60 ${side === 'front' ? 30 : 16} L74 8" fill="none" stroke="${cc}" stroke-width="3"/>`
      : s.collar === 'henley' ? `<path d="M46 8 Q60 18 74 8" fill="none" stroke="${cc}" stroke-width="4"/>${side === 'front' ? `<rect x="57" y="13" width="6" height="22" rx="1" fill="${cc}"/><circle cx="60" cy="19" r="1.1" fill="${c3}"/><circle cx="60" cy="25" r="1.1" fill="${c3}"/><circle cx="60" cy="31" r="1.1" fill="${c3}"/>` : ''}`
        : s.collar === 'mandarin' ? `<path d="M45 6 Q60 12 75 6 L75 12 Q60 20 45 12 Z" fill="${cc}" stroke="rgba(0,0,0,.3)" stroke-width=".6"/>`
          : `<path d="M46 8 Q60 18 74 8" fill="none" stroke="${cc}" stroke-width="4"/>`;
  const cuffs = long ? `<path d="M4 96 L18 99 L17.2 92 L5.2 89 Z" fill="${col(s.cuff)}"/><path d="M116 96 L102 99 L102.8 92 L114.8 89 Z" fill="${col(s.cuff)}"/>`
    : `<path d="M16 52 L6 30 L12 27 L22 49 Z" fill="${col(s.cuff)}" opacity=".95"/><path d="M104 52 L114 30 L108 27 L98 49 Z" fill="${col(s.cuff)}" opacity=".95"/>`;
  const ink = s.ink === 'auto' ? (gLight(c1) && s.pat !== 'split' ? '#16181f' : '#ffffff') : col(s.ink);
  const logoMark = (x, y, k) => {
    const lg = s.logo; if (lg === 'none') return '';
    const inner = lg === 'mono' ? `<text x="0" y="3.6" text-anchor="middle" font-size="9.5" font-weight="800" font-family="Arial" fill="${c1}">${esc(initials(U().name))}</text>`
      : lg === 'dart' ? `<path d="M-6 5L4-5M2-6l3 0 0 3M-6 5l-1.5 1.5" stroke="${c1}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
        : lg === 'star' ? `<path transform="scale(.55)" d="${STAR_D}" fill="${c1}"/>`
          : lg === 'bolt' ? `<path d="M1-7 L-4 1 L0 1 L-2 7 L4-1 L0-1 Z" fill="${c1}"/>`
            : lg === 'target' ? `<circle r="5.5" fill="none" stroke="${c1}" stroke-width="1.6"/><circle r="2" fill="${c1}"/>`
              : `<path d="M-6 4L-6-3L-3 0L0-5L3 0L6-3L6 4Z" fill="${c1}"/>`;
    return `<g transform="translate(${x} ${y}) scale(${k})"><circle r="8.5" fill="${c3}" stroke="${c2}" stroke-width="1.6"/>${inner}</g>`;
  };
  const ls = [0.7, 0.85, 1.1][s.lsize - 1], chest = shirtChest(s);
  const lp = { l: [42, 44], m: [60, 46], r: [78, 44] }[s.lpos];
  const chestTxt = chest ? (() => { const cx = s.lpos === 'l' ? 74 : s.lpos === 'r' ? 46 : 60, cyy = s.lpos === 'm' ? 66 : 46, fs = Math.max(4.2, Math.min(7, 62 / Math.max(4, chest.length)));
    return `<text x="${cx}" y="${cyy}" text-anchor="middle" font-size="${(s.lpos === 'm' ? fs * 1.3 : fs).toFixed(1)}" font-weight="800" font-family="Arial" fill="${ink}">${esc(chest.toUpperCase())}</text>`; })() : '';
  const flag = s.flag === 'on' && typeof flagOf === 'function' ? `<text x="${long ? 13 : 15}" y="${long ? 56 : 40}" font-size="8" text-anchor="middle" transform="rotate(${long ? 8 : -24} ${long ? 13 : 15} ${long ? 56 : 40})">${flagOf(U().country)}</text>` : '';
  const ff = s.font === 'italic' ? 'font-style="italic" font-family="Arial"' : s.font === 'narrow' ? 'font-family="Arial Narrow, Arial" font-stretch="condensed" transform="scale(.82 1)"' : 'font-family="Arial Black, Arial"';
  const bx = s.font === 'narrow' ? 60 / 0.82 : 60, bn = shirtBack(s), num = s.num;
  const front = side === 'front' ? `${logoMark(lp[0], lp[1], ls)}${chestTxt}${flag}`
    : `<text x="${bx}" y="${num ? 38 : 44}" text-anchor="middle" font-size="${bn.length > 9 ? 8.5 : 11}" font-weight="800" letter-spacing=".6" ${ff} fill="${ink}" stroke="rgba(0,0,0,.25)" stroke-width=".3">${esc(bn)}</text>`
      + (num ? `<text x="${bx}" y="${num.length > 2 ? 84 : 88}" text-anchor="middle" font-size="${num.length > 2 ? 36 : 44}" font-weight="900" ${ff} fill="${ink}" stroke="${col(s.pc)}" stroke-width="1.2" paint-order="stroke">${esc(num)}</text>` : logoMark(60, 76, 1.9));
  const sl = col(s.slc);
  return `<svg class="shirt-svg" viewBox="0 0 120 130"${opt.w ? ` width="${opt.w}"` : ''} aria-hidden="true"><defs><clipPath id="${u}c"><path d="${torso}"/></clipPath>
    <linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${p}"/></linearGradient>
    <linearGradient id="${u}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".5" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient></defs>
    <path d="${body}" fill="${sl}" stroke="rgba(0,0,0,.35)" stroke-width=".8"/>
    <g clip-path="url(#${u}c)"><rect width="120" height="130" fill="${c1}"/>${pat}${sideP}</g>
    ${cuffs}${collar}${front}<path d="${body}" fill="url(#${u}s)"/><path d="${body}" fill="none" stroke="rgba(0,0,0,.4)" stroke-width=".8"/></svg>`;
}
// Marken-Wappen: Schild in den Trikotfarben mit Initialen
function brandBadgeSVG(size = 56) {
  const [c1, c2, c3] = brandColors(), u = 'b' + (++gUid);
  return `<svg class="brand-badge" viewBox="0 0 64 72" width="${size}" height="${size * 72 / 64}" aria-hidden="true"><defs><linearGradient id="${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient></defs>
    <path d="M32 2 L60 12 L58 40 Q54 60 32 70 Q10 60 6 40 L4 12 Z" fill="url(#${u})" stroke="${c3}" stroke-width="2.4"/>
    <path d="M32 9 L53 16.5 L51.5 39 Q48.5 54 32 62 Q15.5 54 12.5 39 L11 16.5 Z" fill="none" stroke="${c3}" stroke-opacity=".45" stroke-width="1"/>
    <text x="32" y="44" text-anchor="middle" font-size="22" font-weight="800" font-family="Arial" fill="${c3}">${esc(initials(U().name))}</text></svg>`;
}

/* ---------------- Editor (Blatt von unten, mit Reitern) ---------------- */
let GD = null;   // { kind, v: Entwurf, edit: id | null, tab }
const GD_TABS = {
  dart: [['start', 'Start'], ['barrel', 'Barrel'], ['look', 'Optik'], ['point', 'Spitze'], ['shaft', 'Schaft'], ['flight', 'Flight']],
  shirt: [['colors', 'Farben'], ['pattern', 'Muster'], ['cut', 'Schnitt'], ['logo', 'Logo'], ['back', 'Rücken']],
};
function gdSeg(k, opts, cur) {
  return `<div class="gd-seg" data-k="${k}">${Object.entries(opts).map(([v, t]) => {
    const n = Array.isArray(t) ? t[0] : t, pr = Array.isArray(t) && typeof t[1] === 'number' && t[1] > 0 && k !== 'shaft' ? t[1] : 0;
    return `<button class="${String(cur) === v ? 'on' : ''}" onclick="gdSet('${k}','${v}',this)">${esc(n)}${pr ? `<em>${k === 'w' ? '' : '+'}${pr} €</em>` : ''}</button>`;
  }).join('')}</div>`;
}
function gdSw(k, cur) {
  const own = !GEAR_COLORS.includes(cur);
  return `<div class="gd-sw" data-k="${k}">${GEAR_COLORS.map(c => `<button class="${cur === c ? 'on' : ''}" style="--c:${c}" aria-label="Farbe ${c}" onclick="gdSet('${k}','${c}',this)"></button>`).join('')}
    <label class="gd-own ${own ? 'on' : ''}" style="--c:${own ? cur : 'transparent'}" aria-label="Eigene Farbe">${ic('plus', 14)}<input type="color" value="${cur}" oninput="gdSet('${k}',this.value,this.parentNode)"></label></div>`;
}
function gdRange(k, t, min, max, step, cur, unit) {
  return gdRow(t, `<input type="range" min="${min}" max="${max}" step="${step}" value="${cur}" oninput="gdSet('${k}',+this.value)">`, [k, gNum(cur) + ' ' + unit]);
}
function gdRow(t, inner, val) { return `<div class="gd-row"><div class="gd-l"><span>${t}</span>${val ? `<b id="gdv_${val[0]}">${val[1]}</b>` : ''}</div>${inner}</div>`; }
function gdText(k, cur, max, ph, mode) { return `<input class="gd-name" maxlength="${max}" value="${esc(cur)}" placeholder="${esc(ph)}" ${mode ? `inputmode="${mode}"` : ''} oninput="gdSet('${k}',this.value)">`; }
function gdStatsHTML(d) {
  return `<div class="gd-stats">${dartStats(d).map(([t, v]) => `<div><span>${t}</span><i><em style="width:${v}%"></em></i><b>${v}</b></div>`).join('')}</div>`;
}
function gdBody() {
  const v = GD.v, t = GD.tab, el = $('#gd-body'); if (!el) return;
  let h = '';
  if (GD.kind === 'dart') {
    if (t === 'start') h = gdRow('Name des Sets', gdText('name', v.name, 22, typeof sigName === 'function' ? sigName() : 'Meine Darts'))
      + gdRow('Wurfgefühl', `<div id="gd-stats">${gdStatsHTML(v)}</div><p class="gd-note" id="gd-feel">${esc(dartFeel(v))}. Den Spielvorteil bringt der Wolfram-Anteil.</p>`)
      + gdRow('Vorlagen', `<div class="gd-presets">${DART_PRESETS.map((p, i) => `<button onclick="gdPreset(${i})">${dartArtSVG(Object.assign({}, p[1], { eng: '' }))}<span>${esc(p[0])}</span></button>`).join('')}</div>`);
    if (t === 'barrel') h = gdRange('g', 'Gewicht', 14, 32, 0.5, v.g, 'g') + gdRange('len', 'Barrel-Länge', 36, 58, 1, v.len, 'mm') + gdRange('dia', 'Durchmesser', 5.8, 8.6, 0.1, v.dia.toFixed(1), 'mm')
      + gdRow('Wolfram-Anteil', gdSeg('w', Object.fromEntries(Object.entries(DART_MAT).map(([k, m]) => [k, [k + ' %', m.p]])), v.w))
      + gdRow('Form', gdSeg('shape', DART_SHAPES, v.shape)) + gdRow('Grip-Muster', gdSeg('grip', DART_GRIPS, v.grip))
      + gdRow('Grip-Zone', gdSeg('zone', DART_ZONES, v.zone)) + gdRow('Grip-Tiefe', gdSeg('depth', DART_DEPTH, v.depth));
    if (t === 'look') h = gdRow('Beschichtung', `<div class="gd-coat" data-k="coat">${Object.entries(DART_COATS).map(([k, c]) => `<button class="${v.coat === k ? 'on' : ''}" style="--c:${c[2] ? c[2][1] : k === 'custom' ? v.cc : 'conic-gradient(#e8453c,#f0b323,#24a85a,#3d7fe0,#9b6cf2,#e8453c)'}" onclick="gdSet('coat','${k}',this)"><i></i>${esc(c[0])}</button>`).join('')}</div>`)
      + (v.coat === 'custom' ? gdRow('Eigene Barrel-Farbe', gdSw('cc', v.cc)) : '')
      + gdRow('Oberfläche', gdSeg('finish', DART_FINISH, v.finish)) + gdRow('Farb-Akzent', gdSeg('acc', DART_ACC, v.acc))
      + (v.acc !== 'none' ? gdRow('Akzentfarbe', gdSw('ac', v.ac)) : '')
      + gdRow('Gravur <small>+30 €</small>', gdText('eng', v.eng, 10, 'z. B. dein Spitzname'));
    if (t === 'point') h = gdRow('Spitzenlänge', gdSeg('plen', DART_PLEN, v.plen)) + gdRow('Spitze', gdSeg('ptype', DART_POINT, v.ptype)) + gdRow('Farbe', gdSeg('pcol', DART_PCOL, v.pcol));
    if (t === 'shaft') h = gdRow('Schaftlänge', gdSeg('shaft', DART_SHAFT, v.shaft)) + gdRow('Material', gdSeg('smat', DART_SMAT, v.smat))
      + gdRow('Kopf', gdSeg('spin', DART_SPIN, v.spin)) + gdRow('Farbe', gdSw('sc', v.sc));
    if (t === 'flight') h = gdRow('Form', gdSeg('fl', DART_FLIGHTS, v.fl)) + gdRow('Muster', gdSeg('fpat', DART_FPAT, v.fpat))
      + gdRow('Farbe 1', gdSw('f1', v.f1)) + gdRow('Farbe 2', gdSw('f2', v.f2)) + gdRow('Stärke', gdSeg('fthk', DART_FTHK, v.fthk));
  } else {
    const u = U();
    if (t === 'colors') h = gdRow('Name des Trikots', gdText('title', v.title, 20, `Trikot ${SHIRT_PAT[v.pat]}`)) + gdRow('Vorlagen', `<div class="gd-presets shirts">${SHIRT_PRESETS.map((p, i) => `<button onclick="gdPreset(${i})">${shirtSVG(Object.assign({}, v, p[1]))}<span>${esc(p[0])}</span></button>`).join('')}</div>`)
      + gdRow('Grundfarbe', gdSw('c1', v.c1)) + gdRow('Zweitfarbe', gdSw('c2', v.c2)) + gdRow('Akzent', gdSw('c3', v.c3));
    if (t === 'pattern') h = gdRow('Muster', gdSeg('pat', SHIRT_PAT, v.pat)) + gdRow('Musterfarbe', gdSeg('pc', SHIRT_PC, v.pc)) + gdRow('Seitenstreifen', gdSeg('side', SHIRT_SIDE, v.side));
    if (t === 'cut') h = gdRow('Kragen', gdSeg('collar', SHIRT_COLLAR, v.collar)) + gdRow('Kragenfarbe', gdSeg('colc', SHIRT_CC, v.colc))
      + gdRow('Ärmel', gdSeg('sleeve', SHIRT_SLEEVE, v.sleeve)) + gdRow('Ärmelfarbe', gdSeg('slc', SHIRT_CC, v.slc)) + gdRow('Bündchen', gdSeg('cuff', SHIRT_CC, v.cuff));
    if (t === 'logo') h = gdRow('Logo', gdSeg('logo', SHIRT_LOGO, v.logo)) + gdRow('Position', gdSeg('lpos', SHIRT_LPOS, v.lpos)) + gdRow('Größe', gdSeg('lsize', SHIRT_LSIZE, v.lsize))
      + gdRow('Brust-Schriftzug', gdSeg('chest', SHIRT_CHEST, v.chest) + (v.chest === 'text' ? `<div style="margin-top:8px">${gdText('ctext', v.ctext, 16, 'z. B. Team Oche')}</div>` : v.chest === 'sponsor' && !(typeof activeSponsor === 'function' && activeSponsor('main')) ? '<p class="gd-note">Sobald du einen Hauptsponsor hast, steht sein Name hier.</p>' : ''))
      + gdRow('Flagge am Ärmel', gdSeg('flag', SHIRT_FLAG, v.flag));
    if (t === 'back') h = gdRow('Name auf dem Rücken', gdText('back', v.back, 14, (u.nick || u.name.split(' ').slice(-1)[0]).toUpperCase()))
      + gdRow('Rückennummer', gdText('num', v.num, 3, 'z. B. 180 (leer = Logo)', 'numeric'))
      + gdRow('Schrift', gdSeg('font', SHIRT_FONT, v.font)) + gdRow('Schriftfarbe', gdSeg('ink', SHIRT_INK, v.ink));
  }
  el.innerHTML = h;
}
function gdOpen(kind, edit, from) {
  const P = pro(); gearMig(P);
  const list = gearList(kind), cur = edit ? gearGet(kind, edit) : null, src = from ? gearGet(kind, from) : null;
  if (!edit && list.length >= GEAR_MAX) return toast(`Dein ${kind === 'dart' ? 'Dart-Schrank' : 'Kleiderschrank'} ist voll – verkaufe zuerst ein ${kind === 'dart' ? 'Set' : 'Trikot'}`);
  const base = cur || src || gearActive(kind);
  GD = { kind, edit: edit || null, tab: GD_TABS[kind][0][0], v: kind === 'dart' ? dartNorm(base ? base.d : null) : shirtNorm(base ? base.s : null) };
  if (!cur && kind === 'dart') { GD.v.name = ''; }
  modal(`<div class="gd"><div class="gd-stick"><div class="gd-head"><span class="kicker">${cur ? 'Bearbeiten' : 'Neu gestalten'}</span><h2>${kind === 'dart' ? (cur ? esc(dartName(cur.d)) : 'Neues Dart-Set') : (cur ? esc(shirtName(cur)) : 'Neues Trikot')}</h2><button class="iconbtn" onclick="gdClose()" aria-label="Schließen">${ic('close', 18)}</button></div>
      <div class="gd-prev ${kind}" id="gd-prev"></div>
      <div class="gd-tabs">${GD_TABS[kind].map(([k, n]) => `<button data-t="${k}" class="${GD.tab === k ? 'on' : ''}" onclick="gdTab('${k}')">${n}</button>`).join('')}</div></div>
    <div class="gd-body" id="gd-body"></div>
    <div class="gd-foot"><div class="gd-sum" id="gd-sum"></div><div class="gd-btns"><button class="btn" onclick="gdClose()">Abbrechen</button><button class="btn primary" id="gd-go" onclick="gdOrder()"></button></div></div></div>`);
  gdBody(); gdUpdate();
}
function openDartDesigner(edit, from) { gdOpen('dart', edit, from); }
function openShirtDesigner(edit, from) { gdOpen('shirt', edit, from); }
function gdClose() { GD = null; closeModal(); }
function gdTab(t) {
  if (!GD) return;
  GD.tab = t;
  document.querySelectorAll('.gd-tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  gdBody();
  const sh = document.querySelector('#modal .sheet'), st = document.querySelector('.gd-stick');
  if (sh && st) sh.scrollTop = 0;
}
function gdPreset(i) {
  if (!GD) return;
  if (GD.kind === 'dart') GD.v = dartNorm(Object.assign({}, DART_DEF, DART_PRESETS[i][1], { name: GD.v.name, eng: GD.v.eng }));
  else GD.v = shirtNorm(Object.assign({}, GD.v, SHIRT_PRESETS[i][1]));
  gdBody(); gdUpdate();
}
const GD_NUM = ['g', 'len', 'dia', 'w', 'depth', 'plen', 'fthk', 'lsize'];
const GD_REBUILD = ['coat', 'acc', 'chest'];
function gdSet(k, v, el) {
  if (!GD) return;
  GD.v[k] = GD_NUM.includes(k) ? +v : v;
  GD.v = GD.kind === 'dart' ? Object.assign(dartNorm(GD.v), { name: GD.v.name, eng: GD.v.eng }) : Object.assign(shirtNorm(GD.v), { title: GD.v.title, back: GD.v.back, ctext: GD.v.ctext });
  if (el && el.parentNode) {
    [...el.parentNode.children].forEach(b => b.classList.toggle('on', b === el));
    if (el.classList.contains('gd-own')) el.style.setProperty('--c', v);
    else { const own = el.parentNode.querySelector('.gd-own'); if (own) own.style.setProperty('--c', 'transparent'); }
  }
  if (k === 'cc') { const b = document.querySelector('[data-k=coat] button.on'); if (b) b.style.setProperty('--c', v); }
  if (GD_REBUILD.includes(k)) { const sh = document.querySelector('#modal .sheet'), top = sh ? sh.scrollTop : 0; gdBody(); if (sh) sh.scrollTop = top; }
  gdUpdate();
}
function gdUpdate() {
  if (!GD) return;
  const v = GD.v, prev = $('#gd-prev'), sum = $('#gd-sum'), go = $('#gd-go');
  if (!prev) return;
  const cur = GD.edit ? gearGet(GD.kind, GD.edit) : null;
  if (GD.kind === 'dart') {
    const price = dartPrice(v, cur ? cur.d : null), e = dartEdge(v);
    prev.innerHTML = `${dartArtSVG(v)}<span class="gd-tag">${gNum(v.g)} g · ${v.len} mm</span>`;
    for (const k of ['g', 'len', 'dia']) { const b = $('#gdv_' + k); if (b) b.textContent = gNum(k === 'dia' ? v.dia.toFixed(1) : v[k]) + (k === 'g' ? ' g' : ' mm'); }
    const st = $('#gd-stats'); if (st) st.innerHTML = gdStatsHTML(v);
    const fe = $('#gd-feel'); if (fe) fe.textContent = dartFeel(v) + '. Den Spielvorteil bringt der Wolfram-Anteil.';
    sum.innerHTML = `<span class="${e ? 'gd-eff' : ''}">${e ? `${ic('target', 13)} Gegner −${gNum(e * 100)} %` : 'Ab 85 % Wolfram spielen Gegner schwächer'}${dartSponsored() ? ' · 90 % zahlt dein Ausrüster' : ''}</span><b>${cur ? (price ? (DART_BARREL.some(k => String(v[k]) !== String(dartNorm(cur.d)[k])) ? 'Neuer Barrel' : 'Neues Zubehör') : 'Keine Kosten') : 'Neues Set'}</b>`;
    go.textContent = price ? `${cur ? 'Umbauen' : 'Bestellen'} · ${money(price)}` : cur ? 'Speichern' : 'Bestellen · gratis';
  } else {
    const price = shirtPrice(v, cur ? cur.s : null);
    prev.innerHTML = `${shirtSVG(v, 'front')}${shirtSVG(v, 'back')}`;
    sum.innerHTML = `<span class="gd-eff">${ic('star', 13)} Popularität +15 %</span><b>${cur ? (price ? 'Neu bedrucken' : 'Keine Kosten') : 'Neues Trikot'}</b>`;
    go.textContent = price ? `${cur ? 'Ändern' : 'Produzieren'} · ${money(price)}` : 'Speichern';
  }
}
function gdOrder() {
  if (!GD) return;
  const P = pro(); gearMig(P);
  const kind = GD.kind, cur = GD.edit ? gearGet(kind, GD.edit) : null, list = gearList(kind);
  if (!cur && list.length >= GEAR_MAX) return toast('Der Schrank ist voll');
  if (kind === 'dart') {
    const v = dartNorm(GD.v), price = dartPrice(v, cur ? cur.d : null);
    if (price && S.money < price) return toast(`Dafür fehlen dir ${money(price - S.money)}`);
    if (!v.name.trim() && !cur) v.name = list.length ? `${dartName({})} ${list.length + 1}` : '';
    if (price) book(`Darts nach Maß: ${dartName(v)}`, -price);
    if (cur) { cur.d = v; cur.paid = (cur.paid || 0) + price; }
    else { const id = ++P.gearId; list.push({ id, d: v, paid: price, at: seasonYear(), wk: weekNo(curKw()) }); P.dartOn = id; if (typeof tlAdd === 'function') tlAdd('gear', `Neues Dart-Set: „${dartName(v)}“ (${dartSpecText(v)})`); }
    P.equip.darts = 'custom';
    if (price && typeof feedPost === 'function') feedPost({ k: 'me', text: !cur && list.length === 1 ? `Meine neuen Darts sind da: ${gNum(v.g)} Gramm, ${v.w} % Wolfram, ganz nach meinem Geschmack. Jetzt wird trainiert!` : cur ? `Kleines Tuning am Setup: ${dartSpecText(v)}.` : `Neues Set im Schrank: „${dartName(v)}“ – ${dartSpecText(v)}.` });
    toast(price ? (cur ? `„${esc(dartName(v))}“ umgebaut` : `Neue Darts: ${esc(dartName(v))}`) : 'Gespeichert');
  } else {
    const v = shirtNorm(Object.assign({}, GD.v, { title: (GD.v.title || '').trim(), back: (GD.v.back || '').trim(), ctext: (GD.v.ctext || '').trim() })), price = shirtPrice(v, cur ? cur.s : null);
    if (price && S.money < price) return toast(`Dafür fehlen dir ${money(price - S.money)}`);
    if (price) book(cur ? 'Bühnen-Trikot neu bedruckt' : 'Bühnen-Trikot nach eigenem Design', -price);
    if (cur) { cur.s = v; cur.paid = (cur.paid || 0) + price; }
    else { const id = ++P.gearId; list.push({ id, s: v, paid: price, at: seasonYear(), wk: weekNo(curKw()) }); P.shirtOn = id; if (typeof tlAdd === 'function') tlAdd('shirt', `Neues Bühnen-Trikot: ${shirtName({ s: v })}`, { s: v }); }
    P.equip.outfit = 'custom';
    if (price && typeof feedPost === 'function') feedPost({ k: 'me', text: !cur && list.length === 1 ? 'Mein eigenes Bühnen-Trikot ist fertig! Wie gefällt es euch?' : 'Neuer Look für die Bühne – frisch aus der Produktion.', boost: !cur && list.length === 1 ? 1 : 0.5 });
    toast(price ? (cur ? 'Trikot geändert' : 'Dein Trikot ist produziert') : 'Gespeichert');
  }
  GD = null; save(); closeModal(); renderHub();
}

/* ---------------- Dart-Schrank & Kleiderschrank (eigene Seite) ---------------- */
let GEAR_VIEW = 'dart', GEAR_BACK = 'pro';
function openLocker(view, back) {
  GEAR_VIEW = view || GEAR_VIEW;
  if (TAB !== 'gear') GEAR_BACK = back || TAB;
  TAB = 'gear'; renderHub(); window.scrollTo(0, 0);
}
function gearUse(kind, id) {
  const P = pro(); gearMig(P);
  if (kind === 'dart') { P.dartOn = id || null; P.equip.darts = id ? 'custom' : 'std'; }
  else { P.shirtOn = id || null; P.equip.outfit = id ? 'custom' : 'std'; }
  const it = id ? gearGet(kind, id) : null;
  save(); closeModal(); toast(kind === 'dart' ? (it ? `Du spielst jetzt mit „${esc(dartName(it.d))}“` : 'Du spielst jetzt mit den Standard-Darts') : (it ? 'Trikot angezogen' : 'Standard-Trikot angezogen')); renderHub();
}
function gearRefund(it) { return Math.round((it.paid || 0) * 0.3 / 5) * 5; }
function gearSheet(kind, id) {
  const it = gearGet(kind, id), P = pro(); if (!it) return;
  const on = (kind === 'dart' ? P.dartOn : P.shirtOn) === id;
  modal(`<div class="lk-sheet"><span class="kicker">${kind === 'dart' ? 'Dart-Schrank' : 'Kleiderschrank'} · seit ${it.at}</span><h2>${esc(kind === 'dart' ? dartName(it.d) : shirtName(it))}</h2>
    <div class="lk-sheet-art ${kind}">${kind === 'dart' ? dartArtSVG(it.d) : shirtSVG(it.s, 'front') + shirtSVG(it.s, 'back')}</div>
    ${kind === 'dart' ? `<p class="hint nomt">${esc(dartSpecText(it.d))} · ${esc(DART_SHAPES[it.d.shape][0])}, Grip ${esc(DART_GRIPS[it.d.grip][0])}</p>${gdStatsHTML(it.d)}` : ''}
    <div class="lk-acts">${on ? `<span class="tag t-tour">Im Einsatz</span>` : `<button class="btn primary block" onclick="gearUse('${kind}',${id})">${kind === 'dart' ? 'Mit diesem Set spielen' : 'Dieses Trikot tragen'}</button>`}
      <button class="btn block" onclick="${kind === 'dart' ? 'openDartDesigner' : 'openShirtDesigner'}(${id})">${ic('edit', 16)} Bearbeiten</button>
      <button class="btn block" onclick="${kind === 'dart' ? 'openDartDesigner' : 'openShirtDesigner'}(null,${id})">${ic('plus', 16)} Als Vorlage für ein neues ${kind === 'dart' ? 'Set' : 'Trikot'}</button>
      <button class="btn block ghost lk-sell" onclick="gearSellAsk('${kind}',${id})">Verkaufen${gearRefund(it) ? ` · ${money(gearRefund(it))}` : ''}</button></div></div>`);
}
function gearSellAsk(kind, id) {
  const it = gearGet(kind, id); if (!it) return;
  const r = gearRefund(it);
  modal(`<div class="lk-sheet"><h2>${kind === 'dart' ? 'Set' : 'Trikot'} verkaufen?</h2><p class="hint">„${esc(kind === 'dart' ? dartName(it.d) : shirtName(it))}“ verschwindet aus deinem Schrank.${r ? ` Du bekommst ${money(r)} zurück (30 % vom Preis).` : ''}</p>
    <div class="lk-acts"><button class="btn primary block" onclick="gearSell('${kind}',${id})">Verkaufen</button><button class="btn block" onclick="gearSheet('${kind}',${id})">Behalten</button></div></div>`);
}
function gearSell(kind, id) {
  const P = pro(), list = gearList(kind), i = list.findIndex(x => x.id === id); if (i < 0) return;
  const it = list[i], r = gearRefund(it);
  list.splice(i, 1);
  if (r) book(`Verkauf: ${kind === 'dart' ? dartName(it.d) : shirtName(it)}`, r);
  if (kind === 'dart' && P.dartOn === id) { P.dartOn = list.length ? list[list.length - 1].id : null; P.equip.darts = P.dartOn ? 'custom' : 'std'; }
  if (kind === 'shirt' && P.shirtOn === id) { P.shirtOn = list.length ? list[list.length - 1].id : null; P.equip.outfit = P.shirtOn ? 'custom' : 'std'; }
  save(); closeModal(); toast('Verkauft'); renderHub();
}
function hubGear() {
  const P = pro(); gearMig(P);
  const kind = GEAR_VIEW, list = gearList(kind), act = gearActive(kind), back = GEAR_BACK === 'gear' ? 'pro' : GEAR_BACK;
  let h = `<div class="pagehead" style="padding:0;margin-bottom:10px"><button class="iconbtn" onclick="TAB='${back}';renderHub()">${ic('back')}</button><div class="t"><span class="kicker">Profi</span><h1>Ausrüstung</h1></div></div>
    <div class="lk-tabs"><button class="${kind === 'dart' ? 'on' : ''}" onclick="GEAR_VIEW='dart';renderHub()">Dart-Schrank<em>${P.darts.length}</em></button><button class="${kind === 'shirt' ? 'on' : ''}" onclick="GEAR_VIEW='shirt';renderHub()">Kleiderschrank<em>${P.shirts.length}</em></button></div>`;
  if (kind === 'dart') {
    const di = dartItem(), d = dartSpec();
    h += `<div class="lk-hero dart"><span class="kicker">Im Einsatz</span><div class="lk-hero-art">${dartArtSVG(d)}</div>
      <b>${esc(act ? dartName(act.d) : di.n)}</b><small>${esc(act ? dartSpecText(d) : di.d)}</small>${act ? gdStatsHTML(d) : ''}
      <div class="lk-chips">${di.edge ? `<i class="good">Gegner −${gNum(di.edge * 100)} %</i>` : '<i>Kein Spielvorteil</i>'}${act ? `<i>${esc(DART_SHAPES[d.shape][0])}</i><i>Grip ${esc(DART_GRIPS[d.grip][0])}</i>` : ''}</div>
      <div class="lk-btns">${act ? `<button class="btn" onclick="openDartDesigner(${act.id})">${ic('edit', 15)} Bearbeiten</button>` : ''}<button class="btn primary" onclick="openDartDesigner()">${ic('plus', 15)} Neues Set</button></div></div>`;
    h += `<div class="sec">Dein Dart-Schrank<span>${list.length} von ${GEAR_MAX}</span></div><div class="lk-case">
      ${list.map(x => `<button class="lk-shelf ${x.id === P.dartOn ? 'on' : ''}" onclick="gearSheet('dart',${x.id})"><div class="lk-art">${dartArtSVG(x.d)}</div><div class="lk-lbl"><b>${esc(dartName(x.d))}</b><small>${esc(dartSpecText(x.d))}${x.sold ? ` · ${x.sold.toLocaleString('de-DE')} verkauft` : ''}</small></div>${x.id === P.dartOn ? '<span class="lk-on">Im Einsatz</span>' : ''}</button>`).join('')}
      <button class="lk-shelf std ${!P.dartOn ? 'on' : ''}" onclick="${P.dartOn ? "gearUse('dart',0)" : ''}"><div class="lk-art">${dartArtSVG({ w: 80, shape: 'straight', grip: 'ring', fpat: 'solid', f1: '#4a4f5c' })}</div><div class="lk-lbl"><b>${dartSponsored() ? 'Darts vom Ausrüster' : 'Standard-Darts'}</b><small>${!P.dartOn ? 'Im Einsatz' : 'Antippen zum Wechseln'}</small></div></button>
      ${list.length < GEAR_MAX ? `<button class="lk-new" onclick="openDartDesigner()">${ic('plus', 20)}<span>Neues Set gestalten</span><small>Gewicht, Barrel, Optik, Spitze, Schaft und Flights</small></button>` : ''}</div>
      <p class="hint">Antippen zeigt die Werte – dort kannst du ein Set nutzen, umbauen, als Vorlage nehmen oder verkaufen. Nur neue Spitzen, Schäfte oder Flights sind günstig, ein neuer Barrel kostet den vollen Preis.</p>${topGearHTML()}`;
  } else {
    const s = shirtSpec(), si = shirtItem();
    h += `<div class="lk-hero shirt"><span class="kicker">Auf der Bühne</span><div class="lk-hero-art">${shirtSVG(s, 'front')}${shirtSVG(s, 'back')}</div>
      <b>${esc(act ? shirtName(act) : si.n)}</b><small>${esc(si.d)}</small>
      <div class="lk-chips">${si.pop ? '<i class="good">Popularität +15 %</i><i>Markenfarben</i>' : '<i>Noch kein eigenes Trikot</i>'}</div>
      <div class="lk-btns">${act ? `<button class="btn" onclick="openShirtDesigner(${act.id})">${ic('edit', 15)} Bearbeiten</button>` : ''}<button class="btn primary" onclick="openShirtDesigner()">${ic('plus', 15)} Neues Trikot</button></div></div>`;
    h += `<div class="sec">Dein Kleiderschrank<span>${list.length} von ${GEAR_MAX}</span></div><div class="lk-rack">
      ${list.map(x => `<button class="lk-hang ${x.id === P.shirtOn ? 'on' : ''}" onclick="gearSheet('shirt',${x.id})"><svg class="lk-hanger" viewBox="0 0 60 18" aria-hidden="true"><path d="M30 2a3 3 0 1 1 3 3c-2 0-3 1.4-3 3v1L4 16h52L30 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>${shirtSVG(x.s, 'front')}<b>${esc(shirtName(x))}</b>${x.sold ? `<small class="lk-sold">${x.sold.toLocaleString('de-DE')} verkauft</small>` : ''}${x.id === P.shirtOn ? '<span class="lk-on">Auf der Bühne</span>' : ''}</button>`).join('')}
      ${list.length < GEAR_MAX ? `<button class="lk-new" onclick="openShirtDesigner()">${ic('plus', 20)}<span>Neues Trikot</span><small>Farben, Muster, Schnitt, Logo, Rücken</small></button>` : ''}</div>
      ${P.shirtOn ? `<button class="rowbtn" style="margin-top:10px" onclick="gearUse('shirt',0)">${ic('undo', 18)}<span>Standard-Trikot tragen</span></button>` : ''}`;
  }
  return h;
}

/* ---------------- Karten für Profi & Eigene Marke ---------------- */
function gearCardsHTML() {
  const d = dartSpec(), di = dartItem(), si = shirtItem(), s = shirtSpec(), P = pro(); gearMig(P);
  const act = gearActive('dart');
  return `<div class="gear-grid">
    <button class="gear-card" onclick="openLocker('dart')"><span class="kicker">Dart-Schrank</span><div class="gc-art dart">${dartArtSVG(d)}</div>
      <b>${esc(act ? dartName(act.d) : di.n)}</b><small>${esc(act ? dartSpecText(d) : di.d)}</small>${di.edge ? `<em>Gegner −${gNum(di.edge * 100)} %</em>` : ''}<span class="gc-go">${ic('edit', 14)} ${P.darts.length ? `${P.darts.length} Set${P.darts.length > 1 ? 's' : ''} · Öffnen` : 'Gestalten'}</span></button>
    <button class="gear-card" onclick="openLocker('shirt')"><span class="kicker">Kleiderschrank</span><div class="gc-art shirt">${shirtSVG(s, 'front')}${shirtSVG(s, 'back')}</div>
      <b>${esc(si.n)}</b><small>${esc(si.d)}</small>${si.pop ? '<em>Popularität +15 %</em>' : ''}<span class="gc-go">${ic('edit', 14)} ${P.shirts.length ? `${P.shirts.length} Trikot${P.shirts.length > 1 ? 's' : ''} · Öffnen` : 'Gestalten'}</span></button></div>`;
}

function coachCardHTML(x) {
  const fl = typeof flagOf === 'function' ? flagOf(x.ctry) : '';
  return `<div class="pof team ${x.k}"><div class="of-top"><div class="mail-av" style="background:hsl(${hueOf(x.n)},30%,30%)">${esc(initials(x.n))}</div><div><b>${esc(x.n)}</b><small>${esc(x.role)}</small></div><span class="tm-fl">${fl}</span></div>
    <p>${esc(x.bio)}</p><div class="tm-chips">${coachEffects(x).map(e => `<i>${esc(e)}</i>`).join('')}</div>
    <button class="btn sm primary" onclick="hireCoach('${x.id}')">${money(x.fee)} / Woche</button></div>`;
}
function mgrCardHTML(x, pop) {
  const fl = typeof flagOf === 'function' ? flagOf(x.ctry) : '', locked = pop < x.need;
  return `<div class="pof team mgr ${x.k}${locked ? ' locked' : ''}"><div class="of-top"><div class="mail-av" style="background:hsl(${hueOf(x.role)},30%,30%)">${esc(initials(x.role))}</div><div><b>${esc(x.role)}</b><small>${esc(x.tier)}</small></div><span class="tm-fl">${fl}</span></div>
    <p><b>${esc(x.n)}</b> · ${esc(x.trait)}. ${esc(x.d)}</p>
    <div class="tm-chips"><i>Verträge +${Math.round((x.boost - 1) * 100)} %</i><i>Anfragen +${Math.round((x.reach - 1) * 100)} %</i><i>Gagen +${Math.round((x.show - 1) * 100)} %</i></div>
    <button class="btn sm ${locked ? '' : 'primary'}" ${locked ? 'disabled' : ''} onclick="hireMgr('${x.id}')">${locked ? `Ab Popularität ${x.need}` : `${Math.round(x.cut * 100)} % Provision`}</button></div>`;
}
if (typeof ACHIEVEMENTS !== 'undefined') ACHIEVEMENTS.push(
  { id: 'gear_darts', t: 'Sammler', d: 'Habe 5 Dart-Sets im Schrank', c: s => !!(s.pro && s.pro.darts && s.pro.darts.length >= 5) },
  { id: 'gear_shirts', t: 'Modebewusst', d: 'Habe 3 eigene Trikots im Kleiderschrank', c: s => !!(s.pro && s.pro.shirts && s.pro.shirts.length >= 3) },
);

/* ---------------- KI-Spieler: eigenes Dart-Setup und Trikot ---------------- */
const NATION_KIT = { GER: ['#16181f', '#e8453c', '#f0b323'], NED: ['#ff7a1a', '#16181f', '#f4f2ee'], ENG: ['#f4f2ee', '#e8453c', '#1d3b8f'], SCO: ['#1d3b8f', '#f4f2ee', '#7fd6f0'],
  WAL: ['#e8453c', '#24a85a', '#f4f2ee'], IRL: ['#24a85a', '#f4f2ee', '#ff7a1a'], NIR: ['#f4f2ee', '#1d3b8f', '#e8453c'], BEL: ['#16181f', '#f0b323', '#e8453c'], AUT: ['#e8453c', '#f4f2ee', '#16181f'],
  POL: ['#f4f2ee', '#e8453c', '#16181f'], AUS: ['#f0b323', '#0f5c34', '#f4f2ee'], USA: ['#1d3b8f', '#e8453c', '#f4f2ee'], SWE: ['#3d7fe0', '#ffe16b', '#16181f'], JPN: ['#f4f2ee', '#e8453c', '#16181f'],
  SUI: ['#e8453c', '#f4f2ee', '#16181f'], POR: ['#0f5c34', '#e8453c', '#f0b323'], CAN: ['#e8453c', '#f4f2ee', '#16181f'], ITA: ['#3d7fe0', '#f4f2ee', '#24a85a'], ESP: ['#e8453c', '#f0b323', '#16181f'] };
const AI_GEAR = new Map();
function aiGear(p) {
  if (!p) return null;
  const key = p.id + ':' + p.name;
  if (AI_GEAR.has(key)) return AI_GEAR.get(key);
  const rnd = gRng(gHash('gear:' + p.name) ^ Math.imul((p.id || 0) + 7, 2654435761)), pk = a => gPick(rnd, a);
  const strong = (p.avg || 80) >= 92, pal = NATION_KIT[p.country] && rnd() < 0.55 ? NATION_KIT[p.country] : null;
  const cols = GEAR_COLORS.filter(c => c !== '#4a4f5c');
  const c1 = pal ? pal[0] : pk(cols), c2 = pal ? pal[1] : pk(cols.filter(c => c !== c1)), c3 = pal ? pal[2] : pk(['#f4f2ee', '#16181f', '#f0b323', '#c0c6cf'].filter(c => c !== c1 && c !== c2));
  const d = dartNorm({ g: Math.round((18 + rnd() * 8) * 2) / 2, len: Math.round(40 + rnd() * 14), dia: +(6.2 + rnd() * 1.8).toFixed(1), w: strong ? pk([90, 95, 97, 97]) : pk([80, 85, 90, 90, 95]),
    shape: pk(Object.keys(DART_SHAPES)), grip: pk(['ring', 'ring', 'micro', 'shark', 'knurl', 'pixel', 'double', 'wave']), zone: pk(['full', 'full', 'front', 'middle', 'rear']), depth: pk([1, 2, 2, 3]),
    coat: pk(['silver', 'silver', 'black', 'black', 'gold', 'blue', 'red', 'green', 'purple', 'copper']), finish: pk(['gloss', 'gloss', 'matt', 'brushed']), acc: pk(['none', 'none', 'rings', 'front', 'rear', 'stripe']), ac: c2,
    plen: pk([26, 30, 30, 34, 38]), ptype: pk(['smooth', 'smooth', 'grooved', 'facet']), pcol: pk(['silver', 'silver', 'black', 'gold']), shaft: pk(['xs', 's', 's', 'is', 'm', 'm']), smat: pk(['nylon', 'nylon', 'alu', 'carbon', 'titan']), sc: pk([c1, c2, '#16181f']),
    spin: pk(['fix', 'fix', 'spin']), fl: pk(['std', 'std', 'small', 'slim', 'pear', 'kite', 'fan']), fpat: pk(['solid', 'split', 'stripe', 'flame', 'star', 'init', 'bolt', 'ring', 'check']), f1: c1, f2: c2, fthk: pk([75, 100, 100, 150]) });
  const s = shirtNorm({ c1, c2, c3, pat: pk(Object.keys(SHIRT_PAT)), pc: pk(['c2', 'c2', 'c3']), side: pk(['none', 'none', 'c2', 'c3']), collar: pk(Object.keys(SHIRT_COLLAR)), colc: pk(['c2', 'c3']),
    sleeve: rnd() < 0.15 ? 'long' : 'short', slc: pk(['c1', 'c1', 'c2']), cuff: pk(['c2', 'c3']), logo: pk(['mono', 'dart', 'star', 'crown', 'bolt', 'target']), lpos: pk(['l', 'l', 'm']), lsize: 2, flag: 'on', back: (p.nick || p.name.split(' ').slice(-1)[0]).slice(0, 14) });
  const g = { d, s };
  AI_GEAR.set(key, g);
  return g;
}
// Ausrüstung einer Match-Seite (Karriere): du mit deinem Schrank, KI-Profis mit ihrem Setup
function sideGear(side) {
  if (!side || side.team || typeof S === 'undefined' || !S || !S.pro) return null;
  if (!side.bot) {
    if (side.id !== 0 && side.name !== U().name) return null;
    const a = gearActive('dart'), b = gearActive('shirt');
    return a || b ? { d: a ? dartNorm(a.d) : null, s: b ? shirtNorm(b.s) : null, me: true } : null;
  }
  const p = side.id != null && side.id !== 0 ? P(side.id) : S.players.find(q => q.name === side.name && !q.user);
  if (!p) return null;
  // Gegner-Namen tragen das eigene Rückenschild
  const g = aiGear(p); return { d: g.d, s: g.s };
}
function sideLook(side) { const g = sideGear(side); return g && g.d ? dartLook(g.d) : null; }
function dartLook(d) {
  d = dartNorm(d);
  const co = d.coat === 'custom' ? d.cc : d.coat === 'rainbow' ? '#9b6cf2' : DART_COATS[d.coat][2][1];
  return { b: co, f1: d.f1, f2: d.f2 };
}
function gearShort(d) { d = dartNorm(d); return `${gNum(d.g)} g · ${DART_SHAPES[d.shape][0]}`; }
// Anzeigetafel: Streifen in den Trikotfarben und das Gewicht der Darts
function matchGearStyle(side) { const g = sideGear(side); return g && g.s ? ` style="--k1:${g.s.c1};--k2:${g.s.c2}" data-kit="1"` : ''; }
function matchGearTag(side) { const g = sideGear(side); return g && g.d ? `<span class="pgear" title="${esc(dartSpecText(g.d))}">${ic('target', 11)} ${gNum(g.d.g)} g</span>` : ''; }
// Walk-on: Trikot, Darts und Kurzbeschreibung
function walkonGearHTML(side) {
  const g = sideGear(side); if (!g) return '';
  return `<div class="wo-gear">${g.s ? shirtSVG(g.s, 'front') : ''}${g.d ? `<div class="wo-gd">${dartArtSVG(g.d)}<small>${esc(gearShort(g.d))}</small></div>` : ''}</div>`;
}
function walkonKit(side) { const g = sideGear(side); return g && g.s ? ` style="--k1:${g.s.c1};--k2:${g.s.c2}"` : ''; }
// Profil eines Spielers: sein Material
function gearProfileHTML(p) {
  if (!p) return '';
  if (p.user) { const a = gearActive('dart'), b = gearActive('shirt'); if (!a && !b) return ''; }
  const g = p.user ? { d: dartSpec(), s: shirtSpec() } : aiGear(p), st = dartStats(g.d);
  return `<div class="sec">Ausrüstung</div><div class="card pgear-card"><div class="pg-art">${shirtSVG(g.s, 'front')}<div>${dartArtSVG(g.d)}</div></div>
    <p class="hint nomt"><b>${esc(dartSpecText(g.d))}</b> · ${esc(DART_SHAPES[g.d.shape][0])}, Grip ${esc(DART_GRIPS[g.d.grip][0])}, Flights ${esc(DART_FLIGHTS[g.d.fl])}, Schaft ${esc(DART_SHAFT[g.d.shaft][0].toLowerCase())}</p>
    <div class="pg-stats">${st.map(([t, v]) => `<span>${t} <b>${v}</b></span>`).join('')}</div></div>`;
}
// Ausrüstungs-Seite: womit spielen die Top 10?
function topGearHTML() {
  const top = typeof ranking === 'function' ? ranking().filter(p => !p.user && !p.retired).slice(0, 10) : [];
  if (!top.length) return '';
  return `<div class="sec">Was die Top 10 spielen</div><div class="list tg-list">${top.map(p => { const g = aiGear(p); return `<div class="li" onclick="showProfile(${p.id})"><span class="kw">#${rankOf(p.id)}</span><div class="nmc"><b>${esc(p.name)}</b><small>${esc(dartSpecText(g.d))}</small></div><div class="tg-art">${dartArtSVG(g.d)}</div></div>`; }).join('')}</div>`;
}

/* ---------------- Fan-Shop: deine Designs verkaufen sich ---------------- */
// Wie gut kommt ein Design an? (fest je Design, dazu Neuheit und Bühne)
function designAppeal(kind, x) {
  const v = kind === 'dart' ? x.d : x.s;
  const r = gRng(gHash(JSON.stringify(v)))();
  let a = 0.7 + r * 0.6;
  if (kind === 'shirt') { a += v.pat !== 'plain' ? 0.12 : 0; a += v.num ? 0.05 : 0; a += new Set([v.c1, v.c2, v.c3]).size === 3 ? 0.06 : 0; }
  else { a += v.coat === 'gold' || v.coat === 'rainbow' || v.coat === 'custom' ? 0.1 : 0; a += v.eng ? 0.05 : 0; a += v.acc !== 'none' ? 0.05 : 0; }
  return a;
}
function designNovelty(x) { const age = x.wk != null ? Math.max(0, weekNo(curKw()) - x.wk) : 30; return 1 + 1.2 * Math.exp(-age / 8); }
// m = Merch-Umsatz der Woche, s = Signature-Darts-Umsatz: werden auf deine Designs verteilt; mehr Auswahl = etwas mehr Umsatz
function gearSales(m, s) {
  if (!S || !S.pro) return [m, s];
  const P = pro(); gearMig(P);
  const split = (kind, total, unitPrice) => {
    const list = gearList(kind); if (!list.length || total <= 0) return total;
    const on = kind === 'dart' ? P.dartOn : P.shirtOn;
    const w = list.map(x => designAppeal(kind, x) * designNovelty(x) * (x.id === on ? 2 : 1));
    const variety = 1 + Math.min(0.25, (list.length - 1) * 0.05);
    const tot = Math.round(total * variety), W = w.reduce((a, b) => a + b, 0);
    list.forEach((x, i) => { const rev = tot * w[i] / W; x.rev = Math.round((x.rev || 0) + rev); x.sold = (x.sold || 0) + Math.max(0, Math.round(rev / unitPrice)); x.wkRev = Math.round(rev); });
    return tot;
  };
  return [split('shirt', m, 18), split('dart', s, 22)];
}
function bestsellerHTML() {
  if (!S || !S.pro) return '';
  const all = [...gearList('shirt').map(x => ['shirt', x]), ...gearList('dart').map(x => ['dart', x])].filter(([, x]) => x.sold > 0).sort((a, b) => b[1].sold - a[1].sold);
  if (!all.length) return '';
  return `<div class="sec">Bestseller im Fan-Shop</div><div class="card bsell">${all.slice(0, 6).map(([k, x], i) => `<div class="bs-row" onclick="openLocker('${k}')"><i class="bs-rk ${i === 0 ? 'top' : ''}">${i + 1}</i><div class="bs-art ${k}">${k === 'dart' ? dartArtSVG(x.d) : shirtSVG(x.s, 'front')}</div>
    <div class="nmc"><b>${esc(k === 'dart' ? dartName(x.d) : shirtName(x))}</b><small>${x.sold.toLocaleString('de-DE')} verkauft · ${shortMoney(x.rev || 0)} Umsatz${x.wkRev ? ` · zuletzt ${money(x.wkRev)}/Woche` : ''}</small></div></div>`).join('')}
    <p class="hint">Fans kaufen deine Trikots (ab den Fan-Shirts) und Dart-Sets (sobald deine Signature-Darts im Handel sind). Was du auf der Bühne trägst und neue Designs verkaufen sich am besten, mehr Auswahl bringt etwas mehr Umsatz.</p></div>`;
}
