/* ============================================================
   DARTS APP – Täglicher Trainingsplan mit Serie
   Jeden Tag drei Aufgaben, passend zum Niveau des Profils.
   Erkennung automatisch über Training, X01, Cricket und Partyspiele.
   ============================================================ */

function ymd(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function ymdShift(day, n) { const [y, m, d] = day.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); }
function seedRng(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  next(); next();
  return next;
}
// Niveau 0–4 aus Match-Average, sonst aus dem Scoring-Training
function planLevel(pid) {
  let a = profileAvg(pid);
  if (!a) { const r = APP.records[pid]?.scoring; a = r && r.best ? r.best * 0.9 : 0; }
  if (!a) return 1;
  return a < 35 ? 0 : a < 50 ? 1 : a < 65 ? 2 : a < 80 ? 3 : 4;
}
const PLAN_TARGETS = {
  atc: [90, 70, 55, 45, 38],          // höchstens so viele Darts
  bobs: [20, 60, 120, 220, 350],      // mindestens Punkte
  checkout: [45, 65, 85, 105, 125],   // höchstes Finish
  scoring: [30, 42, 55, 68, 82],      // Average
  doubles: [10, 15, 22, 30, 38],      // Trefferquote %
  junior: [120, 220, 340, 480, 650],  // Punkte
  c121: [1, 2, 4, 7, 10],             // Checkouts
  catch40: [10, 25, 40, 60, 80],      // Punkte
  dblrace: [4, 7, 11, 15, 19],        // Ziele in 3 Minuten
  x01avg: [30, 40, 52, 65, 80],
  tons: [2, 4, 6, 8, 10],
};
function planTaskText(t) {
  const tr = TRAININGS[t.g] || {};
  switch (t.k) {
    case 'train':
      if (t.min == null) return `${tr.name} spielen`;
      if (t.g === 'atc') return `${tr.name} in höchstens ${t.min} Darts`;
      if (t.g === 'bobs') return `${tr.name}: mindestens ${t.min} Punkte`;
      if (t.g === 'checkout') return `${tr.name}: ein Finish ab ${t.min}`;
      if (t.g === 'scoring') return `${tr.name}: Average ab ${t.min}`;
      if (t.g === 'doubles') return `${tr.name}: mindestens ${t.min}% Treffer`;
      if (t.g === 'junior' || t.g === 'catch40') return `${tr.name}: mindestens ${t.min} Punkte`;
      if (t.g === 'c121') return `${tr.name}: ${t.min} ${t.min === 1 ? 'Checkout' : 'Checkouts'}`;
      if (t.g === 'dblrace') return `${tr.name}: ${t.min} Ziele schaffen`;
      return tr.name;
    case 'trainAny': return `${t.need} Trainingseinheiten absolvieren`;
    case 'x01': return t.win ? 'Ein X01-Match gewinnen' : t.min ? `X01-Match mit Average ab ${t.min}` : 'Ein X01-Match spielen';
    case 'tons': return `${t.need}× 100+ in X01-Matches`;
    case 'cricket': return 'Eine Runde Cricket spielen';
    case 'party': return t.g ? `${PARTY[t.g].name} spielen` : 'Ein Partyspiel spielen';
  }
  return '';
}
function planMakeTasks(pid, day, salt = '') {
  const rnd = seedRng(`${day}|${pid}|${salt}`), lvl = planLevel(pid);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const games = Object.keys(TRAININGS).filter(g => !TRAININGS[g].quiz);
  // Haupt-Übung rotiert (nie zweimal hintereinander dieselbe), die zweite ist zufällig
  const dayNum = Math.round(new Date(day + 'T12:00:00').getTime() / 86400000);
  const g1 = games[((dayNum * 2 + (+pid || 0)) % games.length + games.length) % games.length], g2 = pick(games.filter(g => g !== g1));
  const tasks = [
    { k: 'train', g: g1, min: PLAN_TARGETS[g1][lvl] },
    rnd() < 0.5 ? { k: 'train', g: g2 } : { k: 'trainAny', need: 2 },
    pick([{ k: 'x01' }, { k: 'x01', min: PLAN_TARGETS.x01avg[lvl] }, { k: 'x01', win: true }, { k: 'tons', need: PLAN_TARGETS.tons[lvl] },
      { k: 'cricket' }, { k: 'party', g: pick(Object.keys(PARTY)) }, { k: 'party' }]),
  ];
  return tasks.map(t => ({ need: 1, ...t, prog: 0, done: false }));
}
function planOf(pid) {
  const all = APP.plan || (APP.plan = {});
  const p = all[pid] || (all[pid] = { day: null, tasks: [], streak: 0, best: 0, lastDone: null, hist: [], total: 0, swaps: 0 });
  const today = ymd();
  if (p.day !== today) { p.day = today; p.tasks = planMakeTasks(pid, today); p.swaps = 0; }
  return p;
}
// Serie zählt nur, wenn der letzte erfüllte Tag heute oder gestern war
function planStreak(p) { return p.lastDone === ymd() || p.lastDone === ymdShift(ymd(), -1) ? p.streak : 0; }
function planHits(t, e) {
  switch (t.k) {
    case 'train': {
      if (e.kind !== 'train' || e.game !== t.g) return 0;
      if (t.min == null) return 1;
      return (TRAININGS[t.g].better === 'low' ? e.value <= t.min : e.value >= t.min) ? 1 : 0;
    }
    case 'trainAny': return e.kind === 'train' ? 1 : 0;
    case 'x01': return e.kind === 'x01' && (!t.win || e.won) && (!t.min || e.avg >= t.min) ? 1 : 0;
    case 'tons': return e.kind === 'x01' ? (e.tons || 0) : 0;
    case 'cricket': return e.kind === 'cricket' ? 1 : 0;
    case 'party': return e.kind === 'party' && (!t.g || e.game === t.g) ? 1 : 0;
  }
  return 0;
}
// Ereignis aus Training/Match → Fortschritt
function planEvent(pid, e) {
  if (pid == null || !profile(pid)) return;
  const p = planOf(pid);
  const fresh = [];
  for (const t of p.tasks) {
    if (t.done) continue;
    const n = planHits(t, e);
    if (!n) continue;
    t.prog = Math.min(t.need, t.prog + n);
    if (t.prog >= t.need) { t.done = true; fresh.push(t); }
  }
  if (!fresh.length) return;
  const name = APP.profiles.length > 1 ? firstName(profile(pid).name) + ': ' : '';
  let msg = fresh.map(t => `${name}Aufgabe erledigt<b>${esc(planTaskText(t))}</b>`);
  if (p.tasks.every(t => t.done) && p.lastDone !== p.day) {
    p.streak = p.lastDone === ymdShift(p.day, -1) ? p.streak + 1 : 1;
    p.best = Math.max(p.best || 0, p.streak);
    p.lastDone = p.day; p.total = (p.total || 0) + 1;
    p.hist.push(p.day); if (p.hist.length > 120) p.hist.shift();
    msg = [`${name}Tagesplan geschafft<b>${p.streak} ${p.streak === 1 ? 'Tag' : 'Tage'} in Folge</b>`];
  }
  saveApp();
  if (typeof toast === 'function') msg.forEach((m, i) => setTimeout(() => toast(m, 'ach'), 600 + i * 700));
}
function planSwap(pid, idx) {
  const p = planOf(pid), t = p.tasks[idx];
  if (!t || t.done || t.prog || p.swaps >= 1) return;
  const alt = planMakeTasks(pid, p.day, 'swap' + idx + ':' + (p.swaps + 1));
  const cand = alt.find(a => planTaskText(a) !== planTaskText(t) && !p.tasks.some(x => planTaskText(x) === planTaskText(a))) || alt[idx];
  p.tasks[idx] = cand; p.swaps++;
  saveApp(); go('train');
}
function planGo(idx) {
  const t = planOf(trainPid ?? APP.main).tasks[idx];
  if (!t || t.done) return;
  if (t.k === 'train') return trainSetup(t.g);
  if (t.k === 'trainAny') return trainSetup(R.pick(Object.keys(TRAININGS).filter(g => !TRAININGS[g].quiz)));
  if (t.k === 'cricket') return openSetup(false, 'cricket');
  if (t.k === 'party') return openSetup(false, 'party', t.g || undefined);
  quickBot();
}
function planWeek(p) {
  const days = [], set = new Set(p.hist || []), today = ymd();
  for (let k = 6; k >= 0; k--) {
    const d = ymdShift(today, -k), dt = new Date(d + 'T12:00:00');
    days.push(`<span class="${set.has(d) ? 'ok' : ''} ${d === today ? 'today' : ''}"><i></i>${(LANG === 'en' ? 'SMTWTFS' : 'SMDMDFS')[dt.getDay()]}</span>`);
  }
  return `<div class="plan-week">${days.join('')}</div>`;
}
function planCardHTML(pid) {
  if (pid == null || !profile(pid)) return '';
  const p = planOf(pid), done = p.tasks.filter(t => t.done).length, st = planStreak(p);
  const rows = p.tasks.map((t, i) => `<div class="pt ${t.done ? 'done' : ''}">
      <button class="pt-main" onclick="planGo(${i})"><i class="pt-chk">${t.done ? ic('check', 14) : ''}</i>
        <span><b>${esc(planTaskText(t))}</b>${t.need > 1 ? `<small>${t.prog}/${t.need}</small>` : ''}</span></button>
      ${!t.done && !t.prog && p.swaps < 1 ? `<button class="pt-swap" title="Aufgabe tauschen" onclick="planSwap(${pid},${i})">${ic('undo', 14)}</button>` : ''}</div>`).join('');
  return `<div class="plan">
    <div class="plan-top"><i class="plan-ring" style="--p:${done / 3 * 100}%"><b>${done}/3</b></i>
      <div class="plan-t"><span class="kicker">Trainingsplan heute</span><b>${done === 3 ? 'Alles erledigt' : `Noch ${3 - done} Aufgabe${3 - done > 1 ? 'n' : ''}`}</b><small>${done === 3 ? 'Die Serie wächst – morgen geht es weiter' : st ? 'Erledige alle drei, damit die Serie hält' : 'Alle drei erledigen und eine Serie starten'}</small></div>
      <div class="plan-streak ${st ? 'on' : ''}"><b>${st}</b><span>${st === 1 ? 'Tag' : 'Tage'}</span></div></div>
    ${planWeek(p)}
    <div class="pt-list">${rows}</div>
    <div class="plan-foot">Rekord-Serie ${p.best || 0} · ${p.total || 0} ${p.total === 1 ? 'Tag' : 'Tage'} erfüllt${p.swaps < 1 && done < 3 ? ' · eine Aufgabe pro Tag tauschbar (↺)' : ''}</div>
  </div>`;
}
function planMiniHTML(pid) {
  if (pid == null || !profile(pid)) return '';
  const p = planOf(pid), done = p.tasks.filter(t => t.done).length, st = planStreak(p);
  return `<button class="rowbtn planmini" onclick="trainPid=${pid};go('train')"><i class="pm-ring" style="--p:${done / 3 * 100}%"><b>${done}/3</b></i><span>Trainingsplan heute</span><small>${st ? `${st} ${st === 1 ? 'Tag' : 'Tage'} Serie` : done === 3 ? 'erledigt' : 'Serie starten'}</small></button>`;
}
