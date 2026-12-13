/* ============================================================
   DARTS APP – Online: Freunde, Bestenliste, Fernduell
   Braucht ein Konto (account.js). Firestore:
   - pub/{uid}     öffentliche Spielerkarte (nur Statistik + Name), für Angemeldete lesbar
   - codes/{code}  Freundescode → uid
   - duels/{id}    Fernduell: beide Spieler am eigenen Board, Stand live
   Freundesliste liegt in APP.friends und reist mit dem Abgleich mit.
   ============================================================ */

const SOC = { pubAt: 0, friends: {}, loaded: 0, inv: [], mine: [], invAt: 0, duel: null, did: null, unsub: null, inp: '', seq: -1, live: false, lbKey: 'avg' };
const SOC_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DUEL_BAD = [163, 166, 169, 172, 173, 175, 176, 178, 179];
let ONL_TAB = 'friends';

function socCode(n = 6) { let s = ''; const r = crypto.getRandomValues(new Uint8Array(n)); for (const x of r) s += SOC_ABC[x % SOC_ABC.length]; return s; }
function socD() { return FB.mods.D; }
function socRef(...p) { return socD().doc(FB.db, ...p); }
function socReady() { return acctOn() && FB.user; }
async function socNeed() { await fbLoad(); if (!FB.user) throw new Error('Bitte zuerst anmelden'); }
function socErr(e) { return e && e.code ? fbErr(e) : (e && e.message) || 'Das hat nicht geklappt'; }

/* ---------------- Eigene Spielerkarte ---------------- */
function socMyCard() {
  const m = mainProfile() || { name: 'Spieler' }, P_ = APP.main != null ? pStats(APP.main) : null, C = P_ ? P_.x01 : {};
  const avgs = P_ ? P_.avgs.slice(-10) : [];
  const meta = readMeta();
  let car = null;
  for (let i = 1; i <= SLOT_COUNT; i++) {
    const x = meta[i]; if (!x || !hasSlot(i)) continue;
    if (!car || (x.rank || 999) < (car.rank || 999) || (x.titles || 0) > (car.titles || 0)) car = { name: x.name, year: x.year, rank: x.rank || null, titles: x.titles || 0 };
  }
  const D = APP.duels || [];
  return {
    name: m.name || 'Spieler', nick: m.nick || '', country: m.country || '',
    avg: C.darts ? +(C.points / C.darts * 3).toFixed(1) : 0, f9: C.f9d ? +(C.f9p / C.f9d * 3).toFixed(1) : 0,
    m: C.matches || 0, w: C.wins || 0, s180: C.s180 || 0, hico: C.hiCo || 0, best: C.bestLeg || 0,
    form: avgs.length ? +(avgs.reduce((a, x) => a + x.a, 0) / avgs.length).toFixed(1) : 0,
    car, dw: D.filter(x => x.w).length, dl: D.filter(x => !x.w).length, at: Date.now(),
  };
}
async function socEnsureCode() {
  if (SYNCM.fcode && SYNCM.fcodeUid === FB.user.uid) return SYNCM.fcode;
  const D = socD(), me = await D.getDoc(socRef('pub', FB.user.uid));
  let code = me.exists() ? me.data().code : null;
  if (!code) {
    for (let i = 0; i < 6 && !code; i++) {
      const c = socCode(); const s = await D.getDoc(socRef('codes', c));
      if (!s.exists()) { await D.setDoc(socRef('codes', c), { uid: FB.user.uid }); code = c; }
    }
    if (!code) throw new Error('Kein freier Code gefunden');
  }
  SYNCM.fcode = code; SYNCM.fcodeUid = FB.user.uid; saveSyncMeta();
  return code;
}
// nach Abgleich/Spielen: Karte aktualisieren (höchstens alle 3 Minuten)
async function socPublish(force) {
  if (!acctOn() || !APP.profiles.length) return;
  if (!force && Date.now() - SOC.pubAt < 3 * 60000) return;
  try {
    await socNeed();
    SOC.pubAt = Date.now();
    const code = await socEnsureCode();
    await socD().setDoc(socRef('pub', FB.user.uid), { ...socMyCard(), code });
  } catch (e) { console.warn('Karte nicht veröffentlicht', e); }
}
async function socDeleteAll() {
  const D = socD(), uid = FB.user.uid;
  const me = await D.getDoc(socRef('pub', uid));
  if (me.exists() && me.data().code) await D.deleteDoc(socRef('codes', me.data().code)).catch(() => { });
  await D.deleteDoc(socRef('pub', uid)).catch(() => { });
  for (const f of ['a', 'b']) {
    const q = await D.getDocs(D.query(D.collection(FB.db, 'duels'), D.where(f, '==', uid))).catch(() => null);
    if (q) for (const d of q.docs) { if (f === 'a') await D.deleteDoc(d.ref).catch(() => { }); }
  }
  delete SYNCM.fcode; delete SYNCM.fcodeUid; saveSyncMeta();
}

/* ---------------- Freunde ---------------- */
function socFriends() { APP.friends = APP.friends || []; return APP.friends; }
async function socLoadFriends(force) {
  if (!force && Date.now() - SOC.loaded < 60000) return;
  await socNeed();
  const D = socD();
  const res = await Promise.all(socFriends().map(f => D.getDoc(socRef('pub', f.uid)).then(s => [f.uid, s.exists() ? s.data() : null]).catch(() => [f.uid, undefined])));
  for (const [uid, d] of res) if (d !== undefined) SOC.friends[uid] = d;
  SOC.loaded = Date.now();
}
async function socAddFriend() {
  const el = $('#fr_code'), code = (el ? el.value : '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return toast('Der Code hat 6 Zeichen');
  try {
    await socNeed();
    const D = socD(), s = await D.getDoc(socRef('codes', code));
    if (!s.exists()) return toast('Diesen Code gibt es nicht');
    const uid = s.data().uid;
    if (uid === FB.user.uid) return toast('Das ist dein eigener Code');
    if (socFriends().some(f => f.uid === uid)) return toast('Ist schon in deiner Liste');
    const p = await D.getDoc(socRef('pub', uid));
    const name = p.exists() ? p.data().name : 'Freund';
    socFriends().push({ uid, name, at: Date.now() }); saveApp();
    if (p.exists()) SOC.friends[uid] = p.data();
    toast(`${esc(name)} hinzugefügt`); renderOnline();
  } catch (e) { toast(esc(socErr(e))); }
}
function socRemoveFriend(uid) {
  const f = socFriends().find(x => x.uid === uid);
  if (!f || !confirm(`${f.name} aus deiner Liste entfernen?`)) return;
  APP.friends = socFriends().filter(x => x.uid !== uid); saveApp(); closeModal(); renderOnline();
}
async function socShareCode() {
  const code = SYNCM.fcode; if (!code) return;
  const text = `Spiel mit mir Darts! Mein Freundescode: ${code}`;
  try { if (navigator.share) return await navigator.share({ text }); } catch (e) { return; }
  try { await navigator.clipboard.writeText(code); toast('Code kopiert'); } catch (e) { toast('Code: ' + code); }
}

/* ---------------- Bestenliste ---------------- */
const LB_KEYS = [
  ['avg', 'Average', p => p.avg, v => f1(v)],
  ['form', 'Form', p => p.form, v => f1(v)],
  ['s180', '180er', p => p.s180, v => String(v)],
  ['hico', 'Finish', p => p.hico, v => v ? String(v) : '–'],
  ['car', 'Karriere', p => p.car && p.car.rank ? 1000 - p.car.rank : 0, (v, p) => p.car && p.car.rank ? '#' + p.car.rank : '–'],
  ['duel', 'Duelle', p => (p.dw || 0) * 100 - (p.dl || 0), (v, p) => `${p.dw || 0}–${p.dl || 0}`],
];
function lbRows() {
  const mine = { ...socMyCard(), uid: FB.user ? FB.user.uid : 'me', me: true };
  const rows = [mine, ...socFriends().map(f => SOC.friends[f.uid] ? { ...SOC.friends[f.uid], uid: f.uid } : { name: f.name, uid: f.uid, missing: true, avg: 0 })];
  const K = LB_KEYS.find(k => k[0] === SOC.lbKey) || LB_KEYS[0];
  return { K, rows: rows.sort((a, b) => (K[2](b) || 0) - (K[2](a) || 0)) };
}
function lbHTML() {
  const { K, rows } = lbRows();
  return `<div class="seg onl-lbseg">${LB_KEYS.map(k => `<button class="${k[0] === K[0] ? 'on' : ''}" onclick="SOC.lbKey='${k[0]}';renderOnline()">${k[1]}</button>`).join('')}</div>
    <div class="list onl-lb">${rows.map((p, i) => `<div class="li onl-row ${p.me ? 'me' : ''}" ${p.me ? '' : `onclick="socFriendCard('${p.uid}')"`}>
      <span class="onl-pos ${i < 3 ? 'p' + (i + 1) : ''}">${i + 1}</span>${avatar({ name: p.name }, 36)}
      <div class="nmc"><b>${p.country ? flagOf(p.country) + ' ' : ''}${esc(p.name)}${p.me ? ' <em>Du</em>' : ''}</b><small>${p.missing ? 'noch keine Daten' : `${p.m || 0} Matches · Ø ${f1(p.avg)}`}</small></div>
      <b class="onl-val">${p.missing ? '–' : K[3](K[2](p), p)}</b></div>`).join('')}</div>`;
}
function socFriendCard(uid) {
  const p = SOC.friends[uid], f = socFriends().find(x => x.uid === uid);
  if (!f) return;
  const st = (t, v) => `<div><span>${t}</span><b>${v}</b></div>`;
  const vs = (APP.duels || []).filter(d => d.oppUid === uid);
  modal(`<div class="onl-card">${avatar({ name: (p || f).name }, 64)}<h2>${p && p.country ? flagOf(p.country) + ' ' : ''}${esc((p || f).name)}</h2>${p && p.nick ? `<small>„${esc(p.nick)}“</small>` : ''}
    ${p ? `<div class="onl-stats">${st('Average', f1(p.avg))}${st('Form', f1(p.form))}${st('First 9', f1(p.f9))}${st('180er', p.s180)}${st('Bestes Finish', p.hico || '–')}${st('Bestes Leg', p.best ? p.best + ' Darts' : '–')}${st('Matches', `${p.w}/${p.m}`)}${st('Duelle', `${p.dw || 0}–${p.dl || 0}`)}</div>
    ${p.car ? `<p class="hint">Karriere: ${esc(p.car.name)} · Saison ${p.car.year} · ${p.car.rank ? 'Weltrangliste #' + p.car.rank : 'ohne Ranking'} · ${p.car.titles} Titel</p>` : ''}` : '<p class="hint">Noch keine Daten – dein Freund muss sich einmal mit der neuen Version anmelden.</p>'}
    ${vs.length ? `<p class="hint">Eure Fernduelle: ${vs.filter(d => d.w).length}–${vs.filter(d => !d.w).length} für dich</p>` : ''}
    <button class="btn primary block" onclick="closeModal();duelNew('${uid}')">Zum Fernduell herausfordern</button>
    <button class="btn ghost block sm redt" onclick="socRemoveFriend('${uid}')">Entfernen</button>
    <button class="btn block" onclick="closeModal()">Schließen</button></div>`);
}

/* ---------------- Online-Seite ---------------- */
function onlineTileHTML() {
  return `<button class="feature onl-feature" onclick="renderOnline()"><div class="f-text"><span class="kicker">Online</span><b>Freunde & Fernduell</b><small>Bestenliste mit Freunden oder live gegeneinander</small></div><div class="f-icon">${ic('users', 26)}</div></button>`;
}
function renderOnline(tab) {
  if (tab) ONL_TAB = tab;
  NAV = 'play';
  const top = `<header class="apphead"><div><button class="onl-back" onclick="go('play')">${ic('back', 18)} Spielen</button><h1>Online</h1></div></header>`;
  if (!acctOn()) {
    shell(top, `<div class="sg-tip flat onl-login">${ic('users', 26)}<p>Für Freunde, Bestenliste und Fernduell brauchst du ein Konto. Deine Spielstände werden dann auch automatisch gesichert.</p></div>
      <button class="btn primary block" onclick="acctLogin('in')">Anmelden</button><button class="btn block" onclick="acctLogin('up')">Konto erstellen</button>`);
    return;
  }
  const seg = `<div class="seg onl-seg"><button class="${ONL_TAB === 'friends' ? 'on' : ''}" onclick="renderOnline('friends')">Freunde</button><button class="${ONL_TAB === 'duel' ? 'on' : ''}" onclick="renderOnline('duel')">Fernduell${SOC.inv.length ? ` <i class="onl-badge">${SOC.inv.length}</i>` : ''}</button></div>`;
  let body = '';
  if (ONL_TAB === 'friends') {
    body = `<div class="onl-code"><div><span class="kicker">Dein Freundescode</span><b id="my_code">${SYNCM.fcode && SYNCM.fcodeUid === (FB.user && FB.user.uid) ? SYNCM.fcode : '······'}</b><small>Gib ihn Freunden – sie tragen ihn bei sich ein.</small></div><button class="btn sm" onclick="socShareCode()">${ic('ul', 16)} Teilen</button></div>
      <div class="onl-add"><input id="fr_code" maxlength="7" placeholder="Freundescode" autocapitalize="characters" autocomplete="off" spellcheck="false"><button class="btn primary" onclick="socAddFriend()">Hinzu</button></div>
      <div class="sec">Bestenliste <span>du und deine Freunde</span></div>${FB.user ? lbHTML() : '<div class="li mut small">Lade …</div>'}
      ${socFriends().length ? '' : '<p class="hint">Noch keine Freunde – tausch eure Codes aus, dann erscheinen sie hier.</p>'}`;
  } else body = duelListHTML();
  shell(top, seg + body);
  // im Hintergrund nachladen und dann neu zeichnen
  if (!SOC.busy) {
    SOC.busy = true;
    (async () => {
      try {
        await socNeed();
        const had = SYNCM.fcode;
        await socPublish(!had);
        await socLoadFriends();
        await duelRefresh(true);
      } catch (e) { toast(esc(socErr(e))); }
      finally { SOC.busy = false; }
      if (NAV === 'play' && document.querySelector('.onl-seg')) renderOnlineQuiet();
    })();
  }
}
function renderOnlineQuiet() { const y = window.scrollY; const b = SOC.busy; SOC.busy = true; renderOnline(); SOC.busy = b; window.scrollTo(0, y); }

/* ---------------- Fernduell: Übersicht ---------------- */
async function duelRefresh(force) {
  if (!socReady()) return;
  if (!force && Date.now() - SOC.invAt < 60000) return;
  SOC.invAt = Date.now();
  const D = socD(), uid = FB.user.uid, col = D.collection(FB.db, 'duels'), old = Date.now() - 3 * 86400000;
  const [inv, a, b] = await Promise.all([
    D.getDocs(D.query(col, D.where('inv', '==', uid))),
    D.getDocs(D.query(col, D.where('a', '==', uid))),
    D.getDocs(D.query(col, D.where('b', '==', uid))),
  ]);
  SOC.inv = inv.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => d.st === 'wait' && d.b == null && d.at > old);
  const seen = new Set();
  SOC.mine = [...a.docs, ...b.docs].map(d => ({ id: d.id, ...d.data() })).filter(d => !seen.has(d.id) && seen.add(d.id) && d.st !== 'done' && d.at > old).sort((x, y) => y.at - x.at);
  // fertige Duelle, die hier noch nicht gezählt sind (z. B. Gegner hat aufgegeben, während die App zu war)
  for (const d of [...a.docs, ...b.docs].map(d => ({ id: d.id, ...d.data() }))) if (d.st === 'done') duelRecord(d);
}
function duelInviteBarHTML() {
  if (!acctOn()) return '';
  duelRefresh().then(() => { if (NAV === 'play' && !document.querySelector('.onl-seg') && !document.querySelector('.duel') && !!(SOC.inv.length || SOC.mine.some(d => d.st === 'live')) !== !!document.querySelector('.onl-bar')) renderPlay(); }).catch(() => { });
  const live = SOC.mine.find(d => d.st === 'live');
  if (live) return `<div class="resume-bar onl-bar" onclick="duelOpen('${live.id}')"><div><span class="kicker">Fernduell läuft</span><b>${esc(duelName(live, 0))} – ${esc(duelName(live, 1))} · ${live.lw[0]}–${live.lw[1]}</b></div>${ic('play', 20)}</div>`;
  if (SOC.inv.length) { const d = SOC.inv[0]; return `<div class="resume-bar onl-bar" onclick="renderOnline('duel')"><div><span class="kicker">Einladung zum Fernduell</span><b>${esc(d.names.a)} fordert dich heraus · ${d.start} · First to ${d.legs}</b></div>${ic('play', 20)}</div>`; }
  return '';
}
function duelName(d, i) { return (d.names && (i === 0 ? d.names.a : d.names.b)) || (i === 0 ? 'Spieler 1' : 'Wartet …'); }
function duelListHTML() {
  const uid = FB.user ? FB.user.uid : '';
  const inv = SOC.inv.map(d => `<div class="li onl-row"><span class="onl-dic">${ic('target', 18)}</span><div class="nmc"><b>${esc(d.names.a)} fordert dich heraus</b><small>${d.start} · First to ${d.legs} Leg${d.legs > 1 ? 's' : ''} · ${agoText(d.at)}</small></div><button class="btn sm primary" onclick="duelJoin('${d.id}')">Annehmen</button></div>`).join('');
  const mine = SOC.mine.map(d => {
    const me = d.a === uid ? 0 : 1, opp = 1 - me;
    const t = d.st === 'wait' ? (d.inv ? `Warte auf ${esc((socFriends().find(f => f.uid === d.inv) || {}).name || 'Freund')}` : `Warte auf Gegner · Code ${d.code}`) : `${esc(duelName(d, opp))} · Stand ${d.lw[me]}–${d.lw[opp]}`;
    return `<div class="li onl-row" onclick="duelOpen('${d.id}')"><span class="onl-dic ${d.st === 'live' ? 'live' : ''}">${ic(d.st === 'live' ? 'play' : 'clock', 18)}</span><div class="nmc"><b>${t}</b><small>${d.start} · First to ${d.legs} · ${d.st === 'live' ? (d.turn === me ? 'du bist dran' : 'Gegner ist dran') : 'noch nicht gestartet'}</small></div>${ic('chev', 16)}</div>`;
  }).join('');
  const hist = (APP.duels || []).slice(0, 8).map(d => `<div class="li onl-row"><span class="onl-res ${d.w ? 'w' : 'l'}">${d.w ? 'S' : 'N'}</span><div class="nmc"><b>gegen ${esc(d.opp)}</b><small>${fmtDT(d.at)} · ${d.start} · Ø ${f1(d.a)}${d.quit ? ' · aufgegeben' : ''}</small></div><b class="onl-val">${d.sc}</b></div>`).join('');
  return `${inv ? `<div class="sec">Einladungen</div><div class="list">${inv}</div>` : ''}
    ${mine ? `<div class="sec">Deine Duelle</div><div class="list">${mine}</div>` : ''}
    <div class="sec">Neues Fernduell</div>
    <div class="sg-tip flat">${ic('info', 20)}<p>Jeder wirft an seinem eigenen Board und tippt seine Aufnahmen ein. Der Stand ist auf beiden Handys live – mit Caller.</p></div>
    <button class="btn primary block" onclick="duelNew()">Duell erstellen</button>
    <div class="onl-add"><input id="du_code" maxlength="7" placeholder="Duell-Code" autocapitalize="characters" autocomplete="off" spellcheck="false"><button class="btn" onclick="duelJoinCode()">Beitreten</button></div>
    ${hist ? `<div class="sec">Letzte Duelle</div><div class="list">${hist}</div>` : ''}`;
}

/* ---------------- Fernduell: erstellen, beitreten ---------------- */
let DUEL_OPT = { start: 501, legs: 3, inv: null };
function duelNew(inv) {
  if (inv !== undefined) DUEL_OPT.inv = inv || null;
  const fr = socFriends();
  modal(`<h2>Fernduell</h2>
    <label>Spiel</label><div class="seg">${[301, 501, 701].map(s => `<button class="${DUEL_OPT.start === s ? 'on' : ''}" onclick="DUEL_OPT.start=${s};duelNew()">${s}</button>`).join('')}</div>
    <label>Länge (First to)</label><div class="seg">${[1, 2, 3, 4, 5, 6, 7].map(n => `<button class="${DUEL_OPT.legs === n ? 'on' : ''}" onclick="DUEL_OPT.legs=${n};duelNew()">${n}</button>`).join('')}</div>
    <label>Gegner</label><select id="du_inv" onchange="DUEL_OPT.inv=this.value||null"><option value="">Jeder mit dem Duell-Code</option>${fr.map(f => `<option value="${f.uid}" ${DUEL_OPT.inv === f.uid ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
    <p class="hint">Double Out. Wer anfängt, wird ausgelost; danach wechselt der Anwurf jedes Leg.</p>
    <div class="row"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" id="du_go" onclick="duelCreate()">Erstellen</button></div>`);
}
async function duelCreate() {
  const btn = $('#du_go'); if (btn) btn.disabled = true;
  try {
    await socNeed();
    const D = socD(), ref = D.doc(D.collection(FB.db, 'duels')), m = mainProfile() || { name: 'Spieler' };
    const d = { a: FB.user.uid, b: null, inv: DUEL_OPT.inv || null, code: socCode(), st: 'wait', start: DUEL_OPT.start, legs: DUEL_OPT.legs,
      names: { a: m.name, b: null }, cty: { a: m.country || '', b: '' }, at: Date.now(), seq: 0 };
    await D.setDoc(ref, d);
    closeModal(); duelOpen(ref.id);
  } catch (e) { toast(esc(socErr(e))); if (btn) btn.disabled = false; }
}
async function duelJoinCode() {
  const code = (($('#du_code') || {}).value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return toast('Der Duell-Code hat 6 Zeichen');
  try {
    await socNeed();
    const D = socD(), q = await D.getDocs(D.query(D.collection(FB.db, 'duels'), D.where('code', '==', code), D.where('st', '==', 'wait')));
    if (q.empty) return toast('Kein offenes Duell mit diesem Code');
    await duelJoin(q.docs[0].id);
  } catch (e) { toast(esc(socErr(e))); }
}
async function duelJoin(id) {
  try {
    await socNeed();
    const D = socD(), ref = socRef('duels', id), m = mainProfile() || { name: 'Spieler' }, uid = FB.user.uid;
    await D.runTransaction(FB.db, async tx => {
      const s = await tx.get(ref);
      if (!s.exists()) throw new Error('Das Duell gibt es nicht mehr');
      const d = s.data();
      if (d.a === uid) throw new Error('Das ist dein eigenes Duell');
      if (d.st !== 'wait' || d.b) throw new Error('Das Duell hat schon begonnen');
      const starter = Math.random() < 0.5 ? 0 : 1;
      tx.update(ref, { b: uid, st: 'live', 'names.b': m.name, 'cty.b': m.country || '', starter, turn: starter, leg: 1,
        rem: [d.start, d.start], lw: [0, 0], ld: [0, 0], stats: [duelBlank(), duelBlank()], log: [], last: null, undo: null, at: Date.now(), seq: 1 });
    });
    duelOpen(id);
  } catch (e) { toast(esc(socErr(e))); }
}
function duelBlank() { return { pts: 0, dr: 0, s100: 0, s140: 0, s180: 0, hi: 0, lb: 0 }; }

/* ---------------- Fernduell: Live-Bildschirm ---------------- */
function duelOpen(id) {
  duelStop();
  SOC.did = id; SOC.duel = null; SOC.inp = ''; SOC.seq = -1; SOC.live = true;
  show(`<div class="match duel"><div class="mhead"><button onclick="duelLeave()">${ic('back')}</button><div class="t"><b>Fernduell</b><span>verbinde …</span></div></div><div class="du-wait"><div class="du-spin"></div></div></div>`);
  if (typeof setAwake === 'function') setAwake(true);
  fbLoad().then(() => {
    SOC.unsub = socD().onSnapshot(socRef('duels', id), s => {
      if (!s.exists()) { toast('Das Duell wurde beendet'); duelLeave(); return; }
      const d = s.data(), first = SOC.seq < 0;
      const changed = !first && d.seq !== SOC.seq;
      SOC.duel = d;
      if (changed && d.last) duelCall(d);
      SOC.seq = d.seq;
      if (d.st === 'done') duelRecord({ id, ...d });
      duelRender();
    }, e => { toast(esc(socErr(e))); });
  }).catch(e => toast(esc(socErr(e))));
}
function duelStop() { if (SOC.unsub) { try { SOC.unsub(); } catch (e) { } } SOC.unsub = null; SOC.live = false; }
function duelLeave() { duelStop(); SOC.did = null; SOC.duel = null; if (typeof setAwake === 'function') setAwake(false); SOC.invAt = 0; renderOnline('duel'); }
function duelMe() { const d = SOC.duel; return d && FB.user ? (d.a === FB.user.uid ? 0 : 1) : 0; }
function duelCall(d) {
  const L = d.last;
  if (d.st === 'done' && L.co) speak('Game shot, and the match!');
  else if (L.co) speak('Game shot, and the leg!');
  else if (L.bust || L.sc === 0) speak('No score');
  else if (L.sc === 180) speak('One hundred and eighty!');
  else speak(String(L.sc));
  if (L.p !== duelMe() && navigator.vibrate) navigator.vibrate(30);
}
function duelRender() {
  const d = SOC.duel, el = document.querySelector('.duel');
  if (!d || !el) return;
  const me = duelMe(), opp = 1 - me;
  if (d.st === 'wait') {
    el.innerHTML = `<div class="mhead"><button onclick="duelLeave()">${ic('back')}</button><div class="t"><b>Fernduell</b><span>${d.start} · First to ${d.legs}</span></div></div>
      <div class="du-wait"><div class="du-spin"></div><b>Warte auf ${d.inv ? esc((socFriends().find(f => f.uid === d.inv) || {}).name || 'deinen Freund') : 'deinen Gegner'} …</b>
      <p>${d.inv ? 'Dein Freund sieht die Einladung unter Spielen → Online → Fernduell.' : 'Gib deinem Gegner diesen Code. Er tippt ihn unter Spielen → Online → Fernduell ein.'}</p>
      <div class="du-code">${d.code}</div>
      <button class="btn block" onclick="duelShare()">${ic('ul', 16)} Code teilen</button>
      <button class="btn ghost block" onclick="duelCancel()">Duell absagen</button></div>`;
    return;
  }
  const pl = i => {
    const s = d.stats[i], avg = s.dr ? s.pts / s.dr * 3 : 0, on = d.st === 'live' && d.turn === i;
    return `<div class="du-pl ${on ? 'on' : ''} ${i === me ? 'me' : ''}">${avatar({ name: duelName(d, i) }, 34)}
      <div class="du-nm">${d.cty && d.cty[i ? 'b' : 'a'] ? flagOf(d.cty[i ? 'b' : 'a']) + ' ' : ''}${esc(duelName(d, i))}${i === me ? ' <em>Du</em>' : ''}</div>
      <div class="du-rem">${d.rem[i]}</div>
      <div class="du-legs">${Array.from({ length: d.legs }, (_, k) => `<i class="${k < d.lw[i] ? 'w' : ''}"></i>`).join('')}</div>
      <div class="du-sub">Ø ${f1(avg)}${d.starter === i ? ' · Anwurf' : ''}</div>
      ${on && canFinish(d.rem[i]) ? `<div class="du-co">${esc(checkoutHint(d.rem[i]))}</div>` : ''}</div>`;
  };
  const log = (d.log || []).slice(-4).reverse().map(v => `<span class="${v.p === me ? 'me' : ''} ${v.bust ? 'bust' : ''} ${v.sc >= 100 ? 'ton' : ''}">${esc(firstName(duelName(d, v.p)))}: ${v.bust ? 'Bust' : v.sc}${v.co ? ' ✓' : ''}</span>`).join('');
  let foot;
  if (d.st === 'done') {
    const won = d.win === me;
    foot = `<div class="du-end ${won ? 'w' : 'l'}"><b>${won ? 'Sieg!' : 'Niederlage'}</b><span>${d.lw[me]}–${d.lw[opp]} gegen ${esc(duelName(d, opp))}${d.quit != null ? (d.quit === me ? ' · aufgegeben' : ' · Gegner hat aufgegeben') : ''}</span>
      <button class="btn primary block" onclick="duelRematch()">Revanche</button><button class="btn block" onclick="duelLeave()">Fertig</button></div>`;
  } else if (d.turn === me) foot = duelPadHTML(d, me);
  else foot = `<div class="du-waitturn"><div class="du-spin sm"></div><b>${esc(firstName(duelName(d, opp)))} ist am Board …</b>${d.last && d.last.p === me && !d.last.co && d.undo ? `<button class="btn sm ghost" onclick="duelUndo()">${ic('undo', 16)} Letzte Aufnahme korrigieren</button>` : ''}</div>`;
  el.innerHTML = `<div class="mhead"><button onclick="duelMenu()">${ic('menu')}</button><div class="t"><b>Fernduell · Leg ${d.leg || 1}</b><span>${d.start} · First to ${d.legs} · Double Out</span></div></div>
    <div class="du-board">${pl(0)}<div class="du-vs">${d.lw[0]}<small>Legs</small>${d.lw[1]}</div>${pl(1)}</div>
    <div class="du-log">${log || '<span class="mut">Game on!</span>'}</div>${foot}`;
}
function checkoutHint(rem) { return typeof checkoutText === 'function' ? checkoutText(rem, 3) : ''; }
function duelPadHTML(d, me) {
  const inp = SOC.inp, rem = d.rem[me];
  const q = [26, 41, 45, 60, 81, 85, 100, 121, 140, 180].filter(v => v <= rem || v === 26);
  return `<div class="input"><div class="disp"><div class="v ${inp ? '' : 'ph'}"><div class="dl"><i>Dein Wurf</i><small>Rest ${rem}</small></div><span id="du_disp">${inp || 'Score'}</span></div></div>
    <div class="quick q5">${q.slice(0, 10).map(v => `<button class="${v >= 100 ? 't' : ''}" onclick="duelSubmit(${v})">${v}</button>`).join('')}</div>
    <div class="keys">
      <button onclick="duelPress(1)">1</button><button onclick="duelPress(2)">2</button><button onclick="duelPress(3)">3</button><button class="fn" onclick="duelDel()">Löschen</button>
      <button onclick="duelPress(4)">4</button><button onclick="duelPress(5)">5</button><button onclick="duelPress(6)">6</button><button class="ok" onclick="duelOk()">OK</button>
      <button onclick="duelPress(7)">7</button><button onclick="duelPress(8)">8</button><button onclick="duelPress(9)">9</button>
      <button class="fn" disabled></button><button onclick="duelPress(0)">0</button>
      <button class="fn redk" onclick="duelSubmit(0)">No Score</button><button class="fn co" ${canFinish(rem) ? '' : 'disabled'} onclick="duelSubmit(${rem})">Check</button>
    </div></div>`;
}
function duelPress(n) { if (SOC.inp.length >= 3) return; SOC.inp = (SOC.inp + n).replace(/^0+(?=\d)/, ''); const e = $('#du_disp'); if (e) e.textContent = SOC.inp; const v = e && e.closest('.v'); if (v) v.classList.toggle('ph', !SOC.inp); }
function duelDel() { SOC.inp = SOC.inp.slice(0, -1); const e = $('#du_disp'); if (e) e.textContent = SOC.inp || 'Score'; const v = e && e.closest('.v'); if (v) v.classList.toggle('ph', !SOC.inp); }
function duelOk() { if (!SOC.inp) return toast('Score eintippen'); duelSubmit(+SOC.inp); }
let DUEL_SENDING = false;
async function duelSubmit(sc) {
  if (DUEL_SENDING) return;
  if (!(sc >= 0 && sc <= 180) || DUEL_BAD.includes(sc)) { SOC.inp = ''; duelRender(); return toast(`${sc} ist mit 3 Darts nicht möglich`); }
  DUEL_SENDING = true;
  const me = duelMe(), ref = socRef('duels', SOC.did);
  try {
    await socD().runTransaction(FB.db, async tx => {
      const s = await tx.get(ref); if (!s.exists()) throw new Error('Das Duell gibt es nicht mehr');
      const d = s.data();
      if (d.st !== 'live' || d.turn !== me) throw new Error('Du bist gerade nicht dran');
      const rem = d.rem[me], st = { ...d.stats[me] }, ld = [...(d.ld || [0, 0])];
      const undo = { rem: [...d.rem], st: d.stats[me], ld: [...ld], turn: d.turn, logN: (d.log || []).length };
      const co = sc === rem && canFinish(rem);
      const bust = !co && (sc > rem || rem - sc <= 1);
      st.dr += 3; ld[me] += 3;
      if (!bust) { st.pts += sc; if (sc === 180) st.s180++; else if (sc >= 140) st.s140++; else if (sc >= 100) st.s100++; }
      const log = [...(d.log || []), { p: me, sc, bust, co }].slice(-12);
      const up = { stats: me === 0 ? [st, d.stats[1]] : [d.stats[0], st], log, seq: (d.seq || 0) + 1, at: Date.now(), last: { p: me, sc, bust, co } };
      if (co) {
        st.hi = Math.max(st.hi || 0, sc); st.lb = st.lb ? Math.min(st.lb, ld[me]) : ld[me];
        const lw = [...d.lw]; lw[me]++;
        up.stats = me === 0 ? [st, d.stats[1]] : [d.stats[0], st];
        up.lw = lw; up.undo = null;
        if (lw[me] >= d.legs) { up.st = 'done'; up.win = me; up.rem = d.rem.map((r, i) => i === me ? 0 : r); }
        else { const starter = 1 - d.starter; Object.assign(up, { starter, turn: starter, rem: [d.start, d.start], ld: [0, 0], leg: (d.leg || 1) + 1 }); }
      } else {
        const r2 = [...d.rem]; if (!bust) r2[me] = rem - sc;
        Object.assign(up, { rem: r2, ld, turn: 1 - me, undo });
      }
      tx.update(ref, up);
    });
    SOC.inp = '';
  } catch (e) { toast(esc(socErr(e))); }
  finally { DUEL_SENDING = false; }
}
async function duelUndo() {
  const me = duelMe(), ref = socRef('duels', SOC.did);
  try {
    await socD().runTransaction(FB.db, async tx => {
      const s = await tx.get(ref); const d = s.data();
      if (!d.undo || !d.last || d.last.p !== me || d.turn === me || d.st !== 'live') throw new Error('Dein Gegner hat schon geworfen');
      const u = d.undo;
      tx.update(ref, { rem: u.rem, stats: me === 0 ? [u.st, d.stats[1]] : [d.stats[0], u.st], ld: u.ld, turn: me, log: (d.log || []).slice(0, u.logN), undo: null, last: null, seq: (d.seq || 0) + 1, at: Date.now() });
    });
    toast('Korrigiere deine Aufnahme');
  } catch (e) { toast(esc(socErr(e))); }
}
function duelMenu() {
  const d = SOC.duel; if (!d) return;
  modal(`<h2>Fernduell</h2><div class="km-acts">
    <button class="km-act" onclick="closeModal();duelLeave()"><span class="km-ic">${ic('back', 20)}</span><span><b>Zurück zur Übersicht</b><small>Das Duell läuft weiter – du kannst jederzeit zurückkommen</small></span></button>
    ${d.st === 'live' ? `<button class="km-act" onclick="closeModal();duelQuit()"><span class="km-ic">${ic('exit', 20)}</span><span><b>Aufgeben</b><small>Dein Gegner gewinnt das Duell</small></span></button>` : ''}
    </div><button class="btn block" onclick="closeModal()">Weiter spielen</button>`);
}
async function duelQuit() {
  if (!confirm('Duell wirklich aufgeben?')) return;
  const me = duelMe();
  try { await socD().updateDoc(socRef('duels', SOC.did), { st: 'done', win: 1 - me, quit: me, seq: (SOC.duel.seq || 0) + 1, at: Date.now(), last: null }); }
  catch (e) { toast(esc(socErr(e))); }
}
async function duelCancel() {
  if (!confirm('Duell absagen?')) return;
  try { duelStop(); await socD().deleteDoc(socRef('duels', SOC.did)); } catch (e) { toast(esc(socErr(e))); }
  duelLeave();
}
async function duelShare() {
  const d = SOC.duel; if (!d) return;
  const text = `Fernduell ${d.start}, First to ${d.legs}: Code ${d.code} – in der Darts-App unter Spielen → Online → Fernduell eingeben.`;
  try { if (navigator.share) return await navigator.share({ text }); } catch (e) { return; }
  try { await navigator.clipboard.writeText(d.code); toast('Code kopiert'); } catch (e) { toast('Code: ' + d.code); }
}
function duelRematch() {
  const d = SOC.duel, me = duelMe(), oppUid = me === 0 ? d.b : d.a;
  DUEL_OPT = { start: d.start, legs: d.legs, inv: oppUid };
  if (!socFriends().some(f => f.uid === oppUid)) { socFriends().push({ uid: oppUid, name: duelName(d, 1 - me), at: Date.now() }); saveApp(); }
  duelLeave(); duelCreate();
}
// Ergebnis einmal pro Duell in die eigene Liste übernehmen
function duelRecord(d) {
  if (!FB.user || !d || d.st !== 'done' || d.win == null || !d.b) return;
  APP.duels = APP.duels || [];
  if (APP.duels.some(x => x.id === d.id)) return;
  const me = d.a === FB.user.uid ? 0 : 1, opp = 1 - me, s = d.stats ? d.stats[me] : null;
  APP.duels.unshift({ id: d.id, at: d.at || Date.now(), opp: duelName(d, opp), oppUid: me === 0 ? d.b : d.a, w: d.win === me, sc: `${d.lw[me]}–${d.lw[opp]}`, start: d.start,
    a: s && s.dr ? +(s.pts / s.dr * 3).toFixed(1) : 0, s180: s ? s.s180 : 0, hi: s ? s.hi : 0, quit: d.quit != null ? (d.quit === me ? 'ich' : 'gegner') : null });
  if (APP.duels.length > 60) APP.duels.length = 60;
  saveApp();
  socPublish(true);
}
