/* ============================================================
   DARTS APP – Live zuschauen per Link
   Wer überträgt, schreibt nach jeder Aufnahme den Spielstand in
   Firestore live/{zufällige Kennung}. Zuschauer öffnen watch.html#Kennung –
   ohne App und ohne Konto, nur lesend. Der Link bleibt gleich, bis man
   einen neuen erzeugt; zwischen zwei Matches zeigt er „warte auf das nächste Match“.
   Gesendet werden nur Namen, Spielstand und Dart-Stellen – nie Kamerabilder.
   ============================================================ */

const LIVE = { t: null, last: '', done: false, busy: false, again: false };
const WATCH_WEB = 'https://davidhinterleitner1-source.github.io/darts/watch.html';
const LIVE_ABC = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function liveId() { return APP && APP.settings && APP.settings.liveId; }
function liveOn() { return !!(APP && APP.settings && APP.settings.liveOn && liveId() && typeof acctOn === 'function' && acctOn()); }
function liveURL() { return WATCH_WEB + '#' + liveId(); }
function liveNewId() { let s = ''; const r = crypto.getRandomValues(new Uint8Array(20)); for (const x of r) s += LIVE_ABC[x % LIVE_ABC.length]; return s; }

/* ---------------- Spielstand für Zuschauer ---------------- */
function liveSnapX01(A) {
  const M = A.M, ctx = A.ctx;
  const p = M.p.map((side, i) => {
    const st = M.stats[i], th = thrower(M, i), last = [...M.log].reverse().find(x => x.i === i);
    let co = '';
    if (!M.done && M.turn === i && !(M.fmt.din && !M.inOk[i]) && M.rem[i] <= 170) co = checkoutText(M.rem[i], 3) || '';
    return { n: String(side.name || '').slice(0, 40), c: side.country || '', th: side.team ? String(th.name || '').split(' ')[0] : '', bot: !!side.bot,
      rem: M.rem[i], legs: M.legs[i], sets: M.sets[i], avg: +statAvg(st).toFixed(1), f9: +statF9(st).toFixed(1), d: M.legDarts[i],
      s180: st.s180 || 0, hico: st.hiCo || 0, co, last: last ? (last.bust ? -1 : last.score) : null, md: !M.done && onMatchDart(M, i) ? 1 : 0 };
  });
  const lastD = [...M.log].reverse().find(x => x.darts && x.darts.length);
  const L = M.log[M.log.length - 1];
  return { k: 'x01', t: String(ctx.title || 'Match').slice(0, 60), sub: fmtText(M.fmt), start: M.start, sets: !!M.fmt.sets, tgt: M.fmt.sets || M.fmt.legs,
    legNo: M.legNo, set: M.fmt.sets ? M.sets.reduce((a, b) => a + b, 0) + 1 : 0, leg: M.fmt.sets ? M.legs.reduce((a, b) => a + b, 0) + 1 : M.legNo,
    turn: M.turn, done: !!M.done, w: M.done ? M.winner : -1, p,
    // letzte Aufnahmen (neueste zuerst) und die Darts der letzten Aufnahme mit bekannten Feldern
    vis: M.log.slice(-10).reverse().map(x => ({ i: x.i, s: x.score, b: x.bust ? 1 : 0, f: x.fin ? 1 : 0 })),
    nv: (M.legHist ? M.legHist.length : 0) * 1000 + M.log.length,
    lf: L && L.fin ? 1 : 0,
    dart: lastD ? { i: lastD.i, s: lastD.darts.map(d => segLabel(labelSeg(d))), bp: lastD.bp ? lastD.bp.map(b => b ? [+b[0].toFixed(3), +b[1].toFixed(3)] : 0) : null } : null };
}
function liveSnapCr(G) {
  const st = G.stats;
  return { k: 'cr', t: 'Cricket', sub: `${CR_VARIANTS[G.opts.variant] || ''} · First to ${G.opts.legs || 1}`, noscore: G.opts.variant === 'noscore', cut: G.opts.variant === 'cut',
    legNo: G.legNo, round: G.round || 1, turn: G.turn, done: !!G.done, w: G.done ? G.winner : -1,
    p: G.players.map((pl, i) => ({ n: String(pl.name || '').slice(0, 40), c: pl.country || '', bot: !!pl.bot, pts: G.pts[i], legs: G.legs[i],
      mpr: st[i].visits ? +(st[i].marks / st[i].visits).toFixed(2) : 0, m: CR_NUMS.map(x => G.marks[i][x]) })),
    cur: (G.cur || []).map(d => d.n ? (d.n === 25 ? (d.m === 2 ? 'Bull' : '25') : (d.m === 3 ? 'T' : d.m === 2 ? 'D' : 'S') + d.n) : '–'),
    nv: (G.log || []).length };
}
function liveSnap() {
  if (typeof AM !== 'undefined' && AM && AM.M) return liveSnapX01(AM);
  if (typeof CG !== 'undefined' && CG && CG.players) return liveSnapCr(CG);
  return null;
}

/* ---------------- Senden ---------------- */
// nach jeder Änderung aufrufen – gesendet wird gebündelt (höchstens alle 0,6 s)
function liveTick() {
  if (!liveOn()) return;
  liveBadge();
  clearTimeout(LIVE.t);
  LIVE.t = setTimeout(liveSend, 600);
}
async function liveSend(force) {
  if (!liveOn()) return;
  if (LIVE.busy) { LIVE.again = true; return; }
  const g = liveSnap();
  if (!g && LIVE.done && !force) return;           // Ergebnis stehen lassen, bis das nächste Match beginnt
  const st = g ? 'live' : 'idle';
  const key = JSON.stringify([st, g]);
  if (key === LIVE.last && !force) return;
  LIVE.busy = true;
  try {
    await socNeed();
    const m = typeof mainProfile === 'function' && mainProfile();
    await socD().setDoc(socRef('live', liveId()), { v: 1, owner: FB.user.uid, st, at: Date.now(), name: (m && m.name) || '', g: g || null });
    LIVE.last = key; LIVE.done = !!(g && g.done);
  } catch (e) { console.warn('Live: nicht gesendet', e); clearTimeout(LIVE.t); LIVE.t = setTimeout(liveSend, 5000); }
  finally { LIVE.busy = false; if (LIVE.again) { LIVE.again = false; liveSend(); } }
}
async function liveStart() {
  APP.settings.liveId = liveId() || liveNewId();
  APP.settings.liveOn = 1; saveApp();
  LIVE.last = ''; LIVE.done = false;
  await liveSend(true);
  liveBadge();
  return liveShare();
}
async function liveStop() {
  APP.settings.liveOn = 0; saveApp();
  clearTimeout(LIVE.t); LIVE.last = ''; LIVE.done = false;
  document.querySelectorAll('.live-tag').forEach(e => e.remove());
  try { await socNeed(); await socD().setDoc(socRef('live', liveId()), { v: 1, owner: FB.user.uid, st: 'off', at: Date.now(), name: '', g: null }); } catch (e) { }
  toast('Übertragung beendet');
}
async function liveNewLink() {
  if (!confirm('Neuen Link erzeugen?\n\nDer alte Link funktioniert dann nicht mehr.')) return;
  const old = liveId();
  try { await socNeed(); if (old) await socD().deleteDoc(socRef('live', old)); } catch (e) { }
  APP.settings.liveId = liveNewId(); saveApp();
  LIVE.last = ''; LIVE.done = false;
  if (APP.settings.liveOn) await liveSend(true);
  liveMenu();
}
async function liveShare() {
  const url = liveURL(), m = mainProfile();
  let text = m && m.name ? `Schau live zu, wie ${m.name} Darts spielt:` : 'Schau mir live beim Darts zu:';
  if (typeof tr === 'function') text = tr(text);
  try { if (navigator.share) return await navigator.share({ title: 'Darts live', text, url }); } catch (e) { return; }
  try { await navigator.clipboard.writeText(url); toast('Link kopiert'); } catch (e) { toast(url); }
}
async function liveCopy() { try { await navigator.clipboard.writeText(liveURL()); toast('Link kopiert'); } catch (e) { toast(liveURL()); } }

/* ---------------- Menü & Anzeige ---------------- */
function liveMenuItem() {
  return liveOn() ? { ic: 'tv', t: 'Live-Übertragung läuft', s: 'Link teilen oder beenden', act: 'liveMenu()' }
    : { ic: 'tv', t: 'Live zuschauen lassen', s: 'Freunde schauen per Link mit – ohne App', act: 'liveMenu()' };
}
function liveMenu() {
  if (typeof acctOn === 'function' && !acctOn()) return toast('Dafür brauchst du ein Konto');
  if (!liveOn()) {
    modal(`<div class="live-m"><span class="live-tag big">● LIVE</span><h2>Live zuschauen lassen</h2>
      <p>Du bekommst einen Link. Wer ihn öffnet, sieht dein Match live am Handy oder im Browser – Spielstand, Averages, Checkout-Wege und mit Kamera auch die Darts am Board. Ohne App und ohne Konto.</p>
      <p class="hint">Der Link bleibt gleich, bis du einen neuen erzeugst – auch für die nächsten Matches. Übertragen werden nur Namen und Spielstand, nie Kamerabilder.</p>
      <button class="btn primary block" onclick="closeModal();liveStart()">${ic('tv', 18)} Übertragung starten & Link teilen</button>
      <button class="btn block" onclick="closeModal()">Abbrechen</button></div>`);
    return;
  }
  modal(`<div class="live-m"><span class="live-tag big">● LIVE</span><h2>Übertragung läuft</h2>
    <p>Jedes X01- und Cricket-Match auf diesem Gerät ist unter diesem Link zu sehen:</p>
    <div class="live-url" onclick="liveCopy()">${esc(liveURL())}</div>
    <button class="btn primary block" onclick="liveShare()">${ic('ul', 18)} Link teilen</button>
    <button class="btn block" onclick="closeModal();liveStop()">Übertragung beenden</button>
    <button class="btn ghost block sm" onclick="liveNewLink()">Neuen Link erzeugen</button>
    <p class="hint">Mit einem neuen Link sieht niemand mehr über den alten zu.</p></div>`);
}
// kleines „LIVE“ neben dem Titel des laufenden Matches
function liveBadge() {
  if (!liveOn()) return;
  const t = document.querySelector('.match .mhead .t span, .cricket .mhead .t span, .mhead .t span');
  if (t && !t.querySelector('.live-tag')) t.insertAdjacentHTML('afterbegin', '<em class="live-tag" onclick="liveMenu()">● LIVE</em> ');
}
