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
const FILES = ['core', 'career', 'wcup', 'story', 'pro', 'tv', 'paths', 'brand', 'extras', 'attrs', 'world', 'logos', 'calls', 'storage'];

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
const ctx = { localStorage, console, Math, Date, JSON, Set, Map, Object, Array, Number, String, Error, setTimeout: f => { try { f(); } catch (e) { } return 0; } };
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
function confetti() {} function hueOf() { return 1; } function $() { return null; } function initials(n) { return n[0]; }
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
    if (!B.mgr && popOf() >= 20) hireMgr('sport');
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

const all = errors.concat(fails);
console.log(all.length ? '\nFEHLER:\n- ' + all.join('\n- ') : '\nAlles in Ordnung.');
process.exit(all.length ? 1 : 0);
