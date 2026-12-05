/* ============================================================
   DARTS – Spielerwerte (1–20)
   Scoring, Doppel, Mentalität, Konstanz, Erfahrung + Gesamtwert.
   Die Werte sind keine Deko: sie kommen direkt aus den Größen,
   mit denen Matches simuliert werden (Average, Doppelquote,
   Nervenstärke, Formschwankung, Erfahrung).
   ============================================================ */

const ATTRS = [
  ['sc', 'Scoring', 'Wie viele Punkte pro Aufnahme – das Fundament (Average).'],
  ['dbl', 'Doppel', 'Trefferquote auf die Doppel beim Auschecken.'],
  ['men', 'Mentalität', 'Nerven bei Matchdarts, im Entscheidungsleg und auf der großen Bühne.'],
  ['kon', 'Konstanz', 'Wie stark die Leistung von Match zu Match schwankt.'],
  ['exp', 'Erfahrung', 'Titel, Majors und Jahre auf der Tour – hilft zusätzlich unter Druck.'],
];
const ATTR_W = { sc: 0.5, dbl: 0.25, men: 0.1, kon: 0.1, exp: 0.05 };

const toR = (x, lo, hi) => clamp(Math.round(1 + (x - lo) / (hi - lo) * 19), 1, 20); // Wert → 1–20
const fromR = (r, lo, hi) => lo + (clamp(+r, 1, 20) - 1) / 19 * (hi - lo);          // 1–20 → Wert

// erwartete Doppelquote bei einem Average (wie in makeSkill)
function dblExp(avg) { return clamp(0.13 + (avg - 35) * 0.0042, 0.05, 0.55); }
// Konstanz: -1 (launisch) … +1 (Uhrwerk); fehlt sie, wird sie einmal ausgewürfelt
function konOf(p) {
  if (!p) return 0;
  if (p.kon == null) p.kon = +clamp(R.normal(0, 0.45), -1, 1).toFixed(2);
  return p.kon;
}
// Formschwankung pro Match (Standardabweichung auf den Average)
function konSd(p) { return 0.035 * (1 - 0.5 * clamp(konOf(p), -1, 1)); }
// Erfahrung: Majors, Titel und Jahre auf der Tour (0 … 0,36)
function expOf(p) {
  if (!p) return 0;
  return Math.min(0.2, (p.majors || 0) * 0.03) + Math.min(0.1, (p.titles || 0) * 0.003) + clamp(((p.age || 20) - 20) * 0.004, 0, 0.06);
}

// Werte eines Spielers. Für dich zählen deine echten Zahlen (relativ zum Feld deiner Schwierigkeit).
function playerAttrs(p) {
  if (!p) return null;
  const a = {};
  if (p.user) {
    const df = diffFactor() || 1, C = S.career || {};
    const own = seasonAvg(p) || (C.darts ? C.points / C.darts * 3 : p.avg) || p.avg;
    const rel = own / df;
    a.sc = toR(rel, 58, 102);
    if ((C.coAtt || 0) >= 30) a.dbl = toR(dblExp(rel) + (C.coHit / C.coAtt - dblExp(own)), 0.2, 0.46);
    const h = (S.avgHistory || []).slice(-30).map(x => x.a).filter(x => x > 0);
    if (h.length >= 10) {
      const m = h.reduce((s, x) => s + x, 0) / h.length, sd = Math.sqrt(h.reduce((s, x) => s + (x - m) ** 2, 0) / h.length);
      a.kon = toR(-(sd / m), -0.16, -0.05);
    }
    if (p.clutch) a.men = toR(p.clutch, -1, 1);
  } else {
    a.sc = toR(p.avg, 58, 102);
    a.dbl = toR(dblExp(p.avg) + (p.dbl || 0), 0.2, 0.46);
    a.men = toR(p.clutch || 0, -1, 1);
    a.kon = toR(konOf(p), -1, 1);
  }
  a.exp = toR(expOf(p), 0, 0.36);
  let s = 0, w = 0;
  for (const [k, f] of Object.entries(ATTR_W)) if (a[k] != null) { s += a[k] * f; w += f; }
  a.ovr = clamp(Math.round(s / w), 1, 20);
  return a;
}
function attrCls(v) { return v >= 17 ? 'a-top' : v >= 13 ? 'a-good' : v >= 9 ? 'a-mid' : 'a-low'; }

// Werte aus Kaderdatei / Editor setzen (1–20). Scoring kommt immer aus dem Average.
function setAttrs(p, w) {
  if (!p || !w) return;
  const g = (...k) => { for (const x of k) if (w[x] != null && w[x] !== '') return +w[x]; return null; };
  const d = g('doppel', 'dbl'), m = g('mentalitaet', 'mentalität', 'men'), k = g('konstanz', 'kon');
  if (d != null) p.dbl = +(fromR(d, 0.2, 0.46) - dblExp(p.avg)).toFixed(3);
  if (m != null) p.clutch = +fromR(m, -1, 1).toFixed(2);
  if (k != null) p.kon = +fromR(k, -1, 1).toFixed(2);
}
// Werte aus der privaten Kaderdatei auch in bestehende Karrieren übernehmen (einmalig, per Name)
function attrsFromRoster() {
  if (!S || S.attrsV >= 1) return;
  S.attrsV = 1;
  const R_ = typeof window !== 'undefined' && window.PRIVATE_ROSTER;
  if (!S.realNames || !R_ || !Array.isArray(R_.players)) return;
  const by = {}; S.players.forEach(p => { if (!p.user) by[p.name] = p; });
  for (const r of R_.players) if (r && r.werte && by[r.name]) setAttrs(by[r.name], r.werte);
}

/* ---------------- Anzeige ---------------- */
function attrsHTML(p) {
  const a = playerAttrs(p); if (!a) return '';
  const rows = ATTRS.map(([k, t, tip]) => a[k] == null
    ? `<div class="at-row na" title="${esc(tip)}"><span>${t}</span><i class="at-bar"><i></i></i><b>–</b></div>`
    : `<div class="at-row ${attrCls(a[k])}" title="${esc(tip)}"><span>${t}</span><i class="at-bar"><i style="width:${a[k] / 20 * 100}%"></i></i><b>${a[k]}</b></div>`).join('');
  return `<div class="sec">Spielerwerte</div><div class="attrs">
    <div class="at-ovr ${attrCls(a.ovr)}"><b>${a.ovr}</b><span>Gesamt</span></div>
    <div class="at-list">${rows}</div></div>
    ${p.user ? '<p class="hint">Deine Werte kommen aus deinen echten Zahlen – verglichen mit dem Feld auf deiner Schwierigkeit. Doppel ab 30 Checkout-Versuchen, Konstanz ab 10 Matches.</p>' : ''}`;
}
// Schieberegler für den Spieler-Editor
function attrsEditHTML(p) {
  const a = playerAttrs(p);
  return [['dbl', 'Doppel'], ['men', 'Mentalität'], ['kon', 'Konstanz']].map(([k, t]) =>
    `<label>${t}: <b id="e_${k}v">${a[k]}</b>/20</label><input id="e_${k}" type="range" min="1" max="20" step="1" value="${a[k]}" oninput="e_${k}v.textContent=this.value">`).join('');
}

// Werte-Duell vor dem Match (Walk-on): links der Gegner, rechts du
function attrsDuelHTML(players, ctx) {
  if (!S || players.length !== 2 || !isCareerCtx(ctx)) return '';
  const bot = players.find(p => p.bot && !p.team && p.id != null && P(p.id)), me = players.find(p => !p.bot && !p.team);
  if (!bot || !me) return '';
  const A = playerAttrs(P(bot.id)), B = playerAttrs(U());
  const row = (k, t, cls = '') => {
    const a = A[k], b = B[k], w = a != null && b != null ? (a > b ? 'l' : b > a ? 'r' : '') : '';
    const bar = (v, side) => `<i class="wc-bar ${side}"><i class="${v != null ? attrCls(v) : ''}" style="width:${v != null ? v / 20 * 100 : 0}%"></i></i>`;
    return `<div class="wc-row ${cls} ${w ? 'w' + w : ''}"><b class="wl">${a ?? '–'}</b>${bar(a, 'l')}<span>${t}</span>${bar(b, 'r')}<b class="wr">${b ?? '–'}</b></div>`;
  };
  return `<div class="wo-cmp">${row('ovr', 'Gesamt', 'tot')}${ATTRS.map(([k, t]) => row(k, t)).join('')}</div>`;
}
