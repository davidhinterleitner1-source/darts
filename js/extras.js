/* ============================================================
   DARTS – Kleinere Extras
   Nations-Cup-Partner selbst wählen · KI-Talente mit sichtbarem
   Aufstieg (Werdegang, Wunderkinder, junge Rivalen) · Rituale
   vor dem Match mit kleinem Einfluss auf die Nerven
   ============================================================ */

/* ---------------- Nations Cup: Partner wählen ---------------- */
function wcupCandidates() {
  const u = U();
  return activePlayers().filter(p => !p.user && p.country === u.country).sort((a, b) => oom(b) - oom(a) || b.avg - a.avg).slice(0, 5);
}
// wird in wcupTeams(withUser) aufgerufen, bevor sortiert wird
function wcupPartnerOverride(teams) {
  const pk = S.wcPick;
  if (!pk || pk.y !== seasonYear()) return;
  const t = teams.find(x => x.p.includes(0)); if (!t) return;
  const p = P(pk.id);
  if (!p || p.retired || p.country !== U().country || !wcupCandidates().includes(p)) return;
  t.p = [0, p.id].sort((a, b) => oom(P(b)) - oom(P(a)));
  // der eigentlich nominierte Spieler fliegt raus – und ist eventuell beleidigt
  t.picked = true;
}
function wcupPartnerHTML() {
  const t = wcupTeams(true).find(x => x.p.includes(0)); if (!t) return '';
  const pid = t.p.find(id => id !== 0), p = P(pid);
  return `<div class="wc-partner"><span>Dein Partner</span><b><span class="fl">${flagOf(p.country)}</span> ${esc(p.name)}</b><small>#${rankOf(pid)} · Ø ${f1(displayAvg(p))}</small><button class="btn sm" onclick="wcupPickPartner()">Ändern</button></div>`;
}
function wcupPickPartner() {
  const cur = wcupTeams(true).find(x => x.p.includes(0));
  const now = cur ? cur.p.find(id => id !== 0) : null;
  const def = wcupCandidates()[0];
  modal(`<span class="kicker">${esc(evName('wcup', 'Nations Cup'))} · ${esc((COUNTRIES[U().country] || {}).name || '')}</span><h2>Mit wem spielst du?</h2>
    <p class="hint nomt">Normalerweise spielen die zwei Besten der Weltrangliste. Weil du für dein Land antrittst, darfst du dir den Partner aussuchen – ein Rivale an deiner Seite drückt allerdings auf die Stimmung.</p>
    <div class="list">${wcupCandidates().map(p => { const r = typeof rivalOf === 'function' ? rivalOf(p.id) : null; const riv = r && r.heat >= 45;
      return `<div class="li ${p.id === now ? 'me' : ''}" onclick="wcupSetPartner(${p.id})"><span class="fl">${flagOf(p.country)}</span><div class="nmc"><b>${esc(p.name)}</b><small>#${rankOf(p.id)} · Ø ${f1(displayAvg(p))} · ${p.age} J.${p.id === def.id ? ' · nominiert' : ''}${riv ? ' · Rivale!' : ''}</small></div>${p.id === now ? ic('check', 18) : ''}</div>`; }).join('')}</div>
    <button class="btn ghost block" style="margin-top:12px" onclick="closeModal()">Schließen</button>`);
}
function wcupSetPartner(id) {
  const p = P(id), def = wcupCandidates()[0];
  S.wcPick = { y: seasonYear(), id };
  const r = typeof rivalOf === 'function' ? rivalOf(id) : null;
  if (id !== def.id) addNews(`Überraschung bei der Nominierung: Du nimmst ${p.name} mit zum Nations Cup – ${def.name} ist nur Zuschauer.`, 'info');
  if (r && r.heat >= 45) addNews(`Zweckgemeinschaft: Ausgerechnet mit deinem Rivalen ${p.name} trittst du im Doppel an.`, 'info');
  closeModal(); save(); renderHub();
}
// Teamgeist: ein Rivale als Partner spielt im gemeinsamen Doppel etwas schlechter
function wcupChemistry(pid) {
  const r = typeof rivalOf === 'function' ? rivalOf(pid) : null;
  return r && r.heat >= 45 ? 0.97 : 1;
}

/* ---------------- KI-Talente ---------------- */
const isTalent = p => p && !p.user && !p.retired && p.age <= 24 && (p.star || (p.talent || 0) >= 1.2 || p.acad);
function talentScore(p) { return displayAvg(p) + (p.talent || 0) * 4 + (p.star ? 3 : 0); }
function talentList(n = 12) {
  return activePlayers().filter(p => !p.user && p.age <= 23).sort((a, b) => talentScore(b) - talentScore(a)).slice(0, n);
}
// Saisonende (vor dem Altern): Werdegang festhalten, Senkrechtstarter, junge Herausforderer, neues Wunderkind
function talentSeasonEnd(summary) {
  const rk = {}; ranking().forEach((p, i) => rk[p.id] = i + 1);
  const y = seasonYear(), meNow = rk[0] || 999, mePrev = S.talentMe || 999;
  const risers = [];
  let passed = 0;
  for (const p of activePlayers()) {
    if (p.user || (p.age > 26 && !p.star && !(p.hist && p.hist.length))) continue;
    if (p.age > 30) continue;
    const h = p.hist || (p.hist = []);
    const prev = h.length ? h[h.length - 1][1] : 0, now = rk[p.id] || 0;
    h.push([y, now, +displayAvg(p).toFixed(1), p.age]);
    if (h.length > 10) h.shift();
    if (p.age <= 24 && now && now <= 64 && (!prev || prev - now >= 40)) risers.push({ p, prev, now });
    // zieht in der Weltrangliste an dir vorbei → Herausforderer
    if (isTalent(p) && now && now < meNow && prev > mePrev && S.rivals && passed++ < 2) {
      const r = S.rivals[p.id] || (S.rivals[p.id] = { m: 0, w: 0, l: 0, close: 0, heat: 0, prov: 0, ann: false, streak: 0 });
      r.heat = clamp(r.heat + 12, 0, 100);
      const txt = `${p.name} (${p.age}) zieht in der Weltrangliste an dir vorbei – #${now} gegen #${meNow}.`;
      addNews(txt, 'bad'); summary.events.push(txt);
    }
  }
  S.talentMe = meNow;
  risers.sort((a, b) => a.now - b.now).slice(0, 2).forEach(({ p, prev, now }) => {
    const txt = `Senkrechtstarter: ${p.name} (${p.age}) springt ${prev ? 'von #' + prev + ' ' : ''}auf Platz ${now} der Weltrangliste.`;
    addNews(txt, 'good');
    if (typeof paperAdd === 'function') paperAdd(55, `Senkrechtstarter ${p.name}`, `Mit ${p.age} Jahren schon auf Platz ${now} – ${prev ? 'vor einem Jahr noch #' + prev + '.' : 'die Tour hat ein neues Gesicht.'}`, 'ai');
  });
  // jedes Jahr ein neues Wunderkind
  const w = makeAI('young');
  w.age = R.int(16, 17);
  w.avg = +clamp(R.normal(73, 3.5), 66, 82).toFixed(1);
  w.talent = +clamp(R.normal(2.6, 0.35), 2, 3.4).toFixed(2);
  w.clutch = +clamp(R.normal(0.15, 0.3), -0.6, 1).toFixed(2);
  w.star = y;
  w.hist = [];
  const txt = `Das nächste große Ding? ${w.name} (${w.age}, ${(COUNTRIES[w.country] || {}).name || w.country}) wechselt zu den Profis.`;
  addNews(txt, 'info'); summary.events.push(txt);
}
// nach jedem eigenen Match (aus storyAfterMatch): junge Gegner werden schneller zu Rivalen
function talentRival(oppId, won) {
  const o = P(oppId); if (!isTalent(o) || !S.rivals) return;
  const r = S.rivals[oppId]; if (!r) return;
  r.heat = clamp(r.heat + (won ? 2 : 7), 0, 100);
  if (!r.young && (r.heat >= 25 || (!won && o.star))) {
    r.young = true;
    addNews(won ? `${o.name} (${o.age}) hat dich gefordert – das war nicht das letzte Duell. Die Presse spricht von einem neuen Herausforderer.` : `Der junge ${o.name} (${o.age}) schlägt dich – und sagt danach: „Das ist erst der Anfang.“`, 'big');
  }
}
function histLine(h) { return h.filter(x => x[1]).slice(-5).map(x => '#' + x[1]).join(' → ') || 'noch ohne Ranglistenplatz'; }
// kleine Ranglisten-Kurve (Werdegang): oben = besser, logarithmisch
function rankSpark(p, w = 64, h = 24) {
  const pts = (p.hist || []).filter(x => x[1]).slice(-5).map(x => x[1]);
  const now = rankOf(p.id); if (now && oom(p) > 0) pts.push(now);
  if (pts.length < 2) return `<span class="sp-new" title="Noch kein Verlauf">neu</span>`;
  const ys = pts.map(r => Math.log(r)), lo = Math.min(...ys), hi = Math.max(...ys), span = Math.max(.4, hi - lo);
  const xy = pts.map((r, i) => [2 + i * (w - 4) / (pts.length - 1), 3 + (Math.log(r) - lo) / span * (h - 6)]);
  const up = pts[pts.length - 1] < pts[0];
  const d = xy.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join('');
  const [lx, ly] = xy[xy.length - 1];
  return `<svg class="spark ${up ? 'up' : 'dn'}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${d}${'L' + lx.toFixed(1) + ' ' + h + 'L2 ' + h + 'Z'}" class="sp-area"/><path d="${d}" class="sp-line"/><circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.6" class="sp-dot"/></svg>`;
}
function talStars(p) { const n = clamp(Math.round((p.talent || 0) + 1), 1, 4); return `<span class="tstars" title="Potenzial">${'<i class="on">★</i>'.repeat(n)}${'<i>★</i>'.repeat(4 - n)}</span>`; }
function talTags(p) {
  const r = typeof rivalOf === 'function' ? rivalOf(p.id) : null;
  return `${p.star ? '<span class="tag t-major">Wunderkind</span>' : ''}${p.acad ? '<span class="tag">Akademie</span>' : ''}${p.card ? '' : '<span class="tag">ohne Tour Card</span>'}${r && r.heat >= 25 ? '<span class="tag t-hc">Rivale</span>' : ''}`;
}
function talentsHTML() {
  const L = talentList(15);
  if (!L.length) return '<p class="hint">Noch keine jungen Spieler auf der Tour.</p>';
  const rkTxt = p => { const rk = rankOf(p.id); return rk && oom(p) > 0 ? '#' + rk : 'ohne Rang'; };
  const best = L[0], first = (best.hist || []).filter(x => x[1])[0];
  const hero = `<button class="tal-hero" onclick="showProfile(${best.id})">
      <div class="th-av">${avatar(best, 72)}<i class="th-age">${best.age}</i></div>
      <div class="th-txt"><span class="kicker">Größtes Talent ${seasonYear()}</span><b>${esc(best.name)}</b>
        <small><span class="fl">${flagOf(best.country)}</span> ${rkTxt(best)} · Ø ${f1(displayAvg(best))}${first && rankOf(best.id) && oom(best) > 0 ? ` · von #${first[1]} gestartet` : ''}</small>
        <div class="th-row">${talStars(best)}${rankSpark(best, 84, 26)}</div>
        <span class="tal-tags">${talTags(best)}</span></div></button>`;
  const rows = L.slice(1).map((p, i) => `<div class="li click talrow" onclick="showProfile(${p.id})">
      <div class="rk">${i + 2}</div><div class="ta-av">${avatar(p, 40)}<i class="th-age">${p.age}</i></div>
      <div class="nmc"><b><span class="fl">${flagOf(p.country)}</span> <span class="nmt">${esc(p.name)}</span>${typeof ovrPill === 'function' ? ovrPill(p) : ''}</b><small>${rkTxt(p)} · Ø ${f1(displayAvg(p))}</small><span class="tal-tags">${talTags(p)}</span></div>
      <div class="ta-r">${talStars(p)}${rankSpark(p)}</div></div>`).join('');
  return `${hero}<div class="list table rklist tallist">${rows}</div>
    <p class="hint">Die größten Talente der Tour (bis 23 Jahre). Sterne = Potenzial, Kurve = Weg durch die Weltrangliste (oben = besser). Wer an dir vorbeizieht oder dich schlägt, wird schnell zum Rivalen.</p>`;
}
function talentHistHTML(p) {
  const h = (p.hist || []).filter(x => x[1] || x[2]);
  if (h.length < 1 || p.user) return '';
  return `<div class="sec">Werdegang</div><div class="list">${h.slice().reverse().map(x => `<div class="li"><div class="kw">${x[0]}</div><div class="nmc"><b>${x[1] ? 'Platz ' + x[1] : 'ohne Rang'}</b><small>Ø ${f1(x[2])}${x[3] ? ' · ' + x[3] + ' Jahre' : ''}</small></div></div>`).join('')}</div>`;
}

/* ---------------- Rituale vor dem Match ---------------- */
const RITUALS = {
  none: { t: 'Keins', d: 'Einfach rauf auf die Bühne.' },
  warm: { t: 'Einwerfen', d: 'Zehn Minuten am Practice-Board – du startest warm. Gegner etwa 1 % schwächer, kostet ein wenig Frische.' },
  song: { t: 'Walk-on feiern', d: 'Mit dem Publikum einlaufen, abklatschen, Arme hoch. Bei Heimspielen oder als Publikumsliebling verliert der Gegner Nerven; auf großen Bühnen gibt es Popularität.' },
  focus: { t: 'Fokus-Routine', d: 'Kopfhörer, Atemübung, Tunnelblick. Je größer der Druck im Match, desto stärker wackeln die Nerven des Gegners.' },
};
function ritual() { if (!S.ritual) S.ritual = { sel: 'none', last: null, streak: 0, n: {} }; return S.ritual; }
function ritualHabit(k) { const r = ritual(); return k !== 'none' && r.last === k ? 1 + Math.min(r.streak, 5) * 0.1 : 1; }
function ritualHTML(ctx) {
  if (!S || !ctx || !(ctx.kind === 'tour' || ctx.kind === 'qual')) return '';
  const r = ritual();
  return `<div class="ritual"><span class="kicker">Ritual vor dem Match</span><div class="chips">${Object.entries(RITUALS).map(([k, x]) => `<button class="chip ${r.sel === k ? 'on' : ''}" data-rit="${k}" onclick="ritualSel('${k}')">${x.t}</button>`).join('')}</div>
    <small id="rit_hint">${esc(ritualHint(r.sel))}</small></div>`;
}
function ritualHint(k) {
  const r = ritual(), hab = ritualHabit(k);
  return RITUALS[k].d + (k !== 'none' && r.last === k && r.streak ? ` Gewohnheit: ${r.streak}× in Folge (Wirkung ×${hab.toFixed(1).replace('.', ',')}).` : '');
}
function ritualSel(k) {
  ritual().sel = k;
  document.querySelectorAll('.ritual [data-rit]').forEach(b => b.classList.toggle('on', b.dataset.rit === k));
  const h = $('#rit_hint'); if (h) h.textContent = ritualHint(k);
}
// direkt bevor das Match angelegt wird (beginMatch)
function ritualApply(players, ctx) {
  if (!S || !ctx || !(ctx.kind === 'tour' || ctx.kind === 'qual')) return;
  const r = ritual(), k = r.sel || 'none';
  const hab = ritualHabit(k);
  if (k !== 'none') { r.streak = r.last === k ? r.streak + 1 : 1; r.last = k; r.n[k] = (r.n[k] || 0) + 1; }
  else { r.streak = 0; r.last = null; }
  const bot = players.find(p => p.bot); if (!bot || k === 'none') return;
  const e = EV[ctx.type] || {}, big = e.major || (typeof isTv === 'function' && isTv(ctx.type));
  if (k === 'warm') {
    bot.avg = +(bot.avg * (1 - 0.01 * hab)).toFixed(1);
    const Pr = typeof pro === 'function' ? pro() : null; if (Pr && !S.ended) Pr.fresh = +clamp(Pr.fresh - 1, 0, 100).toFixed(1);
  }
  if (k === 'song') {
    const venue = CITY[ctx.venue], home = venue && venue[2] === U().country;
    const fav = home || popOf() >= 50;
    bot.clutch = +clamp((bot.clutch || 0) - (fav ? 0.14 : 0.04) * hab, -1, 1).toFixed(2);
    if (big && typeof popAdd === 'function') popAdd(0.25);
  }
  if (k === 'focus') bot.clutch = +clamp((bot.clutch || 0) - 0.3 * hab * clamp(ctx.pressure || 0, 0, 1), -1, 1).toFixed(2);
}

if (typeof ACHIEVEMENTS !== 'undefined') ACHIEVEMENTS.push(
  { id: 'x_ritual', t: 'Gewohnheitstier', d: 'Zieh dasselbe Ritual 5 Matches in Folge durch', c: s => !!(s.ritual && s.ritual.streak >= 5) },
  { id: 'x_young', t: 'Die nächste Generation', d: 'Ein junges Talent wird zu deinem Rivalen', c: s => Object.values(s.rivals || {}).some(r => r.young) },
);
