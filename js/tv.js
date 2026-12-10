/* ============================================================
   DARTS – TV-Feeling & lebendige Darts-Welt (Karriere)
   Kommentator mit Einblendungen · Publikum (Sound) · Ergebnisse
   von den anderen Boards · wöchentliche Darts-Zeitung · Rekordbuch
   ============================================================ */

const sur = n => String(n || '').trim().split(' ').slice(-1)[0];
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');

/* ================= Kommentator ================= */
const COMM = {
  m180: ['Maximum! {A} lässt die Halle beben.', 'Drei Darts, drei Mal Triple-Zwanzig – 180 von {A}!', 'Da ist sie, die 180! {A} meldet sich zu Wort.', 'Perfekte Aufnahme von {A}.'],
  m180n: ['Schon das {n}. Maximum von {A} in diesem Match!', '{A} sammelt 180er – das ist Nummer {n}!'],
  ton: ['Starke {n} von {A}.', '{n} – {A} hält das Tempo hoch.', 'Gute Antwort von {A}: {n}.', '{A} legt {n} nach.'],
  bust: ['Überworfen! Da wollte {A} zu viel.', 'Bust – {A} muss sich neu sortieren.'],
  low: ['Nur {n} – das tut weh.', '{n}. Die Zwanzig will gerade nicht.', 'Ein Ausrutscher: {n} Punkte.'],
  co170: ['THE BIG FISH! {A} checkt 170!', '170! Das höchste Finish überhaupt – {A}!'],
  co150: ['Was für ein Finish! {n} ausgecheckt von {A}.', '{n} raus! {A} spielt sich in einen Rausch.'],
  co100: ['Ton-plus-Checkout: {n} von {A}.', '{A} nimmt {n} raus – stark!', '{n} gecheckt. Eiskalt von {A}.'],
  fast: ['{n}-Darter von {A} – Extraklasse.', 'Nur {n} Darts für dieses Leg. {A} ist im Tunnel.'],
  brk: ['Break! {A} holt sich das Leg gegen den Anwurf.', '{A} breakt – das kann noch wichtig werden.', 'Das Break für {A}!'],
  comeback: ['Ausgleich! {A} ist zurück im Match.', 'Was für ein Comeback von {A} – alles wieder offen!'],
  decider: ['Entscheidungsleg! Jetzt zählt jeder Dart.', 'Alles auf ein Leg – Gänsehaut in der Halle.', 'Ein Leg entscheidet. Wer hat die besseren Nerven?'],
  md1: ['Matchdart vorbei! {A} lässt die Chance liegen.', 'Knapp daneben – der Matchdart will nicht rein.'],
  mdN: ['Schon {n} verpasste Matchdarts von {A} – die Nerven!', '{A} findet das Doppel nicht. {n} Matchdarts vergeben!'],
  req: ['{A} braucht {n} für {goal}.', 'Noch {n} Punkte – dann hat {A} {goal}.', 'Jetzt {n} – und {A} hätte {goal}.'],
  nineW: ['Neun-Darter-Alarm! {A} braucht {n} mit drei Darts.', 'Sechs perfekte Darts – {A} steht bei {n} für den Neun-Darter!'],
  nine: ['NEUN-DARTER! {A} schreibt Geschichte!', 'Das perfekte Leg! Neun Darts von {A}!'],
  win: ['{A} gewinnt! Was für eine Leistung.', 'Geschafft! {A} setzt sich durch.', 'Matchdart sitzt – {A} gewinnt.'],
  title: ['{A} holt den Titel! Die Halle steht kopf.', 'Champion! {A} gewinnt {ev}!'],
  form: ['Ø {n} – {A} spielt heute überragend.', '{A} wirft einen Average von {n}. Beeindruckend.'],
};
const pickLine = (k, o) => fill(R.pick(COMM[k]), o);

let tvQ = [], tvBusy = false;
function tvSay(text, kicker = 'Kommentar', cls = '') {
  if (!text || setting('commentary') === false) return;
  tvQ.push({ text, kicker, cls });
  if (tvQ.length > 4) tvQ.splice(1, 1); // alte Nebenmeldungen verwerfen
  if (!tvBusy) tvNext();
}
function tvNext() {
  const it = tvQ.shift();
  // im Match: als Zeile unter der Anzeigetafel statt als Einblendung über dem Bild
  if (it && AM && document.getElementById('tvg') && typeof tvLineSet === 'function') {
    tvBusy = true;
    const ms = Math.min(4200, 2200 + it.text.length * 25);
    tvLineSet(it.text, it.kicker, it.cls, ms);
    clearTimeout(tvNext._t); tvNext._t = setTimeout(() => setTimeout(tvNext, 280), ms);
    return;
  }
  let bar = $('#tvbar');
  if (!it || !AM) { tvBusy = false; if (bar) bar.classList.remove('on'); return; }
  tvBusy = true;
  if (!bar) { bar = document.createElement('div'); bar.id = 'tvbar'; document.body.appendChild(bar); }
  bar.className = 'on ' + it.cls;
  bar.innerHTML = `<span>${esc(it.kicker)}</span><b>${esc(it.text)}</b>`;
  clearTimeout(tvNext._t);
  tvNext._t = setTimeout(() => { bar.classList.remove('on'); setTimeout(tvNext, 280); }, Math.min(4200, 2200 + it.text.length * 25));
}
function tvClear() { tvQ = []; tvBusy = false; clearTimeout(tvNext._t); const b = $('#tvbar'); if (b) b.classList.remove('on'); }

/* ================= Publikum ================= */
function crowdOn() { return setting('sounds') && setting('crowd') !== false; }
function crowd(kind, vol = 1) {
  if (!crowdOn() || vol <= 0.02) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const c = actx, t = c.currentTime + 0.02, buf = noise(c);
    const layer = (f, q, dur, v, at = 0, f2) => {
      const s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
      s.buffer = buf; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.4;
      bp.type = 'bandpass'; bp.Q.value = q; bp.frequency.setValueAtTime(f, t + at);
      if (f2) bp.frequency.exponentialRampToValueAtTime(f2, t + at + dur);
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(v, t + at + Math.min(0.35, dur * 0.25));
      g.gain.setValueAtTime(v, t + at + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      s.connect(bp); bp.connect(g); g.connect(c.destination); s.start(t + at); s.stop(t + at + dur + 0.05);
    };
    const claps = (dur, n, v, at = 0) => {
      for (let k = 0; k < n; k++) {
        const x = at + Math.pow(Math.random(), 1.6) * dur;
        const s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
        s.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = 900 + Math.random() * 1800; bp.Q.value = 1.4;
        const fade = 1 - (x - at) / (dur * 1.1);
        g.gain.setValueAtTime(0.0001, t + x); g.gain.exponentialRampToValueAtTime(Math.max(0.002, v * fade * (0.5 + Math.random() * 0.5)), t + x + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + x + 0.05);
        s.connect(bp); bp.connect(g); g.connect(c.destination); s.start(t + x, Math.random() * 0.5); s.stop(t + x + 0.07);
      }
    };
    const whistle = (at, v) => {
      const o = c.createOscillator(), g = c.createGain(), f = 1800 + Math.random() * 900;
      o.type = 'sine'; o.frequency.setValueAtTime(f, t + at); o.frequency.linearRampToValueAtTime(f * 1.25, t + at + 0.18); o.frequency.linearRampToValueAtTime(f * 0.9, t + at + 0.45);
      g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(v, t + at + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.5);
      o.connect(g); g.connect(c.destination); o.start(t + at); o.stop(t + at + 0.55);
    };
    const V = 0.22 * vol;
    if (kind === 'cheer') { layer(700, 0.8, 1.6, V * 0.7); layer(1500, 0.9, 1.4, V * 0.5, 0.05); layer(2600, 1.2, 1.1, V * 0.25, 0.1); }
    else if (kind === 'roar') {
      layer(600, 0.7, 2.6, V); layer(1300, 0.8, 2.4, V * 0.8, 0.05); layer(2600, 1, 2, V * 0.35, 0.1);
      claps(2.4, Math.round(60 * vol) + 10, V * 1.6, 0.3);
      for (let k = 0; k < Math.round(2 * vol) + 1; k++) whistle(0.2 + Math.random() * 1.2, V * 0.18);
    } else if (kind === 'applause') { claps(2, Math.round(70 * vol) + 12, V * 1.5); layer(1200, 0.6, 1.8, V * 0.25); }
    else if (kind === 'ooh') { layer(620, 3, 1.3, V * 0.9, 0, 330); layer(1000, 2.5, 1.1, V * 0.4, 0.05, 520); }
    else if (kind === 'boo') { layer(260, 2.2, 1.6, V * 0.9, 0, 200); layer(420, 2, 1.4, V * 0.4, 0.1, 300); }
  } catch (e) { }
}

/* ================= Match-Hooks ================= */
function tvCareer() { return AM && isCareerCtx(AM.ctx) && AM.M.p.length === 2; }
function tvStart() {
  if (!tvCareer() || AM.tv) return;
  const ctx = AM.ctx, T = S.activeTour, o = P(ctx.oppId);
  const e = EV[ctx.type] || {};
  let loud = ctx.type === 'pub' ? 0.15 : ctx.type === 'am' ? 0.25 : ctx.kind === 'qual' ? 0.2 : e.major ? 0.85 : isTv(ctx.type) ? 0.7 : 0.35;
  loud = clamp(loud + (ctx.pressure || 0) * 0.25, 0.15, 1);
  const homeC = CITY[ctx.venue] ? CITY[ctx.venue][2] : null;
  const uS = (homeC && homeC === U().country ? 2 : 0) + popOf() / 50;
  const oS = o ? (homeC && homeC === o.country ? 2 : 0) + ((rankOf(o.id) || 999) <= 8 ? 1 : 0) + Math.min(1, (o.majors || 0) * 0.25) : 0;
  const fav = S.farewell && S.farewell.y === seasonYear() ? 0 : uS > oS + 0.3 ? 0 : oS > uS + 0.3 ? 1 : -1;
  const final = !!(T && !T.stage && T.round === T.rounds && T.type !== 'pl' && ctx.kind === 'tour');
  AM.tv = { loud, fav, final, md: [0, 0], n180: [0, 0], quiet: 0, req: {}, nine: {}, boards: tvBoards(T), bi: 0, ev: T ? T.name : ctx.title, down: [0, 0] };
}
function tvPre(M, i) {
  if (!tvCareer()) return null;
  return { md: onMatchDart(M, i), starter: M.legStarter, legs: M.legs.slice(), sets: M.sets.slice(), legNo: M.legNo };
}
// Lautstärke je nachdem, ob das Publikum für diese Seite ist
function cv(i, base = 1) { const tv = AM.tv; return tv.loud * base * (tv.fav === -1 ? 0.85 : tv.fav === i ? 1.1 : 0.55); }
function tvAfterVisit(ev, i, pre) {
  if (!pre || !tvCareer()) return;
  tvStart();
  const M = AM.M, tv = AM.tv, me = i === 0;
  const A = sur(M.p[i].name), O = sur(M.p[1 - i].name);
  const goal = tv.final ? 'den Titel' : 'den Sieg';
  let line = null, minor = false;
  const say = (k, o = {}) => { const prev = tv.lastK; tv.lastK = k; return k === prev && !['m180', 'req'].includes(k) ? null : pickLine(k, { A, O, ev: tv.ev, goal, ...o }); };
  if (ev.match) {
    line = me && tv.final ? say('title') : say('win');
    crowd('roar', cv(i, 1.1)); setTimeout(() => crowd('applause', cv(i)), 900);
  } else if (ev.nine) {
    line = say('nine'); crowd('roar', tv.loud * 1.2);
  } else if (pre.md && !ev.leg) {
    tv.md[i]++;
    line = tv.md[i] >= 2 ? say('mdN', { n: tv.md[i] }) : say('md1');
    crowd(tv.fav === 1 - i ? 'cheer' : 'ooh', cv(i, 0.9));
  } else if (ev.leg) {
    const co = ev.score;
    if (co === 170) line = say('co170');
    else if (co >= 150) line = say('co150', { n: co });
    else if (co >= 100) line = say('co100', { n: co });
    else if (ev.legDarts <= 12 && R.chance(0.7)) line = say('fast', { n: ev.legDarts });
    else if (i !== pre.starter && R.chance(0.7)) line = say('brk');
    crowd(co >= 100 ? 'roar' : 'applause', cv(i, co >= 100 ? 0.8 : 0.7));
    // Rückstand / Comeback
    const arr = M.fmt.sets ? M.sets : M.legs, prev = M.fmt.sets ? pre.sets : pre.legs;
    if (!ev.set || M.fmt.sets) {
      const dPrev = prev[1 - i] - prev[i];
      tv.down[i] = Math.max(tv.down[i], dPrev);
      if (!line && arr[i] === arr[1 - i] && tv.down[i] >= 2) { line = say('comeback'); tv.down[i] = 0; }
    }
    if (line) tvSay(line);
    line = null;
    if (!M.done && isDecider(M)) tvSay(say('decider'), 'Kommentar', 'hot');
    else if (M.legNo >= 4 && R.chance(0.2)) {
      const av = statAvg(M.stats[1]);
      if (av >= 98) tvSay(pickLine('form', { A: O, n: f1(av) }));
      else if (statAvg(M.stats[0]) >= 95) tvSay(pickLine('form', { A: sur(M.p[0].name), n: f1(statAvg(M.stats[0])) }));
    }
    tvBoardTick();
  } else if (ev.score === 180) {
    tv.n180[i]++;
    line = tv.n180[i] >= 3 ? say('m180n', { n: tv.n180[i] }) : say('m180');
    crowd('roar', cv(i));
  } else if (ev.score >= 140) {
    crowd('cheer', cv(i, 0.8));
    if (tv.quiet <= 0 && R.chance(0.35)) { line = say('ton', { n: ev.score }); minor = true; }
  } else if (ev.bust) {
    crowd('ooh', cv(i, 0.5));
    if (tv.quiet <= 0 && R.chance(0.5)) { line = say('bust'); minor = true; }
  } else if (ev.score >= 100) {
    if (R.chance(0.4)) crowd('cheer', cv(i, 0.45));
  } else if (ev.score <= 26 && tv.quiet <= 0 && R.chance(0.3)) { line = say('low', { n: ev.score }); minor = true; }
  // Neun-Darter in Reichweite
  if (!ev.leg && M.legDarts[i] === 6 && M.rem[i] <= 170 && canFinish(M.rem[i]) && !tv.nine[M.legNo + '_' + i]) {
    tv.nine[M.legNo + '_' + i] = 1;
    line = say('nineW', { n: M.rem[i] }); minor = false;
  }
  if (line) { tvSay(line); if (minor) tv.quiet = 2; }
  else tv.quiet--;
  // Matchdarts für den Spieler voraus?
  const nx = M.turn;
  if (!M.done && nx === 0 && onMatchDart(M, 0)) {
    const key = M.legNo + '_' + M.rem[0];
    if (!tv.req[M.legNo]) { tv.req[M.legNo] = key; tvSay(pickLine('req', { A: sur(M.p[0].name), n: M.rem[0], goal }), 'Kommentar', 'hot'); }
  }
}
function tvWalkon(players, ctx) {
  if (!isCareerCtx(ctx) || players.length !== 2 || players[0].team) return;
  const e = EV[ctx.type] || {};
  const loud = ctx.type === 'pub' || ctx.type === 'am' ? 0.2 : ctx.kind === 'qual' ? 0.2 : e.major ? 0.9 : isTv(ctx.type) ? 0.7 : 0.35;
  setTimeout(() => crowd('applause', loud), 400);
  const r = typeof rivalOf === 'function' ? rivalOf(ctx.oppId) : null;
  if (r && r.heat >= 45 && loud >= 0.5) setTimeout(() => crowd('boo', loud * 0.6), 2200);
  else if (loud >= 0.6) setTimeout(() => crowd('cheer', loud * 0.8), 1500);
}

/* ================= Andere Boards ================= */
function rankMap() { return Object.fromEntries(ranking().map((p, i) => [p.id, i + 1])); }
function dispAvg(x, side) { const v = side ? x.ab : x.aa; return x.user ? v : v * diffFactor(); }
function tvBoards(T) {
  if (!T || T.stage || !T.res || !T.res[T.round - 1]) return [];
  const out = [], rm = rankMap();
  T.res[T.round - 1].forEach((x, k) => {
    if (x.bye || x.user || x.w == null || x.a == null || x.b == null) return;
    const w = x.w, l = w === x.a ? x.b : x.a, W = P(w), L = P(l);
    const sw = w === x.a ? x.sa : x.sb, sl = w === x.a ? x.sb : x.sa;
    const rw = rm[w], rl = rm[l], av = Math.max(dispAvg(x, 0), dispAvg(x, 1));
    let score = 1, text = `${W.name} ${sw}–${sl} ${L.name}`;
    if (rl <= 16 && rw > rl + 25) { score = 30 - rl; text = `Sensation! ${W.name} (#${rw}) wirft die Nr. ${rl} ${L.name} raus – ${sw}–${sl}.`; }
    else if (av >= 100) { score = av - 90; text = `${W.name} schlägt ${L.name} ${sw}–${sl} mit Ø ${f1(av)}.`; }
    else if (rw <= 8) { score = 6; text = `Favorit ${W.name} setzt sich gegen ${L.name} durch (${sw}–${sl}).`; }
    else if (sl === sw - 1) score = 3;
    out.push({ s: score + Math.random(), t: `Board ${k + 1}: ${text}` });
  });
  return out.sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.t);
}
function tvBoardTick() {
  const tv = AM.tv;
  if (!tv.boards || tv.bi >= tv.boards.length || AM.M.done || R.chance(0.3)) return;
  tvSay(tv.boards[tv.bi++], 'Andere Boards', 'board');
}

/* ================= Rekordbuch ================= */
const RECS = [
  { k: 'avg', t: 'Höchster Match-Average', f: v => f1(v * diffFactor()) },
  { k: 'm180', t: 'Meiste 180er in einem Match' },
  { k: 's180', t: 'Meiste 180er in einer Saison' },
  { k: 'stitles', t: 'Meiste Titel in einer Saison' },
  { k: 'sprize', t: 'Höchstes Preisgeld einer Saison', f: v => shortMoney(v) },
  { k: 'streak', t: 'Längste Siegesserie', f: v => v + ' Matches' },
  { k: 'titles', t: 'Meiste Titel (Karriere)' },
  { k: 'majors', t: 'Meiste Major-Titel' },
  { k: 'wc', t: 'Meiste WM-Titel' },
  { k: 'nine', t: 'Meiste Neun-Darter (Karriere)' },
  { k: 'young', t: 'Jüngster Weltmeister', lo: true, f: v => v + ' Jahre' },
  { k: 'old', t: 'Ältester Weltmeister', f: v => v + ' Jahre' },
];
const RECK = Object.fromEntries(RECS.map(r => [r.k, r]));
function recs() {
  if (S.recs) return S.recs;
  // Erstbefüllung aus den vorhandenen Karrieredaten (auch für alte Spielstände)
  S.recs = {}; S.recsMe = S.recsMe || {};
  const y = seasonYear() - 1, act = S.players.filter(p => !p.user);
  const top = (key, f) => { const p = act.slice().sort((a, b) => f(b) - f(a))[0]; if (p && f(p) > 0) S.recs[key] = { v: f(p), id: p.id, n: p.name, y, c: 'vor deiner Zeit' }; };
  top('titles', p => p.titles || 0); top('majors', p => p.majors || 0); top('wc', p => p.wc || 0); top('nine', p => p.nineC || 0);
  return S.recs;
}
// Neuer Wert → Rekord? Ankündigen nur außerhalb der Hintergrund-Simulation
function recCheck(k, v, id, ctx, silent) {
  if (!S || v == null || !isFinite(v)) return;
  const R_ = recs(), def = RECK[k], cur = R_[k], p = P(id);
  if (!p) return;
  if (id === 0) { const me = S.recsMe || (S.recsMe = {}); if (me[k] == null || (def.lo ? v < me[k] : v > me[k])) me[k] = v; }
  const better = !cur || (def.lo ? v < cur.v : v > cur.v);
  if (!better) return;
  const holderChange = !cur || cur.id !== id;
  R_[k] = { v, id, n: p.name, y: seasonYear(), c: ctx || '' };
  if (silent || SILENT || !cur || !holderChange) return;
  const val = (def.f || String)(v), old = (def.f || String)(cur.v);
  const txt = `${p.user ? 'Du stellst' : p.name + ' stellt'} einen neuen Rekord auf: ${def.t} – ${val} (bisher ${old}, ${cur.n}).`;
  addNews(txt, p.user ? 'big' : 'info');
  paperAdd(p.user ? 120 : 45, p.user ? `Rekord! ${U().name} schreibt Geschichte` : `Neuer Rekord für ${p.name}`, `${def.t}: ${val}. Der alte Bestwert (${old}) von ${cur.n} ist Geschichte.`, 'rec');
  if (p.user) {
    S.recCount = (S.recCount || 0) + 1;
    if (typeof toast === 'function') setTimeout(() => toast(`Neuer Rekord<b>${esc(def.t)}: ${esc(val)}</b>`, 'ach'), 400);
    if (typeof feedPost === 'function') feedPost({ k: 'media', a: R.pick(MEDIA_OUTLETS), text: `REKORD! ${U().name} – ${def.t}: ${val}.`, boost: 1.5 });
  }
}
// aus trackStats/trackMatch (career.js): jedes Match, auch simulierte
function recMatch(id, st, avg) {
  const p = P(id); if (!p || !st) return;
  const ev = currentEvent();
  const w = p.user ? avg / diffFactor() : avg; // Weltmaßstab speichern
  if (st.darts >= 30) recCheck('avg', +w.toFixed(2), id, ev ? ev.name : '');
  if (st.s180) recCheck('m180', st.s180, id, ev ? ev.name : '');
  if (st.nine) recCheck('nine', p.nineC, id, ev ? ev.name : '');
}
function recStreak(id, won) {
  const p = P(id); if (!p) return;
  p.wst = won ? (p.wst || 0) + 1 : 0;
  if (p.wst >= 5) recCheck('streak', p.wst, id, '');
}
function recAfterTour(T, ev, silent) {
  const W = P(T.winner); if (!W || T.type === 'pl') return;
  recCheck('titles', W.titles, W.id, ev.name, silent);
  if (EV[T.type] && EV[T.type].major) recCheck('majors', W.majors, W.id, ev.name, silent);
  if (T.type === 'wc') {
    recCheck('wc', W.wc, W.id, ev.name, silent);
    if (W.age) { recCheck('young', W.age, W.id, ev.name, silent); recCheck('old', W.age, W.id, ev.name, silent); }
  }
  recCheck('stitles', W.titleList.filter(t => t.s === S.season).length, W.id, '', silent);
}
function recSeasonEnd(silent) {
  for (const p of activePlayers()) {
    if (p.s180) recCheck('s180', p.s180, p.id, '', silent);
    if (p.prize[0]) recCheck('sprize', p.prize[0], p.id, '', silent);
  }
}
function renderRecords() {
  const R_ = recs(), me = S.recsMe || {};
  modal(`<span class="kicker">Seit ${(S.baseYear || 2026)} · ${S.players.length} Spieler</span><h2>Rekordbuch</h2>
    <p class="hint nomt">Alle Bestwerte dieser Karriere-Welt – auch deine. Wer einen Rekord bricht, landet in der Zeitung.</p>
    <div class="list recbook">${RECS.map(d => {
      const r = R_[d.k], f = d.f || String;
      const mine = r && r.id === 0;
      return `<div class="li ${mine ? 'mine' : ''}"><div class="nmc"><b>${esc(d.t)}</b><small>${r ? `${esc(mine ? 'Du' : r.n)} · ${r.y}${r.c ? ' · ' + esc(r.c) : ''}` : 'noch offen'}${!mine && me[d.k] != null ? ` · Dein Bestwert: ${esc(f(me[d.k]))}` : ''}</small></div>
        <div class="val">${r ? esc(f(r.v)) : '–'}</div></div>`;
    }).join('')}</div>
    <button class="btn block" style="margin-top:14px" onclick="closeModal()">Schließen</button>`);
}

/* ================= Darts-Zeitung ================= */
const PAPER = 'Darts-Kurier';
function paper() { return S.paper || (S.paper = { draft: null, issues: [], snap: null }); }
function paperAdd(score, h, t, tag = '') {
  if (!S || SILENT) return;
  const Pp = paper(), ev = currentEvent();
  const kw = ev ? ev.kw : 52, y = seasonYear();
  if (!Pp.draft || Pp.draft.y !== y || Pp.draft.kw !== kw) {
    if (Pp.draft && Pp.draft.items.length) paperPublish();
    Pp.draft = { kw, y, items: [] };
  }
  Pp.draft.items.push({ s: score + Math.random(), h, t, tag });
}
function paperPublish() {
  const Pp = paper(), d = Pp.draft;
  if (!d || !d.items.length) { Pp.draft = null; return; }
  const items = d.items.sort((a, b) => b.s - a.s);
  // Ranglisten-Bewegung seit der letzten Ausgabe
  const rk = ranking().slice(0, 64), snap = Pp.snap || {};
  const moves = rk.map((p, i) => ({ p, r: i + 1, d: snap[p.id] ? snap[p.id] - (i + 1) : 0 }));
  const climber = moves.filter(m => m.r <= 32 && !m.p.user).sort((a, b) => b.d - a.d)[0];
  if (climber && climber.d >= 5) items.push({ s: 12, h: `${climber.p.name} klettert auf Platz ${climber.r}`, t: `${climber.d} Plätze nach oben in der Weltrangliste.`, tag: 'rank' });
  const mine = moves.find(m => m.p.user);
  if (mine && snap[0]) {
    const was = snap[0], now = mine.r;
    const mark = [64, 32, 16, 8, 4, 1].find(m => now <= m && was > m);
    if (mark) items.push({ s: 70, h: mark === 1 ? `${U().name} ist die neue Nummer 1!` : `${U().name} erstmals in den Top ${mark}`, t: `Von Platz ${was} auf Platz ${now} – der Aufstieg geht weiter.`, tag: 'me' });
  }
  items.sort((a, b) => b.s - a.s);
  const top8 = ranking().slice(0, 8).map((p, i) => ({ id: p.id, n: p.name, d: snap[p.id] ? snap[p.id] - (i + 1) : 0 }));
  const next = S.calendar.slice(S.evIdx).find(ev => isTv(ev.type) || (EV[ev.type] && EV[ev.type].major));
  let preview = null;
  if (next) {
    const fav = ranking().filter(p => !p.user).slice(0, 3).map(p => p.name);
    preview = `${next.name} in ${next.city || '–'} (KW ${next.kw}): Die Favoriten heißen ${fav.join(', ')}.${U().card ? ` Und ${sur(U().name)}?` : ''}`;
  }
  const num = paperNumber();
  Pp.issues.unshift({ kw: d.kw, y: d.y, lead: items[0], items: items.slice(1, 6), top8, preview, num, col: paperColumn(), read: false });
  if (Pp.issues.length > 15) Pp.issues.length = 15;
  Pp.snap = Object.fromEntries(rk.map((p, i) => [p.id, i + 1]));
  Pp.draft = null;
}
function paperNumber() {
  const act = activePlayers();
  const opts = [];
  const b180 = act.slice().sort((a, b) => (b.s180 || 0) - (a.s180 || 0))[0];
  if (b180 && b180.s180) opts.push({ v: b180.s180, t: `180er von ${b180.name} in dieser Saison – Bestwert auf der Tour.` });
  const u = U();
  if (u.sw + u.sl) opts.push({ v: `${u.sw}–${u.sl}`, t: `Deine Bilanz in dieser Saison.` });
  if (typeof fansOf === 'function') opts.push({ v: fmtFans(fansOf()), t: 'Menschen folgen dir inzwischen.' });
  return opts.length ? R.pick(opts) : null;
}
function paperColumn() {
  const P_ = S.pro || {}, u = U(), rk = oom(u) > 0 ? rankOf(0) : null;
  const c = [];
  if (P_.crisis) c.push(`Was ist los mit ${sur(u.name)}? Die Doppel sitzen nicht, die Körpersprache stimmt nicht. Eine Krise, die nur auf dem Board endet.`);
  if ((P_.form || 0) >= 4) c.push(`${sur(u.name)} ist in der Form seines Lebens. Wer soll diesen Spieler gerade stoppen?`);
  if (rk && rk <= 16) c.push(`Längst kein Außenseiter mehr: ${sur(u.name)} gehört zur Weltspitze. Jetzt zählen nur noch die großen Titel.`);
  if (rk && rk > 64) c.push(`Der Weg nach oben ist lang. ${sur(u.name)} muss auf der Tour Punkte sammeln – jede Woche zählt.`);
  if (!rk) c.push(`Ein neuer Name im Zirkus: ${u.name}. Noch kennt ihn kaum jemand – das kann sich schnell ändern.`);
  c.push(`Die Tour ist so ausgeglichen wie nie. An einem guten Tag schlägt hier jeder jeden.`);
  return R.pick(c.slice(0, 2));
}
// nach jedem Turnier (finishTour/finishWcup, nur nicht still)
function paperAfterTour(T, ev, userIn) {
  const W = P(T.winner);
  const e = EV[T.type] || {}, big = e.major ? 80 : isTv(T.type) ? 50 : 18;
  if (W) {
    if (W.user) paperAdd(big + 100, R.pick([`${U().name} triumphiert bei ${ev.name}`, `Titel! ${sur(U().name)} gewinnt ${ev.name}`, `Der Abend von ${U().name}`]), ev.final ? `Finale: ${ev.final}.` : `Der Titel geht an ${U().name}.`, 'me');
    else if (T.type !== 'pl') paperAdd(big, R.pick([`${W.name} gewinnt ${ev.name}`, `${sur(W.name)} holt ${ev.name}`, `${ev.name}: Der Titel geht an ${sur(W.name)}`]), ev.final ? `Im Finale: ${ev.final}.` : '', 'title');
  }
  if (userIn && T.winner !== 0 && T.elim && T.elim[0] != null && T.rounds) {
    const res = T.elim[0] === T.rounds ? 'im Finale' : 'in der Runde „' + roundName(T.rounds, T.elim[0]) + '“';
    paperAdd(e.major ? 40 : 15, `${sur(U().name)} scheitert ${res}`, `${ev.name} ist für ${U().name} vorbei.`, 'me');
  }
  // Größte Überraschung und bester Average des Turniers
  if (T.res && !T.stage) {
    let up = null, best = null;
    const rm = rankMap();
    T.res.flat().forEach(x => {
      if (!x || x.bye || x.w == null || x.a == null || x.b == null) return;
      const w = x.w, l = w === x.a ? x.b : x.a, rw = rm[w] || 999, rl = rm[l] || 999;
      if (rl <= 16 && rw - rl >= 30 && (!up || rw - rl > up.g)) up = { g: rw - rl, w, l, rw, rl };
      const av = Math.max(dispAvg(x, 0), dispAvg(x, 1)), who = dispAvg(x, 0) >= dispAvg(x, 1) ? x.a : x.b;
      if (!best || av > best.av) best = { av, who };
    });
    if (up && up.w !== 0) paperAdd(28, `Sensation bei ${ev.name}`, `Die Nummer ${up.rl} ${P(up.l).name} scheitert an ${P(up.w).name} (#${up.rw}).`, 'up');
    if (best && best.av >= 100) paperAdd(14, `Ø ${f1(best.av)}: ${P(best.who).user ? 'Du spielst' : sur(P(best.who).name) + ' spielt'} das Match der Woche`, `Höchster Average bei ${ev.name}.`, 'avg');
  }
}
function paperOnHub() {
  const Pp = paper(), d = Pp.draft, ev = currentEvent();
  if (d && (!ev || ev.kw !== d.kw || seasonYear() !== d.y)) {
    paperPublish();
    const x = Pp.issues[0];
    if (x && !x.read && x.kw === d.kw && x.y === d.y) setTimeout(() => toast(`${PAPER}: Die neue Ausgabe ist da`, 'ach'), 900);
  }
}
// Titelseite als Karte (Startseite und Darts-Welt)
function paperCardHTML(k = 0) {
  const is = (S.paper && S.paper.issues) || [];
  const x = is[k]; if (!x || !x.lead) return '';
  const more = (x.items || []).length;
  return `<button class="kurier ${x.read ? '' : 'new'}" onclick="showPaper(${k})">
    <div class="ku-mast"><span>Die Wochenzeitung der Tour</span><b>${PAPER}</b><div class="ku-date"><span>KW ${x.kw} · ${x.y}</span><span>${more + 1} Meldung${more ? 'en' : ''}</span></div></div>
    ${x.read ? '' : '<i class="ku-stamp">Neu</i>'}
    <h3>${esc(x.lead.h)}</h3>${x.lead.t ? `<p>${esc(x.lead.t)}</p>` : ''}
    <div class="ku-foot">${x.num ? `<span class="ku-num"><b>${esc(String(x.num.v))}</b>Zahl der Woche</span>` : '<span></span>'}<em>${x.read ? 'Nochmal lesen' : 'Jetzt lesen'} ›</em></div>
  </button>`;
}
function showPaper(k = 0) {
  const is = paper().issues, x = is[k];
  if (!x) return;
  x.read = true; save();
  modal(`<div class="paper">
    <div class="pp-mast"><span class="pp-tag">Die Wochenzeitung der Tour</span><b>${PAPER}</b><div class="pp-date"><span>Ausgabe KW ${x.kw}</span><span>${x.y}</span><span>Preis 1,80 €</span></div></div>
    <h2 class="pp-lead">${esc(x.lead.h)}</h2>${x.lead.t ? `<p class="pp-sub">${esc(x.lead.t)}</p>` : ''}
    ${x.items.length ? `<div class="pp-cols">${x.items.map(it => `<div class="pp-item"><b>${esc(it.h)}</b>${it.t ? `<p>${esc(it.t)}</p>` : ''}</div>`).join('')}</div>` : ''}
    ${x.col ? `<div class="pp-col"><span>Kommentar</span><p>${esc(x.col)}</p></div>` : ''}
    <div class="pp-row">
      ${x.num ? `<div class="pp-num"><span>Zahl der Woche</span><b>${esc(String(x.num.v))}</b><p>${esc(x.num.t)}</p></div>` : ''}
      <div class="pp-top"><span>Weltrangliste</span>${x.top8.map((p, i) => `<div class="${p.id === 0 ? 'me' : ''}"><i>${i + 1}</i>${esc(p.n)}${p.d ? `<em class="${p.d > 0 ? 'upc' : 'dnc'}">${p.d > 0 ? '▲' : '▼'}${Math.abs(p.d)}</em>` : ''}</div>`).join('')}</div>
    </div>
    ${x.preview ? `<div class="pp-col"><span>Vorschau</span><p>${esc(x.preview)}</p></div>` : ''}
    <div class="pp-nav">${k > 0 ? `<button onclick="showPaper(${k - 1})">‹ Neuere</button>` : '<span></span>'}<button class="pp-close" onclick="closeModal();renderHub()">Zuklappen</button>${k + 1 < is.length ? `<button onclick="showPaper(${k + 1})">Ältere ›</button>` : '<span></span>'}</div>
  </div>`);
}
function tvMoreHTML() {
  const is = (S.paper && S.paper.issues) || [];
  return `<div class="sec">${PAPER}<span>${is.length ? is.length + ' Ausgabe' + (is.length > 1 ? 'n' : '') : ''}</span></div>
    ${is.length ? paperCardHTML(0) + (is.length > 1 ? `<div class="ku-arch">${is.slice(1).map((x, i) => `<button onclick="showPaper(${i + 1})"><span>KW ${x.kw} · ${x.y}</span><b>${esc(x.lead.h)}</b></button>`).join('')}</div>` : '') : '<p class="hint">Die erste Ausgabe erscheint nach deinem ersten Turnier.</p>'}
    <div class="sec">Darts-Welt</div><div class="card">
    <button class="rowbtn" onclick="renderRecords()">${ic('trophy', 18)}<span>Rekordbuch</span><small>${RECS.length} Allzeit-Rekorde</small></button>
    <p class="hint">Kommentator und Publikum schaltest du unter Profil → Caller, Sound & Vibration ein oder aus.</p></div>`;
}

if (typeof ACHIEVEMENTS !== 'undefined') ACHIEVEMENTS.push(
  { id: 'tv_rec', t: 'Für die Geschichtsbücher', d: 'Stelle einen Allzeit-Rekord auf', c: s => (s.recCount || 0) >= 1 },
  { id: 'tv_rec3', t: 'Rekordjäger', d: 'Stelle drei Allzeit-Rekorde auf', c: s => (s.recCount || 0) >= 3 },
);
