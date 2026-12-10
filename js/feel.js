/* ============================================================
   DARTS – Match-Gefühl (TV-Zeile, Halle, Druck, Austragungsort),
   Rivalen, Rekorde & Abschied, Einstiegs-Tour, Profi-Unterseiten
   ============================================================ */

/* ---------------- Austragungsort ---------------- */
function venueLook(city) {
  if (!city) return null;
  const h = (typeof gHash === 'function' ? gHash('venue:' + city) : city.length * 47) % 360;
  const c = typeof CITY !== 'undefined' && CITY[city] ? CITY[city][2] : null;
  return { h, city, flag: c && typeof flagOf === 'function' ? flagOf(c) : '' };
}
function matchVenue() {
  if (!AM || !AM.ctx) return null;
  return venueLook(AM.ctx.venue || (typeof S !== 'undefined' && S && S.activeTour && S.calendar[S.activeTour.evIdx] ? S.calendar[S.activeTour.evIdx].city : null));
}
function venueStyle() { const v = matchVenue(); return v ? ` style="--vh:${v.h}" data-venue="1"` : ''; }
function venueTag() { const v = matchVenue(); return v ? `<span class="venue-tag">${v.flag} ${esc(v.city)}</span>` : ''; }

/* ---------------- Halle: Stimmung ---------------- */
function hallLevel() {
  if (!AM) return 0;
  const M = AM.M, base = AM.tv ? AM.tv.loud : AM.ctx && isCareerCtx(AM.ctx) ? 0.35 : 0.2;
  let v = base * 3 + (AM.hype || 0) * 0.45;
  if (M.p.length === 2 && !M.done) {
    if (isDecider(M)) v += 1;
    if (onMatchDart(M, 0) || onMatchDart(M, 1)) v += 0.8;
    const arr = M.fmt.sets ? M.sets : M.legs; if (Math.abs(arr[0] - arr[1]) <= 1 && M.legNo > 3) v += 0.4;
  }
  if (typeof S !== 'undefined' && S && S.farewell && S.farewell.y === seasonYear() && isCareerCtx(AM.ctx)) v += 0.6;
  return clamp(Math.round(v), 1, 5);
}
function hallHype(ev) {
  if (!AM) return;
  let h = (AM.hype || 0) * 0.7;
  if (ev.nine) h += 6; else if (ev.score === 180) h += 3; else if (ev.score >= 140) h += 1.4;
  if (ev.leg && ev.score >= 100) h += 2;
  AM.hype = Math.min(6, h);
}

/* ---------------- TV-Zeile unter der Anzeigetafel ---------------- */
// Kommentar aus tv.js landet hier statt in einer Einblendung über dem Bild
function tvLineSet(text, kicker, cls, ms) {
  if (!AM) return false;
  AM.say = { text, kicker, cls: cls || '', until: Date.now() + ms };
  const el = document.getElementById('tvg'); if (el) el.outerHTML = tvLineHTML();
  clearTimeout(tvLineSet._t);
  tvLineSet._t = setTimeout(() => { const e = document.getElementById('tvg'); if (e && AM) e.outerHTML = tvLineHTML(); }, ms + 30);
  return true;
}
function tvLineHTML() {
  if (!AM || AM.M.p.length !== 2) return '';
  const M = AM.M, now = Date.now();
  const nm = i => M.p[i].team ? M.p[i].name : firstName(M.p[i].name);
  const meIdx = M.p.findIndex(p => !p.bot), human1 = M.p.filter(p => !p.bot).length === 1;
  let k = '', b = '', cls = '';
  if (AM.say && AM.say.until > now) { k = AM.say.kicker; b = esc(AM.say.text); cls = 'say ' + AM.say.cls; }
  else if (!M.done) {
    const t = M.turn, o = 1 - t;
    if (onMatchDart(M, t)) {
      cls = human1 && t === meIdx ? 'hot' : 'warn';
      k = 'Matchdarts'; b = human1 && t === meIdx ? `Du kannst das Match beenden · Rest ${M.rem[t]}` : `${esc(nm(t))} wirft auf ${human1 && o === meIdx ? 'das Match gegen dich' : 'den Sieg'} · Rest ${M.rem[t]}`;
    } else if (onMatchDart(M, o) && human1 && t === meIdx) {
      cls = 'warn'; k = 'Druck'; b = `${esc(nm(o))} steht auf ${M.rem[o]} – Matchdart in der nächsten Aufnahme`;
    } else if (isDecider(M)) {
      cls = 'hot'; k = 'Entscheidungsleg'; b = 'Wer dieses Leg holt, gewinnt das Match';
    } else if (M.rem[t] <= 170 && canFinish(M.rem[t]) && !(M.fmt.din && !M.inOk[t])) {
      k = 'Checkout'; b = `${esc(nm(t))} kann ${M.rem[t]} checken`;
    } else {
      const la = i => { const d = M.legDarts[i]; const st = M.fmt.start || 501; return d ? (st - M.rem[i]) / d * 3 : null; };
      const a0 = la(0), a1 = la(1);
      if (a0 != null || a1 != null) { k = 'Leg-Average'; b = `${esc(nm(0))} <em>${a0 != null ? f1(a0) : '–'}</em> · ${esc(nm(1))} <em>${a1 != null ? f1(a1) : '–'}</em>`; }
      else {
        const s0 = statAvg(M.stats[0]), s1 = statAvg(M.stats[1]);
        if (s0 || s1) { k = 'Match-Average'; b = `${esc(nm(0))} <em>${f1(s0)}</em> · ${esc(nm(1))} <em>${f1(s1)}</em>`; }
        else { k = 'Game on'; b = `${esc(nm(M.legStarter))} beginnt`; }
      }
    }
  } else { k = 'Spiel vorbei'; b = esc(scoreText(M)); }
  const lv = hallLevel();
  return `<div class="tvg ${cls}" id="tvg"><div class="tvg-t"><span>${k}</span><b>${b}</b></div><div class="tvg-hall" title="Stimmung in der Halle"><i class="${lv >= 1 ? 'on' : ''}"></i><i class="${lv >= 2 ? 'on' : ''}"></i><i class="${lv >= 3 ? 'on' : ''}"></i><i class="${lv >= 4 ? 'on' : ''}"></i><i class="${lv >= 5 ? 'on' : ''}"></i><small>Halle</small></div></div>`;
}
// nach jeder Aufnahme: Stimmung, Entscheidungsleg-Ansage
function feelAfterVisit(ev, i) {
  if (!AM) return;
  hallHype(ev);
  const M = AM.M;
  if (ev.leg && !M.done && M.p.length === 2 && isDecider(M) && !AM.decAnn) {
    AM.decAnn = true;
    setTimeout(() => { if (AM && AM.M === M) banner('ENTSCHEIDUNGSLEG<small>Alles oder nichts</small>', 'hot', 1500); }, 1600);
  }
}

/* ---------------- Rivalen ---------------- */
function archRival() {
  if (typeof rivalsList !== 'function' || !S || !S.rivals) return null;
  const L = rivalsList().filter(r => r.ann || r.heat >= 25);
  return L.length ? { p: P(L[0].id), r: L[0] } : null;
}
const RIVAL_QUOTES = {
  lead: ['„Er ist gut, aber ich weiß, wie man ihn schlägt.“', '„Gegen ihn spiele ich mein bestes Darts.“', '„Die Bilanz spricht für sich.“'],
  behind: ['„Ich bin noch nicht fertig mit ihm.“', '„Irgendwann dreht sich das. Vielleicht schon beim nächsten Mal.“', '„Er hat mich ein paar Mal erwischt – das merke ich mir.“'],
  even: ['„Wir schenken uns nichts. Das ist gut für den Sport.“', '„Jedes Duell geht bis zum letzten Dart.“', '„Ich freue mich auf das nächste Kapitel.“'],
};
function rivalQuote(r, mine) {
  const k = r.w === r.l ? 'even' : (r.w > r.l) === mine ? 'lead' : 'behind';
  return RIVAL_QUOTES[k][(r.m + (mine ? 0 : 1)) % 3];
}
function rivalPressReady() { return !S.rivalPress || weekNo(curKw()) - S.rivalPress >= 4; }
function rivalPress(id, tone) {
  const r = rivalOf(id), o = P(id); if (!r || !o || !rivalPressReady()) return;
  S.rivalPress = weekNo(curKw());
  const sur = o.name.split(' ').slice(-1)[0];
  if (tone === 'fight') {
    r.heat = clamp(r.heat + 10, 0, 100); popAdd(1.5); S.motive = S.motive || {}; S.motive[id] = { f: 1.03, once: true };
    addNews(`Kampfansage: Du legst dich öffentlich mit ${sur} an – die Fans freuen sich aufs nächste Duell.`, 'big');
    if (typeof feedPost === 'function') feedPost({ k: 'me', text: `${sur}, wir sehen uns auf der Bühne. 🎯`, boost: 1.5 });
  } else {
    r.heat = clamp(r.heat - 4, 0, 100); popAdd(0.8);
    addNews(`Fair Play: Du lobst ${sur} in der Presse – Respekt unter Rivalen.`, 'good');
    if (typeof feedPost === 'function') feedPost({ k: 'me', text: `Großer Respekt an ${sur}. Solche Duelle machen den Sport aus.`, boost: 0.8 });
  }
  save(); renderHub();
}
function hubRival() {
  const ar = archRival();
  let h = subHead('Rivalen');
  if (!ar) return h + `<div class="st-empty">${ic('users', 26)}<div><b>Noch keine Rivalität</b><small>Rivalitäten entstehen, wenn du mehrmals gegen denselben Profi spielst – besonders bei engen Matches und auf der großen Bühne.</small></div></div>`;
  const { p, r } = ar, u = U(), log = (S.h2hLog || {})[p.id] || [];
  const rev = r.last && !r.last.w;
  const st = r.streak >= 2 ? `Du hast die letzten ${r.streak} Duelle gewonnen` : r.streak <= -2 ? `${p.name.split(' ').slice(-1)[0]} hat die letzten ${-r.streak} Duelle gewonnen` : `${r.close}× ging es bis zum Schluss`;
  h += `<div class="ar-hero" style="--h:${hueOf(p.name)}"><span class="ar-lbl">${heatLabel(r.heat)}</span>
      <div class="ar-vs"><div>${avatar(u, 64)}<b>${esc(u.name.split(' ')[0])}</b></div><div class="ar-score"><b>${r.w}<i>:</i>${r.l}</b><small>${r.m} Duelle</small></div><div onclick="showProfile(${p.id})">${avatar(p, 64)}<b>${esc(p.name.split(' ').slice(-1)[0])}</b></div></div>
      <div class="ar-heat"><i style="width:${r.heat}%"></i></div><p>${esc(st)}${rev ? ' · <b class="ar-rev">Revanche offen</b>' : ''}</p></div>
    <div class="ar-quotes"><div><span>Du</span><p>${esc(rivalQuote(r, true))}</p></div><div><span>${esc(p.name.split(' ').slice(-1)[0])}</span><p>${esc(rivalQuote(r, false))}</p></div></div>
    <div class="sec">Ab in die Presse</div>
    ${rivalPressReady() ? `<div class="ar-press"><button class="btn" onclick="rivalPress(${p.id},'respect')">🤝 Respekt zollen<small>+ Ansehen, Rivalität kühlt etwas ab</small></button><button class="btn primary" onclick="rivalPress(${p.id},'fight')">🔥 Kampfansage<small>+ Popularität, aber er ist heiß aufs nächste Duell</small></button></div>`
      : `<p class="hint">Nächster Presse-Auftritt zu eurer Rivalität in ${4 - (weekNo(curKw()) - S.rivalPress)} Woche(n).</p>`}
    <div class="sec">Eure letzten Duelle</div>
    ${log.length ? `<div class="ar-log">${log.map(x => `<div class="${x.w ? 'w' : 'l'}"><i>${x.w ? 'S' : 'N'}</i><div class="nmc"><b>${esc(x.e || 'Match')}</b><small>${x.y}${x.a ? ' · Ø ' + f1(x.a) : ''}</small></div><span>${esc(x.s)}</span></div>`).join('')}</div>` : '<p class="hint">Noch keine Duelle gespeichert.</p>'}
    <p class="hint">Gewinnst du ein Duell, nachdem du das letzte verloren hast, gibt es einen Revanche-Bonus bei den Fans.</p>`;
  const more = rivalsList().filter(x => x.id !== p.id);
  if (more.length) h += `<div class="sec">Weitere Rivalen</div><div class="list">${more.map(x => `<div class="li" onclick="showProfile(${x.id})">${avatar(P(x.id), 34)}<div class="nmc"><b>${esc(P(x.id).name)}</b><small>${heatLabel(x.heat)} · ${x.w}:${x.l} in ${x.m} Duellen</small></div><div class="ar-mini"><i style="width:${x.heat}%"></i></div></div>`).join('')}</div>`;
  return h;
}
// vor storyAfterMatch: war das eine Revanche?
function revengeMark(oppId) { const r = oppId != null && typeof rivalOf === 'function' ? rivalOf(oppId) : null; S._rev = r && r.ann && r.last && !r.last.w ? oppId : null; }
function feelAfterMatch(M, kind, oppId) {
  const won = M.winner === 0;
  if (won && S._rev != null && S._rev === oppId) {
    const o = P(oppId), sur = o.name.split(' ').slice(-1)[0];
    popAdd(1.5);
    addNews(`Revanche geglückt! Du schlägst deinen Rivalen ${sur} (${scoreText(M)}).`, 'good');
    if (typeof tlAdd === 'function') tlAdd('rival', `Revanche gegen ${o.name}`);
  }
  S._rev = null;
  if (S.farewell && S.farewell.y === seasonYear()) { S.farewell.m = (S.farewell.m || 0) + 1; if (won) { S.farewell.w = (S.farewell.w || 0) + 1; popAdd(0.4); } }
}

/* ---------------- Rekorde & Ruhm, Abschiedssaison ---------------- */
function careerRecords() {
  const C = S.career, L = S.mlog || [], u = U();
  const byMax = key => L.reduce((a, x) => (x[key] || 0) > ((a && a[key]) || 0) ? x : a, null);
  const ba = byMax('a'), b180 = byMax('m180'), bco = byMax('hi');
  let run = 0, best = 0; for (const x of L) { run = x.w ? run + 1 : 0; best = Math.max(best, run); }
  const scalps = L.filter(x => x.w && x.or).sort((a, b) => a.or - b.or)[0];
  const rk = (S.rankHist || []).reduce((a, x) => Math.min(a, x.r), 999);
  const seas = (S.seasonSummaries || []).slice().sort((a, b) => (b.earnings || 0) - (a.earnings || 0))[0];
  const where = x => x ? `${x.e || 'Match'} · ${x.y}` : '';
  return [
    ['Höchster Average', C.hiAvg ? f1(C.hiAvg) : '–', ba && Math.abs(ba.a - C.hiAvg) < 0.15 ? where(ba) : 'in einem Match'],
    ['Höchstes Finish', C.hiCo || '–', bco && bco.hi === C.hiCo ? where(bco) : 'Checkout'],
    ['Bestes Leg', C.bestLeg ? C.bestLeg + ' Darts' : '–', 'kürzestes Leg'],
    ['180er in einem Match', b180 ? b180.m180 : '–', b180 ? where(b180) : ''],
    ['Längste Siegesserie', best || '–', best ? 'Matches in Folge' : ''],
    ['Größter Skalp', scalps ? '#' + scalps.or : '–', scalps ? `${P(scalps.opp) ? P(scalps.opp).name : ''} · ${scalps.y}` : 'besiegter Bestplatzierter'],
    ['Bester Weltrang', rk < 999 ? '#' + rk : '–', 'Weltrangliste'],
    ['Beste Saison', seas ? shortMoney(seas.earnings || 0) : '–', seas ? `${seas.year || ''} · ${seas.titles || 0} Titel` : 'Preisgeld'],
    ['180er gesamt', C.s180 || 0, 'Karriere'],
    ['Neun-Darter', C.nine || 0, 'Karriere'],
    ['Titel', S.titles.length, `${S.titles.filter(t => t.major).length} Majors`],
    ['Preisgeld', shortMoney(u.earn || 0), 'Karriere'],
  ];
}
function recordsGridHTML() {
  return `<div class="rec-grid">${careerRecords().map(([t, v, s]) => `<div><span>${esc(t)}</span><b>${typeof v === 'string' ? esc(v) : v}</b><small>${esc(String(s))}</small></div>`).join('')}</div>`;
}
function hubRecords() {
  const e = typeof careerHofEntry === 'function' ? careerHofEntry() : null, F = S.farewell;
  let h = subHead('Rekorde & Ruhm') + recordsGridHTML();
  if (e) h += `<div class="sec">Dein Weg in die Hall of Fame</div><div class="card rec-hof"><div class="rh-top"><div><b>${e.score}</b><span>Punkte</span></div><div><span class="kicker">Stand heute</span><b>${e.tier ? esc(e.tier) : 'Noch nicht aufgenommen'}</b><small>${e.tier ? 'Wenn du jetzt aufhörst' : 'ab 130 Punkten Ehrenmitglied'}</small></div></div>
      <div class="rh-bar"><i style="width:${Math.min(100, e.score / 650 * 100).toFixed(0)}%"></i><em style="left:20%"></em><em style="left:49.2%"></em></div><div class="rh-lbl"><span>Ehrenmitglied 130</span><span>Hall of Fame 320</span><span>Legende 650</span></div></div>`;
  h += `<div class="sec">Abschied</div>`;
  if (F && F.y === seasonYear()) h += `<div class="card rec-fw"><span class="kicker">Abschiedstour ${F.y}</span><b>Deine letzte Saison läuft</b><p class="hint nomt">${F.m || 0} Matches, ${F.w || 0} Siege. Die Hallen feiern dich bei jedem Auftritt. Nach der Saison wirst du verabschiedet.</p><button class="btn sm" onclick="cancelFarewell()">Doch weitermachen</button></div>`;
  else if (F && F.due) h += `<button class="btn primary block" onclick="farewellEnd()">Abschied feiern</button>`;
  else h += `<p class="hint nomt">Kündige eine Abschiedssaison an: Ein letztes Jahr auf Tour, die Fans feiern dich in jeder Halle, danach folgen die Abschiedsgala und die Aufnahme in die Hall of Fame. Danach kannst du als TV-Experte oder Trainer weitermachen.</p>
      <div class="row"><button class="btn" onclick="askRetire()">Sofort aufhören</button><button class="btn primary" onclick="askFarewell()">Abschiedssaison</button></div>`;
  h += `<button class="btn block ghost" style="margin-top:10px" onclick="renderHallOfFame()">${ic('trophy', 16)} Hall of Fame ansehen</button>`;
  return h;
}
function askFarewell() {
  modal(`<div class="life-ask"><span class="li-ic">👋</span><h2>Abschiedssaison ${seasonYear()}</h2>
    <p class="hint nomt">Du spielst diese Saison noch zu Ende – mit viel Applaus in jeder Halle und etwas mehr Popularität bei Siegen. Nach dem letzten Turnier wirst du verabschiedet und in die Hall of Fame aufgenommen. Bis dahin kannst du es dir noch anders überlegen.</p>
    <div class="row" style="margin-top:14px"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" onclick="closeModal();startFarewell()">Ankündigen</button></div></div>`);
}
function startFarewell() {
  S.farewell = { y: seasonYear(), m: 0, w: 0 };
  addNews(`${U().name} kündigt an: ${seasonYear()} wird die letzte Saison. Die Abschiedstour beginnt!`, 'big');
  if (typeof feedPost === 'function') feedPost({ k: 'me', text: 'Eine letzte Saison. Danke, dass ihr mich so lange begleitet habt. Lasst uns jede Halle zum Beben bringen! 👋🎯', boost: 3 });
  if (typeof tlAdd === 'function') tlAdd('fw', 'Abschiedssaison angekündigt');
  popAdd(2); save(); renderHub();
}
function cancelFarewell() { delete S.farewell; addNews('Doch kein Abschied: Du spielst weiter!', 'good'); save(); renderHub(); }
function farewellSeasonEnd() { if (S.farewell && S.farewell.y === seasonYear()) S.farewell.due = true; }
function farewellEnd() {
  if (!S.farewell || S.ended) return;
  const F = S.farewell;
  if (S.activeTour || S.activeMatch) return toast('Beende zuerst das laufende Turnier');
  modal(`<div class="life-ask"><span class="li-ic">🎉</span><h2>Die Abschiedsgala</h2>
    <p class="hint nomt">Deine Abschiedstour ist vorbei: ${F.m || 0} Matches, ${F.w || 0} Siege. Die Darts-Welt verabschiedet sich mit stehenden Ovationen.</p>
    <div class="row" style="margin-top:14px"><button class="btn" onclick="closeModal();cancelFarewell()">Doch weiterspielen</button><button class="btn primary" onclick="closeModal();doRetire()">Karriere beenden</button></div></div>`);
}

/* ---------------- Einstiegs-Tour ---------------- */
const TOUR_STEPS = [
  [0, 'Übersicht', 'Hier startest du das nächste Turnier, siehst Nachrichten, Postfach und was als Nächstes ansteht.'],
  [1, 'Kalender', 'Alle Turniere der Saison: Pro Tour, Major-Turniere und die WM. Tipp auf ein Turnier für Preisgeld und Teilnehmer.'],
  [2, 'Tabellen', 'Weltrangliste, Order of Merit und die Elite League – hier siehst du, wo du stehst.'],
  [3, 'Profi', 'Dein Team und Leben als Profi: Coach, Trainingslager, Ausrüstung, Sponsoren, eigene Marke, Rivalen und Rekorde.'],
  [4, 'Statistik', 'Average, Checkout-Quote, 180er, Rekorde und alle Turnierergebnisse deiner Karriere.'],
  [5, 'Mehr', 'Erfolge, Finanzen, die Darts-Welt und deine Einstellungen.'],
];
let TOUR_I = 0;
function tourMaybe() {
  if (typeof APP === 'undefined' || !APP || !APP.settings || APP.settings.tourDone || !S || S.ended) return;
  if (!document.querySelector('nav.nav') || !$('#modal').classList.contains('hidden')) return;
  APP.settings.tourDone = 1; saveApp();
  setTimeout(() => startTour(), 500);
}
function startTour() { TOUR_I = 0; if (TAB !== 'home') { TAB = 'home'; renderHub(); } tourShow(); }
function tourShow() {
  let el = document.getElementById('tour');
  const btns = document.querySelectorAll('nav.nav .in > button');
  const st = TOUR_STEPS[TOUR_I], b = btns[st[0]];
  if (!st || !b) return tourEnd();
  if (!el) { el = document.createElement('div'); el.id = 'tour'; document.body.appendChild(el); }
  const r = b.getBoundingClientRect(), last = TOUR_I === TOUR_STEPS.length - 1;
  el.innerHTML = `<div class="tour-spot" style="left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px"></div>
    <div class="tour-card" style="bottom:${window.innerHeight - r.top + 18}px"><span class="kicker">Kurze Tour · ${TOUR_I + 1}/${TOUR_STEPS.length}</span><b>${esc(st[1])}</b><p>${esc(st[2])}</p>
      <div class="tour-dots">${TOUR_STEPS.map((_, k) => `<i class="${k === TOUR_I ? 'on' : ''}"></i>`).join('')}</div>
      <div class="row"><button class="btn" onclick="tourEnd()">Überspringen</button><button class="btn primary" onclick="${last ? 'tourEnd()' : 'TOUR_I++;tourShow()'}">${last ? 'Los geht’s' : 'Weiter'}</button></div></div>`;
  const arrowX = Math.min(window.innerWidth - 30, Math.max(30, r.left + r.width / 2));
  el.style.setProperty('--ax', arrowX + 'px');
  el.className = 'on';
}
function tourEnd() { const el = document.getElementById('tour'); if (el) el.remove(); if (APP && APP.settings) { APP.settings.tourDone = 1; saveApp(); } }

/* ---------------- Profi-Unterseiten ---------------- */
const PRO_PAGES = {
  p_coach: () => proSubCoach(), p_camp: () => proSubCamp(), p_equip: () => proSubEquip(), p_spons: () => proSubSpons(), p_vision: () => proSubVision(),
  rival: () => hubRival(), rec: () => hubRecords(),
};

/* ---------------- Statistik: Kacheln mit großen Zahlen ---------------- */
function resBucket(r) {
  r = String(r || '');
  if (r === 'Sieger') return 0; if (r === 'Finalist' || /^Finale/.test(r)) return 1; if (/Halbfinale/.test(r)) return 2; if (/Viertelfinale/.test(r)) return 3; return 4;
}
function resultTilesHTML(list) {
  const n = [0, 0, 0, 0, 0]; list.forEach(x => n[resBucket(x.res)]++);
  const prize = list.reduce((a, x) => a + (x.prize || 0), 0);
  const T = [['Titel', n[0], 'gold'], ['Finals', n[1], ''], ['Halbfinals', n[2], ''], ['Viertelfinals', n[3], ''], ['Früher raus', n[4], 'mut']];
  return `<div class="sec">Turnier-Bilanz</div><div class="st-res">${T.map(([t, v, c]) => `<div class="${c}"><b>${v}</b><span>${t}</span></div>`).join('')}</div>
    <div class="st-wide"><div><span>Turniere</span><b>${list.length}</b></div><div><span>Preisgeld</span><b>${shortMoney(prize)}</b></div><div><span>Ø pro Turnier</span><b>${shortMoney(list.length ? prize / list.length : 0)}</b></div></div>`;
}
function statsTilesHTML(sub, C) {
  const L = (S.mlog || []).filter(x => sub === 'career' || x.s === S.season);
  const band = [['Top 8', 1, 8], ['Top 16', 9, 16], ['Top 32', 17, 32], ['Top 64', 33, 64], ['Rest', 65, 9999]];
  const rows = band.map(([t, a, b]) => { const m = L.filter(x => x.or && x.or >= a && x.or <= b); const w = m.filter(x => x.w).length; return [t, w, m.length]; }).filter(r => r[2]);
  const legPct = C.legs ? C.legsWon / C.legs * 100 : 0;
  let h = `<div class="sec">Gegen wen du gewinnst</div>`;
  h += rows.length ? `<div class="st-opp">${rows.map(([t, w, m]) => `<div><span>${t}</span><i><em style="width:${(w / m * 100).toFixed(0)}%"></em></i><b>${w}–${m - w}</b></div>`).join('')}</div>`
    : '<p class="hint">Sobald du gegen Profis aus der Weltrangliste spielst, siehst du hier deine Bilanz nach Gegnerstärke.</p>';
  h += `<div class="st-wide"><div><span>Legs gewonnen</span><b>${f1(legPct)} %</b></div><div><span>Legs</span><b>${C.legsWon}/${C.legs}</b></div><div><span>Bilanz</span><b>${C.wins}–${C.matches - C.wins}</b></div></div>`;
  return h;
}
