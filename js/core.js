/* ============================================================
   DARTS CAREER – Core: Zufall, Daten, Checkouts, KI, Match-Logik
   (kein DOM – läuft auch in Node für Tests)
   ============================================================ */

const R = {
  int: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
  pick: arr => arr[Math.floor(Math.random() * arr.length)],
  chance: p => Math.random() < p,
  normal(m = 0, s = 1) {
    let u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return m + s * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  },
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ---------------- Länder & Namen (alles fiktiv) ---------------- */
const COUNTRIES = {
  GER: { flag: '🇩🇪', name: 'Deutschland',
    first: ['Lukas','Jonas','Tobias','Florian','Max','Niklas','Kevin','Dennis','Patrick','Sven','Marco','Fabian','Timo','Jannik','Robin','Dominik'],
    last: ['Brenner','Kessler','Wolters','Hartmann','Lindner','Seidel','Krause','Vogt','Engel','Pohl','Sommer','Frey','Albers','Reuter','Kranz','Böttcher'] },
  ENG: { flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', name: 'England',
    first: ['Jack','Harry','Oliver','Tom','Danny','Callum','Ryan','Lewis','Jamie','Mark','Steve','Lee','Dean','Wayne','Craig','Ricky','Kyle','Josh','Ben','Luke'],
    last: ['Hartley','Bramwell','Fenwick','Ashdown','Coulson','Whitlock','Marsden','Kettering','Holloway','Saddler','Brimble','Thornbury','Dawlish','Rowntree','Gatley','Moxham','Pennock','Stanway','Billings','Crofton'] },
  NED: { flag: '🇳🇱', name: 'Niederlande',
    first: ['Jeroen','Bas','Niels','Sander','Thijs','Ruud','Koen','Wouter','Joost','Stefan','Dirk','Maarten','Gijs','Pim'],
    last: ['van Dijkstra','Bosman','de Waal','Hoekstra','van Leeuwen','Kuipers','Verbeek','Scholten','van der Laan','Brouwer','Mulder','Smeets','Wijnands','Roelofs'] },
  SCO: { flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', name: 'Schottland',
    first: ['Callum','Euan','Fraser','Ross','Angus','Hamish','Duncan','Gregor','Ewan','Alistair'],
    last: ['McAllister','Drummond','Kerr','Buchanan','McKinlay','Galbraith','Moffat','Strachan','Lennox','Rennie'] },
  WAL: { flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', name: 'Wales',
    first: ['Rhys','Gareth','Dafydd','Owain','Iwan','Huw','Aled','Emyr'],
    last: ['Pritchard','Bevan','Howells','Llewellyn','Prosser','Vaughan','Meredith','Griffiths'] },
  IRL: { flag: '🇮🇪', name: 'Irland',
    first: ['Sean','Ciaran','Declan','Niall','Padraig','Eoin','Cormac','Darragh'],
    last: ['Gallagher','Kinsella','Brennan','Dolan','Fitzgerald','Moloney','Rafferty','Hennessy'] },
  NIR: { flag: '🇬🇧', name: 'Nordirland',
    first: ['Conor','Shane','Aidan','Kieran','Ronan','Gavin'],
    last: ['McCann','Doherty','Quinlan','Mulgrew','Ferris','Hagan'] },
  BEL: { flag: '🇧🇪', name: 'Belgien',
    first: ['Dries','Kenny','Jelle','Wout','Pieter','Jens','Bram','Senne'],
    last: ['Vermeulen','Claes','De Smet','Peeters','Janssens','Wouters','Maes','Goossens'] },
  AUT: { flag: '🇦🇹', name: 'Österreich',
    first: ['Mathias','Stefan','Lukas','Andreas','Christoph','Bernhard'],
    last: ['Gruber','Huber','Pichler','Steiner','Moser','Leitner'] },
  POL: { flag: '🇵🇱', name: 'Polen',
    first: ['Krzysztof','Tomasz','Piotr','Kamil','Marcin','Bartosz'],
    last: ['Nowicki','Kowalczyk','Wieczorek','Zielinski','Mazur','Lewandowicz'] },
  AUS: { flag: '🇦🇺', name: 'Australien',
    first: ['Brody','Liam','Jarrod','Mitch','Corey','Tyson'],
    last: ['Whitfield','Kingsley','Barlow','Dunstan','Harcourt','McRae'] },
  USA: { flag: '🇺🇸', name: 'USA',
    first: ['Chase','Tyler','Brandon','Cody','Austin','Garrett'],
    last: ['Whitaker','Donovan','Callahan','Brooks','Sutton','Rourke'] },
  SWE: { flag: '🇸🇪', name: 'Schweden',
    first: ['Johan','Erik','Linus','Oskar','Viktor','Anton'],
    last: ['Lindqvist','Bergström','Ekholm','Sandberg','Holmgren','Wallin'] },
  JPN: { flag: '🇯🇵', name: 'Japan',
    first: ['Haruto','Ren','Sota','Yuto','Daiki','Kaito'],
    last: ['Tanabe','Morishita','Kuroda','Hasegawa','Ishikawa','Nakajima'] },
  SUI: { flag: '🇨🇭', name: 'Schweiz',
    first: ['Reto','Urs','Nico','Silvan','Jan'],
    last: ['Brunner','Zbinden','Keller','Gerber','Baumgartner'] },
  LAT: { flag: '🇱🇻', name: 'Lettland', first: ['Janis','Edgars'], last: ['Ozols','Kalnins'] },
  POR: { flag: '🇵🇹', name: 'Portugal', first: ['Tiago','Rui'], last: ['Ferreira','Costa'] },
  CZE: { flag: '🇨🇿', name: 'Tschechien', first: ['Tomas','Jakub'], last: ['Novak','Dvorak'] },
  CAN: { flag: '🇨🇦', name: 'Kanada', first: ['Logan','Owen'], last: ['Tremblay','MacLeod'] },
  NZL: { flag: '🇳🇿', name: 'Neuseeland', first: ['Tane','Riley'], last: ['Ngata','Hobbs'] },
  FRA: { flag: '🇫🇷', name: 'Frankreich', first: ['Julien','Thomas'], last: ['Moreau','Lefebvre'] },
  HUN: { flag: '🇭🇺', name: 'Ungarn', first: ['Bence','Gabor'], last: ['Nagy','Horvath'] },
  PHI: { flag: '🇵🇭', name: 'Philippinen', first: ['Paolo','Lourence'], last: ['Reyes','Santos'] },
};
// Weitere Nationen nur mit Flagge und Name (für Kaderdateien); neue Fantasie-Spieler kommen nur aus den Ländern oben mit Namenslisten
Object.assign(COUNTRIES, Object.fromEntries([
  ['DEN', '🇩🇰', 'Dänemark'], ['FIN', '🇫🇮', 'Finnland'], ['NOR', '🇳🇴', 'Norwegen'], ['ISL', '🇮🇸', 'Island'], ['ITA', '🇮🇹', 'Italien'],
  ['ESP', '🇪🇸', 'Spanien'], ['CRO', '🇭🇷', 'Kroatien'], ['SLO', '🇸🇮', 'Slowenien'], ['SVK', '🇸🇰', 'Slowakei'], ['SRB', '🇷🇸', 'Serbien'],
  ['ROU', '🇷🇴', 'Rumänien'], ['GRE', '🇬🇷', 'Griechenland'], ['TUR', '🇹🇷', 'Türkei'], ['CYP', '🇨🇾', 'Zypern'], ['MLT', '🇲🇹', 'Malta'],
  ['LTU', '🇱🇹', 'Litauen'], ['EST', '🇪🇪', 'Estland'], ['LUX', '🇱🇺', 'Luxemburg'], ['RUS', '🇷🇺', 'Russland'], ['UKR', '🇺🇦', 'Ukraine'],
  ['GIB', '🇬🇮', 'Gibraltar'], ['JER', '🇯🇪', 'Jersey'], ['GUE', '🇬🇬', 'Guernsey'], ['IOM', '🇮🇲', 'Isle of Man'],
  ['RSA', '🇿🇦', 'Südafrika'], ['KEN', '🇰🇪', 'Kenia'], ['CPV', '🇨🇻', 'Kap Verde'], ['ISR', '🇮🇱', 'Israel'], ['IND', '🇮🇳', 'Indien'],
  ['CHN', '🇨🇳', 'China'], ['HKG', '🇭🇰', 'Hongkong'], ['TPE', '🇹🇼', 'Taiwan'], ['KOR', '🇰🇷', 'Südkorea'], ['MGL', '🇲🇳', 'Mongolei'],
  ['MAS', '🇲🇾', 'Malaysia'], ['SGP', '🇸🇬', 'Singapur'], ['THA', '🇹🇭', 'Thailand'], ['BRA', '🇧🇷', 'Brasilien'], ['ARG', '🇦🇷', 'Argentinien'],
  ['SUR', '🇸🇷', 'Suriname'], ['MEX', '🇲🇽', 'Mexiko'],
].filter(([k]) => !COUNTRIES[k]).map(([k, flag, name]) => [k, { flag, name, first: [], last: [] }])));
const COUNTRY_WEIGHTS = { ENG: 26, NED: 14, GER: 10, SCO: 8, WAL: 6, IRL: 5, NIR: 4, BEL: 6, AUT: 4, POL: 4, AUS: 4, USA: 3, SWE: 3, JPN: 3, SUI: 2 };

const NICKNAMES = [
  'The Lighthouse','Hurricane Hands','Steel Viking','The Professor','Silent Storm','Double Trouble','The Surgeon',
  'Thunderbolt','The Architect','Iron Wrist','Red Fox','The Baron','Golden Arrow','Night Owl','Big Ben','The Comet',
  'The Lumberjack','Mr. Precision','The Magician','Tungsten Tiger','The Bulldozer','Lucky Seven','The Falcon',
  'Captain Treble','The Wall','Smooth Operator','The Sniper','Bullseye Bandit','The Diesel','Kingpin','The Engine',
  'Dart Vader','The Hitman','Mad Max','The Volcano','Blizzard','The Shark','Rapid Fire','The Duke','Steady Eddie',
  'Thunder Thumb','The Grinder','Checkout Charlie','The Wizard','Maverick','The Panther','Rock Solid','The Butcher',
  'Lightning','The Ghost','Big Bear','The Rocket','Treble Maker','The Chef','Nightmare','The Owl','The Matador'
];

function weightedCountry() {
  const tot = Object.values(COUNTRY_WEIGHTS).reduce((a, b) => a + b, 0);
  let r = Math.random() * tot;
  for (const [k, w] of Object.entries(COUNTRY_WEIGHTS)) { if ((r -= w) < 0) return k; }
  return 'ENG';
}
function flagOf(c) { return (COUNTRIES[c] || {}).flag || '🏳️'; }

/* ---------------- Board & Checkouts ---------------- */
const BOARD = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const IMPOSSIBLE_VISITS = new Set([163, 166, 169, 172, 173, 175, 176, 178, 179]);

function segVal(s) { if (s.m === 0) return 0; if (s.n === 25) return s.m === 2 ? 50 : 25; return s.m * s.n; }
function segLabel(s) {
  if (s.m === 0) return '0';
  if (s.n === 25) return s.m === 2 ? 'Bull' : '25';
  return (s.m === 3 ? 'T' : s.m === 2 ? 'D' : '') + s.n;
}
const SEGS = [];
for (let n = 1; n <= 20; n++) SEGS.push({ m: 1, n }, { m: 2, n }, { m: 3, n });
SEGS.push({ m: 1, n: 25 }, { m: 2, n: 25 });
/* Checkout-Wege wie bei den Profis – nach der gängigen Profi-Checkout-Tabelle:
   der erste Dart meist aufs Scoring-Triple (T20/T19), lieber D16, D20 oder D8 als krumme Doppel,
   Bull nur, wo es nicht anders geht oder der klassische Weg ist (z. B. 110: T20 Bull, 170: T20 T20 Bull).
   Gerade Reste bis 40 gehen direkt aufs Doppel, 50 aufs Bull. */
const CO_PRO3 = {
  170: 'T20 T20 Bull', 167: 'T20 T19 Bull', 164: 'T20 T18 Bull', 161: 'T20 T17 Bull', 160: 'T20 T20 D20',
  158: 'T20 T20 D19', 157: 'T20 T19 D20', 156: 'T20 T20 D18', 155: 'T20 T19 D19', 154: 'T20 T18 D20',
  153: 'T20 T19 D18', 152: 'T20 T20 D16', 151: 'T20 T17 D20', 150: 'T20 T18 D18', 149: 'T20 T19 D16',
  148: 'T20 T20 D14', 147: 'T20 T17 D18', 146: 'T20 T18 D16', 145: 'T20 T15 D20', 144: 'T20 T20 D12',
  143: 'T20 T17 D16', 142: 'T20 T14 D20', 141: 'T20 T19 D12', 140: 'T20 T20 D10', 139: 'T20 T13 D20',
  138: 'T20 T18 D12', 137: 'T20 T19 D10', 136: 'T20 T20 D8', 135: 'T20 T17 D12', 134: 'T20 T14 D16',
  133: 'T20 T19 D8', 132: 'T20 T16 D12', 131: 'T19 T14 D16', 130: 'T20 T20 D5', 129: 'T19 T16 D12',
  128: 'T18 T14 D16', 127: 'T20 T17 D8', 126: 'T19 T19 D6', 125: 'T20 T15 D10', 124: 'T20 T14 D11',
  123: 'T19 T16 D9', 122: 'T18 T18 D7', 121: 'T20 T11 D14', 120: 'T20 20 D20', 119: 'T19 T12 D13',
  118: 'T20 18 D20', 117: 'T19 20 D20', 116: 'T19 19 D20', 115: 'T20 15 D20', 114: 'T19 17 D20',
  113: 'T19 16 D20', 112: 'T20 T12 D8', 111: 'T19 14 D20', 110: 'T20 Bull', 109: 'T20 9 D20',
  108: 'T20 16 D16', 107: 'T19 Bull', 106: 'T20 T10 D8', 105: 'T20 13 D16', 104: 'T19 15 D16',
  103: 'T19 10 D18', 102: 'T20 10 D16', 101: 'T20 9 D16', 100: 'T20 D20', 99: 'T19 10 D16',
  98: 'T20 D19', 97: 'T19 D20', 96: 'T20 D18', 95: 'T19 D19', 94: 'T18 D20', 93: 'T19 D18', 92: 'T20 D16',
  91: 'T17 D20', 90: 'T20 D15', 89: 'T19 D16', 88: 'T20 D14', 87: 'T17 D18', 86: 'T18 D16', 85: 'T15 D20',
  84: 'T20 D12', 83: 'T17 D16', 82: 'T14 D20', 81: 'T19 D12', 80: 'T20 D10', 79: 'T19 D11', 78: 'T18 D12',
  77: 'T19 D10', 76: 'T20 D8', 75: 'T17 D12', 74: 'T14 D16', 73: 'T19 D8', 72: 'T16 D12', 71: 'T13 D16',
  70: 'T18 D8', 69: 'T19 D6', 68: 'T20 D4', 67: 'T17 D8', 66: 'T10 D18', 65: 'T11 D16', 64: 'T16 D8',
  63: 'T13 D12', 62: 'T10 D16', 61: 'T15 D8', 60: '20 D20', 59: '19 D20', 58: '18 D20', 57: '17 D20',
  56: '16 D20', 55: '15 D20', 54: '14 D20', 53: '13 D20', 52: '12 D20', 51: '11 D20', 50: 'Bull',
  49: '9 D20', 48: '16 D16', 47: '7 D20', 46: '6 D20', 45: '13 D16', 44: '12 D16', 43: '3 D20',
  42: '10 D16', 41: '9 D16', 39: '7 D16', 37: '5 D16', 35: '3 D16', 33: '1 D16', 31: '15 D8', 29: '13 D8',
  27: '11 D8', 25: '9 D8', 23: '7 D8', 21: '5 D8', 19: '3 D8', 17: '1 D8', 15: '7 D4', 13: '5 D4',
  11: '3 D4', 9: '1 D4', 7: '3 D2', 5: '1 D2', 3: '1 D1',
};
// Mit nur 2 Darts spielen Profis manche Reste anders: bei 61–70 so, dass ein Single noch 50 fürs Bull lässt
const CO_PRO2 = {
  110: 'T20 Bull', 107: 'T19 Bull', 104: 'T18 Bull', 101: 'T17 Bull', 90: 'T18 D18', 70: 'T20 D5', 69: 'T19 D6',
  68: 'T18 D7', 67: 'T17 D8', 66: 'T16 D9', 65: 'T15 D10', 64: 'T14 D11', 63: 'T13 D12', 62: 'T12 D13', 61: 'T11 D14',
};
function coParse(s) {
  return s.split(' ').map(t => t === 'Bull' ? { m: 2, n: 25 } : t === '25' ? { m: 1, n: 25 }
    : t[0] === 'T' ? { m: 3, n: +t.slice(1) } : t[0] === 'D' ? { m: 2, n: +t.slice(1) } : { m: 1, n: +t });
}
// Tabelle[k][r] = {route:[seg,...]} – Weg mit höchstens k Darts (null = mit k Darts nicht machbar)
const CO = (() => {
  const T = [null, [], [], []];
  for (let r = 0; r <= 170; r++) {
    const d = r === 50 ? [{ m: 2, n: 25 }] : r >= 2 && r <= 40 && r % 2 === 0 ? [{ m: 2, n: r / 2 }] : null;
    const r3 = CO_PRO3[r] ? coParse(CO_PRO3[r]) : d, r2 = CO_PRO2[r] ? coParse(CO_PRO2[r]) : r3 && r3.length <= 2 ? r3 : null;
    T[1][r] = d ? { route: d } : null; T[2][r] = r2 ? { route: r2 } : null; T[3][r] = r3 ? { route: r3 } : null;
  }
  return T;
})();
// Persönliche Wege aus der eigenen Doppel-Statistik (dd = {Doppelzahl: [Versuche, Treffer]}): nur gleich gebaute
// Profi-Wege (Triple bzw. Single + Doppel), die auf einem deutlich sichereren eigenen Doppel enden – nie übers Bull.
// Kleine Stichproben zählen wenig; ohne genug Würfe bleibt es beim Standardweg.
const CO_CACHE = {};
function personalCO(dd) {
  if (!dd) return null;
  const all = Object.values(dd), att = all.reduce((a, v) => a + v[0], 0), hit = all.reduce((a, v) => a + v[1], 0);
  const rows = Object.entries(dd).filter(([n, v]) => +n >= 1 && +n <= 20 && v[0] >= 10);
  if (att < 30 || rows.length < 2) return null;
  const mean = hit / att, q = {};
  rows.forEach(([n, v]) => { q[n] = (v[1] + 12 * mean) / (v[0] + 12); });
  const key = rows.map(([n]) => n + ':' + Math.round(q[n] * 50)).sort().join(',') + '|' + Math.round(mean * 50);
  if (CO_CACHE[key]) return CO_CACHE[key];
  const rate = n => q[n] ?? mean, same = (a, b) => a.length === b.length && a.every((s, i) => s.m === b[i].m && s.n === b[i].n);
  const alt = (route, r) => {
    if (route.length !== 2 || route[0].m === 2 || route[0].n === 25 || route[1].n === 25) return null;
    let best = null;
    for (const [n] of rows) {
      const v = r - 2 * n, x = route[0].m === 3 ? v / 3 : v;
      if (!Number.isInteger(x) || x < 1 || x > 20 || rate(n) < rate(route[1].n) + 0.06) continue;
      if (!best || rate(n) > rate(best[1].n)) best = [{ m: route[0].m, n: x }, { m: 2, n: +n }];
    }
    return best;
  };
  const T = [null, CO[1], [], []];
  for (const k of [2, 3]) for (let r = 0; r <= 170; r++) {
    const s = CO[k][r];
    let route = null;
    if (s && s.route.length === 3) { const sub = T[2][r - segVal(s.route[0])]; if (sub && sub.mine) route = [s.route[0], ...sub.route]; }
    else if (s) route = alt(s.route, r);
    T[k][r] = route && !same(route, s.route) ? { route, mine: true } : s;
  }
  return (CO_CACHE[key] = T);
}
function checkoutRoute(rem, darts = 3, T = CO) { T = T || CO; return rem >= 2 && rem <= 170 && T[darts] && T[darts][rem] ? T[darts][rem].route : null; }
function checkoutText(rem, darts = 3, T = CO) { const r = checkoutRoute(rem, darts, T); return r ? r.map(segLabel).join(' ') : ''; }
function checkoutMine(rem, darts = 3, T = null) { return !!(T && rem >= 2 && rem <= 170 && T[darts] && T[darts][rem] && T[darts][rem].mine); }
function canFinish(rem) { return !!checkoutRoute(rem, 3); }
function minDarts(rem) { for (let k = 1; k <= 3; k++) if (checkoutRoute(rem, k)) return k; return 4; }
// Welche Summen mit k Darts möglich sind (0 = daneben)
const REACH = [new Set([0])];
for (let k = 1; k <= 3; k++) { const s = new Set(); for (const a of REACH[k - 1]) for (const v of [0, ...SEGS.map(segVal)]) s.add(a + v); REACH[k] = s; }
function visitPossible(v, darts = 3) { return !!REACH[darts] && REACH[darts].has(v); }

/* ---------------- KI-Wurfmodell ---------------- */
const AVG_FUDGE = 1.11; // gleicht Verluste beim Auschecken aus, damit der Match-Average ~ Nennwert ist
function makeSkill(avg, dblBonus = 0) {
  const a = clamp(avg * AVG_FUDGE * (avg < 40 ? 1 + (40 - avg) * 0.012 : 1), 18, 125);
  const m = a / 3;
  let t = (m - 15.75) / 44.25, w = 0, z = 0;
  if (t < 0.03) { t = 0.03; w = clamp((15.75 - (m - 1.8) / 0.97) / 5.25, 0, 1); }
  if (m < 12) z = clamp(1 - m / 12, 0, 0.6); // Darts, die gar nicht punkten (Anfänger)
  t = Math.min(t, 0.62);
  const s = clamp(0.5 + 0.45 * (avg - 30) / 70, 0.45, 0.96);
  const d = clamp(0.13 + (avg - 35) * 0.0042 + dblBonus, 0.05, 0.55);
  return { avg, t, w, s, d, z };
}
function neighbor(n) { const i = BOARD.indexOf(n); return BOARD[(i + (Math.random() < 0.5 ? 1 : 19)) % 20]; }
function randSingle() { return { m: 1, n: R.int(1, 20) }; }

function throwDart(sk, tg) {
  if (sk.z && R.chance(sk.z)) return { m: 0, n: 0 };
  if (tg.n === 25) {
    if (tg.m === 2) {
      if (R.chance(sk.d * 0.6)) return { m: 2, n: 25 };
      if (R.chance(0.45)) return { m: 1, n: 25 };
      return randSingle();
    }
    if (R.chance(sk.s * 0.45)) return { m: 1, n: 25 };
    if (R.chance(0.12)) return { m: 2, n: 25 };
    return randSingle();
  }
  if (tg.m === 3) {
    if (R.chance(sk.t)) return tg;
    if (R.chance(sk.w)) return randSingle();
    return R.chance(0.75) ? { m: 1, n: tg.n } : { m: 1, n: neighbor(tg.n) };
  }
  if (sk.w > 0 && R.chance(sk.w * 0.4)) return R.chance(0.3) ? { m: 0, n: 0 } : randSingle();
  if (tg.m === 2) {
    if (R.chance(sk.d)) return tg;
    const r = Math.random();
    if (r < 0.45) return { m: 1, n: tg.n };
    if (r < 0.85) return { m: 0, n: 0 };
    return { m: 1, n: neighbor(tg.n) };
  }
  if (R.chance(sk.s)) return tg;
  return R.chance(0.25) ? { m: 3, n: tg.n } : { m: 1, n: neighbor(tg.n) };
}
function pickTarget(rem, left) {
  const r = checkoutRoute(rem, left);
  if (r) return r[0];
  const r3 = checkoutRoute(rem, 3);
  if (r3) return r3[0];
  return { m: 3, n: 20 };
}
// Eine Aufnahme (3 Darts) der KI. needIn = Double-In noch offen (Punkte zählen erst ab dem ersten Doppel)
function aiVisit(sk, rem, needIn = false) {
  let r = rem, dblAtt = 0, inHit = false;
  const darts = [];
  for (let i = 0; i < 3; i++) {
    if (needIn) {
      const hit = throwDart(sk, { m: 2, n: R.chance(0.7) ? 20 : 16 });
      darts.push(segLabel(hit));
      if (hit.m === 2) { needIn = false; inHit = true; r -= segVal(hit); }
      continue;
    }
    const tg = pickTarget(r, 3 - i);
    if (tg.m === 2 && segVal(tg) === r) dblAtt++;
    const hit = throwDart(sk, tg);
    const v = segVal(hit);
    darts.push(segLabel(hit));
    const nr = r - v;
    if (nr === 0 && hit.m === 2) return { score: rem, finished: true, dartsUsed: i + 1, dblAtt, darts, inHit };
    if (nr < 2) return { score: 0, bust: true, dblAtt, darts };
    r = nr;
  }
  return { score: rem - r, dblAtt, darts, inHit };
}
// Auswertung einzelner Darts (Dart-für-Dart-Eingabe): Aufnahme-Ergebnis + Detail-Statistik
// detail = [{m, n}], m: 0 = daneben, 1/2/3; n: 1–20 oder 25
function evalDarts(rem, detail, needIn = false) {
  let r = rem, dblAtt = 0, inHit = false;
  const dd = {}, sc = [0, 0, 0], labels = [], seg = {};
  for (let i = 0; i < detail.length; i++) {
    const d = detail[i], v = segVal(d);
    labels.push(segLabel(d)); segAdd(seg, [d]);
    if (needIn) {
      if (d.m === 2) { needIn = false; inHit = true; } else continue;
    }
    // Wurf auf ein Doppel, mit dem man auschecken könnte
    const tgt = r === 50 ? 25 : (r <= 40 && r % 2 === 0 ? r / 2 : null);
    if (tgt) { dblAtt++; dd[tgt] = dd[tgt] || [0, 0]; dd[tgt][0]++; if (d.m === 2 && d.n === tgt) dd[tgt][1]++; }
    if (r > 99) { sc[0]++; if (d.m === 3) sc[1]++; if (d.m === 3 && d.n === 20) sc[2]++; }
    const nr = r - v;
    if (nr === 0 && d.m === 2) return { score: rem, finished: true, dartsUsed: i + 1, dblAtt, darts: labels, dstat: { dd, sc, seg }, inHit, done: true };
    if (nr < 2 && !(nr === 0 && d.m === 2)) return { score: 0, bust: true, dblAtt, darts: labels, dstat: { dd, sc, seg }, done: true };
    r = nr;
  }
  return { score: rem - r, dblAtt, darts: labels, dstat: { dd, sc, seg }, inHit, done: detail.length >= 3 };
}
// Trefferbild: Zähler pro Feld (S20, T20, D20, SB = 25, DB = Bull, M = daneben)
function segKey(d) { if (!d || !d.m || !d.n) return 'M'; if (d.n === 25) return d.m === 2 ? 'DB' : 'SB'; return ['', 'S', 'D', 'T'][d.m] + d.n; }
function segAdd(into, darts) { into = into || {}; for (const d of darts || []) { const k = segKey(d); into[k] = (into[k] || 0) + 1; } return into; }
function segMerge(into, seg) { into = into || {}; for (const [k, v] of Object.entries(seg || {})) into[k] = (into[k] || 0) + v; return into; }
function mergeDd(into, dd) { for (const [k, v] of Object.entries(dd || {})) { into[k] = into[k] || [0, 0]; into[k][0] += v[0]; into[k][1] += v[1]; } return into; }

/* ---------------- Match-Logik (gemeinsam für Spieler & Simulation) ---------------- */
function newStats() {
  return { points: 0, darts: 0, f9p: 0, f9d: 0, s100: 0, s140: 0, s180: 0, coHit: 0, coAtt: 0, hiCo: 0, bestLeg: 0, legsWon: 0, nine: 0, hiScore: 0, dd: {}, sc: [0, 0, 0] };
}
// fmt: {legs: n, sets: m}  (sets=0 → nur Legs, "first to legs")
// players: Array mit 2–4 Spielern
function newMatch(players, fmt, starter = 0, start = 501) {
  const n = players.length, z = () => Array(n).fill(0);
  return {
    p: players, fmt, start, rem: Array(n).fill(start), legs: z(), sets: z(),
    legStarter: starter, setStarter: starter, turn: starter, legNo: 1,
    legDarts: z(), legVisits: z(), log: [], stats: players.map(() => newStats()),
    done: false, winner: -1, legWinners: [], inOk: Array(n).fill(!fmt.din), tw: z(),
    ms: players.map(p => p.team ? p.team.map(() => newStats()) : null) // Statistik je Teammitglied
  };
}
function newLeg(M, newSet) {
  const n = M.p.length;
  M.legNo++;
  M.rem = Array(n).fill(M.start); M.legDarts = Array(n).fill(0); M.legVisits = Array(n).fill(0); M.log = [];
  M.inOk = Array(n).fill(!M.fmt.din);
  if (newSet) { M.setStarter = (M.setStarter + 1) % n; M.legStarter = M.setStarter; }
  else M.legStarter = (M.legStarter + 1) % n;
  M.turn = M.legStarter;
}
// v: {score, bust, finished, dartsUsed, dblAtt, darts}
// Druck-Statistik: wie gut in welcher Lage? [Punkte, Aufnahmen] beim Scoring (Rest > 170), [Versuche, Treffer] aufs Doppel
function prNote(M, i, before, pts, v) {
  const st = M.stats[i], P = st.pr || (st.pr = {}), add = (k, a, b) => { const x = P[k] || (P[k] = [0, 0]); x[0] += a; x[1] += b; };
  const now = Date.now();
  if (!M.t0 || now - (M.tl || now) > 10 * 60000) M.t0 = (M.t0 || now) + (M.tl ? now - M.tl : 0);   // lange Pause zählt nicht als Spielzeit
  M.tl = now;
  if (before > 170) {
    add('all', pts, 1);
    if ((M.fmt.legs > 1 || M.fmt.sets) && isDecider(M)) add('dec', pts, 1);
    if (M.p.some((_, j) => j !== i && M.rem[j] <= 170 && canFinish(M.rem[j]))) add('of', pts, 1);
    const last = M.log[M.log.length - 1];
    if (last && last.i !== i && last.score >= 100) add('ab', pts, 1);
    add(now - M.t0 > 30 * 60000 ? 'late' : 'early', pts, 1);
  }
  const att = v.dblAtt || (v.finished ? 1 : 0);
  if (att) add(legWinsMatch(M, i) ? 'md' : 'ld', att, v.finished ? 1 : 0);
}
function prMerge(into, pr) { for (const [k, v] of Object.entries(pr || {})) { const x = into[k] || (into[k] = [0, 0]); x[0] += v[0]; x[1] += v[1]; } return into; }
function applyVisit(M, i, v) {
  const st = M.stats[i];
  const before = M.rem[i];
  const pts = v.bust ? 0 : v.score;
  if (!M.sim && !(M.p[i] && M.p[i].bot)) prNote(M, i, before, pts, v);
  const darts = v.finished ? (v.dartsUsed || 3) : 3;
  const mem = M.ms && M.ms[i] ? M.ms[i][M.tw[i] || 0] : null;
  for (const s of mem ? [st, mem] : [st]) {
    s.points += pts; s.darts += darts;
    if (M.legVisits[i] < 3) { s.f9p += pts; s.f9d += darts; }
    if (pts === 180) s.s180++; else if (pts >= 140) s.s140++; else if (pts >= 100) s.s100++;
    if (pts > s.hiScore) s.hiScore = pts;
    s.coAtt += v.dblAtt || 0;
    if (v.dstat) { s.dd = mergeDd(s.dd || {}, v.dstat.dd); s.sc = (s.sc || [0, 0, 0]).map((x, k) => x + v.dstat.sc[k]); if (v.dstat.seg) s.seg = segMerge(s.seg, v.dstat.seg); }
  }
  M.legVisits[i]++;
  if (M.fmt.din && !v.bust && (v.inHit || pts > 0)) M.inOk[i] = true;
  M.legDarts[i] += darts;
  M.rem[i] = before - pts;
  const lg = { i, score: pts, bust: !!v.bust, rem: M.rem[i], fin: !!v.finished, darts: v.darts || null };
  if (v.bp) lg.bp = v.bp;   // Kamera: genaue Stellen der Darts (für den Leg-Rückblick)
  if (M.p[i] && M.p[i].team) lg.th = String(M.p[i].team[M.tw[i] || 0].name).split(' ')[0];
  M.log.push(lg);
  const ev = { score: pts, bust: !!v.bust };
  if (v.finished) {
    st.coHit++;
    st.hiCo = Math.max(st.hiCo, pts);
    st.legsWon++;
    if (mem) { mem.coHit++; mem.hiCo = Math.max(mem.hiCo, pts); mem.legsWon++; }
    if (!st.bestLeg || M.legDarts[i] < st.bestLeg) st.bestLeg = M.legDarts[i];
    if (M.start === 501 && M.legDarts[i] <= 9) { st.nine++; ev.nine = true; } // Neun-Darter gibt es nur bei 501
    ev.leg = true; ev.legDarts = M.legDarts[i];
    M.legWinners.push(i);
    // Leg-Verlauf für die Übersicht am Matchende
    const lp = M.p.map(() => 0); for (const x of M.log) lp[x.i] += x.score;
    const LHe = { w: i, d: M.legDarts.slice(), p: lp, co: pts };
    // mit Kamera gespielt: alle Aufnahmen des Legs für den Rückblick behalten [Spieler, Rest davor, Darts, Stellen]
    if (M.log.some(x => x.bp)) LHe.vis = M.log.map(x => [x.i, x.rem + (x.bust ? 0 : x.score), x.darts || [], x.bp || 0, x.bust ? 1 : 0]);
    (M.legHist = M.legHist || []).push(LHe);
    M.legs[i]++;
    let newSet = false;
    if (M.fmt.sets) {
      if (M.legs[i] >= M.fmt.legs) {
        M.sets[i]++; ev.set = true;
        if (M.sets[i] >= M.fmt.sets) ev.match = true;
        else { M.legs = M.legs.map(() => 0); newSet = true; }
      }
    } else if (M.legs[i] >= M.fmt.legs) ev.match = true;
    if (ev.match) { M.done = true; M.winner = i; }
    else newLeg(M, newSet);
  } else {
    M.turn = (i + 1) % M.p.length;
  }
  if (M.p[i] && M.p[i].team) M.tw[i] = 1 - (M.tw[i] || 0); // Paare: Partner wirft als Nächstes
  return ev;
}
function statAvg(st) { return st.darts ? st.points / st.darts * 3 : 0; }
function statF9(st) { return st.f9d ? st.f9p / st.f9d * 3 : 0; }
function statCo(st) { return st.coAtt ? st.coHit / st.coAtt * 100 : 0; }

/* ---------------- Druck: Matchdarts, Entscheidungsleg, große Bühne ---------------- */
// Gewinnt Spieler i mit diesem Leg das Match?
function legWinsMatch(M, i) {
  const f = M.fmt;
  return f.sets ? (M.sets[i] === f.sets - 1 && M.legs[i] === f.legs - 1) : M.legs[i] === f.legs - 1;
}
// Hat Spieler i gerade Matchdarts (Rest auscheckbar, Leg entscheidet das Match)?
function onMatchDart(M, i) {
  return legWinsMatch(M, i) && !(M.fmt.din && !M.inOk[i]) && M.rem[i] <= 170 && canFinish(M.rem[i]);
}
function isDecider(M) { return M.p.every((_, j) => legWinsMatch(M, j)); }
// Druck in einer Situation: Grundwert des Turniers/der Runde + Matchdarts + Entscheidungsleg
function pressureAt(M, i, base) {
  let pr = base || 0;
  if (onMatchDart(M, i)) pr += 0.5;
  if (isDecider(M)) pr += 0.2;
  return pr;
}
// clutch: -1 (nervös) … +1 (nervenstark). Wirkt vor allem aufs Doppel, etwas aufs Scoring.
function pressSkill(sk, clutch, pr) {
  if (!pr || !clutch) return sk;
  const f = clamp(clutch, -1, 1) * pr;
  return { ...sk, d: clamp(sk.d * (1 + 0.45 * f), 0.03, 0.62), t: clamp(sk.t * (1 + 0.15 * f), 0.02, 0.66), s: clamp(sk.s * (1 + 0.04 * f), 0.3, 0.97) };
}
// Komplettes Match KI gegen KI simulieren. press = {base, c: [clutchA, clutchB]} (optional)
function simMatch(skA, skB, fmt, press) {
  const M = newMatch([{}, {}], fmt, R.chance(0.5) ? 0 : 1);
  const sk = [skA, skB];
  let guard = 0;
  while (!M.done && guard++ < 20000) {
    const i = M.turn;
    const s = press ? pressSkill(sk[i], press.c[i], pressureAt(M, i, press.base)) : sk[i];
    applyVisit(M, i, aiVisit(s, M.rem[i], M.fmt.din && !M.inOk[i]));
  }
  return M;
}
function fmtText(fmt) {
  const din = fmt.din ? ' · Double-In' : '';
  if (fmt.sets) return `First to ${fmt.sets} ${fmt.sets === 1 ? 'Set' : 'Sets'}${fmt.legs && fmt.legs !== 3 ? ` (Set: FT ${fmt.legs} Legs)` : ''}${din}`;
  return `First to ${fmt.legs} ${fmt.legs === 1 ? 'Leg' : 'Legs'}${din}`;
}
function scoreText(M, i = 0) {
  const arr = M.fmt.sets ? M.sets : M.legs;
  if (arr.length !== 2) return arr.join('–');
  return `${arr[i]}–${arr[1 - i]}`;
}

if (typeof module !== 'undefined') module.exports = { R, clamp, makeSkill, aiVisit, evalDarts, personalCO, simMatch, pressSkill, onMatchDart, pressureAt, statAvg, statCo, checkoutText, checkoutRoute, canFinish, minDarts, newMatch, applyVisit, COUNTRIES, NICKNAMES, weightedCountry };
