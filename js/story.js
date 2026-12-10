/* ============================================================
   DARTS – Karriere-Atmosphäre
   Popularität & Fans · Interviews · Rivalitäten & Storylines ·
   Druck (Anzeige) · Trophäenschrank · Saisonrückblick
   ============================================================ */

/* ---------------- Popularität & Fans ---------------- */
function popOf() { return S && S.pop != null ? S.pop : 6; }
// Follower aus der Popularität (0 → 400, 50 → ~20.000, 100 → ~1 Mio.)
function fansOf(pop = popOf()) { return Math.round(400 * Math.exp(pop * 0.078) / 10) * 10; }
function fmtFans(n) {
  if (n >= 1e6) return (n / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Mio.';
  if (n >= 1e4) return Math.round(n / 1000) + 'k';
  if (n >= 1000) return (n / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + 'k';
  return String(n);
}
function popLabel(p = popOf()) {
  return p >= 85 ? 'Superstar' : p >= 70 ? 'Publikumsliebling' : p >= 50 ? 'Bekanntes Gesicht' : p >= 32 ? 'Aufsteiger' : p >= 16 ? 'Geheimtipp' : 'Unbekannt';
}
// Änderung mit abnehmendem Zuwachs nach oben; gibt die echte Änderung zurück
function popAdd(d) {
  if (d > 0 && typeof proPopMult === 'function') d *= proPopMult();
  const old = popOf();
  const eff = d > 0 ? d * (1 - old / 125) : d;
  S.pop = +clamp(old + eff, 0, 100).toFixed(2);
  return S.pop - old;
}
// Wohin die Popularität ohne Ereignisse langsam zurückfällt
function popBaseline() {
  const rk = oom(U()) > 0 ? rankOf(0) : 400;
  return clamp(52 - Math.log2(rk) * 6.5, 2, 52) + Math.min(15, S.titles.filter(t => t.major).length * 3);
}
// Bekanntheit eines KI-Spielers (für Publikum & Storylines)
function aiPop(p) { const rk = rankOf(p.id) || 300; return clamp(52 - Math.log2(rk) * 6.5 + (p.majors || 0) * 3, 2, 95); }

/* ---------------- Nach jedem eigenen Karriere-Match ---------------- */
function storyAfterMatch(M, kind, oppId) {
  S.mlog = S.mlog || []; S.rivals = S.rivals || {};
  const st = M.stats[0], won = M.winner === 0, T = S.activeTour, ev = T ? S.calendar[T.evIdx] : null;
  const type = T ? T.type : null, tv = type && isTv(type);
  const round = T ? (T.stage === 'qual' ? 'Qualifikation' : T.stage === 'groups' ? 'Gruppenphase' : roundName(T.rounds, T.round)) : '';
  const entry = { s: S.season, y: seasonYear(), kw: ev ? ev.kw : curKw(), e: T ? T.name : '', t: type, r: round, opp: oppId, or: oppId != null ? rankOf(oppId) : null,
    sc: scoreText(M), a: +statAvg(st).toFixed(1), w: won, hi: st.hiCo || 0, m180: st.s180 || 0, nine: st.nine || 0 };
  S.mlog.push(entry); if (S.mlog.length > 400) S.mlog.shift();
  // Popularität
  let d = won ? (tv ? 1.2 : 0.5) : (tv ? -0.5 : -0.25);
  d += (st.s180 || 0) * (tv ? 0.15 : 0.05);
  if ((st.hiCo || 0) >= 150) d += 1;
  if (st.nine) d += 8;
  if (won && entry.or && entry.or <= 8 && rankOf(0) > 24) d += 2.5; // Überraschungssieg
  popAdd(d);
  // Siegesserie
  const lastRes = S.mlog.slice(-12).reverse();
  let streak = 0; for (const x of lastRes) { if (x.w) streak++; else break; }
  if (won && (streak === 5 || streak === 10)) addNews(`Serie: ${streak} Siege in Folge – die Darts-Welt schaut auf dich.`, 'good');
  if (oppId != null && !(M.p[0] && M.p[0].team)) { rivalUpdate(M, oppId, won, entry); if (typeof talentRival === 'function') talentRival(oppId, won); }
  // Motivation aus Interviews ist verbraucht
  if (S.motive) { delete S.motive.next; if (S.motive[oppId] && S.motive[oppId].once) delete S.motive[oppId]; }
}

/* ---------------- Rivalitäten ---------------- */
function rivalOf(id) { return (S.rivals || {})[id] || null; }
function rivalUpdate(M, oppId, won, entry) {
  const r = S.rivals[oppId] || (S.rivals[oppId] = { m: 0, w: 0, l: 0, close: 0, heat: 0, prov: 0, ann: false, streak: 0 });
  const arr = M.fmt.sets ? M.sets : M.legs;
  const close = Math.abs(arr[0] - arr[1]) <= 1;
  r.m++; won ? r.w++ : r.l++;
  if (close) r.close++;
  const big = entry.t && (EV[entry.t] || {}).major && /Finale|Halbfinale/.test(entry.r);
  r.heat = clamp(r.heat + (close ? 14 : 5) + (big ? 8 : 0) + (r.m >= 3 ? 2 : 0), 0, 100);
  r.streak = won ? Math.max(1, (r.streak > 0 ? r.streak : 0) + 1) : Math.min(-1, (r.streak < 0 ? r.streak : 0) - 1);
  r.last = { y: entry.y, kw: entry.kw, e: entry.e, r: entry.r, w: won, sc: entry.sc };
  const o = P(oppId), nm = o.name, sur = nm.split(' ').slice(-1)[0];
  if (!r.ann && r.heat >= 40 && r.m >= 3) {
    r.ann = true;
    addNews(`SCHLAGZEILE: „Die neue Rivalität der Tour“ – Du gegen ${nm}. ${r.w}:${r.l} nach ${r.m} Duellen, ${r.close} davon hauchdünn.`, 'big');
    addMail({ type: 'info', from: 'Darts Daily', subject: `Interviewanfrage: Du und ${sur}`, body: `Hallo ${U().name.split(' ')[0]},\n\ndie Fans sprechen nur noch über eure Duelle: ${r.w}:${r.l} nach ${r.m} Matches, ${r.close}× ging es bis zum Schluss.\n\nWir bringen nächste Woche eine große Geschichte über eure Rivalität. Beim nächsten Aufeinandertreffen ist die Halle garantiert voll.\n\nDie Redaktion` });
    popAdd(2);
  } else if (r.ann) {
    const lines = won
      ? [`Rivalen-Duell an dich: ${sur} muss sich erneut geschlagen geben (Bilanz ${r.w}:${r.l}).`, `Du gewinnst das nächste Kapitel gegen ${sur} – ${entry.sc}.`]
      : [`${sur} schlägt zurück: Rivalen-Duell verloren (${entry.sc}, Bilanz ${r.w}:${r.l}).`, `Bittere Pleite im Rivalen-Duell gegen ${sur} (${entry.sc}).`];
    addNews(R.pick(lines), won ? 'good' : 'bad');
    popAdd(won ? 1 : 0.3);
  }
}
function rivalsList() {
  return Object.entries(S.rivals || {}).map(([id, r]) => ({ id: +id, ...r })).filter(r => r.m >= 2 && P(r.id))
    .sort((a, b) => (b.ann - a.ann) || b.heat - a.heat).slice(0, 8);
}
function heatLabel(h) { return h >= 70 ? 'Erzrivale' : h >= 45 ? 'Rivale' : h >= 25 ? 'Brisant' : 'Bekannt'; }

/* ---------------- Storylines vor dem Match ---------------- */
function storyLines(oppId, T) {
  const o = P(oppId); if (!o) return [];
  const out = [], sur = o.name.split(' ').slice(-1)[0], r = rivalOf(oppId);
  if (r && r.ann) out.push(`Rivalen-Duell: ${r.w}:${r.l} nach ${r.m} Matches, ${r.close}× bis zum Schluss.`);
  if (r && r.last && !r.last.w && r.last.y >= seasonYear() - 1) out.push(`Revanche für ${r.last.r ? r.last.r + ' · ' : ''}${r.last.e}?`);
  if (r && r.streak <= -3) out.push(`${sur} hat die letzten ${-r.streak} Duelle gewonnen.`);
  if (r && r.streak >= 3) out.push(`Du hast die letzten ${r.streak} Duelle gegen ${sur} gewonnen.`);
  if (T) {
    const prev = seasonYear() - 1;
    if ((o.titleList || []).some(t => t.y === prev && t.n === T.name)) out.push(`${sur} ist Titelverteidiger.`);
    if (S.titles.some(t => t.year === prev && t.name === T.name)) out.push('Du verteidigst deinen Titel.');
  }
  const rk = rankOf(oppId), me = oom(U()) > 0 ? rankOf(0) : 999;
  if (rk <= 4 && me > 32) out.push(`David gegen Goliath: ${sur} ist die Nummer ${rk} der Welt.`);
  if (me <= 4 && rk > 48) out.push(`Pflichtaufgabe gegen die Nummer ${rk} – Stolperfalle?`);
  const lastRes = (S.mlog || []).slice(-10).reverse(); let streak = 0; for (const x of lastRes) { if (x.w) streak++; else break; }
  if (streak >= 4) out.push(`Du bist seit ${streak} Matches ungeschlagen.`);
  if (S.motive && S.motive[oppId]) out.push(`${sur} hat nach deinem Interview noch eine Rechnung offen.`);
  const pb = T ? pressureBase(T) : 0;
  if (pb >= 0.5) { const c = clutchOf(o); if (c >= 0.45) out.push(`${sur} gilt als nervenstark auf der großen Bühne.`); else if (c <= -0.3) out.push(`${sur} wackelt oft, wenn es eng wird.`); }
  const diff = popOf() - aiPop(o);
  if (T && isTv(T.type)) { if (diff >= 12) out.push('Das Publikum ist klar auf deiner Seite.'); else if (diff <= -15) out.push(`Die Halle gehört ${sur}.`); }
  return out.slice(0, 3);
}
function nervesLabel(c) { return c >= 0.45 ? 'Nervenstark' : c >= 0.15 ? 'Abgebrüht' : c > -0.15 ? 'Normal' : c > -0.45 ? 'Wackelt unter Druck' : 'Nervös'; }
// Motivation des Gegners (nach Kampfansagen) – Faktor auf seinen Average
function motiveFactor(oppId) {
  const m = S.motive || {};
  let f = 1;
  if (m[oppId]) f *= m[oppId].f;
  if (m.next) f *= m.next.f;
  return f;
}

/* ---------------- Turnier-Ende: Titel, Drift ---------------- */
function storyAfterTour(T, ev, userIn) {
  // Popularität driftet einmal pro Kalenderwoche langsam Richtung Grundwert
  const wk = seasonYear() * 100 + ev.kw;
  if (S.popWk !== wk) { S.popWk = wk; S.pop = +(popOf() + (popBaseline() - popOf()) * 0.03).toFixed(2); }
  if (!userIn || T.type === 'pl' && T.winner !== 0) return;
  const e = EV[T.type] || {};
  if (T.winner === 0) popAdd(T.type === 'wc' ? 15 : e.major ? 8 : T.type === 'pl' ? 2 : isTv(T.type) ? 5 : 3);
  else if (T.elim && T.elim[0] === T.rounds) popAdd(e.major ? 2.5 : 1);
}

/* ---------------- Interviews ---------------- */
const MEDIA_OUTLETS = ['Oche TV', 'Darts Daily', 'Sport am Abend', 'Treble Talk', 'Arrows Weekly', 'Bühnenlicht – Der Darts-Podcast'];
// Fragen nach dem Match: je Eintrag [Frage, selbstbewusst, bescheiden, provokant, nur bei 'w' Sieg / 'l' Niederlage]
// Hauptthema (c.kind) plus Blickwinkel aus dem Match (Entscheidungsleg, 180er, Finish …), Turnierart und bunte Reporterfragen.
const IV = {
  title: [
    ['Glückwunsch zum Titel bei {event}! Was geht dir gerade durch den Kopf?', 'Das war erst der Anfang. Ab jetzt müssen sich alle warm anziehen.', 'Ich bin einfach nur dankbar. Ohne mein Team und die Fans wäre das nicht möglich.', 'Ehrlich? Die anderen haben es mir ziemlich leicht gemacht.'],
    ['Champion bei {event}! Wie fühlt sich das an?', 'Genau so, wie ich es mir vorgestellt habe. Und ich will mehr davon.', 'Ich kann es kaum glauben. Jeder hier hätte gewinnen können.', 'Wer mich noch unterschätzt, hat hoffentlich zugeschaut.'],
    ['Du hältst den Pokal in der Hand – wem widmest du diesen Sieg?', 'Mir selbst. Ich habe hart dafür gearbeitet.', 'Meiner Familie. Die hat jede Reise und jeden Rückschlag mitgemacht.', 'Allen, die gesagt haben, ich schaffe das nie. Danke für die Motivation.'],
    ['Wo bekommt dieser Pokal bei dir zu Hause einen Platz?', 'Ich brauche ein größeres Regal. Da kommen noch einige dazu.', 'Neben die Fotos von meinen ersten Kneipenturnieren. Da gehört er hin.', 'Auf den Fernseher, damit meine Gegner ihn bei jedem Interview sehen.'],
    ['{score} im Finale gegen {opp} – wann wusstest du, dass es heute dein Tag ist?', 'Schon beim Einlaufen. Ich habe es gespürt.', 'Erst beim letzten Doppel. Vorher habe ich mich nicht getraut, daran zu denken.', 'Als ich gesehen habe, wie nervös {opp} beim Einwerfen war.'],
    ['Wie wird heute gefeiert?', 'Kurz. Nächste Woche will ich wieder gewinnen.', 'Mit meinem Team, einem guten Essen und viel zu wenig Schlaf.', 'Groß. Die Rechnung schicke ich an {opp}.'],
    ['Was sagst du den Fans, die dich die ganze Woche getragen haben?', 'Gewöhnt euch dran, wir sehen uns noch oft auf dieser Bühne.', 'Ihr wart unglaublich. Dieser Titel gehört auch euch.', 'Die Lautesten bekommen nächstes Jahr Freikarten von mir.'],
    ['Du hast heute Geschichte geschrieben. Wie wird man sich an diese Woche erinnern?', 'Als die Woche, in der eine neue Ära angefangen hat.', 'Hoffentlich als eine Woche mit gutem Darts von allen Seiten.', 'Als die Woche, in der die Favoriten reihenweise nach Hause gefahren sind.'],
  ],
  finalLoss: [
    ['Knapp vorbei im Finale gegen {opp}. Wie groß ist die Enttäuschung?', 'Riesig – aber ich komme wieder und hole mir das Ding.', '{opp} war heute einfach besser. Glückwunsch, verdient.', '{opp} hatte heute das Glück auf seiner Seite. Beim nächsten Mal sieht das anders aus.'],
    ['Finale verloren gegen {opp} – was nimmst du mit?', 'Ein Finale ist kein Zufall. Der Titel kommt bald.', 'Ich bin stolz auf die Woche, auch wenn es heute nicht gereicht hat.', 'Mit so vielen Glückstreffern gewinnt man halt Finals.'],
    ['{score} – woran hat es im Finale gelegen?', 'An Kleinigkeiten. Die drehe ich beim nächsten Mal.', 'An meinen Doppeln. Da war {opp} heute klar besser.', 'An der Bühnenbeleuchtung. Ich habe die Doppel kaum gesehen.'],
    ['Silbermedaille, Platz zwei, trotzdem viel Preisgeld. Kann man sich darüber freuen?', 'Nein. Ich bin nicht hierhergekommen, um Zweiter zu werden.', 'Morgen bestimmt. Heute tut es noch weh.', 'Das Geld nehme ich gern. Den Pokal hole ich mir das nächste Mal.'],
    ['Was hast du {opp} nach dem letzten Doppel ins Ohr gesagt?', 'Dass wir uns im nächsten Finale wiedersehen.', 'Glückwunsch, verdient. Mehr gab es nicht zu sagen.', 'Das bleibt unter uns. Aber freundlich war es nicht.'],
    ['Gibt dir dieses Finale Selbstvertrauen für die nächsten Wochen?', 'Jede Menge. Ich bin bereit für die großen Titel.', 'Ja. Ich habe gesehen, dass ich mithalten kann.', 'Den anderen sollte es eher Angst machen.'],
  ],
  nine: [
    ['Ein Neun-Darter! Beschreib uns diesen Moment.', 'Ich wusste nach dem sechsten Dart, dass er kommt.', 'Mir zittern immer noch die Hände. Ein Traum.', 'Neun Darts. Mehr muss ich dazu nicht sagen.'],
    ['Perfektion auf der Bühne – wann hast du gemerkt, dass er drin ist?', 'Dafür trainiere ich jeden Tag. Das wird nicht der letzte sein.', 'Da gehört auch Glück dazu – ich genieße es einfach.', 'Vielleicht schauen jetzt auch die Letzten mal hin.'],
    ['Was ging dir vor dem neunten Dart durch den Kopf?', 'Gar nichts. Ich wusste, dass er sitzt.', 'Nicht vorbeiwerfen, nicht vorbeiwerfen, nicht vorbeiwerfen.', 'Wie dumm {opp} gleich schauen wird.'],
    ['Die Halle stand Kopf. Hast du den Lärm beim letzten Dart gehört?', 'Ich habe ihn genossen. So soll Darts klingen.', 'Erst danach. Dann hat es mich umgehauen.', 'Ich höre nur das Geräusch, wenn mein Dart im Doppel landet.'],
    ['Willst du die Darts von heute einrahmen lassen?', 'Nein, mit denen werfe ich den nächsten.', 'Die kommen in eine Vitrine. Das ist ein Andenken fürs Leben.', 'Ich verkaufe sie meistbietend an {opp}.'],
  ],
  rivalWin: [
    ['Wieder {opp}! Zwischen euch knistert es – was sagst du zu ihm?', 'Ich weiß genau, wie ich ihn schlage. Und das wird so bleiben.', 'Großer Respekt vor {opp}. Er pusht mich jedes Mal.', '{opp} sollte sich langsam an das Ergebnis gewöhnen.'],
    ['Du hast das Duell gegen {opp} gewonnen. Ist das mehr als nur ein Sieg?', 'Gegen ihn spiele ich immer mein bestes Darts.', 'Das hätte auch anders ausgehen können. Wir treiben uns gegenseitig an.', 'Ich hoffe, er hat seine Taschentücher dabei.'],
    ['Habt ihr euch nach dem Match noch die Hand gegeben?', 'Natürlich. Der Sieger gibt gern die Hand.', 'Ja, und das war ehrlich gemeint. Wir respektieren uns.', 'Kurz. Er wollte schnell in die Kabine.'],
    ['Die Fans lieben eure Duelle. Wie oft wollt ihr euch noch begegnen?', 'So oft wie möglich – jedes Mal gewinne ich ein Stück mehr.', 'Gern in jedem Finale. Besseres Darts gibt es nicht.', 'Von mir aus jede Woche. Ich brauche die leichten Siege.'],
    ['{opp} hat vor dem Match einiges erzählt. Hat dich das angestachelt?', 'Ich lasse lieber die Darts reden. Heute waren sie laut.', 'Ich habe es gar nicht mitbekommen. Ich konzentriere mich auf mich.', 'Er redet viel. Am Board ist er dann erstaunlich leise.'],
  ],
  rivalLoss: [
    ['Niederlage gegen {opp} – wie schwer wiegt die?', 'Ein Sieg für ihn – mehr nicht. Die Rechnung kommt.', 'Er hat heute besser gespielt, ganz einfach.', 'Er hat sich heute durchgemogelt – mehr war das nicht.'],
    ['{opp} hat dich heute geschlagen. Wie geht es weiter zwischen euch?', 'Ich sehe ihn wieder. Bald.', 'Glückwunsch an {opp}. Ich muss besser werden.', 'Sein Jubel war peinlicher als sein Darts.'],
    ['{opp} hat nach dem Matchdart sehr laut gejubelt. Hat dich das gestört?', 'Soll er jubeln. Das wird er beim nächsten Mal nicht mehr.', 'Er hat sich den Sieg verdient, also darf er auch jubeln.', 'Wer so jubelt, gewinnt wohl nicht oft gegen mich.'],
    ['Wie oft schaust du dir dieses Match noch an?', 'Einmal. Dann weiß ich, wie ich ihn schlage.', 'Ein paarmal. Ich will verstehen, was er besser gemacht hat.', 'Gar nicht. Ich schaue mir keine Glücksspiele an.'],
  ],
  upset: [
    ['Ein Sieg gegen {opp} – damit hatten nicht viele gerechnet.', 'Ich habe damit gerechnet. Ich gehöre hierher.', 'Ich habe einfach mein Spiel gespielt und hatte das nötige Glück.', 'Vielleicht ist {opp} einfach nicht mehr so gut wie früher.'],
    ['Die Nummer {orank} der Welt geschlagen! Wie hast du das gemacht?', 'Namen gewinnen keine Matches.', 'Ein riesiger Sieg für mich. Ich genieße den Moment.', 'So viel Angst muss man vor ihm nicht haben.'],
    ['Hattest du vor dem Match Respekt vor {opp}?', 'Respekt ja, Angst nein. Das hat man gesehen.', 'Sehr viel. Ich habe ihn als Kind im Fernsehen bewundert.', 'Vor dem Match vielleicht. Nach dem ersten Set nicht mehr.'],
    ['Die Buchmacher hatten dich als klaren Außenseiter. Was sagst du denen?', 'Sie sollten ihre Zahlen überarbeiten.', 'Ich verstehe es. Auf dem Papier war er der Favorit.', 'Wer auf mich gesetzt hat, kann heute Abend die Runde zahlen.'],
    ['Ist das der größte Sieg deiner Karriere?', 'Bisher. Da kommen noch größere.', 'Ganz sicher. Den werde ich nie vergessen.', 'Gegen {opp}? Ich hatte schon schwerere Gegner.'],
  ],
  bigAvg: [
    ['Ein Average von {avg} – war das dein bestes Match?', 'So will ich ab jetzt jedes Match spielen.', 'Heute hat einfach alles gepasst. Das passiert nicht jeden Tag.', 'Mit dem Average gewinne ich jedes Turnier auf der Tour.'],
    ['{avg} im Schnitt! Wo kommt diese Form her?', 'Das ist mein Level. Gewöhnt euch dran.', 'Viel Training zahlt sich aus – ich bin happy.', 'Die anderen können da nicht mithalten.'],
    ['Bei {avg} Average – hatte {opp} überhaupt eine Chance?', 'Heute nicht. Gegen dieses Darts hat niemand eine.', 'Er hat gekämpft. Ich hatte einfach einen besonderen Tag.', 'Nein. Er hätte gleich zu Hause bleiben können.'],
    ['Kann man so ein Match planen, oder passiert das einfach?', 'Man kann es vorbereiten. Ich war perfekt vorbereitet.', 'Es passiert. Man muss nur bereit sein, wenn es passiert.', 'Bei mir passiert das öfter als bei den anderen.'],
  ],
  tvWin: [
    ['Du stehst im {next}. Wer soll dich jetzt noch stoppen?', 'Ich bin hier, um den Pokal mitzunehmen.', 'Ich denke nur von Match zu Match.', 'Ehrlich gesagt sehe ich hier keinen, der mich schlagen kann.'],
    ['Sieg im {round}! Wie weit geht es diese Woche?', 'Ich fühle mich stark. Der Titel ist das Ziel.', 'Jeder Gegner ab jetzt ist stark. Ich bleibe demütig.', 'Der nächste Gegner darf sich schon mal auf den Heimweg einstellen.'],
    ['Weiter ins {next} – hast du schon auf die Auslosung geschaut?', 'Nein. Es ist mir egal, wer kommt.', 'Kurz. Jeder, der noch dabei ist, kann gewinnen.', 'Ja. Ich habe gelacht.'],
    ['Wie erholst du dich bis zum nächsten Match?', 'Kurz trainieren, gut schlafen, weitergewinnen.', 'Ruhe, Essen, Familie anrufen. Ganz normal.', 'Ich muss mich nicht erholen, das war ja kaum anstrengend.'],
    ['Die Halle hat heute deinen Namen gesungen. Was macht das mit dir?', 'Das macht mich noch stärker. Morgen wird es noch lauter.', 'Gänsehaut. Dafür spielt man Darts.', 'Die Fans wissen eben, wer hier gewinnt.'],
  ],
  earlyLoss: [
    ['Früh raus bei {event}. Was ist schiefgelaufen?', 'Ein Ausrutscher. Nächste Woche läuft es wieder.', 'Ich muss an meinem Doppel arbeiten, ganz klar.', 'Die Bühne war zu laut und die Bedingungen unfair.'],
    ['Das Aus im {round} – wie erklärst du dir das?', 'Kein Grund zur Panik. Ich komme stärker zurück.', '{opp} hat verdient gewonnen. Ich lerne daraus.', 'Mit dem Board heute hätte niemand gut gespielt.'],
    ['{score} gegen {opp}. Wie geht es dir jetzt?', 'Ärgerlich. Aber mein Darts ist da, die Ergebnisse kommen.', 'Leer. Ich brauche jetzt ein paar Stunden für mich.', 'Besser als {opp} im nächsten Match, das verspreche ich.'],
    ['Was machst du mit den freien Tagen, die du jetzt hast?', 'Trainieren. Doppelt so viel.', 'Nach Hause fahren und durchatmen.', 'Mir die anderen Matches anschauen und lachen.'],
    ['Hast du {opp} unterschätzt?', 'Nein. Ich habe einfach nicht mein Spiel gespielt.', 'Vielleicht ein bisschen. Das passiert mir nicht noch mal.', 'Unterschätzt nicht, aber überschätzt hat er sich hoffentlich nicht.'],
  ],
  win: [
    ['Sieg gegen {opp}. Zufrieden mit deiner Leistung?', 'Das war solide. Es geht noch besser – und das kommt.', 'Ich bin froh über den Sieg, mehr nicht.', 'Das war heute ein Pflichtsieg gegen einen schwachen Gegner.'],
    ['Gutes Match heute – was war der Schlüssel?', 'Ich bin in Form, und das sieht man.', 'Es war ein hartes Stück Arbeit.', 'Viel Gegenwehr kam da nicht.'],
    ['{score} – war das so deutlich, wie es aussieht?', 'Ja. Ich hatte alles im Griff.', 'Nein, {opp} hatte seine Chancen. Ich habe meine genutzt.', 'Eigentlich hätte es noch deutlicher sein müssen.'],
    ['Was nimmst du aus diesem Match mit in die nächste Runde?', 'Selbstvertrauen. Jede Menge davon.', 'Dass ich an meinen Doppeln weiterarbeiten muss.', 'Den Glauben, dass hier keiner auf meinem Level ist.'],
    ['Du hast dich nach dem Matchdart kaum gefreut. Warum so ruhig?', 'Weil Siege für mich normal sind.', 'Weil {opp} mir leidgetan hat. Er hat gut gekämpft.', 'Für so einen Gegner jubelt man doch nicht.'],
  ],

  // ---- Blickwinkel aus dem Match ----
  decider: [
    ['Entscheidungsleg! Wie hast du die Nerven behalten?', 'Druck ist mein Freund. In solchen Momenten bin ich am besten.', 'Ehrlich gesagt waren die Nerven nicht ganz da. Ich hatte Glück.', 'Ich wusste, dass {opp} zuerst einknickt.', 'w'],
    ['{score} – enger geht es nicht. Was war im letzten Leg los?', 'Ich wollte es einfach mehr.', 'Ein Dart hat entschieden. Das hätte auch anders ausgehen können.', 'Spannend war es nur für die Zuschauer. Ich war ganz ruhig.', 'w'],
    ['Haben dir im letzten Leg die Knie gezittert?', 'Nein. Ich lebe für diese Momente.', 'Ein bisschen. Man ist ja auch nur ein Mensch.', 'Die von {opp} haben gezittert. Das hat man von hinten gesehen.', 'w'],
    ['Bis ins Entscheidungsleg und dann verloren – wie bitter ist das?', 'Sehr bitter. Das nächste Entscheidungsleg gehört mir.', 'Unglaublich bitter. Aber {opp} hat den einen Dart getroffen, der zählte.', 'Wenn {opp} so weitermacht, braucht er beim nächsten Mal ein Wunder.', 'l'],
    ['Ein Dart hat gefehlt. Siehst du das letzte Leg noch vor dir?', 'Ja, und ich werde es mir merken. Das passiert mir kein zweites Mal.', 'Ich werde heute Nacht wohl nicht viel schlafen.', 'Ich sehe vor allem, wie viel Glück {opp} mit seinen Würfen hatte.', 'l'],
  ],
  clean: [
    ['Zu null gewonnen! War {opp} heute überhaupt auf der Bühne?', 'Ich habe ihm keine Chance gelassen. So muss das sein.', 'Er hatte seine Momente. Ich habe nur meine Doppel getroffen.', 'Wenn er da war, habe ich ihn nicht bemerkt.', 'w'],
    ['{score} – kein einziges Leg abgegeben. Bist du zufrieden?', 'Perfekt ist das Ziel. Heute war ich nah dran.', 'Sehr. Das kommt nicht oft vor.', 'Zufrieden ja, aber gefordert hat mich das nicht.', 'w'],
  ],
  crushed: [
    ['{score} – kein Leg gewonnen. Was war heute los?', 'Einer dieser Tage. Ich hake das ab und greife wieder an.', '{opp} hat großartig gespielt. Ich habe einfach keinen Fuß reinbekommen.', 'Das Publikum war heute komplett gegen mich. Das macht was mit einem.', 'l'],
    ['So deutlich hat man dich selten gesehen. Wie verarbeitest du das?', 'Mit Training. Morgen um acht stehe ich wieder am Board.', 'Mit einem langen Spaziergang und ehrlicher Analyse.', 'Ich vergesse es einfach. {opp} wird sich noch lange daran erinnern.', 'l'],
  ],
  max: [
    ['{n180} Mal die 180 – hast du heute einen Rekord gejagt?', 'Ich jage Siege. Die 180er kommen von allein.', 'Das Scoring lief einfach. Ich habe nur weitergeworfen.', 'Ich wollte nur sehen, wie oft {opp} dabei zuschauen kann.', 'w'],
    ['{n180} Höchstwerte heute. Wie fühlt sich das an, wenn das Triple 20 so sitzt?', 'Wie Zuhause. Da gehört mein Dart hin.', 'Wunderbar. Solche Tage gibt es nicht oft.', 'Langweilig. Ich treffe es ja immer.', 'w'],
    ['{n180} Mal die 180 und trotzdem verloren – wie kann das sein?', 'Scoring gewinnt Fans, Doppel gewinnen Matches. Ich arbeite dran.', 'Am Ende zählen die Doppel. Da war {opp} besser.', 'Weil {opp} nur auf seine Doppel gehofft hat. Hat diesmal geklappt.', 'l'],
  ],
  checkout: [
    ['Das {hico}er-Finish! Wie oft trainierst du so etwas?', 'Jeden Tag. Deshalb sitzt es auf der Bühne.', 'Oft, aber auf der Bühne trifft man es selten. Heute hat es geklappt.', 'Gar nicht. Ich kann das einfach.'],
    ['{hico} gecheckt – hast du dir den Weg vorher zurechtgelegt?', 'Ich kenne jeden Weg auswendig. Das war Routine.', 'Ich habe gebetet, dass der erste Dart sitzt. Dann lief es.', 'Ich habe {opp} dabei angeschaut. Das war mein Weg.'],
    ['Die Halle ist bei deinem {hico}er-Finish explodiert. Dein schönster Moment heute?', 'Einer von vielen. Ich habe noch mehr davon im Köcher.', 'Ganz sicher. Das bleibt hängen.', 'Mein schönster Moment war das Gesicht von {opp}.'],
  ],
  ugly: [
    ['Nur {avg} Average, trotzdem gewonnen. Ein Arbeitssieg?', 'Gute Spieler gewinnen auch an schlechten Tagen.', 'Ganz klar. Schön war das nicht, aber es zählt.', 'Mehr brauchte es gegen {opp} ja auch nicht.', 'w'],
    ['Das war kein schönes Match. Stört dich das?', 'Kein bisschen. Schönheit gibt keine Ranglistenpunkte.', 'Ein bisschen. Ich weiß, dass ich besser spielen kann.', 'Das müsst ihr {opp} fragen. Er hat das Niveau bestimmt.', 'w'],
  ],
  unlucky: [
    ['{avg} Average und trotzdem verloren. Was sagst du dazu?', 'Wenn ich so weiterspiele, gewinne ich die meisten Matches.', 'Das zeigt, wie stark {opp} heute war.', 'Mit so einem Average verliert man normalerweise nicht – außer man hat Pech.', 'l'],
    ['Du hast stark gespielt und trotzdem verloren. Ist Darts manchmal ungerecht?', 'Ein bisschen. Aber mit solchen Leistungen holt man sich die Gerechtigkeit zurück.', 'So ist der Sport. Heute war einfach nicht mein Tag.', 'Heute schon. Und {opp} weiß das genau.', 'l'],
  ],
  doubles: [
    ['{co} Prozent auf die Doppel – was war heute anders?', 'Nichts. Ich bin einfach in Form.', 'Ich habe die Woche fast nur Doppel geworfen. Das zahlt sich aus.', 'Ich habe mir vorgestellt, jedes Doppel ist das Gesicht meines Gegners.', 'w'],
  ],
  badDoubles: [
    ['Nur {co} Prozent auf die Doppel. Was war da los?', 'Ein schlechter Tag. Das korrigiere ich sofort.', 'Ehrlich: Ich habe die Doppel heute nicht gesehen. Das ist mein Fehler.', 'Die Doppel waren heute kleiner als sonst. Da stimmt was mit dem Board nicht.', 'l'],
    ['Die Darts sind am Doppel ständig knapp vorbeigeflogen. Woran lag es?', 'An Millimetern. Die finde ich bis nächste Woche.', 'An meinem Kopf. Ich war zu verkrampft.', 'An den Pfiffen aus dem Publikum. Die kamen immer zur richtigen Zeit.', 'l'],
  ],
  streak: [
    ['{streak} Siege in Folge! Wie lange geht diese Serie noch?', 'Bis mich jemand stoppt. Ich sehe keinen.', 'Ich denke nicht daran. Ein Match nach dem anderen.', 'Bis die anderen endlich anfangen, richtig Darts zu spielen.', 'w'],
    ['Du hast seit {streak} Matches nicht verloren. Was ist dein Geheimnis?', 'Kein Geheimnis. Harte Arbeit und Selbstvertrauen.', 'Ein gutes Team und viel Glück an den richtigen Stellen.', 'Das Geheimnis ist, dass die anderen nicht gut genug sind.', 'w'],
  ],
  slump: [
    ['Wieder eine Niederlage, die {loss}. in Folge. Steckst du in einer Krise?', 'Krise ist ein großes Wort. Die Wende kommt.', 'Es läuft gerade nicht. Ich muss ehrlich zu mir sein.', 'Die einzige Krise ist, wie mich die Presse gerade behandelt.', 'l'],
    ['{loss} Niederlagen hintereinander. Was willst du jetzt ändern?', 'Nichts. Mein Spiel stimmt, die Ergebnisse kommen.', 'Einiges. Training, Pausen, vielleicht auch die Darts.', 'Vielleicht die Reporter, die mir solche Fragen stellen.', 'l'],
  ],
  beatTop: [
    ['Die Nummer {orank} der Welt geschlagen. Fühlst du dich jetzt wie ein Topspieler?', 'Ich fühle mich schon lange so. Jetzt sieht es auch jeder.', 'Ein großer Schritt, aber der Weg ist noch lang.', 'Heute war ich jedenfalls der bessere Topspieler.', 'w'],
  ],
  topOpp: [
    ['Gegen die Nummer {orank} verloren. Fehlt noch etwas zur absoluten Spitze?', 'Nicht viel. Bald stehe ich da oben.', 'Ja, und heute habe ich gesehen, was genau.', 'Nur ein bisschen Glück. Das hatte {opp} heute.', 'l'],
  ],

  // ---- Turnierarten ----
  wc: [
    ['Ein Sieg im Weltmeisterschafts-Trubel. Wie gehst du mit der Stimmung in der Halle um?', 'Ich sauge sie auf. Je lauter, desto besser.', 'Das ist das Schönste an diesem Turnier. Ich genieße jede Minute.', 'Die Fans waren lauter als das Darts von {opp}.', 'w'],
    ['Weihnachten steht vor der Tür. Wie feierst du, wenn du noch im Turnier bist?', 'Gar nicht. Gefeiert wird mit dem Pokal.', 'Kurz mit der Familie am Telefon, dann zurück an die Arbeit.', 'Mit einem Plätzchen für jeden Gegner, den ich rauswerfe.', 'w'],
    ['Das WM-Aus. Wie schwer ist es, über die Feiertage damit zu leben?', 'Nicht lange. Im Januar greife ich wieder an.', 'Sehr schwer. Aber ich habe Zeit für meine Familie.', 'Leichter als für {opp}, wenn er nächste Runde rausfliegt.', 'l'],
  ],
  matchplay: [
    ['Lange Distanz im Matchplay. Wie hältst du die Konzentration so lange hoch?', 'Das liegt mir. Je länger, desto besser für mich.', 'Viel Wasser und kleine Pausen im Kopf zwischen den Legs.', 'Indem ich mir vorstelle, wie {opp} langsam die Luft ausgeht.', 'w'],
    ['Zwei Legs Vorsprung braucht man am Ende. Hat dich das nervös gemacht?', 'Nein, ich mag es, wenn es lange dauert.', 'Ein bisschen. Diese Regel ist gnadenlos.', 'Mich nicht. {opp} schon.'],
  ],
  gp: [
    ['Doppelt rein, doppelt raus – wie war der Start in die Legs heute?', 'Ich finde das Doppel beim Start immer. Mein Vorteil.', 'Holprig. Zum Glück hat es am Ende gereicht.', 'Für {opp} war der Start offensichtlich das Problem.', 'w'],
    ['Der Doppelstart hat dich heute einige Legs gekostet. Wie ärgerlich ist das?', 'Sehr. Ich arbeite daran und komme stärker zurück.', '{opp} hat die Doppel einfach schneller gefunden.', 'Dieses Format ist eine Lotterie. Heute hat er gewonnen.', 'l'],
  ],
  open: [
    ['Hier kann jeder auf jeden treffen. Wie gefällt dir dieses Turnier?', 'Mir egal, wen ich ziehe. Ich schlage alle.', 'Das macht den Reiz aus. Großartige Geschichten jedes Jahr.', 'Für die Großen ist es gefährlich. Für mich nicht.', 'w'],
  ],
  gs: [
    ['Wie fühlst du dich in der Gruppenphase?', 'Ich habe alles in der eigenen Hand.', 'Es ist eng. Jedes Leg kann am Ende zählen.', 'Die anderen in meiner Gruppe sollten nachrechnen, ob sie noch weiterkommen.'],
  ],
  pl: [
    ['Ein weiterer Abend in der {league}. Wie fühlt sich dieses Reisen jede Woche an?', 'Anstrengend, aber genau dafür habe ich gekämpft.', 'Man lebt aus dem Koffer. Die Fans machen es wett.', 'Ich reise gern. Vor allem, wenn ich mit Punkten heimfahre.', 'w'],
    ['Punkte heute verloren in der {league}. Wie wichtig ist der nächste Abend?', 'Wichtig, aber ich mache mir keine Sorgen.', 'Sehr. Ich muss die Tabelle im Blick behalten.', 'Wichtig für meine Gegner. Die müssen mich irgendwann wieder schlagen.', 'l'],
  ],
  ws: [
    ['Du bist weit gereist für dieses Turnier. Wie macht dir der Jetlag zu schaffen?', 'Gar nicht. Ich habe im Flieger geschlafen wie ein Baby.', 'Ein bisschen. Mein Körper weiß nicht, welche Uhrzeit ist.', 'Weniger als {opp}. Der war heute noch im Flugzeug.'],
    ['Die Fans hier sehen dich nur einmal im Jahr. Was willst du ihnen zeigen?', 'Einen Sieger. Den sollen sie sich merken.', 'Gutes Darts und ein Lächeln. Mehr nicht.', 'Wie man richtig Darts spielt. Das habt ihr hier noch nicht gesehen.'],
  ],
  et: [
    ['Ein volles Haus bei {event}. Wie gefällt dir die Stimmung in {city}?', 'Laut und stark. Genau wie mein Darts.', 'Fantastisch. Die Fans hier kennen sich richtig aus.', 'Die Stimmung war super, bis ich {opp} rausgeworfen habe.'],
  ],
  pc: [
    ['Kaum Zuschauer, kein Fernsehen – wie motivierst du dich bei so einem Turnier?', 'Ranglistenpunkte sind Ranglistenpunkte. Ich nehme alle mit.', 'Hier lernt man am meisten. Das ist ehrliche Arbeit.', 'Ich stelle mir vor, die Halle ist voll und alle schauen nur mir zu.'],
    ['Acht Matches an einem Tag sind keine Seltenheit. Wie hältst du das durch?', 'Fitness. Ich bin um 22 Uhr so frisch wie um 10.', 'Bananen, Wasser und ein bisschen Glück.', 'Indem ich die Matches kurz halte.'],
  ],
  am: [
    ['Die Lokalzeitung fragt: Wie fühlt sich der Sieg vor heimischem Publikum an?', 'Gut. Und das ist erst der Anfang.', 'Großartig. Hier hat alles angefangen.', 'Der Wirt sollte schon mal ein Foto von mir aufhängen.', 'w'],
  ],

  // ---- Bunte Reporterfragen ----
  fun: [
    ['Was ist das Erste, was du nach so einem Match machst?', 'Ich schaue auf die Auslosung.', 'Ich rufe meine Familie an.', 'Ich lese, was {opp} über mich gesagt hat.'],
    ['Was isst du heute Abend?', 'Das Gleiche wie immer. Gewinner ändern nichts.', 'Irgendwas Warmes und viel davon.', 'Was {opp} bezahlt.'],
    ['Wenn du heute einen Song für deinen Walk-on aussuchen könntest, welcher wäre es?', 'Etwas Lautes. Die Halle soll wissen, wer kommt.', 'Ich bleibe bei meinem. Er bringt mir Glück.', 'Ein Trauerlied – für meinen nächsten Gegner.'],
    ['Wie viele Darts hast du eigentlich zu Hause herumliegen?', 'Zu viele. Aber nur ein Satz gewinnt.', 'Hunderte. Meine Familie verflucht mich dafür.', 'Mehr als {opp} Titel hat.'],
    ['Hast du ein Ritual vor dem Match?', 'Ich stelle mir vor, wie ich gewinne. Funktioniert meistens.', 'Immer dieselben Socken. Fragt nicht.', 'Ich schaue mir alte Niederlagen meiner Gegner an.'],
    ['Wenn du nicht Darts spielen würdest – was würdest du machen?', 'Darts spielen. Es gibt nichts anderes für mich.', 'Ich wäre wohl wieder in meinem alten Job.', 'Darts-Experte im Fernsehen. Und alle anderen schlechtreden.'],
    ['Wer ist für dich der beste Spieler, gegen den du je gespielt hast?', 'Ich selbst im Training. Ernsthaft.', 'Da gibt es viele. Ich lerne von jedem.', 'Keiner, der heute noch auf der Tour ist.'],
    ['Wie bringst du nach so einem Match das Adrenalin wieder runter?', 'Gar nicht. Ich nehme es mit ins nächste Match.', 'Mit Musik und einem Spaziergang.', 'Indem ich die Pressekonferenz von {opp} anschaue.'],
    ['Wie viele Nachrichten hast du nach dem Match schon bekommen?', 'Viele. Und es werden mehr.', 'Ich habe noch nicht reingeschaut. Ich freue mich auf jede.', 'Die meisten von Leuten, die mich vorher abgeschrieben hatten.'],
    ['Wer hat dir das Darten beigebracht?', 'Ich habe es mir selbst beigebracht. Das sieht man.', 'Mein erster Verein. Ohne die Jungs wäre ich nicht hier.', 'Die Kneipe um die Ecke – und die war härter als dieses Turnier.'],
    ['Welches Doppel liebst du am meisten?', 'Jedes, das ein Match beendet.', 'Die Doppel-16. Die war immer gut zu mir.', 'Das, auf das {opp} heute nicht getroffen hat.'],
    ['Wie gehst du mit Pfiffen aus dem Publikum um?', 'Die pushen mich. Pfeift ruhig weiter.', 'Ich höre sie gar nicht, wenn ich konzentriert bin.', 'Ich verbeuge mich und gewinne trotzdem.'],
    ['Wenn du ein Leg aus dem heutigen Match noch einmal spielen könntest, welches?', 'Keins. Es war alles richtig so.', 'Das Leg, in dem ich drei Matchdarts verpasst habe.', 'Das letzte. Nur um {opp} noch mal verlieren zu sehen.', 'w'],
    ['Wie oft trainierst du eigentlich am Tag?', 'So lange, bis jeder Dart sitzt.', 'Ein paar Stunden. Pausen sind genauso wichtig.', 'Weniger als die anderen – und trotzdem gewinne ich.'],
    ['Die Kamera war beim Matchdart ganz nah an deinem Gesicht. Was hast du gedacht?', 'Gleich sieht jeder, wie man gewinnt.', 'Hoffentlich sieht man nicht, wie nervös ich bin.', 'Nimm lieber {opp} auf, der guckt gerade spannender.', 'w'],
  ],
};
const IV_TONE = { c: 'Selbstbewusst', h: 'Bescheiden', p: 'Provokant' };
// Kontext nach einem Karriere-Match bestimmen (vor dem Eintragen ins Turnier)
function interviewContext(A) {
  if (!S || !A || !A.M || A.ctx.kind === 'qual') return null;
  const M = A.M, T = S.activeTour; if (!T) return null;
  if (T.stage === 'wcup' || (M.p[0] && M.p[0].team)) return null;
  const won = M.winner === 0, oppId = A.ctx.oppId;
  const ko = !T.stage || T.stage === 'wcup';
  const left = ko && T.rounds ? T.rounds - T.round : 9;
  const final = ko && left === 0;
  const o = oppId != null ? P(oppId) : null;
  const c = { won, final, title: won && final && T.stage !== 'wcup', type: T.type, event: T.name, round: T.stage === 'groups' ? 'Gruppenphase' : roundName(T.rounds, T.round),
    next: ko && left > 0 ? roundName(T.rounds, T.round + 1) : '', left, oppId, opp: o ? o.name : '', orank: o ? rankOf(oppId) : 0,
    avg: +statAvg(M.stats[0]).toFixed(1), nine: M.stats[0].nine > 0, rival: !!(o && rivalOf(oppId) && rivalOf(oppId).ann), key: S.season + ':' + T.evIdx };
  // Match-Details für abwechslungsreiche Fragen
  const st = M.stats[0], arr = M.fmt.sets ? M.sets : M.legs, need = M.fmt.sets || M.fmt.legs, lo = Math.min(arr[0], arr[1]);
  c.score = `${arr[0]}:${arr[1]}`; c.decider = need > 1 && lo === need - 1; c.clean = need >= 3 && lo === 0;
  c.n180 = st.s180 || 0; c.hico = st.hiCo || 0; c.co = st.coAtt >= 6 ? st.coHit / st.coAtt * 100 : null;
  const ml = (S.mlog || []).slice(-15).reverse(); c.streak = 0; c.loss = 0;
  for (const x of ml) { if (!x.w) break; c.streak++; }
  for (const x of ml) { if (x.w) break; c.loss++; }
  const ce = S.calendar && S.calendar[T.evIdx != null ? T.evIdx : S.evIdx]; c.city = ce && ce.name === T.name ? ce.city : '';
  c.upset = won && o && c.orank <= 12 && (oom(U()) > 0 ? rankOf(0) : 999) > c.orank + 20;
  c.kind = c.title ? 'title' : final && !won ? 'finalLoss' : c.nine ? 'nine' : c.rival ? (won ? 'rivalWin' : 'rivalLoss') : c.upset ? 'upset'
    : won && c.avg >= 98 ? 'bigAvg' : won && isTv(c.type) && left <= 3 ? 'tvWin' : !won && (EV[c.type] || {}).major ? 'earlyLoss' : won ? 'win' : 'earlyLoss';
  return c;
}
function interviewChance(c) {
  if (!c) return 0;
  // Kneipe: keine Presse; Amateur Open: nur der Sieger spricht mit der Lokalzeitung
  if (c.type === 'pub' || (c.type === 'am' && !['title', 'nine'].includes(c.kind))) return 0;
  if (['title', 'finalLoss', 'nine'].includes(c.kind)) return 1;
  if (S.ivKey === c.key) return 0; // höchstens ein Interview pro Turnier (außer Finale)
  if (c.kind === 'rivalWin' || c.kind === 'rivalLoss') return 0.9;
  if (c.kind === 'upset') return 0.85;
  if (c.kind === 'bigAvg') return 0.6;
  if (c.kind === 'tvWin') return 0.55;
  if (c.kind === 'earlyLoss') return (EV[c.type] || {}).major ? 0.35 : 0.05;
  return isTv(c.type) ? 0.25 : 0.1;
}
function ivFill(t, c) {
  const sur = c.opp ? c.opp.split(' ').slice(-1)[0] : 'der Gegner';
  const co = typeof coachOf === 'function' ? coachOf() : null;
  const V = { event: c.event, opp: sur, orank: c.orank, avg: f1(c.avg), round: c.round, next: c.next || 'nächsten Runde', score: c.score || '', n180: c.n180 || 0,
    hico: c.hico || 0, co: c.co != null ? Math.round(c.co) : 0, streak: c.streak || 0, loss: c.loss || 0, city: c.city || 'dieser Stadt', me: U().name.split(' ')[0], coach: co ? co.n : 'Dein Coach', league: evName('pl', 'Elite League') };
  return String(t).replace(/\{(\w+)\}/g, (m, k) => V[k] != null ? V[k] : m);
}
// Welche Blickwinkel passen zu diesem Match?
function ivAngles(c) {
  const a = [], w = c.won;
  if (c.decider) a.push('decider');
  if (c.clean) a.push(w ? 'clean' : 'crushed');
  if (c.n180 >= 3) a.push('max');
  if (w && c.hico >= 120) a.push('checkout');
  if (w && c.avg < 85) a.push('ugly');
  if (!w && c.avg >= 95) a.push('unlucky');
  if (c.co != null && w && c.co >= 45) a.push('doubles');
  if (c.co != null && !w && c.co < 25) a.push('badDoubles');
  if (w && c.streak >= 5) a.push('streak');
  if (!w && c.loss >= 3) a.push('slump');
  if (w && c.orank && c.orank <= 8 && !c.upset) a.push('beatTop');
  if (!w && c.orank && c.orank <= 4) a.push('topOpp');
  const t = c.type === 'plo' ? 'pl' : c.type === 'wsf' ? 'ws' : c.type === 'ct' || c.type === 'dt' ? 'pc' : c.type;
  if (IV[t]) a.push(t);
  return a;
}
// Frage aussuchen: passendes Thema, zuletzt gestellte Fragen möglichst meiden
function ivPick(c) {
  const fits = e => !e[4] || (e[4] === 'w') === !!c.won;
  const seen = S.ivSeen = S.ivSeen || [];
  const opts = k => (IV[k] || []).map((e, i) => [k + ':' + i, e]).filter(x => fits(x[1]));
  const big = ['title', 'finalLoss', 'nine'].includes(c.kind);
  const pool = [[c.kind, big ? 8 : 3]];
  ivAngles(c).forEach(k => pool.push([k, 2]));
  if (!c.final) pool.push(['fun', 1.2]);
  // gewichtet ziehen, nur Themen mit noch ungestellten Fragen
  const fresh = pool.map(([k, w]) => [k, w, opts(k).filter(x => !seen.includes(x[0]))]).filter(x => x[2].length);
  let pick;
  if (fresh.length) {
    let r = Math.random() * fresh.reduce((s, x) => s + x[1], 0);
    const hit = fresh.find(x => (r -= x[1]) < 0) || fresh[fresh.length - 1];
    pick = R.pick(hit[2]);
  } else { // alles schon gehört: die am längsten zurückliegende Frage des Hauptthemas
    const all = opts(c.kind).length ? opts(c.kind) : opts('win');
    pick = all.sort((a, b) => seen.indexOf(b[0]) - seen.indexOf(a[0]))[0];
  }
  seen.unshift(pick[0]); if (seen.length > 70) seen.length = 70;
  return pick[1];
}
function maybeInterview(c) {
  if (!c || !R.chance(interviewChance(c))) return false;
  S.ivKey = c.key;
  const outlet = R.pick(MEDIA_OUTLETS);
  const E = ivPick(c);
  const q = ivFill(E[0], c);
  const ans = { c: ivFill(E[1], c), h: ivFill(E[2], c), p: ivFill(E[3], c) };
  S.ivPending = { c, outlet, q, ans };
  save();
  setTimeout(showInterview, 450);
  return true;
}
function showInterview() {
  const I = S && S.ivPending; if (!I) return;
  modal(`<span class="kicker">Interview · ${esc(I.outlet)}</span><h2>${esc(I.c.title ? 'Siegerinterview' : I.c.kind === 'finalLoss' ? 'Nach dem Finale' : 'Am Mikrofon')}</h2>
    <div class="iv-q">${ic('mic', 18)}<p>„${esc(I.q)}“</p></div>
    <div class="iv-ans">${['c', 'h', 'p'].map(k => `<button class="iv-opt t-${k}" onclick="answerInterview('${k}')"><span>${IV_TONE[k]}</span>„${esc(I.ans[k])}“</button>`).join('')}</div>
    <p class="hint">Deine Antwort wirkt sich auf Fans, Sponsoren und Gegner aus.</p>`);
  $('#modal').dataset.lock = '1';
}
function answerInterview(tone) {
  const I = S.ivPending; if (!I) return closeModal();
  S.ivPending = null;
  const c = I.c, sur = c.opp ? c.opp.split(' ').slice(-1)[0] : '';
  const fx = [];
  const fans0 = fansOf();
  S.ivSeason = S.ivSeason || { c: 0, h: 0, p: 0 }; S.ivSeason[tone]++;
  S.motive = S.motive || {};
  const big = c.title || c.final;
  if (tone === 'c') {
    popAdd(big ? 2.5 : 1.5);
    S.motive.next = { f: 1.015 };
    fx.push(['up', 'Die Fans feiern dein Selbstvertrauen']);
    fx.push(['down', 'Dein nächster Gegner ist besonders motiviert']);
    addNews(`${R.pick(['Kampfansage', 'Selbstbewusst', 'Klare Ansage'])}: „${I.ans.c}“ – ${U().name} bei ${I.outlet}.`, 'info');
  } else if (tone === 'h') {
    popAdd(big ? 1.5 : 0.8);
    S.sponsorMood = (S.sponsorMood || 0) + 1;
    fx.push(['up', 'Sympathiepunkte bei Fans und Sponsoren']);
    addNews(`Bescheidener ${U().name.split(' ')[0]}: „${I.ans.h}“ (${I.outlet})`, 'info');
  } else {
    popAdd(big ? 4 : 3);
    S.sponsorMood = (S.sponsorMood || 0) - 2;
    S.provSeason = (S.provSeason || 0) + 1;
    S.motive.next = { f: 1.02 };
    fx.push(['up', 'Riesige Aufmerksamkeit – die Klicks explodieren']);
    fx.push(['down', 'Sponsoren sehen solche Sprüche ungern']);
    if (c.oppId != null) {
      const r = S.rivals[c.oppId] || (S.rivals[c.oppId] = { m: 0, w: 0, l: 0, close: 0, heat: 0, prov: 0, ann: false, streak: 0 });
      r.heat = clamp(r.heat + 15, 0, 100); r.prov++;
      S.motive[c.oppId] = { f: 1.035 };
      fx.push(['down', `${sur} will sich revanchieren (stärker gegen dich)`]);
      addNews(`Zoff auf der Tour! ${U().name} legt sich mit ${c.opp} an: „${I.ans.p}“`, 'big');
    } else addNews(`Provokante Worte von ${U().name}: „${I.ans.p}“`, 'big');
    if (S.provSeason >= 3 && R.chance(0.5)) {
      const fine = 1500 * (S.provSeason - 1);
      book('Geldstrafe Disziplinarkommission', -fine);
      addMail({ type: 'info', from: 'Tour-Disziplinarkommission', subject: 'Verwarnung und Geldstrafe', body: `Hallo ${U().name.split(' ')[0]},\n\nwegen wiederholt unsportlicher Äußerungen in Interviews verhängen wir eine Geldstrafe von ${money(fine)}.\n\nWir erwarten in Zukunft mehr Respekt gegenüber deinen Kollegen.\n\nDie Disziplinarkommission` });
      fx.push(['down', `Geldstrafe der Tour: ${money(fine)}`]);
    }
  }
  if (typeof feedPost === 'function') feedPost({ k: 'media', a: I.outlet, text: `${tone === 'p' ? 'Klare Worte' : tone === 'c' ? 'Selbstbewusst' : 'Sympathisch'}: ${U().name} nach dem Match: „${I.ans[tone]}“`, boost: tone === 'p' ? 1.6 : 1, reply: tone === 'p' ? 'replyRival' : null, quiet: true });
  sponsorMoodCheck(fx);
  S.ivLog = S.ivLog || []; S.ivLog.unshift({ y: seasonYear(), kw: curKw(), e: c.event, t: tone, q: I.q, a: I.ans[tone], o: I.outlet }); if (S.ivLog.length > 40) S.ivLog.length = 40;
  const df = fansOf() - fans0;
  save();
  modal(`<span class="kicker">${esc(I.outlet)} · ${IV_TONE[tone]}</span><h2>Reaktionen</h2>
    <p class="iv-said">„${esc(I.ans[tone])}“</p>
    <div class="list ivfx">${fx.map(([k, t]) => `<div class="li"><i class="fx ${k}">${k === 'up' ? '+' : '−'}</i><div class="nmc"><b>${esc(t)}</b></div></div>`).join('')}
      <div class="li"><i class="fx up">${ic('users', 14)}</i><div class="nmc"><b>Follower</b><small>${popLabel()} · Popularität ${Math.round(popOf())}/100</small></div><div class="val ${df >= 0 ? 'green' : 'redt'}">${df >= 0 ? '+' : '−'}${fmtFans(Math.abs(df))}</div></div></div>
    <button class="btn primary block" style="margin-top:14px" onclick="delete $('#modal').dataset.lock;closeModal();if(document.querySelector('.popcard'))renderHub()">Weiter</button>`);
  $('#modal').dataset.lock = '1';
}
// Sponsoren reagieren auf dein Auftreten
function sponsorMoodCheck(fx) {
  const main = (S.sponsors || []).find(x => x.cat === 'main');
  if ((S.sponsorMood || 0) <= -6 && main) {
    S.sponsors = S.sponsors.filter(x => x !== main);
    S.sponsorMood = -1;
    addMail({ type: 'info', from: main.name, subject: 'Beendigung unserer Partnerschaft', body: `Hallo ${U().name.split(' ')[0]},\n\nwir haben deine Interviews der letzten Wochen mit wachsender Sorge verfolgt. Dein Auftreten passt nicht mehr zu unserer Marke.\n\nWir beenden die Zusammenarbeit mit sofortiger Wirkung.\n\n${main.name}` });
    addNews(`${main.name} kündigt den Sponsorvertrag – wegen deiner Interviews.`, 'bad');
    fx && fx.push(['down', `${main.name} beendet den Sponsorvertrag`]);
  } else if ((S.sponsorMood || 0) >= 5 && main && !S.moodBonus) {
    S.moodBonus = S.season;
    const amt = Math.max(500, Math.round(main.base * 0.06 / 50) * 50);
    book(`Sympathieprämie ${main.name}`, amt);
    addMail({ type: 'info', from: main.name, subject: 'Danke für deine Auftritte', body: `Hallo ${U().name.split(' ')[0]},\n\ndeine Interviews kommen bei unseren Kunden super an. Als Dankeschön überweisen wir dir eine Sympathieprämie von ${money(amt)}.\n\nWeiter so!\n${main.name}` });
    fx && fx.push(['up', `${main.name} zahlt ${money(amt)} Sympathieprämie`]);
  }
}

/* ---------------- Saisonrückblick ---------------- */
// Wird vor dem Zurücksetzen der Saisonwerte aufgerufen. Bucht auch die Einnahmen aus Fanartikeln.
function buildReview() {
  const s = S.season, y = seasonYear(), u = U();
  const ml = (S.mlog || []).filter(m => m.s === s);
  const wins = ml.filter(m => m.w);
  const C = seasonStatsObj();
  const rh = (S.rankHist || []).filter(x => x.y === y);
  const titles = S.titles.filter(t => t.season === s);
  const hist = S.history.filter(h => h.season === s);
  const order = { Sieger: 0, Finalist: 1, Halbfinale: 2, Viertelfinale: 3 };
  const majors = hist.filter(h => (EV[h.type] || {}).major).sort((a, b) => (order[a.res] ?? 9) - (order[b.res] ?? 9));
  const bestM = ml.filter(m => m.a > 0).sort((a, b) => b.a - a.a)[0] || null;
  const bigWin = wins.filter(m => m.or).sort((a, b) => a.or - b.or)[0] || null;
  const hiCo = ml.filter(m => m.hi).sort((a, b) => b.hi - a.hi)[0] || null;
  const rivals = rivalsList().filter(r => r.last && r.last.y === y);
  const merch = Math.round(fansOf() * 0.06 / 10) * 10;
  if (merch >= 50) book('Fanartikel & Social Media', merch);
  const money_ = ledgerSum(y);
  return {
    y, rankStart: rh.length ? rh[0].r : null, rankEnd: oom(u) > 0 ? rankOf(0) : null, rankPath: rh.map(x => x.r), rankBest: rh.length ? Math.min(...rh.map(x => x.r)) : null,
    titles: titles.map(t => ({ n: t.name, type: t.type, major: t.major })),
    majors: majors.slice(0, 4).map(h => ({ n: h.name, r: h.res, type: h.type })),
    played: hist.length, w: wins.length, l: ml.length - wins.length,
    avg: C.darts ? +(C.points / C.darts * 3).toFixed(2) : 0, s180: C.s180, hiCo: C.hiCo, bestLeg: C.bestLeg, nine: C.nine || 0, co: C.coAtt ? +(C.coHit / C.coAtt * 100).toFixed(1) : 0,
    bestM, bigWin, hiCoM: hiCo,
    rival: rivals[0] ? { id: rivals[0].id, n: P(rivals[0].id).name, w: rivals[0].w, l: rivals[0].l, heat: rivals[0].heat } : null,
    popStart: S.popStart != null ? +S.popStart.toFixed(1) : null, popEnd: +popOf().toFixed(1), fans: fansOf(), fansStart: S.popStart != null ? fansOf(S.popStart) : null,
    iv: { ...(S.ivSeason || { c: 0, h: 0, p: 0 }) }, merch, inc: money_.inc, out: money_.out, prize: u.prize[0], earnSeason: hist.reduce((a, h) => a + (h.prize || 0), 0),
  };
}
// Nach dem Saisonwechsel: Werte für die neue Saison
function storySeasonEnd(summary) {
  S.popStart = popOf();
  S.ivSeason = { c: 0, h: 0, p: 0 };
  S.provSeason = 0;
  S.moodBonus = null;
  S.sponsorMood = Math.round((S.sponsorMood || 0) * 0.5);
  S.motive = {};
  for (const r of Object.values(S.rivals || {})) { r.heat = Math.round(r.heat * 0.6); if (r.heat < 20) r.ann = false; }
}
function reviewHTML(rv, sum) {
  if (!rv) return '<p class="hint">Für diese Saison gibt es keinen Rückblick.</p>';
  const rkTxt = rv.rankEnd ? `#${rv.rankEnd}` : '–';
  const mv = rv.rankStart && rv.rankEnd ? rv.rankStart - rv.rankEnd : 0;
  const hl = [];
  rv.titles.forEach(t => hl.push(['gold', t.major ? 'Major-Titel' : 'Titel', t.n]));
  if (!rv.titles.length && rv.majors[0]) hl.push(['', 'Bestes Major', `${rv.majors[0].r} · ${rv.majors[0].n}`]);
  if (rv.bestM) hl.push(['', 'Bestes Match', `Ø ${f1(rv.bestM.a)} gegen ${P(rv.bestM.opp)?.name || '–'} (${rv.bestM.sc}, ${rv.bestM.e})`]);
  if (rv.bigWin) hl.push(['', 'Größter Sieg', `gegen die Nr. ${rv.bigWin.or}: ${P(rv.bigWin.opp)?.name || '–'} · ${rv.bigWin.sc}`]);
  if (rv.hiCoM && rv.hiCoM.hi >= 100) hl.push(['', 'Höchstes Finish', `${rv.hiCoM.hi} bei ${rv.hiCoM.e}`]);
  if (rv.nine) hl.push(['gold', 'Neun-Darter', `${rv.nine}× perfekt`]);
  if (rv.rival) hl.push(['', `${heatLabel(rv.rival.heat)} der Saison`, `${rv.rival.n} · Bilanz ${rv.rival.w}:${rv.rival.l}`]);
  const ivN = rv.iv.c + rv.iv.h + rv.iv.p;
  const tone = ivN ? Object.entries(rv.iv).sort((a, b) => b[1] - a[1])[0][0] : null;
  const path = rv.rankPath && rv.rankPath.length > 1 ? miniRankPath(rv.rankPath) : '';
  return `<div class="rv-hero"><div><span class="kicker">Weltrangliste</span><div class="huge">${rkTxt}</div>
      <span class="${mv > 0 ? 'green' : mv < 0 ? 'redt' : 'mut'} small">${rv.rankStart ? (mv > 0 ? '▲ ' + mv + ' Plätze' : mv < 0 ? '▼ ' + (-mv) + ' Plätze' : 'unverändert') + ' seit Saisonstart (#' + rv.rankStart + ')' : 'erste Platzierung'}</span></div>${path}</div>
    <div class="statline"><div><b>${rv.w}–${rv.l}</b><span>Matches</span></div><div><b>${f1(rv.avg)}</b><span>Average</span></div><div><b>${rv.s180}</b><span>180er</span></div><div><b>${rv.hiCo || '–'}</b><span>High Finish</span></div></div>
    <div class="statline"><div><b>${rv.titles.length}</b><span>Titel</span></div><div><b>${rv.played}</b><span>Turniere</span></div><div><b>${rv.co ? rv.co + '%' : '–'}</b><span>Checkout</span></div><div><b>${rv.bestLeg || '–'}</b><span>Bestes Leg</span></div></div>
    ${hl.length ? `<div class="sec">Highlights</div><div class="list">${hl.map(([cls, t, v]) => `<div class="li"><i class="rv-dot ${cls}"></i><div class="nmc"><b>${esc(t)}</b><small>${esc(v)}</small></div></div>`).join('')}</div>` : ''}
    <div class="sec">Fans & Medien</div><div class="statline">
      <div><b>${fmtFans(rv.fans)}</b><span>Follower</span></div><div><b>${rv.fansStart != null ? (rv.fans >= rv.fansStart ? '+' : '−') + fmtFans(Math.abs(rv.fans - rv.fansStart)) : '–'}</b><span>seit Saisonstart</span></div>
      <div><b>${ivN}</b><span>Interviews</span></div><div><b>${tone ? IV_TONE[tone].slice(0, 9) : '–'}</b><span>meist</span></div></div>
    <div class="sec">Finanzen ${rv.y}</div><div class="statline">
      <div><b>${shortMoney(rv.earnSeason)}</b><span>Preisgeld</span></div><div><b>${shortMoney(rv.merch)}</b><span>Fanartikel</span></div>
      <div><b class="green">${shortMoney(rv.inc)}</b><span>Einnahmen</span></div><div><b class="redt">${shortMoney(-rv.out)}</b><span>Ausgaben</span></div></div>`;
}
function miniRankPath(arr) {
  const W = 150, H = 56, mx = Math.max(...arr), mn = Math.min(...arr);
  const ly = v => mx === mn ? H / 2 : 4 + (Math.log(v) - Math.log(mn)) / (Math.log(mx) - Math.log(mn) || 1) * (H - 8);
  const pts = arr.map((v, i) => `${(i / (arr.length - 1) * (W - 4) + 2).toFixed(1)},${ly(v).toFixed(1)}`).join(' ');
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="rv-path"><polyline points="${pts}" fill="none" stroke="var(--gold)" stroke-width="2" stroke-linejoin="round"/></svg>`;
}
function showReview(idx) {
  const sum = S.seasonSummaries[idx]; if (!sum) return;
  show(`<div class="page review"><div class="pagehead"><button class="iconbtn" onclick="TAB='stats';SUBTAB.stats='career';renderHub()">${ic('back')}</button><div class="t"><span class="kicker">Saisonrückblick</span><h1>${sum.year}</h1></div></div>
    ${reviewHTML(sum.review, sum)}</div>`);
}

/* ---------------- Trophäenschrank ---------------- */
const TROPHY_STYLE = {
  wc: ['#e9c25a', '#a77d1c', 'xl'], plo: ['#d8dbe0', '#8d939c', 'lg'], wcup: ['#e9c25a', '#a77d1c', 'globe'],
  masters: ['#e9c25a', '#a77d1c', 'lid'], open: ['#e9c25a', '#a77d1c', 'jug'], matchplay: ['#e9c25a', '#a77d1c', 'tall'], gp: ['#e9c25a', '#a77d1c', 'wide'],
  ec: ['#e9c25a', '#a77d1c', 'star'], gs: ['#e9c25a', '#a77d1c', 'bowl'], finals: ['#e9c25a', '#a77d1c', 'plate'],
  wsf: ['#d8dbe0', '#8d939c', 'wide'], ws: ['#d8dbe0', '#8d939c', 'cup'], et: ['#d8dbe0', '#8d939c', 'cup'], pc: ['#d8dbe0', '#8d939c', 'small'],
  ct: ['#d39a62', '#8a5a2b', 'small'], dt: ['#d39a62', '#8a5a2b', 'small'], qs: ['#d39a62', '#8a5a2b', 'small'],
};
// ghost = noch nicht gewonnen: hellgrau gezeichnet statt per CSS-Filter grau gemacht –
// Graufilter plus Schatten ineinander zeichnet Safari auf dem iPhone verschoben oder gar nicht
function trophySVG(type, size = 70, ghost = false) {
  const st = TROPHY_STYLE[type] || ['#d8dbe0', '#8d939c', 'cup'];
  const [c1, c2, shape] = ghost ? ['#ffffff', '#cfcfcf', st[2]] : st;
  const id = 'tg' + type + size + (ghost ? 'g' : '');
  const base = `<rect x="30" y="86" width="40" height="10" rx="2" fill="${ghost ? '#3b3b3b' : '#2a2420'}"/><rect x="36" y="80" width="28" height="7" rx="1.5" fill="url(#${id})"/>`;
  const stem = `<rect x="46" y="62" width="8" height="18" fill="url(#${id})"/>`;
  const shapes = {
    cup: `<path d="M28 18h44v18c0 14-10 24-22 24S28 50 28 36z" fill="url(#${id})"/><path d="M28 24h-8a10 10 0 0 0 10 14M72 24h8a10 10 0 0 1-10 14" fill="none" stroke="${c1}" stroke-width="4"/>${stem}`,
    small: `<path d="M34 34h32v12c0 10-7 16-16 16s-16-6-16-16z" fill="url(#${id})"/>${stem}`,
    xl: `<path d="M24 8h52v24c0 18-12 30-26 30S24 50 24 32z" fill="url(#${id})"/><path d="M24 16h-10a12 12 0 0 0 12 18M76 16h10a12 12 0 0 1-12 18" fill="none" stroke="${c1}" stroke-width="5"/><circle cx="50" cy="30" r="7" fill="${c2}" opacity=".5"/>${stem}`,
    lg: `<path d="M26 12h48v22c0 16-11 27-24 27S26 50 26 34z" fill="url(#${id})"/><path d="M26 18h-9a11 11 0 0 0 11 16M74 18h9a11 11 0 0 1-11 16" fill="none" stroke="${c1}" stroke-width="4"/>${stem}`,
    lid: `<path d="M30 24h40v14c0 12-9 22-20 22S30 50 30 38z" fill="url(#${id})"/><path d="M32 22c0-8 8-12 18-12s18 4 18 12z" fill="url(#${id})"/><circle cx="50" cy="8" r="4" fill="${c1}"/>${stem}`,
    jug: `<path d="M34 14h32l4 10-4 20c-2 12-8 18-16 18s-14-6-16-18l-4-20z" fill="url(#${id})"/><path d="M70 24c10 0 12 14 0 20" fill="none" stroke="${c1}" stroke-width="4"/>${stem}`,
    tall: `<path d="M36 6h28v30c0 14-6 24-14 24s-14-10-14-24z" fill="url(#${id})"/><path d="M36 14h-8a8 8 0 0 0 8 14M64 14h8a8 8 0 0 1-8 14" fill="none" stroke="${c1}" stroke-width="3.5"/>${stem}`,
    wide: `<path d="M18 22h64v8c0 18-14 30-32 30S18 48 18 30z" fill="url(#${id})"/>${stem}`,
    star: `<path d="M30 26h40v12c0 12-9 22-20 22S30 50 30 38z" fill="url(#${id})"/><path d="M50 2l5 10 11 1-8 7 3 11-11-6-11 6 3-11-8-7 11-1z" fill="${c1}"/>${stem}`,
    bowl: `<path d="M16 30h68c0 18-16 30-34 30S16 48 16 30z" fill="url(#${id})"/><ellipse cx="50" cy="30" rx="34" ry="5" fill="${c2}" opacity=".6"/>${stem}`,
    plate: `<circle cx="50" cy="40" r="30" fill="url(#${id})"/><circle cx="50" cy="40" r="20" fill="none" stroke="${c2}" stroke-width="2" opacity=".7"/><rect x="44" y="68" width="12" height="12" fill="url(#${id})"/>`,
    globe: `<circle cx="50" cy="34" r="24" fill="url(#${id})"/><path d="M26 34h48M50 10c-10 8-10 40 0 48M50 10c10 8 10 40 0 48" fill="none" stroke="${c2}" stroke-width="1.6" opacity=".8"/>${stem}`,
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" class="trophy${ghost ? ' ghost' : ''}"><defs><linearGradient id="${id}" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset=".55" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient></defs>${shapes[shape] || shapes.cup}${base}</svg>`;
}
function trophyGroups() {
  const floor = { ct: 'Challenge Tour', dt: 'Development Tour', qs: 'Q-School', ws: 'Global Series' }; // Euro Tour und Players Series: jedes Turnier ein eigener Pokal
  const g = {};
  for (const t of S.titles) {
    const key = floor[t.type] ? t.type : t.name;
    const name = floor[t.type] || t.name;
    (g[key] = g[key] || { name, type: t.type, major: t.major, years: [] }).years.push(t.year);
  }
  const rank = t => t.type === 'wc' ? 0 : t.major ? 1 : ['plo', 'wcup', 'wsf'].includes(t.type) ? 2 : ['ws', 'et'].includes(t.type) ? 3 : t.type === 'pc' ? 4 : 5;
  return Object.values(g).sort((a, b) => rank(a) - rank(b) || b.years.length - a.years.length);
}
// Turniere einer Serie aus dem Kalender (Euro Tour: 12 Stationen, Players Series: 24 Turniere)
function seriesNames(type) { return [...new Set((S.calendar || []).filter(e => e.type === type).map(e => e.name))]; }
const plaqueName = (x) => x.type === 'et' ? x.name.split(' · ').pop() : x.type === 'pc' ? 'Nr. ' + (x.name.match(/(\d+)$/) || ['', '?'])[1] : x.name;
function renderTrophies() {
  const gs = trophyGroups();
  const won = new Set(S.titles.map(t => t.type)), wonN = new Set(S.titles.map(t => t.name));
  const MAJ = ['matchplay', 'gs', 'gp', 'ec', 'finals', 'open', 'masters', 'plo'];
  const tName = t => t === 'plo' ? evName('pl', 'Elite League') : evName(t, EV[t].label);
  // [Titel, Filter, offene Plätze [{type, name}], klein]
  const shelves = [
    ['Weltmeisterschaft', x => x.type === 'wc', won.has('wc') ? [] : [{ type: 'wc', name: tName('wc') }]],
    ['Majors', x => x.type !== 'wc' && x.major, MAJ.filter(t => !won.has(t)).map(t => ({ type: t, name: tName(t) })), false, MAJ.length],
    [`Liga, ${evName('ws', 'Global Series')} & ${evName('wcup', 'Nations Cup')}`, x => ['plo', 'wcup', 'wsf', 'ws'].includes(x.type) && !x.major, []],
    [evName('et', 'Euro Tour'), x => x.type === 'et', seriesNames('et').filter(n => !wonN.has(n)).map(n => ({ type: 'et', name: n })), false, seriesNames('et').length, 'et'],
    [evName('pc', 'Players Series'), x => x.type === 'pc', seriesNames('pc').filter(n => !wonN.has(n)).map(n => ({ type: 'pc', name: n })), true, seriesNames('pc').length, 'pc'],
    ['Nachwuchs & Qualifikation', x => ['ct', 'dt', 'qs'].includes(x.type), []]];
  const total = S.titles.length, maj = S.titles.filter(t => t.major).length;
  const best = gs[0];
  let h = best ? `<div class="tro-hero" onclick="trophyDetail(${gs.indexOf(best)})">
      <div class="tro-spot"></div><div class="tro-big">${trophySVG(best.type, 150)}<i class="tro-shine"></i></div>
      <span class="kicker">Dein größter Triumph</span><b>${esc(best.name)}</b><small>${best.years.length > 1 ? best.years.length + '× · ' : ''}${[...new Set(best.years)].sort().join(' · ')}</small></div>`
    : `<div class="tro-hero empty"><div class="tro-spot"></div><div class="tro-big ghost">${trophySVG('wc', 130, true)}</div><span class="kicker">Noch leer</span><b>Dein erster Pokal wartet</b><small>Jeder Titel bekommt hier seinen Platz.</small></div>`;
  h += `<div class="statline"><div><b>${total}</b><span>Pokale</span></div><div><b>${maj}</b><span>Majors</span></div><div><b>${S.titles.filter(t => t.type === 'wc').length}</b><span>WM-Titel</span></div><div><b>${new Set(S.titles.map(t => t.year)).size}</b><span>Jahre mit Titel</span></div></div>`;
  let n = 0;
  const sz = (t, mini) => mini ? 48 : t === 'wc' ? 86 : 70;
  const item = (x, gi, mini) => `<button class="tr-slot" style="animation-delay:${(n++ * 0.04).toFixed(2)}s" onclick="trophyDetail(${gi})">
      ${x.years.length > 1 ? `<span class="tr-n">×${x.years.length}</span>` : ''}<div class="tr-light"></div>
      <div class="tr-cup">${trophySVG(x.type, sz(x.type, mini))}</div><div class="tr-plinth"></div>
      <div class="tr-plaque"><b>${esc(plaqueName(x))}</b><small>${[...new Set(x.years)].sort().join(' · ')}</small></div></button>`;
  const ghost = (g, mini) => `<div class="tr-slot ghost" style="animation-delay:${(n++ * 0.04).toFixed(2)}s"><div class="tr-cup">${trophySVG(g.type, sz(g.type, mini), true)}</div><i class="tr-lock">${ic('lock', mini ? 12 : 14)}</i><div class="tr-plinth"></div>
      <div class="tr-plaque"><b>${esc(plaqueName(g))}</b>${mini ? '' : '<small>noch zu gewinnen</small>'}</div></div>`;
  for (const [t, f, open, mini, of, ser] of shelves) {
    const items = gs.filter(f);
    if (!items.length && !open.length) continue;
    const have = of ? `${of - open.length} von ${of}` : `${items.reduce((a, x) => a + x.years.length, 0)}`;
    let cells;
    if (ser) { // Serie in Kalender-Reihenfolge: gewonnene und offene Turniere gemischt
      const names = seriesNames(ser), byName = new Map(items.map(x => [x.name, x]));
      cells = names.map(nm => byName.has(nm) ? item(byName.get(nm), gs.indexOf(byName.get(nm)), mini) : ghost({ type: ser, name: nm }, mini)).join('')
        + items.filter(x => !names.includes(x.name)).map(x => item(x, gs.indexOf(x), mini)).join('');
    } else cells = items.map(x => item(x, gs.indexOf(x), mini)).join('') + open.map(g => ghost(g, mini)).join('');
    h += `<div class="sec">${esc(t)}<span>${have}</span></div><div class="cabinet ${mini ? 'mini' : ''}"><div class="cab-grid">${cells}</div></div>`;
  }
  show(`<div class="page trophies"><div class="pagehead"><button class="iconbtn" onclick="TAB='stats';renderHub()">${ic('back')}</button><div class="t"><span class="kicker">${esc(U().name)}</span><h1>Trophäenschrank</h1></div></div>${h}</div>`);
}
function trophyDetail(gi) {
  const x = trophyGroups()[gi]; if (!x) return;
  const list = S.titles.filter(t => (['ct', 'dt', 'qs', 'ws'].includes(x.type) ? t.type === x.type : t.name === x.name));
  modal(`<div class="tro-detail"><div class="tro-spot"></div><div class="tro-big">${trophySVG(x.type, 140)}<i class="tro-shine"></i></div>
    <span class="kicker">${x.major ? 'Major-Titel' : 'Titel'}</span><h2>${esc(x.name)}</h2>
    <p class="mut">${x.years.length}× gewonnen</p></div>
    <div class="list">${list.map(t => `<div class="li"><div class="kw">${t.year}</div><div class="nmc"><b>${esc(t.name)}</b><small>Saison ${t.year}${t.major ? ' · Major' : ''}</small></div></div>`).join('')}</div>
    <button class="btn block" onclick="closeModal()">Schließen</button>`);
}

/* ---------------- Hub-Bausteine ---------------- */
function popCardHTML() {
  const p = popOf(), trend = S.popStart != null ? p - S.popStart : 0;
  const rv = rivalsList().filter(r => r.ann).slice(0, 2);
  return `<div class="popcard" onclick="TAB='stats';SUBTAB.stats='fans';renderHub()">
    <div class="pc-top"><div><span class="kicker">Popularität</span><b>${popLabel(p)}</b></div><div class="pc-fans"><b>${fmtFans(fansOf(p))}</b><span>Follower</span></div></div>
    <div class="pc-bar"><i style="width:${p.toFixed(1)}%"></i></div>
    <div class="pc-foot"><span>${Math.round(p)}/100 · ${trend >= 0 ? '▲' : '▼'} ${Math.abs(trend).toFixed(1)} seit Saisonstart</span>${rv.length ? `<span>Rivale: ${rv.map(r => esc(P(r.id).name.split(' ').slice(-1)[0])).join(', ')}</span>` : ''}</div></div>`;
}
function fansStatsHTML() {
  const p = popOf(), trend = S.popStart != null ? p - S.popStart : 0;
  const rh = (S.rankHist || []).filter(x => x.p != null).slice(-60);
  const rv = rivalsList();
  const ivs = (S.ivLog || []).slice(0, 6);
  let h = `<div class="fan-hero">
    <div class="fh-main"><div class="fh-left"><span class="kicker">Popularität</span><div class="fh-num">${fmtFans(fansOf(p))}</div><b class="fh-lbl">${popLabel(p)}</b><small>Follower</small></div>
      <div class="st-ring fh-ring">${bigRing(p, 100, true)}<div><b>${Math.round(p)}</b><small>von 100</small></div></div></div>
    <div class="fh-foot"><span class="st-trend ${trend >= 0 ? 'up' : 'down'}">${trend >= 0 ? '▲' : '▼'} ${Math.abs(trend).toFixed(1).replace('.', ',')}<small>seit Saisonstart</small></span><button class="btn sm" onclick="renderFeed()">${ic('feed', 15)} Social Media</button></div>
  </div>
  <div class="fan-why"><div><span>So steigt sie</span><p>Siege auf großen Bühnen · 180er · High Finishes · Titel · Interviews</p></div><div><span>Das bringt sie</span><p>Großzügigere Sponsoren · Fanartikel · ${esc(evName('pl', 'Elite League'))}-Nominierung</p></div></div>`;
  if (rh.length > 2) {
    const W = 320, H = 96, X = i => (i / (rh.length - 1) * (W - 10) + 5).toFixed(1), Y = v => (H - 6 - v / 100 * (H - 12)).toFixed(1);
    const pts = rh.map((x, i) => `${X(i)},${Y(x.p)}`).join(' ');
    h += `<div class="sec">Verlauf</div><div class="card chartcard"><svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none"><defs><linearGradient id="popArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8b53e" stop-opacity=".32"/><stop offset="1" stop-color="#e8b53e" stop-opacity="0"/></linearGradient></defs>
      <polygon points="${X(0)},${H} ${pts} ${X(rh.length - 1)},${H}" fill="url(#popArea)"/><polyline points="${pts}" fill="none" stroke="var(--gold)" stroke-width="2.2" stroke-linejoin="round"/><circle cx="${X(rh.length - 1)}" cy="${Y(rh[rh.length - 1].p)}" r="4" fill="var(--gold)"/></svg></div>`;
  }
  h += `<div class="sec">Rivalen</div>${rv.length ? `<div class="rivals">${rv.map(r => `<button class="rv-card" onclick="showProfile(${r.id})">${avatar(P(r.id), 44)}<div class="rv-mid"><b>${esc(P(r.id).name)}</b><small>${heatLabel(r.heat)} · ${r.m} Duelle · ${r.close}× knapp${r.prov ? ' · ' + r.prov + '× provoziert' : ''}</small><div class="rv-heat"><i style="width:${r.heat}%"></i></div></div><div class="rv-rec"><b><span class="${r.w >= r.l ? 'green' : ''}">${r.w}</span>:<span class="${r.l > r.w ? 'redt' : ''}">${r.l}</span></b><small>Bilanz</small></div></button>`).join('')}</div>` : '<p class="hint">Noch keine Rivalitäten. Die entstehen durch wiederholte, knappe Duelle – oder durch provokante Interviews.</p>'}`;
  if (ivs.length) h += `<div class="sec">Letzte Interviews</div><div class="ivqs">${ivs.map(x => `<div class="ivq t-${x.t}"><p>„${esc(x.a)}“</p><small>KW ${x.kw} · ${esc(x.o)} · ${esc(x.e)}<em>${IV_TONE[x.t] || ''}</em></small></div>`).join('')}</div>`;
  const main = (S.sponsors || []).find(x => x.cat === 'main');
  if (main) {
    const m = S.sponsorMood || 0, lbl = m >= 3 ? 'sehr zufrieden' : m >= 0 ? 'zufrieden' : m >= -3 ? 'skeptisch' : 'verärgert';
    h += `<div class="sec">Hauptsponsor</div><div class="card moodcard"><div><b>${esc(main.name)}</b><small>Stimmung: ${lbl}</small></div><div class="mood-bar"><i style="left:${Math.round(clamp((m + 6) / 12, 0, 1) * 100)}%"></i></div></div>`;
  }
  return h;
}
