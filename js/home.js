/* ============================================================
   DARTS – Hauptmenü: Navigation, Spielen, Training, Statistik,
   Profil, Onboarding
   ============================================================ */

let NAV = 'play';
let SETUP = null;
let statsPid = null;

function go(n) {
  NAV = n;
  if (typeof trail === 'function') trail('nav', n);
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
      <div class="photo-pick" onclick="$('#o_photo').click()"><div id="o_av">${obPlaceholder()}</div><span>Foto wählen</span></div>
      <input id="o_photo" type="file" accept="image/*" class="hidden" onchange="readPhoto(this.files[0],d=>{obPhoto=d;$('#o_av').innerHTML='<img class=&quot;av&quot; src=&quot;'+d+'&quot; style=&quot;width:80px;height:80px&quot;>'})">
      <label>Name</label><input id="o_name" maxlength="24" placeholder="Dein Name" autocomplete="name" oninput="if(!obPhoto)$('#o_av').innerHTML=this.value.trim()?avatar({name:this.value},80):obPlaceholder()">
      <div class="row2"><div><label>Nation</label><select id="o_country">${opts}</select></div>
      <div><label>Spitzname</label><input id="o_nick" maxlength="24" placeholder="optional"></div></div>
    </div>
    <button class="btn primary block lg" onclick="finishOnboarding()">Weiter</button>
    <div class="ob-feats">
      <div><span class="obf-ic">${ic('mic', 18)}</span><span><b>Zählt und ruft aus</b><small>Score eintippen oder ansagen – der Caller ruft wie im TV</small></span></div>
      <div><span class="obf-ic">${ic('trophy', 18)}</span><span><b>Deine Profikarriere</b><small>Vom Kneipenboard über die Q-School bis zum WM-Titel</small></span></div>
      <div><span class="obf-ic">${ic('chart', 18)}</span><span><b>Training und Statistik</b><small>Rekorde, Trefferbild und Fortschritt Woche für Woche</small></span></div>
    </div>
    <p class="ob-privacy">${ic('lock', 13)} Deine Daten liegen in deinem Konto – keine Werbung, kein Tracking.</p>
  </div>`);
}
function obPlaceholder() { return `<span class="av av-ph" style="width:80px;height:80px">${ic('photo', 30)}</span>`; }
function finishOnboarding() {
  const name = $('#o_name').value.trim();
  if (!name) return toast('Bitte gib deinen Namen ein');
  const p = addProfile({ name, nick: $('#o_nick').value.trim(), country: $('#o_country').value });
  APP.settings.onb = 1; saveApp();   // neuer Nutzer: „Erste Schritte“ zeigen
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
    h += `<div class="resume-bar" onclick="resumeParty()"><div><span class="kicker">Pausiert · ${PARTY[G.game].name}</span><b>${esc(G.players.map(p => firstName(p.name)).join(' – '))}${G.game === 'killer' ? '' : G.game === 'rauswurf' ? ' · Runde ' + G.round : ' · Runde ' + Math.min(G.round, G.total) + '/' + G.total}</b></div>${ic('play', 20)}</div>`;
  }
  if (typeof onbAppHTML === 'function') h += onbAppHTML();
  const meta = readMeta(), li = meta.last && meta[meta.last] && hasSlot(meta.last) ? meta[meta.last] : null;
  if (li) h += `<button class="career-cont" onclick="openSlot(${meta.last})">
      <div class="cc-rank"><span>Welt</span><b class="${li.rank ? (String(li.rank).length > 2 ? 'l' + Math.min(4, String(li.rank).length) : '') : 'nr'}">${li.rank || 'NR'}</b></div>
      <div class="cc-text"><span class="kicker">Karriere fortsetzen · Saison ${li.year}</span><b>${esc(li.name)}</b><small>Als Nächstes: ${esc(li.next || '')}</small></div>${ic('play', 22)}</button>`;
  else h += `<button class="career-cont career-new" onclick="renderCareerMenu()">
      <div class="cc-rank">${ic('trophy', 34)}</div>
      <div class="cc-text"><span class="kicker">Karriere-Modus</span><b>Werde Weltmeister</b><small>Q-School, Tour Card, Majors, WM – deine Laufbahn mit Rangliste, Sponsoren, Rivalen und Presse.</small></div>${ic('play', 22)}</button>`;
  if (typeof duelInviteBarHTML === 'function') h += duelInviteBarHTML();
  if (typeof installHintHTML === 'function') h += installHintHTML();
  if (typeof backupReminderHTML === 'function') h += backupReminderHTML();
  const avg = profileAvg(APP.main);
  h += `<button class="feature" onclick="quickBot()">
      <div class="f-text"><span class="kicker">Schnellstart</span><b>501 gegen Bot</b><small>Bot-Stärke nach deinem Average${avg ? ' (Ø ' + f1(avg) + ')' : ''}</small></div>
      <div class="f-icon">${ic('bot', 34)}</div></button>
    ${typeof onlineTileHTML === 'function' ? onlineTileHTML() : ''}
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
  const S_ = SETUP, g = S_.game || 'x01';
  const teams = g === 'x01' && !!S_.teams;
  if (teams) { while (S_.players.length < 4) S_.players.push({ t: 'g', name: `Gast ${S_.players.length}` }); S_.players.length = 4; }
  const seg = (cur, opts, set) => `<div class="sg-seg">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" onclick="${set}=${JSON.stringify(v).replace(/"/g, '&quot;')};renderSetup()">${l}</button>`).join('')}</div>`;
  const rule = (t, x) => `<div class="su-rule"><span class="su-l">${t}</span>${x}</div>`;
  const who = pl => pl.t === 'p' ? profile(pl.pid) || { name: '?' } : pl.t === 'b' ? { name: 'Bot', bot: true } : { name: pl.name || 'Gast' };
  const nm = pl => pl.t === 'b' ? 'Bot' : pl.t === 'g' ? esc((pl.name || '').trim() || 'Gast') : esc(firstName(who(pl).name || '?'));
  const slot = (pl, i) => {
    const opts = APP.profiles.map(p => `<option value="p:${p.pid}" ${pl.t === 'p' && pl.pid === p.pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')
      + `<option value="g" ${pl.t === 'g' ? 'selected' : ''}>Gast</option><option value="b" ${pl.t === 'b' ? 'selected' : ''}>Bot</option>`;
    let extra = '';
    if (pl.t === 'b') extra = `<div class="su-bot"><input type="range" min="25" max="110" value="${pl.avg}" aria-label="Bot-Average"
      oninput="SETUP.players[${i}].avg=+this.value;$('#ba${i}').textContent=this.value;$('#bl${i}').textContent=avgLevel(+this.value);const v=$('#bv${i}');if(v)v.textContent='Ø '+this.value"><span class="su-avg"><b>Ø <em id="ba${i}">${pl.avg}</em></b><small id="bl${i}">${avgLevel(pl.avg)}</small></span></div>`;
    if (pl.t === 'g') extra = `<input class="su-name" maxlength="20" value="${esc(pl.name || '')}" placeholder="Name des Gasts" oninput="SETUP.players[${i}].name=this.value">`;
    const head = teams && i % 2 === 0 ? `<div class="team-h">Team ${i / 2 + 1}</div>` : '';
    return `${head}<div class="su-pl"><span class="su-n">${i + 1}</span>${avatar(who(pl), 42)}<div class="su-m">
      <label class="su-sel"><select onchange="setSlot(${i},this.value)" aria-label="Spieler ${i + 1}">${opts}</select><i>${ic('chev', 16)}</i></label>${extra}</div>
      ${S_.players.length > 2 && !teams ? `<button class="su-x" onclick="SETUP.players.splice(${i},1);renderSetup()" aria-label="Spieler entfernen">${ic('close', 15)}</button>` : ''}</div>`;
  };
  // Kopf: wer gegen wen
  const sides = teams ? [[0, 1], [2, 3]] : S_.players.map((_, i) => [i]);
  const sideHTML = ix => `<div class="su-side"><div class="su-avs">${ix.map(i => avatar(who(S_.players[i]), ix.length > 1 ? 44 : 58)).join('')}</div>
    <b>${ix.map(i => nm(S_.players[i])).join(' & ')}</b>${ix.length === 1 && S_.players[ix[0]].t === 'b' ? `<small id="bv${ix[0]}">Ø ${S_.players[ix[0]].avg}</small>` : `<small>${ix.length > 1 ? 'Team' : S_.players[ix[0]].t === 'p' ? 'Profil' : 'Gast'}</small>`}</div>`;
  const unit = (S_.mode === 'sets' && g === 'x01' ? 'Set' : 'Leg') + (S_.to === 1 ? '' : 's');
  const sum = g === 'party' ? `${S_.players.length} Spieler · ${PARTY[S_.pgame || 'killer'].name}` // Anzahl zuerst – lange Spielnamen werden hinten gekürzt
    : g === 'cricket' ? `${CR_VARIANTS[S_.variant || 'std']} · First to ${S_.to} ${S_.to === 1 ? 'Leg' : 'Legs'}`
    : `${S_.start} · First to ${S_.to} ${unit}${S_.din ? ' · Double-In' : ''}`;
  const vs = sides.length === 2 ? `<div class="su-vs">${sideHTML(sides[0])}<div class="su-mid"><b>VS</b></div>${sideHTML(sides[1])}</div>`
    : `<div class="su-vs multi"><div class="su-avs">${S_.players.map(pl => avatar(who(pl), 40)).join('')}</div><b>${S_.players.length} Spieler · jeder gegen jeden</b></div>`;
  const modes = [['x01', 'X01', '301 · 501 · 701', 'target'], ['cricket', 'Cricket', '15–20 & Bull', 'grid'], ['party', 'Party', 'bis 8 Spieler', 'users']];
  let rules;
  if (g === 'party') rules = `<div class="su-party">${Object.entries(PARTY).map(([key, t]) => `<button class="${(S_.pgame || 'killer') === key ? 'on' : ''}" onclick="SETUP.pgame='${key}';renderSetup()"><b>${t.name}</b><small>${t.short}</small></button>`).join('')}</div>
      <div class="su-card">${partySetupHTML(S_, seg)}</div>`;
  else {
    const step = rule('Länge', `<div class="su-stepper"><button onclick="SETUP.to=Math.max(1,SETUP.to-1);renderSetup()" ${S_.to <= 1 ? 'disabled' : ''} aria-label="weniger">${ic('minus', 20)}</button>
      <div><b>${S_.to}</b><small>First to ${S_.to} ${unit} · Best of ${S_.to * 2 - 1}</small></div>
      <button onclick="SETUP.to=Math.min(15,SETUP.to+1);renderSetup()" ${S_.to >= 15 ? 'disabled' : ''} aria-label="mehr">${ic('plus', 20)}</button></div>`);
    rules = g === 'cricket' ? `<div class="su-card">${rule('Variante', seg(S_.variant || 'std', Object.entries(CR_VARIANTS), 'SETUP.variant')
        + `<p class="su-desc">${{ std: 'Schließe 15–20 und Bull. Treffer auf deine geschlossenen Zahlen bringen Punkte, solange ein Gegner sie noch offen hat.', cut: 'Wie Standard, aber deine Punkte bekommen die Gegner. Es gewinnt, wer am wenigsten hat.', noscore: 'Nur schließen: Wer zuerst alle Zahlen zu hat, gewinnt.' }[S_.variant || 'std']}</p>`)}
        ${rule('Rundenlimit', seg(S_.rounds, [[0, 'Keins'], [15, '15'], [20, '20'], [25, '25']], 'SETUP.rounds'))}${step}</div>`
      : `<div class="su-card">${rule('Startpunktzahl', seg(S_.start, [[301, '301'], [501, '501'], [701, '701']], 'SETUP.start').replace('class="sg-seg"', 'class="sg-seg big"'))}
        ${rule('Format', seg(S_.mode, [['legs', 'Legs'], ['sets', 'Sets']], 'SETUP.mode') + (S_.mode === 'sets' ? '<p class="su-desc">Ein Set geht über First to 3 Legs.</p>' : ''))}
        ${rule('Start', seg(!!S_.din, [[false, 'Straight In'], [true, 'Double-In']], 'SETUP.din'))}${step}
        <p class="su-foot">${ic('check', 14)} Double Out · Checkout-Wege und Caller inklusive</p></div>`;
  }
  show(`<div class="page su-page">
    <div class="pagehead"><button class="iconbtn" onclick="go('play')">${ic('back')}</button><div class="t"><span class="kicker">Lokales Spiel</span><h1>${g === 'cricket' ? 'Cricket' : g === 'party' ? PARTY[S_.pgame || 'killer'].name : 'X01'}</h1></div></div>
    <div class="su-modes">${modes.map(([k, t, s, i]) => `<button class="${g === k ? 'on' : ''}" onclick="SETUP.game='${k}';renderSetup()">${ic(i, 20)}<b>${t}</b><small>${s}</small></button>`).join('')}</div>
    ${vs}
    <div class="sgrp"><div class="sg-h">Spieler${g === 'party' ? ' <span>bis 8</span>' : teams ? ' <span>Partner werfen abwechselnd</span>' : ''}</div>
      ${g === 'x01' ? seg(teams, [[false, 'Jeder gegen jeden'], [true, '2 gegen 2']], 'SETUP.teams').replace('class="sg-seg"', 'class="sg-seg su-teams"') : ''}
      <div class="su-list">${S_.players.map(slot).join('')}</div>
      ${S_.players.length < (g === 'party' ? 8 : 4) && !teams ? `<button class="su-add" onclick="SETUP.players.push({t:'g',name:'Gast ${S_.players.length}'});renderSetup()">${ic('plus', 18)} Spieler hinzufügen</button>` : ''}</div>
    <div class="sgrp"><div class="sg-h">${g === 'party' ? 'Spiel & Regeln' : 'Regeln'}</div>${rules}</div>
    <div class="su-go"><div class="su-go-in"><div class="su-sum"><b>${g === 'party' ? 'Partyspiel' : g === 'cricket' ? 'Cricket' : teams ? '2 gegen 2' : 'X01'}</b><small>${esc(sum)}</small></div>
      <button class="btn primary" onclick="startLocal()">${ic('play', 18)} Starten</button></div></div>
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
// Spielstärke grob nach Average (für den Ring auf der Spielerkarte)
function avgLevel(a) { return a >= 95 ? 'Weltklasse' : a >= 85 ? 'Profi' : a >= 72 ? 'Stark' : a >= 58 ? 'Liga' : a >= 42 ? 'Hobby' : a > 0 ? 'Einsteiger' : 'Neu'; }
function bigRing(v, max = 110, gold = false) {
  const r = 44, c = 2 * Math.PI * r, f = clamp(v / max, 0, 1), gid = gold ? 'stRingY' : 'stRingG';
  return `<svg width="112" height="112" viewBox="0 0 112 112" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">${gold ? '<stop offset="0" stop-color="#fff1b8"/><stop offset=".5" stop-color="#e8b53e"/><stop offset="1" stop-color="#a87b17"/>' : '<stop offset="0" stop-color="#ffb347"/><stop offset=".55" stop-color="#ff3d2e"/><stop offset="1" stop-color="#c8102e"/>'}</linearGradient></defs>
    <circle cx="56" cy="56" r="${r}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="9"/>
    ${f > 0 ? `<circle class="st-ring-arc" cx="56" cy="56" r="${r}" fill="none" stroke="url(#${gid})" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 56 56)"/>` : ''}</svg>`;
}
// Spielerkarte mit Average, Level-Ring, Trend und Form (Hauptmenü und Karriere)
function avgHeroHTML(who, sub, C, A, kicker = 'X01-Average', emptyTxt = 'Noch keine Matches') {
  const avg = C.darts ? C.points / C.darts * 3 : 0;
  A = A || []; const last = A.slice(-5), prev = A.slice(-10, -5);
  const mean = L => L.reduce((s, x) => s + x.a, 0) / L.length;
  const tr = prev.length === 5 ? mean(last) - mean(prev) : null;
  const form = A.slice(-10).map(x => `<i class="${x.w ? 'w' : 'l'}" title="Ø ${f1(x.a)}">${x.w ? 'S' : 'N'}</i>`).join('');
  const lv = avgLevel(avg);
  return `<div class="st-hero">
    <div class="st-top">${who ? avatar(who, 40) : ''}<div class="nmc"><b>${esc(who?.name || '')} <span class="fl">${flagOf(who?.country)}</span></b><small>${sub}</small></div></div>
    <div class="st-main"><div class="st-left"><span class="kicker">${kicker}</span><div class="st-avg">${C.darts ? f1(avg) : '–'}</div>
      ${tr != null ? `<span class="st-trend ${tr >= 0 ? 'up' : 'down'}">${tr >= 0 ? '▲' : '▼'} ${f1(Math.abs(tr))}<small>letzte 5 zu den 5 davor</small></span>` : `<span class="st-trend">${C.matches ? 'Trend ab 10 Matches' : emptyTxt}</span>`}</div>
      <div class="st-ring">${bigRing(avg)}<div><b class="${lv.length > 6 ? 'sm' : ''}">${lv}</b><small>Level</small></div></div></div>
    ${form ? `<div class="st-form"><span>Form</span><div>${form}</div></div>` : ''}
  </div>`;
}
function statsHeroHTML(pr, ps, C) { return avgHeroHTML(pr, `${C.matches} Matches · ${C.wins} Siege · ${C.legsWon}/${C.legs} Legs`, C, ps.avgs); }
// Kennzahlen, 180er und Rekorde aus einem Statistik-Objekt
function x01CardsHTML(C) {
  const f9 = C.f9d ? C.f9p / C.f9d * 3 : 0;
  const kpi = (v, l, f) => `<div class="st-kpi"><b>${v}</b><span>${l}</span><i><em style="width:${Math.round(clamp(f, 0, 1) * 100)}%"></em></i></div>`;
  let h = `<div class="st-kpis">${kpi(C.f9d ? f1(f9) : '–', 'First 9', f9 / 110)}${kpi(pct(C.coHit, C.coAtt), 'Checkout', C.coAtt ? C.coHit / C.coAtt / .5 : 0)}${kpi(pct(C.wins, C.matches), 'Siegquote', C.matches ? C.wins / C.matches : 0)}</div>`;
  const per = n => C.matches ? `${(n / C.matches).toFixed(1).replace('.', ',')} pro Match` : '';
  h += `<div class="st-tons"><div class="t180"><b>${C.s180}</b><span>180er</span><small>${per(C.s180)}</small></div><div><b>${C.s140}</b><span>140+</span><small>${per(C.s140)}</small></div><div><b>${C.s100}</b><span>100+</span><small>${per(C.s100)}</small></div></div>`;
  const recs = [['star', C.hiCo || '–', 'High Finish'], ['target', C.bestLeg ? C.bestLeg + '<small> Darts</small>' : '–', 'Bestes Leg'], ['up', C.hiScore || '–', 'Höchster Score'], ['trophy', C.hiAvg ? f1(C.hiAvg) : '–', 'Bester Match-Ø']];
  h += `<div class="sec">Rekorde${C.nine ? ` <span class="gold">· ${C.nine}× Neun-Darter</span>` : ''}</div><div class="st-recs">${recs.map(([i, v, l]) => `<div><span class="ri">${ic(i, 15)}</span><b>${v}</b><small>${l}</small></div>`).join('')}</div>`;
  return h;
}
function statsOverviewHTML(pid, pr, ps, C) {
  let h = statsHeroHTML(pr, ps, C);
  if (!C.matches) h += `<div class="st-empty">${ic('target', 26)}<div><b>Deine Statistik wartet</b><small>Spiel ein X01-Match – danach siehst du hier Average, Checkout-Quote, 180er und Rekorde.</small></div><button class="btn primary sm" onclick="go('play')">Spielen</button></div>`;
  else h += x01CardsHTML(C);
  if (ps.avgs.length > 1) {
    const L = ps.avgs.slice(-40), best = Math.max(...L.map(x => x.a));
    h += `<div class="sec">Average-Verlauf</div><div class="card chartcard"><div class="cc-h"><span>Letzte ${L.length} Matches</span><b>Bestes ${f1(best)}</b></div>${avgChart(L)}</div>`;
  }
  if (C.matches) h += dblStatsHTML(C);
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
  h += `<div class="sec">Trainingsrekorde</div><div class="trgrid">${Object.entries(TRAININGS).map(([k, t]) => {
    const r = APP.records[pid]?.[k];
    return `<button class="trc ${r ? '' : 'new'}" onclick="NAV='train';trainPid=${pid};trainSetup('${k}')"><span>${t.name}</span><b>${r ? fmtRec(k, r.best) : '–'}<small> ${t.unit}</small></b><small>${r ? `${r.plays}× gespielt · zuletzt ${fmtRec(k, r.last)}` : 'Noch nicht gespielt'}</small></button>`;
  }).join('')}</div>
  <button class="rowbtn" style="margin-top:12px" onclick="renderCareerMenu()">${ic('trophy', 18)}<span>Karriere-Statistik</span><small>im Spielstand unter Statistik</small></button>`;
  return h;
}
function renderAppStats() {
  NAV = 'stats';
  const pid = statsPid ?? APP.main; statsPid = pid;
  const pr = profile(pid);
  const ps = pStats(pid), C = ps.x01;
  const sel = APP.profiles.length > 1 ? `<div class="pchips">${APP.profiles.map(p => `<button class="${p.pid === pid ? 'on' : ''}" onclick="statsPid=${p.pid};go('stats')">${avatar(p, 24)}<span>${esc(p.name)}</span></button>`).join('')}</div>` : '';
  const tabs = typeof statsTabsHTML === 'function' ? statsTabsHTML() : '';
  const tabBody = typeof statsTabBody === 'function' ? statsTabBody(pid) : null;
  shell(pageTop('Statistik', 'Lokale Spiele und Training'), sel + tabs + (tabBody != null ? tabBody : statsOverviewHTML(pid, pr, ps, C)));
}

/* ================= Profil & Einstellungen ================= */
let PROF_TAB = 'match';
function profileHeroHTML(m) {
  const C = pStats(m.pid).x01, avg = C.darts ? C.points / C.darts * 3 : 0;
  const land = (COUNTRIES[m.country] || {}).name || '';
  return `<div class="prof-hero">
    <button class="ph-av" onclick="editProfile(${m.pid})" aria-label="Profil bearbeiten">${avatar(m, 96)}<i>${ic('edit', 14)}</i></button>
    <span class="kicker">${flagOf(m.country)} ${esc(land)}</span>
    <h2>${esc(m.name)}</h2>${m.nick ? `<div class="ph-nick">„${esc(m.nick)}“</div>` : ''}
    ${m.walkon ? `<div class="ph-song">${ic('play', 12)} ${esc(m.walkon)}</div>` : ''}
    <div class="ph-stats"><div><b>${C.matches}</b><span>Matches</span></div><div><b>${C.darts ? f1(avg) : '–'}</b><span>Average</span></div><div><b>${C.matches ? Math.round(C.wins / C.matches * 100) + '%' : '–'}</b><span>Siege</span></div><div><b>${C.s180}</b><span>180er</span></div></div>
    <div class="row"><button class="btn" onclick="editProfile(${m.pid})">${ic('edit', 16)} Bearbeiten</button><button class="btn primary" onclick="statsPid=${m.pid};statsTab='over';go('stats')">${ic('chart', 16)} Statistik</button></div>
  </div>`;
}
/* ---------- Einstellungen: Bausteine (gruppierte Zeilen mit Symbol) ---------- */
function sgGroup(title, rows, foot = '') {
  return `<div class="sgrp">${title ? `<div class="sg-h">${title}</div>` : ''}<div class="sg-list">${rows.filter(Boolean).join('')}</div>${foot ? `<p class="sg-foot">${foot}</p>` : ''}</div>`;
}
function sgIc(icon, col) { return `<span class="sg-ic ${col || ''}">${ic(icon, 17)}</span>`; }
function sgText(t, s) { return `<span class="sg-t"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span>`; }
function sgSwitch(icon, col, t, s, on, act) {
  return `<label class="sg-row">${sgIc(icon, col)}${sgText(t, s)}<input type="checkbox" ${on ? 'checked' : ''} onchange="${act}"></label>`;
}
function sgLink(icon, col, t, s, act, val = '', cls = '') {
  return `<button class="sg-row ${cls}" onclick="${act}">${sgIc(icon, col)}${sgText(t, s)}${val ? `<em class="sg-val">${val}</em>` : ''}<i class="sg-chev">${ic('back', 15)}</i></button>`;
}
function sgSeg(icon, col, t, opts, cur, act) {
  return `<div class="sg-row col"><div class="sg-top">${sgIc(icon, col)}${sgText(t)}</div><div class="sg-seg">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" onclick="${act(v)}">${l}</button>`).join('')}</div></div>`;
}
function sgStat(t, v, id = '', cls = '') { return `<div class="sg-row stat">${sgText(t)}<em class="sg-val ${cls}"${id ? ` id="${id}"` : ''}>${v}</em></div>`; }
function matchSettingsHTML() {
  const st = APP.settings, set = k => `APP.settings.${k}=this.checked;saveApp()`;
  return sgGroup('Ansagen & Sound', [
      sgSwitch('mic', 'c-red', 'Caller-Ansagen', 'Scores werden angesagt', st.caller, set('caller')),
      sgSwitch('sound', 'c-gold', 'Soundeffekte', 'Geräusche bei Treffern und Siegen', st.sounds, set('sounds'))])
    + sgGroup('Eingabe', [
      sgSwitch('target', 'c-green', 'Darts aufs Doppel erfassen', 'Aufnahme-Eingabe: Nachfrage für eine echte Checkout-Quote', st.dblTrack, set('dblTrack')),
      sgSwitch('grid', 'c-blue', 'Einzeldart-Eingabe als Standard', 'jeden Dart einzeln eintippen – genaue Doppel- und Triple-Statistik', st.dartInput, set('dartInput')),
      ...(typeof camPage === 'function' && typeof camSupported === 'function' && camSupported() ? [sgLink('photo', 'c-blue', 'Kamera-Erkennung (Beta)', typeof mcHas === 'function' && camDesk() && mcHas() && APP.settings.camAuto !== false ? 'Kamera-Ring eingerichtet – geht im Match von selbst an' : APP.settings.camCal || (typeof mcHas === 'function' && mcHas()) ? 'Kalibriert – im Match über den Kamera-Knopf' : 'Handy aufs Stativ oder Kamera-Ring – Darts werden erkannt', 'camPage()')] : []),
      sgSeg('mic', 'c-red', 'Sprache der Spracheingabe', [['de', 'Deutsch'], ['en', 'English']], st.voiceLang === 'en' ? 'en' : 'de', v => `APP.settings.voiceLang='${v}';saveApp();if(VOICE.on){voiceStop();voiceStart()}go('profile')`)])
    + sgGroup('Anzeige im Match', [
      sgSwitch('expand', 'c-purple', 'Großanzeige', 'Restpunkte riesig – gut lesbar vom Oche', st.bigView, set('bigView')),
      sgSwitch('sun', 'c-gold', 'Bildschirm wach halten', 'während Matches und Training', st.wake, set('wake'))])
    + sgGroup('Bots', [sgSeg('bot', 'c-gray', 'Tempo der Bot-Würfe', [['fast', 'Schnell'], ['normal', 'Normal'], ['slow', 'Langsam']], st.speed || 'normal', v => `APP.settings.speed='${v}';saveApp();go('profile')`)])
    + `<div class="sg-tip">${sgIc('mic', 'c-red')}<div><b>Spracheingabe</b><p>Im Match aufs Mikrofon tippen und Scores ansagen („hundertvierzig“, „Check“, „No Score“, „Zurück“). Bei der Einzeldart-Eingabe und im Cricket: „Triple zwanzig, Single fünf, Doppel sechzehn“.${voiceSupported() ? '' : ' <b>Dieser Browser unterstützt keine Spracheingabe.</b>'}</p></div></div>`;
}
function renderProfilePage() {
  NAV = 'profile';
  const st = APP.settings, m = mainProfile();
  const others = APP.profiles.filter(p => p !== m);
  let h = m ? profileHeroHTML(m) : '';
  h += `<div class="sec">${m ? 'Weitere Spieler' : 'Spieler'}</div><div class="prof-row">${others.map(p => `<button class="pr-card" onclick="editProfile(${p.pid})">${avatar(p, 46)}<b>${esc(p.name)}</b><small>${pStats(p.pid).x01.matches} Matches · Ø ${f1(profileAvg(p.pid))}</small></button>`).join('')}
    <button class="pr-card add" onclick="editProfile(null)"><span class="pr-plus">${ic('plus', 22)}</span><b>Neuer Spieler</b><small>für Matches am selben Handy</small></button></div>`;
  const themeT = { dark: 'Dunkel', light: 'Hell', auto: 'Wie das Handy' }[st.theme || 'dark'] || 'Dunkel';
  const fontT = typeof FONT_SIZES !== 'undefined' && FONT_SIZES[st.fontSize || 'normal'] ? FONT_SIZES[st.fontSize || 'normal'][0] : 'Normal';
  const packT = typeof SOUND_PACKS !== 'undefined' ? SOUND_PACKS[st.soundPack || 'classic'] || '' : '';
  const bkT = typeof SYNCM !== 'undefined' && typeof agoText === 'function' ? 'Sicherung ' + agoText(SYNCM.lastBackupAt) : 'Sicherung & Abgleich';
  const tiles = [['match', 'target', 'Match & Eingabe', `Caller ${st.caller ? 'an' : 'aus'} · ${st.dartInput ? 'Einzeldarts' : 'Aufnahme'}`],
    ['look', 'grid', 'Darstellung', `${themeT} · Schrift ${fontT}`],
    ['sound', 'mic', 'Caller & Sound', `Harry · ${packT}`],
    ['data', 'save', 'Daten & Sicherung', bkT]];
  if (!tiles.some(t => t[0] === PROF_TAB)) PROF_TAB = 'match';
  h += `<div class="sec">Einstellungen</div>` + sgGroup('', [`<div class="sg-row col" data-notr><div class="sg-top">${sgIc('feed', 'c-blue')}${sgText('Sprache · Language')}</div><div class="sg-seg">${[['de', 'Deutsch'], ['en', 'English']].map(([v, l]) => `<button class="${LANG === v ? 'on' : ''}" onclick="setLang('${v}')">${l}</button>`).join('')}</div></div>`]) + `<div class="set-tiles">${tiles.map(([k, i, t, s]) => `<button class="${PROF_TAB === k ? 'on' : ''}" onclick="PROF_TAB='${k}';go('profile')"><span class="sti">${ic(i, 18)}</span><b>${t}</b><small>${esc(s)}</small></button>`).join('')}</div>`;
  let body = '';
  if (PROF_TAB === 'match') body = matchSettingsHTML();
  else if (PROF_TAB === 'look') body = typeof prefsLookHTML === 'function' ? prefsLookHTML() : '';
  else if (PROF_TAB === 'sound') body = typeof prefsSoundHTML === 'function' ? prefsSoundHTML() : '';
  else body = typeof dataSectionHTML === 'function' ? dataSectionHTML() : '';
  h += `<div class="set-body">${body}</div>`;
  if (typeof showAbout === 'function') h += `<div class="sec">App</div>` + sgGroup('', [
    sgLink('info', 'c-gray', 'Über die App', 'Datenschutz, Lizenzen, Fehlerprotokoll', 'showAbout()', 'v' + APP_VERSION),
    sgLink('star', 'c-gold', 'Was ist neu', CHANGELOG[0].t, 'showWhatsNew()')]);
  h += `<p class="center tiny mut" style="margin-top:18px">Darts Career${typeof APP_VERSION !== 'undefined' ? ' · Version ' + APP_VERSION : ''}</p>`;
  shell(pageTop('Profil', 'Spieler und Einstellungen'), h);
  if (PROF_TAB === 'data' && typeof fillDataSection === 'function') fillDataSection();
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
