/* ============================================================
   DARTS – Dartboard-Anzeige
   Zeichnet ein Board mit den Pfeilen einer Aufnahme.
   Bots: echte Würfe · Einzeldart-Eingabe: echte Würfe ·
   Score-Eingabe: plausible Darts werden geschätzt (60 → 20 20 20)
   ============================================================ */

// Maße wie am echten Board (mm): Bull, Single Bull, Triple, Double
const DB_R = { bull: 6.4, sb: 16, t1: 99, t2: 107, d1: 162, d2: 170 };
const boardOn = () => typeof setting !== 'function' || setting('board') !== false;

function bPolar(r, deg) { const a = deg * Math.PI / 180; return [+(r * Math.cos(a)).toFixed(1), +(r * Math.sin(a)).toFixed(1)]; }
function bWedge(r1, r2, a1, a2) {
  const [x1, y1] = bPolar(r1, a1), [x2, y2] = bPolar(r2, a1), [x3, y3] = bPolar(r2, a2), [x4, y4] = bPolar(r1, a2);
  return `M${x1} ${y1}L${x2} ${y2}A${r2} ${r2} 0 0 1 ${x3} ${y3}L${x4} ${y4}A${r1} ${r1} 0 0 0 ${x1} ${y1}Z`;
}
// statisches Board (einmal gebaut)
let BOARD_SVG_CACHE = null;
function boardBase() {
  if (BOARD_SVG_CACHE) return BOARD_SVG_CACHE;
  let h = `<circle r="198" fill="#141414"/>`;
  BOARD.forEach((n, i) => {
    const a1 = -99 + i * 18, a2 = a1 + 18, dark = i % 2 === 0;
    const s = dark ? '#1d1d1d' : '#efe3c4', ring = dark ? '#d63a2f' : '#23955a';
    h += `<path d="${bWedge(DB_R.sb, DB_R.t1, a1, a2)}" fill="${s}"/><path d="${bWedge(DB_R.t1, DB_R.t2, a1, a2)}" fill="${ring}"/>`
      + `<path d="${bWedge(DB_R.t2, DB_R.d1, a1, a2)}" fill="${s}"/><path d="${bWedge(DB_R.d1, DB_R.d2, a1, a2)}" fill="${ring}"/>`;
    const [x, y] = bPolar(184, a1 + 9);
    h += `<text x="${x}" y="${y}" class="bn">${n}</text>`;
  });
  h += `<circle r="${DB_R.sb}" fill="#23955a"/><circle r="${DB_R.bull}" fill="#d63a2f"/>`;
  // feine Drähte
  h += `<g fill="none" stroke="#9a9a9a" stroke-width=".7" opacity=".55">${[DB_R.sb, DB_R.t1, DB_R.t2, DB_R.d1, DB_R.d2].map(r => `<circle r="${r}"/>`).join('')}</g>`;
  return (BOARD_SVG_CACHE = h);
}

// Label ('T20', 'D16', '5', '25', 'Bull', '0') → Segment
function labelSeg(l) {
  if (l && typeof l === 'object') return l;
  l = String(l);
  if (l === 'Bull') return { m: 2, n: 25 };
  if (l === '25') return { m: 1, n: 25 };
  if (l === '0' || l === 'M') return { m: 0, n: 0 };
  const m = l[0] === 'T' ? 3 : l[0] === 'D' ? 2 : 1;
  return { m, n: +(m > 1 ? l.slice(1) : l) || 0 };
}

// gleichbleibender Zufall, damit Pfeile beim Neuzeichnen nicht springen
function bRand(seed) { let s = 0; for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) | 0; return () => { s = (s * 1103515245 + 12345) | 0; return ((s >>> 8) & 0xffff) / 0x10000; }; }
function dartPos(seg, seed, k = 1) {
  const rnd = bRand(seed), j = (a, b) => a + rnd() * (b - a);
  if (seg.n === 25) {
    const r = seg.m === 2 ? j(0, DB_R.bull - 1.5) : j(DB_R.bull + 2, DB_R.sb - 2);
    return bPolar(r, j(0, 360));
  }
  const idx = BOARD.indexOf(seg.n);
  const ang = idx < 0 ? j(0, 360) : -90 + idx * 18 + (k - 1) * 4.2 + j(-2.2, 2.2);
  let r;
  if (!seg.m) r = j(DB_R.d2 + 4, 190);
  else if (seg.m === 3) r = j(DB_R.t1 + 2, DB_R.t2 - 2);
  else if (seg.m === 2) r = j(DB_R.d1 + 2, DB_R.d2 - 2);
  else r = rnd() < 0.6 ? j(DB_R.t2 + 6, DB_R.d1 - 6) : j(DB_R.sb + 14, DB_R.t1 - 8);
  return bPolar(r, ang);
}
function dartSVG(x, y, cls, isNew, look) {
  const L = look || null;
  return `<g transform="translate(${x} ${y}) scale(1.9)"><g class="bdart ${cls || ''} ${isNew ? 'new' : ''}">
    <line x1="1" y1="1" x2="16" y2="22" class="sh"/>
    <line x1="0" y1="0" x2="15" y2="21" class="bo"/><line x1="0" y1="0" x2="15" y2="21" class="br"${L ? ` style="stroke:${L.b}"` : ''}/>
    <path d="M13 18 L26 22 L19 33 Z" class="fl"${L ? ` style="fill:${L.f1}"` : ''}/>${L ? `<path d="M13 18 L19.5 20 L16 27 Z" style="fill:${L.f2}"/>` : ''}
    <circle r="3.6" class="tip"/></g></g>`;
}
// Dart auf dem Board auswählen (Korrektur): Tipp auf die echte Stelle; cb(m, n, b) mit b = Stelle (1 = Außenkante Doppel)
let BOARDPICK = null;
function boardPick(title, d, cb) {
  BOARDPICK = cb;
  const pin = d && d.b ? dartSVG(d.b[0] * 170, d.b[1] * 170, 'fixold', false) : '';
  modal(`<span class="kicker">${esc(title)}</span><h2>${d && d.m ? segLabel(d) : 'Daneben'}</h2>
    <p class="mut small nomt">Tippe auf die Stelle, wo der Dart wirklich steckt.</p>
    <div class="fixboard" onclick="boardPickTap(event)"><svg class="dboard" viewBox="-200 -200 400 400">${boardBase()}${pin}</svg></div>
    <div class="row"><button class="btn" onclick="boardPickSet(0, 0, null)">Daneben / Bounce-out</button><button class="btn ghost" onclick="BOARDPICK=null;closeModal()">Abbrechen</button></div>`);
}
function boardPickTap(e) {
  const r = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * 400 - 200, y = (e.clientY - r.top) / r.height * 400 - 200, s = boardSegAt(x, y);
  boardPickSet(s.m, s.n, s.m ? [+(x / 170).toFixed(3), +(y / 170).toFixed(3)] : null);
}
function boardPickSet(m, n, b) {
  const cb = BOARDPICK; BOARDPICK = null; closeModal();
  if (cb) { sfx('tick'); cb(m, m ? n : 0, b); }
}
// Stelle auf dem Board (mm, Mitte = 0, y nach unten) → Segment
function boardSegAt(x, y) {
  const r = Math.hypot(x, y);
  if (r <= DB_R.bull) return { m: 2, n: 25 };
  if (r <= DB_R.sb) return { m: 1, n: 25 };
  if (r > DB_R.d2) return { m: 0, n: 0 };
  const deg = (Math.atan2(y, x) * 180 / Math.PI + 90 + 360) % 360, n = BOARD[Math.round(deg / 18) % 20];
  return { m: r >= DB_R.d1 ? 2 : r >= DB_R.t1 && r <= DB_R.t2 ? 3 : 1, n };
}
// darts: Labels oder Segmente; opts: {cls, newLast, seed, size, pos: genaue Stellen [x, y] (1 = Außenkante Doppel)}
function hitBoardSVG(darts, opts = {}) {
  const segs = (darts || []).map(labelSeg);
  const pins = segs.map((s, k) => { const p = opts.pos && opts.pos[k], [x, y] = p ? [p[0] * 170, p[1] * 170] : dartPos(s, (opts.seed || '') + ':' + k + ':' + segLabel(s), k); return dartSVG(x, y, opts.cls, opts.newLast && k === segs.length - 1, opts.look); }).join('');
  return `<svg class="dboard" viewBox="-200 -200 400 400" ${opts.size ? `width="${opts.size}" height="${opts.size}"` : ''} aria-hidden="true">${boardBase()}${pins}</svg>`;
}

/* ---------- Darts zu einer getippten Punktzahl schätzen ---------- */
let GUESS_SEGS = null;
function guessSegs() {
  if (GUESS_SEGS) return GUESS_SEGS;
  const dist = (a, b) => { const d = Math.abs(BOARD.indexOf(a) - BOARD.indexOf(b)); return Math.min(d, 20 - d); };
  const out = [{ m: 0, n: 20, c: 2.5, cl: 0 }];
  for (let n = 1; n <= 20; n++) {
    const d20 = dist(n, 20), d19 = dist(n, 19) + 1, d = Math.min(d20, d19), cl = d20 <= d19 ? 20 : 19;
    out.push({ m: 1, n, c: d * 0.8, cl });
    out.push({ m: 3, n, c: n === 20 ? 0 : n === 19 ? 1.5 : d + 1.5, cl });
    out.push({ m: 2, n, c: 4 + d * 0.3, cl });
  }
  out.push({ m: 1, n: 25, c: 2.5, cl: 0 }, { m: 2, n: 25, c: 3, cl: 0 });
  return (GUESS_SEGS = out);
}
// score: Punkte der Aufnahme; fin: ausgecheckt (mit dartsUsed Darts)
function guessDarts(score, fin, dartsUsed) {
  if (fin) {
    const du = dartsUsed || 3;
    for (let k = 1; k <= du; k++) {
      const r = checkoutRoute(score, k);
      if (r && r.length === k) {
        const last = r[r.length - 1];
        // übrige Darts gingen knapp am Doppel vorbei
        return [...Array(du - k).fill({ m: 0, n: last.n === 25 ? 0 : last.n }), ...r];
      }
    }
  }
  if (!score) return [{ m: 0, n: 0 }, { m: 0, n: 0 }, { m: 0, n: 0 }];
  const G = guessSegs();
  let best = null;
  for (let a = 0; a < G.length; a++) for (let b = a; b < G.length; b++) {
    const ab = segVal(G[a]) + segVal(G[b]);
    if (ab > score) continue;
    for (let c = b; c < G.length; c++) {
      if (ab + segVal(G[c]) !== score) continue;
      const tri = [G[a], G[b], G[c]];
      const cls = new Set(tri.map(s => s.cl).filter(Boolean));
      const cost = tri.reduce((s, x) => s + x.c, 0) + (cls.size > 1 ? 1.5 : 0);
      if (!best || cost < best.cost) best = { cost, tri };
    }
  }
  if (!best) return [];
  // Triples zuerst, Fehlwürfe zuletzt – so wirft man meistens
  return best.tri.slice().sort((x, y) => (y.m === 3) - (x.m === 3) || (x.m === 0) - (y.m === 0) || x.c - y.c).map(s => ({ m: s.m, n: s.n }));
}

/* ---------- Kurz-Einblendung nach einer eigenen Aufnahme ---------- */
function boardFlash(darts, title, cls, look, pos, ms = 1250) {
  if (!boardOn() || !darts || !darts.length) return false;
  let el = document.getElementById('bflash');
  if (!el) { el = document.createElement('div'); el.id = 'bflash'; document.body.appendChild(el); }
  el.innerHTML = `<div class="bf ${cls || ''}">${hitBoardSVG(darts, { cls, seed: Date.now(), newLast: false, look, pos })}
    <div class="bfl"><b>${esc(title)}</b><span>${darts.map(d => segLabel(labelSeg(d))).join(' · ')}</span></div></div>`;
  el.className = 'show';
  el.onclick = () => { el.className = ''; };
  clearTimeout(boardFlash._t);
  boardFlash._t = setTimeout(() => { el.className = ''; }, ms);
  return true;
}
