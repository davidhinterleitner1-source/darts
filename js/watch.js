/* ============================================================
   DARTS – Live zuschauen (watch.html#Kennung)
   Eigenständige Seite ohne App und ohne Konto: liest live/{Kennung}
   aus Firestore (nur lesend) und zeigt den Spielstand, den der Spieler
   aus der App überträgt (js/live.js).
   ============================================================ */

const W_CFG = {
  apiKey: 'AIzaSyBtl32N0K8Jh__jqrmjMh_FYyBPJrem6gI',
  authDomain: 'darts-career.firebaseapp.com',
  projectId: 'darts-career',
  appId: '1:309678750521:web:ad7ca513ac4500432346e8',
};
const W_VER = '12.12.0';
const W_LANG = (() => {
  try { const q = new URLSearchParams(location.search).get('lang'); if (q === 'de' || q === 'en') return q; } catch (e) { }
  const l = (typeof navigator !== 'undefined' && (navigator.languages && navigator.languages[0] || navigator.language)) || 'de';
  return /^de\b/i.test(l) ? 'de' : 'en';
})();
const W_T = {
  de: { live: 'LIVE', paused: 'PAUSE', over: 'ENDE', plays: '{0} spielt', loading: 'Verbinde …', nolink: 'Dieser Link ist unvollständig.',
    gone: 'Diesen Live-Link gibt es nicht mehr. Bitte den Spieler um einen neuen.', off: 'Die Übertragung ist beendet.',
    idle: 'Gerade läuft kein Match.', idle2: 'Die Seite aktualisiert sich von selbst, sobald das nächste Match beginnt.',
    quiet: 'Seit {0} Minuten keine neue Aufnahme', err: 'Keine Verbindung – versuche es gleich noch einmal.',
    toThrow: 'am Wurf', legs: 'Legs', sets: 'Sets', darts: 'Darts', matchdarts: 'Matchdarts', ft: 'First to {0}', leg: 'Leg {0}', set: 'Set {0}',
    lastVisit: 'Letzte Aufnahme', visits: 'Aufnahmen', stats: 'Statistik', avg: 'Average', f9: 'First 9', s180: '180er', hico: 'Bestes Finish',
    wins: '{0} gewinnt!', done: 'Match beendet', bust: 'Bust', next: 'Warte auf das nächste Match …', round: 'Runde {0}', pts: 'Punkte', mpr: 'MPR',
    nowVisit: 'Aktuelle Aufnahme', gameShot: 'Game Shot', hint: 'Nur zum Zuschauen – keine App, kein Konto nötig.', app: 'Darts Career' },
  en: { live: 'LIVE', paused: 'PAUSED', over: 'FINAL', plays: '{0} is playing', loading: 'Connecting …', nolink: 'This link is incomplete.',
    gone: 'This live link no longer exists. Ask the player for a new one.', off: 'The broadcast has ended.',
    idle: 'No match is running right now.', idle2: 'This page updates by itself as soon as the next match starts.',
    quiet: 'No new visit for {0} minutes', err: 'No connection – trying again shortly.',
    toThrow: 'to throw', legs: 'Legs', sets: 'Sets', darts: 'Darts', matchdarts: 'Match darts', ft: 'First to {0}', leg: 'Leg {0}', set: 'Set {0}',
    lastVisit: 'Last visit', visits: 'Visits', stats: 'Stats', avg: 'Average', f9: 'First 9', s180: '180s', hico: 'Best finish',
    wins: '{0} wins!', done: 'Match over', bust: 'Bust', next: 'Waiting for the next match …', round: 'Round {0}', pts: 'Points', mpr: 'MPR',
    nowVisit: 'Current visit', gameShot: 'Game shot', hint: 'Just for watching – no app, no account needed.', app: 'Darts Career' },
};
function wt(k, ...a) { return String((W_T[W_LANG] || W_T.de)[k] || k).replace(/\{(\d)\}/g, (_, i) => a[+i]); }
function wesc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function wf1(x) { return (+x || 0).toFixed(1); }
const W_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

/* ---------------- Board mit den letzten Darts ---------------- */
function wBoard(dart) {
  const seg = (r1, r2, a1, a2, fill) => {
    const p = (r, a) => [(r * Math.cos(a)).toFixed(1), (r * Math.sin(a)).toFixed(1)];
    const [x1, y1] = p(r2, a1), [x2, y2] = p(r2, a2), [x3, y3] = p(r1, a2), [x4, y4] = p(r1, a1);
    return `<path d="M${x1} ${y1}A${r2} ${r2} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r1} ${r1} 0 0 0 ${x4} ${y4}Z" fill="${fill}"/>`;
  };
  let h = '<circle r="196" fill="#0c0d0f"/>';
  W_ORDER.forEach((n, k) => {
    const a1 = (-99 + k * 18) * Math.PI / 180, a2 = a1 + Math.PI / 10, dark = k % 2 === 0;
    h += seg(16, 99, a1, a2, dark ? '#16171a' : '#e9dfc4') + seg(99, 107, a1, a2, dark ? '#c8322b' : '#1f8a4c')
      + seg(107, 162, a1, a2, dark ? '#16171a' : '#e9dfc4') + seg(162, 170, a1, a2, dark ? '#c8322b' : '#1f8a4c');
    const am = (a1 + a2) / 2;
    h += `<text x="${(184 * Math.cos(am)).toFixed(1)}" y="${(184 * Math.sin(am)).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="15" fill="#c9c6bd">${n}</text>`;
  });
  h += '<circle r="16" fill="#1f8a4c"/><circle r="6.4" fill="#c8322b"/>';
  if (dart && dart.s) dart.s.forEach((l, k) => {
    let x, y;
    const b = dart.bp && dart.bp[k];
    if (b) { x = b[0] * 170; y = b[1] * 170; }
    else {
      const m = /^([TD]?)(\d+)$/.exec(l);
      if (l === 'Bull') { x = (k - 1) * 3; y = 0; }
      else if (l === '25') { x = (k - 1) * 4; y = -11; }
      else if (m && +m[2] >= 1 && +m[2] <= 20) {
        const r = m[1] === 'T' ? 103 : m[1] === 'D' ? 166 : 135, a = (-90 + W_ORDER.indexOf(+m[2]) * 18 + (k - 1) * 4) * Math.PI / 180;
        x = r * Math.cos(a); y = r * Math.sin(a);
      } else return;
    }
    h += `<g class="w-pin" style="--k:${k}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="rgba(255,214,90,.25)"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.6" fill="#ffd65a" stroke="#1a1406" stroke-width="1.6"/></g>`;
  });
  return `<svg class="w-board" viewBox="-200 -200 400 400" aria-hidden="true">${h}</svg>`;
}

/* ---------------- Anzeige ---------------- */
function wHeadHTML(d) {
  const g = d.g, st = d.st === 'live' ? (g && g.done ? 'over' : 'live') : d.st === 'idle' ? 'paused' : 'over';
  const quiet = d.st === 'live' && g && !g.done && Date.now() - (d.at || 0) > 20 * 60000 ? `<small class="w-quiet">${wesc(wt('quiet', Math.round((Date.now() - d.at) / 60000)))}</small>` : '';
  return `<header class="w-head"><span class="w-pill ${st}">${st === 'live' ? '● ' : ''}${wt(st)}</span>
    <div class="w-ht"><b>${wesc(d.name ? wt('plays', d.name) : wt('app'))}</b>${g ? `<small>${wesc(g.t)} · ${wesc(g.sub)}</small>` : ''}${quiet}</div></header>`;
}
function wX01HTML(g) {
  const n = g.p.length;
  const card = (p, i) => {
    const on = g.turn === i && !g.done, win = g.done && g.w === i;
    return `<div class="w-pl ${on ? 'on' : ''} ${win ? 'win' : ''}">
      <div class="w-pn"><b>${wesc(p.n)}</b>${p.c ? `<i>${wesc(p.c)}</i>` : ''}</div>
      ${p.th ? `<small class="w-th">${wesc(p.th)}</small>` : ''}
      <div class="w-rem">${g.done ? (win ? '✓' : p.rem) : p.rem}</div>
      <div class="w-tags">${on ? `<em class="w-on">${wt('toThrow')}</em>` : ''}${p.md ? `<em class="w-md">${wt('matchdarts')}</em>` : ''}${p.last != null ? `<em class="w-last ${p.last < 0 ? 'bust' : p.last >= 100 ? 'hi' : ''}">${p.last < 0 ? wt('bust') : p.last}</em>` : ''}</div>
      <div class="w-co">${p.co ? p.co.split(' ').map(x => `<span class="${/^D|Bull/.test(x) ? 'd' : ''}">${wesc(x)}</span>`).join('') : ''}</div>
      <div class="w-ps"><span>Ø <b>${wf1(p.avg)}</b></span><span>${wt('darts')} <b>${p.d}</b></span></div></div>`;
  };
  const score = n === 2 ? `<div class="w-score"><b>${g.sets ? g.p[0].sets : g.p[0].legs}</b><div><span>${wt(g.sets ? 'sets' : 'legs')}</span>${g.sets ? `<small>${wt('legs')} ${g.p[0].legs}:${g.p[1].legs}</small>` : ''}<em>${wt('ft', g.tgt)}</em></div><b>${g.sets ? g.p[1].sets : g.p[1].legs}</b></div>`
    : `<div class="w-score multi">${g.p.map(p => `<span>${wesc(p.n.split(' ')[0])} <b>${g.sets ? p.sets + ' · ' : ''}${p.legs}</b></span>`).join('')}</div>`;
  const where = g.done ? `<div class="w-banner">${wesc(g.w >= 0 ? wt('wins', g.p[g.w].n) : wt('done'))}</div><p class="w-next">${wt('next')}</p>`
    : `<div class="w-where">${g.set ? wt('set', g.set) + ' · ' : ''}${wt('leg', g.leg)}</div>`;
  const vis = g.vis && g.vis.length ? `<section><h3>${wt('visits')}</h3><div class="w-vis">${g.vis.map(v => `<span class="${v.s >= 100 ? 'hi' : ''} ${v.b ? 'bust' : ''}">${wesc((g.p[v.i] || {}).n ? g.p[v.i].n.split(' ')[0] : '')} <b>${v.b ? wt('bust') : v.s}${v.f ? ' ✓' : ''}</b></span>`).join('')}</div></section>` : '';
  const board = g.dart && g.dart.s && g.dart.s.length ? `<section class="w-bsec"><h3>${wt('lastVisit')} · ${wesc((g.p[g.dart.i] || {}).n || '')}</h3><div class="w-bwrap">${wBoard(g.dart)}<div class="w-dl">${g.dart.s.map(x => `<span>${wesc(x)}</span>`).join('')}</div></div></section>` : '';
  const rows = [['avg', p => wf1(p.avg)], ['f9', p => wf1(p.f9)], ['s180', p => p.s180], ['hico', p => p.hico || '–']];
  const stats = `<section><h3>${wt('stats')}</h3><table class="w-st"><tr><th></th>${g.p.map(p => `<th>${wesc(p.n.split(' ')[0])}</th>`).join('')}</tr>${rows.map(([k, f]) => `<tr><td>${wt(k)}</td>${g.p.map(p => `<td>${f(p)}</td>`).join('')}</tr>`).join('')}</table></section>`;
  return `<div class="w-sb n${n}">${g.p.map(card).join('')}</div>${score}${where}${board}${vis}${stats}`;
}
function wCrHTML(g) {
  const nums = [20, 19, 18, 17, 16, 15, 25], mk = m => m >= 3 ? '<i class="m3">ⓧ</i>' : m === 2 ? '<i>✕</i>' : m === 1 ? '<i>╱</i>' : '';
  const head = g.p.map((p, i) => `<div class="w-pl cr ${g.turn === i && !g.done ? 'on' : ''} ${g.done && g.w === i ? 'win' : ''}"><div class="w-pn"><b>${wesc(p.n)}</b></div>
    ${g.noscore ? '' : `<div class="w-rem">${p.pts}</div>`}<div class="w-ps"><span>${wt('legs')} <b>${p.legs}</b></span><span>${wt('mpr')} <b>${(+p.mpr || 0).toFixed(2)}</b></span></div></div>`).join('');
  const table = `<table class="w-cr">${nums.map((x, k) => `<tr>${g.p.length === 2 ? `<td>${mk(g.p[0].m[k])}</td><th>${x === 25 ? 'Bull' : x}</th><td>${mk(g.p[1].m[k])}</td>` : `<th>${x === 25 ? 'Bull' : x}</th>${g.p.map(p => `<td>${mk(p.m[k])}</td>`).join('')}`}</tr>`).join('')}</table>`;
  const where = g.done ? `<div class="w-banner">${wesc(g.w >= 0 ? wt('wins', g.p[g.w].n) : wt('done'))}</div><p class="w-next">${wt('next')}</p>`
    : `<div class="w-where">${wt('leg', g.legNo)} · ${wt('round', g.round)}${g.cur && g.cur.length ? ` · ${wt('nowVisit')}: <b>${g.cur.map(wesc).join(' · ')}</b>` : ''}</div>`;
  return `<div class="w-sb n${g.p.length}">${head}</div>${where}${table}`;
}
function wHTML(d) {
  if (!d) return `<div class="w-msg">${wt('gone')}</div>`;
  if (d.st === 'off') return wHeadHTML({ ...d, g: null }) + `<div class="w-msg">${wt('off')}</div>`;
  if (d.st !== 'live' || !d.g) return wHeadHTML({ ...d, g: null }) + `<div class="w-msg"><div class="w-spin"></div><b>${wt('idle')}</b><p>${wt('idle2')}</p></div>`;
  return wHeadHTML(d) + (d.g.k === 'cr' ? wCrHTML(d.g) : wX01HTML(d.g)) + `<footer class="w-foot">${wt('hint')}</footer>`;
}

/* ---------------- große Momente (180, Game Shot, High Finish) ---------------- */
let W_PREV = null;
function wMoment(d) {
  const g = d && d.st === 'live' && d.g, prev = W_PREV; W_PREV = g ? { k: g.k, nv: g.nv, done: g.done, legs: g.p.map(p => p.legs + (p.sets || 0) * 100) } : null;
  if (!g || !prev || g.k !== 'x01' || prev.k !== g.k || g.nv === prev.nv) return null;
  const v = g.vis && g.vis[0]; if (!v) return null;
  const legWon = g.p.some((p, i) => p.legs + (p.sets || 0) * 100 > (prev.legs[i] || 0)) || (g.done && !prev.done);
  if (v.s === 180 && !v.b) return { big: '180', cls: 'max' };
  if (legWon || v.f) return { big: v.s >= 100 ? String(v.s) : wt('gameShot'), small: v.s >= 100 ? wt('gameShot') : (g.p[v.i] || {}).n, cls: v.s >= 100 ? 'max' : 'win' };
  return null;
}
function wShowMoment(m) {
  if (!m || typeof document === 'undefined') return;
  let el = document.getElementById('w-mom');
  if (!el) { el = document.createElement('div'); el.id = 'w-mom'; document.body.appendChild(el); }
  el.className = ''; void el.offsetWidth;
  el.innerHTML = `<div class="${m.cls}"><b>${wesc(m.big)}</b>${m.small ? `<small>${wesc(m.small)}</small>` : ''}</div>`;
  el.className = 'show';
  clearTimeout(wShowMoment.t); wShowMoment.t = setTimeout(() => { el.className = ''; }, 2400);
}

/* ---------------- Start ---------------- */
let W_DOC = null;
function wRender() { const root = document.getElementById('w'); if (root) root.innerHTML = W_DOC === undefined ? `<div class="w-msg"><div class="w-spin"></div>${wt('loading')}</div>` : wHTML(W_DOC); }
async function wStart() {
  document.documentElement.lang = W_LANG;
  const id = (location.hash || '').slice(1).replace(/[^A-Za-z0-9]/g, '');
  const root = document.getElementById('w');
  if (!id) { root.innerHTML = `<div class="w-msg">${wt('nolink')}</div>`; return; }
  W_DOC = undefined; wRender();
  try {
    const base = `https://www.gstatic.com/firebasejs/${W_VER}/`;
    const [A, D] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js')]);
    const db = D.getFirestore(A.initializeApp(W_CFG));
    D.onSnapshot(D.doc(db, 'live', id), s => {
      W_DOC = s.exists() ? s.data() : null;
      wRender();
      wShowMoment(wMoment(W_DOC));
    }, () => { root.innerHTML = `<div class="w-msg">${wt('err')}</div>`; setTimeout(wStart, 8000); });
  } catch (e) { root.innerHTML = `<div class="w-msg">${wt('err')}</div>`; setTimeout(wStart, 8000); }
  setInterval(() => { if (W_DOC && W_DOC.st === 'live') wRender(); }, 60000);   // „seit x Minuten keine Aufnahme“ aktuell halten
  // Bildschirm anlassen, solange die Seite offen ist
  const wake = () => { try { if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(() => { }); } catch (e) { } };
  wake(); document.addEventListener('visibilitychange', wake);
}
if (typeof module !== 'undefined') module.exports = { wHTML, wBoard, wMoment };
else if (typeof document !== 'undefined') {
  window.addEventListener('hashchange', () => location.reload());
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wStart); else wStart();
}
