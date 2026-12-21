/* ============================================================
   DARTS APP – Online: Freunde, Bestenliste, Fernduell
   Braucht ein Konto (account.js). Firestore:
   - pub/{uid}     öffentliche Spielerkarte (nur Statistik + Name), für Angemeldete lesbar
   - codes/{code}  Freundescode → uid
   - reqs/{id}     Freundschaftsanfragen (open → ok/no, rm = Freundschaft beendet)
   - leagues/{id}  Freundesliga (league.js): Mitglieder, Spielplan, Ergebnisse
   - duels/{id}    Fernduell: beide Spieler am eigenen Board. Gespielt wird mit der
                   normalen Match- bzw. Cricket-Engine; über das Netz gehen nur die
                   Aufnahmen (vis), jedes Gerät rechnet den Stand selbst nach.
   Freundesliste liegt in APP.friends und reist mit dem Abgleich mit.
   ============================================================ */

const SOC = { pubAt: 0, friends: {}, loaded: 0, inv: [], mine: [], inReq: [], outReq: [], invAt: 0, lobby: null, did: null, unsub: null, live: false, lbKey: 'avg', last: null };
const SOC_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
let ONL_TAB = 'friends';

function socCode(n = 6) { let s = ''; const r = crypto.getRandomValues(new Uint8Array(n)); for (const x of r) s += SOC_ABC[x % SOC_ABC.length]; return s; }
function socD() { return FB.mods.D; }
function socRef(...p) { return socD().doc(FB.db, ...p); }
function socCol(c) { return socD().collection(FB.db, c); }
function socReady() { return acctOn() && FB.user; }
async function socNeed() { await fbLoad(); if (!FB.user) throw new Error('Bitte zuerst anmelden'); }
function socErr(e) { return e && e.code ? fbErr(e) : (e && e.message) || 'Das hat nicht geklappt'; }
function socMyName() { const m = mainProfile(); return (m && m.name) || 'Spieler'; }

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
  const D = socD(), me = await D.getDoc(socRef('pub', FB.user.uid)).catch(() => null);
  let code = me && me.exists() ? me.data().code : null;
  if (!code) {
    for (let i = 0; i < 6 && !code; i++) {
      const c = socCode();
      try { await D.setDoc(socRef('codes', c), { uid: FB.user.uid }); code = c; } catch (e) { if (e.code !== 'permission-denied') throw e; }   // belegt → nächster Versuch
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
  const me = await D.getDoc(socRef('pub', uid)).catch(() => null);
  if (me && me.exists() && me.data().code) await D.deleteDoc(socRef('codes', me.data().code)).catch(() => { });
  await D.deleteDoc(socRef('pub', uid)).catch(() => { });
  for (const f of ['from', 'to']) {
    const q = await D.getDocs(D.query(socCol('reqs'), D.where(f, '==', uid))).catch(() => null);
    if (q) for (const d of q.docs) await D.deleteDoc(d.ref).catch(() => { });
  }
  const q = await D.getDocs(D.query(socCol('duels'), D.where('a', '==', uid))).catch(() => null);
  if (q) for (const d of q.docs) await D.deleteDoc(d.ref).catch(() => { });
  // Live-Link löschen
  if (APP.settings.liveId) { await D.deleteDoc(socRef('live', APP.settings.liveId)).catch(() => { }); APP.settings.liveOn = 0; }
  // Ligen: eigene löschen, aus fremden austreten
  const ql = await D.getDocs(D.query(socCol('leagues'), D.where('members', 'array-contains', uid))).catch(() => null);
  if (ql) for (const d of ql.docs) { const x = d.data(); await (x.owner === uid ? D.deleteDoc(d.ref) : D.updateDoc(d.ref, { members: x.members.filter(u => u !== uid) })).catch(() => { }); }
  delete SYNCM.fcode; delete SYNCM.fcodeUid; saveSyncMeta();
}

/* ---------------- Freunde & Anfragen ---------------- */
function socFriends() { APP.friends = APP.friends || []; return APP.friends; }
function socIsFriend(uid) { return socFriends().some(f => f.uid === uid); }
function socAddLocal(uid, name) { if (!socIsFriend(uid)) { socFriends().push({ uid, name, at: Date.now() }); saveApp(); } }
async function socLoadFriends(force) {
  if (!force && Date.now() - SOC.loaded < 60000) return;
  await socNeed();
  const D = socD();
  const res = await Promise.all(socFriends().map(f => D.getDoc(socRef('pub', f.uid)).then(s => [f.uid, s.exists() ? s.data() : null]).catch(() => [f.uid, undefined])));
  for (const [uid, d] of res) if (d !== undefined) SOC.friends[uid] = d;
  SOC.loaded = Date.now();
}
// Anfragen lesen und erledigte verarbeiten (angenommen → Freund, beendet → entfernen)
async function socReqRefresh() {
  const D = socD(), uid = FB.user.uid;
  const [inc, out] = await Promise.all([D.getDocs(D.query(socCol('reqs'), D.where('to', '==', uid))), D.getDocs(D.query(socCol('reqs'), D.where('from', '==', uid)))]);
  SOC.inReq = []; SOC.outReq = [];
  for (const s of inc.docs) {
    const r = { id: s.id, ...s.data() };
    if (r.st === 'open') { if (socIsFriend(r.from)) { await D.updateDoc(s.ref, { st: 'ok' }).catch(() => { }); } else SOC.inReq.push(r); }
    else if (r.st === 'rm') { APP.friends = socFriends().filter(f => f.uid !== r.from); saveApp(); await D.deleteDoc(s.ref).catch(() => { }); }
  }
  for (const s of out.docs) {
    const r = { id: s.id, ...s.data() };
    if (r.st === 'ok') { socAddLocal(r.to, r.toName || 'Freund'); toast(`${esc(r.toName || 'Dein Freund')} hat deine Anfrage angenommen`); await D.deleteDoc(s.ref).catch(() => { }); SOC.loaded = 0; }
    else if (r.st === 'no') { toast(`${esc(r.toName || 'Jemand')} hat deine Anfrage abgelehnt`); await D.deleteDoc(s.ref).catch(() => { }); }
    else if (r.st === 'open') SOC.outReq.push(r);
  }
}
async function socAddFriend() {
  const el = $('#fr_code'), code = (el ? el.value : '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return toast('Der Code hat 6 Zeichen');
  try {
    await socNeed();
    const D = socD(), s = await D.getDoc(socRef('codes', code)).catch(() => null);
    if (!s || !s.exists()) return toast('Diesen Code gibt es nicht');
    const uid = s.data().uid;
    if (uid === FB.user.uid) return toast('Das ist dein eigener Code');
    if (socIsFriend(uid)) return toast('Ihr seid schon befreundet');
    if (SOC.outReq.some(r => r.to === uid)) return toast('Anfrage ist schon unterwegs');
    const incoming = SOC.inReq.find(r => r.from === uid);
    if (incoming) return socReqAnswer(incoming.id, true);
    const p = await D.getDoc(socRef('pub', uid)).catch(() => null);
    const toName = p && p.exists() ? p.data().name : 'Spieler';
    await D.addDoc(socCol('reqs'), { from: FB.user.uid, to: uid, fromName: socMyName(), toName, st: 'open', at: Date.now() });
    SOC.outReq.push({ to: uid, toName, st: 'open' });
    toast(`Anfrage an ${esc(toName)} gesendet`); renderOnlineQuiet();
  } catch (e) { toast(esc(socErr(e))); }
}
async function socReqAnswer(id, ok) {
  const r = SOC.inReq.find(x => x.id === id); if (!r) return;
  try {
    await socD().updateDoc(socRef('reqs', id), { st: ok ? 'ok' : 'no' });
    SOC.inReq = SOC.inReq.filter(x => x.id !== id);
    if (ok) { socAddLocal(r.from, r.fromName || 'Freund'); SOC.loaded = 0; await socLoadFriends(true).catch(() => { }); toast(`Du bist jetzt mit ${esc(r.fromName || 'ihm')} befreundet`); }
    else toast('Anfrage abgelehnt');
    renderOnlineQuiet();
  } catch (e) { toast(esc(socErr(e))); }
}
async function socReqCancel(to) {
  const r = SOC.outReq.find(x => x.to === to); if (!r || !r.id) return;
  try { await socD().deleteDoc(socRef('reqs', r.id)); SOC.outReq = SOC.outReq.filter(x => x !== r); renderOnlineQuiet(); } catch (e) { toast(esc(socErr(e))); }
}
async function socRemoveFriend(uid) {
  const f = socFriends().find(x => x.uid === uid);
  if (!f || !confirm(`Freundschaft mit ${f.name} beenden?\n\nIhr verschwindet gegenseitig aus der Bestenliste.`)) return;
  APP.friends = socFriends().filter(x => x.uid !== uid); saveApp(); closeModal(); renderOnline();
  try { await socD().addDoc(socCol('reqs'), { from: FB.user.uid, to: uid, fromName: socMyName(), toName: f.name, st: 'rm', at: Date.now() }); } catch (e) { }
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
  return `<div class="seg onl-lbseg">${LB_KEYS.map(k => `<button class="${k[0] === K[0] ? 'on' : ''}" onclick="SOC.lbKey='${k[0]}';renderOnlineQuiet()">${k[1]}</button>`).join('')}</div>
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
    ${p ? `<div class="onl-stats">${st('Average', f1(p.avg))}${st('Form', f1(p.form))}${st('First 9', f1(p.f9))}${st('180er', p.s180)}${st('Bestes Finish', p.hico || '–')}${st('Bestes Leg', p.best ? p.best + ' D' : '–')}${st('Matches', `${p.w}/${p.m}`)}${st('Duelle', `${p.dw || 0}–${p.dl || 0}`)}</div>
    ${p.car ? `<p class="hint">Karriere: ${esc(p.car.name)} · Saison ${p.car.year} · ${p.car.rank ? 'Weltrangliste #' + p.car.rank : 'ohne Ranking'} · ${p.car.titles} Titel</p>` : ''}` : '<p class="hint">Noch keine Daten – dein Freund muss die App einmal mit der neuen Version öffnen.</p>'}
    ${vs.length ? `<p class="hint">Eure Fernduelle: ${vs.filter(d => d.w).length}–${vs.filter(d => !d.w).length} für dich</p>` : ''}
    <button class="btn primary block" onclick="closeModal();duelNew('${uid}')">Zum Fernduell herausfordern</button>
    <button class="btn ghost block sm redt" onclick="socRemoveFriend('${uid}')">Freundschaft beenden</button>
    <button class="btn block" onclick="closeModal()">Schließen</button></div>`);
}

/* ---------------- Online-Seite ---------------- */
function onlineTileHTML() {
  const n = SOC.inv.length + SOC.inReq.length;
  return `<button class="feature onl-feature" onclick="renderOnline()"><div class="f-text"><span class="kicker">Online${n ? ` <i class="onl-badge">${n}</i>` : ''}</span><b>Freunde, Fernduell & Liga</b><small>Bestenliste, live gegeneinander oder eine Saison mit Tabelle</small></div><div class="f-icon">${ic('users', 26)}</div></button>`;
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
  const nReq = SOC.inReq.length;
  const off = navigator.onLine ? '' : `<div class="sg-tip flat onl-off">${ic('info', 18)}<p>Du bist offline. Freunde, Bestenliste und Fernduell brauchen Internet – dein Spiel läuft trotzdem normal weiter.</p></div>`;
  const seg = off + `<div class="seg onl-seg"><button class="${ONL_TAB === 'friends' ? 'on' : ''}" onclick="renderOnline('friends')">Freunde${nReq ? ` <i class="onl-badge">${nReq}</i>` : ''}</button><button class="${ONL_TAB === 'duel' ? 'on' : ''}" onclick="renderOnline('duel')">Fernduell${SOC.inv.length ? ` <i class="onl-badge">${SOC.inv.length}</i>` : ''}</button><button class="${ONL_TAB === 'league' ? 'on' : ''}" onclick="renderOnline('league')">Liga</button></div>`;
  let body = '';
  if (ONL_TAB === 'friends') {
    const inR = SOC.inReq.map(r => `<div class="li onl-row req"><span class="onl-dic live">${ic('users', 18)}</span><div class="nmc"><b>${esc(r.fromName || 'Spieler')}</b><small>möchte mit dir befreundet sein</small></div>
      <div class="onl-reqb"><button class="btn sm" onclick="socReqAnswer('${r.id}',false)">Ablehnen</button><button class="btn sm primary" onclick="socReqAnswer('${r.id}',true)">Annehmen</button></div></div>`).join('');
    const outR = SOC.outReq.map(r => `<div class="li onl-row"><span class="onl-dic">${ic('clock', 18)}</span><div class="nmc"><b>${esc(r.toName || 'Spieler')}</b><small>Anfrage gesendet – wartet auf Antwort</small></div>${r.id ? `<button class="btn sm ghost" onclick="socReqCancel('${r.to}')">Zurückziehen</button>` : ''}</div>`).join('');
    body = `${inR ? `<div class="sec">Freundschaftsanfragen</div><div class="list">${inR}</div>` : ''}
      <div class="onl-code"><div><span class="kicker">Dein Freundescode</span><b id="my_code">${SYNCM.fcode && SYNCM.fcodeUid === (FB.user && FB.user.uid) ? SYNCM.fcode : '······'}</b><small>Gib ihn Freunden – sie schicken dir damit eine Anfrage.</small></div><button class="btn sm" onclick="socShareCode()">${ic('ul', 16)} Teilen</button></div>
      <div class="onl-addb"><input id="fr_code" maxlength="7" placeholder="Code eines Freundes eingeben" autocapitalize="characters" autocomplete="off" spellcheck="false">
      <button class="btn primary block" onclick="socAddFriend()">Freundschaftsanfrage senden</button></div>
      ${outR ? `<div class="list onl-out">${outR}</div>` : ''}
      <div class="sec">Bestenliste <span>du und deine Freunde</span></div>${FB.user ? lbHTML() : '<div class="li mut small">Lade …</div>'}
      ${socFriends().length ? '' : '<p class="hint">Noch keine Freunde – tauscht eure Codes aus. Sobald dein Freund die Anfrage annimmt, steht ihr beide in der Liste.</p>'}`;
  } else if (ONL_TAB === 'league') body = lgListHTML();
  else body = duelListHTML();
  shell(top, seg + body);
  // im Hintergrund nachladen und dann neu zeichnen
  if (!SOC.busy) {
    SOC.busy = true;
    (async () => {
      let ok = false;
      try {
        await socNeed();
        await socPublish(!SYNCM.fcode);
        await socReqRefresh();
        await socLoadFriends();
        await duelRefresh(true);
        await lgRefresh(ONL_TAB === 'league');
        ok = true;
      } catch (e) { toast(esc(socErr(e))); }
      finally { SOC.busy = false; }
      if (ok && NAV === 'play' && document.querySelector('.onl-seg')) renderOnlineQuiet();
    })();
  }
}
function renderOnlineQuiet() {
  if (!document.querySelector('.onl-seg')) return;
  const y = window.scrollY, b = SOC.busy, v = ($('#fr_code') || {}).value, w = ($('#du_code') || {}).value, l = ($('#lg_code') || {}).value;
  SOC.busy = true; renderOnline(); SOC.busy = b; window.scrollTo(0, y);
  if (v && $('#fr_code')) $('#fr_code').value = v;
  if (w && $('#du_code')) $('#du_code').value = w;
  if (l && $('#lg_code')) $('#lg_code').value = l;
}

/* ---------------- Fernduell: Übersicht ---------------- */
function duelFmtText(d) {
  if (d.lg) return `Liga „${d.lg.n || ''}“ · ` + duelFmtText({ ...d, lg: null });
  if (d.game === 'cricket') return `Cricket ${CR_VARIANTS[(d.opts || {}).variant] || ''} · First to ${(d.opts || {}).legs || 1}`;
  return `${d.start} · ${d.fmt ? fmtText(d.fmt) : 'First to ' + (d.legs || 1)}`;
}
async function duelRefresh(force) {
  if (!socReady()) return false;
  if (!force && Date.now() - SOC.invAt < 60000) return false;
  SOC.invAt = Date.now();
  const D = socD(), uid = FB.user.uid, col = socCol('duels'), old = Date.now() - 3 * 86400000;
  const [inv, a, b] = await Promise.all([
    D.getDocs(D.query(col, D.where('inv', '==', uid))),
    D.getDocs(D.query(col, D.where('a', '==', uid))),
    D.getDocs(D.query(col, D.where('b', '==', uid))),
  ]);
  SOC.inv = inv.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => d.st === 'wait' && d.b == null && d.at > old && d.v === 2);
  const seen = new Set(), all = [...a.docs, ...b.docs].map(d => ({ id: d.id, ...d.data() }));
  SOC.mine = all.filter(d => d.v === 2 && !seen.has(d.id) && seen.add(d.id) && d.st !== 'done' && d.at > old).sort((x, y) => y.at - x.at);
  // fertige Duelle, die hier noch nicht gezählt sind (z. B. Gegner hat aufgegeben, während die App zu war)
  for (const d of all) if (d.st === 'done' && d.v === 2 && !rmLocal(d.id)) duelRecordDoc(d);
  // fertige Ligaspiele, deren Ergebnis noch nicht in der Tabelle steht
  for (const d of all) if (d.st === 'done' && d.lg && d.win != null && d.b && !(APP.lgRep || []).includes(d.id) && typeof lgReportDuel === 'function') lgReportDuel(d).catch(() => { });
  if (force === undefined) await socReqRefresh().catch(() => { });
  return true;
}
function duelInviteBarHTML() {
  if (!acctOn()) return '';
  duelRefresh().then(fetched => {
    if (!fetched) return;   // nur nach einem echten Abruf neu zeichnen – sonst könnte sich das Neuzeichnen endlos selbst anstoßen
    const want = !!(SOC.inv.length || SOC.inReq.length);
    if (NAV === 'play' && document.querySelector('.career-cont') && want !== !!document.querySelector('.onl-bar')) renderPlay();
  }).catch(() => { });
  if (SOC.inv.length) { const d = SOC.inv[0]; return `<div class="resume-bar onl-bar" onclick="renderOnline('duel')"><div><span class="kicker">Einladung zum Fernduell</span><b>${esc(d.names.a)} fordert dich heraus · ${esc(duelFmtText(d))}</b></div>${ic('play', 20)}</div>`; }
  if (SOC.inReq.length) { const r = SOC.inReq[0]; return `<div class="resume-bar onl-bar" onclick="renderOnline('friends')"><div><span class="kicker">Freundschaftsanfrage</span><b>${esc(r.fromName || 'Jemand')} möchte mit dir befreundet sein</b></div>${ic('users', 20)}</div>`; }
  return '';
}
function duelName(d, i) { return (d.names && (i === 0 ? d.names.a : d.names.b)) || (i === 0 ? 'Spieler 1' : 'Wartet …'); }
function duelListHTML() {
  const uid = FB.user ? FB.user.uid : '';
  const inv = SOC.inv.map(d => `<div class="li onl-row"><span class="onl-dic live">${ic('target', 18)}</span><div class="nmc"><b>${esc(d.names.a)} fordert dich heraus</b><small>${esc(duelFmtText(d))} · ${agoText(d.at)}</small></div><button class="btn sm primary" onclick="duelJoin('${d.id}')">Annehmen</button></div>`).join('');
  const mine = SOC.mine.filter(d => !rmLocal(d.id) || d.st === 'live').map(d => {
    const me = d.a === uid ? 0 : 1;
    const t = d.st === 'wait' ? (d.inv ? `Warte auf ${esc((socFriends().find(f => f.uid === d.inv) || {}).name || 'Freund')}` : `Warte auf Gegner · Code ${d.code}`) : `gegen ${esc(duelName(d, 1 - me))}`;
    return `<div class="li onl-row" onclick="duelOpen('${d.id}')"><span class="onl-dic ${d.st === 'live' ? 'live' : ''}">${ic(d.st === 'live' ? 'play' : 'clock', 18)}</span><div class="nmc"><b>${t}</b><small>${esc(duelFmtText(d))} · ${d.st === 'live' ? 'läuft – tippen zum Weiterspielen' : 'noch nicht gestartet'}</small></div>${ic('chev', 16)}</div>`;
  }).join('');
  const hist = (APP.duels || []).slice(0, 8).map(d => `<div class="li onl-row"><span class="onl-res ${d.w ? 'w' : 'l'}">${d.w ? 'S' : 'N'}</span><div class="nmc"><b>gegen ${esc(d.opp)}</b><small>${fmtDT(d.at)} · ${esc(d.fmt || d.start || '')}${d.a ? ' · Ø ' + f1(d.a) : ''}${d.quit ? ' · aufgegeben' : ''}</small></div><b class="onl-val">${d.sc}</b></div>`).join('');
  const L = SOC.last;
  return `${inv ? `<div class="sec">Einladungen</div><div class="list">${inv}</div>` : ''}
    ${L ? `<button class="btn primary block" onclick="duelRematch()">${ic('undo', 18)} Revanche gegen ${esc(L.name)}</button>` : ''}
    ${mine ? `<div class="sec">Deine Duelle</div><div class="list">${mine}</div>` : ''}
    <div class="sec">Neues Fernduell</div>
    <div class="sg-tip flat">${ic('info', 20)}<p>Wie ein normales Match – X01 mit Sätzen und Legs oder Cricket. Jeder wirft an seinem eigenen Board und tippt seine Aufnahmen ein, der Stand ist auf beiden Handys live.</p></div>
    <button class="btn ${L ? '' : 'primary'} block" onclick="duelNew()">Duell erstellen</button>
    <div class="onl-add"><input id="du_code" maxlength="7" placeholder="Duell-Code" autocapitalize="characters" autocomplete="off" spellcheck="false"><button class="btn" onclick="duelJoinCode()">Beitreten</button></div>
    ${hist ? `<div class="sec">Letzte Duelle</div><div class="list">${hist}</div>` : ''}`;
}

/* ---------------- Fernduell: erstellen, beitreten ---------------- */
let DUEL_OPT = { game: 'x01', start: 501, mode: 'legs', to: 3, din: false, variant: 'std', inv: null };
function duelNew(inv) {
  if (inv !== undefined) DUEL_OPT.inv = inv || null;
  const o = DUEL_OPT, fr = socFriends(), seg = (k, list) => `<div class="seg">${list.map(([v, t]) => `<button class="${o[k] === v ? 'on' : ''}" onclick="DUEL_OPT.${k}=${JSON.stringify(v).replace(/"/g, '&quot;')};duelNew()">${t}</button>`).join('')}</div>`;
  const maxTo = o.game === 'x01' && o.mode === 'sets' ? 7 : 11;
  if (o.to > maxTo) o.to = maxTo;
  modal(`<h2>Fernduell</h2>
    <label>Spiel</label>${seg('game', [['x01', 'X01'], ['cricket', 'Cricket']])}
    ${o.game === 'x01' ? `<label>Startpunkte</label>${seg('start', [[301, '301'], [501, '501'], [701, '701']])}
      <label>Modus</label>${seg('mode', [['legs', 'Legs'], ['sets', 'Sätze']])}` : `<label>Variante</label>${seg('variant', Object.entries(CR_VARIANTS))}`}
    <label>${o.game === 'x01' && o.mode === 'sets' ? 'Sätze (First to · je 3 Legs)' : 'Legs (First to)'}</label>
    <div class="du-to"><button class="btn" onclick="DUEL_OPT.to=Math.max(1,DUEL_OPT.to-1);duelNew()">−</button><b>${o.to}</b><button class="btn" onclick="DUEL_OPT.to=Math.min(${maxTo},DUEL_OPT.to+1);duelNew()">+</button></div>
    ${o.game === 'x01' ? `<div class="switch"><span>Double-In<small>Start nur mit einem Doppel</small></span><input type="checkbox" ${o.din ? 'checked' : ''} onchange="DUEL_OPT.din=this.checked"></div>` : ''}
    <label>Gegner</label><select id="du_inv" onchange="DUEL_OPT.inv=this.value||null"><option value="">Jeder mit dem Duell-Code</option>${fr.map(f => `<option value="${f.uid}" ${o.inv === f.uid ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
    <p class="hint">Wer anfängt, wird ausgelost; danach wechselt der Anwurf wie gewohnt.</p>
    <div class="row"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" id="du_go" onclick="duelCreate()">Erstellen</button></div>`);
}
async function duelCreate() {
  const btn = $('#du_go'); if (btn) btn.disabled = true;
  try {
    await socNeed();
    const D = socD(), ref = D.doc(socCol('duels')), m = mainProfile() || { name: 'Spieler' }, o = DUEL_OPT;
    const d = { v: 2, a: FB.user.uid, b: null, inv: o.inv || null, code: socCode(), st: 'wait', game: o.game,
      names: { a: m.name, b: null }, cty: { a: m.country || '', b: '' }, at: Date.now(), vis: [] };
    if (o.game === 'cricket') d.opts = { variant: o.variant, legs: o.to, maxRounds: 0 };
    else { d.start = o.start; d.fmt = o.mode === 'sets' ? { sets: o.to, legs: 3 } : { legs: o.to, sets: 0 }; if (o.din) d.fmt.din = true; }
    await D.setDoc(ref, d);
    closeModal(); duelOpen(ref.id);
  } catch (e) { toast(esc(socErr(e))); if (btn) btn.disabled = false; }
}
async function duelJoinCode() {
  const code = (($('#du_code') || {}).value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return toast('Der Duell-Code hat 6 Zeichen');
  try {
    await socNeed();
    const D = socD(), q = await D.getDocs(D.query(socCol('duels'), D.where('code', '==', code), D.where('st', '==', 'wait')));
    if (q.empty) return toast('Kein offenes Duell mit diesem Code');
    await duelJoin(q.docs[0].id);
  } catch (e) { toast(esc(socErr(e))); }
}
async function duelJoin(id) {
  if (anyGameRunning()) return toast('Beende oder breche zuerst dein laufendes Spiel ab');
  try {
    await socNeed();
    const D = socD(), ref = socRef('duels', id), m = mainProfile() || { name: 'Spieler' }, uid = FB.user.uid;
    await D.runTransaction(FB.db, async tx => {
      const s = await tx.get(ref);
      if (!s.exists()) throw new Error('Das Duell gibt es nicht mehr');
      const d = s.data();
      if (d.a === uid) throw new Error('Das ist dein eigenes Duell');
      if (d.st !== 'wait' || d.b) throw new Error('Das Duell hat schon begonnen');
      tx.update(ref, { b: uid, st: 'live', 'names.b': m.name, 'cty.b': m.country || '', starter: Math.random() < 0.5 ? 0 : 1, vis: [], at: Date.now() });
    });
    duelOpen(id);
  } catch (e) { toast(esc(socErr(e))); }
}

/* ---------------- Fernduell: Warteraum & Verbindung ---------------- */
// läuft dieses Duell schon als Match/Cricket auf diesem Gerät?
function rmLocal(id) {
  const A = (typeof AM !== 'undefined' && AM && AM.ctx.remote) ? AM : APP.activeMatch && APP.activeMatch.ctx && APP.activeMatch.ctx.remote ? APP.activeMatch : null;
  if (A && A.ctx.remote.id === id) return { kind: 'x01', o: A };
  const C = (typeof CG !== 'undefined' && CG && CG.remote) ? CG : APP.activeCricket && APP.activeCricket.remote ? APP.activeCricket : null;
  if (C && C.remote.id === id) return { kind: 'cr', o: C };
  return null;
}
function duelOpen(id) {
  const L = rmLocal(id);
  if (L) return L.kind === 'x01' ? resumeMatch('app') : resumeCricket();
  if (anyGameRunning()) return toast('Beende oder pausiere zuerst dein laufendes Spiel');
  rmDetach();
  SOC.did = id; SOC.lobby = null;
  show(`<div class="match duel"><div class="mhead"><button onclick="duelLeave()">${ic('back')}</button><div class="t"><b>Fernduell</b><span>verbinde …</span></div></div><div class="du-wait"><div class="du-spin"></div></div></div>`);
  rmListen(id);
}
function duelLeave() { rmDetach(); SOC.did = null; SOC.lobby = null; SOC.invAt = 0; renderOnline('duel'); }
function rmDetach() { if (SOC.unsub) { try { SOC.unsub(); } catch (e) { } } SOC.unsub = null; SOC.live = false; }
function rmListen(id) {
  rmDetach();
  SOC.live = true; SOC.did = id;
  fbLoad().then(() => {
    if (SOC.did !== id) return;
    SOC.unsub = socD().onSnapshot(socRef('duels', id), s => {
      if (!s.exists()) { if (!rmLocal(id)) { toast('Das Duell wurde abgesagt'); duelLeave(); } return; }
      const d = { id, ...s.data() };
      const L = rmLocal(id);
      if (L) return rmSync(d, L);
      if (d.st === 'live' && d.b && FB.user && (d.a === FB.user.uid || d.b === FB.user.uid)) return rmStart(d);
      SOC.lobby = d; duelLobby();
    }, e => toast(esc(socErr(e))));
  }).catch(e => toast(esc(socErr(e))));
}
function duelLobby() {
  const d = SOC.lobby, el = document.querySelector('.duel');
  if (!d || !el) return;
  el.innerHTML = `<div class="mhead"><button onclick="duelLeave()">${ic('back')}</button><div class="t"><b>Fernduell</b><span>${esc(duelFmtText(d))}</span></div></div>
    <div class="du-wait"><div class="du-spin"></div><b>Warte auf ${d.inv ? esc((socFriends().find(f => f.uid === d.inv) || {}).name || 'deinen Freund') : 'deinen Gegner'} …</b>
    <p>${d.inv ? 'Dein Freund sieht die Einladung oben auf der Spielen-Seite.' : 'Gib deinem Gegner diesen Code. Er tippt ihn unter Spielen → Online → Fernduell ein.'}</p>
    <div class="du-code">${d.code}</div>
    <button class="btn block" onclick="duelShare()">${ic('ul', 16)} Code teilen</button>
    <button class="btn ghost block" onclick="duelCancel()">Duell absagen</button></div>`;
}
async function duelCancel() {
  if (!confirm('Duell absagen?')) return;
  const id = SOC.did; rmDetach();
  try { await socD().deleteDoc(socRef('duels', id)); } catch (e) { toast(esc(socErr(e))); }
  duelLeave();
}
async function duelShare() {
  const d = SOC.lobby; if (!d) return;
  const text = `Fernduell (${duelFmtText(d)}): Code ${d.code} – in der Darts-App unter Spielen → Online → Fernduell eingeben.`;
  try { if (navigator.share) return await navigator.share({ text }); } catch (e) { return; }
  try { await navigator.clipboard.writeText(d.code); toast('Code kopiert'); } catch (e) { toast('Code: ' + d.code); }
}

/* ---------------- Fernduell: Spiel starten ---------------- */
function rmPlayers(d, me) {
  const m = mainProfile();
  const mine = m ? { pid: m.pid, name: m.name, nick: m.nick, country: m.country, photoKey: m.photoKey } : { name: socMyName() };
  const opp = { name: duelName(d, 1 - me), country: (d.cty || {})[me === 0 ? 'b' : 'a'] || '', remote: true };
  return me === 0 ? [mine, opp] : [opp, mine];
}
function rmStart(d) {
  if (anyGameRunning()) { toast('Beende zuerst dein laufendes Spiel'); return duelLeave(); }
  const me = d.a === FB.user.uid ? 0 : 1, players = rmPlayers(d, me);
  const remote = { id: d.id, me, oppUid: me === 0 ? d.b : d.a, fmt: duelFmtText(d), lg: d.lg || null };
  speak('Game on!');
  if (d.game === 'cricket') {
    CG = crNewGame(players, d.opts, d.starter);
    CG.remote = remote; CG.rv = 0; CG.rq = [];
    crStartVisit();
    crEnter();
  } else {
    const M = newMatch(players, d.fmt, d.starter, d.start || 501);
    AM = { M, ctx: { kind: 'local', remote, title: d.lg ? 'Ligaspiel' : 'Fernduell', sub: `${d.start} · ${fmtText(d.fmt)}`, start: d.start }, undo: [], dIn: [], rv: 0, rq: [] };
    persist();
    enterMatch();
  }
  rmSync(d, rmLocal(d.id));   // falls schon Aufnahmen vorliegen
}
// wird von enterMatch / crEnter aufgerufen (auch nach dem Fortsetzen)
function rmAttach(id) { if (!SOC.unsub || SOC.did !== id) rmListen(id); rmFlush(); }
function rmGame(L) { return L.kind === 'x01' ? AM : CG; }

/* ---------------- Fernduell: Aufnahmen austauschen ---------------- */
// Stand nachziehen: neue Aufnahmen des Gegners anwenden, zurückgenommene zurückdrehen
function rmSync(d, L) {
  const G = rmGame(L);
  if (!G || G !== L.o) return;                       // Spiel gerade nicht auf dem Bildschirm (pausiert)
  const vis = d.vis || [], me = G === AM ? AM.ctx.remote.me : CG.remote.me;
  // Gegner hat seine letzte Aufnahme zurückgenommen
  let back = false;
  while (rmGame(L).rv > vis.length + (rmGame(L).rq || []).length && rmGame(L).rv > 0) {
    if (L.kind === 'x01') { if (!AM.undo.length) break; AM.M = JSON.parse(AM.undo.pop()); AM.rv--; }
    else { if (!CG.undo.length) break; const keep = { undo: CG.undo, remote: CG.remote, rq: CG.rq, rv: CG.rv - 1, rmApplying: false }; CG = Object.assign(JSON.parse(CG.undo.pop()), keep); crStartVisit(); }
    back = true;
  }
  if (back) { toast('Dein Gegner korrigiert seine Aufnahme'); if (L.kind === 'x01') { persist(); renderMatch(); } else { crPersist(); renderCricket(); } }
  L = rmLocal(d.id); if (!L) return;
  const H = rmGame(L);
  for (let k = H.rv; k < vis.length; k++) {
    const x = vis[k];
    if (x.p === me) { H.rv = k + 1; continue; }      // eigene Aufnahme (schon angewendet)
    const v = JSON.parse(x.j);
    if (L.kind === 'x01') {
      const M = AM.M;
      if (M.done || M.turn !== x.p) { toast('Fernduell: Stand weicht ab – bitte neu öffnen'); break; }
      AM.rmApplying = true;
      try {
        AM.undo.push(JSON.stringify(M));
        const pre = typeof tvPre === 'function' ? tvPre(M, x.p) : null;
        const ev = applyVisit(M, x.p, v);
        AM.rv = k + 1;
        sfx('dart'); callScore(ev, x.p);
        afterVisit(ev, x.p, pre);
        // Gegner spielt mit Kamera: seine Darts an der echten Stelle zeigen
        if (v.bp && v.darts && typeof boardFlash === 'function') boardFlash(v.darts, firstName(thrower(AM.M, x.p).name), 'rm', null, v.bp, 2600);
      } finally { if (AM) AM.rmApplying = false; }
    } else {
      if (CG.done || CG.turn !== x.p) { toast('Fernduell: Stand weicht ab – bitte neu öffnen'); break; }
      CG.rmApplying = true; CG.rv = k + 1;
      CG.cur = v; crRebuild(); crCommit();
      if (CG) CG.rmApplying = false;
    }
  }
  // Gegner hat aufgegeben
  if (d.st === 'done' && d.quit != null && d.quit !== me) {
    if (L.kind === 'x01' && AM && !AM.M.done) { AM.M.done = true; AM.M.winner = me; AM.rmQuit = 'gegner'; persist(); toast('Dein Gegner hat aufgegeben'); matchEnd(); }
    if (L.kind === 'cr' && CG && !CG.done) { CG.done = true; CG.winner = me; CG.rmQuit = 'gegner'; crPersist(); toast('Dein Gegner hat aufgegeben'); renderCricket(); crEnd(); }
  }
}
// eigene Aufnahme verschicken (aus commit / crCommit)
function rmSend(G, p, v) {
  G.rq = G.rq || [];
  G.rq.push({ k: G.rv, p, j: JSON.stringify(v) });
  G.rv++;
  rmFlush();
}
let RM_FLUSHING = false, RM_RETRY = null;
async function rmFlush() {
  const G = (typeof AM !== 'undefined' && AM && AM.ctx.remote) ? AM : (typeof CG !== 'undefined' && CG && CG.remote) ? CG : null;
  if (!G || !G.rq || !G.rq.length || RM_FLUSHING) return;
  const R = G === AM ? AM.ctx.remote : CG.remote;
  RM_FLUSHING = true; clearTimeout(RM_RETRY);
  try {
    await socNeed();
    const ref = socRef('duels', R.id);
    await socD().runTransaction(FB.db, async tx => {
      const s = await tx.get(ref); if (!s.exists()) throw new Error('Das Duell gibt es nicht mehr');
      const vis = [...(s.data().vis || [])];
      for (const q of G.rq) {
        if (vis.length === q.k) vis.push({ p: q.p, j: q.j });
        else if (!(vis[q.k] && vis[q.k].p === q.p)) throw new Error('Fernduell: Stand weicht ab');
      }
      tx.update(ref, { vis, at: Date.now() });
    });
    G.rq = [];
    if (G === AM) persist(); else crPersist();
  } catch (e) {
    console.warn('Aufnahme nicht gesendet', e);
    RM_RETRY = setTimeout(rmFlush, 4000);             // offline o. Ä.: gleich noch mal
  } finally { RM_FLUSHING = false; }
}
// letzte eigene Aufnahme zurücknehmen – nur solange der Gegner noch nicht geworfen hat
async function rmUndo(kind) {
  const G = kind === 'x01' ? AM : CG, R = kind === 'x01' ? AM.ctx.remote : CG.remote;
  if (G.rq && G.rq.length) {                          // noch nicht angekommen → einfach lokal
    G.rq.pop(); G.rv--;
    return kind === 'x01' ? rmLocalUndo() : rmLocalCrUndo();
  }
  try {
    await socNeed();
    const ref = socRef('duels', R.id);
    await socD().runTransaction(FB.db, async tx => {
      const s = await tx.get(ref); const vis = [...(s.data().vis || [])];
      const last = vis[vis.length - 1];
      if (!last || last.p !== R.me || vis.length !== G.rv) throw new Error('Dein Gegner hat schon geworfen');
      vis.pop();
      tx.update(ref, { vis, at: Date.now() });
    });
    G.rv--;
    kind === 'x01' ? rmLocalUndo() : rmLocalCrUndo();
  } catch (e) { toast(esc(socErr(e))); }
}
function rmLocalUndo() { AM.rmUndoOk = true; try { undo(); } finally { if (AM) AM.rmUndoOk = false; } }
function rmLocalCrUndo() { CG.rmUndoOk = true; try { crBack(); } finally { if (CG) CG.rmUndoOk = false; } }
// darf die letzte Aufnahme zurückgenommen werden? (nur eigene)
function rmCanUndo(kind) {
  if (kind === 'x01') { const last = AM.M.log[AM.M.log.length - 1]; return !!(last && last.i === AM.ctx.remote.me && AM.undo.length); }
  const last = CG.log[CG.log.length - 1]; return !!(last && last.i === CG.remote.me && CG.undo.length);
}
async function rmQuit(kind) {
  if (!confirm('Fernduell aufgeben? Dein Gegner gewinnt.')) return;
  const G = kind === 'x01' ? AM : CG, R = kind === 'x01' ? AM.ctx.remote : CG.remote;
  try { await socNeed(); await socD().updateDoc(socRef('duels', R.id), { st: 'done', win: 1 - R.me, quit: R.me, at: Date.now() }); }
  catch (e) { return toast(esc(socErr(e))); }
  G.rmQuit = 'ich';
  if (kind === 'x01') { AM.M.done = true; AM.M.winner = 1 - R.me; persist(); matchEnd(); }
  else { CG.done = true; CG.winner = 1 - R.me; crPersist(); renderCricket(); crEnd(); }
}
// Matchende (beide Geräte): Duell als beendet markieren
function rmDone(kind) {
  const G = kind === 'x01' ? AM : CG; if (!G) return;
  const R = kind === 'x01' ? AM.ctx.remote : CG.remote;
  const win = kind === 'x01' ? AM.M.winner : CG.winner;
  const sc = kind === 'x01' ? (AM.M.fmt.sets ? AM.M.sets : AM.M.legs) : CG.legs;
  socNeed().then(() => socD().runTransaction(FB.db, async tx => {
    const ref = socRef('duels', R.id), s = await tx.get(ref);
    if (s.exists() && s.data().st !== 'done') tx.update(ref, { st: 'done', win, res: sc, at: Date.now() });
  })).catch(() => { });
  if (R.lg && typeof lgAfterDuel === 'function') lgAfterDuel(kind, G, R, win, sc);
}
// nach „Weiter“ im Ergebnis: in die eigene Duell-Liste übernehmen
function rmFinish(kind, G) {
  rmDetach();
  const R = kind === 'x01' ? G.ctx.remote : G.remote, me = R.me, opp = 1 - me;
  const players = kind === 'x01' ? G.M.p : G.players;
  const win = kind === 'x01' ? G.M.winner : G.winner;
  const arr = kind === 'x01' ? (G.M.fmt.sets ? G.M.sets : G.M.legs) : G.legs;
  let a = 0;
  if (kind === 'x01') a = +statAvg(G.M.stats[me]).toFixed(1);
  const mpr = kind === 'cr' && G.stats[me].visits ? (G.stats[me].marks / G.stats[me].visits).toFixed(2) : null;
  duelAddResult({ id: R.id, at: Date.now(), opp: players[opp].name, oppUid: R.oppUid, w: win === me, sc: `${arr[me]}–${arr[opp]}`, fmt: R.fmt + (mpr ? ` · MPR ${mpr}` : ''), a, quit: G.rmQuit || null });
  SOC.last = { uid: R.oppUid, name: players[opp].name, opt: kind === 'x01' ? { game: 'x01', start: G.M.start, mode: G.M.fmt.sets ? 'sets' : 'legs', to: G.M.fmt.sets || G.M.fmt.legs, din: !!G.M.fmt.din } : { game: 'cricket', variant: G.opts.variant, to: G.opts.legs } };
}
// nach dem Ergebnis zurück: Ligaspiel → Liga, sonst Fernduell-Übersicht
function rmBack(R) { return R && R.lg && typeof renderLeague === 'function' ? renderLeague(R.lg.id) : renderOnline('duel'); }
function duelAddResult(x) {
  APP.duels = APP.duels || [];
  if (APP.duels.some(y => y.id === x.id)) return;
  APP.duels.unshift(x);
  if (APP.duels.length > 60) APP.duels.length = 60;
  saveApp(); socPublish(true);
}
// fertiges Duell nur aus der Datenbank (z. B. Gegner hat aufgegeben, während die App zu war)
function duelRecordDoc(d) {
  if (!FB.user || d.win == null || !d.b) return;
  const me = d.a === FB.user.uid ? 0 : 1, opp = 1 - me, res = d.res || [0, 0];
  duelAddResult({ id: d.id, at: d.at || Date.now(), opp: duelName(d, opp), oppUid: me === 0 ? d.b : d.a, w: d.win === me, sc: `${res[me] || 0}–${res[opp] || 0}`, fmt: duelFmtText(d), a: 0, quit: d.quit != null ? (d.quit === me ? 'ich' : 'gegner') : null });
}
function duelRematch() {
  const L = SOC.last; if (!L) return;
  DUEL_OPT = Object.assign({ game: 'x01', start: 501, mode: 'legs', to: 3, din: false, variant: 'std' }, L.opt, { inv: L.uid });
  if (!socIsFriend(L.uid)) DUEL_OPT.inv = null;
  SOC.last = null;
  duelNew();
}
