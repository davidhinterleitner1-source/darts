/* ============================================================
   Karriere-Selbsttest (ohne Browser)
   Spielt mehrere Saisons automatisch durch und prüft dabei
   Marke, Extras, Speicher-Verkleinerung und Notfall-Speichern.

   Aufruf im Projektordner:
     node tools/test-career.js            (3 Saisons, Average 48)
     node tools/test-career.js 6 75       (6 Saisons, Average 75)
   Endet mit Exit-Code 1, wenn ein Fehler auftritt.
   ============================================================ */
const fs = require('fs'), vm = require('vm'), path = require('path');
const SEASONS = +(process.argv[2] || 3), AVG = +(process.argv[3] || 48);
const ROOT = path.join(__dirname, '..');
const FILES = ['i18n-en', 'i18n', 'kv', 'core', 'career', 'wcup', 'story', 'pro', 'tv', 'paths', 'brand', 'gear', 'life', 'feel', 'seasonplus', 'extras', 'attrs', 'world', 'board', 'logos', 'calls', 'storage', 'faces', 'mods', 'onboard', 'moments', 'camera'];

// Browser-Speicher nachbauen, mit einstellbarer Grenze
const store = {}; let quota = Infinity;
const used = () => Object.entries(store).reduce((a, [k, v]) => a + k.length + v.length, 0);
const localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { v = String(v); if (used() - (store[k] || '').length + v.length > quota) throw new Error('QuotaExceededError'); store[k] = v; },
  removeItem: k => { delete store[k]; },
  key: i => Object.keys(store)[i] ?? null,
  get length() { return Object.keys(store).length; },
};
const toasts = [];
// Bilder-Speicher (IndexedDB) für Mods nachbauen
const media = new Map();
const MEDIA = { put: async (k, v) => { media.set(k, v); }, get: async k => media.get(k), del: async k => { media.delete(k); },
  keys: async pre => [...media.keys()].filter(k => String(k).startsWith(pre)) };
const ctx = { localStorage, console, Math, Date, JSON, Set, Map, Object, Array, Number, String, Error, Promise, Blob, TextDecoder, MEDIA,
  URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} }, setTimeout: f => { try { f(); } catch (e) { } return 0; } };
vm.createContext(ctx);

// UI-Helfer, die im Test nichts anzeigen müssen
const STUBS = `
var APP = { main: 1, records: { 1: {} }, hof: [] }; function saveApp() {}
function ymd(d = new Date()) { return d.toISOString().slice(0, 10); }
var TRAININGS = { scoring: { name: 'Scoring', better: 'high' } }; var PLAN_TARGETS = { scoring: [30, 42, 55, 68, 82] }; function planLevel() { return 3; }
function f1(x) { return (x || 0).toFixed(1); } function setting() { return true; }
function isCareerCtx(c) { return c && ['tour', 'qual', 'wcup'].includes(c.kind); } var AM = null;
function esc(s) { return String(s); } var LASTMODAL = ''; function modal(h) { LASTMODAL = h; } function closeModal() {}
function shortMoney(n) { return Math.round(n / 1000) + 'k'; } function ic() { return '<i>'; } function avatar() { return '<a>'; }
function emblem() { return '<e>'; } function tierCls(t) { return t; } function renderHub() {} var TAB = 'home';
function fmtKB(n) { return Math.round(n / 1024) + ' KB'; }
function confetti() {} function hueOf() { return 1; } function $() { return null; } function initials(n) { return n[0]; } function sponsorsHTML() { return ''; }
`;
const src = FILES.map(f => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8')).join('\n');
vm.runInContext(src + STUBS + 'this.__get = () => ({ S, SLOT });', ctx);
ctx.toast = m => toasts.push(m);

const errors = [], fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const run = code => vm.runInContext(code, ctx);

// ---------- Saisons durchspielen ----------
run(`newCareer({ name: 'Test Spieler', nick: '', country: 'GER', home: 'Berlin', walkon: '', estAvg: ${AVG}, diff: 'standard', startCard: true, birth: '2000-05-17', arm: 'R', age: 26, mode: 'card' }, 1);`);
ctx.__errs = errors;
const playSeason = `(() => {
  const errs = __errs;
  function playUser(T, oppId, fmt) { const o = P(oppId); const M = simMatch(makeSkill(${AVG}, 0.3), makeSkill(o.avg, o.dbl), fmt); recordUserMatch(M, 'tour', oppId); return M; }
  let n = 0;
  while (!seasonOver() && n++ < 400) {
    try { hubBrand(); brandHomeHTML(); brandRowHTML(); storageHTML(); } catch (e) { errs.push('UI: ' + e.stack.slice(0, 300)); }
    const B = brand();
    if (!B.mgr && popOf() >= 20) { const ok = mgrMarket().list.filter(m => m.need <= popOf()); hireMgr(ok[ok.length - 1].id); }
    if (!coachOf() && S.money > 20000) hireCoach(coachMarket().list[1].id);
    try { gearCardsHTML(); openDartDesigner(); openShirtDesigner(); GD = null; for (const v of ['dart', 'shirt']) { GEAR_VIEW = v; hubGear(); } } catch (e) { errs.push('Ausrüstung: ' + e.stack.slice(0, 300)); }
    try { hubLife(); hubTimeline(); proTilesHTML(); for (const k of Object.keys(PRO_PAGES)) PRO_PAGES[k](); hubRecords(); careerRecords(); bestsellerHTML(); topGearHTML(); const t = ranking()[3]; if (t && !t.user) { gearProfileHTML(t); } if (S.money > 30000 && life().car === 'bus') lifeBuy('car', 'small'); if (S.money > 400000 && life().home === 'room') lifeBuy('home', 'house'); } catch (e) { errs.push('Lebensstil: ' + e.stack.slice(0, 300)); }
    try { if (mygNeedPick()) { mygCardHTML(); const o = mygOptions(); if (o.some(x => !x.reward || !x.t || /NaN|undefined/.test(x.t))) errs.push('Eigene Ziele: ungültige Auswahl ' + JSON.stringify(o)); MYG_SEL = [0, 4, 9].filter(k => k < o.length); mygSave(); __mygN = (typeof __mygN === 'number' ? __mygN : 0) + S.goals.list.filter(g => g.by === 'me').length; }
      for (const g of S.goals.list) { const st = goalStatus(g); if (!st || /NaN|undefined/.test(String(st.prog))) errs.push('Ziel-Status: ' + g.id + ' ' + JSON.stringify(st)); }
      for (const r of S.rumors || []) if (!r.text || /undefined|NaN/.test(r.text)) errs.push('Gerücht: ' + JSON.stringify(r));
    } catch (e) { errs.push('Ziele/Gerüchte: ' + e.stack.slice(0, 300)); }
    if (B.merch < 3 && S.money > MERCH[B.merch].cost * 3 && popOf() >= MERCH[B.merch].need) buyMerch();
    if (!B.sig && popOf() >= 25 && S.money > 60000) startSig();
    if ((!B.acad || B.acad.lvl < 3) && S.money > ACAD[B.acad ? B.acad.lvl : 0].cost * 2 && popOf() >= 30) buildAcad();
    if (B.shows.length && pro().fresh > 55) showDo(B.shows[0].id, false);
    const e = currentEvent(), el = eligibility(e);
    if (e.type === 'wcup' && el === 'yes') {
      try { wcupPartnerHTML(); const c = wcupCandidates(); if (c.length > 2) wcupSetPartner(c[2].id); } catch (x) { errs.push('Nations Cup: ' + x.stack.slice(0, 300)); }
    }
    ritual().sel = ['warm', 'song', 'focus', 'none'][n % 4];
    if (el === 'no') { skipEvent(); continue; }
    let T = startUserEvent(); if (T.stage === 'qual') T = qualifierDone(true);
    T = S.activeTour; if (T && !T.stage) autoAdvance(T);
    let g = 0;
    while (S.activeTour && g++ < 80) {
      T = S.activeTour;
      if (T.stage === 'wcup') { T = runTourToEnd(T); finishTour(T, false); break; }
      if (T.stage === 'groups') { if (T.pending != null) { const M = playUser(T, userOpponent(T), groupFmt(true)); groupSetUserResult(T, M); } groupAdvance(T); continue; }
      if (T.pending != null) { const M = playUser(T, userOpponent(T), userRoundFmt(T, T.round)); setUserResult(T, M); if (T.userOut) { T = runTourToEnd(T); finishTour(T, false); break; } }
      advanceTour(T); autoAdvance(T); if (T.done) finishTour(T, false);
    }
  }
  const line = 'Saison ' + seasonYear() + ': Rang ' + (rankOf(0) || '–') + ', Titel ' + S.titles.filter(t => t.season === S.season).length + ', Top-10 Ø ' + (ranking().filter(p => !p.user).slice(0, 10).reduce((a, p) => a + p.avg, 0) / 10).toFixed(1) + ', bester Ø ' + Math.max(...S.players.filter(p => !p.retired && !p.user).map(p => p.avg)).toFixed(1) + ', Spielstand ' + Math.round(JSON.stringify(S).length / 1024) + ' KB';
  endSeason();
  try { talentsHTML(); const t = talentList(1)[0]; if (t) talentHistHTML(t); } catch (x) { errs.push('Talente: ' + x.stack.slice(0, 300)); }
  return line;
})()`;
for (let s = 0; s < SEASONS; s++) {
  try { console.log(run(playSeason)); } catch (e) { errors.push('Saison ' + (s + 1) + ': ' + e.stack.slice(0, 400)); break; }
}
if (process.env.DC_DUMP) require('fs').writeFileSync(process.env.DC_DUMP, run('JSON.stringify(S)'));   // Spielstand zum Ansehen ablegen
try {
  const r = run(`({ rum: (S.rumors || []).length, rumNews: S.news.filter(n => n.type === 'rumor').length, solved: (S.rumors || []).filter(r => r.done).length, mine: S.goals.list.filter(g => g.by === 'me').length, set: typeof __mygN === 'number' ? __mygN : 0, led: (S.ledger || []).filter(l => /Saisonziel/.test(l.what)).length })`);
  check(r.rum > 0, 'Gerüchte: keine erzeugt ' + JSON.stringify(r));
  check(r.mine > 0 || r.set > 0, 'Eigene Saisonziele: nicht gesetzt ' + JSON.stringify(r));
  console.log(`Eigene Ziele & Gerüchte: ${r.set} eigene Ziele gesetzt, ${r.rum} Gerüchte diese Saison (${r.solved} aufgelöst), ${r.led} Zielprämien gebucht`);
} catch (e) { errors.push('Ziele/Gerüchte-Auswertung: ' + e.stack.slice(0, 300)); }

// ---------- Team & Ausrüstung: wechselnder Markt, alte Spielstände, Designer ----------
try {
  const r = run(`(() => {
    const P = pro(), B = brand(), cal = S.calendar, i0 = S.evIdx;
    const keep = JSON.stringify({ coach: P.coach, mgr: B.mgr, darts: P.darts, shirts: P.shirts, dartOn: P.dartOn, shirtOn: P.shirtOn, gearId: P.gearId, equip: P.equip, owned: P.owned || {}, money: S.money });
    const a1 = coachMarket().list.map(c => c.n).join(), a2 = coachMarket().list.map(c => c.n).join();
    const m1 = mgrMarket().list.map(m => m.role);
    const kw0 = curKw(), later = cal.findIndex(e => e.kw >= kw0 + 12);
    if (later > 0) S.evIdx = later;
    const b1 = coachMarket().list.map(c => c.n).join();
    S.evIdx = i0;
    // ganz alter Spielstand (Laden-Ausrüstung) und Build-65-Spielstand (ein Dart, ein Trikot)
    P.coach = { id: 'expro', since: 2026 }; B.mgr = { id: 'sport', since: 2026 };
    delete P.darts; delete P.shirts; delete P.dart; delete P.shirt; P.equip = { darts: 'sig', outfit: 'stage', board: 'std', mental: 'none' }; P.owned = { 'darts:sig': true, 'outfit:stage': true };
    const old = [coachOf().n, mgrOf().n, equipOf('darts').edge, equipOf('outfit').pop, dartSpec().w, P.shirts.length].join('|');
    delete P.darts; delete P.shirts; P.dart = { g: 24, w: 95, shaft: 'l', coat: 'gold' }; P.shirt = { c1: '#1d3b8f', sleeve: 'c2' };
    const b65 = [dartSpec().g, dartSpec().shaft, gearCount('dart'), shirtSpec().slc, shirtSpec().sleeve, P.dart === undefined].join('|');
    // Schrank: neues Set, Umbau nur Zubehör, zweites Set, wechseln, verkaufen
    S.money = 10000; P.darts = []; P.dartOn = null; P.shirts = []; P.shirtOn = null;
    const sp = dartSponsored() ? 380 : 0;
    GD = { kind: 'dart', v: dartNorm({ w: 95, g: 24 }) }; gdOrder();
    const id1 = P.dartOn, d1 = [S.money + sp, eq('edge', 0), dartSpec().g].join('|');
    GD = { kind: 'dart', edit: id1, v: Object.assign({}, dartSpec(), { f1: '#3d7fe0' }) }; gdOrder();
    const m2 = S.money;
    GD = { kind: 'dart', v: dartNorm(DART_PRESETS[1][1]) }; gdOrder();
    const id2 = P.dartOn, two = [P.darts.length, id2 !== id1, eq('edge', 0)].join('|');
    gearUse('dart', id1); const back = eq('edge', 0);
    const paid2 = gearGet('dart', id2).paid, m3 = S.money; gearSell('dart', id2);
    const sold = [P.darts.length, S.money - m3 === Math.round(paid2 * 0.3 / 5) * 5, P.dartOn === id1].join('|');
    GD = { kind: 'shirt', v: shirtNorm({ c1: '#1d3b8f', sleeve: 'long', num: '18x0', collar: 'henley' }) }; gdOrder();
    const sh = [eq('pop'), brandColors()[0], shirtSpec().num, P.shirts.length].join('|');
    const art = DART_PRESETS.every(p => { const x = dartArtSVG(p[1]); return x.startsWith('<svg') && x.endsWith('svg>') && !/NaN|undefined/.test(x); }) && Object.keys(SHIRT_PAT).every(k => !/NaN|undefined/.test(shirtSVG({ pat: k, sleeve: 'long', chest: 'text', ctext: 'Test', num: '7' }, 'back') + shirtSVG({ pat: k }, 'front')))
      && Object.keys(DART_GRIPS).every(k => !/NaN|undefined/.test(dartArtSVG({ grip: k, acc: 'rings', eng: 'AB', fpat: 'check', spin: 'spin', smat: 'carbon' })))
      && Object.keys(DART_FPAT).every(k => !/NaN|undefined/.test(dartArtSVG({ fpat: k, fl: 'fan' })));
    const st = dartStats(DART_DEF).every(([, v]) => v >= 5 && v <= 99);
    const fx = JSON.parse(keep); Object.assign(P, { coach: fx.coach, darts: fx.darts, shirts: fx.shirts, dartOn: fx.dartOn, shirtOn: fx.shirtOn, gearId: fx.gearId, equip: fx.equip, owned: fx.owned }); B.mgr = fx.mgr; S.money = fx.money;
    return { same: a1 === a2, rot: a1 !== b1, n: coachMarket().list.length, uniq: new Set(m1).size === m1.length, old, b65, d1, acc: 10000 - sp - 845 - m2, two, back, sold, sh, art, st };
  })()`);
  check(r.same && r.n === 4, 'Coach-Markt: nicht stabil');
  check(r.rot, 'Coach-Markt: wechselt nicht');
  check(r.uniq, 'Manager-Markt: doppelte Agenturen');
  check(r.old === 'Dean Harlow|Miriam Kühn|0.02|1.15|97|1', 'Alte Spielstände: ' + r.old);
  check(r.b65 === '24|l|1|c2|short|true', 'Spielstand aus Build 65: ' + r.b65);
  check(r.d1 === '9155|0.015|24', 'Dart-Schrank, neues Set: ' + r.d1);
  check(r.acc === 15, 'Dart-Schrank, nur neue Flights: ' + r.acc + ' € statt 15 €');
  check(r.two === '2|true|0.015', 'Dart-Schrank, zweites Set: ' + r.two);
  check(r.back === 0.015, 'Dart-Schrank, Set wechseln: ' + r.back);
  check(r.sold === '1|true|true', 'Dart-Schrank, verkaufen: ' + r.sold);
  check(r.sh === '1.15|#1d3b8f|180|1', 'Kleiderschrank: ' + r.sh);
  check(r.art, 'Darts/Trikot zeichnen: kaputte Grafik');
  check(r.st, 'Dart-Werte außerhalb 5–99');
  console.log('Team & Ausrüstung: Markt wechselt, alte Spielstände, Dart-Schrank und Kleiderschrank (kaufen, umbauen, wechseln, verkaufen), alle Muster in Ordnung');
} catch (e) { errors.push('Team & Ausrüstung: ' + e.stack.slice(0, 400)); }
// ---------- Match-Look, KI-Ausrüstung, Fan-Shop, Lebensstil, Zeitleiste ----------
try {
  const r = run(`(() => {
    const top = ranking().filter(p => !p.user).slice(0, 40);
    const g1 = aiGear(top[0]), g2 = aiGear(top[0]);
    const same = JSON.stringify(g1) === JSON.stringify(g2);
    const diff = new Set(top.map(p => JSON.stringify(aiGear(p).d))).size;
    const bad = top.some(p => { const g = aiGear(p), h = dartArtSVG(g.d) + shirtSVG(g.s, 'front') + gearProfileHTML(p); return h.includes('NaN') || h.includes('undefined'); });
    const me = { id: 0, name: U().name }, opp = { id: top[0].id, name: top[0].name, bot: true };
    const look = sideLook(opp), wo = walkonGearHTML(me) + walkonGearHTML(opp), tag = matchGearTag(opp), sty = matchGearStyle(opp);
    const pin = dartSVG(0, 0, 'opp', false, look);
    const sales = gearSales(1000, 500);
    const sold = gearList('shirt').concat(gearList('dart')).reduce((a, x) => a + (x.sold || 0), 0);
    const lsave = S.life; S.life = null; const L = life(), m0 = S.money; S.money = 2000000;
    lifeBuy('home', 'house'); lifeBuy('car', 'tour'); lifeBuy('extra', 'dog');
    const tr = +lifeEq('train').toFixed(3), mt = +lifeEq('mental').toFixed(3), cost = lifeWeekCost();
    for (let k = 0; k < 4; k++) lifeWeekTick();
    const spent = 2000000 - 250000 - 450000 - 1500 - cost * 4 - S.money;
    lifeBuy('extra', 'dog');
    tlAdd('gear', 'Test-Eintrag');
    const ev = tlEvents(), html = hubLife() + hubTimeline();
    S.money = m0; S.life = lsave;
    return { same, diff, bad, look: !!look && look.f1.startsWith('#'), wo: wo.includes('<svg'), tag: tag.includes('g'), sty: sty.includes('--k1'), pin: pin.includes(look.f1),
      sales: sales[0] >= 1000 && sales[1] >= 500, sold, tr, mt, spent, dog: !L.extra.dog, ev: ev.some(e => e.t === 'Test-Eintrag') && ev.some(e => e.k === 'start'),
      html: !html.includes('NaN') && !html.includes('undefined') };
  })()`);
  check(r.same, 'KI-Ausrüstung: nicht stabil');
  check(r.diff >= 30, 'KI-Ausrüstung: zu viele gleiche Darts (' + r.diff + ' von 40)');
  check(!r.bad, 'KI-Ausrüstung: kaputte Grafik');
  check(r.look && r.wo && r.tag && r.sty && r.pin, 'Match-Look: ' + JSON.stringify([r.look, r.wo, r.tag, r.sty, r.pin]));
  check(r.sales, 'Fan-Shop: Umsatz verloren');
  check(r.tr === 1.1 && r.mt === 0.612, 'Lebensstil-Effekte: ' + r.tr + ' / ' + r.mt);
  check(r.spent === 0, 'Lebensstil-Kosten: Abweichung ' + r.spent);
  check(r.dog, 'Lebensstil: Verkaufen klappt nicht');
  check(r.ev, 'Zeitleiste: Einträge fehlen');
  check(r.html, 'Lebensstil/Zeitleiste: NaN oder undefined');
  console.log('Match-Look, KI-Ausrüstung, Fan-Shop, Lebensstil und Zeitleiste in Ordnung (Fan-Shop-Verkäufe: ' + r.sold + ')');
} catch (e) { errors.push('Lebensstil: ' + e.stack.slice(0, 400)); }

// ---------- Turnier-Logos: jedes Turnier im Kalender bekommt ein gültiges Logo ----------
try {
  const r = run(`(() => { const L = S.calendar.map(e => genLogo(e)); return { n: L.filter(Boolean).length, all: S.calendar.length, bad: L.filter(u => u && /undefined|NaN/.test(decodeURIComponent(u))).length, uniq: new Set(L).size }; })()`);
  check(r.n === r.all, `Turnier-Logos fehlen: ${r.all - r.n}`);
  check(r.bad === 0, `Turnier-Logos fehlerhaft: ${r.bad}`);
  check(r.uniq > 60, `Turnier-Logos zu ähnlich: nur ${r.uniq} verschiedene`);
  console.log(`Logos: ${r.n} Turniere, ${r.uniq} verschiedene Logos`);
} catch (e) { errors.push('Logos: ' + e.message); }

// ---------- Pressekonferenz: viele verschiedene Fragen, alle Platzhalter gefüllt ----------
try {
  const r = run(`(() => {
    const seen = new Set(), bad = [];
    const tv = S.calendar.map((e, i) => [e, i]).filter(([e]) => isTv(e.type) && e.type !== 'wcup');
    for (let n = 0; n < 60; n++) {
      const [ev, i] = tv[n % tv.length];
      const T = { type: ev.type, name: ev.name, evIdx: i, field: ranking().slice(0, 32).map(p => p.id) };
      const Q = pressQuestions(T), A = { T: { name: T.name, type: T.type }, keys: Q.keys, rival: Q.rival, top: Q.top };
      if (new Set(Q.keys).size !== Q.keys.length || Q.keys.length !== 3) bad.push('Doppelt/zu wenig: ' + Q.keys);
      for (const id of Q.keys) { seen.add(id); const q = pressQ(id); for (const t of [q.q, q.c, q.h, q.p]) { const f = pressFill(t, A); if (/[{][a-zA-Z]+[}]|undefined|NaN/.test(f)) bad.push(id + ': ' + f); } }
    }
    return { n: seen.size, bad: bad.slice(0, 3) };
  })()`);
  check(r.bad.length === 0, 'Pressekonferenz: ' + r.bad.join(' | '));
  check(r.n >= 45, 'Pressekonferenz zu wenig Abwechslung: ' + r.n);
  console.log('Pressekonferenz: ' + r.n + ' verschiedene Fragen in 60 Konferenzen');
} catch (e) { errors.push('Presse: ' + e.message); }

// ---------- Interviews nach dem Match: viele verschiedene Fragen, alle Platzhalter gefüllt ----------
try {
  const r = run(`(() => {
    const bad = [], seen = new Set(), kinds = ['title', 'finalLoss', 'nine', 'rivalWin', 'rivalLoss', 'upset', 'bigAvg', 'tvWin', 'earlyLoss', 'win'];
    const opp = ranking().find(p => !p.user);
    const full = { won: true, event: 'Testturnier', opp: opp.name, orank: 3, avg: 91.2, round: 'Viertelfinale', next: 'Halbfinale', score: '6:4', n180: 4, hico: 121, co: 41, streak: 5, loss: 3, city: 'Teststadt' };
    for (const [k, L] of Object.entries(IV)) L.forEach((e, i) => e.slice(0, 4).forEach(t => { const f = ivFill(t, full); if (/[{][a-zA-Z]+[}]|undefined|NaN/.test(f)) bad.push(k + ':' + i + ' ' + f); }));
    S.ivSeen = [];
    for (let n = 0; n < 60; n++) {
      const kind = kinds[n % kinds.length], won = !['finalLoss', 'rivalLoss', 'earlyLoss'].includes(kind) && (kind !== 'nine' || n % 2);
      const c = Object.assign({}, full, { kind, won, final: kind === 'title' || kind === 'finalLoss', type: ['wc', 'pc', 'et', 'matchplay', 'gp', 'ws', 'pl'][n % 7],
        decider: n % 3 === 0, clean: n % 5 === 0, n180: n % 4, hico: 60 + n * 3, avg: 80 + n % 20, co: n % 2 ? 50 : 20, streak: n % 7, loss: n % 4, orank: 1 + n % 30 });
      const E = ivPick(c); seen.add(S.ivSeen[0]);
      if (E[4] && (E[4] === 'w') !== !!won) bad.push('Falsches Ergebnis: ' + S.ivSeen[0]);
    }
    return { n: seen.size, all: Object.values(IV).reduce((a, L) => a + L.length, 0), bad: bad.slice(0, 3) };
  })()`);
  check(r.bad.length === 0, 'Interviews: ' + r.bad.join(' | '));
  check(r.n >= 50, 'Interviews zu wenig Abwechslung: ' + r.n);
  console.log('Interviews: ' + r.all + ' Fragen, ' + r.n + ' verschiedene in 60 Interviews');
} catch (e) { errors.push('Interviews: ' + e.message); }

// ---------- Social Media: abwechslungsreich, alle Platzhalter gefüllt, Übersicht-Karte ----------
try {
  const r = run(`(() => {
    const bad = [], full = { opp: 'Muster', oppFull: 'Max Muster', avg: '99.1', hico: 141, n180: 5, score: '6:5', orank: 4, event: 'Testturnier', res: 'Viertelfinale', next: 'Testturnier', city: 'Teststadt',
      p1: 'A B', p2: 'C D', pct: 40, pct2: 30, pct3: 30, pro: 'E F', n: 3, wk: 4 };
    for (const [k, L] of Object.entries(SOCIAL)) L.forEach((_, i) => { S.pro.sSeen = []; const t = socialText(k, socialVars(full)); if (/[{][a-zA-Z0-9]+[}]|undefined|NaN/.test(t)) bad.push(k + ': ' + t); });
    const feed = S.pro.feed, fb = feed.filter(x => /[{][a-zA-Z0-9]+[}]|undefined|NaN/.test(x.t + (x.r ? x.r.t : '')));
    const html = feedHomeHTML() + feedBtn();
    const cnt = {}; feed.forEach(x => cnt[x.t] = (cnt[x.t] || 0) + 1); globalThis.__dup = Object.entries(cnt).filter(x => x[1] > 1).slice(0, 6);
    return { dup: globalThis.__dup, all: Object.values(SOCIAL).reduce((a, L) => a + L.length, 0), n: feed.length, uniq: new Set(feed.map(x => x.t)).size, bad: bad.concat(fb.map(x => x.t)).slice(0, 3), card: html.includes('feedcard'), kinds: [...new Set(feed.map(x => x.k))].join(',') };
  })()`);
  check(r.bad.length === 0, 'Social Media: ' + r.bad.join(' | '));
  check(r.card, 'Social Media: Karte auf der Übersicht fehlt');
  check(r.n >= 20 && r.uniq >= r.n * 0.6, 'Social Media zu eintönig: ' + r.uniq + ' von ' + r.n);
  if (process.env.DUP) console.log(r.dup);
  console.log('Social Media: ' + r.all + ' Texte, Feed ' + r.n + ' Beiträge (' + r.uniq + ' verschieden; ' + r.kinds + ')');
} catch (e) { errors.push('Social Media: ' + e.message); }

// ---------- Design: Spielerkarte, Zeitstrahl, Turnierbaum und „Mein Weg“ ----------
try {
  const ui = fs.readFileSync(path.join(ROOT, 'js', 'ui.js'), 'utf8');
  const grab = name => { const i = ui.indexOf(name); if (i < 0) throw new Error(name + ' fehlt in ui.js'); const line = ui.slice(i, ui.indexOf('\n', i)); if (/\}\s*$/.test(line) && !/\{\s*$/.test(line)) return line + '\n'; const j = ui.indexOf('\n}\n', i); return ui.slice(i, j + 3); };
  vm.runInContext(['function pname(', 'function bkMatch(', 'function bkLosers(', 'function bkAlive(', 'function bkName(', 'function bracketHTML(', 'function pathHTML(', 'function playerBannerHTML(', 'function seasonStripHTML(', 'function homeGoalsHTML(', 'function tickerHTML('].map(grab).join('\n')
    + "\nvar HOME_GOALS = null; var RES_SHORT = { Sieger: 'Titel', Finalist: 'Finale' }; function homeCity() { return 'X'; } function money(n) { return n + ' €'; } function startTourMatch() {}", ctx);
  const r = run(`(() => {
    const bad = [], chk = (what, h) => { if (/undefined|NaN|[[]object/.test(h)) bad.push(what + ': ' + h.match(/.{0,40}(undefined|NaN|[[]object).{0,20}/)[0]); };
    chk('Spielerkarte', playerBannerHTML()); chk('Zeitstrahl', seasonStripHTML()); chk('Ziele', homeGoalsHTML()); HOME_GOALS = 'season'; chk('Saisonziele', homeGoalsHTML()); chk('Ticker', tickerHTML());
    // Turnier mit dir im Feld: vor dem ersten Match, nach Siegen, nach dem Aus
    const i = S.calendar.findIndex(e => e.type === 'pc');
    const field = [0].concat(ranking().filter(p => !p.user && !p.retired).slice(0, 127).map(p => p.id));
    const T = createTour(i, field);
    let steps = 0;
    while (!T.done && steps++ < 10) {
      chk('Weg R' + T.round, pathHTML(T)); chk('Baum R' + T.round, bracketHTML(T, true)); chk('Endrunde R' + T.round, bracketHTML(T, false));
      if (T.pending != null) { const x = T.res[T.round - 1][T.pending]; const me = x.a === 0; x.w = steps < 4 ? 0 : (me ? x.b : x.a); x.sa = me ? 6 : 3; x.sb = me ? 3 : 6; if (x.w !== 0) { T.userOut = true; T.elim[0] = T.round; } T.pending = null; }
      advanceTour(T);
    }
    chk('Weg Ende', pathHTML(T)); chk('Baum Ende', bracketHTML(T, false));
    return { bad: bad.slice(0, 3), rounds: T.rounds, won: (pathHTML(T).match(/wp-step won/g) || []).length };
  })()`);
  check(r.bad.length === 0, 'Design-Ansichten: ' + r.bad.join(' | '));
  check(r.won >= 3, 'Mein Weg zeigt die Siege nicht: ' + r.won);
  console.log('Design: Spielerkarte, Zeitstrahl, Turnierbaum und Mein Weg über ' + r.rounds + ' Runden ohne Fehler');
} catch (e) { errors.push('Design: ' + e.message); }

// ---------- Studio-Caller: jede feste Ansage hat einen Clip ----------
try {
  const miss = run(`['Game on!', 'No score', 'One hundred and eighty!', 'Game shot, and the leg!', 'Game shot, and the set!', 'Game shot, and the match!', 'Game shot!',
    'Both in the bull! Throw again.', 'You have won the bull.', 'Time!', 'Game over', 'Shanghai!', 'Halved', 'Killer!', '1 mark', '3 marks', '26', '140', 'Max, you require 32', 'Max, you require 170']
    .filter(t => !callKey(t) || !CALL_SET[callKey(t)])`);
  check(!miss.length, 'Ansagen ohne Clip: ' + miss.join(', '));
  check(run(`callKey('Max, you require 169') === null && Object.keys(CALL_SET).length > 350`), 'Studio-Caller-Liste unvollständig');
} catch (e) { errors.push('Studio-Caller: ' + e.message); }

// ---------- Keine Average-Inflation ----------
try {
  const top = run(`ranking().filter(p => !p.user).slice(0, 10).reduce((a, p) => a + p.avg, 0) / 10`);
  check(top < 100.5, 'Gegner werden zu stark: Top-10-Average ' + top.toFixed(1));
  // Feld-Stärke bleibt nah an der gemerkten Verteilung (größte Abweichung im oberen Teil des Feldes)
  const drift = run(`(() => { const now = fieldRefOf(S.players.filter(p => !p.retired && !p.user)); return S.fieldRef && now ? Math.max(...now.slice(0, 20).map((v, i) => Math.abs(v - S.fieldRef[i]))) : -1; })()`);
  check(drift >= 0 && drift < 3.5, 'Feld-Stärke driftet: ' + drift.toFixed(1));
  console.log('Feld-Stärke: größte Abweichung von der Startverteilung ' + drift.toFixed(1));
} catch (e) { errors.push('Inflation: ' + e.message); }

// ---------- Spielerwerte (1–20) ----------
try {
  run(`for (const p of S.players.slice(0, 300)) { const a = playerAttrs(p); for (const k of ['sc', 'dbl', 'men', 'kon', 'exp', 'ovr']) if (a[k] != null && !(a[k] >= 1 && a[k] <= 20)) throw new Error(p.name + ' ' + k + '=' + a[k]); attrsHTML(p); }
    const q = S.players.find(p => !p.user); setAttrs(q, { doppel: 17, mentalitaet: 15, konstanz: 12 });
    const b = playerAttrs(q); if (b.dbl !== 17 || b.men !== 15 || b.kon !== 12) throw new Error('Werte setzen/lesen passt nicht: ' + JSON.stringify(b));`);
  // Entwicklung, Form, Saisonziele, Siegchance
  const dev = run(`(() => { const L = S.players.filter(p => !p.user && !p.retired); const n = L.filter(p => p.atD).length; const hot = L.filter(hotForm).length;
    for (const p of L.slice(0, 50)) ovrPill(p);
    const g = makeGoals(); goalsCheck(); g.list.forEach(goalStatus);
    const opp = L.find(p => p.card); const ch = winChance(opp.id, { legs: 3 }, 40);
    if (!(ch >= 0 && ch <= 1)) throw new Error('Siegchance ' + ch);
    return n + ' Spieler mit Werte-Veränderung, ' + hot + ' in Form, ' + g.list.length + ' Saisonziele, Siegchance ' + Math.round(ch * 100) + ' %'; })()`);
  console.log('Spielerwerte: ' + dev);
  if (SEASONS >= 1 && !/^[1-9]/.test(dev)) fails.push('Keine Werte-Entwicklung nach Saisonende');
} catch (e) { errors.push('Spielerwerte: ' + e.message); }

// ---------- Welt: Verlauf, Gala, Müdigkeit, Hall of Fame, Herausforderungen ----------
try {
  const w = run(`(() => { const L = S.players.filter(p => !p.user && !p.retired);
    const withHist = L.filter(p => (p.hist || []).length).length; rankHistoryHTML(U()); for (const p of L.slice(0, 40)) rankHistoryHTML(p);
    const nom = S.awards[0] && S.awards[0].nom; if (!nom) throw new Error('Keine Gala-Nominierten');
    for (const p of L.slice(0, 40)) if (fatFactor(p) !== 1) throw new Error('Gegner werden noch müde');
    if (typeof proOut === 'function' && S.calendar.some(e => proOut(e))) throw new Error('Verletzungspause aktiv');
    if (pro().fresh !== 100 || pro().inj) throw new Error('Frische/Verletzung noch aktiv');
    const hof = (S.hof || []).length; hallOfFameHTML();
    const C = chalWeek(); chalHTML(); if (!C || !C.list.length) throw new Error('Keine Herausforderungen');
    return withHist + ' Spieler mit Verlauf, ' + Object.keys(nom).length + ' Gala-Kategorien, ' + hof + ' in der Hall of Fame (' + S.players.filter(p => p.retired && !p.user).length + ' zurückgetreten, ' + S.players.filter(p => p.retired && hofWorthy(p)).length + ' würdig), ' + C.list.length + ' Herausforderungen'; })()`);
  console.log('Welt: ' + w);
} catch (e) { errors.push('Welt: ' + e.message); }

// ---------- Verkleinern darf nichts Wichtiges ändern ----------
try {
  const snap = () => run(`JSON.stringify({ rank: ranking().slice(0, 50).map(p => p.id + ':' + Math.round(p.oomC || 0)), titles: S.titles.length, money: Math.round(S.money), season: S.season, players: S.players.length, user: JSON.stringify(U().titleList || []).length })`);
  const before = snap(), size0 = run('JSON.stringify(S).length');
  const saved = run('compactSave(true)');
  const after = snap(), size1 = run('JSON.stringify(S).length');
  check(before === after, 'Verkleinern hat Rangliste, Titel oder Geld verändert');
  check(saved > 0 && size1 < size0, 'Verkleinern hat nichts gespart');
  console.log(`Verkleinern: ${Math.round(size0 / 1024)} KB → ${Math.round(size1 / 1024)} KB`);
  // zweites Verkleinern bringt nichts mehr Nennenswertes
  check(run('compactSave(true)') < 2000, 'Verkleinern ist nicht stabil');
  // Profile und Ranglisten lassen sich weiter erzeugen
  run(`for (const p of S.players.slice(0, 120)) { talentHistHTML(p); } talentsHTML();`);
} catch (e) { errors.push('Verkleinern: ' + e.stack.slice(0, 400)); }

// ---------- Notfall-Speichern bei vollem Speicher ----------
try {
  run('save = function () { try { localStorage.setItem(SLOT_KEY(SLOT), JSON.stringify(S)); } catch (e) { if (!storeSlot(SLOT_KEY(SLOT), S)) return false; } return true; };');
  for (const k of Object.keys(store)) delete store[k];
  // Spielstand aufblähen; Platz reicht nur für die tief verkleinerte Fassung
  run(`S.mlog = (S.mlog || []).concat(Array.from({ length: 400 }, (_, i) => ({ t: 'x' + i, pad: 'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy' })));`);
  const big = run('JSON.stringify(S).length');
  const small = run('(() => { const c = JSON.parse(JSON.stringify(S)); compactState(c, true); return JSON.stringify(c).length; })()');
  check(small < big, 'Tiefes Verkleinern spart beim aufgeblähten Spielstand nichts');
  quota = small + 200;
  run('STORE_ALARMED = false;');
  const ok = run('save()');
  check(ok === true, 'Notfall-Speichern hat nicht geklappt');
  check(toasts.some(t => /verkleinert/.test(t)), 'Kein Hinweis nach dem Notfall-Verkleinern');
  // viel zu wenig Platz: Warnung statt Absturz
  quota = 1000; run('STORE_ALARMED = false;'); const LM0 = run('LASTMODAL');
  const ok2 = run('save()');
  check(ok2 === false, 'Speichern meldet Erfolg trotz vollem Speicher');
  check(run('LASTMODAL') !== LM0 && /Speicher voll/.test(run('LASTMODAL')), 'Keine Warnung bei vollem Speicher');
  quota = Infinity;
  // Speicheranzeige
  run('STORE_ALARMED = false; save();');
  const u = run('storageUsage()');
  check(u.total > 0 && u.parts.slots['1'] > 0, 'Speicheranzeige erkennt den Spielstand nicht');
} catch (e) { errors.push('Notfall-Speichern: ' + e.stack.slice(0, 400)); }

// ---------- Kader ergänzen: laufende Karriere mit älterer Kaderdatei bekommt die fehlenden Spieler ----------
try {
  quota = Infinity;
  const r = run(`(() => {
    const letters = i => { let s = ''; do { s = String.fromCharCode(97 + i % 26) + s; i = Math.floor(i / 26); } while (i); return s; };
    const mk = (i, avg) => ({ name: 'Qx ' + letters(i + 26), nick: '', country: 'ENG', avg, born: 1990 + i % 15, werte: { doppel: 10, mentalitaet: 10, konstanz: 10 } });
    const full = Array.from({ length: 230 }, (_, i) => mk(i, 99 - i * 0.1)), reserve = Array.from({ length: 30 }, (_, i) => mk(400 + i, 70));
    newCareer({ name: 'Merge Test', nick: '', country: 'GER', home: 'Berlin', walkon: '', estAvg: 60, diff: 'standard', startCard: true, birth: '2000-05-17', arm: 'R', age: 26, mode: 'card',
      roster: { list: full.slice(0, 80), history: null, reserve: [] } }, 2);
    const before = new Map(S.players.filter(p => !p.user).map(p => [p.id, p.name]));
    S.players.find(p => p.name === full[0].name).titleList.push({ s: 0, y: 2026, n: 'Testtitel' });
    const genBefore = activePlayers().filter(p => !p.user && isGenName(p.name)).length;
    const m = mergeRoster(full, reserve), names = S.players.map(p => p.name);
    return { added: m.added, missing: m.missing, genBefore, dup: names.length - new Set(names).size, reserve: S.reserve.length,
      real80: full.slice(0, 80).every(r => { const p = S.players.find(q => q.name === r.name); return p && before.get(p.id) === r.name; }),
      kept: S.players.find(p => p.name === full[0].name).titleList.some(t => t.n === 'Testtitel'),
      present: full.filter(r => names.includes(r.name)).length, isGenReal: isGenName(full[5].name),
      other: S.players.filter(p => !p.user && !isGenName(p.name) && !full.some(r => r.name === p.name)).length };
  })()`);
  check(r.added === 150 && r.missing === 150, `Kader ergänzen: ${r.added} von ${r.missing} ergänzt (erwartet 150)`);
  check(r.real80 && r.kept, 'Kader ergänzen: vorhandene echte Spieler oder ihre Titel wurden verändert');
  check(r.present === 230 && r.dup === 0, `Kader ergänzen: ${r.present}/230 im Kader, ${r.dup} doppelte Namen`);
  check(r.reserve === 30 && !r.isGenReal && r.other === 0, `Kader ergänzen: Nachwuchs ${r.reserve}/30, Namenserkennung (${r.other} unerkannte erfundene Namen)`);
  console.log(`Kader ergänzen: ${r.added} neue Spieler auf ${r.genBefore} erfundenen Plätzen, vorhandene Spieler und Titel unverändert`);
} catch (e) { errors.push('Kader ergänzen: ' + e.message); }


// ---------- Mods: Dateien prüfen, Excel-Tabelle, Mod wechseln, zurück zum Standard ----------
try {
  quota = Infinity;
  const r = run(`(() => {
    const out = {};
    // 1) Fremde Datei mit Unsinn: wird bereinigt statt übernommen
    const c = modClean({ players: [
      { name: '<script>alert(1)</script>Max  Muster', nick: 'The "Teapot"', country: 'de', avg: '98,5', werte: { doppel: 99, mentalitaet: -3, konstanz: '12' } },
      { name: "Sean O'Brien", land: 'Deutschland', born: 1990 }, { name: 'Max Muster' }, { name: '' }, { name: '日本' }, 42, null,
      { name: 'Ann Example', country: 'XY', age: 200, titles: 'viele' }],
      reserve: [{ name: 'Tim Talent', country: 'NL', born: 2009 }],
      events: { wc: 'Test-WM <b>', zzz: 'weg', etList: ['A', 5, 'C'] }, sponsors: { darts: ['Eins', 'Zwei'], main: ['nur einer'], evil: ['x', 'y'] },
      history: { wc: [[2020, 'Max Muster'], ['abc', 'X'], [2021]], nope: [[2020, 'Y']] } });
    out.names = c.players.map(p => p.name); out.first = c.players[0]; out.second = c.players[1]; out.fourth = c.players[3];
    out.reserve = c.reserve; out.events = c.events; out.sponsors = c.sponsors; out.history = c.history;
    // 2) Excel-Tabelle (Semikolon, Komma als Dezimalzeichen, Anführungszeichen, Umlaute in Spaltennamen)
    const NL = String.fromCharCode(13, 10);
    const csv = ['Name;Spitzname;Land;Geburtsjahr;Average;Doppel;Mentalität;Konstanz;Typ', 'Max Muster;"Der ""Hammer"";Boss";GER;1994;96,5;15;14;13;',
      'Jan Voorbeeld;;NED;1989;94,2;;;;', 'Leo Talent;;AUT;2008;78;9;10;8;Nachwuchs', ';;;;;;;;'].join(NL);
    const t = modParseCSV(csv); out.csv = t;
    const plain = modParseCSV('Max Muster;Hammer;GER;1994;96' + NL + 'Jan Test;;NED;1990;90'); out.plain = plain.players.map(p => p.name + '|' + p.country + '|' + p.avg);
    // 3) Karriere ohne Mod → als Mod speichern → wieder einlesen
    newCareer({ name: 'Mod Test', nick: '', country: 'GER', home: 'Berlin', walkon: '', estAvg: 60, diff: 'standard', startCard: true, birth: '2000-05-17', arm: 'R', age: 26, mode: 'card' }, 3);
    const d = modCareerData({ reserve: true, events: true }), ai = activePlayers().filter(p => !p.user).length;
    out.export = { n: d.players.length, ai, born: d.players.every(p => p.born > 1930), werte: d.players.every(p => p.werte && [p.werte.doppel, p.werte.mentalitaet, p.werte.konstanz].every(v => v >= 1 && v <= 20)),
      again: modClean(JSON.parse(JSON.stringify(d))).players.length };
    // 4) Mod A (230 Spieler, Turniernamen) übernehmen, dann auf den kleineren Mod B wechseln
    const letters = i => { let s = ''; do { s = String.fromCharCode(97 + i % 26) + s; i = Math.floor(i / 26); } while (i); return s; };
    const mk = (pre, i) => ({ name: pre + ' ' + letters(i + 26), country: 'ENG', avg: 99 - i * 0.1, born: 1990 });
    const A = { list: Array.from({ length: 230 }, (_, i) => mk('Qa', i)), history: { wc: [[2019, 'Qa ' + letters(26)], [2018, 'Alter Meister']] }, events: { wc: 'Mod-A-WM', pc: 'A Series' }, sponsors: null, reserve: [mk('Qr', 1)], mod: { id: 'mod-a', name: 'Mod A', v: '1' } };
    S.mod = A.mod; S.eventNames = A.events; applyRoster(A.list, A.history); S.reserve = A.reserve.slice(); modAfterApply(A, true);
    const wcEv = S.calendar.find(e => e.type === 'wc');
    out.a = { top: A.list.every(x => S.players.some(p => p.name === x.name)), wc: wcEv && wcEv.name, pc: (S.calendar.find(e => e.type === 'pc' && !e.done) || {}).name };
    const B = { list: Array.from({ length: 100 }, (_, i) => mk('Qb', i)), history: null, events: null, sponsors: null, reserve: [], mod: { id: 'mod-b', name: 'Mod B', v: '1' } };
    S.mod = B.mod; S.eventNames = null; applyRoster(B.list, null); S.reserve = []; modAfterApply(B, true);
    const names = S.players.map(p => p.name);
    out.b = { leftA: S.players.filter(p => p.name.startsWith('Qa ')).length, haveB: B.list.filter(x => names.includes(x.name)).length, dup: names.length - new Set(names).size,
      wc: S.calendar.find(e => e.type === 'wc').name, honours: (S.honours.wc || []).filter(x => x.w == null).map(x => x.wn) };
    // 5) Zurück zu erfundenen Spielern
    const n = modToStandard(), names2 = S.players.map(p => p.name);
    out.std = { n, real: S.players.filter(p => !p.user && !isGenName(p.name)).length, dup: names2.length - new Set(names2).size, mod: S.mod, ev: S.eventNames, res: S.reserve.length,
      user: U().name, honours: Object.values(S.honours).flat().filter(x => x.w == null && x.wn && !isGenName(x.wn)).length };
    out.slug = [modSlug('Mein Kader 2026!'), modSlug('Über-Pro Tür'), modSlug('  '), modSlug('Jürgen’s Mod')];
    out.ver = [modNextVer({ v: '1.0' }), modNextVer({ v: '2' }), modNextVer(null)];
    // Nationen ohne eigene Namensliste dürfen keine kaputten Namen erzeugen
    out.pool = Object.keys(COUNTRIES).filter(c => { const nm = uniqueName(c); return !isGenName(nm) || /undefined/.test(nm); });
    return out;
  })()`);
  check(r.names.length === 4 && !r.names.some(n => /[<>"]/.test(n)) && r.names[0] === 'scriptalert(1)/scriptMax Muster' && r.names[1] === 'Sean O’Brien' && r.names[2] === 'Max Muster' && r.names[3] === 'Ann Example',
    'Mods: Namen werden nicht sauber bereinigt: ' + JSON.stringify(r.names));
  check(r.first.country === 'GER' && r.first.avg === 98.5 && r.first.nick === 'The Teapot' && r.first.werte.doppel === 20 && r.first.werte.mentalitaet === 1 && r.first.werte.konstanz === 12, 'Mods: Werte des ersten Spielers falsch: ' + JSON.stringify(r.first));
  check(r.second.country === 'GER' && r.second.born === 1990, 'Mods: Land aus Ländername wird nicht erkannt: ' + JSON.stringify(r.second));
  check(r.fourth.age === 80 && r.fourth.country === 'ENG' && !('titles' in r.fourth) && !r.fourth.born, 'Mods: Alter/Land/Titel nicht begrenzt: ' + JSON.stringify(r.fourth));
  check(r.reserve.length === 1 && r.reserve[0].country === 'NED', 'Mods: Nachwuchs aus der Datei fehlt');
  check(r.events && r.events.wc === 'Test-WM b' && !r.events.zzz && r.events.etList.length === 3, 'Mods: Turniernamen nicht richtig geprüft: ' + JSON.stringify(r.events));
  check(r.sponsors && r.sponsors.darts.length === 2 && !r.sponsors.main && !r.sponsors.evil, 'Mods: Sponsoren nicht richtig geprüft: ' + JSON.stringify(r.sponsors));
  check(r.history && r.history.wc.length === 1 && !r.history.nope, 'Mods: Siegerlisten nicht richtig geprüft: ' + JSON.stringify(r.history));
  check(r.csv.players.length === 2 && r.csv.reserve.length === 1 && r.csv.players[0].nick === 'Der "Hammer";Boss'.replace(/"/g, '') && r.csv.players[0].avg === 96.5 && r.csv.players[0].werte.mentalitaet === 14 && r.csv.reserve[0].name === 'Leo Talent',
    'Mods: Excel-Tabelle falsch gelesen: ' + JSON.stringify(r.csv));
  check(r.plain.join() === 'Max Muster|GER|96,Jan Test|NED|90', 'Mods: Tabelle ohne Kopfzeile falsch gelesen: ' + r.plain.join());
  check(r.export.n === r.export.ai && r.export.born && r.export.werte && r.export.again === r.export.n, 'Mods: Karriere als Mod unvollständig: ' + JSON.stringify(r.export));
  check(r.a.top && r.a.wc === 'Mod-A-WM' && /^A Series/.test(r.a.pc || ''), 'Mods: Mod A nicht richtig übernommen: ' + JSON.stringify(r.a));
  check(r.b.leftA === 0 && r.b.haveB === 100 && r.b.dup === 0 && r.b.wc !== 'Mod-A-WM' && !r.b.honours.includes('Alter Meister'), 'Mods: Wechsel auf Mod B unsauber: ' + JSON.stringify(r.b));
  check(r.std.real === 0 && r.std.dup === 0 && r.std.mod === null && r.std.ev === null && r.std.res === 0 && r.std.user === 'Mod Test' && r.std.honours === 0, 'Mods: Zurück zum Standard unvollständig: ' + JSON.stringify(r.std));
  check(r.slug.join() === 'mein-kader-2026,ueber-pro-tuer,mod,juergen-s-mod' && r.ver.join() === '1.1,3,1.0', 'Mods: Kennung/Version falsch: ' + r.slug.join() + ' / ' + r.ver.join());
  check(!r.pool.length, 'Erfundene Namen kaputt für: ' + r.pool.join(', '));
  console.log(`Mods: Datei-Prüfung, Excel-Tabelle, Export (${r.export.n} Spieler), Wechsel A → B und zurück zum Standard (${r.std.n} umbenannt) in Ordnung`);
} catch (e) { errors.push('Mods: ' + e.message); }

// Checkout-Wege: Profi-Tabelle vollständig und rechnerisch richtig, persönliche Wege nur mit genug Würfen
try {
  const r = vm.runInContext(`(() => {
    const out = { bad: [], miss: [], extra: [], bullAt: [] };
    // Komplettsuche: mit k Darts auscheckbar?
    const vals = SEGS.map(s => ({ s, v: segVal(s) })), dbl = vals.filter(x => x.s.m === 2);
    const can = (r, k) => dbl.some(d => d.v === r) || (k > 1 && vals.some(x => x.v < r && can(r - x.v, k - 1)));
    const ok = (route, r, k) => route.length >= 1 && route.length <= k && route[route.length - 1].m === 2 && route.reduce((a, s) => a + segVal(s), 0) === r
      && route.every(s => (s.n >= 1 && s.n <= 20 && s.m >= 1 && s.m <= 3) || (s.n === 25 && (s.m === 1 || s.m === 2)));
    for (let k = 1; k <= 3; k++) for (let x = 0; x <= 170; x++) {
      const rt = checkoutRoute(x, k), c = can(x, k);
      if (c && !rt) out.miss.push(k + ':' + x);
      if (!c && rt) out.extra.push(k + ':' + x);
      if (rt && !ok(rt, x, k)) out.bad.push(k + ':' + x + '=' + checkoutText(x, k));
      if (rt && rt.some(s => s.n === 25)) out.bullAt.push(k + ':' + x);
    }
    out.std = { 75: checkoutText(75), 170: checkoutText(170), 167: checkoutText(167), 129: checkoutText(129), 121: checkoutText(121), 100: checkoutText(100),
      80: checkoutText(80), 69: checkoutText(69), 64: checkoutText(64), 50: checkoutText(50), 40: checkoutText(40), 2: checkoutText(2), 99: checkoutText(99) };
    out.two = { 70: checkoutText(70, 2), 110: checkoutText(110, 2), 101: checkoutText(101, 2), 75: checkoutText(75, 2), 99: checkoutText(99, 2) };
    out.one = { 50: checkoutText(50, 1), 32: checkoutText(32, 1), 75: checkoutText(75, 1) };
    out.min = [minDarts(40), minDarts(50), minDarts(75), minDarts(99), minDarts(159), canFinish(170), canFinish(169)];
    out.reach = [...Array(181).keys()].filter(v => !visitPossible(v, 3)).join(',');
    out.reach12 = [visitPossible(60, 1), visitPossible(59, 1), visitPossible(120, 2), visitPossible(119, 2)];
    // persönliche Wege
    out.few = personalCO({ 25: [6, 3], 12: [6, 0], 20: [8, 3] });
    const P = personalCO({ 20: [60, 24], 16: [50, 18], 18: [40, 22], 12: [40, 6], 25: [30, 20] });
    out.p75 = [checkoutText(75, 3, P), checkoutMine(75, 3, P)];
    out.p135 = [checkoutText(135, 3, P), checkoutMine(135, 3, P)];
    out.p40 = [checkoutText(40, 3, P), checkoutMine(40, 3, P)];
    out.p100 = [checkoutText(100, 3, P), checkoutMine(100, 3, P)];
    out.pBad = [];
    for (let k = 1; k <= 3; k++) for (let x = 2; x <= 170; x++) {
      const a = checkoutRoute(x, k), b = checkoutRoute(x, k, P);
      if (!!a !== !!b || (b && !ok(b, x, k)) || (b && b.some(s => s.n === 25) && !a.some(s => s.n === 25))) out.pBad.push(k + ':' + x);
    }
    return out;
  })()`, ctx);
  check(!r.miss.length && !r.extra.length && !r.bad.length, 'Checkout-Tabelle unvollständig/falsch: fehlt ' + r.miss.join(' ') + ' | zu viel ' + r.extra.join(' ') + ' | falsch ' + r.bad.join(' '));
  check(r.bullAt.join() === '1:50,2:50,2:101,2:104,2:107,2:110,3:50,3:107,3:110,3:161,3:164,3:167,3:170', 'Checkout: Bull an unerwarteten Stellen: ' + r.bullAt.join());
  const S = r.std;
  check(S[75] === 'T17 D12' && S[170] === 'T20 T20 Bull' && S[167] === 'T20 T19 Bull' && S[129] === 'T19 T16 D12' && S[121] === 'T20 T11 D14' && S[100] === 'T20 D20'
    && S[80] === 'T20 D10' && S[69] === 'T19 D6' && S[64] === 'T16 D8' && S[50] === 'Bull' && S[40] === 'D20' && S[2] === 'D1' && S[99] === 'T19 10 D16', 'Checkout: Standardwege falsch: ' + JSON.stringify(S));
  check(r.two[70] === 'T20 D5' && r.two[110] === 'T20 Bull' && r.two[101] === 'T17 Bull' && r.two[75] === 'T17 D12' && r.two[99] === '', 'Checkout mit 2 Darts falsch: ' + JSON.stringify(r.two));
  check(r.one[50] === 'Bull' && r.one[32] === 'D16' && r.one[75] === '', 'Checkout mit 1 Dart falsch: ' + JSON.stringify(r.one));
  check(r.min.join() === '1,1,2,3,4,true,false', 'Checkout: minDarts/canFinish falsch: ' + r.min.join());
  check(r.reach === '163,166,169,172,173,175,176,178,179' && r.reach12.join() === 'true,false,true,false', 'Checkout: mögliche Aufnahmen falsch: ' + r.reach + ' / ' + r.reach12.join());
  check(r.few === null, 'Checkout: persönliche Wege schon mit zu wenigen Würfen');
  check(r.p75[0] === 'T13 D18' && r.p75[1] === true && r.p135[0] === 'T20 T13 D18' && r.p135[1] === true && r.p40.join() === 'D20,false' && r.p100.join() === 'T20 D20,false',
    'Checkout: persönliche Wege falsch: ' + JSON.stringify([r.p75, r.p135, r.p40, r.p100]));
  check(!r.pBad.length, 'Checkout: persönliche Wege ungültig bei ' + r.pBad.join(' '));
  console.log('Checkout-Wege: Profi-Tabelle für 1–3 Darts vollständig, persönliche Wege nur gleich gebaut und ohne Bull');
} catch (e) { errors.push('Checkout: ' + e.message); }

// ---------- Mod-Namen überall, gesperrte Pokale ohne Filter, Weltrang-Box ----------
try {
  const ui = fs.readFileSync(path.join(ROOT, 'js', 'ui.js'), 'utf8'), css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8'), home = fs.readFileSync(path.join(ROOT, 'js', 'home.js'), 'utf8');
  const a = ui.indexOf('// Turnierart zum Anzeigen'), b = ui.indexOf('function tierBadge(');
  if (a < 0 || b < a) throw new Error('tierName fehlt in ui.js');
  vm.runInContext(ui.slice(a, b) + '\nvar __shown = ""; var show = function (h) { __shown = h; };', ctx);
  const r = run(`(() => {
    const keep = S.eventNames, titles = S.titles;
    S.eventNames = { pl: 'Test Liga', pc: 'Pro Serie', et: 'Euro Runde', ws: 'Welt Serie', wcup: 'Team Cup' };
    const pl = ACHIEVEMENTS.find(a => a.id === 'pl');
    const out = {
      tiers: ['pl', 'plo', 'pc', 'et', 'ws', 'wsf', 'wcup', 'wc'].map(tierName).join('|'),
      short: [shortEvName('Pro Serie 12'), shortEvName('Test Liga · Abend 3'), shortEvName('Players Series 4'), shortEvName('Elite League · Abend 2'), shortEvName('Weltmeisterschaft')].join('|'),
      ach: pl.t + ' / ' + pl.d, iv: ivFill('Abend in der {league}', { event: 'x' }),
    };
    S.titles = []; renderTrophies();
    out.ghostSlots = (__shown.match(/tr-slot ghost/g) || []).length;
    out.ghostSvgs = (__shown.match(/class="trophy ghost"/g) || []).length;
    out.heads = ['Euro Runde', 'Pro Serie', 'Test Liga'].filter(n => !__shown.includes(n));
    S.eventNames = keep; S.titles = titles;
    out.bannerNum = /pb-num/.test(playerBannerHTML());
    show = undefined;
    return out;
  })()`);
  check(r.tiers === 'Test Liga|Test Liga|Pro Serie|Euro Runde|Welt Serie|Welt Serie|Team Cup|WM', 'Turnierarten mit Mod-Namen: ' + r.tiers);
  check(r.short === '12|Abend 3|4|Abend 2|Weltmeisterschaft', 'Kurznamen für Chips: ' + r.short);
  check(r.ach === 'Test Liga / Qualifiziere dich für die Test Liga', 'Erfolg Liga ohne Mod-Namen: ' + r.ach);
  check(r.iv === 'Abend in der Test Liga', 'Interviewfrage ohne Liga-Namen: ' + r.iv);
  check(r.ghostSlots > 0 && r.ghostSvgs >= r.ghostSlots, 'Trophäenschrank: gesperrte Pokale nicht hellgrau gezeichnet (' + r.ghostSvgs + ' von ' + r.ghostSlots + ')');
  check(!r.heads.length, 'Trophäenschrank ohne Mod-Namen: ' + r.heads.join(', '));
  check(!r.bannerNum, 'Spielerkarte: große Zahl im Hintergrund ist zurück (wirkt am Handy abgeschnitten)');
  // Quelltext: Turnierarten nur über tierName(), keine Filter bei gesperrten Pokalen (Safari zeichnet sie verschoben), Weltrang-Box für dreistellige Plätze
  check(!/\$\{(esc\()?EV(\[[^\]]+\]|\.\w+)\.tier\)?\}/.test(ui), 'ui.js zeigt EV[…].tier direkt statt tierName()');
  check(!/class="sec">Elite League</.test(ui), 'Liga-Überschrift fest auf „Elite League“');
  const ghost = css.split('}').filter(x => /\.(tr-slot|tro-big)\.ghost[^{]*\{/.test(x));
  check(ghost.length >= 2 && ghost.every(x => !/filter\s*:\s*(?!none)/.test(x.split('{')[1] || '')), 'Gesperrte Pokale mit CSS-Filter');
  check(/\.cc-rank b\.l3\s*\{/.test(css) && /'l' \+ Math\.min\(4/.test(home), 'Weltrang-Box: dreistellige Plätze ohne eigene Schriftgröße');
  console.log('Mod-Namen & Design: Liga und Serien überall mit Namen aus dem Mod, gesperrte Pokale ohne Filter, Weltrang-Box für dreistellige Plätze');
} catch (e) { errors.push('Mod-Namen: ' + e.message); }

// ---------- Partyspiel Mensch ärgere dich nicht (intern „rauswurf“): Regeln, Bot-Zielwahl, ganze Bot-Spiele, Anzeige ----------
try {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'party.js'), 'utf8') + `
    function firstName(n) { return String(n).split(' ')[0]; } function banner() {} function speak() {} function sfx() {}
    function sgSwitch(i, c, t) { return '<sw>' + t + '</sw>'; }`, ctx);
  const r = run(`(() => {
    const P = (n, avg = 60) => Array.from({ length: n }, (_, k) => ({ name: 'Spieler ' + k, bot: true, avg }));
    const S_ = n => ({ m: 1, n }), D_ = n => ({ m: 2, n }), T_ = n => ({ m: 3, n }), BULL = { m: 2, n: 25 };
    const ev = res => res.ev.map(e => e.t + (e.j != null ? e.j : '') + '@' + e.k).join();
    const out = {};
    // Hochzählen, Rauswurf genau auf dem Stand eines Gegners
    let G = pgNew('rauswurf', P(3), {}, 0);
    pgApplyVisit(G, 0, [T_(20), S_(20), S_(5)]);
    const r1 = pgApplyVisit(G, 1, [T_(20), S_(20), S_(5)]);
    out.ko = G.pts.join() + '|' + ev(r1) + '|' + G.kills.join() + '|' + G.lost.join() + '|' + G.turn;
    // Überworfen: Aufnahme zählt nicht, ein Rauswurf aus derselben Aufnahme bleibt
    G = pgNew('rauswurf', P(2), { target: 101 }, 0); G.pts = [60, 80];
    const r2 = pgApplyVisit(G, 0, [S_(20), S_(20), S_(5)]);
    out.bust = G.pts.join() + '|' + ev(r2) + '|' + r2.bust + '|' + G.turn;
    // Überworfen = zurück auf 0, danach wird nicht weitergeworfen
    G = pgNew('rauswurf', P(2), { target: 101, bust: 'zero' }, 0); G.pts = [90, 30];
    const r3 = pgApplyVisit(G, 0, [S_(20), S_(1), S_(1)]);
    out.zero = G.pts.join() + '|' + r3.darts.length + '|' + G.stats[0].darts;
    // Genau getroffen = Sieg, Fehlwürfe und Stand 0 werfen niemanden raus
    G = pgNew('rauswurf', P(3), {}, 0); G.pts = [281, 0, 0];
    pgApplyVisit(G, 0, [{ m: 0, n: 0 }, S_(20)]);
    out.win = G.done + '|' + G.winners.join() + '|' + G.pts.join();
    // Double Out: Single aufs Ziel und 1 Rest sind überworfen, Doppel und Bull gewinnen
    G = pgNew('rauswurf', P(2), { dout: true }, 0); G.pts = [261, 0];
    pgApplyVisit(G, 0, [S_(20), S_(20)]); const a = G.pts[0]; G.turn = 0;
    pgApplyVisit(G, 0, [S_(20), S_(19)]); const b = G.pts[0]; G.turn = 0;
    pgApplyVisit(G, 0, [S_(20), D_(10)]); const c = G.done;
    const G2 = pgNew('rauswurf', P(2), { dout: true }, 0); G2.pts = [251, 0]; pgApplyVisit(G2, 0, [BULL]);
    out.dout = a + '|' + b + '|' + c + '|' + G2.done;
    // Bot-Zielwahl: leichtes Finish vor Rauswurf, Rauswurf des Führenden, Double Out über Checkout-Wege
    G = pgNew('rauswurf', P(3, 80), {}, 0);
    const aim = () => segLabel(rausAim(G, 0, []));
    G.pts = [100, 117, 150]; const aKo = aim();
    G.pts = [281, 290, 0]; const aFin = aim();
    G.pts = [100, 112, 119]; const aLead = aim();
    G.opts.dout = true; G.pts = [261, 0, 0]; const aDout = aim();
    out.aim = [aKo, aFin, aLead, aDout].join('|');
    // Wege zum genauen Treffen: jede Punktzahl, die mit k Darts geht, wird gefunden – nie mehr Darts, Summe stimmt
    const ONE = new Set(PG_DARTS.map(segVal)); let reach = [new Set([0])];
    for (let k = 1; k <= 3; k++) { reach[k] = new Set(reach[k - 1]); for (const x of reach[k - 1]) for (const v of ONE) reach[k].add(x + v); }
    const routeBad = [];
    for (let k = 1; k <= 3; k++) for (let v = 1; v <= 180; v++) {
      const rt = pgExactRoute(v, k), can = reach[k].has(v);
      if (!!rt !== can || (rt && (rt.length > k || rt.reduce((s, d) => s + segVal(d), 0) !== v))) routeBad.push(v + '/' + k);
    }
    out.routes = routeBad.slice(0, 5).join() + '|' + pgExactRoute(37, 2).map(segLabel).join(' ');
    // Ganze Bot-Spiele mit allen Einstellungen: Stände gültig, nie zwei auf demselben Feld, jedes Spiel endet
    const bad = []; let games = 0, wins = 0, kos = 0, rounds = 0;
    for (let g = 0; g < 240; g++) {
      const n = 2 + g % 7, opts = { target: [201, 301, 501][g % 3], bust: g % 2 ? 'zero' : 'visit', dout: g % 4 === 3 };
      const pl = Array.from({ length: n }, (_, k) => ({ name: 'Bot ' + k, bot: true, avg: 30 + ((g * 7 + k * 13) % 70) }));
      const H = pgNew('rauswurf', pl, opts, g % n);
      let guard = 0;
      while (!H.done && guard++ < 3000) {
        const i = H.turn, darts = []; let d;
        while ((d = pgBotNextDart(H, i, darts))) darts.push(d);
        if (!darts.length || darts.length > 3) bad.push('Aufnahme mit ' + darts.length + ' Darts');
        pgApplyVisit(H, i, darts);
        const live = H.pts.filter(p => p > 0 && p < opts.target);
        if (H.pts.some(p => p < 0 || p > opts.target)) bad.push('Stand außerhalb: ' + H.pts.join());
        if (new Set(live).size !== live.length) bad.push('Zwei Spieler auf demselben Stand: ' + H.pts.join());
        if (opts.dout && H.pts.includes(opts.target - 1)) bad.push('Double Out mit 1 Rest');
      }
      games++; rounds += H.round; kos += H.kills.reduce((x, y) => x + y, 0);
      if (!H.done) bad.push('Spiel endet nicht');
      else if (H.pts[H.winners[0]] === opts.target) wins++;
      const st = pgStandings(H);
      if (st.length !== n || !H.winners.includes(st[0])) bad.push('Platzierung falsch');
    }
    out.sim = { games, wins, kos, rounds: +(rounds / games).toFixed(1), bad: [...new Set(bad)].slice(0, 3) };
    // Anzeige: Punkte zum Rauswerfen, Hinweise auf der Tastatur, Status nach dem Rauswurf
    G = pgNew('rauswurf', [{ name: 'Anna Test' }, { name: 'Bot (Ø 55)', bot: true, avg: 55 }, { name: 'Bot 2 (Ø 85)', bot: true, avg: 85 }], {}, 0);
    G.pts = [40, 57, 100]; G.log = [{ i: 2, ev: [{ t: 'ko', i: 2, j: 0, k: 0 }] }];
    const html = rausBoardHTML(G, G, null);
    pgMult = 1; const h1 = rausHints(G, G); pgMult = 3; const h3 = rausHints(G, G); pgMult = 1;
    out.view = [(html.match(/<u>/g) || []).length, /<u>17</.test(html), /von Bot 2 \\(Ø 85\\) rausgeworfen/.test(html), [...h1.ko].join(','), [...h3.ko].join(',')].join('|');
    // Spielbrett: Stand → Feld (Haus, 40 Felder, Zielgerade, Mitte), Ecken der Spieler nie auf dem Laufweg und nie übereinander
    let mono = true; for (let q = 2; q < 301; q++) if (mbField(q, 301) < mbField(q - 1, 301)) mono = false;
    const free = (v, r) => v + r <= 40 || v - r >= 70;
    const seats = [2, 3, 4, 5, 6, 7, 8].every(n => { const S = Array.from({ length: n }, (_, j) => mbSeat(n, j));
      return S.every(a => free(a.x, a.d / 2) && free(a.y, a.d / 2) && a.x - a.d / 2 >= 1 && a.x + a.d / 2 <= 109 && a.y - a.d / 2 >= 1 && a.y + a.d / 2 <= 109 && free(a.px, 3) && free(a.py - 4, 4))
        && S.every((a, i) => S.every((b, k) => k === i || Math.hypot(a.x - b.x, a.y - b.y) >= (a.d + b.d) / 2 + 1)); });
    const big = pgNew('rauswurf', Array.from({ length: 8 }, (_, j) => ({ name: 'Spieler ' + j })), {}, 0);
    out.board = [[0, 1, 300, 301].map(q => mbField(q, 301)).join(','), mono, MB_PATH.length, new Set(MB_PATH.map(String)).size, seats,
      (rausBoardHTML(big, big, null).match(/class="mb-pawn/g) || []).length, (rausBoardHTML(big, big, null).match(/class="mb-seat/g) || []).length].join('|');
    out.opts = pgOptsText('rauswurf', { target: 501, dout: true, bust: 'zero' }) + '|' + pgOptsText('rauswurf');
    out.setup = /Ziel – genau treffen/.test(partySetupHTML({ pgame: 'rauswurf' }, (v, o) => o.map(x => x[1]).join('/'))) && PARTY.rauswurf.name;
    return out;
  })()`);
  check(r.ko === '0,85,0|ko0@2|0,1,0|1,0,0|2', 'Rauswurf: genau auf dem Stand landen wirft nicht raus: ' + r.ko);
  check(r.bust === '60,0|ko1@0,bust@2|true|1', 'Rauswurf: Überwerfen falsch (Aufnahme zählt nicht, Rauswurf bleibt): ' + r.bust);
  check(r.zero === '0,30|1|1', 'Rauswurf: Überworfen = zurück auf 0 falsch: ' + r.zero);
  check(r.win === 'true|0|301,0,0', 'Rauswurf: genau getroffen gewinnt nicht: ' + r.win);
  check(r.dout === '261|261|true|true', 'Rauswurf: Double Out falsch: ' + r.dout);
  check(r.aim === '17|20|19|D20', 'Rauswurf: Bot-Zielwahl falsch (Rauswurf|Finish|Führenden|Double Out): ' + r.aim);
  check(r.routes === '|20 17', 'Rauswurf: Wege zum genauen Treffen falsch: ' + r.routes);
  check(!r.sim.bad.length, 'Rauswurf: Bot-Spiele fehlerhaft: ' + r.sim.bad.join(' / '));
  check(r.sim.wins >= r.sim.games * 0.95 && r.sim.kos > r.sim.games && r.sim.rounds < 15, 'Rauswurf: Bot-Spiele unrealistisch: ' + JSON.stringify(r.sim));
  check(r.view === '2|true|true|17|20', 'Rauswurf: Anzeige (Punkte zum Rauswerfen, Hinweise, Status) falsch: ' + r.view);
  check(r.board === '-1,0,43,44|true|40|40|true|8|8', 'Rauswurf: Spielbrett falsch (Felder|Reihenfolge|Weg|Plätze|Figuren): ' + r.board);
  check(r.opts === 'Bis 501 · Double Out · Überworfen auf 0|Bis 301', 'Rauswurf: Kurztext der Einstellungen falsch: ' + r.opts);
  check(r.setup === 'Mensch ärgere dich nicht', 'Rauswurf: Einstellungen oder Spielname fehlen: ' + r.setup);
  // Partyspiele am Handy: Tastatur bleibt bei vielen Spielern im Bild, nur die Liste scrollt
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  check(/\.match\.party\s*\{[^}]*height:\s*100dvh/.test(css), 'Partyspiele: Tastatur rutscht bei vielen Spielern aus dem Bild');
  console.log(`Mensch ärgere dich nicht: Regeln, Double Out, Bot-Zielwahl und ${r.sim.games} Bot-Spiele in Ordnung (Ø ${r.sim.rounds} Runden, ${(r.sim.kos / r.sim.games).toFixed(1)} Rauswürfe pro Spiel)`);
} catch (e) { errors.push('Rauswurf: ' + (e.stack || e.message)); }

// ---------- Mods speichern, aktualisieren, löschen (Bilder-Speicher) und Dateien lesen ----------
const asyncTests = [async () => {
  try {
    const jpg = n => new Blob(['x'.repeat(n)], { type: 'image/jpeg' }), png = () => new Blob(['p'], { type: 'image/png' });
    const imgKeys = () => [...media.keys()].filter(k => /^m(face|logo):/.test(k)).sort().join();
    const meta = { id: 'test-mod', name: 'Test Mod', author: 'Ich', version: '1.0', desc: '' };
    const data = { players: [{ name: 'Max Muster', country: 'GER' }, { name: 'Jan Test', country: 'NED' }], reserve: [], events: { wc: 'X-WM' }, sponsors: null, history: null };
    // Fassung 1.0: zwei Fotos, ein Foto, das sich nicht lesen lässt, ein Logo
    ctx.__F = [['Max Muster', jpg(120)], ['Jan Test', jpg(80)], ['Kaputt Bild', png()]]; ctx.__L = [['wc', png()]];
    const r1 = await run(`modStore(${JSON.stringify(meta)}, ${JSON.stringify(data)}, __F, __L)`);
    check(r1.info.n === 2 && r1.info.f === 2 && r1.info.l === 1 && r1.bad === 1 && r1.info.cover === 'maxmuster' && r1.info.ev,
      'Mods speichern: Fassung 1.0 falsch: ' + JSON.stringify({ info: r1.info, bad: r1.bad }));
    check(imgKeys() === 'mface:test-mod:jantest,mface:test-mod:maxmuster,mlogo:test-mod:wc', 'Mods speichern: Bilder fehlen: ' + imgKeys());
    // Update auf 1.1: nur noch ein Spieler mit Foto, kein Logo – alte Bilder verschwinden
    ctx.__F = [['Jan Test', jpg(60)]]; ctx.__L = [];
    await run(`modStore(${JSON.stringify({ ...meta, version: '1.1' })}, ${JSON.stringify({ players: [data.players[1]] })}, __F, __L)`);
    const list2 = run(`MODS.map(m => m.id + '@' + m.version + ':' + m.f + '/' + m.l).join()`), rec2 = media.get('mod:test-mod');
    check(imgKeys() === 'mface:test-mod:jantest' && list2 === 'test-mod@1.1:1/0' && rec2 && rec2.meta.version === '1.1' && rec2.players.length === 1 && !rec2.events,
      'Mods speichern: Update unsauber: ' + imgKeys() + ' / ' + list2);
    // Löschen: nichts bleibt übrig
    await run(`modRemove('test-mod')`);
    const left = [...media.keys()].filter(k => /^(mface|mlogo|mod):/.test(k));
    check(!left.length && run('MODS.length') === 0 && media.get('mods:list').length === 0, 'Mods löschen: Reste bleiben: ' + left.join());
    // Dateien lesen: Mod-Datei, Excel-Tabelle, Foto, Sicherung, Spielstand, kaputte und unbekannte Datei
    const file = (name, type, body) => { const b = new Blob([body], { type }); return { name, type, size: b.size, arrayBuffer: () => b.arrayBuffer() }; };
    const PNG = 'data:image/png;base64,iVBORw0KGgo=', NL = String.fromCharCode(13, 10);
    ctx.__FILES = [
      file('kader-2027.darts-mod.json', 'application/json', JSON.stringify({ _type: 'darts-mod', format: 1, mod: { id: 'kader-2027', name: 'Kader 2027', author: 'Fan', version: '2.0' },
        players: [{ name: 'Max Muster', country: 'GER', avg: 97 }, { name: 'Jan Test', country: 'NED' }],
        faces: { 'Max Muster': PNG, 'Böse <b>': 'javascript:alert(1)' }, logos: { wc: PNG, 'x y!': 'data:text/html;base64,AAAA' } })),
      file('extra.csv', 'text/csv', 'Name;Land;Average' + NL + 'Tom Example;ENG;91,5' + NL + 'Max Muster;GER;90'),
      file('Tom_Example.jpg', 'image/jpeg', 'jpg'),
      file('sicherung.json', 'application/json', JSON.stringify({ _type: 'darts-app', data: {} })),
      file('spielstand.json', 'application/json', JSON.stringify({ calendar: [], players: [] })),
      file('kaputt.json', 'application/json', '{nicht json'),
      file('liesmich.pdf', 'application/pdf', '%PDF')];
    const acc = await run('modReadFiles(__FILES)');
    const got = { meta: acc.meta && acc.meta.name, fname: acc.fname, players: acc.players.map(p => p.name).join(), avg: acc.players[2] && acc.players[2].avg,
      faces: acc.faces.map(f => f[0]).join(), logos: acc.logos.map(l => l[0]).join(), notes: acc.notes.length };
    check(got.meta === 'Kader 2027' && got.fname === 'kader-2027' && got.players === 'Max Muster,Jan Test,Tom Example' && got.avg === 91.5 && got.faces === 'Max Muster,Tom Example' && got.logos === 'wc' && got.notes === 4,
      'Mods: Dateien falsch gelesen: ' + JSON.stringify(got) + ' ' + JSON.stringify(acc.notes));
    const meta2 = run(`modMeta(${JSON.stringify(acc.meta)}, 'x')`);
    check(meta2.id === 'kader-2027' && meta2.version === '2.0' && meta2.author === 'Fan', 'Mods: Mod-Angaben falsch: ' + JSON.stringify(meta2));
    console.log('Mods speichern: Fotos, Logos, Update auf 1.1, Löschen und Datei-Import (Mod, Tabelle, Foto, falsche Dateien) in Ordnung');
  } catch (e) { errors.push('Mods speichern: ' + (e.stack || e.message)); }
}];

// ---------- Impressum/Datenschutz: keine Platzhalter veröffentlichen ----------
for (const f of ['impressum.html', 'datenschutz.html']) {
  const t = fs.readFileSync(path.join(ROOT, f), 'utf8'), left = t.match(/\{\{[A-Z_]+\}\}/g);
  check(!left, f + ': Platzhalter noch nicht ausgefüllt: ' + (left ? [...new Set(left)].join(', ') : ''));
}
// ---------- Version & Offline-Liste: Build-Nummer passt zum Cache, jede Datei aus index.html ist offline verfügbar ----------
try {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), about = fs.readFileSync(path.join(ROOT, 'js', 'about.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const ver = (sw.match(/const VERSION = 'dc-v(\d+)'/) || [])[1], build = (about.match(/const APP_BUILD = (\d+)/) || [])[1];
  check(ver && ver === build, `Version passt nicht: sw.js dc-v${ver}, about.js APP_BUILD ${build}`);
  const need = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !f.startsWith('rosters/'))
    .concat([...html.matchAll(/<link rel="(?:stylesheet|manifest|apple-touch-icon|icon)"[^>]*href="([^"]+)"/g)].map(m => m[1]));
  const miss = need.filter(f => !sw.includes(`'./${f}'`));
  check(!miss.length, 'Fehlen in der Offline-Liste (sw.js): ' + miss.join(', '));
  const imgs = [...html.matchAll(/href="(icons\/[^"]+)"/g)].map(m => m[1]).filter(f => !fs.existsSync(path.join(ROOT, f)));
  check(!imgs.length, 'Bilder aus index.html fehlen: ' + imgs.join(', '));
  console.log(`Version: Build ${build}, ${need.length} Dateien offline verfügbar`);
} catch (e) { errors.push('Version: ' + e.message); }

(async () => {
  for (const t of asyncTests) await t();
  const all = errors.concat(fails);
  console.log(all.length ? '\nFEHLER:\n- ' + all.join('\n- ') : '\nAlles in Ordnung.');
  process.exit(all.length ? 1 : 0);
})();
