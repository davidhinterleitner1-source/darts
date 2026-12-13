/* =========================================================
   DARTS APP – Erste Schritte für neue Spieler
   - Karte „Erste Schritte“ auf der Spielen-Seite (Match, Training, Karriere)
   - Karte „Deine ersten Wochen“ in einer neuen Karriere (Turnier, Postfach, Profi, Rangliste)
   - einmaliger Hinweis zur Score-Eingabe im ersten X01-Match
   Jede Aufgabe hakt sich selbst ab, sobald sie erledigt ist; ein Knopf führt direkt hin.
   Nur für Neuanfänge: APP.settings.onb wird beim ersten Profil gesetzt, S.onb beim Karrierestart –
   bestehende Spielstände bekommen die Karten nicht.
   ========================================================= */

function onbCardHTML(kicker, title, steps, hide) {
  const done = steps.filter(s => s.ok).length, next = steps.findIndex(s => !s.ok);
  return `<div class="onb"><div class="onb-h"><div><span class="kicker">${kicker} · ${done}/${steps.length}</span><b>${title}</b></div>
      <button class="onb-x" onclick="${hide}" aria-label="Erste Schritte ausblenden">${ic('close', 16)}</button></div>
    <div class="onb-bar"><i style="width:${Math.round(done / steps.length * 100)}%"></i></div>
    ${steps.map((s, i) => `<div class="onb-s ${s.ok ? 'done' : ''} ${i === next ? 'next' : ''}">
      <span class="onb-c">${s.ok ? ic('check', 14) : i + 1}</span>
      <div class="onb-t"><b>${s.t}</b>${i === next ? `<small>${s.d}</small>` : ''}</div>
      ${s.ok ? '' : `<button class="btn sm ${i === next ? 'primary' : ''}" onclick="${s.go}">${s.b}</button>`}</div>`).join('')}
  </div>`;
}

/* ---------------- Spielen-Seite ---------------- */
function onbAppSteps() {
  const pid = APP.main, x = (APP.stats[pid] || {}).x01;
  const played = (APP.history || []).length > 0 || !!(x && x.matches);
  const trained = Object.keys(APP.records[pid] || {}).length > 0;
  const career = [1, 2, 3].some(n => typeof hasSlot === 'function' && hasSlot(n));
  return [
    { t: 'Erstes Match spielen', d: '501 gegen einen Bot: Nach jeder Aufnahme tippst du deine Punkte ein – die App zählt und ruft aus.', ok: played, go: 'quickBot()', b: 'Spielen' },
    { t: 'Ein Training ausprobieren', d: 'Jede Übung hat Rekorde und einen Verlauf. Dein Training stärkt auch die Form in der Karriere.', ok: trained, go: "go('train')", b: 'Ansehen' },
    { t: 'Karriere starten', d: 'Von der Q-School bis zur WM – jedes Match wirfst du selbst am Board.', ok: career, go: 'renderCareerMenu()', b: 'Starten' },
  ];
}
function onbAppHTML() {
  const st = APP.settings;
  if (!st.onb || st.onbOff || !APP.main) return '';
  const steps = onbAppSteps();
  if (steps.every(s => s.ok)) { st.onbOff = 1; saveApp(); toast('Erste Schritte geschafft – viel Spaß am Board!'); return ''; }
  return onbCardHTML('Erste Schritte', 'So legst du los', steps, 'onbAppHide()');
}
function onbAppHide() { APP.settings.onbOff = 1; saveApp(); renderPlay(); }

/* ---------------- Neue Karriere ---------------- */
function onbCareerSteps() {
  const u = U(), ev = typeof currentEvent === 'function' ? currentEvent() : null;
  const el = ev && typeof eligibility === 'function' ? eligibility(ev) : 'no';
  const played = (u.sw || 0) + (u.sl || 0) > 0 || ((S.career || {}).matches || 0) > 0;
  const first = el === 'no'
    ? { d: `Bei ${esc(ev ? ev.name : 'diesem Turnier')} bist du noch nicht dabei. „Zum nächsten Turnier“ spielt die Wochen bis zu deinem ersten Einsatz durch.`, go: 'simUntilMine()', b: 'Hinspringen' }
    : { d: `${esc(ev.name)} wartet auf dich – du spielst jedes Match selbst am Board.`, go: 'enterEvent()', b: el === 'qual' ? 'Qualifikation' : 'Antreten' };
  return [
    Object.assign({ t: 'Erstes Turnier spielen', ok: played }, first),
    { t: 'Postfach lesen', d: 'Sponsoren und Veranstalter melden sich hier. Angebote laufen ab, wenn du nicht antwortest.', ok: !!S.onb.mail || (S.inbox || []).some(m => m.read), go: "TAB='mail';renderHub();window.scrollTo(0,0)", b: 'Öffnen' },
    { t: 'Profi-Bereich ansehen', d: 'Form, Coach, Trainingslager und Ausrüstung – hier wirst du besser.', ok: !!S.onb.pro, go: "TAB='pro';renderHub();window.scrollTo(0,0)", b: 'Ansehen' },
    { t: 'Weltrangliste ansehen', d: 'Preisgeld bringt dich in der Rangliste nach oben – hier siehst du, wo du stehst.', ok: !!S.onb.rank, go: "TAB='rank';renderHub();window.scrollTo(0,0)", b: 'Ansehen' },
  ];
}
function onbCareerHTML() {
  if (!S || !S.onb || S.onb.off || S.ended || S.post) return '';
  const steps = onbCareerSteps();
  if (steps.every(s => s.ok)) { S.onb.off = 1; save(); toast('Erste Wochen geschafft – viel Erfolg auf der Tour!'); return ''; }
  return onbCardHTML('Deine ersten Wochen', 'So startest du als Profi', steps, 'onbCareerHide()');
}
function onbCareerHide() { S.onb.off = 1; save(); renderHub(); }
// beim Anzeigen eines Reiters merken, dass er besucht wurde
function onbCareerSeen(tab) {
  if (!S || !S.onb || S.onb.off) return;
  const k = tab === 'pro' ? 'pro' : tab === 'rank' ? 'rank' : tab === 'mail' ? 'mail' : null;
  if (k && !S.onb[k]) { S.onb[k] = 1; save(); }
}

/* ---------------- Hinweis zur Eingabe im ersten Match ---------------- */
function matchHintMaybe() {
  const old = document.getElementById('mhint'); if (old) old.remove();
  if (!APP.settings.onb || APP.settings.hintX01 || !AM || AM.M.done) return;
  // nach der ersten eingegebenen Aufnahme ist es klar – dann nie wieder zeigen
  if (AM.undo && AM.undo.length) { APP.settings.hintX01 = 1; saveApp(); return; }
  if (typeof isHumanTurn === 'function' && !isHumanTurn()) return;
  const pad = document.querySelector('#app .match .input .keys, #app .match .input .dgrid'); if (!pad) return;
  const darts = !!setting('dartInput'), r = document.querySelector('#app .match .input').getBoundingClientRect();
  const el = document.createElement('div'); el.id = 'mhint';
  el.style.bottom = Math.max(12, innerHeight - r.top + 10) + 'px';
  el.innerHTML = `<b>${darts ? 'Jeden Dart einzeln eintippen' : 'So gibst du deinen Score ein'}</b>
    <p>${darts
      ? 'Erst <b>Single, Double oder Triple</b> wählen, dann die Zahl – nach drei Darts zählt die Aufnahme. Der Pfeil nimmt den letzten Dart zurück.'
      : 'Nach drei Darts die Summe eintippen, z. B. <b>6 0</b>, und <b>OK</b>. Oben stehen häufige Scores zum direkten Antippen. Vertippt? <b>Löschen</b>. Der Pfeil unten links nimmt die letzte Aufnahme zurück.'}</p>
    <div class="row"><button class="btn sm primary" onclick="matchHintDone()">Verstanden</button></div>`;
  document.body.appendChild(el);
}
function matchHintDone() { APP.settings.hintX01 = 1; saveApp(); const el = document.getElementById('mhint'); if (el) el.remove(); }
