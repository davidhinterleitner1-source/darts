/* ============================================================
   DARTS – Der Profi als eigene Marke
   Manager (verhandelt, kassiert Prozente) · Showkämpfe (Geld
   gegen Frische) · Merch & Signature-Darts · eigene Akademie
   ============================================================ */

function brand() {
  if (!S) return null;
  if (!S.brand) S.brand = { mgr: null, shows: [], showN: 0, merch: 0, sig: null, acad: null, lastWk: null, acc: { merch: 0, sig: 0, acad: 0 }, accWk: null, ys: null, comm: 0, sid: 0 };
  const B = S.brand;
  if (!B.ys || B.ys.y !== seasonYear()) B.ys = { y: seasonYear(), show: 0, merch: 0, sig: 0, acad: 0, comm: 0 };
  return B;
}
const bwk = () => weekNo(curKw());

/* ---------------- Manager ---------------- */
const MANAGERS = [
  { id: 'local', n: 'Jens Albrecht', role: 'Agentur Albrecht', cut: 0.08, boost: 1.12, reach: 1.2, show: 1.1, need: 0, d: 'Kleine Agentur, kennt die Hallen in der Region. Etwas bessere Verträge, ein paar Showkämpfe mehr.' },
  { id: 'sport', n: 'Miriam Kühn', role: 'Kühn Sportmanagement', cut: 0.15, boost: 1.28, reach: 1.5, show: 1.3, need: 20, d: 'Holt deutlich mehr bei Sponsoren heraus und verhandelt Showkämpfe mit höherer Gage.' },
  { id: 'top', n: 'Victor Lindqvist', role: 'Lindqvist Global', cut: 0.2, boost: 1.45, reach: 1.9, show: 1.6, need: 45, d: 'Nimmt nur bekannte Spieler – öffnet dafür jede Tür: Top-Verträge, große Galas.' },
];
function mgrOf() { const B = S && S.brand; return B && B.mgr ? MANAGERS.find(m => m.id === B.mgr.id) || null : null; }
function brandOfferBoost() { const m = mgrOf(); return m ? m.boost : 1; }
function brandReach() { const m = mgrOf(); return m ? m.reach : 1; }
const COMM_RE = /^(Saisongage|Siegprämie|Titelprämie|Showkampf|Merch|Signature-Darts)/;
// wird von book() bei jeder Einnahme aufgerufen
function brandCommission(what, amt) {
  const m = mgrOf(); if (!m || S.ended || !COMM_RE.test(what)) return;
  const c = Math.round(amt * m.cut);
  if (c <= 0) return;
  const B = brand(); B.acc.comm = (B.acc.comm || 0) + c; B.comm += c; B.ys.comm += c;
}
function hireMgr(id) {
  const m = MANAGERS.find(x => x.id === id), B = brand();
  if (popOf() < m.need) return toast(`${esc(m.n)} nimmt nur Spieler ab Popularität ${m.need}`);
  B.mgr = { id, since: seasonYear() };
  addNews(`Neuer Manager: ${m.n} (${m.role}) kümmert sich ab sofort um deine Verträge – für ${Math.round(m.cut * 100)} %.`, 'good');
  if (typeof feedPost === 'function') feedPost({ k: 'media', a: R.pick(MEDIA_OUTLETS), text: `${U().name} wird künftig von ${m.role} vertreten.` });
  save(); renderHub();
}
function fireMgr() {
  const m = mgrOf(); if (!m) return;
  brandFlush(); brand().mgr = null;
  addNews(`Du trennst dich von deinem Manager ${m.n}.`, 'info');
  save(); renderHub();
}

/* ---------------- Showkämpfe ---------------- */
const SHOW_KINDS = ['Darts-Gala', 'Showabend', 'Firmen-Event', 'Stadtfest-Showkampf', 'Charity-Night', 'Exhibition'];
function showCity() {
  const hc = CITY[homeCity()], ctry = hc ? hc[2] : null;
  const near = Object.entries(CITY).filter(([n, c]) => n !== homeCity() && (!ctry || c[2] === ctry || distKm(c, hc) < 700)).map(x => x[0]);
  return R.pick(near.length ? near : Object.keys(CITY));
}
function makeShow() {
  const B = brand(), m = mgrOf(), rk = oom(U()) > 0 ? rankOf(0) : 400;
  const fee = (600 + Math.pow(popOf(), 1.5) * 15 + (rk <= 8 ? 15000 : rk <= 16 ? 8000 : rk <= 32 ? 4000 : rk <= 64 ? 1500 : 0)) * (m ? m.show : 1) * (0.85 + Math.random() * 0.3);
  const opp = R.pick(ranking().filter(p => !p.user).slice(0, 40));
  const city = showCity();
  return { id: ++B.sid, n: `${R.pick(SHOW_KINDS)} ${city}`, city, fee: Math.round(fee / 50) * 50, cost: R.int(7, 13), opp: opp ? opp.id : null, until: bwk() + 2 };
}
function showHTML(s) {
  const o = s.opp != null ? P(s.opp) : null;
  return `<div class="li show-li"><div class="nmc"><b>${esc(s.n)}</b><small>Gage ${money(s.fee)} · Frische −${s.cost} %${o ? ' · Gegner: ' + esc(o.name) : ''} · Antwort bis KW ${s.until % 53 || 53}</small>
    <div class="row" style="margin-top:8px"><button class="btn sm primary" onclick="showDo(${s.id},false)">Auftreten</button>${o ? `<button class="btn sm" onclick="showDo(${s.id},true)">Live spielen</button>` : ''}<button class="btn sm ghost" onclick="showDecline(${s.id})">Absagen</button></div></div></div>`;
}
function showDecline(id) { const B = brand(); B.shows = B.shows.filter(s => s.id !== id); save(); renderHub(); }
function showPay(s, bonus, won) {
  const B = brand(), Pr = typeof pro === 'function' ? pro() : null;
  const amt = s.fee + (bonus || 0);
  book(`Showkampf ${s.n}`, amt);
  B.ys.show += amt; B.showN = (B.showN || 0) + 1;
  if (Pr) Pr.fresh = +clamp(Pr.fresh - s.cost, 0, 100).toFixed(1);
  if (typeof popAdd === 'function') popAdd(won ? 0.7 : 0.4);
  B.shows = B.shows.filter(x => x.id !== s.id);
  if (typeof feedPost === 'function' && R.chance(0.6)) feedPost({ k: 'fan', text: `Was für ein Abend bei der ${s.n}! ${U().name} hat sich Zeit für jedes Foto genommen.`, boost: 0.5 });
}
function showDo(id, live) {
  const B = brand(), s = B.shows.find(x => x.id === id); if (!s) return;
  if (!live) {
    showPay(s, 0, false);
    toast(`${esc(s.n)}: +${money(s.fee)}, Frische −${s.cost} %`);
    save(); return renderHub();
  }
  const o = P(s.opp), u = U();
  beginMatch([{ name: u.name, nick: u.nick, country: u.country, photoKey: ck(0), walkon: S.user && S.user.walkon }, { name: o.name, nick: o.nick, country: o.country, bot: true, avg: +displayAvg(o).toFixed(1), dbl: o.dbl || 0 }],
    { legs: 4, sets: 0 }, { kind: 'local', title: s.n, sub: 'Showkampf · 501 · First to 4 · Sieg bringt +50 % Gage', start: 501, brandShow: { id }, backTo: "TAB='brand';renderHub()" });
}
function brandShowDone(ref, M) {
  const B = S && S.brand, s = B && B.shows.find(x => x.id === ref.id);
  if (!s) { TAB = 'brand'; return renderHub(); }
  const won = M.winner === 0, bonus = won ? Math.round(s.fee * 0.5 / 50) * 50 : 0;
  showPay(s, bonus, won);
  addNews(`${s.n}: ${won ? 'Showsieg gegen ' + P(s.opp).name + ' – die Halle tobt' : 'Knapp verloren gegen ' + P(s.opp).name + ', aber beste Unterhaltung'} (${money(s.fee + bonus)}).`, 'good');
  save(); TAB = 'brand'; renderHub();
}

/* ---------------- Merch ---------------- */
const MERCH = [
  { n: 'Fan-Shirts', cost: 5000, k: 1, need: 10, d: 'Shirts mit deinem Namen – verkauft bei Turnieren in deiner Nähe.' },
  { n: 'Eigene Kollektion', cost: 30000, k: 2.6, need: 30, d: 'Trikots, Caps und Schals im eigenen Design.' },
  { n: 'Online-Shop', cost: 90000, k: 5.5, need: 55, d: 'Weltweiter Versand – Fans kaufen auch, wenn du nicht spielst.' },
];
function buyMerch() {
  const B = brand(), nx = MERCH[B.merch]; if (!nx) return;
  if (popOf() < nx.need) return toast(`Dafür brauchst du Popularität ${nx.need}`);
  if (S.money < nx.cost) return toast('Dafür reicht dein Geld nicht');
  book(`Merch: ${nx.n} (Produktion)`, -nx.cost);
  B.merch++;
  addNews(`Merch: ${nx.n} ist auf dem Markt!`, 'good');
  if (typeof feedPost === 'function') feedPost({ k: 'me', text: `Neu: ${nx.n}! Danke an alle, die mich unterstützen.`, boost: 1 });
  save(); renderHub();
}
function merchWeek(spike) {
  const B = brand(); if (!B.merch) return 0;
  return Math.round(Math.pow(popOf(), 1.5) * MERCH[B.merch - 1].k * spike * (S.ended ? 0.6 : 1));
}

/* ---------------- Signature-Darts ---------------- */
function sigName() { const u = U(); return `${u.nick || u.name.split(' ').slice(-1)[0]} Signature`; }
function sigCost() { return typeof activeSponsor === 'function' && activeSponsor('darts') ? 8000 : 20000; }
function startSig() {
  const B = brand(); if (B.sig) return;
  if (popOf() < 25) return toast('Signature-Darts gibt es ab Popularität 25');
  const c = sigCost();
  if (S.money < c) return toast('Dafür reicht dein Geld nicht');
  book('Signature-Darts: Entwicklung', -c);
  const sp = typeof activeSponsor === 'function' ? activeSponsor('darts') : null;
  B.sig = { name: sigName(), live: false, ready: bwk() + 6, partner: sp ? sp.name : null, since: seasonYear() };
  addNews(`Deine eigenen Darts werden entwickelt${sp ? ' – zusammen mit ' + sp.name : ''}. In 6 Wochen kommen sie auf den Markt.`, 'good');
  save(); renderHub();
}
function sigWeek(spike) {
  const B = brand(), sg = B.sig; if (!sg) return 0;
  if (!sg.live) {
    if (bwk() >= sg.ready) {
      sg.live = true;
      addNews(`Die „${sg.name}“-Darts sind im Handel!`, 'big');
      if (typeof paperAdd === 'function') paperAdd(70, `Eigene Darts für ${U().name}`, `Die „${sg.name}“ sind ab sofort erhältlich.`, 'me');
      if (typeof feedPost === 'function') feedPost({ k: 'me', text: `Meine eigenen Darts sind da: „${sg.name}“. Ich hoffe, ihr trefft damit so gut wie ich!`, boost: 2 });
    }
    return 0;
  }
  return Math.round((Math.pow(popOf(), 1.4) * 3 + (S.titles || []).length * 15) * (sg.partner ? 1.3 : 1) * spike * (S.ended ? 0.5 : 1));
}

/* ---------------- Akademie ---------------- */
const ACAD = [
  { n: 'Darts-Schule', cost: 150000, cap: 20, run: 900, grads: 1 },
  { n: 'Darts-Akademie', cost: 300000, cap: 45, run: 2200, grads: 2 },
  { n: 'Leistungszentrum', cost: 600000, cap: 90, run: 5000, grads: 3 },
];
function acadName() { return `${U().name.split(' ').slice(-1)[0]} ${ACAD[brand().acad ? brand().acad.lvl - 1 : 0].n}`; }
function buildAcad() {
  const B = brand(), lvl = B.acad ? B.acad.lvl : 0, nx = ACAD[lvl]; if (!nx) return;
  if (!B.acad && popOf() < 30) return toast('Eine Akademie lohnt sich erst ab Popularität 30');
  if (S.money < nx.cost) return toast(`Dafür brauchst du ${money(nx.cost)}`);
  book(`Akademie: ${nx.n}`, -nx.cost);
  if (!B.acad) B.acad = { lvl: 1, rep: 20, students: 4, since: seasonYear(), city: homeCity(), grads: [], ms: {} };
  else B.acad.lvl++;
  addNews(B.acad.lvl === 1 ? `Eröffnung in ${B.acad.city}: Deine eigene Darts-Schule nimmt die ersten Schüler auf.` : `Ausbau: Aus deiner Schule wird ${acadName()}.`, 'big');
  if (typeof paperAdd === 'function') paperAdd(65, `${U().name} eröffnet ${acadName()}`, 'Der Profi will der nächsten Generation etwas zurückgeben.', 'me');
  if (typeof popAdd === 'function') popAdd(1.5);
  save(); renderHub();
}
function acadWeek() {
  const A = brand().acad; if (!A) return 0;
  const L = ACAD[A.lvl - 1];
  const target = L.cap * clamp(0.35 + A.rep / 100 * 0.5 + popOf() / 250, 0.2, 1);
  A.students = Math.round(A.students + (target - A.students) * 0.15);
  A.rep = +clamp(A.rep + 0.12 * A.lvl - (A.rep > 70 ? 0.1 : 0), 0, 100).toFixed(2);
  if (typeof popAdd === 'function') popAdd(0.03 * A.lvl);
  // Absolventen auf der Tour verfolgen
  for (const id of A.grads) {
    const p = P(id); if (!p || p.retired) continue;
    const ms = (k, txt, rep) => { if (A.ms[id + k]) return; A.ms[id + k] = seasonYear(); A.rep = clamp(A.rep + rep, 0, 100); addNews(txt, 'big'); };
    if (p.card) ms('c', `Aus deiner Akademie auf die Tour: ${p.name} hat die Tour Card!`, 6);
    if (p.titles > 0) ms('t', `Erster Titel für ${p.name} – ausgebildet in ${acadName()}.`, 8);
    if (p.majors > 0) ms('m', `${p.name} gewinnt einen Major! Deine Akademie ist in aller Munde.`, 12);
  }
  return Math.round(A.students * 70 - L.run);
}
function acadGraduates(summary) {
  const A = brand().acad; if (!A) return;
  const L = ACAD[A.lvl - 1], u = U(), names = [];
  for (let i = 0; i < L.grads; i++) {
    const p = makeAI('young');
    p.country = R.chance(0.7) ? u.country : p.country; p.name = uniqueName(p.country);
    p.age = R.int(17, 20);
    p.avg = +clamp(R.normal(60 + A.lvl * 4 + A.rep / 10, 4), 52, 88).toFixed(1);
    p.talent = +clamp(R.normal(1.4 + A.rep / 100, 0.6), 0.3, 3).toFixed(2);
    p.acad = seasonYear();
    A.grads.push(p.id); names.push(p.name);
  }
  if (A.grads.length > 30) A.grads = A.grads.slice(-30);
  const txt = `${acadName()}: ${names.join(' und ')} ${names.length > 1 ? 'starten' : 'startet'} als Absolvent${names.length > 1 ? 'en' : ''} auf der Tour.`;
  addNews(txt, 'good');
  if (summary) summary.events.push(txt);
}

/* ---------------- Wöchentlicher Ablauf ---------------- */
function brandWeek(T, ev, userIn) {
  const B = brand(), wk = weekNo(ev.kw);
  B.shows = (B.shows || []).filter(s => s.until >= wk);
  if (B.lastWk === wk) return;
  const first = B.lastWk == null;
  B.lastWk = wk;
  if (first) B.accWk = wk;
  const spike = userIn && T.winner === 0 ? (EV[T.type] && EV[T.type].major ? 4 : 2) : 1;
  const m = merchWeek(spike), s = sigWeek(spike), a = acadWeek();
  B.acc.merch += m; B.acc.sig += s; B.acc.acad += a;
  // alle 4 Wochen abrechnen
  if (wk - B.accWk >= 4) brandFlush();
  // Showkampf-Anfragen
  if (!S.ended && popOf() >= 8 && B.shows.length < 2 && R.chance(0.16 * brandReach() * (0.5 + popOf() / 100))) {
    B.shows.push(makeShow());
    if (mgrOf()) addMail({ type: 'info', from: mgrOf().n, subject: 'Anfrage für einen Showkampf', body: `Hallo ${U().name.split(' ')[0]},\n\nich habe eine Anfrage für dich: ${B.shows[B.shows.length - 1].n}, Gage ${money(B.shows[B.shows.length - 1].fee)}. Denk an deine Frische – du findest alles unter Profi → Eigene Marke.\n\n${mgrOf().n}` });
  }
}
function brandFlush() {
  const B = brand(), c = B.acc;
  if (c.merch) { book('Merch-Verkäufe (4 Wochen)', c.merch); B.ys.merch += c.merch; }
  if (c.sig) { book(`Signature-Darts „${B.sig ? B.sig.name : ''}“ (4 Wochen)`, c.sig); B.ys.sig += c.sig; }
  if (c.acad) { book(`Akademie ${c.acad >= 0 ? 'Überschuss' : 'Betriebskosten'} (4 Wochen)`, c.acad); B.ys.acad += c.acad; }
  if (c.comm) { const m = mgrOf(); book(`Provision ${m ? m.role : 'Manager'} (4 Wochen)`, -c.comm); }
  B.acc = { merch: 0, sig: 0, acad: 0, comm: 0 }; B.accWk = B.lastWk;
}
function brandSeasonEnd(summary) {
  const B = S.brand; if (!B) return;
  brandFlush();
  const y = B.ys, tot = (y.show || 0) + (y.merch || 0) + (y.sig || 0) + (y.acad || 0);
  if (tot) summary.events.push(`Eigene Marke: ${money(tot)} eingenommen (Showkämpfe ${money(y.show)}, Merch ${money(y.merch)}, Darts ${money(y.sig)}, Akademie ${money(y.acad)})${y.comm ? `, davon ${money(y.comm)} Provision an den Manager` : ''}.`);
  acadGraduates(summary);
  B.shows = [];
}

/* ---------------- Oberfläche ---------------- */
function brandRowHTML() {
  const B = S.brand || {};
  const n = (B.shows || []).length;
  return `<button class="rowbtn brandbtn" onclick="TAB='brand';renderHub()">${ic('trophy', 18)}<span>Eigene Marke</span><small>${n ? n + ' Showkampf-Anfrage' + (n > 1 ? 'n' : '') : 'Manager · Shows · Merch · Akademie'}</small></button>`;
}
function brandHomeHTML() {
  const B = S.brand; if (!B || !B.shows || !B.shows.length || S.ended) return '';
  return `<button class="rowbtn brandbtn hl" style="margin-top:12px" onclick="TAB='brand';renderHub()">${ic('mic', 18)}<span>Showkampf-Anfrage</span><small>${esc(B.shows[0].n)} · ${money(B.shows[0].fee)}</small></button>`;
}
function hubBrand() {
  const B = brand(), m = mgrOf(), pop = popOf(), Pr = typeof pro === 'function' ? pro() : null;
  const y = B.ys, tot = y.show + y.merch + y.sig + y.acad + B.acc.merch + B.acc.sig + B.acc.acad;
  let h = `<div class="pagehead" style="padding:0;margin-bottom:8px"><button class="iconbtn" onclick="TAB='pro';renderHub()">${ic('back')}</button><div class="t"><span class="kicker">Profi</span><h1>Eigene Marke</h1></div></div>
    <div class="statline"><div><b>${Math.round(pop)}</b><span>Popularität</span></div><div><b>${shortMoney(tot)}</b><span>Marke ${seasonYear()}</span></div><div><b>${Pr && !S.ended ? Math.round(Pr.fresh) + ' %' : '–'}</b><span>Frische</span></div></div>`;
  // Manager
  h += `<div class="sec">Manager</div>`;
  h += m ? `<div class="card coachcard"><div class="cc-top"><div class="mail-av" style="background:hsl(${hueOf(m.n)},30%,30%)">${esc(initials(m.n))}</div><div><b>${esc(m.n)}</b><small>${esc(m.role)} · ${Math.round(m.cut * 100)} % Provision · seit ${B.mgr.since}</small></div><button class="btn sm" onclick="fireMgr()">Trennen</button></div>
      <p class="hint">Sponsorenverträge +${Math.round((m.boost - 1) * 100)} %, mehr Angebote und Showkämpfe. Provision ${seasonYear()}: ${money(y.comm)} · gesamt ${money(B.comm)}.</p></div>`
    : `<div class="list wrapl">${MANAGERS.map(x => `<div class="li"><div class="nmc"><b>${esc(x.n)} · ${esc(x.role)}</b><small>${esc(x.d)}${x.need ? ' Ab Popularität ' + x.need + '.' : ''}</small></div><button class="btn sm" ${pop < x.need ? 'disabled' : ''} onclick="hireMgr('${x.id}')">${Math.round(x.cut * 100)} %</button></div>`).join('')}</div>
      <p class="hint">Ein Manager verhandelt deine Sponsorenverträge und Showkämpfe und kassiert dafür einen Anteil an Gagen, Prämien und Verkäufen.</p>`;
  // Showkämpfe
  h += `<div class="sec">Showkämpfe<span>${B.showN || 0} bestritten</span></div>`;
  h += S.ended ? '<p class="hint">Nach dem Karriereende gibt es keine Showkämpfe mehr.</p>'
    : B.shows.length ? `<div class="list wrapl">${B.shows.map(showHTML).join('')}</div><p class="hint">„Auftreten“ bringt die Gage sofort. „Live spielen“: du spielst den Showkampf am Board – ein Sieg bringt 50 % extra. Beides kostet Frische.</p>`
    : `<p class="hint">Gerade keine Anfragen. Je bekannter du bist${m ? '' : ' und mit Manager'}, desto öfter wirst du für Galas und Events gebucht.</p>`;
  // Merch
  const nx = MERCH[B.merch];
  h += `<div class="sec">Merch</div><div class="card wrapl">${B.merch ? `<b>${esc(MERCH[B.merch - 1].n)}</b><p class="hint nomt">Etwa ${money(merchWeek(1))} pro Woche – nach Titeln verkaufst du ein Vielfaches. ${seasonYear()}: ${money(y.merch + B.acc.merch)}.</p>` : '<p class="hint nomt">Noch keine Fanartikel.</p>'}
    ${nx ? `<div class="li"><div class="nmc"><b>${esc(nx.n)}</b><small>${esc(nx.d)}${pop < nx.need ? ' Ab Popularität ' + nx.need + '.' : ''}</small></div><button class="btn sm" ${pop < nx.need ? 'disabled' : ''} onclick="buyMerch()">${money(nx.cost)}</button></div>` : ''}</div>`;
  // Signature-Darts
  const sg = B.sig;
  h += `<div class="sec">Signature-Darts</div><div class="card wrapl">${sg ? `<b>„${esc(sg.name)}“</b><p class="hint nomt">${sg.live ? `Im Handel${sg.partner ? ' mit ' + esc(sg.partner) : ''} · etwa ${money(sigWeek(1))} pro Woche · ${seasonYear()}: ${money(y.sig + B.acc.sig)}` : `In Entwicklung – Marktstart in ${Math.max(1, sg.ready - bwk())} Woche${sg.ready - bwk() === 1 ? '' : 'n'}`}.</p>`
    : `<div class="li"><div class="nmc"><b>Eigene Darts „${esc(sigName())}“</b><small>${typeof activeSponsor === 'function' && activeSponsor('darts') ? 'Mit deinem Ausrüster günstiger und mit mehr Umsatz.' : 'Ohne Ausrüster entwickelst du sie allein (teurer).'} Ab Popularität 25.</small></div><button class="btn sm" ${pop < 25 ? 'disabled' : ''} onclick="startSig()">${money(sigCost())}</button></div>`}</div>`;
  // Akademie
  const A = B.acad, an = ACAD[A ? A.lvl : 0];
  h += `<div class="sec">Akademie</div><div class="card wrapl">${A ? `<b>${esc(acadName())}</b><small class="mut"> · ${esc(A.city)} seit ${A.since}</small>
      <div class="statline" style="margin-top:10px"><div><b>${A.students}</b><span>Schüler</span></div><div><b>${Math.round(A.rep)}</b><span>Ansehen</span></div><div><b>${A.grads.length}</b><span>Absolventen</span></div></div>
      <p class="hint">Pro Woche etwa ${money(A.students * 70 - ACAD[A.lvl - 1].run)} (Kursgebühren minus Betrieb). Jedes Saisonende ${ACAD[A.lvl - 1].grads === 1 ? 'startet ein Absolvent' : 'starten ' + ACAD[A.lvl - 1].grads + ' Absolventen'} auf der Tour – ihre Erfolge steigern das Ansehen.</p>
      ${A.grads.length ? `<div class="list">${A.grads.slice(-5).reverse().map(id => { const p = P(id); return p ? `<div class="li" onclick="showProfile(${id})"><span class="fl">${flagOf(p.country)}</span><div class="nmc"><b>${esc(p.name)}</b><small>Jahrgang ${p.acad} · ${p.age} J. · Ø ${f1(displayAvg(p))}${p.card ? ' · Tour Card' : ''}${p.titles ? ' · ' + p.titles + ' Titel' : ''}${p.retired ? ' · aufgehört' : ''}</small></div></div>` : ''; }).join('')}</div>` : ''}`
    : '<p class="hint nomt">Gründe deine eigene Darts-Schule: dauerhafte Einnahmen, mehr Ansehen und jedes Jahr Talente, die du auf ihrem Weg verfolgst – auch nach deinem Karriereende.</p>'}
    ${an ? `<div class="li"><div class="nmc"><b>${A ? 'Ausbau: ' : ''}${esc(an.n)}</b><small>Bis ${an.cap} Schüler · Betrieb ${money(an.run)}/Woche${!A ? ' · ab Popularität 30' : ''}</small></div><button class="btn sm" ${!A && pop < 30 ? 'disabled' : ''} onclick="buildAcad()">${money(an.cost)}</button></div>` : ''}</div>`;
  return h;
}

if (typeof ACHIEVEMENTS !== 'undefined') ACHIEVEMENTS.push(
  { id: 'brand_show', t: 'Showtime', d: 'Bestreite 10 Showkämpfe', c: s => !!(s.brand && s.brand.showN >= 10) },
  { id: 'brand_sig', t: 'Mein eigener Pfeil', d: 'Bring eigene Signature-Darts auf den Markt', c: s => !!(s.brand && s.brand.sig && s.brand.sig.live) },
  { id: 'brand_acad', t: 'Schulgründer', d: 'Eröffne deine eigene Darts-Akademie', c: s => !!(s.brand && s.brand.acad) },
  { id: 'brand_grad', t: 'Talentschmiede', d: 'Ein Absolvent deiner Akademie holt die Tour Card', c: s => !!(s.brand && s.brand.acad && Object.keys(s.brand.acad.ms || {}).some(k => k.endsWith('c'))) },
);
