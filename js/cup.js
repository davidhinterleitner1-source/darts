/* ============================================================
   DARTS APP – Turniermodus für den Spieleabend
   K.-o.-Baum oder Liga (jeder gegen jeden) mit 4–16 Spielern:
   Profile, Gäste und Bots. Spiele laufen über das normale X01,
   können aber auch von Hand eingetragen werden (fremdes Board).
   ============================================================ */

let CUPSET = null;   // Entwurf beim Anlegen
let cupView = null;  // 'table' | 'games' für die Liga

/* ---------------- Einstieg ---------------- */
function cupOpen() { if (APP.cup) return renderCup(); cupNewSetup(); }
function cupPlayRowHTML() {
  const C = APP.cup;
  if (!C) return `<button class="rowbtn" onclick="cupOpen()">${ic('trophy', 18)}<span>Turnier mit Freunden</span><small>K.-o. oder Liga, 4–16</small></button>`;
  const nx = cupOpenMatches(C)[0];
  const txt = C.done ? `Sieger: ${cupName(C, C.champ)}` : nx ? `Als Nächstes: ${cupName(C, nx.a)} – ${cupName(C, nx.b)}` : '';
  return `<button class="rowbtn on" onclick="cupOpen()">${ic('trophy', 18)}<span>${esc(C.name)}</span><small>${esc(txt)}</small></button>`;
}

/* ---------------- Anlegen ---------------- */
function cupNewSetup() {
  const last = APP.cupLast || {};
  const players = APP.profiles.slice(0, 8).map(p => ({ t: 'p', pid: p.pid }));
  while (players.length < 4) players.push({ t: 'g', name: `Gast ${players.length}` });
  CUPSET = { name: 'Spieleabend', type: last.type || 'ko', start: last.start || 501, to: last.to || 2, din: !!last.din, players };
  renderCupSetup();
}
function renderCupSetup() {
  const C = CUPSET, n = C.players.length;
  const chip = (cur, val, label, set) => `<button class="chip ${cur === val ? 'on' : ''}" onclick="${set}=${JSON.stringify(val).replace(/"/g, '&quot;')};renderCupSetup()">${label}</button>`;
  const slot = (pl, i) => {
    const opts = APP.profiles.map(p => `<option value="p:${p.pid}" ${pl.t === 'p' && pl.pid === p.pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')
      + `<option value="g" ${pl.t === 'g' ? 'selected' : ''}>Gast</option><option value="b" ${pl.t === 'b' ? 'selected' : ''}>Bot</option>`;
    const obj = pl.t === 'p' ? profile(pl.pid) : pl.t === 'b' ? { name: 'Bot', bot: true } : { name: pl.name || 'Gast' };
    let extra = '';
    if (pl.t === 'b') extra = `<div class="slot-x"><span class="small">Ø <b id="cba${i}">${pl.avg}</b></span><input type="range" min="25" max="110" value="${pl.avg}" oninput="CUPSET.players[${i}].avg=+this.value;$('#cba${i}').textContent=this.value"></div>`;
    if (pl.t === 'g') extra = `<div class="slot-x"><input maxlength="20" value="${esc(pl.name || '')}" placeholder="Name" oninput="CUPSET.players[${i}].name=this.value"></div>`;
    return `<div class="slot"><span class="slot-n">${i + 1}</span>${avatar(obj || { name: '?' }, 38)}<div class="slot-m">
      <select onchange="cupSetSlot(${i},this.value)">${opts}</select>${extra}</div>
      ${n > 4 ? `<button class="iconbtn ghost sm" onclick="CUPSET.players.splice(${i},1);renderCupSetup()">${ic('close', 16)}</button>` : ''}</div>`;
  };
  const games = C.type === 'ko' ? n - 1 : n * (n - 1) / 2;
  show(`<div class="page">
    <div class="pagehead"><button class="iconbtn" onclick="go('play')">${ic('back')}</button><div class="t"><span class="kicker">Spieleabend</span><h1>Neues Turnier</h1></div></div>
    <label class="nomt">Name</label><input maxlength="30" value="${esc(C.name)}" oninput="CUPSET.name=this.value">
    <div class="seg" style="margin-top:12px">${[['ko', 'K.-o.-System'], ['league', 'Liga']].map(([k, t]) => `<button class="${C.type === k ? 'on' : ''}" onclick="CUPSET.type='${k}';renderCupSetup()">${t}</button>`).join('')}</div>
    <p class="hint">${C.type === 'ko' ? 'Wer verliert, ist raus. Sind es nicht genau 4, 8 oder 16 Spieler, ziehen einzelne per Freilos direkt in die zweite Runde ein.' : 'Jeder spielt einmal gegen jeden. Sieg = 2 Punkte, danach zählt die Leg-Differenz.'}</p>
    <div class="sec">Spieler <span>${n} von 16 · ${games} Spiele</span></div>
    <div class="card">${C.players.map(slot).join('')}
      ${n < 16 ? `<button class="btn block sm" style="margin-top:10px" onclick="CUPSET.players.push({t:'g',name:'Gast '+CUPSET.players.length});renderCupSetup()">${ic('plus', 16)} Spieler hinzufügen</button>` : ''}</div>
    <div class="sec">Regeln</div>
    <div class="card">
      <label class="nomt">Startpunktzahl</label><div class="chips">${[301, 501, 701].map(v => chip(C.start, v, v, 'CUPSET.start')).join('')}</div>
      <label>Start</label><div class="chips">${chip(C.din, false, 'Straight In', 'CUPSET.din')}${chip(C.din, true, 'Double-In', 'CUPSET.din')}</div>
      <div class="stepper"><span>First to</span><button onclick="CUPSET.to=Math.max(1,CUPSET.to-1);renderCupSetup()">${ic('minus', 18)}</button><b>${C.to}</b><button onclick="CUPSET.to=Math.min(7,CUPSET.to+1);renderCupSetup()">${ic('plus', 18)}</button><span class="mut">Legs</span></div>
      ${C.type === 'ko' ? '<p class="hint">Halbfinale und Finale gehen ein Leg länger.</p>' : ''}
    </div>
    <button class="btn primary block lg" onclick="cupCreate()">Auslosen & starten</button>
  </div>`);
}
function cupSetSlot(i, v) {
  const pl = CUPSET.players[i];
  if (v === 'g') CUPSET.players[i] = { t: 'g', name: pl.t === 'g' && pl.name ? pl.name : `Gast ${i}` };
  else if (v === 'b') CUPSET.players[i] = { t: 'b', avg: pl.avg || 50 };
  else CUPSET.players[i] = { t: 'p', pid: +v.slice(2) };
  renderCupSetup();
}
function cupCreate() {
  const s = CUPSET;
  const pids = s.players.filter(p => p.t === 'p').map(p => p.pid);
  if (new Set(pids).size !== pids.length) return toast('Ein Profil kann nur einmal mitspielen');
  if (s.players.length < 4 || s.players.length > 16) return toast('4 bis 16 Spieler');
  if (s.players.every(p => p.t === 'b')) return toast('Mindestens ein Mensch muss mitspielen');
  let bots = 0;
  const players = s.players.map((pl, i) => {
    if (pl.t === 'p') return { t: 'p', pid: pl.pid, name: profile(pl.pid).name };
    if (pl.t === 'b') { bots++; return { t: 'b', avg: pl.avg, name: `Bot ${bots} (Ø ${pl.avg})` }; }
    return { t: 'g', name: (pl.name || '').trim() || `Gast ${i}` };
  });
  const names = players.map(p => p.name.toLowerCase());
  if (new Set(names).size !== names.length) return toast('Zwei Spieler heißen gleich – bitte umbenennen');
  APP.cupLast = { type: s.type, start: s.start, to: s.to, din: s.din };
  APP.cup = cupBuild({ name: (s.name || '').trim() || 'Spieleabend', type: s.type, start: s.start, to: s.to, din: s.din, players });
  saveApp();
  CUPSET = null; cupView = null;
  renderCup();
}

/* ---------------- Turnierbaum / Spielplan ---------------- */
// Bit-Umkehr: verteilt Freilose gleichmäßig über beide Hälften des Baums
function bitrev(k, bits) { let r = 0; for (let b = 0; b < bits; b++) if (k & (1 << b)) r |= 1 << (bits - 1 - b); return r; }
function cupBuild(base) {
  const C = Object.assign({ id: Date.now(), at: Date.now(), m: [], done: false, champ: null }, base);
  const n = C.players.length, order = R.shuffle([...Array(n).keys()]);
  if (C.type === 'ko') {
    const size = 2 ** Math.ceil(Math.log2(n)), pairs = size / 2, bits = Math.log2(pairs), byes = size - n;
    C.size = size; C.rounds = Math.log2(size);
    const byePairs = new Set(Array.from({ length: byes }, (_, k) => bitrev(k, bits)));
    let q = 0;
    for (let k = 0; k < pairs; k++) {
      const a = order[q++], b = byePairs.has(k) ? -1 : order[q++];
      C.m.push({ r: 0, k, a, b, w: null });
    }
    for (let r = 1; r < C.rounds; r++) for (let k = 0; k < size >> (r + 1); k++) C.m.push({ r, k, a: null, b: null, w: null });
    cupAdvance(C);
  } else {
    // Rundenturnier nach der Kreismethode
    const ids = order.slice(); if (ids.length % 2) ids.push(-1);
    const m = ids.length, days = m - 1;
    for (let d = 0; d < days; d++) {
      for (let k = 0; k < m / 2; k++) {
        const a = ids[k], b = ids[m - 1 - k];
        if (a >= 0 && b >= 0) C.m.push(d % 2 ? { r: d, a: b, b: a, w: null } : { r: d, a, b, w: null });
      }
      ids.splice(1, 0, ids.pop());
    }
    C.rounds = days;
  }
  return C;
}
function cupMatch(C, r, k) { return C.m.find(x => x.r === r && x.k === k); }
// Sieger in die nächste Runde schieben, Freilose auflösen, Ende erkennen
function cupAdvance(C) {
  if (C.type === 'ko') {
    for (const x of C.m) {
      if (x.r === 0 && x.b === -1 && x.w == null) { x.w = x.a; x.bye = true; }
      if (x.r > 0) {
        const pa = cupMatch(C, x.r - 1, 2 * x.k), pb = cupMatch(C, x.r - 1, 2 * x.k + 1);
        x.a = pa.w ?? null; x.b = pb.w ?? null;
      }
    }
    const fin = cupMatch(C, C.rounds - 1, 0);
    C.done = fin.w != null; C.champ = C.done ? fin.w : null;
  } else {
    C.done = C.m.every(x => x.w != null);
    C.champ = C.done ? cupTable(C)[0].i : null;
  }
}
function cupFmt(C, x) {
  const extra = C.type === 'ko' && x && C.rounds >= 2 && x.r >= C.rounds - 2 ? 1 : 0;
  const f = { legs: C.to + extra, sets: 0 };
  if (C.din) f.din = true;
  return f;
}
function cupRoundName(C, r) {
  if (C.type === 'league') return `Spieltag ${r + 1}`;
  const left = C.size >> r;
  return { 2: 'Finale', 4: 'Halbfinale', 8: 'Viertelfinale', 16: 'Achtelfinale' }[left] || `Runde ${r + 1}`;
}
function cupName(C, i) { return i == null ? 'offen' : i < 0 ? 'Freilos' : C.players[i]?.name || '?'; }
function cupOpenMatches(C) {
  const open = C.m.filter(x => x.w == null && x.a != null && x.b != null && x.a >= 0 && x.b >= 0);
  if (C.type === 'league' && open.length) { const r = Math.min(...open.map(x => x.r)); return open.filter(x => x.r === r).concat(open.filter(x => x.r !== r)); }
  return open;
}
function cupTable(C) {
  const T = C.players.map((p, i) => ({ i, pl: 0, w: 0, l: 0, lf: 0, la: 0, pts: 0, as: [] }));
  for (const x of C.m) {
    if (x.w == null || x.b < 0) continue;
    const A = T[x.a], B = T[x.b];
    A.pl++; B.pl++;
    A.lf += x.legs[0]; A.la += x.legs[1]; B.lf += x.legs[1]; B.la += x.legs[0];
    const W = x.w === x.a ? A : B, L = W === A ? B : A;
    W.w++; W.pts += 2; L.l++;
    if (x.avg) { if (x.avg[0]) A.as.push(x.avg[0]); if (x.avg[1]) B.as.push(x.avg[1]); }
  }
  // direkter Vergleich als letzter Entscheider
  const h2h = (a, b) => { const x = C.m.find(y => y.w != null && ((y.a === a.i && y.b === b.i) || (y.a === b.i && y.b === a.i))); return x ? (x.w === a.i ? -1 : 1) : 0; };
  return T.map(t => Object.assign(t, { diff: t.lf - t.la, avg: t.as.length ? t.as.reduce((a, b) => a + b, 0) / t.as.length : 0 }))
    .sort((a, b) => b.pts - a.pts || b.diff - a.diff || b.lf - a.lf || h2h(a, b));
}

/* ---------------- Spielen / Eintragen ---------------- */
function cupSide(pl) {
  if (pl.t === 'p') {
    const p = profile(pl.pid);
    if (p) return { pid: p.pid, name: p.name, nick: p.nick, country: p.country, photoKey: p.photoKey, walkon: p.walkon || '', walkonKey: 'walkon_p' + p.pid, walkonStart: p.walkonStart || 0 };
    return { name: pl.name };
  }
  if (pl.t === 'b') return { name: pl.name, bot: true, avg: pl.avg, dbl: 0 };
  return { name: pl.name };
}
function cupMatchSheet(mi) {
  const C = APP.cup, x = C.m[mi];
  if (!x || x.a == null || x.b == null || x.b < 0) return;
  const bothBots = C.players[x.a].t === 'b' && C.players[x.b].t === 'b';
  const played = x.w != null;
  modal(`<span class="kicker">${esc(cupRoundName(C, x.r))} · ${C.start} · ${fmtText(cupFmt(C, x))}</span>
    <h2>${esc(cupName(C, x.a))} – ${esc(cupName(C, x.b))}</h2>
    ${played ? `<p class="mut">Ergebnis: <b>${x.legs.join(':')}</b>${x.manual ? ' (eingetragen)' : x.sim ? ' (simuliert)' : ''}</p>` : ''}
    <div class="col" style="margin-top:12px">
      ${played ? (cupCanReset(C, x) ? `<button class="btn block" onclick="cupReset(${mi})">Ergebnis zurücksetzen</button>` : '<p class="hint">Das nächste Spiel dieses Siegers läuft schon – das Ergebnis bleibt.</p>')
      : bothBots ? `<button class="btn primary block" onclick="closeModal();cupSim(${mi})">Bot-Spiel simulieren</button>`
      : `<button class="btn primary block" onclick="closeModal();cupPlay(${mi})">In der App spielen</button>
         <button class="btn block" onclick="cupManual(${mi})">Ergebnis eintragen</button>`}
      <button class="btn ghost block" onclick="closeModal()">Schließen</button>
    </div>`);
}
function cupPlay(mi) {
  const C = APP.cup, x = C.m[mi];
  const fmt = cupFmt(C, x);
  beginMatch([cupSide(C.players[x.a]), cupSide(C.players[x.b])], fmt,
    { kind: 'local', cup: { id: C.id, mi }, title: C.name, sub: `${cupRoundName(C, x.r)} · ${C.start} · ${fmtText(fmt)}`, start: C.start });
}
function cupSim(mi, quiet) {
  const C = APP.cup, x = C.m[mi], A = C.players[x.a], B = C.players[x.b];
  const fmt = cupFmt(C, x);
  const M = simMatch(makeSkill(A.avg, 0), makeSkill(B.avg, 0), fmt);
  cupSetResult(C, x, M.winner === 0 ? x.a : x.b, M.legs.slice(), M.stats.map(s => +statAvg(s).toFixed(1)));
  x.sim = true;
  if (!quiet) { saveApp(); renderCup(); }
}
function cupSimAll() {
  const C = APP.cup;
  let k = 0, guard = 0;
  for (;;) {
    const x = cupOpenMatches(C).find(y => C.players[y.a].t === 'b' && C.players[y.b].t === 'b');
    if (!x || guard++ > 200) break;
    cupSim(C.m.indexOf(x), true); k++;
  }
  saveApp(); renderCup();
  if (k) toast(`${k} Bot-${k === 1 ? 'Spiel' : 'Spiele'} simuliert`);
}
function cupManual(mi) {
  const C = APP.cup, x = C.m[mi], need = cupFmt(C, x).legs;
  const v = [0, 0];
  const draw = () => modal(`<span class="kicker">Ergebnis eintragen · First to ${need}</span><h2>${esc(cupName(C, x.a))} – ${esc(cupName(C, x.b))}</h2>
    ${[0, 1].map(s => `<div class="stepper"><span>${esc(cupName(C, s ? x.b : x.a))}</span><button data-s="${s}" data-d="-1">${ic('minus', 18)}</button><b>${v[s]}</b><button data-s="${s}" data-d="1">${ic('plus', 18)}</button><span class="mut">Legs</span></div>`).join('')}
    <button class="btn primary block" style="margin-top:14px" id="cupok" ${(v[0] === need) !== (v[1] === need) ? '' : 'disabled'}>Speichern</button>
    <button class="btn ghost block" onclick="closeModal()">Abbrechen</button>`);
  const bind = () => {
    document.querySelectorAll('#modal [data-s]').forEach(b => b.onclick = () => { const s = +b.dataset.s; v[s] = clamp(v[s] + +b.dataset.d, 0, need); draw(); bind(); });
    $('#cupok').onclick = () => {
      cupSetResult(C, x, v[0] === need ? x.a : x.b, v.slice(), null);
      x.manual = true;
      closeModal(); saveApp(); renderCup();
    };
  };
  draw(); bind();
}
function cupSetResult(C, x, w, legs, avg) {
  Object.assign(x, { w, legs, avg, at: Date.now() });
  delete x.sim; delete x.manual;
  const wasDone = C.done;
  cupAdvance(C);
  if (C.done && !wasDone) C.cheer = true;
}
// Aus der App gespielt: Ergebnis kommt aus finishMatch
function cupMatchDone(ref, M) {
  const C = APP.cup;
  if (!C || C.id !== ref.id || !C.m[ref.mi] || C.m[ref.mi].w != null) return go('play');
  const x = C.m[ref.mi];
  cupSetResult(C, x, M.winner === 0 ? x.a : x.b, M.legs.slice(), M.stats.map(s => +statAvg(s).toFixed(1)));
  saveApp();
  renderCup();
}
function cupCanReset(C, x) {
  if (C.type === 'league') return true;
  const nx = cupMatch(C, x.r + 1, x.k >> 1);
  return !nx || nx.w == null;
}
function cupReset(mi) {
  const C = APP.cup, x = C.m[mi];
  if (!cupCanReset(C, x)) return;
  x.w = null; delete x.legs; delete x.avg; delete x.sim; delete x.manual;
  cupAdvance(C); saveApp(); closeModal(); renderCup();
}
function cupFinish() {
  const C = APP.cup;
  if (!C) return go('play');
  if (!C.done && !confirm('Turnier wirklich abbrechen? Der Spielstand geht verloren.')) return;
  if (C.done) {
    APP.cupHist = APP.cupHist || [];
    APP.cupHist.unshift({ at: C.at, name: C.name, type: C.type, n: C.players.length, champ: cupName(C, C.champ) });
    APP.cupHist.length = Math.min(APP.cupHist.length, 20);
  }
  APP.cup = null; saveApp(); go('play');
}

/* ---------------- Ansicht ---------------- */
function cupMatchCard(C, x) {
  const mi = C.m.indexOf(x);
  const row = (i, s) => `<div class="bm-p ${x.w != null && x.w === i ? 'w' : ''} ${i == null || i < 0 ? 'tbd' : ''}"><span>${esc(cupName(C, i))}</span><b>${x.legs ? x.legs[s] : ''}</b></div>`;
  const live = x.w == null && x.a != null && x.b != null && x.b >= 0;
  return `<div class="bm ${live ? 'live' : ''} ${x.bye ? 'bye' : ''}" ${x.a != null && x.b != null && x.b >= 0 ? `onclick="cupMatchSheet(${mi})"` : ''}>${row(x.a, 0)}${row(x.b, 1)}</div>`;
}
function cupBracketHTML(C) {
  let h = '<div class="bracket">';
  for (let r = 0; r < C.rounds; r++) {
    h += `<div class="bcol"><div class="bcol-h">${cupRoundName(C, r)}</div><div class="bcol-m">${C.m.filter(x => x.r === r).map(x => cupMatchCard(C, x)).join('')}</div></div>`;
  }
  return h + '</div>';
}
function cupTableHTML(C) {
  const T = cupTable(C);
  return `<table class="cup-table"><tr><th></th><th class="l">Spieler</th><th>Sp</th><th>S</th><th>Legs</th><th>+/−</th><th>Ø</th><th>Pkt</th></tr>
    ${T.map((t, k) => `<tr class="${C.done && k === 0 ? 'champ' : ''}"><td>${k + 1}</td><td class="l">${esc(C.players[t.i].name)}</td><td>${t.pl}</td><td>${t.w}</td><td>${t.lf}:${t.la}</td><td>${t.diff > 0 ? '+' : ''}${t.diff}</td><td>${t.avg ? f1(t.avg) : '–'}</td><td><b>${t.pts}</b></td></tr>`).join('')}</table>`;
}
function cupGamesHTML(C) {
  let h = '';
  for (let r = 0; r < C.rounds; r++) {
    const ms = C.m.filter(x => x.r === r);
    if (!ms.length) continue;
    h += `<div class="sec">${cupRoundName(C, r)}</div><div class="cup-games">${ms.map(x => cupMatchCard(C, x)).join('')}</div>`;
  }
  return h;
}
function renderCup() {
  const C = APP.cup;
  if (!C) return go('play');
  NAV = 'play';
  const open = cupOpenMatches(C);
  const botOpen = open.filter(x => C.players[x.a].t === 'b' && C.players[x.b].t === 'b').length;
  const played = C.m.filter(x => x.w != null && !x.bye).length, total = C.m.filter(x => !(x.r === 0 && x.b === -1)).length;
  const nx = open.find(x => !(C.players[x.a].t === 'b' && C.players[x.b].t === 'b'));
  let hero = '';
  if (C.done) {
    hero = `<div class="cup-champ">${typeof champCupSVG === 'function' ? `<div class="cup-trophy">${champCupSVG(62)}</div>` : ''}<span class="kicker">${C.type === 'ko' ? 'Turniersieger' : 'Meister'}</span>
      ${avatar(cupSide(C.players[C.champ]), 84, 'ring')}<h2>${esc(cupName(C, C.champ))}</h2>
      <button class="btn primary" onclick="cupFinish()">Turnier abschließen</button></div>`;
  } else if (nx) {
    hero = `<div class="card cup-next"><span class="kicker">Nächstes Spiel · ${esc(cupRoundName(C, nx.r))}</span>
      <div class="cup-vs"><b>${esc(cupName(C, nx.a))}</b><span>vs</span><b>${esc(cupName(C, nx.b))}</b></div>
      <div class="row"><button class="btn" onclick="cupManual(${C.m.indexOf(nx)})">Eintragen</button><button class="btn primary" onclick="cupPlay(${C.m.indexOf(nx)})">Spielen</button></div></div>`;
  }
  const view = C.type === 'league' ? (cupView || 'table') : 'tree';
  const body = C.type === 'ko' ? cupBracketHTML(C)
    : `<div class="seg" style="margin-top:6px">${[['table', 'Tabelle'], ['games', 'Spielplan']].map(([k, t]) => `<button class="${view === k ? 'on' : ''}" onclick="cupView='${k}';renderCup()">${t}</button>`).join('')}</div>
       ${view === 'table' ? cupTableHTML(C) : cupGamesHTML(C)}`;
  show(`<div class="page">
    <div class="pagehead"><button class="iconbtn" onclick="go('play')">${ic('back')}</button><div class="t"><span class="kicker">${C.type === 'ko' ? 'K.-o.-Turnier' : 'Liga'} · ${C.players.length} Spieler · ${C.start}</span><h1>${esc(C.name)}</h1></div></div>
    <div class="tr-prog cup-prog"><i style="width:${total ? (played / total * 100).toFixed(1) : 0}%"></i></div>
    <p class="small mut">${played} von ${total} Spielen gespielt${C.type === 'ko' ? ' · Spiel antippen zum Spielen oder Eintragen' : ''}</p>
    ${hero}
    ${botOpen ? `<button class="btn block sm" onclick="cupSimAll()">${ic('bot', 16)} ${botOpen === 1 ? 'Bot-Spiel' : botOpen + ' Bot-Spiele'} simulieren</button>` : ''}
    ${body}
    ${C.done ? '' : '<button class="btn ghost block" style="margin-top:18px" onclick="cupFinish()">Turnier abbrechen</button>'}
  </div>`);
  if (C.cheer) { delete C.cheer; saveApp(); setTimeout(() => { sfx('win'); confetti(); speak(`${cupName(C, C.champ)} wins the ${C.type === 'ko' ? 'tournament' : 'league'}!`); }, 300); }
}
