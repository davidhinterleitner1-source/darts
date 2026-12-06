/* ============================================================
   DARTS – Profi-Leben (Karriere vertiefen)
   Form & Frische · echtes Training zählt · Coach · Trainingslager ·
   Verletzungen & Formkrisen · Turnierplanung · Ausrüstung ·
   Pressekonferenzen · Social-Media-Feed · Karriere-Vision · Hall of Fame
   ============================================================ */

/* ---------------- Zustand ---------------- */
function pro() {
  if (!S) return null;
  if (!S.pro) S.pro = { form: 0, fresh: 90, inj: null, crisis: null, coach: null, equip: {}, camp: null, trainSync: Date.now(), trainDays: {},
    feed: [], press: {}, vision: null, visionDone: [], visionFail: 0, rest: {}, lastWk: null, playedWk: null, evMatches: 0, lossRun: 0, winRun: 0,
    postWk: null, sessions: 0, camps: 0, injuries: 0, crises: 0, pressN: 0, posts: 0 };
  return S.pro;
}
function wkNow() { return weekNo(curKw()); }
function clampForm(x) { return +clamp(x, -10, 10).toFixed(2); }
// positiver Zuwachs wird oben flacher
function formAdd(d) {
  const P = pro(); if (!P) return 0;
  const old = P.form;
  const eff = d > 0 ? d * (1 - Math.max(0, old) / 13) : d * (1 - Math.max(0, -old) / 14);
  P.form = clampForm(old + eff);
  return P.form - old;
}
function formLabel(f = pro().form) {
  const P = pro();
  if (P.crisis) return 'Formkrise';
  return f >= 6 ? 'Topform' : f >= 2.5 ? 'Gute Form' : f > -2.5 ? 'Normale Form' : f > -6 ? 'Formtief' : 'Absolutes Formtief';
}
function freshMalus(x) { return Math.max(0, 55 - x) / 55 * 0.035; }
// Kurzinfo für Turnierkarten: Frische und was sie kostet
function freshNoteHTML(play) {
  const P = S && S.pro; if (!P || S.ended) return '';
  const m = freshMalus(P.fresh), lo = P.fresh < 35;
  if (!m && !play) return '';
  return `<div class="freshnote ${lo ? 'bad' : m ? 'warn' : ''}"><i class="fbar sm"><em style="width:${P.fresh}%"></em></i><span><b>Frische ${Math.round(P.fresh)} %</b> · ${m ? `${freshLabel(P.fresh)}: Gegner ca. ${f1(m * 100).replace('.', ',')} % stärker${lo ? ', erhöhtes Verletzungsrisiko' : ''}` : freshLabel(P.fresh)}</span></div>`;
}
function freshLabel(x) { return x >= 75 ? 'Ausgeruht' : x >= 50 ? 'Frisch' : x >= 30 ? 'Müde' : 'Erschöpft'; }

/* ---------------- Ausrüstung ---------------- */
const EQUIP = {
  darts: { t: 'Darts', items: [
    { id: 'std', n: 'Standard-Darts 22 g', p: 0, d: 'Solide Einsteiger-Darts.' },
    { id: 'pro', n: 'Profi-Darts 90 % Wolfram', p: 380, d: 'Schlanker Barrel, besserer Grip: Gegner spielen 1 % schwächer gegen dich.', edge: 0.01 },
    { id: 'sig', n: 'Signature-Darts nach Maß', p: 1400, d: 'Auf deinen Wurf abgestimmt: Gegner spielen 2 % schwächer gegen dich.', edge: 0.02 }] },
  board: { t: 'Trainingsplatz', items: [
    { id: 'std', n: 'Einfaches Heimboard', p: 0, d: 'Ein Board an der Wand.' },
    { id: 'pro', n: 'Turnierboard mit Ringlicht', p: 450, d: 'Training bringt 25 % mehr Form.', train: 1.25 },
    { id: 'arena', n: 'Trainingsraum mit Bühnen-Setup', p: 2600, d: 'Training bringt 50 % mehr Form, Formkrisen werden seltener.', train: 1.5, mental: 0.8 }] },
  fit: { t: 'Fitness', items: [
    { id: 'none', n: 'Kein Programm', p: 0, d: '' },
    { id: 'phys', n: 'Fitness- und Physio-Programm', p: 950, d: 'Du erholst dich 40 % schneller, Turniere schlauchen weniger, Verletzungen werden seltener.', rec: 1.4, tire: 0.8, inj: 0.6 }] },
  mental: { t: 'Mentaltraining', items: [
    { id: 'none', n: 'Kein Mentaltraining', p: 0, d: '' },
    { id: 'mind', n: 'Mentaltrainer (10 Sitzungen)', p: 750, d: 'Formkrisen halb so oft und kürzer, Pressekonferenzen wirken stärker.', mental: 0.5, press: 1.5 }] },
  outfit: { t: 'Auftritt', items: [
    { id: 'std', n: 'Standard-Trikot', p: 0, d: '' },
    { id: 'stage', n: 'Bühnen-Outfit mit eigenem Logo', p: 350, d: 'Popularität wächst 15 % schneller.', pop: 1.15 }] },
};
function equipOf(cat) {
  const P = pro(), C = EQUIP[cat];
  let id = (P.equip || {})[cat] || C.items[0].id;
  if (cat === 'darts' && id === 'std' && typeof activeSponsor === 'function' && activeSponsor('darts')) id = 'pro';
  return C.items.find(i => i.id === id) || C.items[0];
}
function eq(key, def = 1) { let v = def; for (const c of Object.keys(EQUIP)) { const it = equipOf(c); if (it[key] != null) v = key === 'edge' ? v + it[key] : v * it[key]; } return v; }
function buyEquip(cat, id) {
  const P = pro(), it = EQUIP[cat].items.find(i => i.id === id);
  if (!it) return;
  P.owned = P.owned || {};
  const key = cat + ':' + id;
  if (!P.owned[key] && it.p) {
    if (S.money < it.p) return toast(`Dafür fehlen dir ${money(it.p - S.money)}`);
    book(`Ausrüstung: ${it.n}`, -it.p);
    P.owned[key] = true;
    feedPost({ k: 'me', text: R.pick([`Neues Material ist da: ${it.n}. Jetzt wird trainiert!`, `Upgrade: ${it.n}. Mal sehen, was das bringt.`]) });
  }
  P.equip[cat] = id;
  save(); toast(`${it.n} ausgewählt`); renderHub();
}

/* ---------------- Coach ---------------- */
const COACHES = [
  { id: 'club', n: 'Uwe Kessler', role: 'Vereinstrainer', fee: 150, mult: 1.3, wk: 0.15, d: 'Ruhiger Typ aus dem Verein. Training bringt 30 % mehr Form.' },
  { id: 'expro', n: 'Dean Harlow', role: 'Ex-Profi', fee: 700, mult: 1.6, wk: 0.3, crisis: 0.7, press: 1.3, d: 'War selbst auf der Tour. 60 % mehr Form aus dem Training, kürzere Krisen, hilft vor der Presse.' },
  { id: 'elite', n: 'Pieter Aalderink', role: 'Top-Coach', fee: 2200, mult: 2, wk: 0.5, crisis: 0.5, press: 1.5, inj: 0.8, d: 'Betreut Weltklasse-Spieler. Doppelte Form aus dem Training, Krisen halb so lang, Belastungssteuerung gegen Verletzungen.' },
];
function coachOf() { const P = pro(); return P && P.coach ? COACHES.find(c => c.id === P.coach.id) || null : null; }
function hireCoach(id) {
  const c = COACHES.find(x => x.id === id), P = pro();
  if (S.money < c.fee * 4) return toast(`Für ${c.n} brauchst du mindestens ${money(c.fee * 4)} auf dem Konto`);
  P.coach = { id, since: seasonYear(), kw: curKw() };
  addNews(`${c.n} (${c.role}) ist dein neuer Coach.`, 'good');
  feedPost({ k: 'me', text: `Neues Kapitel: Ab sofort arbeite ich mit ${c.n} zusammen. Lasst uns angreifen!` });
  save(); closeModal(); renderHub();
}
function fireCoach() {
  const c = coachOf(); if (!c) return;
  pro().coach = null; addNews(`Trennung von Coach ${c.n}.`, 'info');
  save(); renderHub();
}
function coachTip() {
  const c = coachOf();
  let w = null;
  try { if (typeof weaknessList === 'function' && APP && APP.main != null) w = weaknessList(APP.main).find(x => x.t === 'weak'); } catch (e) { }
  const P = pro();
  if (P.inj && wkNow() < P.inj.until) return { t: 'Erst einmal gesund werden. Leichtes Training ja, Turniere nein.' };
  if (P.fresh < 35) return { t: 'Du bist platt. Lass das nächste Turnier aus – ausgeruht gewinnst du mehr.' };
  if (P.crisis) return { t: 'Kopf frei kriegen: kurze, gezielte Einheiten und ein paar Siege, dann kommt das Selbstvertrauen zurück.', a: ['Scoring-Training', "trainSetup('scoring')"] };
  if (w) return { t: w.x, a: w.a };
  return { t: c ? 'Bleib dran: zwei, drei gute Einheiten pro Woche halten dich in Form.' : 'Trainiere regelmäßig – jede Einheit in der App zählt für deine Karriere-Form.', a: ['Training', "go('train')"] };
}

/* ---------------- Echtes Training → Karriere-Form ---------------- */
function goodSession(g, v) {
  if (typeof PLAN_TARGETS === 'undefined' || !PLAN_TARGETS[g] || typeof planLevel !== 'function') return false;
  const t = PLAN_TARGETS[g][planLevel(APP.main)];
  return TRAININGS[g].better === 'low' ? v <= t : v >= t;
}
function proSync() {
  const P = pro(); if (!P || S.ended || typeof APP === 'undefined' || APP.main == null) return null;
  const recs = APP.records[APP.main] || {}, fresh = [];
  for (const [g, r] of Object.entries(recs)) for (const h of r.hist || []) if (h.at && h.at > P.trainSync) fresh.push({ g, v: h.v, at: h.at });
  if (!fresh.length) return null;
  fresh.sort((a, b) => a.at - b.at);
  const c = coachOf(), mult = (c ? c.mult : 1) * eq('train');
  let gain = 0, n = 0, good = 0, campN = 0;
  for (const s of fresh) {
    const day = ymd(new Date(s.at));
    P.trainDays[day] = (P.trainDays[day] || 0) + 1;
    P.trainSync = Math.max(P.trainSync, s.at);
    if (P.trainDays[day] > 4) continue; // mehr als 4 Einheiten am Tag bringen nichts mehr
    const ok = goodSession(s.g, s.v);
    if (ok) good++;
    gain += formAdd(0.45 * mult * (ok ? 1.8 : 1));
    n++; P.sessions++;
    if (P.camp && s.at >= P.camp.start && s.at <= P.camp.until) { P.camp.done++; campN++; }
  }
  const days = Object.keys(P.trainDays).sort(); while (days.length > 21) delete P.trainDays[days.shift()];
  let msg = n ? `Training erkannt<b>${n} Einheit${n > 1 ? 'en' : ''}${good ? ` (${good} richtig gut)` : ''} · Form ${gain >= 0 ? '+' : ''}${gain.toFixed(1).replace('.', ',')}</b>` : null;
  const campMsg = campCheck();
  save();
  return [msg, campMsg].filter(Boolean);
}

/* ---------------- Trainingslager ---------------- */
const CAMPS = [
  { id: 'short', n: 'Wochenend-Camp', p: 900, need: 3, days: 4, form: 3, fresh: 10, d: '3 Trainingseinheiten in 4 Tagen. Danach +3 Form und erholt.' },
  { id: 'intense', n: 'Intensiv-Camp im Süden', p: 3200, need: 6, days: 10, form: 6, fresh: 30, crisis: true, d: '6 Einheiten in 10 Tagen mit Profi-Betreuung. +6 Form, viel Erholung, beendet eine Formkrise.' },
];
function bookCamp(id) {
  const c = CAMPS.find(x => x.id === id), P = pro();
  if (P.camp) return toast('Es läuft bereits ein Trainingslager');
  if (S.money < c.p) return toast(`Dafür fehlen dir ${money(c.p - S.money)}`);
  book(`Trainingslager: ${c.n}`, -c.p);
  P.camp = { id, start: Date.now(), until: Date.now() + c.days * 86400000, done: 0, need: c.need };
  addNews(`Trainingslager gebucht: ${c.n}.`, 'info');
  feedPost({ k: 'me', text: R.pick(['Koffer gepackt – ab ins Trainingslager. Wir sehen uns stärker wieder.', 'Trainingslager! Die nächsten Tage gibt es nur Board, Doppel und Schlaf.']) });
  save(); closeModal(); renderHub();
  toast(`Trainingslager läuft: ${c.need} Einheiten in ${c.days} Tagen`);
}
function campCheck() {
  const P = pro(); if (!P.camp) return null;
  const c = CAMPS.find(x => x.id === P.camp.id);
  if (P.camp.done >= P.camp.need) {
    const g = formAdd(c.form * (coachOf() ? 1.15 : 1));
    P.fresh = clamp(P.fresh + c.fresh, 0, 100);
    if (c.crisis && P.crisis) { P.crisis = null; P.crisisEnd = wkNow(); addNews('Das Trainingslager hat geholfen: Die Formkrise ist vorbei.', 'good'); }
    P.camp = null; P.camps++;
    addNews(`Trainingslager abgeschlossen (${c.n}): Form +${g.toFixed(1)}.`, 'good');
    feedPost({ k: 'me', text: 'Trainingslager erledigt. Ich fühl mich bereit wie lange nicht.' });
    return `Trainingslager geschafft<b>Form +${g.toFixed(1).replace('.', ',')}</b>`;
  }
  if (Date.now() > P.camp.until) {
    const part = P.camp.done / P.camp.need;
    const g = formAdd(c.form * part * 0.5);
    P.camp = null;
    addNews(`Trainingslager nur zum Teil absolviert – Form +${g.toFixed(1)}.`, 'bad');
    return `Trainingslager abgelaufen<b>nur ${Math.round(part * 100)} % geschafft</b>`;
  }
  return null;
}

/* ---------------- Matchvorteil ---------------- */
// Faktor auf den Average deines Gegners in Karriere-Matches
function proEdge() {
  const P = S && S.pro; if (!P || S.ended) return 1;
  let f = 1 - P.form * 0.005 - eq('edge', 0);
  if (P.inj && wkNow() < (P.inj.hurt || 0)) f += 0.025;
  f += freshMalus(P.fresh); // müde: Gegner spielen gegen dich stärker (ab unter 55 % spürbar)
  return +clamp(f, 0.9, 1.1).toFixed(4);
}
function edgeText() {
  const e = proEdge(), d = (1 - e) * 100;
  if (Math.abs(d) < 0.3) return 'Ausgeglichen – deine Form wirkt sich nicht aus.';
  return d > 0 ? `Gegner spielen gegen dich etwa ${f1(d).replace('.', ',')} % schwächer.` : `Gegner spielen gegen dich etwa ${f1(-d).replace('.', ',')} % stärker.`;
}
function proPopMult() { return S && S.pro ? eq('pop') : 1; }

/* ---------------- Verletzungen ---------------- */
const INJURIES = [
  ['Zerrung im Wurfarm', 1], ['Entzündung im Ellbogen', 2], ['Rückenprobleme', 2], ['Verletzung am Wurffinger', 1],
  ['Schulterverletzung', 3], ['Sehnenreizung im Handgelenk', 2], ['Hexenschuss', 1], ['Grippe', 1],
];
function injuryRisk() {
  const P = pro(), c = coachOf();
  const r = 0.006 + Math.max(0, 45 - P.fresh) / 45 * 0.16;
  return clamp(r * eq('inj') * (c && c.inj ? c.inj : 1), 0, 0.3);
}
function injure() {
  const P = pro(), [n, base] = R.pick(INJURIES);
  const roll = Math.random() + (P.fresh < 20 ? 0.2 : 0);
  const sev = base === 3 || roll > 0.9 ? 3 : base === 2 || roll > 0.6 ? 2 : 1;
  const out = sev === 1 ? 0 : sev === 2 ? R.int(2, 4) : R.int(5, 9);
  const wk = wkNow();
  P.inj = { n, sev, until: wk + 1 + out, hurt: wk + 1 + out + (sev === 1 ? 3 : 2), y: seasonYear(), kw: curKw() };
  P.injuries++;
  if (sev > 1) P.injWk = P.inj.until;
  const cost = [0, 300, 1500, 4200][sev];
  book(`Behandlung: ${n}`, -cost);
  formAdd(-[0, 1.5, 3, 5][sev]);
  const txt = sev === 1 ? `${n} – du spielst angeschlagen weiter (3 Wochen etwas schwächer).` : `${n}: ${out} Wochen Pause.`;
  addNews(`Verletzung! ${txt}`, 'bad');
  addMail({ type: 'info', from: 'Tour-Medizin', subject: sev === 1 ? `Befund: ${n}` : `Zwangspause: ${n}`, body: `Hallo ${U().name.split(' ')[0]},\n\nnach der Untersuchung steht fest: ${n}.\n\n${sev === 1 ? 'Du kannst weiterspielen, wirst aber die nächsten Wochen nicht bei 100 % sein. Gönn dir Pausen.' : `Du darfst ${out} Wochen nicht antreten. In der Zeit laufen die Turniere ohne dich – Ranglistenpunkte gehen verloren, aber Training in der App ist erlaubt und hilft beim Comeback.`}\n\nBehandlungskosten: ${money(cost)}.\n\nGute Besserung!\nDas medizinische Team` });
  feedPost({ k: 'media', a: R.pick(MEDIA_OUTLETS), text: sev === 1 ? `${U().name} spielt trotz Beschwerden (${n}) weiter – wie fit ist der Körper wirklich?` : `Bittere Nachricht: ${U().name} fällt mit ${n} rund ${out} Wochen aus.` });
  return P.inj;
}
function proOut(ev) { const P = S && S.pro; return !!(P && P.inj && ev && weekNo(ev.kw) < P.inj.until); }
function proOutText() { const P = pro(); return `Verletzt (${P.inj.n}) – du darfst noch ${P.inj.until - wkNow()} Woche${P.inj.until - wkNow() === 1 ? '' : 'n'} nicht antreten.`; }

/* ---------------- Formkrise ---------------- */
function startCrisis(why) {
  const P = pro(), c = coachOf();
  if (P.crisis) return;
  const wks = Math.max(2, Math.round(R.int(3, 6) * (c && c.crisis ? c.crisis : 1) * (eq('mental') < 1 ? 0.75 : 1)));
  P.crisis = { from: wkNow(), until: wkNow() + wks, why };
  P.crises++;
  formAdd(-2);
  addNews(`Formkrise: ${why}`, 'bad');
  feedPost({ k: 'fan', text: R.pick([`Was ist nur los mit ${U().name.split(' ')[0]}? Da passt gerade gar nichts.`, `Kopf hoch ${U().name.split(' ')[0]}, das wird wieder!`, `${U().name} steckt in der Krise. Zeit für eine Pause?`]) });
}
function endCrisis(text) { const P = pro(); if (!P.crisis) return; P.crisis = null; P.crisisEnd = wkNow(); addNews(text, 'good'); }

/* ---------------- Nach jedem eigenen Match ---------------- */
function proAfterMatch(M, kind, oppId) {
  const P = pro(); if (!P || S.ended) return;
  const st = M.stats[0], won = M.winner === 0, T = S.activeTour, tv = T && isTv(T.type);
  const avg = statAvg(st), ref = S.recentAvgs.length > 3 ? S.recentAvgs.slice(-11, -1).reduce((a, b) => a + b, 0) / Math.min(10, S.recentAvgs.length - 1) : avg;
  P.evMatches = (P.evMatches || 0) + 1;
  if (won) {
    formAdd(tv ? 0.8 : 0.45); P.lossRun = 0; P.winRun = (P.winRun || 0) + 1;
    if (P.crisis && P.winRun >= 2) endCrisis('Zwei Siege am Stück – die Formkrise ist überwunden!');
  } else {
    const myRk = oom(U()) > 0 ? rankOf(0) : 300, oRk = oppId != null ? rankOf(oppId) : 300;
    formAdd(oRk + 20 < myRk ? -0.15 : -0.35); P.winRun = 0; P.lossRun = (P.lossRun || 0) + 1;
    const cool = P.crisisEnd == null || wkNow() - P.crisisEnd >= 10;
    if (P.lossRun >= 6 && P.form < 0 && cool && !P.crisis && R.chance(0.6)) startCrisis(`${P.lossRun} Niederlagen in Folge.`);
  }
  if (st.darts >= 9 && avg >= ref + 6) formAdd(0.4);
  if (st.darts >= 9 && avg <= ref - 8) formAdd(-0.3);
  // Social Media
  const o = oppId != null ? P_(oppId) : null, sur = o ? o.name.split(' ').slice(-1)[0] : '';
  const me = U().name.split(' ')[0];
  if (st.nine) feedPost({ k: 'tour', text: `NEUN-DARTER von ${U().name}! Perfektion auf der Tour.`, boost: 6 });
  else if (st.hiCo >= 150) feedPost({ k: 'fan', text: R.pick([`${st.hiCo} Checkout von ${me}! Ich hab Gänsehaut.`, `Habt ihr das ${st.hiCo}er Finish gesehen?! Wahnsinn.`]), boost: 2 });
  else if ((st.s180 || 0) >= 4) feedPost({ k: 'fan', text: `${st.s180} × 180 in einem Match – ${me} ist heute nicht zu stoppen.`, boost: 1.5 });
  else if (tv && R.chance(0.6)) feedPost({ k: 'fan', text: won ? R.pick([`Was für ein Auftritt von ${me}! Ø ${f1(avg)} gegen ${sur}.`, `${me} zieht weiter – genau so!`, `Die Halle steht Kopf. Sieg für ${me}!`]) : R.pick([`Schade ${me}, heute hat ${sur} einfach besser getroffen.`, `Bitter. Kopf hoch, ${me}!`, `${sur} war zu stark. Nächstes Mal!`]) });
  else if (R.chance(0.22)) feedPost({ k: 'fan', text: won ? R.pick([`Wieder ein Sieg für ${me}.`, `${me} in Form – das macht Spaß!`, `Ø ${f1(avg)} – ${me} liefert.`]) : R.pick([`Heute nicht dein Tag, ${me}.`, `Knapp daneben ist auch vorbei. Weiter geht's, ${me}!`]) });
  // Rivalen melden sich zu Wort
  const rv = oppId != null && typeof rivalOf === 'function' ? rivalOf(oppId) : null;
  if (rv && rv.heat >= 40 && R.chance(0.55)) feedPost({ k: 'rival', id: oppId, text: won ? R.pick([`Glückwunsch an ${me}. Wir sehen uns wieder.`, 'Heute nicht. Aber die Saison ist lang.', 'Ein Sieg macht noch keinen Champion.']) : R.pick([`Danke für das Match, ${me}. Ergebnis wie erwartet.`, 'Der Ton vorher war laut. Das Board hat geantwortet.', `Nächstes Mal bringst du besser mehr mit, ${me}.`]) });
}
function P_(id) { return P(id); }

/* ---------------- Wochen-Takt (nach jedem Turnier im Kalender) ---------------- */
function proWeek(T, ev, userIn) {
  const P = pro(); if (!P || S.ended) return;
  const wk = weekNo(ev.kw), type = T.type || ev.type;
  if (P.lastWk == null) P.lastWk = wk;
  if (userIn) {
    const c = coachOf();
    let cost = 4 + Math.max(0, (ev.days || 1) - 1) * 2.5 + (isTv(type) ? 2 : 0) + (P.evMatches || 0) * 0.9;
    const tp = typeof travelPlan === 'function' ? travelPlan(ev) : null;
    if (tp && tp.km && !tp.sameTrip) cost += Math.min(5, tp.km / 900);
    P.fresh = +clamp(P.fresh - cost * eq('tire'), 0, 100).toFixed(1);
    P.playedWk = wk;
    if (R.chance(injuryRisk() * (1 + (P.evMatches || 0) * 0.1)) && !(P.inj && wk < P.inj.hurt)) injure();
    // Turnier-Ergebnis im Feed
    const mine = S.history.find(x => x.season === S.season && x.name === T.name);
    if (mine && type !== 'pl' && EV[type]) {
      const out = R.pick(MEDIA_OUTLETS);
      if (mine.res === 'Sieger' && P.injWk && wk - P.injWk <= 12) P.cbTitle = true;
      if (mine.res === 'Sieger') feedPost({ k: 'media', a: out, text: `${U().name} gewinnt ${T.name}! ${EV[type].major ? 'Ein Major-Titel – der größte Moment der Karriere?' : 'Starke Woche auf der Tour.'}`, boost: EV[type].major ? 5 : 2 });
      else if (mine.res === 'Finalist' && isTv(type)) feedPost({ k: 'media', a: out, text: `Finale verloren, aber Herzen gewonnen: ${U().name} wird Zweiter bei ${T.name}.`, boost: 1.5 });
      else if (EV[type].major) feedPost({ k: 'media', a: out, text: `${T.name}: Für ${U().name} ist in der Runde „${mine.res}“ Schluss.` });
      const main = typeof activeSponsor === 'function' ? activeSponsor('main') : null;
      if (main && mine.res === 'Sieger') feedPost({ k: 'sponsor', a: main.name, text: `Wir gratulieren unserem Spieler ${U().name} zum Titel bei ${T.name}!` });
    }
  } else if (EV[type] && EV[type].major && ev.winner != null && ev.winner !== 0 && P_(ev.winner)) {
    feedPost({ k: 'media', a: R.pick(MEDIA_OUTLETS), text: `${P_(ev.winner).name} gewinnt ${T.name || ev.name}.` });
  }
  P.evMatches = 0;
  let steps = 0;
  while (P.lastWk < wk && steps < 12) {
    const w = P.lastWk; steps++;
    if (P.playedWk !== w) P.fresh = +clamp(P.fresh + 15 * eq('rec'), 0, 100).toFixed(1);
    const c = coachOf();
    if (c) {
      if (S.money < c.fee) { P.coach = null; addNews(`${c.n} hat dich verlassen – du konntest ihn nicht mehr bezahlen.`, 'bad'); }
      else { book(`Coach ${c.n}`, -c.fee); formAdd(c.wk); }
    }
    const target = P.crisis ? -6 : 0;
    P.form = clampForm(P.form + (target - P.form) * 0.1);
    if (P.crisis && w + 1 >= P.crisis.until) endCrisis('Die Formkrise ist vorbei – es geht wieder bergauf.');
    if (!P.crisis && P.form < -2 && P.fresh < 40 && (P.crisisEnd == null || w - P.crisisEnd >= 10) && R.chance(0.05 * eq('mental'))) startCrisis('Müde, verunsichert, die Doppel wollen nicht.');
    P.lastWk++;
  }
  if (P.lastWk < wk) P.lastWk = wk;
  if (P.inj && wk >= P.inj.hurt) { addNews(`${P.inj.n} ist ausgeheilt.`, 'good'); P.inj = null; }
  else if (P.inj && wk === P.inj.until && P.inj.sev > 1) { addNews(`Comeback: Nach ${P.inj.n} bist du wieder spielberechtigt.`, 'good'); feedPost({ k: 'me', text: 'Ich bin zurück! Danke für all eure Nachrichten.' }); }
  if (P.camp) campCheck();
  visionCheck();
}

/* ---------------- Turnierplanung (Pausen) ---------------- */
function restKey(ev) { return S.season + ':' + S.calendar.indexOf(ev); }
function proRest(ev) { const P = S && S.pro; return !!(P && ev && P.rest[restKey(ev)]); }
function toggleRest(idx) {
  const P = pro(), ev = S.calendar[idx]; if (!ev) return;
  const k = restKey(ev);
  if (P.rest[k]) delete P.rest[k]; else P.rest[k] = 1;
  for (const key of Object.keys(P.rest)) if (+key.split(':')[0] < S.season) delete P.rest[key];
  save(); renderHub();
}
function planRows() {
  const P = pro(), rows = [], cw = wkNow();
  let fresh = P.fresh, prevWk = cw, prevPlayed = P.playedWk === cw, n = 0;
  for (let i = S.evIdx; i < S.calendar.length && n < 12; i++) {
    const ev = S.calendar[i], el = eligibility(ev);
    if (el === 'no' && !proOut(ev)) continue;
    const wk = weekNo(ev.kw);
    if (wk > prevWk) { fresh = Math.min(100, fresh + 15 * eq('rec') * Math.max(0, wk - prevWk - (prevPlayed ? 1 : 0))); prevPlayed = false; }
    const out = proOut(ev), rest = proRest(ev), play = !out && !rest;
    if (play) { fresh = Math.max(0, fresh - (7 + Math.max(0, (ev.days || 1) - 1) * 2.5 + (isTv(ev.type) ? 2 : 0)) * eq('tire')); prevPlayed = true; }
    rows.push({ ev, i, wk, out, rest, play, fresh: Math.round(fresh), el });
    prevWk = wk; n++;
  }
  return rows;
}

/* ---------------- Pressekonferenz ---------------- */
const PRESS_Q = {
  defend: { q: 'Du gehst als Titelverteidiger an den Start. Wie groß ist der Druck?', c: 'Druck? Ich bin hier, um den Pokal zu behalten.', h: 'Jedes Jahr fängt bei null an. Ich nehme Runde für Runde.', p: 'Die anderen sollten Druck haben – sie müssen mich schlagen.' },
  debut: { q: 'Premiere für dich: {event}. Wie fühlst du dich?', c: 'Ich bin nicht hier, um nur dabei zu sein.', h: 'Ein Traum wird wahr. Ich will jede Sekunde genießen.', p: 'Neu bin ich nur hier. Am Board bin ich lange genug.' },
  fav: { q: 'Als Nummer {rank} der Welt giltst du als Favorit. Zu Recht?', c: 'Ja. Wenn ich mein Spiel spiele, gewinne ich das hier.', h: 'Favorit bin ich auf dem Papier. Gewonnen wird am Board.', p: 'Ehrlich gesagt sehe ich keinen, der mich stoppen kann.' },
  under: { q: 'Kaum jemand hat dich auf dem Zettel. Was ist drin?', c: 'Unterschätzt mich ruhig. Umso schöner wird es.', h: 'Ich will mein bestes Darts zeigen – dann schauen wir.', p: 'Die Buchmacher werden sich noch wundern.' },
  formHi: { q: 'Du bist in Topform. Wie hältst du das Niveau?', c: 'Indem ich genau so weitermache. Ich fühl mich unschlagbar.', h: 'Viel Training, viel Ruhe – und ein bisschen Glück.', p: 'Das ist kein Hoch. Das ist mein neues Normal.' },
  formLo: { q: 'Die Ergebnisse zuletzt waren schwach. Was ist los?', c: 'Eine Delle. Diese Woche drehe ich das.', h: 'Ich bin selbst nicht zufrieden und arbeite hart daran.', p: 'Schwach? Schaut euch erst mal die anderen an.' },
  comeback: { q: 'Du kommst gerade von einer Verletzung zurück. Bist du bei 100 %?', c: 'Mehr als das. Ich war nie hungriger.', h: 'Fast. Ich bin einfach froh, wieder dabei zu sein.', p: 'Für die meisten hier reichen auch 80 %.' },
  rival: { q: '{rival} ist auch im Feld. Freust du dich auf ein Wiedersehen?', c: 'Wenn wir uns treffen, weiß er, was ihn erwartet.', h: 'Großer Spieler, großer Respekt. Das wären tolle Matches.', p: 'Ich hoffe, er kommt so weit. Ich warte auf ihn.' },
  vision: { q: 'Du hast als Ziel „{vision}“ ausgegeben. Bleibt es dabei?', c: 'Absolut. Und dieses Turnier ist der nächste Schritt.', h: 'Das ist ein langer Weg. Heute zählt nur das erste Match.', p: 'Vielleicht war das Ziel sogar zu klein.' },
  money: { q: 'Es geht um {prize} für den Sieger. Denkst du daran?', c: 'Ich denke an den Pokal. Das Geld kommt dann von selbst.', h: 'Das Geld ist schön, aber die Ehre zählt mehr.', p: 'Das Konto ist schon eingeplant.' },
  crisis: { q: 'Man spricht von einer Formkrise. Wie kommst du da raus?', c: 'Krise? Ich brauche nur ein gutes Match.', h: 'Mit Geduld. Ich arbeite an den Kleinigkeiten.', p: 'Die Krise haben die Journalisten erfunden.' },
};
function pressQuestions(T) {
  const P = pro(), qs = [];
  const prevW = ((S.honours || {})[T.type] || [])[0];
  if (prevW && prevW.w === 0) qs.push('defend');
  else if (!S.history.some(h => h.name === T.name || (h.type === T.type && EV[T.type].major))) qs.push('debut');
  if (P.inj && P.inj.sev > 1 && wkNow() < P.inj.hurt) qs.push('comeback');
  if (P.crisis) qs.push('crisis'); else if (P.form >= 5) qs.push('formHi'); else if (P.form <= -4) qs.push('formLo');
  const rk = oom(U()) > 0 ? rankOf(0) : 999;
  qs.push(rk <= 8 ? 'fav' : 'under');
  const field = new Set(T.field || T.cur || []);
  const rv = typeof rivalsList === 'function' ? rivalsList().find(r => r.ann && field.has(r.id)) : null;
  if (rv) qs.unshift('rival');
  if (P.vision && !P.vision.done) qs.push('vision');
  if ((EV[T.type].prize || [])[0] >= 100000) qs.push('money');
  const uniq = [...new Set(qs)];
  return { keys: uniq.slice(0, 3), rival: rv ? rv.id : null };
}
function maybePress(T) {
  const P = pro(); if (!P || !T || S.ended) return false;
  if (!isTv(T.type) || T.stage === 'qual' || T.stage === 'wcup') return false;
  if (T.type === 'pl' && !(S.calendar[T.evIdx] && S.calendar[T.evIdx].night === 1)) return false;
  const key = S.season + ':' + T.evIdx;
  if (P.press[key]) return false;
  P.press = { [key]: 1 };
  const { keys, rival } = pressQuestions(T);
  S.pressPending = { T: { name: T.name, type: T.type }, keys, rival, i: 0, fx: [], key };
  save();
  setTimeout(showPress, 350);
  return true;
}
function pressFill(t, A) {
  const P = pro();
  return t.replace(/\{event\}/g, A.T.name).replace(/\{rank\}/g, oom(U()) > 0 ? rankOf(0) : '–')
    .replace(/\{rival\}/g, A.rival != null ? P_(A.rival).name : 'Dein Rivale').replace(/\{vision\}/g, P.vision ? P.vision.t : '')
    .replace(/\{prize\}/g, money((EV[A.T.type].prize || [0])[0]));
}
function showPress() {
  const A = S && S.pressPending; if (!A) return;
  const k = A.keys[A.i], Q = PRESS_Q[k];
  modal(`<span class="kicker">Pressekonferenz · ${esc(A.T.name)} · Frage ${A.i + 1}/${A.keys.length}</span><h2>Vor dem Turnier</h2>
    <div class="iv-q">${ic('mic', 18)}<p>„${esc(pressFill(Q.q, A))}“</p></div>
    <div class="iv-ans">${['c', 'h', 'p'].map(t => `<button class="iv-opt t-${t}" onclick="answerPress('${t}')"><span>${IV_TONE[t]}</span>„${esc(pressFill(Q[t], A))}“</button>`).join('')}</div>
    <p class="hint">Was du sagst, beeinflusst deine Form, Fans, Sponsoren und die Motivation deiner Gegner.</p>`);
  $('#modal').dataset.lock = '1';
}
function answerPress(tone) {
  const A = S.pressPending, P = pro(); if (!A) return closeModal();
  const k = A.keys[A.i], c = coachOf(), m = eq('press') * (c && c.press ? c.press : 1);
  S.motive = S.motive || {};
  if (tone === 'c') { formAdd(0.5 * m); popAdd(0.7); S.motive.next = { f: 1.01 }; A.fx.push('c'); }
  else if (tone === 'h') { formAdd(0.25 * m); popAdd(0.35); S.sponsorMood = (S.sponsorMood || 0) + 1; P.fresh = clamp(P.fresh + 2, 0, 100); A.fx.push('h'); }
  else {
    formAdd(0.35 * m); popAdd(1.8); S.sponsorMood = (S.sponsorMood || 0) - 1; S.motive.next = { f: 1.02 }; A.fx.push('p');
    if (k === 'rival' && A.rival != null) {
      const r = S.rivals[A.rival]; if (r) r.heat = clamp(r.heat + 10, 0, 100);
      S.motive[A.rival] = { f: 1.03, once: true };
    }
  }
  A.ans = A.ans || []; A.ans.push(pressFill(PRESS_Q[k][tone], A));
  A.i++;
  if (A.i < A.keys.length) { save(); return showPress(); }
  S.pressPending = null; P.pressN++;
  const cnt = t => A.fx.filter(x => x === t).length;
  const tone2 = cnt('p') >= 2 ? 'p' : cnt('c') >= 2 ? 'c' : cnt('h') >= 2 ? 'h' : A.fx[0];
  const quote = A.ans[A.ans.length - 1];
  const out = R.pick(MEDIA_OUTLETS);
  feedPost({ k: 'media', a: out, text: `${tone2 === 'p' ? 'Kampfansage' : tone2 === 'c' ? 'Selbstbewusst' : 'Bodenständig'}: ${U().name} vor ${A.T.name}: „${quote}“`, boost: tone2 === 'p' ? 2 : 1 });
  addNews(`Pressekonferenz vor ${A.T.name}: „${quote}“`, 'info');
  const fx = [];
  if (cnt('c')) fx.push(['up', 'Selbstvertrauen getankt (Form +)']);
  if (cnt('h')) fx.push(['up', 'Sponsoren mögen deine ruhige Art']);
  if (cnt('p')) fx.push(['up', 'Schlagzeilen und neue Follower']), fx.push(['down', 'Gegner sind gegen dich besonders motiviert']);
  if (cnt('p') && typeof sponsorMoodCheck === 'function') sponsorMoodCheck(fx);
  save();
  modal(`<span class="kicker">${esc(out)}</span><h2>Nach der Pressekonferenz</h2>
    <p class="iv-said">„${esc(quote)}“</p>
    <div class="list ivfx">${fx.map(([kk, t]) => `<div class="li"><i class="fx ${kk}">${kk === 'up' ? '+' : '−'}</i><div class="nmc"><b>${esc(t)}</b></div></div>`).join('')}
      <div class="li"><i class="fx up">${ic('target', 14)}</i><div class="nmc"><b>${formLabel()}</b><small>${esc(edgeText())}</small></div></div></div>
    <button class="btn primary block" style="margin-top:14px" onclick="pressDone()">${S.activeTour && !S.activeTour.drawn ? 'Zur Auslosung' : 'Auf ans Board'}</button>`);
  $('#modal').dataset.lock = '1';
}

/* ---------------- Social-Media-Feed ---------------- */
const FAN_NAMES = ['Jana K.', 'Tom R.', 'Mia S.', 'Lukas B.', 'Sven H.', 'Anna W.', 'Ben P.', 'Lea M.', 'Kai F.', 'Nina G.', 'Paul D.', 'Sarah L.', 'Jonas T.', 'Emma V.', 'Finn O.'];
const FAN_TAGS = ['dartsfan', 'oche_life', 'treble20', 'bullseye', 'double_top', 'checkout_king', 'tonplus', 'matchdart', 'board_nerd'];
function handleOf(name) { return '@' + String(name).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); }
function feedPost(o) {
  const P = S && S.pro; if (!P) return;
  let a = o.a, h;
  if (o.k === 'fan') { a = R.pick(FAN_NAMES); h = '@' + R.pick(FAN_TAGS) + '_' + R.int(7, 99); }
  else if (o.k === 'me') { a = U().name; h = handleOf(U().name); }
  else if (o.k === 'rival') { a = P_(o.id).name; h = handleOf(a); }
  else if (o.k === 'tour') { a = 'Darts Tour'; h = '@darts_tour'; }
  else h = handleOf(a || 'news');
  const fans = typeof fansOf === 'function' ? fansOf() : 500;
  const base = o.k === 'me' ? 0.06 : o.k === 'fan' ? 0.004 : o.k === 'rival' ? 0.03 : 0.02;
  const likes = Math.max(1, Math.round(fans * base * (o.boost || 1) * (0.6 + Math.random() * 0.9)));
  P.feed.unshift({ y: seasonYear(), kw: curKw(), k: o.k, a, h, id: o.id, t: o.text, l: likes, c: Math.round(likes * (0.04 + Math.random() * 0.06)) });
  if (P.feed.length > 80) P.feed.length = 80;
}
const MY_POSTS = [
  { id: 'train', t: 'Trainingsfoto', d: 'Zeig, dass du arbeitest. Wirkt stärker, wenn du in den letzten 3 Tagen wirklich trainiert hast.' },
  { id: 'thanks', t: 'Danke an die Fans', d: 'Sympathiepunkte. Nach einem guten Turnier besonders wirksam.' },
  { id: 'sponsor', t: 'Sponsor-Post', d: 'Dein Hauptsponsor freut sich – und zahlt einen Social-Media-Bonus.' },
  { id: 'rival', t: 'Kampfansage an deinen Rivalen', d: 'Viel Aufmerksamkeit. Der Rivale wird gegen dich motivierter.' },
];
function postOptions() {
  const main = typeof activeSponsor === 'function' ? activeSponsor('main') : null;
  const rv = typeof rivalsList === 'function' ? rivalsList().find(r => r.ann) : null;
  return MY_POSTS.filter(p => (p.id !== 'sponsor' || main) && (p.id !== 'rival' || rv));
}
function trainedRecently() {
  const P = pro(); let n = 0;
  for (let k = 0; k < 3; k++) n += P.trainDays[ymd(new Date(Date.now() - k * 86400000))] || 0;
  return n;
}
function makePost(id) {
  const P = pro(), wk = wkNow();
  if (P.postWk === wk) return toast('Diese Woche hast du schon gepostet');
  const me = U().name, fans0 = fansOf();
  let text = '', boost = 1;
  if (id === 'train') {
    const n = trainedRecently();
    text = n ? `${n} Einheit${n > 1 ? 'en' : ''} in den letzten Tagen. Kein Ruhm ohne Arbeit.` : 'Ab ans Board. Heute wird trainiert.';
    popAdd(n ? 1 : 0.3); boost = n ? 1.3 : 0.7;
  } else if (id === 'thanks') {
    const last = S.history.find(h => h.season === S.season);
    const good = last && ['Sieger', 'Finalist', 'Halbfinale'].includes(last.res);
    text = good ? `Was für eine Woche bei ${last.name}! Danke für eure Unterstützung – ihr seid der Wahnsinn.` : 'Danke für jede Nachricht, jeden Daumen und jede Stimme in der Halle. Wir greifen wieder an!';
    popAdd(good ? 1.4 : 0.6); S.sponsorMood = (S.sponsorMood || 0) + 1;
  } else if (id === 'sponsor') {
    const main = activeSponsor('main');
    text = `Stolz, mit ${main.name} unterwegs zu sein. Danke für das Vertrauen!`;
    const bonus = Math.round((150 + popOf() * 12) / 10) * 10;
    book(`Social-Media-Bonus ${main.name}`, bonus); S.sponsorMood = (S.sponsorMood || 0) + 2; popAdd(0.3);
  } else if (id === 'rival') {
    const rv = rivalsList().find(r => r.ann), o = P_(rv.id);
    text = R.pick([`${o.name.split(' ').slice(-1)[0]}, merk dir den nächsten Termin. Ich komme.`, `An ${o.name}: Rechnung ist noch offen.`, `Manche reden, ich werfe. ${o.name.split(' ').slice(-1)[0]} weiß, was gemeint ist.`]);
    popAdd(2); rv.heat = clamp(rv.heat + 10, 0, 100); S.motive = S.motive || {}; S.motive[rv.id] = { f: 1.03, once: true }; boost = 2.2;
    S.sponsorMood = (S.sponsorMood || 0) - 1;
    setTimeout(() => { feedPost({ k: 'rival', id: rv.id, text: R.pick(['Große Worte. Wir sehen uns am Board.', 'Lustig. Das Board sieht das anders.', 'Ich antworte lieber mit 180ern.']) }); save(); }, 0);
  }
  P.postWk = wk; P.posts++;
  feedPost({ k: 'me', text, boost });
  const df = fansOf() - fans0;
  save(); renderFeed();
  toast(`Gepostet<b>${df >= 0 ? '+' : '−'}${fmtFans(Math.abs(df))} Follower</b>`);
}
function feedItemHTML(x) {
  const who = x.k === 'me' ? avatar(U(), 38) : x.k === 'rival' && x.id != null && P_(x.id) ? avatar(P_(x.id), 38) : `<div class="mail-av" style="width:38px;height:38px;background:hsl(${hueOf(x.a || '')},26%,28%)">${esc(initials(x.a || '?'))}</div>`;
  const badge = { media: 'Medien', sponsor: 'Sponsor', rival: 'Rivale', tour: 'Tour', me: 'Du' }[x.k];
  return `<div class="post ${x.k}">${who}<div class="post-b"><div class="post-h"><b>${esc(x.a)}</b>${badge ? `<span class="tag">${badge}</span>` : ''}<span class="mut">${esc(x.h || '')} · KW ${x.kw}</span></div>
    <p>${esc(x.t)}</p><div class="post-f"><span>♥ ${fmtFans(x.l)}</span><span>${ic('mail', 12)} ${fmtFans(x.c)}</span></div></div></div>`;
}
function renderFeed() {
  const P = pro(); if (!P) return;
  const can = P.postWk !== wkNow();
  const opts = postOptions();
  show(`<div class="page"><div class="pagehead"><button class="iconbtn" onclick="TAB='pro';renderHub()">${ic('back')}</button><div class="t"><span class="kicker">${handleOf(U().name)} · ${fmtFans(fansOf())} Follower</span><h1>Feed</h1></div></div>
    <div class="sec nomt">Selbst posten<span>${can ? '1 Post pro Woche' : 'nächste Woche wieder'}</span></div>
    <div class="postopts">${opts.map(o => `<button class="rowbtn" ${can ? '' : 'disabled'} onclick="makePost('${o.id}')"><span>${esc(o.t)}</span><small>${esc(o.d)}</small></button>`).join('')}</div>
    <div class="sec">Neueste Beiträge</div>
    <div class="feed">${P.feed.length ? P.feed.map(feedItemHTML).join('') : '<p class="hint">Noch ist es ruhig. Spiel Turniere, gib Interviews – die Darts-Welt wird über dich reden.</p>'}</div></div>`);
}

/* ---------------- Karriere-Vision (mehrjährige Ziele) ---------------- */
const VISION_REWARD = { 1: 250000, 4: 150000, 8: 100000, 16: 60000, 32: 30000, 64: 15000, 128: 8000 };
function visionOffers() {
  const u = U(), r = oom(u) > 0 ? rankOf(0) : 999, out = [];
  const tiers = [128, 64, 32, 16, 8, 4, 1];
  let i = tiers.findIndex(t => t < r); if (i < 0) i = tiers.length - 1;
  const t1 = tiers[i], t2 = tiers[Math.min(tiers.length - 1, i + 1)], t3 = tiers[Math.min(tiers.length - 1, i + 2)];
  const rkT = n => n === 1 ? 'Nummer 1 der Welt' : `Top ${n} der Welt`;
  if (!u.card) out.push({ id: 'card', yrs: 2, t: 'Tour Card innerhalb von 2 Jahren', reward: 6000 });
  out.push({ id: 'rank', n: t1, yrs: 2, t: `${rkT(t1)} in 2 Jahren`, reward: VISION_REWARD[t1] });
  if (t2 !== t1) out.push({ id: 'rank', n: t2, yrs: 3, t: `${rkT(t2)} in 3 Jahren`, reward: Math.round(VISION_REWARD[t2] * 1.2) });
  if (t3 !== t2) out.push({ id: 'rank', n: t3, yrs: 5, t: `${rkT(t3)} in 5 Jahren`, reward: Math.round(VISION_REWARD[t3] * 1.4) });
  if (r <= 80) out.push({ id: 'major', yrs: 4, t: 'Ein Major-Titel in 4 Jahren', reward: 120000 });
  if (r <= 24) out.push({ id: 'wc', yrs: 5, t: 'Weltmeister in 5 Jahren', reward: 300000 });
  if (r <= 40 && r > 4) out.push({ id: 'pl', yrs: 3, t: `${evName('pl', 'Elite League')} in 3 Jahren`, reward: 50000 });
  const tgt = Math.max(250000, Math.ceil((S.earnings + Math.max(250000, S.earnings)) / 250000) * 250000);
  out.push({ id: 'earn', n: tgt, yrs: 5, t: `${shortMoney(tgt)} Preisgeld gesamt in 5 Jahren`, reward: 40000 });
  const first = out.slice(0, 2), rest = out.slice(2).sort(() => Math.random() - 0.5);
  return first.concat(rest).slice(0, 3);
}
function visionStatus(v) {
  const r = oom(U()) > 0 ? rankOf(0) : null;
  const since = S.titles.filter(t => t.season >= v.start);
  switch (v.id) {
    case 'card': return { done: U().card, prog: U().card ? 'erreicht' : 'noch ohne Tour Card' };
    case 'rank': return { done: r != null && r <= v.n, prog: r ? `aktuell #${r}` : 'noch ohne Ranking' };
    case 'major': return { done: since.some(t => t.major), prog: `${since.filter(t => t.major).length} Major-Titel` };
    case 'wc': return { done: since.some(t => t.type === 'wc'), prog: since.some(t => t.type === 'wc') ? 'Weltmeister!' : 'noch nicht' };
    case 'pl': { const ok = !!(S.pl && S.pl.season === S.season && S.pl.players.includes(0)) || (v.pl === true); return { done: ok, prog: ok ? 'nominiert' : 'noch nicht nominiert' }; }
    case 'earn': return { done: S.earnings >= v.n, prog: `${shortMoney(S.earnings)} von ${shortMoney(v.n)}` };
  }
  return { done: false, prog: '' };
}
function showVisionPick() {
  const P = pro();
  P.offers = P.offers && P.offers.s === S.season ? P.offers : { s: S.season, list: visionOffers() };
  save();
  modal(`<span class="kicker">Mehrjähriges Ziel</span><h2>Deine Karriere-Vision</h2>
    <p class="hint nomt">Wähle ein großes Ziel für die nächsten Jahre. Schaffst du es, gibt es eine Prämie deiner Sponsoren, einen Popularitätsschub und Punkte für die Hall of Fame.</p>
    <div class="list">${P.offers.list.map((v, i) => `<button class="li click vis-opt" onclick="pickVision(${i})"><div class="nmc"><b>${esc(v.t)}</b><small>Frist: Ende ${seasonYear() + v.yrs - 1}</small></div><div class="val">${shortMoney(v.reward)}<small>Prämie</small></div></button>`).join('')}</div>
    <button class="btn block" style="margin-top:10px" onclick="closeModal()">Später entscheiden</button>`);
}
function pickVision(i) {
  const P = pro(), v = P.offers.list[i]; if (!v) return;
  P.vision = { ...v, start: S.season, until: S.season + v.yrs - 1, y0: seasonYear() };
  P.offers = null;
  addNews(`Deine Karriere-Vision: ${v.t}.`, 'big');
  feedPost({ k: 'me', text: `Ich hab ein Ziel: ${v.t}. Haltet mich beim Wort.`, boost: 1.5 });
  save(); closeModal(); renderHub();
}
function visionCheck() {
  const P = pro(), v = P && P.vision; if (!v || v.done) return;
  if (v.id === 'pl' && S.pl && S.pl.season === S.season && S.pl.players.includes(0)) v.pl = true;
  if (visionStatus(v).done) {
    v.done = true;
    P.visionDone.push({ t: v.t, y: seasonYear() });
    book(`Vision erfüllt: ${v.t}`, v.reward);
    popAdd(6); formAdd(2);
    addNews(`VISION ERFÜLLT: ${v.t}! Prämie ${money(v.reward)}.`, 'big');
    feedPost({ k: 'media', a: R.pick(MEDIA_OUTLETS), text: `Wort gehalten: ${U().name} wollte „${v.t}“ – und hat es geschafft.`, boost: 3 });
    P.vision = null;
  }
}
function proSeasonEnd(summary) {
  const P = S.pro; if (!P) return;
  visionCheck();
  const v = P.vision;
  if (v && S.season > v.until) {
    P.vision = null; P.visionFail++;
    popAdd(-2);
    addNews(`Vision verfehlt: „${v.t}“. Zeit für ein neues Ziel.`, 'bad');
    summary.vision = { t: v.t, ok: false };
  }
  P.fresh = clamp(P.fresh + 35, 0, 100); // Winterpause
  if (U().age >= 38 && !S.ended) addNews(`Mit ${U().age} Jahren: Wann ist der richtige Moment für den Abschied? (Mehr → Karriereende)`, 'info');
}

/* ---------------- Hall of Fame ---------------- */
function tierPhrase(t) { return t === 'Legende' ? 'als Legende in die Hall of Fame aufgenommen' : t === 'Hall of Fame' ? 'in die Hall of Fame aufgenommen' : t === 'Ehrenmitglied' ? 'als Ehrenmitglied aufgenommen' : 'in der Ehrengalerie verewigt'; }
function hofTier(score) { return score >= 650 ? 'Legende' : score >= 320 ? 'Hall of Fame' : score >= 130 ? 'Ehrenmitglied' : null; }
function bestRankEver() { return Math.min(999, ...(S.rankHist || []).map(x => x.r), oom(U()) > 0 ? rankOf(0) : 999); }
function careerHofEntry() {
  const t = S.titles, C = S.career, best = bestRankEver();
  const majors = t.filter(x => x.major).length, wc = t.filter(x => x.type === 'wc').length;
  const vis = (S.pro && S.pro.visionDone || []).length;
  const avg = C.darts ? C.points / C.darts * 3 : 0;
  const rankPts = best <= 1 ? 160 : best <= 4 ? 110 : best <= 8 ? 75 : best <= 16 ? 48 : best <= 32 ? 26 : best <= 64 ? 12 : 0;
  const score = Math.round(t.length * 12 + majors * 45 + wc * 120 + rankPts + Math.min(160, S.earnings / 20000) + Math.min(40, (C.s180 || 0) / 25) + (C.nine || 0) * 25 + vis * 30
    + Math.min(30, (S.achievements ? Object.keys(S.achievements).length : 0)));
  return { key: (S.created || 0) + ':' + SLOT, name: U().name, nick: U().nick || '', country: U().country, from: S.baseYear || seasonYear(0), to: seasonYear(),
    seasons: S.season + 1, age: U().age, titles: t.length, majors, wc, best, earnings: S.earnings, avg: +avg.toFixed(1), matches: C.matches, wins: C.wins,
    s180: C.s180 || 0, nine: C.nine || 0, visions: vis, score, tier: hofTier(score), top: t.filter(x => x.major).slice(0, 5).map(x => `${x.name} ${x.year}`), at: Date.now() };
}
function aiHofScore(p) { return Math.round((p.titles || 0) * 12 + (p.majors || 0) * 45 + (p.wc || 0) * 120 + Math.min(160, (p.earn || 0) / 20000)); }
function proRetireAI(p) {
  if (!S) return;
  const score = aiHofScore(p), tier = hofTier(score);
  if (!tier || tier === 'Ehrenmitglied') return;
  S.hof = S.hof || [];
  if (S.hof.some(x => x.id === p.id)) return;
  S.hof.unshift({ id: p.id, name: p.name, country: p.country, y: seasonYear(), age: p.age, titles: p.titles || 0, majors: p.majors || 0, wc: p.wc || 0, earn: p.earn || 0, score, tier });
  if (S.hof.length > 60) S.hof.length = 60;
}
function askRetire() {
  const e = careerHofEntry();
  modal(`<span class="kicker">Karriereende</span><h2>Die Pfeile an den Nagel hängen?</h2>
    <p class="hint nomt">Deine Karriere wird abgeschlossen und in der Hall of Fame verewigt. Der Spielstand bleibt zum Anschauen erhalten, aber du kannst keine Turniere mehr spielen.</p>
    <div class="statline"><div><b>${e.titles}</b><span>Titel</span></div><div><b>${e.majors}</b><span>Majors</span></div><div><b>${e.best < 999 ? '#' + e.best : '–'}</b><span>Bester Rang</span></div><div><b>${e.score}</b><span>HoF-Punkte</span></div></div>
    <p class="hint">${e.tier ? `Du würdest <b>${tierPhrase(e.tier)}</b>.` : 'Für die Hall of Fame reicht es noch nicht (ab 130 Punkten) – deine Karriere wird trotzdem in der Ehrengalerie festgehalten.'}</p>
    <div class="row"><button class="btn" onclick="closeModal()">Weiterspielen</button><button class="btn primary" onclick="closeModal();doRetire()">Karriere beenden</button></div>`);
}
function doRetire() {
  if (S.activeTour || S.activeMatch) return toast('Beende zuerst das laufende Turnier');
  const e = careerHofEntry();
  APP.hof = (APP.hof || []).filter(x => x.key !== e.key);
  APP.hof.unshift(e);
  saveApp();
  S.ended = { at: Date.now(), y: seasonYear(), score: e.score, tier: e.tier };
  addNews(`${U().name} beendet die Karriere und wird ${tierPhrase(e.tier)}.`, 'big');
  if (S.pro) feedPost({ k: 'me', text: 'Danke für alles. Es war mir eine Ehre. Game shot – and the career.', boost: 4 });
  save();
  renderHofCeremony(e);
}
function hofCardHTML(e, big) {
  return `<div class="hofcard ${big ? 'big' : ''} t-${(e.tier || 'none').replace(/\s/g, '').toLowerCase()}">
    <div class="hof-top"><span class="fl">${flagOf(e.country)}</span><div><b>${esc(e.name)}</b><small>${e.nick ? '„' + esc(e.nick) + '“ · ' : ''}${e.from}–${e.to}${e.age ? ' · mit ' + e.age + ' Jahren' : ''}</small></div><span class="hof-tier">${e.tier || 'Ehrengalerie'}</span></div>
    <div class="hof-grid"><div><b>${e.titles}</b><span>Titel</span></div><div><b>${e.majors}</b><span>Majors</span></div><div><b>${e.wc}</b><span>WM</span></div><div><b>${e.best < 999 ? '#' + e.best : '–'}</b><span>Bester Rang</span></div>
      <div><b>${shortMoney(e.earnings)}</b><span>Preisgeld</span></div><div><b>${f1(e.avg)}</b><span>Average</span></div><div><b>${e.s180}</b><span>180er</span></div><div><b>${e.score}</b><span>Punkte</span></div></div>
    ${e.top && e.top.length ? `<p class="hof-majors">${e.top.map(esc).join(' · ')}</p>` : ''}</div>`;
}
function renderHofCeremony(e) {
  show(`<div class="page hof-cer"><div class="hof-hero">${trophySVG(e.wc ? 'wc' : e.majors ? 'matchplay' : 'pc', 110)}
      <span class="kicker">${e.tier ? 'Aufnahme in die Hall of Fame' : 'Ehrengalerie'}</span><h1>${esc(e.name)}</h1>
      <p class="lead">${e.tier === 'Legende' ? 'Eine der ganz Großen. Dein Name wird in einem Atemzug mit den Legenden des Sports genannt.' : e.tier === 'Hall of Fame' ? 'Eine Karriere, die bleibt. Willkommen in der Hall of Fame.' : e.tier ? 'Als Ehrenmitglied bleibt deine Karriere in Erinnerung.' : 'Jede Karriere zählt. Deine Geschichte ist festgehalten.'}</p></div>
    ${hofCardHTML(e, true)}
    <div class="row" style="margin-top:14px"><button class="btn" onclick="renderHallOfFame()">Hall of Fame</button><button class="btn primary" onclick="TAB='home';renderHub()">Zum Spielstand</button></div></div>`);
  if (typeof confetti === 'function') confetti();
}
function renderHallOfFame(back) {
  const mine = (typeof APP !== 'undefined' && APP.hof) || [];
  const world = S && S.hof ? S.hof : [];
  const backFn = back === 'menu' || !S ? 'renderCareerMenu()' : "TAB='pro';renderHub()";
  show(`<div class="page"><div class="pagehead"><button class="iconbtn" onclick="${backFn}">${ic('back')}</button><div class="t"><span class="kicker">Karriere</span><h1>Hall of Fame</h1></div></div>
    <div class="sec nomt">Deine Karrieren</div>
    ${mine.length ? mine.map(e => hofCardHTML(e)).join('') : '<p class="hint">Noch keine abgeschlossene Karriere. Unter Karriere → Profi → Karriereende verewigst du deinen Spieler.</p>'}
    ${S ? `<div class="sec">Legenden dieser Darts-Welt</div>${world.length ? `<div class="list">${world.map(x => `<div class="li"><span class="fl">${flagOf(x.country)}</span><div class="nmc"><b>${esc(x.name)}</b><small>Abschied ${x.y} · ${x.titles} Titel · ${x.majors} Majors${x.wc ? ' · ' + x.wc + '× Weltmeister' : ''}</small></div><div class="val">${esc(x.tier)}<small>${x.score} Pkt.</small></div></div>`).join('')}</div>` : '<p class="hint">Wenn große Spieler ihre Karriere beenden, werden sie hier aufgenommen.</p>'}` : ''}
    <p class="hint">Punkte: Titel 12 · Major 45 · WM-Titel 120 · bester Weltranglistenplatz bis 160 · Preisgeld bis 160 · 180er, Neun-Darter, erfüllte Visionen und Erfolge. Ab 130 Ehrenmitglied, ab 320 Hall of Fame, ab 650 Legende.</p></div>`);
}

/* ---------------- Oberfläche ---------------- */
function formGaugeHTML(f) {
  const pctPos = (f + 10) / 20 * 100;
  return `<div class="fgauge"><i style="left:${pctPos.toFixed(1)}%"></i></div><div class="fg-lbl"><span>Krise</span><span>Normal</span><span>Topform</span></div>`;
}
function proStripHTML() {
  const P = pro(); if (!P || S.ended) return '';
  const warn = [];
  if (P.inj && wkNow() < P.inj.until) warn.push(`<div class="pwarn bad">${ic('close', 14)}<span><b>Verletzt: ${esc(P.inj.n)}</b>noch ${P.inj.until - wkNow()} Wo. Pause · Turniere laufen ohne dich</span></div>`);
  else if (P.inj) warn.push(`<div class="pwarn">${ic('close', 14)}<span><b>Angeschlagen: ${esc(P.inj.n)}</b>Gegner etwas stärker, noch ${Math.max(1, P.inj.hurt - wkNow())} Wo.</span></div>`);
  if (P.crisis) warn.push(`<div class="pwarn bad">${ic('down', 14)}<span><b>Formkrise</b>${esc(P.crisis.why)} Siege, Training und ein Trainingslager helfen.</span></div>`);
  if (P.camp) warn.push(`<div class="pwarn good">${ic('train', 14)}<span><b>Trainingslager ${P.camp.done}/${P.camp.need}</b>noch ${Math.max(0, Math.ceil((P.camp.until - Date.now()) / 86400000))} Tage · jede Einheit in der App zählt</span></div>`);
  const ev = currentEvent(), risk = injuryRisk();
  if (!P.inj && ev && P.fresh < 45 && !seasonOver()) warn.push(`<div class="pwarn">${ic('plane', 14)}<span><b>Frische ${Math.round(P.fresh)} %</b>Verletzungsrisiko pro Turnier ca. ${Math.round(risk * 100)} % – eine Pause würde helfen.</span></div>`);
  return `<button class="prostrip" onclick="TAB='pro';renderHub()">
      <div><span class="kicker">Form</span><b class="${P.form >= 2.5 ? 'green' : P.form <= -2.5 || P.crisis ? 'redt' : ''}">${formLabel()}</b></div>
      <div><span class="kicker">Frische</span><b>${Math.round(P.fresh)} %</b><i class="fbar"><em style="width:${P.fresh}%"></em></i></div>
      <div><span class="kicker">Coach</span><b>${coachOf() ? esc(coachOf().n.split(' ').slice(-1)[0]) : '–'}</b></div></button>${warn.join('')}`;
}
function hubPro() {
  const P = pro();
  if (S.ended) return `<div class="hero t-wm"><div class="evname">Karriere beendet</div><div class="meta">${S.ended.tier ? 'Hall of Fame: ' + S.ended.tier : 'Ehrengalerie'} · ${S.ended.score} Punkte</div>
    <button class="btn primary block" onclick="renderHallOfFame()">Hall of Fame ansehen</button></div>${typeof brandRowHTML === 'function' ? '<div class="sec">Geschäfte</div>' + brandRowHTML() : ''}`;
  const c = coachOf(), tip = coachTip();
  let h = `<div class="bigstat"><div><span class="kicker">Karriere-Form</span><div class="huge">${P.form >= 0 ? '+' : '−'}${f1(Math.abs(P.form)).replace('.', ',')}</div><span class="mut small">${formLabel()}</span></div>
    <div class="fstack"><div><span>Frische</span><b>${Math.round(P.fresh)} %</b><i class="fbar"><em style="width:${P.fresh}%"></em></i><small>${freshLabel(P.fresh)}</small></div></div></div>
    ${formGaugeHTML(P.form)}
    <p class="hint">${esc(edgeText())} Form steigt durch echtes Training in der App, Siege, Trainingslager und gute Auftritte vor der Presse. Frische sinkt mit jedem Turnier und kommt in Pausen zurück.</p>
    ${proStripHTML().replace(/<button class="prostrip"[\s\S]*?<\/button>/, '')}
    ${typeof brandRowHTML === 'function' ? brandRowHTML() : ''}`;
  // Coach
  h += `<div class="sec">Coach</div>`;
  h += c ? `<div class="card coachcard"><div class="cc-top"><div class="mail-av" style="background:hsl(${hueOf(c.n)},30%,30%)">${esc(initials(c.n))}</div><div><b>${esc(c.n)}</b><small>${c.role} · ${money(c.fee)} pro Woche</small></div><button class="btn sm" onclick="fireCoach()">Trennen</button></div>
      <div class="iv-q">${ic('mic', 16)}<p>„${esc(tip.t)}“</p></div>${tip.a ? `<button class="btn sm" onclick="NAV='train';trainPid=APP.main;${tip.a[1]}">${esc(tip.a[0])}</button>` : ''}</div>`
    : `<div class="card"><div class="iv-q">${ic('mic', 16)}<p>${esc(tip.t)}</p></div><div class="list wrapl">${COACHES.map(x => `<div class="li"><div class="nmc"><b>${esc(x.n)} · ${x.role}</b><small>${esc(x.d)}</small></div><button class="btn sm" onclick="hireCoach('${x.id}')">${money(x.fee)}/Wo.</button></div>`).join('')}</div></div>`;
  // Trainingslager
  h += `<div class="sec">Trainingslager</div>`;
  if (P.camp) { const cc = CAMPS.find(x => x.id === P.camp.id); h += `<div class="card"><b>${esc(cc.n)}</b><div class="pc-bar"><i style="width:${P.camp.done / P.camp.need * 100}%"></i></div><p class="hint">${P.camp.done} von ${P.camp.need} Einheiten · noch ${Math.max(0, Math.ceil((P.camp.until - Date.now()) / 86400000))} Tage. Trainiere in der App (Training-Tab) – jede Einheit wird beim nächsten Öffnen der Karriere gezählt, höchstens 4 pro Tag.</p><button class="btn sm" onclick="NAV='train';trainPid=APP.main;go('train')">Zum Training</button></div>`; }
  else h += `<div class="list wrapl">${CAMPS.map(x => `<div class="li"><div class="nmc"><b>${esc(x.n)}</b><small>${esc(x.d)}</small></div><button class="btn sm" onclick="bookCamp('${x.id}')">${money(x.p)}</button></div>`).join('')}</div>
    <p class="hint">Im Trainingslager zählen echte Trainingseinheiten in der App (Around the Clock, Bob's 27, Checkout-Leiter, Scoring, Doppel). Einheiten, die das Ziel deines Niveaus schaffen, zählen fast doppelt. Höchstens 4 Einheiten pro Tag werden gewertet.</p>`;
  // Turnierplanung
  const rows = planRows();
  h += `<div class="sec">Turnierplanung<span>Frische-Prognose</span></div><div class="list">${rows.length ? rows.map(r => `<div class="li ${r.i === S.evIdx ? 'cur' : ''}"><div class="kw">KW<b>${r.ev.kw}</b></div>${emblem(r.ev.type, 28, r.ev)}
      <div class="nmc"><b>${esc(r.ev.name)}</b><small>${r.out ? 'verletzt' : r.rest ? 'Pause geplant' : r.el === 'qual' ? 'Qualifikation' : 'du spielst'} · danach ca. ${r.fresh} %</small><i class="fbar sm"><em style="width:${r.fresh}%;${r.fresh < 35 ? 'background:var(--accent)' : ''}"></em></i></div>
      ${r.out ? '<span class="tag">Verletzt</span>' : `<button class="chip ${r.rest ? 'on' : ''}" onclick="toggleRest(${r.i})">${r.rest ? 'Pause' : 'Spielen'}</button>`}</div>`).join('') : '<div class="li mut small">Keine Turniere mehr, für die du qualifiziert bist.</div>'}</div>
    <p class="hint">Geplante Pausen überspringt „Zum nächsten Turnier“ automatisch. In jeder Woche ohne Turnier erholst du dich.</p>`;
  // Ausrüstung
  h += `<div class="sec">Ausrüstung</div>${Object.entries(EQUIP).map(([cat, C]) => {
    const cur = equipOf(cat); P.owned = P.owned || {};
    return `<div class="card eqcard"><span class="kicker">${C.t}</span>${C.items.map(it => {
      const own = !it.p || P.owned[cat + ':' + it.id] || (cat === 'darts' && it.id === 'pro' && typeof activeSponsor === 'function' && activeSponsor('darts'));
      const on = cur.id === it.id;
      return `<div class="eq ${on ? 'on' : ''}"><div class="nmc"><b>${esc(it.n)}</b>${it.d ? `<small>${esc(it.d)}${cat === 'darts' && it.id === 'pro' && activeSponsor('darts') ? ' Gestellt von deinem Ausrüster.' : ''}</small>` : ''}</div>
        ${on ? '<span class="tag t-tour">Aktiv</span>' : `<button class="btn sm" onclick="buyEquip('${cat}','${it.id}')">${own ? 'Nutzen' : money(it.p)}</button>`}</div>`;
    }).join('')}</div>`;
  }).join('')}`;
  // Vision
  h += `<div class="sec">Karriere-Vision</div>${visionCardHTML()}`;
  if (P.visionDone.length) h += `<div class="list">${P.visionDone.map(v => `<div class="li"><i class="ach-mark ok">${ic('check', 16)}</i><div class="nmc"><b>${esc(v.t)}</b><small>erfüllt ${v.y}</small></div></div>`).join('')}</div>`;
  // Feed-Vorschau
  h += `<div class="sec">Social Media<span>${fmtFans(fansOf())} Follower</span></div><div class="feed">${P.feed.slice(0, 3).map(feedItemHTML).join('') || '<p class="hint">Noch keine Beiträge.</p>'}</div>
    <button class="btn block" onclick="renderFeed()">Feed öffnen${P.postWk !== wkNow() ? ' · Post verfügbar' : ''}</button>`;
  // Hall of Fame
  h += `<div class="sec">Vermächtnis</div><div class="card"><div class="statline"><div><b>${careerHofEntry().score}</b><span>HoF-Punkte</span></div><div><b>${hofTier(careerHofEntry().score) || '–'}</b><span>Stand heute</span></div></div>
    <button class="btn block" onclick="renderHallOfFame()">Hall of Fame</button><button class="btn block" onclick="askRetire()">Karriere beenden …</button></div>`;
  return h;
}
function visionCardHTML() {
  const P = pro(), v = P.vision;
  if (!v) return `<button class="rowbtn visbtn" onclick="showVisionPick()"><span>Wähle ein Ziel für die nächsten Jahre</span><small>z. B. Top 16 in 3 Jahren – mit Prämie und Hall-of-Fame-Punkten</small></button>`;
  const st = visionStatus(v), left = v.until - S.season + 1;
  return `<div class="vision"><span class="kicker">Ziel bis Ende ${seasonYear() + left - 1}</span><b>${esc(v.t)}</b>
    <div class="vis-years">${Array.from({ length: v.yrs }, (_, k) => `<i class="${k < v.yrs - left ? 'past' : k === v.yrs - left ? 'now' : ''}">${v.y0 + k}</i>`).join('')}</div>
    <small>${esc(st.prog)} · noch ${left} Saison${left === 1 ? '' : 's'} · Prämie ${shortMoney(v.reward)}</small></div>`;
}
function proHomeHTML() {
  const P = pro(); if (!P || S.ended) return '';
  let h = proStripHTML();
  if (!P.vision && (S.season > 0 || S.evIdx > 3)) h += visionCardHTML();
  else if (P.vision) h += visionCardHTML();
  return h;
}
// Nach dem Öffnen der Karriere: Training aus der App übernehmen
function proOnHub() {
  if (!S || S.ended) return;
  const msgs = proSync();
  if (msgs && msgs.length) msgs.forEach((m, i) => setTimeout(() => toast(m, 'ach'), 500 + i * 900));
}

/* ---------------- Erfolge ---------------- */
if (typeof ACHIEVEMENTS !== 'undefined') ACHIEVEMENTS.push(
  { id: 'pro_coach', t: 'Teamplayer', d: 'Engagiere einen Coach', c: s => !!(s.pro && s.pro.coach) },
  { id: 'pro_camp', t: 'Trainingslager', d: 'Schließe ein Trainingslager ab', c: s => !!(s.pro && s.pro.camps >= 1) },
  { id: 'pro_top', t: 'Topform', d: 'Erreiche Karriere-Form +6', c: s => !!(s.pro && s.pro.form >= 6) },
  { id: 'pro_vision', t: 'Visionär', d: 'Erfülle eine Karriere-Vision', c: s => !!(s.pro && s.pro.visionDone.length) },
  { id: 'pro_press', t: 'Medienprofi', d: 'Gib 10 Pressekonferenzen', c: s => !!(s.pro && s.pro.pressN >= 10) },
  { id: 'pro_comeback', t: 'Comeback', d: 'Gewinne einen Titel nach einer Verletzungspause', c: s => !!(s.pro && s.pro.cbTitle) },
);
