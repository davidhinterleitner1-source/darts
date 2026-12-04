/* ============================================================
   DARTS APP – X01-Match-Bildschirm (2–4 Spieler, Menschen & Bots,
   Karriere-Matches, Caller, Eingabe)
   ============================================================ */

let AM = null;      // aktives Match {M, ctx, undo[]}
let inp = '';       // aktuelle Eingabe
let busy = false;   // ein Bot wirft gerade

const isCareerCtx = ctx => ctx && (ctx.kind === 'tour' || ctx.kind === 'qual');

/* ---------------- Sound & Caller ---------------- */
let voice = null, actx = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  voice = vs.find(v => /en-GB/i.test(v.lang) && /male|daniel|george|ryan|arthur/i.test(v.name))
    || vs.find(v => /en-GB/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = pickVoice;
function speak(t) {
  if (!setting('caller') || !('speechSynthesis' in window)) return;
  if (!voice) pickVoice();
  const u = new SpeechSynthesisUtterance(t);
  if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-GB';
  u.rate = 1.0; u.pitch = 0.85;
  speechSynthesis.speak(u);
}
function sfx(kind) {
  if (!setting('sounds')) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    const t = actx.currentTime;
    if (kind === 'dart') { o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.08); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); }
    else if (kind === 'win') { o.type = 'square'; o.frequency.setValueAtTime(523, t); o.frequency.setValueAtTime(659, t + 0.12); o.frequency.setValueAtTime(784, t + 0.24); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); }
    else { o.type = 'sine'; o.frequency.setValueAtTime(600, t); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07); }
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.6);
  } catch (e) { }
}
function banner(html, cls = '', ms = 1300) {
  const b = $('#banner');
  b.innerHTML = `<div class="b ${cls}">${html}</div>`;
  b.classList.remove('hidden');
  clearTimeout(banner._t);
  banner._t = setTimeout(() => b.classList.add('hidden'), ms);
}
function speedMs() { return { fast: 220, normal: 550, slow: 900 }[setting('speed')] || 550; }
function firstName(n) { return String(n).split(' ')[0]; }

/* ---------------- Match starten ---------------- */
function activeMatchAny() { return (APP && APP.activeMatch) || (S && S.activeMatch) || null; }
function anyGameRunning() { return activeMatchAny() || (APP && APP.activeCricket); }
function startTourMatch() {
  if (S.activeMatch) return resumeMatch('career');
  const T = S.activeTour;
  let oppId, fmt, sub;
  if (T.stage === 'qual') { oppId = T.qualOpp; fmt = (T.ucfg && T.ucfg.fmt.q) || qualFmt(); sub = 'Qualifikation'; }
  else if (T.stage === 'groups') { oppId = userOpponent(T); fmt = groupFmt(true); sub = `Gruppe ${'ABCD'[T.gm[T.pending].g]} · Spieltag ${T.md}`; }
  else { oppId = userOpponent(T); fmt = userRoundFmt(T, T.round); sub = roundName(T.rounds, T.round); }
  const o = P(oppId);
  const eff = o.avg * diffFactor() * (1 + R.normal(0, 0.035));
  const opp = { id: oppId, name: o.name, nick: o.nick, country: o.country, avg: +eff.toFixed(1), dbl: o.dbl, bot: true };
  const me = { id: 0, name: U().name, nick: U().nick, country: U().country, walkon: S.user.walkon, walkonKey: 'walkon_c' + SLOT, walkonStart: S.user.walkonStart || 0 };
  beginMatch([me, opp], fmt, { kind: T.stage === 'qual' ? 'qual' : 'tour', oppId, title: T.name, start: (T.ucfg && T.ucfg.start) || 501, venue: S.calendar[T.evIdx].city, sub: sub + ' · ' + fmtText(fmt), type: T.type });
}
function beginMatch(players, fmt, ctx) {
  if (APP.activeCricket) { toast('Es läuft noch ein Cricket-Spiel'); return resumeCricket(); }
  if (activeMatchAny()) { toast('Es läuft bereits ein Match'); return resumeMatch(APP.activeMatch ? 'app' : 'career'); }
  showWalkon(players, ctx, starter => {
    const M = newMatch(players, fmt, starter, ctx.start || 501);
    AM = { M, ctx, undo: [] };
    persist();
    speak('Game on!');
    enterMatch();
  });
}
function showWalkon(players, ctx, cb) {
  const big = ctx.type && EV[ctx.type] && EV[ctx.type].major;
  const card = (p, cls) => `<div class="wo-player ${cls}">${avatar(p, 92, 'ring' + (p.bot ? ' red' : ''))}
      <div><div class="big">${esc(p.name)}</div>${p.nick ? `<div class="nick">„${esc(p.nick)}“</div>` : ''}
      ${p.walkon ? `<div class="song">Walk-on: ${esc(p.walkon)}</div>` : `<div class="small mut">${p.country ? `<span class="fl">${flagOf(p.country)}</span> ` : ''}${p.bot ? 'Ø ' + f1(p.avg) : ''}</div>`}</div></div>`;
  let stage;
  if (players.length === 2) {
    // Gegner zuerst ankündigen, du kommst als Zweiter
    const order = players[0].bot ? [0, 1] : [1, 0];
    stage = card(players[order[0]], 'opp') + '<div class="vs">VS</div>' + card(players[order[1]], 'me');
  } else {
    stage = `<div class="wo-list">${players.map(p => `<div class="wo-row">${avatar(p, 48, 'ring' + (p.bot ? ' red' : ''))}<b>${esc(p.name)}</b><span class="mut small">${p.bot ? 'Ø ' + f1(p.avg) : ''}</span></div>`).join('')}</div>`;
  }
  const btns = players.map((p, i) => `<button class="btn ${i === 0 ? 'primary' : ''}" data-s="${i}">${isCareerCtx(ctx) ? (i === 0 ? 'Ich beginne' : 'Gegner beginnt') : esc(firstName(p.name)) + ' beginnt'}</button>`).join('');
  const back = isCareerCtx(ctx) ? 'renderTour()' : 'go(\'play\')';
  show(`<div class="walkon ${big ? 'major' : ''}">
    <div class="lights"></div>
    <div class="intro">${esc(ctx.title)}${ctx.venue ? ' · ' + esc(ctx.venue) : ''}</div>
    <div class="intro sub">${esc(ctx.sub)}</div>
    ${stage}
    <div class="actions">
      <div class="small mut">${players.length === 2 ? 'Ausbullen – wer beginnt das erste Leg?' : 'Wer beginnt?'}</div>
      <div class="${players.length === 2 ? 'row' : 'col'}">${btns}</div>
      <button class="btn" data-s="r">Zufall</button>
      <button class="btn ghost" onclick="stopWalkon(true);${back}">Zurück</button>
    </div></div>`);
  const songP = players.find(p => !p.bot && p.walkonKey && AUDIO_URLS[p.walkonKey]);
  const playing = songP ? playWalkon(songP.walkonKey, songP.walkonStart) : false;
  if (big && !playing) setTimeout(() => sfx('win'), 100);
  if (players.length === 2 && !playing) speak(`Ladies and gentlemen! ${players.map(p => (p.nick ? p.nick + '! ' : '') + p.name).join('. Versus. ')}!`);
  document.querySelectorAll('.walkon [data-s]').forEach(b => b.onclick = () => {
    let s = b.dataset.s;
    if (s === 'r') { s = R.int(0, players.length - 1); toast(`${esc(players[s].name)} beginnt`); }
    stopWalkon();
    cb(+s);
  });
}
function resumeMatch(src = 'career') {
  AM = src === 'app' ? APP.activeMatch : S.activeMatch;
  if (!AM) return go('play');
  enterMatch();
}
function enterMatch() {
  busy = false; inp = '';
  document.removeEventListener('keydown', onKey);
  document.addEventListener('keydown', onKey);
  renderMatch();
  maybeAI(500);
}
function persist() {
  if (!AM) return;
  if (isCareerCtx(AM.ctx)) { S.activeMatch = AM; save(); }
  else { APP.activeMatch = AM; saveApp(); }
}
function clearActive(ctx) {
  if (isCareerCtx(ctx)) { S.activeMatch = null; save(); }
  else { APP.activeMatch = null; saveApp(); }
}

/* ---------------- Rendering ---------------- */
function isHumanTurn() { const M = AM && AM.M; return M && !M.done && !busy && !M.p[M.turn].bot; }
function renderMatch() {
  if (!AM) return;
  const { M, ctx } = AM;
  const n = M.p.length;
  const pl = i => {
    const p = M.p[i], st = M.stats[i], on = M.turn === i && !M.done;
    const rem = M.rem[i];
    const co = rem <= 170 ? checkoutText(rem) : '';
    const last = [...M.log].reverse().find(x => x.i === i);
    return `<div class="pl ${on ? 'on' : ''} ${p.bot ? 'opp' : ''}">
      <div class="last">${last ? (last.bust ? 'BUST' : last.score) : ''}</div>
      <div class="pn">${avatar(p, 26)}<span class="nmx">${esc(p.name)}</span>${M.legStarter === i ? '<span class="st" title="Hat das Leg begonnen"></span>' : ''}</div>
      <div class="ls">${M.fmt.sets ? `<span>Sets<b>${M.sets[i]}</b></span>` : ''}<span>Legs<b>${M.legs[i]}</b></span></div>
      <div class="rem">${rem}</div>
      <div class="co">${co}</div>
      <div class="ps"><span>Ø <b>${f1(statAvg(st))}</b></span><span>Darts <b>${M.legDarts[i]}</b></span></div>
    </div>`;
  };
  const vlog = M.log.slice().reverse().slice(0, 16).map(x =>
    `<span class="${M.p[x.i].bot ? 'op' : 'me'} ${x.score >= 100 ? 'hi' : ''}">${esc(firstName(M.p[x.i].name))} ${x.bust ? 'Bust' : x.score}${x.fin ? ' ✓' : ''}</span>`).join('');
  const legInfo = M.fmt.sets ? `Set ${M.sets.reduce((a, b) => a + b, 0) + 1} · Leg ${M.legs.reduce((a, b) => a + b, 0) + 1}` : `Leg ${M.legNo}`;
  let input;
  if (isHumanTurn()) {
    const cur = M.p[M.turn];
    const quick = [26, 41, 45, 55, 60, 81, 85, 95, 100, 121, 140, 180]
      .map(v => `<button class="${v >= 100 ? 't' : ''}" onclick="submitUser(${v})">${v}</button>`).join('');
    const canCo = canFinish(M.rem[M.turn]);
    const multiHuman = M.p.filter(p => !p.bot).length > 1;
    input = `<div class="input">
      <div class="disp">${multiHuman ? `<div class="who-turn">${avatar(cur, 34)}<b>${esc(firstName(cur.name))}</b></div>` : ''}<div class="v ${inp ? '' : 'ph'}" id="disp">${inp || 'Score'}</div></div>
      <div class="quick">${quick}</div>
      <div class="keys">
        <button onclick="press(1)">1</button><button onclick="press(2)">2</button><button onclick="press(3)">3</button><button class="fn" onclick="delKey()">Löschen</button>
        <button onclick="press(4)">4</button><button onclick="press(5)">5</button><button onclick="press(6)">6</button><button class="ok" onclick="okKey()">OK</button>
        <button onclick="press(7)">7</button><button onclick="press(8)">8</button><button onclick="press(9)">9</button>
        <button class="fn" onclick="undo()" ${AM.undo.length ? '' : 'disabled'}>${ic('undo', 18)}</button><button onclick="press(0)">0</button>
        <button class="fn redk" onclick="submitUser(0)">No Score</button><button class="fn co" ${canCo ? '' : 'disabled'} onclick="submitUser(AM.M.rem[AM.M.turn])">Check</button>
      </div></div>`;
  } else {
    const cur = M.p[M.turn];
    input = `<div class="input"><div class="ai-throw" id="aiz"><div class="sum">${M.done ? 'Match beendet' : esc(cur.name) + ' ist am Oche …'}</div>
      <div class="darts"><span class="e"></span><span class="e"></span><span class="e"></span></div><div class="sum" id="aisum">&nbsp;</div></div></div>`;
  }
  show(`<div class="match">
    <div class="mhead"><button onclick="pauseMenu()">${ic('menu')}</button><div class="t"><b>${esc(ctx.title)}</b><span>${esc(ctx.sub)} · ${legInfo}</span></div></div>
    <div class="sb n${n}">${M.p.map((_, i) => pl(i)).join('')}</div>
    <div class="vlog">${vlog}</div>
    ${input}
  </div>`);
}
function updDisp() { const d = $('#disp'); if (!d) return; d.textContent = inp || 'Score'; d.classList.toggle('ph', !inp); }

/* ---------------- Eingabe ---------------- */
function press(d) {
  if (!isHumanTurn()) return;
  const n = String(+(inp + d));
  if (+n > 180) { sfx('tick'); return; }
  inp = n; sfx('tick'); updDisp();
}
function delKey() { inp = inp.slice(0, -1); updDisp(); }
function okKey() { if (inp === '') return toast('Bitte Score eingeben'); submitUser(+inp); }
function onKey(e) {
  if (!AM || busy || !$('#modal').classList.contains('hidden')) return;
  if (/^[0-9]$/.test(e.key)) press(+e.key);
  else if (e.key === 'Backspace') delKey();
  else if (e.key === 'Enter') okKey();
}
// Generischer Auswahl-Dialog (auch vom Training benutzt)
function ask(title, sub, opts, cb, cancel = true) {
  modal(`<h2 class="center">${title}</h2>${sub ? `<p class="center mut small">${sub}</p>` : ''}
    <div class="opt-grid">${opts.map((o, i) => `<button class="btn ${o.cls || ''}" data-i="${i}">${o.l}</button>`).join('')}</div>
    ${cancel ? '<button class="btn ghost block" style="margin-top:14px" data-i="-1">Abbrechen</button>' : ''}`);
  $('#modal').dataset.lock = '1';
  $('#modal').querySelectorAll('button[data-i]').forEach(b => b.onclick = () => {
    const i = +b.dataset.i;
    delete $('#modal').dataset.lock; closeModal();
    if (i < 0) { inp = ''; updDisp(); return; }
    cb(opts[i].v);
  });
}
function submitUser(v) {
  if (!isHumanTurn()) return;
  const M = AM.M, i = M.turn;
  if (v > 180 || IMPOSSIBLE_VISITS.has(v)) { toast(`${v} ist mit 3 Darts nicht möglich`); inp = ''; updDisp(); return; }
  const rem = M.rem[i];
  const md = minDarts(rem);
  const track = setting('dblTrack');
  if (v === rem && md <= 3) {
    const afterDarts = du => {
      const maxD = du - md + 1;
      if (!track || maxD <= 1) return commit({ score: v, finished: true, dartsUsed: du, dblAtt: 1 });
      ask('Darts auf Doppel?', 'Wie viele Darts gingen in dieser Aufnahme aufs Doppel (inkl. Treffer)?',
        Array.from({ length: maxD }, (_, k) => ({ l: k + 1, v: k + 1 })), d => commit({ score: v, finished: true, dartsUsed: du, dblAtt: d }));
    };
    const dOpts = [1, 2, 3].filter(d => d >= md);
    if (dOpts.length === 1) afterDarts(3);
    else ask('Checkout', `${v} ausgecheckt – mit wie vielen Darts?`, dOpts.map(d => ({ l: d, v: d, cls: 'primary' })), afterDarts);
    return;
  }
  const bust = v > rem || rem - v === 1 || v === rem;
  const finish = s => commit({ score: bust ? 0 : v, bust, dblAtt: s });
  if (bust) toast('Überworfen! (Bust)');
  if (track && md <= 2) {
    const maxD = 3 - md + 1;
    ask('Darts auf Doppel?', `Rest war ${rem}. Wie viele Darts gingen aufs Doppel?`,
      Array.from({ length: maxD + 1 }, (_, k) => ({ l: k, v: k })), finish);
  } else finish(0);
}
function commit(v) {
  const i = AM.M.turn;
  AM.undo.push(JSON.stringify(AM.M));
  if (AM.undo.length > 30) AM.undo.shift();
  inp = '';
  const ev = applyVisit(AM.M, i, v);
  sfx('dart');
  callScore(ev, i);
  afterVisit(ev, i);
}
function undo() {
  if (busy || !AM || !AM.undo.length) return;
  AM.M = JSON.parse(AM.undo.pop());
  inp = '';
  persist();
  renderMatch();
  toast('Letzte Aufnahme zurückgenommen');
}
function callScore(ev, i) {
  const M = AM.M;
  if (ev.match) speak('Game shot, and the match!');
  else if (ev.set) speak('Game shot, and the set!');
  else if (ev.leg) speak('Game shot, and the leg!');
  else if (ev.bust || ev.score === 0) speak('No score');
  else if (ev.score === 180) speak('One hundred and eighty!');
  else speak(String(ev.score));
  const nx = M.turn;
  if (!ev.leg && !M.done && nx !== i && !M.p[nx].bot && canFinish(M.rem[nx])) speak(`${firstName(M.p[nx].name)}, you require ${M.rem[nx]}`);
}
function afterVisit(ev, i) {
  const M = AM.M;
  persist();
  renderMatch();
  if (ev.score === 180) banner('180', 'max', 1200);
  if (ev.nine) banner('NEUN-DARTER', 'max', 2500);
  const p = M.p[i], cls = p.bot ? 'opp' : '';
  const who = isCareerCtx(AM.ctx) && i === 0 ? 'Du' : esc(firstName(p.name));
  if (ev.match) {
    const txt = isCareerCtx(AM.ctx) ? (i === 0 ? 'SIEG' : 'NIEDERLAGE') : `${who} gewinnt`;
    banner(`${txt}<small>${scoreText(M)}</small>`, cls, 1800);
    if (!p.bot) sfx('win');
    setTimeout(matchEnd, 1900);
    return;
  }
  if (ev.set) banner(`SET – ${who}<small>Sets ${M.sets.join(':')}</small>`, cls, 1500);
  else if (ev.leg) banner(`LEG – ${who}<small>${ev.legDarts} Darts · ${ev.score} Checkout</small>`, cls, 1500);
  maybeAI(ev.leg ? 1700 : 150);
}

/* ---------------- Bots ---------------- */
function maybeAI(delay = 0) {
  const M = AM && AM.M;
  if (!M || M.done || !M.p[M.turn].bot || busy) return;
  busy = true;
  setTimeout(() => { renderMatch(); setTimeout(aiTurn, 250); }, delay);
}
function aiTurn() {
  if (!AM) return;
  const M = AM.M;
  const i = M.turn, p = M.p[i];
  const v = aiVisit(makeSkill(p.avg, p.dbl || 0), M.rem[i]);
  const step = speedMs();
  let k = 0, sum = 0;
  const next = () => {
    if (!AM || AM.M !== M) return;
    const spans = document.querySelectorAll('#aiz .darts span');
    if (k < v.darts.length) {
      const lab = v.darts[k];
      if (spans[k]) { spans[k].textContent = lab; spans[k].classList.remove('e'); }
      sum += labelVal(lab);
      const s = $('#aisum'); if (s) s.textContent = `= ${sum}`;
      sfx('dart');
      k++;
      setTimeout(next, step);
    } else {
      if (v.bust) { const s = $('#aisum'); if (s) s.textContent = 'BUST'; }
      setTimeout(() => {
        if (!AM || AM.M !== M) return;
        const ev = applyVisit(M, i, v);
        busy = false;
        callScore(ev, i);
        afterVisit(ev, i);
      }, Math.max(350, step * 0.8));
    }
  };
  setTimeout(next, step * 0.6);
}
function labelVal(l) {
  if (l === 'Bull') return 50;
  if (l === '25') return 25;
  if (l[0] === 'T') return 3 * +l.slice(1);
  if (l[0] === 'D') return 2 * +l.slice(1);
  return +l;
}

/* ---------------- Pause / Aufgeben ---------------- */
function pauseMenu() {
  if (!AM) return;
  const career = isCareerCtx(AM.ctx);
  modal(`<h2 class="center">Match-Menü</h2>
    <p class="center small mut">${esc(AM.ctx.title)} · ${fmtText(AM.M.fmt)} · Stand ${scoreText(AM.M)}</p>
    <button class="btn primary block" onclick="closeModal()">Weiterspielen</button>
    <button class="btn block" onclick="closeModal();pauseMatch()">Pausieren</button>
    <button class="btn danger block" onclick="closeModal();${career ? 'forfeit()' : 'abortLocal()'}">${career ? 'Aufgeben' : 'Match abbrechen (nicht werten)'}</button>`);
}
function pauseMatch() {
  document.removeEventListener('keydown', onKey);
  busy = false;
  const career = isCareerCtx(AM.ctx);
  persist();
  AM = null;
  go(career ? 'career' : 'play');
}
function forfeit() {
  if (!confirm('Match wirklich aufgeben? Es zählt als Niederlage.')) return;
  AM.M.done = true; AM.M.winner = 1;
  persist();
  matchEnd();
}
function abortLocal() {
  if (!confirm('Match abbrechen? Es wird nicht gewertet.')) return;
  document.removeEventListener('keydown', onKey);
  const ctx = AM.ctx; AM = null; busy = false;
  clearActive(ctx);
  go('play');
}

/* ---------------- Matchende ---------------- */
function matchEnd() {
  if (!AM) return;
  const M = AM.M, n = M.p.length;
  const career = isCareerCtx(AM.ctx);
  const W = M.p[M.winner];
  const co = s => s.coAtt ? `${statCo(s).toFixed(1)}%<small>${s.coHit}/${s.coAtt}</small>` : '–';
  const rows = [
    ['3-Dart-Ø', s => f1(statAvg(s)), s => statAvg(s)],
    ['First 9 Ø', s => f1(statF9(s)), s => statF9(s)],
    ['Checkout', co, s => statCo(s)],
    ['180er', s => s.s180, s => s.s180],
    ['140+', s => s.s140, s => s.s140],
    ['100+', s => s.s100, s => s.s100],
    ['Höchster Score', s => s.hiScore, s => s.hiScore],
    ['Höchstes Finish', s => s.hiCo || '–', s => s.hiCo],
    ['Bestes Leg', s => s.bestLeg ? s.bestLeg + ' D' : '–', s => s.bestLeg ? -s.bestLeg : -999],
  ];
  const table = `<table class="sum-table n${n}"><tr><td></td>${M.p.map((p, i) => `<th>${avatar(p, 30)}<div>${esc(firstName(p.name))}</div>${M.winner === i ? '<span class="wtag">Sieger</span>' : ''}</th>`).join('')}</tr>
    ${rows.map(([lab, f, val]) => {
      const vals = M.stats.map(val), mx = Math.max(...vals);
      return `<tr><td class="lab">${lab}</td>${M.stats.map((s, i) => `<td class="${vals[i] === mx && vals.filter(v => v === mx).length === 1 ? 'better' : ''}">${f(s)}</td>`).join('')}</tr>`;
    }).join('')}</table>`;
  const won = career ? M.winner === 0 : !W.bot;
  modal(`<div class="center"><span class="kicker">${esc(AM.ctx.title)}</span>
    <h2>${career ? (M.winner === 0 ? 'Gewonnen' : 'Verloren') : esc(W.name) + ' gewinnt'}</h2>
    <div class="bigscore ${won ? 'won' : ''}">${scoreText(M)}</div>
    <div class="small mut">${M.p.map(p => esc(p.name)).join(' vs ')}</div></div>
    ${table}
    <button class="btn primary block" style="margin-top:16px" onclick="closeModal();finishMatch()">Weiter</button>`);
  $('#modal').dataset.lock = '1';
  if (!W.bot) speak(`${W.name} wins, ${scoreText(M).replace(/–/g, ' to ')}!`);
}
function finishMatch() {
  delete $('#modal').dataset.lock;
  document.removeEventListener('keydown', onKey);
  const A = AM; AM = null; busy = false;
  clearActive(A.ctx);
  if (!isCareerCtx(A.ctx)) { recordLocalMatch(A.M); return go('play'); }
  recordUserMatch(A.M, A.ctx.kind, A.ctx.oppId);
  if (A.ctx.kind === 'qual') { qualifierDone(A.M.winner === 0); tourViewRound = null; return renderTour(); }
  const T = S.activeTour;
  if (T.stage === 'groups') { groupSetUserResult(T, A.M); save(); tourViewRound = null; renderTour(); return flushAchievements(); }
  setUserResult(T, A.M);
  if (A.M.winner === 0) {
    advanceTour(T);
    if (T.done) {
      finishTour(T, false);
      lastTourResult = T;
      save();
      return renderTourResult();
    }
  }
  save();
  tourViewRound = null;
  renderTour();
  flushAchievements();
}
