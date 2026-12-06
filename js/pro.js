/* ============================================================
   DARTS – Profi-Leben (Karriere vertiefen)
   Form · echtes Training zählt · Coach · Trainingslager ·
   Formkrisen · Ausrüstung ·
   Pressekonferenzen · Social-Media-Feed · Karriere-Vision · Hall of Fame
   ============================================================ */

/* ---------------- Zustand ---------------- */
function pro() {
  if (!S) return null;
  if (!S.pro) S.pro = { form: 0, fresh: 90, inj: null, crisis: null, coach: null, equip: {}, camp: null, trainSync: Date.now(), trainDays: {},
    feed: [], press: {}, vision: null, visionDone: [], visionFail: 0, rest: {}, lastWk: null, playedWk: null, evMatches: 0, lossRun: 0, winRun: 0,
    postWk: null, sessions: 0, camps: 0, injuries: 0, crises: 0, pressN: 0, posts: 0 };
  // Frische und Verletzungen gibt es nicht mehr: alte Spielstände werden still angepasst
  if (S.pro.fresh !== 100) S.pro.fresh = 100;
  if (S.pro.inj) S.pro.inj = null;
  if (S.pro.rest && Object.keys(S.pro.rest).length) S.pro.rest = {};
  if (S.pro.equip && S.pro.equip.fit && S.pro.equip.fit !== 'none') { S.pro.equip.fit = 'none'; if (S.pro.owned && S.pro.owned['fit:phys']) { delete S.pro.owned['fit:phys']; S.money += 950; } }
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
  { id: 'elite', n: 'Pieter Aalderink', role: 'Top-Coach', fee: 2200, mult: 2, wk: 0.5, crisis: 0.5, press: 1.5, d: 'Betreut Weltklasse-Spieler. Doppelte Form aus dem Training, Krisen halb so lang.' },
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
  { id: 'short', n: 'Wochenend-Camp', p: 900, need: 3, days: 4, form: 3, d: '3 Trainingseinheiten in 4 Tagen. Danach +3 Form.' },
  { id: 'intense', n: 'Intensiv-Camp im Süden', p: 3200, need: 6, days: 10, form: 6, crisis: true, d: '6 Einheiten in 10 Tagen mit Profi-Betreuung. +6 Form, beendet eine Formkrise.' },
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
  return +clamp(f, 0.9, 1.1).toFixed(4);
}
function edgeText() {
  const e = proEdge(), d = (1 - e) * 100;
  if (Math.abs(d) < 0.3) return 'Ausgeglichen – deine Form wirkt sich nicht aus.';
  return d > 0 ? `Gegner spielen gegen dich etwa ${f1(d).replace('.', ',')} % schwächer.` : `Gegner spielen gegen dich etwa ${f1(-d).replace('.', ',')} % stärker.`;
}
function proPopMult() { return S && S.pro ? eq('pop') : 1; }

// Verletzungen gibt es nicht mehr – du bist immer spielberechtigt
function proOut() { return false; }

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
    P.playedWk = wk;
    // Turnier-Ergebnis im Feed
    const mine = S.history.find(x => x.season === S.season && x.name === T.name);
    if (mine && type !== 'pl' && EV[type]) {
      const out = R.pick(MEDIA_OUTLETS);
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
    const c = coachOf();
    if (c) {
      if (S.money < c.fee) { P.coach = null; addNews(`${c.n} hat dich verlassen – du konntest ihn nicht mehr bezahlen.`, 'bad'); }
      else { book(`Coach ${c.n}`, -c.fee); formAdd(c.wk); }
    }
    const target = P.crisis ? -6 : 0;
    P.form = clampForm(P.form + (target - P.form) * 0.1);
    if (P.crisis && w + 1 >= P.crisis.until) endCrisis('Die Formkrise ist vorbei – es geht wieder bergauf.');
    if (!P.crisis && P.form < -4 && (P.crisisEnd == null || w - P.crisisEnd >= 10) && R.chance(0.05 * eq('mental'))) startCrisis('Verunsichert – die Doppel wollen nicht.');
    P.lastWk++;
  }
  if (P.lastWk < wk) P.lastWk = wk;
  if (P.camp) campCheck();
  visionCheck();
}

// Geplante Pausen gibt es nicht mehr (sie gehörten zur Frische)
function proRest() { return false; }

/* ---------------- Pressekonferenz ---------------- */
// Jede Situation hat mehrere Fragen: [Frage, selbstbewusst, bescheiden, provokant]
// Platzhalter: {me} {event} {rank} {rival} {vision} {prize} {last} {lastRes} {titles} {age} {coach} {sponsor} {streak} {loss} {top} {city} {country} {nick}
const PRESS_POOL = {
  // ----- Lage vor dem Turnier -----
  defend: [
    ['Du gehst als Titelverteidiger an den Start. Wie groß ist der Druck?', 'Druck? Ich bin hier, um den Pokal zu behalten.', 'Jedes Jahr fängt bei null an. Ich nehme Runde für Runde.', 'Die anderen sollten Druck haben – sie müssen mich schlagen.'],
    ['Letztes Jahr hast du hier den Pokal hochgehalten. Steht er bei dir im Wohnzimmer?', 'Ja – und er bekommt dieses Jahr Gesellschaft.', 'Er steht im Regal. Ich schaue ihn manchmal an, wenn das Training zäh ist.', 'Er steht da, wo ihn alle sehen. Ich gebe ihn nicht wieder her.'],
    ['Titelverteidiger gewinnen hier selten zweimal in Folge. Warum soll es bei dir anders sein?', 'Weil ich nicht wie die anderen bin.', 'Statistiken kann ich nicht ändern. Mein eigenes Spiel schon.', 'Dann schreibe ich eben die Statistik neu.'],
  ],
  debut: [
    ['Premiere für dich: {event}. Wie fühlst du dich?', 'Ich bin nicht hier, um nur dabei zu sein.', 'Ein Traum wird wahr. Ich will jede Sekunde genießen.', 'Neu bin ich nur hier. Am Board bin ich lange genug.'],
    ['Zum ersten Mal auf dieser Bühne. Hast du heute Nacht überhaupt geschlafen?', 'Wie ein Baby. Ich bin bereit.', 'Ehrlich? Nicht viel. Aber das gehört dazu.', 'Schlaflos sind morgen meine Gegner.'],
    ['Was hast du gedacht, als du die Halle zum ersten Mal von innen gesehen hast?', 'Hier gehöre ich hin.', 'Gänsehaut. Ich habe kurz innegehalten und das aufgesaugt.', 'Ein bisschen kleiner, als es im Fernsehen aussieht.'],
    ['Viele Debütanten zittern beim ersten Walk-on. Du auch?', 'Ich freue mich auf den Walk-on. Zittern sollen die anderen.', 'Bestimmt ein bisschen. Aber Nervosität heißt, dass es mir etwas bedeutet.', 'Ich habe schon vor drei Leuten in der Kneipe mehr Druck gespürt.'],
  ],
  fav: [
    ['Als Nummer {rank} der Welt giltst du als Favorit. Zu Recht?', 'Ja. Wenn ich mein Spiel spiele, gewinne ich das hier.', 'Favorit bin ich auf dem Papier. Gewonnen wird am Board.', 'Ehrlich gesagt sehe ich keinen, der mich stoppen kann.'],
    ['Die Buchmacher haben dich ganz vorne. Setzt du selbst auf dich?', 'Wenn ich dürfte – sofort.', 'Ich setze lieber auf mein Training.', 'Wer gegen mich setzt, verschenkt sein Geld.'],
    ['Alle reden über dich. Nervt das manchmal?', 'Nein. Es zeigt, dass ich etwas richtig mache.', 'Ich versuche, das auszublenden und bei mir zu bleiben.', 'Lieber reden sie über mich als über die anderen.'],
    ['Was wäre für dich eine Enttäuschung bei diesem Turnier?', 'Alles außer dem Titel.', 'Wenn ich nicht mein bestes Darts zeige.', 'Wenn der Pokal nicht in meinen Koffer passt.'],
  ],
  under: [
    ['Kaum jemand hat dich auf dem Zettel. Was ist drin?', 'Unterschätzt mich ruhig. Umso schöner wird es.', 'Ich will mein bestes Darts zeigen – dann schauen wir.', 'Die Buchmacher werden sich noch wundern.'],
    ['Du bist hier krasser Außenseiter. Ist das ein Vorteil?', 'Ein riesiger. Ich habe nichts zu verlieren.', 'Ich nehme die Rolle gern an und spiele frei auf.', 'Außenseiter? Ich bin nur noch nicht entdeckt worden.'],
    ['Welche Runde wäre für dich schon ein Erfolg?', 'Das Finale. Mindestens.', 'Jede gewonnene Runde ist ein Geschenk.', 'Erfolg ist für mich nur der Pokal. Alles andere ist Urlaub.'],
    ['Der Buchmacher sieht dich als 50:1-Außenseiter. Kränkt dich das?', 'Nein. Es motiviert mich.', 'Quoten sind nur Zahlen.', 'Dann setzt jetzt mal schnell, solange es noch geht.'],
  ],
  top1: [
    ['Du bist die Nummer eins der Welt. Wie fühlt sich das an?', 'Wie zu Hause.', 'Es ist eine Ehre – und eine Verpflichtung.', 'Ungewohnt ist nur, dass mich alle jagen. Sollen sie.'],
    ['Alle wollen die Nummer eins stürzen. Spürst du die Zielscheibe auf dem Rücken?', 'Die Zielscheibe hängt an der Wand. Und da treffe ich.', 'Klar. Aber genau das macht mich besser.', 'Viele zielen. Wenige treffen.'],
  ],
  nearTop: [
    ['Du stehst auf Platz {rank}. Wie nah fühlt sich die Spitze an?', 'Zum Greifen nah. Dieses Turnier kann viel ändern.', 'Es fehlt noch einiges. Ich gehe Schritt für Schritt.', 'Die da oben sollten sich langsam umdrehen.'],
  ],
  // ----- Form & Serie -----
  formHi: [
    ['Du bist in Topform. Wie hältst du das Niveau?', 'Indem ich genau so weitermache. Ich fühl mich unschlagbar.', 'Viel Training, viel Ruhe – und ein bisschen Glück.', 'Das ist kein Hoch. Das ist mein neues Normal.'],
    ['Wer dich gerade spielen sieht, glaubt, das Board sei größer geworden. Was ist dein Geheimnis?', 'Kein Geheimnis. Nur Klasse.', 'Viele Stunden am Board, wenn keiner zuschaut.', 'Vielleicht sind die Boards der anderen einfach kleiner.'],
    ['Dein Average zuletzt war beeindruckend. Kann man das überhaupt noch steigern?', 'Ja. Ich bin noch lange nicht am Limit.', 'Ich weiß es nicht. Aber ich will es versuchen.', 'Fragt mich nach dem Turnier noch mal.'],
  ],
  formLo: [
    ['Die Ergebnisse zuletzt waren schwach. Was ist los?', 'Eine Delle. Diese Woche drehe ich das.', 'Ich bin selbst nicht zufrieden und arbeite hart daran.', 'Schwach? Schaut euch erst mal die anderen an.'],
    ['Man sieht dir an, dass es gerade nicht läuft. Zweifelst du an dir?', 'Nie. Zweifel sind etwas für andere.', 'Manchmal schon. Aber ich weiß, was ich kann.', 'Zweifeln tun nur die Leute, die mich nie haben spielen sehen.'],
    ['Was hast du im Training geändert, um aus dem Loch zu kommen?', 'Nichts. Das Loch hört von selbst auf.', 'Wurf neu analysiert, mehr Doppel geübt.', 'Ich habe aufgehört, eure Artikel zu lesen.'],
  ],
  crisis: [
    ['Man spricht von einer Formkrise. Wie kommst du da raus?', 'Krise? Ich brauche nur ein gutes Match.', 'Mit Geduld. Ich arbeite an den Kleinigkeiten.', 'Die Krise haben die Journalisten erfunden.'],
    ['Hast du in den letzten Wochen mal ans Aufhören gedacht?', 'Keine Sekunde. Ich komme stärker zurück.', 'Es gab dunkle Abende, ja. Aber die Liebe zum Spiel ist größer.', 'Aufhören? Damit ihr endlich Ruhe habt? Vergesst es.'],
  ],
  winRun: [
    ['{streak} Siege am Stück. Hast du vergessen, wie Verlieren geht?', 'Ich habe es nie gelernt.', 'Irgendwann reißt jede Serie. Ich genieße sie, solange sie hält.', 'Fragt meine Gegner, die wissen es gerade besser.'],
    ['Deine Siegesserie ist das Gesprächsthema der Tour. Hast du ein Ritual?', 'Mein Ritual heißt gewinnen.', 'Gleiche Routine, gleiches Frühstück – ich ändere nichts.', 'Mein Ritual ist geheim. Sonst kopiert es noch jemand.'],
  ],
  lossRun: [
    ['{loss} Niederlagen in Folge. Was muss sich ändern?', 'Nur das Ergebnis. Das Spiel ist da.', 'Ich muss die engen Legs wieder gewinnen. Daran arbeite ich.', 'Ändern müssen sich vor allem die Schlagzeilen über mich.'],
  ],
  lastWin: [
    ['Du kommst mit dem Sieg bei {last} hierher. Wie lange hast du gefeiert?', 'Kurz. Der nächste Pokal wartet.', 'Einen Abend mit der Familie – dann ging es zurück ans Board.', 'Ich feiere immer noch. Das hier ist die Fortsetzung.'],
    ['Nach dem Titel bei {last}: Bist du jetzt der Gejagte?', 'Ich war schon immer der Gejagte.', 'Ein Titel macht noch keinen Champion. Ich bleibe hungrig.', 'Wer mich jagen will, sollte schnell laufen.'],
  ],
  lastBad: [
    ['Bei {last} war für dich früh Schluss ({lastRes}). Was hast du daraus gelernt?', 'Dass so etwas nicht zweimal passiert.', 'Ich habe mir das Match angeschaut und ein paar Dinge erkannt.', 'Dass auch ein schlechter Tag von mir noch Gesprächsstoff ist.'],
    ['Nach dem Aus bei {last} war die Kritik laut. Liest du so etwas?', 'Nein. Ich schreibe lieber meine eigenen Geschichten.', 'Manchmal. Und manchmal ist die Kritik sogar berechtigt.', 'Ich lese es – und hebe es mir für meine Siegerrede auf.'],
  ],
  // ----- Menschen -----
  rival: [
    ['{rival} ist auch im Feld. Freust du dich auf ein Wiedersehen?', 'Wenn wir uns treffen, ist klar, wer weiterkommt.', 'Großer Spieler, großer Respekt. Das wären tolle Matches.', 'Ich hoffe, {rival} kommt so weit. Ich warte schon.'],
    ['Zwischen dir und {rival} knistert es. Würdest du zusammen ein Bier trinken?', 'Nach dem Match – auf meinen Sieg.', 'Klar. Am Board sind wir Rivalen, danach Kollegen.', 'Ein Bier? Ich lade ein, wenn ich gewonnen habe. Also nie.'],
    ['Was kann {rival} besser als du?', 'Ehrlich? Mir fällt nichts ein.', 'Die Doppel unter Druck sind stark. Davon kann man lernen.', 'Interviews geben. Am Board sieht das anders aus.'],
    ['Die Fans wünschen sich ein Duell zwischen dir und {rival}. Und du?', 'Ich auch. Dann wissen alle, wer besser ist.', 'Für die Fans wäre das toll. Ich nehme es, wie es kommt.', 'Ich wünsche mir, dass {rival} vorher noch etwas übt.'],
  ],
  topField: [
    ['Im Feld steht auch {top}. Wer ist der größere Favorit?', 'Ich. Ganz einfach.', '{top} hat mehr erreicht. Aber am Board ist alles offen.', '{top} hat die Titel. Ich habe die Zukunft.'],
    ['Möglicher Gegner in der späten Phase: {top}. Ein Wunschgegner?', 'Gerne. Die Großen will ich schlagen.', 'Ich denke nicht so weit. Erst die erste Runde.', 'Wunschgegner? Eher ein Wunschopfer.'],
  ],
  coach: [
    ['{coach} sitzt in der ersten Reihe. Was hat dir dein Coach mit auf den Weg gegeben?', '„Spiel dein Spiel.“ Mehr brauche ich nicht.', 'Viel Ruhe und ein paar Details an der Wurfbewegung.', '„Weniger reden.“ Klappt offensichtlich nicht.'],
  ],
  noCoach: [
    ['Fast alle Top-Spieler haben einen Coach. Du nicht. Warum?', 'Ich weiß am besten, was mir guttut.', 'Vielleicht ändert sich das bald. Gerade passt es so.', 'Ich coache mich selbst – und werde dafür sogar bezahlt.'],
  ],
  sponsor: [
    ['{sponsor} steht auf deinem Trikot. Wie wichtig sind Sponsoren für dich?', 'Sie setzen auf Sieg – und bekommen ihn.', 'Ohne Partner wäre die Tour kaum zu stemmen. Ich bin dankbar.', 'Sie zahlen für Aufmerksamkeit. Die liefere ich.'],
  ],
  young: [
    ['Mit {age} gehörst du zu den Jüngsten hier. Fühlt man sich da manchmal fehl am Platz?', 'Nein. Das Board fragt nicht nach dem Alter.', 'Ich lerne jeden Tag von den Erfahrenen.', 'Fehl am Platz sind eher die, die gegen mich verlieren.'],
    ['Was sagen deine Freunde von früher zu deinem Leben auf der Tour?', 'Sie wussten immer, dass es so kommt.', 'Sie halten mich am Boden. Dafür bin ich dankbar.', 'Die schauen zu und wollen Freikarten.'],
    ['Du spielst gegen Leute, die schon Titel hatten, als du noch zur Schule gingst. Komisch?', 'Nein. Ab jetzt sammle ich die Titel.', 'Manchmal schon. Ich habe sie im Fernsehen bewundert.', 'Ihre Zeit ist vorbei, meine fängt an.'],
  ],
  veteran: [
    ['Mit {age} gehörst du zu den Routiniers. Wie lange willst du noch spielen?', 'Solange ich gewinne – also noch lange.', 'Solange es Spaß macht und der Körper mitspielt.', 'Bis die Jungen gelernt haben, wie man gegen mich gewinnt.'],
    ['Die junge Generation drängt nach. Macht dir das Sorgen?', 'Nein. Ich gebe gern Nachhilfe.', 'Sie sind stark. Das hält mich wach.', 'Die müssen erst mal an mir vorbei.'],
    ['Was weißt du heute, was du als junger Spieler gern gewusst hättest?', 'Dass ich besser bin, als ich dachte.', 'Dass Geduld wichtiger ist als jede 180.', 'Dass die meisten Reporter nach drei Jahren wieder verschwinden.'],
  ],
  noTitle: [
    ['Dir fehlt noch der erste große Titel. Ist es diese Woche so weit?', 'Ja. Ich spüre es.', 'Wenn alles zusammenpasst – warum nicht?', 'Der erste Titel? Ich plane eher eine ganze Sammlung.'],
  ],
  manyTitles: [
    ['{titles} Titel stehen schon in deiner Vitrine. Was treibt dich noch an?', 'Platz für mehr.', 'Die Liebe zum Spiel. Die Titel sind ein schöner Nebeneffekt.', 'Die Gesichter der anderen, wenn ich wieder gewinne.'],
  ],
  home: [
    ['Heimspiel in {city}! Wie sehr hilft dir das Publikum?', 'Mit diesen Fans im Rücken bin ich kaum zu schlagen.', 'Es ist besonders. Ich will den Leuten etwas zurückgeben.', 'Meine Gegner tun mir jetzt schon leid.'],
    ['Wie viele Karten hast du für Familie und Freunde besorgt?', 'Genug für eine Siegesfeier.', 'Viel zu viele. Meine Telefonrechnung ist explodiert.', 'Die ganze Halle. Die anderen dürfen zuschauen.'],
  ],
  nine: [
    ['Du hast schon einen Neun-Darter auf dem Konto. Kommt diese Woche der nächste?', 'Wenn die Bühne groß genug ist – gern.', 'Den kann man nicht planen. Aber man darf hoffen.', 'Ich spiele nur noch perfekte Legs. Der Rest ist Aufwärmen.'],
  ],
  vision: [
    ['Du hast als Ziel „{vision}“ ausgegeben. Bleibt es dabei?', 'Absolut. Und dieses Turnier ist der nächste Schritt.', 'Das ist ein langer Weg. Heute zählt nur das erste Match.', 'Vielleicht war das Ziel sogar zu klein.'],
  ],
  money: [
    ['Es geht um {prize} für den Sieger. Denkst du daran?', 'Ich denke an den Pokal. Das Geld kommt dann von selbst.', 'Das Geld ist schön, aber die Ehre zählt mehr.', 'Das Konto ist schon eingeplant.'],
    ['Was würdest du dir von {prize} als Erstes kaufen?', 'Einen größeren Schrank für die Pokale.', 'Ich würde meinen Eltern etwas zurückgeben.', 'Ein Board aus Gold. Treffe ich eh.'],
    ['Spielt man anders, wenn so viel Geld auf dem Spiel steht?', 'Nein. Ich spiele immer um den Sieg.', 'Man spürt es. Aber man darf nicht daran denken.', 'Ja. Teurer – für die Gegner.'],
  ],
  // ----- Turniere -----
  t_wc: [
    ['Weltmeisterschaft – die größte Bühne des Sports. Was bedeutet sie dir?', 'Alles. Und ich bin bereit, sie zu besitzen.', 'Davon habe ich als Kind geträumt. Jetzt bin ich hier.', 'Für die anderen ist es die größte Bühne. Für mich ist es mein Wohnzimmer.'],
    ['Weihnachten und Neujahr auf der Tour statt bei der Familie. Fällt dir das schwer?', 'Die beste Bescherung ist der Pokal.', 'Ein bisschen. Aber meine Familie sitzt in Gedanken mit im Saal.', 'Meine Familie hat schon die Siegerparty geplant.'],
    ['Sets statt Legs, lange Matches, verrückte Stimmung. Liegt dir das WM-Format?', 'Je länger das Match, desto besser für mich.', 'Man braucht Geduld. Daran habe ich gearbeitet.', 'Lange Matches sind gut. Dann leiden meine Gegner länger.'],
    ['Hast du dir schon eine Rede für den Fall der Fälle überlegt?', 'Ja. Sie ist kurz: Danke, und bis nächstes Jahr.', 'Nein. Das wäre zu früh und bringt Unglück.', 'Ich habe zwei. Eine für den Pokal, eine für die Kritiker.'],
  ],
  t_matchplay: [
    ['Lange Formate, heiße Sommerhalle. Wer hält hier am längsten durch?', 'Ich. Je länger, desto stärker werde ich.', 'Wer am konstantesten bleibt. Daran arbeite ich.', 'Die anderen sollten schon mal Wasser bunkern.'],
    ['Man sagt, beim Matchplay zählt Ausdauer mehr als Glanz. Stimmt das?', 'Ich habe beides.', 'Da ist was dran. Man muss Durststrecken aushalten.', 'Glanz reicht, wenn man so viel davon hat wie ich.'],
    ['Viele sagen, das hier ist das schönste Turnier des Jahres. Siehst du das auch so?', 'Es wird noch schöner, wenn ich gewinne.', 'Die Stimmung ist einmalig. Ich liebe diese Woche.', 'Schön für mich, weniger schön für die anderen.'],
  ],
  t_gp: [
    ['Hier musst du mit einem Doppel starten. Fluch oder Segen?', 'Segen. Mein Doppel sitzt.', 'Eine echte Herausforderung. Ich habe extra viel geübt.', 'Ein Fluch – für alle, die nicht so gut auf Doppel treffen wie ich.'],
    ['Viele Favoriten scheitern früh am Doppelstart. Wie verhinderst du das?', 'Indem ich gleich mit dem ersten Dart treffe.', 'Ruhig bleiben, auch wenn der Start holpert.', 'Ich lasse den Favoriten gern den Vortritt beim Scheitern.'],
    ['Satzmodus und Doppelstart. Ist das hier das kniffligste Format?', 'Für die anderen vielleicht.', 'Es ist eigen. Genau deshalb macht es Spaß.', 'Knifflig ist nur, wie man gegen mich gewinnen soll.'],
  ],
  t_open: [
    ['Offene Auslosung, Amateure gegen Profis. Ist das hier das verrückteste Turnier des Jahres?', 'Verrückt ist gut. Ich bin bereit für alles.', 'Genau das macht den Reiz aus. Jeder kann jeden schlagen.', 'Verrückt wird es erst, wenn mich jemand schlägt.'],
    ['Auf einem Nebenboard gegen einen Amateur – fürchtest du so ein Match?', 'Nein. Ich nehme jeden Gegner ernst und schlage ihn trotzdem.', 'Gerade diese Matches sind gefährlich. Respekt gehört dazu.', 'Die Amateure sollen ein Foto mit mir machen – nach dem Match.'],
    ['Die Auslosung wird live gezogen, Runde für Runde. Schaust du zu?', 'Nein. Egal wer kommt – ich bin bereit.', 'Ja, das gehört zum Spaß dazu.', 'Ich schaue, wer das Pech hat.'],
  ],
  t_gs: [
    ['Gruppenphase statt K.-o.: Kannst du dir einen Fehlstart erlauben?', 'Ich plane keinen Fehlstart.', 'Man hat eine zweite Chance – aber darauf verlasse ich mich nicht.', 'Fehlstarts sind etwas für die anderen in meiner Gruppe.'],
    ['Hier treffen die Besten aller Touren aufeinander. Wer hat dich bei der Auslosung überrascht?', 'Niemand. Ich spiele gegen das Board.', 'Ein paar starke Namen. Das wird eine harte Gruppe.', 'Überrascht war eher meine Gruppe, als sie meinen Namen gehört hat.'],
    ['Hier spielen auch Stars anderer Verbände mit. Ist das ein Kräftemessen der Welten?', 'Ja. Und ich vertrete meine Welt mit Stolz.', 'Es ist spannend, sich mit anderen zu messen.', 'Ein Kräftemessen? Ich sehe eher eine Lehrstunde.'],
  ],
  t_pl: [
    ['Eine ganze Liga-Saison, Woche für Woche. Wie teilst du dir die Kräfte ein?', 'Ich will jeden Abend gewinnen. Kräfte einteilen tun die anderen.', 'Konstanz ist alles. Ein schlechter Abend ist kein Drama.', 'Ich teile mir nur die Punkte ein – die meisten für mich.'],
    ['Nur die Besten spielen in dieser Liga. Ist das eine Auszeichnung oder Stress?', 'Eine Auszeichnung, die ich mir verdient habe.', 'Beides. Ich bin stolz, dabei zu sein.', 'Stress haben die, die gegen mich ran müssen.'],
    ['Jede Woche eine andere Stadt. Wo ist das Publikum am lautesten?', 'Dort, wo ich gewinne.', 'Überall besonders. Ich freue mich auf jeden Abend.', 'Am lautesten ist es immer, wenn ich auf die Bühne komme.'],
  ],
  t_masters: [
    ['Nur geladene Spieler sind hier dabei. Fühlst du dich als Teil der Elite?', 'Ich bin nicht Teil der Elite. Ich will ihr Kopf sein.', 'Es ist eine Ehre, in dieser Runde zu stehen.', 'Elite? Ich sehe hier vor allem Gegner.'],
    ['Kurzes Format, keine Zeit zum Reinkommen. Liegt dir das?', 'Ich bin ab dem ersten Dart da.', 'Man muss sofort hellwach sein. Ich habe mich darauf vorbereitet.', 'Kurze Formate sind gut – dann sind meine Gegner schneller erlöst.'],
  ],
  t_ec: [
    ['Bei der Europameisterschaft ist das Publikum besonders international. Merkst du das?', 'Ich spüre nur, dass sie einen Sieger sehen wollen.', 'Ja, die Stimmung ist bunt und herzlich. Ich liebe das.', 'Ich merke vor allem, dass alle gegen mich singen. Gut so.'],
    ['Viele Kontinental-Stars, wenig Zeit. Wer ist dein Geheimfavorit?', 'Ich. Und das ist kein Geheimnis.', 'Da gibt es viele starke Spieler. Ich lasse mich überraschen.', 'Geheim ist nur, wer gegen mich bestehen kann.'],
  ],
  t_finals: [
    ['Die Besten der Players-Serie kommen hier zusammen. Was bedeutet dir dieser Titel?', 'Er wäre der Lohn für ein ganzes Jahr Arbeit.', 'Ich habe ihn noch nicht. Darum bedeutet er mir viel.', 'Er bedeutet mir so viel, dass ich ihn mitnehme.'],
    ['Ein riesiges Feld, kurze Matches. Wie schützt du dich vor einer Überraschung?', 'Indem ich die Überraschung bin.', 'Volle Konzentration ab dem ersten Leg.', 'Die Überraschung wäre, wenn mich jemand schlägt.'],
  ],
  t_ws: [
    ['Weit weg von zu Hause, neue Fans, neue Bühne. Wie gehst du mit dem Jetlag um?', 'Jetlag haben nur Verlierer.', 'Viel Wasser, viel Schlaf und ein bisschen Sightseeing.', 'Ich spiele im Schlaf besser als andere wach.'],
    ['Die Fans hier sehen dich nur selten live. Was willst du ihnen zeigen?', 'Weltklasse-Darts.', 'Dass sich das Warten gelohnt hat.', 'Wie man einen Pokal hochhebt.'],
    ['Was hast du von der Stadt schon gesehen?', 'Das Hotel, die Halle und bald die Siegerehrung.', 'Ein bisschen. Ich will mir nach dem Turnier mehr anschauen.', 'Genug, um zu wissen, dass sie mich lieben werden.'],
  ],
  // ----- Bunte Fragen von Reportern -----
  fun: [
    ['Ein Fan fragt: Was isst du vor einem großen Match?', 'Nur das, was Sieger essen.', 'Etwas Leichtes – Nudeln, ein Wasser, fertig.', 'Die Hoffnung meiner Gegner.'],
    ['Welcher Checkout ist dein Lieblings-Checkout?', 'Der, der das Match beendet.', '121. Den habe ich als Kind stundenlang geübt.', 'Der 170er. Weil er die anderen so leise macht.'],
    ['Wenn du kein Dartsprofi wärst, was wärst du dann?', 'Wahrscheinlich trotzdem Weltklasse – irgendwo.', 'Vermutlich hätte ich einen ganz normalen Job und würde abends spielen.', 'Reporter. Dann würde ich mir bessere Fragen stellen.'],
    ['Dein Walk-on-Song ist Kult. Wie hast du ihn ausgesucht?', 'Er passt zu mir: laut und unaufhaltsam.', 'Er erinnert mich an zu Hause.', 'Ich wollte, dass die Gegner ihn noch tagelang im Ohr haben.'],
    ['Ein Kind hat dir einen Brief geschrieben und fragt, wie man Profi wird. Was antwortest du?', 'Jeden Tag üben – und nie aufgeben.', 'Spaß haben. Der Rest kommt mit der Zeit.', 'Erst mal bei mir in die Lehre gehen.'],
    ['Wie viele Stunden trainierst du pro Tag wirklich?', 'Genug, um hier zu gewinnen.', 'Drei bis vier gute Stunden. Qualität vor Quantität.', 'Weniger als die anderen. Ich brauche nicht so viel.'],
    ['Welchen Gegner aus der Geschichte hättest du gern einmal gespielt?', 'Die größten Legenden. Und ich hätte gewonnen.', 'Die Legenden, mit denen ich aufgewachsen bin. Ein Traum.', 'Alle. Damit die Geschichtsbücher neu geschrieben werden.'],
    ['Bist du abergläubisch? Hast du einen Glücksbringer dabei?', 'Mein Glücksbringer ist mein Wurfarm.', 'Ein kleines Andenken von meiner Familie, immer in der Tasche.', 'Ja. Er heißt Talent.'],
    ['Die Fans haben ein Lied über dich gedichtet. Kannst du mitsingen?', 'Ich singe es nach dem Finale vor.', 'Ich kenne nur den Refrain. Aber es macht mich stolz.', 'Ich würde es singen, aber dann wollen alle ein Autogramm.'],
    ['Was war der peinlichste Moment deiner Karriere?', 'Mir passieren keine peinlichen Momente.', 'Einmal habe ich vor Publikum das falsche Doppel angesagt. Ich lache heute noch.', 'Der peinlichste Moment war die Frage gerade.'],
    ['Social Media oder lieber offline vor einem Turnier?', 'Ich poste nach dem Sieg.', 'Handy aus, Kopf frei. So funktioniert es für mich.', 'Ich schaue rein, um zu lesen, wer schon wieder an mir zweifelt.'],
    ['Wie entspannst du dich zwischen den Sessions?', 'Ich gehe in Gedanken schon mal die Siegerrede durch.', 'Spaziergang, Musik, ein bisschen Ruhe.', 'Ich schaue mir die Matches meiner Gegner an und lächle.'],
    ['Wie oft wirst du auf der Straße erkannt?', 'Immer öfter. Und nach dieser Woche noch öfter.', 'Manchmal. Und die Leute sind fast immer nett.', 'Ständig. Meistens fragen sie, wann ich endlich verliere.'],
    ['Ein Kollege meinte, du seist der beste Trainingspartner der Tour. Was sagst du?', 'Kein Wunder – man lernt viel von mir.', 'Das freut mich. Wir pushen uns gegenseitig.', 'Im Training lasse ich sie gewinnen. Damit sie motiviert bleiben.'],
    ['Welches Doppel ist dein Angstdoppel?', 'Ich habe keine Angst vor Doppeln.', 'Doppel 7 zickt manchmal. Aber ich arbeite dran.', 'Das verrate ich nicht – sonst stellen mir alle es dahin.'],
    ['Wenn du heute Abend einen Wunsch frei hättest?', 'Ein Pokal reicht.', 'Ein gutes Match mit tollem Publikum.', 'Dass meine Gegner morgen mit dem falschen Fuß aufstehen.'],
    ['Wie gehst du mit Pfiffen aus dem Publikum um?', 'Ich nehme sie als Applaus für meine Stärke.', 'Ich blende sie aus und konzentriere mich auf mein Spiel.', 'Je lauter die Pfiffe, desto besser treffe ich.'],
    ['Wer ist dein größter Fan?', 'Ich selbst.', 'Meine Familie. Ohne sie wäre ich nicht hier.', 'Mein Kontostand.'],
    ['Wie viele Darts hast du zu Hause herumliegen?', 'Nur die, die gewinnen.', 'Ehrlich? Eine ganze Schublade voll. Jedes Set erzählt eine Geschichte.', 'Genug, um jedem Gegner eins zum Abschied zu schenken.'],
    ['Würdest du lieber eine 180 werfen oder ein 170er-Finish?', 'Beides in derselben Aufnahme – wenn das ginge.', 'Das Finish. Es entscheidet Legs.', 'Die 180. Weil das Publikum dann für mich schreit.'],
    ['Welcher Spieler auf der Tour ist der lustigste?', 'Ich. Aber nur, wenn ich gewinne.', 'Da gibt es einige. Backstage wird viel gelacht.', 'Der, der glaubt, mich schlagen zu können.'],
    ['Hast du schon mal ein Board vor Wut zerlegt?', 'Nein. Das Board ist mein Freund.', 'Als Jugendlicher einmal. Meine Eltern waren nicht begeistert.', 'Nein – aber einige Gegner nach dem Match gegen mich.'],
    ['Wie würdest du dein Spiel in drei Worten beschreiben?', 'Schnell. Präzise. Gnadenlos.', 'Ruhig, ehrlich, fleißig.', 'Zu gut für euch.'],
    ['Ein Zuschauer hat ein Schild mit deinem Gesicht gebastelt. Gefällt es dir?', 'Ein Kunstwerk. Ich unterschreibe es nach dem Sieg.', 'Das rührt mich wirklich. Danke dafür.', 'Ich hoffe, die Nase ist nicht zu groß geraten.'],
    ['Was ist auf deiner Playlist kurz vor dem Walk-on?', 'Nur Songs, die nach Sieg klingen.', 'Ruhige Musik. Ich will nicht zu aufgedreht sein.', 'Die Stille der Halle, wenn mein Gegner verliert.'],
    ['Ist Darts eigentlich ein Sport?', 'Frag mal meinen Wurfarm nach zehn Stunden Training.', 'Konzentration, Technik, Nerven – für mich ganz klar ja.', 'Für die, die es nicht können, eher nicht.'],
    ['Du darfst einen Gast in die Halle einladen – wen?', 'Jemanden, der mir den Pokal überreicht.', 'Meinen ersten Trainer aus dem Verein.', 'Den Reporter, der mich letztes Jahr abgeschrieben hat.'],
    ['Machst du nach einem verlorenen Match noch Training?', 'Selten nötig.', 'Oft ja. Ich will den Kopf freibekommen.', 'Ich verliere zu selten, um das zu wissen.'],
    ['Was sagt deine Familie, wenn du im Fernsehen spielst?', 'Sie wissen, dass sie gleich jubeln dürfen.', 'Meine Mutter schaut oft nur mit einem Auge – sie ist zu nervös.', 'Sie stellen den Ton lauter, wenn ich rede.'],
    ['Welche Zahl auf dem Board magst du am wenigsten?', 'Keine. Ich treffe sie alle.', 'Die 3. Da landet mein Dart, wenn ich unsauber werfe.', 'Die Zahl auf dem Konto meiner Gegner nach dem Turnier.'],
    ['Wenn dein Leben ein Film wäre – welcher Titel?', 'Unaufhaltsam.', 'Ein langer Weg.', 'Game On – Teil 1 von vielen.'],
    ['Was machst du in den letzten fünf Minuten vor dem Match?', 'Ich stelle mir den Pokal vor.', 'Tief durchatmen und ein paar Würfe am Practice-Board.', 'Ich schaue meinem Gegner beim Nervöswerden zu.'],
    ['Wirst du vor großen Matches abergläubisch?', 'Nein. Ich verlasse mich auf mein Können.', 'Ein bisschen. Gleiche Socken, gleiche Reihenfolge.', 'Abergläubisch sind die, die auf Glück hoffen müssen.'],
    ['Was würdest du an den Regeln im Darts ändern, wenn du könntest?', 'Nichts. Ich gewinne mit den jetzigen gut.', 'Vielleicht mehr Pausen bei langen Matches für die Fans.', 'Ab sofort zählt jeder meiner Würfe doppelt.'],
  ],
};
function pressCtx(T) {
  const P = pro(), u = U(), last = (S.history || []).find(h => h.season === S.season) || null;
  const ev = S.calendar && S.calendar[T.evIdx], city = ev && ev.city;
  const cityC = city && typeof CITY !== 'undefined' && CITY[city] ? CITY[city][2] : null;
  const field = new Set(T.field || T.cur || []);
  const top = ranking().find(p => !p.user && field.has(p.id));
  return { P, u, last, city, home: cityC && cityC === u.country, top, rk: oom(u) > 0 ? rankOf(0) : 999, field };
}
function pressQuestions(T) {
  const P = pro(), C = pressCtx(T);
  const must = [], opt = [];
  // Pflicht-Situationen (wichtig, kommen fast immer)
  const prevW = ((S.honours || {})[T.type] || [])[0];
  if (prevW && prevW.w === 0) must.push('defend');
  else if (!S.history.some(h => h.name === T.name || (h.type === T.type && EV[T.type].major))) must.push('debut');
  const rv = typeof rivalsList === 'function' ? rivalsList().find(r => r.ann && C.field.has(r.id)) : null;
  if (rv) must.push('rival');
  if (P.crisis) must.push('crisis');
  // Turnierfrage
  const tk = 't_' + (T.type === 'plo' ? 'pl' : T.type === 'wsf' ? 'ws' : T.type);
  if (PRESS_POOL[tk]) opt.push(tk, tk);
  // Lage
  if (C.rk === 1) opt.push('top1', 'top1'); else if (C.rk <= 8) opt.push('fav'); else if (C.rk <= 20) opt.push('nearTop', 'under'); else opt.push('under');
  if (!P.crisis) { if (P.form >= 5) opt.push('formHi'); else if (P.form <= -4) opt.push('formLo'); }
  if ((P.winRun || 0) >= 4) opt.push('winRun', 'winRun');
  if ((P.lossRun || 0) >= 3) opt.push('lossRun');
  if (C.last && C.last.res === 'Sieger') opt.push('lastWin', 'lastWin');
  else if (C.last && !/Sieger|Finalist|Halbfinale|Viertelfinale/.test(C.last.res || '')) opt.push('lastBad');
  if (C.top && (!rv || rv.id !== C.top.id)) opt.push('topField');
  if (coachOf()) opt.push('coach'); else if (C.rk <= 16) opt.push('noCoach');
  if (typeof activeSponsor === 'function' && activeSponsor('main')) opt.push('sponsor');
  if (C.u.age <= 23) opt.push('young'); else if (C.u.age >= 36) opt.push('veteran');
  const nT = (S.titles || []).length;
  if (!nT) opt.push('noTitle'); else if (nT >= 5) opt.push('manyTitles');
  if (C.home) opt.push('home', 'home');
  if ((C.u.nineC || 0) > 0) opt.push('nine');
  if (P.vision && !P.vision.done) opt.push('vision');
  if ((EV[T.type].prize || [])[0] >= 100000) opt.push('money');
  opt.push('fun', 'fun', 'fun');
  // Auswahl: Pflichtfragen zuerst (höchstens 2), dann zufällig gemischt, jede Situation nur einmal
  const keys = [...new Set(must)].slice(0, 2);
  const pool = R.shuffle ? R.shuffle(opt.slice()) : opt.slice().sort(() => Math.random() - 0.5);
  for (const k of pool) {
    if (keys.length >= 3) break;
    if (k === 'fun' ? keys.filter(x => x === 'fun').length < 2 : !keys.includes(k)) keys.push(k);
  }
  while (keys.length < 3) keys.push('fun');
  // pro Situation eine Frage, die du möglichst lange nicht hattest
  P.pressSeen = P.pressSeen || [];
  const usedNow = new Set();
  const picks = keys.map(k => {
    const L = PRESS_POOL[k] || PRESS_POOL.fun;
    const ids = L.map((_, i) => k + ':' + i).filter(id => !usedNow.has(id));
    const fresh = ids.filter(id => !P.pressSeen.includes(id));
    const id = R.pick(fresh.length ? fresh : ids.length ? ids : [k + ':0']);
    usedNow.add(id);
    return id;
  });
  P.pressSeen = [...P.pressSeen.filter(x => !picks.includes(x)), ...picks].slice(-80);
  return { keys: picks, rival: rv ? rv.id : null, top: C.top ? C.top.id : null };
}
function pressQ(id) {
  const [k, i] = String(id).split(':');
  const L = PRESS_POOL[k] || PRESS_POOL.fun;
  const v = L[+i || 0] || L[0];
  return { k, q: v[0], c: v[1], h: v[2], p: v[3] };
}
function maybePress(T) {
  const P = pro(); if (!P || !T || S.ended) return false;
  if (!isTv(T.type) || T.stage === 'qual' || T.stage === 'wcup') return false;
  if (T.type === 'pl' && !(S.calendar[T.evIdx] && S.calendar[T.evIdx].night === 1)) return false;
  const key = S.season + ':' + T.evIdx;
  if (P.press[key]) return false;
  P.press = { [key]: 1 };
  const { keys, rival, top } = pressQuestions(T);
  S.pressPending = { T: { name: T.name, type: T.type }, keys, rival, top, i: 0, fx: [], key };
  save();
  setTimeout(showPress, 350);
  return true;
}
function pressFill(t, A) {
  const P = pro(), u = U(), last = (S.history || []).find(h => h.season === S.season);
  const c = coachOf(), sp = typeof activeSponsor === 'function' ? activeSponsor('main') : null;
  const ev = S.calendar && S.calendar.find(e => e.name === A.T.name);
  const V = {
    me: u.name.split(' ')[0], event: A.T.name, rank: oom(u) > 0 ? rankOf(0) : '–',
    rival: A.rival != null && P_(A.rival) ? P_(A.rival).name : 'dein Rivale', top: A.top != null && P_(A.top) ? P_(A.top).name : 'die Nummer eins',
    vision: P.vision ? P.vision.t : '', prize: money((EV[A.T.type].prize || [0])[0]),
    last: last ? last.name : 'dem letzten Turnier', lastRes: last ? last.res : '', titles: (S.titles || []).length, age: u.age,
    coach: c ? c.n : 'Dein Coach', sponsor: sp ? sp.name : 'Dein Sponsor', streak: P.winRun || 0, loss: P.lossRun || 0,
    city: ev && ev.city ? ev.city : 'deiner Heimat', country: (COUNTRIES[u.country] || {}).name || '', nick: u.nick || u.name,
  };
  return String(t).replace(/\{(\w+)\}/g, (m, k) => V[k] != null ? V[k] : m);
}
function showPress() {
  const A = S && S.pressPending; if (!A) return;
  const Q = pressQ(A.keys[A.i]);
  modal(`<span class="kicker">Pressekonferenz · ${esc(A.T.name)} · Frage ${A.i + 1}/${A.keys.length}</span><h2>Vor dem Turnier</h2>
    <div class="iv-q">${ic('mic', 18)}<p>„${esc(pressFill(Q.q, A))}“</p></div>
    <div class="iv-ans">${['c', 'h', 'p'].map(t => `<button class="iv-opt t-${t}" onclick="answerPress('${t}')"><span>${IV_TONE[t]}</span>„${esc(pressFill(Q[t], A))}“</button>`).join('')}</div>
    <p class="hint">Was du sagst, beeinflusst deine Form, Fans, Sponsoren und die Motivation deiner Gegner.</p>`);
  $('#modal').dataset.lock = '1';
}
function answerPress(tone) {
  const A = S.pressPending, P = pro(); if (!A) return closeModal();
  const Q = pressQ(A.keys[A.i]), k = Q.k, c = coachOf(), m = eq('press') * (c && c.press ? c.press : 1);
  S.motive = S.motive || {};
  if (tone === 'c') { formAdd(0.5 * m); popAdd(0.7); S.motive.next = { f: 1.01 }; A.fx.push('c'); }
  else if (tone === 'h') { formAdd(0.25 * m); popAdd(0.35); S.sponsorMood = (S.sponsorMood || 0) + 1; A.fx.push('h'); }
  else {
    formAdd(0.35 * m); popAdd(1.8); S.sponsorMood = (S.sponsorMood || 0) - 1; S.motive.next = { f: 1.02 }; A.fx.push('p');
    if (k === 'rival' && A.rival != null) {
      const r = S.rivals[A.rival]; if (r) r.heat = clamp(r.heat + 10, 0, 100);
      S.motive[A.rival] = { f: 1.03, once: true };
    }
  }
  A.ans = A.ans || []; A.ans.push(pressFill(Q[tone], A));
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
  if (P.crisis) warn.push(`<div class="pwarn bad">${ic('down', 14)}<span><b>Formkrise</b>${esc(P.crisis.why)} Siege, Training und ein Trainingslager helfen.</span></div>`);
  if (P.camp) warn.push(`<div class="pwarn good">${ic('train', 14)}<span><b>Trainingslager ${P.camp.done}/${P.camp.need}</b>noch ${Math.max(0, Math.ceil((P.camp.until - Date.now()) / 86400000))} Tage · jede Einheit in der App zählt</span></div>`);
  return `<button class="prostrip" onclick="TAB='pro';renderHub()">
      <div><span class="kicker">Form</span><b class="${P.form >= 2.5 ? 'green' : P.form <= -2.5 || P.crisis ? 'redt' : ''}">${formLabel()}</b></div>
      <div><span class="kicker">Vorteil</span><b>${(() => { const d = (1 - proEdge()) * 100; return Math.abs(d) < 0.3 ? '±0 %' : (d > 0 ? '+' : '−') + f1(Math.abs(d)).replace('.', ',') + ' %'; })()}</b></div>
      <div><span class="kicker">Coach</span><b>${coachOf() ? esc(coachOf().n.split(' ').slice(-1)[0]) : '–'}</b></div></button>${warn.join('')}`;
}
function hubPro() {
  const P = pro();
  if (S.ended) return `<div class="hero t-wm"><div class="evname">Karriere beendet</div><div class="meta">${S.ended.tier ? 'Hall of Fame: ' + S.ended.tier : 'Ehrengalerie'} · ${S.ended.score} Punkte</div>
    <button class="btn primary block" onclick="renderHallOfFame()">Hall of Fame ansehen</button></div>${typeof brandRowHTML === 'function' ? '<div class="sec">Geschäfte</div>' + brandRowHTML() : ''}`;
  const c = coachOf(), tip = coachTip();
  let h = `<div class="bigstat"><div><span class="kicker">Karriere-Form</span><div class="huge">${P.form >= 0 ? '+' : '−'}${f1(Math.abs(P.form)).replace('.', ',')}</div><span class="mut small">${formLabel()}</span></div>
</div>
    ${formGaugeHTML(P.form)}
    <p class="hint">${esc(edgeText())} Form steigt durch echtes Training in der App, Siege, Trainingslager und gute Auftritte vor der Presse.</p>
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
);
