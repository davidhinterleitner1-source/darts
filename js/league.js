/* ============================================================
   DARTS APP – Freundesliga online
   Eine Saison mit Tabelle für bis zu 8 Freunde. Jede Partie ist ein
   Fernduell (social.js), gespielt wann es passt – das Ergebnis trägt
   sich danach selbst in die Tabelle ein.
   Firestore leagues/{id}:
     owner, name, code, st ('open' Anmeldung · 'run' Saison läuft · 'done' Saison vorbei),
     members [uid], names {uid: Name}, cty {uid: Land}, season, twice (Hin- und Rückrunde),
     game 'x01' | 'cricket', start + fmt {legs, sets} bzw. opts {variant, legs},
     fx [{ a, b, r (Spieltag), d (Duell-Id), w (Sieger), s {uid: Legs}, av {uid: Average/MPR}, at }],
     hist [{ s (Saison), uid, name, pts }]
   Ein Ligaspiel ist ein normales Fernduell mit lg: { id, i (Spiel-Nr.), s (Saison), n (Liganame) }.
   ============================================================ */

const LG = { list: [], at: 0, cur: null, busy: false, shown: '' };
const LG_MAX = 8;
let LG_OPT = { game: 'x01', start: 501, to: 3, variant: 'std', twice: false };

function lgMe() { return FB.user ? FB.user.uid : ''; }
function lgName(L, uid) { return (L.names && L.names[uid]) || 'Spieler'; }
function lgFmtText(L) {
  if (L.game === 'cricket') return `Cricket ${CR_VARIANTS[(L.opts || {}).variant] || ''} · First to ${(L.opts || {}).legs || 1}`;
  return `${L.start || 501} · First to ${(L.fmt || {}).legs || 1}`;
}
// nur Spiele zwischen aktuellen Mitgliedern zählen (falls jemand sein Konto gelöscht hat)
function lgFx(L) { const m = new Set(L.members || []); return (L.fx || []).map((f, i) => Object.assign({ i }, f)).filter(f => m.has(f.a) && m.has(f.b)); }

/* ---------------- Spielplan & Tabelle ---------------- */
// jeder gegen jeden nach der Kreismethode, auf Wunsch mit Rückrunde
function lgSchedule(members, twice) {
  const ids = members.slice();
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  if (ids.length % 2) ids.push(null);
  const m = ids.length, days = m - 1, fx = [];
  for (let d = 0; d < days; d++) {
    for (let k = 0; k < m / 2; k++) {
      const a = ids[k], b = ids[m - 1 - k];
      if (a && b) fx.push(d % 2 ? { a: b, b: a, r: d } : { a, b, r: d });
    }
    ids.splice(1, 0, ids.pop());
  }
  if (twice) { const n = fx.length; for (let i = 0; i < n; i++) fx.push({ a: fx[i].b, b: fx[i].a, r: fx[i].r + days }); }
  return fx.map(f => Object.assign(f, { d: null, w: null, s: null, av: null, at: 0 }));
}
function lgTable(L) {
  const T = {};
  for (const u of L.members || []) T[u] = { uid: u, pl: 0, w: 0, l: 0, lf: 0, la: 0, pts: 0, as: [] };
  const fx = lgFx(L);
  for (const f of fx) {
    if (!f.w) continue;
    const A = T[f.a], B = T[f.b], s = f.s || {};
    A.pl++; B.pl++;
    A.lf += s[f.a] || 0; A.la += s[f.b] || 0; B.lf += s[f.b] || 0; B.la += s[f.a] || 0;
    const W = f.w === f.a ? A : B, Lo = W === A ? B : A;
    W.w++; W.pts += 2; Lo.l++;
    if (f.av) { if (f.av[f.a]) A.as.push(f.av[f.a]); if (f.av[f.b]) B.as.push(f.av[f.b]); }
  }
  const h2h = (a, b) => { const f = fx.find(x => x.w && ((x.a === a.uid && x.b === b.uid) || (x.a === b.uid && x.b === a.uid))); return f ? (f.w === a.uid ? -1 : 1) : 0; };
  return Object.values(T).map(t => Object.assign(t, { diff: t.lf - t.la, avg: t.as.length ? t.as.reduce((x, y) => x + y, 0) / t.as.length : 0 }))
    .sort((a, b) => b.pts - a.pts || b.diff - a.diff || b.lf - a.lf || h2h(a, b) || b.avg - a.avg);
}
function lgCloseUpd(L) {
  const c = lgTable(L)[0];
  return { st: 'done', hist: [...(L.hist || []), { s: L.season || 1, uid: c ? c.uid : null, name: c ? lgName(L, c.uid) : '', pts: c ? c.pts : 0 }] };
}
function lgDay(L) {   // aktueller Spieltag = frühester mit offenen Spielen
  const open = lgFx(L).filter(f => !f.w);
  return open.length ? Math.min(...open.map(f => f.r)) : null;
}
function lgCountText(L) {
  const n = L.members.length * (L.members.length - 1) / (L.twice ? 1 : 2);
  return `Jeder spielt ${L.twice ? 'zweimal' : 'einmal'} gegen jeden${n > 1 ? ` – ${n} Spiele` : ''}.`;
}
function lgDays(L) { const fx = lgFx(L); return fx.length ? Math.max(...fx.map(f => f.r)) + 1 : 0; }

/* ---------------- Laden ---------------- */
async function lgRefresh(force) {
  if (!socReady()) return false;
  if (!force && Date.now() - LG.at < 30000) return false;
  LG.at = Date.now();
  const D = socD(), q = await D.getDocs(D.query(socCol('leagues'), D.where('members', 'array-contains', lgMe())));
  LG.list = q.docs.map(s => ({ id: s.id, ...s.data() })).sort((a, b) => (b.at || 0) - (a.at || 0));
  if (LG.cur && !LG.cur.loading) { const c = LG.list.find(x => x.id === LG.cur.id); if (c) LG.cur = c; }
  if (await lgCatchUp()) return lgRefresh(true);
  return true;
}
async function lgLoad(id) {
  await socNeed();
  const s = await socD().getDoc(socRef('leagues', id));
  if (!s.exists()) throw new Error('Diese Liga gibt es nicht mehr');
  const L = { id, ...s.data() };
  const i = LG.list.findIndex(x => x.id === id);
  if (i >= 0) LG.list[i] = L; else if ((L.members || []).includes(lgMe())) LG.list.unshift(L);
  return L;
}
// fertige Ligaspiele nachtragen, die noch nicht in der Tabelle stehen (z. B. App war beim Matchende zu)
async function lgCatchUp() {
  const me = lgMe(), D = socD(); let n = 0;
  for (const L of LG.list) {
    if (L.st !== 'run') continue;
    for (const f of lgFx(L)) {
      if (f.w || !f.d || (f.a !== me && f.b !== me)) continue;
      const s = await D.getDoc(socRef('duels', f.d)).catch(() => null);
      if (!s || !s.exists()) continue;
      const d = { id: f.d, ...s.data() };
      if (d.st === 'done' && d.win != null && d.b && d.lg) { await lgReportDuel(d).catch(() => { }); n++; }
    }
  }
  return n;
}

/* ---------------- Ergebnisse eintragen ---------------- */
function lgResFromDuel(d) {
  const res = d.res || [0, 0];
  return { w: d.win === 0 ? d.a : d.b, s: { [d.a]: res[0] || 0, [d.b]: res[1] || 0 } };
}
function lgReportDuel(d) { return d.lg ? lgReport(d.lg, d.id, lgResFromDuel(d), null) : Promise.resolve(false); }
// trägt ein Ergebnis ein (nur einmal) und ergänzt den eigenen Average; schließt die Saison, wenn alles gespielt ist
async function lgReport(lg, duelId, res, av) {
  await socNeed();
  const D = socD(), ref = socRef('leagues', lg.id);
  let fin = false;
  await D.runTransaction(FB.db, async tx => {
    const s = await tx.get(ref); if (!s.exists()) return;
    const L = s.data(), fx = (L.fx || []).map(f => ({ ...f })), f = fx[lg.i];
    if (L.st !== 'run' || !f || (L.season || 1) !== (lg.s || 1)) return;
    if ([f.a, f.b].sort().join() !== Object.keys(res.s).sort().join()) return;   // passt nicht zu diesem Spiel
    let ch = false;
    if (!f.w) { f.w = res.w; f.s = res.s; f.d = duelId || f.d; f.at = Date.now(); ch = true; }
    if (av) for (const [u, v] of Object.entries(av)) if (v && !(f.av && f.av[u])) { f.av = { ...(f.av || {}), [u]: v }; ch = true; }
    if (!ch) return;
    const upd = { fx, at: Date.now() };
    const N = { ...L, fx };
    if (lgFx(N).every(x => x.w)) { Object.assign(upd, lgCloseUpd(N)); fin = true; }
    tx.update(ref, upd);
  });
  APP.lgRep = APP.lgRep || [];
  if (duelId && !APP.lgRep.includes(duelId)) { APP.lgRep.unshift(duelId); APP.lgRep.length = Math.min(APP.lgRep.length, 100); saveApp(); }
  LG.at = 0;
  return fin;
}
// am Matchende eines Ligaspiels (aus rmDone, auf beiden Geräten)
function lgAfterDuel(kind, G, R, win, sc) {
  const me = lgMe(), my = R.me, opp = R.oppUid;
  if (!me || !opp) return;
  let a = 0;
  try {
    if (kind === 'x01') a = +statAvg(G.M.stats[my]).toFixed(1);
    else if (G.stats[my].visits) a = +(G.stats[my].marks / G.stats[my].visits).toFixed(2);
  } catch (e) { }
  const res = { w: win === my ? me : opp, s: { [me]: sc[my] || 0, [opp]: sc[1 - my] || 0 } };
  lgReport(R.lg, R.id, res, a ? { [me]: a } : null)
    .then(fin => { if (fin) toast('Alle Spiele sind gespielt – die Saison ist entschieden!'); })
    .catch(e => console.warn('Liga-Ergebnis nicht eingetragen', e));
}

/* ---------------- Gründen, Beitreten, Verwalten ---------------- */
function lgNew() {
  const o = LG_OPT, seg = (k, list) => `<div class="seg">${list.map(([v, t]) => `<button class="${o[k] === v ? 'on' : ''}" onclick="lgKeep();LG_OPT.${k}=${JSON.stringify(v).replace(/"/g, '&quot;')};lgNew()">${t}</button>`).join('')}</div>`;
  modal(`<h2>Liga gründen</h2>
    <label>Name der Liga</label><input id="lg_name" maxlength="40" placeholder="z. B. Stammtisch-Liga" value="${esc(o.name || '')}">
    <label>Spiel</label>${seg('game', [['x01', 'X01'], ['cricket', 'Cricket']])}
    ${o.game === 'x01' ? `<label>Startpunkte</label>${seg('start', [[301, '301'], [501, '501'], [701, '701']])}` : `<label>Variante</label>${seg('variant', Object.entries(CR_VARIANTS))}`}
    <label>Legs pro Spiel (First to)</label>
    <div class="du-to"><button class="btn" onclick="lgKeep();LG_OPT.to=Math.max(1,LG_OPT.to-1);lgNew()">−</button><b>${o.to}</b><button class="btn" onclick="lgKeep();LG_OPT.to=Math.min(11,LG_OPT.to+1);lgNew()">+</button></div>
    <div class="switch"><span>Hin- und Rückrunde<small>Jeder spielt zweimal gegen jeden</small></span><input type="checkbox" ${o.twice ? 'checked' : ''} onchange="LG_OPT.twice=this.checked"></div>
    <p class="hint">Bis zu ${LG_MAX} Spieler. Danach teilst du den Liga-Code – wer ihn eingibt, ist dabei. Ein Sieg bringt 2 Punkte.</p>
    <div class="row"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" id="lg_go" onclick="lgCreate()">Gründen</button></div>`);
}
function lgKeep() { const el = $('#lg_name'); if (el) LG_OPT.name = el.value; }
async function lgCreate() {
  lgKeep();
  const name = (LG_OPT.name || '').trim().slice(0, 40);
  if (name.length < 2) return toast('Gib der Liga einen Namen');
  const btn = $('#lg_go'); if (btn) btn.disabled = true;
  try {
    await socNeed();
    const D = socD(), ref = D.doc(socCol('leagues')), me = lgMe(), m = mainProfile() || { name: socMyName() }, o = LG_OPT;
    const L = { v: 1, owner: me, name, code: socCode(), st: 'open', members: [me], names: { [me]: m.name }, cty: { [me]: m.country || '' },
      season: 1, twice: !!o.twice, game: o.game, fx: [], hist: [], at: Date.now() };
    if (o.game === 'cricket') L.opts = { variant: o.variant, legs: o.to };
    else { L.start = o.start; L.fmt = { legs: o.to, sets: 0 }; }
    await D.setDoc(ref, L);
    LG_OPT.name = '';
    LG.list.unshift({ id: ref.id, ...L });
    closeModal(); renderLeague(ref.id);
  } catch (e) { toast(esc(socErr(e))); if (btn) btn.disabled = false; }
}
async function lgJoinCode() {
  const code = (($('#lg_code') || {}).value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return toast('Der Liga-Code hat 6 Zeichen');
  try {
    await socNeed();
    const D = socD(), q = await D.getDocs(D.query(socCol('leagues'), D.where('code', '==', code), D.where('st', '==', 'open')));
    if (q.empty) return toast('Keine offene Liga mit diesem Code');
    const ref = q.docs[0].ref, id = q.docs[0].id, me = lgMe(), m = mainProfile() || { name: socMyName() };
    await D.runTransaction(FB.db, async tx => {
      const s = await tx.get(ref); if (!s.exists()) throw new Error('Diese Liga gibt es nicht mehr');
      const L = s.data();
      if ((L.members || []).includes(me)) return;
      if (L.st !== 'open') throw new Error('Die Saison hat schon begonnen');
      if (L.members.length >= LG_MAX) throw new Error(`Die Liga ist voll (${LG_MAX} Spieler)`);
      tx.update(ref, { members: [...L.members, me], [`names.${me}`]: m.name, [`cty.${me}`]: m.country || '', at: Date.now() });
    });
    if ($('#lg_code')) $('#lg_code').value = '';
    LG.at = 0;
    const L = await lgLoad(id);
    toast(`Du bist in der Liga „${esc(L.name)}“`);
    renderLeague(id);
  } catch (e) { toast(esc(socErr(e))); }
}
// Änderung an der Liga in einer Transaktion: fn(L) gibt die Felder zurück (oder wirft)
async function lgChange(fn) {
  const L0 = LG.cur; if (!L0) return;
  try {
    await socNeed();
    const D = socD(), ref = socRef('leagues', L0.id);
    await D.runTransaction(FB.db, async tx => {
      const s = await tx.get(ref); if (!s.exists()) throw new Error('Diese Liga gibt es nicht mehr');
      const upd = fn(s.data()); if (upd) tx.update(ref, Object.assign(upd, { at: Date.now() }));
    });
    LG.cur = await lgLoad(L0.id); LG.at = 0;
    renderLeague(L0.id, true);
  } catch (e) { toast(esc(socErr(e))); }
}
function lgOwnerOnly(L) { if (L.owner !== lgMe()) throw new Error('Das kann nur der Gründer der Liga'); }
function lgStart() {
  return lgChange(L => {
    lgOwnerOnly(L);
    if (L.st !== 'open') throw new Error('Die Saison läuft schon');
    if (L.members.length < 2) throw new Error('Es braucht mindestens 2 Spieler');
    return { st: 'run', fx: lgSchedule(L.members, L.twice) };
  });
}
function lgEnd() {
  if (!confirm('Saison jetzt beenden?\n\nOffene Spiele werden nicht mehr gewertet – es gilt die aktuelle Tabelle.')) return;
  return lgChange(L => { lgOwnerOnly(L); if (L.st !== 'run') throw new Error('Die Saison läuft nicht'); return lgCloseUpd(L); });
}
function lgNextSeason() {
  return lgChange(L => { lgOwnerOnly(L); if (L.st !== 'done') throw new Error('Die Saison läuft noch'); return { st: 'open', season: (L.season || 1) + 1, fx: [] }; });
}
function lgKick(uid) {
  const L = LG.cur; if (!L || !confirm(`${lgName(L, uid)} aus der Liga nehmen?`)) return;
  return lgChange(x => { lgOwnerOnly(x); if (x.st === 'run') throw new Error('Während der Saison geht das nicht'); return { members: x.members.filter(u => u !== uid) }; });
}
async function lgLeave() {
  const L = LG.cur; if (!L || !confirm(`Liga „${L.name}“ verlassen?`)) return;
  const me = lgMe();
  try {
    await socNeed();
    const D = socD(), ref = socRef('leagues', L.id);
    await D.runTransaction(FB.db, async tx => {
      const s = await tx.get(ref); if (!s.exists()) return;
      const x = s.data();
      if (x.st === 'run') throw new Error('Während der Saison kannst du nicht austreten');
      tx.update(ref, { members: x.members.filter(u => u !== me), at: Date.now() });
    });
    LG.list = LG.list.filter(x => x.id !== L.id); LG.cur = null; LG.at = 0;
    renderOnline('league');
  } catch (e) { toast(esc(socErr(e))); }
}
async function lgDelete() {
  const L = LG.cur; if (!L || !confirm(`Liga „${L.name}“ löschen?\n\nTabelle und alle Saisons sind dann für alle weg.`)) return;
  try {
    await socNeed(); await socD().deleteDoc(socRef('leagues', L.id));
    LG.list = LG.list.filter(x => x.id !== L.id); LG.cur = null; LG.at = 0;
    renderOnline('league');
  } catch (e) { toast(esc(socErr(e))); }
}
async function lgShare() {
  const L = LG.cur; if (!L) return;
  let text = `Spiel mit in meiner Darts-Liga „${L.name}“ (${lgFmtText(L)})! Liga-Code: ${L.code} – in der Darts-App unter Spielen → Online → Liga eingeben.`;
  if (typeof tr === 'function') text = tr(text);
  try { if (navigator.share) return await navigator.share({ text }); } catch (e) { return; }
  try { await navigator.clipboard.writeText(L.code); toast('Code kopiert'); } catch (e) { toast('Code: ' + L.code); }
}

/* ---------------- Ligaspiel starten ---------------- */
async function lgPlay(i) {
  const L = LG.cur; if (!L) return;
  if (anyGameRunning()) return toast('Beende oder pausiere zuerst dein laufendes Spiel');
  const me = lgMe(), f = (L.fx || [])[i];
  if (!f || f.w || (f.a !== me && f.b !== me)) return;
  try {
    await socNeed();
    const D = socD();
    if (f.d) {   // gibt es schon ein Duell zu diesem Spiel?
      const s = await D.getDoc(socRef('duels', f.d)).catch(() => null);
      if (s && s.exists()) {
        const d = { id: f.d, ...s.data() };
        if (d.st === 'done' && d.win != null && d.b) { await lgReportDuel(d); LG.cur = await lgLoad(L.id); return renderLeague(L.id, true); }
        if ((d.st === 'live' && (d.a === me || d.b === me)) || (d.st === 'wait' && d.a === me)) return duelOpen(d.id);
        if (d.st === 'wait' && d.inv === me) return duelJoin(d.id);
      }
    }
    const opp = f.a === me ? f.b : f.a, ref = D.doc(socCol('duels')), m = mainProfile() || { name: socMyName() }, lref = socRef('leagues', L.id);
    await D.runTransaction(FB.db, async tx => {
      const s = await tx.get(lref); if (!s.exists()) throw new Error('Diese Liga gibt es nicht mehr');
      const x = s.data(), fx = (x.fx || []).map(y => ({ ...y }));
      if (x.st !== 'run' || !fx[i] || fx[i].w) throw new Error('Dieses Spiel ist schon erledigt');
      if (fx[i].d && fx[i].d !== f.d) throw new Error('Dein Gegner hat das Spiel gerade eröffnet – tippe noch einmal');
      fx[i].d = ref.id;
      tx.update(lref, { fx, at: Date.now() });
    });
    const d = { v: 2, a: me, b: null, inv: opp, code: socCode(), st: 'wait', game: L.game, names: { a: m.name, b: null }, cty: { a: m.country || '', b: '' },
      at: Date.now(), vis: [], lg: { id: L.id, i, s: L.season || 1, n: L.name } };
    if (L.game === 'cricket') d.opts = { variant: (L.opts || {}).variant || 'std', legs: (L.opts || {}).legs || 1, maxRounds: 0 };
    else { d.start = L.start || 501; d.fmt = { legs: (L.fmt || {}).legs || 1, sets: 0 }; }
    await D.setDoc(ref, d);
    duelOpen(ref.id);
  } catch (e) {
    toast(esc(socErr(e)));
    lgLoad(L.id).then(x => { LG.cur = x; if (document.querySelector('.lg-page')) renderLeague(L.id, true); }).catch(() => { });
  }
}

/* ---------------- Online-Seite: Reiter „Liga“ ---------------- */
function lgRowText(L) {
  const me = lgMe();
  if (L.st === 'open') return `Anmeldung offen · ${L.members.length} Spieler`;
  if (L.st === 'done') { const h = (L.hist || [])[L.hist.length - 1]; return `Saison ${L.season || 1} vorbei · Meister: ${h ? h.name : '–'}`; }
  const T = lgTable(L), p = T.findIndex(t => t.uid === me) + 1, open = lgFx(L).filter(f => !f.w && (f.a === me || f.b === me)).length;
  return `Saison ${L.season || 1} · Platz ${p} von ${T.length}${open ? ` · ${open} offen` : ''}`;
}
function lgListHTML() {
  const rows = LG.list.map(L => `<div class="li onl-row" onclick="renderLeague('${L.id}')"><span class="onl-dic ${L.st === 'run' ? 'live' : ''}">${ic('trophy', 18)}</span>
    <div class="nmc"><b>${esc(L.name)}</b><small>${esc(lgRowText(L))}</small></div>${ic('chev', 16)}</div>`).join('');
  return `${rows ? `<div class="sec">Deine Ligen</div><div class="list">${rows}</div>` : ''}
    <div class="sec">Neue Liga</div>
    <div class="sg-tip flat">${ic('info', 20)}<p>Eine Saison mit Tabelle für bis zu ${LG_MAX} Freunde. Jeder spielt gegen jeden – als Fernduell, wann es euch passt. Ein Sieg bringt 2 Punkte, das Ergebnis trägt sich von selbst ein.</p></div>
    <button class="btn ${rows ? '' : 'primary'} block" onclick="lgNew()">Liga gründen</button>
    <div class="onl-add"><input id="lg_code" maxlength="7" placeholder="Liga-Code" autocapitalize="characters" autocomplete="off" spellcheck="false"><button class="btn" onclick="lgJoinCode()">Beitreten</button></div>`;
}

/* ---------------- Liga-Seite ---------------- */
function lgTableHTML(L) {
  const T = lgTable(L), me = lgMe(), cr = L.game === 'cricket';
  return `<table class="cup-table lg-table"><tr><th></th><th class="l">Spieler</th><th>Sp</th><th>${LANG === 'en' ? 'W' : 'S'}</th><th>Legs</th><th>+/−</th><th>${cr ? 'MPR' : 'Ø'}</th><th>Pkt</th></tr>
    ${T.map((t, k) => `<tr class="${L.st === 'done' && k === 0 ? 'champ' : ''} ${t.uid === me ? 'me' : ''}"><td>${k + 1}</td><td class="l">${esc(lgName(L, t.uid))}</td><td>${t.pl}</td><td>${t.w}</td><td>${t.lf}:${t.la}</td><td>${t.diff > 0 ? '+' : ''}${t.diff}</td><td>${t.avg ? (cr ? t.avg.toFixed(2) : f1(t.avg)) : '–'}</td><td><b>${t.pts}</b></td></tr>`).join('')}</table>`;
}
function lgFxState(f) {
  const me = lgMe();
  if (!f.d) return { t: 'noch nicht eröffnet', b: 'Spielen', live: false };
  const inv = (SOC.inv || []).find(d => d.id === f.d), mine = (SOC.mine || []).find(d => d.id === f.d);
  if (inv) return { t: 'wartet auf dich', b: 'Annehmen', live: true };
  if (mine && mine.st === 'live') return { t: 'läuft – tippen zum Weiterspielen', b: 'Weiter', live: true };
  if (mine && mine.st === 'wait' && mine.a === me) return { t: 'wartet auf deinen Gegner', b: 'Öffnen', live: false };
  return { t: 'eröffnet', b: 'Spielen', live: false };
}
function lgMyGamesHTML(L) {
  const me = lgMe(), open = lgFx(L).filter(f => !f.w && (f.a === me || f.b === me)).sort((a, b) => a.r - b.r);
  if (!open.length) return '<p class="hint">Du hast alle deine Spiele gespielt – jetzt sind die anderen dran.</p>';
  return `<div class="list">${open.map((f, k) => {
    const st = lgFxState(f), opp = f.a === me ? f.b : f.a;
    return `<div class="li onl-row"><span class="onl-dic ${st.live ? 'live' : ''}">${ic('target', 18)}</span><div class="nmc"><b>gegen ${esc(lgName(L, opp))}</b><small>Spieltag ${f.r + 1} · ${st.t}</small></div>
      <button class="btn sm ${st.live || k === 0 ? 'primary' : ''}" onclick="lgPlay(${f.i})">${st.b}</button></div>`;
  }).join('')}</div>`;
}
function lgPlanHTML(L) {
  const fx = lgFx(L), n = lgDays(L); let h = '';
  for (let r = 0; r < n; r++) {
    const ms = fx.filter(f => f.r === r); if (!ms.length) continue;
    h += `<div class="lg-day"><span class="kicker">Spieltag ${r + 1}</span>${ms.map(f => {
      const s = f.s || {}, w = f.w;
      return `<div class="lg-fx ${w ? 'done' : ''}"><span class="${w === f.a ? 'w' : ''}">${esc(lgName(L, f.a))}</span><b>${w ? `${s[f.a] || 0}–${s[f.b] || 0}` : '–:–'}</b><span class="${w === f.b ? 'w' : ''}">${esc(lgName(L, f.b))}</span></div>`;
    }).join('')}</div>`;
  }
  return h;
}
function lgHistHTML(L) {
  const H = (L.hist || []).slice().reverse();
  if (!H.length) return '';
  return `<div class="sec">Meister</div><div class="list">${H.map(h => `<div class="li onl-row"><span class="onl-dic lg-gold">${ic('trophy', 18)}</span><div class="nmc"><b>${esc(h.name)}${h.uid === lgMe() ? ' <em>Du</em>' : ''}</b><small>Saison ${h.s} · ${h.pts} Punkte</small></div></div>`).join('')}</div>`;
}
// Meister-Zeremonie: einmal pro Saison und Gerät
function lgCeremony(L) {
  const h = (L.hist || [])[L.hist.length - 1]; if (!h) return false;
  APP.lgSeen = APP.lgSeen || {};
  if (APP.lgSeen[L.id] === h.s) return false;
  APP.lgSeen[L.id] = h.s;
  const mine = h.uid === lgMe();
  if (mine) { APP.lgTitles = APP.lgTitles || []; if (!APP.lgTitles.some(t => t.id === L.id && t.s === h.s)) APP.lgTitles.push({ id: L.id, name: L.name, s: h.s, at: Date.now() }); }
  saveApp();
  const T = lgTable(L), me = lgMe(), p = T.findIndex(t => t.uid === me) + 1;
  show(`<div class="result ${mine ? 'won' : ''} champ">${typeof champStageHTML === 'function' ? champStageHTML() : ''}
    <span class="ch-kick">${ic('trophy', 14)} Meister</span>
    <span class="kicker">${esc(L.name)} · Saison ${h.s}</span><h1 class="ch-title">${esc(h.name)}</h1>
    <div class="ch-who"><div><b>${mine ? 'Du bist Meister!' : `Du wirst ${p}.`}</b><small>${mine ? `${h.pts} Punkte` : `Meister mit ${h.pts} Punkten`}</small></div></div>
    <button class="btn primary block lg" onclick="renderLeague('${L.id}', true)">Zur Tabelle</button></div>`);
  if (mine) { setTimeout(() => { if (typeof confetti === 'function') confetti(); }, 800); speak(`And the champion of the ${L.name} is ${h.name}!`); }
  return true;
}
function renderLeague(id, quiet) {
  NAV = 'play';
  if (id && (!LG.cur || LG.cur.id !== id)) LG.cur = LG.list.find(x => x.id === id) || { id, loading: true };
  const L = LG.cur; if (!L) return renderOnline('league');
  const top = `<header class="apphead"><div><button class="onl-back" onclick="renderOnline('league')">${ic('back', 18)} Online</button><h1>${esc(L.name || 'Liga')}</h1></div></header>`;
  if (!L.loading && L.st === 'done' && lgCeremony(L)) return;
  let body = '';
  if (L.loading) body = '<div class="du-wait"><div class="du-spin"></div></div>';
  else {
    const me = lgMe(), own = L.owner === me, fx = lgFx(L), played = fx.filter(f => f.w).length;
    const head = `<div class="lg-hero ${L.st}"><span class="kicker">${L.st === 'open' ? `Anmeldung offen · Saison ${L.season || 1}` : L.st === 'run' ? `Saison ${L.season || 1} · Spieltag ${(lgDay(L) ?? 0) + 1} von ${lgDays(L)}` : `Saison ${L.season || 1} vorbei`}</span>
      <b>${esc(lgFmtText(L))}${L.twice ? ' · Hin- und Rückrunde' : ''}</b><small>${L.members.length} Spieler${L.st === 'run' ? ` · ${played} von ${fx.length} Spielen gespielt` : ''}</small>
      ${L.st === 'run' ? `<i class="lg-bar"><i style="width:${fx.length ? played / fx.length * 100 : 0}%"></i></i>` : ''}</div>`;
    if (L.st === 'open') {
      const mem = L.members.map(u => `<div class="li onl-row">${avatar({ name: lgName(L, u) }, 36)}<div class="nmc"><b>${L.cty && L.cty[u] ? flagOf(L.cty[u]) + ' ' : ''}${esc(lgName(L, u))}${u === me ? ' <em>Du</em>' : ''}</b><small>${u === L.owner ? 'Gründer' : 'dabei'}</small></div>
        ${own && u !== me ? `<button class="btn sm ghost" onclick="lgKick('${u}')" aria-label="Entfernen">${ic('close', 16)}</button>` : ''}</div>`).join('');
      body = `${head}
        <div class="onl-code"><div><span class="kicker">Liga-Code</span><b>${esc(L.code)}</b><small>Gib ihn deinen Freunden – sie tippen ihn unter Online → Liga ein.</small></div><button class="btn sm" onclick="lgShare()">${ic('ul', 16)} Teilen</button></div>
        <div class="sec">Teilnehmer <span>${L.members.length} von ${LG_MAX}</span></div><div class="list">${mem}</div>
        ${own ? `<button class="btn primary block lg-act" ${L.members.length < 2 ? 'disabled' : ''} onclick="lgStart()">Saison starten</button>
          <p class="hint">${L.members.length < 2 ? 'Es braucht mindestens 2 Spieler.' : lgCountText(L)} Danach kann niemand mehr beitreten.</p>`
          : `<p class="hint">Warte, bis ${esc(lgName(L, L.owner))} die Saison startet.</p>`}
        ${lgHistHTML(L)}
        ${own ? '<button class="btn ghost block sm redt" onclick="lgDelete()">Liga löschen</button>' : '<button class="btn ghost block sm redt" onclick="lgLeave()">Liga verlassen</button>'}`;
    } else if (L.st === 'run') {
      body = `${head}<div class="sec">Deine Spiele</div>${lgMyGamesHTML(L)}
        <div class="sec">Tabelle</div>${lgTableHTML(L)}
        <div class="sec">Spielplan</div>${lgPlanHTML(L)}
        ${lgHistHTML(L)}
        ${own ? '<button class="btn ghost block sm" onclick="lgEnd()">Saison vorzeitig beenden</button>' : ''}`;
    } else {
      const h = (L.hist || [])[L.hist.length - 1];
      body = `${head}<div class="lg-champ">${typeof champCupSVG === 'function' ? `<div class="cup-trophy">${champCupSVG(62)}</div>` : ''}<span class="kicker">Meister Saison ${L.season || 1}</span><h2>${esc(h ? h.name : '–')}</h2></div>
        <div class="sec">Abschlusstabelle</div>${lgTableHTML(L)}
        ${own ? '<button class="btn primary block lg-act" onclick="lgNextSeason()">Neue Saison</button><p class="hint">Die Anmeldung geht wieder auf – neue Freunde können mit dem Code dazukommen.</p>' : `<p class="hint">${esc(lgName(L, L.owner))} kann die nächste Saison starten.</p>`}
        <div class="sec">Spielplan</div>${lgPlanHTML(L)}
        ${lgHistHTML(L)}
        ${own ? '<button class="btn ghost block sm redt" onclick="lgDelete()">Liga löschen</button>' : '<button class="btn ghost block sm redt" onclick="lgLeave()">Liga verlassen</button>'}`;
    }
  }
  const y = quiet ? window.scrollY : 0;
  shell(top, `<div class="lg-page">${body}</div>`);
  if (quiet) window.scrollTo(0, y);
  LG.shown = JSON.stringify(L);
  if (quiet || LG.busy) return;
  // im Hintergrund frisch laden (Liga, eigene Duelle) und bei Änderungen neu zeichnen
  LG.busy = true;
  (async () => {
    try {
      await socNeed();
      await duelRefresh(true).catch(() => { });
      let x = await lgLoad(L.id);
      if (x.st === 'run' && LG.list.length) { LG.cur = x; if (await lgCatchUp()) x = await lgLoad(L.id); }
      LG.cur = x;
    } catch (e) { toast(esc(socErr(e))); if (/gibt es nicht mehr/.test(String(e && e.message))) { LG.list = LG.list.filter(z => z.id !== L.id); LG.cur = null; } }
    finally { LG.busy = false; }
    if (!document.querySelector('.lg-page')) return;
    if (!LG.cur) return renderOnline('league');
    if (JSON.stringify(LG.cur) !== LG.shown) renderLeague(LG.cur.id, true);
  })();
}
