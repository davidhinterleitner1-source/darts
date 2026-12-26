/* =========================================================
   Kamera-Erkennung (Beta): eine Handykamera auf dem Stativ erkennt neue Darts im Board
   und schlägt sie in der Einzeldart-Eingabe vor. Alles läuft auf dem Gerät – kein Bild verlässt es
   (außer als Live-Bild direkt im eigenen WLAN an den eigenen PC).
   Ablauf: Board automatisch finden (rote/grüne Ringe → Ellipse → Lage im Raum → Feinabgleich an
   allen Drähten) → Bildvergleich vorher/nachher → Dart-Achse in voller Auflösung bis zum Ende
   der Stahlspitze verfolgen → Segment.
   ========================================================= */
const CAM = { on: false, stream: null, video: null, cv: null, ctx: null, w: 0, h: 0, timer: 0,
  prev: null, ref: null, clean: null, mask: null, moving: false, still: 0, H: null, Hi: null,
  onBoard: [], visit: [], cal: null, calPts: [], page: false, last: '', hi: [], hiK: 0, hiRef: null, hiAt: 0, busy: false };
const CAM_ORDER = [6, 13, 4, 18, 1, 20, 5, 12, 9, 14, 11, 8, 16, 7, 19, 3, 17, 2, 15, 10];   // gegen den Uhrzeigersinn ab „rechts“
const CAM_DARK = [20, 18, 13, 10, 2, 3, 7, 8, 14, 12];   // schwarze Segmente – ihr Doppel und Triple ist rot
const CAM_R = { bull: 6.35 / 170, obull: 15.9 / 170, t1: 99 / 170, t2: 107 / 170, d1: 162 / 170 };
const CAM_CAL = [
  ['20', 'oben', [0, -1]], ['6', 'rechts', [1, 0]], ['3', 'unten', [0, 1]], ['11', 'links', [-1, 0]]
];

/* ---------- Geometrie ---------- */
// lineares Gleichungssystem (erweiterte Matrix n × (n+1)), Gauß mit Pivotsuche
function camSolve(M) {
  const n = M.length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = M[r][c] / M[c][c]; if (!f) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}
// Homographie aus 4 Punktpaaren (src → dst)
function camHomog(src, dst) {
  const M = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    M.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  const h = camSolve(M);
  return h ? [...h, 1] : null;
}
function camMap(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}
function camMul3(A, B) {
  const C = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
  return C;
}
function camInv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  if (!det) return null;
  return [A / det, (c * h - b * i) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, (c * d - a * f) / det, C / det, (b * g - a * h) / det, (a * e - b * d) / det];
}
const camT3 = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
// Drehung des Boards um den Winkel p (gleiche Richtung wie die Segment-Reihenfolge)
const camRot = p => [Math.cos(p), Math.sin(p), 0, -Math.sin(p), Math.cos(p), 0, 0, 0, 1];
// Board-Koordinate (Radius 1 = Außenkante Doppel, y nach unten) → Segment
function camSeg(x, y) {
  const r = Math.hypot(x, y);
  if (r <= CAM_R.bull) return { m: 2, n: 25 };
  if (r <= CAM_R.obull) return { m: 1, n: 25 };
  if (r > 1) return { m: 0, n: 0 };
  const deg = (Math.atan2(-y, x) * 180 / Math.PI + 360) % 360;
  const n = CAM_ORDER[Math.round(deg / 18) % 20];
  const m = r >= CAM_R.d1 ? 2 : r >= CAM_R.t1 && r <= CAM_R.t2 ? 3 : 1;
  return { m, n };
}
/* Weitwinkel-Verzerrung (Ring-Kameras): eine radiale Stufe k1 um die Bildmitte, in Einheiten der halben
   längeren Bildseite. Die Homographie gilt im entzerrten Bild; k1 = 0 (Handy) ändert nichts. */
function camDist(x, y) {
  const k = CAM.k1; if (!k) return [x, y];
  const dx = (x - .5) * CAM.dsx, dy = (y - .5) * CAM.dsy, f = 1 + k * (dx * dx + dy * dy);
  return [.5 + (x - .5) * f, .5 + (y - .5) * f];
}
function camUndist(x, y) {
  const k = CAM.k1; if (!k) return [x, y];
  let ux = x, uy = y;
  for (let i = 0; i < 12; i++) { const dx = (ux - .5) * CAM.dsx, dy = (uy - .5) * CAM.dsy, f = 1 + k * (dx * dx + dy * dy); ux = .5 + (x - .5) / f; uy = .5 + (y - .5) / f; }
  return [ux, uy];
}
// Bild (0…1, wie die Kamera es liefert) ↔ Board (Radius 1 = Außenkante Doppel)
function camI2B(x, y) { const [u, v] = camUndist(x, y); return camMap(CAM.H, u, v); }
function camB2I(u, v) { const [x, y] = camMap(CAM.Hi, u, v); return camDist(x, y); }
function camSetCal(pts, k1, vw, vh) {
  CAM.cal = pts && pts.length === 4 ? pts : null;
  CAM.H = CAM.cal ? camHomog(CAM.cal, CAM_CAL.map(c => c[2])) : null;
  CAM.Hi = CAM.cal ? camHomog(CAM_CAL.map(c => c[2]), CAM.cal) : null;
  CAM.k1 = CAM.cal && k1 ? k1 : 0;
  if (vw && vh) { CAM.vw = vw; CAM.vh = vh; }
  const mx = Math.max(CAM.vw || 1, CAM.vh || 1); CAM.dsx = 2 * (CAM.vw || 1) / mx; CAM.dsy = 2 * (CAM.vh || 1) / mx;
  CAM.mask = null; CAM.ref = null; CAM.hiRef = null; CAM.onBoard = []; CAM.pose = undefined; CAM.hull = null;
  // nur den Bereich ums Board auswerten – mehr Pixel pro Segment
  CAM.crop = null;
  if (CAM.Hi && CAM.flat) {
    /* Ring-Kamera schaut flach übers Board: die Darts ragen weit aus der Board-Ebene heraus.
       Ausgewertet wird der ganze Raum vor dem Board (Zylinder bis ≈ 17 cm Höhe), nicht nur die Scheibe. */
    const P = camPoseFrom(CAM.Hi, CAM.vw, CAM.vh), pts = [];
    if (P) for (const z of [0, .35, .7, 1.05]) for (let a = 0; a < 48; a++) {
      const t = a / 48 * Math.PI * 2, X = [0, 1, 2].map(i => 1.2 * Math.cos(t) * P.r1[i] + 1.2 * Math.sin(t) * P.r2[i] + z * P.r3[i] + P.t[i]);
      if (X[2] > .05) pts.push(camDist(...camProj(P, X)));
    }
    const hull = camHull(pts.map(([x, y]) => [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]));
    if (hull.length >= 3) {
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const [x, y] of hull) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      if (x1 - x0 > .05 && y1 - y0 > .05) { CAM.crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; CAM.hull = hull; }
    }
  } else if (CAM.Hi) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (let a = 0; a < 48; a++) { const t = a / 48 * Math.PI * 2, [x, y] = camB2I(1.22 * Math.cos(t), 1.22 * Math.sin(t)); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1);
    if (x1 - x0 > .05 && y1 - y0 > .05) CAM.crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
}
// konvexe Hülle (gegen den Uhrzeigersinn im Bild gesehen egal – Test über gleiches Vorzeichen)
function camHull(P) {
  const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// Kalibrierung aus einer Homographie Board → Bild (0…1) übernehmen: als die vier bekannten Punkte speichern
function camCalFromH(Hn) { return CAM_CAL.map(c => camMap(Hn, c[2][0], c[2][1])); }
/* Lage der Kamera aus der Kalibrierung schätzen (Brennweite über die Rechtwinkligkeit des Boards).
   Damit weiß die App, in welche Richtung im Bild ein Dart aus dem Board „herausragt“ –
   der Flight liegt immer auf dieser Seite, die Spitze auf der anderen. */
function camPose() {
  const v = CAM.video, h = CAM.Hi;
  if (!h || !v || !v.videoWidth) return null;
  return camPoseFrom(h, v.videoWidth, v.videoHeight);
}
// dasselbe für eine beliebige Homographie Board → Bild (0…1) bei Bildgröße vw × vh
function camPoseFrom(h, vw, vh) {
  const cx = vw / 2, cy = vh / 2;
  const a = [h[0] * vw - cx * h[6], h[1] * vw - cx * h[7], h[2] * vw - cx * h[8]];
  const b = [h[3] * vh - cy * h[6], h[4] * vh - cy * h[7], h[5] * vh - cy * h[8]];
  const c = [h[6], h[7], h[8]];
  const cand = [-(a[0] * a[1] + b[0] * b[1]) / (c[0] * c[1]), (a[0] * a[0] + b[0] * b[0] - a[1] * a[1] - b[1] * b[1]) / (c[1] * c[1] - c[0] * c[0])]
    .filter(x => isFinite(x) && x > 0).map(Math.sqrt).filter(f => f > .3 * Math.max(vw, vh) && f < 6 * Math.max(vw, vh));
  const f = cand.length ? cand.reduce((x, y) => x + y) / cand.length : .8 * Math.max(vw, vh);
  let r1 = [a[0] / f, b[0] / f, c[0]], r2 = [a[1] / f, b[1] / f, c[1]], t = [a[2] / f, b[2] / f, c[2]];
  const k = (t[2] < 0 ? -1 : 1) / Math.hypot(...r1);
  [r1, r2, t] = [r1, r2, t].map(q => q.map(x => x * k));
  let r3 = [r1[1] * r2[2] - r1[2] * r2[1], r1[2] * r2[0] - r1[0] * r2[2], r1[0] * r2[1] - r1[1] * r2[0]];
  const n = Math.hypot(...r3); r3 = r3.map(x => x / n);
  if (r3[0] * -t[0] + r3[1] * -t[1] + r3[2] * -t[2] < 0) r3 = r3.map(x => -x);   // zur Kamera hin = zum Werfer
  return { f, cx, cy, vw, vh, r1, r2, r3, t };
}
function camProj(P, X) { return [(P.f * X[0] / X[2] + P.cx) / P.vw, (P.f * X[1] / X[2] + P.cy) / P.vh]; }
// Richtung (in Ausschnitt-Pixeln), in die ein Dart an Board-Stelle (bx, by) aus dem Board ragt
function camOut(bx, by) {
  if (CAM.pose === undefined) CAM.pose = camPose();
  const P = CAM.pose; if (!P) return null;
  const X0 = [0, 1, 2].map(i => bx * P.r1[i] + by * P.r2[i] + P.t[i]), X1 = X0.map((x, i) => x + .5 * P.r3[i]);
  if (X1[2] <= 0) return null;
  const p0 = camProj(P, X0), p1 = camProj(P, X1), c = CAM.crop || { w: 1, h: 1 };
  return [(p1[0] - p0[0]) / c.w * CAM.w, (p1[1] - p0[1]) / c.h * CAM.h];
}
// Pixel im Ausschnitt → Stelle im ganzen Kamerabild (0…1)
function camN(x, y) { const c = CAM.crop || { x: 0, y: 0, w: 1, h: 1 }; return [c.x + (x + .5) / CAM.w * c.w, c.y + (y + .5) / CAM.h * c.h]; }

/* ---------- Kamera ---------- */
const camSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
const camDesk = () => !!(window.matchMedia && !matchMedia('(pointer: coarse)').matches);
async function camStart(stream) {
  if (CAM.on) return true;
  try {
    // möglichst hohe Auflösung: die Stahlspitze ist nur 2 mm dick
    CAM.stream = stream || await navigator.mediaDevices.getUserMedia({ audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1920 } } });
  } catch (e) {
    camSay(e && e.name === 'NotAllowedError' ? 'Kamera nicht erlaubt – in den Einstellungen freigeben' : 'Keine Kamera gefunden');
    return false;
  }
  let dock = document.getElementById('cam-dock');
  if (!dock) {
    dock = document.createElement('div'); dock.id = 'cam-dock';
    dock.innerHTML = '<video playsinline muted autoplay></video><canvas class="cam-ov"></canvas>';
    document.body.appendChild(dock);
    const ov = dock.querySelector('.cam-ov');
    ov.addEventListener('pointerdown', camDown); ov.addEventListener('pointermove', camMove);
    ov.addEventListener('pointerup', camUp); ov.addEventListener('pointercancel', camUp);
  }
  CAM.video = dock.querySelector('video');
  CAM.video.srcObject = CAM.stream;
  try { await CAM.video.play(); } catch (e) { }
  await new Promise(r => { if (CAM.video.videoWidth) r(); else CAM.video.onloadedmetadata = () => r(); setTimeout(r, 3000); });
  CAM.on = true; CAM.prev = CAM.ref = CAM.mask = CAM.clean = CAM.hiRef = null; CAM.onBoard = []; CAM.moving = false; CAM.still = 0;
  camSetCal(APP.settings.camCal);
  clearInterval(CAM.timer); CAM.timer = setInterval(camTick, 110);
  camLayout();
  return true;
}
function camStop() {
  clearInterval(CAM.timer); CAM.timer = 0; CAM.on = false;
  if (CAM.stream) CAM.stream.getTracks().forEach(t => t.stop());
  CAM.stream = null; CAM.hi = []; CAM.hiRef = null; CAM.gcv = null;
  const dock = document.getElementById('cam-dock'); if (dock) dock.remove();
  document.querySelectorAll('.cambtn').forEach(b => b.classList.remove('on'));
}
// Hinweis auf der Kamera-Seite, sonst als kurze Meldung
function camSay(t) { const e = document.getElementById('cam-info'); if (e) e.innerHTML = t; else if (typeof toast === 'function') toast(String(t).replace(/<[^>]+>/g, '')); }
// Größe und Platz der Vorschau: groß auf der Kamera-Seite, klein im Match
function camLayout() {
  const dock = document.getElementById('cam-dock'), v = CAM.video;
  if (!dock || !v || !v.videoWidth) return;
  const ar = v.videoWidth / v.videoHeight;
  let w, h;
  if (CAM.page) {
    const slot = document.querySelector('.cam-slot');
    const top = slot ? slot.getBoundingClientRect().top : 80;
    w = Math.min(innerWidth - 24, 560); h = w / ar;
    const maxH = innerHeight * .56; if (h > maxH) { h = maxH; w = h * ar; }
    if (slot) slot.style.height = h + 'px';
    dock.className = 'big'; dock.style.top = top + 'px';
  } else {
    w = 40; h = w / ar; dock.className = 'mini'; dock.style.top = '';
  }
  dock.style.width = w + 'px'; dock.style.height = h + 'px';
  const ov = dock.querySelector('.cam-ov');
  ov.width = Math.round(w * 2); ov.height = Math.round(h * 2);
  camDraw();
}

/* ---------- Bilder holen ---------- */
// Board-Ausschnitt verkleinert (für die schnelle Bewegungs-/Änderungssuche), als RGB
function camGray() {
  const v = CAM.video; if (!v || !v.videoWidth) return null;
  const c = CAM.crop || { x: 0, y: 0, w: 1, h: 1 }, sw = c.w * v.videoWidth, sh = c.h * v.videoHeight;
  let W = CAM.flat ? 640 : 480, H = Math.round(W * sh / sw);
  if (H > 560) { H = 560; W = Math.round(H * sw / sh); }
  if (!CAM.cv || CAM.w !== W || CAM.h !== H) {
    CAM.cv = document.createElement('canvas'); CAM.cv.width = W; CAM.cv.height = H;
    CAM.ctx = CAM.cv.getContext('2d', { willReadFrequently: true }); CAM.w = W; CAM.h = H; CAM.mask = null; CAM.prev = CAM.ref = null;
  }
  CAM.ctx.drawImage(v, c.x * v.videoWidth, c.y * v.videoHeight, sw, sh, 0, 0, W, H);
  // Farbe behalten: eine silberne Spitze auf hellem Feld fällt nur im Farbton auf
  const d = CAM.ctx.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H * 3);
  for (let i = 0, j = 0; j < g.length; i += 4, j += 3) { g[j] = d[i]; g[j + 1] = d[i + 1]; g[j + 2] = d[i + 2]; }
  return g;
}
// ganzes Kamerabild (höchstens max Pixel lang) als RGBA
function camGrab(max) {
  const v = CAM.video; if (!v || !v.videoWidth) return null;
  const k = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(v, 0, 0, w, h);
  return { d: x.getImageData(0, 0, w, h).data, w, h };
}
const camCropKey = () => { const c = CAM.crop; return c ? [c.x, c.y, c.w, c.h].map(v => v.toFixed(5)).join() : ''; };
// ein weiteres ruhiges Bild ins Mittel aufnehmen (höchstens 5; first = Bewegung war dazwischen, neu beginnen)
function camAcc(first) {
  const v = CAM.video, c = CAM.crop || { x: 0, y: 0, w: 1, h: 1 }, sw = c.w * v.videoWidth, sh = c.h * v.videoHeight, k = Math.min(1, 1600 / Math.max(sw, sh)), w = Math.round(sw * k), h = Math.round(sh * k);
  let A = CAM.acc;
  if (!A) { A = CAM.acc = { cv: document.createElement('canvas'), n: 0, key: '' }; }
  if (A.cv.width !== w || A.cv.height !== h) { A.cv.width = w; A.cv.height = h; A.n = 0; }
  if (first || A.key !== camCropKey()) { A.n = 0; A.key = camCropKey(); }
  A.n = Math.min(5, A.n + 1);
  const g = A.cv.getContext('2d', { willReadFrequently: true });
  g.globalAlpha = 1 / A.n; g.drawImage(v, c.x * v.videoWidth, c.y * v.videoHeight, sw, sh, 0, 0, w, h); g.globalAlpha = 1;
}
// Board-Ausschnitt in voller Auflösung – zwei Puffer im Wechsel (Referenz und aktuelles Bild)
function camHiGrab() {
  const v = CAM.video; if (!v || !v.videoWidth) return null;
  const c = CAM.crop || { x: 0, y: 0, w: 1, h: 1 }, sw = c.w * v.videoWidth, sh = c.h * v.videoHeight;
  const k = Math.min(1, 1600 / Math.max(sw, sh)), w = Math.round(sw * k), h = Math.round(sh * k);
  CAM.hiK ^= 1;
  let cv = CAM.hi[CAM.hiK];
  if (!cv || cv.width !== w || cv.height !== h) { cv = CAM.hi[CAM.hiK] = document.createElement('canvas'); cv.width = w; cv.height = h; }
  const A = CAM.flat && CAM.acc;   // Ring-Kamera: Mittel der ruhigen Bilder (die Stahlspitze geht sonst im Rauschen unter)
  if (A && A.n >= 2 && A.key === camCropKey() && A.cv.width === w && A.cv.height === h) cv.getContext('2d', { willReadFrequently: true }).drawImage(A.cv, 0, 0);
  else cv.getContext('2d', { willReadFrequently: true }).drawImage(v, c.x * v.videoWidth, c.y * v.videoHeight, sw, sh, 0, 0, w, h);
  CAM.hiAt = Date.now();
  return cv;
}

/* ---------- Bildvergleich ---------- */
// nur das Board (etwas Rand) auswerten
function camMask() {
  const W = CAM.w, H = CAM.h, m = new Uint8Array(W * H);
  let n = 0;
  if (CAM.hull) {   // Ring-Kamera: der Raum vor dem Board (konvexe Hülle)
    const hl = CAM.hull, L = hl.length; let sg = 0;
    for (let i = 0; i < L; i++) { const a = hl[i], b = hl[(i + 1) % L]; sg += (b[0] - a[0]) * (b[1] + a[1]); }
    sg = sg > 0 ? -1 : 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const [u, v] = camN(x, y); let ins = true;
      for (let i = 0; i < L && ins; i++) { const a = hl[i], b = hl[(i + 1) % L]; if (sg * ((b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0])) < 0) ins = false; }
      if (ins) { m[y * W + x] = 1; n++; }
    }
    CAM.maskN = n;
    return m;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = camI2B(...camN(x, y));
    if (u * u + v * v < 1.2 * 1.2) { m[y * W + x] = 1; n++; }
  }
  CAM.maskN = n;
  return m;
}
// Unterschied eines Pixels zur Referenz. Gleichmäßig dunkler bei gleicher Farbe = Schatten: zählt kaum.
// (Ein dunkles Barrel auf hellem Feld ist viel dunkler als jeder Schatten – das bleibt ein Dart.)
function camPxDiff(r, g, b, R, G, B) {
  const dr = r - R, dg = g - G, db = b - B;
  const v = Math.max(dr < 0 ? -dr : dr, dg < 0 ? -dg : dg, db < 0 ? -db : db);
  if (v > 8 && dr < 4 && dg < 4 && db < 4 && R + G + B > 60) {
    // gemeinsamer Abdunkelungs-Faktor (helle Kanäle zählen mehr – dunkle sind verrauscht)
    const k = (r * R + g * G + b * B) / (R * R + G * G + B * B);
    if (k > .4 && k < .97) {
      const e = Math.max(Math.abs(r - k * R), Math.abs(g - k * G), Math.abs(b - k * B));
      if (e < 5 + .04 * Math.max(R, G, B)) return v * .1;
    }
  }
  return v;
}
// Belichtung und Weißabgleich des Handys schwanken: Verhältnis je Farbkanal schätzen (Median übers Board)
function camGain(a, b) {
  const k = [1, 1, 1], m = CAM.mask, N = m.length, step = Math.max(1, Math.floor(N / 4000));
  for (let c = 0; c < 3; c++) {
    const q = [];
    for (let i = (c * 7) % step; i < N; i += step) if (m[i] && b[i * 3 + c] > 30) q.push(a[i * 3 + c] / b[i * 3 + c]);
    if (q.length > 200) { q.sort((u, v) => u - v); k[c] = Math.min(1.5, Math.max(.67, q[q.length >> 1])); }
  }
  return k;
}
function camDiff(a, b, thr, shadow) {
  const N = CAM.mask.length, out = new Uint8Array(N), k = camGain(a, b); let n = 0;
  for (let i = 0, j = 0; i < N; i++, j += 3) {
    if (!CAM.mask[i]) continue;
    const R = b[j] * k[0], G = b[j + 1] * k[1], B = b[j + 2] * k[2];
    const v = shadow ? camPxDiff(a[j], a[j + 1], a[j + 2], R, G, B) : Math.max(Math.abs(a[j] - R), Math.abs(a[j + 1] - G), Math.abs(a[j + 2] - B));
    if (v > thr) { out[i] = 1; n++; }
  }
  return { m: out, n };
}
/* USB-Kameras rauschen stark: verstreute Einzelpunkte ändern sich in jedem Bild. Ein Dart (oder eine Hand) ist dagegen
   eine geschlossene Fläche – nur Stellen behalten, an denen sich auch die Nachbarn geändert haben. */
function camDense(D, W, H) {
  const m = D.m, core = new Uint8Array(m.length), out = new Uint8Array(m.length); let n = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x; if (!m[i]) continue;
    if (m[i - W - 1] + m[i - W] + m[i - W + 1] + m[i - 1] + m[i + 1] + m[i + W - 1] + m[i + W] + m[i + W + 1] >= 4) core[i] = 1;
  }
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {   // den Rand der Fläche wieder dazunehmen
    const i = y * W + x; if (!m[i]) continue;
    if (core[i] || core[i - 1] || core[i + 1] || core[i - W] || core[i + W]) { out[i] = 1; n++; }
  }
  return { m: out, n };
}
// Mittel der letzten ruhigen Bilder (weniger Rauschen)
function camMean(L) {
  if (L.length < 2) return L[0];
  const n = L.length, o = new Uint8Array(L[0].length);
  for (let i = 0; i < o.length; i++) { let v = 0; for (let k = 0; k < n; k++) v += L[k][i]; o[i] = v / n + .5; }
  return o;
}
// wie länglich ist eine Fläche? Ein Dart ist von der Seite immer ein Strich
function camElong(px, W) { return camShape(px, W).el; }
// Schwerpunkt, Längsachse (Einheitsvektor) und Länglichkeit einer Fläche
function camShape(px, W) {
  let mx = 0, my = 0; for (const k of px) { mx += k % W; my += (k / W) | 0; } mx /= px.length; my /= px.length;
  let a = 0, b = 0, c = 0;
  for (const k of px) { const dx = k % W - mx, dy = ((k / W) | 0) - my; a += dx * dx; b += dy * dy; c += dx * dy; }
  a /= px.length; b /= px.length; c /= px.length;
  const tr = (a + b) / 2, q = Math.sqrt(Math.max(0, tr * tr - (a * b - c * c))), th = .5 * Math.atan2(2 * c, a - b);
  return { c: [mx, my], ax: [Math.cos(th), Math.sin(th)], el: Math.sqrt((tr + q) / Math.max(.25, tr - q)) };
}
function camTick() {
  if (CAM.on && CAM.page && !document.querySelector('#app .cam-page')) {   // Seite verlassen → Kamera aus
    CAM.page = false; camLinkClose(); document.body.classList.remove('cam-linked'); return camStop();
  }
  if (!CAM.on || document.hidden) return;
  if (!CAM.page && !camGameOn()) { camLinkClose(); return camStop(); }   // Match bzw. Training verlassen
  if (CAMLINK.role === 'view' || !CAM.H || CAM.busy) return;   // am PC: das Handy erkennt selbst und schickt die Treffer
  const g = camGray(); if (!g) return;
  if (!CAM.mask) CAM.mask = camMask();
  if (!CAM.prev || !CAM.ref) { CAM.prev = CAM.ref = CAM.clean = g; CAM.hiRef = camHiGrab(); return; }
  const mot = camDiff(g, CAM.prev, 22).n;
  CAM.prev = g;
  if (mot > Math.max(6, CAM.maskN * .0004)) { CAM.moving = true; CAM.still = 0; return; }
  if (++CAM.still < 3) return;
  // nach einer Bewegung sofort, sonst alle ~0,5 s nachsehen – ein einzelner Dart ist oft zu klein für „Bewegung“
  if (CAM.moving || CAM.still % 5 === 0) { CAM.moving = false; camChange(g); }
}
// Bild hat sich beruhigt: was ist seit dem letzten Stand dazugekommen?
function camChange(g, emit = camEvent) {
  const W = CAM.w, d0 = camDiff(g, CAM.ref, 26, true), d = CAM.flat ? camDense(d0, W, CAM.h) : d0, hiOld = CAM.hiRef;
  CAM.ref = g;
  // Ring-Kamera: ein Dart direkt vor der Kamera füllt viel vom Bild – erst eine sehr große Änderung ist eine Hand
  const minPx = Math.max(12, CAM.maskN * (CAM.flat ? .0006 : .0004)), maxPx = CAM.maskN * (CAM.flat ? .3 : .09);
  if (d.n < minPx) { if (Date.now() - CAM.hiAt > 8000) CAM.hiRef = camHiGrab(); return; }
  CAM.hiRef = camHiGrab();
  if (d.n > maxPx) { CAM.clean = g; return emit({ reset: true }); }   // Hand, Person oder Licht – neu anfangen
  const raw = camBlobs(d.m, W, CAM.h).filter(b => b.length >= minPx * .3);
  // ein Dart hat immer einen länglichen Teil (Barrel/Spitze) – außer der Flight steht breit im Bild, dann ist die Fläche aber groß
  const blobs = camMerge(raw, W).filter(g => g.b.length >= minPx * .6 && (g.el >= 1.5 || g.b.length > 10 * minPx)).map(g => g.b);
  if (CAM.debug) CAM.debug.push({ n: d.n, raw: raw.map(b => b.length + '/' + camElong(b, W).toFixed(1)), blobs: blobs.map(b => b.length) });
  if (!blobs.length) return;
  // sieht die Stelle wieder aus wie das leere Board? Dann wurde gezogen, nicht geworfen
  const back = camLikeClean(blobs[0], g);
  if (blobs.length > 1 && blobs[1].length > blobs[0].length * .45) {
    if (back) { CAM.clean = g; return emit({ reset: true }); }   // mehrere Darts gezogen
  }
  if (back) {
    const [nx, ny] = camN(...camTip(blobs[0], W));
    let k = -1, best = Infinity;
    CAM.onBoard.forEach((p, i) => { const e = Math.hypot(p[0] - nx, p[1] - ny); if (e < best) { best = e; k = i; } });
    if (k >= 0) CAM.onBoard.splice(k, 1);
    if (!CAM.onBoard.length) CAM.clean = g;
    return emit({ pulled: true });
  }
  // mehrere neue Darts in einem Bild (schnell hintereinander geworfen): jeden einzeln melden
  const news = blobs.filter((b, i) => i === 0 || (i < 3 && b.length > blobs[0].length * .45 && !camLikeClean(b, g)));
  for (const b of news) {
    let r = null;
    let hint = CAM.flat ? camClampB(camI2B(...camN(...camTip(b, W)))) : null;   // Ring-Kamera: Stelle der Spitze grob vorgeben
    try {
      r = hiOld && CAM.hiRef ? camTipHi(b, CAM.hiRef, hiOld, hint) : null;
      /* Ring-Kamera: die grobe Spitze liegt oft am Barrel (die dünne Spitze fehlt im kleinen Bild) – ein Punkt über dem
         Board landet bei flachem Blick weit dahinter. Mit der gefundenen Spitze als neuem Startpunkt nochmal suchen. */
      for (let k = 0; CAM.flat && r && k < 2; k++) {
        const h2 = camClampB(camI2B(...r.tip)); if (Math.hypot(h2[0] - hint[0], h2[1] - hint[1]) < .02) break;
        const r2 = camTipHi(b, CAM.hiRef, hiOld, h2); if (!r2) break;
        r = r2; hint = h2;
      }
    } catch (e) { console.warn('Kamera', e); }
    const t = r ? r.tip : camN(...camTip(b, W));
    const [bx, by] = camI2B(t[0], t[1]);
    CAM.onBoard.push(t);
    CAM.dbg = { tip: t, axis: r ? r.axis : null };
    emit({ dart: camSeg(bx, by), at: t, board: [bx, by], unsure: !!(r && r.unsure), line: r ? r.line : null });
  }
}
function camLikeClean(px, g) {
  const c = CAM.clean; if (!c) return false;
  const k = camGain(g, c);
  let same = 0;
  for (const p of px) {
    const j = p * 3;
    if (Math.abs(g[j] - c[j] * k[0]) < 26 && Math.abs(g[j + 1] - c[j + 1] * k[1]) < 26 && Math.abs(g[j + 2] - c[j + 2] * k[2]) < 26) same++;
  }
  return same > px.length * .6;
}
// zusammenhängende Flächen, größte zuerst
function camBlobs(m, W, H) {
  const seen = new Uint8Array(m.length), out = [], st = [];
  for (let i = 0; i < m.length; i++) {
    if (!m[i] || seen[i]) continue;
    const px = []; st.push(i); seen[i] = 1;
    while (st.length) {
      const k = st.pop(); px.push(k);
      const x = k % W, y = (k / W) | 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {   // kleine Lücken überbrücken
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx; if (m[j] && !seen[j]) { seen[j] = 1; st.push(j); }
      }
    }
    out.push(px);
  }
  return out.sort((a, b) => b.length - a.length);
}
/* Teile desselben Darts zusammenfassen: verschwindet der dunkle Schaft vor einem schwarzen Feld,
   zerfällt der Dart in Barrel und Flight. Die liegen aber immer in Richtung „aus dem Board“ hintereinander. */
function camMerge(blobs, W) {
  const out = [];
  for (const b of blobs) {   // größte zuerst
    const sh = camShape(b, W), c = sh.c, [bx, by] = camI2B(...camN(c[0], c[1])), o = CAM.flat ? camOut(0, 0) : Math.hypot(bx, by) < 1.4 ? camOut(bx, by) : null;
    let host = null;
    for (const h of out) {
      const oo = h.o || o, ol = oo ? Math.hypot(oo[0], oo[1]) : 0; if (ol < 2) continue;
      const dx = c[0] - h.c[0], dy = c[1] - h.c[1], dist = Math.hypot(dx, dy), co = Math.abs(dx * oo[0] + dy * oo[1]) / (dist * ol || 1);
      if (dist < 2.2 * ol && co > .8) { host = h; break; }
      /* schräg steckender Dart: Barrel und Flight liegen nicht genau in Richtung „aus dem Board“ hintereinander,
         aber die Längsachse des länglichen Teils zeigt auf den anderen Teil */
      const ax = sh.el >= 2 ? sh.ax : h.el0 >= 2 ? h.ax : null;
      if (ax && dist < 3 * ol && co > .4 && Math.abs(dx * ax[0] + dy * ax[1]) > .92 * dist) { host = h; break; }
    }
    if (host) { for (const k of b) host.b.push(k); host.el = Math.max(host.el, sh.el); }
    else out.push({ b: b.slice(), c, o, el: sh.el, el0: sh.el, ax: sh.ax });
  }
  return out.sort((a, b) => b.b.length - a.b.length);
}
// grobe Spitze im kleinen Bild (Ersatz, falls die genaue Suche nichts findet)
function camTip(px, W) {
  let mx = 0, my = 0;
  for (const k of px) { mx += k % W; my += (k / W) | 0; }
  mx /= px.length; my /= px.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const k of px) { const dx = k % W - mx, dy = ((k / W) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const [cx, cy] = camN(mx, my), [bx, by] = CAM.H ? camI2B(cx, cy) : [0, 0];
  const out = CAM.flat ? camOut(0, 0) : Math.hypot(bx, by) < 1.4 ? camOut(bx, by) : null;
  if (out && Math.hypot(out[0], out[1]) > 3) {
    const ol = Math.hypot(out[0], out[1]), ux = -out[0] / ol, uy = -out[1] / ol;
    let top = -Infinity, bot = Infinity;
    const sp = px.map(k => { const v = (k % W) * ux + ((k / W) | 0) * uy; if (v > top) top = v; if (v < bot) bot = v; return v; });
    const cut = Math.max(1.5, (top - bot) * .04);
    let tx = 0, ty = 0, n = 0;
    px.forEach((k, i) => { if (sp[i] >= top - cut) { tx += k % W; ty += (k / W) | 0; n++; } });
    return [tx / n, ty / n];
  }
  const ang = .5 * Math.atan2(2 * sxy, sxx - syy), ax = Math.cos(ang), ay = Math.sin(ang);
  const pr = px.map(k => { const dx = k % W - mx, dy = ((k / W) | 0) - my; return [dx * ax + dy * ay, -dx * ay + dy * ax]; });
  let lo = Infinity, hi = -Infinity; for (const p of pr) { if (p[0] < lo) lo = p[0]; if (p[0] > hi) hi = p[0]; }
  const len = hi - lo;
  if (len < 4) return [mx, my];
  const band = len * .3, spread = end => pr.reduce((n, p) => n + (end ? p[0] > hi - band : p[0] < lo + band), 0);
  const tipHi = spread(true) <= spread(false), cut = len * .04;
  const sel = pr.filter(p => tipHi ? p[0] >= hi - cut : p[0] <= lo + cut);
  let tx = 0, ty = 0; for (const p of sel) { tx += p[0]; ty += p[1]; } tx /= sel.length; ty /= sel.length;
  return [mx + tx * ax - ty * ay, my + tx * ay + ty * ax];
}
/* Spitze in voller Auflösung: Dart-Achse bestimmen (ohne Flight), dann entlang der Achse
   bis zum Ende der Stahlspitze verfolgen – dort steckt der Dart im Board. */
function camTipHi(px, A, B, hint) {
  const W = CAM.w, sx = A.width / W, sy = A.height / CAM.h, c = CAM.crop || { x: 0, y: 0, w: 1, h: 1 };
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (const k of px) { const x = k % W, y = (k / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const mg = Math.max(10, .3 * Math.max(x1 - x0, y1 - y0));   // Rand: die dünne Spitze fehlt im kleinen Bild oft
  const rx = Math.max(0, Math.floor((x0 - mg) * sx)), ry = Math.max(0, Math.floor((y0 - mg) * sy));
  const rw = Math.min(A.width, Math.ceil((x1 + 1 + mg) * sx)) - rx, rh = Math.min(A.height, Math.ceil((y1 + 1 + mg) * sy)) - ry;
  if (rw < 12 || rh < 12) return null;
  const a = A.getContext('2d', { willReadFrequently: true }).getImageData(rx, ry, rw, rh).data;
  const b = B.getContext('2d', { willReadFrequently: true }).getImageData(rx, ry, rw, rh).data;
  const N = rw * rh, rim = (x, y) => x < 6 || y < 6 || x >= rw - 6 || y >= rh - 6;
  // Belichtung angleichen (aus dem Rand des Ausschnitts, dort ist kein Dart)
  const kk = [0, 1, 2].map(ch => {
    const q = [];
    for (let y = 0; y < rh; y += 2) for (let x = 0; x < rw; x += 2) if (rim(x, y)) { const j = (y * rw + x) * 4 + ch; if (b[j] > 25) q.push(a[j] / b[j]); }
    if (q.length < 30) return 1;
    q.sort((u, v) => u - v); return Math.min(1.5, Math.max(.67, q[q.length >> 1]));
  });
  const D = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) D[i] = camPxDiff(a[j], a[j + 1], a[j + 2], b[j] * kk[0], b[j + 1] * kk[1], b[j + 2] * kk[2]);
  // Rauschen schätzen → Schwellen
  const bord = []; for (let y = 0; y < rh; y += 2) for (let x = 0; x < rw; x += 2) if (rim(x, y)) bord.push(D[y * rw + x]);
  bord.sort((u, v) => u - v);
  const sig = bord.length ? bord[bord.length >> 1] * 1.5 + 1 : 4;
  const thr = Math.min(40, Math.max(14, 3.5 * sig + 6)), lo = Math.max(9, Math.min(.55 * thr, 2.5 * sig + 5));
  // Fläche: geänderte Pixel, die an die grobe Fläche aus dem kleinen Bild anschließen
  const keep = new Uint8Array(N), st = [];
  for (const k of px) {
    const X = Math.floor((k % W) * sx) - rx, Y = Math.floor(((k / W) | 0) * sy) - ry;
    for (let yy = Y; yy < Y + Math.ceil(sy); yy++) for (let xx = X; xx < X + Math.ceil(sx); xx++) {
      if (xx < 0 || yy < 0 || xx >= rw || yy >= rh) continue;
      const i = yy * rw + xx; if (!keep[i] && D[i] > thr) { keep[i] = 1; st.push(i); }
    }
  }
  while (st.length) {
    const k = st.pop(), x = k % rw, y = (k / rw) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= rw || yy >= rh) continue;
      const j = yy * rw + xx; if (!keep[j] && D[j] > thr) { keep[j] = 1; st.push(j); }
    }
  }
  const P = []; for (let i = 0; i < N; i++) if (keep[i]) P.push(i);
  if (P.length < 20) return null;
  const pca = Q => {
    let mx = 0, my = 0; for (const k of Q) { mx += k % rw; my += (k / rw) | 0; } mx /= Q.length; my /= Q.length;
    let xx = 0, yy = 0, xy = 0; for (const k of Q) { const dx = k % rw - mx, dy = ((k / rw) | 0) - my; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
    const t = .5 * Math.atan2(2 * xy, xx - yy); return [mx, my, Math.cos(t), Math.sin(t)];
  };
  let [mx, my, ax, ay] = pca(P);
  const proj = Q => Q.map(k => (k % rw - mx) * ax + (((k / rw) | 0) - my) * ay);
  // Achse so drehen, dass sie zum Flight zeigt: aus der Kamera-Lage, sonst ist das breitere Ende der Flight
  const nc = [c.x + (rx + mx + .5) / A.width * c.w, c.y + (ry + my + .5) / A.height * c.h], bc = hint || camI2B(nc[0], nc[1]);
  const out = Math.hypot(bc[0], bc[1]) < 1.4 ? camOut(bc[0], bc[1]) : null;
  if (out && Math.hypot(out[0], out[1]) > 3) { if (ax * out[0] * sx + ay * out[1] * sy < 0) { ax = -ax; ay = -ay; } }
  else {
    const s = proj(P); let lo_ = Infinity, hi_ = -Infinity; for (const v of s) { if (v < lo_) lo_ = v; if (v > hi_) hi_ = v; }
    const band = (hi_ - lo_) * .3; let nLo = 0, nHi = 0; for (const v of s) { if (v < lo_ + band) nLo++; if (v > hi_ - band) nHi++; }
    if (nLo > nHi) { ax = -ax; ay = -ay; }
  }
  // Maßstab an dieser Stelle: Pixel (volle Auflösung) pro Board-Einheit – Barrel- und Drahtbreite skalieren damit
  const toHi = (u, v) => { const [x, y] = camB2I(u, v); return [(x - c.x) / c.w * A.width, (y - c.y) / c.h * A.height]; };
  const q0 = toHi(bc[0], bc[1]), q1 = toHi(bc[0] + .02, bc[1]), q2 = toHi(bc[0], bc[1] + .02);
  let scl = Math.max(50, (Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) + Math.hypot(q2[0] - q0[0], q2[1] - q0[1])) / .04);
  if (CAM.flat) {   // Ring-Kamera: das Board ist in der Tiefe stark gestaucht – der Dart steht aber aufrecht: Maßstab aus dem Abstand
    if (CAM.pose === undefined) CAM.pose = CAM.Hi ? camPoseFrom(CAM.Hi, CAM.vw, CAM.vh) : null;
    const Q = CAM.pose, Z = Q && [0, 1, 2].map(i => bc[0] * Q.r1[i] + bc[1] * Q.r2[i] + Q.t[i])[2];
    if (Z > 0) scl = Math.max(50, Q.f / Z * A.width / (c.w * Q.vw));
  }
  /* Spitze grob = äußerstes Ende gegen die Richtung „aus dem Board“ (Kamera-Lage).
     Von dort den Strahl suchen, der in einem schmalen Band die meisten Pixel trifft: das ist Spitze + Barrel.
     So stört ein breiter Flight die Richtung nicht. */
  if (out && Math.hypot(out[0], out[1]) > 3) { const ol = Math.hypot(out[0] * sx, out[1] * sy); ax = out[0] * sx / ol; ay = out[1] * sy / ol; }
  const s0 = P.map(k => (k % rw) * ax + ((k / rw) | 0) * ay);
  let smin = Infinity, smax = -Infinity; for (const v of s0) { if (v < smin) smin = v; if (v > smax) smax = v; }
  const E = Math.max(4, smax - smin);
  let tx0 = 0, ty0 = 0, tn0 = 0;
  P.forEach((k, i) => { if (s0[i] <= smin + Math.max(1.5, .03 * E)) { tx0 += k % rw; ty0 += (k / rw) | 0; tn0++; } });
  tx0 /= tn0; ty0 /= tn0;
  const w = Math.max(2, .022 * scl), reach = Math.max(10, .45 * E);
  const inBand = (k, vx, vy) => { const dx = k % rw - tx0, dy = ((k / rw) | 0) - ty0, s_ = dx * vx + dy * vy; return s_ > 0 && s_ <= reach && Math.abs(dx * vy - dy * vx) <= w; };
  const cnt = th => { const vx = Math.cos(th), vy = Math.sin(th); let n = 0; for (const k of P) if (inBand(k, vx, vy)) n++; return n; };
  const base = Math.atan2(ay, ax);
  let bt = base, bn = -1;
  for (let dg = -70; dg <= 70; dg += 2) { const th = base + dg * Math.PI / 180, n = cnt(th); if (n > bn) { bn = n; bt = th; } }
  const bt0 = bt;
  for (let dg = -2; dg <= 2; dg += .5) { const th = bt0 + dg * Math.PI / 180, n = cnt(th); if (n > bn) { bn = n; bt = th; } }
  ax = Math.cos(bt); ay = Math.sin(bt);
  const band = P.filter(k => inBand(k, ax, ay));
  if (band.length >= 12) {
    const [qx, qy, ex, ey] = pca(band); mx = qx; my = qy;
    if (camElong(band, rw) >= 2) { const sg = ex * ax + ey * ay < 0 ? -1 : 1; ax = ex * sg; ay = ey * sg; }
  } else { mx = tx0 + ax * .5 * reach; my = ty0 + ay * .5 * reach; }
  let sMax = 0; for (const k of P) { const v = (k % rw - mx) * ax + (((k / rw) | 0) - my) * ay; if (v > sMax) sMax = v; }
  // entlang der Achse Richtung Spitze gehen, solange sich etwas geändert hat (dem Grat seitlich folgen)
  const smp = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y); if (xi < 0 || yi < 0 || xi >= rw - 1 || yi >= rh - 1) return 0;
    const fx = x - xi, fy = y - yi, i = yi * rw + xi;
    return (D[i] * (1 - fx) + D[i + 1] * fx) * (1 - fy) + (D[i + rw] * (1 - fx) + D[i + rw + 1] * fx) * fy;
  };
  const nx = -ay, ny = ax, tr = [], gapMax = Math.max(3.5, .014 * scl);   // über einen Draht hinweg (≈ 2 mm)
  /* Ring-Kamera: vor einem ähnlich hellen Feld (Silber auf Hell, dunkles Barrel auf Schwarz) verschwindet die Spur ein Stück.
     Geht sie dahinter auf derselben Linie deutlich weiter, dort fortsetzen (höchstens ~20 mm weit schauen). */
  const ahead = (L0, o) => {
    if (!CAM.flat) return null;
    const need = Math.max(5, .025 * scl), far = .12 * scl; let run = 0, bad = 0, st0 = 0;
    for (let L = L0; L > L0 - far - need; L -= .5) {
      const x = mx + L * ax + o * nx, y = my + L * ay + o * ny; if (x < 3 || y < 3 || x > rw - 4 || y > rh - 4) return null;
      const v = Math.max(smp(x, y), smp(x + nx, y + ny), smp(x - nx, y - ny)), side = Math.max(smp(x + 6 * nx, y + 6 * ny), smp(x - 6 * nx, y - 6 * ny));
      if (v > 1.3 * lo && v > 1.8 * side) { if (!run) { st0 = L; bad = 0; } run += .5; if (run >= need) return st0; }
      else if (run && ++bad > 2) run = 0;
      if (!run && L < L0 - far) return null;
    }
    return null;
  };
  let off = 0, gap = 0, jumps = 0;
  for (let L = 0; L > -600; L -= .5) {
    const px_ = mx + L * ax + off * nx, py_ = my + L * ay + off * ny;
    if (px_ < 1 || py_ < 1 || px_ > rw - 2 || py_ > rh - 2) break;
    let best = 0, sw = 0, st2 = 0;
    for (let t = -2.5; t <= 2.5; t += .5) { const v = smp(px_ + t * nx, py_ + t * ny); if (v > best) best = v; if (v > lo) { sw += v - lo; st2 += (v - lo) * t; } }
    if (best >= lo) { gap = 0; if (sw) off += Math.max(-.2, Math.min(.2, st2 / sw * .5)); tr.push([L, best, off]); }
    else if ((gap += .5) > gapMax) {
      const J = jumps < 2 ? ahead(L, off) : null; if (J == null) break;
      jumps++; gap = 0; L = J + .5;
    }
  }
  if (tr.length < 3) return null;
  // Stärke der Spitze = Median der letzten ~5 mm der Spur (nur Stahlspitze – das Barrel ist oft viel kräftiger)
  const K = Math.max(3, .03 * scl);
  const medIn = (a, b) => { const v = tr.filter(p => p[0] > a && p[0] <= b).map(p => p[1]).sort((u, x) => u - x); return v.length ? v[v.length >> 1] : 0; };
  // schwachen Schweif hinter einer kräftigen Spitze abschneiden (Schattenreste)
  while (tr.length > 3) { const L0 = tr[tr.length - 1][0]; if (tr[tr.length - 1][1] < 1.6 * lo && medIn(L0, L0 + K) > 4 * lo) tr.pop(); else break; }
  // Ende genau: wo der Wert auf die Hälfte der Spitze fällt
  const end = tr[tr.length - 1], oe = end[2], lvl = Math.max(lo, .5 * medIn(end[0] - 1, end[0] + K));
  const prof = L => { let m = 0; for (let t = -2.5; t <= 2.5; t += .5) { const v = smp(mx + L * ax + (oe + t) * nx, my + L * ay + (oe + t) * ny); if (v > m) m = v; } return m; };
  let Le = end[0];
  for (let L = end[0] - .5, v0 = prof(end[0] - .75); L < end[0] + 5; L += .25) {
    const v = prof(L);
    if (v >= lvl) { Le = L - .25 * (v > v0 ? Math.min(1, (v - lvl) / (v - v0)) : 0); break; }
    v0 = v;
  }
  /* Ist am Ende wirklich die dünne Stahlspitze zu sehen? Sie ist nur etwa ein Drittel so breit wie das Barrel.
     Endet die Spur so breit wie das Barrel, ist die Spitze verdeckt (z. B. hinter einem anderen Dart) oder zu
     kontrastarm: dann um die fehlende Länge verlängern und als unsicher melden. */
  // Breite quer zur Achse bei halber Stärke (unempfindlich gegen weiche Kanten)
  const widthAt = L => {
    const R = Math.max(5, .06 * scl), v = [];
    for (let t = -R; t <= R; t += .5) v.push(smp(mx + L * ax + (oe + t) * nx, my + L * ay + (oe + t) * ny));
    const pk = Math.max(...v), h = Math.max(lo, .5 * pk); let n = 0; for (const x of v) if (x >= h) n++;
    return n * .5;
  };
  const medW = (a, b) => { const v = []; for (let L = a; L <= b; L += 1) v.push(widthAt(L)); v.sort((u, x) => u - x); return v.length ? v[v.length >> 1] : 0; };
  // erwartete Barrel-Breite (≈ 7 mm) in Pixeln: Brennweite / Abstand an dieser Stelle
  const P_ = CAM.pose, X0 = P_ && [0, 1, 2].map(i => bc[0] * P_.r1[i] + bc[1] * P_.r2[i] + P_.t[i]);
  const wB = X0 && X0[2] > 0 ? .042 * P_.f / X0[2] * A.width / (c.w * P_.vw) : 0;
  const wEnd = medW(Le + 1, Le + K);
  let unsure = false;
  const ob = camOut(bc[0], bc[1]);
  if (CAM.debug) CAM.debug.push({ wEnd, wB: +wB.toFixed(1) });
  if (ob && wB >= 6 && wEnd > .6 * wB + 1.5) {   // + Reserve für Unschärfe; bei zu kleinem Bild nicht entscheidbar
    Le -= .19 * Math.hypot(ob[0] * sx, ob[1] * sy) * 1.76;   // um die Länge der Stahlspitze (≈ 28 mm von 150 mm Dart)
    unsure = true;
  }
  const tx = mx + Le * ax + oe * nx, ty = my + Le * ay + oe * ny;
  if (CAM.debug) CAM.debug.push({ sig: +sig.toFixed(1), thr: +thr.toFixed(1), lo: +lo.toFixed(1), lvl: +lvl.toFixed(1), Le: +Le.toFixed(1), end: end.map(v => +v.toFixed(1)), tail: tr.slice(-12).map(p => +p[1].toFixed(0)), sx: +sx.toFixed(2) });
  if (!unsure && !(tx >= 0 && ty >= 0 && tx < rw && ty < rh)) return null;
  const toN = (x, y) => [c.x + (rx + x + .5) / A.width * c.w, c.y + (ry + y + .5) / A.height * c.h];
  return {
    tip: toN(mx + Le * ax + oe * nx, my + Le * ay + oe * ny),
    axis: [toN(mx + Le * ax + oe * nx, my + Le * ay + oe * ny), toN(mx + sMax * ax, my + sMax * ay)], unsure,
    // Achse (Spitze + Barrel) als Gerade im Bild – für die Mehrkamera-Rechnung
    line: [toN(mx + Le * ax + oe * nx, my + Le * ay + oe * ny), toN(mx + oe * nx + ax * Math.max(sMax, 20), my + oe * ny + ay * Math.max(sMax, 20))]
  };
}

/* ---------- Automatisch kalibrieren ---------- */
// Farbe eines Pixels: 1 = Rot, 2 = Grün (Doppel-/Triple-Felder und Bull), 0 = sonst
function camHue(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx - mn;
  if (s < 40 || mx < 50) return 0;
  if (mx === r) { const h = 60 * (g - b) / s; return h > -30 && h < 24 && s > .35 * mx ? 1 : 0; }
  if (mx === g) { const h = 120 + 60 * (b - r) / s; return h > 75 && h < 175 && s > .25 * mx ? 2 : 0; }
  return 0;
}
// Ellipse durch Randpunkte (algebraisch, normiert) → Kegelschnitt als 3×3-Matrix
function camConic(P) {
  let mx = 0, my = 0; for (const [x, y] of P) { mx += x; my += y; } mx /= P.length; my /= P.length;
  let s = 0; for (const [x, y] of P) s += Math.hypot(x - mx, y - my); s = s / P.length || 1;
  const M = Array.from({ length: 5 }, () => new Array(6).fill(0));
  for (const [px, py] of P) {
    const x = (px - mx) / s, y = (py - my) / s, r = [x * x, x * y, y * y, x, y];
    for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) M[i][j] += r[i] * r[j]; M[i][5] += r[i]; }
  }
  const p = camSolve(M); if (!p) return null;
  const [a, b, c, d, e] = p;
  if (b * b - 4 * a * c >= 0) return null;   // keine Ellipse
  const T = [1 / s, 0, -mx / s, 0, 1 / s, -my / s, 0, 0, 1];
  return camMul3(camT3(T), camMul3([a, b / 2, d / 2, b / 2, c, e / 2, d / 2, e / 2, -1], T));
}
function camConicDist(C, x, y) {
  const a = C[0] * x + C[1] * y + C[2], b = C[3] * x + C[4] * y + C[5], c = C[6] * x + C[7] * y + C[8];
  return Math.abs(x * a + y * b + c) / (2 * Math.hypot(a, b) || 1);
}
/* Bild der gemeinsamen Mitte zweier Kreise um dieselbe Mitte (Kegelschnitte C1, C2): im Büschel C1 − λ·C2 gibt es
   ein Glied vom Rang 1 – das ist die Fluchtgerade l (doppelt). Die Mitte ist ihr Pol: C1⁻¹·l. */
function camConicCenter(C1, C2) {
  const Ci = camInv3(C2); if (!Ci) return null;
  const A = camMul3(Ci, C1), tr = A[0] + A[4] + A[8];
  const mn = A[0] * A[4] - A[1] * A[3] + A[0] * A[8] - A[2] * A[6] + A[4] * A[8] - A[5] * A[7];
  const dt = A[0] * (A[4] * A[8] - A[5] * A[7]) - A[1] * (A[3] * A[8] - A[5] * A[6]) + A[2] * (A[3] * A[7] - A[4] * A[6]);
  // Nullstellen von λ³ − tr·λ² + mn·λ − dt (komplex, Durand-Kerner)
  const cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], cd = (a, b) => { const q = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / q, (a[1] * b[0] - a[0] * b[1]) / q]; };
  const f = z => { const z2 = cm(z, z), z3 = cm(z2, z); return [z3[0] - tr * z2[0] + mn * z[0] - dt, z3[1] - tr * z2[1] + mn * z[1]]; };
  const sc = Math.max(1e-12, Math.abs(tr), Math.sqrt(Math.abs(mn)), Math.cbrt(Math.abs(dt)));
  let z = [[.4 * sc, .9 * sc], [-.65 * sc, .72 * sc], [.83 * sc, -.31 * sc]];
  for (let it = 0; it < 200; it++) z = z.map((zi, i) => { let den = [1, 0]; z.forEach((zj, j) => { if (j !== i) den = cm(den, [zi[0] - zj[0], zi[1] - zj[1]]); }); const q = cd(f(zi), den); return [zi[0] - q[0], zi[1] - q[1]]; });
  let bi = 0, bj = 1, bd = Infinity;
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) { const d = Math.hypot(z[i][0] - z[j][0], z[i][1] - z[j][1]); if (d < bd) { bd = d; bi = i; bj = j; } }
  const lam = (z[bi][0] + z[bj][0]) / 2, M = C1.map((v, i) => v - lam * C2[i]);
  const col = [0, 1, 2].map(k => [M[k], M[3 + k], M[6 + k]]).sort((a, b) => Math.hypot(...b) - Math.hypot(...a))[0];
  const C1i = camInv3(C1); if (!C1i) return null;
  const c = [0, 1, 2].map(r => C1i[r * 3] * col[0] + C1i[r * 3 + 1] * col[1] + C1i[r * 3 + 2] * col[2]);
  return Math.abs(c[2]) > 1e-12 ? [c[0] / c[2], c[1] / c[2]] : null;
}
/* Bild des Kreises r=1 (Kegelschnitt C) und Bild der Board-Mitte → Homographie Board → Bild (bis auf Drehung).
   Die Polare der Mitte ist das Bild der Fluchtgeraden; damit wird die Perspektive exakt herausgerechnet. */
function camFromConic(C0, cx, cy) {
  // Ursprung in die Board-Mitte legen – dann kann die Fluchtgerade nie durch den Ursprung gehen
  const Ti = [1, 0, cx, 0, 1, cy, 0, 0, 1], C = camMul3(camT3(Ti), camMul3(C0, Ti));
  const l = [C[2], C[5], C[8]];
  if (Math.abs(l[2]) < 1e-12) return null;
  const Hpi = camInv3([1, 0, 0, 0, 1, 0, l[0] / l[2], l[1] / l[2], 1]); if (!Hpi) return null;
  const C2 = camMul3(camT3(Hpi), camMul3(C, Hpi));
  const A = C2[0], B = C2[1], Cc = C2[4], D = C2[2], E = C2[5], F = C2[8], det = A * Cc - B * B;
  if (!(det > 0)) return null;
  const x0 = (B * E - Cc * D) / det, y0 = (B * D - A * E) / det, k = -(D * x0 + E * y0 + F);
  if (!(A / k > 0)) return null;
  // L = (Q/k)^(-1/2): bildet den Einheitskreis auf die Ellipse ab
  const a = A / k, b = B / k, c = Cc / k, s = Math.sqrt(a * c - b * b), t = Math.sqrt(a + c + 2 * s);
  let H = camMul3(Ti, camMul3(Hpi, [(c + s) / (t * s), -b / (t * s), x0, -b / (t * s), (a + s) / (t * s), y0, 0, 0, 1]));
  // nicht spiegeln: Board und Bild haben dieselbe Drehrichtung
  const [px, py] = camMap(H, 0, 0), [qx, qy] = camMap(H, .1, 0), [rx, ry] = camMap(H, 0, .1);
  if ((qx - px) * (ry - py) - (qy - py) * (rx - px) < 0) H = camMul3(H, [1, 0, 0, 0, -1, 0, 0, 0, 1]);
  return H;
}
// Prüfpunkte für den Feinabgleich: Ringkanten (Sättigung) und Segmentgrenzen (Rot/Grün bzw. Schwarz/Hell)
function camFeatures() {
  if (CAM.feat) return CAM.feat;
  const F = [], wire = .0033, dark = k => CAM_DARK.includes(CAM_ORDER[(k + 20) % 20]);
  // Kanal 0 = Sättigung, 1 = Rot minus Grün, 2 = Helligkeit; sg = Vorzeichen des Übergangs in Normalenrichtung
  for (const [r, sg] of [[1 - wire, -1], [CAM_R.d1 + wire, 1], [CAM_R.t2 - wire, -1], [CAM_R.t1 + wire, 1], [CAM_R.obull + wire, -1]]) {
    const n = r < .2 ? 40 : 160;
    for (let i = 0; i < n; i++) {
      const a = (i + .5) / n * Math.PI * 2, deg = a * 180 / Math.PI, dl = ((deg - 9) % 18 + 18) % 18;
      if (r > .2 && Math.min(dl, 18 - dl) < 1.5) continue;   // nicht genau auf einem Draht
      F.push({ x: r * Math.cos(a), y: -r * Math.sin(a), nx: Math.cos(a), ny: -Math.sin(a), ch: 0, sg });
    }
  }
  for (let k = 0; k < 20; k++) {   // Draht zwischen Segment k und k+1, Normale = zunehmender Winkel
    const a = (k * 18 + 9) * Math.PI / 180, tx = -Math.sin(a), ty = -Math.cos(a), dk = dark(k);
    const add = (r, ch, sg, sh) => F.push({ x: r * Math.cos(a) + sh * tx, y: -r * Math.sin(a) + sh * ty, nx: tx, ny: ty, ch, sg });
    for (const r of [(CAM_R.d1 + 1) / 2, (CAM_R.t1 + CAM_R.t2) / 2]) add(r, 1, dk ? -1 : 1, (dk ? -1 : 1) * .0015);
    for (const r of [.24, .33, .42, .5, .7, .78, .86]) add(r, 2, dk ? 1 : -1, (dk ? -1 : 1) * wire);
  }
  return (CAM.feat = F);
}
function camChan(F, x, y, ch) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 >= F.w - 1 || y0 >= F.h - 1) return NaN;
  const d = F.d, w = F.w, fx = x - x0, fy = y - y0;
  const v = i => { const j = i * 4, r = d[j], g = d[j + 1], b = d[j + 2]; return ch === 1 ? r - g : ch === 2 ? (r + g + b) / 3 : (r > g ? (r > b ? r : b) : (g > b ? g : b)) - (r < g ? (r < b ? r : b) : (g < b ? g : b)); };
  const i = y0 * w + x0;
  return (v(i) * (1 - fx) + v(i + 1) * fx) * (1 - fy) + (v(i + w) * (1 - fx) + v(i + w + 1) * fx) * fy;
}
// Kante entlang der Bildnormalen suchen (±S px): Lage des stärksten Übergangs mit dem erwarteten Vorzeichen
function camEdge(F, qx, qy, dx, dy, S, ch, sg) {
  const n = Math.round(S * 4) + 9, f = new Float32Array(n), tx = -dy, ty = dx;
  for (let i = 0; i < n; i++) {
    const s = (i - (n - 1) / 2) * .5;
    let a = 0;
    for (let o = -1; o <= 1; o++) { const v = camChan(F, qx + s * dx + o * tx, qy + s * dy + o * ty, ch); if (v !== v) return null; a += v; }
    f[i] = a / 3;
  }
  let best = -1, bi = -1;
  for (let i = 2; i < n - 2; i++) { const g = sg * (f[i + 2] - f[i - 2]); if (g > best) { best = g; bi = i; } }
  if (best < (ch === 0 ? 14 : ch === 1 ? 24 : 18)) return null;
  let off = 0;
  if (bi > 2 && bi < n - 3) {
    const g = i => sg * (f[i + 2] - f[i - 2]), a = g(bi - 1), b = g(bi), c = g(bi + 1), den = a - 2 * b + c;
    if (den < 0) off = Math.max(-.5, Math.min(.5, .5 * (a - c) / den));
  }
  return (bi + off - (n - 1) / 2) * .5;
}
/* Feinabgleich: an ~1000 Stellen (Ringkanten, Drähte) die echte Kante im Bild suchen und die
   Homographie so verschieben, dass alle passen (Gauß-Newton, robust gegen Ausreißer). */
function camRefine(F, H0, ranges, fitK, k0) {
  let h = H0.map(v => v / H0[8]), k = k0 || 0;
  const feats = camFeatures(), cx = F.w / 2 - .5, cy = F.h / 2 - .5, s2 = Math.pow(Math.max(F.w, F.h) / 2, 2);
  // Board → Bildpunkt (mit Weitwinkel-Verzerrung k um die Bildmitte)
  const D = (X, Y) => { const dx = X - cx, dy = Y - cy, f = 1 + k * (dx * dx + dy * dy) / s2; return [cx + dx * f, cy + dy * f]; };
  const measure = S => {
    const obs = [];
    for (const f of feats) {
      const [qx, qy] = D(...camMap(h, f.x, f.y)), [px, py] = D(...camMap(h, f.x + f.nx * .01, f.y + f.ny * .01));
      let dx = px - qx, dy = py - qy; const dl = Math.hypot(dx, dy); if (!(dl > 0)) continue; dx /= dl; dy /= dl;
      const e = camEdge(F, qx, qy, dx, dy, S, f.ch, f.sg);
      if (e != null && Math.abs(e) < S - .25) obs.push([f.x, f.y, dx, dy, e]);
    }
    return obs;
  };
  const NP = fitK ? 9 : 8;
  for (const S of ranges) for (let it = 0; it < 2; it++) {
    const obs = measure(S); if (obs.length < 40) return null;
    const ae = obs.map(o => Math.abs(o[4])).sort((a, b) => a - b), sc = Math.max(.5, 1.5 * ae[ae.length >> 1]);
    const A = Array.from({ length: NP }, () => new Array(NP + 1).fill(0));
    for (const [x, y, nx, ny, e] of obs) {
      const u = h[0] * x + h[1] * y + h[2], v = h[3] * x + h[4] * y + h[5], w = h[6] * x + h[7] * y + 1, X = u / w, Y = v / w;
      const Jx = [x / w, y / w, 1 / w, 0, 0, 0, -X * x / w, -X * y / w], Jy = [0, 0, 0, x / w, y / w, 1 / w, -Y * x / w, -Y * y / w];
      // Ableitung der Verzerrung: Bildpunkt (verzerrt) nach entzerrtem Punkt und nach k
      const dx = X - cx, dy = Y - cy, r2 = (dx * dx + dy * dy) / s2, f = 1 + k * r2;
      const a11 = f + 2 * k * dx * dx / s2, a12 = 2 * k * dx * dy / s2, a22 = f + 2 * k * dy * dy / s2;
      const gx = nx * a11 + ny * a12, gy = nx * a12 + ny * a22;
      const J = Jx.map((jx, i) => gx * jx + gy * Jy[i]);
      if (fitK) J.push((nx * dx + ny * dy) * r2);
      const r = -e, wt = Math.abs(r) <= sc ? 1 : sc / Math.abs(r);
      for (let i = 0; i < NP; i++) { for (let j = 0; j < NP; j++) A[i][j] += wt * J[i] * J[j]; A[i][NP] -= wt * J[i] * r; }
    }
    for (let i = 0; i < NP; i++) A[i][i] *= 1.001;
    const dl = camSolve(A); if (!dl) return null;
    h = h.map((v, i) => i < 8 ? v + dl[i] : v);
    if (fitK) k = Math.max(-.6, Math.min(.5, k + dl[8]));
  }
  // Ergebnis prüfen: wie viele Kanten passen, wie genau
  const obs = measure(2.5), ok = obs.filter(o => Math.abs(o[4]) < 1.5);
  const rms = ok.length ? Math.sqrt(ok.reduce((s, o) => s + o[4] * o[4], 0) / ok.length) : 99;
  return { h, k1: k, rms, fit: ok.length / feats.length };
}
/* Ring-Kamera: die roten und grünen Felder liegen auf zwei Ellipsen (Doppel und Triple), abwechselnd rot und grün.
   Ellipsen durch die Schwerpunkte der Felder suchen (RANSAC), die Felder jeder Ellipse zu einem Ring zusammenlegen.
   Rote Farbsäume am Board-Rand oder Aufdrucke liegen nicht abwechselnd auf einer Ellipse und fallen heraus. */
function camRingGroups(comps, lab, w, h, cls) {
  // Kacheln (~1 % der Bildbreite): jede mit genug Farbe wird ein Punkt mit ihrer Farbe – so zählen große Felder mehr als Farbtupfer
  const cs = Math.max(6, Math.round(Math.max(w, h) / 110)), gw = Math.ceil(w / cs), gh = Math.ceil(h / cs);
  const acc = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, v = cls[i]; if (!v) continue;
    const k = ((y / cs) | 0) * gw + ((x / cs) | 0); let a = acc.get(k);
    if (!a) acc.set(k, a = { n: 0, r: 0, sx: 0, sy: 0, ids: new Map() });
    a.n++; if (v === 1) a.r++; a.sx += x; a.sy += y; a.ids.set(lab[i], (a.ids.get(lab[i]) || 0) + 1);
  }
  const P = [];
  for (const a of acc.values()) if (a.n >= cs * cs * .08) {
    let id = 0, m = 0; for (const [k, v] of a.ids) if (v > m) { m = v; id = k; }
    P.push({ x: a.sx / a.n, y: a.sy / a.n, col: a.r * 2 >= a.n ? 1 : 2, id });
  }
  if (P.length < 30) return null;
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const fit = S => { const C = camConic(S.map(c => [c.x, c.y])); if (!C) return null;
    const det = C[0] * C[4] - C[1] * C[3]; if (!det) return null;
    const ex = (C[1] * C[5] - C[4] * C[2]) / det, ey = (C[3] * C[2] - C[0] * C[5]) / det;
    if (!(ex > 0 && ex < w && ey > 0 && ey < h)) return null;
    const rad = S.reduce((a, c) => a + Math.hypot(c.x - ex, c.y - ey), 0) / S.length;
    return rad > 8 * cs ? { C, ex, ey, rad } : null; };
  const tolOf = E => Math.max(1.5 * cs, .035 * E.rad);
  const inl = (E, L) => { const t = tolOf(E); return L.filter(c => camConicDist(E.C, c.x, c.y) < t); };
  // abwechselnd rot und grün und rundherum verteilt (Winkel um die Ellipsenmitte)
  const score = (S, E) => { let r = 0, g = 0; const bins = new Set(); for (const c of S) { c.col === 1 ? r++ : g++; bins.add(Math.floor((Math.atan2(c.y - E.ey, c.x - E.ex) + Math.PI) / (2 * Math.PI) * 24)); }
    return r >= 5 && g >= 5 && bins.size >= 14 ? Math.min(r, g) * 2 + Math.max(r, g) * .5 + bins.size * 3 : 0; };
  const best = L => {
    let B = null;
    if (L.length < 20) return null;
    for (let it = 0; it < 2500; it++) {
      const S = []; let tries = 0;
      while (S.length < 5 && tries++ < 40) { const c = L[(rnd() * L.length) | 0]; if (S.every(o => Math.hypot(o.x - c.x, o.y - c.y) > 5 * cs)) S.push(c); }
      if (S.length < 5) continue;
      const E = fit(S); if (!E) continue;
      const I = inl(E, L), v = score(I, E);
      if (v > 0 && (!B || v > B.v)) B = { v, E, I };
    }
    if (!B) return null;
    for (let k = 0; k < 3; k++) { const E = fit(B.I); if (!E) break; const I = inl(E, L), v = score(I, E); if (v < B.v) break; B = { v, E, I }; }
    return B;
  };
  const A = best(P); if (!A) return null;
  const B = best(P.filter(c => !A.I.includes(c)));
  let [D, T] = !B ? [A, null] : B.E.rad > A.E.rad ? [B, A] : [A, B];
  if (T && !(T.E.rad > .45 * D.E.rad && T.E.rad < .8 * D.E.rad && Math.hypot(T.E.ex - D.E.ex, T.E.ey - D.E.ey) < .35 * D.E.rad)) { D = A; T = null; }
  if (CAM.debug) CAM.debug.push({ ring: [D.I.length, Math.round(D.E.rad)], tr: T && [T.I.length, Math.round(T.E.rad)], P: P.length });
  // Felder, die überwiegend auf der Ellipse liegen, werden ein Ring
  const merge = G => {
    const tot = new Map(), on = new Map();
    for (const c of P) tot.set(c.id, (tot.get(c.id) || 0) + 1);
    for (const c of G.I) on.set(c.id, (on.get(c.id) || 0) + 1);
    const ids = new Set([...on].filter(([k, v]) => k && v >= .5 * tot.get(k)).map(([k]) => k)); if (!ids.size) return null;
    const id = ids.values().next().value;
    let n = 0, sx = 0, sy = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let i = 0; i < lab.length; i++) { if (!ids.has(lab[i])) continue; lab[i] = id; const x = i % w, y = (i / w) | 0; n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const c = comps[id - 1]; Object.assign(c, { n, cx: sx / n, cy: sy / n, x0, y0, x1, y1, bw: x1 - x0 + 1, bh: y1 - y0 + 1 });
    return c;
  };
  const Rm = merge(D); if (!Rm) return null;
  return { R: Rm, T: T ? merge(T) : null };
}
// Board im Bild suchen: Doppelring als größter rot-grüner Ring, Bull als Mitte, dann Feinabgleich
function camFindBoard(I, F, opt = {}) {
  const { d, w, h } = I, N = w * h, cls = new Uint8Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) cls[i] = camHue(d[j], d[j + 1], d[j + 2]);
  // überbrückt die dünnen Drähte (Ring-Kamera: höhere Auflösung → Drähte sind breiter)
  const on = opt.flat ? i => cls[i] || cls[i - 1] || cls[i + 1] || cls[i - w] || cls[i + w] || cls[i - 2] || cls[i + 2] || cls[i - 2 * w] || cls[i + 2 * w]
    : i => cls[i] || cls[i - 1] || cls[i + 1] || cls[i - w] || cls[i + w];
  const lab = new Int32Array(N), comps = [], st = [];
  for (let i0 = w + 1; i0 < N - w - 1; i0++) {
    if (lab[i0] || !on(i0)) continue;
    const id = comps.length + 1; let n = 0, sx = 0, sy = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, nr = 0, ng = 0;
    lab[i0] = id; st.push(i0);
    while (st.length) {
      const k = st.pop(), x = k % w, y = (k / w) | 0;
      n++; sx += x; sy += y; if (cls[k] === 1) nr++; else if (cls[k] === 2) ng++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 1 || yy < 1 || xx >= w - 1 || yy >= h - 1) continue;
        const j = yy * w + xx; if (!lab[j] && on(j)) { lab[j] = id; st.push(j); }
      }
    }
    comps.push({ id, n, cx: sx / n, cy: sy / n, x0, y0, x1, y1, bw: x1 - x0 + 1, bh: y1 - y0 + 1, col: nr >= ng ? 1 : 2 });
  }
  // Ring-Kamera: Doppel- und Triple-Ring zerfallen in einzelne Felder (dicke Drähte, dünne Ringe hinten) –
  // die Felder zu den beiden Ringen zusammensetzen
  const grp = opt.flat ? camRingGroups(comps, lab, w, h, cls) : null;
  let R = grp ? grp.R : null;
  if (!R) for (const c of comps) {
    const lim = opt.flat ? 9 : 4;   // Ring-Kamera: Board sehr flach im Bild
    if (c.n < 80 || c.bw < 24 || c.bh < 12 || c.bw > lim * c.bh || c.bh > lim * c.bw || c.n > .45 * c.bw * c.bh) continue;
    if (lab[Math.round(opt.flat ? (c.y0 + c.y1) / 2 : c.cy) * w + Math.round(opt.flat ? (c.x0 + c.x1) / 2 : c.cx)] === c.id) continue;   // ein Ring hat in der Mitte ein Loch
    if (!R || c.bw * c.bh > R.bw * R.bh) R = c;
  }
  const fail = { err: 'Board nicht gefunden. Ist das ganze Board im Bild, leer und gut beleuchtet?' }, dbg = x => { if (CAM.debug) CAM.debug.push(x); return fail; };
  if (!R) return dbg('kein Ring');
  // Außenkante des Rings entlang von Strahlen aus seiner Mitte
  const sat = (x, y) => {   // Farbsättigung, weich zwischen den Bildpunkten
    const x0 = Math.floor(x), y0 = Math.floor(y); if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) return 0;
    const fx = x - x0, fy = y - y0, v = i => { const j = i * 4, r = d[j], g = d[j + 1], b = d[j + 2]; return Math.max(r, g, b) - Math.min(r, g, b); }, i = y0 * w + x0;
    return (v(i) * (1 - fx) + v(i + 1) * fx) * (1 - fy) + (v(i + w) * (1 - fx) + v(i + w + 1) * fx) * fy;
  };
  // Außenkante eines Rings: Strahlen von innen (Ring-Kamera: Mitte des Rahmens – der Schwerpunkt liegt bei starker Perspektive fast auf dem Ring)
  const edge = Rc => {
    const P = [], rmax = Math.hypot(Rc.bw, Rc.bh), ox = opt.flat ? (Rc.x0 + Rc.x1) / 2 : Rc.cx, oy = opt.flat ? (Rc.y0 + Rc.y1) / 2 : Rc.cy;
    for (let k = 0; k < 360; k++) {
      const a = k / 360 * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a);
      let last = -1;
      for (let r = 2; r < rmax; r += .5) {
        const x = Math.round(ox + r * ux), y = Math.round(oy + r * uy); if (x < 0 || y < 0 || x >= w || y >= h) break;
        const i = y * w + x; if (lab[i] === Rc.id && cls[i]) last = r;
      }
      if (last <= 0) continue;
      if (!opt.flat) { P.push([ox + (last + .5) * ux, oy + (last + .5) * uy]); continue; }
      // Ring-Kamera: Kante genauer als ein Bildpunkt – wo die Farbsättigung auf die Hälfte fällt
      const pr = []; for (let t = last - 3; t <= last + 3.01; t += .25) pr.push([t, sat(ox + t * ux, oy + t * uy)]);
      let hv = 0, lv = 1e9; for (const [t, v] of pr) { if (t <= last && v > hv) hv = v; if (t > last + .5 && v < lv) lv = v; }
      const mid = (hv + lv) / 2; let te = last + .5, bd = 9;
      for (let i = 0; i < pr.length - 1; i++) if (pr[i][1] >= mid && pr[i + 1][1] < mid) {
        const t = pr[i][0] + .25 * (pr[i][1] - mid) / (pr[i][1] - pr[i + 1][1]); if (Math.abs(t - last - .5) < bd) { bd = Math.abs(t - last - .5); te = t; }
      }
      if (hv - lv > 30) P.push([ox + te * ux, oy + te * uy]);
    }
    return P;
  };
  const fitC = P => {
    let C = camConic(P);
    for (let it = 0; it < 3 && C; it++) {
      const ds = P.map(p => camConicDist(C, p[0], p[1])), md = [...ds].sort((a, b) => a - b)[ds.length >> 1];
      const Q = P.filter((p, i) => ds[i] < Math.max(.8, 2.5 * md)); if (Q.length < 80) break;
      C = camConic(Q);
    }
    return C;
  };
  const P0 = edge(R);
  if (P0.length < 120) return dbg('Rand ' + P0.length);
  /* Ring-Kamera: Weitwinkel-Verzerrung zuerst schätzen – ein Kreis im Raum ist im (entzerrten) Bild genau eine Ellipse.
     Gesucht ist das k1, bei dem Doppel- und Triple-Ring am besten auf Ellipsen liegen. */
  const cxI = w / 2 - .5, cyI = h / 2 - .5, sI2 = Math.pow(Math.max(w, h) / 2, 2);
  const und = (Q, k) => !k ? Q : Q.map(([x, y]) => {
    let ux = x, uy = y;
    for (let i = 0; i < 12; i++) { const dx = ux - cxI, dy = uy - cyI, f = 1 + k * (dx * dx + dy * dy) / sI2; ux = cxI + (x - cxI) / f; uy = cyI + (y - cyI) / f; }
    return [ux, uy];
  });
  const DI = (x, y) => { if (!kI) return [x, y]; const dx = x - cxI, dy = y - cyI, f = 1 + kI * (dx * dx + dy * dy) / sI2; return [cxI + dx * f, cyI + dy * f]; };
  let T = null, PT0 = [], kI = 0;
  if (opt.flat) {
    if (grp) T = grp.T;
    else for (const c of comps) {
      if (c === R || c.n < 60 || c.x0 <= R.x0 || c.x1 >= R.x1 || c.y0 <= R.y0 || c.y1 >= R.y1 || c.bw < .35 * R.bw || c.bw > .85 * R.bw) continue;
      if (lab[Math.round((c.y0 + c.y1) / 2) * w + Math.round((c.x0 + c.x1) / 2)] === c.id) continue;
      if (!T || c.n > T.n) T = c;
    }
    if (T) PT0 = edge(T);
    const bad = k => {
      let s = 0;
      for (const Q0 of PT0.length >= 120 ? [P0, PT0] : [P0]) {
        const Q = und(Q0, k), C_ = camConic(Q); if (!C_) return Infinity;
        // mittlerer quadratischer Abstand (ohne grobe Ausreißer) – glatt in k, damit sich das Minimum genau finden lässt
        const ds = Q.map(p => camConicDist(C_, p[0], p[1])), md = [...ds].sort((a, b) => a - b)[ds.length >> 1];
        let n = 0, q = 0; for (const d of ds) if (d < 3 * md + .5) { n++; q += d * d; }
        s += q / Math.max(1, n);
      }
      return s;
    };
    let bk = 0, bv = bad(0);
    for (let k = -.5; k <= .3001; k += .02) { const v = bad(k); if (v < bv) { bv = v; bk = k; } }
    // goldener Schnitt im Bereich um das grobe Minimum
    let lo = bk - .02, hi = bk + .02;
    for (let it = 0; it < 24; it++) { const m1 = hi - .618 * (hi - lo), m2 = lo + .618 * (hi - lo); if (bad(m1) < bad(m2)) hi = m2; else lo = m1; }
    kI = (lo + hi) / 2;
    // am Rand des Suchbereichs ist die Schätzung unzuverlässig (z. B. Darts im Ring) – dann ohne, der Feinabgleich bestimmt k selbst
    if (kI > .26 || kI < -.46 || !(bad(kI) < .8 * bad(0))) kI = 0;
  }
  const P = und(P0, kI);
  const C = fitC(P);
  if (!C) return dbg('Ellipse');
  // Mitte = Bull (rot-grüner Fleck nahe der Ellipsenmitte)
  const det = C[0] * C[4] - C[1] * C[3];
  if (!det) return fail;
  const ex = (C[1] * C[5] - C[4] * C[2]) / det, ey = (C[3] * C[2] - C[0] * C[5]) / det;
  const Re = P.reduce((s, p) => s + Math.hypot(p[0] - ex, p[1] - ey), 0) / P.length, rr = .25 * Re;
  let bn = 0, bx = 0, by = 0;
  for (let y = Math.max(0, Math.floor(ey - rr)); y <= Math.min(h - 1, ey + rr); y++) for (let x = Math.max(0, Math.floor(ex - rr)); x <= Math.min(w - 1, ex + rr); x++) {
    const i = y * w + x; if (!cls[i] || Math.hypot(x - ex, y - ey) > rr) continue;
    const c = comps[lab[i] - 1]; if (c && Math.max(c.bw, c.bh) > .5 * Re) continue;
    bn++; bx += x; by += y;
  }
  let [mx, my] = bn > .004 * Re * Re ? [bx / bn, by / bn] : [ex, ey];
  /* Ring-Kamera: bei flachem Blick liegt die Board-Mitte weit neben der Ellipsenmitte. Exakt: Doppel- und Triple-Ring
     sind zwei Kreise um dieselbe Mitte – aus ihren beiden Ellipsen folgt die Fluchtgerade und daraus die Mitte. */
  if (opt.flat) {
    const C2 = PT0.length >= 120 ? fitC(und(PT0, kI)) : null, cc = C2 ? camConicCenter(C, C2) : null;
    if (CAM.debug) CAM.debug.push({ T: T && [T.bw, T.bh], cc, kI });
    if (cc && cc[0] > R.x0 && cc[0] < R.x1 && cc[1] > R.y0 - .2 * R.bh && cc[1] < R.y1) {
      [mx, my] = cc;
      // genauer: das Bull selbst (rot-grüner Fleck nahe dieser Mitte) – im Bild verzerrt, darum Mitte im verzerrten Bild suchen
      const [qx, qy] = DI(cc[0], cc[1]), r2 = .14 * Re;
      let n = 0, sx = 0, sy = 0;
      for (let y = Math.max(0, Math.floor(qy - r2)); y <= Math.min(h - 1, qy + r2); y++) for (let x = Math.max(0, Math.floor(qx - r2)); x <= Math.min(w - 1, qx + r2); x++) {
        const i = y * w + x; if (!cls[i] || Math.hypot(x - qx, y - qy) > r2) continue;
        const c = comps[lab[i] - 1]; if (!c || c === R || c === T || Math.max(c.bw, c.bh) > .3 * Re) continue;
        n++; sx += x; sy += y;
      }
      if (n > .002 * Re * Re) [mx, my] = und([[sx / n, sy / n]], kI)[0];
    }
  }
  if (CAM.debug) CAM.debug.push({ R: [R.cx, R.cy, R.bw, R.bh], e: [ex, ey], m: [mx, my], bn, Re });
  const H0 = camFromConic(C, mx, my); if (!H0) return dbg('Perspektive');
  // Drehung: Farbmuster der Doppel- und Triple-Felder; war der Ring vielleicht das Triple?
  const score = H => {
    let s = 0;
    for (let k = 0; k < 20; k++) {
      const dk = CAM_DARK.includes(CAM_ORDER[k]), a = k * Math.PI / 10;
      for (const r of [(CAM_R.d1 + 1) / 2, (CAM_R.t1 + CAM_R.t2) / 2]) {
        const [x, y] = DI(...camMap(H, r * Math.cos(a), -r * Math.sin(a))), xi = Math.round(x), yi = Math.round(y);
        if (xi < 0 || yi < 0 || xi >= w || yi >= h) continue;
        const v = cls[yi * w + xi]; if (v) s += (v === 1) === dk ? 1 : -1;
      }
    }
    return s;
  };
  /* Das Muster wiederholt sich alle 36°: alle 10 Lagen zusammenzählen und die Mitte des Bereichs nehmen, in dem es
     passt (nicht dessen Rand – sonst kippt die Wahl der 20 schon bei leicht schräg gestelltem Handy). */
  let best = null;
  for (const sc of [1, 1 / (CAM_R.t2 - .003)]) {
    const Hs = camMul3(H0, [sc, 0, 0, 0, sc, 0, 0, 0, 1]), fold = new Array(36).fill(0);
    for (let p = 0; p < 360; p++) fold[p % 36] += score(camMul3(Hs, camRot(p * Math.PI / 180)));
    const sm = fold.map((v, p) => fold[(p + 35) % 36] + 2 * v + fold[(p + 1) % 36]), M = Math.max(...sm);
    let ux = 0, uy = 0;
    sm.forEach((v, p) => { if (v > 0) { const a = p / 36 * 2 * Math.PI; ux += v * Math.cos(a); uy += v * Math.sin(a); } });
    const pc = (Math.atan2(uy, ux) / (2 * Math.PI) * 36 + 36) % 36;
    if (!best || M > best.v) best = { v: M, p: pc, Hs, raw: fold[Math.round(pc) % 36] / 10 };
  }
  if (CAM.debug) CAM.debug.push({ rot: best.raw, p: best.p });
  if (best.raw < 24) return dbg('Farbmuster');
  /* von den 10 gleich aussehenden Lagen die mit der 20 oben nehmen. „Oben“ im Raum: senkrecht zur Board-Normalen
     und zur Bild-Waagrechten (das Handy steht aufrecht) – so stört die Perspektive einer schrägen Kamera nicht. */
  const toN = [1 / w, 0, .5 / w, 0, 1 / h, .5 / h, 0, 0, 1];
  let pick = null;
  for (let j = 0; j < 10; j++) {
    const Hr = camMul3(best.Hs, camRot((best.p + 36 * j) * Math.PI / 180)), Q = camPoseFrom(camMul3(toN, Hr), w, h);
    let v;
    if (opt.prev) {   // neu kalibriert: die Lage nehmen, die der bisherigen am nächsten ist (Kameras bleiben zueinander ausgerichtet)
      const Hn = camMul3(toN, Hr), d = H => { const [x0, y0] = camMap(H, 0, 0), [x1, y1] = camMap(H, 0, -.8); return Math.atan2(y1 - y0, x1 - x0); };
      v = Math.cos(d(Hn) - d(opt.prev));
    } else if (Q && !opt.flat) {
      let g = [0, Q.r3[2], -Q.r3[1]]; if (g[1] > 0) g = g.map(x => -x);
      v = -(Q.r2[0] * g[0] + Q.r2[1] * g[1] + Q.r2[2] * g[2]) / (Math.hypot(...Q.r2) * Math.hypot(...g) || 1);
    } else {
      const [x0, y0] = camMap(Hr, 0, 0), [x1, y1] = camMap(Hr, 0, -.8);
      v = Math.cos(Math.atan2(x1 - x0, -(y1 - y0)));
    }
    if (!pick || v > pick.v) pick = { v, Hr };
  }
  // auf volle Auflösung umrechnen und an allen Kanten fein abgleichen
  const kx = F.w / w, ky = F.h / h;
  let Hf = camMul3([kx, 0, .5 * kx - .5, 0, ky, .5 * ky - .5, 0, 0, 1], pick.Hr);
  const Rf = Re * kx, ref = camRefine(F, Hf, [Math.max(6, .04 * Rf), Math.max(4, .02 * Rf), 3, 2], !!opt.flat, kI);
  if (CAM.debug) CAM.debug.push({ ref: ref && { fit: ref.fit, rms: ref.rms, k1: ref.k1 } });
  if (!ref || ref.fit < (opt.flat ? .25 : .4) || ref.rms > (opt.flat ? 2.5 : 2.2)) return { err: 'Board gefunden, aber das Netz passt nicht genau. Licht verbessern oder „Von Hand“ kalibrieren.' };
  Hf = ref.h;
  const Hn = camMul3([1 / F.w, 0, .5 / F.w, 0, 1 / F.h, .5 / F.h, 0, 0, 1], Hf);
  return { Hn, k1: ref.k1, rms: ref.rms, fit: ref.fit, mm: ref.rms * 170 / Rf, tilt: opt.flat ? 0 : Math.acos(Math.max(-1, Math.min(1, pick.v))) * 180 / Math.PI };
}
// Board-Lage → Text für die Anzeige
function camCalMsg(r) {
  const q = r.mm < .6 ? 'sehr genau' : r.mm < 1.2 ? 'genau' : 'ok';
  return `<b>Kalibriert (${q}, ±${(Math.max(.1, r.mm)).toFixed(1).replace('.', ',')} mm).</b> ` +
    (r.tilt > 11 ? '<b>Das Handy steht schief</b> – prüfe besonders, ob die grüne „20“ an der echten 20 steht, sonst „Netz drehen“.' : 'Steht die grüne „20“ an der echten 20? Sonst „Netz drehen“.') + ' Dann wirf einen Dart.';
}
function camCalSave(pts) {
  APP.settings.camCal = pts.map(p => p.slice()); saveApp();
  camSetCal(APP.settings.camCal); camDraw();
}
async function camCalAuto() {
  if (!CAM.on || !CAM.video || !CAM.video.videoWidth) { camSay('Erst die Kamera starten.'); return null; }
  if (CAM.busy) return null;
  CAM.busy = true; CAM.calibrating = false;
  camSay('Suche das Board …');
  await new Promise(r => setTimeout(r, 60));
  let res;
  try { res = camFindBoard(camGrab(420), camGrab(2000)); } catch (e) { console.warn('Kalibrierung', e); res = { err: 'Board nicht gefunden.' }; }
  CAM.busy = false;
  if (!res || res.err) { camSay(res.err); camLinkSend({ msg: res.err }); return res; }
  camCalSave(camCalFromH(res.Hn));
  const msg = camCalMsg(res);
  camSay(msg); camLinkSend({ cal: APP.settings.camCal, msg });
  return res;
}
// von Hand gesetzte Punkte an den echten Kanten ausrichten (wenn das sicher klappt)
function camCalSnap() {
  if (!CAM.Hi || !CAM.video || !CAM.video.videoWidth) return null;
  try {
    const F = camGrab(2000), Hf = camMul3([F.w, 0, -.5, 0, F.h, -.5, 0, 0, 1], CAM.Hi);
    const [cx, cy] = camMap(Hf, 0, 0), [rx, ry] = camMap(Hf, 1, 0), Rf = Math.hypot(rx - cx, ry - cy);
    const ref = camRefine(F, Hf, [Math.max(6, .05 * Rf), Math.max(4, .025 * Rf), 3, 2]);
    if (!ref || ref.fit < .4 || ref.rms > 2.2) return null;
    const Hn = camMul3([1 / F.w, 0, .5 / F.w, 0, 1 / F.h, .5 / F.h, 0, 0, 1], ref.h);
    camCalSave(camCalFromH(Hn));
    return { rms: ref.rms, fit: ref.fit, mm: ref.rms * 170 / Rf };
  } catch (e) { console.warn('Kalibrierung', e); return null; }
}

/* ---------- Ereignisse ---------- */
// läuft gerade ein Match oder ein Training auf dem Bildschirm?
function camGameOn() {
  if (!document.querySelector('#app .match')) return false;
  return !!((typeof AM !== 'undefined' && AM && AM.M) || camTrainOn() || camCrOn() || camPgOn());
}
const camTrainOn = () => typeof TR !== 'undefined' && !!TR && !TR.done && !!document.querySelector('#app .match .tr-stage');
const camCrOn = () => typeof CG !== 'undefined' && !!CG && !!document.querySelector('#app .match.cricket');
const camPgOn = () => typeof PG !== 'undefined' && !!PG && !!document.querySelector('#app .match.party');
// nach dem Ein-/Ausschalten der Kamera die passende Ansicht neu zeichnen
function camRerender() {
  if (camTrainOn()) return renderTraining();
  if (camCrOn()) return renderCricket();
  if (camPgOn()) return renderParty();
  if (typeof AM !== 'undefined' && AM && AM.M && !setting('dartInput')) { APP.settings.dartInput = true; AM.dIn = []; inp = ''; renderMatch(); }
}
function camEvent(ev) {
  if (CAMLINK.role === 'cam') camLinkSend({ ev: { dart: ev.dart, at: ev.at, board: ev.board, unsure: ev.unsure, reset: ev.reset, pulled: ev.pulled }, dbg: CAM.dbg || null });
  camPackEv(ev);
  if (ev.reset || ev.pulled) {
    if (ev.reset) { CAM.onBoard = []; CAM.visit = []; camPackLater('leer', 2500); }
    if (CAM.page) { camPageInfo(ev.reset ? 'Board geleert – bereit' : 'Dart gezogen'); camPageSlots(); camDraw(); if (MC.on) mcDraw(); }
    else camPulled(ev);
    return;
  }
  CAM.last = segLabel(ev.dart);
  camPackShot('dart', { dart: segLabel(ev.dart), board: ev.board, unsure: !!ev.unsure });
  if (CAM.page) {
    if (CAM.visit.length >= 3) CAM.visit = [];
    CAM.visit.push({ ...ev.dart, at: ev.at, board: ev.board, unsure: ev.unsure });
    sfx('dart'); camPageInfo('Erkannt: ' + (ev.dart.m ? segLabel(ev.dart) : 'daneben') + (ev.unsure ? ' – <b>Spitze verdeckt, bitte prüfen</b>' : ''));
    camPageSlots(); camDraw(); if (MC.on) mcDraw();
    return;
  }
  if (camTrainOn()) return camToTraining(ev);
  if (camCrOn()) return camToCricket(ev);
  if (camPgOn()) return camToParty(ev);
  camToMatch(ev);
}
// Cricket: Zahlen außerhalb 15–20/Bull zählen nicht, werden aber angezeigt
function camToCricket(ev) {
  const G = CG, cp = G.players[G.turn], d = ev.dart;
  if (G.done || cp.bot || cp.remote || G.cur.length >= 3 || G.legWon || crBusy) return;
  G.camWait = true; G.camAt = Date.now();
  const hit = d.m && CR_NUMS.includes(d.n);
  crMult = hit ? d.m : 1; crTap(hit ? d.n : 0);
  const last = G.cur[G.cur.length - 1];
  if (last) { if (!hit && d.m) last.miss = segLabel(d); if (ev.board) last.b = camRound(ev.board); last.cam = 1; }
  renderCricket();
  toast(`Kamera: ${d.m ? segLabel(d) : 'daneben'}${ev.unsure ? ' – bitte prüfen' : ''}${G.cur.length >= 3 || G.legWon ? ' · Darts ziehen oder OK' : ''}`);
}
function camToParty(ev) {
  const G = PG, d = ev.dart;
  if (G.done || G.players[G.turn].bot || G.cur.length >= 3 || pgBusy) return;
  const pv0 = G.cur.length ? pgPreview() : null;
  if (pv0 && (pv0.G.done || pv0.r.bust)) return;   // Aufnahme ist schon entschieden
  G.camWait = true; G.camAt = Date.now();
  pgTap(d.m ? d.n : 0, d.m || undefined);
  const last = G.cur[G.cur.length - 1];
  if (last) { if (ev.board) last.b = camRound(ev.board); last.cam = 1; }
  renderParty();
  const pv = pgPreview();
  toast(`Kamera: ${d.m ? segLabel(d) : 'daneben'}${ev.unsure ? ' – bitte prüfen' : ''}${G.cur.length >= 3 || (pv && (pv.G.done || pv.r.bust)) ? ' · Darts ziehen oder OK' : ''}`);
}
const camRound = b => b ? [+b[0].toFixed(3), +b[1].toFixed(3)] : null;
/* im Match: als Einzeldart eintragen. Die Aufnahme wird erst übernommen, wenn du die Darts ziehst (oder OK tippst) –
   bis dahin kannst du jeden Dart antippen und auf dem Board korrigieren. */
function camToMatch(ev) {
  const d = ev.dart;
  if (typeof AM === 'undefined' || !AM || !AM.M || AM.M.done || typeof isHumanTurn !== 'function' || !isHumanTurn()) return;
  if (!setting('dartInput')) { APP.settings.dartInput = true; AM.dIn = []; inp = ''; }
  const M = AM.M, i = M.turn, din = M.fmt.din && !M.inOk[i];
  if (AM.dIn.length >= 3 || (AM.dIn.length && evalDarts(M.rem[i], AM.dIn, din).done)) return;   // Aufnahme ist schon fertig
  const pre = AM.dIn.length ? evalDarts(M.rem[i], AM.dIn, din) : null, rem = M.rem[i] - (pre ? pre.score : 0);
  AM.camWait = true; AM.camAt = Date.now();
  dMult = d.m || 1; dTap(d.m ? d.n : 0);
  const last = AM.dIn[AM.dIn.length - 1];
  if (last && ev.board) { last.b = camRound(ev.board); last.cam = 1; }
  // Trefferbild in mm: im Finish ist das Ziel klar (das Doppel, das den Rest auscheckt)
  if (ev.board && !din && !ev.unsure) { const aim = rem === 50 ? 'Bull' : rem >= 2 && rem <= 40 && rem % 2 === 0 ? 'D' + rem / 2 : null; if (aim) camHitLog(aim, ev.board, thrower(M).pid); }
  const e = evalDarts(M.rem[i], AM.dIn, din);
  toast(`Kamera: ${d.m ? segLabel(d) : 'daneben'}${ev.unsure ? ' – Spitze verdeckt, bitte prüfen' : ''}${e.done ? (e.finished ? ' · Check! Darts ziehen oder OK' : e.bust ? ' · Bust – Darts ziehen' : ' · Darts ziehen oder OK') : ''}`);
  if (AM.dIn.length) renderMatch();
}
// Darts gezogen (oder Hand am Board): Aufnahme übernehmen – ein einzelner Dart, der kurz nach dem Wurf verschwindet, ist ein Bounce-out
function camPulled(ev) {
  if (camTrainOn()) return camTrainPulled();
  if (camCrOn() || camPgOn()) {
    const cr = camCrOn(), G = cr ? CG : PG;
    if (!G.camWait || !G.cur.length || G.done) return;
    const last = G.cur[G.cur.length - 1], pv = cr ? null : pgPreview();
    const full = G.cur.length >= 3 || (cr ? G.legWon : !!(pv && (pv.G.done || pv.r.bust)));
    if (ev.pulled && !full && last.cam && Date.now() - (G.camAt || 0) < 5000) {
      G.cur[G.cur.length - 1] = { n: 0, m: 0 }; G.camAt = 0;
      if (cr) { crRebuild(); renderCricket(); } else renderParty();
      return toast('Bounce-out – der Dart zählt als daneben');
    }
    if (!full && !MC.on && ev.reset) return toast('Darts gezogen? Dann mit OK übernehmen');
    return cr ? crCommit() : pgCommit();
  }
  if (typeof AM === 'undefined' || !AM || !AM.M || AM.M.done || !isHumanTurn() || !AM.camWait || !AM.dIn.length) return;
  const M = AM.M, i = M.turn, last = AM.dIn[AM.dIn.length - 1];
  const done = evalDarts(M.rem[i], AM.dIn, M.fmt.din && !M.inOk[i]).done;
  if (ev.pulled && !done && last && last.cam && Date.now() - (AM.camAt || 0) < 5000) {
    AM.dIn[AM.dIn.length - 1] = { m: 0, n: 0 }; AM.camAt = 0;
    renderMatch(); toast('Bounce-out – der Dart zählt als daneben'); return;
  }
  // Handy-Kamera: eine Person im Bild sieht aus wie eine Hand am Board – unvollständige Aufnahmen dann nicht übernehmen
  if (!done && !MC.on && ev.reset) return toast('Darts gezogen? Dann mit OK übernehmen');
  dCommit();
}

/* ---------- Training mit Kamera ---------- */
// Was gilt im aktuellen Training als Treffer? (Ziel für das Trefferbild in mm)
function camTrainAim() {
  const T = TR; if (!T) return null;
  if (T.game === 'atc') return T.idx >= 20 ? 'Bull' : T.mode === 2 ? 'D' + (T.idx + 1) : T.mode === 3 ? 'T' + (T.idx + 1) : null;
  if (T.game === 'bobs') return T.round >= 20 ? 'Bull' : 'D' + (T.round + 1);
  if (T.game === 'doubles') return 'D' + T.list[T.idx];
  if (T.game === 'dblrace') return T.list[T.idx] === 25 ? 'Bull' : 'D' + T.list[T.idx];
  if (T.game === 'scoring') return 'T20';
  if (['checkout', 'c121', 'catch40'].includes(T.game)) {   // im Finish: das Doppel, das den Rest auscheckt
    const r = T.rem - (CAM.tv || []).reduce((a, x) => a + segVal(x), 0);
    return r === 50 ? 'Bull' : r >= 2 && r <= 40 && r % 2 === 0 ? 'D' + r / 2 : null;
  }
  return null;
}
const camIsAim = (d, aim) => aim === 'Bull' ? d.n === 25 && d.m === 2 : segLabel(d) === aim;
function camToTraining(ev) {
  const T = TR, d = ev.dart;
  CAM.tv = CAM.tv || [];
  const aim = camTrainAim();
  if (aim && ev.board && !ev.unsure) camHitLog(aim, ev.board, T.pid);
  toast(`Kamera: ${d.m ? segLabel(d) : 'daneben'}${ev.unsure ? ' – bitte prüfen' : ''}`);
  // Dart für Dart
  if (T.game === 'atc') {
    const tgt = T.idx >= 20 ? 25 : T.idx + 1;
    const hit = d.n === tgt && (tgt === 25 ? d.m >= 1 : T.mode === 2 ? d.m === 2 : T.mode === 3 ? d.m === 3 : d.m >= 1);
    trSnap(); sfx('dart'); T.darts++; if (hit) T.idx++;
    CAM.tv = [];
    return T.idx >= 21 ? trainDone() : renderTraining();
  }
  if (T.game === 'dblrace') { CAM.tv = []; return trRace(camIsAim(d, camTrainAim()) ? 1 : 0); }
  if (T.game === 'junior' && JUNIOR_STEPS[T.step].sh) { const st = JUNIOR_STEPS[T.step]; CAM.tv = []; return trDart(d.n === st.sh ? d.m : 0); }
  // Aufnahme für Aufnahme
  CAM.tv.push(d);
  if (['checkout', 'c121', 'catch40'].includes(T.game)) {
    const sum = CAM.tv.reduce((a, x) => a + segVal(x), 0), r = T.rem - sum;
    if (r === 0 && d.m === 2) { CAM.tv = []; return trScore(T.rem); }   // gecheckt
    if (r < 2) { CAM.tv = []; return trScore(0); }                      // überworfen
  }
  if (CAM.tv.length >= 3) return camTrainVisit();
  renderTraining();
}
function camTrainVisit() {
  const T = TR, v = CAM.tv || []; CAM.tv = [];
  if (!T || T.done || !v.length) return;
  if (T.game === 'bobs' || T.game === 'doubles') { const aim = camTrainAim(); return trHits(v.filter(d => camIsAim(d, aim)).length); }
  if (T.game === 'junior') { const st = JUNIOR_STEPS[T.step]; return trHits(Math.min(3, v.filter(d => d.m === 2 && st.dbl.includes(d.n)).length)); }
  return trScore(v.reduce((a, x) => a + segVal(x), 0));
}
// Darts gezogen, bevor drei erkannt wurden (z. B. einer daneben): die Aufnahme so werten
function camTrainPulled() { if (CAM.tv && CAM.tv.length) camTrainVisit(); }
function camTrainStrip() {
  if (!(CAM.on || MC.on || CAMLINK.role === 'view')) return '';
  const v = CAM.tv || [];
  return `<div class="cam-trv">${ic('photo', 14)}<span>Kamera</span>${[0, 1, 2].map(k => `<b class="${v[k] ? '' : 'e'}">${v[k] ? (v[k].m ? segLabel(v[k]) : '0') : '·'}</b>`).join('')}</div>`;
}

/* ---------- Trefferbild in Millimetern ---------- */
// je Spieler: [Ziel, x, y] in mm (x nach rechts, y nach unten, Board-Mitte = 0)
function camHitLog(aim, b, pid) {
  if (!b || pid == null) return;
  APP.camHits = APP.camHits || {};
  const L = APP.camHits[pid] = APP.camHits[pid] || [];
  L.push([aim, Math.round(b[0] * 170), Math.round(b[1] * 170)]);
  if (L.length > 1500) L.splice(0, L.length - 1500);
  saveApp();
}
function camBtn() {
  if (!camSupported() || !(APP.settings.camCal || (camDesk() && mcHas()))) return '';
  return `<button class="cambtn ${CAM.on || MC.on ? 'on' : ''}" onclick="camToggle()" title="Kamera-Erkennung">${ic('photo')}</button>`;
}
async function camToggle() {
  if (CAM.on || CAMLINK.role === 'view' || MC.on) {
    camLinkClose(); camStop(); mcStop(); toast('Kamera aus');
    for (const G of [typeof AM !== 'undefined' && AM, typeof CG !== 'undefined' && CG, typeof PG !== 'undefined' && PG]) if (G) G.camWait = false;   // wieder normal per OK/automatisch
    return;
  }
  CAM.page = false;
  // am PC mit eingerichteten Ring-Kameras (USB): die übernehmen
  if (camDesk() && mcHas()) {
    MC.page = false;
    if (!(await mcStart())) return;
    toast(`Ring-Kameras an (${MC.cams.length}) – Darts werden eingetragen, die Aufnahme zählt beim Ziehen`);
    document.querySelectorAll('.cambtn').forEach(b => b.classList.add('on'));
    camRerender();
    return;
  }
  if (await mcSeen()) return toast('Die Ring-Kameras sind noch nicht eingerichtet: Profil → Kamera-Erkennung → Ring-Kameras');
  // am PC: das Bild und die Treffer kommen vom Handy am Board
  if (camDesk()) { toast('Verbinde mit dem Handy …'); return camLinkView(true); }
  if (await camStart()) {
    toast('Kamera an – Darts werden eingetragen, die Aufnahme zählt beim Ziehen');
    document.querySelectorAll('.cambtn').forEach(b => b.classList.add('on'));
    camRerender();
  }
}

/* ---------- Seite: einrichten und testen ---------- */
async function camPage(phone) {
  if (!phone && await mcSeen()) return mcPage();   // Ring-Kameras stecken am PC: gleich dorthin (Zurück führt zur Handy-Seite)
  CAM.page = true; CAM.visit = []; CAM.calPts = [];
  show(`<div class="page cam-page">
    <div class="pagehead"><button class="iconbtn" onclick="camLeave()">${ic('back')}</button><div class="t"><span class="kicker">Beta</span><h1>Kamera-Erkennung</h1></div></div>
    <div class="cam-slot"></div>
    <div class="cam-info" id="cam-info">Kamera wird gestartet …</div>
    <div class="cam-darts" id="cam-darts"></div>
    <div class="cam-act">
      <button class="btn" onclick="camAutoCal()">${ic('target', 16)} Automatisch kalibrieren</button>
      <button class="btn ghost" onclick="camCalStart()">Von Hand</button>
    </div>
    <div class="cam-act">
      <button class="btn ghost" onclick="camClear()">Board ist leer</button>
      <button class="btn ghost" onclick="camRotate()">Netz drehen</button>
    </div>
    <div class="cam-act cam-link">
      <button class="btn ghost" onclick="camLinkCam()">${ic('photo', 16)} Handy ist die Kamera</button>
      <button class="btn ghost" onclick="camLinkView()">${ic('expand', 16)} Bild vom Handy</button>
    </div>
    <div class="cam-act cam-pack"><button class="btn ghost" onclick="camPackSave()">${ic('dl', 16)} Testpaket speichern</button></div>
    ${camDesk() ? `<div class="cam-act cam-ring"><button class="btn" onclick="mcPage()">${ic('target', 16)} Ring-Kameras (USB, 3 Kameras)${mcHas() ? ' – eingerichtet' : ''}</button></div>` : ''}
    <p class="small mut cam-help">Handy aufrecht aufs Stativ, schräg seitlich vom Board (etwa 30–45° von der Seite, nicht genau von vorne – sonst verdecken die Flights die Spitzen), das ganze Board im Bild. Board leer machen und „Automatisch kalibrieren“ – die App findet das Board selbst und gleicht das Netz an allen Drähten ab. Bequem einrichten: am Handy „Handy ist die Kamera“, am PC „Bild vom Handy“ (gleiches Konto, gleiches WLAN). Erkannt wird immer am Handy in voller Bildqualität, der PC zeigt die Treffer. Im Match und im Training startest du die Kamera mit dem Kamera-Knopf oben – die Aufnahme zählt, sobald du die Darts ziehst; vorher kannst du jeden Dart antippen und korrigieren. Die Bilder bleiben auf deinen Geräten; „Testpaket speichern“ legt die letzten Kamerabilder als Datei ab, falls ein Dart falsch erkannt wurde.</p>
  </div>`);
  camPageSlots();
  // am PC (Maus statt Finger) nicht die eigene Webcam starten – dort holt man sich das Bild vom Handy
  if (camDesk()) return camPageInfo('<b>Am PC:</b> Stell das Handy ans Board, tippe dort „Handy ist die Kamera“ und klick hier auf <b>„Bild vom Handy“</b>. Hast du einen Kamera-Ring mit USB-Kameras: <b>„Ring-Kameras“</b>.');
  if (!camSupported()) return camPageInfo('Dieses Gerät erlaubt hier keine Kamera.');
  if (!(await camStart())) return camPageInfo('Keine Kamera hier. Am PC: „Bild vom Handy“ antippen. Am Handy: Zugriff erlauben (Einstellungen → Darts Career bzw. Safari → Kamera) und die Seite neu öffnen.');
  CAM.page = true; camLayout(); setTimeout(camLayout, 600);   // nach dem Einblenden der Seite neu ausrichten
  if (CAM.H) camPageInfo('Bereit – wirf einen Dart');
  else setTimeout(() => { if (CAM.on && CAM.page && !CAM.H) camCalAuto(); }, 1200);   // Bild erst scharf werden lassen
}
function camLeave() { CAM.page = false; camLinkClose(); document.body.classList.remove('cam-linked'); camStop(); go('profile'); }
function camPageInfo(t) { const e = document.getElementById('cam-info'); if (e) e.innerHTML = t; }
function camPageSlots() {
  const e = document.getElementById('cam-darts'); if (!e) return;
  const sum = CAM.visit.reduce((a, d) => a + (d.m ? (d.n === 25 ? (d.m === 2 ? 50 : 25) : d.n * d.m) : 0), 0);
  e.innerHTML = [0, 1, 2].map(k => { const d = CAM.visit[k]; return `<span class="${d ? (d.unsure ? 'u' : '') : 'e'}">${d ? (d.m ? segLabel(d) : '0') + (d.unsure ? '?' : '') : ''}</span>`; }).join('')
    + `<b>${sum}</b>`;
}
function camClear() {
  if (MC.on) return mcClear();
  if (CAMLINK.role === 'view') camLinkSend({ clear: 1 });
  CAM.ref = null; CAM.clean = null; CAM.prev = null; CAM.hiRef = null; CAM.onBoard = []; CAM.visit = []; CAM.dbg = null;
  camPageSlots(); camDraw(); camPageInfo('Bereit – wirf einen Dart'); camPackLater('leer', 400);
}
function camAutoCal() {
  if (MC.on) return mcCalAuto();
  if (CAMLINK.role === 'view') {
    if (camLinkSend({ autocal: 1 })) camPageInfo('Das Handy sucht das Board …');
    else camPageInfo('Noch keine Verbindung zum Handy.');
    return;
  }
  camCalAuto();
}
// Netz um ein rotes Feld (36°) weiterdrehen – falls die App die 20 an der falschen Stelle sieht
function camRotate() {
  if (MC.on) return mcRotateAll();
  if (!CAM.Hi) return camPageInfo('Erst kalibrieren.');
  camCalSave(camCalFromH(camMul3(CAM.Hi, camRot(36 * Math.PI / 180))));
  camLinkSend({ cal: APP.settings.camCal });
  camPageInfo('Netz gedreht. Steht die grüne „20“ jetzt an der echten 20?');
}
function camCalStart() {
  if (!CAM.on) return camPageInfo('Erst das Kamerabild holen.');
  CAM.calPts = []; CAM.calibrating = true;
  camCalHint(); camDraw();
}
function camCalHint() {
  const c = CAM_CAL[CAM.calPts.length];
  camPageInfo(`<b>Punkt ${CAM.calPts.length + 1}/4:</b> Tippe ${c[1]} auf die <b>Außenkante des Doppelrings</b> mitten über der <b>${c[0]}</b>.`);
}
// Kalibrierpunkte: antippen zum Setzen, danach mit Maus/Finger fein verschieben
function camPos(e) { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r]; }
function camDown(e) {
  if (CAM.calibrating) return camTap(e);
  if (!CAM.page || !CAM.cal) return;
  const [x, y, r] = camPos(e);
  let k = -1, best = 28;
  CAM.cal.forEach((p, i) => { const d = Math.hypot((p[0] - x) * r.width, (p[1] - y) * r.height); if (d < best) { best = d; k = i; } });
  if (k < 0) return;
  CAM.drag = k; e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault();
}
function camMove(e) {
  if (CAM.drag == null) return;
  const [x, y] = camPos(e), pts = CAM.cal.map(p => p.slice());
  pts[CAM.drag] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
  camSetCal(pts); camDraw();
}
function camUp() {
  if (CAM.drag == null) return;
  CAM.drag = null;
  camCalSave(CAM.cal);
  camLinkSend({ cal: APP.settings.camCal });
  camPageInfo('Punkt verschoben' + (CAMLINK.role === 'view' ? ' und ans Handy geschickt' : '') + '. Liegt das Netz genau auf den Drähten?');
}
function camTap(e) {
  if (!CAM.calibrating) return;
  const r = e.currentTarget.getBoundingClientRect();
  CAM.calPts.push([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
  if (typeof haptic === 'function') haptic('tap');
  if (CAM.calPts.length < 4) { camCalHint(); camDraw(); return; }
  CAM.calibrating = false;
  camCalSave(CAM.calPts);
  if (!CAM.H) { APP.settings.camCal = null; saveApp(); camPageInfo('Das hat nicht geklappt – bitte nochmal kalibrieren.'); return; }
  // Punkte an den echten Kanten ausrichten: am PC macht das das Handy (volle Bildqualität)
  if (CAMLINK.role === 'view') { camLinkSend({ cal: APP.settings.camCal, snap: 1 }); camPageInfo('Kalibriert – das Handy richtet das Netz noch genau aus …'); return; }
  const s = camCalSnap();
  camPageInfo(s ? camCalMsg(s) : 'Kalibriert. Liegt das Netz nicht genau auf den Drähten, zieh die gelben Punkte zurecht. Dann wirf einen Dart.');
}
// Netz des Boards (aktuelle Kamera) auf eine Zeichenfläche W × H legen
function camNet(g, W, H) {
  const P = (x, y) => { const [u, v] = camB2I(x, y); return [u * W, v * H]; };
  // Netz mit dunklem Rand – auf hellen und dunklen Feldern gut zu sehen
  const path = () => {
    g.beginPath();
    for (const r of [CAM_R.obull, CAM_R.t1, CAM_R.t2, CAM_R.d1, 1])
      for (let a = 0; a <= 120; a++) { const t = a / 120 * Math.PI * 2, [x, y] = P(r * Math.cos(t), r * Math.sin(t)); a ? g.lineTo(x, y) : g.moveTo(x, y); }
    for (let i = 0; i < 20; i++) {
      const t = (i * 18 + 9) * Math.PI / 180, [x1, y1] = P(CAM_R.obull * Math.cos(t), CAM_R.obull * Math.sin(t)), [x2, y2] = P(Math.cos(t), Math.sin(t));
      g.moveTo(x1, y1); g.lineTo(x2, y2);
    }
  };
  path(); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke();
  path(); g.lineWidth = 1.6; g.strokeStyle = '#4dffa0'; g.stroke();
  if (!CAM.flat) for (const [x, y] of CAM.cal || []) { g.strokeStyle = '#ffd34d'; g.lineWidth = 3; g.beginPath(); g.arc(x * W, y * H, 11, 0, 7); g.stroke(); }
  const [tx, ty] = P(0, -1.1); g.fillStyle = '#50e68c'; g.font = 'bold 26px system-ui'; g.textAlign = 'center'; g.fillText('20', tx, ty);
}
// Netz des Boards und erkannte Darts über das Kamerabild legen
function camDraw() {
  const dock = document.getElementById('cam-dock'); if (!dock) return;
  const cv = dock.querySelector('.cam-ov'), g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  if (!CAM.page) return;
  if (CAM.calibrating) {
    for (const [x, y] of CAM.calPts) { g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(x * W, y * H, 9, 0, 7); g.fill(); }
    return;
  }
  if (!CAM.Hi) return;
  camNet(g, W, H);
  // was die App zuletzt gesehen hat: Dart-Achse türkis, Spitze als Kreuz
  const D = CAM.dbg;
  if (D && D.axis) {
    g.strokeStyle = 'rgba(40,220,255,.9)'; g.lineWidth = 3; g.beginPath();
    g.moveTo(D.axis[0][0] * W, D.axis[0][1] * H); g.lineTo(D.axis[1][0] * W, D.axis[1][1] * H); g.stroke();
  }
  if (D && D.tip) {
    const x = D.tip[0] * W, y = D.tip[1] * H;
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.moveTo(x, y - 9); g.lineTo(x, y + 9); g.stroke();
  }
  for (const d of CAM.visit) {
    const x = d.at[0] * W, y = d.at[1] * H;
    g.fillStyle = '#ff3d2e'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 24px system-ui'; g.fillText(d.m ? segLabel(d) : '0', x, y - 14);
  }
}
if (typeof addEventListener === 'function') addEventListener('resize', () => { if (CAM.on) camLayout(); });
// das Bild liegt fest über seinem Platz auf der Seite – beim Scrollen mitführen
function camFollow() {
  if (!CAM.on || !CAM.page) return;
  const dock = document.getElementById('cam-dock'), slot = document.querySelector('.cam-slot');
  if (dock && slot && dock.className === 'big') dock.style.top = slot.getBoundingClientRect().top + 'px';
}
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('scroll', camFollow, { capture: true, passive: true });

/* =========================================================
   Handy als Kamera, PC zum Einrichten und Spielen: das Handy steht am Board, erkennt die Darts
   selbst (volle Bildqualität) und schickt Live-Bild und Treffer direkt im WLAN an den PC (WebRTC).
   Gefunden wird es über das eigene Konto (users/{uid}/cam/link – nur Verbindungsdaten, kein Bild).
   ========================================================= */
const CAMLINK = { role: null, pc: null, dc: null, unsub: null, offerAt: 0, req: 0 };
function camLinkRef() { return FB.mods.D.doc(FB.db, 'users', FB.user.uid, 'cam', 'link'); }
async function camLinkReady() {
  try { await fbLoad(); } catch (e) { }
  if (typeof FB === 'undefined' || !FB.user) { camSay('Dafür musst du auf beiden Geräten mit demselben Konto angemeldet sein.'); return false; }
  if (!window.RTCPeerConnection) { camSay('Dieser Browser kann kein Live-Bild übertragen.'); return false; }
  return true;
}
// warten, bis alle Verbindungswege gesammelt sind (ohne fremde Server – nur das eigene WLAN)
function camIce(pc) {
  return new Promise(r => {
    if (pc.iceGatheringState === 'complete') return r();
    const t = setTimeout(r, 3000);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } });
  });
}
function camLinkClose() {
  const was = CAMLINK.role;
  if (CAMLINK.unsub) { try { CAMLINK.unsub(); } catch (e) { } }
  if (CAMLINK.pc) { try { CAMLINK.pc.close(); } catch (e) { } }
  Object.assign(CAMLINK, { role: null, pc: null, dc: null, unsub: null });
  if (was === 'cam' && typeof setAwake === 'function') setAwake(false);
}
function camLinkSend(o) {
  try { if (CAMLINK.dc && CAMLINK.dc.readyState === 'open') { CAMLINK.dc.send(JSON.stringify(o)); return true; } } catch (e) { }
  return false;
}

/* ---------- Handy: Kamera am Board ---------- */
async function camLinkCam() {
  if (!CAM.on) return camPageInfo('Erst die Kamera erlauben.');
  if (!(await camLinkReady())) return;
  camLinkClose(); CAMLINK.role = 'cam';
  if (typeof setAwake === 'function') { APP.settings.wake = APP.settings.wake !== false; setAwake(true); }
  document.body.classList.add('cam-linked');
  camPageInfo('<b>Handy ist die Kamera.</b> Öffne jetzt am PC: Profil → Match & Eingabe → Kamera-Erkennung → „Bild vom Handy“. Beide im selben WLAN.');
  const D = FB.mods.D;
  const offer = async () => {
    if (CAMLINK.pc) { try { CAMLINK.pc.close(); } catch (e) { } }
    const pc = CAMLINK.pc = new RTCPeerConnection({ iceServers: [] });
    CAM.stream.getVideoTracks().forEach(t => pc.addTrack(t, CAM.stream));
    const dc = CAMLINK.dc = pc.createDataChannel('cam');
    dc.onmessage = e => { try { camLinkMsg(JSON.parse(e.data)); } catch (x) { } };
    dc.onopen = () => camLinkSend({ hello: 1, cal: APP.settings.camCal || null });   // PC zeigt das Netz des Handys
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') camPageInfo('<b>Mit dem PC verbunden.</b> Das Handy erkennt die Darts und schickt sie an den PC. Bildschirm bleibt an.');
      if (pc.connectionState === 'failed') camPageInfo('Verbindung fehlgeschlagen – sind Handy und PC im selben WLAN?');
    };
    await pc.setLocalDescription(await pc.createOffer());
    await camIce(pc);
    CAMLINK.offerAt = Date.now();
    await D.setDoc(camLinkRef(), { offer: pc.localDescription.sdp, at: CAMLINK.offerAt, ans: null, aw: 0 });
  };
  await offer();
  CAMLINK.unsub = D.onSnapshot(camLinkRef(), async s => {
    const d = s.data(); if (!d || CAMLINK.role !== 'cam') return;
    if (d.req && d.req > CAMLINK.offerAt) return offer();   // PC hat neu angefragt
    if (d.ans && d.aw === CAMLINK.offerAt && CAMLINK.pc && !CAMLINK.pc.remoteDescription) {
      try { await CAMLINK.pc.setRemoteDescription({ type: 'answer', sdp: d.ans }); } catch (e) { console.warn('Kamera-Verbindung', e); }
    }
  });
}
function camLinkMsg(m) {
  if (CAMLINK.role === 'cam') {   // Handy bekommt Aufträge vom PC
    if (m.cal && m.cal.length === 4) {
      camCalSave(m.cal);
      if (m.snap) { const s = camCalSnap(); camLinkSend({ cal: APP.settings.camCal, msg: s ? camCalMsg(s) : 'Kalibriert. Liegt das Netz nicht genau auf den Drähten, zieh die gelben Punkte zurecht.' }); }
      toast('Kalibrierung vom PC übernommen');
    }
    if (m.autocal) camCalAuto();
    if (m.clear) camClear();
    return;
  }
  // PC: Netz, Treffer und Hinweise kommen vom Handy
  if (m.hello && !m.cal && APP.settings.camCal) camLinkSend({ cal: APP.settings.camCal });
  if (m.cal && m.cal.length === 4) camCalSave(m.cal);
  if (m.msg) camSay(m.msg);
  if (m.dbg !== undefined) CAM.dbg = m.dbg;
  if (m.ev) camEvent(m.ev); else if (m.dbg !== undefined) camDraw();
}

/* ---------- PC: Bild vom Handy ---------- */
async function camLinkView(match) {
  if (!(await camLinkReady())) return;
  if (CAM.on) camStop();
  camLinkClose(); CAMLINK.role = 'view';
  if (!match) camPageInfo('Warte auf das Handy … Öffne dort Kamera-Erkennung und tippe „Handy ist die Kamera“.');
  const D = FB.mods.D;
  CAMLINK.req = Date.now();
  await D.setDoc(camLinkRef(), { req: CAMLINK.req }, { merge: true });
  let answered = 0;
  if (match) setTimeout(() => { if (CAMLINK.role === 'view' && !CAM.on) toast('Kein Handy gefunden – am Handy Kamera-Erkennung öffnen und „Handy ist die Kamera“ tippen'); }, 9000);
  CAMLINK.unsub = D.onSnapshot(camLinkRef(), async s => {
    const d = s.data(); if (!d || CAMLINK.role !== 'view' || !d.offer || d.at <= CAMLINK.req || d.at === answered) return;
    answered = d.at;
    if (CAMLINK.pc) { try { CAMLINK.pc.close(); } catch (e) { } }
    const pc = CAMLINK.pc = new RTCPeerConnection({ iceServers: [] });
    pc.ondatachannel = e => { CAMLINK.dc = e.channel; e.channel.onmessage = ev => { try { camLinkMsg(JSON.parse(ev.data)); } catch (x) { } }; };
    pc.ontrack = async e => {
      const st = e.streams[0] || new MediaStream([e.track]);
      if (CAM.on) camStop();
      CAM.page = !match;
      if (await camStart(st)) {
        CAM.page = !match; camLayout(); setTimeout(camLayout, 400);
        if (match) { document.querySelectorAll('.cambtn').forEach(b => b.classList.add('on')); toast('Kamera verbunden – das Handy erkennt deine Darts'); }
        else camPageInfo(CAM.H ? 'Live-Bild vom Handy. Liegt das Netz richtig? Sonst „Automatisch kalibrieren“.' : 'Live-Bild vom Handy – klick auf „Automatisch kalibrieren“.');
      }
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') camSay('Verbindung fehlgeschlagen – sind Handy und PC im selben WLAN?'); };
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: d.offer });
      await pc.setLocalDescription(await pc.createAnswer());
      await camIce(pc);
      await D.setDoc(camLinkRef(), { ans: pc.localDescription.sdp, aw: d.at }, { merge: true });
    } catch (e) { console.warn('Kamera-Verbindung', e); camSay('Verbindung hat nicht geklappt – nochmal „Bild vom Handy“ antippen.'); }
  });
}

/* =========================================================
   Ring-Kameras (USB, am PC): drei Kameras am Lichtring schauen flach übers Board – wie bei den
   bekannten Autoscoring-Ringen. Jede Kamera erkennt den Dart für sich; die App rechnet die Ansichten
   zu einem Punkt zusammen. Jede Kamera liefert
     • die Spitze (sehr genau quer zur Blickrichtung, ungenau in der Tiefe) und
     • die Dart-Achse: Kamera + Achse spannen eine Ebene auf, die das Board in einer Geraden schneidet –
       auf ihr muss die Spitze liegen, auch wenn sie selbst verdeckt ist.
   Aus allen Beobachtungen zusammen (gewichtet nach Genauigkeit, Ausreißer raus) entsteht der Treffer.
   ========================================================= */
const MC = { on: false, cams: [], cur: null, timer: 0, pend: [], page: false, lastReset: 0, devs: [], aligned: false };
// Zustand, den jede Kamera für sich hat – vor der Arbeit mit einer Kamera in CAM eingesetzt (camUse)
const CAM_KEYS = ['video', 'stream', 'cv', 'ctx', 'w', 'h', 'prev', 'ref', 'clean', 'mask', 'maskN', 'H', 'Hi', 'k1', 'dsx', 'dsy', 'crop', 'hull',
  'pose', 'hi', 'hiK', 'hiRef', 'hiAt', 'last3', 'nh', 'acc', 'onBoard', 'cal', 'dbg', 'still', 'moving', 'flat', 'vw', 'vh'];
function camUse(c) {
  if (MC.cur === c) return;
  if (MC.cur) for (const k of CAM_KEYS) MC.cur[k] = CAM[k];
  for (const k of CAM_KEYS) CAM[k] = c[k];
  MC.cur = c;
}
const mcHas = () => !!(APP.settings.camMulti && (APP.settings.camMulti.cams || []).some(c => c.cal));
function mcSave() {
  if (MC.cur) camUse(MC.cur);
  const old = APP.settings.camMulti || {}, now = MC.cams.map(c => ({ id: c.id, label: c.label, cal: c.calRec || null }));
  // Kameras, die gerade kein Bild liefern, nicht vergessen – ihre Kalibrierung gilt beim nächsten Start wieder
  for (const c of old.cams || []) if (now.length < 3 && c.cal && (MC.fail || []).some(f => f.id === c.id)) now.push(c);
  APP.settings.camMulti = { aligned: !!MC.aligned, picked: !!old.picked, cams: now };
  saveApp();
}
const mcWait = ms => new Promise(r => setTimeout(r, ms));
async function mcList() { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch (e) { return []; } }
// Kamera-Liste. null = kein Zugriff (Grund in MC.err). Ist der Zugriff schon erlaubt, wird dafür keine Kamera geöffnet –
// eine eben erst geschlossene Kamera ist unter Windows sonst kurz „belegt“
async function mcDevices() {
  MC.err = '';
  let devs = await mcList();
  if (devs.some(d => d.label)) return devs;
  try { const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); s.getTracks().forEach(t => t.stop()); await mcWait(300); }
  catch (e) { MC.err = (e && e.name) || 'Error'; }
  devs = await mcList();
  if (devs.some(d => d.label)) return devs;   // erlaubt, nur die erste Kamera ist gerade belegt
  return MC.err === 'NotFoundError' ? [] : MC.err ? null : devs;
}
const mcExt = devs => devs.filter(d => !/integr|facetime|built.?in|front|virtual|obs|droidcam|ir camera|hello/i.test(d.label));
// hängen hier Ring-Kameras am PC? (nur wenn der Zugriff schon einmal erlaubt wurde – sonst sind die Namen leer)
async function mcSeen() { return camDesk() && camSupported() && mcExt((await mcList()).filter(d => d.label)).length >= 2; }
// Laptop-Webcam & Co. auslassen, wenn genug andere Kameras da sind
function mcAutoPick(devs) {
  const ext = mcExt(devs);
  return (ext.length >= 2 ? ext : devs).slice(0, 3).map(d => d.deviceId);
}
async function mcOpen(id, sizes = [[1920, 1080], [1280, 720], [640, 480]]) {
  // so hoch wie möglich; drei Kameras an einem USB-Anschluss schaffen das nicht immer → kleiner versuchen.
  // „Belegt“ ist oft nur kurz (gerade erst geschlossen) – darum mit Pause nochmal
  for (let k = 0; k < 2; k++) {
    for (const [w, h] of sizes) {
      try { return await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: id }, width: { ideal: w }, height: { ideal: h } } }); }
      catch (e) { MC.err = (e && e.name) || 'Error'; if (MC.err === 'NotAllowedError') return null; await mcWait(250); }
    }
    await mcWait(600);
  }
  return null;
}
// Bild anzeigen und warten, bis wirklich eines kommt
async function mcVideo(stream, dock) {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = stream;
  dock.appendChild(v);
  v.play().catch(() => { });
  for (let k = 0; k < 40 && !(v.videoWidth && v.readyState >= 2); k++) await mcWait(100);
  if (v.videoWidth && v.readyState >= 2) return v;
  v.remove(); return null;
}
const mcWhy = n => n === 'NotReadableError' || n === 'AbortError' ? 'belegt – ein anderes Programm oder ein anderer Browser-Tab benutzt sie' : n === 'leer' ? 'liefert kein Bild – andere USB-Buchse direkt am PC versuchen' : 'lässt sich nicht öffnen – Stecker prüfen';
const mcFailText = () => { const F = MC.fail || [], why = [...new Set(F.map(f => mcWhy(f.err)))]; return `<b>${F.length === 1 ? 'Eine Kamera fehlt' : F.length + ' Kameras fehlen'}</b>: ${why.join(' · ')}`; };
async function mcStart(o = {}) {
  if (MC.on) mcStop();
  camLinkClose(); if (CAM.on) camStop();
  const gen = MC.gen = (MC.gen || 0) + 1, gone = () => gen !== MC.gen;   // zweimal getippt: nur der letzte Start zählt
  MC.fail = [];
  let src = o.streams ? o.streams.map((s, i) => ({ stream: s, id: 'sim' + i, label: 'Test ' + (i + 1) })) : null;
  if (!src) {
    const devs = MC.devs = await mcDevices();
    if (gone()) return false;
    if (!devs) { camSay(MC.err === 'NotAllowedError' ? 'Kamera nicht erlaubt – im Browser (Schloss neben der Adresse) freigeben' : 'Die Kameras sind gerade belegt – andere Programme und Browser-Tabs mit Kamera schließen, dann nochmal.'); return false; }
    if (!devs.length) { camSay('Keine USB-Kameras gefunden – sind sie eingesteckt?'); return false; }
    const cm = APP.settings.camMulti || {}, ids = (o.ids || (cm.cams || []).map(c => c.id)).filter(id => devs.some(d => d.deviceId === id));
    // nicht von Hand gewählt: fehlende Kameras dazunehmen (beim letzten Mal war vielleicht eine nicht eingesteckt)
    if (!o.ids && !cm.picked) for (const id of mcAutoPick(devs)) if (ids.length < 3 && !ids.includes(id)) ids.push(id);
    src = ids.slice(0, 3).map((id, i) => { const d = devs.find(x => x.deviceId === id); return { id, label: ((d && d.label) || 'Kamera').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/i, ''), nr: i + 1 }; });
  }
  let dock = document.getElementById('mc-dock');
  if (!dock) { dock = document.createElement('div'); dock.id = 'mc-dock'; document.body.appendChild(dock); }
  const cams = [], drop = () => cams.forEach(c => { c.stream.getTracks().forEach(t => t.stop()); c.video.remove(); });
  for (const s of src) {
    let st = s.stream || await mcOpen(s.id), v = st ? await mcVideo(st, dock) : null;
    // offen, aber schwarz/leer: meist reicht die USB-Leitung nicht für alle – mit kleinerem Bild nochmal
    if (st && !v && !s.stream && !gone()) { st.getTracks().forEach(t => t.stop()); await mcWait(400); st = await mcOpen(s.id, [[1280, 720], [640, 480]].slice(cams.length ? 1 : 0)); v = st ? await mcVideo(st, dock) : null; if (st && !v) MC.err = 'leer'; }
    if (gone()) { if (st) st.getTracks().forEach(t => t.stop()); if (v) v.remove(); drop(); return false; }
    if (!v) { if (st) { st.getTracks().forEach(t => t.stop()); MC.err = 'leer'; } MC.fail.push({ id: s.id, label: 'Kamera ' + (s.nr || cams.length + 1), err: MC.err }); continue; }
    const tr = st.getVideoTracks && st.getVideoTracks()[0];
    if (tr && !s.stream) tr.onended = () => { if (MC.on && MC.cams.some(c => c.stream === st)) camSay('Eine Kamera wurde getrennt – Stecker prüfen und die Kameras neu starten.'); };
    cams.push({ id: s.id, label: s.label, stream: st, video: v, flat: true, onBoard: [], hi: [], hiK: 0, vw: v.videoWidth, vh: v.videoHeight });
  }
  if (!cams.length) { dock.remove(); camSay(mcFailText()); return false; }
  MC.cams = cams; MC.cur = null;
  const saved = (APP.settings.camMulti && APP.settings.camMulti.cams) || [];
  MC.cams.forEach((c, i) => {
    const r = (saved.find(x => x.id === c.id) || (o.streams ? saved[i] : null) || {}).cal || null;
    c.calRec = r; camUse(c); camSetCal(r ? r.pts : null, r && r.k1, c.vw, c.vh);
  });
  MC.aligned = MC.cams.some(c => c.H) && MC.cams.filter(c => c.H).every(mcAl);
  MC.on = true; MC.pend = [];
  clearInterval(MC.timer); MC.timer = setInterval(mcTick, 110);
  return true;
}
function mcStop() {
  clearInterval(MC.timer); MC.timer = 0;
  if (MC.cur) for (const k of CAM_KEYS) MC.cur[k] = CAM[k];
  for (const c of MC.cams) { if (c.stream) c.stream.getTracks().forEach(t => t.stop()); if (c.video) c.video.remove(); }
  const was = MC.on;
  MC.cams = []; MC.cur = null; MC.on = false; MC.pend = [];
  if (was) {
    for (const k of CAM_KEYS) CAM[k] = null;
    Object.assign(CAM, { onBoard: [], hi: [], hiK: 0, w: 0, h: 0, k1: 0, flat: false, still: 0, moving: false });
  }
  const d = document.getElementById('mc-dock'); if (d) d.remove();
  document.querySelectorAll('.cambtn').forEach(b => b.classList.remove('on'));
}
function mcTick() {
  if (!MC.on) return;
  if (MC.page ? !document.querySelector('#app .mc-page') : !camGameOn()) return mcStop();
  if (document.hidden || CAM.busy) return;
  let moved = false;
  for (const c of MC.cams) {
    camUse(c);
    if (!CAM.H || !CAM.video || !CAM.video.videoWidth) continue;
    const g = camGray(); if (!g) continue;
    if (!CAM.mask) CAM.mask = camMask();
    if (!CAM.prev || !CAM.ref) { CAM.prev = CAM.ref = CAM.clean = g; CAM.hiRef = camHiGrab(); CAM.last3 = [g]; CAM.nh = []; continue; }
    const mot = camDense(camDiff(g, CAM.prev, 22), CAM.w, CAM.h).n, lim = Math.max(6, CAM.maskN * .0006);
    CAM.prev = g;
    // Grundrauschen dieser Kamera: was sich in den Bildern der letzten Sekunden meistens ändert (gedeckelt – eine Hand ist viel mehr)
    const nh = CAM.nh || (CAM.nh = []); nh.push(mot); if (nh.length > 40) nh.shift();
    const fl = nh.length < 5 ? 0 : Math.min(CAM.maskN * .003, [...nh].sort((a, b) => a - b)[nh.length >> 1]);
    if (mot > lim + 1.8 * fl) { CAM.moving = true; CAM.still = 0; CAM.last3 = []; c.moveAt = Date.now(); moved = true; continue; }
    const l3 = CAM.last3 || (CAM.last3 = []); l3.push(g); if (l3.length > 4) l3.shift();
    camAcc(l3.length === 1);
    if (++CAM.still < 3) continue;
    if (CAM.moving || CAM.still % 5 === 0) { CAM.moving = false; camChange(camMean(l3), ev => mcObs(c, ev)); }
  }
  // hat eine Kamera Bewegung gesehen, schauen alle nach, sobald ihr Bild ruhig ist (ein Dart ist für manche zu klein für „Bewegung“)
  if (moved) for (const c of MC.cams) { if (c === MC.cur) CAM.moving = true; else c.moving = true; }
  // warten, bis alle Kameras den Wurf gemeldet haben (höchstens ~1 s), dann zusammenrechnen
  if (MC.pend.length) {
    const age = Date.now() - MC.pend[0].t, act = MC.cams.filter(c => c.H).length, got = new Set(MC.pend.filter(o => o.p).map(o => o.c)).size, any = new Set(MC.pend.map(o => o.c)).size;
    const quiet = MC.cams.every(c => !c.moveAt || Date.now() - c.moveAt > 300);
    // eine unruhige Kamera (Rauschen, Flackern) darf die anderen nicht ewig aufhalten: ab zwei Meldungen nach 1,6 s trotzdem
    if ((quiet && (age > 1000 || (age > 250 && got >= act))) || (age > 1600 && any >= Math.min(2, act))) mcFuse();
  }
}
// Ring-Kamera: ein Punkt über dem Board landet (auf die Board-Ebene gerechnet) weit hinter der Spitze, in Blickrichtung.
// Auf der Linie zum Fußpunkt der Kamera bis an den Board-Rand zurückholen.
function camClampB(h) {
  if (!h || Math.hypot(h[0], h[1]) <= 1.05) return h;
  if (CAM.pose === undefined) CAM.pose = CAM.Hi ? camPoseFrom(CAM.Hi, CAM.vw, CAM.vh) : null;
  const P = CAM.pose; if (!P) return h;
  const M = [P.r1[0], P.r2[0], P.r3[0], P.r1[1], P.r2[1], P.r3[1], P.r1[2], P.r2[2], P.r3[2]], Mi = camInv3(M); if (!Mi) return h;
  const F = [0, 1].map(r => -(Mi[r * 3] * P.t[0] + Mi[r * 3 + 1] * P.t[1] + Mi[r * 3 + 2] * P.t[2]));   // Fußpunkt der Kamera
  const dx = h[0] - F[0], dy = h[1] - F[1], a = dx * dx + dy * dy, b = 2 * (F[0] * dx + F[1] * dy), c = F[0] * F[0] + F[1] * F[1] - 1;
  const D = b * b - 4 * a * c; if (!(D >= 0) || !a) return h;
  const t = (-b + Math.sqrt(D)) / (2 * a);   // weiter entfernter Schnitt mit dem Rand (die Spitze liegt jenseits der Mitte)
  return t > 0 && t < 1 ? [F[0] + t * dx, F[1] + t * dy] : h;
}
// Gerade auf dem Board, in der die Spitze liegt: Ebene durch die Kamera und die Dart-Achse (zwei Bildpunkte)
function camBoardLine(a, b) {
  if (CAM.pose === undefined) CAM.pose = CAM.Hi ? camPoseFrom(CAM.Hi, CAM.vw, CAM.vh) : null;
  const P = CAM.pose; if (!P) return null;
  const M = [P.r1[0], P.r2[0], P.r3[0], P.r1[1], P.r2[1], P.r3[1], P.r1[2], P.r2[2], P.r3[2]], Mi = camInv3(M); if (!Mi) return null;
  const mv = v => [Mi[0] * v[0] + Mi[1] * v[1] + Mi[2] * v[2], Mi[3] * v[0] + Mi[4] * v[1] + Mi[5] * v[2], Mi[6] * v[0] + Mi[7] * v[1] + Mi[8] * v[2]];
  const ray = q => { const [x, y] = camUndist(q[0], q[1]); return mv([(x * P.vw - P.cx) / P.f, (y * P.vh - P.cy) / P.f, 1]); };
  const C = mv(P.t).map(v => -v), da = ray(a), db = ray(b);
  const N = [da[1] * db[2] - da[2] * db[1], da[2] * db[0] - da[0] * db[2], da[0] * db[1] - da[1] * db[0]], l = Math.hypot(N[0], N[1]);
  if (!(l > 1e-9)) return null;
  return { n: [N[0] / l, N[1] / l], c: (N[0] * C[0] + N[1] * C[1] + N[2] * C[2]) / l };
}
// Beobachtung einer Kamera: Spitze mit Unsicherheit (aus der örtlichen Abbildung) und Achsen-Gerade
function mcObs(c, ev) {
  const o = { c, t: Date.now(), ev };
  if (ev.dart && ev.board) {
    const [x, y] = ev.at, p = ev.board, ex = 1 / CAM.vw, ey = 1 / CAM.vh;
    const qx = camI2B(x + ex, y), qy = camI2B(x, y + ey), j = [qx[0] - p[0], qy[0] - p[0], qx[1] - p[1], qy[1] - p[1]];
    const sg = ev.unsure ? 7 : 1.5, s2 = sg * sg;   // Bildpunkte
    const S = [s2 * (j[0] * j[0] + j[1] * j[1]) + 1e-8, s2 * (j[0] * j[2] + j[1] * j[3]), s2 * (j[2] * j[2] + j[3] * j[3]) + 1e-8];
    const det = S[0] * S[2] - S[1] * S[1];
    o.p = p.slice(); o.W = [S[2] / det, -S[1] / det, S[0] / det];
    // Spitze weit neben dem Board: verdeckt (z. B. hinter einem näheren Dart) – dann zählt nur die Achse
    o.pBad = Math.hypot(p[0], p[1]) > 1.3;
    if (ev.line) {
      const L = camBoardLine(ev.line[0], ev.line[1]);
      if (L) {
        // wie stark wandert die Gerade an der Spitze, wenn ein Achsen-Ende um 0,7 Bildpunkte daneben liegt?
        const [a, b] = ev.line, dx = (b[0] - a[0]) * CAM.vw, dy = (b[1] - a[1]) * CAM.vh, dl = Math.hypot(dx, dy) || 1;
        const px = -dy / dl * .7 / CAM.vw, py = dx / dl * .7 / CAM.vh;
        const sh = L2 => L2 ? Math.abs(L2.n[0] * p[0] + L2.n[1] * p[1] - L2.c) : .05;
        const s = Math.hypot(sh(camBoardLine([a[0] + px, a[1] + py], b)), sh(camBoardLine(a, [b[0] + px, b[1] + py]))) + .3 / 170;
        o.L = { n: L.n, c: L.c, w: 1 / (s * s) };
      }
    }
  }
  MC.pend.push(o);
  if (MC.log) MC.log.push({ t: o.t % 100000, cam: MC.cams.indexOf(c), ev: ev.dart ? 'dart ' + segLabel(ev.dart) + (ev.unsure ? '?' : '') : ev.reset ? 'reset' : ev.pulled ? 'pulled' : '?', p: o.p && o.p.map(v => +v.toFixed(3)), line: !!o.L });
}
// Beobachtung in die gemeinsame Board-Lage drehen (Netz der Kamera um deg weitergedreht)
function mcTerms(o, deg) {
  const a = (deg || 0) * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), Q = v => [cs * v[0] - sn * v[1], sn * v[0] + cs * v[1]];
  const out = [];
  if (o.p && !o.pBad) {
    const [A, B, C] = o.W;   // Q W Qᵀ
    const m00 = cs * A - sn * B, m01 = cs * B - sn * C, m10 = sn * A + cs * B, m11 = sn * B + cs * C;
    out.push({ o, p: Q(o.p), W: [m00 * cs - m01 * sn, m00 * sn + m01 * cs, m10 * sn + m11 * cs] });
  }
  if (o.L) out.push({ o, n: Q(o.L.n), c: o.L.c, w: o.L.w });
  return out;
}
// gewichteter Ausgleich aller Beobachtungen; Ausreißer (verdeckte Spitze, Fehlerkennung) fliegen raus
function mcSolve(terms0, plain) {
  let terms = terms0.slice();
  const solve = T => {
    let a = 0, b = 0, c = 0, u = 0, v = 0;
    for (const t of T) {
      if (t.p) { a += t.W[0]; b += t.W[1]; c += t.W[2]; u += t.W[0] * t.p[0] + t.W[1] * t.p[1]; v += t.W[1] * t.p[0] + t.W[2] * t.p[1]; }
      else { a += t.w * t.n[0] * t.n[0]; b += t.w * t.n[0] * t.n[1]; c += t.w * t.n[1] * t.n[1]; u += t.w * t.c * t.n[0]; v += t.w * t.c * t.n[1]; }
    }
    const det = a * c - b * b; if (!(det > 0) || det < 1e-6 * (a * c + 1e-30)) return null;
    const p = [(c * u - b * v) / det, (a * v - b * u) / det];
    const chi = T.map(t => {
      if (t.p) { const dx = p[0] - t.p[0], dy = p[1] - t.p[1]; return t.W[0] * dx * dx + 2 * t.W[1] * dx * dy + t.W[2] * dy * dy; }
      const d = t.n[0] * p[0] + t.n[1] * p[1] - t.c; return t.w * d * d;
    });
    // größte Unsicherheit (mm) aus der Kovarianz
    const tr = (a + c) / 2, q = Math.sqrt(Math.max(0, tr * tr - det)), sd = Math.sqrt(1 / Math.max(1e-30, tr - q)) * 170;
    return { p, chi, sd, sum: chi.reduce((x, y) => x + y, 0) };
  };
  let r = solve(terms);
  /* Ausreißer: nicht einfach den größten Rest streichen – eine falsche, aber „sichere“ Beobachtung zieht die Lösung
     zu sich und lässt die richtigen schlecht aussehen. Stattdessen probeweise einzelne Beobachtungen oder ganze Kameras
     weglassen und die stimmigste Lösung nehmen (jede weggelassene Beobachtung kostet etwas). */
  const cost = (R_, T_) => R_.chi.reduce((x, y) => x + Math.min(y, 30), 0) + 12 * (terms0.length - T_.length);
  while (r && !plain && terms.length > 2 && Math.max(...r.chi) > 12) {
    const cands = terms.map((t, i) => terms.filter((_, j) => j !== i));
    for (const c of new Set(terms.map(t => t.o.c))) { const T_ = terms.filter(t => t.o.c !== c); if (T_.length >= 2 && T_.length < terms.length - 1) cands.push(T_); }
    let best = null;
    for (const T_ of cands) { const R_ = solve(T_); if (R_) { const v = cost(R_, T_); if (!best || v < best.v) best = { v, T_, R_ }; } }
    if (!best || best.v >= cost(r, terms)) break;
    terms = best.T_; r = best.R_;
  }
  if (r) { r.terms = terms; r.cams = new Set(terms.map(t => t.o.c)).size; }
  return r;
}
// Netz einer Kamera um φ weiterdrehen, ohne den Erkennungs-Stand (Referenzbilder) zu verlieren
function mcRotCam(c, deg) {
  camUse(c); if (!CAM.Hi || !c.calRec) return;
  const keep = {}; for (const k of ['cv', 'ctx', 'w', 'h', 'prev', 'ref', 'clean', 'mask', 'maskN', 'hi', 'hiK', 'hiRef', 'hiAt', 'onBoard', 'still', 'moving']) keep[k] = CAM[k];
  const Hn = camMul3(CAM.Hi, camRot(deg * Math.PI / 180));
  c.calRec = { ...c.calRec, pts: camCalFromH(Hn) };
  camSetCal(c.calRec.pts, c.calRec.k1, c.vw, c.vh);
  Object.assign(CAM, keep);
}
/* Kameras aufeinander ausrichten: das Farbmuster wiederholt sich alle 36°, jede Kamera kennt die 20 nur bis auf
   diese Stufe. Ein Dart, den mehrere sehen, muss in allen Netzen an derselben Stelle stecken → passende Stufe wählen.
   Schrittweise: die erste Kamera ist der Bezug, jede weitere wird angehängt, sobald ein Wurf sie eindeutig festlegt
   (über ihre Spitze, oder – ist die verdeckt – über ihre Dart-Achse). */
const mcAl = c => !!(c.calRec && c.calRec.al);
function mcAlign(D) {
  const good = o => o.p && !o.pBad;
  if (!MC.cams.some(mcAl)) {   // noch kein Bezug: die genaueste Kamera mit sauberer Spitze
    const ref = D.filter(good).sort((a, b) => (b.W[0] + b.W[2]) - (a.W[0] + a.W[2]))[0];
    if (!ref || Math.hypot(...ref.p) < .3) return false;
    ref.c.calRec.al = true;
  }
  let changed = true, any = false;
  while (changed) {
    changed = false;
    const base = D.filter(o => mcAl(o.c)), T0 = base.flatMap(o => mcTerms(o));
    const r0 = T0.length ? mcSolve(T0) : null;
    if (!r0 || Math.hypot(...r0.p) < .3) break;   // im Bull ist jede Drehung gleich
    for (const o of D) {
      if (mcAl(o.c) || base.some(b => b.c === o.c)) continue;
      const res = [];
      for (let k = 0; k < 10; k++) { const r = mcSolve(T0.concat(mcTerms(o, k * 36)), true); if (r) res.push({ k, s: r.sum / r.terms.length }); }
      res.sort((a, b) => a.s - b.s);
      if (MC.log) MC.log.push({ align: MC.cams.indexOf(o.c), res: res.slice(0, 3).map(r => r.k + ':' + r.s.toFixed(1)) });
      const best = res[0], next = res[1];
      // echte Kameras liegen nie so genau wie gerechnete: ein größerer Rest ist ok, wenn alle anderen Stufen viel schlechter passen
      if (!best || (best.s > 12 ? best.s > 60 || !next || next.s < 6 * best.s : next && next.s < 4 * best.s + 2)) continue;
      if (best.k) { mcRotCam(o.c, best.k * 36); Object.assign(o, mcTerms(o, best.k * 36).reduce((a, t) => t.p ? { ...a, p: t.p, W: t.W } : { ...a, L: { n: t.n, c: t.c, w: t.w } }, {})); }
      o.c.calRec.al = true; changed = any = true;
      break;   // Bezug neu rechnen (jetzt mit dieser Kamera)
    }
  }
  MC.aligned = MC.cams.filter(c => c.H).every(mcAl);
  mcSave();
  return any;
}
function mcFuse() {
  const P = MC.pend; MC.pend = [];
  if (MC.log) MC.log.push({ t: Date.now() % 100000, fuse: P.length });
  if (P.length) camPackObs(P);
  const D = P.filter(o => o.ev.dart && o.p);
  // Hand am Board (Darts ziehen) – außer die meisten Kameras sehen einen neuen Dart (der steckt dann nur nah vor einer Kamera)
  const nR = new Set(P.filter(o => o.ev.reset).map(o => o.c)).size, nD = new Set(D.map(o => o.c)).size;
  if (nR && nR >= nD) {
    if (Date.now() - MC.lastReset > 1500) { MC.lastReset = Date.now(); camEvent({ reset: true }); }
    return mcDraw();
  }
  if (!D.length) { if (P.some(o => o.ev.pulled)) camEvent({ pulled: true }); return mcDraw(); }
  let note = '';
  if (!MC.aligned && MC.cams.filter(c => c.H).length > 1) {
    mcAlign(D);
    if (MC.aligned) note = 'Kameras aufeinander ausgerichtet. Steht die grüne „20“ an der echten 20? Sonst „Netz drehen“.';
    else if (MC.page) note = 'Noch nicht alle Kameras ausgerichtet – wirf einen weiteren Dart <b>außerhalb vom Bull</b>.';
    // bis dahin nur die schon ausgerichteten Kameras zusammenrechnen
    const al = D.filter(o => mcAl(o.c));
    if (!al.length) {
      const o = D.filter(x => !x.pBad).sort((a, b) => (b.W[0] + b.W[2]) - (a.W[0] + a.W[2]))[0];
      if (o) camEvent({ dart: camSeg(...o.p), board: o.p, unsure: true });
      if (MC.page) camPageInfo('Zum Ausrichten der Kameras: einen Dart <b>außerhalb vom Bull</b> werfen, den alle Kameras sehen.');
      return mcDraw();
    }
    D.length = 0; D.push(...al);
  }
  // Beobachtungen zu Darts gruppieren (meist einer): jede Kamera höchstens einmal pro Dart
  const groups = [];
  const wt = o => o.pBad ? 0 : o.W[0] + o.W[2];
  // meist ein Dart: jede Kamera meldet höchstens einen – dann gehört alles zusammen (Ausreißer regelt der Ausgleich)
  const perCam = new Map(); for (const o of D) perCam.set(o.c, (perCam.get(o.c) || 0) + 1);
  if ([...perCam.values()].every(n => n === 1)) groups.push({ obs: D.slice() });
  else for (const o of D.sort((a, b) => wt(b) - wt(a))) {
    let best = null, bc = 9;
    for (const g of groups) {
      if (g.obs.some(x => x.c === o.c)) continue;
      const r = mcSolve(g.obs.concat(o).flatMap(x => mcTerms(x)), true);
      const chi = r ? r.sum / r.terms.length : Infinity;
      if (chi < bc) { bc = chi; best = g; }
    }
    if (best) best.obs.push(o); else groups.push({ obs: [o] });
  }
  const act = MC.cams.filter(c => c.H && (MC.aligned || mcAl(c))).length;
  for (const g of groups) {
    const r = mcSolve(g.obs.flatMap(x => mcTerms(x))); if (!r) continue;
    // sieht von drei Kameras nur eine etwas, ist es meist ein Rest vom Ziehen oder eine Spiegelung – kein Dart
    if (act >= 3 && r.cams < 2) continue;
    if (r.terms.every(t => !t.p)) { if (r.cams < 2) continue; }   // nur Achsen: geht, wenn sich zwei kreuzen
    const unsure = r.cams < 2 || r.sd > 3 || g.obs.every(o => o.ev.unsure || o.pBad);
    camEvent({ dart: camSeg(r.p[0], r.p[1]), board: r.p, unsure, cams: r.cams });
  }
  if (note && MC.page) camPageInfo(note);
  mcDraw();
}
async function mcCalAuto() {
  if (!MC.on || CAM.busy) return;
  CAM.busy = true; camPageInfo('Suche das Board in allen Kameras …');
  await new Promise(r => setTimeout(r, 60));
  const msgs = []; let keep = true, ok = 0;
  for (const [i, c] of MC.cams.entries()) {
    camUse(c);
    const prev = CAM.Hi ? CAM.Hi.slice() : null;
    let res;
    for (let k = 0; k < 3; k++) {   // jedes Bild rauscht anders – bei Pech mit dem nächsten nochmal
      if (k) await mcWait(150);
      if (!MC.on) { CAM.busy = false; return; }
      camUse(c);
      try { res = camFindBoard(camGrab(1400), camGrab(2000), { flat: true, prev }); } catch (e) { console.warn('Kalibrierung', e); res = { err: 1 }; }
      if (res && !res.err) break;
    }
    if (!res || res.err) { msgs.push(`Kamera ${i + 1}: <b>Board nicht gefunden</b>`); continue; }
    if (!prev) keep = false;
    c.calRec = { pts: camCalFromH(res.Hn), k1: +res.k1.toFixed(4), vw: c.vw, vh: c.vh, al: !!(prev && c.calRec && c.calRec.al) };
    camSetCal(c.calRec.pts, c.calRec.k1, c.vw, c.vh); ok++;
    msgs.push(`Kamera ${i + 1}: ±${Math.max(.1, res.mm).toFixed(1).replace('.', ',')} mm`);
    await new Promise(r => setTimeout(r, 20));
  }
  CAM.busy = false;
  if (!keep) for (const c of MC.cams) if (c.calRec) c.calRec.al = false;
  MC.aligned = MC.cams.filter(c => c.H).length > 0 && MC.cams.filter(c => c.H).every(mcAl);
  mcSave(); mcDraw(); if (ok) camPackLater('leer', 200);
  const head = ok ? `<b>Kalibriert</b> (${msgs.join(' · ')}). ` : msgs.join(' · ') + '. Ist das Board leer und gut beleuchtet? ';
  camPageInfo(head + (!ok ? '' : ok < 2 ? 'Mit nur einer Kamera wird es ungenau.' : MC.aligned ? 'Steht die grüne „20“ an der echten 20? Dann wirf einen Dart.'
    : 'Jetzt einen Dart <b>außerhalb vom Bull</b> werfen – daran richten sich die Kameras aufeinander aus.'));
}
function mcRotateAll() {
  if (!MC.cams.some(c => c.calRec)) return camPageInfo('Erst kalibrieren.');
  for (const c of MC.cams) mcRotCam(c, 36);
  mcSave(); mcDraw();
  camPageInfo('Netz gedreht. Steht die grüne „20“ jetzt an der echten 20?');
}
function mcClear() {
  for (const c of MC.cams) { camUse(c); CAM.ref = CAM.clean = CAM.prev = CAM.hiRef = null; CAM.onBoard = []; CAM.dbg = null; }
  CAM.visit = []; MC.pend = []; camPageSlots(); mcDraw(); camPageInfo('Bereit – wirf einen Dart'); camPackLater('leer', 400);
}

/* ---------- Seite: Ring-Kameras einrichten ---------- */
async function mcPage() {
  camLinkClose(); if (CAM.on) camStop();
  CAM.page = true; MC.page = true; CAM.visit = []; CAM.calibrating = false;
  show(`<div class="page cam-page mc-page">
    <div class="pagehead"><button class="iconbtn" onclick="mcLeave()">${ic('back')}</button><div class="t"><span class="kicker">Beta</span><h1>Ring-Kameras</h1></div></div>
    <div id="mc-wiz"></div>
    <div class="mc-grid" id="mc-grid"></div>
    <div class="cam-info" id="cam-info">Kameras werden gestartet …</div>
    <div class="cam-darts" id="cam-darts"></div>
    <div class="cam-act">
      <button class="btn" onclick="camAutoCal()">${ic('target', 16)} Automatisch kalibrieren</button>
      <button class="btn ghost" onclick="camClear()">Board ist leer</button>
    </div>
    <div class="cam-act">
      <button class="btn ghost" onclick="camRotate()">Netz drehen</button>
      <button class="btn ghost" onclick="mcChoose()">Kameras wählen</button>
    </div>
    <div class="cam-act cam-pack"><button class="btn ghost" onclick="mcWizStart()">${ic('list', 16)} Einrichtungs-Assistent</button></div>
    <div class="cam-act cam-pack"><button class="btn ghost" onclick="camPackSave()">${ic('dl', 16)} Testpaket speichern</button></div>
    <p class="small mut cam-help">Für Kamera-Ringe mit drei USB-Kameras (z. B. selbst gedruckt oder fertig gekauft), angesteckt an diesen PC. Gleichmäßiges Licht (LED-Ring) hilft sehr. Board leer machen und „Automatisch kalibrieren“ – jede Kamera findet das Board selbst, auch die Weitwinkel-Verzerrung wird herausgerechnet. Danach einen Dart außerhalb vom Bull werfen: daran richten sich die Kameras aufeinander aus. Im Match startest du die Ring-Kameras mit dem Kamera-Knopf oben. Die Bilder bleiben auf diesem PC. Wird ein Dart falsch erkannt: „Testpaket speichern“ – die Datei enthält die letzten Kamerabilder und hilft beim Nachbessern.</p>
  </div>`);
  camPageSlots();
  if (!camSupported()) return camPageInfo('Dieser Browser erlaubt hier keine Kamera.');
  const first = !mcHas();
  if (!(await mcStart())) return;
  mcTiles();
  if (first || MC.wiz) return mcWizStart();   // beim ersten Mal führt der Assistent durch alles
  if (MC.fail.length) camPageInfo(mcFailText());
  else if (MC.cams.every(c => c.calRec)) camPageInfo(MC.aligned ? 'Bereit – wirf einen Dart' : 'Bereit. Wirf einen Dart <b>außerhalb vom Bull</b> – daran richten sich die Kameras aufeinander aus.');
  else { camPageInfo(`${MC.cams.length} Kamera${MC.cams.length > 1 ? 's' : ''} gefunden – kalibriere …`); setTimeout(() => { if (MC.on && MC.page) mcCalAuto(); }, 1500); }
}
function mcLeave() { mcStop(); MC.page = false; MC.wiz = null; CAM.page = false; camPage(true); }
function mcTiles() {
  const grid = document.getElementById('mc-grid'); if (!grid) return;
  grid.innerHTML = MC.cams.map((c, i) => `<div class="mc-tile" data-i="${i}" onclick="mcTap20(event, ${i})" style="aspect-ratio:${c.vw}/${c.vh}"><canvas class="mc-ov"></canvas><span class="mc-lab">Kamera ${i + 1}</span></div>`).join('');
  MC.cams.forEach((c, i) => { const t = grid.querySelector(`.mc-tile[data-i="${i}"]`); if (t && c.video) { t.prepend(c.video); c.video.play().catch(() => { }); } });
  setTimeout(mcDraw, 50);
}
function mcChoose() {
  const devs = MC.devs || [], on = new Set(MC.cams.map(c => c.id));
  if (!devs.length) return camPageInfo('Keine Kameras zur Auswahl.');
  camPageInfo(`<div class="mc-pick">${devs.map((d, i) => `<label><input type="checkbox" value="${esc(d.deviceId)}" ${on.has(d.deviceId) ? 'checked' : ''}> ${esc(d.label || 'Kamera ' + (i + 1))}</label>`).join('')}
    <button class="btn" onclick="mcChosen()">Übernehmen</button></div>`);
}
async function mcChosen() {
  const ids = [...document.querySelectorAll('.mc-pick input:checked')].map(x => x.value).slice(0, 3);
  if (!ids.length) return camPageInfo('Mindestens eine Kamera wählen.');
  const old = (APP.settings.camMulti && APP.settings.camMulti.cams) || [];
  APP.settings.camMulti = { aligned: false, picked: true, cams: ids.map(id => ({ id, label: '', cal: (old.find(c => c.id === id) || {}).cal || null })) };
  saveApp(); mcPage();
}
// Netz und Treffer über jedes Kamerabild legen
function mcDraw() {
  if (!MC.on || !MC.page) return;
  mcWizUpdate();
  MC.cams.forEach((c, i) => {
    const tile = document.querySelector(`.mc-tile[data-i="${i}"]`); if (!tile) return;
    const cv = tile.querySelector('canvas'), W = cv.width = Math.round(tile.clientWidth * 2), H = cv.height = Math.round(tile.clientHeight * 2), g = cv.getContext('2d');
    g.clearRect(0, 0, W, H);
    camUse(c);
    if (!CAM.Hi) return;
    camNet(g, W, H);
    const D = CAM.dbg;
    if (D && D.axis) { g.strokeStyle = 'rgba(40,220,255,.9)'; g.lineWidth = 3; g.beginPath(); g.moveTo(D.axis[0][0] * W, D.axis[0][1] * H); g.lineTo(D.axis[1][0] * W, D.axis[1][1] * H); g.stroke(); }
    for (const d of CAM.visit) {
      if (!d.board) continue;
      const [u, v] = camB2I(d.board[0], d.board[1]), x = u * W, y = v * H;
      g.fillStyle = d.unsure ? '#ffb020' : '#ff3d2e'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 26px system-ui'; g.textAlign = 'center'; g.fillText(d.m ? segLabel(d) : '0', x, y - 14);
    }
  });
}
if (typeof addEventListener === 'function') addEventListener('resize', () => { if (MC.on && MC.page) mcDraw(); });

/* =========================================================
   Testpaket: die letzten Kamerabilder (leeres Board und nach jedem Dart, in voller Auflösung), die Kalibrierung
   und was die Erkennung gesehen hat – als eine Datei. Damit lässt sich ein falsch erkannter Dart genau nachstellen.
   Die Bilder bleiben auf dem Gerät, bis du die Datei selbst weitergibst.
   ========================================================= */
const CAMPACK = { shots: [], ev: [], timer: 0 };
function camPackVideos() {
  if (MC.on) return MC.cams.map((c, i) => ({ label: c.label || 'Kamera ' + (i + 1), v: c.video, cal: c.calRec || null }));
  if (CAM.on && CAM.video) return [{ label: CAMLINK.role === 'view' ? 'Handy (Bild am PC)' : 'Handy', v: CAM.video, cal: APP.settings.camCal ? { pts: APP.settings.camCal } : null }];
  return [];
}
function camPackShot(kind, info) {
  const vids = camPackVideos(); if (!vids.length) return null;
  const last = CAMPACK.shots[CAMPACK.shots.length - 1];
  if (last && last.kind === kind && kind === 'dart' && Date.now() - last.t < 400) { (last.darts = last.darts || []).push(info); return last; }   // zwei Darts im selben Bild
  const set = { t: Date.now(), kind, darts: info ? [info] : [], img: vids.map(x => {
    const v = x.v; if (!v || !v.videoWidth) return Promise.resolve(null);
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    return new Promise(r => c.toBlob(r, 'image/jpeg', .86));
  }) };
  CAMPACK.shots.push(set);
  // höchstens 9 Bildsätze; das letzte Bild vom leeren Board bleibt immer drin
  while (CAMPACK.shots.length > 9) {
    const keep = [...CAMPACK.shots].reverse().find(x => x.kind === 'leer');
    const k = CAMPACK.shots.findIndex(x => x !== keep); CAMPACK.shots.splice(k, 1);
  }
  return set;
}
function camPackLater(kind, ms) { clearTimeout(CAMPACK.timer); CAMPACK.timer = setTimeout(() => camPackShot(kind), ms); }
function camPackEv(ev) {
  if (typeof trail === 'function') trail('kamera', ev.dart ? segLabel(ev.dart) + (ev.unsure ? ' (unsicher)' : '') : ev.reset ? 'Board leer' : 'Dart gezogen');
  const e = { t: Date.now() };
  if (ev.dart) Object.assign(e, { dart: segLabel(ev.dart), board: camRound(ev.board), unsure: !!ev.unsure, cams: ev.cams || 1 });
  else e.ev = ev.reset ? 'leer' : 'gezogen';
  CAMPACK.ev.push(e); if (CAMPACK.ev.length > 80) CAMPACK.ev.shift();
}
// Mehrkamera: was jede Kamera einzeln gemeldet hat (aus mcFuse)
function camPackObs(P) {
  CAMPACK.ev.push({ t: Date.now(), obs: P.map(o => ({ cam: MC.cams.indexOf(o.c) + 1, ev: o.ev.dart ? segLabel(o.ev.dart) : o.ev.reset ? 'leer' : 'gezogen', p: camRound(o.p), unsure: !!o.ev.unsure, axisOnly: !!o.pBad, at: camRound(o.ev.at), line: o.ev.line ? o.ev.line.map(camRound) : null })) });
  if (CAMPACK.ev.length > 80) CAMPACK.ev.shift();
}
const camBlobURL = b => b ? new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(null); f.readAsDataURL(b); }) : Promise.resolve(null);
async function camPackSave() {
  const vids = camPackVideos();
  if (!vids.length) return toast('Erst die Kamera starten – dann sind Bilder für das Testpaket da');
  toast('Testpaket wird erstellt …');
  camPackShot('jetzt');
  const shots = [];
  for (const x of CAMPACK.shots) shots.push({ t: x.t, kind: x.kind, darts: x.darts, img: await Promise.all((await Promise.all(x.img)).map(camBlobURL)) });
  const now = new Date(), hm = String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
  const pkg = { app: 'darts-kamera-test', v: 1, build: typeof APP_BUILD !== 'undefined' ? APP_BUILD : null, at: now.toISOString(),
    mode: MC.on ? 'ring' : CAMLINK.role === 'view' ? 'handy-am-pc' : 'handy',
    cams: vids.map(x => ({ label: x.label, w: x.v && x.v.videoWidth, h: x.v && x.v.videoHeight, cal: x.cal })), aligned: MC.on ? !!MC.aligned : null,
    events: CAMPACK.ev, shots };
  const r = await shareFile(`darts-kamera-test-${ymd()}-${hm}.json`, JSON.stringify(pkg), 'Kamera-Testpaket');
  if (r === 'download') toast('Testpaket gespeichert<small>Die Datei bleibt bei dir, bis du sie weitergibst</small>');
  else if (r === 'shared') toast('Testpaket übergeben');
}

/* =========================================================
   Einrichtungs-Assistent für den Kamera-Ring: Kameras prüfen (Licht, Schärfe, Auflösung) → kalibrieren →
   aufeinander ausrichten → 20 prüfen → Testwurf. Jeder Schritt sagt, was zu tun ist und was bei Problemen hilft.
   ========================================================= */
const MC_WIZ = ['Kameras', 'Kalibrieren', 'Ausrichten', 'Die 20', 'Testwurf'];
// Bildqualität einer Kamera: Helligkeit, Kontrast, Schärfe (mittlere Kantenstärke), Auflösung
function mcQuality(c) {
  camUse(c);
  const G = camGrab(480); if (!G) return null;
  const { d, w, h } = G, Y = new Float32Array(w * h);
  let sum = 0, sq = 0;
  for (let i = 0; i < w * h; i++) { const y = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]; Y[i] = y; sum += y; sq += y * y; }
  const n = w * h, mean = sum / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
  let lap = 0, m = 0;
  for (let y = 2; y < h - 2; y += 2) for (let x = 2; x < w - 2; x += 2) { const i = y * w + x; lap += Math.abs(4 * Y[i] - Y[i - 1] - Y[i + 1] - Y[i - w] - Y[i + w]); m++; }
  lap /= Math.max(1, m);
  const tips = [];
  if (mean < 55) tips.push('zu dunkel – LED-Ring einschalten oder heller stellen');
  else if (mean > 205) tips.push('zu hell – Licht etwas dunkler oder nicht direkt in die Kamera');
  if (sd < 26) tips.push('wenig Kontrast – Licht gleichmäßiger, Linse sauber?');
  if (lap < 2.2) tips.push('unscharf – Linse reinigen, Schutzfolie ab, Fokus prüfen');
  if ((c.vw || 0) < 1280) tips.push(`nur ${c.vw}×${c.vh} – andere USB-Buchse (direkt am PC, USB 3) versuchen`);
  return { mean: Math.round(mean), sd: Math.round(sd), sharp: +lap.toFixed(1), res: `${c.vw}×${c.vh}`, tips };
}
function mcWizStart() {
  MC.wiz = { step: 0, q: MC.cams.map(mcQuality), t: Date.now() }; camPageInfo('');
  if (MC.cur) camUse(MC.cur);
  mcWizRender();
}
function mcWizGo(step) { if (!MC.wiz) return; MC.wiz.step = step; MC.wiz.t = Date.now(); if (step === 4) { CAM.visit = []; camPageSlots(); } mcWizRender(); }
function mcWizClose() { MC.wiz = null; const e = document.getElementById('mc-wiz'); if (e) e.innerHTML = ''; camPageInfo(MC.aligned ? 'Bereit – wirf einen Dart' : 'Bereit'); }
// nach jeder Erkennung/Kalibrierung: ist der aktuelle Schritt geschafft?
function mcWizUpdate() {
  const W = MC.wiz; if (!W) return;
  const cal = MC.cams.length && MC.cams.every(c => c.calRec);
  if (W.step === 1 && cal && !CAM.busy) return mcWizGo(MC.aligned ? 3 : 2);
  if (W.step === 2 && MC.aligned) return mcWizGo(3);
  if (W.step === 4 && CAM.visit.length >= 3 && !W.asked) { W.asked = true; return mcWizRender(); }
}
async function mcWizCal() {
  if (!MC.wiz) return;
  MC.wiz.calTried = true; mcWizRender();
  await mcCalAuto();
  if (!MC.wiz) return;
  if (MC.cams.every(c => c.calRec)) mcWizUpdate(); else mcWizRender();
}
function mcWizRender() {
  const el = document.getElementById('mc-wiz'), W = MC.wiz; if (!el || !W) return;
  const steps = `<div class="wiz-steps">${MC_WIZ.map((t, k) => `<span class="${k < W.step ? 'done' : k === W.step ? 'on' : ''}"><i>${k < W.step ? ic('check', 12) : k + 1}</i>${t}</span>`).join('')}</div>`;
  let body = '', acts = '';
  if (W.step === 0) {
    const q = W.q || [];
    body = `<b>${MC.cams.length} Kamera${MC.cams.length === 1 ? '' : 's'} gefunden</b>${(MC.fail || []).length ? `<p class="wiz-warn">${mcFailText()}</p>` : MC.cams.length < 3 ? '<p class="wiz-warn">Ein Ring hat meist drei Kameras – sind alle eingesteckt? Mit zwei geht es auch, aber verdeckte Spitzen werden seltener erkannt.</p>' : ''}
      <div class="wiz-q">${MC.cams.map((c, i) => { const x = q[i]; return `<div><b>Kamera ${i + 1}</b><small>${esc(c.label || '')}${x ? ` · ${x.res}` : ''}</small>${!x ? '<em class="warn">kein Bild</em>' : x.tips.length ? x.tips.map(t => `<em class="warn">${esc(t)}</em>`).join('') : '<em class="ok">Bild gut</em>'}</div>`; }).join('')}</div>
      <p class="small mut">Siehst du in jedem Bild unten das ganze Board? Die Kameras sollen flach übers Board schauen, rundherum verteilt.</p>`;
    acts = `<button class="btn ghost" onclick="mcPage()">Kameras neu starten</button><button class="btn" onclick="mcWizGo(1)">Weiter</button>`;
  } else if (W.step === 1) {
    const bad = MC.cams.map((c, i) => c.calRec ? null : i + 1).filter(Boolean);
    body = `<b>Board leer machen und kalibrieren</b><p class="small">Alle Darts raus, Licht an. Jede Kamera sucht das Board selbst und rechnet die Linsen-Verzerrung heraus.</p>
      ${W.calTried && bad.length && !CAM.busy ? `<p class="wiz-warn">Nicht gefunden: Kamera ${bad.join(', ')}. Sieht sie das ganze Board (auch die Doppel-Ringe hinten)? Ist das Bild hell genug? Kein Dart, keine Hand im Bild?</p>` : ''}`;
    acts = `<button class="btn" onclick="mcWizCal()" ${CAM.busy ? 'disabled' : ''}>${ic('target', 16)} ${W.calTried ? 'Nochmal kalibrieren' : 'Kalibrieren'}</button>${W.calTried && !CAM.busy && bad.length && MC.cams.length - bad.length >= 2 ? `<button class="btn ghost" onclick="mcWizGo(MC.aligned ? 3 : 2)">Mit ${MC.cams.length - bad.length} Kameras weiter</button>` : ''}`;
  } else if (W.step === 2) {
    body = `<b>Einen Dart werfen – außerhalb vom Bull</b><p class="small">Am ersten Dart, den alle Kameras sehen, richten sie sich aufeinander aus. Im Bull geht das nicht (dort ist jede Drehung gleich).</p>
      ${Date.now() - W.t > 25000 ? '<p class="wiz-warn">Noch nichts? Den Dart ins Board stecken und kurz warten – oder einen zweiten Dart werfen.</p>' : ''}`;
    acts = `<button class="btn ghost" onclick="camClear()">Board ist leer</button>`;
  } else if (W.step === 3) {
    body = `<b>Steht die grüne „20“ an der echten 20?</b><p class="small">Schau in ein Kamerabild: Die grüne Zahl muss über der 20 deines Boards stehen. Wenn nicht: <b>tippe im Kamerabild auf die echte 20</b> – die App dreht das Netz passend (oder „Netz drehen“, bis es stimmt).</p>`;
    acts = `<button class="btn ghost" onclick="camRotate()">Netz drehen</button><button class="btn" onclick="camClear();mcWizGo(4)">Ja, passt</button>`;
  } else if (W.step === 4) {
    const v = CAM.visit;
    body = `<b>Testwurf: drei Darts</b><p class="small">Wirf drei Darts und vergleiche die erkannten Felder mit deinem Board. Danach Darts ziehen.</p>
      ${v.length >= 3 ? `<p class="wiz-q1">Erkannt: <b>${v.map(d => d.m ? segLabel(d) : '0').join(' · ')}</b> – stimmt das?</p>` : `<p class="small mut">Erkannt: ${v.length} von 3</p>`}`;
    acts = v.length >= 3 ? `<button class="btn ghost" onclick="camPackSave()">${ic('dl', 16)} Nein – Testpaket speichern</button><button class="btn" onclick="mcWizDone()">Ja – fertig</button>` : `<button class="btn ghost" onclick="mcWizDone()">Überspringen</button>`;
  }
  el.innerHTML = `<div class="wiz">${steps}<div class="wiz-body">${body}</div><div class="cam-act">${acts}</div><button class="wiz-x" onclick="mcWizClose()" title="Assistent schließen">${ic('close', 16)}</button></div>`;
}
function mcWizDone() {
  mcWizClose();
  camPageInfo('<b>Fertig eingerichtet.</b> Im Match, in Cricket, den Partyspielen und im Training startest du die Ring-Kameras mit dem Kamera-Knopf oben. Die Aufnahme zählt, sobald du die Darts ziehst.');
}
// Schritt „Die 20“: Tipp ins Kamerabild auf die echte 20 → Netz aller Kameras in 36°-Schritten so drehen, dass die Stelle zur 20 wird
function mcTap20(e, i) {
  if (!MC.wiz || MC.wiz.step !== 3 || CAM.busy) return;
  const c = MC.cams[i], r = e.currentTarget.getBoundingClientRect();
  const u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
  camUse(c); if (!CAM.H) return;
  const at = () => { camUse(c); const b = camI2B(u, v); return { b, s: camSeg(b[0], b[1]) }; };
  const p0 = at();
  if (!p0.s.n || p0.s.n === 25) return camPageInfo('Tippe auf ein Feld der 20 (nicht aufs Bull und nicht neben das Board).');
  if (p0.s.n === 20) return camPageInfo('Die 20 sitzt schon richtig.');
  // alle 10 Stellungen durchprobieren: wo liegt der Tipp am nächsten an der Mitte der 20?
  let best = 0, bd = Infinity;
  for (let k = 0; k < 10; k++) {
    const { b } = at(), ang = Math.abs(((Math.atan2(b[0], -b[1]) * 180 / Math.PI) + 540) % 360 - 180);   // Winkel zur 20 (oben)
    if (ang < bd) { bd = ang; best = k; }
    for (const cc of MC.cams) mcRotCam(cc, 36);
  }
  for (let k = 0; k < best; k++) for (const cc of MC.cams) mcRotCam(cc, 36);
  mcSave(); mcDraw();
  camPageInfo(at().s.n === 20 ? 'Gedreht – die grüne „20“ sitzt jetzt an der echten 20.' : 'Gedreht. Passt es noch nicht, nochmal genau auf die 20 tippen oder „Netz drehen“.');
}

// Kamera-Zustand für den Fehlerbericht (ohne Bilder)
function camDiag() {
  const st = APP.settings || {};
  return {
    an: !!(CAM.on || MC.on), modus: MC.on ? 'Ring' : CAMLINK.role ? 'Handy→PC (' + CAMLINK.role + ')' : CAM.on ? 'Handy' : 'aus',
    handyKalibriert: !!st.camCal, ring: (st.camMulti && st.camMulti.cams || []).map((c, i) => ({ cam: i + 1, name: c.label || '', kalibriert: !!c.cal, ausgerichtet: !!(c.cal && c.cal.al) })), fehler: (MC.fail || []).map(f => f.label + ': ' + f.err),
    laufend: MC.on ? MC.cams.map((c, i) => ({ cam: i + 1, aufloesung: `${c.vw}×${c.vh}`, kalibriert: !!c.calRec })) : CAM.on ? [{ aufloesung: `${CAM.vw || 0}×${CAM.vh || 0}` }] : [],
    ausgerichtet: !!MC.aligned, letzte: (CAMPACK.ev || []).slice(-40)
  };
}

