/* ============================================================
   DARTS APP – Statistik zum eigenen Spiel
   Trefferbild auf der Scheibe · Fortschritt nach Woche/Monat ·
   Training gegen Match · Schwächen-Analyse
   ============================================================ */

const BOARD_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
let statsTab = 'over', heatSrc = 'all', progUnit = 'week';

/* ---------------- Trefferbild ---------------- */
function segName(k) {
  if (k === 'M') return 'Daneben'; if (k === 'SB') return 'Single-Bull (25)'; if (k === 'DB') return 'Bull (50)';
  return { S: 'Single ', D: 'Doppel ', T: 'Triple ' }[k[0]] + k.slice(1);
}
function heatSources(pid) {
  const ps = pStats(pid);
  return { x01: ps.x01.seg || {}, cricket: (ps.cricket && ps.cricket.seg) || {}, party: (ps.party && ps.party.seg) || {} };
}
function boardHeatSVG(seg, size = 300) {
  const total = Object.values(seg).reduce((a, b) => a + b, 0) || 1;
  const hit = Object.entries(seg).filter(([k]) => k !== 'M');
  const max = Math.max(1, ...hit.map(([, v]) => v));
  const R = { bull: 6.35, obull: 15.9, tIn: 99, tOut: 107, dIn: 162, dOut: 170, num: 186 };
  const pt = (r, a) => `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`;
  const arc = (r1, r2, a1, a2) => `M${pt(r1, a1)} L${pt(r2, a1)} A${r2},${r2} 0 0,1 ${pt(r2, a2)} L${pt(r1, a2)} A${r1},${r1} 0 0,0 ${pt(r1, a1)}Z`;
  const heat = v => v ? `rgba(227,52,43,${(0.18 + 0.82 * Math.pow(v / max, 0.65)).toFixed(3)})` : 'transparent';
  const tip = (k, v) => `onclick="toast('${segName(k)}: ${v || 0} Darts (${((v || 0) / total * 100).toFixed(1).replace('.', ',')} %)')"`;
  let base = '', over = '', nums = '';
  BOARD_ORDER.forEach((n, k) => {
    const a1 = (-90 - 9 + k * 18) * Math.PI / 180, a2 = a1 + 18 * Math.PI / 180, dark = k % 2 === 0;
    const ringCol = dark ? '#3a1c1c' : '#1d3326', sCol = dark ? '#1a1b1e' : '#2b2c30';
    const S = seg['S' + n] || 0, D = seg['D' + n] || 0, T = seg['T' + n] || 0;
    base += `<path d="${arc(R.obull, R.tIn, a1, a2)}" fill="${sCol}"/><path d="${arc(R.tOut, R.dIn, a1, a2)}" fill="${sCol}"/>
      <path d="${arc(R.tIn, R.tOut, a1, a2)}" fill="${ringCol}"/><path d="${arc(R.dIn, R.dOut, a1, a2)}" fill="${ringCol}"/>`;
    over += `<path d="${arc(R.obull, R.tIn, a1, a2)}" fill="${heat(S)}" ${tip('S' + n, S)}/><path d="${arc(R.tOut, R.dIn, a1, a2)}" fill="${heat(S)}" ${tip('S' + n, S)}/>
      <path d="${arc(R.tIn, R.tOut, a1, a2)}" fill="${heat(T)}" ${tip('T' + n, T)}/><path d="${arc(R.dIn, R.dOut, a1, a2)}" fill="${heat(D)}" ${tip('D' + n, D)}/>`;
    const am = (a1 + a2) / 2;
    nums += `<text x="${(R.num * Math.cos(am)).toFixed(1)}" y="${(R.num * Math.sin(am)).toFixed(1)}" text-anchor="middle" dominant-baseline="central">${n}</text>`;
  });
  base += `<circle r="${R.obull}" fill="#1d3326"/><circle r="${R.bull}" fill="#3a1c1c"/>`;
  over += `<circle r="${R.obull}" fill="${heat(seg.SB || 0)}" ${tip('SB', seg.SB)}/><circle r="${R.bull}" fill="${heat(seg.DB || 0)}" ${tip('DB', seg.DB)}/>`;
  return `<svg class="heatboard" width="${size}" height="${size}" viewBox="-200 -200 400 400"><circle r="200" fill="#0b0c0e"/>${base}${over}
    <g class="hb-lines" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="1"><circle r="${R.tIn}"/><circle r="${R.tOut}"/><circle r="${R.dIn}"/><circle r="${R.dOut}"/></g>
    <g class="hb-num">${nums}</g></svg>`;
}
function heatSectionHTML(seg, opts = {}) {
  seg = seg || {};
  const total = Object.values(seg).reduce((a, b) => a + b, 0);
  if (total < 9) return `${opts.title === false ? '' : '<div class="sec">Trefferbild</div>'}<p class="hint">Noch zu wenige Darts. Das Trefferbild entsteht, wenn du Darts einzeln eingibst – im X01 über „Einzeldarts“, in Cricket und in den Partyspielen automatisch.</p>`;
  const top = Object.entries(seg).filter(([k]) => k !== 'M').sort((a, b) => b[1] - a[1]).slice(0, 6);
  const by = f => Object.entries(seg).filter(([k]) => f(k)).reduce((a, [, v]) => a + v, 0);
  const tr = by(k => k[0] === 'T'), db = by(k => k[0] === 'D' || k === 'DB'), miss = seg.M || 0;
  return `${opts.title === false ? '' : '<div class="sec">Trefferbild</div>'}
    <div class="heatwrap">${boardHeatSVG(seg)}</div>
    <p class="hint center">Je kräftiger das Rot, desto öfter landet dort ein Dart. Tippe auf ein Feld für die genaue Zahl.</p>
    <div class="statline"><div><b>${total}</b><span>Darts</span></div><div><b>${pct(tr, total)}</b><span>Triple</span></div><div><b>${pct(db, total)}</b><span>Doppel</span></div><div><b>${pct(miss, total)}</b><span>Daneben</span></div></div>
    <div class="sec">Häufigste Felder</div><div class="list">${top.map(([k, v]) => `<div class="li"><div class="nmc"><b>${segName(k)}</b></div><div class="hbar"><i style="width:${(v / top[0][1] * 100).toFixed(0)}%"></i></div><div class="val">${v}<small>${pct(v, total)}</small></div></div>`).join('')}</div>`;
}
function heatTabHTML(pid) {
  const src = heatSources(pid);
  const seg = heatSrc === 'all' ? segMerge(segMerge(segMerge({}, src.x01), src.cricket), src.party) : src[heatSrc];
  const n = o => Object.values(o).reduce((a, b) => a + b, 0);
  return `<div class="chips">${[['all', 'Alle', segMerge(segMerge(segMerge({}, src.x01), src.cricket), src.party)], ['x01', 'X01', src.x01], ['cricket', 'Cricket', src.cricket], ['party', 'Partyspiele', src.party]]
    .map(([k, t, o]) => `<button class="chip ${heatSrc === k ? 'on' : ''}" onclick="heatSrc='${k}';renderAppStats()">${t} <span class="mut">${n(o)}</span></button>`).join('')}</div>
    ${heatSectionHTML(seg, { title: false })}${camSpreadHTML(pid)}${replayListHTML()}`;
}

// die letzten Matches mit Kamera: Leg-Rückblick wieder öffnen
function replayListHTML() {
  const L = APP.replays || []; if (!L.length) return '';
  return `<div class="sec">Leg-Rückblick<span>Kamera</span></div><div class="list">${L.map((R, k) => `<button class="li" onclick="replayOpen(APP.replays[${k}])"><div class="nmc"><b>${esc(R.names.join(' – '))}</b><small>${fmtDT(R.at)} · ${R.legs.length} Leg${R.legs.length > 1 ? 's' : ''} mit Kamera</small></div><div class="val">${esc(R.score)}</div></button>`).join('')}</div>`;
}
/* ---------------- Streuung in Millimetern (Kamera-Erkennung) ---------------- */
let spreadAim = null;
// Zielpunkt eines Feldes in mm (Mitte = 0, y nach unten)
function aimPoint(aim) {
  if (aim === 'Bull') return [0, 0];
  const m = aim[0] === 'T' ? 3 : aim[0] === 'D' ? 2 : 1, n = +(m > 1 ? aim.slice(1) : aim), a = (-90 + BOARD.indexOf(n) * 18) * Math.PI / 180;
  const r = m === 3 ? (DB_R.t1 + DB_R.t2) / 2 : m === 2 ? (DB_R.d1 + DB_R.d2) / 2 : (DB_R.t2 + DB_R.d1) / 2;
  return [r * Math.cos(a), r * Math.sin(a)];
}
function camSpreadHTML(pid) {
  const L = (APP.camHits && APP.camHits[pid]) || [];
  const head = '<div class="sec">Streuung in Millimetern<span>Kamera</span></div>';
  if (L.length < 5) return head + '<p class="hint">Spielst du mit Kamera-Erkennung, misst die App hier, wie weit deine Darts neben dem Ziel landen – auf den Millimeter. Gezählt werden Trainings mit festem Ziel (Doppel, Triple, Bull, T20) und deine Darts beim Checken im Match.</p>';
  const cnt = {}; for (const [a] of L) cnt[a] = (cnt[a] || 0) + 1;
  const dbl = L.filter(x => x[0][0] === 'D');
  const opts = [...(dbl.length >= 5 ? [['dbl', 'Alle Doppel', dbl.length]] : []), ...Object.entries(cnt).filter(([, n]) => n >= 5).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([a, n]) => [a, a === 'Bull' ? 'Bull' : a, n])];
  if (!opts.length) return head + `<p class="hint">${L.length} Darts gemessen – ab 5 Darts auf dasselbe Ziel erscheint hier deine Streuung.</p>`;
  if (!opts.some(o => o[0] === spreadAim)) spreadAim = opts[0][0];
  // alle Doppel übereinanderlegen: jedes um die Board-Mitte auf die D20 gedreht
  const all = spreadAim === 'dbl', show = all ? 'D20' : spreadAim, [ax, ay] = aimPoint(show);
  const pts = (all ? dbl : L.filter(x => x[0] === spreadAim)).map(([a, x, y]) => {
    if (!all) return [x, y, a];
    const [px, py] = aimPoint(a), rot = Math.atan2(ay, ax) - Math.atan2(py, px), c = Math.cos(rot), s_ = Math.sin(rot);
    return [x * c - y * s_, x * s_ + y * c, a];
  });
  const isHit = ([x, y]) => { const g = boardSegAt(x, y); return show === 'Bull' ? g.n === 25 && g.m === 2 : g.m > 0 && segLabel(g) === show; };
  const n = pts.length, hit = pts.filter(isHit).length;
  const dist = pts.map(([x, y]) => Math.hypot(x - ax, y - ay)).sort((a, b) => a - b);
  const mx = pts.reduce((a, p) => a + p[0], 0) / n - ax, my = pts.reduce((a, p) => a + p[1], 0) / n - ay;
  const med = dist[n >> 1], r80 = dist[Math.min(n - 1, Math.floor(n * .8))];
  // Tendenz in Worten: beim Bull und bei einzelnen Feldern links/rechts/hoch/tief, bei allen Doppeln außen/innen
  const words = [];
  if (show === 'Bull' || !all) {
    if (Math.abs(mx) >= 2) words.push(`${Math.round(Math.abs(mx))} mm ${mx > 0 ? 'rechts' : 'links'}`);
    if (Math.abs(my) >= 2) words.push(`${Math.round(Math.abs(my))} mm ${my > 0 ? 'tief' : 'hoch'}`);
  } else {
    const ur = [ax / Math.hypot(ax, ay), ay / Math.hypot(ax, ay)], rad = mx * ur[0] + my * ur[1], tan = -mx * ur[1] + my * ur[0];
    if (Math.abs(rad) >= 2) words.push(`${Math.round(Math.abs(rad))} mm ${rad > 0 ? 'zu weit außen' : 'zu weit innen'}`);
    if (Math.abs(tan) >= 2) words.push(`${Math.round(Math.abs(tan))} mm ${tan > 0 ? 'im Uhrzeigersinn' : 'gegen den Uhrzeigersinn'}`);
  }
  const V = 46, dots = pts.slice(-150).map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.6" class="sp-d"/>`).join('');
  const svg = `<svg class="spreadboard" viewBox="${(ax - V).toFixed(1)} ${(ay - V).toFixed(1)} ${2 * V} ${2 * V}" aria-hidden="true">${boardBase()}
    <circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="${r80.toFixed(1)}" class="sp-r"/>${dots}
    <path d="M${(ax - 3).toFixed(1)} ${ay.toFixed(1)}h6M${ax.toFixed(1)} ${(ay - 3).toFixed(1)}v6" class="sp-x"/>
    <circle cx="${(ax + mx).toFixed(1)}" cy="${(ay + my).toFixed(1)}" r="2.4" class="sp-m"/></svg>`;
  return head + `<div class="chips">${opts.map(([k, t, c]) => `<button class="chip ${spreadAim === k ? 'on' : ''}" onclick="spreadAim='${k}';renderAppStats()">${t} <span class="mut">${c}</span></button>`).join('')}</div>
    <div class="spreadwrap">${svg}</div>
    <p class="hint center">${all ? 'Alle Doppel übereinandergelegt (auf der D20 gezeigt). ' : ''}Kreuz = Ziel, gelber Punkt = deine Mitte, Kreis = 8 von 10 Darts.</p>
    <div class="statline"><div><b>${n}</b><span>Darts</span></div><div><b>${pct(hit, n)}</b><span>getroffen</span></div><div><b>${Math.round(med)} mm</b><span>Ø daneben</span></div><div><b>${Math.round(r80)} mm</b><span>8 von 10</span></div></div>
    <p class="hint">${words.length ? `Tendenz: im Schnitt <b>${words.join(', ')}</b>.` : 'Keine klare Tendenz – deine Darts streuen gleichmäßig ums Ziel.'}</p>
    ${spreadTrainHTML(pid)}`;
}
// Abweichung von einem Doppel in Worten: außen/innen und Richtung Nachbarfeld (dx, dy in mm)
function dblMissText(aim, dx, dy, min = [2, 4]) {
  const [ax, ay] = aimPoint(aim), L = Math.hypot(ax, ay), ur = [ax / L, ay / L];
  const rad = dx * ur[0] + dy * ur[1], tan = -dx * ur[1] + dy * ur[0], k = BOARD.indexOf(+aim.slice(1));
  const w = [];
  if (Math.abs(rad) >= min[0]) w.push(`${Math.round(Math.abs(rad))} mm ${rad > 0 ? 'außen' : 'innen'}`);
  if (Math.abs(tan) >= min[1]) w.push(`${Math.round(Math.abs(tan))} mm Richtung ${BOARD[(k + (tan > 0 ? 1 : 19)) % 20]}`);
  return w.join(', ');
}
// je Doppel: Trefferquote, Abstand und Tendenz (außen/innen, Richtung Nachbarfeld)
function spreadDoubles(pid) {
  const L = ((APP.camHits && APP.camHits[pid]) || []).filter(x => x[0][0] === 'D'), by = {};
  for (const [a, x, y] of L) (by[a] = by[a] || []).push([x, y]);
  return Object.entries(by).filter(([, P]) => P.length >= 4).map(([a, P]) => {
    const [ax, ay] = aimPoint(a), n = P.length, ur = [ax / Math.hypot(ax, ay), ay / Math.hypot(ax, ay)];
    const hit = P.filter(([x, y]) => { const g = boardSegAt(x, y); return g.m === 2 && 'D' + g.n === a; }).length;
    const med = P.map(([x, y]) => Math.hypot(x - ax, y - ay)).sort((p, q) => p - q)[n >> 1];
    const rad = P.reduce((s_, [x, y]) => s_ + (x - ax) * ur[0] + (y - ay) * ur[1], 0) / n, tan = P.reduce((s_, [x, y]) => s_ + (-(x - ax) * ur[1] + (y - ay) * ur[0]), 0) / n;
    const k = BOARD.indexOf(+a.slice(1));
    const tip = [Math.abs(rad) >= 2 ? `du landest im Schnitt ${Math.round(Math.abs(rad))} mm ${rad > 0 ? 'außen – etwas weiter innen zielen' : 'innen – etwas weiter außen zielen'}` : '',
      Math.abs(tan) >= 3 ? `${Math.round(Math.abs(tan))} mm Richtung ${BOARD[(k + (tan > 0 ? 1 : 19)) % 20]}` : ''].filter(Boolean).join(', ');
    return { a, d: +a.slice(1), n, hit, q: hit / n, med, rad, tan, tip };
  }).sort((p, q) => p.q - q.q || q.med - p.med);
}
function spreadTrainHTML(pid) {
  const D = spreadDoubles(pid); if (!D.length) return '';
  const weak = D.slice(0, 4);
  return `<div class="sec">Dein Doppel-Training</div>
    <div class="list sp-train">${weak.map(x => `<div class="li"><div class="nmc"><b>${x.a}</b><small>${x.tip ? esc(x.tip[0].toUpperCase() + x.tip.slice(1)) : 'keine klare Tendenz'}</small></div><div class="val">${pct(x.hit, x.n)}<small>${x.n} Darts</small></div></div>`).join('')}</div>
    <button class="btn primary block" style="margin-top:10px" onclick="spreadTraining(${pid})">${ic('target', 18)} Training mit deinen schwächsten Doppeln</button>`;
}
// Doppel-Training aus der Streuung: die schwächsten Doppel je zweimal, mit Ziel-Tipp
function spreadTraining(pid) {
  const D = spreadDoubles(pid), pick = D.slice(0, 6).map(x => x.d);
  for (const d of [16, 20, 8, 10, 12, 18, 4, 6]) if (pick.length < 4 && !pick.includes(d)) pick.push(d);
  const tips = {}; for (const x of D) if (x.tip) tips[x.d] = x.tip;
  trainPid = pid; NAV = 'train';
  TR = { game: 'doubles', pid, darts: 0, log: [], list: [...pick, ...pick], idx: 0, hits: 0, per: {}, tips, focus: true };
  TRundo = []; tinp = '';
  renderTraining();
}

/* ---------------- Fortschritt ---------------- */
function isoWeek(t) {
  const d = new Date(t); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
  const w1 = new Date(d.getFullYear(), 0, 4);
  const wk = 1 + Math.round(((d - w1) / 86400000 - 3 + (w1.getDay() + 6) % 7) / 7);
  return { key: `${d.getFullYear()}-${String(wk).padStart(2, '0')}`, label: `KW ${wk}`, sub: String(d.getFullYear()) };
}
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
function periodOf(t, unit) {
  if (unit === 'week') return isoWeek(t);
  const d = new Date(t);
  return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: MONTHS[d.getMonth()], sub: String(d.getFullYear()) };
}
function progressData(pid, unit) {
  const ps = pStats(pid), map = new Map();
  const get = t => { const p = periodOf(t, unit); if (!map.has(p.key)) map.set(p.key, { ...p, m: 0, w: 0, sum: 0, best: 0, f9: 0, f9n: 0, coH: 0, coA: 0, tr: 0, mpr: [] }); return map.get(p.key); };
  for (const x of ps.avgs || []) {
    if (!x.at) continue;
    const g = get(x.at); g.m++; if (x.w) g.w++; g.sum += x.a; g.best = Math.max(g.best, x.a);
    if (x.f9) { g.f9 += x.f9; g.f9n++; }
    if (x.co) { g.coH += x.co[0]; g.coA += x.co[1]; }
  }
  for (const r of Object.values(APP.records[pid] || {})) for (const h of r.hist || []) if (h.at) get(h.at).tr++;
  for (const h of (ps.cricket && ps.cricket.hist) || []) if (h.at) get(h.at).mpr.push(h.a);
  return [...map.values()].sort((a, b) => a.key < b.key ? -1 : 1);
}
function progressTabHTML(pid) {
  const all = progressData(pid, progUnit), rows = all.slice(-12);
  const chips = `<div class="chips">${[['week', 'Wochen'], ['month', 'Monate']].map(([k, t]) => `<button class="chip ${progUnit === k ? 'on' : ''}" onclick="progUnit='${k}';renderAppStats()">${t}</button>`).join('')}</div>`;
  if (!rows.length) return chips + '<p class="hint">Noch keine Daten. Spiele X01-Matches oder Trainings – hier siehst du dann, wie sich dein Spiel Woche für Woche entwickelt.</p>';
  const withM = rows.filter(r => r.m);
  let trend = '';
  if (withM.length >= 2) {
    const half = Math.max(1, Math.floor(withM.length / 2));
    const avgOf = arr => arr.reduce((a, r) => a + r.sum, 0) / Math.max(1, arr.reduce((a, r) => a + r.m, 0));
    const a1 = avgOf(withM.slice(0, half)), a2 = avgOf(withM.slice(half)), d = a2 - a1;
    trend = `<div class="trendbox ${d >= 0 ? 'up' : 'down'}"><b>${d >= 0 ? '▲' : '▼'} ${f1(Math.abs(d))}</b><span>Average zuletzt ${f1(a2)} gegenüber ${f1(a1)} davor</span></div>`;
  }
  const mx = Math.max(10, ...withM.map(r => r.best)), W = 320, H = 150, bw = (W - 30) / rows.length;
  const bars = rows.map((r, i) => {
    const a = r.m ? r.sum / r.m : 0, h = a / mx * (H - 34), x = 26 + i * bw;
    return `<g>${r.m ? `<rect x="${(x + bw * 0.18).toFixed(1)}" y="${(H - 18 - h).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="var(--accent)"/>
      <text x="${(x + bw / 2).toFixed(1)}" y="${(H - 22 - h).toFixed(1)}" text-anchor="middle" class="cv">${Math.round(a)}</text>` : ''}
      <text x="${(x + bw / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle" class="cl">${r.label.replace('KW ', '')}</text></g>`;
  }).join('');
  const chart = `<svg class="progchart" viewBox="0 0 ${W} ${H}" width="100%"><line x1="24" x2="${W}" y1="${H - 18}" y2="${H - 18}" stroke="var(--line)"/>
    <text x="0" y="12" class="cl">Ø</text>${bars}</svg>`;
  const list = rows.slice().reverse().map(r => `<div class="li"><div class="kw">${r.label.startsWith('KW') ? `KW<b>${r.label.slice(3)}</b>` : `${r.sub}<b>${r.label}</b>`}</div>
    <div class="nmc"><b>${r.m ? `Ø ${f1(r.sum / r.m)}` : 'Kein Match'}${r.f9n ? ` · First 9 ${f1(r.f9 / r.f9n)}` : ''}</b>
      <small>${r.m ? `${r.m} Match${r.m > 1 ? 'es' : ''} · ${r.w} ${r.w === 1 ? 'Sieg' : 'Siege'}` : ''}${r.coA ? ` · Checkout ${pct(r.coH, r.coA)}` : ''}${r.tr ? `${r.m ? ' · ' : ''}${r.tr} Training${r.tr > 1 ? 's' : ''}` : ''}${r.mpr.length ? ` · Cricket MPR ${(r.mpr.reduce((a, b) => a + b, 0) / r.mpr.length).toFixed(2)}` : ''}</small></div>
    <div class="val">${r.m ? f1(r.best) : '–'}<small>${r.m ? 'bestes Match' : r.sub}</small></div></div>`).join('');
  return chips + trend + `<div class="card">${chart}</div><div class="list">${list}</div>`;
}

/* ---------------- Training gegen Match ---------------- */
function lastVals(pid, game, n = 10) { const r = APP.records[pid]?.[game]; return r ? r.hist.slice(-n).map(h => h.v) : []; }
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
function tvmHTML(pid) {
  const ps = pStats(pid), C = ps.x01, recent = ps.avgs.slice(-10);
  const mAvg = mean(recent.map(x => x.a)), mF9 = mean(recent.filter(x => x.f9).map(x => x.f9));
  const tSc = mean(lastVals(pid, 'scoring')), tDb = mean(lastVals(pid, 'doubles'));
  const dd = Object.values(C.dd || {}), dAtt = dd.reduce((a, v) => a + v[0], 0), dHit = dd.reduce((a, v) => a + v[1], 0);
  const mDb = dAtt >= 10 ? dHit / dAtt * 100 : (C.coAtt >= 10 ? C.coHit / C.coAtt * 100 : null);
  const coBest = APP.records[pid]?.checkout?.best;
  const row = (t, tv, mv, fmt, hint) => {
    if (tv == null || mv == null) return `<div class="tvm"><div class="tvm-h"><b>${t}</b><span class="mut small">${tv == null ? 'Training fehlt' : 'Matchdaten fehlen'}</span></div><p class="hint">${hint}</p></div>`;
    const d = mv - tv, mx = Math.max(tv, mv) || 1;
    return `<div class="tvm"><div class="tvm-h"><b>${t}</b><span class="${d >= 0 ? 'green' : 'redt'}">${d >= 0 ? '+' : '−'}${fmt(Math.abs(d))} im Match</span></div>
      <div class="tvm-bar"><span>Training</span><i><em style="width:${(tv / mx * 100).toFixed(0)}%"></em></i><b>${fmt(tv)}</b></div>
      <div class="tvm-bar m"><span>Match</span><i><em style="width:${(mv / mx * 100).toFixed(0)}%"></em></i><b>${fmt(mv)}</b></div></div>`;
  };
  let verdict = '';
  if (tSc != null && mAvg != null) {
    const d = mAvg - tSc;
    verdict = d < -6 ? `Im Match wirfst du ${f1(-d)} Punkte weniger als im Training. Das ist typisch für Druck – spiele mehr Matches gegen Bots auf deinem Niveau und trainiere auch mal mit Zeitdruck.`
      : d > 4 ? 'Im Match spielst du sogar besser als im Training – du brauchst offenbar den Wettkampf. Mach das Training kürzer und intensiver.'
        : 'Training und Match liegen nah beieinander – deine Form ist stabil.';
  }
  return `<div class="sec">Training gegen Match <span>letzte 10</span></div><div class="card">
    ${row('Scoring-Average', tSc, mAvg, f1, 'Spiele das Training „Scoring“ und ein paar X01-Matches.')}
    ${row('Doppelquote', tDb, mDb, v => f1(v) + ' %', 'Spiele das „Doppel-Training“ und gib im Match Darts einzeln ein (oder erfasse Darts aufs Doppel).')}
    ${coBest != null && C.hiCo ? `<div class="tvm"><div class="tvm-h"><b>Höchstes Finish</b><span class="mut small">Training ${coBest} · Match ${C.hiCo}</span></div></div>` : ''}
    ${mF9 != null && mAvg != null ? `<div class="tvm"><div class="tvm-h"><b>First 9 im Match</b><span class="mut small">${f1(mF9)} zu ${f1(mAvg)} gesamt</span></div></div>` : ''}
    ${verdict ? `<p class="hint">${verdict}</p>` : ''}</div>`;
}

/* ---------------- Schwächen-Analyse ---------------- */
function weaknessList(pid) {
  const ps = pStats(pid), C = ps.x01, out = [];
  const lbl = n => +n === 25 ? 'Bull' : 'D' + n;
  const avg = C.darts ? C.points / C.darts * 3 : 0, f9 = C.f9d ? C.f9p / C.f9d * 3 : 0;
  // Doppel
  const rated = Object.entries(C.dd || {}).filter(([, v]) => v[0] >= 10).map(([n, v]) => ({ n, q: v[1] / v[0] * 100, a: v[0] })).sort((a, b) => b.q - a.q);
  if (rated.length >= 2) {
    const b = rated[0], w = rated[rated.length - 1];
    if (b.q - w.q >= 8) out.push({ t: 'weak', h: `Schwachstelle ${lbl(w.n)}`, x: `Auf ${lbl(b.n)} triffst du ${f1(b.q)} %, auf ${lbl(w.n)} nur ${f1(w.q)} % (${w.a} Versuche). Übe ${lbl(w.n)} gezielt – oder stell deine Wege auf ${lbl(b.n)} um.`, a: ['Doppel-Training', "trainSetup('doubles')"] });
    out.push({ t: 'good', h: `Stärke ${lbl(b.n)}`, x: `${lbl(b.n)} ist dein bestes Doppel (${f1(b.q)} %). Wenn du die Wahl hast, stell dir lieber diesen Rest.` });
  } else out.push({ t: 'info', h: 'Doppel noch unbekannt', x: 'Für die Doppel-Analyse braucht es mindestens 10 Würfe auf zwei verschiedene Doppel. Schalte im Match auf „Einzeldarts“.', a: ['Match starten', 'quickBot()'] });
  // Checkout im Verhältnis zum Scoring
  if (C.coAtt >= 20 && avg) {
    const co = C.coHit / C.coAtt * 100, exp = clamp(avg * 0.42 - 2, 8, 45);
    if (co < exp * 0.8) out.push({ t: 'weak', h: 'Checkout bremst dich', x: `Deine Checkout-Quote liegt bei ${f1(co)} %. Spieler mit deinem Average (${f1(avg)}) checken etwa ${Math.round(exp)} %. Hier liegen die meisten Punkte für dich.`, a: ['Checkout-Leiter', "trainSetup('checkout')"] });
    else if (co > exp * 1.2) out.push({ t: 'good', h: 'Starker Finisher', x: `Mit ${f1(co)} % Checkout liegst du klar über dem Schnitt für deinen Average (${Math.round(exp)} %). Mehr Scoring würde dich jetzt am weitesten bringen.`, a: ['Scoring-Training', "trainSetup('scoring')"] });
  }
  // First 9 gegen Gesamt
  if (C.matches >= 3 && f9 && avg) {
    const d = f9 - avg;
    if (d > 12) out.push({ t: 'weak', h: 'Ab der Mitte des Legs wird es zäh', x: `Deine ersten 9 Darts: Ø ${f1(f9)}, über das ganze Leg nur ${f1(avg)}. Die Darts zwischen 170 und dem Finish kosten dich viel – übe das Stellen auf ein gutes Doppel.`, a: ['Checkout-Leiter', "trainSetup('checkout')"] });
    else if (d < 4) out.push({ t: 'good', h: 'Gleichmäßig durchs Leg', x: `First 9 (${f1(f9)}) und Gesamt-Average (${f1(avg)}) liegen eng zusammen – du verlierst im Leg kaum Tempo.` });
  }
  // Triple-Quote beim Scoring
  const sc = C.sc || [0, 0, 0];
  if (sc[0] >= 30) {
    const tq = sc[1] / sc[0] * 100;
    out.push({ t: tq >= 18 ? 'good' : 'info', h: `Triple-Quote ${f1(tq)} %`, x: tq >= 18 ? `Beim Scoring triffst du bei ${f1(tq)} % der Darts ein Triple – stark.` : `Beim Scoring landet ${f1(tq)} % deiner Darts im Triple. Jedes Prozent mehr bringt etwa einen Punkt Average.`, a: tq >= 18 ? null : ['Scoring-Training', "trainSetup('scoring')"] });
  }
  // Streuung um die 20
  const seg = heatSources(pid).x01, s = k => seg[k] || 0;
  const n20 = s('S20') + s('T20') + s('D20'), left = s('S5') + s('T5') + s('D5'), right = s('S1') + s('T1') + s('D1');
  if (n20 >= 30 && left + right >= 12) {
    if (left > right * 1.6) out.push({ t: 'weak', h: 'Streuung nach links (5)', x: `Neben der 20 landen deine Darts deutlich öfter in der 5 (${left}) als in der 1 (${right}). Prüfe Stand und Ausrichtung – oft hilft es, minimal weiter rechts am Oche zu stehen.` });
    else if (right > left * 1.6) out.push({ t: 'weak', h: 'Streuung nach rechts (1)', x: `Neben der 20 landen deine Darts deutlich öfter in der 1 (${right}) als in der 5 (${left}). Prüfe Stand und Ausrichtung – oft hilft es, minimal weiter links am Oche zu stehen.` });
    else out.push({ t: 'good', h: 'Saubere Streuung um die 20', x: `Fehlwürfe verteilen sich gleichmäßig auf 5 (${left}) und 1 (${right}) – deine Linie stimmt.` });
  }
  const tot = Object.values(seg).reduce((a, b) => a + b, 0);
  if (tot >= 60 && s('M') / tot > 0.08) out.push({ t: 'weak', h: 'Viele Darts ohne Punkte', x: `${pct(s('M'), tot)} deiner Darts bringen keine Punkte. Mehr Sicherheit bringt hier sofort Average – zum Beispiel „Around the Clock“ für die Kontrolle.`, a: ['Around the Clock', "trainSetup('atc')"] });
  // Training vernachlässigt?
  const recs = APP.records[pid] || {};
  const never = Object.keys(TRAININGS).filter(k => !recs[k]);
  if (never.length && never.length < Object.keys(TRAININGS).length) out.push({ t: 'info', h: 'Noch nie trainiert', x: `${never.map(k => TRAININGS[k].name).join(', ')} – probiere es aus, damit die Analyse vollständiger wird.`, a: ['Training öffnen', `trainSetup('${never[0]}')`] });
  return out;
}
function weaknessTabHTML(pid) {
  const list = weaknessList(pid);
  const order = { weak: 0, info: 1, good: 2 };
  list.sort((a, b) => order[a.t] - order[b.t]);
  const cards = list.map(w => `<div class="wk ${w.t}"><div class="wk-h"><i>${w.t === 'weak' ? '!' : w.t === 'good' ? ic('check', 14) : 'i'}</i><b>${esc(w.h)}</b></div><p>${esc(w.x)}</p>
    ${w.a ? `<button class="btn sm" onclick="NAV='train';trainPid=${pid};${w.a[1]}">${esc(w.a[0])}</button>` : ''}</div>`).join('');
  return `<p class="hint nomt">Die Analyse wertet deine X01-Matches (mit Einzeldart-Eingabe am genauesten) und Trainings aus. Je mehr du spielst, desto treffender wird sie.</p>
    ${pressureHTML(pid)}${cards || '<p class="hint">Noch zu wenige Daten für eine Analyse.</p>'}${tvmHTML(pid)}`;
}
/* ---------------- Druck-Analyse: wie spielst du, wenn es zählt? ---------------- */
function pressureRows(pid) {
  const P = (pStats(pid).x01 || {}).pr || {}, rows = [];
  const avg = x => x && x[1] ? x[0] / x[1] : null, q = x => x && x[0] ? x[1] / x[0] * 100 : null;
  const base = avg(P.all);
  const sit = (k, h, x, min = 8) => { const a = avg(P[k]); if (a != null && P[k][1] >= min && base != null) rows.push({ h, x, v: a, b: base, d: a - base, n: P[k][1] + ' Aufn.', u: '' }); };
  if (P.md && P.md[0] >= 4 && P.ld && P.ld[0] >= 10) rows.push({ h: 'Matchdarts', x: 'Doppel, die das Match entscheiden', v: q(P.md), b: q(P.ld), d: (q(P.md) - q(P.ld)) / 2.5, n: `${P.md[1]}/${P.md[0]}`, u: ' %', quote: 1 });
  sit('dec', 'Entscheidungs-Leg', 'beide brauchen nur noch ein Leg');
  sit('of', 'Gegner steht auf Finish', 'du musst noch punkten');
  sit('ab', 'Nach 100+ vom Gegner', 'direkt nach seiner starken Aufnahme');
  if (P.late && P.late[1] >= 8 && P.early && P.early[1] >= 8) rows.push({ h: 'Nach 30 Minuten', x: 'lange Matches – lässt die Kraft nach?', v: avg(P.late), b: avg(P.early), d: avg(P.late) - avg(P.early), n: P.late[1] + ' Aufn.', u: '' });
  return rows;
}
function pressureHTML(pid) {
  const rows = pressureRows(pid);
  if (!rows.length) return `<div class="sec">Unter Druck</div><p class="hint nomt">Sobald du ein paar Matches gespielt hast, siehst du hier, wie du bei Matchdarts, im Entscheidungs-Leg, wenn der Gegner auf Finish steht oder spät im Match spielst.</p>`;
  const worst = rows.slice().sort((a, b) => a.d - b.d)[0], best = rows.slice().sort((a, b) => b.d - a.d)[0];
  const fmt = (r, v) => r.quote ? f1(v) + ' %' : f1(v);
  const tip = worst.d < -3 ? `Dein größter Einbruch: <b>${worst.h}</b> (${fmt(worst, worst.v)} statt ${fmt(worst, worst.b)}). ${({ Matchdarts: 'Übe Doppel mit Druck – z. B. „121 mit Leben“, wo jeder Fehlversuch ein Leben kostet.', 'Nach 30 Minuten': 'Mach in langen Matches bewusst kurze Pausen und trainiere öfter längere Einheiten.' })[worst.h] || 'Bleib bei deinem Rhythmus: gleiche Routine vor jedem Wurf, nicht schneller werden.'}`
    : best.d > 3 ? `Stark: <b>${best.h}</b> spielst du sogar besser als sonst.` : 'Du spielst unter Druck fast genauso wie sonst – sehr stabil.';
  return `<div class="sec">Unter Druck<span>X01</span></div>
    <div class="list prs">${rows.map(r => { const c = r.d <= -3 ? 'bad' : r.d >= 3 ? 'good' : ''; return `<div class="li"><div class="nmc"><b>${r.h}</b><small>${r.x} · ${r.n}</small></div><div class="val ${c}">${fmt(r, r.v)}<small>sonst ${fmt(r, r.b)}</small></div></div>`; }).join('')}</div>
    <p class="hint">${tip}</p>`;
}

/* ---------------- Reiter in der Statistik ---------------- */
function statsTabsHTML() {
  return `<div class="seg">${[['over', 'Überblick'], ['heat', 'Trefferbild'], ['prog', 'Fortschritt'], ['ana', 'Analyse']].map(([k, t]) => `<button class="${statsTab === k ? 'on' : ''}" onclick="statsTab='${k}';renderAppStats()">${t}</button>`).join('')}</div>`;
}
function statsTabBody(pid) {
  if (statsTab === 'heat') return heatTabHTML(pid);
  if (statsTab === 'prog') return progressTabHTML(pid);
  if (statsTab === 'ana') return weaknessTabHTML(pid);
  return null;
}
