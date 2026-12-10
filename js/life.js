/* ============================================================
   DARTS – Lebensstil & Zuhause · Karriere-Zeitleiste
   ============================================================ */

/* ---------------- Gemeinsam ---------------- */
function lifeBack() { return `<button class="iconbtn" onclick="TAB='pro';renderHub()">${ic('back')}</button>`; }
function subHead(t, k = 'Profi') { return `<div class="pagehead" style="padding:0;margin-bottom:10px">${lifeBack()}<div class="t"><span class="kicker">${k}</span><h1>${t}</h1></div></div>`; }
function openSub(tab) { TAB = tab; renderHub(); window.scrollTo(0, 0); }

/* ---------------- Karriere-Zeitleiste: Ereignisse mitschreiben ---------------- */
function tlAdd(k, t, x) {
  if (!S) return;
  S.tl = S.tl || [];
  const e = { y: seasonYear(), kw: curKw(), k, t };
  if (x && x.s) e.s = x.s;
  if (x && x.d) e.d = x.d;
  if (x && x.ic) e.ic = x.ic;
  S.tl.push(e);
  if (S.tl.length > 400) S.tl.splice(0, S.tl.length - 400);
}

/* ---------------- Lebensstil & Zuhause ---------------- */
const LIFE = {
  home: { t: 'Zuhause', items: [
    { id: 'room', n: 'WG-Zimmer', p: 0, wk: 0, ic: '🛏️', d: 'Klein, aber deins.' },
    { id: 'flat', n: 'Eigene Wohnung', p: 8000, wk: 150, ic: '🏢', d: 'Ruhe nach den Turnieren: Formkrisen etwas seltener.', mental: 0.92 },
    { id: 'loft', n: 'Loft in der Stadt', p: 60000, wk: 350, ic: '🌆', d: 'Formkrisen seltener, Popularität wächst 4 % schneller.', mental: 0.88, pop: 1.04 },
    { id: 'house', n: 'Haus mit Dart-Raum', p: 250000, wk: 600, ic: '🏡', d: 'Eigener Trainingsraum: Training bringt 10 % mehr Form, Krisen seltener.', train: 1.1, mental: 0.85 },
    { id: 'villa', n: 'Villa mit Show-Board', p: 1200000, wk: 2500, ic: '🏰', d: 'Training +15 % Form, Krisen viel seltener, Popularität +6 %.', train: 1.15, mental: 0.75, pop: 1.06 }] },
  car: { t: 'Unterwegs', items: [
    { id: 'bus', n: 'Bus und Bahn', p: 0, wk: 0, ic: '🚌', d: 'Günstig, aber nicht immer pünktlich.' },
    { id: 'small', n: 'Kleinwagen', p: 12000, wk: 60, ic: '🚗', d: 'Entspannter zu den Turnieren: Krisen etwas seltener.', mental: 0.95 },
    { id: 'suv', n: 'Geländewagen', p: 55000, wk: 150, ic: '🚙', d: 'Platz für alles: Krisen seltener, Pressekonferenzen +5 %.', mental: 0.92, press: 1.05 },
    { id: 'sport', n: 'Sportwagen', p: 180000, wk: 400, ic: '🏎️', d: 'Die Fotos gehen um die Welt: Popularität +6 %.', pop: 1.06 },
    { id: 'tour', n: 'Eigener Tourbus', p: 450000, wk: 900, ic: '🚐', d: 'Reisen wie die Stars: Krisen viel seltener, Popularität +4 %.', mental: 0.8, pop: 1.04 }] },
  extra: { t: 'Extras', multi: true, items: [
    { id: 'dog', n: 'Hund', p: 1500, wk: 30, ic: '🐕', d: 'Treuer Begleiter: Krisen seltener.', mental: 0.9 },
    { id: 'gym', n: 'Personal Trainer', p: 0, wk: 300, ic: '🏋️', d: 'Fit für lange Matches: Training +5 % Form.', train: 1.05 },
    { id: 'golf', n: 'Golfclub', p: 15000, wk: 120, ic: '⛳', d: 'Abschalten und Kontakte knüpfen: Krisen seltener, Presse +5 %.', mental: 0.92, press: 1.05 },
    { id: 'watch', n: 'Luxusuhr', p: 25000, wk: 0, ic: '⌚', d: 'Ein Hingucker vor der Presse: Pressekonferenzen +5 %.', press: 1.05 },
    { id: 'boat', n: 'Boot', p: 300000, wk: 500, ic: '🛥️', d: 'Urlaub zwischen den Turnieren: Krisen seltener, Popularität +3 %.', mental: 0.9, pop: 1.03 },
    { id: 'charity', n: 'Eigene Stiftung', p: 100000, wk: 800, ic: '💛', d: 'Für Kinder-Sportvereine: Popularität +8 %.', pop: 1.08 }] },
};
function life() {
  if (!S) return null;
  if (!S.life) S.life = { home: 'room', car: 'bus', extra: {}, acc: 0, wks: 0, spent: 0 };
  return S.life;
}
function lifeItem(cat, id) { return LIFE[cat].items.find(x => x.id === id) || null; }
function lifeOwned() {
  const L = life(); if (!L) return [];
  return [lifeItem('home', L.home), lifeItem('car', L.car), ...Object.keys(L.extra).map(id => lifeItem('extra', id))].filter(Boolean);
}
// fürs Ausrüstungs-System (pro.js: eq)
function lifeEq(key) {
  if (!S || !S.life || key === 'edge') return null;
  let v = 1; for (const it of lifeOwned()) if (it[key] != null) v *= it[key];
  return v;
}
function lifeWeekCost() { return lifeOwned().reduce((a, it) => a + (it.wk || 0), 0); }
function lifeSellValue(it) { return Math.round(it.p * 0.5 / 100) * 100; }
// teure Käufe erst nach Rückfrage
function lifeAsk(cat, id) {
  const L = life(), it = lifeItem(cat, id), C = LIFE[cat]; if (!it) return;
  const cur = C.multi ? null : lifeItem(cat, L[cat]), back = cur && cur.p ? lifeSellValue(cur) : 0;
  if (it.p < 10000 || (C.multi && L.extra[id])) return lifeBuy(cat, id);
  modal(`<div class="life-ask"><span class="li-ic">${it.ic}</span><h2>${esc(it.n)}</h2><p class="hint nomt">${esc(it.d)}</p>
    <div class="lh-cost"><div><b>${money(it.p)}</b><span>Preis</span></div>${back ? `<div><b>+${money(back)}</b><span>zurück für ${esc(cur.n)}</span></div>` : ''}<div><b>${money(it.wk)}</b><span>pro Woche</span></div></div>
    <div class="row" style="margin-top:14px"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" onclick="closeModal();lifeBuy('${cat}','${id}')">Kaufen</button></div></div>`);
}
function lifeBuy(cat, id) {
  const L = life(), it = lifeItem(cat, id), C = LIFE[cat]; if (!it) return;
  if (C.multi) {
    if (L.extra[id]) { // verkaufen / kündigen
      delete L.extra[id];
      if (it.p) book(`Verkauf: ${it.n}`, lifeSellValue(it));
      toast(`${it.n}: ${it.p ? 'verkauft' : 'gekündigt'}`); save(); return renderHub();
    }
    if (S.money < it.p) return toast(`Dafür fehlen dir ${money(it.p - S.money)}`);
    if (it.p) book(`Lebensstil: ${it.n}`, -it.p);
    L.extra[id] = seasonYear(); L.spent += it.p;
  } else {
    const cur = lifeItem(cat, L[cat]);
    if (cur && cur.id === id) return;
    const back = cur && cur.p ? lifeSellValue(cur) : 0;
    if (S.money + back < it.p) return toast(`Dafür fehlen dir ${money(it.p - S.money - back)}`);
    if (back) book(`Verkauf: ${cur.n}`, back);
    if (it.p) book(`Lebensstil: ${it.n}`, -it.p);
    L[cat] = id; L.spent += it.p;
  }
  if (it.p >= 10000 || C.multi) {
    tlAdd('life', `${C.multi ? 'Neu' : cat === 'home' ? 'Umzug' : 'Neues Fahrzeug'}: ${it.n}`, { ic: it.ic });
    if (typeof feedPost === 'function') feedPost({ k: 'me', text: R.pick({ home: [`Neues Zuhause: ${it.n}! Endlich angekommen.`, `Umzug geschafft – ${it.n}. Das Board hängt schon.`], car: [`Neuer fahrbarer Untersatz: ${it.n}. Die nächste Halle kann kommen!`], extra: [`Neu in meinem Leben: ${it.n} ${it.ic}`] }[cat]), boost: it.p >= 100000 ? 1.5 : 0.5 });
    if (it.p >= 150000 && typeof paperAdd === 'function') paperAdd(55, `${U().name} gönnt sich: ${it.n}`, 'Der Profi zeigt, was das Preisgeld möglich macht.', 'me');
  }
  toast(`${it.ic} ${it.n}`); save(); renderHub();
}
// jede Woche: laufende Kosten sammeln, alle 4 Wochen abbuchen
function lifeWeekTick() {
  const L = life(); if (!L || S.ended) return;
  L.acc += lifeWeekCost(); L.wks++;
  if (L.wks >= 4) {
    if (L.acc) book('Lebensstil: laufende Kosten (4 Wochen)', -L.acc);
    if (L.acc && S.money < 0) addNews('Deine laufenden Kosten sind höher als dein Kontostand – überleg, ob du etwas verkaufst (Profi → Lebensstil).', 'bad');
    L.acc = 0; L.wks = 0;
  }
}
function hubLife() {
  const L = life(), cost = lifeWeekCost();
  const eff = [['train', 'Training'], ['mental', 'Krisen'], ['press', 'Presse'], ['pop', 'Popularität']].map(([k, t]) => { const v = lifeEq(k) || 1; return Math.abs(v - 1) < 0.005 ? '' : `<i class="good">${t} ${k === 'mental' ? '−' + Math.round((1 - v) * 100) : '+' + Math.round((v - 1) * 100)} %</i>`; }).join('');
  const cur = cat => lifeItem(cat, L[cat]);
  let h = subHead('Lebensstil') + `<div class="life-hero"><div class="lh-scene"><span class="lh-home">${cur('home').ic}</span><span class="lh-car">${cur('car').ic}</span>${Object.keys(L.extra).map(id => `<span>${lifeItem('extra', id).ic}</span>`).join('')}</div>
    <b>${esc(cur('home').n)}</b><small>${esc(cur('car').n)}${Object.keys(L.extra).length ? ' · ' + Object.keys(L.extra).map(id => lifeItem('extra', id).n).join(', ') : ''}</small>
    <div class="lk-chips">${eff || '<i>Noch keine Effekte</i>'}</div>
    <div class="lh-cost"><div><b>${money(cost)}</b><span>pro Woche</span></div><div><b>${shortMoney(S.money)}</b><span>Konto</span></div><div><b>${shortMoney(L.spent)}</b><span>investiert</span></div></div></div>
    <p class="hint">Gönn dir was vom Preisgeld: Dein Zuhause, dein Auto und ein paar Extras haben kleine Effekte auf Training, Formkrisen, Pressekonferenzen und Popularität. Laufende Kosten werden alle 4 Wochen abgebucht, beim Wechsel bekommst du die Hälfte des Kaufpreises zurück.</p>`;
  for (const [cat, C] of Object.entries(LIFE)) {
    h += `<div class="sec">${C.t}</div><div class="life-list">${C.items.map(it => {
      const own = C.multi ? !!L.extra[it.id] : L[cat] === it.id;
      const curIt = C.multi ? null : cur(cat), net = C.multi ? it.p : it.p - (curIt && curIt.p ? lifeSellValue(curIt) : 0);
      const btn = own ? (C.multi ? `<button class="btn sm" onclick="lifeBuy('${cat}','${it.id}')">${it.p ? 'Verkaufen' : 'Kündigen'}</button>` : '<span class="tag t-tour">Deins</span>')
        : `<button class="btn sm ${S.money >= net ? 'primary' : ''}" onclick="lifeAsk('${cat}','${it.id}')">${it.p ? money(it.p) : 'Wählen'}</button>`;
      return `<div class="life-it ${own ? 'on' : ''}"><span class="li-ic">${it.ic}</span><div class="nmc"><b>${esc(it.n)}</b><small>${esc(it.d)}${it.wk ? ` · ${money(it.wk)}/Woche` : ''}</small></div>${btn}</div>`;
    }).join('')}</div>`;
  }
  return h;
}

/* ---------------- Karriere-Zeitleiste ---------------- */
const TL_IC = { start: '🎯', title: '🏆', major: '🏆', final: '🥈', rank: '📈', card: '🎫', wc: '🌍', nine: '✨', co170: '🐟', fw: '👋', rival: '⚔️', top1: '⚔️', gear: '🎯', shirt: '👕', coach: '🧢', mgr: '🤝', merch: '🛍️', sig: '✒️', acad: '🏫', life: '🏠' };
function tlEvents() {
  const ev = [], H = (S.history || []).slice().reverse();
  ev.push({ y: S.baseYear || seasonYear(0), kw: 0, k: 'start', t: `Karrierestart: ${U().name}${U().country ? ' ' + flagOf(U().country) : ''}`, o: 0 });
  const firstOf = {};
  for (const h of H) {
    const e = typeof EV !== 'undefined' ? EV[h.type] : null, major = e && e.major;
    if (h.res === 'Sieger') ev.push({ y: h.year, kw: h.kw, k: major ? 'major' : 'title', t: `${major ? 'Major-Titel' : 'Titel'}: ${h.name}`, big: true, prize: h.prize, ty: h.type, city: (S.calendar.find(c => c.kw === h.kw && c.type === h.type) || {}).city });
    else if (h.res === 'Finalist' && major) ev.push({ y: h.year, kw: h.kw, k: 'final', t: `Finale beim ${h.name}` });
    if (h.type === 'wc' && !firstOf.wc) { firstOf.wc = 1; ev.push({ y: h.year, kw: h.kw, k: 'wc', t: `Erste WM-Teilnahme (${h.res})` }); }
  }
  const steps = [64, 32, 16, 8, 1], reached = {};
  for (const r of S.rankHist || []) for (const s of steps) if (r.r <= s && !reached[s]) { reached[s] = 1; ev.push({ y: r.y, kw: r.kw, k: 'rank', t: s === 1 ? 'Die Nummer 1 der Welt!' : `Erstmals Top ${s} der Welt (Platz ${r.r})`, big: s <= 8 }); }
  for (const e of S.tl || []) ev.push(e);
  return ev.sort((a, b) => b.y - a.y || b.kw - a.kw);
}
function hubTimeline() {
  const ev = tlEvents(), years = [...new Set(ev.map(e => e.y))];
  const rkEnd = y => { const r = (S.rankHist || []).filter(x => x.y === y); return r.length ? r[r.length - 1].r : null; };
  const n = k => ev.filter(e => e.k === k).length;
  let h = subHead('Zeitleiste', 'Karriere') + `<div class="kpi4"><div><b>${years.length}</b><span>Saisons</span></div><div><b>${n('title') + n('major')}</b><span>Titel</span></div><div><b>${n('major')}</b><span>Majors</span></div><div><b>${(S.rankHist || []).reduce((a, r) => Math.min(a, r.r), 999) < 999 ? '#' + (S.rankHist || []).reduce((a, r) => Math.min(a, r.r), 999) : '–'}</b><span>Bester Rang</span></div></div>`;
  h += `<div class="tl">${years.map(y => `<div class="tl-y"><b>${y}</b>${rkEnd(y) ? `<span>Platz ${rkEnd(y)}</span>` : ''}</div>${ev.filter(e => e.y === y).map(e => `<div class="tl-e ${e.big ? 'big' : ''} k-${e.k}"><i>${e.ic || TL_IC[e.k] || '•'}</i><div class="nmc"><b>${esc(e.t)}</b><small>${e.kw ? 'KW ' + e.kw : 'Saisonstart'}${e.city ? ' · ' + esc(e.city) : ''}${e.prize ? ' · ' + money(e.prize) : ''}</small></div>${e.ty && typeof trophySVG === 'function' ? `<span class="tl-art tr">${trophySVG(e.ty, 44)}</span>` : e.s && typeof shirtSVG === 'function' ? `<span class="tl-art">${shirtSVG(e.s, 'front')}</span>` : e.d && typeof dartArtSVG === 'function' ? `<span class="tl-art d">${dartArtSVG(e.d)}</span>` : ''}</div>`).join('')}`).join('')}</div>`;
  return h;
}

/* ---------------- Nach jedem Karriere-Match ---------------- */
function lifeAfterMatch(M, kind, oppId) {
  if (!S || S.ended) return;
  const st = M.stats[0], won = M.winner === 0, T = S.activeTour, ev = T ? T.name : 'einem Match';
  if (won && oppId != null) {
    const o = P(oppId), rk = rankOf(oppId);
    if (o && rk === 1 && !M.sim) tlAdd('top1', `Sieg gegen die Nummer 1: ${o.name}`);
  }
  if (!M.sim && st.nine) tlAdd('nine', `Neun-Darter bei ${ev}`);
  if (!M.sim && st.hiCo === 170) { S.flags = S.flags || {}; if (!S.flags.co170) { S.flags.co170 = 1; tlAdd('co170', `Erstes 170-Finish (Big Fish) bei ${ev}`); } }
}

if (typeof ACHIEVEMENTS !== 'undefined') ACHIEVEMENTS.push(
  { id: 'life_house', t: 'Angekommen', d: 'Kauf dir ein Haus mit Dart-Raum', c: s => !!(s.life && (s.life.home === 'house' || s.life.home === 'villa')) },
);
