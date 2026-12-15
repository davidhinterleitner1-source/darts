/* =========================================================
   DARTS APP – Momente wie im Fernsehen
   - 180, Neun-Darter, Shanghai: bildschirmfüllende Szene mit Licht, Funken, Wackler
   - Game Shot (eigener Sieg): goldene Szene
   - Leg, Set, Hinweise: Einblendung wie eine TV-Grafik (schräge Tafel mit Lichtkante)
   - Scoreboard: Rest zählt herunter, geworfener Score steigt aus der Zahl auf
   - Navigation: das Licht gleitet zum neuen Reiter
   Alles liegt über der Oberfläche (pointer-events: none) – Eingaben laufen ungestört weiter.
   ========================================================= */

const MOM_CALM = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const MOM_CAP = { 180: 'One hundred and eighty', 170: 'The big fish', 9: 'Perfekte Aufnahme' };

// Funken: gleichmäßig im Kreis, jeder mit eigener Weite und Verzögerung
function momSparks(n, gold) {
  let s = '';
  for (let k = 0; k < n; k++) {
    const a = Math.round(k * 360 / n + (k % 2 ? 9 : -6)), d = 110 + ((k * 37) % 70), t = (k % 4) * 0.03;
    s += `<i style="--a:${a}deg;--d:${d}px;--t:${t}s"></i>`;
  }
  return `<div class="mx-sparks ${gold ? 'gold' : ''}">${s}</div>`;
}

// baut aus dem bisherigen banner()-Aufruf die passende Szene
function momentHTML(html, cls) {
  const max = /\bmax\b/.test(cls), win = /\bwin\b/.test(cls);
  if (max) {
    const plain = String(html).replace(/<small>[\s\S]*<\/small>/, '').replace(/<[^>]+>/g, '').trim();
    const small = (String(html).match(/<small>([\s\S]*?)<\/small>/) || [])[1] || '';
    const digits = /^\d{2,3}$/.test(plain);
    const gold = /neun|nine/i.test(plain) || /\bco\b/.test(cls);
    const core = digits
      ? `<div class="mx-num">${plain.split('').map((d, i) => `<span style="--i:${i}">${d}</span>`).join('')}</div>
         <div class="mx-cap">${small || MOM_CAP[plain] || ''}</div>`
      : `<div class="mx-word ${plain.length > 8 ? 'long' : ''}">${plain}</div>${small ? `<div class="mx-cap">${small}</div>` : ''}`;
    return { kind: 'bn-max' + (gold ? ' gold' : ''), shake: true, ms: /neun|nine/i.test(plain) ? 2600 : 1500,
      html: `<div class="mx"><i class="mx-flash"></i><i class="mx-rays"></i><i class="mx-ring"></i><i class="mx-ring r2"></i>
        <div class="mx-core">${core}</div>${momSparks(16, gold)}</div>` };
  }
  if (win) {
    const head = String(html).replace(/<small>[\s\S]*<\/small>/, '');
    const small = (String(html).match(/<small>([\s\S]*?)<\/small>/) || [])[1] || '';
    return { kind: 'bn-win', shake: false, ms: 1800,
      html: `<div class="mx win"><i class="mx-flash"></i><i class="mx-rays"></i><i class="mx-ring"></i>
        <div class="mx-core"><div class="mx-kick">Game shot</div><div class="mx-word ${head.replace(/<[^>]+>/g, '').trim().length > 8 ? 'long' : ''}">${head}</div>${small ? `<div class="mx-cap">${small}</div>` : ''}</div>${momSparks(14, true)}</div>` };
  }
  return { kind: 'bn-plate', shake: false, ms: 0,
    html: `<div class="pl8 ${cls}"><i class="pl8-edge"></i><div class="pl8-t">${html}</div><i class="pl8-sweep"></i></div>` };
}

function momentShake() {
  if (MOM_CALM()) return;
  // nur Scoreboard und Spielstand-Leiste – nie Container mit fest positionierten Teilen (Tastatur, Navigation)
  const els = document.querySelectorAll('#app .match .sb, #app .match .sbar');
  els.forEach(m => { m.classList.remove('mom-shake'); void m.offsetWidth; m.classList.add('mom-shake'); });
  clearTimeout(momentShake.t); momentShake.t = setTimeout(() => els.forEach(m => m.classList.remove('mom-shake')), 520);
}

/* ---------------- Scoreboard: Rest zählt herunter ---------------- */
const REM_FX = { m: null, v: [], a: [], c: [] };
function remTween() {
  const M = typeof AM !== 'undefined' && AM && AM.M; if (!M) return;
  if (REM_FX.m !== M) { REM_FX.m = M; REM_FX.v = []; REM_FX.a = []; REM_FX.c = []; }
  const calm = MOM_CALM(), now = performance.now();
  document.querySelectorAll('#app .match .pl[data-i]').forEach(el => {
    const i = +el.dataset.i, r = el.querySelector('.rem'); if (!r) return;
    // neuer Checkout-Weg: Felder springen nacheinander ein (nur bei Änderung, nicht bei jedem Neuzeichnen)
    const co = el.querySelector('.co'), ct = co && co.querySelector('.cop') ? co.textContent : '';
    if (ct && REM_FX.c[i] !== ct && !calm) co.classList.add('co-new');
    REM_FX.c[i] = ct;
    const to = parseInt(r.textContent, 10); if (!Number.isFinite(to)) return;
    const from = REM_FX.v[i]; REM_FX.v[i] = to;
    if (from != null && from > to && !calm) {
      const diff = from - to;
      REM_FX.a[i] = { from, to, t0: now, dur: Math.min(720, 300 + diff * 2.4) };
      remFly(r, diff);
    }
    const a = REM_FX.a[i];
    if (!a || a.to !== to || now >= a.t0 + a.dur) return;
    // läuft schon (z. B. neu gezeichnet, während der Bot dran ist) – an der neuen Zahl weiterzählen
    const at = t => { const k = Math.max(0, Math.min(1, (t - a.t0) / a.dur)); return [k, Math.round(a.from - (a.from - a.to) * (1 - Math.pow(1 - k, 3)))]; };
    const step = t => {
      if (!r.isConnected || REM_FX.a[i] !== a) return;
      const [k, v] = at(t); r.textContent = v;
      if (k < 1) requestAnimationFrame(step);
    };
    r.textContent = at(now)[1];
    requestAnimationFrame(step);
    // Absicherung: steht am Ende immer auf dem richtigen Rest, auch wenn keine Bildtakte kommen
    setTimeout(() => { if (r.isConnected && REM_FX.a[i] === a) r.textContent = a.to; }, a.t0 + a.dur - now + 80);
  });
}
// geworfener Score steigt aus der Restzahl auf (liegt über allem, übersteht neues Zeichnen)
function remFly(r, diff) {
  const b = r.getBoundingClientRect(); if (!b.width) return;
  const f = document.createElement('i');
  f.className = 'rem-fly' + (diff >= 100 ? ' hi' : '') + (diff === 180 ? ' max' : '');
  f.textContent = '−' + diff;
  f.style.left = Math.round(b.left + b.width / 2) + 'px';
  f.style.top = Math.round(b.top + b.height * 0.42) + 'px';
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 1150);
}

/* ---------------- Navigation: Licht gleitet zum neuen Reiter ---------------- */
const NAV_GLIDE = {};
function navGlide() {
  const inn = document.querySelector('#app .nav .in'); if (!inn) return;
  const on = inn.querySelector('button.on'); if (!on) return;
  const key = inn.children.length + '|' + (inn.firstElementChild ? inn.firstElementChild.textContent : '');
  const g = document.createElement('i'); g.className = 'nav-glide'; g.setAttribute('aria-hidden', 'true');
  inn.prepend(g); inn.classList.add('glide');
  const x = on.offsetLeft, w = on.offsetWidth, prev = NAV_GLIDE[key];
  if (prev && (prev.x !== x || prev.w !== w) && !MOM_CALM()) {
    g.style.transition = 'none'; g.style.width = prev.w + 'px'; g.style.transform = `translateX(${prev.x}px)`;
    void g.offsetWidth; g.style.transition = '';   // Startpunkt steht – jetzt gleitet es zum Ziel
  }
  g.style.width = w + 'px'; g.style.transform = `translateX(${x}px)`;
  NAV_GLIDE[key] = { x, w };
}

/* ---------------- Große Zahlen zählen beim ersten Anzeigen hoch (Weltrang zählt herunter) ---------------- */
const COUNT_SEEN = new Set();
function countUp(root) {
  if (MOM_CALM() || !root) return;
  // Preisgeld & Co.: <b data-count="15000" data-fmt="money" data-delay="900"> zählt einmal von 0 hoch
  root.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count, final = el.textContent, wait = +el.dataset.delay || 0, dur = 1300;
    if (!(to > 0)) return;
    const fmt = el.dataset.fmt === 'money' ? v => money(Math.round(v)) : v => String(Math.round(v));
    const t0 = performance.now() + wait;
    el.textContent = fmt(0);
    const step = t => {
      if (!el.isConnected) return;
      const k = Math.max(0, Math.min(1, (t - t0) / dur)), e = 1 - Math.pow(1 - k, 4);
      el.textContent = k < 1 ? fmt(to * e) : final;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { if (el.isConnected) el.textContent = final; }, wait + dur + 150);
  });
  root.querySelectorAll('.st-avg, .pb-rank b:not(.nr), .cc-rank b:not(.nr)').forEach(el => {
    const txt = el.textContent.trim(), m = txt.match(/^(\d+)(?:\.(\d))?$/); if (!m) return;
    const key = el.className + '|' + el.parentElement.className + '|' + txt;
    if (COUNT_SEEN.has(key)) return;   // pro Wert nur einmal – ändert sich der Rang, zählt es wieder
    COUNT_SEEN.add(key);
    const to = +txt, dec = m[2] != null, rank = !el.classList.contains('st-avg');
    const from = rank ? Math.min(Math.pow(10, m[1].length) - 1, Math.round(to * 1.6 + 20)) : 0;
    if (from === to) return;
    const t0 = performance.now(), dur = 950, fmt = v => dec ? v.toFixed(1) : String(Math.round(v));
    el.textContent = fmt(from);
    const step = t => {
      if (!el.isConnected) return;
      const k = Math.max(0, Math.min(1, (t - t0) / dur)), e = 1 - Math.pow(1 - k, 4);
      el.textContent = k < 1 ? fmt(from + (to - from) * e) : txt;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { if (el.isConnected) el.textContent = txt; }, dur + 150);
  });
}

/* ---------------- Pokal-Zeremonie: eigener, neutraler Pokal ---------------- */
let CH_N = 0;   // eindeutige Verlaufs-Kennungen, falls zwei Pokale auf einer Seite stehen
function champCupSVG(w = 150) {
  const k = 'ch' + (++CH_N), bowl = 'M18 16 C18 60 36 82 60 84 C84 82 102 60 102 16 Z';
  return `<svg class="ch-cup" width="${w}" height="${Math.round(w * 1.25)}" viewBox="0 0 120 150" aria-hidden="true"><defs>
    <linearGradient id="${k}g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6e4508"/><stop offset=".2" stop-color="#d49b2e"/><stop offset=".4" stop-color="#fff1b8"/><stop offset=".56" stop-color="#f2c24c"/><stop offset=".84" stop-color="#a06a0e"/><stop offset="1" stop-color="#5a3905"/></linearGradient>
    <linearGradient id="${k}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7d6"/><stop offset="1" stop-color="#c58f27"/></linearGradient>
    <linearGradient id="${k}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2e37"/><stop offset="1" stop-color="#101116"/></linearGradient>
    <clipPath id="${k}c"><path d="${bowl}"/></clipPath></defs>
    <path d="M22 24 C2 22 2 56 32 62 M98 24 C118 22 118 56 88 62" fill="none" stroke="url(#${k}g)" stroke-width="6" stroke-linecap="round"/>
    <path d="${bowl}" fill="url(#${k}g)"/>
    <g fill="none" stroke="#6b4508" opacity=".5"><circle cx="60" cy="42" r="13" stroke-width="2"/><circle cx="60" cy="42" r="7.5" stroke-width="1.5"/></g><circle cx="60" cy="42" r="2.4" fill="#6b4508" opacity=".6"/>
    <g clip-path="url(#${k}c)"><rect class="ch-shine" x="-40" y="0" width="20" height="90" fill="rgba(255,255,255,.55)"/></g>
    <ellipse cx="60" cy="16" rx="42" ry="6.5" fill="url(#${k}r)"/><ellipse cx="60" cy="16" rx="36" ry="3.8" fill="#8a5a0c" opacity=".55"/>
    <path d="M53 83 L67 83 L64 98 L56 98 Z" fill="url(#${k}g)"/><ellipse cx="60" cy="99" rx="11" ry="4" fill="url(#${k}g)"/>
    <path d="M45 112 L75 112 L70 102 L50 102 Z" fill="url(#${k}g)"/>
    <path d="M37 112 H83 L88 140 Q88.4 143 85.5 143 H34.5 Q31.6 143 32 140 Z" fill="url(#${k}b)" stroke="#c58f27" stroke-width="1.2"/>
    <path d="M37.6 115 H82.4" stroke="rgba(255,226,160,.35)" stroke-width="1"/><rect x="46" y="122" width="28" height="11" rx="1.5" fill="url(#${k}r)"/></svg>`;
}
function champStageHTML() {
  const dust = Array.from({ length: 16 }, () => `<i style="--x:${(8 + Math.random() * 84).toFixed(1)}%;--d:${(3 + Math.random() * 3).toFixed(2)}s;--t:${(0.8 + Math.random() * 4).toFixed(2)}s;--dx:${Math.round(Math.random() * 40 - 20)}px"></i>`).join('');
  return `<div class="ch-stage" aria-hidden="true"><i class="ch-beam"></i><i class="ch-rays"></i><i class="ch-glow"></i><i class="ch-flash"></i><div class="ch-dust">${dust}</div>${champCupSVG(150)}</div>`;
}

/* ---------------- Diagramme zeichnen sich, wenn sie zum ersten Mal erscheinen ---------------- */
const DRAWN = new Set();   // je Linie nur einmal – gleiches Neuzeichnen (Filter, Speichern) bleibt ruhig
function drawCharts(root) {
  if (MOM_CALM() || !root) return;
  root.querySelectorAll('svg.chart, .chartcard svg, svg.rv-path').forEach(svg => {
    const lines = [...svg.querySelectorAll('polyline')], sig = lines.map(p => p.getAttribute('points')).join('|');
    if (!lines.length || DRAWN.has(sig)) return;
    DRAWN.add(sig);
    lines.forEach(p => {
      let L = 0; try { L = p.getTotalLength(); } catch (e) { /* noch nicht sichtbar */ }
      if (!(L > 0) || !p.animate) return;
      p.animate([{ strokeDasharray: `${L} ${L}`, strokeDashoffset: L }, { strokeDasharray: `${L} ${L}`, strokeDashoffset: 0 }],
        { duration: 1000, delay: 120, easing: 'cubic-bezier(.35,.6,.2,1)', fill: 'backwards' });
    });
    svg.querySelectorAll('polygon').forEach(p => p.animate && p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: 300, easing: 'ease-out', fill: 'backwards' }));
    svg.querySelectorAll('circle').forEach((c, k) => c.animate && c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 420 + Math.min(k, 40) * 16, easing: 'ease-out', fill: 'backwards' }));
  });
  // Balken (Fortschritt): wachsen nacheinander aus der Grundlinie
  root.querySelectorAll('svg.progchart').forEach(svg => {
    const bars = [...svg.querySelectorAll('rect')], sig = 'bars:' + bars.map(b => b.getAttribute('y') + '/' + b.getAttribute('height')).join(',');
    if (!bars.length || DRAWN.has(sig)) return;
    DRAWN.add(sig);
    bars.forEach((b, k) => b.animate && b.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 640, delay: 80 + Math.min(k, 20) * 45, easing: 'cubic-bezier(.3,1.25,.5,1)', fill: 'backwards' }));
    svg.querySelectorAll('text.cv').forEach((t, k) => t.animate && t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 460 + Math.min(k, 20) * 45, fill: 'backwards' }));
  });
}

/* =========================================================
   Showreel: ca. 30 Sekunden Werbefilm aus den echten Szenen der App –
   zum Filmen mit der Bildschirmaufnahme. Erfundene Spieler, nichts wird gespeichert.
   Start: Über die App → „Showreel abspielen“ oder Adresse mit ?showreel. Tippen beendet.
   ========================================================= */
const SRL = { on: false, run: 0 };
const SRL_A = { name: 'Lena Kraus', nick: 'Die Lawine', country: 'AUT', color: '#2f8a5b' };
const SRL_B = { name: 'Oskar Ekholm', nick: 'Nordlicht', country: 'SWE', color: '#4b8fd6', bot: true, avg: 98.4 };
function srlVeil(txt) {
  let v = document.getElementById('srl-veil');
  if (!v) { v = document.createElement('div'); v.id = 'srl-veil'; document.body.appendChild(v); }
  v.innerHTML = txt || '';
  v.onclick = () => (SRL.run ? showreelStop() : showreelPlay());
}
function showreelStart() {
  if (typeof gameOnScreen === 'function' && gameOnScreen()) return toast('Erst das laufende Spiel beenden');
  SRL.on = true; SRL.run = 0; SRL.hint = APP.settings.hintX01; APP.settings.hintX01 = 1; SRL.tour = APP.settings.tourDone; APP.settings.tourDone = 1;   // Eingabe-Hinweis nicht ins Video
  if (typeof closeModal === 'function') closeModal();
  show(`<div class="page srl-ready"><div class="srl-r">${boardSVG(90)}<h1>Showreel</h1>
    <p>Starte jetzt die <b>Bildschirmaufnahme</b> (Kontrollzentrum) und tippe dann irgendwo hin.</p>
    <p class="mut small">Ca. 40 Sekunden · Ton an für den Caller · nochmal tippen beendet</p></div></div>`);
  srlVeil();
  // Karriere nur im Speicher (Platz 0 wird nie gespeichert) – dauert einen Moment, darum schon jetzt
  SRL.career = false;
  setTimeout(() => {
    try {
      newCareer({ name: SRL_A.name, nick: SRL_A.nick, country: SRL_A.country, estAvg: 92, startCard: true, diff: 'normal' }, 0);
      S.onb = { off: 1 }; S.money = 1284500;
      SRL.career = true;
    } catch (e) { console.warn('Showreel ohne Karriere', e); }
  }, 60);
}
// Weltrang für die Aufnahme festlegen (nur im Speicher)
function srlRank(r, prev) {
  const U0 = U(); U0.oomC = null;
  const L = ranking().filter(p => p.id !== 0), x = L[Math.max(0, r - 2)], y = L[r - 1];
  U0.oomC = r === 1 ? oom(L[0]) + 50000 : Math.round((oom(x) + oom(y)) / 2);
  S.rankPrev = { ...(S.rankPrev || {}), 0: prev };
}
function showreelStop() {
  SRL.run = 0; SRL.on = false;
  if (SRL.hint === undefined) delete APP.settings.hintX01; else APP.settings.hintX01 = SRL.hint;
  if (SRL.tour === undefined) delete APP.settings.tourDone; else APP.settings.tourDone = SRL.tour;
  location.href = location.pathname;   // sauber neu laden – das echte Spiel ist unberührt
}
// weicher Szenenwechsel: kurz abblenden, umbauen, aufblenden
async function srlCut(fn, id) {
  let f = document.getElementById('srl-fade');
  if (!f) { f = document.createElement('div'); f.id = 'srl-fade'; document.body.appendChild(f); }
  f.classList.add('on'); await srlWait(260, id);
  fn(); window.scrollTo(0, 0);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  f.classList.remove('on');
}
const srlWait = (ms, id) => new Promise((ok, no) => setTimeout(() => (SRL.run === id ? ok() : no('stop')), ms));
async function showreelPlay() {
  const id = SRL.run = Date.now();
  srlVeil();
  try {
    // 1) Eröffnung: Dart ins Bull
    await srlCut(() => show(`<div class="page onboard acct-gate srl-intro"><div class="ag-hero">
      <div class="ag-stage"><div class="ag-board">${boardSVG(150)}<i class="ag-burst"></i>${typeof AG_DART !== 'undefined' ? AG_DART : ''}</div></div>
      <h1 class="ag-title">Darts <em>Career</em></h1>
      <p class="ag-tag">Deine Profikarriere – jedes Match am echten Board.</p></div></div>`), id);
    sfx('dart'); await srlWait(2900, id);

    // 2) Karriere: Startseite, Kalender, Profi, Weltrangliste
    if (SRL.career && S && SLOT === 0) {
      NAV = 'career';
      srlRank(103, 131);
      await srlCut(() => { TAB = 'home'; renderHub(); }, id);
      banner('Deine Karriere<small>Von der Q-School bis zur WM</small>', '', 1700); await srlWait(3000, id);
      await srlCut(() => { TAB = 'cal'; renderHub(); }, id);
      await srlWait(700, id); window.scrollTo({ top: 420, behavior: 'smooth' }); await srlWait(1900, id);
      srlRank(1, 2);
      await srlCut(() => { TAB = 'rank'; renderHub(); }, id);
      banner('Weltrang 1<small>Werde die Nummer eins</small>', 'hot', 1700); await srlWait(2900, id);
    }

    // 2) Einlauf
    const card = (p, cls) => `<div class="wo-player ${cls}">${avatar({ ...p, bot: false }, 92, 'ring' + (p.bot ? ' red' : ''))}
      <div><div class="big">${esc(p.name)}</div><div class="nick">„${esc(p.nick)}“</div><div class="small mut"><span class="fl">${flagOf(p.country)}</span></div></div></div>`;
    await srlCut(() => show(`<div class="walkon major srl-wo"><div class="intro">WM · Finale</div><div class="intro sub">First to 7 Sets</div>
      ${card(SRL_B, 'opp')}<div class="vs">VS</div>${card(SRL_A, 'me')}</div>`), id);
    sfx('win'); speak('Ladies and gentlemen!'); await srlWait(3300, id);

    // 3) Match: Entscheidungsleg im letzten Satz
    const M = newMatch([{ ...SRL_A }, { ...SRL_B }], { sets: 7, legs: 3, din: false }, 0, 501);
    M.sets = [6, 6]; M.legs = [2, 2]; M.legNo = 12;
    M.stats.forEach((s, k) => { s.points = k ? 3010 : 3120; s.darts = k ? 93 : 93; s.s180 = k ? 4 : 6; });
    AM = { M, ctx: { kind: 'srl', title: 'WM · Finale', sub: 'Entscheidungsleg', venue: 'Wien' }, dIn: [], undo: [] };
    FIT_LVL[fitKey('x01')] = Math.max(FIT_LVL[fitKey('x01')] || 0, innerHeight < 760 ? 4 : 3);   // gleich kompakt – kein Springen mitten im Film
    const visit = (i, score, fin) => {
      const ev = applyVisit(M, i, fin ? { score, finished: true, dartsUsed: 3, dblAtt: 1 } : { score });
      renderMatch(); return ev;
    };
    await srlCut(() => renderMatch(), id); banner('Game on<small>Lena beginnt</small>', '', 1200); await srlWait(1700, id);
    visit(0, 180); banner('180', 'max', 1200); speak('One hundred and eighty!'); await srlWait(2300, id);
    visit(1, 140); speak('140'); await srlWait(1500, id);
    visit(0, 180); banner('180', 'max', 1100); speak('One hundred and eighty!'); await srlWait(2200, id);
    visit(1, 100); speak('100'); await srlWait(1500, id);
    const ev = visit(0, 141, true);
    banner('141<small>High Finish · Matchdart</small>', 'max co', 1500); speak(ev.match ? 'Game shot, and the match!' : 'Game shot!'); await srlWait(1900, id);
    banner('Lena Kraus<small>gewinnt 7–6</small>', 'win', 1800); await srlWait(2300, id);

    // 4) Pokal
    AM = null;
    await srlCut(() => show(`<div class="result won champ">${champStageHTML()}
      <span class="ch-kick">${ic('trophy', 14)} Champion</span>
      <span class="kicker">WM · Finale</span><h1 class="ch-title">Weltmeisterin</h1>
      <div class="ch-who">${avatar(SRL_A, 46, 'ringgold')}<div><b>${esc(SRL_A.name)}</b><small>gewinnt 7–6 im Entscheidungsleg</small></div></div>
      <div class="statline"><div><b>Titel</b><span>Ergebnis</span></div><div><b data-count="500000" data-fmt="money" data-delay="1000">${money(500000)}</b><span>Preisgeld</span></div></div></div>`), id);
    setTimeout(confetti, 800); await srlWait(5200, id);

    // 5) Abspann
    await srlCut(() => show(`<div class="page srl-out"><div class="srl-o">${boardSVG(110)}<h1>Darts <em>Career</em></h1>
      <p>Q-School · Tour · WM<br>Training · Online-Duelle</p><span class="srl-cta">Gratis spielen</span>
      <small>Für dein echtes Board</small></div></div>`), id);
    SRL.run = -1;   // fertig – nächstes Tippen beendet
  } catch (e) { if (e !== 'stop') { SRL.run = -1; throw e; } }
}
