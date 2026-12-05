/* ============================================================
   DARTS – Lebendige Tour
   Freundschaftsspiel gegen jeden Profi, Ranglisten-Verlauf,
   Gala am Saisonende, Gegner mit Turnierplanung und Müdigkeit,
   Hall of Fame der Gegner, wöchentliche Herausforderungen
   ============================================================ */

/* ---------------- 1. Freundschaftsspiel gegen einen Profi ---------------- */
let FRIENDLY = { legs: 3, full: false };
function friendlyDialog(id) {
  const o = P(id); if (!o || o.user) return;
  if (S.activeMatch || (typeof activeMatchAny === 'function' && activeMatchAny())) return toast('Es läuft bereits ein Match');
  const df = diffFactor(), adj = o.avg * df;
  const chip = (k, v, t) => `<button class="chip ${FRIENDLY[k] === v ? 'on' : ''}" onclick="FRIENDLY.${k}=${JSON.stringify(v)};friendlyDialog(${id})">${t}</button>`;
  modal(`<span class="kicker">Freundschaftsspiel</span><h2>Gegen ${esc(o.name)}</h2>
    <p class="mut">Zählt nicht für die Karriere – nur für deine Statistik im Profil. ${esc(o.name.split(' ').slice(-1)[0])} spielt mit seinen Werten: Scoring, Doppel, Nerven und Konstanz.</p>
    <label>Format</label><div class="chips">${chip('legs', 3, 'First to 3')}${chip('legs', 5, 'First to 5')}${chip('legs', 7, 'First to 7')}</div>
    <label>Stärke</label><div class="chips">${chip('full', false, `Karriere (Ø ${Math.round(adj)})`)}${df !== 1 ? chip('full', true, `Volle Stärke (Ø ${Math.round(o.avg)})`) : ''}</div>
    <div class="row" style="margin-top:14px"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" onclick="closeModal();friendlyStart(${id})">${ic('play', 16)} Los geht's</button></div>`);
}
function friendlyStart(id) {
  const o = P(id), pr = typeof profile === 'function' ? profile(APP.main) : null;
  const me = pr ? { pid: pr.pid, name: pr.name, nick: pr.nick, country: pr.country, photoKey: pr.photoKey, walkon: pr.walkon || '', walkonKey: 'walkon_p' + pr.pid, walkonStart: pr.walkonStart || 0 }
    : { name: U().name, country: U().country };
  const avg = (FRIENDLY.full ? o.avg : o.avg * diffFactor()) * (1 + R.normal(0, konSd(o)));
  const bot = { name: o.name, nick: o.nick, country: o.country, bot: true, avg: +avg.toFixed(1), dbl: o.dbl || 0, clutch: clutchOf(o), photoKey: ck(o.id) };
  const fmt = { legs: FRIENDLY.legs, sets: 0 };
  beginMatch([me, bot], fmt, { kind: 'local', title: 'Freundschaftsspiel', sub: `501 · ${fmtText(fmt)}`, start: 501, pressure: 0.15, friendly: id, backTo: "TAB='rank';renderHub()" });
}
function friendlyDone(id, M) {
  if (!S) return go('play');
  const won = M.winner === 0, o = P(id);
  if (S && o) { S.friendly = S.friendly || {}; const f = S.friendly[id] || (S.friendly[id] = { w: 0, l: 0 }); won ? f.w++ : f.l++; save(); }
  renderHub();
  if (o) showProfile(id);
  toast(won ? `Sieg gegen ${o ? o.name : 'den Profi'}!` : `${o ? o.name : 'Der Profi'} war diesmal besser`);
}

/* ---------------- 2. Ranglisten-Verlauf ---------------- */
// Saisonende: Platzierung aller Spieler festhalten (Talente macht extras.js schon)
function histSeasonEnd() {
  const rk = {}; ranking().forEach((p, i) => rk[p.id] = i + 1);
  const y = seasonYear();
  for (const p of activePlayers()) {
    if (p.user) continue;
    const h = p.hist || (p.hist = []);
    if (h.length && h[h.length - 1][0] === y) continue;
    h.push([y, oom(p) > 0 ? rk[p.id] || 0 : 0, +displayAvg(p).toFixed(1), p.age]);
    if (h.length > 10) h.shift();
  }
}
// Linienkurve: oben = besser (logarithmisch), mit Beschriftung
function rankChartSVG(pts) {
  pts = pts.filter(x => x.r > 0);
  if (pts.length < 2) return '';
  const W = 320, H = 120, L = 30, Rr = 8, T = 10, B = 22;
  const ys = pts.map(x => Math.log(x.r)), lo = Math.min(...ys), hi = Math.max(...ys), span = Math.max(0.5, hi - lo);
  const X = i => L + i * (W - L - Rr) / (pts.length - 1), Y = r => T + (Math.log(r) - lo) / span * (H - T - B);
  const d = pts.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x.r).toFixed(1)).join('');
  const best = pts.reduce((a, b) => b.r < a.r ? b : a), bi = pts.indexOf(best), last = pts[pts.length - 1];
  const ticks = [...new Set([Math.round(Math.exp(lo)), Math.round(Math.exp(lo + span / 2)), Math.round(Math.exp(hi))])];
  const step = Math.max(1, Math.ceil(pts.length / 6));
  return `<svg class="rchart" viewBox="0 0 ${W} ${H}" aria-label="Ranglisten-Verlauf">
    ${ticks.map(t => `<line x1="${L}" x2="${W - Rr}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" class="rc-grid"/><text x="${L - 5}" y="${(Y(t) + 3.5).toFixed(1)}" class="rc-y">#${t}</text>`).join('')}
    <path d="${d}L${X(pts.length - 1).toFixed(1)} ${H - B}L${L} ${H - B}Z" class="rc-area"/><path d="${d}" class="rc-line"/>
    ${pts.map((x, i) => i % step === 0 || i === pts.length - 1 ? `<text x="${X(i).toFixed(1)}" y="${H - 6}" class="rc-x">${esc(x.l)}</text>` : '').join('')}
    <circle cx="${X(bi).toFixed(1)}" cy="${Y(best.r).toFixed(1)}" r="4" class="rc-best"/><circle cx="${X(pts.length - 1).toFixed(1)}" cy="${Y(last.r).toFixed(1)}" r="3.5" class="rc-now"/></svg>`;
}
function rankHistoryHTML(p) {
  let pts;
  if (p.user) {
    const by = new Map(); for (const x of S.rankHist || []) by.set(x.y + '-' + x.kw, x);
    pts = [...by.values()].slice(-60).map(x => ({ l: String(x.y).slice(2) + '/' + x.kw, r: x.r }));
  } else pts = (p.hist || []).map(x => ({ l: String(x[0]), r: x[1] }));
  const now = oom(p) > 0 ? rankOf(p.id) : 0;
  if (!p.user && now && pts.length && pts[pts.length - 1].l !== String(seasonYear())) pts.push({ l: 'jetzt', r: now });
  const svg = rankChartSVG(pts); if (!svg) return '';
  const good = pts.filter(x => x.r > 0), best = Math.min(...good.map(x => x.r));
  return `<div class="sec">Ranglisten-Verlauf</div><div class="card rcard">${svg}
    <div class="rc-legend"><span><i class="rc-dot best"></i>Bester Platz: <b>#${best}</b></span>${now ? `<span><i class="rc-dot now"></i>Aktuell: <b>#${now}</b></span>` : ''}</div></div>`;
}

/* ---------------- 3. Gala am Saisonende ---------------- */
// Nominierte festhalten (in endSeason, bevor Preisgeld und Statistik zurückgesetzt werden)
function galaNominees() {
  const act = activePlayers();
  const top = (arr, key, val, n = 3) => arr.slice().sort((a, b) => key(b) - key(a)).slice(0, n).filter(p => key(p) > 0).map(p => [p.id, val(p)]);
  const proAvg = p => p.user ? seasonAvg(p) / diffFactor() : seasonAvg(p);
  const titles = p => S.titles && p.user ? S.titles.filter(t => t.season === S.season).length : (p.titleList || []).filter(t => t.s === S.season).length;
  return {
    poy: top(act, p => p.prize[0], p => `${shortMoney(p.prize[0])} · ${titles(p)} Titel`),
    newc: top(act.filter(p => p.age <= 23), p => p.prize[0], p => `${p.age} J. · ${shortMoney(p.prize[0])}`),
    avg: top(act.filter(p => p.sw + p.sl >= 15), proAvg, p => 'Ø ' + f1(proAvg(p) * diffFactor())),
    m180: top(act, p => p.s180 || 0, p => `${p.s180} × 180`),
  };
}
const GALA_CATS = [['m180', 'Meiste 180er', 'm180'], ['avg', 'Bester Average', 'avg'], ['newc', 'Newcomer des Jahres', 'newc'], ['poy', 'Spieler des Jahres', 'poy']];
let GALA = null;
function galaStart(sum) {
  const A = sum.awards; if (!A || !A.nom) return false;
  const cats = GALA_CATS.filter(([k, , w]) => A.nom[k] && A.nom[k].length && A[w] != null);
  if (!cats.length) return false;
  GALA = { sum, cats, i: 0, open: false };
  galaRender();
  return true;
}
function galaRender() {
  const G = GALA; if (!G) return;
  const [k, t, w] = G.cats[G.i], A = G.sum.awards, win = A[w], noms = A.nom[k];
  const meNom = noms.some(([id]) => P(id).user);
  const card = ([id, v]) => { const p = P(id), isW = G.open && id === win;
    return `<div class="gnom ${isW ? 'win' : G.open ? 'lose' : ''} ${p.user ? 'me' : ''}">${avatar(p, 58)}<b>${p.user ? 'Du' : esc(p.name)}</b><small>${esc(v)}</small>${isW ? `<i class="gtro">${typeof trophySVG === 'function' ? trophySVG('wc', 30) : ''}</i>` : ''}</div>`; };
  show(`<div class="gala"><div class="gala-top"><span class="kicker">Darts-Gala ${G.sum.year}</span><span class="gala-n">${G.i + 1} / ${G.cats.length}</span></div>
    <h1 class="gala-cat">${t}</h1>
    <p class="gala-sub">${G.open ? (P(win).user ? 'Der Preis geht an – dich!' : 'Und der Preis geht an …') : meNom ? 'Du bist nominiert! Die Nominierten sind:' : 'Die Nominierten sind:'}</p>
    <div class="gnoms">${noms.map(card).join('')}</div>
    <div class="gala-act">${G.open
      ? `<button class="btn primary block lg" onclick="galaNext()">${G.i + 1 < G.cats.length ? 'Nächste Kategorie' : 'Zum Saisonrückblick'}</button>`
      : `<button class="btn primary block lg" id="genv" onclick="galaOpen()">${ic('mail', 18)} Umschlag öffnen</button>`}
      <button class="btn ghost block" onclick="galaSkip()">Gala überspringen</button></div></div>`);
}
function galaOpen() {
  const b = $('#genv'); if (!b || !GALA) return;
  b.disabled = true; b.innerHTML = 'Und der Gewinner ist …';
  document.querySelectorAll('.gnom').forEach(e => e.classList.add('drum'));
  setTimeout(() => {
    if (!GALA) return;
    GALA.open = true; galaRender();
    const [, , w] = GALA.cats[GALA.i];
    if (P(GALA.sum.awards[w]).user) { if (typeof confetti === 'function') confetti(); if (typeof sfx === 'function') sfx('win'); }
  }, 1400);
}
function galaNext() { if (!GALA) return; if (GALA.i + 1 < GALA.cats.length) { GALA.i++; GALA.open = false; galaRender(); } else galaSkip(); }
function galaSkip() { const s = GALA && GALA.sum; GALA = null; if (s && typeof showSeasonReview === 'function') showSeasonReview(s); }

/* ---------------- 4. Gegner planen und werden müde ---------------- */
// Müdigkeit 0–100, baut sich pro Woche ohne Turnier um 12 ab (beim Lesen berechnet)
function fatOf(p) { if (!p || !p.fat) return 0; return Math.max(0, p.fat - 12 * Math.max(0, nowWeek() - (p.fatWk || 0))); }
function fatAdd(p, ev, type) {
  if (!p || p.user) return;
  const cost = 6 + Math.max(0, (ev.days || 1) - 1) * 2.5 + (isTv(type) ? 2 : 0);
  p.fat = Math.round(Math.min(100, fatOf(p) + cost)); p.fatWk = weekNo(ev.kw);
}
// Wirkung: ab 45 Müdigkeit bis zu 3 % schwächer
function fatFactor(p) { return 1 - Math.max(0, fatOf(p) - 45) / 55 * 0.03; }
// Lässt ein Spieler ein kleines Turnier aus? Gleiches Ergebnis bei jedem Aufruf (Hash statt Zufall)
function botRests(p, ev, idx) {
  if (!p || p.user || !['pc', 'et'].includes(ev.type)) return false;
  const base = idx < 8 ? 1 : idx < 32 ? 0.55 : idx < 64 ? 0.2 : 0;
  if (!base) return false;
  const prob = base * (0.06 + Math.max(0, fatOf(p) - 25) / 75 * 0.5);
  let h = 2166136261; for (const c of `${p.id}:${S.season}:${S.calendar.indexOf(ev)}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000 < prob;
}
function restFilter(list, ev) { return list.filter((p, i) => !botRests(p, ev, i)); }
// Meldung, wenn Top-Spieler fehlen
function restNews(T, all) {
  if (!['pc', 'et'].includes(T.type)) return;
  const miss = ranking().filter(p => p.card && !p.user).slice(0, 8).filter(p => !all.has(p.id));
  if (!miss.length) return;
  const nm = miss.slice(0, 2).map(p => p.name).join(' und ');
  addNews(`${T.name}: ${nm}${miss.length > 2 ? ` und ${miss.length - 2} weitere Top-Spieler` : ''} ${miss.length > 1 ? 'lassen' : 'lässt'} das Turnier aus, um Kraft zu tanken.`, 'info');
}
function freshOfBot(p) { return Math.round(100 - fatOf(p)); }

/* ---------------- 5. Hall of Fame der Gegner ---------------- */
function hofWorthy(p) { return (p.majors || 0) >= 2 || (p.titles || 0) >= 12 || (p.wc || 0) >= 1; }
function hofInduct(p, silent) {
  p.retY = seasonYear();
  if (!hofWorthy(p)) return;
  p.hof = seasonYear();
  if (!silent) addNews(`${p.name} wird in die Hall of Fame aufgenommen: ${p.titles} Titel, ${p.majors} Majors${p.wc ? ', ' + p.wc + '× Weltmeister' : ''}.`, 'big');
}
function hofScore(p) { return (p.wc || 0) * 6 + (p.majors || 0) * 3 + (p.titles || 0); }
function hallOfFameHTML() {
  const L = S.players.filter(p => p.hof && !p.user).sort((a, b) => hofScore(b) - hofScore(a));
  const u = U(), myS = hofScore(u), place = L.filter(p => hofScore(p) > myS).length + 1;
  const head = `<div class="sec">Hall of Fame<span>${L.length} Legende${L.length === 1 ? '' : 'n'}</span></div>`;
  if (!L.length) return head + '<p class="hint">Noch leer. Wer mit mindestens 2 Majors, einem WM-Titel oder 12 Titeln zurücktritt, wird aufgenommen.</p>';
  return head + `<div class="list table rklist hofl">${L.slice(0, 20).map((p, i) => `<div class="li click rkrow" onclick="showProfile(${p.id})"><div class="rk">${i + 1}</div>${avatar(p, 34)}
      <div class="nmc"><b><span class="fl">${flagOf(p.country)}</span> <span class="nmt">${esc(p.name)}</span></b><small>${p.retY ? 'bis ' + p.retY + ' · ' : ''}${p.titles} Titel${p.wc ? ' · ' + p.wc + '× WM' : ''}</small></div>
      <div class="val">${p.majors}<small class="hof-u">Majors</small></div></div>`).join('')}</div>
    <p class="hint">Dein Stand: ${u.titles || 0} Titel, ${u.majors || 0} Majors${u.wc ? ', ' + u.wc + '× WM' : ''} – ${hofWorthy(u) ? `das reicht schon jetzt für die Hall of Fame (Platz ${place} von ${L.length + 1}).` : 'für die Hall of Fame fehlen noch Titel: 2 Majors, ein WM-Titel oder 12 Titel.'}</p>`;
}

/* ---------------- 6. Wöchentliche Herausforderungen ---------------- */
// Nur selbst gespielte Karriere-Matches zählen – ein Grund, ans Board zu gehen
function chalTemplates() {
  const a = userRating(), lv = a < 45 ? 0 : a < 60 ? 1 : a < 80 ? 2 : 3;
  const rk = oom(U()) > 0 ? rankOf(0) : 400, cash = rk <= 16 ? 6000 : rk <= 64 ? 3000 : rk <= 128 ? 1500 : 600;
  return [
    { id: 's180', n: [1, 1, 2, 4][lv], t: n => n > 1 ? `Wirf ${n} × 180` : 'Wirf eine 180' },
    { id: 'ton', n: [4, 8, 12, 18][lv], t: n => `Wirf ${n} Aufnahmen mit 100+` },
    { id: 'hico', n: [50, 70, 90, 110][lv], t: n => `Checke ein Finish ab ${n}` },
    { id: 'avg', n: Math.max(25, Math.round(a + 3)), t: n => `Spiele ein Match mit Ø ${n}+` },
    { id: 'win', n: 2, t: n => `Gewinne ${n} Matches am Board` },
    { id: 'co', n: [25, 30, 35, 40][lv], t: n => `Checkout-Quote ${n} %+ in einem Match` },
  ].map(x => ({ ...x, cash }));
}
function chalWeek() {
  if (!S || S.ended || seasonOver()) return null;
  const wk = nowWeek();
  if (!S.chal || S.chal.wk !== wk) {
    const T = R.shuffle(chalTemplates()).slice(0, 3);
    S.chal = { wk, kw: currentEvent() ? currentEvent().kw : 0, list: T.map(x => ({ id: x.id, n: x.n, t: x.t(x.n), prog: 0, done: false, cash: x.cash })) };
  }
  return S.chal;
}
function chalAfterMatch(M) {
  if (!M || M.sim || !S || (M.p && M.p[0] && M.p[0].team)) return;
  const C = chalWeek(); if (!C) return;
  const st = M.stats[0], avg = statAvg(st), co = st.coAtt ? st.coHit / st.coAtt * 100 : 0;
  for (const c of C.list) {
    if (c.done) continue;
    if (c.id === 's180') c.prog += st.s180 || 0;
    else if (c.id === 'ton') c.prog += (st.s100 || 0) + (st.s140 || 0) + (st.s180 || 0);
    else if (c.id === 'win') c.prog += M.winner === 0 ? 1 : 0;
    else if (c.id === 'hico') c.prog = Math.max(c.prog, st.hiCo || 0);
    else if (c.id === 'avg') c.prog = Math.max(c.prog, +avg.toFixed(1));
    else if (c.id === 'co') c.prog = st.coAtt >= 4 ? Math.max(c.prog, Math.round(co)) : c.prog;
    if (c.prog >= c.n) {
      c.done = true;
      book(`Herausforderung: ${c.t}`, c.cash);
      if (typeof popAdd === 'function') popAdd(0.6);
      addNews(`Herausforderung geschafft: ${c.t} (+${money(c.cash)}).`, 'good');
      toast(`Herausforderung geschafft: ${c.t}`);
    }
  }
}
function chalHTML() {
  const C = chalWeek(); if (!C) return '';
  const left = C.list.filter(c => !c.done).length;
  return `<div class="sec">Herausforderungen KW ${C.kw}<span>${left ? 'nur selbst gespielte Matches' : 'alle geschafft'}</span></div><div class="list chal">${C.list.map(c => {
    const pct = Math.round(clamp(c.prog / c.n, 0, 1) * 100);
    return `<div class="li"><i class="ach-mark ${c.done ? 'ok' : ''}">${c.done ? ic('check', 16) : ic('target', 15)}</i><div class="nmc"><b>${esc(c.t)}</b>
      <small>${c.done ? 'geschafft' : ['hico', 'avg', 'co'].includes(c.id) ? (c.prog ? 'bisher ' + c.prog + (c.id === 'co' ? ' %' : '') : 'noch offen') : c.prog + ' / ' + c.n}</small>${c.done ? '' : `<i class="fbar sm"><em style="width:${pct}%"></em></i>`}</div>
      <div class="val ${c.done ? 'green' : ''}">${shortMoney(c.cash)}</div></div>`;
  }).join('')}</div>`;
}
