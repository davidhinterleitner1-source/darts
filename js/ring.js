/* =========================================================
   Ring-Kameras: gemeinsame Auswertung aller Kameras (nur Rechnen, kein Bildschirm, kein Kamerazugriff).
   0. Das Board suchen: rote und grüne Felder → Ringe → Lage der Kamera.
   1. Kamera-Modell: Lage im Raum, Brennweite, optische Mitte und Verzerrung jeder Kamera, bestimmt an rund 900 Kanten
      der Board-Drähte. Dabei wird das echte Board gleich mit vermessen (jeder Draht sitzt ein bisschen anders).
   2. Erkennung: vorher/nachher vergleichen, in jedem Bild Striche suchen, daraus EINE Dart-Gerade im Raum bilden, die in
      allen Kameras zugleich passt, und sie an den Kanten von Spitze und Barrel fein ausrichten. Wo sie das Board
      durchstößt, steckt der Dart – auch wenn die Spitze in einer Kamera verdeckt ist.
   3. Buch führen: welche Darts stecken, welcher ist neu, welcher wurde gezogen, ist gerade eine Hand im Bild.
   Board-Koordinaten: Radius 1 = 170 mm (Außenkante Doppel), x nach rechts, y nach unten, z in die Wand hinein.
   Ein Dart ragt also nach −z heraus; Höhen über dem Board stehen als positive Millimeter da.
   ========================================================= */
const RV_MM = 170;
const RV_NUM = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];   // im Uhrzeigersinn ab oben
const RV_DARK = [20, 18, 13, 10, 2, 3, 7, 8, 14, 12];
const rvIsDark = k => RV_DARK.includes(RV_NUM[((k % 20) + 20) % 20]);

/* ---------- Kamera-Modell ---------- */
// p = [Drehvektor x/y/z, Verschiebung x/y/z, Brennweite, Bildmitte x/y, Verzerrung k1/k2] bei Bildgröße w × h
function rvRot(a, b, c) {
  const th = Math.hypot(a, b, c); if (th < 1e-9) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const x = a / th, y = b / th, z = c / th, s = Math.sin(th), q = Math.cos(th), k = 1 - q;
  return [q + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, q + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, q + z * z * k];
}
function rvCam(p, w, h) {
  const R = rvRot(p[0], p[1], p[2]), t = [p[3], p[4], p[5]];
  return { p: p.slice(0, 11), w, h, R, t, f: p[6], cx: p[7], cy: p[8], k1: p[9], k2: p[10], s2: Math.pow(Math.max(w, h) / 2, 2),
    C: [0, 1, 2].map(i => -(R[i] * t[0] + R[3 + i] * t[1] + R[6 + i] * t[2])) };   // Ort der Kamera
}
// dieselbe Kamera bei anderer Bildgröße (z. B. 640 × 360 statt 1280 × 720)
function rvScaleP(p, k) { const q = p.slice(); q[6] *= k; q[7] *= k; q[8] *= k; return q; }
// Raumpunkt → Bildpunkt; o = [x, y, Tiefe]
function rvPr(c, X, Y, Z, o) {
  const R = c.R, z = R[6] * X + R[7] * Y + R[8] * Z + c.t[2], u = c.f * (R[0] * X + R[1] * Y + R[2] * Z + c.t[0]) / z, v = c.f * (R[3] * X + R[4] * Y + R[5] * Z + c.t[1]) / z;
  const r2 = (u * u + v * v) / c.s2, q = 1 + c.k1 * r2 + c.k2 * r2 * r2;
  o[0] = c.cx + u * q; o[1] = c.cy + v * q; o[2] = z; return o;
}
// Bildpunkt → Blickstrahl im Raum (Einheitsvektor)
function rvRay(c, px, py) {
  const x = px - c.cx, y = py - c.cy; let u = x, v = y;
  for (let k = 0; k < 40; k++) { const r2 = (u * u + v * v) / c.s2, q = 1 + c.k1 * r2 + c.k2 * r2 * r2, nu = x / q, nv = y / q; const d = Math.abs(nu - u) + Math.abs(nv - v); u = nu; v = nv; if (d < 1e-7) break; }
  u /= c.f; v /= c.f;
  const R = c.R, d = [R[0] * u + R[3] * v + R[6], R[1] * u + R[4] * v + R[7], R[2] * u + R[5] * v + R[8]], l = Math.hypot(d[0], d[1], d[2]);
  return [d[0] / l, d[1] / l, d[2] / l];
}
// Bildpunkt → Stelle auf dem Board (bzw. in der Höhe mm darüber)
function rvOnBoard(c, px, py, mm = 0) {
  const d = rvRay(c, px, py), z = -mm / RV_MM; if (Math.abs(d[2]) < 1e-6) return null;
  const s = (z - c.C[2]) / d[2]; return s > 0 ? [c.C[0] + s * d[0], c.C[1] + s * d[1]] : null;
}
// Lineares Gleichungssystem A·x = b (A wird verändert)
function rvSolve(A, b) {
  const n = b.length, x = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
    if (!(Math.abs(A[p][i]) > 1e-14)) return null;
    if (p !== i) { const t = A[i]; A[i] = A[p]; A[p] = t; const u = b[i]; b[i] = b[p]; b[p] = u; }
    for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; if (!f) continue; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; }
  }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = s / A[i][i]; }
  return x;
}
/* Startwerte aus der einfachen Kalibrierung (Homographie Board → entzerrtes Bild in 0…1, Verzerrung k1 um die Bildmitte) */
function rvFromH(h, k1, w, H) {
  const cx = w / 2, cy = H / 2, a = [0, 1, 2].map(i => h[i] * w - cx * h[6 + i]), b = [0, 1, 2].map(i => h[3 + i] * H - cy * h[6 + i]), c = [h[6], h[7], h[8]];
  const m = Math.max(w, H), cand = [-(a[0] * a[1] + b[0] * b[1]) / (c[0] * c[1]), (a[0] * a[0] + b[0] * b[0] - a[1] * a[1] - b[1] * b[1]) / (c[1] * c[1] - c[0] * c[0])].filter(x => isFinite(x) && x > 0).map(Math.sqrt).filter(f => f > .3 * m && f < 4 * m);
  const f = cand.length ? cand.reduce((x, y) => x + y) / cand.length : .55 * m;
  let r1 = [a[0] / f, b[0] / f, c[0]], r2 = [a[1] / f, b[1] / f, c[1]], t = [a[2] / f, b[2] / f, c[2]];
  const k = (t[2] < 0 ? -1 : 1) * 2 / (Math.hypot(...r1) + Math.hypot(...r2));
  t = t.map(x => x * k); r1 = r1.map(x => x * k); r2 = r2.map(x => x * k);
  const n1 = Math.hypot(...r1); r1 = r1.map(x => x / n1); const d = r1[0] * r2[0] + r1[1] * r2[1] + r1[2] * r2[2]; r2 = r2.map((x, i) => x - d * r1[i]); const n2 = Math.hypot(...r2); r2 = r2.map(x => x / n2);
  const r3 = [r1[1] * r2[2] - r1[2] * r2[1], r1[2] * r2[0] - r1[0] * r2[2], r1[0] * r2[1] - r1[1] * r2[0]];
  const R = [r1[0], r2[0], r3[0], r1[1], r2[1], r3[1], r1[2], r2[2], r3[2]];
  return [...rvLog(R), ...t, f, cx, cy, Math.max(-.4, Math.min(.35, k1 || 0)), 0];
}
// Drehmatrix → Drehvektor
function rvLog(R) {
  const q = Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2)), th = Math.acos(q);
  if (th < 1e-7) return [0, 0, 0];
  if (Math.PI - th < 1e-4) {   // fast 180°: Achse aus der Diagonalen
    const x = Math.sqrt(Math.max(0, (R[0] + 1) / 2)), y = Math.sqrt(Math.max(0, (R[4] + 1) / 2)) * (R[1] + R[3] < 0 ? -1 : 1), z = Math.sqrt(Math.max(0, (R[8] + 1) / 2)) * (R[2] + R[6] < 0 ? -1 : 1), l = Math.hypot(x, y, z);
    return [x * th / l, y * th / l, z * th / l];
  }
  const s = th / (2 * Math.sin(th)); return [(R[7] - R[5]) * s, (R[2] - R[6]) * s, (R[3] - R[1]) * s];
}
// Board-Netz einer Kamera um deg weiterdrehen (Board-Punkt neu = Drehung · alt)
function rvTurnP(p, deg) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), R = rvRot(p[0], p[1], p[2]), q = p.slice();
  // R' = R · Rz(−a): das Feld, das vorher bei Winkel φ lag, liegt jetzt bei φ + a
  const M = [R[0] * c - R[1] * s, R[0] * s + R[1] * c, R[2], R[3] * c - R[4] * s, R[3] * s + R[4] * c, R[5], R[6] * c - R[7] * s, R[6] * s + R[7] * c, R[8]];
  const v = rvLog(M); q[0] = v[0]; q[1] = v[1]; q[2] = v[2]; return q;
}

/* ---------- Bilder ---------- */
// Bild = { w, h, d: RGB (3 Werte je Bildpunkt, Uint8 oder Float32) }
function rvSmp(I, x, y, o) {
  const xi = Math.floor(x), yi = Math.floor(y), w = I.w; if (xi < 0 || yi < 0 || xi >= w - 1 || yi >= I.h - 1) return false;
  const fx = x - xi, fy = y - yi, d = I.d, i = (yi * w + xi) * 3, j = i + w * 3, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy;
  o[0] = d[i] * a + d[i + 3] * b + d[j] * c + d[j + 3] * e; o[1] = d[i + 1] * a + d[i + 4] * b + d[j + 1] * c + d[j + 4] * e; o[2] = d[i + 2] * a + d[i + 5] * b + d[j + 2] * c + d[j + 5] * e; return true;
}

/* ---------- Kalibrieren: Kanten an den Drähten ---------- */
/* Jede Stelle ist der Rand einer Fläche an einem Draht. n zeigt vom Draht in die Fläche hinein, u am Draht entlang.
   D = dunkles Feld an einem radialen Draht, S = Drahtende außerhalb des Doppelrings, d… = dunkle Seite eines Ringdrahts,
   c… = Farbseite eines Ringdrahts. len = Mittelung entlang des Drahts (mm), inn = so weit innen liegt die reine Fläche. */
let rvFeatC = null;
function rvFeatures() {
  if (rvFeatC) return rvFeatC;
  const F = [];
  for (let k = 0; k < 20; k++) {
    const a = (k * 18 - 81) * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), tx = -uy, ty = ux, s = rvIsDark(k) ? -1 : 1;
    for (const r of [.2, .27, .34, .41, .48, .54, .66, .72, .78, .84, .9]) F.push({ t: 'D', k, g: 1 + k, r, x: r * ux, y: r * uy, nx: s * tx, ny: s * ty, ux, uy, len: 5, inn: Math.min(8, r * RV_MM * .12), w: 1 });
    for (const q of [-1, 1]) F.push({ t: 'S', k, g: 1 + k, r: 1.045, x: 1.045 * ux, y: 1.045 * uy, nx: q * tx, ny: q * ty, ux, uy, len: 3, inn: 8, w: .4 });
  }
  for (let i = 0; i < 180; i++) {
    const a = (i + .5) / 180 * 2 * Math.PI, deg = a * 180 / Math.PI + 90, dl = (((deg - 9) % 18) + 18) % 18; if (Math.min(dl, 18 - dl) < 3) continue;
    const k = Math.floor(((deg + 9) % 360) / 18), ux = Math.cos(a), uy = Math.sin(a), tx = -uy, ty = ux;
    const add = (t, r, g, q, len, inn, c, w) => F.push({ t, k, g, r, x: r * ux, y: r * uy, nx: q * ux, ny: q * uy, ux: tx, uy: ty, len, inn, c, w });
    add('c170', 1, 21, -1, 3, 4, 1, .35); add('c162', 162 / RV_MM, 22, 1, 3, 4, 1, .35); add('c107', 107 / RV_MM, 23, -1, 3, 4, 1, .35); add('c99', 99 / RV_MM, 24, 1, 3, 4, 1, .35);
    add('d170', 1, 21, 1, 3, 7, 0, 1);
    if (rvIsDark(k)) { add('d162', 162 / RV_MM, 22, -1, 3, 7, 0, 1); add('d107', 107 / RV_MM, 23, 1, 3, 7, 0, 1); add('d99', 99 / RV_MM, 24, -1, 3, 7, 0, 1); }
  }
  return (rvFeatC = F);
}
const rvO1 = [0, 0, 0], rvO2 = [0, 0, 0], rvV = [0, 0, 0], rvBuf = new Float32Array(400);
// Rand messen: aus der reinen Fläche Richtung Draht gehen, bis der Wert zur Hälfte umschlägt → Abstand vom Draht in mm
function rvEdge(I, c, f) {
  const st = .2, a0 = -4, N = Math.round((f.inn + 2 - a0) / st) + 1, g = rvBuf;
  for (let i = 0; i < N; i++) {
    const mm = (a0 + i * st) / RV_MM; let s = 0, n = 0;
    for (let l = -f.len; l <= f.len + .01; l += 1) {
      const m = l / RV_MM; rvPr(c, f.x + mm * f.nx + m * f.ux, f.y + mm * f.ny + m * f.uy, 0, rvO1);
      if (!rvSmp(I, rvO1[0] - .5, rvO1[1] - .5, rvV)) return null;
      s += f.c ? Math.max(rvV[0], rvV[1], rvV[2]) - Math.min(rvV[0], rvV[1], rvV[2]) : (rvV[0] + rvV[1] + rvV[2]) / 3; n++;
    }
    g[i] = s / n;
  }
  const at = mm => Math.max(0, Math.min(N - 1, Math.round((mm - a0) / st)));
  let inn, wire, i0 = 0;
  if (f.c) { inn = -1; for (let i = at(1); i <= at(f.inn + 1.5); i++) if (g[i] > inn) { inn = g[i]; i0 = i; } wire = 1e9; for (let i = at(-3); i < i0; i++) if (g[i] < wire) wire = g[i]; if (inn - wire < 40) return null; }
  else { inn = 1e9; for (let i = at(Math.min(3, f.inn * .6)); i <= at(f.inn); i++) if (g[i] < inn) { inn = g[i]; i0 = i; } wire = -1; for (let i = at(-2.5); i < i0; i++) if (g[i] > wire) wire = g[i]; if (wire - inn < 40) return null; }
  const mid = (inn + wire) / 2, sg = inn > wire ? 1 : -1;
  for (let i = i0; i > 0; i--) if ((g[i] - mid) * sg >= 0 && (g[i - 1] - mid) * sg < 0) { const mm = a0 + (i - 1 + (mid - g[i - 1]) / (g[i] - g[i - 1])) * st; return Math.abs(mm) < 6 ? mm : null; }
  return null;
}
// alle Kanten einer Kamera messen → Bildpunkte mit Normalenrichtung
function rvMeasure(I, c) {
  const out = [];
  for (const f of rvFeatures()) {
    const e = rvEdge(I, c, f); if (e == null) continue;
    // Abweichungen zählen nur quer zum Draht, wie er im Bild verläuft (schräg gesehen steht die Board-Normale nicht senkrecht darauf)
    const m = e / RV_MM, d = .5 / RV_MM, x = f.x + m * f.nx, y = f.y + m * f.ny;
    rvPr(c, x + d * f.ux, y + d * f.uy, 0, rvO1); rvPr(c, x - d * f.ux, y - d * f.uy, 0, rvO2); let nx = rvO1[1] - rvO2[1], ny = rvO2[0] - rvO1[0]; const lt = Math.hypot(nx, ny); if (!(lt > .02)) continue; nx /= lt; ny /= lt;
    rvPr(c, x, y, 0, rvO1); rvPr(c, x + d * f.nx, y + d * f.ny, 0, rvO2); let l = (rvO2[0] - rvO1[0]) * nx + (rvO2[1] - rvO1[1]) * ny; if (l < 0) { l = -l; nx = -nx; ny = -ny; } if (!(l > .05)) continue;
    out.push({ f, qx: rvO1[0], qy: rvO1[1], nx, ny, s: 2 * l, w: f.w });   // s = Bildpunkte je mm quer zum Draht
  }
  return out;
}
/* Abweichung (Bildpunkte) jeder gemessenen Kante vom Modell.
   x = 11 Kamerawerte + Überstrahlung der Drähte in Bildpunkten (dunkel: Grundwert und Verlauf übers Bild, Farbe: ebenso)
   g = [Drahthöhe mm, 20 Drähte: Verschiebung im Uhrzeigersinn mm, 4 Ringe: Abweichung des Radius mm,
        halbe Drahtbreite mm: gerade Drähte, Ringe] */
const RV_NX = 17, RV_NG = 27, RV_HW = .6;
const RV_EPS = [1e-5, 1e-5, 1e-5, 1e-5, 1e-5, 1e-5, .1, .1, .1, 1e-4, 1e-4, .01, .01, .01, .01, .01, .01];
function rvRes(x, g, O, w, h, out) {
  const c = rvCam(x, w, h), C = c.C, az = Math.abs(C[2]);
  for (let i = 0; i < O.length; i++) {
    const t = O[i], f = t.f; let fx = f.x, fy = f.y;
    if (f.g < 21) { const m = g[f.g] / RV_MM; fx -= f.uy * m; fy += f.ux * m; } else { const m = 1 + g[f.g] / (f.r * RV_MM); fx *= m; fy *= m; }
    const dx = fx - C[0], dy = fy - C[1], nv = (f.nx * dx + f.ny * dy) / az, u = (t.qx - w / 2) / w * 2, v = (t.qy - h / 2) / h * 2, o = f.c ? 14 : 11;
    const m = ((x[o] + x[o + 1] * u + x[o + 2] * v) / t.s + (nv > 0 ? g[0] * nv : 0) + g[f.g < 21 ? 25 : 26]) / RV_MM;
    rvPr(c, fx + m * f.nx, fy + m * f.ny, 0, rvO1);
    out[i] = (rvO1[0] - t.qx) * t.nx + (rvO1[1] - t.qy) * t.ny;
  }
  return out;
}
/* Kameras und Board gemeinsam ausgleichen. imgs/P0 je Kamera, alle Netze müssen schon gleich gedreht sein.
   Liefert { cams: [11 Werte], x: [17 Werte], g, rms: je Kamera mittlere Abweichung in px, n } oder null. */
function* rvCalibrateGen(imgs, P0, opt = {}) {
  const nc = imgs.length, N = RV_NX, big = nc * N + RV_NG, W = imgs.map(I => I.w), H = imgs.map(I => I.h);
  let X = P0.map(p => p.length >= N ? p.slice(0, N) : [...p.slice(0, 11), 1.2, 0, 0, 1.5, 0, 0]), g = opt.g && opt.g.length === RV_NG ? opt.g.slice() : [.6, ...new Array(24).fill(0), RV_HW, RV_HW];
  const pri = c => [[7, W[c] / 2, .05 * W[c]], [8, H[c] / 2, .1 * H[c]], [10, 0, .4], [12, 0, .3], [13, 0, .3], [15, 0, .3], [16, 0, .3]], sw = .5, sr = .8, sb = .4;
  const lx = .1, prior = (X, g) => {
    let s = 0; X.forEach((x, c) => { for (const [i, v, sd] of pri(c)) s += Math.pow((x[i] - v) / sd, 2); });
    let a = 0, b = 0; for (let i = 1; i < 21; i++) { s += Math.pow(g[i] / sw, 2); a += g[i]; } for (let i = 21; i < 25; i++) { s += Math.pow(g[i] / sr, 2); b += g[i]; } for (let i = 25; i < 27; i++) s += Math.pow((g[i] - RV_HW) / sb, 2);
    return lx * s + 40 * (a * a + b * b);
  };
  let O = null, R = null;
  const outer = opt.iter || 5;
  for (let it = 0; it < outer; it++) {
    O = imgs.map((I, c) => rvMeasure(I, rvCam(X[c], W[c], H[c])));
    if (O.some(o => o.length < 150)) return null;
    let lam = 1e-3;
    const buf = O.map(o => new Float64Array(o.length));
    const cost = (X, g, sc) => { let s = 0; for (let c = 0; c < nc; c++) { const r = rvRes(X[c], g, O[c], W[c], H[c], buf[c]); for (let i = 0; i < r.length; i++) s += O[c][i].w * sc * sc * Math.log(1 + r[i] * r[i] / sc / sc); } return s + prior(X, g); };
    for (let k = 0; k < 8; k++) {
      R = X.map((x, c) => rvRes(x, g, O[c], W[c], H[c], new Float64Array(O[c].length)));
      const all = []; R.forEach(r => { for (const v of r) all.push(Math.abs(v)); }); all.sort((a, b) => a - b);
      const sc = Math.max(.12, 1.5 * all[all.length >> 1]), c0 = cost(X, g, sc);
      const A = Array.from({ length: big }, () => new Float64Array(big)), b = new Float64Array(big);
      for (let c = 0; c < nc; c++) {
        const o = O[c], r0 = R[c], J = [];
        for (let i = 0; i < N; i++) { const x = X[c].slice(); x[i] += RV_EPS[i]; const r = rvRes(x, g, o, W[c], H[c], new Float64Array(o.length)); for (let q = 0; q < r.length; q++) r[q] = (r[q] - r0[q]) / RV_EPS[i]; J.push(r); }
        // Board-Werte: jede Kante hängt nur an Drahthöhe, Drahtbreite und an ihrem eigenen Draht – darum reichen drei Ableitungen
        const dg = (a, b) => { const y = g.slice(); for (let i = a; i < b; i++) y[i] += .01; const r = rvRes(X[c], y, o, W[c], H[c], new Float64Array(o.length)); for (let q = 0; q < r.length; q++) r[q] = (r[q] - r0[q]) / .01; return r; }, jh = dg(0, 1), jd = dg(1, 25), jb = dg(25, 27);
        const ix = []; for (let i = 0; i < N; i++) ix.push(c * N + i); ix.push(nc * N, 0, 0); const v = new Float64Array(N + 3);
        for (let q = 0; q < o.length; q++) {
          const r = r0[q], wt = o[q].w / (1 + r * r / sc / sc); for (let i = 0; i < N; i++) v[i] = J[i][q];
          v[N] = jh[q]; v[N + 1] = jd[q]; v[N + 2] = jb[q]; const w = o[q].f.g; ix[N + 1] = nc * N + w; ix[N + 2] = nc * N + (w < 21 ? 25 : 26);
          for (let i = 0; i < N + 3; i++) { const wj = wt * v[i]; if (!wj) continue; b[ix[i]] -= wj * r; const Ai = A[ix[i]]; for (let j = 0; j < N + 3; j++) Ai[ix[j]] += wj * v[j]; }
        }
        for (const [i, m, sd] of pri(c)) { const j = c * N + i; A[j][j] += lx / sd / sd; b[j] += lx * (m - X[c][i]) / sd / sd; }
      }
      const o = nc * N; let sa = 0, sc4 = 0;
      for (let i = 1; i < 21; i++) { A[o + i][o + i] += lx / sw / sw; b[o + i] -= lx * g[i] / sw / sw; sa += g[i]; } for (let i = 21; i < 25; i++) { A[o + i][o + i] += lx / sr / sr; b[o + i] -= lx * g[i] / sr / sr; sc4 += g[i]; } for (let i = 25; i < 27; i++) { A[o + i][o + i] += lx / sb / sb; b[o + i] += lx * (RV_HW - g[i]) / sb / sb; }
      for (let i = 1; i < 21; i++) { b[o + i] -= 40 * sa; for (let j = 1; j < 21; j++) A[o + i][o + j] += 40; } for (let i = 21; i < 25; i++) { b[o + i] -= 40 * sc4; for (let j = 21; j < 25; j++) A[o + i][o + j] += 40; }
      let ok = false, c1 = c0;
      for (let t = 0; t < 7; t++) {
        const M = A.map((r, i) => { const q = Array.from(r); q[i] = q[i] * (1 + lam) + 1e-12; return q; }), d = rvSolve(M, Array.from(b));
        if (d) { const Y = X.map((x, c) => x.map((v, i) => v + d[c * N + i])), s = g.map((v, i) => v + d[nc * N + i]); c1 = cost(Y, s, sc); if (c1 < c0) { X = Y; g = s; lam = Math.max(1e-8, lam / 5); ok = true; break; } }
        lam *= 8;
      }
      if (!ok || c0 - c1 < 1e-4 * c0) break;
    }
    yield it / outer;
  }
  // Güte: nur die scharfen Hell-Dunkel-Kanten
  R = X.map((x, c) => rvRes(x, g, O[c], W[c], H[c], new Float64Array(O[c].length)));
  const rms = R.map((r, c) => { const a = []; r.forEach((v, i) => { if (!O[c][i].f.c) a.push(Math.abs(v)); }); a.sort((p, q) => p - q); return a[a.length >> 1] * 1.48; });
  const px = O.map(o => { const s = o.map(t => t.s).sort((a, b) => a - b); return s[s.length >> 1]; });
  return { x: X, g, rms, mm: rms.map((v, i) => v / px[i]), n: O.map(o => o.length) };
}
function rvCalibrate(imgs, P0, opt) { const G = rvCalibrateGen(imgs, P0, opt); let r; while (!(r = G.next()).done); return r.value; }
/* ---------- Das Board im Bild suchen ---------- */
/* Ohne Vorwissen: Doppel- und Triple-Felder sind abwechselnd rot und grün und liegen auf zwei Kreisen um dieselbe Mitte.
   1. Ellipsen suchen, auf denen viele farbige Stellen abwechselnd rot und grün liegen. 2. Aus jeder Ellipse die Lage der Kamera
   ausrechnen (für mehrere Brennweiten; es gibt immer zwei Lösungen). 3. Die Kamera so nachstellen, dass alle farbigen Bildpunkte
   auf den Ringen und am Bull liegen, dann so drehen, dass Rot und Grün stimmen. 4. Prüfen, ob die Felder wirklich da sind. */
// 1 = Rot, 2 = Grün, 0 = sonst
function rvHue(r, g, b) {
  const mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b), s = mx - mn; if (s < 32 || mx < 40) return 0;
  if (mx === r) { const h = 60 * (g - b) / s; return h > -34 && h < 26 && s > .35 * mx ? 1 : 0; }
  if (mx === g) { const h = 120 + 60 * (b - r) / s; return h > 72 && h < 180 && s > .22 * mx ? 2 : 0; }
  return 0;
}
// Ellipse durch Punkte [x, y] → [a, b, c, d, e, f]: a·x² + b·xy + c·y² + d·x + e·y + f = 0
function rvEllipse(P) {
  let mx = 0, my = 0, s = 0; for (const p of P) { mx += p.x; my += p.y; } mx /= P.length; my /= P.length; for (const p of P) s += Math.hypot(p.x - mx, p.y - my); s = P.length / s;
  const A = Array.from({ length: 5 }, () => new Array(5).fill(0)), b = new Array(5).fill(0), v = [0, 0, 0, 0, 0];
  for (const p of P) { const x = (p.x - mx) * s, y = (p.y - my) * s; v[0] = x * x; v[1] = x * y; v[2] = y * y; v[3] = x; v[4] = y; for (let i = 0; i < 5; i++) { b[i] += v[i]; for (let j = 0; j < 5; j++) A[i][j] += v[i] * v[j]; } }
  const q = rvSolve(A, b); if (!q || q[1] * q[1] - 4 * q[0] * q[2] >= 0) return null;
  const a = q[0] * s * s, B = q[1] * s * s, c = q[2] * s * s, d = q[3] * s - 2 * a * mx - B * my, e = q[4] * s - 2 * c * my - B * mx;
  return [a, B, c, d, e, a * mx * mx + B * mx * my + c * my * my - q[3] * s * mx - q[4] * s * my - 1];
}
const rvEllDist = (E, x, y) => Math.abs(E[0] * x * x + E[1] * x * y + E[2] * y * y + E[3] * x + E[4] * y + E[5]) / (Math.hypot(2 * E[0] * x + E[1] * y + E[3], E[1] * x + 2 * E[2] * y + E[4]) + 1e-12);
// Eigenwerte einer symmetrischen 3×3-Matrix (Jacobi) → [Wert, Vektor], absteigend
function rvEigen(M) {
  const A = M.map(r => r.slice()), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 0; k < 30; k++) {
    let p = 0, q = 1; for (const [i, j] of [[0, 2], [1, 2]]) if (Math.abs(A[i][j]) > Math.abs(A[p][q])) { p = i; q = j; } if (Math.abs(A[p][q]) < 1e-15) break;
    const t = .5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(t), s = Math.sin(t);
    for (let i = 0; i < 3; i++) { const a = A[i][p], b = A[i][q]; A[i][p] = c * a - s * b; A[i][q] = s * a + c * b; }
    for (let i = 0; i < 3; i++) { const a = A[p][i], b = A[q][i]; A[p][i] = c * a - s * b; A[q][i] = s * a + c * b; }
    for (let i = 0; i < 3; i++) { const a = V[i][p], b = V[i][q]; V[i][p] = c * a - s * b; V[i][q] = s * a + c * b; }
  }
  return [0, 1, 2].map(i => [A[i][i], [V[0][i], V[1][i], V[2][i]]]).sort((a, b) => b[0] - a[0]);
}
/* Lage der Kamera aus dem Bild eines Kreises (Radius rad um die Board-Mitte) bei bekannter Brennweite: der Sehkegel wird von zwei
   Ebenen-Scharen in Kreisen geschnitten → zwei Lösungen, je 11 Kamerawerte. */
function rvFromEllipse(E, rad, f, cx, cy) {
  const [a, b, c, d, e, g] = E, Q = [[a * f * f, b / 2 * f * f, (a * cx + b / 2 * cy + d / 2) * f], [0, c * f * f, (b / 2 * cx + c * cy + e / 2) * f], [0, 0, a * cx * cx + b * cx * cy + c * cy * cy + d * cx + e * cy + g]];
  Q[1][0] = Q[0][1]; Q[2][0] = Q[0][2]; Q[2][1] = Q[1][2]; const n = Math.cbrt(Math.abs(Q[0][0] * Q[1][1])) || 1; let L = rvEigen(Q.map(r => r.map(v => v / n)));
  if (L[1][0] < 0) L = L.map(([v, u]) => [-v, u]).reverse(); const [[l1, e1], [l2], [l3, e3]] = L; if (!(l2 > 0 && l3 < 0)) return [];
  const A = Math.sqrt(Math.max(0, l1 - l2)), B = Math.sqrt(l2 - l3), N = Math.hypot(A, B), D = rad * l2 / Math.sqrt(-l1 * l3), out = [];
  for (const s of [1, -1]) {
    let m = [0, 1, 2].map(i => (A * e1[i] + s * B * e3[i]) / N), S = [0, 1, 2].map(i => -N * D / (2 * l2) * (A * e1[i] - s * B * e3[i])); const k = D - (m[0] * S[0] + m[1] * S[1] + m[2] * S[2]); let t = S.map((v, i) => v + k * m[i]);
    if (t[2] < 0) t = t.map(v => -v); if (m[0] * t[0] + m[1] * t[1] + m[2] * t[2] < 0) m = m.map(v => -v);   // z zeigt in die Wand, vom Betrachter weg
    let u = Math.abs(m[0]) < .9 ? [1 - m[0] * m[0], -m[0] * m[1], -m[0] * m[2]] : [-m[0] * m[1], 1 - m[1] * m[1], -m[1] * m[2]]; const l = Math.hypot(...u); u = u.map(v => v / l);
    const v = [m[1] * u[2] - m[2] * u[1], m[2] * u[0] - m[0] * u[2], m[0] * u[1] - m[1] * u[0]];
    out.push([...rvLog([u[0], v[0], m[0], u[1], v[1], m[1], u[2], v[2], m[2]]), ...t, f, cx, cy, 0, 0]);
  }
  return out;
}
const RV_RD = 166 / 170, RV_RT = 103 / 170;
/* Kamera an farbige Bildpunkte anpassen. P: { x, y, c } (c = 1 rot, 2 grün), col = auch Rot/Grün beachten (die Drehung stimmt schon ungefähr) */
function rvSnap(p, w, h, P, sc, its, col) {
  const ix = col ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0, 1, 2, 3, 4, 5, 6, 9], eps = [1e-4, 1e-4, 1e-4, 1e-4, 1e-4, 1e-4, .5, .5, .5, 1e-3], pri = { 6: [Math.log(.75), .4], 7: [w / 2, .02 * w], 8: [h / 2, .02 * w], 9: [.1, .15] }, a = [0, 0, 0], b = [0, 0, 0], e = [0, 0, 0];
  for (let it = 0; it < its; it++) {
    const c = rvCam(p, w, h), T = [], G = [];
    for (const q of P) {
      const o = rvOnBoard(c, q.x, q.y); if (!o) continue; const r = Math.hypot(o[0], o[1]); if (r > 1.35) continue;
      if (r < .3) { rvPr(c, 0, 0, 0, a); rvPr(c, .02, 0, 0, b); rvPr(c, 0, .02, 0, e); const ar = Math.abs((b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0])); T.push([0, 0, 1, 0, q.x, .15 / ar], [0, 0, 0, 1, q.y, .15 / ar]); continue; }
      const m = r > .79 ? RV_RD : RV_RT, ux = o[0] / r, uy = o[1] / r;
      rvPr(c, m * ux, m * uy, 0, a); rvPr(c, (m + .02) * ux, (m + .02) * uy, 0, b); rvPr(c, m * ux - .02 * uy, m * uy + .02 * ux, 0, e);
      const rx = b[0] - a[0], ry = b[1] - a[1], tx = e[0] - a[0], ty = e[1] - a[1], ar = Math.abs(rx * ty - ry * tx) + .05, lt = Math.hypot(tx, ty) || 1, nx = ty / lt, ny = -tx / lt;   // quer zum Ring
      T.push([m * ux, m * uy, nx, ny, nx * q.x + ny * q.y, 1 / ar]);
      if (col) { const g = Math.atan2(o[0], -o[1]) / Math.PI * 5, k = (Math.round(g - (q.c === 2 ? .5 : 0)) + (q.c === 2 ? .5 : 0)) * Math.PI / 5, X = r * Math.sin(k), Y = -r * Math.cos(k), lr = Math.hypot(rx, ry) || 1; let mx = ry / lr, my = -rx / lr; T.push([X, Y, mx, my, mx * q.x + my * q.y, .03 / ar]); }   // zur Mitte des nächsten Felds dieser Farbe
    }
    if (T.length < 60) return null;
    const run = (p, o) => { const c = rvCam(p, w, h); for (let i = 0; i < T.length; i++) { const t = T[i]; rvPr(c, t[0], t[1], 0, a); o[i] = a[0] * t[2] + a[1] * t[3] - t[4]; } return o; }, r = run(p, new Float64Array(T.length));
    const A = ix.map(() => new Array(ix.length).fill(0)), B = ix.map(() => 0), J = ix.map(i => { const y = p.slice(); y[i] += eps[i]; const o = run(y, new Float64Array(T.length)); for (let k = 0; k < o.length; k++) o[k] = (o[k] - r[k]) / eps[i]; return o; });
    let W = 0; for (let k = 0; k < T.length; k++) { const wt = T[k][5] / (1 + r[k] * r[k] / sc / sc); W += wt; for (let i = 0; i < ix.length; i++) { B[i] -= wt * J[i][k] * r[k]; for (let j = 0; j <= i; j++) A[i][j] += wt * J[i][k] * J[j][k]; } }
    for (let i = 0; i < ix.length; i++) { for (let j = i + 1; j < ix.length; j++) A[i][j] = A[j][i]; const z = pri[ix[i]]; if (z) { const f = ix[i] === 6, u = f ? Math.log(p[6] / w) : p[ix[i]], g = f ? 1 / p[6] : 1, q = .02 * W * 4 / z[1] / z[1]; A[i][i] += q * g * g; B[i] += q * g * (z[0] - u); } A[i][i] = A[i][i] * 1.003 + 1e-9 * W; }
    const d = rvSolve(A, B); if (!d) return null; const y = p.slice(); ix.forEach((i, k) => { y[i] += d[k]; }); if (!(y[6] > .25 * w && y[6] < 3 * w && y[5] > .1)) return null; y[9] = Math.max(-.5, Math.min(.5, y[9])); p = y;
  }
  return p;
}
// wie gut passen farbige Bildpunkte und Ringe zusammen (0…1)? cls = Farbklassen, k = Verkleinerung; col = Rot/Grün muss stimmen
function rvRings(p, w, h, cls, cw, ch, k, col) {
  const c = rvCam(p, w, h), a = [0, 0, 0]; let n = 0, ok = 0, no = 0, gap = 0, m = 0;
  for (let i = 0; i < 120; i++) { const w0 = (i + .5) * 3 * Math.PI / 180, s = Math.sin(w0), q = -Math.cos(w0), want = Math.floor((i * 3 + 1.5 + 9) / 18) % 2 ? 2 : 1, dl = (i * 3 + 1.5 + 9) % 18; if (col && (dl < 2 || dl > 16)) continue;
    for (const r of [RV_RD, RV_RT, .8, .4]) { rvPr(c, r * s, r * q, 0, a); const x = Math.floor(a[0] / k), y = Math.floor(a[1] / k); if (a[2] <= 0 || x < 1 || y < 1 || x >= cw - 1 || y >= ch - 1) { if (r > .9 || r === RV_RT) n++; continue; }
      const v = cls[y * cw + x], u = v || cls[y * cw + x - 1] || cls[y * cw + x + 1] || cls[(y - 1) * cw + x] || cls[(y + 1) * cw + x]; if (r === .8 || r === .4) { m++; if (v) gap++; continue; } n++; if (col ? u === want : u) ok++; else if (u) no++; } }
  return Math.max(0, (ok - no) / n - gap / m);
}
/* Board suchen → { p: 11 Kamerawerte (Drehung bis auf Vielfache von 36°), v: Güte 0…1 } oder null */
function rvSeek(I) {
  const w = I.w, h = I.h, d = I.d, k = w > 900 ? 2 : 1, cw = Math.floor(w / k), ch = Math.floor(h / k), cls = new Uint8Array(cw * ch), cs = Math.max(4, Math.round(cw / 110)), gw = Math.ceil(cw / cs), M = new Map(), pts = [];
  // Bild verkleinern; Helligkeit und Farbstich ausgleichen: die hellen Flächen sind bei richtigem Licht grau bis weiß
  const D = new Float32Array(cw * ch * 3), H = new Uint32Array(256), at = f => { let s = 0, i = 0; while (i < 255 && (s += H[i]) < f * cw * ch) i++; return i; }, G = [[], []];
  for (let y = 0, i = 0; y < ch; y++) for (let x = 0; x < cw; x++, i += 3) { for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) { const j = ((y * k + v) * w + x * k + u) * 3; D[i] += d[j]; D[i + 1] += d[j + 1]; D[i + 2] += d[j + 2]; } D[i] /= k * k; D[i + 1] /= k * k; D[i + 2] /= k * k; H[Math.max(0, Math.min(255, (D[i] + 2 * D[i + 1] + D[i + 2]) / 4)) | 0]++; }
  const h0 = at(.5), h1 = at(.97); for (let i = 0; i < D.length; i += 15) { const y = (D[i] + 2 * D[i + 1] + D[i + 2]) / 4; if (y >= h0 && y <= h1) { G[0].push(D[i] / (D[i + 1] + 1)); G[1].push(D[i + 2] / (D[i + 1] + 1)); } }
  const gain = Math.max(1, Math.min(5, 230 / (h1 + 1))), [kr, kb] = G.map(v => { v.sort((a, b) => a - b); return gain / Math.max(.6, Math.min(1.6, v[v.length >> 1] || 1)); });
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const o = (y * cw + x) * 3, c = rvHue(D[o] * kr, D[o + 1] * gain, D[o + 2] * kb); if (!c) continue;
    cls[y * cw + x] = c; const X = (x + .5) * k, Y = (y + .5) * k; pts.push({ x: X, y: Y, c }); const i = ((y / cs) | 0) * gw + ((x / cs) | 0); let t = M.get(i); if (!t) M.set(i, t = { n: 0, r: 0, x: 0, y: 0 }); t.n++; if (c === 1) t.r++; t.x += X; t.y += Y;
  }
  const L = []; for (const t of M.values()) if (t.n >= cs * cs * .08) L.push({ x: t.x / t.n, y: t.y / t.n, c: t.r * 2 >= t.n ? 1 : 2 }); if (L.length < 30) return null;
  let seed = 4711; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, u = cs * k, tol = 1.3 * u;
  const rate = E => { const q = E[1] * E[1] - 4 * E[0] * E[2], ex = (2 * E[2] * E[3] - E[1] * E[4]) / q, ey = (2 * E[0] * E[4] - E[1] * E[3]) / q; if (!(ex > -.2 * w && ex < 1.2 * w && ey > -.2 * h && ey < 1.2 * h)) return null; let r = 0, g = 0, b = 0, R = 0; const S = []; for (const p of L) if (rvEllDist(E, p.x, p.y) < tol) { S.push(p); p.c === 1 ? r++ : g++; R += Math.hypot(p.x - ex, p.y - ey); b |= 1 << Math.floor((Math.atan2(p.y - ey, p.x - ex) + Math.PI) / 6.2832 * 24); } let B = 0; for (; b; b &= b - 1) B++; return r < 5 || g < 5 || B < 11 || R / S.length < 7 * u ? null : { E, S, v: 2 * Math.min(r, g) + .5 * Math.max(r, g) + 3 * B, ex, ey, R: R / S.length }; };
  const C = [];
  for (let it = 0; it < 3000; it++) {
    const S = []; for (let t = 0; S.length < 5 && t < 40; t++) { const p = L[rnd(L.length)]; if (S.every(o => Math.hypot(o.x - p.x, o.y - p.y) > 4 * u)) S.push(p); } if (S.length < 5) continue;
    const E = rvEllipse(S), r = E && rate(E); if (!r) continue; const i = C.findIndex(c => Math.hypot(c.ex - r.ex, c.ey - r.ey) < .2 * r.R && Math.abs(c.R / r.R - 1) < .2); if (i < 0) C.push(r); else if (r.v > C[i].v) C[i] = r;
  }
  C.sort((a, b) => b.v - a.v); C.length = Math.min(6, C.length); if (!C.length) return null;
  // Ausgangslagen: jede Ellipse kann der Doppel- oder der Triple-Ring sein
  const some = pts.length > 700 ? Array.from({ length: 700 }, (_, i) => pts[Math.floor(i * pts.length / 700)]) : pts, Z = [];
  for (const c of C) { for (let i = 0; i < 3; i++) { const E = rvEllipse(c.S), r = E && rate(E); if (!r || r.v < c.v) break; Object.assign(c, r); } for (const f of [.45, .6, .8, 1.1]) for (const rad of [RV_RD, RV_RT]) for (const p of rvFromEllipse(c.E, rad, f * w, w / 2, h / 2)) Z.push({ p, v: rvRings(p, w, h, cls, cw, ch, k) }); }
  Z.sort((a, b) => b.v - a.v); let best = null;
  const phase = p => { const c = rvCam(p, w, h); let a = 0, b = 0, n = 0; for (const q of some) { const o = rvOnBoard(c, q.x, q.y); if (!o) continue; const r = Math.hypot(o[0], o[1]); if (Math.abs(r - RV_RD) > .06 && Math.abs(r - RV_RT) > .06) continue; const t = Math.atan2(o[0], -o[1]) * 10, s = q.c === 1 ? 1 : -1; a += s * Math.cos(t); b += s * Math.sin(t); n++; } return { deg: Math.atan2(b, a) / 10 * 180 / Math.PI, q: n ? Math.hypot(a, b) / n / .637 : 0 }; };
  for (const z of Z.slice(0, 10)) {
    let p = rvSnap(z.p, w, h, some, .03 * w, 6); p = p && rvSnap(p, w, h, some, .008 * w, 5); if (!p) continue;
    const f = phase(p); p = rvSnap(rvTurnP(p, -f.deg), w, h, some, .008 * w, 5, true); if (!p) continue;
    const v = rvRings(p, w, h, cls, cw, ch, k, true);
    const same = best && v > .5 && Math.abs(v - best.v) < .01; if (f.q > .8 && (!best || v > best.v)) best = { p, v }; if (same || (best && best.v > .85)) break;   // sehr gut, oder zum zweiten Mal dasselbe Ergebnis
  }
  if (!best || best.v < .38) return null;
  const many = pts.length > 6000 ? Array.from({ length: 6000 }, (_, i) => pts[Math.floor(i * pts.length / 6000)]) : pts, p = rvSnap(best.p, w, h, many, .004 * w, 4, true); if (!p) return null;
  const v = rvRings(p, w, h, cls, cw, ch, k, true); return v < .38 ? null : { p, v };
}
/* ---------- Die 20 finden ---------- */
/* Das Farbmuster wiederholt sich alle 36°, erst die Zahlen rundherum sagen, wo die 20 sitzt. Dafür je Grad messen, wie viel helle
   „Tinte“ zwischen 190 und 211 mm steht, und das mit dem Muster der Dartboard-Zahlen und mit den anderen Kameras vergleichen. */
const RV_DIG = '000013588887765311000000000144310000011222236799753221100000146776310000000011357778742110000000368974100000111235677875323222111013589863100000000002468863211100000147754554100000001223577653222222100035888752100000000113588643221221110135788752100000123344679865333442210125431244310000000112468888642110000000257985200000012222357998753322110111146985210000';
function rvDigits(I, c, mm) {
  const P = new Float32Array(360).fill(-1), Q = new Float32Array(360).fill(-1), L = [];
  for (let a = 0; a < 360; a++) {
    let s = 0, n = 0;
    for (let b = -.33; b <= .34; b += .33) { const w = (a + b - 9) * Math.PI / 180; L.length = 0; for (let r = 1.12; r <= 1.241; r += .008) { rvPr(c, r * Math.sin(w), -r * Math.cos(w), -mm / RV_MM, rvO1); if (rvO1[2] > 0 && rvSmp(I, rvO1[0] - .5, rvO1[1] - .5, rvV)) L.push(Math.min(rvV[0], rvV[1], rvV[2])); } if (L.length < 8) continue; L.sort((x, y) => x - y); s += L[Math.floor(L.length * .8)]; n++; }
    if (n) P[a] = s / n;
  }
  for (let k = 0; k < 20; k++) {   // jedes Feld für sich auf 0…1 bringen: das Licht ist rundherum verschieden
    L.length = 0; for (let a = k * 18 - 6; a < k * 18 + 24; a++) { const x = P[(a + 360) % 360]; if (x >= 0) L.push(x); } if (L.length < 15) continue; L.sort((x, y) => x - y);
    const lo = L[Math.floor(L.length * .2)], hi = L[Math.floor(L.length * .95)]; for (let a = k * 18; a < k * 18 + 18; a++) if (P[a] >= 0) Q[a] = Math.max(0, Math.min(1, (P[a] - lo) / Math.max(25, hi - lo)));
  }
  return Q.map((x, i) => { if (x < 0) return -1; let s = 0, n = 0; for (let d = -1; d <= 1; d++) { const y = Q[(i + d + 360) % 360]; if (y >= 0) { s += y; n++; } } return s / n; });
}
// Ähnlichkeit zweier Muster, das zweite um sh Grad weitergedreht (−1…1)
function rvAlike(A, B, sh) { let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0; for (let i = 0; i < 360; i++) { const x = A[i], y = B[(i + sh + 720) % 360]; if (x < 0 || y < 0) continue; n++; sa += x; sb += y; aa += x * x; bb += y * y; ab += x * y; } return n < 150 ? 0 : (ab - sa * sb / n) / Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n) + 1e-9); }
/* Netze aller Kameras so drehen, dass die 20 stimmt. Liefert { rot: Drehung je Kamera in Grad (für rvTurnP), lead: Vorsprung vor der
   nächstbesten Möglichkeit, sure } – bei sure = false lieber den Nutzer fragen. */
function rvOrient(imgs, P) {
  const n = imgs.length, T = Float32Array.from(RV_DIG, Number), D = imgs.map((I, i) => { const c = rvCam(P[i], I.w, I.h); return [0, 3, 6].map(mm => rvDigits(I, c, mm)); });
  const top = (X, Y, r) => { let m = -1; for (const x of X) for (const y of Y) for (let d = -2; d <= 2; d++) m = Math.max(m, rvAlike(x, y, r * 36 + d)); return m; };
  // S[i][r]: sitzt die 20 der Kamera i in ihrem Netz r Stufen weiter? Paare: um wie viele Stufen unterscheiden sich zwei Netze?
  const S = D.map(d => Array.from({ length: 10 }, (_, r) => top([T], d, r))), B = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) B.push([i, j, Array.from({ length: 10 }, (_, r) => top(D[i], D[j], r))]);
  let best = null, next = -9; const N = Math.pow(10, n);
  for (let q = 0; q < N; q++) { const r = Array.from({ length: n }, (_, i) => Math.floor(q / Math.pow(10, i)) % 10); let s = 0; r.forEach((k, i) => { s += S[i][k]; }); for (const [i, j, v] of B) s += v[(r[j] - r[i] + 10) % 10]; if (!best || s > best.s) { if (best) next = Math.max(next, best.s); best = { s, r }; } else if (s > next) next = s; }
  const m = n + B.length, lead = best.s - next; return { rot: best.r.map(k => (360 - k * 36) % 360), lead, score: best.s / m, sure: best.s / m > .55 && lead > .12 };
}
/* Nachführen: eine Kamera hat sich ein wenig bewegt (Ring angestoßen) – nur Lage und Blickrichtung neu bestimmen.
   Liefert { x, shift: Verschiebung der Kanten vorher in px, rms } oder null, wenn zu wenig zu sehen ist. */
function rvTrack(I, x0, g, iter = 3) {
  let x = x0.slice(), shift = null, r;
  for (let it = 0; it < iter; it++) {
    const O = rvMeasure(I, rvCam(x, I.w, I.h)).filter(o => !o.f.c); if (O.length < 120) return null;
    r = rvRes(x, g, O, I.w, I.h, new Float64Array(O.length));
    const ab = Array.from(r, Math.abs).sort((a, b) => a - b); if (shift == null) shift = ab[ab.length >> 1];
    for (let k = 0; k < 4; k++) {
      r = rvRes(x, g, O, I.w, I.h, new Float64Array(O.length));
      const a = Array.from(r, Math.abs).sort((p, q) => p - q), sc = Math.max(.15, 1.5 * a[a.length >> 1]), A = Array.from({ length: 6 }, () => new Array(6).fill(0)), b = new Array(6).fill(0), J = [];
      for (let i = 0; i < 6; i++) { const y = x.slice(); y[i] += 1e-5; const q = rvRes(y, g, O, I.w, I.h, new Float64Array(O.length)); for (let j = 0; j < q.length; j++) q[j] = (q[j] - r[j]) / 1e-5; J.push(q); }
      for (let q = 0; q < O.length; q++) { const w = O[q].w / (1 + r[q] * r[q] / sc / sc); for (let i = 0; i < 6; i++) { b[i] -= w * J[i][q] * r[q]; for (let j = 0; j < 6; j++) A[i][j] += w * J[i][q] * J[j][q]; } }
      for (let i = 0; i < 6; i++) A[i][i] *= 1 + 1e-6;
      const d = rvSolve(A, b); if (!d) return null; for (let i = 0; i < 6; i++) x[i] += d[i];
      if (Math.max(...d.map(Math.abs)) < 1e-6) break;
    }
  }
  const a = Array.from(r, Math.abs).sort((p, q) => p - q); return { x, shift, rms: a[a.length >> 1] * 1.48 };
}

/* ---------- Felder nach dem echten Board ---------- */
/* Mitte der Ringdrähte: Zwei Drähte eines Rings liegen gut 9 mm auseinander (8 mm Feld + Drahtbreite) – die Mitte des Rings
   ist gemessen, die Breite bekannt. */
function rvBoard(g) {
  const b = { a: new Array(20).fill(0), r: [161.4, 170.6, 98.4, 107.6].map(x => x / RV_MM) };
  if (!g) return b;
  const dm = 166 + (g[21] + g[22]) / 2, tm = 103 + (g[23] + g[24]) / 2;
  b.r = [dm - 4.6, dm + 4.6, tm - 4.6, tm + 4.6].map(x => x / RV_MM);
  for (let k = 0; k < 20; k++) b.a[k] = g[1 + k] / RV_MM;
  return b;
}
const RV_BULL = 6.35 / 170, RV_OBULL = 15.9 / 170;
// Feld an einer Stelle: { n, m } wie überall in der App; off = Abstand zum nächsten Draht in mm, alt = Feld dahinter
function rvSeg(x, y, B) {
  const r = Math.hypot(x, y), rr = B ? B.r : [162 / 170, 1, 99 / 170, 107 / 170];
  let k = Math.floor((((Math.atan2(x, -y) * 180 / Math.PI + 369) % 360)) / 18) % 20;
  if (B) for (const s of [0, 1]) {   // liegt die Stelle jenseits des wirklichen Drahts?
    const w = s ? k : (k + 19) % 20, a = (w * 18 - 81) * Math.PI / 180, d = -Math.sin(a) * x + Math.cos(a) * y - B.a[w];
    if (s && d > 0) { k = (k + 1) % 20; break; } if (!s && d < 0) { k = (k + 19) % 20; break; }
  }
  return r <= RV_BULL ? { m: 2, n: 25 } : r <= RV_OBULL ? { m: 1, n: 25 } : r > rr[1] ? { m: 0, n: 0 } : { m: r >= rr[0] ? 2 : r >= rr[2] && r <= rr[3] ? 3 : 1, n: RV_NUM[k] };
}
// Abstand (mm) zum nächsten Draht und das Feld auf der anderen Seite
function rvNear(x, y, B) {
  const r = Math.hypot(x, y), b = B || rvBoard(null), L = [], me = rvSeg(x, y, B);
  for (const q of [RV_BULL, RV_OBULL, b.r[2], b.r[3], b.r[0], b.r[1]]) L.push([Math.abs(r - q), r < 1e-6 ? [q + .004, 0] : [x / r * (q + (r < q ? .004 : -.004)), y / r * (q + (r < q ? .004 : -.004))]]);
  if (r > RV_OBULL && r < b.r[1]) for (let w = 0; w < 20; w++) { const a = (w * 18 - 81) * Math.PI / 180; if (Math.cos(a) * x + Math.sin(a) * y < 0) continue; const d = -Math.sin(a) * x + Math.cos(a) * y - b.a[w], e = d + (d < 0 ? .004 : -.004); L.push([Math.abs(d), [x + Math.sin(a) * e * 1, y - Math.cos(a) * e * 1].map((v, i) => v + (i ? Math.cos(a) : -Math.sin(a)) * 0)]); }
  L.sort((p, q) => p[0] - q[0]);
  for (const [d, p] of L) { const s = rvSeg(p[0], p[1], B); if (s.n !== me.n || s.m !== me.m) return { mm: d * RV_MM, alt: s }; }
  return { mm: 99, alt: null };
}

/* ---------- Bilder vergleichen ---------- */
/* Kamera für die Auswertung vorbereiten: Suchbereich je Zeile (alles, was ein Dart über dem Board verdecken kann) und Puffer */
function rvPrep(x, w, h) {
  const c = rvCam(x, w, h), n = w * h, st = 8, gw = Math.ceil(w / st), lo = new Int16Array(h).fill(w), hi = new Int16Array(h).fill(-1), core = new Int16Array(h * 2);
  for (let y = 0; y < h; y += st) for (let i = 0; i < gw; i++) {
    let ok = false; for (const mm of [0, 40, 80, 120, 150]) { const p = rvOnBoard(c, i * st + st / 2, Math.min(h - 1, y + st / 2), mm); if (p && Math.hypot(p[0], p[1]) < (mm ? 1.32 : 1.5)) { ok = true; break; } }
    if (ok) for (let k = 0; k < st && y + k < h; k++) { if (i * st < lo[y + k]) lo[y + k] = i * st; const e = Math.min(w - 1, i * st + st - 1); if (e > hi[y + k]) hi[y + k] = e; }
  }
  let area = 0; for (let y = 0; y < h; y++) if (hi[y] >= lo[y]) area += hi[y] - lo[y] + 1;
  return { c, w, h, lo, hi, area, D: new Float32Array(n), old: new Uint8Array(n), E: null, B: null, GE: null, GB: null };
}
// Kantenstärke eines Bezugsbilds: an harten Kanten machen schon winzige Verschiebungen große Unterschiede
function rvGrad(I) {
  const { w, h, d } = I, L = new Uint8Array(w * h), G = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < L.length; i++, j += 3) L[i] = (d[j] + 2 * d[j + 1] + d[j + 2]) >> 2;
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) G[i] = Math.max(Math.abs(L[i + 1] - L[i - 1]), Math.abs(L[i + w] - L[i - w])) >> 1;
  return { L, G };
}
/* Helligkeit angleichen: die Webcams regeln ständig nach. Je Farbkanal eine Kennlinie „Wert im Bezugsbild → üblicher Wert jetzt",
   bestimmt aus dem mittleren Wert (Median) – ein paar Darts im Bild stören dabei nicht. */
function rvTone(A, R, k) {
  const NB = 32, H = new Uint16Array(NB * 256), out = [], w = k.w, a = A.d, r = R.d;
  for (let ch = 0; ch < 3; ch++) {
    H.fill(0); const n = new Uint32Array(NB), s = new Float64Array(NB);
    for (let y = 2; y < k.h; y += 5) for (let x = k.lo[y] + (y % 3), e = k.hi[y]; x <= e; x += 4) { const i = (y * w + x) * 3 + ch, v = r[i] | 0, b = v >> 3; H[b * 256 + (a[i] | 0)]++; n[b]++; s[b] += v; }
    const px = [], py = []; for (let b = 0; b < NB; b++) { if (n[b] < 25) continue; let q = 0, m = 0, h2 = n[b] / 2; for (; m < 256; m++) { const t = H[b * 256 + m]; if (q + t >= h2) { m += t ? (h2 - q) / t - .5 : 0; break; } q += t; } px.push(s[b] / n[b]); py.push(m); }
    const L = new Float32Array(256); if (px.length < 2) { for (let v = 0; v < 256; v++) L[v] = v; out.push(L); continue; }
    for (let i = 1; i < py.length; i++) if (py[i] < py[i - 1]) py[i] = py[i - 1];   // Kennlinie steigt immer
    let j = 0; for (let v = 0; v < 256; v++) { while (j < px.length - 2 && v > px[j + 1]) j++; L[v] = v <= px[0] ? py[0] + (v - px[0]) : v >= px[px.length - 1] ? py[py.length - 1] + (v - px[px.length - 1]) : py[j] + (py[j + 1] - py[j]) * (v - px[j]) / (px[j + 1] - px[j]); }
    out.push(L);
  }
  return out;
}
/* Hat sich das ganze Bild gegen das Bezugsbild verschoben (Ring wackelt nach einem Treffer)? Affine Bewegung aus kräftigen Kanten.
   Liefert [a…f]: Bezugspunkt (x, y) liegt jetzt bei (x + a + b·u + c·v, y + d + e·u + f·v) mit u, v = Abstand zur Bildmitte / w */
function rvShift(A, R, GR, tone, k) {
  const w = k.w, h = k.h, P = [], a = A.d, r = R.d;
  for (let y = 12; y < h - 12; y += 6) for (let x = Math.max(12, k.lo[y]), e = Math.min(w - 13, k.hi[y]); x <= e; x += 6) {
    let b = 0, bi = 0; for (let q = 0; q < 6; q += 2) for (let p = 0; p < 6; p += 2) { const i = (y + q) * w + x + p; if (GR.G[i] > b) { b = GR.G[i]; bi = i; } }
    if (b > 28) P.push(bi);
  }
  if (P.length < 300) return null;
  const st = Math.max(1, Math.floor(P.length / 2500)), m = [0, 0, 0, 0, 0, 0], T = tone[1];
  const at = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y); if (xi < 1 || yi < 1 || xi >= w - 2 || yi >= h - 2) return -1; const fx = x - xi, fy = y - yi, i = (yi * w + xi) * 3 + 1; return (a[i] * (1 - fx) + a[i + 3] * fx) * (1 - fy) + (a[i + w * 3] * (1 - fx) + a[i + w * 3 + 3] * fx) * fy; };
  for (let it = 0; it < 6; it++) {
    const M = Array.from({ length: 6 }, () => new Array(6).fill(0)), b = new Array(6).fill(0); let sc = it < 2 ? 25 : 12;
    for (let q = 0; q < P.length; q += st) {
      const i = P[q], x = i % w, y = (i / w) | 0, u = (x - w / 2) / w, v = (y - h / 2) / w, nx = x + m[0] + m[1] * u + m[2] * v, ny = y + m[3] + m[4] * u + m[5] * v, val = at(nx, ny); if (val < 0) continue;
      const gx = (T[r[(i + 1) * 3 + 1] | 0] - T[r[(i - 1) * 3 + 1] | 0]) / 2, gy = (T[r[(i + w) * 3 + 1] | 0] - T[r[(i - w) * 3 + 1] | 0]) / 2, e = T[r[i * 3 + 1] | 0] - val, wt = 1 / (1 + e * e / sc / sc);
      const J = [gx, gx * u, gx * v, gy, gy * u, gy * v]; for (let s = 0; s < 6; s++) { b[s] += wt * J[s] * e; for (let t = 0; t < 6; t++) M[s][t] += wt * J[s] * J[t]; }
    }
    for (let s = 0; s < 6; s++) M[s][s] = M[s][s] * 1.001 + 1e-6;
    const d = rvSolve(M, b); if (!d) return null; let mx = 0; for (let s = 0; s < 6; s++) { m[s] += d[s]; mx = Math.max(mx, Math.abs(d[s])); } if (mx < .01) break;
  }
  return m;
}
const rvShiftMax = (m, w, h) => { let s = 0; for (const u of [-.4, 0, .4]) for (const v of [-.4 * h / w, 0, .4 * h / w]) s = Math.max(s, Math.hypot(m[0] + m[1] * u + m[2] * v, m[3] + m[4] * u + m[5] * v)); return s; };
// Bild in die Lage des Bezugsbilds zurückschieben
function rvWarp(A, m) {
  const { w, h, d } = A, o = new Uint8Array(d.length);
  for (let y = 0; y < h; y++) for (let x = 0, j = y * w * 3; x < w; x++, j += 3) {
    const u = (x - w / 2) / w, v = (y - h / 2) / w, sx = Math.min(w - 1.001, Math.max(0, x + m[0] + m[1] * u + m[2] * v)), sy = Math.min(h - 1.001, Math.max(0, y + m[3] + m[4] * u + m[5] * v)), xi = sx | 0, yi = sy | 0, fx = sx - xi, fy = sy - yi, i = (yi * w + xi) * 3, k = i + w * 3, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy;
    o[j] = d[i] * a + d[i + 3] * b + d[k] * c + d[k + 3] * e + .5; o[j + 1] = d[i + 1] * a + d[i + 4] * b + d[k + 1] * c + d[k + 4] * e + .5; o[j + 2] = d[i + 2] * a + d[i + 5] * b + d[k + 2] * c + d[k + 5] * e + .5;
  }
  return { w, h, d: o };
}
/* Unterschied des aktuellen Bilds zum leeren Board (dE) und – wenn schon Darts stecken – zum letzten ruhigen Bild (dB).
   D = was gegen beides neu ist: so fällt der alte Umriss eines leicht verschobenen Darts heraus. old = hier steckte vorher schon etwas. */
function rvCompare(k, A, multi) {
  const { w, h, lo, hi, D, old } = k, tE = rvTone(A, k.E, k), tB = multi ? rvTone(A, k.B, k) : null, a = A.d, e = k.E.d, b = multi ? k.B.d : null, GE = k.GE.G, GB = multi ? k.GB.G : null;
  if (!k.dE || k.dE.length !== D.length) k.dE = new Float32Array(w * h);
  const dE = k.dE, [e0, e1, e2] = tE; D.fill(0); dE.fill(0); old.fill(0); let nE = 0, nB = 0, nV = 0, nD = 0;
  for (let y = 0; y < h; y++) for (let x = lo[y], i = y * w + x, j = i * 3, x1 = hi[y]; x <= x1; x++, i++, j += 3) {
    let p = Math.abs(a[j] - e0[e[j]]), q = Math.abs(a[j + 1] - e1[e[j + 1]]), r = Math.abs(a[j + 2] - e2[e[j + 2]]), v = p > q ? p : q; if (r > v) v = r; v -= .3 * GE[i]; if (v < 0) v = 0; dE[i] = v; if (v > 30) nE++;
    if (multi) {
      p = Math.abs(a[j] - tB[0][b[j]]); q = Math.abs(a[j + 1] - tB[1][b[j + 1]]); r = Math.abs(a[j + 2] - tB[2][b[j + 2]]); let u = p > q ? p : q; if (r > u) u = r; u -= .3 * GB[i]; if (u < 0) u = 0; if (u > 30) nB++;
      if (v > 30 && u > 30) nD++; D[i] = v < u ? v : u; if (k.occ[i]) { old[i] = 1; if (k.occ[i] === 2 && v < 10) nV++; }
    } else D[i] = v;
  }
  k.nE = nE / k.area; k.nB = multi ? nB / k.area : k.nE; k.nV = nV / k.area; k.nD = multi ? nD / k.area : k.nE; return k;   // nV = hier war etwas, jetzt ist wieder Board zu sehen
}

/* ---------- Dart im Raum ---------- */
/* Ein Dart ist eine Gerade g = [x, y, dx, dy]: sie trifft das Board bei (x, y) und steht je Höhe um dx/dy geneigt nach vorn heraus. */
const rvAt = (c, g, mm, o) => { const h = mm / RV_MM; return rvPr(c, g[0] + g[2] * h, g[1] + g[3] * h, -h, o); };
const RV_R0 = mm => mm < 13 ? 1.2 : mm < 72 ? 3.2 : 2.6;   // übliche halbe Dicke von Spitze, Barrel und Shaft
function rvBil(D, w, h, x, y) { const xi = Math.floor(x), yi = Math.floor(y); if (xi < 0 || yi < 0 || xi >= w - 1 || yi >= h - 1) return -1; const fx = x - xi, fy = y - yi, i = yi * w + xi; return (D[i] * (1 - fx) + D[i + 1] * fx) * (1 - fy) + (D[i + w] * (1 - fx) + D[i + w + 1] * fx) * fy; }
// Bildzeilen nach schmalen veränderten Stücken absuchen; breite Stücke (Flights, Hand) zählen nicht
function rvRuns(k, thr = 18) {
  const { w, lo, hi, D, c, old } = k, P = [], o = [0, 0, 0]; k.wide = 0;
  for (let y = 1; y < k.h - 1; y++) {
    let a = -1, last = -9;
    for (let x = lo[y], x1 = hi[y] + 4; x <= x1; x++) {
      const on = x <= hi[y] && D[y * w + x] > thr;
      if (on) { if (a < 0) a = x; last = x; } else if (a >= 0 && x - last > 2) {
        const n = last - a + 1;
        if (n >= 2) {
          const b = rvOnBoard(c, (a + last) / 2, y, 40); let s = 1.5; if (b) { rvPr(c, b[0], b[1], -40 / RV_MM, o); s = c.f / o[2] / RV_MM; }
          if (n <= 11 * s + 3) { let oc = 0; for (let q = a; q <= last; q++) oc += old[y * w + q]; P.push([(a + last) / 2, y, n, oc > n * .6 ? .35 : 1]); } else if (n > 55 * s) k.wide++;
        }
        a = -1;
      }
    }
  }
  return P;
}
/* Gerade Striche in einem Bild: aus zwei zufälligen Stücken eine Gerade, dann zählen, wie viele Zeilen dazu passen */
function rvLines(k, max = 6) {
  let P = rvRuns(k); const out = []; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  if (P.length > 1600) return out;   // viel zu unruhig: Hand oder Lichtwechsel
  const rate = (x0, y0, m, keep) => {
    const q = 1 / Math.sqrt(1 + m * m); let s = 0, a = -99, l = -99, best = 0, ba = 0, bl = 0, cur = 0, n = 0;
    for (const p of P) { const d = Math.abs(p[0] - x0 - m * (p[1] - y0)) * q; if (d > 1.8) continue; if (p[1] - l > 22) { if (cur > best) { best = cur; ba = a; bl = l; } cur = 0; a = p[1]; } if (p[1] !== l) cur += (1 - d / 3.6) * p[3]; l = p[1]; n++; }
    if (cur > best) { best = cur; ba = a; bl = l; }
    if (keep) { let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (const p of P) { if (p[1] < ba || p[1] > bl) continue; const d = Math.abs(p[0] - x0 - m * (p[1] - y0)) * q; if (d > 2.5) continue; const t = p[1] - y0, wt = p[3] / (1 + d * d); sw += wt; sx += wt * t; sy += wt * p[0]; sxx += wt * t * t; sxy += wt * t * p[0]; } const D = sw * sxx - sx * sx; if (D > 1e-6) { const nm = (sw * sxy - sx * sy) / D, nx = (sy - nm * sx) / sw; return { x: nx, y: y0, m: nm, a: ba, b: bl, s: best }; } }
    return { x: x0, y: y0, m, a: ba, b: bl, s: best };
  };
  while (out.length < max && P.length >= 8) {
    let top = null; const N = Math.min(500, P.length * 6);
    for (let t = 0; t < N; t++) {
      const p = P[(rnd() * P.length) | 0], q = P[(rnd() * P.length) | 0], dy = q[1] - p[1], ad = Math.abs(dy); if (ad < 8 || ad > 130) continue;
      const m = (q[0] - p[0]) / dy; if (Math.abs(m) > 2.6) continue; const r = rate(p[0], p[1], m); if (!top || r.s > top.s) top = r;
    }
    if (!top || top.s < 7) break;
    for (let i = 0; i < 3; i++) top = rate(top.x, top.y, top.m, true);
    out.push(top); const q = 1 / Math.sqrt(1 + top.m * top.m); const n0 = P.length;
    P = P.filter(p => p[1] < top.a - 3 || p[1] > top.b + 3 || Math.abs(p[0] - top.x - top.m * (p[1] - top.y)) * q > 3); if (P.length === n0) break;
  }
  return out;
}
// Strich im Bild → Ebene durch die Kamera; zwei Ebenen schneiden sich in der Dart-Geraden
function rvPlane(c, l) {
  const p = rvRay(c, l.x + l.m * (l.a - l.y) + .5, l.a + .5), q = rvRay(c, l.x + l.m * (l.b - l.y) + .5, l.b + .5), n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], s = Math.hypot(n[0], n[1], n[2]); if (s < 1e-9) return null;
  n[0] /= s; n[1] /= s; n[2] /= s; return { n, d: n[0] * c.C[0] + n[1] * c.C[1] + n[2] * c.C[2] };
}
function rvCut(p, q) {
  const a = p.n, b = q.n, v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; if (Math.abs(v[2]) < 1e-3) return null;
  const D = a[0] * b[1] - a[1] * b[0]; if (Math.abs(D) < 1e-4) return null;
  return [(p.d * b[1] - a[1] * q.d) / D, (a[0] * q.d - p.d * b[0]) / D, -v[0] / v[2], -v[1] / v[2]];
}
/* Wie gut erklärt eine Gerade die Veränderungen in allen Bildern?
   Entlang des Darts muss innen etwas neu sein und daneben nicht; hinter dem Einstich darf es nicht weitergehen.
   Stellen, an denen schon ein Dart steckte, zählen weder dafür noch dagegen. */
function rvRate(S, g) {
  const o = rvO1, q = rvO2, res = []; let sum = 0;
  for (const k of S) {
    const { c, w, h, D, old } = k; let hit = 0, miss = 0, hid = 0, over = 0, raw = 0, n = 0;
    for (let mm = -22; mm <= 88; mm += 2) {
      if (mm > -4 && mm < 1) continue; rvAt(c, g, mm, o); rvAt(c, g, mm + 3, q); const px = o[0] - .5, py = o[1] - .5, l = Math.hypot(q[0] - o[0], q[1] - o[1]); if (l < .3) continue;
      if (px < 2 || py < 2 || px > w - 3 || py > h - 3) continue;
      const nx = -(q[1] - o[1]) / l, ny = (q[0] - o[0]) / l, s = c.f / o[2] / RV_MM, r = RV_R0(Math.max(0, mm)) * s, at = t => { const v = rvBil(D, w, h, px + t * nx, py + t * ny); return v < 0 ? 0 : Math.min(1, v / 40); };
      const ins = Math.max(at(0), (at(-.55 * r) + at(.55 * r)) / 2, (at(-.3 * r) + at(.3 * r)) / 2), out1 = Math.max(at(r + 2.2 * s), at(r + 3 * s)), out2 = Math.max(at(-r - 2.2 * s), at(-r - 3 * s)), occ = old[Math.round(py) * w + Math.round(px)];
      if (mm < 0) { if (!occ) over += Math.max(0, ins - Math.max(out1, out2)); continue; }
      n++; if (occ && ins < .5) { hid++; continue; }
      if (ins > .45) { const cl = 1 - Math.min(out1, out2); hit += occ ? .4 * cl : cl; raw++; } else miss += 1 - ins;
    }
    const vis = n - hid; const sc = n < 6 ? 0 : (hit - .8 * miss - 1.2 * over) / Math.max(10, n); res.push({ hit, miss, hid, over, raw, n, vis, sc }); sum += sc;
  }
  return { s: sum, cams: res };
}
/* Form des Darts: halbe Dicke über dem Abstand v zum Barrel-Anfang, in Schritten von 3 mm ab v = −18. Startwert: üblicher Steeldart;
   nach gut sichtbaren Würfen lernt die App die Form der eigenen Darts. hb = Höhe des Barrel-Anfangs über dem Board (Spitze steckt mal tiefer, mal weniger). */
const rvShape = () => ({ hb: 14, n: 0, r: Array.from({ length: 30 }, (_, i) => { const v = i * 3 - 18; return v < -4 ? 1.25 : v < 4 ? 1.25 + (v + 4) / 8 * 1.95 : v < 58 ? 3.2 : 2.7; }) });
function rvThick(T, v) { const q = Math.max(0, Math.min(28.999, (v + 18) / 3)), i = q | 0; return T.r[i] + (T.r[i + 1] - T.r[i]) * (q - i); }
/* Feinausrichtung: an vielen Stellen quer über Spitze, Barrel und Shaft beide Kanten messen. Jede Kante liegt um die halbe
   Dicke neben der Achse. Falsche Kanten (Barrel auf weißem Feld, Nachbar-Dart) passen nicht zu den anderen und verlieren ihr Gewicht.
   Dazu das sichtbare Ende der Spitze: es liegt erfahrungsgemäß einen Bildpunkt hinter dem Einstich. */
function rvFine(K, g0, T, it = 7, max = 78) {
  let g = g0.slice(), E = null, Z = null, hb = T.hb, rad = null, sig = 1; const NB = 27, o = rvO1, q = rvO2, R = 44, pr = new Float32Array(2 * R + 1), st = .4;
  for (let round = 0; round < it; round++) {
    E = []; Z = []; const lim = round === 0 ? 5 : round === 1 ? 4 : 3;   // so weit (px) darf die Achse noch daneben liegen
    K.forEach((k, ci) => {
      const { c, w, h, D, old } = k;
      for (let mm = .8; mm <= max; mm += 1.2) {
        rvAt(c, g, mm, o); rvAt(c, g, mm + 3, q); const px = o[0] - .5, py = o[1] - .5, l = Math.hypot(q[0] - o[0], q[1] - o[1]); if (l < .3 || px < 12 || py < 3 || px > w - 13 || py > h - 4) continue;
        const ux = (q[0] - o[0]) / l, uy = (q[1] - o[1]) / l, nx = -uy, ny = ux, s = c.f / o[2] / RV_MM, b = Math.min(NB - 1, (mm / 3) | 0), ro = rad ? rad[b] : rvThick(T, mm - hb);
        let pk = 0; const N = Math.min(R, Math.ceil((ro * s + lim + 3) / st));
        for (let i = -N; i <= N; i++) { const t = i * st, x = px + t * nx, y = py + t * ny; const v = (rvBil(D, w, h, x, y) * 2 + rvBil(D, w, h, x + ux, y + uy) + rvBil(D, w, h, x - ux, y - uy)) / 4; pr[i + R] = v; if (Math.abs(t) <= ro * s + lim && v > pk) pk = v; }
        if (pk < 18) continue; const th = Math.max(9, .35 * pk);
        // zusammenhängendes Stück suchen, das der Achse am nächsten liegt (kleine Lücken im Barrel überspringen)
        let i0 = 99, i1 = 0, bd = 1e9; for (let i = -N; i <= N; i++) { if (pr[i + R] < th) continue; let j = i, gap = 0, e = i; while (j < N && gap <= 3) { j++; if (pr[j + R] >= th) { e = j; gap = 0; } else gap++; } const m = Math.abs((i + e) / 2 * st); if (m < bd && (e - i) * st > .8) { bd = m; i0 = i; i1 = e; } i = e; }
        if (i0 === 99) continue;
        const edge = (i, d) => { // Kante genau: halbe Höhe des Werts gleich innerhalb
          if (Math.abs(i) >= N) return null; let p = 0; for (let z = 0; z <= 6; z++) { const y = i - d * z; if (Math.abs(y) > N) break; if (pr[y + R] > p) p = pr[y + R]; } const hf = p / 2; let j = i; while (Math.abs(j) < N && pr[j + R] > hf) j += d; while (pr[j - d + R] <= hf && Math.abs(j - d) <= N && Math.abs(j - i) < 8) j -= d; const a = pr[j - d + R], b = pr[j + R]; return a > b ? (j - d + d * (a - hf) / (a - b)) * st : null; };
        const L = edge(i0, -1), Q = edge(i1, 1), J = [0, 0, 0, 0];
        for (let z = 0; z < 4; z++) { const f = g.slice(); f[z] += 1e-4; rvAt(c, f, mm, q); J[z] = ((q[0] - .5 - px) * nx + (q[1] - .5 - py) * ny) / 1e-4; }
        const occ = t => old[Math.round(py + t * ny) * w + Math.round(px + t * nx)], fL = L != null && !occ(L - 1.2) && !occ(L), fQ = Q != null && !occ(Q + 1.2) && !occ(Q), full = fL && fQ ? (Q - L) / 2 / s : null;
        if (fL) E.push({ ci, mm, b, t: L, d: -1, s, J, full }); if (fQ) E.push({ ci, mm, b, t: Q, d: 1, s, J, full });
      }
      const e = rvTipEnd(k, g); if (e) { e.ci = ci; Z.push(e); }
    });
    if (E.length < 20) return null;
    // Barrel-Anfang: welche Höhe passt am besten zu den gemessenen Dicken?
    let bh = 1e9, h1 = hb; for (let v = 5; v <= 42; v += 1) { let c = Math.pow((v - T.hb) / (T.n > 2 ? 5 : 12), 2) * 2; for (const e of E) { if (e.mm > 50) continue; const x = (e.full != null ? e.full : e.d * e.t / e.s) - rvThick(T, e.mm - v); c += (e.full != null ? .5 : .25) * Math.min(1, x * x); } if (c < bh) { bh = c; h1 = v; } } hb = h1;
    // Dicke je Höhenstück: Form als Grundlage, beidseitig sichtbare Stellen verfeinern sie
    const fr = T.n > 2 ? .5 : 1.3; rad = []; for (let b = 0; b < NB; b++) { const m = b * 3 + 1.5, p = rvThick(T, m - hb), v = E.filter(e => e.b === b && e.full != null && Math.abs(e.full - p) < fr + .4).map(e => e.full).sort((x, y) => x - y); rad[b] = v.length ? Math.max(p - fr, Math.min(p + fr, (v[v.length >> 1] * v.length + p * 5) / (v.length + 5))) : p; }
    sig = round < 2 ? 2 : round < 4 ? 1.2 : .9; let last = [0, 0, 0, 0];
    // Gewicht nach Zonen: viele Kanten nebeneinander sagen dasselbe; die Spitze zählt mehr als das Barrel, der Shaft weniger
    const cnt = new Map(), zone = e => { const z = e.mm < hb ? 0 : 1 + (((e.mm - hb) / 12) | 0); return e.ci * 40 + z * 2 + (e.d > 0 ? 1 : 0); }; for (const e of E) { e.z = zone(e); cnt.set(e.z, (cnt.get(e.z) || 0) + 1); }
    for (const e of E) e.w0 = (e.mm < hb - 1 ? 3 : e.mm < hb + 48 ? 1 : .5) * 3.2 / Math.sqrt(cnt.get(e.z));
    for (let z = 0; z < 3; z++) {
      const A = Array.from({ length: 4 }, () => [0, 0, 0, 0]), b = [0, 0, 0, 0], add = (J, r, wt) => { for (let i = 0; i < 4; i++) { b[i] += wt * J[i] * r; for (let j = 0; j < 4; j++) A[i][j] += wt * J[i] * J[j]; } }, pre = J => J[0] * last[0] + J[1] * last[1] + J[2] * last[2] + J[3] * last[3];
      for (const e of E) { const off = e.t - e.d * rad[e.b] * e.s - pre(e.J), wt = e.w0 / Math.pow(1 + off * off / sig / sig, 2); e.o = off; e.wt = wt; add(e.J, off, wt); }
      for (const e of Z) { const off = e.r - pre(e.J), wt = 14 / Math.pow(1 + off * off / 5, 2); e.o = off; add(e.J, off, wt); }
      // Bremse: liegt der Dart fast auf der Linie zwischen den Kameras, ist eine Richtung kaum bestimmt – dort nur kleine Schritte
      for (let i = 0; i < 4; i++) { const mu = i < 2 ? 3e4 : 1500; A[i][i] += mu; b[i] -= mu * last[i]; }
      const d = rvSolve(A, b); if (!d) return null; last = last.map((v, i) => v + d[i]);
    }
    for (let i = 0; i < 4; i++) g[i] += last[i]; if (!(Math.hypot(g[0] - g0[0], g[1] - g0[1]) * RV_MM < 25)) return null; if (round >= 4 && Math.hypot(last[0], last[1]) * RV_MM < .01) break;
  }
  /* Unsicherheit: Streuung der Kanten (Nachbarstellen hängen zusammen, Faktor 6) und ein gemeinsamer Fehler von .45 px je Kamera
     (Schatten, Spiegelung). Nur aus den seitlichen Kanten, das Ende der Spitze wägt rvWeak ab. cov = 4 × 4, s0 = Lage nur nach den Kanten. */
  const A = Array.from({ length: 4 }, () => [0, 0, 0, 0]), B = K.map(() => [0, 0, 0, 0]), bl = [0, 0, 0, 0]; let sw = 0, ss = 0; const per = K.map(() => 0);
  for (const e of E) { sw += e.wt; ss += e.wt * e.o * e.o; per[e.ci] += e.wt; for (let i = 0; i < 4; i++) { B[e.ci][i] += e.wt * e.J[i]; bl[i] += e.wt * e.J[i] * e.o; for (let j = 0; j < 4; j++) A[i][j] += e.wt * e.J[i] * e.J[j]; } }
  const v = Math.max(.02, ss / Math.max(1, sw)) * 6; A[0][0] += 60; A[1][1] += 60; A[2][2] += 4; A[3][3] += 4;
  const inv = [0, 1, 2, 3].map(i => rvSolve(A.map(r => r.slice()), [0, 1, 2, 3].map(j => i === j ? 1 : 0))); if (inv.some(r => !r)) return null;
  const mul = x => inv.map(r => r[0] * x[0] + r[1] * x[1] + r[2] * x[2] + r[3] * x[3]), D = B.map(b => mul(b).map(x => x * .45)), cov = inv.map((r, i) => r.map((x, j) => v * x + D.reduce((q, d) => q + d[i] * d[j], 0)));
  return { g, rad, hb, n: E.length, full: E.filter(e => e.full != null).length / 2, per, tips: Z.map(e => e.o), cov, s0: mul(bl), sx: Math.sqrt(cov[0][0]) * RV_MM, sy: Math.sqrt(cov[1][1]) * RV_MM, cxy: cov[0][1] * RV_MM * RV_MM, E };
}
/* Wie gut deckt der Umriss des Darts (vom Einstich bis top mm) die veränderten Bildpunkte? Jeder Punkt im Umriss, der sich verändert hat,
   spricht dafür, jeder unveränderte dagegen (weniger stark: heller Dart auf hellem Feld). Verdeckte Stellen sagen nichts.
   Logarithmus der Wahrscheinlichkeit; der Teiler berücksichtigt, dass Nachbarpunkte zusammenhängen. */
function rvInk(K, g, T, hb, top = 45) {
  const o = rvO1, q = rvO2; let sum = 0;
  for (const k of K) {
    const { c, w, h, D, old } = k; let a = 0;
    for (let mm = -.6; mm <= top;) {
      rvAt(c, g, mm, o); rvAt(c, g, mm + 2, q); const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy); if (l < .2) { mm += 1; continue; }
      const st = Math.min(2, 2 / l), nx = -dy / l, ny = dx / l, s = c.f / o[2] / RV_MM, r = Math.max(.8, rvThick(T, mm - hb) * s - .4), n = Math.max(1, Math.round(r)), da = l * st / 2 * (2 * r / (2 * n + 1));
      for (let i = -n; i <= n; i++) { const t = i / n * r * .95, x = Math.round(o[0] - .5 + t * nx), y = Math.round(o[1] - .5 + t * ny); if (x < 0 || y < 0 || x >= w || y >= h) continue; const j = y * w + x; if (old[j]) continue; const v = D[j]; a += (v >= 30 ? 3.7 : v <= 12 ? -1.6 : -1.6 + (v - 12) * .2944) * da; }
      mm += st;
    }
    sum += a / 7;
  }
  return sum;
}
/* Ist eine Richtung nur schwach bestimmt (Kamera verdeckt), entlang dieser Richtung alle Möglichkeiten abwägen:
   seitliche Kanten, Ende der Spitze und Stellen, an denen sie zu sehen sein müsste. post = Möglichkeiten mit Gewicht. */
function rvWeak(K, f, T) {
  const C = f.cov, a = C[0][0], d = C[1][1], b = C[0][1], tr = (a + d) / 2, q = Math.sqrt(Math.max(0, (a - d) * (a - d) / 4 + b * b)), s1 = Math.sqrt(tr + q) * RV_MM; f.s1 = s1; if (s1 < .5) return f;
  const th = Math.atan2(2 * b, a - d) / 2, ex = Math.cos(th), ey = Math.sin(th), D = a * d - b * b; if (!(D > 0)) return f;
  const ix = (d * ex - b * ey) / D, iy = (a * ey - b * ex) / D, dir = [0, 1, 2, 3].map(i => (C[i][0] * ix + C[i][1] * iy) / RV_MM);   // Verschiebung aller vier Werte je mm am Einstich
  const u0 = Math.max(-6, Math.min(6, (f.s0[0] * ex + f.s0[1] * ey) * RV_MM)), sg = Math.min(6, s1), P = []; let mx = -1e9;
  for (let u = -12; u <= 12.01; u += .4) { if (Math.abs(u - u0) > 3.2 * sg + .8) continue; const g = f.g.map((v, i) => v + dir[i] * u); if (Math.hypot(g[2], g[3]) > 1.05) continue; let s = -.5 * Math.pow((u - u0) / sg, 2); s += rvInk(K, g, T, f.hb); P.push({ g, s, u }); if (s > mx) mx = s; }
  if (P.length < 3) return f; let sum = 0; for (const p of P) { p.w = Math.exp(p.s - mx); sum += p.w; } P.sort((x, y) => y.w - x.w);
  // Mitte des besten Bereichs
  const top = P[0]; let m = 0, w = 0; for (const p of P) if (Math.abs(p.u - top.u) < 1.5) { m += p.w * p.u; w += p.w; } m /= w; f.g = f.g.map((v, i) => v + dir[i] * m); let vr = 0; for (const p of P) { p.w /= sum; vr += p.w * (p.u - m) * (p.u - m); }
  f.post = P.filter(p => p.w > .002).map(p => ({ x: p.g[0], y: p.g[1], w: p.w })); f.s2 = Math.sqrt(Math.max(0, tr - q)) * RV_MM; f.sw = Math.sqrt(vr); return f;
}
/* Sichtbares Ende der Spitze in einer Kamera: r = Abstand (px) entlang der Achse zwischen erwartetem und gesehenem Ende, + = weiter vom Dart weg */
function rvTipEnd(k, g) {
  const { c, w, h, D, old } = k, p = [0, 0, 0], q = [0, 0, 0]; rvAt(c, g, 0, p); rvAt(c, g, 6, q); const l = Math.hypot(q[0] - p[0], q[1] - p[1]), x0 = p[0] - .5, y0 = p[1] - .5; if (l < 3 || x0 < 16 || y0 < 16 || x0 > w - 17 || y0 > h - 17) return null;
  const ux = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l, pr = []; let pk = 0, far = 0;
  for (let i = 0; i <= 72; i++) { const a = i / 4 - 9; let v = 0; for (let t = -.7; t <= .71; t += .7) { const x = x0 + a * ux - t * uy, y = y0 + a * uy + t * ux; if (old[Math.round(y) * w + Math.round(x)]) return null; v = Math.max(v, rvBil(D, w, h, x, y)); } pr.push(v); if (a > 2 && a < 8 && v > pk) pk = v; if (a < -5 && v > far) far = v; }
  if (pk < 40 || far > .35 * pk) return null;
  for (let i = 56; i > 0; i--) if (pr[i] >= pk / 2 && pr[i - 1] < pk / 2) {
    const e = -(((i - 1) + (pk / 2 - pr[i - 1]) / (pr[i] - pr[i - 1])) / 4 - 9), J = [0, 0, 0, 0]; if (Math.abs(e) > 5) return null;
    for (let z = 0; z < 2; z++) { const f = g.slice(); f[z] += 1e-4; rvAt(c, f, 0, q); J[z] = -((q[0] - p[0]) * ux + (q[1] - p[1]) * uy) / 1e-4; } return { r: e - 1.25, J };
  }
  return null;
}
/* Wo endet der Strich in dieser Kamera wirklich? Folgt der Achse bis zu 26 px vor und hinter den erwarteten Einstich und liefert die
   Stelle auf dem Board – ein guter neuer Startpunkt, wenn die Rechnung noch an einer falschen Stelle hängt. */
function rvEndAt(k, g) {
  const { c, w, h, D, old } = k, p = [0, 0, 0], q = [0, 0, 0]; rvAt(c, g, 0, p); rvAt(c, g, 6, q); const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 3) return null;
  const ux = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l; let last = null, gap = 0;
  for (let a = 26; a >= -26; a -= .5) { const x = p[0] - .5 + a * ux, y = p[1] - .5 + a * uy; if (x < 3 || y < 3 || x > w - 4 || y > h - 4) return null; if (old[Math.round(y) * w + Math.round(x)]) return null; let v = 0; for (let t = -1; t <= 1; t += .5) v = Math.max(v, rvBil(D, w, h, x - t * uy, y + t * ux)); if (v > 30) { last = a; gap = 0; } else if (last != null) { gap += .5; if (gap > 4) break; } else if (a < 14) return null; }
  if (last == null || gap < 4 || Math.abs(last + 1) < 1.2) return null; const b = rvOnBoard(c, p[0] + (last + 1) * ux, p[1] + (last + 1) * uy); return b ? [b[0] - g[0], b[1] - g[1]] : null;
}
/* Passt die Spitze? Je Kamera, in der sie frei zu sehen ist: Anteil der letzten Millimeter vor dem Einstich, an denen wirklich etwas
   steckt, abzüglich dessen, was dahinter weitergeht (−1…1). Die Spitze entscheidet über das Feld, geht in der Gesamtgüte aber fast unter. */
function rvTipRate(K, g) {
  const o = rvO1, out = []; for (const k of K) {
    const { c, w, h, D, old } = k; let n = 0, s = 0, b = 0, t = 0, hid = 0;
    for (let mm = -9; mm <= 11; mm += 1) { if (mm > -3 && mm < 1) continue; rvAt(c, g, mm, o); const x = o[0] - .5, y = o[1] - .5; if (x < 3 || y < 3 || x > w - 4 || y > h - 4) continue; if (old[Math.round(y) * w + Math.round(x)]) { hid++; continue; } const v = rvBil(D, w, h, x, y) > 22 ? 1 : 0; if (mm > 0) { n++; s += v; } else { t++; b += v; } }
    out.push(n < 6 ? null : s / n - (t > 3 ? .7 * b / t : 0));
  }
  return out;
}
// Mittel der Kameras, die sie sehen; jede weitere Kamera, die sie bestätigt, zählt extra
const rvTipSum = t => { const v = t.filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length + .33 * Math.max(0, v.filter(x => x > .6).length - 1) : .5; };
// Einstich verschieben, das Barrel bleibt, wo es ist (Drehpunkt 55 mm über dem Board)
const rvTurn = (g, x, y) => [g[0] + x / RV_MM, g[1] + y / RV_MM, g[2] - x / 55, g[3] - y / 55];
/* Feinausrichtung mit Kontrolle: sitzt die Spitze sichtbar daneben oder stecken andere Darts dicht dabei, von mehreren Stellen aus
   versuchen und die Lösung nehmen, zu der die meisten Kanten passen. rival = fast gleich gute andere Stelle (dann ist der Dart unsicher). */
function rvFit(K, g, T, near) {
  const L = [], go = g0 => {
    const f = rvFine(K, g0, T); if (!f) return; const same = L.find(z => Math.hypot(z.f.g[0] - f.g[0], z.f.g[1] - f.g[1]) * RV_MM < .6 && Math.hypot(z.f.g[2] - f.g[2], z.f.g[3] - f.g[3]) < .05), r = rvRate(K, f.g), tr = rvTipRate(K, f.g);
    const v = r.s + .9 * rvTipSum(tr) + f.per.reduce((a, b) => a + b, 0) / 130 - .06 * f.tips.reduce((a, t) => a + Math.min(4, Math.abs(t)), 0) + .05 * f.tips.length;
    if (same) { if (v > same.v) Object.assign(same, { v, f, r, tr }); } else L.push({ v, f, r, tr });
  };
  go(g); const z = L[0]; if (z) { const b = z.f.g; for (const k of K) { const e = rvEndAt(k, b); if (e && Math.hypot(e[0], e[1]) * RV_MM < 22) go(rvTurn(b, e[0] * RV_MM, e[1] * RV_MM)); } }
  if (!z || near || z.tr.some(x => x != null && x < .55) || z.f.tips.some(t => Math.abs(t) > 1.8)) { const b = z ? z.f.g : g; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; go(rvTurn(b, 3.5 * Math.cos(a), 3.5 * Math.sin(a))); } }
  if (!L.length) return null; L.sort((a, b) => b.v - a.v); const best = L[0], o = L.find((q, i) => i && Math.hypot(q.f.g[0] - best.f.g[0], q.f.g[1] - best.f.g[1]) * RV_MM > 1.2);
  best.f.rival = o ? { g: o.f.g, dv: best.v - o.v } : null; rvWeak(K, best.f, T); return best;
}
// Form aus einem gut sichtbaren Dart lernen
function rvLearn(T, f) {
  const a = T.n < 1 ? .6 : .25; for (let i = 0; i < 30; i++) { const m = i * 3 - 18 + f.hb, v = f.E.filter(e => e.full != null && Math.abs(e.mm - m) < 2 && Math.abs(e.o) < 1).map(e => e.full).sort((x, y) => x - y); if (v.length >= 6) T.r[i] += a * (Math.max(.7, Math.min(4.5, v[v.length >> 1])) - T.r[i]); }
  T.hb += a * (f.hb - T.hb); T.n++;
}

/* ---------- Buch führen ---------- */
// Umriss eines Darts d = { g, hb } (Spitze, Barrel, Shaft und – mit fl – die Flights) in eine Maske malen; m = Rand in Bildpunkten
function rvSil(k, T, d, out, val, m, fl = true) {
  const { c, w, h } = k, o = rvO1, q = rvO2, end = fl ? 152 : 80, hb = d.hb || T.hb;
  for (let mm = 0; mm <= end; mm += 1) {
    rvAt(c, d.g, mm, o); rvAt(c, d.g, mm + 2, q); const l = Math.hypot(q[0] - o[0], q[1] - o[1]); if (l < .2) continue;
    const ux = (q[0] - o[0]) / l, uy = (q[1] - o[1]) / l, s = c.f / o[2] / RV_MM, r = (mm < 80 ? rvThick(T, mm - hb) + .25 : 21) * s + m, n = Math.max(1, Math.ceil(l / 2));
    for (let i = 0; i < n; i++) { const bx = o[0] - .5 + ux * i, by = o[1] - .5 + uy * i; for (let t = -r; t <= r; t += .7) { const x = Math.round(bx - uy * t), y = Math.round(by + ux * t); if (x >= 0 && y >= 0 && x < w && y < h) out[y * w + x] = val; } }
  }
}
// kleinster Abstand zweier Dart-Achsen im Bereich der Barrels (mm): zwei Barrels können sich nicht durchdringen
function rvGap(a, b) { let m = 1e9; for (let mm = 14; mm <= 70; mm += 7) { const h = mm / RV_MM; m = Math.min(m, Math.hypot(a[0] + a[2] * h - b[0] - b[2] * h, a[1] + a[3] * h - b[1] - b[3] * h) * RV_MM); } return m; }
/* Steckt ein bekannter Dart noch? Je Kamera [frei, alles]: Anteil der Stellen auf seiner Achse, die sich vom leeren Board abheben –
   frei = nur Stellen, die kein anderer Dart verdeckt (null, wenn es zu wenige sind), alles = alle Stellen. */
function rvThere(S, j, g) {
  const o = rvO1; return S.k.map(k => {
    if (!k.live) return null; const { c, w, h, dE } = k; let n = 0, hit = 0, m = 0, all = 0; const oth = S.darts.filter((d, i) => i !== j).map(d => d.g);
    for (let mm = 3; mm <= 76; mm += 2) {
      rvAt(c, g, mm, o); const x = Math.round(o[0] - .5), y = Math.round(o[1] - .5), s = c.f / o[2] / RV_MM; if (x < 2 || y < 2 || x > w - 3 || y > h - 3) continue;
      let v = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const t = dE[(y + b) * w + x + a]; if (t > v) v = t; } v = v > 20 ? 1 : 0; m++; all += v;
      if (oth.some(b => { for (let z = 0; z <= 150; z += 10) { rvAt(c, b, z, rvO2); if (Math.hypot(rvO2[0] - .5 - x, rvO2[1] - .5 - y) < (z > 78 ? 24 : 5.5) * s + (z > 78 ? 0 : 2)) return true; } return false; })) continue;
      n++; hit += v;
    }
    return m < 6 ? null : [n < 6 ? null : hit / n, all / m, n, hit];
  });
}
// 1 = steckt wie zuvor, 0 = weg; seen = wie deutlich er beim Erkennen zu sehen war
function rvStill(S, j) {
  const d = S.darts[j], t = rvThere(S, j, d.g), rel = z => { const v = t.map((x, c) => !x || x[z] == null ? null : x[z] / Math.max(.3, d.seen && d.seen[c] ? d.seen[c][1] : 1)).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const all = rel(1), free = rel(0); return all == null ? 1 : all < .5 || free == null ? all : free;
}
// Anteil der freien (nicht von anderen verdeckten) Stellen, an denen er noch zu sehen ist, über alle Kameras zusammen; null = zu wenig frei
function rvFree(S, j) { let n = 0, h = 0; for (const t of rvThere(S, j, S.darts[j].g)) if (t) { n += t[2]; h += t[3]; } return n < 5 ? null : h / n; }
/* Erklären diese Darts das neue Bild allein, nur etwas gekippt? Führt jeden nach (die anderen abgedeckt). all = es bleibt nichts übrig (most = fast nichts): kein
   neuer Fleck ohne Dart, und wo einer weggekippt ist, steckt auch nichts mehr. here = alle sind wirklich zu sehen. So wird aus zwei
   angestoßenen Darts kein neuer Wurf und aus einem angestoßenen kein herausgefallener. */
function rvAlone(S, K, L) {
  const keep = S.darts, from = L.map(d => d.was || d);   // von dieser Stelle ist er weggekippt
  S.darts = L.map((d, j) => ({ g: d.g.slice(), hb: d.hb, seen: d.seen, set: false, was: from[j] }));
  for (let z = 0; z < 2; z++) S.darts.map((d, j) => [rvStill(S, j), j]).sort((a, b) => b[0] - a[0]).forEach(([v, j]) => { const d = S.darts[j], f = rvFollow(S, j); if (f) { d.g = f.g; d.hb = f.hb; d.set = true; } });
  const here = S.darts.every((d, j) => { const v = rvFree(S, j); return v != null && v >= .75; }), left = K.map(k => {
    const m = k.tm2 || (k.tm2 = new Uint8Array(k.w * k.h)), o = k.tm3 || (k.tm3 = new Uint8Array(k.w * k.h)); m.fill(0); o.fill(0); let n = 0;
    // Flights: nur ein gekippter oder eben erst gelandeter Dart erklärt mit ihnen Neues (full). Steckt er unverändert, gilt das nur dicht an der alten Fläche (2) – sonst verschwände ein neuer Dart hinter ihnen
    const w = k.w, c = k.occ, by = i => c[i] || c[i - 3] || c[i + 3] || c[i - 3 * w] || c[i + 3 * w] || c[i - 2 * w - 2] || c[i - 2 * w + 2] || c[i + 2 * w - 2] || c[i + 2 * w + 2], mv = S.darts.map((d, j) => rvApart(d.g, from[j].g)), full = mv.map((v, j) => v > 1.2 || !L[j].was);
    S.darts.forEach((d, j) => { if (!full[j]) rvSil(k, S.shape, d, m, 2, 2.5); }); S.darts.forEach((d, j) => { rvSil(k, S.shape, d, m, 1, 2.5, full[j]); if (mv[j] > .8) rvSil(k, S.shape, from[j], o, 1, 0, false); });
    for (let y = 0; y < k.h; y++) for (let i = y * w + k.lo[y], e = y * w + k.hi[y]; i <= e; i++) if (k.dE[i] > 30 && (!c[i] || o[i]) && (!m[i] || (m[i] === 2 && !by(i)))) n++; return n / k.area;
  }), pos = S.darts, top = Math.max(...left), sum = left.reduce((a, b) => a + b, 0); S.darts = keep; return { pos, here, all: top < .0005 && sum < .0009, most: top < .0007 && sum < .00125 };
}
/* Wurde ein Dart gezogen, der kaum zu sehen war? Zählt je Dart, wie viel von seiner alten Stelle jetzt wieder Board zeigt (Anteil je Kamera).
   Die alten Stellen der anderen, nur gekippten Darts zählen nicht mit. */
function rvFreed(S, K, j) {
  return K.map(k => {
    if (k.nV <= .0022) return 0; const m = k.tm2 || (k.tm2 = new Uint8Array(k.w * k.h)); m.fill(0); let n = 0;
    S.darts.forEach((d, i) => { if (i !== j && d.was && rvApart(d.was.g, d.g) > .8) rvSil(k, S.shape, d.was, m, 1, 4); });
    for (let y = 0; y < k.h; y++) for (let i = y * k.w + k.lo[y], e = y * k.w + k.hi[y]; i <= e; i++) if (k.occ[i] === 2 && k.dE[i] < 10 && !m[i]) n++; return n / k.area;
  });
}
function rvState(x, g, size, shape) { return { shape: shape || rvShape(), k: x.map((p, i) => rvPrep(p, size[i][0], size[i][1])), x, g, board: rvBoard(g), darts: [], pull: false }; }
// Bild als neues „leeres Board“ übernehmen
function rvEmpty(S, A) { S.k.forEach((k, i) => { if (!A[i]) return; k.E = A[i]; k.GE = rvGrad(A[i]); k.B = null; if (!k.occ) k.occ = new Uint8Array(k.w * k.h); else k.occ.fill(0); }); S.darts = []; S.pull = false; }
// letztes ruhiges Bild merken und die Stellen, an denen sich etwas vom leeren Board abhebt (1 Bildpunkt Rand)
function rvKeep(S) {
  for (const k of S.k) {
    if (!k.live) continue; k.B = k.A; k.GB = rvGrad(k.A); const { w, h, lo, hi, dE, occ } = k; occ.fill(0);
    for (let y = 1; y < h - 1; y++) for (let x = Math.max(1, lo[y]), i = y * w + x, x1 = Math.min(w - 2, hi[y]); x <= x1; x++, i++) if (dE[i] > 14) { occ[i] = dE[i] > 30 ? 2 : occ[i] || 1; for (const q of [i - 1, i + 1, i - w, i + w]) if (!occ[q]) occ[q] = 1; }
  }
}
/* Feld mit Wahrscheinlichkeit: die Lage hat eine kleine Unsicherheit, und eine Spitze kann nicht im Draht stecken */
function rvPick(f, B) {
  const s0 = .3, H = new Map(); let sum = 0; const put = (x, y, w) => { const e = rvSeg(x, y, B), n = rvNear(x, y, B).mm; w *= n < .5 ? .1 : n < 1 ? .4 : 1; const key = e.m + '_' + e.n, t = H.get(key); sum += w; if (t) { t.w += w; t.x += w * x; t.y += w * y; } else H.set(key, { seg: e, w, x: w * x, y: w * y }); };
  if (f.post) { const s = Math.hypot(s0, Math.min(1, f.s2)); for (const p of f.post) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) put(p.x + i / 2 * s / RV_MM, p.y + j / 2 * s / RV_MM, p.w * Math.exp(-(i * i + j * j) / 8)); }
  else { const a = f.sx * f.sx + s0 * s0, d = f.sy * f.sy + s0 * s0, b = f.cxy || 0, tr = (a + d) / 2, q = Math.sqrt(Math.max(0, (a - d) * (a - d) / 4 + b * b)), l1 = Math.sqrt(tr + q), l2 = Math.sqrt(Math.max(1e-4, tr - q)), th = Math.atan2(2 * b, a - d) / 2, c = Math.cos(th), s = Math.sin(th);
    for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) { const u = i / 3 * l1, v = j / 3 * l2; put(f.g[0] + (c * u - s * v) / RV_MM, f.g[1] + (s * u + c * v) / RV_MM, Math.exp(-(i * i + j * j) / 18)); } }
  const L = [...H.values()].sort((p, q) => q.w - p.w), me = L[0], at = rvSeg(f.g[0], f.g[1], B), hit = at.n === me.seg.n && at.m === me.seg.m, z = f.rival, x = hit ? f.g[0] : me.x / me.w, y = hit ? f.g[1] : me.y / me.w, mm = rvNear(f.g[0], f.g[1], B).mm;
  if (z && z.dv < .25) { const e = rvSeg(z.g[0], z.g[1], B); if (e.n !== me.seg.n || e.m !== me.seg.m) return { x, y, seg: me.seg, p: Math.min(me.w / sum, .5 + z.dv * 1.6), alt: e, mm }; }
  return { x, y, seg: me.seg, p: me.w / sum, alt: L[1] && L[1].w / sum > .04 ? L[1].seg : null, mm };
}
// Zählt der Strich in einer Kamera als klar gesehen?
const rvStrong = q => q.hit >= 9 && q.hit > 1.6 * q.miss && q.over < 5;
const rvFair = q => q.n < 6 || (q.vis < .6 * q.n && q.raw >= .6 * q.vis - 2);   // größtenteils verdeckt, der sichtbare Rest passt
const rvBlind = q => q.vis >= 14 && q.hit < .2 * q.vis && q.raw < .6 * q.vis;   // müsste ihn sehen, sieht aber nichts
// größter Abstand zweier Lagen am Einstich und 60 mm darüber (mm)
const rvApart = (a, b) => Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]) * RV_MM, Math.hypot((a[0] - b[0]) * RV_MM + (a[2] - b[2]) * 60, (a[1] - b[1]) * RV_MM + (a[3] - b[3]) * 60));
/* Neue Darts suchen: Striche je Kamera → Paare → beste gemeinsame Gerade. skip = bekannte Darts */
function rvSearch(S, want = 3) {
  const K = S.k.filter(k => k.live), out = [], tilt = g => Math.hypot(g[2], g[3]) < 1.05 && Math.hypot(g[0], g[1]) < 1.55; S.tried = 0;
  for (let turn = 0; turn < want; turn++) {
    const known = [...S.darts, ...out].map(d => d.g), Ls = K.map(k => rvLines(k)), H = []; if (!turn) K.forEach(k => { k.wide0 = k.wide; }); if (turn === 0) S.lines = Ls.map(l => l.length);
    const Ps = Ls.map((l, c) => l.map(x => ({ p: rvPlane(K[c].c, x), l: x })).filter(x => x.p));
    const push = g => { if (!g || !tilt(g)) return; const near = known.some(b => rvGap(b, g) < 3.2); if (near) return; H.push({ g, r: rvRate(K, g) }); };
    for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) for (const p of Ps[i]) for (const q of Ps[j]) push(rvCut(p.p, q.p));
    let best = null; const C = [], test = lim => {
      H.sort((a, b) => b.r.s - a.r.s); const done = [];
      for (const h of H.slice(0, 40)) {
        if (done.length >= lim) break; if (h.f || done.some(d => Math.hypot(d[0] - h.g[0], d[1] - h.g[1]) * RV_MM < 1.2 && Math.hypot(d[2] - h.g[2], d[3] - h.g[3]) < .06)) continue; done.push(h.g); h.f = true; S.tried++;
        const z = rvFit(K, h.g, S.shape); if (!z || !tilt(z.f.g) || known.some(b => rvGap(b, z.f.g) < 3.2)) continue; const f = z.f, r = z.r, ok = r.cams.filter(rvStrong).length, bl = r.cams.filter(rvBlind).length;
        const v = z.v + .35 * ok - .5 * bl, c = { v, f, r, ok, bl, tr: z.tr }; C.push(c); if (!best || v > best.v) best = c;
      }
    };
    test(4);
    if (!best || best.ok < 2 || best.bl) {   // Strich nur in einer Kamera klar: in ihrer Ebene nach der Geraden suchen, die auch zu den anderen passt
      const c0 = H.length; for (let i = 0; i < K.length; i++) for (const p of Ps[i].slice(0, 3)) for (const g of rvScan(K, i, p)) push(g); if (H.length > c0) test(4);
    }
    if (!best) break;
    // zwei Kameras müssen ihn klar sehen – oder eine samt Spitze, und in den anderen ist er nachweislich verdeckt, oder zwei sehen seine Spitze an derselben Stelle (Dart ganz außen, der Rest ist aus dem Bild)
    const tip2 = best.ok && !best.bl && best.v > 4 && best.tr.filter(x => x != null && x > .85).length > 1;
    if (best.ok < 2 && K.length > 1 && !tip2 && !(best.ok === 1 && best.r.cams.every(q => rvStrong(q) || rvFair(q)) && (best.f.tips.some(t => Math.abs(t) < 2) || best.tr.some(x => x != null && x > .85)))) { S.half = best; break; }
    // jeder Dart braucht genug eigene Belege. Dicht bei anderen ist oft nur wenig von ihm frei: dann muss alles passen, was zu sehen ist
    const need = Math.min(2, K.length), per = best.r.s / K.length, dev = best.f.sw != null ? best.f.sw : Math.max(best.f.sx, best.f.sy), tip = best.tr.filter(x => x != null && x > .6).length;
    const fits = best.v > 2.7 && per > .13 && dev < .8 && !best.bl && (tip || best.ok >= need) && best.r.cams.every(q => rvStrong(q) || rvFair(q));
    if (!fits && (turn ? per < .45 || dev > 1.2 || !tip || best.ok < need : per < .25 || dev > 4)) { if (!turn) S.half = best; break; }
    // fast gleich gute andere Lagen bleiben im Rennen, bis die Nachbardarts nachgeführt sind
    const alts = []; for (const c of C.sort((a, b) => b.v - a.v)) if (c.v > best.v - .8 && alts.length < 2 && [best, ...alts].every(b => rvApart(b.f.g, c.f.g) > 1.5)) alts.push(c);
    out.push({ g: best.f.g, f: best.f, r: best.r, ok: best.ok, bl: best.bl, v: best.v, alts });
    if (turn + 1 < want) {   // gefundenen Dart ausblenden; bleibt kaum etwas übrig, war es der einzige
      let rest = 0, most = 0; for (const k of K) { const m = k.tmp || (k.tmp = new Uint8Array(k.w * k.h)); m.fill(0); out.forEach(d => rvSil(k, S.shape, d.f, m, 1, 2)); S.darts.forEach(d => rvSil(k, S.shape, d, m, 1, 6)); let n = 0; const D = k.D; for (let y = 0; y < k.h; y++) for (let i = y * k.w + k.lo[y], e = y * k.w + k.hi[y]; i <= e; i++) if (D[i] > 30 && !m[i] && !k.old[i]) n++; n /= k.area; rest += n; if (n > most) most = n; }
      if (rest < .0006 && most < .0004) break;
      for (const k of K) { if (!k.Dx) { k.Dx = k.D; k.ox = k.old; k.D = k.D2 && k.D2.length === k.D.length ? k.D2 : (k.D2 = new Float32Array(k.D.length)); k.old = k.o2 && k.o2.length === k.D.length ? k.o2 : (k.o2 = new Uint8Array(k.D.length)); k.D.set(k.Dx); k.old.set(k.ox); } const m = k.tmp; for (let i = 0; i < m.length; i++) if (m[i]) { k.D[i] = 0; k.old[i] = 1; } }
    }
  }
  for (const k of K) if (k.Dx) { k.D = k.Dx; k.old = k.ox; k.Dx = k.ox = null; }
  return out;
}
/* Gerade in der Ebene einer Kamera durchprobieren: Einstich entlang des Strichs, Neigung in der Ebene */
function rvScan(K, i, p) {
  const c = K[i].c, l = p.l, e = [l.x + l.m * (l.b - l.y) + .5, l.b + .5], b = rvOnBoard(c, e[0], e[1]), n = p.p.n, out = []; if (!b) return out;
  const hn = Math.hypot(n[0], n[1]); if (hn < 1e-3) return out; const tx = -n[1] / hn, ty = n[0] / hn;   // Richtung der Ebene auf dem Board
  // Richtung mit n · (dx, dy, −1) = 0: Grundneigung quer zur Ebene, frei entlang t
  const q0 = n[2] / hn / hn, bx = n[0] * q0, by = n[1] * q0, R = [];
  for (let u = -21; u <= 21; u += 3) for (let v = -.6; v <= .61; v += .1) { const g = [b[0] + tx * u / RV_MM, b[1] + ty * u / RV_MM, bx + tx * v, by + ty * v]; if (Math.hypot(g[2], g[3]) > 1) continue; R.push([rvRate(K, g).s, g]); }
  R.sort((a, b) => b[0] - a[0]); for (const r of R) { if (out.length >= 3) break; if (out.some(g => Math.hypot(g[0] - r[1][0], g[1] - r[1][1]) * RV_MM < 5 && Math.hypot(g[2] - r[1][2], g[3] - r[1][3]) < .15)) continue; out.push(r[1]); }
  return out;
}
/* Bekannten Dart nachführen: ein Treffer daneben verschiebt ihn oft ein wenig. Rechnet auf dem Unterschied zum leeren Board,
   die anderen Darts sind abgedeckt. Liefert die neue Gerade oder null. */
function rvFollow(S, j) {
  const K = S.k.filter(k => k.live), d = S.darts[j], keep = K.map(k => [k.D, k.old]);
  K.forEach(k => { const m = k.tm2 || (k.tm2 = new Uint8Array(k.w * k.h)); m.fill(0); S.darts.forEach((b, i) => { if (i !== j) rvSil(k, S.shape, b, m, 1, 1.2); }); k.D = k.dE; k.old = m; });
  let best = null; const w = (d.was || d).g, good = rvStill(S, j) > .55, oth = S.darts.filter((b, i) => i !== j && b.set !== false).map(b => [b.g, Math.min(4.5, rvGap(b.g, d.g) - .5)]);   // zwei Barrels können sich nicht durchdringen
  const tryG = g => { const f = rvFine(K, g, S.shape, 5, 72); if (!f || Math.hypot(f.g[0] - w[0], f.g[1] - w[1]) * RV_MM > 3.5 || Math.hypot(f.g[2] - w[2], f.g[3] - w[3]) > (K.length > 2 ? .45 : .2) || oth.some(b => rvGap(b[0], f.g) < b[1])) return; const r = rvRate(K, f.g), v = r.s - 1.5 * Math.hypot(f.g[2] - w[2], f.g[3] - w[3]); if (!best || v > best.v) best = { g: f.g, hb: f.hb, r, v }; };   // er kann kippen, aber nicht wandern; ein kleiner Ruck ist wahrscheinlicher als ein großer
  tryG(d.g);
  const fit = best ? best.r.cams.reduce((a, q) => a + q.hit, 0) / Math.max(1, best.r.cams.reduce((a, q) => a + q.vis, 0)) : 0;
  if (!good || fit < .8 || best.r.cams.filter(rvStrong).length < 2) {   // passt nicht rundum: vielleicht stärker gekippt. Einstich bleibt, Richtung ringsum durchprobieren
    const R = []; for (let u = -.5; u <= .51; u += .1) for (let v = -.5; v <= .51; v += .1) { const g = [d.g[0], d.g[1], d.g[2] + u, d.g[3] + v]; R.push([rvRate(K, g).s, g]); } R.sort((a, b) => b[0] - a[0]); R.slice(0, 4).forEach(r => tryG(r[1]));
  }
  K.forEach((k, i) => { k.D = keep[i][0]; k.old = keep[i][1]; });
  return best && best.r.cams.filter(rvStrong).length >= Math.min(2, K.length) ? best : null;
}
// Anteil der Bildfläche, der neu ist, aber zu keinem Dart gehört (je Kamera)
function rvLeft(S, K, add, edge = 4, now = false) {
  const G = [...S.darts, ...add]; return K.map(k => {
    const m = k.tm2 || (k.tm2 = new Uint8Array(k.w * k.h)); m.fill(0); G.forEach(d => rvSil(k, S.shape, d, m, 1, edge)); let n = 0; const { w, lo, hi } = k, dE = now ? k.D : k.dE;
    for (let y = 0; y < k.h; y++) for (let i = y * w + lo[y], e = y * w + hi[y]; i <= e; i++) if (dE[i] > 30 && !m[i] && !k.occ[i]) n++; return n / k.area; });
}
// alles abdecken, was schon da war: die Fläche von vorher und die Umrisse der bekannten Darts an ihrer jetzigen Stelle
function rvCover(S, K) { for (const k of K) { k.old.set(k.occ); S.darts.forEach(d => rvSil(k, S.shape, d, k.old, 1, 1, false)); } }
/* Ein ruhiges Bild je Kamera auswerten. A = Bilder { w, h, d } (fehlende Kamera: null), info.hand = zwischendurch war etwas Großes im Bild.
   Ergebnis: ev = 'hand' (warten), 'same', 'empty' (Board leer), 'pull' (Darts werden gezogen), 'fell' (Dart herausgefallen),
   'dart' (add = neue Darts), 'unclear' (etwas ist neu, passt aber nicht zusammen) */
function rvStep(S, A, info = {}) {
  let multi = S.darts.length > 0; const R = { ev: 'same', add: [], out: [] };
  S.k.forEach((k, i) => {
    k.live = false; let I = A[i]; if (!I || !k.E) return;
    const m = rvShift(I, k.E, k.GE, rvTone(I, k.E, k), k); k.sh = m ? rvShiftMax(m, k.w, k.h) : 0; if (k.sh > .15 && k.sh < 14) I = rvWarp(I, m);
    k.A = I; rvCompare(k, I, multi && !!k.B); k.live = k.nE < .4; if (k.nD > .11) R.hand = true;
  });
  const K = S.k.filter(k => k.live); R.live = K.length; R.sh = S.k.map(k => k.sh || 0); R.nB = S.k.map(k => k.live ? k.nB : 1); if (R.hand || !K.length) { R.ev = 'hand'; return R; }
  // stecken die bekannten Darts noch?
  for (const d of S.darts) d.was = { g: d.g.slice(), hb: d.hb };
  R.all = S.darts.slice();
  if (multi) {
    const real = [], bare = K.every(k => k.nE < .0012), calm = K.every(k => k.nB < .0006 && k.nV < .0006), n0 = S.darts.length;   // calm = gegenüber dem letzten Bild hat sich nichts getan: dann ist auch keiner weg
    if (bare) S.darts.forEach((d, j) => real.push(j));
    else if (!calm) for (let again = true, sc = S.darts.map((d, j) => [rvStill(S, j), j]).sort((a, b) => b[0] - a[0]).map(q => q[1]); again;) {   // ein gezogener Dart gibt den Blick auf die anderen frei: darum mehrmals nachsehen
      again = false; const all = S.darts, weak = sc.some(j => rvStill(S, j) <= .75);   // fehlt einer, die anderen zuerst nachführen (die deutlichsten vorweg): sonst beansprucht er den Platz eines gekippten
      for (const j of sc.slice()) {
        S.darts = sc.map(i => all[i]); const q = sc.indexOf(j), av = rvStill(S, q); if (av > .75 && !weak) continue;
        const f = rvFollow(S, q); if (f) { all[j].g = f.g; all[j].hb = f.hb; } else if (av < .5) { real.push(j); sc = sc.filter(i => i !== j); again = true; }
      }
      S.darts = all;
      if (real.length) { const H = rvAlone(S, K, all.map(d => ({ ...d, g: d.was.g, hb: d.was.hb }))); if (H.most && H.here) { all.forEach((d, j) => { d.g = H.pos[j].g; d.hb = H.pos[j].hb; }); real.length = 0; } }   // alle noch da, nur gekippt
    }
    if (real.length === n0) { R.out = S.darts; R.emptied = true; S.darts = []; S.pull = false; multi = false; K.forEach(k => { k.occ.fill(0); k.old.fill(0); k.D.set(k.dE); k.nB = k.nE; }); }
    else if (real.length) { R.out = real.map(j => S.darts[j]); S.darts = S.darts.filter((d, j) => !real.includes(j)); R.ev = info.hand === false ? 'fell' : 'pull'; S.pull = R.ev === 'pull'; }
  }
  if (!multi && K.every(k => k.nE < .0006)) { R.ev = 'empty'; return R; }
  if (S.pull) { R.left = rvLeft(S, K, []); if (Math.max(...R.left) > .02) R.ev = 'hand'; else { rvKeep(S); R.ev = 'pull'; } return R; }
  if (K.every(k => k.nB < .0006)) { if (R.ev === 'fell') rvKeep(S); return R; }
  const want = Math.max(1, 3 - S.darts.length), back = L => L.map(d => d.was ? { ...d, g: d.was.g, hb: d.was.hb } : d), away = (d, f) => Math.hypot(d.was.g[0] - f.g[0], d.was.g[1] - f.g[1]) * RV_MM;   // Abstand zum alten Einstich
  const set = H => { S.darts.forEach((d, j) => { d.g = H.pos[j].g; d.hb = H.pos[j].hb; }); }; let F, left, done = false;
  for (let pass = 0, again = true; again && pass < 2; pass++) {
    again = false; if (multi) rvCover(S, K); S.half = null; F = rvSearch(S, want); left = R.left = rvLeft(S, K, F.map(d => d.f));
    // viel Neues, das kein Dart erklärt: eine Hand oder ein Arm ist im Bild
    if (Math.max(...left) > (F.length ? .02 : .035) || (!F.length && K.some(k => k.wide0 > 90))) { R.ev = 'hand'; return R; }
    if (!F.length && multi && !pass) {   // nichts gefunden: haben sich die alten bewegt, stehen ihre Reste dem neuen im Weg. Nachführen, neu abdecken, nochmal suchen
      const H = rvAlone(S, K, S.darts); if (!H.all && H.pos.some((d, j) => rvApart(d.g, S.darts[j].g) > 1)) { set(H); again = true; continue; }
    }
    // „Neuer“ Dart, der in Wahrheit schon beim Einlesen steckte und jetzt gezogen wurde: das Board neu einlesen statt einen Wurf zu melden
    if (!multi && F.length && F.every(d => rvSign(K, d.f, S.shape) < 0)) { rvEmpty(S, S.k.map(k => k.live ? k.A : null)); R.ev = 'empty'; R.healed = true; return R; }
    // Darts dicht nebeneinander: erst die alten nachführen (der neue ist abgedeckt), dann den neuen mit ihren genauen Umrissen
    if (S.darts.length + F.length > 1 && F.length) for (let round = 0; round < 2; round++) {
      const old = S.darts, all = [...old, ...F.map(d => d.f)], near = (a, b) => rvGap(a.g, b.g) < 40; let any = false;
      S.darts = all; old.forEach((d, j) => { if (!F.some(f => near(d, f.f))) return; any = true; const f = rvFollow(S, j); if (f) { d.g = f.g; d.hb = f.hb; } }); S.darts = old;
      F.forEach((d, i) => { if (!all.some(b => b !== d.f && near(b, d.f))) return; any = true; S.darts = [...old, ...F.filter((x, z) => z !== i).map(x => x.f)]; rvCover(S, K); let b0 = null; const L = [];
        for (const g of [d.f.g, ...d.alts.map(a => a.f.g)]) { const z = rvFit(K, g, S.shape, all.some(b => b !== d.f && rvGap(b.g, g) < 22)); if (!z || old.some(b => rvGap(b.g, z.f.g) < 3.2)) continue; const ok = z.r.cams.filter(rvStrong).length, v = z.v + .35 * ok - .5 * z.r.cams.filter(rvBlind).length; L.push({ v, f: z.f, r: z.r }); if (!b0 || v > b0.v) b0 = L[L.length - 1]; }
        if (b0 && b0.r.s > d.r.s - .4) { d.f = b0.f; d.r = b0.r; d.v = b0.v; d.alts = L.filter(x => x !== b0 && rvApart(x.f.g, b0.f.g) > 1.5); } S.darts = old; });
      if (!any) break;
    }
    /* Ein „neuer“ Dart kann ein Trugbild aus den Resten angestoßener, gekippter Darts sein. Eine deutliche Spitze an neuer Stelle beweist einen
       echten Dart. Fehlt sie, oder steckt er im Einstich eines alten: erklären die anderen das Bild allein, dann war es kein Wurf. */
    for (let i = F.length - 1; i >= 0; i--) {
      const old = S.darts, f = F[i].f, L = [...old, ...F.filter((x, z) => z !== i).map(x => x.f)];
      S.darts = L; rvCover(S, K); const t = rvTipRate(K, f.g).filter(x => x != null), sure = t.some(x => x > .6) && !t.some(x => x < .3); S.darts = old;
      const g0 = R.out.findIndex(d => away(d, f) < (sure ? 1.5 : 3)); if (g0 >= 0) {   // ein Dart fehlt, und in seinem Einstich steckt ein „neuer“: derselbe, nur stark gekippt
        const d = R.out.splice(g0, 1)[0]; d.g = f.g; d.hb = f.hb; F.splice(i, 1); S.darts = R.all.filter(b => old.includes(b) || b === d); multi = true; R.emptied = false; if (!R.out.length) R.ev = 'same'; continue;
      }
      if (!L.some(b => rvGap(b.g, f.g) < 40)) continue;
      const on = old.findIndex(d => away(d, f) < 4), as = on < 0 ? null : L.map((d, z) => z === on ? { ...d, g: f.g, hb: f.hb } : d); if (sure && on < 0) continue;
      if (on >= 0 && away(old[on], f) < 3.5 && rvGap(old[on].g, f.g) < 4.5) {   // so dicht passen zwei Barrels kaum nebeneinander: es ist der alte, gekippt – außer beide zusammen erklären das Bild. Bleibt etwas übrig, nochmal suchen
        const H = rvAlone(S, K, as), B = H.most ? null : rvAlone(S, K, [...L, f]); if (H.here && !(B && B.most && B.here)) { F.splice(i, 1); set(H); done = H.most; if (!done) again = true; continue; }
      }
      for (const P of [old.length ? back(L) : null, K.length > 2 ? L : null, as]) {
        const H = P && rvAlone(S, K, P); if (H && (sure ? H.all && H.here : H.all || (on >= 0 && H.most && H.here))) { F.splice(i, 1); set(H); done = true; break; }
      }
    }
  }
  if (!F.length && S.half && multi) for (const P of [back(S.darts), S.darts]) { const H = rvAlone(S, K, P); if (H.all) { S.half = null; set(H); done = true; break; } }
  for (const d of F) {
    for (const a of d.alts) if (a.v > d.v - .25 && !(d.f.rival && d.f.rival.dv < d.v - a.v)) d.f.rival = { g: a.f.g, dv: d.v - a.v };
    const p = rvPick(d.f, S.board), str = d.r.cams.map(q => rvStrong(q)), dart = { g: d.f.g, hb: d.f.hb, x: p.x, y: p.y, seg: p.seg, p: p.p, alt: p.alt, mm: p.mm, ok: str.filter(Boolean).length, cams: str, s: d.r.s, sx: d.f.sx, sy: d.f.sy, seen: null };
    if (!S.darts.length && F.length === 1 && K.length > 1 && dart.ok === K.length && d.f.full > 60) rvLearn(S.shape, d.f);
    S.darts.push(dart); R.add.push(dart);
  }
  R.add.forEach(d => { const j = S.darts.indexOf(d); d.seen = rvThere(S, j, d.g); });
  if (R.add.length) {
    R.ev = 'dart';
    if (S.darts.length < 3) { R.left = rvLeft(S, K, []); R.more = Math.max(...R.left) > .0011 || R.left.reduce((a, b) => a + b, 0) > .0018; }   // da ist noch etwas: vielleicht ein zweiter Dart, gleich nochmal hinsehen
    if (R.more) { for (const k of K) R.add.forEach(d => rvSil(k, S.shape, d, k.occ, 1, 2)); R.half = S.half; return R; }
  }
  let open = false; if (R.ev === 'same' && multi && !done) { const H = rvAlone(S, K, S.darts); set(H); open = !H.most; }   // nur alte Darts haben sich bewegt? open = da ist noch etwas, das sie nicht erklären
  if (R.ev === 'same' && multi) {   // nichts Neues: fehlt ein Dart, der kaum zu sehen war? Die anderen erklären das Bild allein, und an seiner Stelle ist wieder viel Board zu sehen
    let top = 0, j0 = -1; S.darts.forEach((d, j) => {
      const v = rvFree(S, j); if (v != null && v >= .75) return; const f = rvFreed(S, K, j), freed = f.filter(q => q > .0022).length >= Math.min(2, K.length), w = f.reduce((a, b) => a + b, 0) + (v == null ? 0 : .001 * (1 - v));
      if ((freed || (v != null && v < .5)) && w > top && rvAlone(S, K, S.darts.filter(b => b !== d)).all) { top = w; j0 = j; } });
    if (j0 >= 0) { R.out = S.darts.splice(j0, 1); R.ev = info.hand === false ? 'fell' : 'pull'; S.pull = R.ev === 'pull'; }
  }
  if (R.ev === 'same') {
    const rest = multi ? rvLeft(S, K, [], 2, true) : left, big = rest.filter(v => v > .0015).length; if (S.half || open || big >= 2 || Math.max(...rest) > .003) R.ev = 'unclear'; else if (!multi) R.ev = 'empty';
  }
  if (R.ev !== 'unclear' && S.darts.length) rvKeep(S); R.half = S.half;
  return R;
}
/* Steckt der Dart im neuen Bild (+) oder steckte er im Bezugsbild (−)? Am Rand eines Darts ändert sich die Helligkeit fast überall,
   auf dem bloßen Board nur dort, wo gerade ein Draht kreuzt. −1…1, über alle Kameras. */
function rvSign(K, f, T) {
  const o = rvO1, q = rvO2; let a = 0, n = 0;
  for (const k of K) {
    const { c, w, h, old } = k, LA = I => (x, y) => { const xi = Math.round(x), yi = Math.round(y); if (xi < 0 || yi < 0 || xi >= w || yi >= h) return 0; const j = (yi * w + xi) * 3; return (I.d[j] + 2 * I.d[j + 1] + I.d[j + 2]) / 4; }, A = LA(k.A), E = LA(k.E);
    for (let mm = 4; mm <= 76; mm += 1.5) {
      rvAt(c, f.g, mm, o); rvAt(c, f.g, mm + 3, q); const px = o[0] - .5, py = o[1] - .5, l = Math.hypot(q[0] - o[0], q[1] - o[1]); if (l < .3 || px < 8 || py < 8 || px > w - 9 || py > h - 9 || old[Math.round(py) * w + Math.round(px)]) continue;
      const nx = -(q[1] - o[1]) / l, ny = (q[0] - o[0]) / l, r = rvThick(T, mm - f.hb) * c.f / o[2] / RV_MM;
      for (const sd of [-1, 1]) { const i = sd * (r - 1.4), u = sd * (r + 1.8), z = I => Math.abs(I(px + i * nx, py + i * ny) - I(px + u * nx, py + u * ny)), d = z(A) - z(E); n++; if (d > 10) a++; else if (d < -10) a--; }
    }
  }
  return n ? a / n : 0;
}
/* Leeres Board frisch einlesen: folgt dem langsam wechselnden Licht. Hat sich eine Kamera dabei etwas verschoben, ihre Lage an den Drähten
   nachmessen. Liefert die neuen Kamerawerte { i: x } oder null. */
function rvFresh(S, A) {
  let out = null;
  S.k.forEach((k, i) => {
    if (!k.live || !A[i]) return; let I = k.A;
    if (k.sh > .4) { const t = rvTrack(A[i], S.x[i], S.g); if (t && t.rms < 1.1 && t.x.every(isFinite)) { const n = rvPrep(t.x, k.w, k.h); S.x[i] = t.x; Object.assign(k, { c: n.c, lo: n.lo, hi: n.hi, area: n.area }); (out = out || {})[i] = t.x; I = A[i]; } }
    k.E = I; k.GE = rvGrad(I); k.B = null; k.occ.fill(0);
  });
  return out;
}
// Unklarer Fund nach mehreren Versuchen: die beste Vermutung als unsicheren Dart übernehmen (null, wenn sie zu schwach ist)
function rvTake(S) {
  const b = S.half, K = S.k.filter(k => k.live); S.half = null; if (!b || !K.length || b.ok < 1 || b.bl || b.r.s / K.length < .2 || (!S.darts.length && rvSign(K, b.f, S.shape) < 0)) return null;
  const p = rvPick(b.f, S.board), d = { g: b.f.g, hb: b.f.hb, x: p.x, y: p.y, seg: p.seg, p: Math.min(p.p, .5), alt: p.alt, mm: p.mm, ok: b.ok, cams: b.r.cams.map(q => rvStrong(q)), s: b.r.s, sx: b.f.sx, sy: b.f.sy, seen: null };
  S.darts.push(d); d.seen = rvThere(S, S.darts.length - 1, d.g); rvKeep(S); return d;
}
// Unklares, das kein Dart ist, als gegeben hinnehmen (sonst würde es bei jedem Bild neu gemeldet)
function rvSkip(S) { S.half = null; if (S.darts.length) rvKeep(S); else rvEmpty(S, S.k.map(k => k.live ? k.A : null)); }

/* ---------- Aufträge ---------- */
// mehrere Aufnahmen derselben Kamera (RGBA) mitteln: das Rauschen wird kleiner
function rvMean(L, w, h) {
  const n = w * h * 3, m = L.length, o = new Uint8Array(n), s = m > 1 ? new Uint16Array(n) : o;
  for (const b of L) { const a = new Uint8ClampedArray(b); for (let i = 0, j = 0; j < n; i += 4, j += 3) { s[j] += a[i]; s[j + 1] += a[i + 1]; s[j + 2] += a[i + 2]; } }
  if (m > 1) for (let j = 0, r = m >> 1; j < n; j++) o[j] = (s[j] + r) / m;
  return { w, h, d: o };
}
const RVJ = { S: null, id: 0 };
const rvPlain = d => ({ id: d.id, g: d.g, hb: d.hb, x: d.x, y: d.y, seg: d.seg, p: d.p, alt: d.alt, mm: d.mm, ok: d.ok, cams: d.cams, s: d.s, sx: d.sx, sy: d.sy });
/* Ein Auftrag der App (m.do), Antwort als einfache Daten. Bilder: m.imgs = je Kamera eine Liste RGBA-Puffer (null = Kamera fehlt), m.size = [w, h] je Kamera.
   seek: das Board in jedem Bild suchen (P: Startwerte je Kamera oder null) · cal: Netze an den Drähten einstellen (turn = vorher die 20 suchen, 'must' = ohne klare Antwort nachfragen) · start: leeres Board einlesen · step: auswerten ·
   take: beste Vermutung übernehmen (oder als „kein Dart“ abhaken) · resume: liegen gebliebene Darts gehören zum Board, weiter geht's */
function rvJob(m) {
  const A = m.imgs ? m.imgs.map((L, i) => L && L.length ? rvMean(L, m.size[i][0], m.size[i][1]) : null) : null, S = RVJ.S;
  if (m.do === 'seek') { const R = A.map(I => I ? rvSeek(I) : null); return { P: R.map(r => r && r.p), v: R.map(r => r ? +r.v.toFixed(2) : 0) }; }
  if (m.do === 'cal') {
    let P = m.P, o = null; const seen = A.map((I, i) => rvMeasure(I, rvCam(P[i], I.w, I.h)).length), bad = seen.map((n, i) => n < 150 ? i : -1).filter(i => i >= 0); if (bad.length) return { bad };
    if (m.turn) { o = rvOrient(A, P); if (o.sure) P = P.map((p, i) => rvTurnP(p, o.rot[i])); else if (m.turn === 'must') return { ask: true, lead: o.lead, score: o.score }; else o = null; }
    const same = !o || o.rot.every(r => r === 0), C = rvCalibrate(A, P, { g: same ? m.g : null, iter: m.iter }); if (!C) return { bad: A.map((I, i) => i) };
    // Schlusskontrolle: ein richtiges Netz passt auf etwa .2 mm. Bleibt ein großer Rest (oder ein mittlerer trotz einer Linse, die es nicht gibt), liegt es falsch
    const odd = C.x.map((x, i) => C.mm[i] > .42 || (C.mm[i] > .27 && Math.abs(x[9]) > .35) ? i : -1).filter(i => i >= 0); if (odd.length) return { bad: odd };
    return { x: C.x, g: C.g, rms: C.rms, mm: C.mm, n: C.n, rot: o ? o.rot : null, lead: o ? o.lead : null };
  }
  if (m.do === 'start') { const T = rvState(m.x, m.g, m.size, m.shape); rvEmpty(T, A); RVJ.S = T; RVJ.id = m.id0 || 0; return { ok: true }; }
  if (!S) return { ev: 'off' };
  if (m.do === 'resume') { S.pull = false; return { ok: true, n: S.darts.length }; }
  if (m.do === 'take') { const d = rvTake(S); if (!d) rvSkip(S); else d.id = ++RVJ.id; return { dart: d ? rvPlain(d) : null, n: S.darts.length }; }
  if (m.do === 'step') {
    const n0 = S.shape.n, R = rvStep(S, A, m.info || {}); for (const d of R.add) d.id = ++RVJ.id;
    const x = R.ev === 'empty' && !R.healed ? rvFresh(S, A) : null;
    return { ev: R.ev, more: !!R.more, emptied: !!R.emptied, healed: !!R.healed, add: R.add.map(rvPlain), out: R.out.map(rvPlain), n: S.darts.length, x, sh: R.sh, live: S.k.map(k => !!k.live), nE: S.k.map(k => k.live ? k.nE : null), nB: R.nB, left: R.left || null,
      half: R.half ? { x: R.half.f.g[0], y: R.half.f.g[1], ok: R.half.ok, s: R.half.r.s } : null, shape: S.shape.n !== n0 ? { hb: S.shape.hb, n: S.shape.n, r: Array.from(S.shape.r, v => +v.toFixed(2)) } : null };
  }
  return { ok: true };
}
// Läuft diese Datei als Rechen-Faden (new Worker), nimmt sie Aufträge entgegen und das Bild am Schirm bleibt flüssig
if (typeof document === 'undefined' && typeof importScripts === 'function') onmessage = e => {
  const t = Date.now(); let r; try { r = rvJob(e.data); } catch (x) { r = { err: String(x && x.stack || x).slice(0, 400) }; } r.id = e.data.id; r.ms = Date.now() - t; postMessage(r);
};
