/* ============================================================
   DARTS APP – Trainingsspiele
   Around the Clock · Bob's 27 · Checkout-Leiter · Scoring · Doppel-Training
   Nachwuchs-Challenge · 121 mit Leben · Catch 40 · Doppel-Rundlauf
   ============================================================ */

let TR = null;          // laufendes Training
let TRundo = [];
let tinp = '';
let trainPid = null;    // für wen trainiert wird
let trTimer = null;     // Uhr für den Doppel-Rundlauf
const RACE_SECS = 180;

const DBL_ORDER = [20, 16, 8, 10, 12, 18, 4, 6, 14, 2, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
// Nachwuchs-Challenge: Shanghai 10–15 · 21 Doppel (je 1 Dart, in Dreiergruppen) · Shanghai 15–20
const JUNIOR_STEPS = [
  ...[10, 11, 12, 13, 14, 15].map(n => ({ sh: n })),
  ...[[1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15], [16, 17, 18], [19, 20, 25]].map(d => ({ dbl: d })),
  ...[15, 16, 17, 18, 19, 20].map(n => ({ sh: n })),
];
const MULT = ['–', 'S', 'D', 'T'];

/* ---------------- Auswahl ---------------- */
// Kategorie und Farbe je Übung, Reihenfolge in der Übersicht
const TR_CAT = { scoring: ['Scoring', 'c-red'], doubles: ['Doppel', 'c-green'], bobs: ['Doppel', 'c-green'], dblrace: ['Doppel', 'c-green'],
  checkout: ['Checkout', 'c-gold'], c121: ['Checkout', 'c-gold'], catch40: ['Checkout', 'c-gold'], coquiz: ['Wissen', 'c-gold'], atc: ['Allround', 'c-blue'], junior: ['Allround', 'c-blue'] };
function trCat(k) { return TR_CAT[k] || ['Übung', 'c-gray']; }
function trainingMenu() {
  const pid = trainPid ?? APP.main;
  trainPid = pid;
  const sel = APP.profiles.length > 1
    ? `<div class="sg-h">Wer trainiert?</div><div class="pchips">${APP.profiles.map(p => `<button class="${p.pid === pid ? 'on' : ''}" onclick="trainPid=${p.pid};go('train')">${avatar(p, 28)}${esc(firstName(p.name))}</button>`).join('')}</div>` : '';
  const recs = APP.records[pid] || {}, played = Object.values(recs).reduce((n, r) => n + (r.plays || 0), 0);
  const keys = Object.keys(TR_CAT).filter(k => TRAININGS[k]).concat(Object.keys(TRAININGS).filter(k => !TR_CAT[k]));
  const tiles = keys.map(k => {
    const t = TRAININGS[k], r = recs[k], [cat, col] = trCat(k);
    return `<button class="trt" onclick="trainSetup('${k}')"><div class="trt-top"><span class="trt-ic ${col}">${t.icon}</span><em>${cat}</em></div>
      <b>${t.name}</b><div class="trt-rec">${r && r.best != null ? `<strong>${fmtRec(k, r.best)}</strong><small>Rekord · ${r.plays}×</small>` : '<small>Noch nicht gespielt</small>'}</div></button>`;
  }).join('');
  return sel + (typeof planCardHTML === 'function' ? planCardHTML(pid) : '')
    + `<div class="sec">Übungen<span>${played ? played + '× trainiert' : keys.length + ' Übungen'}</span></div><div class="trg">${tiles}</div>`;
}
function fmtRec(game, v) {
  if (game === 'scoring') return f1(v);
  if (game === 'doubles') return f1(v) + '%';
  return v;
}
function trainSetup(game) {
  const t = TRAININGS[game];
  let opts = '';
  if (game === 'atc') opts = optSel('Variante', 'o_mode', [['1', 'Singles', 'ganzes Segment'], ['2', 'Doppel'], ['3', 'Triple']]);
  if (game === 'checkout') opts = optSel('Startziel', 'o_start', [['61', '61'], ['81', '81'], ['121', '121', 'Klassiker']], '121') + optSel('Versuche', 'o_att', [['10', '10'], ['20', '20'], ['30', '30']]);
  if (game === 'scoring') opts = optSel('Aufnahmen', 'o_vis', [['10', '10', '30 Darts'], ['20', '20', '60 Darts'], ['33', '33', '99 Darts']]);
  if (game === 'doubles') opts = optSel('Reihenfolge', 'o_ord', [['std', 'Beliebte', 'D20, D16, D8 …'], ['rnd', 'Zufällig'], ['seq', 'D1–D20', 'der Reihe nach']]);
  const how = {
    junior: 'Shanghai-Runden: 3 Darts auf die Zahl, Punkte = Zahl × Multiplikator, Single + Double + Triple in einer Runde = Shanghai (+100). Doppel-Runden: je ein Dart auf drei Doppel, jeder Treffer 50 Punkte.',
    c121: 'Du hast 3 Leben. Gecheckt: Ziel +1. Klappt es in höchstens 6 Darts, wird das neue Ziel dein Sicherungspunkt. Daneben: ein Leben weg, zurück zum Sicherungspunkt.',
    catch40: '40 Ziele, je 2 Aufnahmen. Höchstens 120 Punkte. Überwerfen beendet die Aufnahme.',
    dblrace: `Pro Dart tippen: Treffer oder daneben. Die Uhr läuft ${RACE_SECS / 60} Minuten ab dem Start.`,
  }[game];
  if (how) opts += `<div class="sg-tip flat trs-how">${sgIc('info', 'c-gray')}<p>${how}</p></div>`;
  const r = APP.records[trainPid]?.[game], [cat, col] = trCat(game);
  modal(`<div class="trs-head"><span class="trt-ic lg ${col}">${t.icon}</span><div><span class="kicker">${cat} · Training</span><h2>${t.name}</h2></div></div>
    <p class="trs-desc">${t.desc}</p>
    ${opts}
    <div class="trs-rec">${r && r.best != null ? `<div><b>${fmtRec(game, r.best)}</b><span>Rekord</span></div><div><b>${r.plays}×</b><span>gespielt</span></div><div><b>${r.last != null ? fmtRec(game, r.last) : '–'}</b><span>zuletzt</span></div>` : `<p>${ic('trophy', 16)} Noch kein Rekord – leg los!</p>`}</div>
    <button class="btn primary block lg" onclick="startTraining('${game}')">${ic('play', 18)} Training starten</button>`);
}
function optSel(label, id, opts, def) {
  const cur = def ?? opts[0][0];
  return `<div class="trs-opt"><span class="su-l">${label}</span><input type="hidden" id="${id}" value="${cur}"><div class="sg-seg">${opts.map(([v, t, sub]) => `<button type="button" class="${v === cur ? 'on' : ''}" onclick="$('#${id}').value='${v}';this.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===this))"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div></div>`;
}
function startTraining(game) {
  const val = id => $('#' + id)?.value;
  TR = { game, pid: trainPid, darts: 0, log: [] };
  if (game === 'atc') Object.assign(TR, { mode: +val('o_mode'), idx: 0 });
  if (game === 'bobs') Object.assign(TR, { round: 0, score: 27, hits: 0 });
  if (game === 'checkout') { const s = +val('o_start'); Object.assign(TR, { startT: s, target: s, rem: s, visit: 0, attempt: 1, total: +val('o_att'), succ: 0, best: 0 }); }
  if (game === 'scoring') Object.assign(TR, { total: +val('o_vis'), visits: [] });
  if (game === 'doubles') {
    const o = val('o_ord');
    const list = o === 'seq' ? Array.from({ length: 20 }, (_, i) => i + 1) : o === 'rnd' ? R.shuffle(DBL_ORDER.slice()) : DBL_ORDER.slice();
    Object.assign(TR, { list, idx: 0, hits: 0, per: {} });
  }
  if (game === 'junior') Object.assign(TR, { step: 0, score: 0, cur: [], sh: 0, dblHits: 0, rounds: [] });
  if (game === 'c121') Object.assign(TR, { target: 121, floor: 121, rem: 121, visit: 0, lives: 3, succ: 0, best: 0 });
  if (game === 'catch40') Object.assign(TR, { idx: 0, rem: 61, visit: 0, pts: 0, per: [0, 0, 0, 0] });
  if (game === 'coquiz') Object.assign(TR, quizNew());
  if (game === 'dblrace') Object.assign(TR, { list: [...Array.from({ length: 20 }, (_, i) => i + 1), 25], idx: 0, hits: 0, endAt: Date.now() + RACE_SECS * 1000 });
  TRundo = []; tinp = '';
  closeModal();
  renderTraining();
}

/* ---------------- Anzeige ---------------- */
function trTarget() {
  const T = TR;
  if (T.game === 'atc') { const pre = T.mode === 2 ? 'D' : T.mode === 3 ? 'T' : ''; return T.idx >= 20 ? 'Bull' : pre + (T.idx + 1); }
  if (T.game === 'bobs') return T.round >= 20 ? 'Bull' : 'D' + (T.round + 1);
  if (T.game === 'doubles') return 'D' + T.list[T.idx];
  if (T.game === 'checkout' || T.game === 'c121' || T.game === 'catch40') return T.rem;
  if (T.game === 'junior') { const st = JUNIOR_STEPS[T.step]; return st.sh ? String(st.sh) : st.dbl.map(d => d === 25 ? 'Bull' : 'D' + d).join(' · '); }
  if (T.game === 'dblrace') return T.list[T.idx] === 25 ? 'Bull' : 'D' + T.list[T.idx];
  return 'T20';
}
function renderTraining() {
  const T = TR, t = TRAININGS[T.game];
  if (T.game === 'coquiz') return quizRender();
  let info = '', input = '', prog = 0;
  if (T.game === 'atc') {
    prog = T.idx / 21;
    info = stats3(['Darts', T.darts], ['Treffer', T.idx], ['Quote', T.darts ? pct(T.idx, T.darts) : '–']);
    input = hitButtons(Math.min(3, 21 - T.idx), 'Wie viele Ziele hast du in dieser Aufnahme getroffen?');
  } else if (T.game === 'bobs') {
    prog = T.round / 21;
    info = stats3(['Punkte', T.score], ['Treffer', T.hits], ['Runde', `${T.round + 1}/21`]);
    input = hitButtons(3, `Treffer auf ${trTarget()} (je ${T.round >= 20 ? 50 : 2 * (T.round + 1)} Punkte)`);
  } else if (T.game === 'doubles') {
    prog = T.idx / T.list.length;
    info = stats3(['Treffer', T.hits], ['Darts', T.darts], ['Quote', T.darts ? pct(T.hits, T.darts) : '–']);
    const tip = T.tips && T.tips[T.list[T.idx]];   // Training aus der Streuung: Hinweis zum Zielpunkt
    input = hitButtons(3, tip ? `Tipp: ${esc(tip)}` : 'Wie viele Darts hast du ins Doppel gesetzt?');
  } else if (T.game === 'checkout') {
    prog = (T.attempt - 1) / T.total;
    info = stats3(['Ziel', T.target], ['Geschafft', `${T.succ}/${T.attempt - 1}`], ['Aufnahme', `${T.visit + 1}/3`]);
    input = trainPad(checkoutText(T.rem) || 'Kein Finish möglich');
  } else if (T.game === 'scoring') {
    prog = T.visits.length / T.total;
    const sum = T.visits.reduce((a, b) => a + b, 0);
    info = stats3(['Average', f1(T.visits.length ? sum / T.visits.length : 0)], ['Aufnahme', `${Math.min(T.visits.length + 1, T.total)}/${T.total}`], ['Höchste', T.visits.length ? Math.max(...T.visits) : '–']);
    input = trainPad('Auf T20 – nur Punkte zählen');
  } else if (T.game === 'junior') {
    const st = JUNIOR_STEPS[T.step];
    prog = T.step / JUNIOR_STEPS.length;
    info = stats3(['Punkte', T.score], ['Shanghai', T.sh], ['Runde', `${T.step + 1}/${JUNIOR_STEPS.length}`]);
    input = st.sh ? dartButtons(st.sh) : hitButtons(3, 'Ein Dart pro Doppel – wie viele hast du getroffen? (je 50 Punkte)');
  } else if (T.game === 'c121') {
    prog = Math.min(1, (3 - T.lives) / 3);
    info = stats3(['Ziel', T.target], ['Leben', '♥'.repeat(T.lives) + '<span class="mut">' + '♥'.repeat(3 - T.lives) + '</span>'], ['Sicher', T.floor]);
    input = trainPad(checkoutText(T.rem) || 'Kein Finish möglich');
  } else if (T.game === 'catch40') {
    prog = T.idx / 40;
    info = stats3(['Punkte', T.pts], ['Ziel', `${T.idx + 1}/40`], ['Aufnahme', `${T.visit + 1}/2`]);
    input = trainPad(checkoutText(T.rem) || 'Kein Finish möglich');
  } else if (T.game === 'dblrace') {
    prog = T.idx / T.list.length;
    info = stats3(['Ziele', `${T.idx}/21`], ['Darts', T.darts], ['Quote', T.darts ? pct(T.idx, T.darts) : '–']);
    input = `<div class="input"><p class="center small mut" style="margin:2px 0 10px">Jeden Dart einzeln tippen</p>
      <div class="race-btns"><button onclick="trRace(0)">Daneben</button><button class="h" onclick="trRace(1)">Treffer</button></div></div>`;
  }
  const big = T.game === 'checkout' ? `<div class="tr-big">${T.rem}</div><div class="tr-sub">Versuch ${T.attempt}/${T.total}</div>`
    : T.game === 'c121' ? `<div class="tr-big">${T.rem}</div><div class="tr-sub">Ziel ${T.target} · Aufnahme ${T.visit + 1}/3</div>`
    : T.game === 'catch40' ? `<div class="tr-big">${T.rem}</div><div class="tr-sub">Ziel ${61 + T.idx}</div>`
    : T.game === 'junior' ? `<div class="tr-big ${JUNIOR_STEPS[T.step].sh ? '' : 'mid'}">${trTarget()}</div><div class="tr-sub">${JUNIOR_STEPS[T.step].sh ? 'Shanghai' + (T.cur.length ? ' · ' + T.cur.map(m => MULT[m]).join(' ') : '') : 'Doppel'}</div>`
    : T.game === 'dblrace' ? `<div class="tr-big">${trTarget()}</div><div class="tr-sub tr-clock" id="trclock">${raceClock()}</div>`
    : T.game === 'scoring' ? `<div class="tr-big">${T.visits.length ? T.visits[T.visits.length - 1] : '–'}</div><div class="tr-sub">letzte Aufnahme</div>`
    : `<div class="tr-big">${trTarget()}</div><div class="tr-sub">Ziel</div>`;
  const pname_ = profile(T.pid)?.name || '', rec = APP.records[T.pid]?.[T.game];
  show(`<div class="match">
    <div class="mhead"><button onclick="quitTraining()">${ic('close')}</button><div class="t"><b>${t.name}</b><span>${esc(pname_)}</span></div>
      ${typeof camBtn === 'function' ? camBtn() : ''}${voiceBtn()}<button onclick="trUndo()" ${TRundo.length ? '' : 'disabled'}>${ic('undo')}</button></div>
    <div class="tr-prog"><i style="width:${(prog * 100).toFixed(1)}%"></i></div>
    <div class="tr-stage">${big}${rec && rec.best != null ? `<span class="tr-pb">${ic('trophy', 13)} Rekord ${fmtRec(T.game, rec.best)}</span>` : ''}</div>
    <div class="pad-x">${info}</div>
    ${typeof camTrainStrip === 'function' ? camTrainStrip() : ''}${input}
  </div>`);
  if (T.game === 'dblrace' && !trTimer) trTimer = setInterval(raceTick, 250);
}
function dartButtons(n) {
  const T = TR;
  return `<div class="input"><p class="center small mut" style="margin:2px 0 10px">Dart ${T.cur.length + 1} von 3 auf die ${n}</p>
    <div class="hits">${[0, 1, 2, 3].map(m => `<button class="${m ? 'h' : ''}" onclick="trDart(${m})">${MULT[m]}</button>`).join('')}</div></div>`;
}
function raceLeft() { return Math.max(0, TR.endAt - Date.now()); }
function raceClock() { const s = Math.ceil(raceLeft() / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} übrig`; }
function raceTick() {
  if (!TR || TR.game !== 'dblrace' || TR.done) return stopRace();
  const el = $('#trclock');
  if (el) { el.textContent = raceClock(); el.classList.toggle('low', raceLeft() < 20000); }
  if (raceLeft() <= 0) { stopRace(); speak('Time!'); trainDone(); }
}
function stopRace() { if (trTimer) clearInterval(trTimer); trTimer = null; }
function stats3(...a) { return `<div class="stat-grid">${a.map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('')}</div>`; }
function hitButtons(max, label) {
  return `<div class="input"><p class="center small mut" style="margin:2px 0 10px">${label}</p>
    <div class="hits">${[0, 1, 2, 3].map(h => `<button ${h > max ? 'disabled' : ''} class="${h ? 'h' : ''}" onclick="trHits(${h})">${h}</button>`).join('')}</div></div>`;
}
function trainPad(hint) {
  const quick = [26, 41, 45, 60, 81, 85, 100, 121, 140, 180].map(v => `<button class="${v >= 100 ? 't' : ''}" onclick="trScore(${v})">${v}</button>`).join('');
  return `<div class="input">
    <div class="disp"><div class="v ${tinp ? '' : 'ph'}" id="tdisp">${tinp || 'Score'}</div></div>
    <p class="padhint">${esc(hint)}</p>
    <div class="quick q5">${quick}</div>
    <div class="keys">
      <button onclick="tPress(1)">1</button><button onclick="tPress(2)">2</button><button onclick="tPress(3)">3</button><button class="fn" onclick="tinp=tinp.slice(0,-1);tUpd()">Löschen</button>
      <button onclick="tPress(4)">4</button><button onclick="tPress(5)">5</button><button onclick="tPress(6)">6</button><button class="ok" onclick="tinp===''?toast('Bitte Score eingeben'):trScore(+tinp)">OK</button>
      <button onclick="tPress(7)">7</button><button onclick="tPress(8)">8</button><button onclick="tPress(9)">9</button>
      <button class="fn redk" onclick="trScore(0)">0 / Bust</button><button onclick="tPress(0)">0</button>
      ${['checkout', 'c121', 'catch40'].includes(TR.game) ? `<button class="fn co" onclick="trScore(TR.rem)">Check</button>` : '<button class="fn" disabled></button>'}
    </div></div>`;
}
function tPress(d) { const n = String(+(tinp + d)); if (+n > 180) return; tinp = n; sfx('tick'); tUpd(); }
function tUpd() { const d = $('#tdisp'); if (d) { d.textContent = tinp || 'Score'; d.classList.toggle('ph', !tinp); } }
function trSnap() { TRundo.push(JSON.stringify(TR)); if (TRundo.length > 40) TRundo.shift(); }
function trUndo() { if (!TRundo.length || !TR || TR.done) return; TR = JSON.parse(TRundo.pop()); tinp = ''; if (typeof CAM !== 'undefined') CAM.tv = []; renderTraining(); }
function quitTraining() {
  if (TR && (TR.darts > 0 || TR.visits?.length || TR.cur?.length) && !confirm('Training abbrechen? Es wird nicht gewertet.')) return;
  stopRace(); TR = null; if (typeof CAM !== 'undefined') CAM.tv = []; go('train');
}

/* ---------------- Spracheingabe ---------------- */
function trainingVoice(text) {
  if (!TR || !$('#modal').classList.contains('hidden')) return false;
  const cmd = voiceCmd(text);
  if (cmd === 'undo') { trUndo(); return true; }
  if (TR.game === 'dblrace') { if (cmd === 'zero') { trRace(0); return true; } const n = deNum(text); if (n === 0 || n === 1) { trRace(n); return true; } return false; }
  if (TR.game === 'junior' && JUNIOR_STEPS[TR.step].sh) return false;
  const hitGame = ['atc', 'bobs', 'doubles', 'junior'].includes(TR.game);
  if (!hitGame && cmd === 'check' && ['checkout', 'c121', 'catch40'].includes(TR.game)) { trScore(TR.rem); return true; }
  if (cmd === 'zero') { hitGame ? trHits(0) : trScore(0); return true; }
  const n = deNum(text);
  if (n == null) return false;
  if (hitGame) { if (n > 3) return false; trHits(n); return true; }
  if (n > 180) return false;
  trScore(n);
  return true;
}

/* ---------------- Logik ---------------- */
function trHits(h) {
  const T = TR; if (!T || T.done) return; trSnap(); sfx('dart');
  if (T.game === 'atc') {
    const left = 21 - T.idx;
    if (h >= left) {
      if (h < 3 || left < 3) {
        // Ende: mit welchem Dart wurde das letzte Ziel getroffen?
        const opts = [1, 2, 3].filter(d => d >= left).map(d => ({ l: d, v: d, cls: 'primary' }));
        if (opts.length === 1) { T.darts += opts[0].v; T.idx = 21; return trainDone(); }
        return ask('Geschafft', 'Mit dem wievielten Dart dieser Aufnahme hast du Bull getroffen?', opts, d => { T.darts += d; T.idx = 21; trainDone(); }, false);
      }
      T.darts += 3; T.idx = 21; return trainDone();
    }
    T.darts += 3; T.idx += h;
  } else if (T.game === 'bobs') {
    const val = T.round >= 20 ? 50 : 2 * (T.round + 1);
    T.darts += 3; T.hits += h;
    T.score += h ? h * val : -val;
    T.log.push(h);
    if (T.score < 0) { speak('Game over'); return trainDone(); }
    T.round++;
    if (T.round > 20) return trainDone();
  } else if (T.game === 'doubles') {
    const d = T.list[T.idx];
    T.darts += 3; T.hits += h; T.per[d] = (T.per[d] || 0) + h;
    T.idx++;
    if (T.idx >= T.list.length) return trainDone();
  } else if (T.game === 'junior') {
    T.darts += 3; T.dblHits += h; T.score += h * 50;
    T.rounds.push(h * 50);
    if (h === 3) banner('150', '', 900);
    return juniorNext();
  }
  renderTraining();
}
function trDart(m) {
  if (!TR || TR.done) return;
  const T = TR, st = JUNIOR_STEPS[T.step]; trSnap(); sfx('dart');
  T.cur.push(m); T.darts++;
  if (T.cur.length < 3) return renderTraining();
  let pts = st.sh * T.cur.reduce((a, b) => a + b, 0);
  if ([1, 2, 3].every(x => T.cur.includes(x))) { pts += 100; T.sh++; banner('Shanghai<small>+100</small>', 'max', 1100); speak('Shanghai!'); }
  T.score += pts; T.rounds.push(pts); T.cur = [];
  juniorNext();
}
function juniorNext() {
  TR.step++;
  if (TR.step >= JUNIOR_STEPS.length) return trainDone();
  renderTraining();
}
function trRace(hit) {
  const T = TR; if (!T || T.done) return;
  if (raceLeft() <= 0) return raceTick();
  trSnap(); sfx('dart'); haptic('tap');
  T.darts++;
  if (hit) {
    T.idx++; T.hits++;
    if (T.idx >= T.list.length) { T.timeUsed = RACE_SECS * 1000 - raceLeft(); stopRace(); return trainDone(); }
  }
  renderTraining();
}
function trScore(v) {
  const T = TR; if (!T || T.done) return;
  if (v > 180 || IMPOSSIBLE_VISITS.has(v)) { toast(`${v} ist nicht möglich`); tinp = ''; tUpd(); return; }
  trSnap(); tinp = ''; sfx('dart');
  if (T.game === 'scoring') {
    T.visits.push(v); T.darts += 3;
    speak(v === 180 ? 'One hundred and eighty!' : v === 0 ? 'No score' : String(v));
    if (v === 180) banner('180', 'max', 1100);
    if (T.visits.length >= T.total) return trainDone();
    return renderTraining();
  }
  if (T.game === 'checkout') {
    T.darts += 3;
    const ok = v === T.rem && canFinish(T.rem);
    const bust = !ok && (v > T.rem || T.rem - v === 1 || v === T.rem);
    if (ok) {
      T.succ++; T.best = Math.max(T.best, T.target);
      banner(`${T.target}<small>gecheckt</small>`, '', 1100); speak('Game shot!');
      T.log.push({ t: T.target, ok: true });
      T.target++; return nextAttempt();
    }
    if (!bust) T.rem -= v; else toast('Bust!');
    T.visit++;
    if (T.visit >= 3) {
      T.log.push({ t: T.target, ok: false });
      T.target = Math.max(T.startT, T.target - 1);
      return nextAttempt();
    }
    return renderTraining();
  }
  if (T.game === 'c121' || T.game === 'catch40') {
    T.darts += 3;
    const ok = v === T.rem && canFinish(T.rem);
    const bust = !ok && (v > T.rem || T.rem - v === 1 || v === T.rem);
    if (T.game === 'c121') {
      if (ok) {
        T.succ++; T.best = Math.max(T.best, T.target);
        const safe = T.visit <= 1;
        banner(`${T.target}<small>${safe ? 'gesichert' : 'gecheckt'}</small>`, '', 1100); speak('Game shot!');
        T.log.push({ t: T.target, ok: true });
        T.target++; if (safe) T.floor = T.target;
        T.visit = 0; T.rem = T.target; return renderTraining();
      }
      if (!bust) T.rem -= v; else toast('Bust!');
      T.visit++;
      if (T.visit >= 3) {
        T.log.push({ t: T.target, ok: false });
        T.lives--;
        if (T.lives <= 0) { speak('Game over'); return trainDone(); }
        toast(`Ein Leben weg – zurück auf ${T.floor}`);
        T.target = T.floor; T.visit = 0; T.rem = T.target;
      }
      return renderTraining();
    }
    // Catch 40
    if (ok) {
      const finish = d => { T.pts += d; T.per[d]++; T.log.push({ t: 61 + T.idx, p: d }); banner(`+${d}<small>${61 + T.idx}</small>`, '', 900); catchNext(); };
      if (T.visit === 1) return finish(1);
      if (!checkoutRoute(T.rem, 2)) return finish(2);
      return ask('Gecheckt', 'Mit wie vielen Darts?', [{ l: '2 Darts · 3 Punkte', v: 3, cls: 'primary' }, { l: '3 Darts · 2 Punkte', v: 2 }], finish, false);
    }
    if (!bust) T.rem -= v; else toast('Bust!');
    T.visit++;
    if (T.visit >= 2) { T.per[0]++; T.log.push({ t: 61 + T.idx, p: 0 }); return catchNext(); }
    return renderTraining();
  }
}
function catchNext() {
  const T = TR;
  T.idx++; T.visit = 0;
  if (T.idx >= 40) return trainDone();
  T.rem = 61 + T.idx;
  renderTraining();
}
function nextAttempt() {
  const T = TR;
  T.attempt++; T.visit = 0;
  if (T.attempt > T.total) return trainDone();
  T.rem = T.target;
  renderTraining();
}

/* ---------------- Ergebnis ---------------- */
function fmtSecs(s) { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function trainDone() {
  const T = TR, t = TRAININGS[T.game];
  if (!T || T.recorded) return; // nie doppelt werten
  T.recorded = true; T.done = true; stopRace();
  let value, lines = [];
  if (T.game === 'atc') { value = T.darts; lines = [['Darts', T.darts], ['Trefferquote', pct(21, T.darts)]]; }
  if (T.game === 'bobs') { value = Math.max(0, T.score); lines = [['Punkte', T.score < 0 ? `${T.score} (raus)` : T.score], ['Runden', `${Math.min(T.round + 1, 21)}/21`], ['Treffer', `${T.hits} (${pct(T.hits, T.darts)})`]]; }
  if (T.game === 'doubles') {
    value = +(T.hits / T.darts * 100).toFixed(1);
    const best = Object.entries(T.per).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d, h]) => `D${d} (${h})`).join(', ');
    lines = [['Trefferquote', value + '%'], ['Treffer', `${T.hits}/${T.darts}`], ['Beste Doppel', best || '–']];
  }
  if (T.game === 'coquiz') { value = T.ok; lines = [['Richtig', `${T.ok}/${T.qs.length}`], ['Fragen', T.qs.map((q, i) => T.ans[i] === q.right ? '✓' : '✗').join(' ')]]; }
  if (T.game === 'checkout') { value = T.best; lines = [['Höchstes Finish', T.best || '–'], ['Geschafft', `${T.succ}/${T.total}`], ['Endstand Ziel', T.target]]; }
  if (T.game === 'scoring') {
    const sum = T.visits.reduce((a, b) => a + b, 0); value = +(sum / T.visits.length).toFixed(2);
    lines = [['Average', f1(value)], ['100+', T.visits.filter(v => v >= 100 && v < 140).length], ['140+', T.visits.filter(v => v >= 140 && v < 180).length], ['180er', T.visits.filter(v => v === 180).length]];
  }
  if (T.game === 'junior') {
    value = T.score;
    const sh1 = T.rounds.slice(0, 6).reduce((a, b) => a + b, 0), dbl = T.rounds.slice(6, 13).reduce((a, b) => a + b, 0), sh2 = T.rounds.slice(13).reduce((a, b) => a + b, 0);
    lines = [['Punkte', T.score], ['Shanghai 10–15', sh1], ['Doppel', `${dbl} (${T.dblHits}/21)`], ['Shanghai 15–20', sh2], ['Shanghais', T.sh]];
  }
  if (T.game === 'c121') { value = T.succ; lines = [['Checkouts', T.succ], ['Höchstes Finish', T.best || '–'], ['Sicherungspunkt', T.floor]]; }
  if (T.game === 'catch40') { value = T.pts; lines = [['Punkte', `${T.pts}/120`], ['In 2 Darts', T.per[3]], ['In 3 Darts', T.per[2]], ['In 4–6 Darts', T.per[1]], ['Nicht gecheckt', T.per[0]]]; }
  if (T.game === 'dblrace') {
    stopRace(); T.done = true;
    value = T.idx;
    lines = [['Ziele', `${T.idx}/21`], ['Darts', T.darts], ['Quote', T.darts ? pct(T.idx, T.darts) : '–']];
    if (T.idx >= 21) lines.push(['Zeit', fmtSecs(T.timeUsed / 1000)]);
  }
  const prev = APP.records[T.pid]?.[T.game]?.best;
  const isBest = recordTraining(T.pid, T.game, value, lines.map(l => l.join(': ')).join(' · '));
  if (T.pid != null && T.game === 'scoring' && typeof S !== 'undefined' && S && T.pid === APP.main) { /* Scoring-Average nicht in Match-Form einrechnen */ }
  if (isBest) { sfx('win'); confetti(); }
  const [cat, col] = trCat(T.game);
  modal(`<div class="trd-head ${isBest ? 'best' : ''}"><span class="trt-ic lg ${col}">${t.icon}</span><span class="kicker">${isBest ? 'Neuer Rekord!' : 'Training beendet'}</span><h2>${t.name}</h2>
      <div class="trd-val">${value != null ? fmtRec(T.game, value) : '–'}<small>${esc(t.unit)}</small></div>
      ${prev != null ? `<span class="trd-prev">${isBest ? 'Alter Rekord' : 'Dein Rekord'}: ${fmtRec(T.game, prev)}</span>` : ''}</div>
    <div class="sg-list">${lines.map(([l, v]) => sgStat(l, v)).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn" onclick="closeModal();TR=null;go('train')">Fertig</button>
    <button class="btn primary" onclick="closeModal();trainSetup('${T.game}')">${ic('undo', 16)} Nochmal</button></div>`);
  $('#modal').dataset.lock = '1'; // nur über Fertig / Nochmal schließen – sonst bliebe das beendete Training offen
}

/* ---------------- Checkout-Wissen (Quiz ohne Werfen) ----------------
   Fragetypen: erster Dart (mit 3 oder 2 Darts in der Hand), besserer Rest (Doppel, die sich halbieren lassen),
   checkbar oder nicht (Bogey-Zahlen). Bewertung eines ersten Darts: Treffer lässt ein Finish (×2) +
   knapp daneben (Single statt Triple/Doppel) lässt noch ein Finish (×1) – so denken die Profis. */
const QZ_BOGEY = [169, 168, 166, 165, 163, 162, 159];
const qzLab = s => s.n === 25 ? (s.m === 2 ? 'Bull' : '25') : segLabel(s);
function qzLeave(rem, s, k) {   // was bleibt, und geht das noch mit k-1 Darts?
  const r = rem - segVal(s);
  if (r === 0 && s.m === 2) return { r, fin: true, ok: true };
  if (r < 2) return { r, bust: true, ok: false };
  return { r, ok: k > 1 && !!checkoutRoute(r, k - 1), way: k > 1 ? checkoutText(r, k - 1) : '' };
}
function qzScore(rem, s, k) {
  const h = qzLeave(rem, s, k); if (h.fin) return 10; if (h.bust) return -5;
  const miss = s.m > 1 ? qzLeave(rem, { m: 1, n: s.n }, k) : s.n === 25 && s.m === 2 ? qzLeave(rem, { m: 1, n: 25 }, k) : h;
  return 2 * (h.ok ? 1 : 0) + (miss.fin || miss.ok ? 1 : 0);
}
function qzWhy(rem, s, k) {
  const h = qzLeave(rem, s, k);
  if (h.fin) return `${qzLab(s)} checkt direkt.`;
  if (h.bust) return `${qzLab(s)} überwirft (Bust).`;
  let t = `${qzLab(s)} lässt ${h.r}` + (h.ok ? ` (${h.way})` : k > 1 ? ` – mit ${k - 1} Dart${k > 2 ? 's' : ''} nicht machbar` : '');
  if (s.m > 1 && h.ok) { const m = qzLeave(rem, { m: 1, n: s.n }, k); t += m.fin ? '' : m.ok ? `; nur Single ${s.n}: ${m.r} – geht noch (${m.way})` : `; nur Single ${s.n}: ${m.r} – dann klappt es in dieser Aufnahme nicht mehr`; }
  return t + '.';
}
const qzHalf = r => { let n = 0; while (r >= 2 && r % 2 === 0) { r /= 2; n++; } return n; };
function quizQuestion(seen, typ) {
  for (let tries = 0; tries < 300; tries++) {
    if (typ === 'first3' || typ === 'first2') {
      const k = typ === 'first3' ? 3 : 2, rem = k === 3 ? R.int(61, 170) : R.int(41, 110);
      if (seen.has(k + ':' + rem)) continue;
      const route = checkoutRoute(rem, k); if (!route || route.length < 2) continue;
      if (route[0].m === 3 && route[0].n === 20 && Math.random() < .6) continue;   // nicht nur T20-Fragen
      const right = route[0], sc = qzScore(rem, right, k);
      const pool = [3, 3, 3, 3, 3, 1, 1].map(m => ({ m, n: R.pick([20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10]) })).concat([{ m: 2, n: 25 }, { m: 1, n: 25 }, { m: 3, n: 20 }, { m: 3, n: 19 }]);
      // falsche Antworten nur, wenn sie eindeutig schlecht sind: der Treffer selbst lässt kein Finish mehr
      const bad = []; for (const s of R.shuffle(pool)) if (!qzLeave(rem, s, k).ok && !qzLeave(rem, s, k).fin && qzScore(rem, s, k) < sc && !bad.some(b => b.m === s.m && b.n === s.n) && !(s.m === right.m && s.n === right.n)) bad.push(s);
      if (bad.length < 2) continue;
      const opts = R.shuffle([right, ...bad.slice(0, 3)]);
      seen.add(k + ':' + rem);
      return { q: `Du hast <b>${rem}</b> Rest und ${k === 3 ? 'drei' : 'nur noch zwei'} Darts. Wohin wirfst du den ersten?`, big: rem, sub: k === 3 ? '3 Darts' : '2 Darts',
        opts: opts.map(qzLab), right: opts.indexOf(right), why: opts.map(s => qzWhy(rem, s, k)), tip: `Profi-Weg: ${route.map(qzLab).join(' ')}` };
    }
    if (typ === 'leave') {
      const ev = [40, 36, 32, 24, 20, 16, 38, 34, 30, 26, 22, 18, 14, 10];
      const a = R.pick(ev), b = R.pick(ev);
      if (Math.abs(qzHalf(a) - qzHalf(b)) < 2 || seen.has('L' + Math.min(a, b) + ':' + Math.max(a, b))) continue;
      seen.add('L' + Math.min(a, b) + ':' + Math.max(a, b));
      const best = qzHalf(a) > qzHalf(b) ? a : b;
      const line = r => { const s = r / 2; return s % 2 === 0 ? `Bei ${r} (D${r / 2}): nur Single ${r / 2} → ${s} bleibt, wieder ein Doppel (D${s / 2}).` : `Bei ${r} (D${r / 2}): nur Single ${r / 2} → ${s} bleibt, ungerade – du musst erst stellen.`; };
      return { q: 'Welcher Rest ist besser, wenn du knapp danebenwerfen könntest?', big: `${a} / ${b}`, sub: 'Rest', opts: [String(a), String(b)], right: [a, b].indexOf(best), why: [line(a), line(b)], tip: 'Doppel, die sich oft halbieren lassen (32, 16, 40), verzeihen Fehlwürfe nach innen.' };
    }
    if (typ === 'bogey') {
      const yes = R.int(0, 1), rem = yes ? R.pick([170, 167, 164, 161, 160, 158, 157, 156, 155, 154, 153, 152, 151, 150]) : R.pick(QZ_BOGEY);
      if (seen.has('B' + rem)) continue; seen.add('B' + rem);
      const way = checkoutText(rem, 3);
      return { q: `Kann man <b>${rem}</b> mit drei Darts checken?`, big: rem, sub: 'checkbar?', opts: ['Ja', 'Nein'], right: way ? 0 : 1,
        why: way ? [`Ja: ${way}.`, `Doch – ${way}.`] : [`Nein – ${rem} ist eine Bogey-Zahl.`, `Richtig, ${rem} geht nicht (Bogey-Zahl).`],
        tip: 'Nicht checkbar mit 3 Darts: 159, 162, 163, 165, 166, 168, 169 – und alles über 170.' };
    }
  }
  return null;
}
function quizNew() {
  const seen = new Set(), qs = [];
  for (const typ of R.shuffle(['first3', 'first3', 'first3', 'first2', 'first2', 'first2', 'leave', 'leave', 'bogey', 'bogey'])) { const q = quizQuestion(seen, typ); if (q) qs.push(q); }
  return { qs, i: 0, ok: 0, ans: [], shown: false };
}
function quizAnswer(k) {
  const T = TR; if (!T || T.shown || T.done) return;
  T.ans[T.i] = k; T.shown = true; T.darts++;
  const q = T.qs[T.i];
  if (k === q.right) { T.ok++; sfx && sfx('tick'); haptic && haptic(15); }
  quizRender();
}
function quizNext() {
  const T = TR; if (!T) return;
  if (T.i >= T.qs.length - 1) return trainDone();
  T.i++; T.shown = false; quizRender();
}
function quizRender() {
  const T = TR, t = TRAININGS[T.game], q = T.qs[T.i], rec = APP.records[T.pid]?.[T.game];
  const opts = q.opts.map((o, k) => {
    const cls = !T.shown ? '' : k === q.right ? 'ok' : k === T.ans[T.i] ? 'bad' : 'dim';
    return `<button class="qz-o ${cls}" onclick="quizAnswer(${k})" ${T.shown ? 'disabled' : ''}><b>${esc(o)}</b>${T.shown && (k === q.right || k === T.ans[T.i]) ? `<small>${esc(q.why[k])}</small>` : ''}</button>`;
  }).join('');
  show(`<div class="match">
    <div class="mhead"><button onclick="quitTraining()">${ic('close')}</button><div class="t"><b>${t.name}</b><span>${esc(profile(T.pid)?.name || '')}</span></div></div>
    <div class="tr-prog"><i style="width:${((T.i + (T.shown ? 1 : 0)) / T.qs.length * 100).toFixed(1)}%"></i></div>
    <div class="tr-stage"><div class="tr-big ${String(q.big).length > 4 ? 'mid' : ''}">${q.big}</div><div class="tr-sub">${q.sub}</div>${rec && rec.best != null ? `<span class="tr-pb">${ic('trophy', 13)} Rekord ${rec.best}/10</span>` : ''}</div>
    <div class="pad-x">${stats3(['Frage', `${T.i + 1}/${T.qs.length}`], ['Richtig', T.ok], ['Quote', T.i + (T.shown ? 1 : 0) ? pct(T.ok, T.i + (T.shown ? 1 : 0)) : '–'])}</div>
    <div class="input qz"><p class="qz-q">${q.q}</p><div class="qz-opts n${q.opts.length}">${opts}</div>
      ${T.shown ? `<p class="qz-tip">${ic('info', 14)} ${esc(q.tip)}</p><button class="btn primary block" onclick="quizNext()">${T.i >= T.qs.length - 1 ? 'Auswertung' : 'Nächste Frage'}</button>` : ''}</div>
  </div>`);
}

