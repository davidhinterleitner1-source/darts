/* ============================================================
   DARTS APP – Karriere: eigene Saisonziele und Gerüchteküche
   1) Vor jeder Saison wählst du bis zu 3 eigene Ziele (sicher,
      ehrgeizig, verrückt). Sie laufen in S.goals mit by:'me'
      und bringen am Saisonende Geld und Popularität.
   2) Gerüchte tauchen im Ticker auf und bewahrheiten sich
      nach ein paar Wochen – oder auch nicht.
   ============================================================ */

/* ---------------- Eigene Saisonziele ---------------- */
const MYG_TIER = ['Sicher', 'Ehrgeizig', 'Verrückt'];
function mygSeasonLog(season) { return (S.mlog || []).filter(m => m.s === season); }
function mygBaseAvg() {
  const prev = mygSeasonLog(S.season - 1), now = mygSeasonLog(S.season), all = (S.mlog || []).slice(-30);
  const src = prev.length >= 5 ? prev : now.length >= 5 ? now : all;
  return src.length ? src.reduce((a, m) => a + (m.a || 0), 0) / src.length : 55;
}
function mygMoney() { const u = U(), rk = oom(u) > 0 ? rankOf(0) : 999; return rk <= 16 ? 25000 : rk <= 32 ? 15000 : rk <= 64 ? 8000 : u.card ? 4000 : 1000; }
// Auswahl passend zum eigenen Niveau
function mygOptions() {
  const u = U(), rk = oom(u) > 0 ? rankOf(0) : null, b = mygBaseAvg(), m = mygMoney();
  const prev = mygSeasonLog(S.season - 1), p180 = prev.reduce((a, x) => a + (x.m180 || 0), 0);
  const n180 = [Math.max(10, Math.round(p180 * 0.8 / 5) * 5), Math.max(20, Math.round(p180 * 1.2 / 5) * 5), Math.max(35, Math.round(p180 * 1.7 / 5) * 5)];
  const o = [
    { id: 'm_avg', n: Math.floor(b), tier: 0, t: `Saison-Average von mindestens ${Math.floor(b)}` },
    { id: 'm_180', n: n180[0], tier: 0, t: `Wirf ${n180[0]} 180er` },
    { id: 'm_hico', n: 100, tier: 0, t: 'Ein Checkout von 100 oder mehr' },
    { id: 'm_avg', n: Math.floor(b) + 3, tier: 1, t: `Saison-Average von mindestens ${Math.floor(b) + 3}` },
    { id: 'm_180', n: n180[1], tier: 1, t: `Wirf ${n180[1]} 180er` },
    { id: 'm_top', n: 16, tier: 1, t: 'Schlage einen Spieler aus den Top 16' },
    { id: 'm_hico', n: 150, tier: 1, t: 'Ein Checkout von 150 oder mehr' },
    { id: 'm_avg', n: Math.floor(b) + 6, tier: 2, t: `Saison-Average von mindestens ${Math.floor(b) + 6}` },
    { id: 'm_180', n: n180[2], tier: 2, t: `Wirf ${n180[2]} 180er` },
    { id: 'm_top', n: 4, tier: 2, t: 'Schlage einen Spieler aus den Top 4' },
    { id: 'm_hico', n: 170, tier: 2, t: 'Checke die 170' },
  ];
  if (rk && rk > 3) { const n = Math.max(1, rk <= 16 ? rk - 4 : Math.round(rk * 0.6)); o.push({ id: 'm_rank', n, tier: rk <= 16 ? 2 : 1, t: `Beende die Saison auf Platz ${n} oder besser` }); }
  o.push(u.card ? { id: 'm_title', tier: rk && rk <= 16 ? 1 : 2, t: 'Gewinne ein Turnier' } : { id: 'm_wins', n: 15, tier: 1, t: 'Gewinne 15 Matches' });
  return o.map((g, i) => ({ ...g, k: i, reward: Math.round(m * [0.4, 1, 2.2][g.tier] / 500) * 500 || 500, pop: [1, 2.5, 5][g.tier] }));
}
function mygNeedPick() {
  return S && !S.post && !S.ended && S.goals && S.goals.season === S.season && !S.goals.mine && (S.evIdx || 0) < Math.max(4, (S.calendar || []).length * 0.4);
}
function mygCardHTML() {
  if (!mygNeedPick()) return '';
  return `<div class="myg-card"><span class="myg-ic">${ic('target', 22)}</span><div><b>Deine Ziele für ${seasonYear()}</b><small>Setz dir bis zu 3 eigene Ziele – je verrückter, desto mehr Prämie und Fans.</small>
    <div class="row"><button class="btn sm" onclick="S.goals.mine=[];save();renderHub()">Diesmal nicht</button><button class="btn sm primary" onclick="mygPick()">Ziele wählen</button></div></div></div>`;
}
let MYG_SEL = [];
function mygPick() {
  const opts = mygOptions();
  MYG_SEL = MYG_SEL.filter(k => k < opts.length);
  modal(`<h2>Deine Saisonziele</h2><p class="hint nomt">Wähle bis zu 3. Erreichte Ziele bringen am Saisonende Prämie und Popularität – verfehlte kosten nichts.</p>
    ${[0, 1, 2].map(t => `<div class="myg-tier t${t}"><span class="kicker">${MYG_TIER[t]}</span>${opts.filter(o => o.tier === t).map(o => `
      <button class="myg-opt ${MYG_SEL.includes(o.k) ? 'on' : ''}" onclick="mygToggle(${o.k})"><i>${MYG_SEL.includes(o.k) ? ic('check', 14) : ''}</i><span><b>${esc(o.t)}</b><small>${shortMoney(o.reward)} · +${o.pop} Popularität</small></span></button>`).join('')}</div>`).join('')}
    <div class="row"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" ${MYG_SEL.length ? '' : 'disabled'} onclick="mygSave()">${MYG_SEL.length || ''} Ziel${MYG_SEL.length === 1 ? '' : 'e'} festlegen</button></div>`);
}
function mygToggle(k) {
  const opts = mygOptions(), o = opts[k];
  if (MYG_SEL.includes(k)) MYG_SEL = MYG_SEL.filter(x => x !== k);
  else {
    // pro Art nur ein Ziel (nicht zweimal „Average“)
    MYG_SEL = MYG_SEL.filter(x => !opts[x] || opts[x].id !== o.id);
    if (MYG_SEL.length >= 3) return toast('Höchstens 3 Ziele');
    MYG_SEL.push(k);
  }
  const sc = $('#modal .mcard') || $('#modal'), top = sc ? sc.scrollTop : 0;
  mygPick();
  const sc2 = $('#modal .mcard') || $('#modal'); if (sc2) sc2.scrollTop = top;
}
function mygSave() {
  const opts = mygOptions(), pick = MYG_SEL.map(k => opts[k]).filter(Boolean);
  if (!pick.length) return;
  S.goals.mine = pick.map(o => o.k);
  for (const o of pick) S.goals.list.push({ id: o.id, n: o.n, t: o.t, reward: o.reward, pop: o.pop, tier: o.tier, by: 'me' });
  MYG_SEL = [];
  addNews(`Kampfansage: ${U().name} hat sich für ${seasonYear()} ${pick.length} Ziel${pick.length > 1 ? 'e' : ''} gesetzt.`, 'info');
  save(); closeModal(); if (typeof HOME_GOALS !== 'undefined') HOME_GOALS = 'season'; renderHub(); toast('Ziele gesetzt');
}
// Fortschritt der eigenen Ziele (wird aus goalStatus aufgerufen)
function mygStatus(g) {
  const L = mygSeasonLog(S.season);
  switch (g.id) {
    case 'm_avg': { const a = L.length ? L.reduce((x, m) => x + (m.a || 0), 0) / L.length : 0; return { done: L.length >= 5 && a >= g.n, prog: L.length ? 'aktuell ' + a.toFixed(1) + (L.length < 5 ? ' (ab 5 Matches)' : '') : 'noch keine Matches', bar: a / g.n, end: true }; }
    case 'm_180': { const n = L.reduce((x, m) => x + (m.m180 || 0), 0); return { done: n >= g.n, prog: `${n}/${g.n}`, bar: n / g.n }; }
    case 'm_hico': { const n = L.reduce((x, m) => Math.max(x, m.hi || 0), 0); return { done: n >= g.n, prog: n ? 'bisher ' + n : 'noch offen' }; }
    case 'm_top': { const ok = L.some(m => m.w && m.or && m.or <= g.n); return { done: ok, prog: ok ? 'geschafft' : 'noch offen' }; }
    case 'm_rank': { const r = oom(U()) > 0 ? rankOf(0) : null; return { done: r != null && r <= g.n, prog: r ? 'aktuell #' + r : 'ohne Ranking', bar: r ? clamp(g.n / r, 0, 1) : 0, end: true }; }
    case 'm_title': { const n = S.titles.filter(t => t.season === S.season).length; return { done: n > 0, prog: n ? n + ' Titel' : 'noch kein Titel' }; }
    case 'm_wins': { const n = L.filter(m => m.w).length; return { done: n >= g.n, prog: `${n}/${g.n}`, bar: n / g.n }; }
  }
  return null;
}

/* ---------------- Gerüchteküche ---------------- */
// S.rumors = [{ k, id, due, truth, text, pid, done }]
function rumWeekTick() {
  S.rumors = (S.rumors || []).filter(r => !r.done || r.s === S.season);
  const now = S.evIdx || 0;
  for (const r of S.rumors) if (!r.done && r.due !== 'end' && now >= r.due) rumResolve(r);
  const open = S.rumors.filter(r => !r.done).length;
  if (open < 2 && R.chance(0.28)) rumNew();
}
function rumAIs(min, max) { return ranking().filter(p => !p.user && !p.retired).slice(min, max); }
function rumNew() {
  const u = U(), sp = activeSponsor('main'), now = S.evIdx || 0, kinds = ['darts', 'coach', 'fans', 'prize'];
  if (sp) kinds.push('sponsor');
  if (rumAIs(0, 100).some(p => p.age >= 36)) kinds.push('retire');
  const used = new Set((S.rumors || []).filter(r => !r.done).map(r => r.k));
  const avail = kinds.filter(x => !used.has(x)), k = R.pick(avail.length ? avail : kinds);
  if (!k) return;
  const r = { k, s: S.season, due: now + 2 + Math.floor(Math.random() * 4), truth: Math.random() < 0.55 };
  if (k === 'darts' || k === 'coach') {
    const p = R.pick(rumAIs(0, 64)); if (!p) return;
    r.pid = p.id;
    r.text = k === 'darts' ? `Gerücht: ${p.name} soll mit neuen Darts trainieren – angeblich ein schwereres Modell.` : `Gerücht: ${p.name} arbeitet angeblich mit einem neuen Coach zusammen.`;
  } else if (k === 'retire') {
    const p = R.pick(rumAIs(0, 100).filter(p => p.age >= 36)); if (!p) return;
    r.pid = p.id; r.due = 'end'; r.truth = Math.random() < 0.5 + (p.age - 36) * 0.08;
    r.text = `Gerücht: ${p.name} (${p.age}) denkt angeblich über das Karriereende nach Saisonende nach.`;
  } else if (k === 'fans') {
    r.text = `Gerücht: Deine Fans sollen für das nächste TV-Turnier eine große Choreo planen.`;
  } else if (k === 'sponsor') {
    r.text = `Gerücht: ${sp.name} will dein Sponsoring angeblich mit einem Bonus belohnen.`;
    r.truth = Math.random() < clamp(0.4 + (S.sponsorMood || 0) * 0.1, 0.15, 0.8);
  } else if (k === 'prize') {
    r.text = `Gerücht: Das Preisgeld der kommenden Turniere soll steigen.`;
  }
  S.rumors.push(r);
  addNews(r.text, 'rumor');
}
function rumResolve(r) {
  r.done = true;
  const p = r.pid != null ? S.players.find(x => x.id === r.pid) : null;
  if (r.k === 'darts' || r.k === 'coach') {
    if (!p || p.retired) return;
    if (r.truth) {
      const d = +(Math.random() * 1.6 - 0.5).toFixed(1);   // meist leicht besser, manchmal Rückschritt
      p.avg = +clamp(p.avg + d, 50, 106).toFixed(1);
      addNews(r.k === 'darts' ? `Bestätigt: ${p.name} spielt jetzt mit neuen Darts${d > 0.3 ? ' – und wirkt stärker als zuvor' : d < 0 ? ' – der Umstieg holpert noch' : ''}.` : `Bestätigt: ${p.name} hat einen neuen Coach${d > 0.3 ? ' – die ersten Ergebnisse sind stark' : ''}.`, 'info');
    } else addNews(`Dementi: ${p.name} bleibt bei ${r.k === 'darts' ? 'seinen alten Darts' : 'seinem bisherigen Coach'}.`, 'info');
  } else if (r.k === 'fans') {
    if (r.truth) { popAdd(1.5); addNews('Bestätigt: Deine Fans haben eine riesige Choreo gezeigt – Popularität steigt.', 'good'); }
    else addNews('Das Gerücht um die Fan-Choreo war nur heiße Luft.', 'info');
  } else if (r.k === 'sponsor') {
    const sp = activeSponsor('main');
    if (!sp) return;
    if (r.truth) { const b = Math.max(1000, Math.round((sp.base || 10000) * 0.08 / 500) * 500); book(`Bonus von ${sp.name}`, b); addNews(`Bestätigt: ${sp.name} zahlt dir einen Bonus von ${money(b)}.`, 'good'); }
    else addNews(`Kein Bonus: ${sp.name} dementiert die Gerüchte.`, 'info');
  } else if (r.k === 'prize') {
    addNews(r.truth ? 'Bestätigt: Die Veranstalter erhöhen das Preisgeld ab der nächsten Saison.' : 'Dementi: Am Preisgeld ändert sich vorerst nichts.', 'info');
  }
}
// Saisonende: Rücktritts-Gerüchte auflösen (vor der Rücktritts-Runde in endSeason)
function rumSeasonEnd(silent) {
  for (const r of S.rumors || []) {
    if (r.done || r.due !== 'end') continue;
    r.done = true;
    const p = S.players.find(x => x.id === r.pid);
    if (!p || p.retired) continue;
    if (r.truth) p.forceRetire = true;
    else if (!silent) addNews(`${p.name} macht weiter: „Ich habe noch lange nicht genug.“`, 'info');
  }
}
