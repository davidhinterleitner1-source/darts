/* ============================================================
   DARTS APP – Cricket (2–4 Spieler, Standard / Cut-Throat / Ohne Punkte)
   Eingabe Dart für Dart, Bots, MPR-Statistik
   ============================================================ */

const CR_NUMS = [20, 19, 18, 17, 16, 15, 25];
const CR_VARIANTS = { std: 'Standard', cut: 'Cut-Throat', noscore: 'Ohne Punkte' };
let CG = null;          // laufendes Cricket-Spiel
let crMult = 1;         // gewählter Multiplikator für den nächsten Dart
let crBusy = false;

/* ---------------- Regeln ---------------- */
function crNewGame(players, opts, starter) {
  const n = players.length;
  const G = { kind: 'cricket', players, opts, legs: Array(n).fill(0), legStarter: starter, turn: starter, legNo: 1,
    stats: players.map(() => ({ marks: 0, visits: 0, darts: 0, legMarks: 0, legVisits: 0, bestVisit: 0, s9: 0 })),
    done: false, winner: -1, undo: [], log: [] };
  crNewLeg(G, true);
  return G;
}
function crNewLeg(G, first) {
  const n = G.players.length;
  G.marks = G.players.map(() => Object.fromEntries(CR_NUMS.map(x => [x, 0])));
  G.pts = Array(n).fill(0);
  if (!first) { G.legNo++; G.legStarter = (G.legStarter + 1) % n; }
  G.turn = G.legStarter; G.round = 1; G.cur = []; G.visitStart = null; G.log = [];
}
const crVal = n => n === 25 ? 25 : n;
function crOpenFor(G, j, n) { return G.marks[j][n] < 3; }
function crAllClosed(G, i) { return CR_NUMS.every(n => G.marks[i][n] >= 3); }
// Dart anwenden. d = {n: Zahl oder 0 (daneben), m: 1–3}
function crApplyDart(G, i, d) {
  if (!d.n) return 0;
  let counted = 0;
  for (let k = 0; k < d.m; k++) {
    if (G.marks[i][d.n] < 3) { G.marks[i][d.n]++; counted++; continue; }
    const open = G.players.map((_, j) => j).filter(j => j !== i && crOpenFor(G, j, d.n));
    if (!open.length || G.opts.variant === 'noscore') continue;
    counted++;
    if (G.opts.variant === 'cut') open.forEach(j => G.pts[j] += crVal(d.n));
    else G.pts[i] += crVal(d.n);
  }
  return counted;
}
function crLeader(G) {
  const n = G.players.length, idx = [...Array(n).keys()];
  const totalMarks = j => CR_NUMS.reduce((a, x) => a + Math.min(3, G.marks[j][x]), 0);
  const key = j => G.opts.variant === 'cut' ? -G.pts[j] : G.opts.variant === 'noscore' ? totalMarks(j) : G.pts[j];
  return idx.sort((a, b) => key(b) - key(a) || totalMarks(b) - totalMarks(a))[0];
}
function crHasWon(G, i) {
  if (!crAllClosed(G, i)) return false;
  const others = G.pts.filter((_, j) => j !== i);
  if (G.opts.variant === 'cut') return G.pts[i] <= Math.min(...others);
  if (G.opts.variant === 'noscore') return true;
  return G.pts[i] >= Math.max(...others);
}
// Board aus dem Stand zu Beginn der Aufnahme + bisher eingegebenen Darts neu berechnen
function crRebuild() {
  const base = JSON.parse(CG.visitStart);
  Object.assign(CG, { marks: base.marks, pts: base.pts });
  CG.legWon = false;
  let marks = 0;
  for (const d of CG.cur) {
    if (CG.legWon) break;
    marks += crApplyDart(CG, CG.turn, d);
    if (crHasWon(CG, CG.turn)) CG.legWon = true;
  }
  CG.curMarks = marks;
}
function crSnapshot() { return JSON.stringify({ marks: CG.marks, pts: CG.pts }); }

/* ---------------- Bot ---------------- */
function crBotTarget(G, i) {
  const opp = G.players.map((_, j) => j).filter(j => j !== i);
  const myOpen = CR_NUMS.filter(n => G.marks[i][n] < 3);
  const scoreable = CR_NUMS.filter(n => G.marks[i][n] >= 3 && opp.some(j => G.marks[j][n] < 3));
  const v = G.opts.variant;
  if (v === 'noscore') return myOpen[0];
  if (v === 'std') {
    const behind = G.pts[i] < Math.max(...opp.map(j => G.pts[j]));
    if (!myOpen.length) return scoreable[0] ?? 20;
    if (behind && scoreable.length && myOpen.length <= 3) return scoreable[0];
    // bevorzugt Zahlen, die Gegner schon geschlossen haben (sonst punkten sie darauf)
    const urgent = myOpen.find(n => opp.some(j => G.marks[j][n] >= 3));
    return urgent ?? myOpen[0];
  }
  // Cut-Throat: erst eigene Zahlen schließen, dann den anderen Punkte geben
  if (myOpen.length && (myOpen.length > 2 || !scoreable.length)) return myOpen[0];
  return scoreable[0] ?? myOpen[0] ?? 20;
}
// Eigenes Trefferbild für Cricket (Marks pro Runde realistisch: Ø60 ≈ 1,8 MPR, Ø100 ≈ 3,5 MPR)
function crBotDart(G, i) {
  const p = G.players[i];
  const sk = makeSkill(p.avg, p.dbl || 0);
  const tn = crBotTarget(G, i);
  const q = clamp(0.2 + (p.avg - 30) * 0.006, 0.12, 0.7);   // Chance, die Zahl überhaupt zu treffen
  if (tn === 25) {
    if (R.chance(q * 0.45)) return R.chance(0.3) ? { n: 25, m: 2 } : { n: 25, m: 1 };
    const miss = R.int(1, 20);
    return CR_NUMS.includes(miss) ? { n: miss, m: 1 } : { n: 0, m: 0, miss: String(miss) };
  }
  if (R.chance(q)) {
    const tr = clamp(sk.t / q * 0.8, 0, 0.55), r = Math.random();
    return { n: tn, m: r < tr ? 3 : r < tr + 0.07 ? 2 : 1 };
  }
  const nb = neighbor(tn);
  if (CR_NUMS.includes(nb) && R.chance(0.6)) return { n: nb, m: 1 };
  return { n: 0, m: 0, miss: R.chance(0.6) ? String(nb) : '0' };
}

/* ---------------- Start ---------------- */
function beginCricket(players, opts) {
  if (anyGameRunning()) { toast('Es läuft bereits ein Spiel'); return APP.activeCricket ? resumeCricket() : APP.activeParty ? resumeParty() : resumeMatch(APP.activeMatch ? 'app' : 'career'); }
  const ctx = { kind: 'local', title: 'Cricket', sub: `${CR_VARIANTS[opts.variant]} · First to ${opts.legs} Leg${opts.legs > 1 ? 's' : ''}` };
  showWalkon(players, ctx, starter => {
    CG = crNewGame(players, opts, starter);
    crStartVisit();
    speak('Game on!');
    crEnter();
  });
}
function resumeCricket() { CG = APP.activeCricket; if (!CG) return go('play'); crEnter(); }
function crEnter() {
  crBusy = false; crMult = 1; crPersist(); renderCricket();
  if (CG.remote && typeof rmAttach === 'function') rmAttach(CG.remote.id);
  if (CG.done) return setTimeout(() => { if (CG && CG.done && $('#modal').classList.contains('hidden')) crEnd(); }, 300); // beendet, aber nie bestätigt
  crMaybeBot(500);
}
function crPersist() { APP.activeCricket = CG; saveAppLive(); }
function crStartVisit() { CG.cur = []; CG.visitStart = crSnapshot(); CG.legWon = false; CG.curMarks = 0; CG.camWait = false; }

/* ---------------- Rendering ---------------- */
function crMarkSym(m) {
  if (m <= 0) return '';
  if (m === 1) return '<i class="mk m1"></i>';
  if (m === 2) return '<i class="mk m2"></i>';
  return '<i class="mk m3"></i>';
}
function renderCricket() {
  const G = CG, n = G.players.length;
  const st = G.stats;
  const mpr = i => st[i].visits ? (st[i].marks / st[i].visits).toFixed(2) : '0.00';
  const head = (i) => `<div class="crh ${G.turn === i && !G.done ? 'on' : ''} ${G.players[i].bot ? 'opp' : ''}">
      ${avatar(G.players[i], 28)}<div class="crn">${esc(firstName(G.players[i].name))}</div>
      ${G.opts.variant !== 'noscore' ? `<div class="crp">${G.pts[i]}</div>` : ''}
      <div class="crs">Legs ${G.legs[i]} · MPR ${mpr(i)}</div></div>`;
  const dead = x => G.players.every((_, j) => G.marks[j][x] >= 3);
  let board;
  if (n === 2) {
    board = `<div class="crb two"><div class="crhead">${head(0)}<div></div>${head(1)}</div>
      ${CR_NUMS.map(x => `<div class="crrow ${dead(x) ? 'dead' : ''}"><div class="cc">${crMarkSym(G.marks[0][x])}</div><div class="cnum">${x === 25 ? 'B' : x}</div><div class="cc">${crMarkSym(G.marks[1][x])}</div></div>`).join('')}</div>`;
  } else {
    board = `<div class="crb multi" style="--n:${n}"><div class="crhead"><div></div>${G.players.map((_, i) => head(i)).join('')}</div>
      ${CR_NUMS.map(x => `<div class="crrow ${dead(x) ? 'dead' : ''}"><div class="cnum">${x === 25 ? 'B' : x}</div>${G.players.map((_, i) => `<div class="cc">${crMarkSym(G.marks[i][x])}</div>`).join('')}</div>`).join('')}</div>`;
  }
  const cp = G.players[G.turn];
  const fixable = !G.done && !cp.bot && !cp.remote;   // eingetragene Darts antippen → auf dem Board korrigieren
  const slots = [0, 1, 2].map(k => { const d = G.cur[k]; return d ? `<span class="${fixable ? 'dfix' : ''} ${d.cam ? 'cam' : ''}" ${fixable ? `onclick="crFix(${k})"` : ''}>${crDartLabel(d)}</span>` : '<span class="e"></span>'; }).join('');
  let input;
  if (!G.done && !cp.bot && !cp.remote && !crBusy) {
    const nb = x => `<button class="crk" onclick="crTap(${x})">${x === 25 ? 'Bull' : x}</button>`;
    input = `<div class="input">
      <div class="crvisit"><div class="who-turn">${avatar(cp, 30)}<b>${esc(firstName(cp.name))}</b></div><div class="crslots">${slots}</div></div>
      <div class="crmult">${[[1, 'Single'], [2, 'Double'], [3, 'Triple']].map(([m, t]) => `<button class="${crMult === m ? 'on' : ''}" onclick="crMult=${m};renderCricket()">${t}</button>`).join('')}</div>
      <div class="crkeys">${[20, 19, 18, 17, 16, 15].map(nb).join('')}${nb(25)}<button class="crk miss" onclick="crTap(0)">Daneben</button></div>
      <div class="crfoot"><button onclick="crBack()" ${G.cur.length || G.undo.length ? '' : 'disabled'}>${ic('undo', 18)} Zurück</button><button class="ok" onclick="crCommit()">${G.cur.length < 3 ? 'Aufnahme beenden' : 'OK'}</button></div>
    </div>`;
  } else {
    input = `<div class="input"><div class="crvisit"><div class="who-turn">${avatar(cp, 30)}<b>${esc(firstName(cp.name))}</b></div><div class="crslots">${slots}</div></div>
      <div class="ai-throw cr-wait ${cp.remote && !G.done ? 'rm-wait' : ''}"><div class="ai-k"><span class="kicker">${G.done ? 'Spiel vorbei' : 'Am Oche'}</span><b>${G.done ? 'Spiel beendet' : esc(cp.name)}</b></div>
      ${cp.remote && !G.done ? `<div class="rm-w"><i class="du-spin sm"></i><span>wirft an seinem Board …</span></div>${typeof rmCanUndo === 'function' && rmCanUndo('cr') ? `<button class="btn sm ghost" onclick="crBack()">${ic('undo', 16)} Letzte Aufnahme korrigieren</button>` : ''}` : ''}</div></div>`;
  }
  show(`<div class="match cricket${typeof fitCls === 'function' ? fitCls('cr') : ''}">
    <div class="mhead"><button onclick="crMenu()">${ic('menu')}</button><div class="t"><b>Cricket · ${CR_VARIANTS[G.opts.variant]}</b><span>Leg ${G.legNo} · Runde ${G.round}${G.opts.maxRounds ? '/' + G.opts.maxRounds : ''}</span></div>${typeof camBtn === 'function' ? camBtn() : ''}${voiceBtn()}</div>
    ${board}
    ${typeof mcBar === 'function' ? mcBar() : ''}${input}
  </div>`);
  if (typeof fitScreen === 'function') fitScreen('cr');
  if (typeof liveTick === 'function') liveTick();
}
function crDartLabel(d) {
  if (!d.n) return d.miss ? `<small>${d.miss}</small>` : '–';
  if (d.n === 25) return d.m === 2 ? 'Bull' : '25';
  return (d.m === 3 ? 'T' : d.m === 2 ? 'D' : '') + d.n;
}

/* ---------------- Eingabe ---------------- */
function crTap(x) {
  if (crBusy || CG.done || CG.players[CG.turn].bot || CG.players[CG.turn].remote || CG.cur.length >= 3 || CG.legWon) return;
  let m = crMult;
  if (x === 25 && m === 3) m = 2;
  CG.cur.push(x ? { n: x, m } : { n: 0, m: 0 });
  if (typeof camTyped === 'function') camTyped({ m: x ? m : 0, n: x });
  crMult = 1;
  sfx('dart');
  crRebuild();
  renderCricket();
  if ((CG.legWon || CG.cur.length >= 3) && !CG.camWait) { crBusy = true; setTimeout(() => { crBusy = false; crCommit(); }, 450); }   // mit Kamera: beim Ziehen
}
function crFix(k) {
  const G = CG; if (!G || G.done || !G.cur[k] || crBusy) return;
  const d = G.cur[k];
  boardPick(`Dart ${k + 1} korrigieren`, d, (m, n, b) => {
    if (CG !== G || G.cur[k] !== d) return;
    G.cur[k] = { ...(m && CR_NUMS.includes(n) ? { n, m } : { n: 0, m: 0, ...(m ? { miss: segLabel({ m, n }) } : {}) }), ...(b ? { b } : {}), ...(d.cam ? { cam: d.cam } : {}) };
    if (d.cam && typeof camNoteFix === 'function' && crDartLabel(d) !== crDartLabel(G.cur[k])) camNoteFix(d, { m, n, b });
    crRebuild(); renderCricket();
  });
}
function crBack() {
  if (crBusy) return;
  if (CG.cur.length) { CG.cur.pop(); crRebuild(); return renderCricket(); }
  if (!CG.undo.length) return;
  if (CG.remote && !CG.rmUndoOk) { if (!rmCanUndo('cr')) return toast('Dein Gegner hat schon geworfen'); return rmUndo('cr'); }
  CG = Object.assign(JSON.parse(CG.undo.pop()), { undo: CG.undo, remote: CG.remote, rq: CG.rq, rv: CG.rv, rmApplying: false });
  crRebuild(); crPersist(); renderCricket();
  toast('Letzte Aufnahme zurückgenommen');
}
function crCommit() {
  const G = CG, i = G.turn;
  if (G.done) return;
  G.camWait = false;
  if (G.remote && !G.rmApplying && i === G.remote.me && typeof rmSend === 'function') rmSend(G, i, G.cur.slice());   // Fernduell: Aufnahme an den Gegner
  // Undo-Punkt: Zustand vor dieser Aufnahme
  const before = JSON.parse(JSON.stringify({ ...G, undo: [] }));
  Object.assign(before, JSON.parse(G.visitStart)); before.cur = [];
  if (!G.players[i].bot) { G.undo.push(JSON.stringify(before)); if (G.undo.length > 30) G.undo.shift(); }
  const st = G.stats[i];
  const marks = G.curMarks || 0;
  st.marks += marks; st.visits++; st.darts += G.legWon ? G.cur.length : 3;
  if (!G.players[i].bot) st.seg = segAdd(st.seg, G.cur);
  st.bestVisit = Math.max(st.bestVisit, marks); if (marks === 9) st.s9++;
  G.log.push({ i, marks });
  if (marks >= 5) banner(`${marks} Marks!`, marks === 9 ? 'max' : '', 1000);
  speak(marks ? `${marks} mark${marks > 1 ? 's' : ''}` : 'No score');
  if (typeof haptic === 'function' && !G.players[i].bot) haptic(G.legWon ? 'win' : marks >= 5 ? 'big' : marks ? 'hit' : 'tap');
  if (G.legWon) return crLegEnd(i);
  // nächster Spieler
  G.turn = (i + 1) % G.players.length;
  if (G.turn === G.legStarter) {
    G.round++;
    if (G.opts.maxRounds && G.round > G.opts.maxRounds) return crLegEnd(crLeader(G), true);
  }
  crStartVisit();
  crPersist();
  renderCricket();
  crMaybeBot(350);
}
function crLegEnd(w, byLimit) {
  const G = CG;
  G.legs[w]++;
  const p = G.players[w];
  if (G.legs[w] >= G.opts.legs) {
    G.done = true; G.winner = w;
    banner(`${esc(firstName(p.name))} gewinnt<small>${byLimit ? 'nach Rundenlimit' : 'Game shot!'}</small>`, p.bot ? 'opp' : '', 1800);
    speak('Game shot, and the match!'); if (!p.bot) sfx('win');
    crPersist(); renderCricket();
    return setTimeout(crEnd, 1900);
  }
  banner(`LEG – ${esc(firstName(p.name))}${byLimit ? '<small>Rundenlimit erreicht</small>' : ''}`, p.bot ? 'opp' : '', 1500);
  speak('Game shot, and the leg!');
  crNewLeg(G, false);
  G.undo = [];
  crStartVisit();
  crPersist(); renderCricket();
  crMaybeBot(1700);
}
function crMaybeBot(delay) {
  const G = CG;
  if (!G || G.done || !G.players[G.turn].bot || crBusy) return;
  crBusy = true;
  setTimeout(() => { renderCricket(); crBotVisit(); }, delay);
}
function crBotVisit() {
  const G = CG, i = G.turn, step = speedMs();
  let k = 0;
  const next = () => {
    if (CG !== G) return;
    if (k < 3 && !G.legWon) {
      G.cur.push(crBotDart(G, i)); k++;
      sfx('dart'); crRebuild(); renderCricket();
      setTimeout(next, step);
    } else { crBusy = false; crCommit(); }
  };
  setTimeout(next, step * 0.5);
}

/* ---------------- Spracheingabe ---------------- */
function cricketVoice(text) {
  if (!CG || CG.done || crBusy || CG.players[CG.turn].bot || CG.players[CG.turn].remote) return false;
  const cmd = voiceCmd(text);
  if (cmd === 'undo') { crBack(); return true; }
  if (cmd === 'check') { crCommit(); return true; }
  const darts = parseDarts(text, true);
  if (!darts.length) return false;
  for (const d of darts) {
    if (CG.cur.length >= 3 || CG.legWon) break;
    crMult = d.m || 1;
    crTap(d.n && CR_NUMS.includes(d.n) ? d.n : 0);
  }
  return true;
}

/* ---------------- Menü & Ende ---------------- */
function crMenu() {
  if (CG.remote) return gameMenu('Fernduell', `Cricket · ${CR_VARIANTS[CG.opts.variant]}`, esc(CG.players.map(p => firstName(p.name)).join(' – ')), [
    { ic: 'play', t: 'Weiterspielen', s: 'zurück ans Board', cls: 'primary' },
    { ic: 'clock', t: 'Pausieren', s: 'Das Duell bleibt offen – über Spielen fortsetzen', act: 'crPause()' },
    ...(typeof liveMenuItem === 'function' ? [liveMenuItem()] : []),
    { ic: 'exit', t: 'Aufgeben', s: 'dein Gegner gewinnt', act: "rmQuit('cr')", cls: 'danger' }]);
  gameMenu('Spiel-Menü', `Cricket · ${CR_VARIANTS[CG.opts.variant]}`, esc(CG.players.map(p => firstName(p.name)).join(' – ')), [
    { ic: 'play', t: 'Weiterspielen', s: 'zurück ans Board', cls: 'primary' },
    { ic: 'clock', t: 'Pausieren', s: 'Stand bleibt gespeichert – später weiterspielen', act: 'crPause()' },
    ...(typeof liveMenuItem === 'function' ? [liveMenuItem()] : []),
    { ic: 'close', t: 'Spiel abbrechen', s: 'wird nicht gewertet', act: 'crAbort()', cls: 'danger' }]);
}
function crPause() { if (CG.remote && typeof rmDetach === 'function') rmDetach(); crPersist(); CG = null; if (typeof liveTick === 'function') liveTick(); go('play'); }
function crAbort() {
  if (!confirm('Spiel abbrechen? Es wird nicht gewertet.')) return;
  CG = null; APP.activeCricket = null; saveApp(); if (typeof liveTick === 'function') liveTick(); go('play');
}
function crEnd() {
  if (typeof liveTick === 'function') liveTick();
  const G = CG, n = G.players.length, W = G.players[G.winner];
  const rows = [
    ['MPR', s => s.visits ? (s.marks / s.visits).toFixed(2) : '0.00', s => s.visits ? s.marks / s.visits : 0],
    ['Marks', s => s.marks, s => s.marks],
    ['Aufnahmen', s => s.visits, s => -s.visits],
    ['Beste Aufnahme', s => s.bestVisit + ' M', s => s.bestVisit],
    ['9-Marker', s => s.s9, s => s.s9],
  ];
  if (n > 2) rows.unshift(['Legs', (s, i) => G.legs[i], (s, i) => G.legs[i]]);
  if (G.remote && typeof rmDone === 'function') rmDone('cr');
  modal(`${resultHTML({ kicker: `Cricket · ${CR_VARIANTS[G.opts.variant]}`, title: `${esc(W.name)} gewinnt`, score: G.legs.join('–'), won: G.remote ? G.winner === G.remote.me : !W.bot,
      sides: G.players.map(p => ({ badge: avatar(p, n === 2 ? 52 : 30, n === 2 ? 'ring' + (p.bot ? ' red' : '') : ''), name: esc(firstName(p.name)), full: esc(p.name) })), winner: G.winner, rows, stats: G.stats })}
    <button class="btn primary block" style="margin-top:16px" onclick="closeModal();crFinish()">Weiter</button>`);
  $('#modal').dataset.lock = '1'; // nur über „Weiter“ – sonst würde das Spiel nie gewertet
}
function crFinish() {
  const G = CG; CG = null;
  APP.activeCricket = null;
  recordCricket(G);
  if (G.remote && typeof rmFinish === 'function') { rmFinish('cr', G); return rmBack(G.remote); }
  go('play');
}
function recordCricket(G) {
  const entry = { at: Date.now(), kind: 'cricket', start: 'Cricket', fmt: `${CR_VARIANTS[G.opts.variant]} · First to ${G.opts.legs}`,
    score: G.legs.join('–'), players: [] };
  G.players.forEach((p, i) => {
    const s = G.stats[i], m = s.visits ? +(s.marks / s.visits).toFixed(2) : 0;
    entry.players.push({ name: p.name, pid: p.pid ?? null, bot: !!p.bot, a: m, won: G.winner === i });
    if (p.bot || p.pid == null) return;
    if (typeof planEvent === 'function') planEvent(p.pid, { kind: 'cricket', won: G.winner === i });
    const ps = pStats(p.pid);
    const C = ps.cricket || (ps.cricket = { games: 0, wins: 0, marks: 0, visits: 0, bestMpr: 0, bestVisit: 0, s9: 0, hist: [] });
    C.games++; if (G.winner === i) C.wins++;
    C.marks += s.marks; C.visits += s.visits; C.s9 += s.s9;
    C.bestVisit = Math.max(C.bestVisit, s.bestVisit);
    if (s.seg) C.seg = segMerge(C.seg, s.seg);
    if (s.visits >= 5) C.bestMpr = Math.max(C.bestMpr, m);
    C.hist.push({ a: m, w: G.winner === i, at: Date.now() }); if (C.hist.length > 100) C.hist.shift();
  });
  APP.history.unshift(entry);
  if (APP.history.length > 100) APP.history.length = 100;
  saveApp();
}
