/* ============================================================
   DARTS – Hauptmenü: Navigation, Spielen, Training, Statistik,
   Profil, Onboarding
   ============================================================ */

let NAV = 'play';
let SETUP = null;
let statsPid = null;

function go(n) {
  NAV = n;
  if (n === 'career') return S ? renderHub() : renderCareerMenu();
  if (n === 'play') return renderPlay();
  if (n === 'train') return shell(pageTop('Training', 'Übungen fürs echte Board'), trainingMenu());
  if (n === 'stats') return renderAppStats();
  if (n === 'profile') return renderProfilePage();
}
function shell(top, body) {
  show(top + `<main class="content">${body}</main>` + appNav());
  flushAchievements();
}
function pageTop(title, sub = '') {
  const m = mainProfile();
  return `<header class="apphead"><div><h1>${title}</h1>${sub ? `<span>${sub}</span>` : ''}</div>
    ${m ? `<button class="avbtn" onclick="go('profile')">${avatar(m, 38)}</button>` : ''}</header>`;
}
function appNav() {
  const items = [['play', 'target', 'Spielen'], ['train', 'train', 'Training'], ['career', 'trophy', 'Karriere'], ['stats', 'chart', 'Statistik'], ['profile', 'user', 'Profil']];
  return `<nav class="nav"><div class="in">${items.map(([k, i, t]) => `<button class="${NAV === k ? 'on' : ''}" onclick="${k === 'career' ? 'renderCareerMenu()' : `go('${k}')`}">${ic(i, 22)}<span>${t}</span></button>`).join('')}</div></nav>`;
}

/* ================= Onboarding ================= */
let obPhoto = null;
function renderOnboarding() {
  obPhoto = null;
  const opts = countryOpts('GER');
  show(`<div class="page onboard">
    <div class="brand">${boardSVG(76)}<div><h1>Darts</h1><span>Für das echte Board</span></div></div>
    <p class="lead">Lege dein Spielerprofil an. Statistiken, Trainingsrekorde und Karrieren werden diesem Profil zugeordnet.</p>
    <div class="card">
      <div class="photo-pick" onclick="$('#o_photo').click()"><div id="o_av">${avatar({ name: '?' }, 80)}</div><span>Foto wählen</span></div>
      <input id="o_photo" type="file" accept="image/*" class="hidden" onchange="readPhoto(this.files[0],d=>{obPhoto=d;$('#o_av').innerHTML='<img class=&quot;av&quot; src=&quot;'+d+'&quot; style=&quot;width:80px;height:80px&quot;>'})">
      <label>Name</label><input id="o_name" maxlength="24" placeholder="Dein Name" oninput="if(!obPhoto)$('#o_av').innerHTML=avatar({name:this.value||'?'},80)">
      <div class="row2"><div><label>Nation</label><select id="o_country">${opts}</select></div>
      <div><label>Spitzname</label><input id="o_nick" maxlength="24" placeholder="optional"></div></div>
    </div>
    <button class="btn primary block lg" onclick="finishOnboarding()">Weiter</button>
  </div>`);
}
function finishOnboarding() {
  const name = $('#o_name').value.trim();
  if (!name) return toast('Bitte gib deinen Namen ein');
  const p = addProfile({ name, nick: $('#o_nick').value.trim(), country: $('#o_country').value });
  if (obPhoto) { PHOTOS[p.photoKey] = obPhoto; savePhotos(); }
  go('play');
  if (typeof showTutorial === 'function') setTimeout(() => showTutorial(0), 350);
}

/* ================= Spielen ================= */
function renderPlay() {
  NAV = 'play';
  const m = mainProfile();
  let h = '';
  if (APP.activeMatch) {
    const A = APP.activeMatch;
    h += `<div class="resume-bar" onclick="resumeMatch('app')"><div><span class="kicker">Pausiert · ${esc(A.ctx.sub)}</span><b>${esc(A.M.p.map(p => firstName(p.name)).join(' – '))} · ${scoreText(A.M)}</b></div>${ic('play', 20)}</div>`;
  }
  if (APP.activeCricket) {
    const G = APP.activeCricket;
    h += `<div class="resume-bar" onclick="resumeCricket()"><div><span class="kicker">Pausiert · Cricket ${CR_VARIANTS[G.opts.variant]}</span><b>${esc(G.players.map(p => firstName(p.name)).join(' – '))} · ${G.legs.join('–')}</b></div>${ic('play', 20)}</div>`;
  }
  if (APP.activeParty) {
    const G = APP.activeParty;
    h += `<div class="resume-bar" onclick="resumeParty()"><div><span class="kicker">Pausiert · ${PARTY[G.game].name}</span><b>${esc(G.players.map(p => firstName(p.name)).join(' – '))}${G.game === 'killer' ? '' : ' · Runde ' + Math.min(G.round, G.total) + '/' + G.total}</b></div>${ic('play', 20)}</div>`;
  }
  const meta = readMeta(), li = meta.last && meta[meta.last] && hasSlot(meta.last) ? meta[meta.last] : null;
  if (li) h += `<button class="career-cont" onclick="openSlot(${meta.last})">
      <div class="cc-rank"><span>Welt</span><b class="${li.rank ? '' : 'nr'}">${li.rank || 'NR'}</b></div>
      <div class="cc-text"><span class="kicker">Karriere fortsetzen · Saison ${li.year}</span><b>${esc(li.name)}</b><small>Als Nächstes: ${esc(li.next || '')}</small></div>${ic('play', 22)}</button>`;
  else h += `<button class="career-cont career-new" onclick="renderCareerMenu()">
      <div class="cc-rank">${ic('trophy', 34)}</div>
      <div class="cc-text"><span class="kicker">Karriere-Modus</span><b>Werde Weltmeister</b><small>Q-School, Tour Card, Majors, WM – deine Laufbahn mit Rangliste, Sponsoren, Rivalen und Presse.</small></div>${ic('play', 22)}</button>`;
  if (typeof backupReminderHTML === 'function') h += backupReminderHTML();
  const avg = profileAvg(APP.main);
  h += `<button class="feature" onclick="quickBot()">
      <div class="f-text"><span class="kicker">Schnellstart</span><b>501 gegen Bot</b><small>Bot-Stärke nach deinem Average${avg ? ' (Ø ' + f1(avg) + ')' : ''}</small></div>
      <div class="f-icon">${ic('bot', 34)}</div></button>
    <div class="modes">
      <button onclick="openSetup(false,'x01')"><b>X01</b><small>301 · 501 · 701<br>2–4 Spieler</small>${ic('users', 22)}</button>
      <button onclick="openSetup(false,'cricket')"><b>Cricket</b><small>15–20 & Bull<br>3 Varianten</small>${ic('grid', 22)}</button>
      <button onclick="go('train')"><b>Training</b><small>${Object.keys(TRAININGS).length} Übungen<br>mit Rekorden</small>${ic('train', 22)}</button>
      <button onclick="renderCareerMenu()"><b>Karriere</b><small>Q-School bis WM<br>3 Spielstände</small>${ic('trophy', 22)}</button>
    </div>
    ${typeof cupPlayRowHTML === 'function' ? cupPlayRowHTML() : ''}
    ${planMiniHTML(APP.main)}
    <div class="sec">Partyspiele <span>bis 8 Spieler</span></div>
    <div class="partygrid">${Object.entries(PARTY).map(([k, t]) => `<button onclick="openSetup(false,'party','${k}')"><b>${t.name}</b><small>${t.short}</small></button>`).join('')}</div>`;
  if (APP.lastSetup) h += `<button class="rowbtn" onclick="SETUP=JSON.parse(JSON.stringify(APP.lastSetup));startLocal()">${ic('undo', 18)}<span>Letztes Match wiederholen</span><small>${esc(setupSummary(APP.lastSetup))}</small></button>`;
  const hist = APP.history.slice(0, 8);
  h += `<div class="sec">Letzte Spiele</div><div class="list">${hist.length ? hist.map(histRow).join('') : '<div class="li mut small">Noch keine Spiele.</div>'}</div>`;
  shell(pageTop('Spielen', m ? esc(m.name) : ''), h);
}
function histRow(x) {
  const d = new Date(x.at);
  if (x.kind === 'party') return `<div class="li"><div class="kw">${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.</div>
    <div class="nmc"><b>${x.players.map(p => `<span class="${p.won ? 'wname' : ''}">${esc(firstName(p.name))}</span>`).join(' – ')}</b><small>${esc(x.start)} · ${esc(x.fmt)}</small></div>
    <div class="val">${esc(x.score)}</div></div>`;
  return `<div class="li"><div class="kw">${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.</div>
    <div class="nmc"><b>${x.players.map(p => `<span class="${p.won ? 'wname' : ''}">${esc(p.team ? p.name : firstName(p.name))}</span>`).join(' – ')}</b><small>${x.start} · ${x.teams ? '2 gegen 2 · ' : ''}${esc(x.fmt)} · ${x.players.filter(p => !p.bot).map(p => esc(p.team ? p.name : firstName(p.name)) + (x.kind === 'cricket' ? ' MPR ' + (+p.a).toFixed(2) : ' Ø ' + f1(p.a))).join(', ')}</small></div>
    <div class="val">${esc(x.score)}</div></div>`;
}

/* ---------------- Match-Setup ---------------- */
function setupSummary(s) {
  const names = s.players.map(pl => pl.t === 'p' ? (profile(pl.pid)?.name || '?') : pl.t === 'b' ? `Bot ${pl.avg}` : (pl.name || 'Gast')).map(firstName);
  return `${s.game === 'cricket' ? 'Cricket' : s.game === 'party' ? PARTY[s.pgame || 'killer'].name : s.start} · ${names.join(' – ')}`;
}
function quickBot() {
  const avg = Math.round(profileAvg(APP.main) || (S ? userRating() : 50)) || 50;
  SETUP = { game: 'x01', start: 501, mode: 'legs', to: 3, variant: 'std', rounds: 20, players: [{ t: 'p', pid: APP.main }, { t: 'b', avg }] };
  renderSetup();
}
function openSetup(withBot, game, pgame) {
  SETUP = Object.assign({ game: 'x01', start: 501, mode: 'legs', to: 3, variant: 'std', rounds: 20, players: [{ t: 'p', pid: APP.main }, withBot ? { t: 'b', avg: 50 } : { t: 'g', name: 'Gast' }] },
    APP.lastSetup ? JSON.parse(JSON.stringify(APP.lastSetup)) : {});
  if (game) SETUP.game = game;
  if (pgame) SETUP.pgame = pgame;
  renderSetup();
}
function renderSetup() {
  const S_ = SETUP;
  const teams = S_.game === 'x01' && !!S_.teams;
  if (teams) { while (S_.players.length < 4) S_.players.push({ t: 'g', name: `Gast ${S_.players.length}` }); S_.players.length = 4; }
  const slot = (pl, i) => {
    const opts = APP.profiles.map(p => `<option value="p:${p.pid}" ${pl.t === 'p' && pl.pid === p.pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')
      + `<option value="g" ${pl.t === 'g' ? 'selected' : ''}>Gast</option><option value="b" ${pl.t === 'b' ? 'selected' : ''}>Bot</option>`;
    const obj = pl.t === 'p' ? profile(pl.pid) : pl.t === 'b' ? { name: 'Bot', bot: true } : { name: pl.name || 'Gast' };
    let extra = '';
    if (pl.t === 'b') extra = `<div class="slot-x"><span class="small">Ø <b id="ba${i}">${pl.avg}</b></span><input type="range" min="25" max="110" value="${pl.avg}" oninput="SETUP.players[${i}].avg=+this.value;$('#ba${i}').textContent=this.value"></div>`;
    if (pl.t === 'g') extra = `<div class="slot-x"><input maxlength="20" value="${esc(pl.name || '')}" placeholder="Name" oninput="SETUP.players[${i}].name=this.value"></div>`;
    const head = teams && i % 2 === 0 ? `<div class="team-h">Team ${i / 2 + 1}</div>` : '';
    return `${head}<div class="slot ${teams ? 'tslot' : ''}"><span class="slot-n">${i + 1}</span>${avatar(obj || { name: '?' }, 38)}<div class="slot-m">
      <select onchange="setSlot(${i},this.value)">${opts}</select>${extra}</div>
      ${S_.players.length > 2 && !teams ? `<button class="iconbtn ghost sm" onclick="SETUP.players.splice(${i},1);renderSetup()">${ic('close', 16)}</button>` : ''}</div>`;
  };
  const chip = (cur, val, label, set) => `<button class="chip ${cur === val ? 'on' : ''}" onclick="${set}=${JSON.stringify(val).replace(/"/g, '&quot;')};renderSetup()">${label}</button>`;
  show(`<div class="page">
    <div class="pagehead"><button class="iconbtn" onclick="go('play')">${ic('back')}</button><div class="t"><span class="kicker">Lokales Spiel</span><h1>${S_.game === 'cricket' ? 'Cricket' : S_.game === 'party' ? PARTY[S_.pgame || 'killer'].name : 'X01'}</h1></div></div>
    <div class="seg">${[['x01', 'X01'], ['cricket', 'Cricket'], ['party', 'Party']].map(([k, t]) => `<button class="${S_.game === k ? 'on' : ''}" onclick="SETUP.game='${k}';renderSetup()">${t}</button>`).join('')}</div>
    ${S_.game === 'x01' ? `<div class="chips" style="margin-top:12px">${chip(teams, false, 'Jeder gegen jeden', 'SETUP.teams')}${chip(teams, true, '2 gegen 2', 'SETUP.teams')}</div>` : ''}
    <div class="sec">Spieler${S_.game === 'party' ? ' <span>bis 8</span>' : teams ? ' <span>Partner werfen abwechselnd</span>' : ''}</div>
    <div class="card">${S_.players.map(slot).join('')}
      ${S_.players.length < (S_.game === 'party' ? 8 : 4) && !teams ? `<button class="btn block sm" style="margin-top:10px" onclick="SETUP.players.push({t:'g',name:'Gast ${S_.players.length}'});renderSetup()">${ic('plus', 16)} Spieler hinzufügen</button>` : ''}</div>
    <div class="sec">Regeln</div>
    <div class="card">
      ${S_.game === 'party' ? partySetupHTML(S_, chip) : S_.game === 'cricket' ? `
      <div class="chips">${Object.entries(CR_VARIANTS).map(([k, t]) => chip(S_.variant, k, t, 'SETUP.variant')).join('')}</div>
      <p class="hint">${{ std: 'Schließe 15–20 und Bull. Treffer auf deine geschlossenen Zahlen bringen Punkte, solange ein Gegner sie noch offen hat.', cut: 'Wie Standard, aber deine Punkte bekommen die Gegner. Es gewinnt, wer am wenigsten hat.', noscore: 'Nur schließen: Wer zuerst alle Zahlen zu hat, gewinnt.' }[S_.variant]}</p>
      <label>Rundenlimit</label>
      <div class="chips">${[[0, 'Keins'], [15, '15'], [20, '20'], [25, '25']].map(([v, t]) => chip(S_.rounds, v, t, 'SETUP.rounds')).join('')}</div>`
      : `<label class="nomt">Startpunktzahl</label><div class="chips">${[301, 501, 701].map(v => chip(S_.start, v, v, 'SETUP.start')).join('')}</div>
      <label>Format</label>
      <div class="chips">${chip(S_.mode, 'legs', 'Legs', 'SETUP.mode')}${chip(S_.mode, 'sets', 'Sets (Set = FT 3 Legs)', 'SETUP.mode')}</div>
      <label>Start</label>
      <div class="chips">${chip(!!S_.din, false, 'Straight In', 'SETUP.din')}${chip(!!S_.din, true, 'Double-In', 'SETUP.din')}</div>`}
      ${S_.game === 'party' ? '' : `<div class="stepper"><span>First to</span><button onclick="SETUP.to=Math.max(1,SETUP.to-1);renderSetup()">${ic('minus', 18)}</button><b>${S_.to}</b><button onclick="SETUP.to=Math.min(15,SETUP.to+1);renderSetup()">${ic('plus', 18)}</button><span class="mut">${S_.mode === 'sets' && S_.game !== 'cricket' ? 'Sets' : 'Legs'}</span></div>`}
      ${S_.game === 'x01' || !S_.game ? '<p class="hint">Double Out · Checkout-Wege und Caller inklusive.</p>' : ''}</div>
    <button class="btn primary block lg" onclick="startLocal()">Spiel starten</button>
  </div>`);
}
function setSlot(i, v) {
  const pl = SETUP.players[i];
  if (v === 'g') SETUP.players[i] = { t: 'g', name: pl.name && pl.t === 'g' ? pl.name : `Gast ${i}` };
  else if (v === 'b') SETUP.players[i] = { t: 'b', avg: pl.avg || 50 };
  else SETUP.players[i] = { t: 'p', pid: +v.slice(2) };
  renderSetup();
}
function startLocal() {
  const s = SETUP;
  const pids = s.players.filter(p => p.t === 'p').map(p => p.pid);
  if (new Set(pids).size !== pids.length) return toast('Ein Profil kann nur einmal mitspielen');
  if (pids.some(pid => !profile(pid))) return toast('Ein Profil existiert nicht mehr');
  let bots = 0;
  const players = s.players.map((pl, i) => {
    if (pl.t === 'p') { const p = profile(pl.pid); return { pid: p.pid, name: p.name, nick: p.nick, country: p.country, photoKey: p.photoKey, walkon: p.walkon || '', walkonKey: 'walkon_p' + p.pid, walkonStart: p.walkonStart || 0 }; }
    if (pl.t === 'b') { bots++; return { name: `Bot ${bots > 1 ? bots + ' ' : ''}(Ø ${pl.avg})`, bot: true, avg: pl.avg, dbl: 0 }; }
    return { name: (pl.name || '').trim() || `Gast ${i}` };
  });
  if (players.every(p => p.bot)) return toast('Mindestens ein Mensch muss mitspielen');
  if (s.game !== 'party' && players.length > 4) return toast('X01 und Cricket: höchstens 4 Spieler');
  if (s.game === 'x01' && s.teams) {
    if (players.length !== 4) return toast('2 gegen 2 braucht genau 4 Spieler');
    const side = (a, b) => ({ name: `${firstName(a.name)} & ${firstName(b.name)}`, team: [a, b], bot: !!(a.bot && b.bot) });
    const sides = [side(players[0], players[1]), side(players[2], players[3])];
    if (sides.every(x => x.bot)) return toast('Mindestens ein Mensch muss mitspielen');
    APP.lastSetup = JSON.parse(JSON.stringify(s)); saveApp();
    const fmt = s.mode === 'sets' ? { sets: s.to, legs: 3 } : { legs: s.to, sets: 0 };
    if (s.din) fmt.din = true;
    return beginMatch(sides, fmt, { kind: 'local', title: '2 gegen 2', sub: `${s.start} · ${fmtText(fmt)}`, start: s.start, setup: JSON.parse(JSON.stringify(s)) });
  }
  APP.lastSetup = JSON.parse(JSON.stringify(s)); saveApp();
  if (s.game === 'party') return beginParty(players, s.pgame || 'killer', s.popts && s.popts[s.pgame || 'killer']);
  if (s.game === 'cricket') return beginCricket(players, { variant: s.variant || 'std', legs: s.to, maxRounds: s.rounds || 0 });
  const fmt = s.mode === 'sets' ? { sets: s.to, legs: 3 } : { legs: s.to, sets: 0 };
  if (s.din) fmt.din = true;
  beginMatch(players, fmt, { kind: 'local', title: players.length === 2 ? 'Match' : `${players.length}-Spieler-Match`, sub: `${s.start} · ${fmtText(fmt)}`, start: s.start, setup: JSON.parse(JSON.stringify(s)) });
}

/* ================= Statistik ================= */
function renderAppStats() {
  NAV = 'stats';
  const pid = statsPid ?? APP.main; statsPid = pid;
  const pr = profile(pid);
  const ps = pStats(pid), C = ps.x01;
  const sel = APP.profiles.length > 1 ? `<div class="chips">${APP.profiles.map(p => `<button class="chip ${p.pid === pid ? 'on' : ''}" onclick="statsPid=${p.pid};go('stats')">${esc(p.name)}</button>`).join('')}</div>` : '';
  const avg = C.darts ? C.points / C.darts * 3 : 0;
  const tiles = [
    [f1(C.f9d ? C.f9p / C.f9d * 3 : 0), 'First 9'], [pct(C.coHit, C.coAtt), 'Checkout'], [pct(C.wins, C.matches), 'Siegquote'],
    [`${C.wins}–${C.matches - C.wins}`, 'Matches'], [`${C.legsWon}/${C.legs}`, 'Legs'], [f1(C.hiAvg), 'Bester Match-Ø'],
    [C.s180, '180'], [C.s140, '140+'], [C.s100, '100+'],
    [C.hiCo || '–', 'High Finish'], [C.bestLeg || '–', 'Bestes Leg'], [C.hiScore || '–', 'Höchster Score'],
  ].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  const tabBody = typeof statsTabBody === 'function' ? statsTabBody(pid) : null;
  if (tabBody != null) return shell(pageTop('Statistik', 'Lokale Spiele und Training'), sel + statsTabsHTML() + tabBody);
  let h = sel + (typeof statsTabsHTML === 'function' ? statsTabsHTML() : '') + `<div class="bigstat"><div><span class="kicker">X01-Average · ${esc(pr?.name || '')}</span><div class="huge">${f1(avg)}</div><span class="mut small">${C.matches} Matches</span></div>${ringGauge(avg)}</div>
    <div class="stat-grid">${tiles}</div>`;
  if (ps.avgs.length > 1) h += `<div class="sec">Average-Verlauf</div><div class="card">${avgChart(ps.avgs.slice(-40))}</div>`;
  h += dblStatsHTML(C);
  const CC = ps.cricket;
  h += `<div class="sec">Cricket</div>${CC && CC.games ? `<div class="stat-grid">
      <div class="stat"><b>${(CC.marks / Math.max(1, CC.visits)).toFixed(2)}</b><span>MPR</span></div>
      <div class="stat"><b>${CC.bestMpr.toFixed(2)}</b><span>Beste MPR</span></div>
      <div class="stat"><b>${CC.wins}–${CC.games - CC.wins}</b><span>Spiele</span></div>
      <div class="stat"><b>${CC.bestVisit}</b><span>Beste Aufnahme</span></div>
      <div class="stat"><b>${CC.s9}</b><span>9 Marks</span></div>
      <div class="stat"><b>${pct(CC.wins, CC.games)}</b><span>Siegquote</span></div></div>`
    : '<p class="hint">Noch kein Cricket gespielt.</p>'}`;
  h += partyStatsHTML(pid);
  h += `<div class="sec">Trainingsrekorde</div><div class="list">${Object.entries(TRAININGS).map(([k, t]) => {
    const r = APP.records[pid]?.[k];
    return `<div class="li click" onclick="NAV='train';trainPid=${pid};trainSetup('${k}')"><div class="nmc"><b>${t.name}</b><small>${r ? `${r.plays}× gespielt · zuletzt ${fmtRec(k, r.last)}` : 'Noch nicht gespielt'}</small></div><div class="val">${r ? fmtRec(k, r.best) : '–'}<small>${t.unit}</small></div></div>`;
  }).join('')}</div>
  <p class="hint">Karriere-Statistiken findest du im jeweiligen Spielstand unter Karriere → Statistik.</p>`;
  shell(pageTop('Statistik', 'Lokale Spiele und Training'), h);
}

/* ================= Profil & Einstellungen ================= */
function renderProfilePage() {
  NAV = 'profile';
  const st = APP.settings;
  let h = `<div class="sec nomt">Spielerprofile</div><div class="list">${APP.profiles.map(p => `<div class="li click" onclick="editProfile(${p.pid})">${avatar(p, 42)}
      <div class="nmc"><b>${esc(p.name)} <span class="fl">${flagOf(p.country)}</span></b><small>${p.nick ? '„' + esc(p.nick) + '“ · ' : ''}${pStats(p.pid).x01.matches} Matches · Ø ${f1(profileAvg(p.pid))}</small></div>
      ${p.pid === APP.main ? '<span class="tag t-tour">Ich</span>' : ''}</div>`).join('')}</div>
    <button class="btn block" style="margin-top:10px" onclick="editProfile(null)">${ic('plus', 16)} Profil hinzufügen</button>
    <div class="sec">Einstellungen</div><div class="card">
      <div class="switch"><span>Caller-Ansagen<small>Scores werden angesagt</small></span><input type="checkbox" ${st.caller ? 'checked' : ''} onchange="APP.settings.caller=this.checked;saveApp()"></div>
      <div class="switch"><span>Soundeffekte</span><input type="checkbox" ${st.sounds ? 'checked' : ''} onchange="APP.settings.sounds=this.checked;saveApp()"></div>
      <div class="switch"><span>Darts aufs Doppel erfassen<small>Aufnahme-Eingabe: Nachfrage für eine echte Checkout-Quote</small></span><input type="checkbox" ${st.dblTrack ? 'checked' : ''} onchange="APP.settings.dblTrack=this.checked;saveApp()"></div>
      <div class="switch"><span>Einzeldart-Eingabe als Standard<small>jeden Dart einzeln eintippen – genaue Doppel- und Triple-Statistik</small></span><input type="checkbox" ${st.dartInput ? 'checked' : ''} onchange="APP.settings.dartInput=this.checked;saveApp()"></div>
      <div class="switch"><span>Großanzeige im Match<small>Restpunkte riesig – gut lesbar vom Oche</small></span><input type="checkbox" ${st.bigView ? 'checked' : ''} onchange="APP.settings.bigView=this.checked;saveApp()"></div>
      <div class="switch"><span>Dartboard anzeigen<small>zeigt, wo die Darts stecken – bei Score-Eingabe geschätzt</small></span><input type="checkbox" ${st.board !== false ? 'checked' : ''} onchange="APP.settings.board=this.checked;saveApp()"></div>
      <div class="switch"><span>Bildschirm wach halten<small>während Matches und Training</small></span><input type="checkbox" ${st.wake ? 'checked' : ''} onchange="APP.settings.wake=this.checked;saveApp()"></div>
      <p class="hint">Spracheingabe: im Match auf das Mikrofon tippen und Scores ansagen („hundertvierzig“, „Check“, „No Score“, „Zurück“). Bei der Einzeldart-Eingabe und im Cricket: „Triple zwanzig, Single fünf, Doppel sechzehn“. ${voiceSupported() ? '' : '<b>Dieser Browser unterstützt keine Spracheingabe.</b>'}</p>
      <label>Tempo der Bot-Würfe</label><select onchange="APP.settings.speed=this.value;saveApp()">
        ${[['fast', 'Schnell'], ['normal', 'Normal'], ['slow', 'Langsam']].map(([k, t]) => `<option value="${k}" ${st.speed === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
    </div>
    ${typeof prefsSectionHTML === 'function' ? prefsSectionHTML() : ''}
    ${typeof dataSectionHTML === 'function' ? dataSectionHTML() : ''}
    <p class="center tiny mut">Darts · Version 3.1</p>`;
  shell(pageTop('Profil', 'Spieler und Einstellungen'), h);
  if (typeof fillDataSection === 'function') fillDataSection();
}
let profPhoto;
let editProfilePid = null;
function editProfile(pid) {
  const p = pid != null ? profile(pid) : { name: '', nick: '', country: mainProfile()?.country || 'GER' };
  profPhoto = undefined; songPick = {}; editProfilePid = pid;
  const opts = countryOpts(p.country);
  modal(`<h2>${pid != null ? 'Profil bearbeiten' : 'Neues Profil'}</h2>
    <div class="photo-pick" onclick="$('#pp_photo').click()"><div id="pp_av">${avatar(pid != null ? p : { name: '?' }, 88)}</div><span>Foto ${pid != null && PHOTOS[p.photoKey] ? 'ändern' : 'wählen'}</span></div>
    <input id="pp_photo" type="file" accept="image/*" class="hidden" onchange="readPhoto(this.files[0],d=>{profPhoto=d;$('#pp_av').innerHTML='<img class=&quot;av&quot; src=&quot;'+d+'&quot; style=&quot;width:88px;height:88px&quot;>'})">
    <label>Name</label><input id="pp_name" maxlength="24" value="${esc(p.name)}">
    <div class="row2"><div><label>Nation</label><select id="pp_country">${opts}</select></div>
    <div><label>Spitzname</label><input id="pp_nick" maxlength="24" value="${esc(p.nick || '')}"></div></div>
    <label>Walk-on-Song (Titel)</label><input id="pp_songname" maxlength="40" value="${esc(p.walkon || '')}">
    ${songPicker('pp_song', pid != null && !!AUDIO_URLS['walkon_p' + pid], p.walkonStart)}
    ${pid != null && pid !== APP.main ? `<button class="btn block sm" style="margin-top:14px" onclick="APP.main=${pid};saveApp();closeModal();go('profile')">Als eigenes Profil festlegen</button>` : ''}
    <div class="row" style="margin-top:14px">${pid != null && APP.profiles.length > 1 ? `<button class="btn danger" style="flex:.6" onclick="if(confirm('Profil und alle Statistiken löschen?')){deleteProfile(${pid});closeModal();go('profile')}">Löschen</button>` : '<button class="btn" onclick="closeModal()">Abbrechen</button>'}
    <button class="btn primary" onclick="saveProfile(${pid})">Speichern</button></div>`);
}
function saveProfile(pid) {
  const name = $('#pp_name').value.trim();
  if (!name) return toast('Name fehlt');
  let p;
  if (pid == null) p = addProfile({ name, nick: $('#pp_nick').value.trim(), country: $('#pp_country').value });
  else { p = profile(pid); p.name = name; p.nick = $('#pp_nick').value.trim(); p.country = $('#pp_country').value; }
  if (profPhoto) { PHOTOS[p.photoKey] = profPhoto; if (!savePhotos()) toast('Speicher voll – Foto nicht gespeichert'); }
  p.walkon = $('#pp_songname').value.trim(); p.walkonStart = +$('#pp_song_start').value || 0;
  if (songPick.pp_song) saveWalkon('walkon_p' + p.pid, songPick.pp_song).then(() => toast('Walk-on-Song gespeichert'));
  saveApp(); closeModal(); go('profile');
}
// Sicherung: Logik in backup.js (teilen, automatische Sicherungen, Online-Abgleich)
function exportAll() { return shareBackup(); }
function importAll(file) { return importBackupFile(file); }
