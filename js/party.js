/* ============================================================
   DARTS APP – Partyspiele für 2–8 Spieler
   Killer · Shanghai · Halve-It · Bermuda · Mensch ärgere dich nicht
   Eingabe Dart für Dart, Bots, Spracheingabe, Statistik
   ============================================================ */

const PARTY = {
  killer:   { name: 'Killer', short: 'Eigene Zahl, Leben, Jagd', desc: 'Jeder bekommt eine Zahl. Triff dein eigenes Doppel, um Killer zu werden – dann jagst du mit den Doppeln der anderen ihre Leben. Wer zuletzt noch Leben hat, gewinnt.' },
  shanghai: { name: 'Shanghai', short: 'Runde = Zahl, Sofortsieg', desc: 'Runde 1 zählt nur die 1, Runde 2 nur die 2 und so weiter. Single, Double und Triple derselben Zahl in einer Aufnahme ist ein Shanghai – Sofortsieg.' },
  halveit:  { name: 'Halve-It', short: 'Ziel verfehlt = halbiert', desc: 'Neun feste Ziele: 15, 16, beliebiges Doppel, 17, 18, beliebiges Triple, 19, 20, Bull. Wer sein Ziel in einer Runde nicht trifft, verliert die Hälfte seiner Punkte.' },
  bermuda:  { name: 'Bermuda', short: '13 Ziele, halbieren', desc: 'Das Bermuda-Dreieck: 12, 13, 14, Doppel, 15, 16, 17, Triple, 18, 19, 20, Bull außen (25) und Bull (50). Ziel verfehlt = Punkte halbiert.' },
  rauswurf: { name: 'Mensch ärgere dich nicht', short: 'Bis genau 301 – Gegner zurück auf 0', desc: 'Das Brettspiel als Darts-Spiel: Alle starten bei 0 und zählen hoch. Wer das Ziel genau trifft, gewinnt. Landest du genau auf dem Stand eines Gegners, wirfst du ihn raus – er muss zurück auf 0.' },
};
const HALVE_SEQ = [15, 16, 'D', 17, 18, 'T', 19, 20, 'SB'];
const BERMUDA_SEQ = [12, 13, 14, 'D', 15, 16, 17, 'T', 18, 19, 20, 'SB', 'B'];
const RAUS_MAX = 40;    // Rauswurf: Sicherheitsnetz – nach so vielen Runden gewinnt der höchste Stand
// Rauswurf: Farben der Spielfiguren (die ersten vier wie auf dem Brett)
const PG_COLORS = ['#e8453c', '#3d7fe0', '#24a85a', '#f0b323', '#9b6cf2', '#17a8a0', '#f07d2c', '#e0559a'];
const PG_PAWN = '<svg viewBox="0 0 14 18" aria-hidden="true"><circle cx="7" cy="4" r="3.4"/><path d="M5.2 7.4h3.6c.2 2.4 1.2 4.6 3.5 7.4.7.9.1 2.2-1 2.2H2.7c-1.1 0-1.7-1.3-1-2.2 2.3-2.8 3.3-5 3.5-7.4z"/><circle class="hl" cx="5.9" cy="2.9" r="1.1"/></svg>';
let PG = null;          // laufendes Partyspiel
let pgMult = 1, pgBusy = false, pgTimer = null;
let pgPawnPos = null;   // Rauswurf: zuletzt gezeigte Stände (damit die Figuren gleiten)
const pgFlash = new Set(); // Rauswurf: Bahnen, die beim nächsten Zeichnen kurz aufleuchten

/* ---------------- Regeln (ohne DOM, auch für Tests) ---------------- */
function pgDefaults(game) {
  return { killer: { lives: 3, mode: 'double', selfHit: true }, shanghai: { rounds: 7, instant: true }, halveit: { start: 40 }, bermuda: { start: 0 },
    rauswurf: { target: 301, bust: 'visit', dout: false } }[game];
}
function pgNew(game, players, opts, starter = 0) {
  const n = players.length;
  const G = { kind: 'party', game, players, opts: Object.assign(pgDefaults(game), opts || {}), turn: starter, starter, round: 1, cur: [], done: false, winners: [],
    stats: players.map(() => ({ darts: 0, hits: 0, visits: 0 })), log: [], undo: [], rr: players.map(() => []) };
  if (game === 'killer') {
    const nums = R.shuffle(Array.from({ length: 20 }, (_, k) => k + 1)).slice(0, n);
    Object.assign(G, { nums, lives: Array(n).fill(G.opts.lives), killer: Array(n).fill(false), prog: Array(n).fill(0), out: Array(n).fill(false), kills: Array(n).fill(0), outOrder: [] });
  } else if (game === 'rauswurf') {
    // kills = selbst rausgeworfen, lost = wie oft erwischt
    Object.assign(G, { pts: Array(n).fill(0), total: RAUS_MAX, kills: Array(n).fill(0), lost: Array(n).fill(0) });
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
// Rauswurf: einen Dart anwenden → Ereignisse. vs = Stand zu Beginn der Aufnahme
function rausDart(G, i, d, vs) {
  const v = segVal(d), T = G.opts.target;
  if (!v) return [];
  const s = G.pts[i] + v;
  // überworfen: über dem Ziel – mit Double Out auch 1 Rest oder das Ziel ohne Doppel
  if (s > T || (G.opts.dout && (s === T - 1 || (s === T && d.m !== 2)))) {
    G.pts[i] = G.opts.bust === 'zero' ? 0 : vs;
    return [{ t: 'bust', i }];
  }
  G.pts[i] = s;
  if (s === T) { G.done = true; G.winners = [i]; return [{ t: 'win', i }]; }
  // genau auf dem Stand eines Gegners gelandet: der muss zurück auf 0
  const ev = [];
  G.pts.forEach((q, j) => { if (j !== i && q === s) { G.pts[j] = 0; G.kills[i]++; G.lost[j]++; ev.push({ t: 'ko', i, j }); } });
  return ev;
}
// Rauswurf: Darts einer Aufnahme anwenden, ohne den Zug weiterzugeben. Überworfen oder Ziel = Aufnahme vorbei
function rausVisit(G, i, darts) {
  const vs = G.pts[i], ev = [];
  let used = 0, bust = false;
  for (const d of darts) {
    const e = rausDart(G, i, d, vs);
    e.forEach(x => { x.k = used; });
    used++; ev.push(...e);
    if (G.done) break;
    if (e.some(x => x.t === 'bust')) { bust = true; break; }
  }
  return { ev, used, bust, s: G.pts[i] - vs };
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
  } else if (G.game === 'rauswurf') {
    const v = rausVisit(G, i, darts);
    used = v.used; res.ev = v.ev; res.s = v.s; res.bust = v.bust;
    res.darts = darts.slice(0, used).map(segLabel); // nach dem Überwerfen wird nicht weitergeworfen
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
  return idx.sort((a, b) => (G.winners.includes(b) - G.winners.includes(a)) || G.pts[b] - G.pts[a] || (G.kills ? G.kills[b] - G.kills[a] : 0));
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
  if (G.game === 'rauswurf') return rausAim(G, i, cur);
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
// Nächster Bot-Dart dieser Aufnahme (null = Aufnahme vorbei)
function pgBotNextDart(G, i, darts) {
  if (darts.length >= 3) return null;
  const T = JSON.parse(JSON.stringify({ ...G, undo: [], log: [] }));
  if (darts.length) pgApplyVisitPartial(T, i, darts.slice());
  if (T.done || T.vEnd) return null;
  return pgBotDart(T, i, darts);
}
// Wie schwer ein Dart zu treffen ist (für die Bot-Planung): Single leicht, Bull am schwersten
function pgDartCost(d) { return d.n === 25 ? (d.m === 2 ? 3.5 : 2.2) : d.m === 1 ? 1 : d.m === 2 ? 2.5 : 3; }
const PG_DARTS = [1, 2, 3].flatMap(m => Array.from({ length: 20 }, (_, k) => ({ m, n: 20 - k }))).concat([{ m: 1, n: 25 }, { m: 2, n: 25 }])
  .sort((a, b) => pgDartCost(a) - pgDartCost(b));
const pgRouteMemo = {};
// Leichtester Weg, mit höchstens k Darts genau r Punkte zu werfen (Singles bevorzugt) – oder null
function pgExactRoute(r, k) {
  if (r <= 0 || k <= 0 || r > 60 * k) return null;
  const key = r + ':' + k;
  if (key in pgRouteMemo) return pgRouteMemo[key];
  let best = null, bc = Infinity;
  for (const d of PG_DARTS) {
    const v = segVal(d);
    if (v > r) continue;
    const rest = v === r ? [] : pgExactRoute(r - v, k - 1);
    if (!rest) continue;
    const c = pgDartCost(d) + rest.reduce((a, x) => a + pgDartCost(x), 0);
    if (c < bc) { bc = c; best = [d, ...rest]; }
  }
  return (pgRouteMemo[key] = best);
}
// Rauswurf-Bot: leichtes Finish zuerst, dann den Gegner ganz vorne rauswerfen, sonst Punkte sammeln ohne zu überwerfen
function rausAim(G, i, cur = []) {
  const p = G.players[i], o = G.opts, s = G.pts[i], rem = o.target - s, left = Math.max(1, 3 - cur.length);
  const good = (p.avg || 50) >= 45, cost = rt => rt.reduce((a, d) => a + pgDartCost(d), 0), aim = d => ({ m: d.m, n: d.n });
  const fin = o.dout ? checkoutRoute(rem, left) : pgExactRoute(rem, left);
  if (fin && cost(fin) <= 3.5) return aim(fin[0]);
  if (good || R.chance(0.6)) {
    // Wert = Punkte, die der Gegner verliert, mal grobe Trefferchance des Wegs (ein Single ist sicherer als drei)
    let best = null;
    G.pts.forEach((q, j) => {
      if (j === i || q <= s) return;
      const rt = pgExactRoute(q - s, left), c = rt ? cost(rt) : 99, v = q * Math.pow(good ? 0.8 : 0.6, c);
      if (rt && c <= (good ? 3.5 : 2) && (!best || v > best.v)) best = { v, d: rt[0] };
    });
    if (best) return aim(best.d);
  }
  if (fin) return aim(fin[0]);
  if (o.dout) return aim(pickTarget(rem, left));
  if (rem > 60) return { m: 3, n: 20 };
  // nur noch ein Dart und kein Finish: so stellen, dass die nächste Aufnahme leicht wird
  const setup = pgExactRoute(rem, 2);
  return setup ? aim(setup[0]) : { m: 1, n: Math.min(20, Math.max(1, rem - 20)) };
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
  if (game === 'rauswurf') return `Bis ${o.target}${o.dout ? ' · Double Out' : ''}${o.bust === 'zero' ? ' · Überworfen auf 0' : ''}`;
  return '13 Ziele';
}
function resumeParty() { PG = APP.activeParty; if (!PG) return go('play'); pgEnter(); }
function pgEnter() {
  pgBusy = false; pgMult = 1; pgPawnPos = null; pgFlash.clear(); pgPersist(); renderParty();
  if (PG.done) return setTimeout(() => { if (PG && PG.done && $('#modal').classList.contains('hidden')) pgEnd(); }, 300); // beendet, aber nie bestätigt
  pgMaybeBot(500);
}
function pgPersist() { APP.activeParty = PG; saveAppLive(); }

/* ---------------- Anzeige ---------------- */
function pgPreview() {
  if (!PG.cur.length) return null;
  const T = JSON.parse(JSON.stringify({ ...PG, undo: [], log: [] }));
  if (PG.game === 'rauswurf') return { G: T, r: { i: PG.turn, ...rausVisit(T, PG.turn, PG.cur) } };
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
  } else if (G.game === 'rauswurf') {
    board = rausBoardHTML(G, V, pv);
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
  const fixable = !G.done && !cp.bot;   // eingetragene Darts antippen → auf dem Board korrigieren
  const slots = [0, 1, 2].map(k => { const d = G.cur[k]; return d ? `<span class="${fixable ? 'dfix' : ''} ${d.cam ? 'cam' : ''}" ${fixable ? `onclick="pgFix(${k})"` : ''}>${segLabel(d)}</span>` : '<span class="e"></span>'; }).join('');
  let input;
  if (!G.done && !cp.bot && !pgBusy) {
    let hi = new Set(), fin = new Set();
    if (G.game === 'killer') { if (!V.killer[G.turn]) hi.add(G.nums[G.turn]); else pgAlive(V).filter(j => j !== G.turn).forEach(j => hi.add(G.nums[j])); }
    else if (G.game === 'rauswurf') ({ ko: hi, fin } = rausHints(G, V));
    else if (typeof pgTarget(G) === 'number') hi.add(pgTarget(G));
    const cls = k => fin.has(k) ? 'fin' : hi.has(k) ? 'tg' : '';
    const nums = Array.from({ length: 20 }, (_, k) => `<button class="${cls(k + 1)}" onclick="pgTap(${k + 1})">${k + 1}</button>`).join('');
    const sum = pv ? (G.game === 'killer' ? pgEvText(pv.r) : pv.r.bust ? 'Bust' : pv.r.sh ? 'Shanghai!' : pv.r.s ? '+' + pv.r.s : '–') : '';
    input = `<div class="input dartmode">
      <div class="disp"><div class="who-turn">${avatar(cp, 30)}<b>${esc(firstName(cp.name))}</b>${G.game === 'killer' ? `<small class="mut">Zahl ${G.nums[G.turn]}</small>` : ''}</div><div class="dslots">${slots}</div><div class="dsum"><span>Aufnahme</span><b>${sum || 0}</b></div></div>
      <div class="crmult">${[[1, 'Single'], [2, 'Double'], [3, 'Triple']].map(([m, t]) => `<button class="${pgMult === m ? 'on' : ''}" onclick="pgMult=${m};renderParty()">${t}</button>`).join('')}</div>
      <div class="dgrid">${nums}</div>
      <div class="dfoot"><button class="${cls('25')}" onclick="pgTap(25,1)">25</button><button class="${cls('Bull')}" onclick="pgTap(25,2)">Bull</button><button class="miss" onclick="pgTap(0)">Daneben</button>
        <button class="fn" onclick="pgBack()">${ic('undo', 18)}</button><button class="ok" onclick="pgCommit()">${G.cur.length && G.cur.length < 3 ? 'Fertig' : 'OK'}</button></div></div>`;
  } else {
    input = `<div class="input"><div class="crvisit"><div class="who-turn">${avatar(cp, 30)}<b>${esc(firstName(cp.name))}</b></div><div class="crslots">${slots}</div></div>
      <div class="ai-throw cr-wait"><div class="ai-k"><span class="kicker">${G.done ? 'Spiel vorbei' : 'Am Oche'}</span><b>${G.done ? 'Spiel beendet' : esc(cp.name)}</b></div></div></div>`;
  }
  show(`<div class="match party">
    <div class="mhead"><button onclick="pgMenu()">${ic('menu')}</button><div class="t"><b>${info.name}</b><span>${esc(pgOptsText(G.game, G.opts))}${G.game === 'killer' || G.game === 'rauswurf' ? ' · Runde ' + G.round : ''}</span></div>${typeof camBtn === 'function' ? camBtn() : ''}${voiceBtn()}</div>
    <div class="pg-board${G.game === 'rauswurf' ? ' mb-mode' : ''}">${board}</div>
    ${typeof mcBar === 'function' ? mcBar() : ''}${input}
  </div>`);
  pgAfterRender();
}
// Nach dem Zeichnen: Spielfiguren ziehen lassen, Spieler am Zug ins Bild holen (viele Spieler am Handy).
// Bei Halve-It, Shanghai und Bermuda bleibt die Liste oben – dort ist das Rundenziel ganz oben das Wichtigste.
function pgAfterRender() {
  const calm = (typeof PREFS !== 'undefined' && PREFS.calm) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (PG && PG.game === 'rauswurf') {
    const prev = pgPawnPos, now = [];
    document.querySelectorAll('#app .mb-pawn').forEach(el => {
      const j = +el.dataset.j, to = { k: +el.dataset.k, x: +el.dataset.x, y: +el.dataset.y }, was = prev ? prev[j] : null;
      now[j] = to;
      if (calm || !was || (was.x === to.x && was.y === to.y) || !el.animate) return;
      const a = mbMove(was, to, pgFlash.has(j));
      el.animate(a.frames, a.opt);
    });
    pgPawnPos = now;
    pgFlash.clear();
  }
  const b = $('#app .pg-board'), on = b && b.querySelector('.kc.on');
  if (on && b.scrollHeight > b.clientHeight + 2) {
    const br = b.getBoundingClientRect(), r = on.getBoundingClientRect();
    b.scrollTop += r.top - br.top - (b.clientHeight - r.height) / 2;
  }
}

/* ---------------- Mensch ärgere dich nicht: Spielbrett ---------------- */
// Wie beim Klassiker: 11 × 11 Raster (Einheiten 0–110), 40 Felder Laufweg ab dem Start links, Zielgerade zur Dartscheibe in der Mitte,
// die Spieler sitzen mit Foto und Stand in den Ecken. Alle laufen denselben Weg – wer genau auf dem Stand eines anderen landet,
// steht auf seinem Feld und wirft ihn raus.
const MB_PATH = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0], [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [10, 5],
  [10, 6], [9, 6], [8, 6], [7, 6], [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [5, 10], [4, 10], [4, 9], [4, 8], [4, 7], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 5]];
const MB_GOAL = [[1, 5], [2, 5], [3, 5], [4, 5]];
const MB_DECO = [[5, 1], [5, 2], [5, 3], [5, 4], [9, 5], [8, 5], [7, 5], [6, 5], [5, 9], [5, 8], [5, 7], [5, 6]];
const MB_T = 'translate(-50%, -88%)';   // die Figur steht mit dem Fuß auf dem Feld (wie .mb-pawn in style.css)
const mbU = v => (v / 1.1).toFixed(2) + '%';
// Feld zu einem Stand: -1 = im Haus, 0–39 Laufweg, 40–43 Zielgerade, 44 = Dartscheibe in der Mitte
function mbField(q, T) { return q <= 0 ? -1 : q >= T ? 44 : Math.min(43, Math.floor(q / T * 44)); }
function mbXY(k) { const c = k >= 44 ? [5, 5] : k >= 40 ? MB_GOAL[k - 40] : MB_PATH[k]; return [c[0] * 10 + 5, c[1] * 10 + 5]; }
// Platz eines Spielers: Ecken im Uhrzeigersinn ab links oben, zu zweit über Kreuz, ab 5 Spielern teilen sich zwei eine Ecke.
// x/y/d = Foto, bx/by/bh = Grundfläche, px/py = Figur im Haus (vorne am Foto)
function mbSeat(n, j) {
  const c = n === 2 ? j * 2 : j % 4, two = n > 4 && (j >= 4 || j + 4 < n), s = j >= 4 ? 1 : 0;
  const R = c === 1 || c === 2, B = c >= 2, fx = v => R ? 110 - v : v, fy = v => B ? 110 - v : v;
  const g = two ? { cx: 9.5, cy: s ? 29 : 10.5, d: 12, top: s ? 20.5 : 2, h: 17 } : { cx: 12.5, cy: 12.5, d: 16, top: 2, h: 36 };
  return { c, R, B, two, x: fx(g.cx), y: fy(g.cy), d: g.d, bx: R ? 72 : 2, by: B ? 110 - g.top - g.h : g.top, bh: g.h,
    px: fx(g.cx + g.d * 0.36), py: fy(g.cy) + g.d * 0.46 };
}
function mbBoardSVG(n) {
  const c = ([x, y]) => `cx="${x * 10 + 5}" cy="${y * 10 + 5}"`, line = L => L.map(([x, y]) => `${x * 10 + 5},${y * 10 + 5}`).join(' ');
  // freie Ecken (2–3 Spieler) bekommen ein leeres Haus wie auf dem echten Brett
  const used = new Set(Array.from({ length: n }, (_, j) => mbSeat(n, j).c));
  const empty = [0, 1, 2, 3].filter(k => !used.has(k)).map(k => {
    const R = k === 1 || k === 2, B = k >= 2, fx = v => R ? 110 - v : v, fy = v => B ? 110 - v : v;
    return `<rect class="mb-eh" x="${R ? 72 : 2}" y="${B ? 72 : 2}" width="36" height="36" rx="6.6"/>` +
      [[14, 14], [26, 14], [14, 26], [26, 26]].map(([x, y]) => `<circle class="mb-f dz" cx="${fx(x)}" cy="${fy(y)}" r="4"/>`).join('');
  }).join('');
  return `<svg class="mb-svg" viewBox="0 0 110 110" aria-hidden="true">
    <path class="mb-cross" d="M40 1.5H70V40H108.5V70H70V108.5H40V70H1.5V40H40Z"/>${empty}
    <polygon class="mb-line" points="${line(MB_PATH)}"/><polyline class="mb-line gl" points="${line([[0, 5], ...MB_GOAL, [5, 5]])}"/>
    ${MB_DECO.map(f => `<circle class="mb-f dz" ${c(f)} r="3.3"/>`).join('')}${MB_PATH.map((f, k) => `<circle class="mb-f${k ? '' : ' st'}" ${c(f)} r="3.7"/>`).join('')}
    ${MB_GOAL.map(f => `<circle class="mb-f gz" ${c(f)} r="3.7"/>`).join('')}<path class="mb-arr" d="M3.7 43.1l3.3 1.9-3.3 1.9z"/>
    <g class="mb-db"><circle cx="55" cy="55" r="5.6"/><circle class="g" cx="55" cy="55" r="3.4"/><circle class="r" cx="55" cy="55" r="1.5"/></g></svg>`;
}
// Ecke eines Spielers: Grundfläche, Foto mit Ring in seiner Farbe, Stand und Name (bei zwei pro Ecke alles neben dem Foto)
function mbSeatHTML(p, S, I) {
  const r = S.d / 2, gap = S.two ? 1.8 : 2.4;
  const inner = S.R ? `right:${mbU(110 - (S.x - r - gap))}` : `left:${mbU(S.x + r + gap)}`;
  const sub = I.sub ? `<small class="${I.tone}">${I.sub}</small>` : '';
  const lab = S.two
    ? `<div class="mb-lab" style="${inner};top:${mbU(S.y)};width:${mbU(36 - S.d - 4.2)}"><b>${I.name}</b><span class="mb-v">${I.q}</span>${sub}</div>`
    : `<span class="mb-v" style="${inner};top:${mbU(S.y)}">${I.q}</span><div class="mb-lab" style="${S.R ? `right:${mbU(110 - S.x - r)}` : `left:${mbU(S.x - r)}`};${S.B ? `bottom:${mbU(110 - (S.y - r - 1.4))}` : `top:${mbU(S.y + r + 1.4)}`};width:${mbU(33)}"><b>${I.name}</b>${sub}</div>`;
  return `<div class="mb-seat${S.R ? ' r' : ''}${S.two ? ' two' : ''}${I.on ? ' on' : ''}${I.ko ? ' ko' : ''}${I.win ? ' win' : ''}" style="--pc:${I.col}">
    <span class="mb-base" style="left:${mbU(S.bx)};top:${mbU(S.by)};width:${mbU(36)};height:${mbU(S.bh)}"></span>
    <span class="mb-av" style="left:${mbU(S.x - r)};top:${mbU(S.y - r)};width:${mbU(S.d)};height:${mbU(S.d)}">${avatar(p, 48)}</span>${lab}</div>`;
}
// ganzes Brett: Ecken der Spieler und Figuren; info[j] kommt aus rausBoardHTML
function mbBoardHTML(G, V, info) {
  const n = G.players.length, at = G.players.map((_, j) => mbField(V.pts[j], G.opts.target));
  const calm = (typeof PREFS !== 'undefined' && PREFS.calm) ? ' calm' : '';
  let seats = '', pawns = '';
  G.players.forEach((p, j) => {
    const S = mbSeat(n, j), I = info[j], k = at[j];
    seats += mbSeatHTML(p, S, I);
    let x = S.px, y = S.py;
    if (k >= 0) {
      [x, y] = mbXY(k);
      const same = at.map((f, i) => f === k ? i : -1).filter(i => i >= 0);   // mehrere Figuren auf einem Feld: nebeneinander
      if (same.length > 1) x += (same.indexOf(j) - (same.length - 1) / 2) * 3.4;
    }
    pawns += `<i class="mb-pawn${I.on ? ' on' : ''}${y < 10 ? ' lo' : ''}" data-j="${j}" data-k="${k}" data-x="${x.toFixed(2)}" data-y="${y.toFixed(2)}" style="left:${mbU(x)};top:${mbU(y)};--pc:${I.col};z-index:${20 + Math.round(y)}">${PG_PAWN}${I.need ? `<u>${I.need}</u>` : ''}</i>`;
  });
  return `<div class="mb${n > 4 ? ' many' : ''}${calm}">${mbBoardSVG(n)}${seats}${pawns}</div>`;
}
// Zug einer Figur als Animation: vorwärts Feld für Feld hüpfen, rausgeworfen im Bogen zurück ins Haus, sonst gleiten
function mbMove(was, to, hit) {
  const P = (x, y, extra = '') => ({ left: mbU(x), top: mbU(y), transform: MB_T + extra });
  if (to.k < 0 && was.k >= 0 && hit) {
    const mx = (was.x + to.x) / 2, my = Math.max(6, Math.min(was.y, to.y) - 16);
    return { frames: [P(was.x, was.y), { ...P(mx, my, ' rotate(-200deg) scale(1.4)'), offset: 0.5 }, P(to.x, to.y, ' rotate(-360deg)')], opt: { duration: 700, easing: 'ease-in-out' } };
  }
  if (to.k > was.k) {
    let pts = [[was.x, was.y]];
    for (let k = Math.max(0, was.k + 1); k < to.k; k++) pts.push(mbXY(k));
    pts.push([to.x, to.y]);
    if (pts.length > 13) { const st = (pts.length - 1) / 12; pts = Array.from({ length: 13 }, (_, i) => pts[Math.round(i * st)]); }
    // jeder Hüpfer gleich lang – nur der Weg vom Haus zum Start (quer übers Brett) bekommt mehr Zeit
    const w = pts.slice(1).map((_, i) => i === 0 && was.k < 0 ? 2.5 : 1), sum = w.reduce((a, b) => a + b, 0), frames = [];
    let t = 0;
    pts.forEach((p, i) => {
      frames.push({ ...P(p[0], p[1]), offset: t / sum });
      if (i < w.length) { frames.push({ ...P((p[0] + pts[i + 1][0]) / 2, (p[1] + pts[i + 1][1]) / 2, ' translateY(-32%)'), offset: (t + w[i] / 2) / sum }); t += w[i]; }
    });
    return { frames, opt: { duration: Math.min(640, 75 * sum + 110), easing: 'linear' } };
  }
  return { frames: [P(was.x, was.y), P(to.x, to.y)], opt: { duration: 320, easing: 'ease-out' } };
}
// Brett mit Ecken und Figuren; über den Figuren der Gegner steht, mit wie vielen Punkten der Spieler am Zug sie rauswirft
function rausBoardHTML(G, V, pv) {
  const o = G.opts, me = G.turn, s = V.pts[me], left = 3 - G.cur.length, live = !G.done && !V.done;
  const nm = j => esc(pgShort(G, j));
  // wer zuletzt rausgeworfen wurde und seitdem noch nicht wieder dran war
  const koBy = {};
  for (const l of G.log) { if (!l.ev) continue; delete koBy[l.i]; l.ev.forEach(e => { if (e.t === 'ko') koBy[e.j] = e.i; }); }
  const koNow = new Set(pv ? pv.r.ev.filter(e => e.t === 'ko').map(e => e.j) : []);
  const info = G.players.map((p, j) => {
    const q = V.pts[j], rem = o.target - q, on = j === me && !G.done, d = q - s, win = V.done && V.winners.includes(j);
    let sub = 'noch ' + rem, tone = '';
    if (win) { sub = q === o.target ? 'genau getroffen!' : 'höchster Stand'; tone = 'fin'; }
    else if (koNow.has(j)) { sub = 'rausgeworfen!'; tone = 'hot'; }
    else if (on && pv && pv.r.bust) { sub = 'überworfen'; tone = 'hot'; }
    else if (koBy[j] != null && (!on || !G.cur.length)) { sub = `von ${nm(koBy[j])} rausgeworfen`; tone = 'hot'; }
    else if (on && o.dout && left > 0) { const co = checkoutText(rem, left); if (co) { sub += ' · ' + co; tone = 'fin'; } }
    return { q, on, win, sub, tone, name: nm(j), col: PG_COLORS[j % PG_COLORS.length], ko: pgFlash.has(j),
      need: live && j !== me && d > 0 && left > 0 && pgExactRoute(d, left) ? d : 0 };
  });
  return `<div class="mb-wrap">${mbBoardHTML(G, V, info)}</div>`;
}
// Rauswurf: Felder, die mit einem Dart (beim gewählten Multiplikator) einen Gegner rauswerfen oder das Ziel treffen
function rausHints(G, V) {
  const o = G.opts, me = G.turn, s = V.pts[me], ko = new Set(), fin = new Set();
  const add = (set, v, dbl) => {
    if (v === 25 && !dbl) set.add('25');
    if (v === 50) set.add('Bull');
    if ((!dbl || pgMult === 2) && v % pgMult === 0 && v / pgMult <= 20) set.add(v / pgMult);
  };
  V.pts.forEach((q, j) => { if (j !== me && q > s) add(ko, q - s, false); });
  add(fin, o.target - s, o.dout);
  return { ko, fin };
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
  if (typeof camTyped === 'function') camTyped({ m, n: m ? n : 0 });
  pgMult = 1; sfx('dart');
  const pv = pgPreview();
  pgDartFx(G, G.cur);
  renderParty();
  if ((G.cur.length >= 3 || (pv && (pv.G.done || pv.r.bust))) && !G.camWait) {   // mit Kamera: erst beim Ziehen
    pgBusy = true; const tok = G.cur;
    clearTimeout(pgTimer);
    pgTimer = setTimeout(() => { pgTimer = null; pgBusy = false; if (PG === G && G.cur === tok) pgCommit(); }, 420);
  }
}
// Kurzer Name, aber eindeutig: haben zwei denselben Vornamen (z. B. zwei Bots), bleibt der ganze Name
function pgShort(G, j) {
  const n = G.players[j].name, f = firstName(n);
  return G.players.filter(p => firstName(p.name) === f).length > 1 ? n : f;
}
// Rauswurf: Wirkung des gerade geworfenen Darts sofort zeigen – Rauswurf oder Überworfen
function pgDartFx(G, darts) {
  if (G.game !== 'rauswurf' || !darts.length) return;
  const T = JSON.parse(JSON.stringify({ ...G, undo: [], log: [] }));
  const k = darts.length - 1, ev = rausVisit(T, G.turn, darts).ev.filter(e => e.k === k);
  const ko = ev.filter(e => e.t === 'ko');
  if (ko.length) {
    ko.forEach(e => pgFlash.add(e.j));
    banner(`${ko.map(e => esc(pgShort(G, e.j))).join(' & ')}<small>${ko.length > 1 ? 'fliegen' : 'fliegt'} raus – zurück auf 0</small>`, 'ko', 1400);
    sfx('ko');
  } else if (ev.some(e => e.t === 'bust')) {
    pgFlash.add(G.turn);
    banner(`Überworfen<small>${G.opts.bust === 'zero' ? 'zurück auf 0' : 'die Aufnahme zählt nicht'}</small>`, 'opp', 1100);
  }
}
function pgFix(k) {
  const G = PG; if (!G || G.done || !G.cur[k]) return;
  pgStopTimer();
  const d = G.cur[k];
  boardPick(`Dart ${k + 1} korrigieren`, d, (m, n, b) => {
    if (PG !== G || G.cur[k] !== d) return;
    G.cur[k] = d.cam && typeof camSwap === 'function' ? camSwap(d, { m, n, b }) : b ? { m, n, b } : { m, n };
    renderParty();
  });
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
  pgStopTimer(); G.camWait = false;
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
  } else if (G.game === 'rauswurf') {
    // Rauswürfe und Überwerfen wurden schon beim Dart gezeigt – hier nur noch der Caller
    if (r.ev.some(e => e.t === 'win')) speak('Game shot!');
    else speak(r.bust || r.s <= 0 ? 'No score' : String(r.s));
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
  const next = () => {
    if (PG !== G) return;
    // Ziel nach jedem Dart neu wählen (z. B. nach dem Killer-Werden); null = Aufnahme vorbei
    const d = pgBotNextDart(G, i, darts);
    if (!d) return finish();
    darts.push(d);
    G.cur = darts.slice(); sfx('dart'); pgDartFx(G, darts); renderParty();
    setTimeout(next, step);
  };
  const finish = () => { G.cur = []; pgBusy = false; pgAfterVisit(pgApplyVisit(G, i, darts)); };
  setTimeout(next, step * 0.5);
}
// Darts anwenden, ohne den Zug weiterzugeben (für Bot-Zielwahl)
function pgApplyVisitPartial(T, i, darts) {
  if (T.game === 'rauswurf') { T.vEnd = rausVisit(T, i, darts).bust; return; }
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
  gameMenu('Spiel-Menü', PARTY[PG.game].name, esc(PARTY[PG.game].desc), [
    { ic: 'play', t: 'Weiterspielen', s: 'zurück ans Board', cls: 'primary' },
    { ic: 'clock', t: 'Pausieren', s: 'Stand bleibt gespeichert – später weiterspielen', act: 'pgPause()' },
    { ic: 'close', t: 'Spiel abbrechen', s: 'wird nicht gewertet', act: 'pgAbort()', cls: 'danger' }]);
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
  const rw = G.game === 'rauswurf', w0 = G.winners[0];
  const sub = j => rw ? `${G.kills[j]} ${G.kills[j] === 1 ? 'Rauswurf' : 'Rauswürfe'} · ${G.lost[j]}× erwischt` : `${G.stats[j].darts} Darts · ${G.stats[j].hits} Treffer`;
  const note = G.winners.length > 1 ? `<p class="mut">${wn}</p>` : G.log.some(l => l.sh) ? '<p class="mut">mit einem Shanghai – Sofortsieg</p>'
    : rw ? `<p class="mut">${G.pts[w0] === G.opts.target ? `genau ${G.opts.target} nach ${G.stats[w0].darts} Darts` : `nach ${RAUS_MAX} Runden mit dem höchsten Stand`}</p>` : '';
  modal(`<div class="center"><span class="kicker">${PARTY[G.game].name}</span><h2>${G.winners.length > 1 ? 'Unentschieden' : wn + ' gewinnt'}</h2>
    ${note}</div>
    <div class="list" style="margin-top:12px">${order.map((j, k) => `<div class="li ${G.winners.includes(j) ? 'me' : ''}"><div class="rk">${k + 1}</div>${avatar(G.players[j], 32)}<div class="nmc"><b>${esc(G.players[j].name)}</b><small>${sub(j)}</small></div><div class="val">${val(j)}</div></div>`).join('')}</div>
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
    if (G.game === 'killer' || G.game === 'rauswurf') R_.kills = (R_.kills || 0) + G.kills[i];
    else { R_.best = R_.best == null ? G.pts[i] : Math.max(R_.best, G.pts[i]); R_.hist.push({ v: G.pts[i], w: won, at: Date.now() }); if (R_.hist.length > 50) R_.hist.shift(); }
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
    return `<div class="li"><div class="nmc"><b>${t.name}</b><small>${r ? `${r.games}× gespielt · ${r.wins} Siege${k === 'killer' || k === 'rauswurf' ? ` · ${r.kills || 0} Gegner rausgeworfen` : ''}` : 'Noch nicht gespielt'}</small></div><div class="val">${r && r.best != null ? r.best : r ? pct(r.wins, r.games) : '–'}<small>${r && r.best != null ? 'Bestwert' : r ? 'Siegquote' : ''}</small></div></div>`;
  }).join('');
  return `<div class="sec">Partyspiele</div><div class="list">${rows}</div>`;
}

/* ---------------- Setup-Optionen ---------------- */
function partySetupHTML(S_, seg) {
  const g = S_.pgame || (S_.pgame = 'killer');
  S_.popts = S_.popts || {};
  const o = S_.popts[g] = Object.assign(pgDefaults(g), S_.popts[g] || {});
  const k = `SETUP.popts.${g}`;
  const rule = (t, x) => `<div class="su-rule"><span class="su-l">${t}</span>${x}</div>`;
  let h = `<div class="su-rule"><p class="su-desc nomt">${esc(PARTY[g].desc)}</p></div>`;
  if (g === 'killer') h += rule('Leben', seg(o.lives, [[3, '3 Leben'], [5, '5 Leben']], k + '.lives'))
    + rule('Killer werden und treffen mit', seg(o.mode, [['double', 'Doppel'], ['segment', 'Ganzes Segment']], k + '.mode')
      + `<p class="su-desc">${o.mode === 'double' ? 'Ein Treffer im eigenen Doppel macht dich zum Killer. Jedes Doppel eines Gegners kostet ihn ein Leben.' : 'Drei Treffer auf die eigene Zahl (Double zählt 2, Triple 3) machen dich zum Killer. Jeder Treffer auf die Zahl eines Gegners kostet ihn entsprechend viele Leben.'}</p>`)
    + sgSwitch('target', 'c-red', 'Eigentreffer kostet Leben', 'Als Killer die eigene Zahl getroffen', o.selfHit, 'SETUP.popts.killer.selfHit=this.checked');
  if (g === 'shanghai') h += rule('Runden', seg(o.rounds, [7, 10, 20].map(v => [v, '1–' + v]), k + '.rounds'))
    + sgSwitch('star', 'c-gold', 'Shanghai = Sofortsieg', 'Single, Double und Triple derselben Zahl in einer Aufnahme', o.instant, 'SETUP.popts.shanghai.instant=this.checked');
  if (g === 'halveit') h += rule('Startpunkte', seg(o.start, [[0, '0'], [40, '40']], k + '.start'));
  if (g === 'rauswurf') h += rule('Ziel – genau treffen', seg(o.target, [[201, '201'], [301, '301'], [501, '501']], k + '.target'))
    + rule('Überworfen', seg(o.bust, [['visit', 'Zählt nicht'], ['zero', 'Zurück auf 0']], k + '.bust')
      + `<p class="su-desc">${o.bust === 'zero' ? 'Wer über das Ziel wirft, muss zurück auf 0 – wie rausgeworfen.' : 'Wer über das Ziel wirft, bekommt die ganze Aufnahme nicht gewertet.'} Rauswürfe aus derselben Aufnahme bleiben bestehen.</p>`)
    + sgSwitch('target', 'c-green', 'Double Out', 'Das Ziel nur mit einem Doppel oder Bull treffen', o.dout, 'SETUP.popts.rauswurf.dout=this.checked');
  if (g === 'halveit' || g === 'bermuda') {
    const G = { game: g };
    h += rule('Ziele', `<div class="pg-seq static">${(g === 'halveit' ? HALVE_SEQ : BERMUDA_SEQ).map(x => `<span>${esc(pgTargetLabel(G, x).replace(' · Bull', ''))}</span>`).join('')}</div>`);
  }
  return h;
}
