/* ============================================================
   DARTS – Nations Cup (Vorbild: Team-WM der Nationen)
   Je Nation die zwei bestplatzierten Spieler als Paar.
   Frühe Runden: Doppel. Ab dem Viertelfinale: Einzel + Doppel,
   im Finale First to 3 Punkte.
   ============================================================ */

function wcupTeams(withUser) {
  const ps = activePlayers().filter(p => withUser || !p.user);
  const by = {};
  ps.forEach(p => (by[p.country] = by[p.country] || []).push(p));
  const teams = [];
  for (const [c, arr] of Object.entries(by)) {
    if (arr.length < 2) continue;
    arr.sort((a, b) => oom(b) - oom(a) || b.avg - a.avg);
    teams.push({ c, p: [arr[0].id, arr[1].id] });
  }
  if (withUser && typeof wcupPartnerOverride === 'function') wcupPartnerOverride(teams);
  const str = t => oom(P(t.p[0])) + oom(P(t.p[1])) + (P(t.p[0]).avg + P(t.p[1]).avg) * 10;
  return teams.sort((a, b) => str(b) - str(a)).slice(0, 32);
}
function teamName(T, ti) { const c = T.teams[ti].c; return (COUNTRIES[c] || {}).name || c; }
function teamFlag(T, ti) { return flagOf(T.teams[ti].c); }

function createWcup(idx, withUser) {
  const ev = S.calendar[idx];
  const teams = wcupTeams(withUser);
  const n = teams.length; let size = 2; while (size < n) size *= 2;
  const k = Math.min(8, n);
  const uns = R.shuffle(teams.slice(k).map((_, i) => i + k)); let u = 0;
  const cur = seedOrder(size).map(sd => sd <= k ? sd - 1 : sd <= n ? uns[u++] : null);
  const T = { stage: 'wcup', evIdx: idx, type: 'wcup', name: ev.name, teams, size, rounds: Math.log2(size), round: 1, cur, res: [], elim: {},
    done: false, winner: null, userTeam: teams.findIndex(t => t.p.includes(0)), userOut: false, pending: null, pendingKind: null, nseeds: k, seeds: {} };
  T.userIn = T.userTeam >= 0;
  wcupPlayRound(T);
  return T;
}
// Format einer Begegnung je Runde
function wcupTieDef(T, r) {
  const left = Math.pow(2, T.rounds - r + 1);
  if (left > 8) return { need: 1, order: ['d'] };
  if (left === 2) return { need: 3, order: ['s11', 's22', 'd', 's12', 's21'] };
  return { need: 2, order: ['s11', 's22', 'd'] };
}
const RUBBER_LABEL = { d: 'Doppel', s11: 'Einzel 1', s22: 'Einzel 2', s12: 'Einzel 3', s21: 'Einzel 4' };
function rubberPlayers(T, tie, kind) {
  const A = T.teams[tie.a].p, B = T.teams[tie.b].p;
  return { d: [A, B], s11: [[A[0]], [B[0]]], s22: [[A[1]], [B[1]]], s12: [[A[0]], [B[1]]], s21: [[A[1]], [B[0]]] }[kind];
}
function wcupFmt(T) { return userRoundFmt(T, T.round); }
function simRubber(T, tie, kind) {
  const [a, b] = rubberPlayers(T, tie, kind);
  const fmt = roundFmt('wcup', T.rounds, T.round, false);
  if (kind !== 'd') {
    const x = simPair(a[0], b[0], fmt);
    return { kind, w: x.w === a[0] ? 'a' : 'b', sa: x.sa, sb: x.sb };
  }
  const sk = ids => makeSkill(ids.reduce((s, id) => s + P(id).avg, 0) / ids.length * (1 + R.normal(0, 0.03)));
  const M = simMatch(sk(a), sk(b), fmt);
  return { kind, w: M.winner === 0 ? 'a' : 'b', sa: M.legs[0], sb: M.legs[1] };
}
function tieAdd(T, tie, rb) {
  tie.rubbers.push(rb);
  rb.w === 'a' ? tie.pa++ : tie.pb++;
  const need = wcupTieDef(T, T.round).need;
  if (tie.pa >= need) tie.w = 'a';
  else if (tie.pb >= need) tie.w = 'b';
}
// Spielt eine Begegnung so weit, bis der Spieler selbst an der Reihe ist (oder sie entschieden ist)
function tieProgress(T, tie, userTie) {
  const def = wcupTieDef(T, T.round);
  while (!tie.w) {
    const kind = def.order[tie.rubbers.length];
    const [a, b] = rubberPlayers(T, tie, kind);
    if (userTie && (a.includes(0) || b.includes(0))) { T.pendingKind = kind; return; }
    tieAdd(T, tie, simRubber(T, tie, kind));
  }
  if (userTie) {
    T.pendingKind = null; T.pending = null;
    const lost = (tie.w === 'a' ? tie.b : tie.a) === T.userTeam;
    if (lost) T.userOut = true;
  }
  T.elim[tie.w === 'a' ? tie.b : tie.a] = T.round;
}
function wcupPlayRound(T) {
  const res = [];
  for (let k = 0; k < T.cur.length; k += 2) {
    const a = T.cur[k], b = T.cur[k + 1];
    if (a == null || b == null) { res.push({ a, b, bye: true, w: a == null ? (b == null ? null : 'b') : 'a', pa: 0, pb: 0, rubbers: [] }); continue; }
    res.push({ a, b, w: null, pa: 0, pb: 0, rubbers: [] });
  }
  T.res[T.round - 1] = res;
  res.forEach((tie, i) => {
    if (tie.bye) return;
    const userTie = T.userIn && !T.userOut && (tie.a === T.userTeam || tie.b === T.userTeam);
    if (userTie) T.pending = i;
    tieProgress(T, tie, userTie);
  });
  wcupMaybeAdvance(T);
}
function wcupMaybeAdvance(T) {
  const res = T.res[T.round - 1];
  if (T.pending != null || res.some(t => !t.bye && !t.w)) return;
  const winners = res.map(t => t.w === 'a' ? t.a : t.w === 'b' ? t.b : null);
  if (T.round >= T.rounds) { T.winner = winners[0]; T.done = true; return; }
  T.cur = winners; T.round++;
  wcupPlayRound(T);
}
// Ergebnis des eigenen Matches (Einzel oder Doppel) eintragen
function wcupUserResult(T, M) {
  const tie = T.res[T.round - 1][T.pending];
  const userA = tie.a === T.userTeam;
  const uWon = M.winner === 0;
  const legsU = M.fmt.sets ? M.sets[0] : M.legs[0], legsO = M.fmt.sets ? M.sets[1] : M.legs[1];
  if (T.pendingKind !== 'd' && M.stats) { // Einzel zählen für Bilanz & Spielerstatistik
    const opp = rubberPlayers(T, tie, T.pendingKind)[userA ? 1 : 0][0];
    const uA = +statAvg(M.stats[0]).toFixed(1), oA = +statAvg(M.stats[1]).toFixed(1);
    trackMatch(0, uA, uWon); trackMatch(opp, oA / diffFactor(), !uWon);
    trackStats(0, M.stats[0], uA); trackStats(opp, M.stats[1], oA / diffFactor());
  }
  tieAdd(T, tie, { kind: T.pendingKind, w: uWon === userA ? 'a' : 'b', sa: userA ? legsU : legsO, sb: userA ? legsO : legsU, user: true });
  tieProgress(T, tie, true);
  wcupMaybeAdvance(T);
}
function wcupRunAll(T) {
  let guard = 0;
  while (!T.done && guard++ < 50) {
    const res = T.res[T.round - 1];
    if (T.pending != null) {
      // Spieler nimmt nicht mehr teil → Begegnung simulieren
      const tie = res[T.pending];
      T.pending = null; T.pendingKind = null;
      while (!tie.w) tieAdd(T, tie, simRubber(T, tie, wcupTieDef(T, T.round).order[tie.rubbers.length]));
      T.elim[tie.w === 'a' ? tie.b : tie.a] = T.round;
    }
    wcupMaybeAdvance(T);
  }
}
function finishWcup(T, silent) {
  const ev = S.calendar[T.evIdx];
  const e = EV.wcup;
  const prizeFor = ti => ti === T.winner ? e.prize[0] : (T.elim[ti] != null ? (e.prize[T.rounds - T.elim[ti] + 1] || 0) : 0);
  T.teams.forEach((t, ti) => {
    const amt = Math.round(prizeFor(ti) / 2);
    t.p.forEach(id => {
      const p = P(id);
      p.earn = (p.earn || 0) + amt;
      if (p.user && amt) { book(`Preisgeld ${ev.name}`, amt); S.earnings += amt; }
      const r = ti === T.winner ? null : T.elim[ti];
      p.recent.unshift({ e: ev.name, r: roundShort(T.rounds, r, ti === T.winner), t: 'wcup' });
      if (p.recent.length > 8) p.recent.length = 8;
    });
  });
  const W = T.teams[T.winner];
  const names = W.p.map(id => P(id).user ? U().name : P(id).name);
  W.p.forEach(id => { const p = P(id); p.titles++; p.titleList.unshift({ s: S.season, y: seasonYear(), n: ev.name, major: false }); });
  S.honours = S.honours || {};
  (S.honours.wcup = S.honours.wcup || []).unshift({ y: seasonYear(), w: null, wn: `${teamName(T, T.winner)} (${names.join(' & ')})`, ru: null, sc: '' });
  ev.done = true; ev.winner = W.p[0]; ev.winTeam = W.c;
  if (!silent) {
    if (T.userIn) {
      const res = T.winner === T.userTeam ? 'Sieger' : (T.elim[T.userTeam] === T.rounds ? 'Finalist' : roundName(T.rounds, T.elim[T.userTeam]));
      S.history.unshift({ season: S.season, year: seasonYear(), kw: ev.kw, name: T.name, type: 'wcup', res, prize: Math.round(prizeFor(T.userTeam) / 2) });
      if (T.winner === T.userTeam) {
        S.titles.unshift({ season: S.season, year: seasonYear(), name: T.name, type: 'wcup', major: false });
        addNews(`TITEL! ${teamName(T, T.winner)} gewinnt ${T.name} – mit dir und ${names.find(n => n !== U().name)}.`, 'big');
      } else addNews(`${T.name}: ${teamName(T, T.userTeam)} scheidet aus (${res}). Sieger: ${teamName(T, T.winner)}.`, 'info');
    } else addNews(`${teamName(T, T.winner)} (${names.join(' & ')}) gewinnt ${T.name}.`, 'big');
    if (typeof proWeek === 'function') proWeek(T, ev, !!T.userIn);
  }
  S.evIdx = S.calendar.indexOf(ev) + 1;
  if (S.activeTour && S.activeTour.evIdx === T.evIdx) S.activeTour = null;
  if (!silent) checkAchievements();
}

/* ---------------- Oberfläche ---------------- */
function startWcupMatch() {
  if (S.activeMatch) return resumeMatch('career');
  const T = S.activeTour;
  const tie = T.res[T.round - 1][T.pending];
  const kind = T.pendingKind;
  const userA = tie.a === T.userTeam;
  const [ra, rb] = rubberPlayers(T, tie, kind);
  const mine = userA ? ra : rb, theirs = userA ? rb : ra;
  const botOf = id => { const o = P(id); return { id, name: o.name, nick: o.nick, country: o.country, avg: +(o.avg * diffFactor() * (typeof proEdge === 'function' ? proEdge() : 1) * (1 + R.normal(0, typeof konSd === 'function' ? konSd(o) : 0.035))).toFixed(1), dbl: o.dbl, bot: true, clutch: clutchOf(o) }; };
  const me = { id: 0, name: U().name, nick: U().nick, country: U().country, walkon: S.user.walkon, walkonKey: 'walkon_c' + SLOT, walkonStart: S.user.walkonStart || 0 };
  const myTeam = userA ? tie.a : tie.b, oppTeam = userA ? tie.b : tie.a;
  let players;
  if (kind === 'd') {
    const partner = botOf(mine.find(id => id !== 0));
    if (typeof wcupChemistry === 'function') partner.avg = +(partner.avg * wcupChemistry(partner.id)).toFixed(1);
    players = [
      { name: teamName(T, myTeam), country: T.teams[myTeam].c, team: [me, partner], walkonKey: me.walkonKey, walkonStart: me.walkonStart },
      { name: teamName(T, oppTeam), country: T.teams[oppTeam].c, team: theirs.map(botOf), bot: true },
    ];
  } else players = [me, botOf(theirs[0])];
  const fmt = wcupFmt(T);
  beginMatch(players, fmt, { kind: 'wcup', oppId: kind === 'd' ? null : theirs[0], title: T.name, start: (T.ucfg && T.ucfg.start) || 501,
    venue: S.calendar[T.evIdx].city, sub: `${roundName(T.rounds, T.round)} · ${RUBBER_LABEL[kind]} · ${fmtText(fmt)}`, type: 'wcup', pressure: pressureBase(T) });
}
function tieLine(T, tie, big) {
  const side = ti => ti == null ? '<span class="mut">Freilos</span>' : `<span class="fl">${teamFlag(T, ti)}</span> ${esc(teamName(T, ti))}`;
  const me = tie.a === T.userTeam || tie.b === T.userTeam;
  return `<div class="match-row ${me ? 'me' : ''}"><div class="a ${tie.w === 'a' ? 'w' : tie.w ? 'l' : ''}">${side(tie.a)}</div>
    <div class="sc">${tie.bye ? '–' : tie.pa + '–' + tie.pb}</div><div class="${tie.w === 'b' ? 'w' : tie.w ? 'l' : ''}">${side(tie.b)}</div></div>`;
}
function renderWcup(T) {
  let top = '';
  if (T.pending != null && T.pendingKind) {
    const tie = T.res[T.round - 1][T.pending];
    const def = wcupTieDef(T, T.round);
    const rows = def.order.map((kind, i) => {
      const rb = tie.rubbers[i];
      const [a, b] = rubberPlayers(T, tie, kind);
      const nm = ids => ids.map(id => esc(P(id).user ? 'Du' : P(id).name.split(' ').slice(-1)[0])).join(' & ');
      const st = rb ? `<b class="${(rb.w === 'a') === (tie.a === T.userTeam) ? 'green' : 'redt'}">${rb.sa}–${rb.sb}</b>` : i === tie.rubbers.length ? '<span class="tag t-next">Jetzt</span>' : '<span class="mut small">offen</span>';
      return `<div class="li"><div class="nmc"><b>${RUBBER_LABEL[kind]}</b><small>${nm(a)} – ${nm(b)}</small></div><div class="val">${st}</div></div>`;
    }).join('');
    top = `<div class="hero t-${tierCls('wcup')}"><div class="hero-top"><span class="tag">${roundName(T.rounds, T.round)}</span><span>First to ${def.need} Punkt${def.need > 1 ? 'e' : ''}</span></div>
      <div class="tie-head"><div><span class="fl big">${teamFlag(T, tie.a)}</span><b>${esc(teamName(T, tie.a))}</b></div><div class="tie-score">${tie.pa}–${tie.pb}</div><div><span class="fl big">${teamFlag(T, tie.b)}</span><b>${esc(teamName(T, tie.b))}</b></div></div>
      <div class="list">${rows}</div>
      <button class="btn primary block lg" style="margin-top:12px" onclick="startWcupMatch()">Zum Match: ${RUBBER_LABEL[T.pendingKind]}</button>${typeof simButtonsHTML === 'function' ? simButtonsHTML(true) : ''}</div>`;
  } else if (T.userOut || !T.userIn) {
    top = `<div class="card"><b>${T.userIn ? `${esc(teamName(T, T.userTeam))} ist ausgeschieden.` : 'Du bist nicht im Team deiner Nation.'}</b>
      <p class="hint">${T.userIn ? '' : 'Für jede Nation spielen die zwei Bestplatzierten der Weltrangliste.'}</p>
      <button class="btn primary block" onclick="finishRest()">Turnier zu Ende simulieren</button></div>`;
  }
  const rv = tourViewRound != null && tourViewRound <= T.round ? tourViewRound : T.round;
  const chips = T.res.map((_, i) => `<button class="chip ${rv === i + 1 ? 'on' : ''}" onclick="tourViewRound=${i + 1};renderTour()">${roundName(T.rounds, i + 1)}</button>`).join('');
  const list = (T.res[rv - 1] || []).filter(t => !(t.bye && t.a == null && t.b == null)).map(t => tieLine(T, t)).join('');
  show(tourHead(T) + `<main class="content">${top}<div class="sec">Begegnungen</div><div class="chips">${chips}</div><div class="list">${list}</div>
    <p class="hint">Bis zum Achtelfinale entscheidet ein Doppel (Partner werfen abwechselnd). Ab dem Viertelfinale: zwei Einzel, bei 1:1 entscheidet das Doppel. Im Finale gewinnt, wer zuerst 3 Punkte hat.</p></main>`);
}
function renderWcupDraw(T) {
  const tie = T.pending != null ? T.res[T.round - 1][T.pending] : null;
  const opp = tie ? (tie.a === T.userTeam ? tie.b : tie.a) : null;
  const seeds = T.teams.slice(0, T.nseeds).map((t, i) => `<span class="${i === T.userTeam ? 'me' : ''}"><i>${i + 1}</i><span class="fl">${flagOf(t.c)}</span> ${esc(teamName(T, i))}</span>`).join('');
  return `${T.userIn ? `<div class="reel-wrap"><span class="kicker">Dein Team: ${esc(teamName(T, T.userTeam))} · Partner: ${esc(P(T.teams[T.userTeam].p.find(id => id !== 0)).name)}</span>
      <div class="reel"><div class="reel-final"><div><b>${opp != null ? `<span class="fl">${teamFlag(T, opp)}</span> ${esc(teamName(T, opp))}` : 'Freilos'}</b><span>${opp != null ? T.teams[opp].p.map(id => esc(P(id).name)).join(' & ') : 'Ihr steigt in der nächsten Runde ein.'}</span></div></div></div></div>` : ''}
    <div class="sec">Gesetzte Nationen</div><div class="seedlist">${seeds}</div>`;
}
