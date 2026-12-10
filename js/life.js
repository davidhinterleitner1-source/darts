/* ============================================================
   DARTS – Sammelalbum · Lebensstil & Zuhause · Karriere-Zeitleiste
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

/* ---------------- Sammelalbum ---------------- */
const RARITY = { holo: ['Glanz', 4], gold: ['Gold', 3], silver: ['Silber', 2], bronze: ['Bronze', 1] };
const ALBUM_STEPS = [[10, 2000, 0.5], [25, 5000, 1], [50, 12000, 1.5], [100, 30000, 2], [150, 60000, 3]];
function album() {
  if (!S) return null;
  if (!S.album) {
    S.album = { cards: {}, got: {}, special: [] };
    // ältere Spielstände: jeder Gegner, den du schon geschlagen hast, ist schon im Album
    for (const [id, h] of Object.entries(S.h2h || {})) if (h && h.w > 0 && P(+id)) albumAdd(+id, true);
  }
  return S.album;
}
function wcWinners() { return new Set(((S.honours || {}).wc || []).map(x => x.w).filter(x => x != null)); }
function rarityOf(p) {
  const rk = rankOf(p.id) || 999;
  if (wcWinners().has(p.id) || rk <= 4) return 'holo';
  if (rk <= 16 || (p.majors || 0) > 0) return 'gold';
  if (rk <= 64) return 'silver';
  return 'bronze';
}
function albumAdd(id, quiet) {
  const A = S.album || album(), p = P(id); if (!p || p.user) return null;
  const r = rarityOf(p), old = A.cards[id];
  if (old && RARITY[old.r][1] >= RARITY[r][1]) { old.n = (old.n || 1) + 1; return null; }
  A.cards[id] = { r, y: seasonYear(), kw: curKw(), rk: rankOf(id) || null, n: old ? (old.n || 1) + 1 : 1 };
  if (!quiet) {
    toast(`${old ? 'Bessere Karte' : 'Neue Karte'}: ${esc(p.name)} · ${RARITY[r][0]}`, 'ach');
    albumRewards();
  }
  return r;
}
function albumCount() { const A = album(); return A ? Object.keys(A.cards).length : 0; }
function albumSets() {
  const A = album(), cards = Object.entries(A.cards), n = cards.length;
  const gold = cards.filter(([, c]) => c.r === 'gold' || c.r === 'holo').length, holo = cards.filter(([, c]) => c.r === 'holo').length;
  const nations = new Set(cards.map(([id]) => (P(+id) || {}).country).filter(Boolean)).size;
  return [
    ...ALBUM_STEPS.map(([k, m, pop]) => ({ id: 'n' + k, t: `${k} Karten`, have: n, need: k, m, pop })),
    { id: 'gold16', t: '16 Gold- oder Glanzkarten', have: gold, need: 16, m: 20000, pop: 1.5 },
    { id: 'holo3', t: '3 Glanzkarten', have: holo, need: 3, m: 15000, pop: 1 },
    { id: 'nat10', t: 'Karten aus 10 Nationen', have: nations, need: 10, m: 10000, pop: 1 },
    { id: 'nat20', t: 'Karten aus 20 Nationen', have: nations, need: 20, m: 25000, pop: 2 },
  ];
}
function albumRewards() {
  const A = album();
  for (const s of albumSets()) {
    if (A.got[s.id] || s.have < s.need) continue;
    A.got[s.id] = seasonYear();
    book(`Sammelalbum: ${s.t}`, s.m);
    if (typeof popAdd === 'function') popAdd(s.pop);
    addNews(`Sammelalbum: ${s.t} komplett – ${money(s.m)} Belohnung.`, 'good');
    tlAdd('album', `Sammelalbum: ${s.t} komplett`);
    toast(`Album: ${s.t} · +${money(s.m)}`, 'ach');
  }
}
function cardHTML(id, c, opt = {}) {
  const p = P(id); if (!p) return '';
  const g = typeof aiGear === 'function' ? aiGear(p) : null, k1 = g ? g.s.c1 : '#2a2e3a', k2 = g ? g.s.c2 : '#16181f';
  if (!c) return `<button class="acard miss" onclick="showProfile(${id})"><div class="ac-in"><div class="ac-q">?</div><b>${esc(p.name)}</b><small>#${rankOf(id) || '–'} · noch offen</small></div></button>`;
  return `<button class="acard ${c.r}" style="--k1:${k1};--k2:${k2}" onclick="showProfile(${id})"><div class="ac-in"><span class="ac-r">${RARITY[c.r][0]}</span><span class="ac-fl fl">${flagOf(p.country)}</span>
    <div class="ac-av">${avatar(p, opt.mini ? 40 : 54)}</div><b>${esc(p.name)}</b><small>${c.rk ? '#' + c.rk + ' · ' : ''}${c.y}${c.n > 1 ? ' · ' + c.n + '×' : ''}</small></div></button>`;
}
let ALBUM_F = 'all';
function hubAlbum() {
  const A = album(), sets = albumSets(), n = albumCount();
  const cards = Object.entries(A.cards).map(([id, c]) => [+id, c]).filter(([id]) => P(id));
  const cnt = r => cards.filter(([, c]) => c.r === r).length;
  const shown = (ALBUM_F === 'all' ? cards : cards.filter(([, c]) => c.r === ALBUM_F)).sort((a, b) => RARITY[b[1].r][1] - RARITY[a[1].r][1] || (a[1].rk || 999) - (b[1].rk || 999));
  const top = typeof ranking === 'function' ? ranking().filter(p => !p.user && !p.retired).slice(0, 32).filter(p => !A.cards[p.id]) : [];
  let h = subHead('Sammelalbum') + `<div class="alb-hero"><div><b>${n}</b><span>Karten</span></div><div><b>${cnt('holo')}</b><span>Glanz</span></div><div><b>${cnt('gold')}</b><span>Gold</span></div><div><b>${Object.keys(A.got).length}/${sets.length}</b><span>Sammlungen</span></div></div>
    <p class="hint">Jeder Profi, den du in der Karriere schlägst, landet als Karte in deinem Album – je besser er gerade steht, desto wertvoller: Weltmeister und Top 4 als Glanzkarte, Top 16 und Major-Sieger in Gold, Top 64 in Silber. Schlägst du ihn später als Besseren, wird die Karte aufgewertet.</p>
    <div class="sec">Nächste Sammlungen</div><div class="alb-sets">${sets.filter(s => !A.got[s.id]).sort((a, b) => b.have / b.need - a.have / a.need).slice(0, 3).map(s => `<div class="as ${A.got[s.id] ? 'done' : ''}"><div class="nmc"><b>${esc(s.t)}</b><small>${A.got[s.id] ? 'Belohnung erhalten' : `Belohnung ${money(s.m)}`}</small></div><i><em style="width:${Math.min(100, s.have / s.need * 100).toFixed(0)}%"></em></i><span>${Math.min(s.have, s.need)}/${s.need}</span></div>`).join('')}</div>${Object.keys(A.got).length ? `<p class="hint">${ic('check', 13)} Erledigt: ${sets.filter(s => A.got[s.id]).map(s => esc(s.t)).join(' · ')}</p>` : ''}
    <div class="sec">Deine Karten</div><div class="chips alb-f">${[['all', 'Alle', n], ['holo', 'Glanz', cnt('holo')], ['gold', 'Gold', cnt('gold')], ['silver', 'Silber', cnt('silver')], ['bronze', 'Bronze', cnt('bronze')]].map(([k, t, c]) => `<button class="chip ${ALBUM_F === k ? 'on' : ''}" onclick="ALBUM_F='${k}';renderHub()">${t} ${c}</button>`).join('')}</div>
    ${shown.length ? `<div class="alb-grid">${shown.map(([id, c]) => cardHTML(id, c)).join('')}</div>` : `<p class="hint">${n ? 'Noch keine Karten in dieser Stufe.' : 'Noch keine Karten – gewinn ein Karriere-Match gegen einen Profi.'}</p>`}
    ${(A.special || []).length ? `<div class="sec">Sonderkarten</div><div class="alb-grid">${A.special.map(s => `<div class="acard holo special" style="--k1:#f0b323;--k2:#9b6cf2"><div class="ac-in"><span class="ac-r">Sonderkarte</span><div class="ac-q">9</div><b>Neun-Darter</b><small>${esc(s.e || '')} · ${s.y}</small></div></div>`).join('')}</div>` : ''}
    ${top.length ? `<div class="sec">Noch offen aus den Top 32</div><div class="alb-grid">${top.slice(0, 12).map(p => cardHTML(p.id, null)).join('')}</div>` : ''}`;
  return h;
}
function albumProfileHTML(p) {
  if (!p || p.user || !S || S.ended) return '';
  const c = album().cards[p.id];
  return c ? `<div class="alb-pro"><div class="alb-mini">${cardHTML(p.id, c, { mini: true })}</div><p class="hint nomt">In deinem Sammelalbum: <b>${RARITY[c.r][0]}-Karte</b> seit ${c.y}${c.n > 1 ? `, ${c.n} Siege` : ''}.${c.r !== 'holo' ? ' Schlägst du ihn, wenn er höher steht, wird die Karte besser.' : ''}</p></div>`
    : `<p class="hint">Noch nicht in deinem Sammelalbum – schlag ihn in der Karriere, um seine Karte (gerade ${RARITY[rarityOf(p)][0]}) zu bekommen.</p>`;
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
const TL_IC = { start: '🎯', title: '🏆', major: '🏆', final: '🥈', rank: '📈', card: '🎫', wc: '🌍', nine: '✨', co170: '🐟', top1: '⚔️', gear: '🎯', shirt: '👕', coach: '🧢', mgr: '🤝', merch: '🛍️', sig: '✒️', acad: '🏫', life: '🏠', album: '🃏' };
function tlEvents() {
  const ev = [], H = (S.history || []).slice().reverse();
  ev.push({ y: S.baseYear || seasonYear(0), kw: 0, k: 'start', t: `Karrierestart: ${U().name}${U().country ? ' ' + flagOf(U().country) : ''}`, o: 0 });
  const firstOf = {};
  for (const h of H) {
    const e = typeof EV !== 'undefined' ? EV[h.type] : null, major = e && e.major;
    if (h.res === 'Sieger') ev.push({ y: h.year, kw: h.kw, k: major ? 'major' : 'title', t: `${major ? 'Major-Titel' : 'Titel'}: ${h.name}`, big: true, prize: h.prize });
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
  let h = subHead('Zeitleiste', 'Karriere') + `<div class="alb-hero"><div><b>${years.length}</b><span>Saisons</span></div><div><b>${n('title') + n('major')}</b><span>Titel</span></div><div><b>${n('major')}</b><span>Majors</span></div><div><b>${(S.rankHist || []).reduce((a, r) => Math.min(a, r.r), 999) < 999 ? '#' + (S.rankHist || []).reduce((a, r) => Math.min(a, r.r), 999) : '–'}</b><span>Bester Rang</span></div></div>`;
  h += `<div class="tl">${years.map(y => `<div class="tl-y"><b>${y}</b>${rkEnd(y) ? `<span>Platz ${rkEnd(y)}</span>` : ''}</div>${ev.filter(e => e.y === y).map(e => `<div class="tl-e ${e.big ? 'big' : ''} k-${e.k}"><i>${e.ic || TL_IC[e.k] || '•'}</i><div class="nmc"><b>${esc(e.t)}</b><small>${e.kw ? 'KW ' + e.kw : 'Saisonstart'}${e.prize ? ' · ' + money(e.prize) : ''}</small></div>${e.s && typeof shirtSVG === 'function' ? `<span class="tl-art">${shirtSVG(e.s, 'front')}</span>` : e.d && typeof dartArtSVG === 'function' ? `<span class="tl-art d">${dartArtSVG(e.d)}</span>` : ''}</div>`).join('')}`).join('')}</div>`;
  return h;
}

/* ---------------- Nach jedem Karriere-Match ---------------- */
function lifeAfterMatch(M, kind, oppId) {
  if (!S || S.ended) return;
  const st = M.stats[0], won = M.winner === 0, T = S.activeTour, ev = T ? T.name : 'einem Match';
  if (won && oppId != null) {
    const o = P(oppId), rk = rankOf(oppId);
    album(); albumAdd(oppId);
    if (o && rk === 1 && !M.sim) tlAdd('top1', `Sieg gegen die Nummer 1: ${o.name}`);
  }
  if (!M.sim && st.nine) { tlAdd('nine', `Neun-Darter bei ${ev}`); const A = album(); A.special.push({ y: seasonYear(), e: ev }); }
  if (!M.sim && st.hiCo === 170) { S.flags = S.flags || {}; if (!S.flags.co170) { S.flags.co170 = 1; tlAdd('co170', `Erstes 170-Finish (Big Fish) bei ${ev}`); } }
}

/* ---------------- Einstieg im Profi-Reiter ---------------- */
function lifeTilesHTML() {
  if (!S || S.ended) return '';
  const L = life(), n = albumCount(), hm = lifeItem('home', L.home);
  return `<div class="pro-tiles">
    <button onclick="openSub('album')"><span class="pt-ic">🃏</span><b>Sammelalbum</b><small>${n} Karte${n === 1 ? '' : 'n'}</small></button>
    <button onclick="openSub('life')"><span class="pt-ic">${hm.ic}</span><b>Lebensstil</b><small>${esc(hm.n)}</small></button>
    <button onclick="openSub('tl')"><span class="pt-ic">📜</span><b>Zeitleiste</b><small>${seasonYear() - (S.baseYear || seasonYear(0)) + 1}. Saison</small></button></div>`;
}

if (typeof ACHIEVEMENTS !== 'undefined') ACHIEVEMENTS.push(
  { id: 'album25', t: 'Sammler-Herz', d: 'Sammle 25 Karten im Sammelalbum', c: s => !!(s.album && Object.keys(s.album.cards).length >= 25) },
  { id: 'album_holo', t: 'Glanzstück', d: 'Hol dir eine Glanzkarte', c: s => !!(s.album && Object.values(s.album.cards).some(c => c.r === 'holo')) },
  { id: 'life_house', t: 'Angekommen', d: 'Kauf dir ein Haus mit Dart-Raum', c: s => !!(s.life && (s.life.home === 'house' || s.life.home === 'villa')) },
);
