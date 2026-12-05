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
  const D = !p.user && p.atD && p.atDy === S.season ? p.atD : {}, dl = k => typeof deltaTag === 'function' ? deltaTag(D[k]) : '';
  const rows = ATTRS.map(([k, t, tip]) => a[k] == null
    ? `<div class="at-row na" title="${esc(tip)}"><span>${t}</span><i class="at-bar"><i></i></i><b>–</b></div>`
    : `<div class="at-row ${attrCls(a[k])}" title="${esc(tip)}"><span>${t}</span><i class="at-bar"><i style="width:${a[k] / 20 * 100}%"></i></i><b>${a[k]}${dl(k)}</b></div>`).join('');
  return `<div class="sec">Spielerwerte</div><div class="attrs">
    <div class="at-ovr ${attrCls(a.ovr)}"><b>${a.ovr}</b><span>Gesamt${dl('ovr')}</span></div>
    <div class="at-list">${rows}</div></div>
    ${Object.keys(D).length ? `<p class="hint">▲▼ Veränderung seit der letzten Saison.</p>` : ''}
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

/* ---------------- Entwicklung über die Jahre ---------------- */
// Am Saisonende (vor dem Altern aufgerufen mit den alten Werten): Junge werden konstanter,
// Titelgewinner nervenstärker, Ältere verlieren zuerst an den Doppeln.
function attrsDevelop(p, before) {
  if (!p || p.user) return;
  const age = p.age || 25, yr = S.season;
  const won = (p.titleList || []).filter(t => t.s === yr), maj = won.filter(t => t.major).length;
  const k = konOf(p);
  const dk = age < 23 ? R.normal(0.1, 0.06) : age < 30 ? R.normal(0.04, 0.05) : age < 36 ? R.normal(0, 0.04) : R.normal(-0.05, 0.05);
  p.kon = +clamp(k + dk, -1, 1).toFixed(2);
  const dc = Math.min(0.15, maj * 0.06 + (won.length - maj) * 0.025) + R.normal(0, 0.03) - (age >= 38 ? 0.02 : 0);
  p.clutch = +clamp((p.clutch || 0) + dc, -1, 1).toFixed(2);
  const dd = age < 24 ? R.normal(0.006, 0.004) : age < 34 ? R.normal(0, 0.004) : R.normal(-0.006 - (age >= 38 ? 0.004 : 0), 0.004);
  p.dbl = +clamp((p.dbl || 0) + dd, -0.15, 0.15).toFixed(3);
  p.atDy = yr + 1;
  if (!before) return;
  const now = playerAttrs(p), d = {};
  for (const [key] of ATTRS) if (before[key] != null && now[key] != null && now[key] !== before[key]) d[key] = now[key] - before[key];
  if (now.ovr !== before.ovr) d.ovr = now.ovr - before.ovr;
  p.atD = Object.keys(d).length ? d : null;
}
function deltaTag(v) { return v ? `<em class="at-d ${v > 0 ? 'up' : 'dn'}">${v > 0 ? '▲' : '▼'}${Math.abs(v)}</em>` : ''; }

/* ---------------- Form & Gesamtwert in Listen ---------------- */
// „In Form“: Turniersieg oder zweimal Finale/Halbfinale in den letzten drei Turnieren
function hotForm(p) {
  const r = (p && p.recent || []).slice(0, 3);
  return r.some(x => x.r === 'S') || r.filter(x => x.r === 'F' || x.r === 'HF').length >= 2;
}
const FLAME = '<svg class="flame" viewBox="0 0 24 24" width="13" height="13" aria-label="in Form"><path d="M12 2c.5 3.5 5 5.5 5 11a5 5 0 0 1-10 0c0-2.4 1-4 2.4-5.3.2 2 1.1 3.1 2.3 3.3-.7-3.6.4-6.3.3-9z"/></svg>';
function ovrPill(p) {
  if (!p || typeof playerAttrs !== 'function') return '';
  const a = playerAttrs(p);
  return `<i class="ovr ${attrCls(a.ovr)}" title="Gesamtwert">${a.ovr}</i>${hotForm(p) ? FLAME : ''}`;
}

/* ---------------- Gegner-Analyse vor dem Match ---------------- */
function curOppFmt() {
  const T = S.activeTour; if (!T) return null;
  if (T.stage === 'qual') return { id: T.qualOpp, fmt: (T.ucfg && T.ucfg.fmt.q) || qualFmt() };
  if (T.stage === 'groups') return T.pending != null ? { id: userOpponent(T), fmt: groupFmt(true) } : null;
  if (T.stage === 'wcup') return null;
  const id = userOpponent(T); return id != null ? { id, fmt: userRoundFmt(T, T.round) } : null;
}
// Siegchance: viele schnelle Simulationen mit deiner Form gegen seine Werte
function winChance(oppId, fmt, n = 160) {
  const o = P(oppId), edge = typeof proEdge === 'function' ? proEdge() : 1, mot = typeof motiveFactor === 'function' ? motiveFactor(oppId) : 1;
  let w = 0;
  for (let k = 0; k < n; k++) {
    const me = typeof userSimSkill === 'function' ? userSimSkill() : makeSkill(userRating());
    const op = makeSkill(o.avg * diffFactor() * mot * edge * (1 + R.normal(0, konSd(o))), o.dbl || 0);
    if (simMatch(me, op, fmt).winner === 0) w++;
  }
  return w / n;
}
function scoutTips(a, p) {
  const t = [], sur = esc(p.name.split(' ').slice(-1)[0]);
  if (a.sc >= 17) t.push(`${sur} scored überragend – du musst schnell auf Finish-Distanz kommen.`);
  if (a.dbl >= 16) t.push('Er trifft seine Doppel – jede vergebene Chance wird bestraft.');
  else if (a.dbl <= 10) t.push('Seine Doppel sind wacklig – bleib dran, auch wenn er zuerst am Finish steht.');
  if (a.men <= 8) t.push('Unter Druck wackelt er: Entscheidungslegs und Matchdarts sind deine Chance.');
  else if (a.men >= 17) t.push('Eiskalt in engen Momenten – lass es gar nicht erst eng werden.');
  if (a.kon <= 8) t.push('Sehr launisch – ein schwacher Tag ist bei ihm jederzeit drin. Früh Druck machen!');
  else if (a.kon >= 17) t.push('Spielt fast immer auf seinem Niveau – auf einen Ausrutscher brauchst du nicht zu hoffen.');
  if (!t.length) t.push('Ein Allrounder ohne klare Schwäche – dein eigenes Spiel entscheidet.');
  return t.slice(0, 3);
}
function oppAnalysis() {
  const c = curOppFmt(); if (!c || c.id == null) return;
  const p = P(c.id), a = playerAttrs(p), me = playerAttrs(U());
  const ch = Math.round(winChance(c.id, c.fmt) * 100);
  const rk = rankOf(p.id), sa = seasonAvg(p), h = S.h2h[p.id], log = ((S.h2hLog || {})[p.id] || []).slice(0, 3);
  const rec = (p.recent || []).slice(0, 5);
  modal(`<div class="an-head">${avatar(p, 64)}<div><span class="kicker">Gegner-Analyse</span><h2>${esc(p.name)}</h2>
      <small class="mut"><span class="fl">${flagOf(p.country)}</span> ${rk && oom(p) > 0 ? '#' + rk : 'ohne Rang'} · ${p.age} J.${hotForm(p) ? ' · ' + FLAME + ' in Form' : ''}</small></div></div>
    <div class="an-chance"><div class="an-ring" style="--p:${ch}"><b>${ch}<small>%</small></b></div><div><b>Deine Siegchance</b><small>${fmtText(c.fmt)} · berechnet mit deiner Form (Ø ${f1(userRating())}) gegen seine Werte</small></div></div>
    ${attrsHTML(p)}
    <div class="sec">Tipps</div><div class="an-tips">${scoutTips(a, p).map(x => `<p>${ic('target', 14)}<span>${x}</span></p>`).join('')}</div>
    <div class="sec">Form</div>
    <div class="statline"><div><b>${sa ? f1(sa * diffFactor()) : '–'}</b><span>Ø ${seasonYear()}</span></div><div><b>${p.sw}–${p.sl}</b><span>Matches</span></div><div><b>${p.s180 || 0}</b><span>180er</span></div><div><b>${p.hiCo || '–'}</b><span>High Finish</span></div></div>
    ${rec.length ? `<div class="recent" style="margin-top:10px">${rec.map(r => `<span class="${r.r === 'S' ? 'win' : r.r === 'F' ? 'fin' : ''}" title="${esc(r.e)}"><b>${r.r}</b>${esc(r.e.replace(/^(Players Series|Euro Tour ·|Challenge Tour|Elite League ·) ?/, '').slice(0, 14))}</span>`).join('')}</div>` : ''}
    <div class="sec">Duelle mit dir · ${h ? h.w + ':' + h.l : '0:0'}</div>
    ${log.length ? `<div class="list">${log.map(x => `<div class="li"><div class="kw">${x.y}</div><div class="nmc"><b>${esc(x.e)}</b><small>${x.sim ? 'simuliert' : 'Dein Ø ' + f1(x.a)}</small></div><div class="val ${x.w ? 'green' : 'redt'}">${esc(x.s)}</div></div>`).join('')}</div>` : '<p class="hint">Noch kein Duell.</p>'}
    <p class="hint">Dein Gesamtwert: <b>${me.ovr}</b> · seiner: <b>${a.ovr}</b>. Die Siegchance ist eine Schätzung aus ${160} simulierten Matches.</p>
    <button class="btn primary block" onclick="closeModal()">Verstanden</button>`);
}
