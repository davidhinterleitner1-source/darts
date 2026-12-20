/* ============================================================
   DARTS CAREER – Karrieremodus
   Speicherplätze, Kalender (KW/Datum), Turniere, Elite League,
   Grand-Slam-Gruppen, Ranglisten, Saisonwechsel, Erfolge
   ============================================================ */

const SLOT_COUNT = 3;
const SLOT_KEY = n => 'dartsCareer_slot' + n;
const META_KEY = 'dartsCareer_meta';
const PHOTO_KEY = 'dartsCareer_photos';
const LIVE_SLOT = n => 'dartsCareer_live' + n;   // laufendes Karriere-Match (klein, nach jeder Aufnahme)
let S = null;       // geladener Spielstand
let SLOT = null;    // Nummer des geladenen Speicherplatzes
let PHOTOS = {};    // Fotos: 'p<pid>' = Profile, 'c<slot>_<id>' = Karriere-Spieler

function loadPhotos() { try { PHOTOS = JSON.parse(kvGet(PHOTO_KEY) || '{}'); } catch (e) { PHOTOS = {}; } }
function savePhotos() { try { kvSet(PHOTO_KEY, JSON.stringify(PHOTOS)); return true; } catch (e) { return false; } }
const ck = id => 'c' + SLOT + '_' + id;

/* ---------------- Turnier-Typen ----------------
   fmt: von hinten gezählt → [Finale, Halbfinale, Viertelfinale, ... (Rest)]
   prize: [Sieger, Finale, HF, VF, L16, L32, L64, L128]                       */
const EV = {
  qs:        { label: 'Q-School', tier: 'Q-School', fmt: [6, 5], prize: [] },
  ct:        { label: 'Challenge Tour', tier: 'Challenge Tour', fmt: [6, 5], prize: [3000, 1500, 800, 500, 300, 150, 0] },
  pc:        { label: 'Players Series', tier: 'Players Series', fmt: [8, 7, 6], prize: [15000, 10000, 6500, 5000, 3000, 2500, 1500, 0] },
  et:        { label: 'Euro Tour', tier: 'Euro Tour', fmt: [8, 7, 6], prize: [35000, 15000, 10000, 8000, 5000, 3000, 2000] },
  open:      { label: 'Open Cup', tier: 'Major', fmt: [11, 10, 10, 10, 6], prize: [120000, 50000, 30000, 15000, 10000, 6500, 4000, 2500], major: true },
  masters:   { label: 'Masters', tier: 'Einladung', fmt: [11, 10, 10, 6], prize: [65000, 30000, 20000, 12500, 7500], major: true, ranking: false },
  pl:        { label: 'Elite League', tier: 'Elite League', fmt: [6], prize: [10000], ranking: false },
  plo:       { label: 'Elite League Play-offs', tier: 'Elite League', fmt: [11, 10], prize: [350000, 175000, 125000], ranking: false, major: true },
  matchplay: { label: 'Matchplay', tier: 'Major', fmt: [18, 17, 16, 11, 10], prize: [800000, 400000, 200000, 100000, 50000, 35000], major: true },
  gp:        { label: 'Grand Prix', tier: 'Major', fmt: [5, 4, 3, 3, 2], sets: true, setLegs: 2, din: true, prize: [120000, 60000, 40000, 25000, 15000, 10000], major: true },
  ec:        { label: 'Euro Championship', tier: 'Major', fmt: [11, 11, 10, 10, 6], prize: [120000, 60000, 32000, 25000, 15000, 10000], major: true },
  gs:        { label: 'Grand Slam', tier: 'Major', fmt: [18, 16, 16], groupFmt: 5, prize: [150000, 70000, 40000, 25000, 12500], major: true },
  finals:    { label: 'Series Finals', tier: 'Major', fmt: [11, 10, 10, 10, 6, 6], prize: [120000, 60000, 30000, 20000, 10000, 7500, 5000], major: true },
  dt:        { label: 'Development Tour', tier: 'Development', fmt: [5, 4], prize: [2000, 1000, 600, 400, 250, 150, 0], ranking: false },
  ws:        { label: 'Global Series', tier: 'Global Series', fmt: [8, 7, 6], prize: [60000, 30000, 15000, 8000, 4000], ranking: false },
  wsf:       { label: 'Global Series Finals', tier: 'Global Series', fmt: [11, 10, 10, 6, 6], prize: [100000, 50000, 30000, 20000, 10000, 5000], ranking: false },
  wcup:      { label: 'Nations Cup', tier: 'Nations Cup', fmt: [5, 4, 4, 4, 4], prize: [100000, 50000, 30000, 20000, 10000, 6000], ranking: false, team: true },
  wc:        { label: 'Weltmeisterschaft', tier: 'WM', fmt: [7, 6, 5, 4, 4, 3, 3], sets: true, prize: [1000000, 400000, 200000, 100000, 60000, 35000, 25000, 15000], major: true },
};
// Koordinaten der Spielorte und möglichen Wohnorte [Breite, Länge, Land]
const CITY = {
  'Wigan': [53.545, -2.632, 'ENG'], 'Barnsley': [53.552, -1.479, 'ENG'], 'Leicester': [52.637, -1.135, 'ENG'], 'Milton Keynes': [52.04, -0.76, 'ENG'],
  'Hildesheim': [52.15, 9.95, 'GER'], 'Minehead': [51.204, -3.479, 'ENG'], 'Blackpool': [53.817, -3.035, 'ENG'], 'Dortmund': [51.514, 7.468, 'GER'],
  'Wolverhampton': [52.587, -2.129, 'ENG'], 'London': [51.507, -0.128, 'ENG'], 'Belfast': [54.597, -5.93, 'NIR'], 'Glasgow': [55.864, -4.252, 'SCO'],
  'Cardiff': [51.48, -3.18, 'WAL'], 'Exeter': [50.718, -3.534, 'ENG'], 'Nottingham': [52.954, -1.158, 'ENG'], 'Brighton': [50.822, -0.137, 'ENG'],
  'Dublin': [53.35, -6.26, 'IRL'], 'Liverpool': [53.408, -2.991, 'ENG'], 'Newcastle': [54.978, -1.617, 'ENG'], 'Leeds': [53.8, -1.549, 'ENG'],
  'Berlin': [52.52, 13.405, 'GER'], 'Rotterdam': [51.924, 4.478, 'NED'], 'Manchester': [53.481, -2.243, 'ENG'], 'Aberdeen': [57.15, -2.094, 'SCO'],
  'Sheffield': [53.381, -1.47, 'ENG'], 'Birmingham': [52.486, -1.89, 'ENG'], 'Düsseldorf': [51.227, 6.773, 'GER'], 'Rostock': [54.092, 12.099, 'GER'],
  'Innsbruck': [47.269, 11.404, 'AUT'], 'Antwerpen': [51.219, 4.402, 'BEL'], 'Wien': [48.208, 16.373, 'AUT'], 'Prag': [50.075, 14.437, 'CZE'],
  'Hamburg': [53.551, 9.993, 'GER'], 'Bremen': [53.079, 8.801, 'GER'], 'Essen': [51.455, 7.011, 'GER'], 'Graz': [47.07, 15.439, 'AUT'],
  'Maastricht': [50.851, 5.69, 'NED'], 'Dresden': [51.05, 13.737, 'GER'],
  'München': [48.137, 11.575, 'GER'], 'Frankfurt': [50.11, 8.682, 'GER'], 'Köln': [50.937, 6.96, 'GER'], 'Stuttgart': [48.775, 9.182, 'GER'],
  'Leipzig': [51.34, 12.375, 'GER'], 'Hannover': [52.375, 9.732, 'GER'], 'Nürnberg': [49.452, 11.077, 'GER'], 'Salzburg': [47.809, 13.055, 'AUT'],
  'Linz': [48.306, 14.286, 'AUT'], 'Klagenfurt': [46.624, 14.308, 'AUT'], 'St. Pölten': [48.204, 15.626, 'AUT'], 'Bregenz': [47.503, 9.747, 'AUT'],
  'Zürich': [47.377, 8.541, 'SUI'], 'Bern': [46.948, 7.447, 'SUI'], 'Basel': [47.56, 7.59, 'SUI'], 'Amsterdam': [52.368, 4.904, 'NED'], 'Brüssel': [50.85, 4.352, 'BEL'],
  'Warschau': [52.23, 21.012, 'POL'], 'Stockholm': [59.329, 18.069, 'SWE'], 'Riga': [56.949, 24.105, 'LAT'], 'Lissabon': [38.722, -9.139, 'POR'],
  'Paris': [48.857, 2.352, 'FRA'], 'Budapest': [47.498, 19.04, 'HUN'], 'Edinburgh': [55.953, -3.188, 'SCO'], 'Swansea': [51.621, -3.944, 'WAL'],
  'New York': [40.713, -74.006, 'USA'], 'Toronto': [43.653, -79.383, 'CAN'], 'Sydney': [-33.869, 151.209, 'AUS'], 'Auckland': [-36.848, 174.763, 'NZL'],
  'Tokio': [35.68, 139.69, 'JPN'], 'Manila': [14.6, 120.98, 'PHI'], 'Manama': [26.224, 50.588, 'BHR'],
};
const CAPITAL = { GER: 'Berlin', AUT: 'Wien', SUI: 'Zürich', ENG: 'London', SCO: 'Glasgow', WAL: 'Cardiff', NIR: 'Belfast', IRL: 'Dublin', NED: 'Amsterdam',
  BEL: 'Brüssel', POL: 'Warschau', SWE: 'Stockholm', LAT: 'Riga', POR: 'Lissabon', CZE: 'Prag', FRA: 'Paris', HUN: 'Budapest', USA: 'New York', CAN: 'Toronto',
  AUS: 'Sydney', NZL: 'Auckland', JPN: 'Tokio', PHI: 'Manila' };
const UK_IE = ['ENG', 'SCO', 'WAL', 'NIR', 'IRL'];
function distKm(a, b) {
  const R_ = 6371, toR = x => x * Math.PI / 180;
  const dLa = toR(b[0] - a[0]), dLo = toR(b[1] - a[1]);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(toR(a[0])) * Math.cos(toR(b[0])) * Math.sin(dLo / 2) ** 2;
  return 2 * R_ * Math.asin(Math.sqrt(h));
}
function homeCity() {
  const h = S && S.user && S.user.home;
  if (h && CITY[h]) return h;
  return CAPITAL[(S && S.players && S.players[0] && S.players[0].country) || (S && S.user && S.user.country) || 'GER'] || 'London';
}
function hotelPrice(city) { return city === 'London' ? 185 : CITY[city] && UK_IE.includes(CITY[city][2]) ? 95 : 110; }
// Reiseplan für ein Turnier ab deinem Wohnort
function travelPlan(ev) {
  if (['pl', 'plo', 'masters', 'ws', 'wsf', 'wcup'].includes(ev.type)) return { items: [], total: 0, note: 'Reise & Hotel zahlt der Veranstalter' };
  const from = homeCity(), to = ev.city;
  const items = [];
  if (ev.type === 'qs') items.push(['Startgeld Q-School', 450]);
  if (ev.type === 'pub') items.push(['Startgeld Kneipenliga', 10]);
  if (ev.type === 'am') items.push(['Startgeld Amateur Open', 40]);
  if (!CITY[from] || !CITY[to]) return { items, total: items.reduce((a, x) => a + x[1], 0) };
  const d = distKm(CITY[from], CITY[to]);
  const sameTrip = S.lastTrip && S.lastTrip.y === seasonYear() && S.lastTrip.city === to && S.lastTrip.idx === S.calendar.indexOf(ev) - 1;
  if (d < 40) items.push(['Anfahrt (Heimspiel)', 20]);
  else if (!sameTrip) {
    if (d <= 450) items.push([`Auto/Bahn ${from} – ${to}`, Math.round(d * 2 * 0.3 / 5) * 5]);
    else if (d <= 3500) items.push([`Flug ${from} – ${to}`, Math.round((110 + d * 0.12) / 5) * 5]);
    else items.push([`Langstreckenflug ${from} – ${to}`, Math.round((450 + d * 0.075) / 10) * 10]);
  }
  if (d >= 40) {
    const nights = Math.max(1, Math.min(ev.days || 1, EV[ev.type].major ? 4 : 3));
    items.push([`Hotel ${to} (${nights} ${nights > 1 ? 'Nächte' : 'Nacht'})`, nights * hotelPrice(to)]);
  }
  return { items, total: items.reduce((a, x) => a + x[1], 0), from, to, km: Math.round(d), sameTrip };
}
const VENUES = { qs: 'Wigan', masters: 'Milton Keynes', dt: ['Milton Keynes', 'Hildesheim', 'Wigan', 'Leicester'], ws: ['Manama', 'New York', 'Sydney', 'Auckland'], wsf: 'Amsterdam', wcup: 'Frankfurt', pc: ['Wigan', 'Barnsley', 'Leicester', 'Milton Keynes', 'Hildesheim'], ct: ['Milton Keynes', 'Wigan', 'Hildesheim', 'Leicester'],
  open: 'Minehead', matchplay: 'Blackpool', gp: 'Leicester', ec: 'Dortmund', gs: 'Wolverhampton', finals: 'Minehead', wc: 'London', plo: 'London',
  pl: ['Belfast', 'Glasgow', 'Cardiff', 'Exeter', 'Nottingham', 'Brighton', 'Dublin', 'Liverpool', 'Newcastle', 'Leeds', 'Berlin', 'Rotterdam', 'Manchester', 'Aberdeen', 'Sheffield', 'Birmingham'],
  et: ['Düsseldorf', 'Rostock', 'Innsbruck', 'Antwerpen', 'Wien', 'Prag', 'Hamburg', 'Bremen', 'Essen', 'Graz', 'Maastricht', 'Dresden'] };
const ET_NAMES = ['Rhein Open', 'Baltic Classic', 'Alpen Trophy', 'Flanders Cup', 'Danube Masters', 'Bohemian Open',
  'Nordsee Grand Prix', 'Hanse Classic', 'Ruhr Masters', 'Tirol Trophy', 'Benelux Open', 'Elbe Cup'];
// Optional: eigene Turniernamen aus der privaten Kaderdatei (window.PRIVATE_ROSTER.events)
function evName(type, fallback) {
  const m = (S && S.eventNames) || (typeof window !== 'undefined' && window.PRIVATE_ROSTER && S && S.realNames && window.PRIVATE_ROSTER.events) || null;
  return (m && typeof m[type] === 'string' && m[type]) || fallback;
}
// Einzelname aus einer Namensliste der Kaderdatei (z. B. etList, wsList), sonst null
function evListName(list, i) {
  const m = S && S.eventNames, L = m && Array.isArray(m[list]) ? m[list] : null;
  return L && L[i] ? String(L[i]) : null;
}

/* ---------------- Datum & Kalenderwoche ---------------- */
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
function seasonYear(season = S.season) { return (S.baseYear || 2026) + season; }
function isoWeekDate(year, kw, wd) { // wd: 1 = Montag … 7 = Sonntag
  const jan4 = new Date(year, 0, 4);
  const mon = new Date(year, 0, 4 - ((jan4.getDay() + 6) % 7));
  mon.setDate(mon.getDate() + (kw - 1) * 7 + (wd - 1));
  return mon;
}
function evDate(ev) { return isoWeekDate(seasonYear(), ev.kw, ev.wd); }
function evEnd(ev) { const d = evDate(ev); d.setDate(d.getDate() + (ev.days || 1) - 1); return d; }
function fmtD(d, year) { return `${WD[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${year ? d.getFullYear() : ''}`; }
function fmtRange(ev) {
  const a = evDate(ev), b = evEnd(ev);
  if ((ev.days || 1) <= 1) return fmtD(a);
  return `${fmtD(a)} – ${fmtD(b)}`;
}
function kwRange(kw) {
  const a = isoWeekDate(seasonYear(), kw, 1), b = isoWeekDate(seasonYear(), kw, 7);
  return `${a.getDate()}. ${MON[a.getMonth()]} – ${b.getDate()}. ${MON[b.getMonth()]}`;
}

/* ---------------- Kalender (nach dem Vorbild einer echten Tour-Saison) ---------------- */
function genCalendar() {
  const cal = [];
  const cnt = {};
  const add = (kw, wd, type, name, extra = {}, days = 1) => {
    const v = VENUES[type], i = cnt[type] = (cnt[type] ?? -1) + 1;
    let city = Array.isArray(v) ? v[i % v.length] : v;
    // Q-School: UK-Q-School in Wigan, Europa-Q-School in Hildesheim – je nachdem, wo du wohnst
    if (type === 'qs' && S && S.user) { const hc = CITY[homeCity()]; city = hc && !UK_IE.includes(hc[2]) ? 'Hildesheim' : 'Wigan'; }
    cal.push({ kw, wd, days, type, name, done: false, city, ...extra });
  };
  const wsName = (i, place) => evListName('wsList', i) || `${evName('ws', 'Global Series')} · ${place}`;
  add(2, 5, 'ws', wsName(0, 'Bahrain'), { region: ['BHR'] }, 2);
  add(3, 4, 'qs', 'Q-School · Tag 1', { day: 1 });
  add(3, 5, 'qs', 'Q-School · Tag 2', { day: 2 });
  add(3, 6, 'qs', 'Q-School · Tag 3', { day: 3 });
  add(3, 7, 'qs', 'Q-School · Tag 4', { day: 4 });
  let dt = 0;
  for (const kw of [13, 21, 30, 38]) { add(kw, 6, 'dt', `Development Tour ${++dt}`); add(kw, 7, 'dt', `Development Tour ${++dt}`); }
  add(24, 4, 'wcup', evName('wcup', 'Nations Cup'), {}, 4);
  add(25, 5, 'ws', wsName(1, 'New York'), { region: ['USA', 'CAN'] }, 2);
  add(31, 5, 'ws', wsName(2, 'Australien'), { region: ['AUS', 'NZL'] }, 3);
  add(32, 5, 'ws', wsName(3, 'Neuseeland'), { region: ['NZL', 'AUS'] }, 2);
  add(43, 5, 'wsf', evName('wsf', 'Global Series Finals'), {}, 3);
  add(5, 6, 'masters', evName('masters', 'Champions Masters'), {}, 2);
  for (let i = 1; i <= 16; i++) add(5 + i, 4, 'pl', `${evName('pl', 'Elite League')} · Abend ${i}`, { night: i });
  add(22, 4, 'plo', `${evName('pl', 'Elite League')} · Play-offs`);
  let pc = 0;
  for (const kw of [7, 9, 11, 14, 16, 18, 20, 24, 27, 33, 37, 42]) {
    add(kw, 1, 'pc', `${evName('pc', 'Players Series')} ${++pc}`);
    add(kw, 2, 'pc', `${evName('pc', 'Players Series')} ${++pc}`);
  }
  let ct = 0;
  for (const kw of [8, 12, 17, 22, 28, 35, 40, 45]) {
    add(kw, 6, 'ct', `Challenge Tour ${++ct}`);
    add(kw, 7, 'ct', `Challenge Tour ${++ct}`);
  }
  [8, 13, 15, 17, 19, 23, 26, 32, 34, 36, 38, 41].forEach((kw, i) => add(kw, 5, 'et', evListName('etList', i) || `${evName('et', 'Euro Tour')} · ${ET_NAMES[i]}`, {}, 3));
  add(10, 5, 'open', evName('open', 'Open Cup'), {}, 3);
  add(29, 6, 'matchplay', evName('matchplay', 'Summer Matchplay'), {}, 9);
  add(40, 1, 'gp', evName('gp', 'Grand Prix'), {}, 7);
  add(44, 4, 'ec', evName('ec', 'Euro Championship'), {}, 4);
  add(46, 6, 'gs', evName('gs', 'Grand Slam'), {}, 9);
  add(48, 5, 'finals', evName('finals', 'Series Finals'), {}, 3);
  add(51, 4, 'wc', evName('wc', 'Weltmeisterschaft'), {}, 19);
  if (typeof pathCalendar === 'function') pathCalendar(cal);
  return cal.sort((a, b) => a.kw - b.kw || a.wd - b.wd);
}

/* ---------------- Spieler ---------------- */
const P = id => S.players[id];
const U = () => S.players[0];
const oom = p => p.oomC != null ? p.oomC : p.prize[0] + p.prize[1];
const ROLL_WEEKS = 106; // 2 Jahre: dasselbe Turnier zwei Jahre später ersetzt das alte Preisgeld
function weekNo(kw, year = seasonYear()) { return year * 53 + kw; }
function nowWeek() { const ev = S.calendar[Math.min(S.evIdx, S.calendar.length - 1)]; return weekNo(ev ? ev.kw : 52); }
function addRankPrize(p, amt, wk) { if (!amt) return; (p.pe = p.pe || []).push([wk, amt]); }
function rollRanking(wk) {
  for (const p of S.players) {
    if (!p.pe) { p.oomC = 0; continue; }
    p.pe = p.pe.filter(e => e[0] > wk - ROLL_WEEKS);
    p.oomC = p.pe.reduce((a, e) => a + e[1], 0);
  }
}
// Preisgeld, das in den nächsten Wochen aus der Wertung fällt
function defending(p, weeks = 4) {
  const wk = nowWeek();
  return (p.pe || []).filter(e => e[0] <= wk - ROLL_WEEKS + weeks).reduce((a, e) => a + e[1], 0);
}

const hasNamePool = c => !!(COUNTRIES[c] && COUNTRIES[c].first && COUNTRIES[c].first.length && COUNTRIES[c].last && COUNTRIES[c].last.length);
function uniqueName(country) {
  // Nationen ohne eigene Namensliste (nur Flagge und Name) leihen sich die Namen aus einem Land mit Liste
  const C = COUNTRIES[hasNamePool(country) ? country : weightedCountry()];
  for (let k = 0; k < 40; k++) {
    const n = `${R.pick(C.first)} ${R.pick(C.last)}`;
    if (!S.players.some(p => p.name === n)) return n;
  }
  return `${R.pick(C.first)} ${R.pick(C.last)}-${R.int(2, 99)}`;
}
function blankRecord() { return { prize: [0, 0], ct: 0, pc: 0, et: 0, earn: 0, titles: 0, majors: 0, wc: 0, titleList: [], recent: [], sw: 0, sl: 0, sAvg: 0, sAvgN: 0, s180: 0, hiCo: 0, nine: 0, hiAvg: 0, s180c: 0, nineC: 0 }; }
function makeAI(tier) {
  if (tier === 'young') { const p = fromReserve(); if (p) return p; }
  const country = weightedCountry();
  const usedNicks = new Set(S.players.map(p => p.nick));
  const freeNicks = NICKNAMES.filter(n => !usedNicks.has(n));
  let age, avg;
  if (tier === 'card') { age = R.int(21, 45); avg = clamp(R.normal(85, 6), 72, 101); }
  else if (tier === 'young') { age = R.int(17, 22); avg = clamp(R.normal(70, 6), 56, 86); }
  else { age = R.int(18, 48); avg = clamp(R.normal(73, 6), 58, 87); }
  const p = {
    id: S.players.length, name: uniqueName(country),
    nick: freeNicks.length ? R.pick(freeNicks) : R.pick(NICKNAMES),
    country, age, avg: +avg.toFixed(1), dbl: +R.normal(0, 0.025).toFixed(3),
    card: tier === 'card', cardUntil: tier === 'card' ? R.int(0, 1) : 0, retired: false,
    talent: age < 24 ? +R.normal(1.2, 0.8).toFixed(2) : 0, clutch: +clamp(R.normal(0, 0.45), -1, 1).toFixed(2), ...blankRecord()
  };
  S.players.push(p);
  return p;
}
// Nachwuchs aus der Kaderdatei (S.reserve): kommt der Reihe nach als junger Spieler auf die Tour
function fromReserve() {
  if (!S.reserve || !S.reserve.length) return null;
  while (S.reserve.length) {
    const r = S.reserve.shift();
    if (!r || !r.name || S.players.some(p => p.name === r.name)) continue;
    const yr = seasonYear(), age = r.born ? clamp(yr - +r.born, 15, 40) : clamp(+r.age || 19, 15, 40);
    const p = {
      id: S.players.length, name: String(r.name).slice(0, 40), nick: r.nick ? String(r.nick).slice(0, 40) : '',
      country: String(r.country || 'ENG').toUpperCase(), age, ...(r.born ? { born: +r.born } : {}),
      avg: +clamp(+r.avg || 72, 50, 100).toFixed(1), dbl: +R.normal(0, 0.025).toFixed(3),
      card: false, cardUntil: 0, retired: false,
      talent: age < 24 ? +clamp(R.normal(0.9, 0.6), 0.1, 2.5).toFixed(2) : 0, clutch: +clamp(R.normal(0, 0.45), -1, 1).toFixed(2), ...blankRecord()
    };
    if (r.werte && typeof setAttrs === 'function') setAttrs(p, r.werte);
    S.players.push(p);
    return p;
  }
  return null;
}
function activePlayers() { return S.players.filter(p => !p.retired && !p.am); }
function ranking() { return activePlayers().sort((a, b) => oom(b) - oom(a) || b.avg - a.avg); }
function rankOf(id) { return ranking().findIndex(p => p.id === id) + 1; }
function ctRanking() { return activePlayers().filter(p => !p.card).sort((a, b) => b.ct - a.ct || oom(b) - oom(a)); }
function pcRanking() { return activePlayers().filter(p => p.card).sort((a, b) => b.pc - a.pc || oom(b) - oom(a)); }
function dtRanking() { return activePlayers().filter(p => p.age <= 23 && (p.dt || 0) > 0).sort((a, b) => b.dt - a.dt); }
function wsRanking() { return activePlayers().filter(p => (p.ws || 0) > 0).sort((a, b) => b.ws - a.ws); }
function etRanking() { return activePlayers().filter(p => p.card).sort((a, b) => b.et - a.et || oom(b) - oom(a)); }
function rankMove(id) {
  if (!S.rankPrev || S.rankPrev[id] == null) return 0;
  return S.rankPrev[id] - rankOf(id);
}
function seasonAvg(p) { return p.sAvgN ? p.sAvg / p.sAvgN : 0; }

/* ---------------- Schwierigkeit ---------------- */
function userRating() {
  const arr = S.recentAvgs.slice(-10);
  const est = S.user.estAvg;
  const pad = Math.max(0, 4 - arr.length);
  return (arr.reduce((a, b) => a + b, 0) + est * pad) / (arr.length + pad);
}
// CPU-Stärke: Die Tour-Spieler (Profi-Averages ca. 78–101, Mittel 88) werden auf den Bereich der Stufe skaliert
const DIFFS = [
  ['beginner', 'Beginner', 30, 40], ['standard', 'Standard', 40, 50], ['amateur', 'Amateur', 50, 60],
  ['advanced', 'Fortgeschritten', 60, 70], ['semipro', 'Semi-Pro', 70, 80], ['pro', 'Profi', 80, 90],
  ['world', 'Weltklasse', 90, 100], ['real', 'Realistisch', 80, 105], ['dynamic', 'Dynamisch', null, null],
];
function diffInfo(k) { return DIFFS.find(d => d[0] === k) || null; }
function diffLabel(k) {
  const d = diffInfo(k);
  if (!d) return 'Dynamisch';
  if (k === 'real') return 'Realistisch – echte Profi-Averages';
  if (k === 'dynamic') return 'Dynamisch – passt sich deinem Average an';
  return `${d[1]} – CPU-Average ${d[2]}–${d[3]}`;
}
function diffFactor() {
  const k = S.settings.diff, d = diffInfo(k);
  if (k === 'real') return 1;
  if (d && d[2] != null) return (d[2] + d[3]) / 2 / 88;
  const mult = { easy: 0.85, normal: 1, hard: 1.1, extreme: 1.22 }[k] || 1; // ältere Spielstände
  return clamp(userRating() / 88 * mult, 0.3, 1.3);
}
function displayAvg(p) { return p.user ? userRating() : p.avg * diffFactor(); }

/* ---------------- Speicherplätze ---------------- */
function readMeta() { try { return JSON.parse(localStorage.getItem(META_KEY) || '{}'); } catch (e) { return {}; } }
function writeMeta(m) { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) { } }
function slotInfo(n) { return readMeta()[n] || null; }
function hasSlot(n) { try { return !!kvGet(SLOT_KEY(n)); } catch (e) { return false; } }
function anySlot() { for (let i = 1; i <= SLOT_COUNT; i++) if (hasSlot(i)) return true; return false; }
function save() {
  if (!S || !SLOT) return;
  const am = S.activeMatch; S.activeMatch = null;   // das laufende Match steht im eigenen Eintrag
  try { kvSet(SLOT_KEY(SLOT), JSON.stringify(S)); }
  catch (e) { if (typeof storeSlot !== 'function' || !storeSlot(SLOT_KEY(SLOT), S)) { S.activeMatch = am; console.warn('Speichern fehlgeschlagen', e); return; } }
  finally { S.activeMatch = am; }
  saveLive();
  const m = readMeta();
  const u = U();
  m[SLOT] = { name: u.name, nick: u.nick, country: u.country, season: S.season, year: seasonYear(), rank: oom(u) > 0 ? rankOf(0) : null,
    titles: S.titles.length, card: u.card, money: S.money, updated: Date.now(), inMatch: !!S.activeMatch,
    next: currentEvent() ? currentEvent().name : 'Saisonende', ...(typeof pathMeta === 'function' ? pathMeta() : {}) };
  m.last = SLOT;
  writeMeta(m);
}
// nur das laufende Karriere-Match sichern (statt der ganzen Karriere)
function saveLive() {
  if (!S || !SLOT) return;
  try { if (S.activeMatch) kvSet(LIVE_SLOT(SLOT), JSON.stringify(liveTrim(S.activeMatch))); else if (kvGet(LIVE_SLOT(SLOT))) kvDel(LIVE_SLOT(SLOT)); }
  catch (e) { console.warn('Match-Zwischenstand', e); }
}
function loadSlot(n) {
  try {
    const t = kvGet(SLOT_KEY(n));
    if (!t) return false;
    S = JSON.parse(t); SLOT = n;
    try { const L = kvGet(LIVE_SLOT(n)); if (L) S.activeMatch = JSON.parse(L); } catch (e) { }
    upgradeSave(); upgradeV3(); upgradeV4(); upgradeV5(); upgradeV6();
    if (typeof attrsFromRoster === 'function') attrsFromRoster();
    if (typeof modSync === 'function') modSync(); // Fotos des Mods dieser Karriere
    return true;
  } catch (e) { S = null; SLOT = null; return false; }
}
function unloadCareer() { S = null; SLOT = null; }
function deleteSlot(n) {
  kvDel(SLOT_KEY(n)); kvDel(LIVE_SLOT(n));
  const m = readMeta(); delete m[n]; if (m.last === n) delete m.last; writeMeta(m);
  for (const k of Object.keys(PHOTOS)) if (k.startsWith('c' + n + '_')) delete PHOTOS[k];
  savePhotos();
  if (SLOT === n) unloadCareer();
}
// Alter Einzel-Spielstand → Speicherplatz 1
function migrateOldSave() {
  try {
    const old = localStorage.getItem('dartsCareer_v1');
    if (!old) return;
    if (!hasSlot(1)) {
      kvSet(SLOT_KEY(1), old);
      for (const k of Object.keys(PHOTOS)) if (/^\d+$/.test(k)) { PHOTOS['c1_' + k] = PHOTOS[k]; delete PHOTOS[k]; }
      savePhotos();
      SLOT = 1; S = JSON.parse(old); upgradeSave(); upgradeV3(); upgradeV4(); upgradeV5(); upgradeV6(); save(); unloadCareer();
    }
    localStorage.removeItem('dartsCareer_v1');
  } catch (e) { }
}
// Ältere Spielstände auf das neue Format bringen
function upgradeSave() {
  if (S.v >= 2) return;
  S.baseYear = S.baseYear || new Date().getFullYear();
  for (const p of S.players) for (const [k, v] of Object.entries(blankRecord())) if (p[k] == null) p[k] = Array.isArray(v) ? v.slice() : v;
  if (!S.calendar[0] || S.calendar[0].kw == null) { S.calendar = genCalendar(); S.evIdx = 0; S.activeTour = null; S.activeMatch = null; }
  S.pl = S.pl || null; S.rankPrev = S.rankPrev || null; S.h2hLog = S.h2hLog || {}; S.seasonSummaries = S.seasonSummaries || [];
  S.settings = { diff: S.settings?.diff || 'dynamic' };
  S.v = 2;
}
function upgradeV3() {
  if (S.v >= 3) return;
  for (const p of S.players) for (const [k, v] of Object.entries(blankRecord())) if (p[k] == null) p[k] = Array.isArray(v) ? v.slice() : v;
  S.ledger = S.ledger || []; S.honours = S.honours || {}; S.awards = S.awards || []; S.rankHist = S.rankHist || [];
  if (!S.goals || S.goals.season !== S.season) S.goals = makeGoals();
  for (const ev of S.calendar) if (!ev.city) { const v = VENUES[ev.type]; ev.city = Array.isArray(v) ? v[0] : v; }
  S.v = 3;
}
function upgradeV5() {
  if (S.v >= 5) return;
  const y = seasonYear(), kw = Math.max(1, (S.calendar[S.evIdx] || { kw: 2 }).kw - 1);
  for (const p of S.players) {
    p.pe = [];
    if (p.prize[1]) p.pe.push([weekNo(30, y - 1), p.prize[1]]);
    if (p.prize[0]) p.pe.push([weekNo(kw, y), p.prize[0]]);
    p.oomC = p.pe.reduce((a, e) => a + e[1], 0);
    p.dt = p.dt || 0; p.ws = p.ws || 0;
  }
  S.v = 5;
}
// v6: Popularität, Rivalitäten, Interviews, Nervenstärke
function upgradeV6() {
  if (S.v >= 6) return;
  for (const p of S.players) if (p.clutch == null) p.clutch = +clamp(R.normal(0, 0.45), -1, 1).toFixed(2);
  const rk = oom(U()) > 0 ? rankOf(0) : 400;
  S.pop = +clamp(55 - Math.log2(rk) * 6.5 + S.titles.filter(t => t.major).length * 3, 3, 80).toFixed(1);
  S.popStart = S.pop;
  S.rivals = S.rivals || {}; S.mlog = S.mlog || []; S.motive = S.motive || {}; S.sponsorMood = S.sponsorMood || 0;
  S.ivSeason = S.ivSeason || { c: 0, h: 0, p: 0 }; S.ivLog = S.ivLog || []; S.provSeason = S.provSeason || 0;
  S.v = 6;
}
function upgradeV4() {
  if (S.v >= 4) return;
  S.inbox = S.inbox || [];
  S.sponsors = S.sponsors || [];
  if (S.sponsor) { S.sponsors.push({ cat: 'main', ...S.sponsor, since: seasonYear() }); S.sponsor = null; }
  delete S.sponsorOffers;
  if (S.pl && S.pl.season === S.season && !S.pl.fix) S.pl.fix = plFixtures(S.pl.players);
  if (S.pl && !S.pl.top4) { S.pl.top4 = S.pl.players.slice(0, 4); S.pl.wild = S.pl.players.slice(4); }
  S.v = 4;
}

/* ---------------- Neue Karriere ---------------- */
function newCareer(o, slot) {
  SLOT = slot;
  for (const k of Object.keys(PHOTOS)) if (k.startsWith('c' + slot + '_')) delete PHOTOS[k];
  S = {
    v: 6, onb: {}, season: 0, baseYear: new Date().getFullYear(), created: Date.now(), realNames: !!o.roster, eventNames: (o.roster && o.roster.events) || null, mod: (o.roster && o.roster.mod) || null,
    user: { name: o.name, nick: o.nick, country: o.country, home: o.home, walkon: o.walkon, walkonStart: o.walkonStart || 0, birth: o.birth, arm: o.arm, estAvg: o.estAvg, startCard: o.startCard },
    settings: { diff: o.diff },
    players: [], calendar: [], evIdx: 0, news: [], qsPts: {}, pl: null, rankPrev: null,
    career: newCareerStats(), seasonStats: {}, titles: [], history: [], achievements: {}, h2h: {}, h2hLog: {},
    recentAvgs: [], avgHistory: [], money: 0, earnings: 0, sponsors: [], inbox: [], sponsorNames: (o.roster && o.roster.sponsors) || null,
    activeTour: null, activeMatch: null, flags: {}, seasonSummaries: [], ledger: [], honours: {}, awards: [], rankHist: [], goals: null,
    pop: 6, popStart: 6, rivals: {}, mlog: [], motive: {}, sponsorMood: 0, ivSeason: { c: 0, h: 0, p: 0 }, ivLog: [], provSeason: 0
  };
  S.players.push({ id: 0, user: true, name: o.name, nick: o.nick, country: o.country, age: o.age || 25, arm: o.arm, born: o.birth ? +o.birth.slice(0, 4) : null, avg: o.estAvg, dbl: 0,
    card: false, cardUntil: 0, retired: false, ...blankRecord() });
  for (let i = 0; i < 128; i++) makeAI('card');
  for (let i = 0; i < 172; i++) makeAI('pool');
  // Eine Saison im Hintergrund simulieren → echte Rangliste
  S.calendar = genCalendar();
  for (const ev of S.calendar) simulateEvent(ev, false, true);
  endSeason(true);
  if (o.roster) { applyRoster(o.roster.list, o.roster.history); S.reserve = o.roster.reserve || []; S.calendar = genCalendar(); }
  if (o.startCard) { U().card = true; U().cardUntil = S.season + 1; S.flags.card = true; }
  for (const p of S.players) { p.recent = []; p.sw = 0; p.sl = 0; }
  S.news = [];
  addNews(`Willkommen auf der Tour, ${o.name}! Die Saison ${seasonYear()} beginnt.`, 'big');
  if (!o.startCard) addNews('Ohne Tour Card führt dein Weg über die Q-School (KW 3) oder die Challenge Tour.', 'info');
  if (typeof pathInit === 'function') pathInit(o);
  S.ledger = [];
  S.goals = makeGoals();
  announcePL();
  addMail({ type: 'info', from: 'Tour-Büro', subject: `Willkommen zur Saison ${seasonYear()}`, body: `Hallo ${o.name.split(' ')[0]},\n\nwillkommen auf der Tour! Dein Wohnort ist ${homeCity()} – von dort aus planst du deine Reisen. Flüge, Fahrten und Hotels zahlst du selbst, die Kosten siehst du vor jedem Turnier.\n\n${o.startCard ? 'Deine Tour Card ist aktiv – los geht es mit der ' + evName('pc', 'Players Series') + '.' : 'Ohne Tour Card führt dein Weg über die Q-School in KW 3 oder die Challenge Tour.'}\n\nSponsoren melden sich bei dir, sobald du auf dich aufmerksam machst.\n\nViel Erfolg!\nDas Tour-Büro` });
  maybeSponsorMail('start');
  if (typeof compactSave === 'function') compactSave(false);
  save();
  if (typeof modSync === 'function') modSync();
}
function newCareerStats() {
  return { matches: 0, wins: 0, legs: 0, legsWon: 0, points: 0, darts: 0, f9p: 0, f9d: 0, s100: 0, s140: 0, s180: 0,
    coHit: 0, coAtt: 0, hiCo: 0, bestLeg: 0, nine: 0, hiAvg: 0, hiScore: 0 };
}

/* ---------------- News ---------------- */
function curKw() { const ev = S.calendar[S.evIdx] || S.calendar[S.calendar.length - 1]; return ev ? ev.kw : 0; }
function addNews(text, type = 'info') {
  S.news.unshift({ season: S.season, year: seasonYear(), kw: curKw(), text, type });
  if (S.news.length > 150) S.news.length = 150;
}

/* ---------------- Teilnehmerfelder ---------------- */
function fieldFor(ev, withUser) {
  if (typeof pathField === 'function') { const pf = pathField(ev, withUser); if (pf) return pf; }
  const ps = activePlayers().filter(p => withUser || !p.user);
  const byOom = (a, b) => oom(b) - oom(a) || b.avg - a.avg;
  const cards = ps.filter(p => p.card).sort(byOom);
  const non = ps.filter(p => !p.card).sort((a, b) => b.ct - a.ct || oom(b) - oom(a) || b.avg - a.avg);
  let f;
  switch (ev.type) {
    case 'qs': {
      const pool = R.shuffle(non.filter(p => !p.user));
      f = (non.some(p => p.user) ? [U()] : []).concat(pool).slice(0, 128);
      R.shuffle(f);
      break;
    }
    case 'ct': f = non.slice(0, 64); break;
    case 'pc': f = (typeof restFilter === 'function' ? restFilter(cards, ev) : cards).slice(0, 128); break;
    case 'dt': f = ps.filter(p => p.age <= 23).sort((a, b) => (b.dt || 0) - (a.dt || 0) || byOom(a, b)).slice(0, 64); break;
    case 'ws': {
      const stars = [...new Set(cards.slice(0, 6).concat(plPlayers().map(P).filter(p => withUser || !p.user)))].slice(0, 8);
      const reg = ev.region || [];
      const locals = ps.filter(p => !stars.includes(p) && reg.includes(p.country)).sort((a, b) => b.avg - a.avg).slice(0, 8);
      const fill = non.filter(p => !stars.includes(p) && !locals.includes(p) && !p.user).sort((a, b) => b.avg - a.avg);
      f = stars.concat(locals, fill).slice(0, 16);
      break;
    }
    case 'wsf': {
      const ws = ps.filter(p => (p.ws || 0) > 0).sort((a, b) => b.ws - a.ws);
      f = [...new Set(ws.concat(cards))].slice(0, 24).sort(byOom);
      break;
    }
    case 'wcup': f = wcupTeams(withUser).flatMap(t => t.p).map(P); break;
    case 'open': f = cards.concat(non.slice(0, 32)).sort(byOom); break;
    case 'masters': f = cards.slice(0, 16); break;
    case 'matchplay': case 'gp': f = cards.slice(0, 32); break;
    case 'ec': f = cards.slice().sort((a, b) => b.et - a.et || byOom(a, b)).slice(0, 32); break;
    case 'finals': f = cards.slice().sort((a, b) => b.pc - a.pc || byOom(a, b)).slice(0, 64); break;
    case 'gs': {
      const top = cards.slice(0, 8);
      const form = cards.slice(8).sort((a, b) => b.prize[0] - a.prize[0]).slice(0, 8);
      f = top.concat(form);
      break;
    }
    case 'wc': {
      const ct = non.slice(0, 16);
      const dev = ps.filter(p => !p.card && p.age <= 23 && !ct.includes(p)).sort((a, b) => (b.dt || 0) - (a.dt || 0)).slice(0, 4);
      f = [...new Set(cards.slice(0, 96).concat(ct, dev, cards.slice(96), non.slice(16)))].slice(0, 128).sort(byOom);
      break;
    }
    case 'et': {
      const avail = typeof restFilter === 'function' ? restFilter(cards, ev) : cards;
      const seeds = avail.slice(0, 16);
      const quals = R.shuffle(avail.slice(16).filter(p => !p.user)).slice(0, 32);
      f = seeds.concat(quals);
      break;
    }
    case 'pl': f = R.shuffle(plPlayers().map(P).filter(p => withUser || !p.user)); break;
    case 'plo': f = plTable().map(r => P(r.id)).filter(p => p && !p.retired && (withUser || !p.user)).slice(0, 4); break;
  }
  return f.map(p => p.id);
}
// 'yes' | 'qual' | 'no'
function eligibility(ev) {
  if (typeof pathEligibility === 'function') { const pe = pathEligibility(ev); if (pe) return pe; }
  if (typeof proOut === 'function' && proOut(ev)) return 'no';
  if (ev.type === 'et') {
    if (!U().card) return 'no';
    return fieldFor(ev, true).includes(0) ? 'yes' : 'qual';
  }
  if (ev.type === 'qs' && U().card) return 'no';
  if (ev.type === 'wcup') return wcupTeams(true).some(t => t.p.includes(0)) ? 'yes' : 'no';
  return fieldFor(ev, true).includes(0) ? 'yes' : 'no';
}

/* ---------------- Elite League ---------------- */
// Teilnehmer wie beim echten Vorbild: die Top 4 der Weltrangliste nach der WM sind gesetzt,
// 4 weitere Plätze vergibt der Veranstalter (Form, Titel des Vorjahres, junge Spieler, Publikum)
function selectPL() {
  const cards = activePlayers().filter(p => p.card).sort((a, b) => oom(b) - oom(a) || b.avg - a.avg);
  const top4 = cards.slice(0, 4);
  const yPrev = seasonYear() - 1;
  const score = p => (p.user ? (S.pop || 0) * 2500 : 0) + p.prize[1] + (p.titleList || []).filter(t => t.y === yPrev && t.major).length * 150000
    + (p.titleList || []).filter(t => t.y === yPrev).length * 20000 + (p.age <= 23 ? 60000 : 0) + Math.min(p.titles || 0, 20) * 3000 + R.int(0, 90000);
  const wild = cards.slice(4, 30).map(p => [p, score(p)]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
  const players = top4.concat(wild).map(p => p.id);
  S.pl = { season: S.season, players, top4: top4.map(p => p.id), wild: wild.map(p => p.id), pts: {}, wins: {}, legs: {}, fix: plFixtures(players) };
  players.forEach(id => { S.pl.pts[id] = 0; S.pl.wins[id] = 0; S.pl.legs[id] = 0; });
}
// Spielplan: 16 Abende mit je 4 Viertelfinals. Jeder trifft jeden zweimal (Abende 1–14), Abende 15 und 16 werden gelost.
function plFixtures(ids) {
  const arr = ids.slice(), rounds = [];
  for (let r = 0; r < 7; r++) {
    const pairs = [];
    for (let i = 0; i < 4; i++) pairs.push([arr[i], arr[7 - i]]);
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop());
  }
  const nights = R.shuffle(rounds.map(r => R.shuffle(r.slice()))).concat(R.shuffle(rounds.map(r => R.shuffle(r.slice()))));
  nights.push(R.shuffle(R.pick(rounds).slice()), R.shuffle(R.pick(rounds).slice()));
  return nights.map(pairs => pairs.flat());
}
function plPlayers() {
  if (!S.pl || S.pl.season !== S.season) selectPL();
  if (!S.pl.fix) S.pl.fix = plFixtures(S.pl.players);
  return S.pl.players;
}
function announcePL() {
  plPlayers();
  const nm = id => P(id).user ? 'Du' : P(id).name;
  const lg = evName('pl', 'Elite League');
  addNews(`${lg} ${seasonYear()}: Gesetzt sind ${S.pl.top4.map(nm).join(', ')}. Nominiert: ${S.pl.wild.map(nm).join(', ')}.`, 'big');
  if (S.pl.players.includes(0)) {
    const how = S.pl.top4.includes(0) ? 'Als Top-4-Spieler der Weltrangliste bist du automatisch dabei.' : 'Du hast eine der vier Nominierungen des Veranstalters erhalten.';
    addMail({ type: 'pl', from: lg, subject: `Einladung: ${lg} ${seasonYear()}`,
      body: `Hallo ${U().name.split(' ')[0]},\n\n${how}\n\nDie Liga startet in KW 6 und läuft über 16 Abende, jeweils donnerstags in einer anderen Stadt. Jeder Abend: Viertelfinale, Halbfinale, Finale. Abendsieg 5 Punkte, Finale 3, Halbfinale 2. Die Top 4 spielen in KW 22 die Play-offs.\n\nReise und Hotel übernehmen wir.\n\nBis bald auf der Bühne!` });
  } else if (oom(U()) > 0 && rankOf(0) <= 24) {
    addMail({ type: 'pl', from: lg, subject: 'Keine Nominierung', body: `Hallo ${U().name.split(' ')[0]},\n\nleider hat es dieses Jahr nicht für eine Nominierung gereicht. Die Top 4 der Weltrangliste sind gesetzt, die übrigen vier Plätze vergeben wir nach Form, Titeln und Zuschauerinteresse.\n\nWir behalten dich im Auge!` });
  }
}
function plTable() {
  if (!S.pl) return [];
  return S.pl.players.map(id => ({ id, pts: S.pl.pts[id] || 0, wins: S.pl.wins[id] || 0, legs: S.pl.legs[id] || 0 }))
    .sort((a, b) => b.pts - a.pts || b.wins - a.wins || b.legs - a.legs);
}

/* ---------------- Turnierbaum ---------------- */
function seedOrder(size) {
  let a = [1, 2];
  while (a.length < size) {
    const L = a.length * 2 + 1;
    a = a.flatMap(x => [x, L - x]);
  }
  return a;
}
function lengthFactor() { return 1; }
const LENGTHS = { short: ['Kurz', 0.5], normal: ['Normal (wie in echt)', 1], long: ['Lang', 1.5] };
function scaleFmt(f, k) {
  const r = f.sets ? { sets: Math.max(1, Math.round(f.sets * k)), legs: f.legs || 3 } : { legs: Math.max(1, Math.round(f.legs * k)), sets: 0 };
  if (f.din) r.din = true;
  return r;
}
// Formate, die du vor dem Turnier festlegst: T.ucfg = {start, len, fmt: {1: {...}, 2: {...}, g: {...}, q: {...}}}
function tourRounds(T) {
  if (T.stage === 'qual') { let size = 2; while (size < T.field.length) size *= 2; return Math.log2(size); }
  if (T.stage === 'groups') return 3;
  return T.rounds;
}
function defaultUcfg(T, len = 'normal', start = 501) {
  const k = LENGTHS[len][1], rounds = tourRounds(T), fmt = {};
  for (let r = 1; r <= rounds; r++) fmt[r] = scaleFmt(roundFmt(T.type, rounds, r, false), k);
  if (T.type === 'gs') fmt.g = scaleFmt({ legs: EV.gs.groupFmt, sets: 0 }, k);
  if (T.stage === 'qual') fmt.q = scaleFmt({ legs: 6, sets: 0 }, k);
  return { start, len, fmt };
}
function userRoundFmt(T, r) {
  return (T.ucfg && T.ucfg.fmt[r]) || roundFmt(T.type, T.rounds, r, false);
}
function roundFmt(type, rounds, r, forUser) {
  const e = EV[type];
  const v = e.fmt[Math.min(rounds - r, e.fmt.length - 1)];
  let f = e.sets ? { sets: v, legs: e.setLegs || 3 } : { legs: v, sets: 0 };
  if (e.din) f.din = true;
  if (forUser) {
    const k = lengthFactor();
    if (f.sets) f.sets = Math.max(1, Math.round(v * k));
    else f.legs = Math.max(2, Math.round(v * k));
  }
  return f;
}
function roundName(rounds, r) {
  if (r === 0) return 'Gruppenphase';
  const left = Math.pow(2, rounds - r + 1);
  if (left === 2) return 'Finale';
  if (left === 4) return 'Halbfinale';
  if (left === 8) return 'Viertelfinale';
  return `Letzte ${left}`;
}
function roundShort(rounds, r, won) {
  if (won) return 'S';
  if (r === 0) return 'Gr';
  const left = Math.pow(2, rounds - r + 1);
  return left === 2 ? 'F' : left === 4 ? 'HF' : left === 8 ? 'VF' : 'L' + left;
}
// Wie viele Spieler sind gesetzt? Der Rest wird zugelost.
const SEEDS = { dt: 0, ws: 8, wsf: 8, qs: 0, ct: 0, pc: 32, et: 16, open: 0, masters: 16, matchplay: 16, gp: 8, ec: 8, finals: 64, wc: 32, plo: 4 };
function drawSlots(type, field) {
  const n = field.length; let size = 2; while (size < n) size *= 2;
  const k = Math.min(SEEDS[type] ?? n, n);
  const unseeded = R.shuffle(field.slice(k));
  let u = 0;
  return seedOrder(size).map(sd => sd <= k ? field[sd - 1] : sd <= n ? unseeded[u++] : null);
}
function createTour(evIdx, field, slots) {
  const ev = S.calendar[evIdx];
  const n = field.length;
  let size = 2; while (size < n) size *= 2;
  const T = { evIdx, type: ev.type, name: ev.name, size, rounds: Math.log2(size), round: 1, res: [], elim: {},
    pending: null, done: false, winner: null, userIn: field.includes(0), userOut: false, seeds: {} };
  T.cur = slots || drawSlots(ev.type, field);
  T.nseeds = slots ? 0 : Math.min(SEEDS[ev.type] ?? n, n);
  field.forEach((id, i) => T.seeds[id] = i + 1);
  playRound(T);
  return T;
}
function aiSkill(p) { return makeSkill(p.avg * (typeof fatFactor === 'function' ? fatFactor(p) : 1) * (1 + R.normal(0, typeof konSd === 'function' ? konSd(p) : 0.03)), p.dbl); }
// Nervenstärke: Mentalität + Erfahrung (Majors, Titel, Jahre auf der Tour)
function clutchOf(p) { return p ? clamp((p.clutch || 0) + (typeof expOf === 'function' ? expOf(p) : Math.min(0.3, (p.majors || 0) * 0.06)), -1, 1) : 0; }
// Grund-Druck eines Matches: große Bühne + späte Runde
const TV_TYPES = ['wc', 'masters', 'open', 'matchplay', 'gp', 'ec', 'gs', 'finals', 'pl', 'plo', 'ws', 'wsf', 'wcup'];
function isTv(type) { return TV_TYPES.includes(type); }
function pressureBase(T) {
  const e = EV[T.type] || {};
  let p = e.major ? 0.35 : isTv(T.type) ? 0.25 : 0.08;
  if (T.type === 'wc') p += 0.1;
  if (T.stage === 'groups' || T.stage === 'qual' || !T.rounds) return p;
  const left = T.rounds - T.round;
  if (left === 0) p += 0.45; else if (left === 1) p += 0.25; else if (left === 2) p += 0.1;
  return +clamp(p, 0, 1).toFixed(2);
}
let SILENT = false;
function simPair(a, b, fmt, pr = 0) {
  const press = pr >= 0.2 ? { base: pr, c: [clutchOf(P(a)), clutchOf(P(b))] } : null;
  const M = simMatch(aiSkill(P(a)), aiSkill(P(b)), fmt, press);
  trackStats(a, M.stats[0], statAvg(M.stats[0])); trackStats(b, M.stats[1], statAvg(M.stats[1]));
  const w = M.winner === 0 ? a : b;
  const r = { a, b, w, sa: M.fmt.sets ? M.sets[0] : M.legs[0], sb: M.fmt.sets ? M.sets[1] : M.legs[1],
    aa: +statAvg(M.stats[0]).toFixed(1), ab: +statAvg(M.stats[1]).toFixed(1), la: M.legs[0], lb: M.legs[1] };
  trackMatch(a, r.aa, w === a); trackMatch(b, r.ab, w === b);
  return r;
}
function trackStats(id, st, avg) {
  const p = P(id); if (!p) return;
  const n180 = st.s180 || 0;
  p.s180 = (p.s180 || 0) + n180; p.s180c = (p.s180c || 0) + n180; p.hiCo = Math.max(p.hiCo || 0, st.hiCo || 0); p.hiAvg = Math.max(p.hiAvg || 0, avg || 0);
  if (st.nine) { p.nine += st.nine; p.nineC += st.nine; if (!SILENT && !p.user) addNews(`Neun-Darter! ${p.name} spielt das perfekte Leg.`, 'big'); if (!SILENT && typeof paperAdd === 'function') paperAdd(p.user ? 150 : 60, `Neun-Darter von ${p.name}!`, 'Das perfekte Leg – neun Darts, 501 Punkte.', 'nine'); }
  if (typeof recMatch === 'function') recMatch(id, st, avg);
}
function trackMatch(id, avg, won) {
  const p = P(id); if (!p) return;
  won ? p.sw++ : p.sl++;
  if (typeof recStreak === 'function') recStreak(id, won);
  if (avg > 0) { p.sAvg += avg; p.sAvgN++; }
}
function playRound(T) {
  const r = T.round, res = [];
  const fmt = roundFmt(T.type, T.rounds, r, false);
  for (let k = 0; k < T.cur.length; k += 2) {
    const a = T.cur[k], b = T.cur[k + 1];
    if (a == null && b == null) { res.push({ a, b, w: null, bye: true }); continue; }
    if (a == null || b == null) { res.push({ a, b, w: a ?? b, bye: true }); continue; }
    if (a === 0 || b === 0) { res.push({ a, b, w: null, user: true }); T.pending = res.length - 1; continue; }
    const x = simPair(a, b, fmt, pressureBase(T));
    res.push(x);
    T.elim[x.w === a ? b : a] = r;
  }
  T.res[r - 1] = res;
}
function advanceTour(T) {
  const winners = T.res[T.round - 1].map(x => x.w);
  if (T.round >= T.rounds) { T.winner = winners[0]; T.done = true; return; }
  if (T.type === 'open') {
    // Offene Auslosung wie beim echten Vorbild: jede Runde wird neu gelost
    const w = R.shuffle(winners.filter(x => x != null));
    while (w.length < winners.length) w.push(null);
    T.cur = w;
  } else T.cur = winners;
  T.round++;
  playRound(T);
}
// Freilose: solange du im Turnier bist, aber gerade kein Match hast, automatisch weiterspielen
function autoAdvance(T) {
  if (!T || T.stage) return T;
  while (!T.done && T.pending == null && T.userIn && !T.userOut) advanceTour(T);
  return T;
}
function runTourToEnd(T) {
  if (T.stage === 'wcup') { wcupRunAll(T); return T; }
  if (T.stage === 'groups') { while (!T.koTour) groupAdvance(T); T = T.koTour; }
  while (!T.done) {
    if (T.pending != null) throw new Error('Offenes Spieler-Match');
    advanceTour(T);
  }
  return T;
}
// Ergebnis des Spieler-Matches eintragen (M.p[0] ist immer der Spieler)
function setUserResult(T, M) {
  const x = T.res[T.round - 1][T.pending];
  const userIdx = x.a === 0 ? 0 : 1;
  const uWon = M.winner === 0;
  const uS = M.fmt.sets ? M.sets[0] : M.legs[0], oS = M.fmt.sets ? M.sets[1] : M.legs[1];
  const uA = +statAvg(M.stats[0]).toFixed(1), oA = +statAvg(M.stats[1]).toFixed(1);
  if (userIdx === 0) Object.assign(x, { sa: uS, sb: oS, aa: uA, ab: oA, la: M.legs[0], lb: M.legs[1] });
  else Object.assign(x, { sa: oS, sb: uS, aa: oA, ab: uA, la: M.legs[1], lb: M.legs[0] });
  const opp = userIdx === 0 ? x.b : x.a;
  x.w = uWon ? 0 : opp;
  x.user = true;
  trackMatch(0, uA, uWon); trackMatch(opp, oA / diffFactor(), !uWon);
  trackStats(0, M.stats[0], uA); trackStats(opp, M.stats[1], oA / diffFactor());
  T.elim[uWon ? opp : 0] = T.round;
  if (!uWon) T.userOut = true;
  T.pending = null;
}
function userOpponent(T) {
  if (T.stage === 'groups') { const m = T.gm[T.pending]; return m ? (m.a === 0 ? m.b : m.a) : null; }
  if (T.pending == null) return null;
  const x = T.res[T.round - 1][T.pending];
  return x.a === 0 ? x.b : x.a;
}

/* ---------------- Grand Slam: Gruppenphase ---------------- */
const GROUP_PAIRS = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]];
function createGroups(evIdx, field) {
  const ev = S.calendar[evIdx];
  // Auslosung aus 4 Töpfen: je ein Spieler aus Topf 1–4 pro Gruppe
  const pots = [0, 1, 2, 3].map(i => R.shuffle(field.slice(i * 4, i * 4 + 4)));
  const groups = [0, 1, 2, 3].map(g => pots.map(p => p[g]));
  const gm = [];
  groups.forEach((G, g) => GROUP_PAIRS.forEach(([i, j], k) => gm.push({ g, md: Math.floor(k / 2) + 1, a: G[i], b: G[j], w: null })));
  const T = { stage: 'groups', evIdx, type: ev.type, name: ev.name, groups, gm, md: 1, pending: null, userIn: field.includes(0), userOut: false, seeds: {} };
  field.forEach((id, i) => T.seeds[id] = i + 1);
  groupPlay(T);
  return T;
}
function groupFmt(forUser) {
  if (forUser && S.activeTour && S.activeTour.ucfg && S.activeTour.ucfg.fmt.g) return S.activeTour.ucfg.fmt.g;
  const v = EV.gs.groupFmt;
  return { legs: forUser ? Math.max(2, Math.round(v * lengthFactor())) : v, sets: 0 };
}
function groupPlay(T) {
  T.pending = null;
  T.gm.forEach((m, i) => {
    if (m.md !== T.md || m.w != null) return;
    if (m.a === 0 || m.b === 0) { T.pending = i; return; }
    Object.assign(m, simPair(m.a, m.b, groupFmt(false)));
  });
}
function groupSetUserResult(T, M) {
  const m = T.gm[T.pending];
  const uWon = M.winner === 0, userA = m.a === 0;
  const uL = M.legs[0], oL = M.legs[1], uA = +statAvg(M.stats[0]).toFixed(1), oA = +statAvg(M.stats[1]).toFixed(1);
  Object.assign(m, userA ? { sa: uL, sb: oL, aa: uA, ab: oA, la: uL, lb: oL } : { sa: oL, sb: uL, aa: oA, ab: uA, la: oL, lb: uL });
  const opp = userA ? m.b : m.a;
  m.w = uWon ? 0 : opp; m.user = true;
  trackMatch(0, uA, uWon); trackMatch(opp, oA / diffFactor(), !uWon);
  trackStats(0, M.stats[0], uA); trackStats(opp, M.stats[1], oA / diffFactor());
  T.pending = null;
}
function groupTable(T, g) {
  const rows = T.groups[g].map(id => ({ id, p: 0, w: 0, l: 0, lf: 0, la: 0 }));
  const row = id => rows.find(r => r.id === id);
  T.gm.filter(m => m.g === g && m.w != null).forEach(m => {
    const A = row(m.a), B = row(m.b);
    A.lf += m.la ?? m.sa; A.la += m.lb ?? m.sb; B.lf += m.lb ?? m.sb; B.la += m.la ?? m.sa;
    if (m.w === m.a) { A.w++; A.p += 2; B.l++; } else { B.w++; B.p += 2; A.l++; }
  });
  return rows.sort((x, y) => y.p - x.p || (y.lf - y.la) - (x.lf - x.la) || y.lf - x.lf);
}
// Spieltag abschließen; nach Spieltag 3 → K.-o.-Runde
function groupAdvance(T) {
  if (T.pending != null) throw new Error('Offenes Gruppenspiel');
  if (T.md < 3) { T.md++; groupPlay(T); return T; }
  const tabs = [0, 1, 2, 3].map(g => groupTable(T, g));
  const [A, B, C, D] = tabs.map(t => t.map(r => r.id));
  const slots = [A[0], B[1], C[0], D[1], B[0], A[1], D[0], C[1]];
  const K = createTour(T.evIdx, slots, slots);
  K.seeds = T.seeds;
  K.groups = T.groups; K.groupTabs = tabs; K.gm = T.gm;
  K.userIn = T.userIn;
  K.ucfg = T.ucfg;
  tabs.forEach(t => t.slice(2).forEach(r => { K.elim[r.id] = 0; }));
  if (T.userIn && !slots.includes(0)) K.userOut = true;
  K.userGroupOut = T.userIn && !slots.includes(0);
  T.koTour = K;
  if (S.activeTour === T) S.activeTour = K;
  return K;
}

/* ---------------- Turnier starten / abschließen ---------------- */
function currentEvent() { return S.calendar[S.evIdx] || null; }
function buildTour(idx, field) {
  const ev = S.calendar[idx];
  if (ev.type === 'wcup') return createWcup(idx, field.includes(0));
  if (ev.type === 'pl') {
    plPlayers();
    const slots = S.pl.fix[(ev.night || 1) - 1].map(id => field.includes(id) ? id : null);
    return createTour(idx, slots.filter(x => x != null), slots);
  }
  if (ev.type === 'gs') return createGroups(idx, field);
  if (ev.type === 'plo') return createTour(idx, field);
  return createTour(idx, field);
}
function simulateEvent(ev, withUser = false, silent = false) {
  const idx = S.calendar.indexOf(ev);
  SILENT = silent;
  let T = buildTour(idx, fieldFor(ev, withUser));
  T = runTourToEnd(T);
  SILENT = false;
  finishTour(T, silent);
  return T;
}
function startUserEvent() {
  const ev = currentEvent();
  const el = eligibility(ev);
  const plan = travelPlan(ev);
  plan.items.forEach(([what, amt]) => book(what, -amt));
  S.lastTrip = { y: seasonYear(), kw: ev.kw, city: ev.city, idx: S.evIdx };
  if (el === 'qual') {
    const field = fieldFor(ev, false);
    const opp = R.pick(field.slice(16));
    S.activeTour = { stage: 'qual', evIdx: S.evIdx, type: ev.type, name: ev.name, field, qualOpp: opp };
  } else {
    S.activeTour = autoAdvance(buildTour(S.evIdx, fieldFor(ev, true)));
  }
  save();
  return S.activeTour;
}
function qualifierDone(won) {
  const A = S.activeTour;
  const field = A.field.slice();
  if (won) field[field.indexOf(A.qualOpp)] = 0;
  S.activeTour = autoAdvance(createTour(A.evIdx, field));
  if (A.ucfg) S.activeTour.ucfg = A.ucfg;
  if (!won) addNews(`Qualifikation für ${A.name} verpasst.`, 'bad');
  save();
  return S.activeTour;
}
function skipEvent() {
  simulateEvent(currentEvent(), false, false);
  save();
}

function finishTour(T, silent) {
  if (T.stage === 'wcup') return finishWcup(T, silent);
  const ev = S.calendar[T.evIdx];
  const e = EV[T.type];
  const ranked = e.ranking !== false;
  const prizeFor = id => {
    if (id === T.winner) return e.prize[0] || 0;
    const r = T.elim[id];
    if (r == null) return 0;
    return e.prize[T.rounds - r + 1] || 0;
  };
  const all = new Set(Object.keys(T.elim).map(Number)); if (T.winner != null) all.add(T.winner);
  if (!silent) S.rankPrev = Object.fromEntries(ranking().map((p, i) => [p.id, i + 1]));
  for (const id of all) {
    const p = P(id), amt = T.type === 'pl' ? 0 : prizeFor(id);
    if (ranked) { p.prize[0] += amt; addRankPrize(p, amt, weekNo(ev.kw)); }
    if (T.type === 'dt') p.dt = (p.dt || 0) + amt;
    if (T.type === 'ws') p.ws = (p.ws || 0) + amt;
    p.earn = (p.earn || 0) + amt;
    if (T.type === 'ct') p.ct += amt;
    if (T.type === 'pc') p.pc += amt;
    if (T.type === 'et') p.et += amt;
    if (p.user && amt) { book(`Preisgeld ${ev.name}`, amt); S.earnings += amt; }
    const r = id === T.winner ? null : T.elim[id];
    p.recent.unshift({ e: ev.name, r: roundShort(T.rounds, r, id === T.winner), t: T.type });
    if (p.recent.length > 8) p.recent.length = 8;
    if (typeof fatAdd === 'function') fatAdd(p, ev, T.type);
  }
  if (!silent && typeof restNews === 'function') restNews(T, all);
  const W = P(T.winner);
  if (T.type !== 'pl') {
    W.titles++;
    if (T.type === 'wc') W.wc = (W.wc || 0) + 1;
    if (e.major) W.majors++;
    W.titleList.unshift({ s: S.season, y: seasonYear(), n: ev.name, ...(e.major ? { major: true } : {}) });
    if (W.titleList.length > 40) W.titleList.length = 40;
  }
  ev.done = true;
  ev.winner = T.winner;
  if (typeof recAfterTour === 'function') recAfterTour(T, ev, silent);
  if (['masters', 'open', 'plo', 'matchplay', 'gp', 'ec', 'gs', 'finals', 'wc', 'wsf'].includes(T.type)) {
    const f = T.res[T.rounds - 1] && T.res[T.rounds - 1][0];
    S.honours = S.honours || {};
    (S.honours[T.type] = S.honours[T.type] || []).unshift({ y: seasonYear() + (T.type === 'wc' ? 1 : 0), w: T.winner, ru: f ? (f.w === f.a ? f.b : f.a) : null, sc: f ? `${Math.max(f.sa, f.sb)}–${Math.min(f.sa, f.sb)}` : '' });
  }
  ev.final = (() => { const f = T.res[T.rounds - 1] && T.res[T.rounds - 1][0]; return f ? `${P(f.a)?.name ?? '-'} ${f.sa ?? ''}–${f.sb ?? ''} ${P(f.b)?.name ?? '-'}` : ''; })();
  ev.finalAvg = (() => { const f = T.res[T.rounds - 1] && T.res[T.rounds - 1][0]; return f ? [f.aa, f.ab] : null; })();

  // Elite League: Punkte & Preisgeld
  if (T.type === 'pl') {
    plPlayers();
    const sf = T.res[1] || [];
    S.pl.pts[T.winner] = (S.pl.pts[T.winner] || 0) + 5;
    S.pl.wins[T.winner] = (S.pl.wins[T.winner] || 0) + 1;
    const fin = T.res[2][0]; const ru = fin.w === fin.a ? fin.b : fin.a;
    S.pl.pts[ru] = (S.pl.pts[ru] || 0) + 3;
    sf.forEach(m => { const l = m.w === m.a ? m.b : m.a; S.pl.pts[l] = (S.pl.pts[l] || 0) + 2; });
    T.res.flat().forEach(m => { if (m.la != null) { S.pl.legs[m.a] = (S.pl.legs[m.a] || 0) + m.la - m.lb; S.pl.legs[m.b] = (S.pl.legs[m.b] || 0) + m.lb - m.la; } });
    W.earn += 10000; if (W.user) { book(`Abendsieg ${ev.name}`, 10000); S.earnings += 10000; }
    if (!silent) addNews(`${ev.name}: ${W.user ? 'Du gewinnst' : W.name + ' gewinnt'} den Abend (+5 Punkte).`, W.user ? 'big' : 'info');
  }
  if (T.type === 'plo') {
    const pos = plTable().map(r => r.id);
    [95000, 90000, 85000, 80000].forEach((amt, i) => { const p = P(pos[4 + i]); if (!p) return; p.earn += amt; if (p.user) { book(evName('pl', 'Elite League') + ' Endplatzierung', amt); S.earnings += amt; } });
  }

  // Q-School
  if (T.type === 'qs') {
    for (const id of all) {
      const r = id === T.winner ? T.rounds + 1 : T.elim[id];
      S.qsPts[id] = (S.qsPts[id] || 0) + Math.max(0, r - (T.rounds - 5));
    }
    grantCard(W, silent, `${W.user ? 'Du gewinnst' : W.name + ' gewinnt'} ${T.name} und ${W.user ? 'holst dir' : 'holt sich'} eine Tour Card!`);
    if (ev.day === 4) {
      const free = clamp(128 - activePlayers().filter(p => p.card).length, 6, 32);
      Object.entries(S.qsPts).map(([id, pts]) => [P(+id), pts]).filter(([p]) => !p.card && !p.retired)
        .sort((a, b) => b[1] - a[1] || b[0].avg - a[0].avg).slice(0, free)
        .forEach(([p, pts]) => grantCard(p, silent, `${p.user ? 'Du sicherst dir' : p.name + ' sichert sich'} über die Q-School-Rangliste (${pts} Punkte) eine Tour Card.`));
    }
  }

  if (!silent) {
    if (all.has(0)) {
      const res = T.winner === 0 ? 'Sieger' : (T.elim[0] === T.rounds ? 'Finalist' : roundName(T.rounds, T.elim[0]));
      const amt = T.type === 'pl' ? (T.winner === 0 ? 10000 : 0) : prizeFor(0);
      S.history.unshift({ season: S.season, year: seasonYear(), kw: ev.kw, name: T.name, type: T.type, res, prize: amt });
      if (T.winner === 0 && T.type !== 'pl') {
        S.titles.unshift({ season: S.season, year: seasonYear(), name: T.name, type: T.type, major: !!e.major });
        addNews(`TITEL! Du gewinnst ${T.name}${amt ? ' (+' + money(amt) + ')' : ''}.`, 'big');
        (S.sponsors || []).forEach(c => { if (c.titleBonus) { book(`Titelprämie ${c.name}`, c.titleBonus); addNews(`${c.name} zahlt dir ${money(c.titleBonus)} Titelprämie.`, 'good'); } });
      } else if (T.type !== 'pl') {
        addNews(`${T.name}: Aus – ${res === 'Finalist' ? 'Finale' : res}. Sieger: ${W.name}.${amt ? ' Preisgeld: ' + money(amt) : ''}`, 'info');
      }
    } else if (e.major) {
      const fa = ev.finalAvg ? ` (Ø ${(ev.finalAvg[0] * diffFactor()).toFixed(1)} / ${(ev.finalAvg[1] * diffFactor()).toFixed(1)})` : '';
      addNews(`${W.name} „${W.nick}“ gewinnt ${T.name}. Finale: ${ev.final}${fa}`, 'big');
    } else if (T.type === 'et' || T.type === 'pc') {
      addNews(`${W.name} gewinnt ${T.name}.`, 'info');
    }
  }
  rollRanking(weekNo(ev.kw));
  if (!silent && typeof storyAfterTour === 'function') storyAfterTour(T, ev, all.has(0));
  if (!silent && typeof proWeek === 'function') proWeek(T, ev, all.has(0));
  if (!silent && typeof paperAfterTour === 'function') paperAfterTour(T, ev, all.has(0));
  if (typeof careerPathAfterTour === 'function') careerPathAfterTour(T, ev, silent);
  if (!silent && typeof brandWeek === 'function') brandWeek(T, ev, all.has(0));
  if (!silent && typeof lifeWeekTick === 'function') lifeWeekTick();
  if (!silent && typeof rumWeekTick === 'function') rumWeekTick();
  if (!silent) {
    S.rankHist = S.rankHist || [];
    const last = S.rankHist[S.rankHist.length - 1];
    const r = oom(U()) > 0 ? rankOf(0) : null;
    if (r && !(last && last.y === seasonYear() && last.kw === ev.kw)) { S.rankHist.push({ y: seasonYear(), kw: ev.kw, r, p: Math.round(S.pop || 0) }); if (S.rankHist.length > 300) S.rankHist.shift(); }
  }
  if (!silent) {
    expireOffers();
    const res = all.has(0) ? (T.winner === 0 ? 'title' : T.elim[0] === T.rounds ? 'final' : T.elim[0] >= T.rounds - 2 ? 'deep' : 'week') : null;
    if (res && T.type !== 'pl') maybeSponsorMail(res);
    else if (S.lastMailKw !== ev.kw) { S.lastMailKw = ev.kw; maybeSponsorMail('week'); }
  }
  S.evIdx = S.calendar.indexOf(ev) + 1;
  if (S.activeTour === T || (S.activeTour && S.activeTour.evIdx === T.evIdx)) S.activeTour = null;
  if (!silent) checkAchievements();
}
function grantCard(p, silent, text) {
  if (p.card) return;
  p.card = true;
  p.cardUntil = S.season + 1;
  if (p.user) {
    S.flags.card = true;
    if (!silent) addMail({ type: 'info', from: 'Tour-Büro', subject: 'Deine Tour Card', body: `Glückwunsch!\n\n${text}\n\nDeine Tour Card ist gültig bis Ende ${seasonYear(p.cardUntil)}. Damit bist du bei allen Turnieren der ${evName('pc', 'Players Series')} startberechtigt und kannst dich für die ${evName('et', 'Euro Tour')} qualifizieren.\n\nDas Tour-Büro` });
  }
  if (!silent) addNews(text, p.user ? 'big' : 'info');
}

/* ---------------- Finanzen ---------------- */
function book(what, amt) {
  if (!amt) return;
  S.money += amt;
  S.ledger = S.ledger || [];
  S.ledger.unshift({ y: seasonYear(), kw: curKw(), what, amt });
  if (S.ledger.length > 200) S.ledger.length = 200;
  if (amt > 0 && typeof brandCommission === 'function') brandCommission(what, amt);
}
function ledgerSum(year) {
  const l = (S.ledger || []).filter(x => x.y === year);
  return { inc: l.filter(x => x.amt > 0).reduce((a, x) => a + x.amt, 0), out: l.filter(x => x.amt < 0).reduce((a, x) => a + x.amt, 0) };
}

/* ---------------- Saisonziele ---------------- */
function makeGoals() {
  const u = U(), rk = oom(u) > 0 ? rankOf(0) : 999, g = [];
  const main = activeSponsor('main'), mg = typeof mgrOf === 'function' ? mgrOf() : null;
  const sp = 'sp', mgr = 'mgr';
  if (!u.card) g.push({ id: 'card', t: 'Hole dir eine Tour Card', reward: 2000, by: mgr });
  const target = rk <= 8 ? 4 : rk <= 16 ? 8 : rk <= 32 ? 16 : rk <= 64 ? 32 : u.card ? 64 : null;
  if (target) g.push({ id: 'rank', n: target, t: `Beende die Saison in den Top ${target}`, reward: target <= 16 ? 50000 : target <= 32 ? 20000 : 8000, by: mgr });
  g.push(rk <= 32 ? { id: 'majorsf', t: 'Erreiche ein Major-Halbfinale', reward: 30000, by: sp }
    : u.card ? { id: 'majorqf', t: 'Erreiche ein Major-Viertelfinale', reward: 10000, by: sp } : { id: 'wins', n: 20, t: 'Gewinne 20 Matches', reward: 1500, by: mgr });
  g.push(rk <= 64 ? { id: 'title', t: 'Gewinne ein Turnier', reward: rk <= 16 ? 40000 : 15000, by: sp } : { id: 'wc', t: 'Spiele bei der Weltmeisterschaft', reward: 5000, by: sp });
  // Hauptsponsor will dich im Fernsehen sehen
  if (main && u.card) { const n = rk <= 32 ? 6 : 3; g.push({ id: 'tv', n, t: `Spiele ${n} TV-Turniere`, reward: Math.max(2000, Math.round(main.base * 0.1 / 500) * 500), by: sp }); }
  return { season: S.season, list: g };
}
// Auftraggeber eines Ziels: Hauptsponsor oder Manager (wer gerade unter Vertrag ist)
function goalBy(g) {
  if (!g || !g.by) return null;
  if (g.by === 'sp') { const m = activeSponsor('main'); return m ? m.name : null; }
  if (g.by === 'mgr') { const m = typeof mgrOf === 'function' ? mgrOf() : null; return m ? m.n : null; }
  if (g.by === 'me') return 'Eigenes Ziel';
  return g.by;
}
function goalStatus(g) {
  if (g.by === 'me' && typeof mygStatus === 'function') { const r = mygStatus(g); if (r) return r; }
  const u = U(), hs = S.history.filter(h => h.season === S.season);
  const maj = hs.filter(h => EV[h.type] && EV[h.type].major);
  const reached = list => maj.some(h => list.includes(h.res));
  switch (g.id) {
    case 'card': return { done: u.card, prog: u.card ? 'erreicht' : 'offen' };
    case 'rank': { const r = oom(u) > 0 ? rankOf(0) : null; return { done: r != null && r <= g.n, prog: r ? 'aktuell #' + r : 'noch ohne Ranking', bar: r ? clamp(g.n / r, 0, 1) : 0, end: true }; }
    case 'majorqf': return { done: reached(['Viertelfinale', 'Halbfinale', 'Finalist', 'Sieger']), prog: maj.length ? 'bestes: ' + (maj.map(h => h.res).sort()[0]) : 'noch kein Major' };
    case 'majorsf': return { done: reached(['Halbfinale', 'Finalist', 'Sieger']), prog: maj.length ? maj.length + ' Majors gespielt' : 'noch kein Major' };
    case 'wins': return { done: u.sw >= g.n, prog: `${u.sw}/${g.n}`, bar: u.sw / g.n };
    case 'title': { const n = S.titles.filter(t => t.season === S.season).length; return { done: n > 0, prog: n ? n + ' Titel' : 'noch kein Titel' }; }
    case 'wc': return { done: hs.some(h => h.type === 'wc'), prog: hs.some(h => h.type === 'wc') ? 'dabei' : 'offen' };
    case 'tv': { const n = hs.filter(h => isTv(h.type)).length; return { done: n >= g.n, prog: `${Math.min(n, g.n)}/${g.n}`, bar: n / g.n }; }
  }
  return { done: false, prog: '' };
}
// Zwischendurch: erreichte Ziele melden (Prämie gibt es zum Saisonende)
function goalsCheck() {
  if (!S.goals || S.goals.season !== S.season) return;
  for (const g of S.goals.list) {
    if (g.hit) continue;
    const st = goalStatus(g); if (st.end || !st.done) continue;
    g.hit = true;
    const by = goalBy(g);
    addNews(`Saisonziel erreicht: ${g.t}${by && g.by !== 'me' ? ' – ' + by + ' ist zufrieden' : ''}. Prämie ${money(g.reward)} zum Saisonende.`, 'good');
  }
}
// Saisonende: Prämien, Folgen bei verfehlten Zielen, Brief vom Sponsor
function goalsSeasonEnd(summary) {
  const list = summary.goals || []; if (!list.length) return;
  const sp = activeSponsor('main');
  for (const g of list) {
    if (g.done) { book(`Saisonziel: ${g.t}`, g.reward); if (g.pop && typeof popAdd === 'function') popAdd(g.pop); if (sp && g.sp) S.sponsorMood = (S.sponsorMood || 0) + 1; }
    else if (sp && g.sp) { S.sponsorMood = (S.sponsorMood || 0) - 2; if (typeof popAdd === 'function') popAdd(-0.8); }
  }
  const mine = sp ? list.filter(g => g.sp) : [];
  if (mine.length) {
    const ok = mine.filter(g => g.done).length, first = U().name.split(' ')[0];
    const body = ok === mine.length ? `Hallo ${first},\n\nalle unsere Ziele für die Saison sind erreicht – großartig! Die Prämien sind überwiesen.\n\nWir freuen uns auf das nächste Jahr.\n${sp.name}`
      : ok ? `Hallo ${first},\n\n${ok} von ${mine.length} unserer Saisonziele hast du erreicht. Die Prämien dafür sind überwiesen – beim Rest erwarten wir nächstes Jahr mehr.\n\n${sp.name}`
      : `Hallo ${first},\n\nehrlich gesagt sind wir enttäuscht: Keines unserer Saisonziele wurde erreicht. Wir halten an der Partnerschaft fest, aber das muss sich ändern.\n\n${sp.name}`;
    addMail({ type: 'info', from: sp.name, subject: `Saisonbilanz ${summary.year}`, body });
    if (typeof sponsorMoodCheck === 'function') sponsorMoodCheck(null);
  }
}

/* ---------------- Saisonende ---------------- */
function seasonOver() { return S.evIdx >= S.calendar.length; }
/* ---------------- Feld-Stärke über die Jahre stabil halten ----------------
   Ohne Bremse steigen die Averages von Saison zu Saison (Talente wachsen schneller nach,
   als Altstars nachlassen) – nach 20 Jahren wäre Platz 100 so stark wie heute Platz 40.
   Darum wird die Verteilung beim ersten Saisonende gemerkt (31 Stützpunkte von Platz 1
   bis zum letzten) und danach jedes Jahr zur Hälfte wieder angenähert. Wer sich verbessert,
   steigt weiter in der Rangfolge – nur das Gesamtniveau des Feldes bleibt gleich. */
function fieldRefOf(L) {
  const a = L.map(p => p.avg).sort((x, y) => y - x);
  return a.length < 50 ? null : Array.from({ length: 31 }, (_, i) => +a[Math.round(i / 30 * (a.length - 1))].toFixed(1));
}
function fieldNormalize(L) {
  const ref = S.fieldRef;
  if (!Array.isArray(ref) || ref.length !== 31 || L.length < 50) return;
  const sorted = L.slice().sort((a, b) => b.avg - a.avg), n = sorted.length;
  sorted.forEach((p, i) => {
    const q = i / (n - 1) * 30, k = Math.min(29, Math.floor(q)), want = ref[k] + (ref[k + 1] - ref[k]) * (q - k);
    p.avg = +clamp(p.avg + (want - p.avg) * 0.5, 50, 106).toFixed(1);
  });
}
function endSeason(silent = false) {
  if (typeof farewellSeasonEnd === 'function') farewellSeasonEnd();
  if (typeof rumSeasonEnd === 'function') rumSeasonEnd(silent);
  if (typeof recSeasonEnd === 'function') recSeasonEnd(silent);
  const u = U();
  const review = !silent && typeof buildReview === 'function' ? buildReview() : null;
  const summary = { season: S.season, year: seasonYear(), rank: rankOf(0), earnings: u.prize[0], titles: S.titles.filter(t => t.season === S.season).length,
    record: `${u.sw}–${u.sl}`, avg: seasonAvg(u), events: [] };
  // Saison-Awards
  const act = activePlayers();
  const best = (arr, key) => arr.slice().sort((a, b) => key(b) - key(a))[0];
  const poy = best(act, p => p.prize[0]);
  const newc = best(act.filter(p => p.age <= 23), p => p.prize[0]);
  const proAvg = p => p.user ? seasonAvg(p) / diffFactor() : seasonAvg(p);
  const bavg = best(act.filter(p => p.sw + p.sl >= 15), proAvg);
  const m180 = best(act, p => p.s180);
  S.awards = S.awards || [];
  S.awards.unshift({ y: seasonYear(), poy: poy?.id, newc: newc?.id, avg: bavg?.id, avgV: bavg ? +proAvg(bavg).toFixed(2) : 0, m180: m180?.id, n180: m180?.s180 || 0 });
  if (S.awards.length > 30) S.awards.length = 30;
  if (typeof galaNominees === 'function') S.awards[0].nom = galaNominees();
  summary.awards = S.awards[0];
  if (review) { review.awards = S.awards[0]; summary.review = review; }
  // Saisonziele auswerten
  if (!silent && S.goals && S.goals.season === S.season) {
    summary.goals = S.goals.list.map(g => ({ ...g, by: goalBy(g), sp: g.by === 'sp', done: goalStatus(g).done }));
    goalsSeasonEnd(summary);
  }
  const top64 = new Set(ranking().filter(p => p.card || p.user).slice(0, 64).map(p => p.id));
  for (const p of activePlayers()) {
    if (p.card && p.cardUntil <= S.season) {
      if (top64.has(p.id)) { p.cardUntil = S.season + 2; if (p.user) summary.events.push('Tour Card durch Top-64-Platzierung verlängert.'); }
      else { p.card = false; if (p.user) summary.events.push('Tour Card verloren (nicht in den Top 64). Zurück zur Q-School.'); }
    } else if (p.user && p.card) summary.events.push(`Tour Card gültig bis Ende ${seasonYear(p.cardUntil)}.`);
  }
  for (const p of dtRanking().filter(p => !p.card).slice(0, 2)) {
    p.card = true; p.cardUntil = S.season + 2;
    if (p.user) { S.flags.card = true; summary.events.push('Als Top 2 der Development Tour bekommst du eine Tour Card.'); }
  }
  for (const p of ctRanking().slice(0, 2)) {
    if (p.ct <= 0) continue;
    p.card = true; p.cardUntil = S.season + 2;
    if (p.user) { S.flags.card = true; summary.events.push('Als Top 2 der Challenge Tour bekommst du eine Tour Card.'); }
  }
  if (!silent && typeof pathSummaryEvents === 'function') pathSummaryEvents(summary);
  if (!silent && typeof brandSeasonEnd === 'function') brandSeasonEnd(summary);
  if (!silent && typeof talentSeasonEnd === 'function') talentSeasonEnd(summary);
  if (typeof histSeasonEnd === 'function') histSeasonEnd();
  for (const p of S.players) { p.prize = [0, p.prize[0]]; p.ct = 0; p.pc = 0; p.et = 0; p.dt = 0; p.ws = 0; p.sw = 0; p.sl = 0; p.sAvg = 0; p.sAvgN = 0; p.s180 = 0; p.hiCo = 0; p.nine = 0; p.hiAvg = 0; }
  if (!S.fieldRef) S.fieldRef = fieldRefOf(activePlayers().filter(p => !p.user));
  const devd = [];
  for (const p of activePlayers()) {
    const atB = !p.user && typeof playerAttrs === 'function' ? playerAttrs(p) : null;
    p.age++;
    if (p.user) continue;
    devd.push([p, atB]);
    let d;
    if (p.age < 23) d = R.normal(1.6 + (p.talent || 0), 1.4);
    else if (p.age < 28) d = R.normal(0.7 + (p.talent || 0) * 0.5, 1.2);
    else if (p.age < 34) d = R.normal(0, 1.1);
    else if (p.age < 40) d = R.normal(-0.7, 1.1);
    else d = R.normal(-1.4, 1.2);
    // Weltklasse wird nicht endlos besser: Zuwachs flacht oberhalb von Ø 88 ab, ab Ø 103 ist Schluss
    if (d > 0 && p.avg > 88) d *= clamp((103 - p.avg) / 15, 0, 1);
    p.avg = +clamp(p.avg + d, 50, 106).toFixed(1);
    const retireChance = p.forceRetire ? 1 : p.age >= 38 ? (p.age - 37) * 0.06 * (p.avg >= 88 ? 0.3 : 1) : (!p.card && p.age > 30 && p.avg < 70 ? 0.12 : 0);
    if (R.chance(retireChance)) {
      p.retired = true; p.card = false; p.fat = 0;
      if (typeof hofInduct === 'function') hofInduct(p, silent);
      if (typeof proRetireAI === 'function') proRetireAI(p);
      if (!silent && p.titles > 2) addNews(`${p.name} beendet mit ${p.age} Jahren seine Karriere (${p.titles} Titel).`, 'info');
    }
  }
  fieldNormalize(devd.map(x => x[0]).filter(p => !p.retired));
  if (typeof attrsDevelop === 'function') for (const [p, atB] of devd) attrsDevelop(p, atB);
  while (activePlayers().length < 300) makeAI('young');
  S.season++;
  S.calendar = genCalendar();
  S.evIdx = 0;
  S.qsPts = {};
  S.pl = null;
  S.rankPrev = null;
  if (silent) plPlayers();
  if (!silent) {
    S.seasonSummaries.unshift(summary);
    (S.inbox || []).forEach(m => { if (m.status === 'open') m.status = 'expired'; });
    S.sponsors = (S.sponsors || []).filter(c => {
      c.seasonsLeft--;
      if (c.seasonsLeft <= 0) {
        addNews(`Dein Vertrag mit ${c.name} ist ausgelaufen.`, 'info');
        if (R.chance(0.6)) sponsorMail(makeOffer(c.cat, c), true);
        return false;
      }
      book(`Saisongage ${c.name}`, c.base);
      return true;
    });
    maybeSponsorMail('start');
    if (typeof storySeasonEnd === 'function') storySeasonEnd(summary);
    if (typeof proSeasonEnd === 'function') proSeasonEnd(summary);
    const A = summary.awards;
    if (A.poy != null) addNews(`Spieler des Jahres ${A.y}: ${P(A.poy).user ? 'Du!' : P(A.poy).name}. Newcomer: ${A.newc != null ? P(A.newc).name : '–'}.`, 'big');
    S.goals = makeGoals();
    announcePL();
    if (typeof compactSave === 'function') compactSave(false);
    addNews(S.post ? `Die Saison ${seasonYear()} beginnt.` : S.amateur && !S.amateur.ended ? `Die Saison ${seasonYear()} beginnt – wieder in der Kneipenliga.` : `Die Saison ${seasonYear()} beginnt. Dein Ranking: #${rankOf(0)}.`, 'big');
    checkAchievements();
    save();
  }
  return summary;
}

/* ---------------- Postfach ---------------- */
function addMail(m) {
  S.inbox = S.inbox || [];
  S.mailId = (S.mailId || 0) + 1;
  S.inbox.unshift({ id: S.mailId, y: seasonYear(), kw: curKw(), read: false, status: m.offer ? 'open' : null, ...m });
  if (S.inbox.length > 100) S.inbox.length = 100;
}
function unreadMails() { return (S.inbox || []).filter(m => !m.read).length; }
function expireOffers() {
  const y = seasonYear(), kw = curKw();
  (S.inbox || []).forEach(m => { if (m.status === 'open' && m.offer && (m.y < y || kw > m.offer.untilKw)) m.status = 'expired'; });
}

/* ---------------- Sponsoren (melden sich im Saisonverlauf per Mail) ---------------- */
const SPONSOR_CATS = { darts: 'Ausrüster', main: 'Hauptsponsor', partner: 'Partner' };
const FICT_SPONSORS = { // nach Ansehen sortiert – vorne die großen Marken
  darts: ['Arrowcraft', 'Treble Tech', 'Tungsten Works', 'Oche Pro', 'Bullseye Gear', 'Arrow Masters'],
  main: ['Checkout Bank', 'Maximum Sports', 'Atlas Energie', 'OcheWear', 'Nordstern Versicherung', 'Brauhaus Krone'],
  partner: ['Velocity Watches', 'Bullseye Energy', 'Nordwind Reisen', 'Checkout Cola', 'Optima Tech', 'Ton80 Drinks'],
};
// Kleine Firmen aus der Region – so fängt jede Karriere an
const LOCAL_SPONSORS = {
  darts: ['Dartshop am Markt', 'Steel Tip Pro', 'Board Kings', 'FlightLine'],
  main: ['Autohaus Berger', 'Brauerei Hofmann', 'Elektro Stein', 'Fliesen Krause', 'Bäckerei Lang', 'Getränke Vogt'],
  partner: ['Oche Kebab', 'Sportbar Doppel 16', 'Fitness Nord', 'Optik Klar', 'Pizzeria Treble', 'Getränkemarkt Sonne'],
};
// Sponsor-Stufe: 0 = ohne Tour Card … 5 = Top 8 (Popularität hebt eine Stufe)
function sponsorTier() {
  const rk = oom(U()) > 0 ? rankOf(0) : 999, card = U().card;
  const t = !card ? 0 : rk <= 8 ? 5 : rk <= 16 ? 4 : rk <= 32 ? 3 : rk <= 64 ? 2 : 1;
  return Math.min(5, t + ((S.pop || 0) >= 60 && t >= 1 ? 1 : 0));
}
// Listen sind nach Ansehen sortiert: große Marken nur für Spieler aus der Weltspitze
function sponsorPool(cat, tier = sponsorTier()) {
  const priv = S.sponsorNames || (S.realNames && typeof window !== 'undefined' && window.PRIVATE_ROSTER && window.PRIVATE_ROSTER.sponsors) || null;
  const big = priv && priv[cat] && priv[cat].length ? priv[cat] : FICT_SPONSORS[cat];
  const half = Math.ceil(big.length / 2);
  if (tier >= 4) return big.slice(0, half);
  if (tier >= 2) return big.slice(half);
  return LOCAL_SPONSORS[cat];
}
// Popularität macht Sponsoren großzügiger: 0 → ×0,8 · 25 → ×1 · 100 → ×1,6
function popFactor() { return 0.8 + (S.pop || 0) / 100 * 0.8; }
function sponsorBase() {
  const rk = oom(U()) > 0 ? rankOf(0) : 999, card = U().card;
  const tier = !card ? 0 : rk <= 8 ? 5 : rk <= 16 ? 4 : rk <= 32 ? 3 : rk <= 64 ? 2 : 1;
  const form = S.titles.filter(t => t.season === S.season).length ? 1.3 : 1;
  return [1200, 5000, 14000, 40000, 90000, 220000][tier] * form;
}
function activeSponsor(cat) { return (S.sponsors || []).find(c => c.cat === cat); }
function makeOffer(cat, renew) {
  const base = sponsorBase() * { darts: 0.6, main: 1, partner: 0.3 }[cat] * (0.85 + Math.random() * 0.35) * popFactor() * (typeof brandOfferBoost === 'function' ? brandOfferBoost() : 1);
  const taken = new Set((S.sponsors || []).map(c => c.name));
  const pool = sponsorPool(cat).filter(n => !taken.has(n));
  const name = renew ? renew.name : R.pick(pool.length ? pool : sponsorPool(cat));
  return {
    cat, name, renew: !!renew, seasons: R.int(1, cat === 'darts' ? 3 : 2),
    base: Math.round(base / 50) * 50, winBonus: Math.round(base * 0.02 / 10) * 10, titleBonus: Math.round(base * 0.25 / 50) * 50,
    untilKw: Math.min(52, curKw() + 4),
  };
}
function sponsorMail(o, renew) {
  const what = { darts: 'als Ausrüster mit Darts, Flights und Schäften ausstatten', main: 'als Hauptsponsor auf deinem Trikot begleiten', partner: 'als Partner unterstützen' }[o.cat];
  addMail({
    type: 'sponsor', from: o.name, subject: renew ? `Vertragsverlängerung – ${o.name}` : `Sponsoring-Angebot · ${SPONSOR_CATS[o.cat]}`,
    body: `Hallo ${U().name.split(' ')[0]},\n\n${renew ? 'dein Vertrag mit uns läuft aus – wir würden gern weitermachen' : 'deine Auftritte auf der Tour sind uns aufgefallen. Wir würden dich gern ' + what}, ` +
      `für ${o.seasons} Saison${o.seasons > 1 ? 's' : ''}.\n\nDas Angebot gilt bis KW ${o.untilKw}.\n\nSportliche Grüße\nDas Team von ${o.name}`,
    offer: o,
  });
}
// trigger: 'title' | 'final' | 'deep' | 'week' | 'start'
function maybeSponsorMail(trigger) {
  const pTrig = { title: 0.75, final: 0.5, deep: 0.28, week: 0.04, start: 1 }[trigger] || 0;
  const open = new Set((S.inbox || []).filter(m => m.status === 'open' && m.offer).map(m => m.offer.cat));
  const cats = Object.keys(SPONSOR_CATS).filter(c => !activeSponsor(c) && !open.has(c));
  if (!cats.length) return;
  const cat = trigger === 'start' ? (cats.includes('main') ? 'main' : cats[0]) : R.pick(cats);
  if (!R.chance(pTrig * (cat === 'partner' ? 1.2 : 1) * (trigger === 'start' ? 1 : (0.7 + (S.pop || 0) / 100 * 0.8) * (typeof brandReach === 'function' ? brandReach() : 1)))) return;
  sponsorMail(makeOffer(cat));
}
function answerOffer(mailId, accept) {
  const m = (S.inbox || []).find(x => x.id === mailId);
  if (!m || m.status !== 'open') return false;
  if (!accept) { m.status = 'declined'; save(); return true; }
  const o = m.offer;
  S.sponsors = S.sponsors || [];
  const cur = activeSponsor(o.cat);
  if (cur) { S.sponsors = S.sponsors.filter(c => c !== cur); if (cur.name !== o.name) addNews(`Vertrag mit ${cur.name} aufgelöst.`, 'info'); }
  S.sponsors.push({ cat: o.cat, name: o.name, base: o.base, winBonus: o.winBonus, titleBonus: o.titleBonus, seasonsLeft: o.seasons, since: seasonYear() });
  book(`Saisongage ${o.name}`, o.base);
  m.status = 'accepted';
  addNews(`Neuer ${SPONSOR_CATS[o.cat]}: ${o.name} (${money(o.base)} pro Saison).`, 'good');
  save();
  return true;
}
function makeSponsorOffers() { return null; } // ersetzt durch Mails
function chooseSponsor() { }

/* ---------------- Match-Ergebnis des Spielers ---------------- */
function recordUserMatch(M, kind, oppId) {
  const st = M.stats[0];
  const won = M.winner === 0;
  const avg = statAvg(st);
  for (const C of [S.career, seasonStatsObj()]) {
    C.matches++; if (won) C.wins++;
    C.legs += M.legWinners.length; C.legsWon += st.legsWon;
    if (M.sim) { C.simM = (C.simM || 0) + 1; continue; } // simuliert: nur Ergebnis, keine Wurfstatistik
    for (const k of ['points', 'darts', 'f9p', 'f9d', 's100', 's140', 's180', 'coHit', 'coAtt', 'nine']) C[k] += st[k];
    C.hiCo = Math.max(C.hiCo, st.hiCo);
    C.hiScore = Math.max(C.hiScore || 0, st.hiScore);
    if (st.bestLeg && (!C.bestLeg || st.bestLeg < C.bestLeg)) C.bestLeg = st.bestLeg;
    C.hiAvg = Math.max(C.hiAvg, avg);
    if (st.pr) C.pr = prMerge(C.pr || {}, st.pr);
    C.dd = mergeDd(C.dd || {}, st.dd); C.sc = (C.sc || [0, 0, 0]).map((x, k) => x + ((st.sc || [])[k] || 0));
    if (st.seg) C.seg = segMerge(C.seg, st.seg);
  }
  if (!M.sim) {
    if (st.darts >= 9) S.recentAvgs.push(+avg.toFixed(2));
    if (S.recentAvgs.length > 30) S.recentAvgs.shift();
    S.avgHistory.push({ s: S.season, a: +avg.toFixed(1), w: won, k: kind });
    if (S.avgHistory.length > 200) S.avgHistory.shift();
    U().avg = +userRating().toFixed(1);
  }
  if (oppId != null) {
    const h = S.h2h[oppId] || (S.h2h[oppId] = { w: 0, l: 0 });
    won ? h.w++ : h.l++;
    const log = S.h2hLog[oppId] || (S.h2hLog[oppId] = []);
    const T = S.activeTour;
    log.unshift({ y: seasonYear(), e: T ? T.name : '', s: scoreText(M), w: won, a: M.sim ? null : +avg.toFixed(1), sim: M.sim ? 1 : undefined });
    if (log.length > 10) log.length = 10;
    if (won) (S.sponsors || []).forEach(c => c.winBonus && book(`Siegprämie ${c.name}`, c.winBonus));
  }
  if (typeof chalAfterMatch === 'function') chalAfterMatch(M);
  if (typeof revengeMark === 'function') revengeMark(oppId);
  if (typeof storyAfterMatch === 'function') storyAfterMatch(M, kind, oppId);
  if (typeof proAfterMatch === 'function') proAfterMatch(M, kind, oppId);
  if (typeof lifeAfterMatch === 'function') lifeAfterMatch(M, kind, oppId);
  if (typeof feelAfterMatch === 'function') feelAfterMatch(M, kind, oppId);
  // Karriere-Matches zählen auch für den Trainingsplan des eigenen Profils
  if (!M.sim && typeof planEvent === 'function' && typeof APP !== 'undefined' && APP && !(M.p && M.p[0] && M.p[0].team)) planEvent(APP.main, { kind: 'x01', won, avg, tons: st.s100 + st.s140 + st.s180 });
  if (!M.sim && st.s180 >= 3) addNews(`${st.s180} × 180 in einem Match.`, 'good');
  if (!M.sim && st.hiCo >= 150) addNews(`High Finish: ${st.hiCo} ausgecheckt.`, 'good');
  if (!M.sim && st.nine) addNews('NEUN-DARTER!', 'big');
  checkAchievements();
  save();
}
function seasonStatsObj() { return S.seasonStats[S.season] || (S.seasonStats[S.season] = newCareerStats()); }

/* ---------------- Erfolge ---------------- */
const ACHIEVEMENTS = [
  { id: 'first_match', t: 'Debüt', d: 'Bestreite dein erstes Karriere-Match', c: s => s.career.matches >= 1 },
  { id: 'first_win', t: 'Erster Sieg', d: 'Gewinne ein Karriere-Match', c: s => s.career.wins >= 1 },
  { id: 'wins25', t: 'Siegertyp', d: 'Gewinne 25 Karriere-Matches', c: s => s.career.wins >= 25 },
  { id: 'wins100', t: 'Hundert Siege', d: 'Gewinne 100 Karriere-Matches', c: s => s.career.wins >= 100 },
  { id: 'max1', t: 'One Hundred and Eighty', d: 'Wirf deine erste 180', c: s => s.career.s180 >= 1 },
  { id: 'max50', t: 'Maximum-Maschine', d: '50 × 180 in der Karriere', c: s => s.career.s180 >= 50 },
  { id: 'ton_co', t: 'Ton-Plus Checkout', d: 'Checke 100 oder mehr', c: s => s.career.hiCo >= 100 },
  { id: 'co150', t: 'Showtime', d: 'Checke 150 oder mehr', c: s => s.career.hiCo >= 150 },
  { id: 'bigfish', t: 'The Big Fish', d: 'Checke 170', c: s => s.career.hiCo >= 170 },
  { id: 'leg15', t: 'Schnelles Leg', d: 'Gewinne ein Leg mit max. 15 Darts', c: s => s.career.bestLeg && s.career.bestLeg <= 15 },
  { id: 'leg12', t: 'Blitz-Leg', d: 'Gewinne ein Leg mit max. 12 Darts', c: s => s.career.bestLeg && s.career.bestLeg <= 12 },
  { id: 'nine', t: 'Perfektion', d: 'Wirf einen Neun-Darter', c: s => s.career.nine >= 1 },
  { id: 'avg60', t: 'Solide', d: 'Match-Average über 60', c: s => s.career.hiAvg >= 60 },
  { id: 'avg80', t: 'Stark', d: 'Match-Average über 80', c: s => s.career.hiAvg >= 80 },
  { id: 'avg100', t: 'Ton-Average', d: 'Match-Average über 100', c: s => s.career.hiAvg >= 100 },
  { id: 'card', t: 'Tour Card', d: 'Hole dir eine Tour Card', c: s => !!s.flags.card },
  { id: 'title1', t: 'Erster Titel', d: 'Gewinne ein Turnier', c: s => s.titles.length >= 1 },
  { id: 'titles10', t: 'Seriensieger', d: 'Gewinne 10 Turniere', c: s => s.titles.length >= 10 },
  { id: 'pl', get t() { return evName('pl', 'Elite League'); }, get d() { return 'Qualifiziere dich für die ' + evName('pl', 'Elite League'); }, c: s => !!(s.pl && s.pl.players.includes(0)) },
  { id: 'major', t: 'Major-Champion', d: 'Gewinne ein Major', c: s => s.titles.some(t => t.major) },
  { id: 'wc', t: 'Weltmeister', d: 'Gewinne die Weltmeisterschaft', c: s => s.titles.some(t => t.type === 'wc') },
  { id: 'top64', t: 'Top 64', d: 'Erreiche die Top 64 der Weltrangliste', c: s => rankOf(0) <= 64 && oom(U()) > 0 },
  { id: 'top16', t: 'Top 16', d: 'Erreiche die Top 16', c: s => rankOf(0) <= 16 && oom(U()) > 0 },
  { id: 'top1', t: 'Nummer 1', d: 'Werde Weltranglisten-Erster', c: s => rankOf(0) === 1 && oom(U()) > 0 },
  { id: 'money100k', t: 'Sechsstellig', d: '100.000 € Preisgeld insgesamt', c: s => s.earnings >= 100000 },
  { id: 'money1m', t: 'Millionär', d: '1.000.000 € Preisgeld insgesamt', c: s => s.earnings >= 1000000 },
];
let newAchievements = [];
function checkAchievements() {
  if (typeof goalsCheck === 'function') try { goalsCheck(); } catch (e) { }
  for (const a of ACHIEVEMENTS) {
    if (S.achievements[a.id]) continue;
    try {
      if (a.c(S)) {
        S.achievements[a.id] = { season: S.season, at: Date.now() };
        newAchievements.push(a);
        addNews(`Erfolg freigeschaltet: ${a.t}`, 'good');
      }
    } catch (e) { }
  }
}

/* ---------------- Kader (eigene Spielerdaten) ---------------- */
function applyRoster(list, history) {
  const ai = activePlayers().filter(p => !p.user).sort((a, b) => oom(b) - oom(a) || b.avg - a.avg);
  const yr = seasonYear();
  let n = 0;
  list.forEach((r, i) => {
    const p = ai[i];
    if (!p || !r || !r.name) return;
    p.name = String(r.name).slice(0, 40);
    p.nick = r.nick ? String(r.nick).slice(0, 40) : '';
    if (r.country) p.country = String(r.country).toUpperCase();
    if (r.avg) p.avg = clamp(+r.avg, 40, 110);
    if (r.born) { p.born = +r.born; p.age = yr - p.born; } else if (r.age) p.age = clamp(+r.age, 15, 70);
    if (r.dbl != null) p.dbl = +r.dbl;
    if (r.werte && typeof setAttrs === 'function') setAttrs(p, r.werte);
    if (r.titles != null) { p.titles = +r.titles; p.majors = +(r.majors || 0); p.wc = +(r.wc || 0); p.titleList = []; p.recent = []; }
    p.talent = p.age < 24 ? Math.max(p.talent || 0, 1) : 0;
    delete PHOTOS[ck(p.id)];
    n++;
  });
  // Echte Siegerlisten (Ehrentafel) und Titel-Historie der Spieler
  if (history) {
    S.honours = {};
    const byName = {};
    S.players.forEach(p => byName[p.name] = p);
    for (const [type, rows] of Object.entries(history)) {
      S.honours[type] = rows.map(([y, name]) => ({ y, w: byName[name] ? byName[name].id : null, wn: name, ru: null, sc: '' }));
      rows.forEach(([y, name]) => {
        const p = byName[name];
        if (p) p.titleList.push({ s: null, y, n: type === 'plo' ? evName('pl', 'Elite League') : evName(type, EV[type].label), major: true });
      });
    }
    S.players.forEach(p => p.titleList && p.titleList.sort((a, b) => b.y - a.y));
  }
  savePhotos();
  S.recs = null; S.recsMe = {}; // Rekordbuch passend zum neuen Kader neu anlegen
  return n;
}
// Vom Spiel erfundener Name? (Vor- und Nachname aus den Namenslisten eines Landes, evtl. mit „-12“)
function isGenName(name) {
  const n = String(name || '').replace(/-\d+$/, '');
  for (const C of Object.values(COUNTRIES)) {
    if (!C || !C.first || !C.last) continue;
    for (const f of C.first) if (n.startsWith(f + ' ') && C.last.includes(n.slice(f.length + 1))) return true;
  }
  return false;
}
// Neue Kaderdatei in eine laufende Karriere übernehmen, ohne jemanden umzubenennen, der schon echt ist:
// Spieler aus der Datei, die es schon gibt, bleiben, wie sie sind. Die fehlenden übernehmen der Reihe
// nach (Stärkste zuerst) die Plätze der vom Spiel erfundenen Spieler – samt deren Karriere-Ergebnissen.
// Selbst umbenannte Spieler und Rivalen mit Vorgeschichte bleiben unangetastet.
function mergeRoster(list, reserve) {
  const key = n => String(n || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const have = new Set(S.players.map(p => key(p.name)));
  const missing = (list || []).filter(r => r && r.name && !have.has(key(r.name)));
  const rival = p => { const r = S.rivals && S.rivals[p.id]; return !!(r && (r.ann || r.heat >= 25)); };
  const slots = activePlayers().filter(p => !p.user && !rival(p) && isGenName(p.name)).sort((a, b) => oom(b) - oom(a) || b.avg - a.avg);
  const yr = seasonYear(); let added = 0;
  missing.forEach((r, i) => {
    const p = slots[i]; if (!p) return;
    p.name = String(r.name).slice(0, 40);
    p.nick = r.nick ? String(r.nick).slice(0, 40) : '';
    if (r.country) p.country = String(r.country).toUpperCase();
    if (r.born) { p.born = +r.born; p.age = yr - p.born; } else if (r.age) { p.age = clamp(+r.age, 15, 70); delete p.born; }
    if (r.werte && typeof setAttrs === 'function') setAttrs(p, r.werte);
    p.talent = p.age < 24 ? Math.max(p.talent || 0, 1) : 0;
    delete PHOTOS[ck(p.id)];
    if (S.recs) for (const rec of Object.values(S.recs)) if (rec && rec.id === p.id) rec.n = p.name;
    have.add(key(p.name)); added++;
  });
  if (reserve) S.reserve = reserve.filter(r => r && r.name && !have.has(key(r.name)));
  if (added) savePhotos();
  return { added, missing: missing.length, slots: slots.length };
}
function rosterExport() {
  return {
    _hinweis: 'Kaderdatei für Darts Career. Reihenfolge = Rangliste. Felder: name, nick, country (Ländercode), avg (Pro-Average), age.',
    players: activePlayers().filter(p => !p.user).sort((a, b) => oom(b) - oom(a)).slice(0, 128)
      .map(p => ({ name: p.name, nick: p.nick, country: p.country, avg: p.avg, age: p.age }))
  };
}
function parseRosterFull(d) {
  return { list: parseRoster(d), history: d && d.history ? d.history : null, events: d && d.events ? d.events : null, sponsors: d && d.sponsors ? d.sponsors : null,
    reserve: d && Array.isArray(d.reserve) ? d.reserve.filter(r => r && r.name).slice(0, 400) : null };
}
function parseRoster(d) {
  const list = Array.isArray(d) ? d : d && Array.isArray(d.players) ? d.players : null;
  if (!list || !list.length) throw new Error('Keine Spieler gefunden');
  return list;
}

function money(n) { return (n || 0).toLocaleString('de-DE') + ' €'; }

if (typeof module !== 'undefined') module.exports = {};
