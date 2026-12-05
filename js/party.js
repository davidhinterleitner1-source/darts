/* ============================================================
   DARTS APP – Partyspiele für 2–8 Spieler
   Killer · Shanghai · Halve-It · Bermuda
   Eingabe Dart für Dart, Bots, Spracheingabe, Statistik
   ============================================================ */

const PARTY = {
  killer:   { name: 'Killer', short: 'Eigene Zahl, Leben, Jagd', desc: 'Jeder bekommt eine Zahl. Triff dein eigenes Doppel, um Killer zu werden – dann jagst du mit den Doppeln der anderen ihre Leben. Wer zuletzt noch Leben hat, gewinnt.' },
  shanghai: { name: 'Shanghai', short: 'Runde = Zahl, Sofortsieg', desc: 'Runde 1 zählt nur die 1, Runde 2 nur die 2 und so weiter. Single, Double und Triple derselben Zahl in einer Aufnahme ist ein Shanghai – Sofortsieg.' },
  halveit:  { name: 'Halve-It', short: 'Ziel verfehlt = halbiert', desc: 'Neun feste Ziele: 15, 16, beliebiges Doppel, 17, 18, beliebiges Triple, 19, 20, Bull. Wer sein Ziel in einer Runde nicht trifft, verliert die Hälfte seiner Punkte.' },
  bermuda:  { name: 'Bermuda', short: '13 Ziele, halbieren', desc: 'Das Bermuda-Dreieck: 12, 13, 14, Doppel, 15, 16, 17, Triple, 18, 19, 20, Bull außen (25) und Bull (50). Ziel verfehlt = Punkte halbiert.' },
};
const HALVE_SEQ = [15, 16, 'D', 17, 18, 'T', 19, 20, 'SB'];
const BERMUDA_SEQ = [12, 13, 14, 'D', 15, 16, 17, 'T', 18, 19, 20, 'SB', 'B'];
let PG = null;          // laufendes Partyspiel
let pgMult = 1, pgBusy = false, pgTimer = null;

/* ---------------- Regeln (ohne DOM, auch für Tests) ---------------- */
function pgDefaults(game) {
  return { killer: { lives: 3, mode: 'double', selfHit: true }, shanghai: { rounds: 7, instant: true }, halveit: { start: 40 }, bermuda: { start: 0 } }[game];
}
function pgNew(game, players, opts, starter = 0) {
  const n = players.length;
  const G = { kind: 'party', game, players, opts: Object.assign(pgDefaults(game), opts || {}), turn: starter, starter, round: 1, cur: [], done: false, winners: [],
    stats: players.map(() => ({ darts: 0, hits: 0, visits: 0 })), log: [], undo: [], rr: players.map(() => []) };
  if (game === 'killer') {
    const nums = R.shuffle(Array.from({ length: 20 }, (_, k) => k + 1)).slice(0, n);
    Object.assign(G, { nums, lives: Array(n).fill(G.opts.lives), killer: Array(n).fill(false), prog: Array(n).fill(0), out: Array(n).fill(false), kills: Array(n).fill(0), outOrder: [] });
  } else {
    G.pts = Array(n).fill(game === 'halveit' || game === 'bermuda' ? (G.opts.start || 0) : 0);
    G.total = game === 'shanghai' ? G.opts.rounds : game === 'halveit' ? HALVE_SEQ.length : BERMUDA_SEQ.length;
  }
  return G;
}
function pgTarget(G, round = G.round) {
  if (G.game === 'shanghai') return round;
  if (G.game === 'halveit') return HALVE_SEQ[round - 1];
  if (G.game === 'bermuda') return BERMUDA_SEQ[round - 1];
  return null;
}
function pgTargetLabel(G, tg = pgTarget(G)) {
  if (typeof tg === 'number') return String(tg);
  return { D: 'Doppel', T: 'Triple', SB: G.game === 'halveit' ? 'Bull' : '25 · Bull', B: 'Bull 50' }[tg] || '';
}
// Punkte eines Darts auf ein Ziel (Halve-It/Bermuda/Shanghai)
function pgHitScore(tg, d) {
  if (!d || !d.m) return 0;
  if (typeof tg === 'number') return d.n === tg ? d.m * tg : 0;
  if (tg === 'D') return d.m === 2 ? segVal(d) : 0;
  if (tg === 'T') return d.m === 3 ? segVal(d) : 0;
  if (tg === 'SB') return d.n === 25 ? segVal(d) : 0;
  if (tg === 'B') return d.n === 25 && d.m === 2 ? 50 : 0;
  return 0;
}
function pgAlive(G) { return G.players.map((_, j) => j).filter(j => !G.out[j]); }
// Killer: einen Dart anwenden → Ereignisse
function killerDart(G, i, d) {
  const ev = [];
  if (!d.m || d.n === 25) return ev;
  const owner = G.nums.indexOf(d.n);
  if (owner < 0) return ev;
  const hits = G.opts.mode === 'double' ? (d.m === 2 ? 1 : 0) : d.m;
  if (!hits) return ev;
  if (owner === i) {
    if (!G.killer[i]) {
      G.prog[i] += hits;
      if (G.prog[i] >= (G.opts.mode === 'double' ? 1 : 3)) { G.killer[i] = true; ev.push({ t: 'killer', i }); }
    } else if (G.opts.selfHit) {
      G.lives[i] = Math.max(0, G.lives[i] - hits); ev.push({ t: 'self', i });
      if (!G.lives[i]) { G.out[i] = true; G.outOrder.push(i); ev.push({ t: 'out', i }); }
    }
  } else if (G.killer[i] && !G.out[owner]) {
    G.lives[owner] = Math.max(0, G.lives[owner] - hits); ev.push({ t: 'hit', i, j: owner });
    if (!G.lives[owner]) { G.out[owner] = true; G.outOrder.push(owner); G.kills[i]++; ev.push({ t: 'out', i: owner, by: i }); }
  }
  const alive = pgAlive(G);
  if (alive.length <= 1) { G.done = true; G.winners = alive.length ? alive : [i]; }
  return ev;
}
// Eine Aufnahme auswerten (verändert G). Gibt eine Zusammenfassung zurück.
function pgApplyVisit(G, i, darts) {
  const st = G.stats[i];
  const res = { i, darts: darts.map(segLabel), ev: [], s: 0, halved: false, sh: false };
  let used = 0;
  if (G.game === 'killer') {
    for (const d of darts) {
      used++;
      const ev = killerDart(G, i, d);
      if (ev.length) st.hits++;
      res.ev.push(...ev);
      if (G.done) break;
    }
  } else {
    const tg = pgTarget(G);
    const sc = darts.map(d => pgHitScore(tg, d));
    used = darts.length;
    res.s = sc.reduce((a, b) => a + b, 0);
    st.hits += sc.filter(x => x > 0).length;
    if (G.game === 'shanghai') {
      G.pts[i] += res.s;
      const ms = new Set(darts.filter(d => d.n === tg && d.m).map(d => d.m));
      if (G.opts.instant && ms.has(1) && ms.has(2) && ms.has(3)) { res.sh = true; G.done = true; G.winners = [i]; }
    } else if (res.s === 0) { G.pts[i] = Math.floor(G.pts[i] / 2); res.halved = true; }
    else G.pts[i] += res.s;
    G.rr[i][G.round - 1] = { s: res.s, h: res.halved, sh: res.sh };
  }
  st.darts += used; st.visits++;
  if (!G.players[i].bot) st.seg = segAdd(st.seg, darts.slice(0, used));
  G.log.push(res); if (G.log.length > 60) G.log.shift();
  if (!G.done) pgNextTurn(G);
  return res;
}
function pgNextTurn(G) {
  const n = G.players.length;
  let j = G.turn;
  for (let k = 0; k < n; k++) {
    j = (j + 1) % n;
    if (j === (G.game === 'killer' ? pgFirstAlive(G) : G.starter)) G.round++;
    if (G.game !== 'killer' || !G.out[j]) break;
  }
  G.turn = j;
  if (G.game !== 'killer' && G.round > G.total) pgFinishByPoints(G);
  if (G.game === 'killer' && G.round > 40) { // Sicherheitsnetz: nach 40 Runden gewinnen die meisten Leben
    const alive = pgAlive(G), mx = Math.max(...alive.map(j => G.lives[j]));
    G.done = true; G.winners = alive.filter(j => G.lives[j] === mx);
  }
}
function pgFirstAlive(G) { for (let k = 0; k < G.players.length; k++) { const j = (G.starter + k) % G.players.length; if (!G.out[j]) return j; } return 0; }
function pgFinishByPoints(G) {
  const mx = Math.max(...G.pts);
  G.done = true; G.round = G.total;
  G.winners = G.pts.map((p, j) => p === mx ? j : -1).filter(j => j >= 0);
}
// Platzierung am Ende
function pgStandings(G) {
  const idx = G.players.map((_, j) => j);
  if (G.game === 'killer') { const oo = G.outOrder || []; return idx.sort((a, b) => (G.winners.includes(b) - G.winners.includes(a)) || G.lives[b] - G.lives[a] || oo.indexOf(b) - oo.indexOf(a) || G.kills[b] - G.kills[a]); }
  return idx.sort((a, b) => (G.winners.includes(b) - G.winners.includes(a)) || G.pts[b] - G.pts[a]);
}

/* ---------------- Bots ---------------- */
function pgBotAim(G, i, cur = []) {
  const p = G.players[i];
  if (G.game === 'killer') {
    const dbl = G.opts.mode === 'double';
    if (!G.killer[i]) return { m: dbl ? 2 : 3, n: G.nums[i] };
    const opp = pgAlive(G).filter(j => j !== i);
    // erst den Gegner mit den wenigsten Leben, bei Gleichstand den gefährlichsten Killer
    opp.sort((a, b) => G.lives[a] - G.lives[b] || G.killer[b] - G.killer[a] || Math.random() - 0.5);
    return { m: dbl ? 2 : 3, n: G.nums[opp[0]] };
  }
  const tg = pgTarget(G);
  if (typeof tg === 'number') {
    if (G.game === 'shanghai' && G.opts.instant && (p.avg || 50) >= 45) {
      // Shanghai jagen: fehlenden Multiplikator anvisieren, sobald zwei verschiedene sitzen
      const ms = new Set(cur.filter(d => d.n === tg && d.m).map(d => d.m));
      if (ms.size === 2) return { m: [1, 2, 3].find(m => !ms.has(m)), n: tg };
    }
    return { m: (p.avg || 50) >= 45 ? 3 : 1, n: tg };
  }
  if (tg === 'D') return { m: 2, n: R.pick([20, 16, 8, 10]) };
  if (tg === 'T') return { m: 3, n: R.pick([20, 20, 19, 18]) };
  if (tg === 'SB') return { m: 1, n: 25 };
  return { m: 2, n: 25 };
}
function pgBotDart(G, i, cur) {
  const p = G.players[i];
  return throwDart(makeSkill(p.avg || 50, p.dbl || 0), pgBotAim(G, i, cur));
}

/* ---------------- Start / Fortsetzen ---------------- */
function beginParty(players, game, opts) {
  if (anyGameRunning()) { toast('Es läuft bereits ein Spiel'); return APP.activeParty ? resumeParty() : APP.activeCricket ? resumeCricket() : resumeMatch(APP.activeMatch ? 'app' : 'career'); }
  const ctx = { kind: 'local', title: PARTY[game].name, sub: pgOptsText(game, opts) };
  showWalkon(players, ctx, starter => {
    PG = pgNew(game, players, opts, starter);
    PG.cur = [];
    speak('Game on!');
    pgEnter();
    if (game === 'killer') setTimeout(() => toast(PG.players.map((p, j) => `${esc(firstName(p.name))}: <b>${PG.nums[j]}</b>`).join(' · ')), 400);
  });
}
function pgOptsText(game, o) {
  o = Object.assign(pgDefaults(game), o || {});
  if (game === 'killer') return `${o.lives} Leben · ${o.mode === 'double' ? 'Doppel' : 'Segment'}${o.selfHit ? ' · Eigentreffer kostet' : ''}`;
  if (game === 'shanghai') return `${o.rounds} Runden${o.instant ? ' · Shanghai = Sieg' : ''}`;
  if (game === 'halveit') return `9 Ziele · Start ${o.start}`;
  return '13 Ziele';
}
function resumeParty() { PG = APP.activeParty; if (!PG) return go('play'); pgEnter(); }
function pgEnter() { pgBusy = false; pgMult = 1; pgPersist(); renderParty(); pgMaybeBot(500); }
function pgPersist() { APP.activeParty = PG; saveApp(); }

/* ---------------- Anzeige ---------------- */
function pgPreview() {
  if (!PG.cur.length) return null;
  const T = JSON.parse(JSON.stringify({ ...PG, undo: [], log: [] }));
  if (PG.game !== 'killer') {
    // Punktespiele: laufende Aufnahme nur aufaddieren, halbiert wird erst nach dem dritten Dart
    const tg = pgTarget(PG), s = PG.cur.reduce((a, d) => a + pgHitScore(tg, d), 0);
    const ms = new Set(PG.cur.filter(d => d.n === tg && d.m).map(d => d.m));
    T.pts[PG.turn] += s;
    const sh = PG.game === 'shanghai' && PG.opts.instant && ms.size === 3;
    if (sh) T.done = true;
    return { G: T, r: { s, sh, ev: [] } };
  }
  const r = pgApplyVisit(T, PG.turn, PG.cur);
  return { G: T, r };
}
function renderParty() {
  const G = PG, n = G.players.length, info = PARTY[G.game];
  const pv = pgPreview(), V = pv ? pv.G : G;
  const cp = G.players[G.turn];
  let board = '';
  if (G.game === 'killer') {
    board = `<div class="pg-killer n${Math.min(n, 8)}">${G.players.map((p, j) => {
      const pips = Array.from({ length: G.opts.lives }, (_, k) => `<i class="${k < V.lives[j] ? 'on' : ''}"></i>`).join('');
      return `<div class="kc ${j === G.turn && !G.done ? 'on' : ''} ${V.out[j] ? 'out' : ''} ${V.killer[j] ? 'kl' : ''}">
        <div class="kn">${V.nums[j]}</div><div class="kp">${avatar(p, 24)}<b>${esc(firstName(p.name))}</b></div>
        <div class="pips">${pips}</div><div class="ks">${V.out[j] ? 'raus' : V.killer[j] ? 'Killer' : G.opts.mode === 'double' ? 'braucht D' + V.nums[j] : `${V.prog[j]}/3 Treffer`}</div></div>`;
    }).join('')}</div>`;
  } else {
    const tg = pgTarget(G);
    const seq = G.game === 'shanghai' ? Array.from({ length: G.total }, (_, k) => k + 1) : G.game === 'halveit' ? HALVE_SEQ : BERMUDA_SEQ;
    board = `<div class="pg-target"><span class="kicker">Runde ${Math.min(G.round, G.total)} von ${G.total}</span><b>${esc(pgTargetLabel(G, tg))}</b>
        ${G.game !== 'shanghai' ? '<small>Verfehlt = Punkte halbiert</small>' : G.opts.instant ? '<small>S + D + T derselben Zahl = Shanghai</small>' : ''}</div>
      <div class="pg-seq">${seq.map((x, k) => `<span class="${k + 1 === G.round ? 'on' : k + 1 < G.round ? 'done' : ''}">${esc(pgTargetLabel(G, x).replace(' · Bull', ''))}</span>`).join('')}</div>
      <div class="list pg-rows">${G.players.map((p, j) => {
        const last = G.rr[j][G.round - 1] || G.rr[j][G.round - 2];
        const lastTxt = last ? (last.sh ? 'Shanghai!' : last.h ? '½' : '+' + last.s) : '';
        return `<div class="li ${j === G.turn && !G.done ? 'on' : ''}">${avatar(p, 32)}<div class="nmc"><b>${esc(p.name)}</b><small>${lastTxt ? 'zuletzt ' + lastTxt : '&nbsp;'}</small></div><div class="val big">${V.pts[j]}</div></div>`;
      }).join('')}</div>`;
  }
  const slots = [0, 1, 2].map(k => { const d = G.cur[k]; return `<span class="${d ? '' : 'e'}">${d ? segLabel(d) : ''}</span>`; }).join('');
  let input;
  if (!G.done && !cp.bot && !pgBusy) {
    const hi = new Set();
    if (G.game === 'killer') { if (!V.killer[G.turn]) hi.add(G.nums[G.turn]); else pgAlive(V).filter(j => j !== G.turn).forEach(j => hi.add(G.nums[j])); }
    else if (typeof pgTarget(G) === 'number') hi.add(pgTarget(G));
    const nums = Array.from({ length: 20 }, (_, k) => `<button class="${hi.has(k + 1) ? 'tg' : ''}" onclick="pgTap(${k + 1})">${k + 1}</button>`).join('');
    const sum = pv ? (G.game === 'killer' ? pgEvText(pv.r) : pv.r.sh ? 'Shanghai!' : pv.r.s ? '+' + pv.r.s : '–') : '';
    input = `<div class="input dartmode">
      <div class="disp"><div class="who-turn">${avatar(cp, 30)}<b>${esc(firstName(cp.name))}</b>${G.game === 'killer' ? `<small class="mut">Zahl ${G.nums[G.turn]}</small>` : ''}</div><div class="dslots">${slots}</div><div class="dsum"><span>Aufnahme</span><b>${sum || 0}</b></div></div>
      <div class="crmult">${[[1, 'Single'], [2, 'Double'], [3, 'Triple']].map(([m, t]) => `<button class="${pgMult === m ? 'on' : ''}" onclick="pgMult=${m};renderParty()">${t}</button>`).join('')}</div>
      <div class="dgrid">${nums}</div>
      <div class="dfoot"><button onclick="pgTap(25,1)">25</button><button onclick="pgTap(25,2)">Bull</button><button class="miss" onclick="pgTap(0)">Daneben</button>
        <button class="fn" onclick="pgBack()">${ic('undo', 18)}</button><button class="ok" onclick="pgCommit()">${G.cur.length && G.cur.length < 3 ? 'Fertig' : 'OK'}</button></div></div>`;
  } else {
    input = `<div class="input"><div class="crvisit"><div class="who-turn">${avatar(cp, 30)}<b>${esc(firstName(cp.name))}</b></div><div class="crslots">${slots}</div></div>
      <div class="center mut small" style="padding:26px 0">${G.done ? 'Spiel beendet' : esc(cp.name) + ' wirft …'}</div></div>`;
  }
  show(`<div class="match party">
    <div class="mhead"><button onclick="pgMenu()">${ic('menu')}</button><div class="t"><b>${info.name}</b><span>${esc(pgOptsText(G.game, G.opts))}${G.game === 'killer' ? ' · Runde ' + G.round : ''}</span></div>${voiceBtn()}</div>
    <div class="pg-board">${board}</div>
    ${input}
  </div>`);
}
function pgEvText(r) {
  if (!r || !r.ev.length) return '–';
  const nm = j => firstName(PG.players[j].name);
  const e = r.ev[r.ev.length - 1];
  return e.t === 'killer' ? 'Killer!' : e.t === 'out' ? nm(e.i) + ' raus' : e.t === 'hit' ? '−1 ' + nm(e.j) : e.t === 'self' ? '−1 selbst' : '–';
}

/* ---------------- Eingabe ---------------- */
function pgTap(n, mOverride) {
  const G = PG;
  if (!G || pgBusy || G.done || G.players[G.turn].bot || G.cur.length >= 3) return;
  let m = n === 0 ? 0 : (mOverride || pgMult);
  if (n === 25 && m === 3) m = 2;
  G.cur.push({ m, n: m ? n : 0 });
  pgMult = 1; sfx('dart');
  const pv = pgPreview();
  renderParty();
  if (G.cur.length >= 3 || (pv && pv.G.done)) {
    pgBusy = true; const tok = G.cur;
    clearTimeout(pgTimer);
    pgTimer = setTimeout(() => { pgTimer = null; pgBusy = false; if (PG === G && G.cur === tok) pgCommit(); }, 420);
  }
}
function pgStopTimer() { if (pgTimer) { clearTimeout(pgTimer); pgTimer = null; pgBusy = false; } }
function pgBack() {
  pgStopTimer();
  const G = PG;
  if (G.cur.length) { G.cur.pop(); return renderParty(); }
  if (!G.undo.length) return;
  const u = G.undo;
  PG = Object.assign(JSON.parse(u.pop()), { undo: u });
  pgPersist(); renderParty();
  toast('Letzte Aufnahme zurückgenommen');
}
function pgCommit() {
  const G = PG;
  if (!G || G.done || G.players[G.turn].bot) return;
  pgStopTimer();
  G.undo.push(JSON.stringify({ ...G, undo: [], cur: [] })); if (G.undo.length > 30) G.undo.shift();
  const darts = G.cur.slice(); while (darts.length < 3 && !pgVisitEndsGame(G, darts)) darts.push({ m: 0, n: 0 });
  G.cur = [];
  pgAfterVisit(pgApplyVisit(G, G.turn, darts));
}
function pgVisitEndsGame(G, darts) {
  if (!darts.length) return false;
  const T = JSON.parse(JSON.stringify({ ...G, undo: [], log: [] }));
  pgApplyVisit(T, G.turn, darts);
  return T.done;
}
function pgAfterVisit(r) {
  const G = PG;
  const nm = j => firstName(G.players[j].name);
  if (G.game === 'killer') {
    for (const e of r.ev) {
      if (e.t === 'killer') { banner(`${esc(nm(e.i))} ist Killer`, G.players[e.i].bot ? 'opp' : '', 1100); speak('Killer!'); }
      if (e.t === 'out') { banner(`${esc(nm(e.i))} ist raus`, 'opp', 1300); }
    }
    if (!r.ev.length) speak('No score');
  } else {
    if (r.sh) { banner('SHANGHAI!', 'max', 1800); speak('Shanghai!'); }
    else if (r.halved) { banner('Halbiert', 'opp', 900); speak('Halved'); }
    else speak(String(r.s));
  }
  pgPersist(); renderParty();
  if (G.done) { sfx('win'); return setTimeout(pgEnd, 1500); }
  pgMaybeBot(500);
}
function pgMaybeBot(delay) {
  const G = PG;
  if (!G || G.done || !G.players[G.turn].bot || pgBusy) return;
  pgBusy = true;
  setTimeout(() => { if (PG !== G) return; renderParty(); pgBotVisit(); }, delay);
}
function pgBotVisit() {
  const G = PG, i = G.turn, step = speedMs();
  const darts = [];
  let k = 0;
  const next = () => {
    if (PG !== G) return;
    if (k < 3) {
      // Ziel nach jedem Dart neu wählen (z. B. nach dem Killer-Werden)
      const T = JSON.parse(JSON.stringify({ ...G, undo: [], log: [] }));
      if (darts.length) { const tmp = darts.slice(); pgApplyVisitPartial(T, i, tmp); }
      if (T.done) { G.cur = darts.slice(); return finish(); }
      darts.push(pgBotDart(T, i, darts)); k++;
      G.cur = darts.slice(); sfx('dart'); renderParty();
      setTimeout(next, step);
    } else finish();
  };
  const finish = () => { G.cur = []; pgBusy = false; pgAfterVisit(pgApplyVisit(G, i, darts)); };
  setTimeout(next, step * 0.5);
}
// Darts anwenden, ohne den Zug weiterzugeben (für Bot-Zielwahl)
function pgApplyVisitPartial(T, i, darts) {
  if (T.game !== 'killer') return;
  for (const d of darts) { killerDart(T, i, d); if (T.done) break; }
}

/* ---------------- Spracheingabe ---------------- */
function partyVoice(text) {
  const G = PG;
  if (!G || G.done || pgBusy || G.players[G.turn].bot) return false;
  const cmd = voiceCmd(text);
  if (cmd === 'undo') { pgBack(); return true; }
  if (cmd === 'check') { pgCommit(); return true; }
  const darts = parseDarts(text, false);
  if (!darts.length) return false;
  for (const d of darts) { if (G.cur.length >= 3 || PG !== G || pgBusy) break; pgTap(d.n, d.m || 1); }
  return true;
}

/* ---------------- Menü & Ende ---------------- */
function pgMenu() {
  modal(`<h2 class="center">${PARTY[PG.game].name}</h2>
    <p class="center small mut">${esc(PARTY[PG.game].desc)}</p>
    <button class="btn primary block" onclick="closeModal()">Weiterspielen</button>
    <button class="btn block" onclick="closeModal();pgPause()">Pausieren</button>
    <button class="btn danger block" onclick="closeModal();pgAbort()">Spiel abbrechen (nicht werten)</button>`);
}
function pgPause() { pgStopTimer(); pgPersist(); PG = null; go('play'); }
function pgAbort() {
  if (!confirm('Spiel abbrechen? Es wird nicht gewertet.')) return;
  pgStopTimer(); PG = null; APP.activeParty = null; saveApp(); go('play');
}
function pgEnd() {
  const G = PG; if (!G) return;
  const order = pgStandings(G);
  const wn = G.winners.map(j => esc(G.players[j].name)).join(' & ');
  const val = j => G.game === 'killer' ? `${G.lives[j]} Leben · ${G.kills[j]} raus` : `${G.pts[j]} Pkt.`;
  modal(`<div class="center"><span class="kicker">${PARTY[G.game].name}</span><h2>${G.winners.length > 1 ? 'Unentschieden' : wn + ' gewinnt'}</h2>
    ${G.winners.length > 1 ? `<p class="mut">${wn}</p>` : G.log.some(l => l.sh) ? '<p class="mut">mit einem Shanghai – Sofortsieg</p>' : ''}</div>
    <div class="list" style="margin-top:12px">${order.map((j, k) => `<div class="li ${G.winners.includes(j) ? 'me' : ''}"><div class="rk">${k + 1}</div>${avatar(G.players[j], 32)}<div class="nmc"><b>${esc(G.players[j].name)}</b><small>${G.stats[j].darts} Darts · ${G.stats[j].hits} Treffer</small></div><div class="val">${val(j)}</div></div>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn" onclick="closeModal();pgFinish(false)">Fertig</button><button class="btn primary" onclick="closeModal();pgFinish(true)">Nochmal</button></div>`);
  $('#modal').dataset.lock = '1';
  if (G.winners.length === 1 && !G.players[G.winners[0]].bot) speak(`${G.players[G.winners[0]].name} wins!`);
}
function pgFinish(again) {
  delete $('#modal').dataset.lock;
  const G = PG; PG = null;
  APP.activeParty = null;
  recordParty(G);
  if (again) { const players = G.players.map(p => ({ ...p })); return beginParty(players, G.game, G.opts); }
  go('play');
}
function recordParty(G) {
  const entry = { at: Date.now(), kind: 'party', start: PARTY[G.game].name, fmt: pgOptsText(G.game, G.opts),
    score: G.game === 'killer' ? G.winners.map(j => firstName(G.players[j].name)).join(' & ') : G.pts.join('–'), players: [] };
  G.players.forEach((p, i) => {
    const won = G.winners.includes(i);
    entry.players.push({ name: p.name, pid: p.pid ?? null, bot: !!p.bot, a: G.game === 'killer' ? G.lives[i] : G.pts[i], won });
    if (p.bot || p.pid == null) return;
    const ps = pStats(p.pid);
    const P_ = ps.party || (ps.party = {});
    const R_ = P_[G.game] || (P_[G.game] = { games: 0, wins: 0, best: null, hist: [] });
    R_.games++; if (won) R_.wins++;
    if (G.stats[i].seg) P_.seg = segMerge(P_.seg, G.stats[i].seg);
    if (G.game !== 'killer') { R_.best = R_.best == null ? G.pts[i] : Math.max(R_.best, G.pts[i]); R_.hist.push({ v: G.pts[i], w: won, at: Date.now() }); if (R_.hist.length > 50) R_.hist.shift(); }
    else { R_.kills = (R_.kills || 0) + G.kills[i]; }
    if (typeof planEvent === 'function') planEvent(p.pid, { kind: 'party', game: G.game, won });
  });
  APP.history.unshift(entry);
  if (APP.history.length > 100) APP.history.length = 100;
  saveApp();
}
function partyStatsHTML(pid) {
  const P_ = pStats(pid).party || {};
  const rows = Object.entries(PARTY).map(([k, t]) => {
    const r = P_[k];
    return `<div class="li"><div class="nmc"><b>${t.name}</b><small>${r ? `${r.games}× gespielt · ${r.wins} Siege${k === 'killer' ? ` · ${r.kills || 0} Gegner rausgeworfen` : ''}` : 'Noch nicht gespielt'}</small></div><div class="val">${r && r.best != null ? r.best : r ? pct(r.wins, r.games) : '–'}<small>${r && r.best != null ? 'Bestwert' : r ? 'Siegquote' : ''}</small></div></div>`;
  }).join('');
  return `<div class="sec">Partyspiele</div><div class="list">${rows}</div>`;
}

/* ---------------- Setup-Optionen ---------------- */
function partySetupHTML(S_, chip) {
  const g = S_.pgame || (S_.pgame = 'killer');
  S_.popts = S_.popts || {};
  const o = S_.popts[g] = Object.assign(pgDefaults(g), S_.popts[g] || {});
  const k = `SETUP.popts.${g}`;
  let h = `<div class="chips">${Object.entries(PARTY).map(([key, t]) => `<button class="chip ${g === key ? 'on' : ''}" onclick="SETUP.pgame='${key}';renderSetup()">${t.name}</button>`).join('')}</div>
    <p class="hint">${esc(PARTY[g].desc)}</p>`;
  if (g === 'killer') h += `<label>Leben</label><div class="chips">${[3, 5].map(v => chip(o.lives, v, v + ' Leben', k + '.lives')).join('')}</div>
    <label>Killer werden und treffen mit</label><div class="chips">${chip(o.mode, 'double', 'Doppel', k + '.mode')}${chip(o.mode, 'segment', 'ganzem Segment', k + '.mode')}</div>
    <p class="hint">${o.mode === 'double' ? 'Ein Treffer im eigenen Doppel macht dich zum Killer. Jedes Doppel eines Gegners kostet ihn ein Leben.' : 'Drei Treffer auf die eigene Zahl (Double zählt 2, Triple 3) machen dich zum Killer. Jeder Treffer auf die Zahl eines Gegners kostet ihn entsprechend viele Leben.'}</p>
    <div class="switch"><span>Eigentreffer kostet Leben<small>Als Killer die eigene Zahl getroffen</small></span><input type="checkbox" ${o.selfHit ? 'checked' : ''} onchange="SETUP.popts.killer.selfHit=this.checked"></div>`;
  if (g === 'shanghai') h += `<label>Runden</label><div class="chips">${[7, 10, 20].map(v => chip(o.rounds, v, '1–' + v, k + '.rounds')).join('')}</div>
    <div class="switch"><span>Shanghai = Sofortsieg<small>Single, Double und Triple derselben Zahl in einer Aufnahme</small></span><input type="checkbox" ${o.instant ? 'checked' : ''} onchange="SETUP.popts.shanghai.instant=this.checked"></div>`;
  if (g === 'halveit') h += `<label>Startpunkte</label><div class="chips">${[0, 40].map(v => chip(o.start, v, String(v), k + '.start')).join('')}</div>`;
  if (g === 'halveit' || g === 'bermuda') {
    const G = { game: g };
    h += `<label>Ziele</label><div class="pg-seq static">${(g === 'halveit' ? HALVE_SEQ : BERMUDA_SEQ).map(x => `<span>${esc(pgTargetLabel(G, x).replace(' · Bull', ''))}</span>`).join('')}</div>`;
  }
  return h;
}
