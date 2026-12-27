/* ============================================================
   DARTS – X01-Match-Bildschirm
   2–4 Spieler oder Paare, Menschen & Bots, Karriere-Matches,
   Aufnahme- oder Einzeldart-Eingabe, Spracheingabe, Großanzeige,
   Double-In, Caller
   ============================================================ */

let AM = null;      // aktives Match {M, ctx, undo[], dIn[]}
let inp = '';       // Eingabe (Aufnahme-Modus)
let busy = false;   // ein Bot wirft gerade
let dMult = 1;      // Multiplikator (Einzeldart-Modus)

const isCareerCtx = ctx => ctx && (ctx.kind === 'tour' || ctx.kind === 'qual' || ctx.kind === 'wcup');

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
  if (!setting('caller')) return;
  // Nur ein Caller: Harry (fertige Aufnahmen). Ansagen ohne Aufnahme (z. B. mit Namen) bleiben stumm.
  if (typeof studioCall === 'function') studioCall(t);
}
// Gerätestimme (Text-zu-Sprache des Browsers)
function speakDevice(t) {
  if (!('speechSynthesis' in window)) return;
  if (typeof callerText === 'function') t = callerText(t);
  const cv = typeof chooseVoice === 'function' ? chooseVoice() : null;
  if (!cv && !voice) pickVoice();
  const vv = cv || voice;
  const u = new SpeechSynthesisUtterance(t);
  if (vv) { u.voice = vv; u.lang = vv.lang; } else u.lang = callerLangCode() === 'de' ? 'de-DE' : 'en-GB';
  u.rate = setting('voiceRate') || 1.0; u.pitch = setting('voicePitch') ?? 0.85;
  // Während der Caller spricht, hört die Spracheingabe nicht zu
  u.onstart = () => { VOICE.mute = true; };
  u.onend = () => setTimeout(() => { VOICE.mute = false; }, 350);
  speechSynthesis.speak(u);
}
function sfx(kind) {
  if (!setting('sounds')) return;
  if (typeof sfxPack === 'function' && sfxPack(kind)) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    const t = actx.currentTime;
    if (kind === 'dart') { o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.08); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); }
    else if (kind === 'ko') { o.type = 'sawtooth'; o.frequency.setValueAtTime(440, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.45); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); }
    else if (kind === 'win') { o.type = 'square'; o.frequency.setValueAtTime(523, t); o.frequency.setValueAtTime(659, t + 0.12); o.frequency.setValueAtTime(784, t + 0.24); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); }
    else { o.type = 'sine'; o.frequency.setValueAtTime(600, t); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07); }
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.6);
  } catch (e) { }
}
function banner(html, cls = '', ms = 1300) {
  const b = $('#banner');
  clearTimeout(banner._t); clearTimeout(banner._o);
  if (typeof momentHTML === 'function') {   // Szene wie im Fernsehen (moments.js)
    const r = momentHTML(html, cls);
    b.className = 'bn ' + r.kind; b.innerHTML = r.html; ms = Math.max(ms, r.ms || 0);
    if (r.shake) momentShake();
  } else { b.className = ''; b.innerHTML = `<div class="b ${cls}">${html}</div>`; }
  banner._t = setTimeout(() => { b.classList.add('out'); banner._o = setTimeout(() => b.classList.add('hidden'), 300); }, ms);
}
function speedMs() { return { fast: 220, normal: 550, slow: 900 }[setting('speed')] || 550; }
function firstName(n) { return String(n).split(' ')[0]; }

/* ---------------- Paare (Nations Cup): wer wirft gerade? ---------------- */
function thrower(M, i = M.turn) { const s = M.p[i]; return s && s.team ? s.team[M.tw ? (M.tw[i] || 0) : 0] : s; }

/* ---------------- Match starten ---------------- */
function activeMatchAny() { return (APP && APP.activeMatch) || (S && S.activeMatch) || null; }
function anyGameRunning() { return activeMatchAny() || (APP && (APP.activeCricket || APP.activeParty)); }
function startTourMatch() {
  if (S.activeMatch) return resumeMatch('career');
  const T = S.activeTour;
  if (T.stage === 'wcup') return startWcupMatch();
  let oppId, fmt, sub;
  if (T.stage === 'qual') { oppId = T.qualOpp; fmt = (T.ucfg && T.ucfg.fmt.q) || qualFmt(); sub = 'Qualifikation'; }
  else if (T.stage === 'groups') { oppId = userOpponent(T); fmt = groupFmt(true); sub = `Gruppe ${'ABCD'[T.gm[T.pending].g]} · Spieltag ${T.md}`; }
  else { oppId = userOpponent(T); fmt = userRoundFmt(T, T.round); sub = roundName(T.rounds, T.round); }
  const o = P(oppId);
  const motive = typeof motiveFactor === 'function' ? motiveFactor(oppId) : 1;
  const edge = typeof proEdge === 'function' ? proEdge() : 1;
  const eff = o.avg * diffFactor() * motive * edge * (typeof fatFactor === 'function' ? fatFactor(o) : 1) * (1 + R.normal(0, typeof konSd === 'function' ? konSd(o) : 0.035));
  const opp = { id: oppId, name: o.name, nick: o.nick, country: o.country, avg: +eff.toFixed(1), dbl: o.dbl, bot: true, clutch: clutchOf(o) };
  const story = T.stage !== 'qual' && typeof storyLines === 'function' ? storyLines(oppId, T)[0] : '';
  const me = { id: 0, name: U().name, nick: U().nick, country: U().country, walkon: S.user.walkon, walkonKey: 'walkon_c' + SLOT, walkonStart: S.user.walkonStart || 0 };
  beginMatch([me, opp], fmt, { kind: T.stage === 'qual' ? 'qual' : 'tour', oppId, title: T.name, start: (T.ucfg && T.ucfg.start) || 501, venue: S.calendar[T.evIdx].city, sub: sub + ' · ' + fmtText(fmt), type: T.type, pressure: pressureBase(T), story });
}
function beginMatch(players, fmt, ctx) {
  if (APP.activeCricket) { toast('Es läuft noch ein Cricket-Spiel'); return resumeCricket(); }
  if (APP.activeParty) { toast('Es läuft noch ein Partyspiel'); return resumeParty(); }
  if (activeMatchAny()) { toast('Es läuft bereits ein Match'); return resumeMatch(APP.activeMatch ? 'app' : 'career'); }
  if (SIM_MODE && isCareerCtx(ctx)) return simBegin(players, fmt, ctx);
  if (typeof tvWalkon === 'function') tvWalkon(players, ctx);
  showWalkon(players, ctx, starter => {
    if (typeof ritualApply === 'function') ritualApply(players, ctx);
    const M = newMatch(players, fmt, starter, ctx.start || 501);
    AM = { M, ctx, undo: [], dIn: [] };
    persist();
    speak('Game on!');
    enterMatch();
  });
}
// Anzeige einer Seite: Länderteam = Flagge, lokales Team = zwei Avatare, sonst Avatar
function sideBadge(p, size, cls = '') {
  if (!p.team) return avatar(p, size, cls);
  if (p.country) return `<span class="fl ${size >= 60 ? 'wo-flag' : size >= 30 ? 'big' : ''}">${flagOf(p.country)}</span>`;
  const s = Math.round(size * 0.72);
  return `<span class="duo" style="width:${Math.round(s * 1.7)}px;height:${size}px">${p.team.slice(0, 2).map(t => avatar(t, s, cls)).join('')}</span>`;
}
function sideLabel(p) { return p.team ? p.name : firstName(p.name); }
function sideNames(p) { return p.team ? p.team.map(t => firstName(t.name)).join(' & ') : ''; }
function showWalkon(players, ctx, cb) {
  const big = ctx.type && EV[ctx.type] && EV[ctx.type].major;
  const card = (p, cls) => `<div class="wo-player ${cls}"${typeof walkonKit === 'function' ? walkonKit(p) : ''}>${p.team && p.country ? `<div class="wo-flag fl">${flagOf(p.country)}</div>` : sideBadge(p, 92, 'ring' + (p.bot ? ' red' : ''))}
      <div><div class="big">${esc(p.name)}</div>${p.team ? `<div class="nick">${esc(p.team.map(t => t.name).join(' & '))}</div>` : p.nick ? `<div class="nick">„${esc(p.nick)}“</div>` : ''}
      ${p.walkon ? `<div class="song">Walk-on: ${esc(p.walkon)}</div>` : `<div class="small mut">${!p.team && p.country ? `<span class="fl">${flagOf(p.country)}</span> ` : ''}${p.bot && !p.team ? 'Ø ' + f1(p.avg) : ''}</div>`}${typeof walkonGearHTML === 'function' ? walkonGearHTML(p) : ''}</div></div>`;
  let stage;
  if (players.length === 2) {
    const order = players[0].bot ? [0, 1] : [1, 0];
    stage = card(players[order[0]], 'opp') + '<div class="vs">VS</div>' + card(players[order[1]], 'me');
  } else {
    stage = `<div class="wo-list ${players.length > 4 ? 'many' : ''}">${players.map(p => `<div class="wo-row">${avatar(p, players.length > 4 ? 34 : 48, 'ring' + (p.bot ? ' red' : ''))}<b>${esc(p.name)}</b><span class="mut small">${p.bot ? 'Ø ' + f1(p.avg) : ''}</span></div>`).join('')}</div>`;
  }
  const fn = players.map(sideLabel), label = i => fn.filter(x => x === fn[i]).length > 1 ? players[i].name : fn[i];
  const btns = players.map((p, i) => `<button class="btn ${i === 0 ? 'primary' : ''}" data-s="${i}">${isCareerCtx(ctx) ? (i === 0 ? (p.team ? 'Wir beginnen' : 'Ich beginne') : 'Gegner beginnt') : esc(label(i)) + ' beginnt'}</button>`).join('');
  const hum = players.findIndex(p => !p.bot), botI = players.findIndex(p => p.bot);
  const bullOff = players.length === 2 && hum >= 0 && botI >= 0;
  const back = isCareerCtx(ctx) ? 'renderTour()' : ctx.cup ? 'renderCup()' : ctx.backTo ? ctx.backTo : ctx.spar ? "TAB='home';renderHub()" : 'go(\'play\')';
  show(`<div class="walkon ${big ? 'major' : ''}">
    <div class="intro">${esc(ctx.title)}${ctx.venue ? ' · ' + esc(ctx.venue) : ''}</div>
    <div class="intro sub">${esc(ctx.sub)}</div>
    ${ctx.story ? `<div class="wo-story">${esc(ctx.story)}</div>` : ''}
    ${stage}
    ${typeof attrsDuelHTML === 'function' ? attrsDuelHTML(players, ctx) : ''}
    <div class="actions">
      ${typeof ritualHTML === 'function' ? ritualHTML(ctx) : ''}
      ${bullOff ? '<div class="bulloff" id="bulloff"></div>' : `<div class="small mut">${players.length === 2 ? 'Ausbullen am Board – wer war näher am Bull?' : 'Wer beginnt?'}</div>
      <div class="${players.length === 2 ? 'row' : players.length > 4 ? 'col many' : 'col'}">${btns}</div>`}
      <button class="btn ${bullOff ? 'ghost' : ''}" data-s="r">${bullOff ? 'Ohne Ausbullen (Zufall)' : 'Zufall'}</button>
      <button class="btn ghost" onclick="stopWalkon(true);${back}">Zurück</button>
    </div></div>`);
  const songP = players.find(p => !p.bot && p.walkonKey && AUDIO_URLS[p.walkonKey]);
  const playing = songP ? playWalkon(songP.walkonKey, songP.walkonStart) : false;
  if (big && !playing) setTimeout(() => sfx('win'), 100);
  if (players.length === 2 && !playing) speak(`Ladies and gentlemen! ${players.map(p => (p.nick ? p.nick + '! ' : '') + p.name).join('. Versus. ')}!`);
  if (bullOff) bullOffRound(players, ctx, hum, botI, label, cb);
  document.querySelectorAll('.walkon [data-s]').forEach(b => b.onclick = () => {
    let s = b.dataset.s;
    if (s === 'r') { s = R.int(0, players.length - 1); if (typeof momentHTML !== 'function') toast(`${esc(players[s].name)} beginnt`); }
    stopWalkon();
    cb(+s);
  });
}
/* ---------------- Ausbullen gegen den Bot ---------------- */
const BULL_RES = ['Bullseye', 'Single Bull', 'knapp daneben', 'weit daneben'];
// Bot wirft einen Dart aufs Bull – je stärker, desto näher
function botBull(avg) {
  const t = clamp(((avg || 50) - 30) / 70, 0, 1);
  const w = [0.03 + t * 0.11, 0.12 + t * 0.18, 0.45, 0.4 - t * 0.29];
  let x = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 4; i++) { if ((x -= w[i]) < 0) return i; }
  return 3;
}
function bullOffRound(players, ctx, hum, botI, label, cb, note) {
  const el = $('#bulloff'); if (!el) return;
  const me = isCareerCtx(ctx) ? (players[hum].team ? 'Ihr' : 'Du') : label(hum);
  el.innerHTML = `${note ? `<div class="bo-note">${note}</div>` : ''}<div class="small mut">Ausbullen: ${esc(me === 'Du' ? 'Wirf deinen Dart' : me === 'Ihr' ? 'Werft euren Dart' : me + ' wirft')} aufs Bull – wo ist er gelandet?</div>
    <div class="bo-grid">${BULL_RES.map((t, i) => `<button class="btn ${i < 2 ? 'primary' : ''}" data-b="${i}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>`;
  el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => {
    const u = +b.dataset.b;
    const bp = players[botI], bavg = bp.team ? bp.team.reduce((a, x) => a + (x.avg || 50), 0) / bp.team.length : bp.avg;
    const o = botBull(bavg);
    if (typeof sfx === 'function') sfx('dart');
    const oName = bp.team ? 'Gegner' : firstName(bp.name);
    const line = `<div class="bo-res"><div><span>${esc(me)}</span><b>${BULL_RES[u]}</b></div><div><span>${esc(oName)}</span><b>${BULL_RES[o]}</b></div></div>`;
    // beide im selben Bull-Feld: neu werfen (wie im Regelwerk); beide daneben: der nähere Dart gewinnt
    if (u === o && u <= 1) {
      speak('Both in the bull! Throw again.');
      return bullOffRound(players, ctx, hum, botI, label, cb, line + `<div class="bo-tie">Beide im ${BULL_RES[u]} – noch einmal werfen!</div>`);
    }
    const st = u === o ? (Math.random() < 0.5 ? hum : botI) : u < o ? hum : botI;
    const close = u === o ? `<div class="bo-tie">Nachgemessen: ${st === hum ? (me === 'Du' ? 'dein' : me === 'Ihr' ? 'euer' : esc(me) + 's') + ' Dart' : 'der Dart von ' + esc(oName)} ist näher am Bull.</div>` : '';
    const who = st === hum ? (me === 'Du' ? 'Du beginnst!' : me === 'Ihr' ? 'Ihr beginnt!' : me + ' beginnt!') : `${oName} beginnt.`;
    el.innerHTML = line + close + `<div class="bo-win ${st === hum ? 'me' : ''}">${esc(who)}</div>`;
    speak(st === hum ? 'You have won the bull.' : `${bp.team ? 'Opponents' : bp.name} to throw first.`);
    el.closest('.actions').querySelectorAll('[data-s="r"]').forEach(x => x.remove());
    setTimeout(() => { if (!$('#bulloff')) return; stopWalkon(); cb(st); }, 1800);
  });
}
function resumeMatch(src = 'career') {
  AM = src === 'app' ? APP.activeMatch : S.activeMatch;
  if (!AM) return go('play');
  AM.dIn = AM.dIn || [];
  enterMatch();
}
function enterMatch() {
  busy = false; inp = ''; dMult = 1;
  document.removeEventListener('keydown', onKey);
  document.addEventListener('keydown', onKey);
  renderMatch();
  // App wurde während der Siegeranzeige geschlossen: Ergebnis wieder zeigen statt festzuhängen
  if (AM.M.done) return setTimeout(() => { if (AM && AM.M.done && $('#modal').classList.contains('hidden')) matchEnd(); }, 300);
  if (AM.ctx.remote && typeof rmAttach === 'function') rmAttach(AM.ctx.remote.id);
  // frisches Match: „Game on“ wie im Fernsehen, mit wer beginnt
  if (!AM.M.log.length && typeof momentHTML === 'function') banner(`Game on<small>${esc(firstName(thrower(AM.M).name))} beginnt</small>`, thrower(AM.M).bot ? 'opp' : '', 1200);
  maybeAI(500);
}
function persist() {
  if (!AM) return;
  if (isCareerCtx(AM.ctx)) {
    const first = S.activeMatch !== AM; S.activeMatch = AM;
    first ? save() : saveLive();     // ganze Karriere nur beim Matchstart, danach nur das Match
  } else { APP.activeMatch = AM; saveAppLive(); }
}
function clearActive(ctx) {
  if (isCareerCtx(ctx)) { S.activeMatch = null; save(); }
  else { APP.activeMatch = null; saveApp(); }
}

/* ---------------- Persönliche Checkout-Wege ---------------- */
function playerDd(p) {
  if (!p || p.bot) return null;
  if (p.pid != null && APP.stats[p.pid]) return APP.stats[p.pid].x01.dd;
  if (p.id === 0 && S && S.career) return S.career.dd;
  return null;
}
// darts = wie viele Darts in dieser Aufnahme noch übrig sind (Dart-für-Dart-Eingabe)
function coFor(p, rem, darts = 3) {
  const T = personalCO(playerDd(p));
  return { text: rem <= 170 ? checkoutText(rem, darts, T) : '', mine: checkoutMine(rem, darts, T) };
}

/* ---------------- Rendering ---------------- */
function isHumanTurn() { const M = AM && AM.M; return M && !M.done && !busy && !thrower(M).bot && !thrower(M).remote; }
function renderMatch() {
  if (!AM) return;
  const { M, ctx } = AM;
  const n = M.p.length, big = setting('bigView');
  const pl = i => {
    const side = M.p[i], st = M.stats[i], on = M.turn === i && !M.done;
    const th = thrower(M, i);
    let rem = M.rem[i], left = 3;
    if (on && AM.dIn.length && isHumanTurn()) { const e = evalDarts(M.rem[i], AM.dIn, M.fmt.din && !M.inOk[i]); if (!e.bust) { rem = M.rem[i] - e.score; left = Math.max(1, 3 - AM.dIn.length); } }
    const needIn = M.fmt.din && !M.inOk[i];
    let co = needIn ? { text: 'Erst ein Doppel', mine: false } : coFor(th, rem, left);
    if (!co.text && !needIn) co = { text: setupHint(rem, left), su: true };
    const last = [...M.log].reverse().find(x => x.i === i);
    return `<div class="pl ${on ? 'on' : ''} ${side.bot ? 'opp' : ''}" data-i="${i}"${typeof matchGearStyle === 'function' ? matchGearStyle(side) : ''}>
      <div class="last ${last && last.bust ? 'bust' : ''} ${last && last.score >= 100 ? 'hi' : ''}">${last ? (last.bust ? 'BUST' : last.score) : ''}</div>
      ${on ? '<i class="onw">am Wurf</i>' : ''}
      <div class="pn">${sideBadge(side, 26)}<span class="nmx">${esc(side.name)}</span>${M.legStarter === i ? '<span class="st" title="Hat das Leg begonnen"></span>' : ''}</div>
      ${side.team ? `<div class="thrower">Am Wurf: <b>${esc(firstName(th.name))}</b></div>` : ''}
      <div class="ls">${M.fmt.sets ? `<span>Sets<b>${M.sets[i]}</b></span>` : ''}<span>Legs<b>${M.legs[i]}</b></span>${needIn ? '<span class="din">Double-In</span>' : ''}${!M.done && onMatchDart(M, i) ? '<span class="mdart">Matchdarts</span>' : ''}</div>
      <div class="rem">${rem}</div>
      <div class="co ${co.mine ? 'mine' : ''} ${co.su ? 'su' : ''}">${co.text && !co.su && !needIn ? co.text.split(' ').map(x => `<span class="cop ${/^D|Bull/.test(x) ? 'd' : ''}">${x}</span>`).join('') : co.text ? `<span class="cos">${co.text}</span>` : ''}</div>
      <div class="ps"><span>Ø <b>${f1(statAvg(st))}</b></span><span>Darts <b>${M.legDarts[i]}</b></span>${typeof matchGearTag === 'function' ? matchGearTag(side) : ''}</div>
    </div>`;
  };
  const vlog = M.log.map((x, k) => [x, k]).reverse().slice(0, 16).map(([x, k]) =>
    `<span class="${M.p[x.i].bot ? 'op' : 'me'} ${x.score >= 100 ? 'hi' : ''}" ${M.p[x.i].bot || M.done ? '' : `onclick="logTap(${k})"`}>${esc(x.th || sideLabel(M.p[x.i]))} ${x.bust ? 'Bust' : x.score}${x.fin ? ' ✓' : ''}</span>`).join('');
  // Spielstand-Leiste: große Zahl plus Punkte für gewonnene Legs/Sets (wie im TV)
  const tgt = M.fmt.sets || M.fmt.legs, won = i => M.fmt.sets ? M.sets[i] : M.legs[i];
  const pips = i => tgt > 1 && tgt <= 7 ? `<i class="lpips">${Array.from({ length: tgt }, (_, k) => `<em class="${k < won(i) ? 'w' : ''}"></em>`).join('')}</i>` : '';
  const bar = n === 2 ? `<div class="sbar v6">
      <div class="sbs ${M.turn === 0 && !M.done ? 'on' : ''}">${pips(0)}<b>${won(0)}</b></div>
      <div class="sbar-c"><span>${M.fmt.sets ? 'Sets' : 'Legs'}</span>${M.fmt.sets ? `<small>Legs ${M.legs[0]}:${M.legs[1]}</small>` : ''}<em>First to ${tgt}</em></div>
      <div class="sbs r ${M.turn === 1 && !M.done ? 'on' : ''}"><b>${won(1)}</b>${pips(1)}</div></div>` : '';
  const legInfo = M.fmt.sets ? `Set ${M.sets.reduce((a, b) => a + b, 0) + 1} · Leg ${M.legs.reduce((a, b) => a + b, 0) + 1}` : `Leg ${M.legNo}`;
  // Format steht schon in der Leiste – oben nur Runde und Leg, damit nichts abgeschnitten wird
  const ft = typeof fmtText === 'function' ? ' · ' + fmtText(M.fmt) : null;
  const sub = bar && !big && ft ? ctx.sub.replace(ft, '') : ctx.sub;
  let input;
  if (isHumanTurn()) input = setting('dartInput') ? dartPadHTML() : visitPadHTML();
  else {
    const cur = thrower(M);
    const rmt = cur.remote && !M.done;
    input = `<div class="input"><div class="ai-throw ${rmt ? 'rm-wait' : ''}" id="aiz"><div class="ai-k"><span class="kicker">${M.done ? 'Spiel vorbei' : 'Am Oche'}</span><b>${M.done ? 'Match beendet' : esc(cur.name)}</b></div>
      ${rmt ? `<div class="rm-w"><i class="du-spin sm"></i><span>wirft an seinem Board …</span></div>${typeof rmCanUndo === 'function' && rmCanUndo('x01') ? `<button class="btn sm ghost" onclick="undo()">${ic('undo', 16)} Letzte Aufnahme korrigieren</button>` : ''}`
        : `<div class="darts"><span class="e"></span><span class="e"></span><span class="e"></span></div><div class="sum" id="aisum">&nbsp;</div>`}</div></div>`;
  }
  show(`<div class="match ${big ? 'bigview' : ''}${fitCls('x01')}"${typeof venueStyle === 'function' ? venueStyle() : ''}>
    <div class="mhead"><button onclick="pauseMenu()">${ic('menu')}</button>${isCareerCtx(ctx) && typeof S !== 'undefined' && S && S.activeTour && typeof emblem === 'function' ? emblem(S.activeTour.type, 34, S.calendar[S.activeTour.evIdx]) : ''}<div class="t"><b>${esc(ctx.title)}</b><span>${typeof venueTag === 'function' ? venueTag() : ''}${esc(sub)} · ${legInfo}</span></div>
      ${typeof camBtn === 'function' ? camBtn() : ''}${voiceBtn()}<button class="${big ? 'on' : ''}" onclick="toggleBig()" title="Großanzeige">${ic('expand')}</button></div>
    <div class="sb n${n}">${M.p.map((_, i) => pl(i)).join('')}</div>
    ${big ? '' : bar}
    ${typeof tvLineHTML === 'function' && !big ? tvLineHTML() : ''}
    <div class="vlog">${vlog}</div>
    ${typeof mcBar === 'function' ? mcBar() : ''}${input}
  </div>`);
  fitScreen('x01');
  if (typeof liveTick === 'function') liveTick();
  if (typeof remTween === 'function') remTween();
  if (typeof matchHintMaybe === 'function') matchHintMaybe();
}

/* ---------------- Alles auf eine Seite ----------------
   Ragt das Match über den Bildschirm hinaus (kleines iPhone, Notch, Home-Leiste),
   wird stufenweise kompakter gezeichnet (Klassen fit1 … fit7), bis nichts mehr
   gescrollt werden muss. Die Stufe wird je Bildschirm und Spielart gemerkt, damit
   die Ansicht beim Weiterspielen nicht springt. */
const FIT_LVL = {};
const FIT_MAX = 7;
function fitKey(kind) {
  const G = kind === 'cr' ? CG : AM && AM.M;
  const n = G ? (kind === 'cr' ? G.players.length : G.p.length) : 0;
  return [kind, innerWidth, innerHeight, n, kind === 'x01' && G && G.fmt.sets ? 1 : 0, setting('dartInput') ? 1 : 0, setting('bigView') ? 1 : 0, APP.settings.fontSize || ''].join('|');
}
function fitCls(kind) { let s = ''; for (let i = 1; i <= (FIT_LVL[fitKey(kind)] || 0); i++) s += ' fit' + i; return s; }
function fitScreen(kind) {
  const m = document.querySelector('#app .match'); if (!m) return;
  // nur messen, wenn die Eingabe zu sehen ist (am Zug) – die Bot-Anzeige ist kleiner und übernimmt die Stufe
  if (!m.querySelector('.modesw, .crmult')) return;
  const k = fitKey(kind), over = () => document.documentElement.scrollHeight > innerHeight;
  let l = FIT_LVL[k] || 0;
  while (over() && l < FIT_MAX) { l++; m.classList.add('fit' + l); }
  FIT_LVL[k] = l;
}
function modeSwitch() {
  const d = setting('dartInput');
  return `<div class="modesw"><button class="${d ? '' : 'on'}" onclick="setInputMode(false)">Aufnahme</button><button class="${d ? 'on' : ''}" onclick="setInputMode(true)">Einzeldarts</button></div>`;
}
function setInputMode(dart) { APP.settings.dartInput = dart; saveApp(); AM.dIn = []; inp = ''; renderMatch(); }
function toggleBig() { APP.settings.bigView = !setting('bigView'); saveApp(); renderMatch(); }
function whoTurnHTML() {
  const M = AM.M, cur = thrower(M);
  const multi = M.p.filter(p => !p.bot).length > 1 || M.p[M.turn].team;
  return multi ? `<div class="who-turn">${avatar(cur, 30)}<b>${esc(firstName(cur.name))}</b></div>` : '';
}
function visitPadHTML() {
  const M = AM.M;
  const quick = quickScores(thrower(M))
    .map(v => `<button class="${v >= 100 ? 't' : ''}" onclick="submitUser(${v})">${v}</button>`).join('');
  const canCo = canFinish(M.rem[M.turn]) && !(M.fmt.din && !M.inOk[M.turn]);
  const who = whoTurnHTML();
  return `<div class="input">${modeSwitch()}
    <div class="disp">${who}<div class="v ${inp ? '' : 'ph'}"><div class="dl"><i>${who ? 'Am Wurf' : 'Dein Wurf'}</i><small id="drest">${restText()}</small></div><span id="disp">${inp || 'Score'}</span></div></div>
    <div class="quick">${quick}</div>
    <div class="keys">
      <button onclick="press(1)">1</button><button onclick="press(2)">2</button><button onclick="press(3)">3</button><button class="fn" onclick="delKey()">Löschen</button>
      <button onclick="press(4)">4</button><button onclick="press(5)">5</button><button onclick="press(6)">6</button><button class="ok" onclick="okKey()">OK</button>
      <button onclick="press(7)">7</button><button onclick="press(8)">8</button><button onclick="press(9)">9</button>
      <button class="fn" onclick="undo()" ${AM.undo.length ? '' : 'disabled'}>${ic('undo', 18)}</button><button onclick="press(0)">0</button>
      <button class="fn redk" onclick="submitUser(0)">No Score</button><button class="fn co" ${canCo ? '' : 'disabled'} onclick="submitUser(AM.M.rem[AM.M.turn])">Check</button>
    </div></div>`;
}
function dartPadHTML() {
  const M = AM.M, i = M.turn;
  const e = AM.dIn.length ? evalDarts(M.rem[i], AM.dIn, M.fmt.din && !M.inOk[i]) : null;
  // ein eingetragener Dart lässt sich antippen und auf dem Board korrigieren
  const slots = [0, 1, 2].map(k => { const d = AM.dIn[k]; return d ? `<span class="dfix ${d.cam ? 'cam' : ''} ${d.alt ? 'q' : d.q ? 'us' : ''}" onclick="dFix(${k})">${d.alt ? `<i>${segLabel(d)}</i><em onclick="event.stopPropagation();dAlt(${k})">${d.alt.m ? segLabel(d.alt) : '0'}?</em>` : segLabel(d)}</span>` : '<span class="e"></span>'; }).join('');
  const nums = Array.from({ length: 20 }, (_, k) => `<button onclick="dTap(${k + 1})">${k + 1}</button>`).join('');
  return `<div class="input dartmode">${modeSwitch()}
    <div class="disp">${whoTurnHTML()}<div class="dslots">${slots}</div><div class="dsum"><span>Aufnahme</span><b>${e ? (e.bust ? 'Bust' : e.score) : 0}</b></div></div>
    <div class="crmult">${[[1, 'Single'], [2, 'Double'], [3, 'Triple']].map(([m, t]) => `<button class="${dMult === m ? 'on' : ''}" onclick="dMult=${m};renderMatch()">${t}</button>`).join('')}</div>
    <div class="dgrid">${nums}</div>
    <div class="dfoot"><button onclick="dTap(25)">25</button><button onclick="dBull()">Bull</button><button class="miss" onclick="dTap(0)">Daneben</button>
      <button class="fn" onclick="dBack()">${ic('undo', 18)}</button><button class="ok" onclick="dCommit()">${AM.dIn.length && AM.dIn.length < 3 ? 'Fertig' : 'OK'}</button></div>
  </div>`;
}
// Dart korrigieren: auf die Stelle tippen, wo er wirklich steckt
function dFix(k) {
  if (!AM || !isHumanTurn() || !AM.dIn[k]) return;
  dStopTimer(); const d = AM.dIn[k];
  boardPick(`Dart ${k + 1} korrigieren`, d, (m, n, b) => {
    if (!AM || AM.dIn[k] !== d) return;
    AM.dIn[k] = d.cam && typeof camSwap === 'function' ? camSwap(d, { m, n, b }) : b ? { m, n, b } : { m, n };
    renderMatch(); toast(`Dart ${k + 1}: ${m ? segLabel({ m, n }) : 'daneben'}`);
  });
}
// Kamera war sich nicht sicher: die andere Möglichkeit übernehmen
function dAlt(k) {
  if (!AM || !isHumanTurn() || !AM.dIn[k] || !AM.dIn[k].alt) return;
  dStopTimer(); AM.dIn[k] = camAlt(AM.dIn[k]); sfx('tick'); renderMatch();
}
// Vorschau beim Eintippen: was bleibt stehen?
function restText() {
  const M = AM && AM.M; if (!M || inp === '') return '';
  const r = M.rem[M.turn] - +inp;
  return r < 0 || r === 1 ? 'Bust' : r === 0 ? 'Check!' : 'Rest ' + r;
}
function updDisp() {
  const d = $('#disp'); if (!d) return;
  d.textContent = inp || 'Score'; d.parentNode.classList.toggle('ph', !inp);
  const r = $('#drest'); if (r) { r.textContent = restText(); r.className = /Bust/.test(r.textContent) ? 'bust' : /Check/.test(r.textContent) ? 'chk' : ''; }
}

/* ---------------- Eingabe: Aufnahme ---------------- */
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
  else if (e.key === 'Escape') pauseMenu();
  else if (e.key === 'z' || e.key === 'Z') { if (setting('dartInput')) dBack(); else undo(); }
}
// Generischer Auswahl-Dialog (auch vom Training benutzt)
function ask(title, sub, opts, cb, cancel = true) {
  modal(`<h2 class="center">${title}</h2>${sub ? `<p class="center mut small">${sub}</p>` : ''}
    <div class="opt-grid">${opts.map((o, i) => `<button class="btn ${o.cls || ''}" data-i="${i}" data-v="${o.v}">${o.l}</button>`).join('')}</div>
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
  countScore(thrower(M), v, rem);
  const md = minDarts(rem);
  const track = setting('dblTrack');
  const needIn = M.fmt.din && !M.inOk[i];
  if (v === rem && md <= 3 && !needIn) {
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
  if (track && md <= 2 && !needIn) {
    const maxD = 3 - md + 1;
    ask('Darts auf Doppel?', `Rest war ${rem}. Wie viele Darts gingen aufs Doppel?`,
      Array.from({ length: maxD + 1 }, (_, k) => ({ l: k, v: k })), finish);
  } else finish(0);
}

/* ---------------- Eingabe: Einzeldarts ---------------- */
let dTimer = null; // automatisches Bestätigen nach dem 3. Dart
function dStopTimer() { if (dTimer) { clearTimeout(dTimer); dTimer = null; busy = false; } }
function dTap(n) {
  if (!isHumanTurn() || AM.dIn.length >= 3) return;
  let m = n === 0 ? 0 : dMult;
  if (n === 25 && m === 3) m = 2;
  AM.dIn.push({ m, n });
  if (typeof camTyped === 'function') camTyped({ m, n });
  if (typeof haptic === 'function') haptic(m === 3 || (n === 25 && m === 2) ? 'hit' : 'tap');
  dMult = 1; sfx('dart');
  const M = AM.M, i = M.turn;
  const e = evalDarts(M.rem[i], AM.dIn, M.fmt.din && !M.inOk[i]);
  renderMatch();
  if (e.done && !AM.camWait) {   // mit Kamera: erst übernehmen, wenn die Darts gezogen werden (oder OK)
    busy = true; const tok = AM.dIn;
    clearTimeout(dTimer);
    dTimer = setTimeout(() => { dTimer = null; busy = false; if (AM && AM.dIn === tok && tok.length) dCommit(); }, 380);
  }
}
function dBull() { dMult = 2; dTap(25); }
function dBack() {
  dStopTimer();
  if (AM.dIn.length) { const d = AM.dIn.pop(); if (d.cam && typeof camNoteFix === 'function') camNoteFix(d, null); renderMatch(); return; }
  undo();
}
function dCommit() {
  if (!AM || AM.M.done || thrower(AM.M).bot) return;
  dStopTimer();
  const M = AM.M, i = M.turn;
  const darts = AM.dIn.slice();
  while (darts.length < 3) darts.push({ m: 0, n: 0 });
  const e = evalDarts(M.rem[i], AM.dIn.length ? AM.dIn : darts, M.fmt.din && !M.inOk[i]);
  const full = e.done ? e : evalDarts(M.rem[i], darts, M.fmt.din && !M.inOk[i]);
  // Kamera-Darts: genaue Stelle auf dem Board mitschicken (Fernduell zeigt sie dem Gegner)
  const bp = AM.dIn.some(d => d.b) ? AM.dIn.slice(0, full.darts.length).map(d => d.b || 0) : null;
  const cam = AM.dIn.some(d => d.cam) ? AM.dIn : null;
  AM.dIn = [];
  if (full.bust) toast('Überworfen! (Bust)');
  commit({ score: full.score, bust: full.bust, finished: full.finished, dartsUsed: full.dartsUsed, dblAtt: full.dblAtt, darts: full.darts, dstat: full.dstat, inHit: full.inHit, ...(bp ? { bp } : {}) });
  if (cam && AM) AM.camLast = { st: AM.undo[AM.undo.length - 1], darts: cam };   // für „Zurück“: die erkannten Darts wieder zeigen
}

function commit(v) {
  const i = AM.M.turn;
  AM.undo.push(JSON.stringify(AM.M));
  if (AM.undo.length > 30) AM.undo.shift();
  inp = ''; AM.dIn = []; AM.camWait = false;
  const pre = typeof tvPre === 'function' ? tvPre(AM.M, i) : null;
  const ev = applyVisit(AM.M, i, v);
  if (AM.ctx.remote && !AM.rmApplying && typeof rmSend === 'function') rmSend(AM, i, v);   // Fernduell: Aufnahme an den Gegner
  if (AM.replay) { const r = AM.replay; AM.replay = null; if (!ev.leg) replayLater(r); }
  sfx('dart');
  callScore(ev, i);
  const flashed = false; // keine Dartboard-Einblendung mehr nach der Aufnahme
  afterVisit(ev, i, pre, flashed);
}
function undo(msg) {
  if (busy || !AM || AM.M.done || !AM.undo.length) return; // nach dem Matchgewinn nichts mehr zurückdrehen
  if (AM.ctx.remote && !AM.rmUndoOk) { if (!rmCanUndo('x01')) return toast('Dein Gegner hat schon geworfen'); return rmUndo('x01'); }
  if (typeof hcBlockUndo === 'function' && hcBlockUndo()) return;
  const st = AM.undo.pop(), cam = AM.camLast && AM.camLast.st === st ? AM.camLast.darts : null; AM.camLast = null;
  AM.M = JSON.parse(st);
  inp = ''; AM.dIn = cam && setting('dartInput') ? cam.slice() : []; AM.camWait = !!AM.dIn.length; AM.replay = null;
  persist();
  renderMatch();
  toast(AM.dIn.length ? msg || 'Zurückgenommen – falschen Dart antippen, dann OK' : 'Letzte Aufnahme zurückgenommen');
}
function callScore(ev, i) {
  const M = AM.M;
  const tw = thrower(M, i);
  if (typeof haptic === 'function' && tw && !tw.bot) haptic(ev.match || ev.set || ev.leg ? 'win' : ev.score === 180 ? 'big' : ev.bust ? 'bust' : ev.score >= 100 ? 'hit' : 'tap');
  if (ev.match) speak('Game shot, and the match!');
  else if (ev.set) speak('Game shot, and the set!');
  else if (ev.leg) speak('Game shot, and the leg!');
  else if (ev.bust || ev.score === 0) speak('No score');
  else if (ev.score === 180) speak('One hundred and eighty!');
  else speak(String(ev.score));
  const nx = M.turn;
  const th = thrower(M, nx);
  if (!ev.leg && !M.done && nx !== i && !th.bot && canFinish(M.rem[nx]) && !(M.fmt.din && !M.inOk[nx])) speak(`${firstName(th.name)}, you require ${M.rem[nx]}`);
}
function afterVisit(ev, i, pre, flashed) {
  const M = AM.M;
  if (typeof feelAfterVisit === 'function') feelAfterVisit(ev, i);
  if (pre && typeof tvAfterVisit === 'function') tvAfterVisit(ev, i, pre);
  persist();
  renderMatch();
  if (ev.score === 180 && !flashed) banner('180', 'max', 1200);
  if (ev.nine) banner('NEUN-DARTER', 'max', 2500);
  const p = M.p[i], cls = p.bot ? 'opp' : '';
  const who = isCareerCtx(AM.ctx) && i === 0 ? (p.team ? esc(p.name) : 'Du') : esc(sideLabel(p));
  if (ev.match) {
    const txt = isCareerCtx(AM.ctx) ? (i === 0 ? 'SIEG' : 'NIEDERLAGE') : `${who} gewinnt`;
    const mine = isCareerCtx(AM.ctx) ? i === 0 : AM.ctx.remote ? i === AM.ctx.remote.me : !p.bot;
    banner(`${txt}<small>${scoreText(M)}</small>`, cls + (mine ? ' win' : ''), 1800);
    if (!p.bot) sfx('win');
    setTimeout(matchEnd, 1900);
    return;
  }
  // High Finish ab 100: eigene goldene Szene (170 = „The Big Fish“)
  if ((ev.set || ev.leg) && ev.score >= 100) banner(`${ev.score}<small>${ev.score === 170 ? 'The Big Fish' : 'High Finish'} · ${ev.set ? 'Set' : 'Leg'} ${who}</small>`, 'max co', 1700);
  else if (ev.set) banner(`SET – ${who}<small>Sets ${M.sets.join(':')}</small>`, cls, 1500);
  else if (ev.leg) banner(`LEG – ${who}<small>${ev.legDarts} Darts · ${ev.score} Checkout</small>`, cls, 1500);
  maybeAI(ev.leg ? 1700 : flashed ? 1100 : 150);
}

/* ---------------- Bots ---------------- */
function maybeAI(delay = 0) {
  const M = AM && AM.M;
  if (!M || M.done || !thrower(M).bot || busy) return;
  busy = true;
  setTimeout(() => { renderMatch(); setTimeout(aiTurn, 250); }, delay);
}
function aiTurn() {
  if (!AM) return;
  const M = AM.M;
  const i = M.turn, p = thrower(M);
  let sk = makeSkill(p.avg, p.dbl || 0);
  if (AM.ctx.pressure != null && p.clutch) sk = pressSkill(sk, p.clutch, pressureAt(M, i, AM.ctx.pressure));
  const v = aiVisit(sk, M.rem[i], M.fmt.din && !M.inOk[i]);
  const step = speedMs();
  let k = 0, sum = 0;
  const next = () => {
    if (!AM || AM.M !== M) return;
    const spans = document.querySelectorAll('#aiz .darts span');
    if (k < v.darts.length) {
      const lab = v.darts[k];
      if (spans[k]) { spans[k].textContent = lab; spans[k].classList.remove('e'); }
      const bd = $('#aib'); if (bd && typeof hitBoardSVG === 'function') bd.innerHTML = hitBoardSVG(v.darts.slice(0, k + 1), { cls: 'opp', newLast: true, seed: M.log.length, look: typeof sideLook === 'function' ? sideLook(M.p[i]) : null });
      sum += labelVal(lab);
      const s = $('#aisum'); if (s) s.textContent = `= ${sum}`;
      sfx('dart');
      k++;
      setTimeout(next, step);
    } else {
      if (v.bust) { const s = $('#aisum'); if (s) s.textContent = 'BUST'; }
      setTimeout(() => {
        if (!AM || AM.M !== M) return;
        const pre = typeof tvPre === 'function' ? tvPre(M, i) : null;
        const ev = applyVisit(M, i, v);
        busy = false;
        callScore(ev, i);
        afterVisit(ev, i, pre);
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

/* ---------------- Spracheingabe im Match ---------------- */
function x01Voice(text) {
  if (!AM || !isHumanTurn()) return false;
  const M = AM.M, cmd = voiceCmd(text);
  if (cmd === 'undo') { setting('dartInput') && AM.dIn.length ? dBack() : undo(); return true; }
  if (setting('dartInput')) {
    if (cmd === 'check') { dCommit(); return true; }
    const darts = parseDarts(text, false);
    if (!darts.length) return false;
    darts.forEach(d => { dMult = d.m || 1; dTap(d.n); });
    return true;
  }
  if (cmd === 'check') { submitUser(M.rem[M.turn]); return true; }
  if (cmd === 'zero') { submitUser(0); return true; }
  const n = deNum(text);
  if (n == null || n > 180) return false;
  submitUser(n);
  return true;
}

/* ---------------- Pause / Aufgeben ---------------- */
function pauseMenu() {
  if (!AM) return;
  if (AM.ctx.remote) return gameMenu(`Fernduell · ${esc(AM.ctx.remote.fmt)}`, scoreText(AM.M), esc(AM.M.p.map(p => firstName(p.name)).join(' – ')), [
    { ic: 'play', t: 'Weiterspielen', s: 'zurück ans Board', cls: 'primary' },
    { ic: 'clock', t: 'Pausieren', s: 'Das Duell bleibt offen – über Spielen fortsetzen', act: 'pauseMatch()' },
    ...(typeof liveMenuItem === 'function' ? [liveMenuItem()] : []),
    { ic: 'exit', t: 'Aufgeben', s: 'dein Gegner gewinnt', act: "rmQuit('x01')", cls: 'danger' }],
    'Eine falsche Aufnahme korrigierst du mit dem Zurück-Pfeil, solange dein Gegner noch nicht geworfen hat.');
  const career = isCareerCtx(AM.ctx);
  gameMenu(`Match-Menü · ${esc(AM.ctx.title)}`, scoreText(AM.M), `${esc(AM.M.p.map(p => firstName(p.name)).join(' – '))} · ${fmtText(AM.M.fmt)}`, [
    { ic: 'play', t: 'Weiterspielen', s: 'zurück ans Board', cls: 'primary' },
    { ic: 'clock', t: 'Pausieren', s: 'Stand bleibt gespeichert – später weiterspielen', act: 'pauseMatch()' },
    ...(typeof liveMenuItem === 'function' ? [liveMenuItem()] : []),
    { ic: career ? 'exit' : 'close', t: career ? 'Aufgeben' : 'Match abbrechen', s: career ? 'zählt als Niederlage' : 'wird nicht gewertet', act: career ? 'forfeit()' : 'abortLocal()', cls: 'danger' }],
    'Tipp: Tippe oben in der Score-Leiste auf eine eigene Aufnahme, um sie zu korrigieren.');
}
function pauseMatch() {
  document.removeEventListener('keydown', onKey);
  busy = false;
  const career = isCareerCtx(AM.ctx);
  if (AM.ctx.remote && typeof rmDetach === 'function') rmDetach();
  persist();
  AM = null;
  if (typeof liveTick === 'function') liveTick();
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
  if (typeof liveTick === 'function') liveTick();
  go('play');
}

/* ---------------- Matchende ---------------- */
// Ergebnis-Karte (X01 und Cricket): zu zweit als TV-Duell mit Balken, ab drei Spielern als Tabelle.
// rows: [Bezeichnung, Anzeige(s, i), Vergleichswert(s, i)] – höherer Vergleichswert ist besser.
function resultHTML(o) {
  const { kicker, title, score, won, sides, winner, rows, stats } = o, n = sides.length;
  const best = vals => { const mx = Math.max(...vals); return vals.filter(v => v === mx).length === 1 ? vals.indexOf(mx) : -1; };
  if (n !== 2) {
    return `<div class="center"><span class="kicker">${kicker}</span><h2>${title}</h2>
      <div class="bigscore ${won ? 'won' : ''}">${score}</div><div class="small mut">${sides.map(x => x.full).join(' vs ')}</div></div>
      <table class="sum-table n${n}"><tr><td></td>${sides.map((x, i) => `<th>${x.badge}<div>${x.name}</div>${winner === i ? '<span class="wtag">Sieger</span>' : ''}</th>`).join('')}</tr>
      ${rows.map(([lab, f, val]) => { const b = best(stats.map(val));
        return `<tr><td class="lab">${lab}</td>${stats.map((s, i) => `<td class="${b === i ? 'better' : ''}">${f(s, i)}</td>`).join('')}</tr>`; }).join('')}</table>`;
  }
  const side = i => `<div class="rs-p ${winner === i ? 'w' : ''}">${sides[i].badge}<b>${sides[i].name}</b>${winner === i ? '<span class="wtag">Sieger</span>' : '<span class="wtag ph"></span>'}</div>`;
  const duel = rows.map(([lab, f, val]) => {
    const vals = stats.map(val), b = best(vals);
    const x = Math.max(0, +vals[0] || 0), y = Math.max(0, +vals[1] || 0);
    return `<div class="rs-row"><b class="${b === 0 ? 'up' : ''}">${f(stats[0], 0)}</b><span>${lab}</span><b class="${b === 1 ? 'up' : ''}">${f(stats[1], 1)}</b>
      ${x + y > 0 ? `<i class="rs-bar"><em style="width:${Math.round(x / (x + y) * 100)}%"></em></i>` : ''}</div>`;
  }).join('');
  return `<div class="rs-head ${won ? 'won' : ''}"><span class="kicker">${kicker}</span><h2>${title}</h2>
    <div class="rs-duel">${side(0)}<div class="rs-score">${score}</div>${side(1)}</div></div>
    <div class="rs-stats">${duel}</div>`;
}
function matchEnd() {
  if (!AM) return;
  if (typeof liveTick === 'function') liveTick();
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
  if (M.stats.some(s => s.sc && s.sc[0])) rows.push(['Triple-Quote', s => s.sc && s.sc[0] ? pct(s.sc[1], s.sc[0]) : '–', s => s.sc && s.sc[0] ? s.sc[1] / s.sc[0] : -1]);
  const won = career ? M.winner === 0 : AM.ctx.remote ? M.winner === AM.ctx.remote.me : !W.bot;
  if (AM.ctx.remote && typeof rmDone === 'function') rmDone('x01');
  modal(`${resultHTML({ kicker: esc(AM.ctx.title), title: career ? (M.winner === 0 ? 'Gewonnen' : 'Verloren') : esc(W.name) + ' gewinnt', score: scoreText(M), won,
      sides: M.p.map(p => ({ badge: sideBadge(p, n === 2 ? 52 : 30, n === 2 ? 'ring' + (p.bot ? ' red' : '') : ''), name: esc(sideLabel(p)), full: esc(p.name) })), winner: M.winner, rows, stats: M.stats })}
    ${legListHTML(M)}
    ${(M.legHist || []).some(L => L.vis) ? `<button class="btn ghost block" style="margin-top:12px" onclick="replayOpen(replayFrom(AM.M))">${ic('target', 18)} Leg-Rückblick – jeder Dart an der echten Stelle</button>` : ''}
    ${canRematch() ? `<div class="row" style="margin-top:16px"><button class="btn" onclick="closeModal();finishMatch()">Fertig</button><button class="btn primary" onclick="closeModal();finishMatch(true)">${ic('undo', 18)} Revanche</button></div>`
      : `<button class="btn primary block" style="margin-top:16px" onclick="closeModal();finishMatch()">Weiter</button>`}`);
  $('#modal').dataset.lock = '1';
  if (won && typeof confetti === 'function' && !(typeof MOM_CALM === 'function' && MOM_CALM())) setTimeout(confetti, 180);
  if (!W.bot) speak(`${W.name} wins, ${scoreText(M).replace(/–/g, ' to ')}!`);
}
function finishMatch(rematch) {
  delete $('#modal').dataset.lock;
  if (typeof saveApp === 'function') saveApp();
  document.removeEventListener('keydown', onKey);
  const A = AM; AM = null; busy = false;
  replayClose(); replayKeep(A.M); if (APP.replays && typeof saveApp === 'function') saveApp();
  if (typeof tvClear === 'function') tvClear();
  clearActive(A.ctx);
  if (!isCareerCtx(A.ctx)) {
    recordLocalMatch(A.M);
    if (A.ctx.remote && typeof rmFinish === 'function') { rmFinish('x01', A); return rmBack(A.ctx.remote); }
    if (A.ctx.cup && typeof cupMatchDone === 'function') return cupMatchDone(A.ctx.cup, A.M);
    if (A.ctx.spar && typeof sparDone === 'function') return sparDone(A.ctx.spar, A.M);
    if (A.ctx.friendly != null && typeof friendlyDone === 'function') return friendlyDone(A.ctx.friendly, A.M);
    if (A.ctx.brandShow && typeof brandShowDone === 'function') return brandShowDone(A.ctx.brandShow, A.M);
    if (rematch && A.ctx.setup) { SETUP = JSON.parse(JSON.stringify(A.ctx.setup)); return startLocal(); }
    return go('play');
  }
  if (A.ctx.kind === 'wcup') {
    if (!A.M.p[0].team) recordUserMatch(A.M, 'wcup', A.ctx.oppId);
    wcupUserResult(S.activeTour, A.M);
    const T = S.activeTour;
    if (T.done) { finishTour(T, false); lastTourResult = T; save(); return renderTourResult(); }
    save(); tourViewRound = null; renderTour(); return flushAchievements();
  }
  recordUserMatch(A.M, A.ctx.kind, A.ctx.oppId);
  if (A.ctx.kind === 'qual') { qualifierDone(A.M.winner === 0); tourViewRound = null; return renderTour(); }
  const ivc = !A.sim && typeof interviewContext === 'function' ? interviewContext(A) : null;
  const T = S.activeTour;
  if (T.stage === 'groups') { groupSetUserResult(T, A.M); save(); tourViewRound = null; renderTour(); flushAchievements(); return ivc && maybeInterview(ivc); }
  setUserResult(T, A.M);
  if (A.M.winner === 0) {
    advanceTour(T);
    if (T.done) {
      finishTour(T, false);
      lastTourResult = T;
      save();
      renderTourResult();
      return ivc && maybeInterview(ivc);
    }
  }
  save();
  tourViewRound = null;
  renderTour();
  flushAchievements();
  if (ivc) maybeInterview(ivc);
}

/* ---------------- Komfort im Match ---------------- */
// Kein Finish möglich: welche Punktzahl lässt ein gutes Doppel stehen?
const GOOD_LEAVES = [40, 32, 36, 24, 16, 20, 8];
// Kein Finish (mit den übrigen Darts): womit man sich für die nächste Aufnahme einen guten Rest stellt
function setupHint(rem, left = 3) {
  if (rem <= 1 || rem > 230) return '';
  if (rem <= 170 && canFinish(rem)) {
    // nur noch 1–2 Darts: die ersten Darts des Profi-Wegs werfen
    const r = left < 3 ? checkoutRoute(rem, 3) : null;
    if (!r || r.length <= left) return '';
    const pre = r.slice(0, left);
    return `Kein Finish · ${pre.map(segLabel).join(' ')} → ${rem - pre.reduce((a, x) => a + segVal(x), 0)}`;
  }
  for (const lim of [60, 100, 140, 180].filter(x => x <= 60 * left)) for (const L of GOOD_LEAVES) {
    const s = rem - L;
    if (s > 0 && s <= lim && visitPossible(s, left)) return `Kein Finish · ${s} → ${L}`;
  }
  return '';
}
// Schnellwahl lernt die eigenen häufigsten Aufnahmen
const QUICK_DEFAULT = [26, 41, 45, 55, 60, 81, 85, 95, 100, 121, 140, 180];
function scoreKey(p) {
  if (!p || p.bot) return null;
  if (p.pid != null) return 'p' + p.pid;
  if (p.id === 0 && typeof S !== 'undefined' && S && APP.main != null) return 'p' + APP.main;
  return null;
}
function countScore(p, v, rem) {
  const k = scoreKey(p);
  if (!k || !v || v >= rem || v > 180) return; // Checkouts und Busts zählen nicht
  const f = ((APP.qfreq = APP.qfreq || {})[k] = APP.qfreq[k] || {});
  f[v] = (f[v] || 0) + 1;
}
function quickScores(p) {
  const k = scoreKey(p);
  AM.qc = AM.qc || {};
  if (AM.qc[k || '-']) return AM.qc[k || '-']; // während des Matches stabil – keine springenden Tasten
  const f = (k && APP.qfreq && APP.qfreq[k]) || {};
  const mine = Object.entries(f).filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1]).map(([v]) => +v).slice(0, 9);
  const set = new Set([...mine, 100, 140, 180]);
  for (const d of QUICK_DEFAULT) { if (set.size >= 12) break; set.add(d); }
  return (AM.qc[k || '-'] = [...set].slice(0, 12).sort((a, b) => a - b));
}
// Eine frühere Aufnahme korrigieren: Match auf den Stand davor zurücksetzen
function logTap(k) {
  if (!AM || busy || AM.M.done) return;
  const M = AM.M, x = M.log[k];
  if (!x || M.p[x.i].bot || M.p[x.i].remote) return;
  if (AM.ctx.remote) return toast('Im Fernduell korrigierst du nur die letzte eigene Aufnahme (Zurück-Pfeil)');
  let at = -1;
  for (let j = AM.undo.length - 1; j >= 0; j--) {
    const st = JSON.parse(AM.undo[j]);
    if (st.legNo === M.legNo && st.log.length === k) { at = j; break; }
    if (st.legNo !== M.legNo) break;
  }
  if (at < 0) return toast('Diese Aufnahme lässt sich nicht mehr ändern');
  const later = M.log.length - k - 1;
  modal(`<h2 class="center">Aufnahme korrigieren</h2>
    <p class="center mut small">${esc(x.th || sideLabel(M.p[x.i]))}: <b>${x.bust ? 'Bust' : x.score}</b> (Rest danach ${x.rem})</p>
    <p class="center small">Gib danach den richtigen Score ein.${later ? ` ${later === 1 ? 'Die Aufnahme danach wird' : `Die ${later} Aufnahmen danach werden`} automatisch wieder eingetragen, solange sie noch passen.` : ''}</p>
    <div class="row"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" onclick="closeModal();logRewind(${at})">Zurücksetzen</button></div>`);
}
function logRewind(at, msg) {
  if (!AM || busy) return;
  if (typeof hcBlockUndo === 'function' && hcBlockUndo()) return;
  const k = JSON.parse(AM.undo[at]).log.length;
  AM.replay = AM.M.log.slice(k + 1).map(x => ({ i: x.i, score: x.score, bust: x.bust, fin: x.fin, darts: x.darts }));
  const cam = AM.camLast && AM.camLast.st === AM.undo[at] ? AM.camLast.darts : null; AM.camLast = null;   // Kamera-Darts dieser Aufnahme wieder zeigen
  AM.M = JSON.parse(AM.undo[at]);
  AM.undo = AM.undo.slice(0, at);
  inp = ''; AM.dIn = cam && setting('dartInput') ? cam.slice() : []; AM.camWait = !!AM.dIn.length;
  persist();
  renderMatch();
  toast(AM.dIn.length ? msg || 'Zurückgesetzt – falschen Dart antippen, dann OK' : 'Zurückgesetzt – gib den richtigen Score ein');
  maybeAI();
}
// nach einer Korrektur: spätere Aufnahmen wieder eintragen, solange sie gültig bleiben
function replayLater(list) {
  const M = AM.M;
  let n = 0;
  for (const y of list) {
    if (M.done || M.turn !== y.i || y.fin || y.bust) break;
    if (y.score >= M.rem[y.i] - 1) break; // würde jetzt checken oder überwerfen – neu eingeben
    if (!M.p[y.i].bot) { AM.undo.push(JSON.stringify(M)); if (AM.undo.length > 30) AM.undo.shift(); }
    applyVisit(M, y.i, { score: y.score, darts: y.darts });
    n++;
  }
  if (n) setTimeout(() => toast(`${n} spätere Aufnahme${n > 1 ? 'n' : ''} wieder eingetragen`), 50);
  const left = list.length - n;
  if (left) setTimeout(() => toast(`Ab hier bitte neu eingeben (${left} Aufnahme${left > 1 ? 'n' : ''})`), 900);
}
// Leg-Übersicht fürs Matchende
function legListHTML(M) {
  const LH = M.legHist || [];
  if (LH.length < 2) return '';
  return `<div class="sec">Legs</div><div class="list leglist">${LH.map((L, k) => `<div class="li">
    <div class="kw">Leg<b>${k + 1}</b></div>
    <div class="nmc"><b>${esc(sideLabel(M.p[L.w]))}</b><small>${M.p.map((p, j) => `${esc(sideLabel(p))} Ø ${f1(L.d[j] ? L.p[j] / L.d[j] * 3 : 0)}`).join(' · ')}</small></div>
    <div class="val">${L.d[L.w]} D<small>Finish ${L.co}</small></div></div>`).join('')}</div>`;
}
/* ---------------- Leg-Rückblick (mit Kamera gespielt) ----------------
   Jede Aufnahme mit den echten Stellen der Darts; beim Checken der Abstand zum Doppel in mm.
   Die letzten 5 Kamera-Matches bleiben in APP.replays (Statistik → Trefferbild). */
let RPL = null;
const RPL_COL = ['#e8453c', '#3d7fe0', '#24a85a', '#f0b323'];
function replayFrom(M) {
  const legs = (M.legHist || []).filter(L => L.vis).map(L => ({ w: L.w, vis: L.vis }));
  return legs.length ? { at: Date.now(), names: M.p.map(p => sideLabel(p)), score: scoreText(M), start: M.start, legs } : null;
}
function replayKeep(M) {
  const R = replayFrom(M); if (!R) return;
  APP.replays = [R, ...(APP.replays || [])].slice(0, 5);
}
function replayOpen(R, leg = 0) {
  if (!R || !R.legs.length) return;
  RPL = { R, leg: Math.min(leg, R.legs.length - 1), k: 0, all: false };
  replayDraw();
}
function replayClose() { RPL = null; const e = document.getElementById('rpl'); if (e) e.remove(); }
function replayGo(d) {
  const L = RPL.R.legs[RPL.leg];
  RPL.k += d;
  if (RPL.k < 0) { if (RPL.leg > 0) { RPL.leg--; RPL.k = RPL.R.legs[RPL.leg].vis.length - 1; } else RPL.k = 0; }
  else if (RPL.k >= L.vis.length) { if (RPL.leg < RPL.R.legs.length - 1) { RPL.leg++; RPL.k = 0; } else RPL.k = L.vis.length - 1; }
  replayDraw();
}
// Abstand zum Doppel (Finish) in Worten, aus Sicht des Werfers
function replayAimText(aim, p) {
  if (!aim || !p || typeof aimPoint !== 'function') return '';
  const [ax, ay] = aimPoint(aim), x = p[0] * 170, y = p[1] * 170, dist = Math.hypot(x - ax, y - ay);
  const g = boardSegAt(x, y), hit = aim === 'Bull' ? g.n === 25 && g.m === 2 : g.m > 0 && segLabel(g) === aim;
  if (hit) return `${aim} getroffen`;
  if (dist > 60) return '';   // ganz woanders – wohl bewusst umgestellt
  if (aim === 'Bull') return `${Math.round(dist)} mm neben dem Bull`;
  return `auf ${aim}: ${dblMissText(aim, x - ax, y - ay) || Math.round(dist) + ' mm daneben'}`;
}
function replayDraw() {
  if (!RPL) return;
  const { R, leg } = RPL, L = R.legs[leg], v = L.vis[RPL.k], [i, before, darts, bp, bust] = v;
  const segs = darts.map(labelSeg), score = bust ? 0 : segs.reduce((a, d) => a + segVal(d), 0);
  const look = c => ({ b: c, f1: c, f2: '#fff' });
  // Darts: diese Aufnahme kräftig; auf Wunsch alle Darts des Legs blass dahinter
  let pins = '';
  if (RPL.all) L.vis.forEach((w, k) => { if (k !== RPL.k) (w[2] || []).forEach((d, j) => { const p = w[3] && w[3][j]; if (p) pins += `<g opacity=".35">${dartSVG(p[0] * 170, p[1] * 170, '', false, look(RPL_COL[w[0] % 4]))}</g>`; }); });
  segs.forEach((d, j) => { const p = bp && bp[j], [x, y] = p ? [p[0] * 170, p[1] * 170] : dartPos(d, leg + ':' + RPL.k + ':' + j, j); pins += dartSVG(x, y, '', true, look(RPL_COL[i % 4])); });
  // Finish-Darts: wie weit am Doppel vorbei?
  let r = before; const notes = segs.map((d, j) => { const aim = r === 50 ? 'Bull' : r >= 2 && r <= 40 && r % 2 === 0 ? 'D' + r / 2 : null; const t = replayAimText(aim, bp && bp[j]); r -= segVal(d); return t; });
  const chance = before <= 170 && canFinish(before);
  let el = document.getElementById('rpl');
  if (!el) { el = document.createElement('div'); el.id = 'rpl'; document.body.appendChild(el); }
  el.innerHTML = `<div class="rpl-box">
    <div class="rpl-top"><div><span class="kicker">Leg-Rückblick · ${esc(R.score)}</span><b>${esc(R.names.join(' – '))}</b></div><button class="iconbtn" onclick="replayClose()">${ic('close')}</button></div>
    ${R.legs.length > 1 ? `<div class="chips rpl-legs">${R.legs.map((x, k) => `<button class="chip ${k === leg ? 'on' : ''}" onclick="RPL.leg=${k};RPL.k=0;replayDraw()">Leg ${k + 1}</button>`).join('')}</div>` : ''}
    <div class="rpl-head"><i style="background:${RPL_COL[i % 4]}"></i><b>${esc(R.names[i] || '')}</b><span>Aufnahme ${RPL.k + 1}/${L.vis.length}</span></div>
    <div class="rpl-board"><svg class="dboard" viewBox="-200 -200 400 400">${boardBase()}${pins}</svg></div>
    <div class="rpl-info"><div class="rpl-score"><b>${bust ? 'Bust' : score}</b><span>Rest ${before} → ${bust ? before : before - score}${chance && !bust && before - score !== 0 ? ' · Checkout-Chance' : ''}${before - score === 0 && !bust ? ' · Check!' : ''}</span></div>
      <div class="rpl-darts">${segs.map((d, j) => `<div><b>${d.m ? segLabel(d) : '–'}</b>${notes[j] ? `<small>${esc(notes[j])}</small>` : ''}${bp && bp[j] ? '' : '<small class="mut">ohne Kamera</small>'}</div>`).join('')}</div></div>
    <div class="row rpl-nav"><button class="btn ghost" onclick="replayGo(-1)">${ic('back', 18)} Zurück</button><button class="btn ghost ${RPL.all ? 'on' : ''}" onclick="RPL.all=!RPL.all;replayDraw()">Ganzes Leg</button><button class="btn" onclick="replayGo(1)">Weiter ${ic('play', 16)}</button></div>
  </div>`;
}
function canRematch() { return AM && AM.ctx.kind === 'local' && AM.ctx.setup && !AM.ctx.cup && !AM.ctx.spar && !AM.ctx.brandShow; }

/* ---------------- Eigene Matches simulieren ---------------- */
// Statt Walk-on: Match im Hintergrund ausspielen. Du spielst mit deinem echten Leistungsstand
// (Form-Average, Doppelquote), der Gegner mit seinen Werten. Ergebnis, Preisgeld und
// Rangliste zählen normal – deine Wurfstatistik bleibt unberührt.
let SIM_MODE = 0; // 0 = aus, 1 = ein Match, 2 = ganzes Turnier
function userSimSkill() {
  const own = userRating(), C = S.career || {};
  const bonus = (C.coAtt || 0) >= 30 && typeof dblExp === 'function' ? clamp(C.coHit / C.coAtt - dblExp(own), -0.15, 0.15) : 0;
  return makeSkill(own * (1 + R.normal(0, 0.035)), bonus);
}
function sideSkill(p) {
  if (p.team) { const sk = p.team.map(sideSkill); return makeSkill(sk.reduce((s, x) => s + x.avg, 0) / sk.length, 0); }
  return p.bot ? makeSkill(p.avg, p.dbl || 0) : userSimSkill();
}
function simBegin(players, fmt, ctx) {
  const starter = R.int(0, players.length - 1);
  const M = newMatch(players, fmt, starter, ctx.start || 501);
  const sk = players.map(sideSkill), cl = players.map(p => p.bot ? (p.clutch || 0) : (p.team ? 0 : U().clutch || 0));
  const E = []; let ls = starter, legNo = 0;
  const scoreNow = () => M.fmt.sets ? `${M.sets[0]}–${M.sets[1]}${M.legs[0] + M.legs[1] ? ` (${M.legs[0]}–${M.legs[1]})` : ''}` : `${M.legs[0]}–${M.legs[1]}`;
  let g = 0;
  while (!M.done && g++ < 20000) {
    const i = M.turn;
    if (M.legVisits.every(v => v === 0)) { ls = i; legNo++; }
    const s = ctx.pressure != null && cl[i] ? pressSkill(sk[i], cl[i], pressureAt(M, i, ctx.pressure)) : sk[i];
    const rem = M.rem[i], md = onMatchDart(M, i) && rem <= 170 && canFinish(rem);
    const v = aiVisit(s, rem, M.fmt.din && !M.inOk[i]);
    const ev = applyVisit(M, i, v);
    if (v.score === 180 && !v.bust) E.push({ k: '180', i });
    if (ev.leg) E.push({ k: 'leg', i, n: legNo, co: v.score, d: ev.legDarts, br: ls !== i, sc: scoreNow(), set: !!ev.set, nine: !!ev.nine });
    else if (md && v.dblAtt > 0) E.push({ k: 'md', i, rem, n: v.dblAtt });
  }
  M.sim = true;
  AM = { M, ctx, undo: [], dIn: [], sim: true };
  const single = SIM_MODE === 1;
  finishMatch(); // sofort werten und speichern – kein Neu-Würfeln durch Schließen der App
  if (!single) return;
  simTicker(M, players, ctx, E);
}
/* Live-Ticker: das bereits gewertete Match Leg für Leg nacherzählen */
let TICK = null;
function simTicker(M, players, ctx, E) {
  clearTimeout(TICK);
  const nm = i => players[i].bot || players[i].team ? esc(String(players[i].name).split(' ').slice(-1)[0]) : 'Du';
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const line = e => {
    const n = nm(e.i), me = !players[e.i].bot;
    if (e.k === '180') return `<p class="tk-180 ${me ? 'me' : ''}"><b>180!</b> ${pick([`${n} trifft das Maximum.`, `${n} – drei Darts in die Triple 20.`, `Das Publikum tobt: 180 für ${n}!`])}</p>`;
    if (e.k === 'md') return `<p class="tk-md ${me ? 'me' : ''}">${me ? 'Du vergibst' : n + ' vergibt'} ${e.n > 1 ? e.n + ' Matchdarts' : 'einen Matchdart'} bei ${e.rem} Rest${me ? '' : ' – die Tür ist offen!'}</p>`;
    const tags = (e.br ? '<i class="tg br">Break</i>' : '') + (e.nine ? '<i class="tg hi">Neun-Darter!</i>' : e.co >= 100 ? `<i class="tg hi">${e.co >= 160 ? 'Big Fish' : 'High Finish'}</i>` : '');
    return `<p class="tk-leg ${me ? 'me' : ''}"><span class="tk-n">Leg ${e.n}</span><span class="tk-t">${me ? 'Du checkst' : n + ' checkt'} <b>${e.co}</b> · ${e.d} Darts ${tags}${e.set ? ` <i class="tg set">${me ? 'Satz für dich' : 'Satz ' + n}</i>` : ''}</span><b class="tk-sc">${e.sc}</b></p>`;
  };
  const won = M.winner === 0;
  modal(`<div class="tk"><span class="kicker center-b">${esc(ctx.title)} · Live-Ticker</span>
    <div class="tk-head"><div>${sideBadge(players[0], 40)}<b>${esc(sideLabel(players[0]))}</b></div><div class="tk-score" id="tks">${M.fmt.sets ? '0–0' : '0–0'}</div><div>${sideBadge(players[1], 40)}<b>${esc(sideLabel(players[1]))}</b></div></div>
    <div class="tk-feed" id="tkf"></div>
    <div id="tkend" class="tk-end hidden"><h2>${won ? 'Gewonnen' : 'Verloren'}</h2><div class="bigscore ${won ? 'won' : ''}">${scoreText(M)}</div>
      <div class="small mut">Ø ${f1(statAvg(M.stats[0]))} : ${f1(statAvg(M.stats[1]))} · zählt nicht für deine Wurfstatistik</div></div>
    <div class="row" style="margin-top:12px"><button class="btn" id="tkskip" onclick="simTickerSkip()">Überspringen</button><button class="btn primary" onclick="clearTimeout(TICK);closeModal()">Weiter</button></div></div>`);
  const feed = $('#tkf'), score = $('#tks');
  let k = 0;
  const step = Math.max(220, Math.min(900, 13000 / Math.max(1, E.length)));
  const next = () => {
    if (!feed.isConnected) return;
    if (k >= E.length) return simTickerSkip();
    const e = E[k++];
    feed.insertAdjacentHTML('beforeend', line(e));
    if (e.k === 'leg') { score.textContent = e.sc; score.classList.remove('pop'); void score.offsetWidth; score.classList.add('pop'); if (typeof sfx === 'function' && e.co >= 100) sfx('dart'); }
    feed.scrollTop = feed.scrollHeight;
    TICK = setTimeout(next, e.k === 'leg' ? step : step * 0.6);
  };
  simTicker.rest = () => { while (k < E.length) feed.insertAdjacentHTML('beforeend', line(E[k++])); };
  TICK = setTimeout(next, 400);
}
function simTickerSkip() {
  clearTimeout(TICK);
  if (simTicker.rest) simTicker.rest();
  const f = $('#tkf'), s = $('#tks'), e = $('#tkend'), b = $('#tkskip');
  if (f) f.scrollTop = f.scrollHeight;
  if (e) e.classList.remove("hidden");
  if (b) b.remove();
  const sc = document.querySelectorAll('#tkf .tk-sc'); if (s && sc.length) s.textContent = sc[sc.length - 1].textContent;
}
function simMyMatch() {
  if (S.activeMatch) return resumeMatch('career');
  SIM_MODE = 1;
  try { S.activeTour && S.activeTour.stage === 'wcup' ? startWcupMatch() : startTourMatch(); } finally { SIM_MODE = 0; }
}
// Alle eigenen Matches dieses Turniers simulieren, bis du raus bist oder es gewonnen hast
function simMyTournament() {
  if (S.activeMatch) return resumeMatch('career');
  const T0 = S.activeTour; if (!T0) return;
  const w0 = S.career.wins, m0 = S.career.matches;
  SIM_MODE = 2;
  try {
    for (let g = 0; g < 60; g++) {
      const T = S.activeTour; if (!T || T.evIdx !== T0.evIdx) break;
      if (T.done) break;
      if (T.stage === 'qual') { startTourMatch(); continue; }
      if (T.stage === 'wcup') { if (T.pending != null && T.pendingKind) { startWcupMatch(); continue; } break; }
      if (T.stage === 'groups') {
        if (T.pending != null) { startTourMatch(); continue; }
        if (T.userGroupOut) break;
        groupAdvance(T); continue;
      }
      if (!T.drawn) T.drawn = true;
      autoAdvance(T);
      if (T.done) break;
      if (userOpponent(T) != null) { startTourMatch(); continue; }
      break;
    }
  } finally { SIM_MODE = 0; }
  save();
  const n = S.career.matches - m0, w = S.career.wins - w0;
  tourViewRound = null; renderTour(); flushAchievements();
  if (n) toast(`${n} Match${n === 1 ? '' : 'es'} simuliert · ${w} Sieg${w === 1 ? '' : 'e'}`);
}
function simButtonsHTML(wcup) {
  return `${!wcup && typeof oppAnalysis === 'function' ? `<button class="btn sm block an-btn" onclick="oppAnalysis()">${ic('chart', 16)} Gegner-Analyse & Siegchance</button>` : ''}<div class="row sim-row"><button class="btn sm" onclick="simMyMatch()">${ic('play', 16)} Match simulieren</button><button class="btn sm" onclick="simMyTournament()">${ic('expand', 16)} Turnier simulieren</button></div>`;
}
