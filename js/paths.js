/* ============================================================
   DARTS – Karriere-Wege
   Amateur-Start (Kneipenliga & Amateur Opens) · Szenarien mit
   fester Startlage · Hardcore-Modus · nach dem Karriereende als
   TV-Experte oder Trainer eines Talents
   ============================================================ */

/* ================= Amateur-Start ================= */
EV.pub = { label: 'Kneipenliga', tier: 'Amateur', fmt: [4, 3, 3], prize: [150, 80, 40, 0], ranking: false };
EV.am = { label: 'Amateur Open', tier: 'Amateur', fmt: [5, 4, 4, 3, 3], prize: [1200, 600, 300, 150, 75, 0], ranking: false };
SEEDS.pub = 0; SEEDS.am = 8;
const AM_PTS = { pub: [10, 6, 3, 1], am: [30, 18, 10, 5, 2] }; // Sieger, Finale, Halbfinale, …
const AM_OPENS = ['Frühjahrs-Open', 'Sommer-Open', 'Herbst-Open', 'Landesmeisterschaft'];
const amActive = () => !!(S && S.amateur && !S.amateur.ended && !S.ended);
const amPlayers = () => S.players.filter(p => p.am && !p.retired);

function startAmateur() {
  const u = U();
  for (let i = 0; i < 44; i++) {
    const country = R.chance(0.75) ? u.country : weightedCountry();
    S.players.push({
      id: S.players.length, name: uniqueName(country), nick: '', country, age: R.int(19, 61),
      avg: +clamp(R.normal(64, 7), 46, 80).toFixed(1), dbl: +R.normal(-0.01, 0.02).toFixed(3),
      card: false, cardUntil: 0, retired: false, am: true, talent: 0, clutch: +clamp(R.normal(0, 0.5), -1, 1).toFixed(2), ...blankRecord()
    });
  }
  S.amateur = { since: S.season, pts: {}, done: false, ended: false, why: '' };
  S.calendar = genCalendar();
  S.evIdx = 0;
  S.news = S.news.filter(n => !/Ohne Tour Card führt/.test(n.text));
  addNews(`Ganz unten fängt alles an: Kneipenliga in ${homeCity()}. Werde Top 2 der Amateur-Rangliste oder gewinne ein Amateur Open – dann wartet die Q-School.`, 'big');
}
function pathCalendar(cal) {
  if (!amActive()) return;
  const city = homeCity();
  let n = 0;
  for (const kw of [4, 6, 8, 11, 13, 15, 18, 21, 23, 26, 28, 33, 36, 39, 42, 45]) cal.push({ kw, wd: 3, days: 1, type: 'pub', name: `Kneipenliga · Spieltag ${++n}`, done: false, city });
  [9, 20, 31, 43].forEach((kw, i) => cal.push({ kw, wd: 6, days: 1, type: 'am', name: `Amateur Open · ${AM_OPENS[i]}`, done: false, city }));
}
function pathField(ev, withUser) {
  if (ev.type === 'pub') {
    const pool = R.shuffle(amPlayers()).slice(0, withUser ? 7 : 8).map(p => p.id);
    return withUser ? [0, ...pool] : pool;
  }
  if (ev.type === 'am') {
    const pts = (S.amateur && S.amateur.pts) || {};
    const pool = amPlayers().sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0) || b.avg - a.avg).slice(0, withUser ? 31 : 32).map(p => p.id);
    return withUser ? [0, ...pool] : pool;
  }
  // Trainer: ein Schützling ohne Tour Card ist bei der Q-School immer gemeldet
  if (ev.type === 'qs' && S.post && S.post.role === 'coach') {
    const p = P(S.post.pid);
    if (p && !p.card && !p.retired) {
      const pool = R.shuffle(activePlayers().filter(x => !x.card && !x.user && x.id !== p.id)).slice(0, 127).map(x => x.id);
      return R.shuffle([p.id, ...pool]);
    }
  }
  if (ev.type === 'ct' && withUser && S.amateur && S.amateur.done && !S.amateur.ended && !U().card) {
    const non = activePlayers().filter(p => !p.card && !p.user).sort((a, b) => b.ct - a.ct || oom(b) - oom(a) || b.avg - a.avg).slice(0, 63);
    return [0, ...non.map(p => p.id)];
  }
  return null;
}
function pathEligibility(ev) {
  if (S.post) return 'no';
  if (ev.type === 'pub' || ev.type === 'am') return amActive() ? 'yes' : 'no';
  if (amActive() && !S.amateur.done) return 'no';
  if (amActive() && S.amateur.done && ev.type === 'ct' && !U().card) return 'yes';
  return null;
}
function pathNotEligible(ev) {
  if (S.post) return S.post.role === 'tv' ? 'Du bist jetzt TV-Experte.' : 'Du bist jetzt Trainer.';
  if (amActive() && !S.amateur.done) return 'Noch bist du Amateur: Erspiel dir in der Kneipenliga und bei den Amateur Opens den Weg zur Q-School.';
  return null;
}
function amTable() {
  const pts = (S.amateur && S.amateur.pts) || {};
  return [U(), ...amPlayers()].map(p => ({ id: p.id, n: p.name, pts: pts[p.id] || 0, avg: p.avg }))
    .sort((a, b) => b.pts - a.pts || (b.id === 0) - (a.id === 0) || b.avg - a.avg);
}
function amQualify(why) {
  const A = S.amateur; if (!A || A.done) return;
  A.done = true; A.why = why;
  addNews(`Geschafft: ${why}! Nächstes Jahr wartet die Q-School – und ab sofort darfst du auf der Challenge Tour antreten.`, 'big');
  if (typeof paperAdd === 'function') paperAdd(90, `Aus der Kneipe auf die große Bühne: ${U().name}`, `${why}. Der Weg zur Q-School ist frei.`, 'me');
  if (typeof feedPost === 'function') feedPost({ k: 'me', text: 'Der erste Schritt ist gemacht. Q-School, ich komme!', boost: 2 });
  if (typeof popAdd === 'function') popAdd(4);
}
// nach jedem Turnier (auch simuliert)
function careerPathAfterTour(T, ev, silent) {
  if (silent) return;
  if ((T.type === 'pub' || T.type === 'am') && S.amateur) {
    const tab = AM_PTS[T.type], pts = S.amateur.pts;
    const ids = new Set(Object.keys(T.elim).map(Number)); if (T.winner != null) ids.add(T.winner);
    for (const id of ids) {
      const back = id === T.winner ? 0 : T.rounds - T.elim[id] + 1; // 0 = Sieger, 1 = Finale, …
      if (back < tab.length) pts[id] = (pts[id] || 0) + tab[back];
    }
    if (T.type === 'am' && T.winner === 0) amQualify(`Sieg bei ${ev.name}`);
  }
  if (S.post) postAfterTour(T, ev);
  if (S.scenario && !S.scenario.res) scnCheck(false);
}
function pathSummaryEvents(summary) {
  // Amateur-Saison auswerten
  if (amActive()) {
    const rk = amTable().findIndex(r => r.id === 0) + 1;
    if (!S.amateur.done && rk <= 2) amQualify(`Platz ${rk} der Amateur-Rangliste`);
    if (S.amateur.done) {
      S.amateur.ended = true;
      summary.events.push(`Amateur-Saison beendet (Platz ${rk}). ${S.amateur.why}${U().card ? ' – und die Tour Card hast du auch schon!' : ' – nächste Station: Q-School!'}`);
    } else {
      summary.events.push(`Amateur-Rangliste: Platz ${rk}. Für die Q-School reicht es noch nicht – noch ein Jahr Kneipenliga.`);
      S.amateur.pts = {};
    }
  }
  if (S.scenario && !S.scenario.res) scnCheck(true, summary);
}
function amHomeHTML() {
  if (!amActive()) return '';
  const tab = amTable(), me = tab.findIndex(r => r.id === 0);
  const rows = tab.slice(0, 6);
  if (me >= 6) rows.push(tab[me]);
  return `<div class="sec">Amateur-Rangliste <span>${S.amateur.done ? 'Q-School-Ticket sicher' : 'Top 2 → Q-School'}</span></div>
    <div class="list">${rows.map(r => `<div class="li ${r.id === 0 ? 'me' : ''}"><div class="kw">${tab.indexOf(r) + 1}</div><div class="nmc"><b>${esc(r.id === 0 ? 'Du' : r.n)}</b></div><div class="val">${r.pts} Pkt.</div></div>`).join('')}</div>
    <p class="hint">Kneipenliga: Sieg 10, Finale 6, Halbfinale 3, Viertelfinale 1 Punkt. Amateur Open: 30/18/10/5/2. ${S.amateur.done ? esc(S.amateur.why) + '.' : 'Ein Sieg bei einem Amateur Open bringt das Ticket sofort.'}</p>`;
}

/* ================= Szenarien ================= */
const SCENARIOS = {
  card: { t: 'Die Tourkarte retten', d: 'Herbst, knapp außerhalb der Top 64, deine Tour Card läuft aus. Vier Turniere bleiben – zwei Players-Series-Tage, die Series Finals und die WM.', goal: 'Am Saisonende in den Top 64 stehen' },
  comeback: { t: 'Das Comeback', d: 'Du bist 40, einst Weltmeister, seit Jahren raus. Die Fans erinnern sich – die Tour nicht. Ohne Tour Card zurück in die Q-School.', goal: 'Die Tour Card zurückholen (in dieser Saison)' },
  champ: { t: 'Der Titelverteidiger', d: 'Du bist amtierender Weltmeister. Alle wollen dich schlagen, jede Niederlage ist eine Schlagzeile.', goal: 'Den WM-Titel verteidigen (mindestens: Top 8 halten)' },
  prodigy: { t: 'Das Wunderkind', d: '17 Jahre, Tour Card über die Nachwuchs-Tour, die Presse schreibt dich schon jetzt zum Superstar.', goal: 'Top 32 der Weltrangliste bis Ende der zweiten Saison' },
};
function scnSetup(id) {
  const u = U(), sc = SCENARIOS[id], y = seasonYear();
  S.scenario = { id, t: sc.t, goal: sc.goal, until: S.season + (id === 'prodigy' ? 1 : 0), res: null };
  const giveRank = (target, wk) => {
    rollRanking(nowWeek());
    const r = ranking().filter(p => !p.user), ref = r[target - 1];
    let amt = Math.max(0, Math.round((oom(ref) * 0.985 - oom(u)) / 100) * 100);
    addRankPrize(u, amt, wk); u.prize[0] += amt; u.earn = (u.earn || 0) + amt;
    rollRanking(nowWeek());
    // nachjustieren, bis der Zielplatz erreicht ist
    for (let k = 0, add; k < 12 && rankOf(0) > target; k++) {
      add = Math.max(100, Math.ceil((oom(ranking()[target - 1]) - oom(u) + 1) / 100) * 100);
      addRankPrize(u, add, wk); u.prize[0] += add; u.earn += add; amt += add; rollRanking(nowWeek());
    }
    return amt;
  };
  if (id === 'card') {
    // Saison bis in den Herbst im Hintergrund laufen lassen
    while (currentEvent() && currentEvent().kw < 42) simulateEvent(currentEvent(), false, true);
    u.card = true; u.cardUntil = S.season; S.flags.card = true;
    const amt = giveRank(67, weekNo(30));
    u.pc = (pcRanking()[52] || { pc: 0 }).pc + 500;
    u.sw = R.int(24, 30); u.sl = R.int(28, 34);
    S.money = Math.round(amt * 0.35);
    S.news = [];
    addNews(`KW ${currentEvent().kw}: Platz ${rankOf(0)} der Weltrangliste – und deine Tour Card läuft am Saisonende aus. Nur die Top 64 behalten sie.`, 'big');
  }
  if (id === 'comeback' || id === 'prodigy') { u.age = id === 'comeback' ? 40 : 17; u.born = y - u.age; }
  if (id === 'comeback') {
    u.titles = 7; u.majors = 2; u.wc = 1;
    const by = S.baseYear || y;
    u.titleList = [
      { s: null, y: by - 9, n: evName('matchplay', 'Summer Matchplay'), major: true },
      { s: null, y: by - 11, n: evName('wc', 'Weltmeisterschaft'), major: true },
      { s: null, y: by - 11, n: `${evName('pc', 'Players Series')} 7`, major: false },
      { s: null, y: by - 12, n: `${evName('et', 'Euro Tour')} · ${ET_NAMES[2]}`, major: false },
      { s: null, y: by - 13, n: `${evName('pc', 'Players Series')} 15`, major: false },
      { s: null, y: by - 13, n: `${evName('pc', 'Players Series')} 3`, major: false },
      { s: null, y: by - 14, n: `${evName('et', 'Euro Tour')} · ${ET_NAMES[5]}`, major: false },
    ];
    S.pop = S.popStart = 42;
    addNews('Er ist zurück! Der Ex-Weltmeister will es mit 40 noch einmal wissen – Start bei der Q-School.', 'big');
  }
  if (id === 'champ') {
    const h = S.honours && S.honours.wc && S.honours.wc[0];
    if (h && h.w != null && h.w !== 0) {
      const old = P(h.w);
      old.wc = Math.max(0, (old.wc || 0) - 1); old.titles = Math.max(0, old.titles - 1); old.majors = Math.max(0, old.majors - 1);
      const k = old.titleList.findIndex(t => /Weltmeisterschaft|WM/.test(t.n) || t.n === evName('wc', 'Weltmeisterschaft'));
      if (k >= 0) old.titleList.splice(k, 1);
      h.ru = h.w; h.w = 0;
    } else (S.honours.wc = S.honours.wc || []).unshift({ y, w: 0, ru: null, sc: '7–4' });
    u.card = true; u.cardUntil = S.season + 1; S.flags.card = true;
    u.titles = 4; u.majors = 2; u.wc = 1;
    u.titleList = [{ s: S.season - 1, y: y - 1, n: evName('wc', 'Weltmeisterschaft'), major: true }, { s: S.season - 1, y: y - 1, n: evName('gs', 'Grand Slam'), major: true },
      { s: S.season - 1, y: y - 1, n: `${evName('pc', 'Players Series')} 11`, major: false }, { s: S.season - 1, y: y - 1, n: `${evName('et', 'Euro Tour')} · ${ET_NAMES[4]}`, major: false }];
    giveRank(3, weekNo(52, y - 1));
    S.titles.unshift({ season: S.season - 1, year: y - 1, name: evName('wc', 'Weltmeisterschaft'), type: 'wc', major: true });
    S.money = 400000;
    S.pop = S.popStart = 62;
    addNews(`Der Weltmeister ist zurück auf der Tour: ${u.name} startet als Gejagter in die Saison ${y}.`, 'big');
  }
  if (id === 'prodigy') {
    u.card = true; u.cardUntil = S.season + 1; S.flags.card = true;
    S.pop = S.popStart = 22;
    addNews(`Mit 17 auf der Tour: ${u.name} gilt als größtes Talent seit Jahren.`, 'big');
  }
  rollRanking(nowWeek());
}
function scnRank() { return oom(U()) > 0 && !U().retired ? rankOf(0) : null; }
function scnStatus() {
  const sc = S.scenario; if (!sc) return '';
  const rk = scnRank();
  if (sc.id === 'card') return `Aktuell Platz ${rk || '–'} · Top 64 nötig`;
  if (sc.id === 'comeback') return U().card ? 'Tour Card zurückgeholt!' : 'Noch ohne Tour Card · Q-School oder Top 2 der Challenge Tour';
  if (sc.id === 'champ') return `Aktuell Platz ${rk || '–'} · WM in KW 51`;
  if (sc.id === 'prodigy') return `Aktuell Platz ${rk || '–'} · Ziel Top 32 bis Ende ${seasonYear(sc.until)}`;
  return '';
}
// atEnd: Saisonende (nach Tour-Card-Vergabe)
function scnCheck(atEnd, summary) {
  const sc = S.scenario, rk = scnRank();
  let res = null, txt = '';
  if (sc.id === 'card' && atEnd) {
    const top64 = ranking().filter(p => p.card || p.user).slice(0, 64).some(p => p.user);
    res = top64 ? 'won' : 'lost'; txt = top64 ? `Tour Card gerettet – Platz ${rk}!` : `Tour Card verloren (Platz ${rk || '–'}).`;
  }
  if (sc.id === 'comeback') {
    if (U().card || (atEnd && ctRanking().slice(0, 2).some(p => p.user && p.ct > 0))) { res = 'won'; txt = 'Die Tour Card ist zurück – was für ein Comeback!'; }
    else if (atEnd) { res = 'lost'; txt = 'Das Comeback ist (vorerst) gescheitert – keine Tour Card.'; }
  }
  if (sc.id === 'champ') {
    if (S.titles.some(t => t.season === S.season && t.type === 'wc')) { res = 'won'; txt = 'Titel verteidigt! Zweimal Weltmeister in Folge.'; }
    else if (atEnd) { res = rk && rk <= 8 ? 'part' : 'lost'; txt = rk && rk <= 8 ? `WM-Titel weg, aber Top 8 gehalten (Platz ${rk}).` : `Titel weg und aus den Top 8 gefallen (Platz ${rk || '–'}).`; }
  }
  if (sc.id === 'prodigy') {
    if (rk && rk <= 32) { res = 'won'; txt = `Top 32 erreicht (Platz ${rk}) – das Wunderkind hält, was es verspricht!`; }
    else if (atEnd && S.season >= sc.until) { res = 'lost'; txt = `Nicht in den Top 32 (Platz ${rk || '–'}). Die Erwartungen waren zu groß.`; }
  }
  if (!res) return;
  sc.res = res; sc.txt = txt; sc.y = seasonYear();
  addNews(`Szenario „${sc.t}“: ${txt}`, res === 'lost' ? 'bad' : 'big');
  if (summary) summary.events.push(`Szenario „${sc.t}“: ${txt}`);
  if (res === 'won') { S.scnWon = (S.scnWon || 0) + 1; if (typeof confetti === 'function' && !summary) setTimeout(confetti, 300); }
}
function scnHomeHTML() {
  const sc = S.scenario; if (!sc) return '';
  const st = sc.res ? sc.txt : scnStatus();
  return `<div class="card scn-card ${sc.res || ''}"><span class="kicker">${esc(sc.t)}</span>
    <b>${esc(sc.goal)}</b><small>${esc(st)}</small>${sc.res ? `<span class="tag ${sc.res === 'won' ? 't-major' : ''}">${sc.res === 'won' ? 'Geschafft' : sc.res === 'part' ? 'Teilweise geschafft' : 'Verfehlt'}</span>` : ''}</div>`;
}

/* ================= Start-Auswahl beim Anlegen ================= */
const START_MODES = {
  qs: ['Ohne Tour Card – Q-School & Challenge Tour', 'Der klassische Weg: Q-School im Januar, sonst die Challenge Tour.'],
  card: ['Mit Tour Card', 'Du startest direkt auf der Tour – ohne Punkte, aber mit allen Turnieren.'],
  amateur: ['Ganz unten – Kneipenliga', 'Kneipenliga, Amateur Opens, kleines Preisgeld. Erst als Top 2 der Amateur-Rangliste oder mit einem Open-Sieg geht es zur Q-School.'],
};
function startOptsHTML() {
  return `<select id="c_start" onchange="startHint()">${Object.entries(START_MODES).map(([k, [t]]) => `<option value="${k}" ${k === 'qs' ? 'selected' : ''}>${t}</option>`).join('')}
    <optgroup label="Szenarien">${Object.entries(SCENARIOS).map(([k, s]) => `<option value="s:${k}">Szenario: ${s.t}</option>`).join('')}</optgroup></select>
    <p class="hint" id="c_start_hint">${START_MODES.qs[1]}</p>
    <div class="switch"><span>Hardcore-Modus<small>Ein Leben: nur eine Korrektur pro Leg, kein Laden alter Spielstände, Aufgeben zählt als Niederlage.</small></span><input type="checkbox" id="c_hc"></div>`;
}
function startHint() {
  const v = $('#c_start').value, h = $('#c_start_hint');
  if (!h) return;
  if (v.startsWith('s:')) { const s = SCENARIOS[v.slice(2)]; h.innerHTML = `${esc(s.d)}<br><b>Ziel:</b> ${esc(s.goal)}${v === 's:comeback' ? ' · Alter wird auf 40 gesetzt.' : v === 's:prodigy' ? ' · Alter wird auf 17 gesetzt.' : ''}`; }
  else h.textContent = START_MODES[v][1];
}
// newCareer-Hook: o.mode = 'amateur' | 's:<id>', o.hardcore
function pathInit(o) {
  if (o.hardcore) S.hardcore = true;
  if (o.mode === 'amateur') startAmateur();
  else if (o.mode && o.mode.startsWith('s:')) { scnSetup(o.mode.slice(2)); if (o.mode !== 's:card') S.pl = null; } // Elite League nach dem neuen Ranglistenplatz besetzen (Szenario „Karte“ ist schon mitten in der Saison)
}

/* ================= Hardcore ================= */
const hcOn = () => !!(S && S.hardcore);
function hcBlockUndo() {
  if (!AM || !isCareerCtx(AM.ctx) || !hcOn()) return false;
  const M = AM.M, leg = `${(M.sets || []).join('-')}|${(M.legs || []).join('-')}`;
  if (AM.hcLeg !== leg) { AM.hcLeg = leg; return false; }
  toast('Hardcore: nur eine Korrektur pro Leg');
  return true;
}

/* ================= Nach dem Karriereende ================= */
function postChoiceHTML() {
  return `<div class="post-pick">
    <button class="rowbtn" onclick="startPost('tv')">${ic('mic', 20)}<span>Als TV-Experte</span><small>Tipps im Studio, Gage pro Sendung</small></button>
    <button class="rowbtn" onclick="pickProtege()">${ic('users', 20)}<span>Als Trainer</span><small>Mach ein Talent zum Weltmeister</small></button></div>`;
}
function retireUserForPost() {
  const u = U(); u.retired = true; u.card = false;
}
function startPost(role, pid) {
  if (!S.ended) return;
  retireUserForPost();
  S.post = { role, since: seasonYear(), rep: 30, tips: { n: 0, hit: 0 }, pid: pid ?? null, focus: 'score', lastKw: null, lastEarn: pid != null ? P(pid).earn || 0 : 0, ms: {}, sparKw: null, fees: 0 };
  addNews(role === 'tv' ? `${U().name} wechselt ins TV-Studio und wird Darts-Experte.` : `${U().name} wird Trainer von ${P(pid).name}.`, 'big');
  closeModal(); save(); TAB = 'home'; renderHub();
}
function pickProtege() {
  const cand = activePlayers().filter(p => !p.user && !p.am && p.age <= 21)
    .sort((a, b) => (b.talent || 0) * 3 + b.avg / 10 - ((a.talent || 0) * 3 + a.avg / 10)).slice(0, 10);
  const three = R.shuffle(cand).slice(0, 3).sort((a, b) => b.avg - a.avg);
  if (!three.length) return toast('Gerade gibt es keine jungen Talente');
  const stars = t => '★'.repeat(clamp(Math.round((t || 0) + 1), 1, 4));
  modal(`<span class="kicker">Trainer werden</span><h2>Wen nimmst du unter deine Fittiche?</h2>
    <p class="hint nomt">Du verdienst 10 % des Preisgelds deines Schützlings. Jede Woche legst du den Trainingsschwerpunkt fest.</p>
    <div class="list">${three.map(p => `<div class="li" onclick="startPost('coach',${p.id})"><span class="fl">${flagOf(p.country)}</span><div class="nmc"><b>${esc(p.name)}</b><small>${p.age} Jahre · Ø ${f1(displayAvg(p))} · Talent ${stars(p.talent)}${oom(p) > 0 ? ' · #' + rankOf(p.id) : ''}</small></div>${ic('plus', 18)}</div>`).join('')}</div>
    <button class="btn ghost block" style="margin-top:12px" onclick="closeModal()">Abbrechen</button>`);
}
function postFee(ev) { const e = EV[ev.type] || {}; return Math.round((e.major ? 4000 : 1500) * (0.6 + S.post.rep / 100) / 50) * 50; }
const postStudio = ev => ev && isTv(ev.type) && ev.type !== 'pl' && ev.type !== 'wcup';
function postCardHTML() {
  if (!S.ended) return null;
  if (!S.post) {
    return `<div class="hero t-wm"><div class="hero-top"><span class="tag">Karriereende</span></div><div class="evname">Und jetzt?</div>
      <div class="meta">${S.ended.tier ? 'Hall of Fame: ' + esc(S.ended.tier) + ' · ' : ''}Die Darts-Welt dreht sich weiter – bleib dabei.</div>${postChoiceHTML()}</div>`;
  }
  const Po = S.post;
  if (seasonOver()) return `<div class="hero t-wm"><div class="hero-top"><span class="tag">Saisonende</span></div><div class="evname">Saison ${seasonYear()} beendet</div><button class="btn primary block" onclick="doEndSeason()">Saisonbilanz</button></div>`;
  const ev = currentEvent();
  if (Po.role === 'tv') {
    const studio = postStudio(ev);
    return `<div class="hero t-${tierCls(ev.type)}"><div class="hero-head">${emblem(ev.type, 56, ev)}<div><span class="kicker">${studio ? 'Im Studio' : 'Studiofrei'} · KW ${ev.kw}</span><div class="evname">${esc(ev.name)}</div><div class="venue">${esc(ev.city || '')}</div></div></div>
      <div class="facts3"><div><b>${Po.rep}</b><span>Ansehen</span></div><div><b>${Po.tips.hit}/${Po.tips.n}</b><span>Tipps richtig</span></div><div><b>${shortMoney(Po.fees)}</b><span>Gagen</span></div></div>
      ${studio ? `<p class="meta">Gage für diese Sendung: ${money(postFee(ev))}. Wer gewinnt?</p><button class="btn primary block lg" onclick="postTip()">Tipp abgeben</button>`
      : `<div class="row"><button class="btn primary lg" onclick="postToStudio()">Zur nächsten Sendung</button></div>`}</div>`;
  }
  const p = P(Po.pid);
  if (!p || p.retired) return `<div class="hero t-wm"><div class="evname">Dein Schützling hat aufgehört</div><button class="btn primary block" onclick="pickProtege()">Neues Talent suchen</button></div>`;
  const inField = eventHasPlayer(ev, p.id);
  const kw = ev.kw;
  return `<div class="hero t-${tierCls(ev.type)}"><div class="hero-head">${avatar(p, 56)}<div><span class="kicker">Dein Schützling · ${p.age} Jahre</span><div class="evname">${esc(p.name)}</div><div class="venue">${p.card ? 'Tour Card' : 'Ohne Tour Card'}${oom(p) > 0 ? ' · Weltrang ' + rankOf(p.id) : ''} · ${p.titles} Titel</div></div></div>
    <div class="facts3"><div><b>${f1(displayAvg(p))}</b><span>Average</span></div><div><b>${p.sw}–${p.sl}</b><span>Bilanz</span></div><div><b>${Po.rep}</b><span>Trainer-Ansehen</span></div></div>
    <label class="nomt">Trainingsschwerpunkt</label><div class="chips">${[['score', 'Scoring'], ['dbl', 'Doppel'], ['mental', 'Nerven']].map(([k, t]) => `<button class="chip ${Po.focus === k ? 'on' : ''}" onclick="S.post.focus='${k}';save();renderHub()">${t}</button>`).join('')}</div>
    <p class="meta">Als Nächstes: ${esc(ev.name)} (KW ${kw}) – ${inField ? 'dein Schützling ist dabei' : 'ohne deinen Schützling'}.</p>
    <div class="row"><button class="btn primary lg" onclick="postSimNext()">${inField ? 'Turnier verfolgen' : 'Zum nächsten Turnier'}</button>
      <button class="btn" style="flex:.8" ${Po.sparKw === `${seasonYear()}-${kw}` ? 'disabled' : ''} onclick="postSpar()">Trainingsmatch</button></div>
    ${(p.recent || []).length ? `<p class="small mut" style="margin-top:10px">Zuletzt: ${(p.recent || []).slice(0, 4).map(r => esc(r.e.replace(/^.*· /, '')) + ' ' + r.r).join(' · ')}</p>` : ''}</div>`;
}
function eventHasPlayer(ev, id) {
  try { return ev.type === 'wcup' ? wcupTeams(false).some(t => t.p.includes(id)) : fieldFor(ev, false).includes(id); } catch (e) { return false; }
}
function postToStudio() {
  let n = 0;
  while (!seasonOver() && !postStudio(currentEvent()) && n++ < 80) skipEvent();
  save(); renderHub();
}
function postTip() {
  const ev = currentEvent();
  const field = fieldFor(ev, false).map(P).sort((a, b) => oom(b) - oom(a));
  const fav = field.slice(0, 8);
  const dark = R.shuffle(field.slice(8, 40)).slice(0, 2);
  modal(`<span class="kicker">${esc(ev.name)} · Studio</span><h2>Dein Tipp: Wer gewinnt?</h2>
    <p class="hint nomt">Ein richtiger Favoriten-Tipp bringt Ansehen, ein richtiger Außenseiter-Tipp noch viel mehr. Danebenliegen kostet etwas Ansehen.</p>
    <div class="list">${fav.concat(dark).map(p => `<div class="li" onclick="postResolve(${p.id})"><span class="fl">${flagOf(p.country)}</span><div class="nmc"><b>${esc(p.name)}</b><small>#${rankOf(p.id)} · Ø ${f1(displayAvg(p))}${dark.includes(p) ? ' · Außenseiter' : ''}</small></div></div>`).join('')}</div>`);
}
function postResolve(pick) {
  closeModal();
  const ev = currentEvent(), Po = S.post;
  const favRank = rankOf(pick);
  skipEvent();
  const fee = postFee(ev);
  const hit = ev.winner === pick;
  Po.tips.n++;
  let bonus = 0;
  if (hit) { Po.tips.hit++; bonus = Math.round(fee * (favRank > 8 ? 1.5 : 0.5)); Po.rep = clamp(Po.rep + (favRank > 8 ? 12 : favRank > 3 ? 6 : 3), 0, 100); }
  else Po.rep = clamp(Po.rep - 2, 0, 100);
  book(`TV-Studio ${ev.name}`, fee + bonus); Po.fees += fee + bonus;
  const W = P(ev.winner);
  modal(`<span class="kicker">${esc(ev.name)}</span><h2>${hit ? 'Richtig getippt!' : 'Daneben'}</h2>
    <p>${esc(W.name)} gewinnt${ev.final ? ' – Finale: ' + esc(ev.final) : ''}.</p>
    <p class="mut">Dein Tipp: ${esc(P(pick).name)} (#${favRank}). Gage ${money(fee)}${bonus ? ' + Bonus ' + money(bonus) : ''}. Ansehen jetzt ${Po.rep}.</p>
    <button class="btn primary block" onclick="closeModal();renderHub()">Weiter</button>`);
  if (hit && favRank > 8) addNews(`Expertenwissen: ${U().name} hat den Überraschungssieg von ${W.name} vorhergesagt.`, 'good');
  save();
}
function postSimNext() {
  const Po = S.post, p = P(Po.pid);
  let n = 0;
  // bis einschließlich des nächsten Turniers des Schützlings
  while (!seasonOver() && n++ < 80) {
    const ev = currentEvent(), mine = eventHasPlayer(ev, p.id);
    skipEvent();
    if (mine) { const r = p.recent && p.recent[0]; toast(`${esc(ev.name)}: ${esc(p.name)} – ${r ? esc(r.r) : '–'}`); break; }
  }
  save(); renderHub();
}
// Wöchentliche Entwicklung des Schützlings + Provision + Meilensteine
function postAfterTour(T, ev) {
  const Po = S.post;
  if (Po.role !== 'coach') return;
  const p = P(Po.pid); if (!p || p.retired) return;
  const wk = `${seasonYear()}-${ev.kw}`;
  if (Po.lastKw !== wk) {
    Po.lastKw = wk;
    const base = (0.02 + Math.max(0, p.talent || 0) * 0.012 + Po.rep / 4000) * (p.age > 25 ? 0.5 : 1);
    if (Po.focus === 'score') p.avg = +Math.min(104, p.avg + base * 1.2).toFixed(2);
    else p.avg = +Math.min(104, p.avg + base * 0.4).toFixed(2);
    if (Po.focus === 'dbl') p.dbl = +Math.min(0.06, (p.dbl || 0) + 0.0015).toFixed(4);
    if (Po.focus === 'mental') p.clutch = +Math.min(1, (p.clutch || 0) + 0.02).toFixed(3);
  }
  const diff = (p.earn || 0) - (Po.lastEarn || 0);
  if (diff > 0) { const cut = Math.round(diff * 0.1); book(`Trainer-Anteil ${p.name}`, cut); Po.fees += cut; }
  Po.lastEarn = p.earn || 0;
  const ms = (k, txt, rep) => { if (Po.ms[k]) return; Po.ms[k] = seasonYear(); Po.rep = clamp(Po.rep + rep, 0, 100); addNews(txt, 'big'); if (typeof paperAdd === 'function') paperAdd(60, txt, `Trainer ${U().name} hat großen Anteil daran.`, 'me'); };
  const rk = oom(p) > 0 ? rankOf(p.id) : 999;
  if (p.card) ms('card', `${p.name} holt sich die Tour Card!`, 6);
  if (rk <= 64) ms('t64', `${p.name} erstmals in den Top 64`, 4);
  if (rk <= 32) ms('t32', `${p.name} erstmals in den Top 32`, 6);
  if (rk <= 8) ms('t8', `${p.name} ist in der Weltspitze angekommen: Top 8!`, 10);
  if (rk === 1) ms('t1', `${p.name} ist die neue Nummer 1 der Welt!`, 15);
  if (T.winner === p.id && T.type !== 'pl') {
    ms('title', `Erster Titel für ${p.name}: ${ev.name}!`, 8);
    if (EV[T.type] && EV[T.type].major) ms('major', `${p.name} gewinnt den ersten Major-Titel: ${ev.name}!`, 12);
    if (T.type === 'wc') ms('wc', `${p.name} ist Weltmeister! Dein Schützling hat es geschafft.`, 25);
  }
}
function postSpar() {
  const Po = S.post, p = P(Po.pid), ev = currentEvent();
  const u = U();
  beginMatch([{ name: u.name, nick: u.nick, country: u.country, photoKey: ck(0) }, { name: p.name, nick: p.nick, country: p.country, bot: true, avg: +(displayAvg(p)).toFixed(1), dbl: p.dbl || 0, id: p.id }],
    { legs: 3, sets: 0 }, { kind: 'local', title: 'Trainingsmatch', sub: `Gegen deinen Schützling · 501 · First to 3`, start: 501, spar: { pid: p.id, kw: `${seasonYear()}-${ev.kw}` }, back: 'renderHub()' });
}
function sparDone(ref, M) {
  const Po = S && S.post;
  if (!Po || Po.pid !== ref.pid) return renderHub();
  const p = P(ref.pid);
  Po.sparKw = ref.kw;
  let txt;
  if (M.winner === 1) { p.clutch = +Math.min(1, (p.clutch || 0) + 0.05).toFixed(3); txt = `${p.name} schlägt den Trainer – das gibt Selbstvertrauen (Nerven +).`; }
  else { p.avg = +Math.min(104, p.avg + 0.3).toFixed(2); txt = `Du zeigst ${p.name}, wie es geht – Lerneffekt (Average +).`; }
  addNews(txt, 'good'); save(); renderHub(); toast(esc(txt));
}

/* ================= Anzeige-Hooks ================= */
// Szenario steht unter Mehr → Erfolge, nicht mehr auf der Startseite
function pathHomeHTML() { return (hcOn() && !S.ended ? '<p class="hc-line"><span class="tag t-hc">Hardcore</span> Ein Leben – jede Niederlage bleibt.</p>' : '') + amHomeHTML(); }
function pathTags(i) {
  return `${i.hc ? '<span class="tag t-hc">Hardcore</span>' : ''}${i.mode ? `<span class="tag">${esc(i.mode)}</span>` : ''}`;
}
function pathMeta() {
  return { hc: hcOn(), mode: S.post ? (S.post.role === 'tv' ? 'TV-Experte' : 'Trainer') : S.scenario ? S.scenario.t : amActive() ? 'Amateur' : '' };
}

if (typeof ACHIEVEMENTS !== 'undefined') ACHIEVEMENTS.push(
  { id: 'path_am', t: 'Aus der Kneipe', d: 'Erspiel dir als Amateur das Q-School-Ticket', c: s => !!(s.amateur && s.amateur.done) },
  { id: 'path_scn', t: 'Drehbuch umgeschrieben', d: 'Meistere ein Szenario', c: s => (s.scnWon || 0) >= 1 },
  { id: 'path_hc', t: 'Ohne Netz', d: 'Gewinne einen Titel im Hardcore-Modus', c: s => !!s.hardcore && s.titles.length >= 1 },
  { id: 'post_tv', t: 'Der Experte', d: 'Liege als TV-Experte 10-mal richtig', c: s => !!(s.post && s.post.tips && s.post.tips.hit >= 10) },
  { id: 'post_coach', t: 'Meistertrainer', d: 'Dein Schützling gewinnt einen Titel', c: s => !!(s.post && s.post.ms && s.post.ms.title) },
);
