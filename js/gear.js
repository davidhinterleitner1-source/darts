/* ============================================================
   DARTS – Team & Ausrüstung nach Maß
   Wechselnde Coaches und Manager (alle paar Wochen neue Kandidaten) ·
   Dart-Designer (Gewicht, Länge, Wolfram, Form, Grip, Farbe, Schaft, Flights) ·
   Trikot-Designer (Farben, Muster, Kragen, Logo, Name) · Marken-Wappen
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

/* ---------------- Dart-Designer ---------------- */
const DART_MAT = { 80: { p: 60, edge: 0, t: '80 % Wolfram' }, 90: { p: 380, edge: 0.01, t: '90 % Wolfram' }, 95: { p: 800, edge: 0.015, t: '95 % Wolfram' }, 97: { p: 1400, edge: 0.02, t: '97 % Wolfram' } };
const DART_SHAPES = { straight: ['Gerade', 0], torpedo: ['Torpedo', 20], bomb: ['Bombe', 20], taper: ['Tropfen', 20] };
const DART_GRIPS = { smooth: ['Glatt', 0], ring: ['Ringe', 20], micro: ['Micro', 30], shark: ['Shark', 40] };
const DART_COATS = { silver: ['Silber', 0, ['#f4f6f8', '#9aa3ad', '#5d6670']], black: ['Schwarz', 60, ['#5a5f68', '#23262c', '#0c0d10']], gold: ['Gold', 120, ['#fff1b8', '#d6a634', '#8a6414']],
  blue: ['Titan-Blau', 80, ['#bfe0ff', '#3d7fe0', '#173f7a']], red: ['Rot', 80, ['#ffc4bd', '#e8453c', '#7c1712']], green: ['Grün', 80, ['#c3f2d4', '#24a85a', '#0f4d29']],
  purple: ['Lila', 80, ['#e2d2ff', '#8a5be0', '#3d2172']], rainbow: ['Regenbogen', 150, null] };
const DART_SHAFT = { s: ['Kurz', 34], m: ['Mittel', 46], l: ['Lang', 58] };
const DART_FLIGHTS = { std: 'Standard', slim: 'Slim', pear: 'Pear', kite: 'Kite' };
const DART_FPAT = { solid: 'Uni', split: 'Geteilt', stripe: 'Streifen', star: 'Stern', flame: 'Flamme', init: 'Initialen' };
const GEAR_COLORS = ['#16181f', '#f4f2ee', '#e8453c', '#ff7a1a', '#f0b323', '#24a85a', '#17a8a0', '#3d7fe0', '#1d3b8f', '#9b6cf2', '#e0559a', '#8a6414'];
const DART_DEF = { g: 22, len: 47, w: 80, shape: 'straight', grip: 'ring', coat: 'silver', shaft: 'm', sc: '#16181f', fl: 'std', f1: '#e8453c', f2: '#16181f', fpat: 'split', name: '' };

function dartSpec() { const P = pro(); dartMigrate(P); return Object.assign({}, DART_DEF, P.dart || {}); }
// alte Spielstände: gekaufte Profi-/Signature-Darts werden zu einem fertigen Satz
function dartMigrate(P) {
  if (P.dart !== undefined) return;
  const old = (P.equip || {}).darts, ow = P.owned || {};
  P.dart = old === 'sig' && ow['darts:sig'] ? Object.assign({}, DART_DEF, { w: 97, g: 23, coat: 'black' }) : old === 'pro' && ow['darts:pro'] ? Object.assign({}, DART_DEF, { w: 90 }) : null;
}
function dartSponsored() { return typeof activeSponsor === 'function' && !!activeSponsor('darts'); }
// Preis eines neuen Satzes: Material + Extras; nur neue Flights/Schäfte kosten wenig
function dartPrice(d, cur) {
  const barrel = x => [x.g, x.len, x.w, x.shape, x.grip, x.coat].join('|');
  if (cur && barrel(cur) === barrel(d)) return JSON.stringify(cur) === JSON.stringify(d) ? 0 : 25;
  let p = DART_MAT[d.w].p + DART_SHAPES[d.shape][1] + DART_GRIPS[d.grip][1] + DART_COATS[d.coat][1];
  if (dartSponsored()) p = Math.max(0, p - DART_MAT[90].p);
  return p;
}
function dartEdge(d) { return DART_MAT[Math.max(d.w, dartSponsored() ? 90 : 0)].edge; }
function dartName(d) { return (d.name || '').trim() || (typeof sigName === 'function' ? sigName() : 'Eigene Darts'); }
function dartSpecText(d) { return `${d.g} g · ${d.len} mm · ${d.w} % Wolfram · ${DART_SHAPES[d.shape][0]}`; }
function dartFeel(d) {
  const w = d.g <= 19 ? 'leicht – für einen schnellen, flachen Wurf' : d.g <= 24 ? 'Allround-Gewicht' : 'schwer – liegt stabil im Flug';
  const l = d.len <= 43 ? 'kompakter Barrel' : d.len <= 50 ? 'mittlere Länge' : 'langer Barrel mit viel Griffläche';
  return `${w}, ${l}, Grip ${DART_GRIPS[d.grip][0].toLowerCase()}`;
}
// fürs Ausrüstungs-System (pro.js: equipOf/eq)
function dartItem() {
  const P = pro(); dartMigrate(P);
  const d = dartSpec(), e = dartEdge(d);
  if (!P.dart) return { id: 'std', n: dartSponsored() ? 'Darts von deinem Ausrüster' : 'Standard-Darts 22 g', d: dartSponsored() ? 'Gestellt von deinem Ausrüster: Gegner spielen 1 % schwächer gegen dich.' : 'Solide Einsteiger-Darts.', edge: e };
  return { id: 'custom', n: `„${dartName(d)}“`, d: `${dartSpecText(d)}${e ? ` · Gegner spielen ${String(e * 100).replace('.', ',')} % schwächer gegen dich` : ''}`, edge: e };
}

/* ---------------- Trikot-Designer ---------------- */
const SHIRT_PAT = { plain: 'Uni', stripes: 'Streifen', hoops: 'Ringel', sash: 'Schärpe', chevron: 'Chevron', flames: 'Flammen', split: 'Geteilt', fade: 'Verlauf' };
const SHIRT_COLLAR = { polo: 'Polo', round: 'Rund', v: 'V-Ausschnitt' };
const SHIRT_LOGO = { mono: 'Monogramm', dart: 'Dart', star: 'Stern', crown: 'Krone', none: 'Keins' };
const SHIRT_DEF = { c1: '#16181f', c2: '#e8453c', c3: '#f4f2ee', pat: 'flames', collar: 'polo', sleeve: 'c1', logo: 'mono', back: '' };
function shirtSpec() { const P = pro(); shirtMigrate(P); return Object.assign({}, SHIRT_DEF, P.shirt || {}); }
function shirtMigrate(P) {
  if (P.shirt !== undefined) return;
  P.shirt = (P.equip || {}).outfit === 'stage' && (P.owned || {})['outfit:stage'] ? Object.assign({}, SHIRT_DEF) : null;
}
function shirtPrice(s) { const P = pro(); shirtMigrate(P); return P.shirt ? (JSON.stringify(Object.assign({}, SHIRT_DEF, P.shirt)) === JSON.stringify(s) ? 0 : 150) : 350; }
function shirtBack(s) { const u = U(); return ((s.back || '').trim() || u.nick || u.name.split(' ').slice(-1)[0]).toUpperCase().slice(0, 14); }
function shirtItem() {
  const P = pro(); shirtMigrate(P);
  return P.shirt ? { id: 'custom', n: 'Eigenes Bühnen-Trikot', d: 'Dein Design mit eigenem Logo: Popularität wächst 15 % schneller.', pop: 1.15 } : { id: 'std', n: 'Standard-Trikot', d: 'Noch ohne eigenes Design.' };
}
// Markenfarben = Trikotfarben
function brandColors() { const s = shirtSpec(); return [s.c1, s.c2, s.c3]; }

/* ---------------- Grafiken ---------------- */
let gUid = 0;
const gLight = c => { const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (r * 299 + g * 587 + b * 114) / 1000 > 150; };
function dartArtSVG(d, opt = {}) {
  const u = 'g' + (++gUid), L = 90 + (d.len - 38) * 3.2, R = 6.2 + (d.g - 16) * 0.33, x0 = 58, cy = 40;
  const prof = t => d.shape === 'torpedo' ? 1.12 - 0.3 * t : d.shape === 'bomb' ? 0.72 + 0.4 * Math.sin(Math.PI * t) : d.shape === 'taper' ? 0.82 + 0.3 * t : 1;
  const ends = t => Math.min(1, t / 0.06, (1 - t) / 0.06) * 0.25 + 0.75;
  const pts = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [x0 + t * L, R * prof(t) * (t < 0.06 || t > 0.94 ? ends(t) : 1)]; });
  const barrel = `M${pts.map(([x, r]) => `${x.toFixed(1)},${(cy - r).toFixed(1)}`).join(' L')} L${pts.slice().reverse().map(([x, r]) => `${x.toFixed(1)},${(cy + r).toFixed(1)}`).join(' L')}Z`;
  const co = DART_COATS[d.coat][2];
  const fillDef = co ? `<linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${co[0]}"/><stop offset=".45" stop-color="${co[1]}"/><stop offset="1" stop-color="${co[2]}"/></linearGradient>`
    : `<linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8453c"/><stop offset=".25" stop-color="#f0b323"/><stop offset=".5" stop-color="#24a85a"/><stop offset=".75" stop-color="#3d7fe0"/><stop offset="1" stop-color="#9b6cf2"/></linearGradient>`;
  let grip = '';
  const gx0 = x0 + L * 0.18, gx1 = x0 + L * 0.82;
  if (d.grip === 'ring') for (let x = gx0; x < gx1; x += 6) grip += `<rect x="${x.toFixed(1)}" y="${cy - 20}" width="2.2" height="40"/>`;
  if (d.grip === 'micro') for (let x = gx0; x < gx1; x += 2.6) grip += `<rect x="${x.toFixed(1)}" y="${cy - 20}" width=".9" height="40"/>`;
  if (d.grip === 'shark') for (let x = gx0; x < gx1; x += 8) grip += `<path d="M${x.toFixed(1)} ${cy - 20}l5 20-5 20h2.4l5-20-5-20z"/>`;
  const sh = DART_SHAFT[d.shaft][1], xs = x0 + L, xf = xs + sh;
  // Flight: zwei Flügel (oben/unten), Form nach Typ
  const fw = { std: [44, 30], slim: [48, 16], pear: [40, 26], kite: [46, 30] }[d.fl];
  const wing = s => d.fl === 'pear' ? `M${xf - 32} ${cy}C${xf - 20} ${cy + s * 6} ${xf - 6} ${cy + s * fw[1]} ${xf + 8} ${cy + s * fw[1]}L${xf + 8} ${cy}Z`
    : d.fl === 'kite' ? `M${xf - 34} ${cy}L${xf - 6} ${cy + s * fw[1]}L${xf + 10} ${cy + s * fw[1] * 0.75}L${xf + 10} ${cy}Z`
      : `M${xf - fw[0] + 8} ${cy}L${xf - 8} ${cy + s * fw[1]}L${xf + 8} ${cy + s * fw[1]}L${xf + 8} ${cy}Z`;
  const fx0 = xf - fw[0], fpat = (() => {
    const c2 = d.f2;
    if (d.fpat === 'split') return `<rect x="${fx0}" y="${cy - 40}" width="${fw[0] / 2 + 8}" height="80" fill="${c2}"/>`;
    if (d.fpat === 'stripe') return [0, 1, 2].map(i => `<rect x="${fx0 + 6 + i * 13}" y="${cy - 40}" width="5" height="80" fill="${c2}"/>`).join('');
    if (d.fpat === 'star') return [-1, 1].map(s => `<path transform="translate(${xf - 10} ${cy + s * fw[1] * 0.52}) scale(.6)" d="M0-12l3.5 7.6 8.3.9-6.2 5.6 1.8 8.2L0 6.1l-7.4 4.2 1.8-8.2-6.2-5.6 8.3-.9z" fill="${c2}"/>`).join('');
    if (d.fpat === 'flame') return [-1, 1].map(s => `<path d="M${fx0} ${cy}C${fx0 + 12} ${cy + s * 4} ${fx0 + 14} ${cy + s * 16} ${fx0 + 24} ${cy + s * 12}C${fx0 + 22} ${cy + s * 22} ${fx0 + 34} ${cy + s * 24} ${xf + 8} ${cy + s * 30}L${xf + 8} ${cy}Z" fill="${c2}"/>`).join('');
    if (d.fpat === 'init') return [-1, 1].map(s => `<text x="${xf - 8}" y="${cy + s * fw[1] * 0.5 + 4}" text-anchor="middle" font-size="12" font-weight="800" font-family="Arial" fill="${c2}">${esc(initials(U().name))}</text>`).join('');
    return '';
  })();
  const w = opt.w || 340;
  return `<svg class="dart-svg" viewBox="0 0 ${(xf + 14).toFixed(0)} 80" width="${w}" aria-hidden="true"><defs>${fillDef}
    <linearGradient id="${u}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f8fa"/><stop offset=".5" stop-color="#a7afb8"/><stop offset="1" stop-color="#59616b"/></linearGradient>
    <clipPath id="${u}c"><path d="${barrel}"/></clipPath><clipPath id="${u}f"><path d="${wing(-1)}"/><path d="${wing(1)}"/></clipPath></defs>
    <path d="M4 ${cy}L${x0 + 2} ${cy - 2.6}L${x0 + 2} ${cy + 2.6}Z" fill="url(#${u}p)"/>
    <g clip-path="url(#${u}f)"><rect x="${fx0}" y="${cy - 40}" width="${fw[0] + 20}" height="80" fill="${d.f1}"/>${fpat}</g>
    <path d="${wing(-1)}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width=".8"/><path d="${wing(1)}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width=".8"/>
    <rect x="${xs - 2}" y="${cy - 3.4}" width="${sh + 4}" height="6.8" rx="2" fill="${d.sc}" stroke="rgba(0,0,0,.4)" stroke-width=".6"/>
    <rect x="${xs + sh * 0.15}" y="${cy - 2.2}" width="${sh * 0.7}" height="1.4" rx=".7" fill="#fff" opacity=".22"/>
    <path d="${barrel}" fill="url(#${u}b)"/><g clip-path="url(#${u}c)" fill="rgba(0,0,0,.32)">${grip}</g>
    <path d="${barrel}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width=".7"/>
    <path d="M${x0 + L * 0.08} ${cy - R * 0.55}H${x0 + L * 0.92}" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".35"/></svg>`;
}
function shirtSVG(s, side = 'front', opt = {}) {
  const u = 's' + (++gUid), body = 'M30 14 L46 8 Q60 15 74 8 L90 14 L114 30 L104 52 L92 46 L92 124 Q60 129 28 124 L28 46 L16 52 L6 30 Z';
  const torso = 'M28 20 L92 20 L92 124 Q60 129 28 124 Z';
  const sl = s.sleeve === 'c2' ? s.c2 : s.c1, c1 = s.c1, c2 = s.c2, c3 = s.c3;
  const pat = {
    plain: '', fade: `<rect x="0" y="0" width="120" height="130" fill="url(#${u}g)"/>`,
    stripes: [34, 50, 66, 82].map(x => `<rect x="${x}" y="0" width="7" height="130" fill="${c2}"/>`).join(''),
    hoops: [34, 58, 82, 106].map(y => `<rect x="0" y="${y}" width="120" height="11" fill="${c2}"/>`).join(''),
    sash: `<path d="M18 30 L44 18 L104 118 L78 130 Z" fill="${c2}"/>`,
    chevron: `<path d="M20 52 L60 78 L100 52 L100 70 L60 96 L20 70 Z" fill="${c2}"/>`,
    flames: `<path d="M20 130 L20 92 C28 100 30 82 36 72 C38 86 44 90 46 80 C50 66 56 62 56 50 C64 62 62 78 70 82 C72 72 78 68 80 58 C86 70 84 86 90 92 C94 86 98 90 100 96 L100 130 Z" fill="${c2}"/><path d="M28 130 L28 108 C34 112 36 100 40 94 C44 104 48 104 50 96 C54 88 58 86 60 78 C64 88 64 98 70 100 C74 94 76 90 78 84 C82 94 82 104 86 108 L92 104 L92 130 Z" fill="${c3}" opacity=".55"/>`,
    split: `<rect x="60" y="0" width="60" height="130" fill="${c2}"/>`,
  }[s.pat] || '';
  const collar = s.collar === 'polo' ? `<path d="M46 8 Q60 15 74 8 L72 24 L60 30 L48 24 Z" fill="${c2}" stroke="rgba(0,0,0,.25)" stroke-width=".6"/><path d="M60 30 L60 44" stroke="${c3}" stroke-width="1.4"/><circle cx="60" cy="36" r="1.1" fill="${c3}"/><circle cx="60" cy="41" r="1.1" fill="${c3}"/>`
    : s.collar === 'v' ? `<path d="M46 8 Q60 15 74 8 L60 30 Z" fill="${side === 'front' ? 'rgba(0,0,0,.45)' : c2}"/><path d="M46 8 L60 30 L74 8" fill="none" stroke="${c2}" stroke-width="3"/>`
      : `<path d="M46 8 Q60 18 74 8" fill="none" stroke="${c2}" stroke-width="4"/>`;
  const ink = gLight(c1) && s.pat !== 'split' ? '#16181f' : '#ffffff';
  const logoMark = (x, y, k) => {
    const lg = s.logo;
    if (lg === 'none') return '';
    const inner = lg === 'mono' ? `<text x="0" y="3.6" text-anchor="middle" font-size="9.5" font-weight="800" font-family="Arial" fill="${c1}">${esc(initials(U().name))}</text>`
      : lg === 'dart' ? `<path d="M-6 5L4-5M2-6l3 0 0 3M-6 5l-1.5 1.5" stroke="${c1}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
        : lg === 'star' ? `<path transform="scale(.55)" d="M0-12l3.5 7.6 8.3.9-6.2 5.6 1.8 8.2L0 6.1l-7.4 4.2 1.8-8.2-6.2-5.6 8.3-.9z" fill="${c1}"/>`
          : `<path d="M-6 4L-6-3L-3 0L0-5L3 0L6-3L6 4Z" fill="${c1}"/>`;
    return `<g transform="translate(${x} ${y}) scale(${k})"><circle r="8.5" fill="${c3}" stroke="${c2}" stroke-width="1.6"/>${inner}</g>`;
  };
  const front = side === 'front' ? `${logoMark(42, 46, 1)}<rect x="66" y="40" width="18" height="7" rx="1.5" fill="${c3}" opacity=".85"/><rect x="66" y="50" width="12" height="4" rx="1" fill="${c3}" opacity=".5"/>`
    : `<text x="60" y="44" text-anchor="middle" font-size="${shirtBack(s).length > 9 ? 9 : 11.5}" font-weight="800" letter-spacing=".6" font-family="Arial" fill="${ink}" stroke="rgba(0,0,0,.25)" stroke-width=".3">${esc(shirtBack(s))}</text>${logoMark(60, 76, 1.9)}`;
  return `<svg class="shirt-svg" viewBox="0 0 120 130" width="${opt.w || 120}" aria-hidden="true"><defs><clipPath id="${u}c"><path d="${torso}"/></clipPath>
    <linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
    <linearGradient id="${u}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".5" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient></defs>
    <path d="${body}" fill="${sl}" stroke="rgba(0,0,0,.35)" stroke-width=".8"/>
    <g clip-path="url(#${u}c)"><rect x="0" y="0" width="120" height="130" fill="${c1}"/>${pat}</g>
    <path d="M16 52 L6 30 L12 27 L22 49 Z" fill="${c2}" opacity=".9"/><path d="M104 52 L114 30 L108 27 L98 49 Z" fill="${c2}" opacity=".9"/>
    ${collar}${front}<path d="${body}" fill="url(#${u}s)"/><path d="${body}" fill="none" stroke="rgba(0,0,0,.4)" stroke-width=".8"/></svg>`;
}
// Marken-Wappen: Schild in den Trikotfarben mit Initialen
function brandBadgeSVG(size = 56) {
  const [c1, c2, c3] = brandColors(), u = 'b' + (++gUid);
  return `<svg class="brand-badge" viewBox="0 0 64 72" width="${size}" height="${size * 72 / 64}" aria-hidden="true"><defs><linearGradient id="${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient></defs>
    <path d="M32 2 L60 12 L58 40 Q54 60 32 70 Q10 60 6 40 L4 12 Z" fill="url(#${u})" stroke="${c3}" stroke-width="2.4"/>
    <path d="M32 9 L53 16.5 L51.5 39 Q48.5 54 32 62 Q15.5 54 12.5 39 L11 16.5 Z" fill="none" stroke="${c3}" stroke-opacity=".45" stroke-width="1"/>
    <text x="32" y="44" text-anchor="middle" font-size="22" font-weight="800" font-family="Arial" fill="${c3}">${esc(initials(U().name))}</text></svg>`;
}

/* ---------------- Designer (Blatt von unten) ---------------- */
let GD = null;   // { kind: 'dart' | 'shirt', v: Entwurf }
function gdSeg(k, opts, cur) { return `<div class="gd-seg" data-k="${k}">${Object.entries(opts).map(([v, t]) => `<button class="${String(cur) === v ? 'on' : ''}" onclick="gdSet('${k}','${v}',this)">${esc(Array.isArray(t) ? t[0] : t)}</button>`).join('')}</div>`; }
function gdSw(k, cur) { return `<div class="gd-sw" data-k="${k}">${GEAR_COLORS.map(c => `<button class="${cur === c ? 'on' : ''}" style="--c:${c}" aria-label="Farbe ${c}" onclick="gdSet('${k}','${c}',this)"></button>`).join('')}</div>`; }
function gdRow(t, inner, val) { return `<div class="gd-row"><div class="gd-l"><span>${t}</span>${val != null ? `<b id="gdv_${val[0]}">${val[1]}</b>` : ''}</div>${inner}</div>`; }
function openDartDesigner() {
  GD = { kind: 'dart', v: dartSpec() };
  const d = GD.v;
  modal(`<div class="gd"><div class="gd-head"><span class="kicker">Ausrüstung</span><h2>Darts gestalten</h2></div>
    <div class="gd-prev dart" id="gd-prev"></div><div class="gd-info" id="gd-info"></div>
    <div class="gd-body">
      ${gdRow('Name', `<input class="gd-name" maxlength="22" value="${esc(d.name)}" placeholder="${esc(typeof sigName === 'function' ? sigName() : 'Meine Darts')}" oninput="gdSet('name',this.value)">`)}
      ${gdRow('Gewicht', `<input type="range" min="16" max="32" step="1" value="${d.g}" oninput="gdSet('g',+this.value)">`, ['g', d.g + ' g'])}
      ${gdRow('Barrel-Länge', `<input type="range" min="38" max="56" step="1" value="${d.len}" oninput="gdSet('len',+this.value)">`, ['len', d.len + ' mm'])}
      ${gdRow('Material', gdSeg('w', Object.fromEntries(Object.keys(DART_MAT).map(k => [k, k + ' %'])), d.w))}
      ${gdRow('Form', gdSeg('shape', DART_SHAPES, d.shape))}
      ${gdRow('Grip', gdSeg('grip', DART_GRIPS, d.grip))}
      ${gdRow('Beschichtung', `<div class="gd-coat" data-k="coat">${Object.entries(DART_COATS).map(([k, c]) => `<button class="${d.coat === k ? 'on' : ''}" style="--c:${c[2] ? c[2][1] : 'conic-gradient(#e8453c,#f0b323,#24a85a,#3d7fe0,#9b6cf2,#e8453c)'}" onclick="gdSet('coat','${k}',this)"><i></i>${esc(c[0])}</button>`).join('')}</div>`)}
      ${gdRow('Schaft', gdSeg('shaft', DART_SHAFT, d.shaft) + gdSw('sc', d.sc))}
      ${gdRow('Flight-Form', gdSeg('fl', DART_FLIGHTS, d.fl))}
      ${gdRow('Flight-Muster', gdSeg('fpat', DART_FPAT, d.fpat))}
      ${gdRow('Flight-Farbe 1', gdSw('f1', d.f1))}
      ${gdRow('Flight-Farbe 2', gdSw('f2', d.f2))}
    </div>
    <div class="gd-foot"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" id="gd-go" onclick="gdOrder()"></button></div></div>`);
  gdUpdate();
}
function openShirtDesigner() {
  GD = { kind: 'shirt', v: shirtSpec() };
  const s = GD.v, u = U();
  modal(`<div class="gd"><div class="gd-head"><span class="kicker">Ausrüstung</span><h2>Trikot gestalten</h2></div>
    <div class="gd-prev shirt" id="gd-prev"></div><div class="gd-info" id="gd-info"></div>
    <div class="gd-body">
      ${gdRow('Grundfarbe', gdSw('c1', s.c1))}
      ${gdRow('Zweitfarbe', gdSw('c2', s.c2))}
      ${gdRow('Akzent', gdSw('c3', s.c3))}
      ${gdRow('Muster', gdSeg('pat', SHIRT_PAT, s.pat))}
      ${gdRow('Kragen', gdSeg('collar', SHIRT_COLLAR, s.collar))}
      ${gdRow('Ärmel', gdSeg('sleeve', { c1: 'Grundfarbe', c2: 'Zweitfarbe' }, s.sleeve))}
      ${gdRow('Logo', gdSeg('logo', SHIRT_LOGO, s.logo))}
      ${gdRow('Name auf dem Rücken', `<input class="gd-name" maxlength="14" value="${esc(s.back)}" placeholder="${esc((u.nick || u.name.split(' ').slice(-1)[0]).toUpperCase())}" oninput="gdSet('back',this.value)">`)}
    </div>
    <div class="gd-foot"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" id="gd-go" onclick="gdOrder()"></button></div></div>`);
  gdUpdate();
}
function gdSet(k, v, el) {
  if (!GD) return;
  GD.v[k] = k === 'w' ? +v : v;
  if (el && el.parentNode) [...el.parentNode.children].forEach(b => b.classList.toggle('on', b === el));
  gdUpdate();
}
function gdUpdate() {
  if (!GD) return;
  const v = GD.v, prev = $('#gd-prev'), info = $('#gd-info'), go = $('#gd-go');
  if (!prev) return;
  if (GD.kind === 'dart') {
    const P = pro(), price = dartPrice(v, P.dart ? Object.assign({}, DART_DEF, P.dart) : null), e = dartEdge(v);
    prev.innerHTML = dartArtSVG(v);
    const g = $('#gdv_g'), l = $('#gdv_len'); if (g) g.textContent = v.g + ' g'; if (l) l.textContent = v.len + ' mm';
    info.innerHTML = `<b>${esc(dartName(v))}</b><span>${esc(dartFeel(v))}</span><span class="${e ? 'gd-eff' : ''}">${e ? `${ic('target', 13)} Gegner spielen ${String(e * 100).replace('.', ',')} % schwächer gegen dich` : 'Material ohne Vorteil – ab 90 % Wolfram spielen Gegner schwächer gegen dich'}${dartSponsored() ? ' · 90 % Wolfram zahlt dein Ausrüster' : ''}</span>`;
    go.textContent = !P.dart || price ? `Bestellen · ${price ? money(price) : 'gratis'}` : 'Übernehmen';
  } else {
    const price = shirtPrice(v);
    prev.innerHTML = `${shirtSVG(v, 'front', { w: 132 })}${shirtSVG(v, 'back', { w: 132 })}`;
    info.innerHTML = `<b>Vorne · Hinten</b><span class="gd-eff">${ic('star', 13)} Eigenes Bühnen-Trikot: Popularität wächst 15 % schneller · deine Farben werden zu Markenfarben</span>`;
    go.textContent = price ? `Produzieren · ${money(price)}` : 'Übernehmen';
  }
}
function gdOrder() {
  if (!GD) return;
  const P = pro(), v = Object.assign({}, GD.v);
  if (GD.kind === 'dart') {
    const cur = P.dart ? Object.assign({}, DART_DEF, P.dart) : null, price = dartPrice(v, cur);
    if (price && S.money < price) return toast(`Dafür fehlen dir ${money(price - S.money)}`);
    if (price) book(`Darts nach Maß: ${dartName(v)}`, -price);
    const first = !cur;
    v.name = (v.name || '').trim();
    P.dart = v; P.equip.darts = 'custom';
    if (price && typeof feedPost === 'function') feedPost({ k: 'me', text: first ? `Meine neuen Darts sind da: ${v.g} Gramm, ${v.w} % Wolfram, ganz nach meinem Geschmack. Jetzt wird trainiert!` : `Neues Setup: ${dartSpecText(v)}. Mal sehen, was das bringt.` });
    toast(price ? `Neue Darts: ${esc(dartName(v))}` : 'Darts übernommen');
  } else {
    const price = shirtPrice(v);
    if (price && S.money < price) return toast(`Dafür fehlen dir ${money(price - S.money)}`);
    if (price) book('Bühnen-Trikot nach eigenem Design', -price);
    const first = !P.shirt;
    v.back = (v.back || '').trim();
    P.shirt = v; P.equip.outfit = 'custom';
    if (price && typeof feedPost === 'function') feedPost({ k: 'me', text: first ? 'Mein eigenes Bühnen-Trikot ist fertig! Wie gefällt es euch?' : 'Neuer Look für die Bühne – frisch aus der Produktion.', boost: first ? 1 : 0.5 });
    toast(price ? 'Dein Trikot ist produziert' : 'Trikot übernommen');
  }
  GD = null; save(); closeModal(); renderHub();
}

/* ---------------- Karten für Profi & Eigene Marke ---------------- */
function gearCardsHTML() {
  const d = dartSpec(), P = pro(), di = dartItem(), si = shirtItem(), s = shirtSpec();
  return `<div class="gear-grid">
    <button class="gear-card" onclick="openDartDesigner()"><span class="kicker">Darts</span><div class="gc-art dart">${dartArtSVG(d, { w: 300 })}</div>
      <b>${esc(P.dart ? dartName(d) : di.n)}</b><small>${esc(P.dart ? dartSpecText(d) : di.d)}</small>${di.edge ? `<em>Gegner −${String(di.edge * 100).replace('.', ',')} %</em>` : ''}<span class="gc-go">${ic('edit', 14)} Gestalten</span></button>
    <button class="gear-card" onclick="openShirtDesigner()"><span class="kicker">Trikot</span><div class="gc-art shirt">${shirtSVG(s, 'front', { w: 92 })}${shirtSVG(s, 'back', { w: 92 })}</div>
      <b>${esc(si.n)}</b><small>${esc(si.d)}</small>${si.pop ? '<em>Popularität +15 %</em>' : ''}<span class="gc-go">${ic('edit', 14)} Gestalten</span></button></div>`;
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
