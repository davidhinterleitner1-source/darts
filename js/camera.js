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
// Bild (0…1, wie die Kamera es liefert) ↔ Board (Radius 1 = Außenkante Doppel)
const camI2B = (x, y) => camMap(CAM.H, x, y), camB2I = (u, v) => camMap(CAM.Hi, u, v);
function camSetCal(pts) {
  CAM.cal = pts && pts.length === 4 ? pts : null;
  CAM.H = CAM.cal ? camHomog(CAM.cal, CAM_CAL.map(c => c[2])) : null;
  CAM.Hi = CAM.cal ? camHomog(CAM_CAL.map(c => c[2]), CAM.cal) : null;
  CAM.mask = null; CAM.ref = null; CAM.hiRef = null; CAM.onBoard = []; CAM.pose = undefined;
  // nur den Bereich ums Board auswerten – mehr Pixel pro Segment
  CAM.crop = null;
  if (CAM.Hi) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (let a = 0; a < 48; a++) { const t = a / 48 * Math.PI * 2, [x, y] = camB2I(1.22 * Math.cos(t), 1.22 * Math.sin(t)); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1);
    if (x1 - x0 > .05 && y1 - y0 > .05) CAM.crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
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
  camLayout(); camRun();
  return true;
}
function camStop() {
  clearInterval(CAM.timer); CAM.timer = 0; CAM.on = false;
  if (CAM.stream) CAM.stream.getTracks().forEach(t => t.stop());
  CAM.stream = null; CAM.hi = []; CAM.hiRef = null; CAM.gcv = null;
  const dock = document.getElementById('cam-dock'); if (dock) dock.remove();
  document.querySelectorAll('.cambtn').forEach(b => b.classList.remove('on')); camRun();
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
  let W = 480, H = Math.round(W * sh / sw);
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
// Board-Ausschnitt in voller Auflösung – zwei Puffer im Wechsel (Referenz und aktuelles Bild)
function camHiGrab() {
  const v = CAM.video; if (!v || !v.videoWidth) return null;
  const c = CAM.crop || { x: 0, y: 0, w: 1, h: 1 }, sw = c.w * v.videoWidth, sh = c.h * v.videoHeight;
  const k = Math.min(1, 1600 / Math.max(sw, sh)), w = Math.round(sw * k), h = Math.round(sh * k);
  CAM.hiK ^= 1;
  let cv = CAM.hi[CAM.hiK];
  if (!cv || cv.width !== w || cv.height !== h) { cv = CAM.hi[CAM.hiK] = document.createElement('canvas'); cv.width = w; cv.height = h; }
  cv.getContext('2d', { willReadFrequently: true }).drawImage(v, c.x * v.videoWidth, c.y * v.videoHeight, sw, sh, 0, 0, w, h);
  CAM.hiAt = Date.now();
  return cv;
}

/* ---------- Bildvergleich ---------- */
// nur das Board (etwas Rand) auswerten
function camMask() {
  const W = CAM.w, H = CAM.h, m = new Uint8Array(W * H);
  let n = 0;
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
function camChange(g) {
  const W = CAM.w, d = camDiff(g, CAM.ref, 26, true), hiOld = CAM.hiRef;
  CAM.ref = g;
  const minPx = Math.max(12, CAM.maskN * .0004), maxPx = CAM.maskN * .09;
  if (d.n < minPx) { if (Date.now() - CAM.hiAt > 8000) CAM.hiRef = camHiGrab(); return; }
  CAM.hiRef = camHiGrab();
  if (d.n > maxPx) { CAM.clean = g; return camEvent({ reset: true }); }   // Hand, Person oder Licht – neu anfangen
  const raw = camBlobs(d.m, W, CAM.h).filter(b => b.length >= minPx * .3);
  // ein Dart hat immer einen länglichen Teil (Barrel/Spitze) – außer der Flight steht breit im Bild, dann ist die Fläche aber groß
  const blobs = camMerge(raw, W).filter(g => g.b.length >= minPx * .6 && (g.el >= 1.5 || g.b.length > 10 * minPx)).map(g => g.b);
  if (CAM.debug) CAM.debug.push({ n: d.n, raw: raw.map(b => b.length + '/' + camElong(b, W).toFixed(1)), blobs: blobs.map(b => b.length) });
  if (!blobs.length) return;
  // sieht die Stelle wieder aus wie das leere Board? Dann wurde gezogen, nicht geworfen
  const back = camLikeClean(blobs[0], g);
  if (blobs.length > 1 && blobs[1].length > blobs[0].length * .45) {
    if (back) { CAM.clean = g; return camEvent({ reset: true }); }   // mehrere Darts gezogen
  }
  if (back) {
    const [nx, ny] = camN(...camTip(blobs[0], W));
    let k = -1, best = Infinity;
    CAM.onBoard.forEach((p, i) => { const e = Math.hypot(p[0] - nx, p[1] - ny); if (e < best) { best = e; k = i; } });
    if (k >= 0) CAM.onBoard.splice(k, 1);
    if (!CAM.onBoard.length) CAM.clean = g;
    return camEvent({ pulled: true });
  }
  // mehrere neue Darts in einem Bild (schnell hintereinander geworfen): jeden einzeln melden
  const news = blobs.filter((b, i) => i === 0 || (i < 3 && b.length > blobs[0].length * .45 && !camLikeClean(b, g)));
  for (const b of news) {
    let r = null;
    try { r = hiOld && CAM.hiRef ? camTipHi(b, CAM.hiRef, hiOld) : null; } catch (e) { console.warn('Kamera', e); }
    const t = r ? r.tip : camN(...camTip(b, W));
    const [bx, by] = camI2B(t[0], t[1]);
    CAM.onBoard.push(t);
    CAM.dbg = { tip: t, axis: r ? r.axis : null };
    camEvent({ dart: camSeg(bx, by), at: t, board: [bx, by], unsure: !!(r && r.unsure) });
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
    const sh = camShape(b, W), c = sh.c, [bx, by] = camI2B(...camN(c[0], c[1])), o = Math.hypot(bx, by) < 1.4 ? camOut(bx, by) : null;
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
  const out = Math.hypot(bx, by) < 1.4 ? camOut(bx, by) : null;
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
function camTipHi(px, A, B) {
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
  const nc = [c.x + (rx + mx + .5) / A.width * c.w, c.y + (ry + my + .5) / A.height * c.h], bc = camI2B(nc[0], nc[1]);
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
  const scl = Math.max(50, (Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) + Math.hypot(q2[0] - q0[0], q2[1] - q0[1])) / .04);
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
  let off = 0, gap = 0;
  for (let L = 0; L > -600; L -= .5) {
    const px_ = mx + L * ax + off * nx, py_ = my + L * ay + off * ny;
    if (px_ < 1 || py_ < 1 || px_ > rw - 2 || py_ > rh - 2) break;
    let best = 0, sw = 0, st2 = 0;
    for (let t = -2.5; t <= 2.5; t += .5) { const v = smp(px_ + t * nx, py_ + t * ny); if (v > best) best = v; if (v > lo) { sw += v - lo; st2 += (v - lo) * t; } }
    if (best >= lo) { gap = 0; if (sw) off += Math.max(-.2, Math.min(.2, st2 / sw * .5)); tr.push([L, best, off]); }
    else if ((gap += .5) > gapMax) break;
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
    axis: [toN(mx + Le * ax + oe * nx, my + Le * ay + oe * ny), toN(mx + sMax * ax, my + sMax * ay)], unsure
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
function camRefine(F, H0, ranges) {
  let h = H0.map(v => v / H0[8]);
  const feats = camFeatures();
  const measure = S => {
    const obs = [];
    for (const f of feats) {
      const [qx, qy] = camMap(h, f.x, f.y), [px, py] = camMap(h, f.x + f.nx * .01, f.y + f.ny * .01);
      let dx = px - qx, dy = py - qy; const dl = Math.hypot(dx, dy); if (!(dl > 0)) continue; dx /= dl; dy /= dl;
      const e = camEdge(F, qx, qy, dx, dy, S, f.ch, f.sg);
      if (e != null && Math.abs(e) < S - .25) obs.push([f.x, f.y, dx, dy, e]);
    }
    return obs;
  };
  for (const S of ranges) for (let it = 0; it < 2; it++) {
    const obs = measure(S); if (obs.length < 40) return null;
    const ae = obs.map(o => Math.abs(o[4])).sort((a, b) => a - b), sc = Math.max(.5, 1.5 * ae[ae.length >> 1]);
    const A = Array.from({ length: 8 }, () => new Array(9).fill(0));
    for (const [x, y, nx, ny, e] of obs) {
      const u = h[0] * x + h[1] * y + h[2], v = h[3] * x + h[4] * y + h[5], w = h[6] * x + h[7] * y + 1, X = u / w, Y = v / w, q = nx * X + ny * Y;
      const J = [nx * x / w, nx * y / w, nx / w, ny * x / w, ny * y / w, ny / w, -q * x / w, -q * y / w];
      const r = -e, wt = Math.abs(r) <= sc ? 1 : sc / Math.abs(r);
      for (let i = 0; i < 8; i++) { for (let j = 0; j < 8; j++) A[i][j] += wt * J[i] * J[j]; A[i][8] -= wt * J[i] * r; }
    }
    for (let i = 0; i < 8; i++) A[i][i] *= 1.001;
    const dl = camSolve(A); if (!dl) return null;
    h = h.map((v, i) => i < 8 ? v + dl[i] : v);
  }
  // Ergebnis prüfen: wie viele Kanten passen, wie genau
  const obs = measure(2.5), ok = obs.filter(o => Math.abs(o[4]) < 1.5);
  const rms = ok.length ? Math.sqrt(ok.reduce((s, o) => s + o[4] * o[4], 0) / ok.length) : 99;
  return { h, rms, fit: ok.length / feats.length };
}
// Board im Bild suchen: Doppelring als größter rot-grüner Ring, Bull als Mitte, dann Feinabgleich
function camFindBoard(I, F) {
  const { d, w, h } = I, N = w * h, cls = new Uint8Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) cls[i] = camHue(d[j], d[j + 1], d[j + 2]);
  const on = i => cls[i] || cls[i - 1] || cls[i + 1] || cls[i - w] || cls[i + w];   // überbrückt die dünnen Drähte
  const lab = new Int32Array(N), comps = [], st = [];
  for (let i0 = w + 1; i0 < N - w - 1; i0++) {
    if (lab[i0] || !on(i0)) continue;
    const id = comps.length + 1; let n = 0, sx = 0, sy = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
    lab[i0] = id; st.push(i0);
    while (st.length) {
      const k = st.pop(), x = k % w, y = (k / w) | 0;
      n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 1 || yy < 1 || xx >= w - 1 || yy >= h - 1) continue;
        const j = yy * w + xx; if (!lab[j] && on(j)) { lab[j] = id; st.push(j); }
      }
    }
    comps.push({ id, n, cx: sx / n, cy: sy / n, x0, y0, x1, y1, bw: x1 - x0 + 1, bh: y1 - y0 + 1 });
  }
  let R = null;
  for (const c of comps) {
    if (c.n < 80 || c.bw < 24 || c.bh < 24 || c.bw > 4 * c.bh || c.bh > 4 * c.bw || c.n > .45 * c.bw * c.bh) continue;
    if (lab[Math.round(c.cy) * w + Math.round(c.cx)] === c.id) continue;   // ein Ring hat in der Mitte ein Loch
    if (!R || c.bw * c.bh > R.bw * R.bh) R = c;
  }
  const fail = { err: 'Board nicht gefunden. Ist das ganze Board im Bild, leer und gut beleuchtet?' };
  if (!R) return fail;
  // Außenkante des Rings entlang von Strahlen aus seiner Mitte
  const P = [], rmax = Math.hypot(R.bw, R.bh);
  for (let k = 0; k < 360; k++) {
    const a = k / 360 * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a);
    let last = -1;
    for (let r = 2; r < rmax; r += .5) {
      const x = Math.round(R.cx + r * ux), y = Math.round(R.cy + r * uy); if (x < 0 || y < 0 || x >= w || y >= h) break;
      const i = y * w + x; if (lab[i] === R.id && cls[i]) last = r;
    }
    if (last > 0) P.push([R.cx + (last + .5) * ux, R.cy + (last + .5) * uy]);
  }
  if (P.length < 120) return fail;
  let C = camConic(P);
  for (let it = 0; it < 3 && C; it++) {
    const ds = P.map(p => camConicDist(C, p[0], p[1])), md = [...ds].sort((a, b) => a - b)[ds.length >> 1];
    const Q = P.filter((p, i) => ds[i] < Math.max(.8, 2.5 * md)); if (Q.length < 80) break;
    C = camConic(Q);
  }
  if (!C) return fail;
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
  const [mx, my] = bn > .004 * Re * Re ? [bx / bn, by / bn] : [ex, ey];
  const H0 = camFromConic(C, mx, my); if (!H0) return fail;
  // Drehung: Farbmuster der Doppel- und Triple-Felder; war der Ring vielleicht das Triple?
  const score = H => {
    let s = 0;
    for (let k = 0; k < 20; k++) {
      const dk = CAM_DARK.includes(CAM_ORDER[k]), a = k * Math.PI / 10;
      for (const r of [(CAM_R.d1 + 1) / 2, (CAM_R.t1 + CAM_R.t2) / 2]) {
        const [x, y] = camMap(H, r * Math.cos(a), -r * Math.sin(a)), xi = Math.round(x), yi = Math.round(y);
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
  if (best.raw < 24) return fail;
  /* von den 10 gleich aussehenden Lagen die mit der 20 oben nehmen. „Oben“ im Raum: senkrecht zur Board-Normalen
     und zur Bild-Waagrechten (das Handy steht aufrecht) – so stört die Perspektive einer schrägen Kamera nicht. */
  const toN = [1 / w, 0, .5 / w, 0, 1 / h, .5 / h, 0, 0, 1];
  let pick = null;
  for (let j = 0; j < 10; j++) {
    const Hr = camMul3(best.Hs, camRot((best.p + 36 * j) * Math.PI / 180)), Q = camPoseFrom(camMul3(toN, Hr), w, h);
    let v;
    if (Q) {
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
  const Rf = Re * kx, ref = camRefine(F, Hf, [Math.max(6, .04 * Rf), Math.max(4, .02 * Rf), 3, 2]);
  if (!ref || ref.fit < .4 || ref.rms > 2.2) return { err: 'Board gefunden, aber das Netz passt nicht genau. Licht verbessern oder „Von Hand“ kalibrieren.' };
  Hf = ref.h;
  const Hn = camMul3([1 / F.w, 0, .5 / F.w, 0, 1 / F.h, .5 / F.h, 0, 0, 1], Hf);
  return { Hn, rms: ref.rms, fit: ref.fit, mm: ref.rms * 170 / Rf, tilt: Math.acos(Math.max(-1, Math.min(1, pick.v))) * 180 / Math.PI };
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
  if (!CAM.on || !CAM.video || !CAM.video.videoWidth) { camSay('Noch kein Kamerabild da.'); return null; }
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
  if (ev.fell) return camFell(ev.ids || []);
  if (ev.reset || ev.pulled) {
    if (ev.reset) { MC.hit = null; CAM.onBoard = []; CAM.visit = []; if (!MC.on) camPackLater('leer', 2500); }
    if (CAM.page) { camPageInfo(ev.reset ? 'Board geleert – bereit' : 'Dart gezogen'); camPageSlots(); camDraw(); }
    else camPulled(ev);
    return;
  }
  CAM.last = segLabel(ev.dart); MC.hit = ev.id ? { ...ev.dart, cam: ev.id } : null;
  camPackShot('dart', { dart: segLabel(ev.dart), board: ev.board, unsure: !!ev.unsure, id: ev.id });
  if (CAM.page) {
    if (CAM.visit.length >= 3) CAM.visit = [];
    CAM.visit.push({ ...ev.dart, at: ev.at, board: ev.board, unsure: ev.unsure, id: ev.id });
    sfx('dart'); camPageInfo(tr(`Erkannt: ${camWord(ev.dart)}`) + (ev.unsure ? (ev.alt ? ` – <b>${tr(`vielleicht auch ${camWord(ev.alt)}, bitte prüfen`)}</b>` : ' – <b>Spitze verdeckt, bitte prüfen</b>') : ''));
    camPageSlots(); camDraw();
    return;
  }
  if (camTrainOn()) return camToTraining(ev);
  if (camCrOn()) return camToCricket(ev);
  if (camPgOn()) return camToParty(ev);
  camToMatch(ev);
}
/* Meldung zu einem erkannten Dart. Mit den Ring-Kameras steht er schon groß in der Statuszeile (mcBar) –
   dort nur melden, was Aufmerksamkeit braucht; sonst verdeckt jede Meldung Namen und Punkte. */
const camWord = d => d.m ? segLabel(d) : tr('daneben');
function camHitToast(ev, tail, big) {
  if (MC.on && !ev.unsure && !big) return;
  const w = camWord(ev.dart); toast(tr(ev.unsure ? `Kamera: ${w} – bitte prüfen` : `Kamera: ${w}`) + (tail ? tr(tail) : ''));
}
// Cricket: Zahlen außerhalb 15–20/Bull zählen nicht, werden aber angezeigt
function camToCricket(ev) {
  const G = CG, cp = G.players[G.turn], d = ev.dart;
  if (G.done || cp.bot || cp.remote || G.cur.length >= 3 || G.legWon || crBusy) return;
  G.camWait = true; G.camAt = Date.now();
  const hit = d.m && CR_NUMS.includes(d.n);
  crMult = hit ? d.m : 1; CAM.tap = true; crTap(hit ? d.n : 0); CAM.tap = false;
  const last = G.cur[G.cur.length - 1];
  if (last) { if (!hit && d.m) last.miss = segLabel(d); if (ev.board) last.b = camRound(ev.board); last.cam = ev.id || 1; }
  renderCricket();
  camHitToast(ev, G.cur.length >= 3 || G.legWon ? ' · Darts ziehen oder OK' : '');
}
function camToParty(ev) {
  const G = PG, d = ev.dart;
  if (G.done || G.players[G.turn].bot || G.cur.length >= 3 || pgBusy) return;
  const pv0 = G.cur.length ? pgPreview() : null;
  if (pv0 && (pv0.G.done || pv0.r.bust)) return;   // Aufnahme ist schon entschieden
  G.camWait = true; G.camAt = Date.now();
  CAM.tap = true; pgTap(d.m ? d.n : 0, d.m || undefined); CAM.tap = false;
  const last = G.cur[G.cur.length - 1];
  if (last) { if (ev.board) last.b = camRound(ev.board); last.cam = ev.id || 1; }
  renderParty();
  const pv = pgPreview();
  camHitToast(ev, G.cur.length >= 3 || (pv && (pv.G.done || pv.r.bust)) ? ' · Darts ziehen oder OK' : '');
}
const camRound = b => b ? [+b[0].toFixed(3), +b[1].toFixed(3)] : null;
/* im Match: als Einzeldart eintragen. Die Aufnahme wird erst übernommen, wenn du die Darts ziehst (oder OK tippst) –
   bis dahin kannst du jeden Dart antippen und auf dem Board korrigieren. */
function camToMatch(ev) {
  const d = ev.dart;
  if (typeof AM === 'undefined' || !AM || !AM.M || AM.M.done || typeof isHumanTurn !== 'function') return;
  if (!isHumanTurn()) { if (MC.on && ev.id) MC.late.push({ t: Date.now(), ev }); return; }   // der Gegner ist noch dran: gleich danach eintragen (mcLate)
  if (!setting('dartInput')) { APP.settings.dartInput = true; AM.dIn = []; inp = ''; }
  const M = AM.M, i = M.turn, din = M.fmt.din && !M.inOk[i];
  if (AM.dIn.length >= 3 || (AM.dIn.length && evalDarts(M.rem[i], AM.dIn, din).done)) return;   // Aufnahme ist schon fertig
  const pre = AM.dIn.length ? evalDarts(M.rem[i], AM.dIn, din) : null, rem = M.rem[i] - (pre ? pre.score : 0);
  AM.camWait = true; AM.camAt = Date.now();
  dMult = d.m || 1; CAM.tap = true; dTap(d.m ? d.n : 0); CAM.tap = false;
  const last = AM.dIn[AM.dIn.length - 1];
  if (last && ev.board) { last.b = camRound(ev.board); last.cam = ev.id || 1; if (ev.alt) last.alt = ev.alt; if (ev.unsure) last.q = 1; }
  // Trefferbild in mm: im Finish ist das Ziel klar (das Doppel, das den Rest auscheckt)
  if (ev.board && !din && !ev.unsure) { const aim = rem === 50 ? 'Bull' : rem >= 2 && rem <= 40 && rem % 2 === 0 ? 'D' + rem / 2 : null; if (aim) camHitLog(aim, ev.board, thrower(M).pid); }
  const e = evalDarts(M.rem[i], AM.dIn, din);
  camHitToast(ev, e.done ? (e.finished ? ' · Check! Darts ziehen oder OK' : e.bust ? ' · Bust – Darts ziehen' : ' · Darts ziehen oder OK') : '', e.finished || e.bust);
  if (AM.dIn.length) renderMatch();
}
// Nummern der Kamera-Darts in der laufenden Aufnahme
const camCur = () => (camTrainOn() ? CAM.tv || [] : camCrOn() ? CG.cur : camPgOn() ? PG.cur : typeof AM !== 'undefined' && AM && AM.dIn || []);
/* Ring-Kameras: ein Dart ist ohne Hand am Board verschwunden, also herausgefallen – er zählt nicht.
   War die Aufnahme schon komplett, bleibt sie, wie sie ist. */
function camFell(ids) {
  if (CAM.page) { CAM.visit.forEach(d => { if (ids.includes(d.id)) Object.assign(d, { m: 0, n: 0, unsure: false }); }); camPageInfo('Dart herausgefallen – zählt als daneben'); return camPageSlots(); }
  MC.late = MC.late.filter(e => !ids.includes(e.ev.id));
  if (mcFull()) return;
  const L = camCur(); let any = false; L.forEach((d, k) => { if (d && ids.includes(d.cam)) { L[k] = { m: 0, n: 0 }; any = true; } }); if (!any) return;
  if (camTrainOn()) renderTraining(); else if (camCrOn()) { crRebuild(); renderCricket(); } else if (camPgOn()) renderParty(); else renderMatch();
  toast('Dart herausgefallen – zählt als daneben');
}
// Darts gezogen (oder Hand am Board): Aufnahme übernehmen – ein einzelner Dart, der kurz nach dem Wurf verschwindet, ist ein Bounce-out
function camPulled(ev) {
  // Ring-Kameras wissen, welche Darts gezogen wurden: war keiner aus dieser Aufnahme dabei, läuft sie weiter
  if (MC.on && ev.ids && camCur().length && !camCur().some(d => d && ev.ids.includes(d.cam))) return;
  if (camTrainOn()) return camTrainPulled();
  if (camCrOn() || camPgOn()) {
    const cr = camCrOn(), G = cr ? CG : PG;
    if (!G.camWait || !G.cur.length || G.done) return;
    const last = G.cur[G.cur.length - 1], pv = cr ? null : pgPreview();
    const full = G.cur.length >= 3 || (cr ? G.legWon : !!(pv && (pv.G.done || pv.r.bust)));
    if (!MC.on && ev.pulled && !full && last.cam && Date.now() - (G.camAt || 0) < 5000) {
      G.cur[G.cur.length - 1] = { n: 0, m: 0 }; G.camAt = 0;
      if (cr) { crRebuild(); renderCricket(); } else renderParty();
      return toast('Bounce-out – der Dart zählt als daneben');
    }
    if (!full && !MC.on && ev.reset) return toast('Darts gezogen? Dann mit OK übernehmen');
    const D = G.cur.slice(); if (cr) crCommit(); else pgCommit();
    return camShort(full ? null : D);
  }
  if (typeof AM === 'undefined' || !AM || !AM.M || AM.M.done || !isHumanTurn() || !AM.camWait || !AM.dIn.length) return;
  const M = AM.M, i = M.turn, last = AM.dIn[AM.dIn.length - 1];
  const done = evalDarts(M.rem[i], AM.dIn, M.fmt.din && !M.inOk[i]).done;
  if (!MC.on && ev.pulled && !done && last && last.cam && Date.now() - (AM.camAt || 0) < 5000) {
    AM.dIn[AM.dIn.length - 1] = { m: 0, n: 0 }; AM.camAt = 0;
    renderMatch(); toast('Bounce-out – der Dart zählt als daneben'); return;
  }
  // Handy-Kamera: eine Person im Bild sieht aus wie eine Hand am Board – unvollständige Aufnahmen dann nicht übernehmen
  if (!done && !MC.on && ev.reset) return toast('Darts gezogen? Dann mit OK übernehmen');
  const D = AM.dIn.slice(); dCommit(); camShort(done ? null : D);
}
/* Ring-Kameras: die Aufnahme wurde mit weniger als drei Darts übernommen. Meist stimmt das (abgeprallt, am Board vorbei).
   Hat die Kamera aber einen Dart übersehen, soll er nicht unbemerkt als „daneben“ zählen: Die Leiste im Spiel sagt es bis zum
   nächsten eigenen Wurf, ein Tipp darauf holt die Aufnahme zurück (camFewFix). darts = null: alle da, nur aufräumen */
const camGame = () => camTrainOn() ? TR : camCrOn() ? CG : camPgOn() ? PG : typeof AM !== 'undefined' && AM ? AM.M : null;
const camUndo = () => camTrainOn() ? TRundo : camCrOn() ? CG.undo : camPgOn() ? PG.undo : typeof AM !== 'undefined' && AM ? AM.undo : [];
function camShort(darts) {
  const G = camGame(), L = camUndo(), P = CAMPACK.still; CAMPACK.still = []; MC.few = MC.miss = null;
  if (!MC.on || !darts || !darts.length || !G || !L.length) return;
  for (const p of P) if (!CAMPACK.shots.includes(p)) camPackAdd(p);
  MC.few = { darts, st: L[L.length - 1], leg: G.legNo || 0, img: P }; if (camTrainOn()) MC.hit = null;
  document.querySelectorAll('.mc-bar').forEach(e => { e.outerHTML = mcBar(); });
}
function camFew() {
  const f = MC.few, G = f && camGame(), L = G ? camUndo() : []; if (!f) return null;
  if (!G || G.done || L[L.length - 1] !== f.st || (G.legNo || 0) !== f.leg) return MC.few = null;   // nächste Aufnahme, zurückgenommen oder neues Leg: erledigt
  const p = G.players && G.players[G.turn];   // in Cricket und Partyspielen stehen dort auch die Darts des Gegners – die zählen nicht als nächster eigener Wurf
  return camCur().length && !(p && (p.bot || p.remote)) ? null : f;
}
const camFewHTML = () => { const f = camFew(); return f ? `<button class="mc-few" onclick="camFewFix()"><b>${f.darts.length === 1 ? 'Nur 1 Dart gesehen' : 'Nur 2 Darts gesehen'}</b><span>Fehlt einer? Antippen</span></button>` : ''; };
// „Fehlt einer?“ – die Aufnahme zurückholen, die erkannten Darts stehen wieder da, der fehlende wird eingetippt
function camFewFix(k = 0) {
  const f = camFew(); if (!f) return;
  if (camTrainOn()) { trUndo(); return toast('Letzte Aufnahme zurückgenommen – bitte richtig eintragen'); }
  const cr = camCrOn(), pg = camPgOn();
  if (cr ? crBusy : pg ? pgBusy : busy) {   // der Gegner wirft gerade: gleich danach
    if (!k) toast('Gleich – dein Gegner wirft noch');
    if (k < 80) setTimeout(camFewFix, 250, k + 1);
    return;
  }
  const back = () => camUndo()[camUndo().length - 1] !== f.st, msg = 'Fehlenden Dart eintippen, dann OK';
  if (cr) { crBack(); if (back() && !CG.cur.length) { CG.cur = f.darts.slice(); crRebuild(); renderCricket(); } }
  else if (pg) { pgBack(); if (back() && !PG.cur.length) { PG.cur = f.darts.slice(); renderParty(); } }
  else if (AM.ctx.remote || AM.M.log.length - 1 === JSON.parse(f.st).log.length) undo(msg);
  else logRewind(AM.undo.length - 1, msg);
  if (back()) { MC.few = null; MC.miss = f.img; }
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
  camHitToast(ev);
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
  CAM.tv.push(ev.id ? { ...d, cam: ev.id } : d);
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
function camTrainPulled() { const D = (CAM.tv || []).slice(); if (!D.length) return; camTrainVisit(); camShort(D); }
function camTrainStrip() {
  if (!(CAM.on || MC.on || CAMLINK.role === 'view')) return mcBar();
  const v = CAM.tv || [];
  return `${mcBar()}<div class="cam-trv">${ic('photo', 14)}<span>Kamera</span>${[0, 1, 2].map(k => `<b class="${v[k] ? 'dfix' : 'e'}" ${v[k] ? `onclick="camTvFix(${k})"` : ''}>${v[k] ? (v[k].m ? segLabel(v[k]) : '0') : '·'}</b>`).join('')}</div>`;
}
// Dart der laufenden Trainings-Aufnahme berichtigen
function camTvFix(k) {
  const L = CAM.tv, d = L && L[k]; if (!d) return;
  boardPick(`Dart ${k + 1} korrigieren`, d, (m, n, b) => { if (CAM.tv !== L || L[k] !== d) return; L[k] = camSwap(d, { m, n, b }); renderTraining(); });
}
/* Kamera-Dart von Hand berichtigt: der neue Eintrag behält die Kamera-Nummer (so zählt das Ziehen weiter),
   und die Bilder dieses Wurfs werden für das Testpaket aufgehoben. */
function camSwap(d, w) {
  const o = { m: w.m, n: w.m ? w.n : 0 }; if (w.b) o.b = w.b; if (d.cam) o.cam = d.cam;
  if (d.cam && (o.m !== d.m || (o.m && o.n !== d.n))) camNoteFix(d, o);
  return o;
}
// unsicherer Dart: die nächstliegende andere Möglichkeit mit einem Tipp übernehmen (Stelle knapp über den Draht schieben)
function camAlt(d) {
  const a = d.alt; let b = null;
  if (d.b && a.m) for (let r = .5; r < 14 && !b; r += .5) for (let k = 0; k < 24 && !b; k++) { const x = d.b[0] * 170 + r * Math.cos(k * Math.PI / 12), y = d.b[1] * 170 + r * Math.sin(k * Math.PI / 12), s = boardSegAt(x, y); if (s.m === a.m && s.n === a.n) b = camRound([x / 170, y / 170]); }
  return { ...camSwap(d, { m: a.m, n: a.n, b: b || d.b }), alt: { m: d.m, n: d.n } };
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
  if (!camSupported() || !(APP.settings.camCal || (camDesk() && (mcHas() || MC.seen)))) return '';
  mcAuto();
  return `<button class="cambtn ${CAM.on || MC.on || MC.up ? 'on' : ''}" data-st="${MC.up ? (MC.up.why ? 'bad' : 'cal') : MC.on ? MC.st : ''}" onclick="camToggle()" title="Kamera-Erkennung">${ic('photo')}</button>`;
}
// Sind die Ring-Kameras eingerichtet und stecken sie am PC, gehen sie in jedem Spiel von selbst an – bis man sie dort ausschaltet
function mcAuto() {
  if (MC.on || MC.up || CAM.on || CAMLINK.role || APP.settings.camAuto === false || !camDesk() || !mcHas() || Date.now() < (MC.autoAt || 0)) return;
  MC.autoAt = Date.now() + 5000;   // nicht bei jedem Neuzeichnen
  setTimeout(async () => { if (await mcSeen() && !MC.on && !MC.up && !CAM.on && !CAMLINK.role && APP.settings.camAuto !== false && camGameOn()) mcMatch(); }, 500);
}
function camOff() {
  if (MC.on || MC.up) { APP.settings.camAuto = false; saveApp(); toast('Kameras aus – sie bleiben aus, bis du sie wieder einschaltest'); } else toast('Kamera aus');
  camLinkClose(); camStop(); mcStop();
  for (const G of [typeof AM !== 'undefined' && AM, typeof CG !== 'undefined' && CG, typeof PG !== 'undefined' && PG]) if (G) G.camWait = false;   // wieder normal per OK/automatisch
}
async function camToggle() {
  if (MC.on || MC.up) return mcMenu();
  if (CAM.on || CAMLINK.role === 'view') return camOff();
  CAM.page = false;
  if (camDesk() && mcHas()) { APP.settings.camAuto = true; saveApp(); return mcMatch(); }   // am PC mit eingerichteten Ring-Kameras (USB): die übernehmen
  if (await mcSeen()) return mcNew();
  // am PC: das Bild und die Treffer kommen vom Handy am Board
  if (camDesk()) { toast('Verbinde mit dem Handy …'); return camLinkView(true); }
  if (await camStart()) {
    toast('Kamera an – Darts werden eingetragen, die Aufnahme zählt beim Ziehen');
    document.querySelectorAll('.cambtn').forEach(b => b.classList.add('on'));
    camRerender();
  }
}
// USB-Kameras hängen am PC, sind aber noch nicht eingerichtet: Der Kamera-Knopf im Spiel führt hin, das Spiel wird dafür pausiert
function mcNew() {
  modal(`<span class="kicker">Ring-Kameras</span><h2>Kameras gefunden, aber noch nicht eingerichtet</h2>
    <p class="mut">Das machst du einmal, es dauert etwa eine Minute: Board leer machen, die App führt dich durch. Danach gehen die Kameras in jedem Spiel von selbst an.</p>
    <div class="cam-act"><button class="btn" onclick="mcGoNew()">Jetzt einrichten</button><button class="btn ghost" onclick="closeModal()">Später</button></div>`);
}
function mcGoNew() {
  closeModal();
  if (camCrOn()) crPause(); else if (camPgOn()) pgPause(); else if (camTrainOn()) { quitTraining(); if (TR) return; } else if (AM) pauseMatch();
  mcPage();
}
// Ring-Kameras im Spiel einschalten und einstellen. Was gerade los ist, steht die ganze Zeit in der Leiste (mcBar)
async function mcMatch(msg) {
  MC.page = false; toast(msg || 'Kameras gehen an – bitte alle Darts aus dem Board nehmen');
  if (!(await mcUp())) return;
  camRerender(); mcShow();
  const R = await mcSetup(); if (!R) return;
  if (R.ask) return toast('Die App weiß noch nicht, wo die 20 ist – tippe auf „Die 20 fehlt noch“');
  if (!R.ok) return toast('Board nicht gefunden – ist es leer und gut beleuchtet?');
  toast('Kameras bereit – Darts werden eingetragen, die Aufnahme zählt beim Ziehen');
  const no = mcGone(); if (no) toast(no);
}

/* ---------- Seite: einrichten und testen ---------- */
async function camPage(phone) {
  if (!phone && camDesk() && camSupported() && (mcHas() || await mcSeen())) return mcPage();   // am PC mit Kamera-Ring: gleich dorthin (Zurück führt zur Handy-Seite)
  CAM.page = true; CAM.visit = []; CAM.calPts = []; const pc = camDesk();
  show(`<div class="page cam-page" data-run="0">
    <div class="pagehead"><button class="iconbtn" onclick="camLeave()">${ic('back')}</button><div class="t"><span class="kicker">Beta</span><h1>Kamera-Erkennung</h1></div></div>
    <div class="cam-slot"></div>
    <div class="cam-info" id="cam-info">Kamera wird gestartet …</div>
    ${pc ? `<div class="cam-act cam-ring one"><button class="btn" onclick="mcPage()">${ic('target', 16)} Ring-Kameras (USB, 3 Kameras)${mcHas() ? ' – eingerichtet' : ''}</button></div>` : ''}
    <div class="cam-darts need" id="cam-darts"></div>
    <div class="cam-act need">
      <button class="btn" onclick="camAutoCal()">${ic('target', 16)} Automatisch kalibrieren</button>
      <button class="btn ghost" onclick="camCalStart()">Von Hand</button>
    </div>
    <div class="cam-act need">
      <button class="btn ghost" onclick="camClear()">Board ist leer</button>
      <button class="btn ghost" onclick="camRotate()">Netz drehen</button>
    </div>
    <div class="cam-act cam-link${pc ? ' one' : ''}">
      ${pc ? '' : `<button class="btn ghost" onclick="camLinkCam()">${ic('photo', 16)} Handy ist die Kamera</button>`}
      <button class="btn ghost" onclick="camLinkView()">${ic('expand', 16)} Bild vom Handy</button>
    </div>
    <div class="cam-act cam-pack"><button class="btn ghost" onclick="camPackSave()">${ic('dl', 16)} Testpaket speichern</button></div>
    <p class="small mut cam-help">Handy aufrecht aufs Stativ, schräg seitlich vom Board (etwa 30–45° von der Seite, nicht genau von vorne – sonst verdecken die Flights die Spitzen), das ganze Board im Bild. Board leer machen und „Automatisch kalibrieren“ – die App findet das Board selbst und gleicht das Netz an allen Drähten ab. Bequem einrichten: am Handy „Handy ist die Kamera“, am PC „Bild vom Handy“ (gleiches Konto, gleiches WLAN). Erkannt wird immer am Handy in voller Bildqualität, der PC zeigt die Treffer. Im Match und im Training startest du die Kamera mit dem Kamera-Knopf oben – die Aufnahme zählt, sobald du die Darts ziehst; vorher kannst du jeden Dart antippen und korrigieren. Die Bilder bleiben auf deinen Geräten; „Testpaket speichern“ legt die letzten Kamerabilder als Datei ab, falls ein Dart falsch erkannt wurde.</p>
  </div>`);
  camPageSlots();
  // am PC (Maus statt Finger) nicht die eigene Webcam starten – dort holt man sich das Bild vom Handy
  if (camDesk()) return camPageInfo('<b>Am PC:</b> Stell das Handy ans Board, tippe dort „Handy ist die Kamera“ und klick hier auf <b>„Bild vom Handy“</b>. Hast du einen Kamera-Ring mit USB-Kameras: <b>„Ring-Kameras“</b>.');
  if (!camSupported()) return camPageInfo('Dieses Gerät erlaubt hier keine Kamera.');
  if (!(await camStart())) return camPageInfo('Die Kamera geht nicht an. Erlaube den Zugriff (Einstellungen → Darts Career bzw. Safari → Kamera), dann nochmal versuchen.<br><button class="btn" onclick="camPage(true)">Nochmal versuchen</button>');
  CAM.page = true; camLayout(); setTimeout(camLayout, 600);   // nach dem Einblenden der Seite neu ausrichten
  if (CAM.H) camPageInfo('Bereit – wirf einen Dart');
  else setTimeout(() => { if (CAM.on && CAM.page && !CAM.H) camCalAuto(); }, 1200);   // Bild erst scharf werden lassen
}
function camLeave() { CAM.page = false; camLinkClose(); document.body.classList.remove('cam-linked'); camStop(); go('profile'); }
function camPageInfo(t) { const e = document.getElementById('cam-info'); if (e) e.innerHTML = t; }
// Knöpfe, die ein Kamerabild brauchen, gibt es auf der Kamera-Seite erst, wenn eines da ist (class="need")
function camRun() { document.querySelectorAll('.cam-page').forEach(p => { p.dataset.run = CAM.on || MC.on ? 1 : 0; }); }
function camPageSlots() {
  const e = document.getElementById('cam-darts'); if (!e) return;
  const sum = CAM.visit.reduce((a, d) => a + (d.m ? (d.n === 25 ? (d.m === 2 ? 50 : 25) : d.n * d.m) : 0), 0);
  e.innerHTML = [0, 1, 2].map(k => { const d = CAM.visit[k]; return `<span class="${d ? (d.unsure ? 'u' : '') : 'e'}">${d ? (d.m ? segLabel(d) : '0') + (d.unsure ? '?' : '') : ''}</span>`; }).join('')
    + `<b>${sum}</b>`;
}
function camClear() {
  if (MC.page) return MC.on ? mcClear() : mcPage();
  if (CAMLINK.role === 'view') camLinkSend({ clear: 1 });
  CAM.ref = null; CAM.clean = null; CAM.prev = null; CAM.hiRef = null; CAM.onBoard = []; CAM.visit = []; CAM.dbg = null;
  camPageSlots(); camDraw(); camPageInfo('Bereit – wirf einen Dart'); camPackLater('leer', 400);
}
function camAutoCal() {
  if (MC.page) return MC.on ? mcCalAuto() : mcPage();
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
  for (const [x, y] of CAM.cal || []) { g.strokeStyle = '#ffd34d'; g.lineWidth = 3; g.beginPath(); g.arc(x * W, y * H, 11, 0, 7); g.stroke(); }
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
   Ring-Kameras (USB, am PC): drei Kameras am Lichtring schauen flach übers Board – wie bei den bekannten
   Autoscoring-Ringen. Gerechnet wird in js/ring.js, und zwar in einem eigenen Rechen-Faden: alle Kameras zusammen
   ergeben EINE Dart-Gerade im Raum, keine Kamera entscheidet allein. Hier passiert der Rest:
     • Kameras öffnen und bei jedem Start die Netze an den Drähten nachstellen (mcSetup)
     • an kleinen Vorschaubildern erkennen, wann sich etwas bewegt und wann alles wieder ruhig ist (mcTick)
     • dann ein paar scharfe Bilder mitteln, auswerten lassen (mcEvaluate) und das Ergebnis ans Spiel geben (mcResult)
   ========================================================= */
const MC = { on: false, up: null, seen: false, cams: [], act: [], fail: [], starts: [], timer: 0, page: false, devs: [], aligned: false, gen: 0, st: 'off', g: null, shape: null, darts: [], late: [], few: null, miss: null, askN: 0, wait: new Map(), wk: null };
// Zustand für die Anzeige: st → Text
const MC_TXT = { cal: 'Kameras stellen sich ein …', ready: 'Bereit – wirf', calc: 'Wertet aus …', hand: 'Etwas ist vor dem Board', pull: 'Darts ziehen', bad: 'Board nicht gefunden', ask: 'Die 20 fehlt noch' };
const camUse = c => { CAM.video = c.video; };   // die Bildprüfung im Assistenten arbeitet mit CAM.video
const mcHas = () => !!(APP.settings.camMulti && (APP.settings.camMulti.cams || []).some(c => c.cal));
const mcAl = c => !!(c.calRec && c.calRec.al);
const mcNr = c => c.nr || MC.cams.indexOf(c) + 1;
function mcSave() {
  const old = APP.settings.camMulti || {}, L = []; for (const c of MC.cams) L[mcNr(c) - 1] = { id: c.id, label: c.label, cal: c.calRec || null };
  // Kameras, die gerade fehlen, nicht vergessen: Ihre Kalibrierung gilt beim nächsten Start wieder, und Kamera 2 bleibt Kamera 2
  for (const f of MC.fail) { const c = (old.cams || []).find(x => x.id === f.id); if (c && c.cal && !L[f.nr - 1]) L[f.nr - 1] = c; }
  APP.settings.camMulti = { aligned: !!MC.aligned, picked: !!old.picked, cams: L.filter(Boolean), g: MC.g || null, shape: MC.shape || null };
  saveApp();
}
const mcWait = ms => new Promise(r => setTimeout(r, ms));
async function mcList() { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch (e) { return []; } }
const camPerm = async () => { try { return (await navigator.permissions.query({ name: 'camera' })).state; } catch (e) { return ''; } };   // 'granted', 'prompt', 'denied' oder '' (unbekannt)
// getUserMedia mit Zeitgrenze (0 = keine): Manche Treiber antworten nie, solange ein anderes Programm die Kamera hat. Kommt das Bild später doch noch, gleich wieder zumachen
const mcGum = (video, ms) => new Promise((ok, no) => {
  let late = false; const t = ms ? setTimeout(() => { late = true; no({ name: 'TimeoutError', message: 'keine Antwort' }); }, ms) : 0;
  navigator.mediaDevices.getUserMedia({ audio: false, video }).then(s => { if (late) return s.getTracks().forEach(x => x.stop()); clearTimeout(t); ok(s); }, e => { clearTimeout(t); if (!late) no(e); });
});
// Fehler des Browsers → Grund (siehe MC_WHY). Der Wortlaut bleibt für den Fehlerbericht stehen
function mcErr(e) {
  const n = (e && e.name) || 'Error', m = String((e && e.message) || ''); MC.msg = m ? n + ': ' + m : n;
  return MC.err = n === 'NotAllowedError' ? (/system/i.test(m) ? 'system' : /dismiss/i.test(m) ? 'ask' : 'deny') : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'none'
    : n === 'TimeoutError' || /timeout/i.test(m) ? 'time' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'other';
}
// Kamera-Liste. Leer = keine da oder kein Zugriff (Grund in MC.err). Ist der Zugriff schon erlaubt, wird dafür keine Kamera geöffnet –
// eine eben erst geschlossene Kamera ist unter Windows sonst kurz „belegt“
async function mcDevices() {
  MC.err = '';
  let devs = await mcList();
  if (!devs.length) { MC.err = 'none'; return devs; }
  if (devs.some(d => d.label)) return devs;
  const p = await camPerm(), up = MC.up; if (up && p === 'prompt') { up.ask = true; mcShow(); }   // der Browser fragt jetzt nach: auf die Antwort warten, so lange es dauert
  try { const s = await mcGum(true, p === 'granted' ? 12000 : 0); s.getTracks().forEach(t => t.stop()); await mcWait(300); } catch (e) { mcErr(e); }
  if (up) up.ask = false;
  devs = await mcList();
  return !MC.err || devs.some(d => d.label) ? devs : [];   // Namen da: erlaubt, nur die erste Kamera ist gerade belegt
}
const mcExt = devs => devs.filter(d => !/integr|facetime|built.?in|front|virtual|obs|droidcam|ir camera|hello/i.test(d.label));
// hängen hier Ring-Kameras am PC? (nur wenn der Zugriff schon einmal erlaubt wurde – sonst sind die Namen leer). MC.seen = letzte Antwort
async function mcSeen() { return MC.seen = camDesk() && camSupported() && mcExt((await mcList()).filter(d => d.label)).length >= 2; }
// Laptop-Webcam & Co. auslassen, wenn genug andere Kameras da sind
function mcAutoPick(devs) {
  const ext = mcExt(devs);
  return (ext.length >= 2 ? ext : devs).slice(0, 3).map(d => d.deviceId);
}
/* Welche Kameras sollen laufen? Die gespeicherten in ihrer Reihenfolge – so bleibt Kamera 2 immer Kamera 2. Fehlt eine oder kennt der
   Browser sie unter neuem Namen (Browser-Daten gelöscht, anderer Browser), rückt eine andere nach – außer man hat selbst gewählt */
function mcPick(devs) {
  const cm = APP.settings.camMulti || {}, old = (cm.cams || []).slice(0, 3).map(c => c.id), dev = id => devs.find(d => d.deviceId === id);
  const free = (cm.picked && old.some(id => dev(id)) ? [] : old.length ? mcExt(devs).map(d => d.deviceId) : mcAutoPick(devs)).filter(id => !old.includes(id));
  const ids = old.map(id => dev(id) ? id : free.shift() || id); while (ids.length < 3 && free.length) ids.push(free.shift());
  return ids.map((id, i) => ({ id, nr: i + 1, label: ((dev(id) || {}).label || 'Kamera').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/i, ''), err: dev(id) ? '' : 'none' }));
}
// eine Kamera öffnen und warten, bis wirklich ein Bild kommt. null = ging nicht (Grund in MC.err)
async function mcOpen(s, dock, w, h) {
  let st; MC.err = MC.msg = '';
  try { st = s.stream || await mcGum({ deviceId: { exact: s.id }, width: { ideal: w }, height: { ideal: h } }, 12000); } catch (e) { mcErr(e); return null; }
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = st; dock.appendChild(v); v.play().catch(() => { });
  for (let k = 0; k < 40 && !(v.videoWidth && v.readyState >= 2); k++) await mcWait(100);
  if (v.videoWidth && v.readyState >= 2) return { st, v };
  mcShut({ st, v }); MC.err = 'black'; MC.msg = 'kein Bild'; return null;
}
const mcShut = r => { if (r) { r.st.getTracks().forEach(t => t.stop()); r.v.remove(); } };
// offene Kamera übernehmen
function mcPlug(c, r, real) {
  const v = r.v, tr = r.st.getVideoTracks && r.st.getVideoTracks()[0];
  Object.assign(c, { stream: r.st, video: v, vw: v.videoWidth, vh: v.videoHeight, nh: [], q: 0, fr: null, fr0: null, frAt: Date.now(), dead: false, sm: null, cap: null });
  if (v.requestVideoFrameCallback) { c.fr = 0; const f = () => { if (c.dead || c.video !== v) return; c.fr++; v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }   // zählt echte neue Bilder – je nach USB-Anschluss kommen 10 bis 30 in der Sekunde
  if (tr && real) tr.onended = () => { if (c.video === v) mcLost(c); };
  return c;
}
// Warum fehlt eine einzelne Kamera?
const MC_ERR = { busy: 'belegt – ein anderes Programm benutzt sie', time: 'antwortet nicht – Stecker kurz abziehen und wieder anstecken', black: 'liefert kein Bild – andere USB-Buchse direkt am PC versuchen', none: 'nicht angesteckt', other: 'lässt sich nicht öffnen – Stecker prüfen' };
const MC_WAIT = 'wieder da – rechnet mit, sobald das Board leer ist';
const mcFailText = () => MC.fail.map(f => f.back ? `<b>Kamera ${f.nr}:</b> ${MC_WAIT}` : `<b>Kamera ${f.nr} fehlt:</b> ${MC_ERR[f.err] || MC_ERR.other}`).join('<br>');
// alles, was gerade nicht mitrechnet ('' = alle da)
const mcGone = () => [mcFailText(), ...MC.cams.filter(c => c.dead || !c.x).map(c => `<b>Kamera ${mcNr(c)}:</b> ${c.back ? MC_WAIT : c.dead ? 'liefert kein Bild mehr – Stecker prüfen, dann kommt sie von selbst zurück' : 'findet das Board nicht'}`)].filter(Boolean).join('<br>');

/* ---------- Rechen-Faden ---------- */
// Auftrag an js/ring.js. T = Bildpuffer, die ohne Kopieren übergeben werden. Ohne Worker wird direkt gerechnet.
function mcAsk(m, T) {
  const id = m.id = ++MC.askN;
  return new Promise(res => {
    MC.wait.set(id, res);
    const done = r => { if (MC.wait.delete(id)) res(r); };
    if (MC.wk) { MC.wk.postMessage(m, T || []); setTimeout(() => done({ err: 'Zeit' }), 20000); return; }
    setTimeout(() => { const t = Date.now(); let r; try { r = rvJob(m); } catch (e) { r = { err: String(e && e.stack || e).slice(0, 400) }; } r.ms = Date.now() - t; done(r); }, 0);
  });
}
async function mcWorker() {
  MC.wk = null; if (typeof Worker === 'undefined') return;
  try {
    const w = new Worker('js/ring.js'), ok = await new Promise(res => {
      w.onmessage = () => res(true); w.onerror = () => res(false); setTimeout(() => res(false), 4000); w.postMessage({ do: 'ping', id: 0 });
    });
    if (!ok) { w.terminate(); return; }
    w.onmessage = e => { const f = MC.wait.get(e.data.id); if (f) { MC.wait.delete(e.data.id); f(e.data); } };
    w.onerror = null; MC.wk = w;
  } catch (e) { MC.wk = null; }
}

/* ---------- Starten und stoppen ---------- */
/* Kameras öffnen, ein Anlauf. true = sie laufen (wer fehlt, steht in MC.fail) · false = keine ging auf (Grund in MC.why) · null = abgebrochen
   oder neu gestartet. Mit Ausdauer startet mcUp. */
async function mcStart(o = {}) {
  if (MC.on) mcStop();
  camLinkClose(); if (CAM.on) camStop();
  const gen = MC.gen = MC.gen + 1, gone = () => gen !== MC.gen, t0 = Date.now(), up = MC.up;   // zweimal getippt: nur der letzte Start zählt
  MC.fail = []; MC.why = MC.err = MC.msg = '';
  let all;
  if (o.streams) all = o.streams.map((s, i) => ({ stream: s, id: 'sim' + i, nr: i + 1, label: 'Test ' + (i + 1) }));
  else { const devs = await mcDevices(); if (gone()) return null; MC.devs = devs; all = devs.length ? mcPick(devs) : []; }
  const src = all.filter(s => !s.err);
  if (!src.length) { MC.why = MC.err || 'none'; mcStartNote(t0); return false; }
  let dock = document.getElementById('mc-dock');
  if (!dock) { dock = document.createElement('div'); dock.id = 'mc-dock'; document.body.appendChild(dock); }
  // War zuletzt alles belegt: erst nur an einer nachsehen, jedes Mal an einer anderen – das geht schnell und stört das andere Programm nicht
  const look = up && (up.why === 'busy' || up.why === 'time') ? up.n % src.length : -1, order = look < 0 ? src : [...src.slice(look), ...src.slice(0, look)];
  for (let k = 0; k < 3; k++) {
    const L = order.filter(s => !s.r && !(k && s.stream) && !(k > 1 && s.err === 'black')); if (!L.length || (k && L.length === src.length && !L.some(s => s.err === 'black'))) break;   // alle zu: hier nicht weiter probieren
    if (k) await mcWait(500);
    for (const s of L) {
      if (gone()) break;
      if (up) { Object.assign(up, { nr: s.nr, of: all.length, since: Date.now() }); mcShow(); }
      // 1280 × 720 reicht für Zehntelmillimeter. „Belegt“ ist oft nur kurz, darum nochmal; offen, aber schwarz: Die USB-Leitung reicht nicht für alle, also ein kleineres Bild
      s.r = await (k === 2 || s.err === 'black' ? mcOpen(s, dock, 640, 480) : mcOpen(s, dock, 1280, 720)); s.err = s.r ? '' : MC.err; s.msg = MC.msg;
      if (['deny', 'ask', 'system'].includes(s.err)) break;   // ohne Erlaubnis geht auch keine andere auf
      if (look >= 0 && !k && s === order[0] && s.err && !gone()) { dock.remove(); MC.fail = up.fail; MC.why = s.err; mcStartNote(t0); return false; }
    }
    if (gone()) { src.forEach(s => mcShut(s.r)); return null; }
  }
  const cams = src.filter(s => s.r).map(s => mcPlug({ id: s.id, nr: s.nr, label: s.label }, s.r, !s.stream));
  MC.fail = all.filter(s => !s.r).map(s => ({ id: s.id, nr: s.nr, label: s.label, err: s.err || MC.err || 'other', msg: s.msg || '' }));
  if (!cams.length) { dock.remove(); MC.why = ['deny', 'system', 'ask', 'busy', 'time', 'black'].find(e => MC.fail.some(f => f.err === e)) || MC.fail[0].err; mcStartNote(t0); return false; }
  await mcWorker();
  if (gone()) { src.forEach(s => mcShut(s.r)); return null; }
  const cm = APP.settings.camMulti || {}, saved = cm.cams || [];
  Object.assign(MC, { cams, act: [], on: true, ready: false, calib: false, busy: false, moved: false, takeout: 0, hand: 0, handAt: 0, again: 0, tries: 0, nd: 0, darts: [], late: [], shots: null, quietAt: 0, busyAt: 0, told: false, tickAt: 0, openAt: Date.now(), stuck: 0, failAt: 0, ask: false, g: cm.g || null, shape: cm.shape || null, st: 'cal', few: null, miss: null });
  MC.cams.forEach((c, i) => { c.calRec = (saved.find(x => x.id === c.id) || (o.streams ? saved[i] : null) || {}).cal || null; mcApply(c); });
  MC.aligned = MC.cams.some(c => c.calRec) && MC.cams.filter(c => c.calRec).every(mcAl);
  clearInterval(MC.timer); MC.timer = setInterval(mcTick, 40);
  MC.fail.forEach(f => { if (f.err === 'busy' || f.err === 'none') mcRejoin(f); });   // wer noch fehlt, kommt später dazu
  mcStartNote(t0); return true;
}
// Startversuche fürs Testpaket und den Fehlerbericht aufheben (gleiche hintereinander nur einmal)
function mcStartNote(t0) {
  const e = { an: MC.on ? MC.cams.length : 0, why: MC.why, fail: MC.fail.map(f => f.nr + ' ' + (f.msg || f.err)).join(' | ') || (MC.on ? '' : MC.msg) }, L = MC.starts, p = L[L.length - 1];
  if (p && !e.an && p.why === e.why && p.fail === e.fail) { p.x++; p.bis = Date.now(); return; }
  L.push({ t: t0, ms: Date.now() - t0, x: 1, ...e }); if (L.length > 12) L.shift();
}
function mcStop() {
  clearInterval(MC.timer); MC.timer = 0; MC.gen++;
  for (const c of MC.cams) { c.dead = true; if (c.stream) c.stream.getTracks().forEach(t => t.stop()); if (c.video) c.video.remove(); }
  for (const c of [...MC.cams, ...MC.fail]) { mcShut(c.back); c.back = null; }
  if (MC.on) CAM.video = null;
  if (MC.wk) { MC.wk.terminate(); MC.wk = null; }
  for (const f of MC.wait.values()) f({ err: 'aus' });
  MC.wait.clear();
  Object.assign(MC, { up: null, cams: [], act: [], on: false, ready: false, busy: false, calib: false, darts: [], late: [], shots: null, st: 'off', shown: '' });
  const d = document.getElementById('mc-dock'); if (d) d.remove();
  mcShow();
}

/* ---------- Kamera fällt aus ---------- */
// Eine Kamera liefert nichts mehr (Wackelkontakt, eingefroren): mit den anderen weitermachen und nachsehen, ob sie wiederkommt.
// Sind alle weg (Ring abgesteckt, ein anderes Programm hat sie übernommen), neu starten, sobald es wieder geht
function mcLost(c) {
  if (!MC.on || c.dead || !MC.cams.includes(c)) return;
  c.dead = true; camPackEv({ lost: mcNr(c) });
  if (MC.cams.every(x => x.dead)) return void (MC.page ? mcPage() : mcMatch('Die Kameras liefern kein Bild mehr – ich starte sie neu, sobald es geht'));
  camSay(`Kamera ${mcNr(c)} liefert kein Bild mehr – ich mache mit den anderen weiter. Stecker prüfen, dann kommt sie von selbst zurück.`);
  mcRejoin(c);
}
// Eine Kamera fehlt (c = Kamera oder Eintrag aus MC.fail): nachsehen, ob sie ein Bild liefert – immer seltener, denn jeder Versuch stört auch die anderen am selben Kabel
async function mcRejoin(c) {
  const gen = MC.gen, off = () => gen !== MC.gen; let p = 4000; if (c.stream) c.stream.getTracks().forEach(t => t.stop());
  while (!off()) {
    await mcWait(p); if (off() || document.hidden || MC.calib || !(await mcList()).some(d => d.deviceId === c.id)) continue;
    const dock = document.getElementById('mc-dock'); if (off() || !dock) return;
    const r = await mcOpen({ id: c.id }, dock, 1280, 720); if (off()) return mcShut(r);
    if (!r) { p = Math.min(60000, p * 2); continue; }
    c.back = r; if (MC.ready && !MC.busy && !MC.moved && !MC.nd && !MC.darts.length) mcTakeBack(); return;
  }
}
// Mitrechnen darf sie erst, wenn das Board leer ist: Sie hat nicht gesehen, was inzwischen stecken blieb
function mcTakeBack() {
  const L = [...MC.cams, ...MC.fail].filter(c => c.back); if (!L.length) return;
  for (const c of L) {
    const r = c.back, f = MC.fail.indexOf(c), k = f < 0 ? c : { id: c.id, nr: c.nr, label: c.label, calRec: (((APP.settings.camMulti || {}).cams || []).find(x => x.id === c.id) || {}).cal || null }; c.back = null;
    if (f < 0) c.video.remove(); else { MC.fail.splice(f, 1); MC.cams.push(k); MC.cams.sort((a, b) => a.nr - b.nr); }
    mcPlug(k, r, true); mcApply(k); camPackEv({ back: k.nr }); toast(`Kamera ${k.nr} ist wieder da`);
  }
  if (MC.wiz) MC.wiz.q = MC.cams.map(mcQuality); if (MC.page) mcTiles();
  setTimeout(() => mcSetup().then(R => { if (MC.page && R && !MC.wiz) R.ok ? mcReady() : mcTuned(R); }), 0);
}

/* ---------- Starten mit Ausdauer ---------- */
/* Geht keine Kamera auf (ein anderes Programm hat sie, Stecker ab, Zugriff gesperrt), bleibt der Grund stehen – auf der Kamera-Seite
   als Kasten, im Spiel als Leiste –, und die App probiert es von selbst weiter, bis die Kameras laufen.
   MC.up = { why: Grund ('' = startet gerade), nr/of/since: Kamera, die dran ist, ask: der Browser fragt nach, go: sofort nochmal } */
const MC_WHY = {   // Grund: [Leiste im Spiel, Überschrift, was tun]
  busy: ['Kameras belegt', 'Ein anderes Programm benutzt die Kameras', 'Meistens ist das Autodarts, sonst OBS, Zoom oder ein zweiter Browser. Beende es ganz, auch unten rechts neben der Uhr – dort läuft es oft weiter. <b>Sobald die Kameras frei sind, geht es hier von selbst weiter.</b>'],
  time: ['Kameras antworten nicht', 'Die Kameras antworten nicht', 'Läuft noch ein anderes Programm mit Kamera, zum Beispiel Autodarts? Beende es. Hilft das nicht: Stecker kurz abziehen und wieder anstecken. <b>Danach geht es hier von selbst weiter.</b>'],
  black: ['Kein Kamerabild', 'Die Kameras liefern kein Bild', 'Stecker kurz abziehen und wieder anstecken, am besten direkt am PC statt an einem Verteiler. <b>Danach geht es hier von selbst weiter.</b>'],
  none: ['Kein Kamera-Ring', 'Keine USB-Kamera gefunden', 'Ist der Kamera-Ring am PC angesteckt? <b>Sobald der PC die Kameras sieht, geht es hier von selbst weiter.</b>'],
  deny: ['Kameras gesperrt', 'Dein Browser sperrt die Kameras', 'Klick links neben der Adresse auf das kleine Symbol und stell „Kamera“ auf „Zulassen“. <b>Danach geht es hier von selbst weiter.</b> Falls nicht, lade die Seite neu.'],
  ask: ['Kameras erlauben', 'Darf die App die Kameras benutzen?', 'Klick auf „Nochmal versuchen“ und dann oben links auf „Zulassen“.'],
  system: ['Kameras gesperrt', 'Dein PC sperrt die Kameras', 'In Windows: Einstellungen → Datenschutz → Kamera. Schalte dort den Zugriff ein, auch für Desktop-Apps. <b>Danach geht es hier von selbst weiter.</b>'],
  other: ['Kameras starten nicht', 'Die Kameras starten nicht', 'Beende andere Programme mit Kamera, zieh den Stecker kurz ab und steck ihn wieder an. <b>Danach geht es hier von selbst weiter.</b>']
};
async function mcUp() {
  if (MC.on) mcStop();
  const up = MC.up = { why: '', n: 0, fail: [] }, here = () => MC.up === up && (MC.page ? !!document.querySelector('#app .mc-page') : camGameOn());
  // Seite oder Spiel verlassen: aufhören, auch mitten im Öffnen. Im nächsten Spiel geht es weiter (mcAuto)
  const leave = () => { if (MC.up !== up) return; if (MC.page) MC.wiz = null; Object.assign(MC, { page: false, autoAt: 0 }); mcStop(); };
  const t = setInterval(() => { if (MC.up !== up) return; if (!here()) leave(); else if (mcUpHTML() !== up.h) mcShow(); }, 500);   // antwortet eine Kamera lange nicht, steht das auch da
  try {
    while (here()) {
      up.n++; up.go = false; mcShow(); const r = await mcStart(); if (MC.up !== up) return false;
      if (r) { MC.up = null; return true; }
      if (r === null) break;
      up.nr = 0; if (up.go) { await mcWait(300); continue; }   // währenddessen „Nochmal“ getippt oder etwas angesteckt: gleich noch ein Anlauf
      up.why = MC.why; up.fail = MC.fail; mcShow(); await mcUpWait(up, here);
    }
  } finally { clearInterval(t); }
  leave(); return false;
}
// Pause bis zum nächsten Versuch: 3 Sekunden, nach ein paar Minuten 10. Sofort geht es bei „Nochmal“, wenn etwas angesteckt wird oder man auf diese Seite zurückkommt.
// Fehlt die Erlaubnis, wird nicht ständig neu gefragt, sondern gewartet, bis sie da ist
async function mcUpWait(up, here) {
  const n = up.n < 40 ? 12 : 40;
  for (let k = 1; here() && !up.go; k++) {
    await mcWait(250); if (k % n || document.hidden) continue;
    if ((up.why !== 'deny' && up.why !== 'ask') || (await camPerm()) === 'granted') return;
  }
}
function mcRetry() { const up = MC.up; if (!up) return MC.page ? mcPage() : mcMatch(); up.why = ''; up.go = true; mcShow(); }
if (typeof addEventListener === 'function') {
  const go = () => { const up = MC.up; if (up && up.why && up.why !== 'ask') up.go = true; };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });
  try { navigator.mediaDevices.addEventListener('devicechange', () => setTimeout(() => { go(); mcSeen(); }, 700)); } catch (e) { }
  mcSeen();
}
const mcSlow = () => !!(MC.up && MC.up.nr && Date.now() - MC.up.since > 4000);   // die Kamera, die gerade dran ist, antwortet nicht
function mcUpHTML() {
  const up = MC.up, W = MC_WHY[up.why];
  if (up.ask) return '<b>Dein Browser fragt nach den Kameras.</b> Klick oben links auf „Zulassen“.';
  if (!W) return !up.nr ? 'Kameras werden gestartet …' : !mcSlow() ? `Kamera ${up.nr} von ${up.of} wird gestartet …` : `Kamera ${up.nr} antwortet noch nicht …<br><small class="mut">Benutzt gerade ein anderes Programm die Kameras, zum Beispiel Autodarts?</small>`;
  const L = up.fail.map(f => (f.msg || '').split(':')[0]), code = [...new Set(L.filter(Boolean))].map(m => `Kamera ${up.fail.filter((f, i) => L[i] === m).map(f => f.nr).join(', ')}: ${m}`).join(' · ');
  return `<div class="mc-up"><b class="t">${W[1]}</b><p>${W[2]}</p>
    <div class="cam-act one"><button class="btn" onclick="mcRetry()">Nochmal versuchen</button>${!MC.page && up.why === 'none' && APP.settings.camCal ? '<button class="btn ghost" onclick="closeModal();mcStop();camLinkView(true)">Bild vom Handy nehmen</button>' : ''}</div>
    <small class="mut mc-try">${up.why === 'ask' ? '' : '<i></i><span>Ich sehe alle paar Sekunden nach</span>'}${code ? `<em>${esc(code)}</em>` : ''}</small></div>`;
}
// alles auffrischen, was den Zustand der Kameras zeigt: Kamera-Knopf, Leiste im Spiel, offenes Fenster, Kasten und Knöpfe auf der Kamera-Seite
function mcShow() {
  const up = MC.up, h = up ? up.h : '', st = up ? (up.why || up.ask || mcSlow() ? 'bad' : 'cal') : MC.on ? MC.st : '';
  document.querySelectorAll('.cambtn').forEach(b => { b.classList.toggle('on', !!(CAM.on || MC.on || up)); b.dataset.st = st; });
  camRun(); if (up) up.h = mcUpHTML();
  if (MC.page) { if (up && up.h !== h) camPageInfo(up.h); return; }
  const b = document.querySelector('#app .mc-bar'), was = b && b.hidden; document.querySelectorAll('.mc-bar').forEach(e => { e.outerHTML = mcBar(); });
  if (was && (up || MC.on) && (camCrOn() || (typeof AM !== 'undefined' && AM && AM.M && !camTrainOn() && !camPgOn()))) fitScreen(camCrOn() ? 'cr' : 'x01');   // die Leiste kommt dazu: Das Match soll weiter auf eine Seite passen
  const w = document.getElementById('mc-upbox'); if (w) { if (!up) closeModal(); else if (up.h !== h) w.innerHTML = up.h; }
}
// Anzeige: Punkt am Kamera-Knopf (grün = bereit, gelb = Darts ziehen/warten), Text im Match und auf der Kamera-Seite
function mcState(st) {
  if (st === 'ready' && mcFull()) st = 'pull';
  if (MC.st === st && MC.shown === st) return;
  MC.st = MC.shown = st;
  document.querySelectorAll('.cambtn').forEach(b => { b.dataset.st = st; });
  document.querySelectorAll('.mc-st').forEach(e => { e.dataset.st = st; e.innerHTML = MC_TXT[st] || ''; });
}
// Leiste im Spiel, vom Oche aus lesbar: letzter Dart und Zustand (startet, bereit, wertet aus, Darts ziehen …). Antippen öffnet das Kamera-Fenster
const mcPill = (st, t) => `<button class="mc-st" data-st="${st}" onclick="mcMenu()">${t}</button>`;
function mcBar() {
  const up = MC.up; if (MC.page || !(MC.on || up)) return '<div class="mc-bar" hidden></div>';
  if (up) { const w = up.ask ? 'ask' : up.why || (mcSlow() ? 'time' : ''); return `<div class="mc-bar">${w ? mcPill('bad', MC_WHY[w][0]) : mcPill('cal', 'Kameras starten …')}</div>`; }
  const few = camFewHTML(), last = mcLastHit(); return `<div class="mc-bar${few && !last ? ' few' : ''}">${last || few}${mcPill(MC.st, MC_TXT[MC.st] || '')}</div>`;
}
function mcLastHit() {
  const L = camCur(), d = L[L.length - 1] || (camTrainOn() ? MC.hit : null); if (!d || !d.cam) return '';
  return `<b>${camCrOn() ? crDartLabel(d) : d.m ? segLabel(d) : '0'}${d.q ? '?' : ''}</b>`;
}
// Ist die Aufnahme schon komplett? Dann heißt es „Darts ziehen“ statt „wirf“
function mcFull() {
  if (MC.page) return CAM.visit.length >= 3;
  if (camTrainOn()) return false;
  if (camCrOn()) return CG.cur.length >= 3 || !!CG.legWon;
  if (camPgOn()) return PG.cur.length >= 3;
  if (typeof AM === 'undefined' || !AM || !AM.M || !AM.dIn || !AM.dIn.length) return false;
  const M = AM.M, i = M.turn; return !!evalDarts(M.rem[i], AM.dIn, M.fmt.din && !M.inOk[i]).done;
}

/* ---------- Kamerawerte ---------- */
// gespeicherte Kamerawerte, passend zur jetzigen Bildgröße (null = noch nicht fein eingestellt oder anderes Bildformat)
function mcX(c) {
  const r = c.calRec; if (!r || !r.x) return null;
  const k = c.vw / r.vw; if (Math.abs(c.vh / (r.vh * k) - 1) > .01) return null;
  const x = r.x.slice(); if (k !== 1) for (const i of [6, 7, 8, 11, 12, 13, 14, 15, 16]) x[i] *= k;
  return x;
}
// Startwerte fürs Einstellen: die feinen Werte, sonst aus der einfachen Kalibrierung (vier Punkte)
function mcP(c) {
  if (c.tmp) return c.tmp;
  const x = mcX(c), r = c.calRec; if (x) return x;
  if (!r || !r.pts || Math.abs(c.vw / c.vh / ((r.vw || c.vw) / (r.vh || c.vh)) - 1) > .01) return null;
  const h = camHomog(CAM_CAL.map(q => q[2]), r.pts); return h ? rvFromH(h, r.k1, c.vw, c.vh) : null;
}
function mcApply(c) {
  c.x = mcX(c); c.cam = c.x ? rvCam(c.x, c.vw, c.vh) : null; c.prev = c.ref = null; c.nh = []; c.roi = null;
  if (c.x) { const w = 320, h = Math.round(320 * c.vh / c.vw), k = rvPrep(rvScaleP(c.x.slice(0, 11), w / c.vw), w, h); c.roi = { lo: k.lo, hi: k.hi, n: k.area }; }   // hier können Darts zu sehen sein
}

/* ---------- Bilder ---------- */
// kleines Graubild (320 breit) für die Bewegungssuche
function mcSmall(c) {
  const v = c.video; if (c.dead || !v || !v.videoWidth) return null;
  const w = 320, h = Math.round(320 * c.vh / c.vw);
  if (!c.sm) { c.sm = document.createElement('canvas'); c.sm.width = w; c.sm.height = h; }
  const g = c.sm.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'medium'; g.drawImage(v, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < o.length; i++, j += 4) o[i] = (d[j] + 2 * d[j + 1] + d[j + 2]) >> 2;
  return o;
}
// Anteil der Fläche, der sich um mehr als thr geändert hat. Regelt die Kamera heller oder dunkler oder laufen Lichtstreifen durchs Bild, zählt das nicht: verglichen wird Zeile für Zeile nach dem Helligkeitsverhältnis
function mcDiff(c, a, b, thr) {
  const R = c.roi, w = c.sm.width, h = c.sm.height; let n = 0, k = 1;
  for (let y = 0; y < h; y++) {
    const i0 = y * w + (R ? R.lo[y] : 0), i1 = y * w + (R ? R.hi[y] : w - 1); let s = 0, t = 0;
    for (let i = i0; i <= i1; i += 3) { const d = a[i] - b[i]; if (d < 48 && d > -48) { s += a[i]; t += b[i]; } }
    if (t > 900) k = s / t;
    for (let i = i0; i <= i1; i++) { const d = a[i] - k * b[i]; if (d > thr || d < -thr) n++; }
  }
  return n / (R ? R.n : w * h);
}
// ein Bild in voller Auflösung; bleibt auf c.cap stehen (für Anzeige und Testpaket)
function mcGrab(c) {
  const v = c.video; if (c.dead || !v || !v.videoWidth) return null;
  if (!c.cap) { c.cap = document.createElement('canvas'); c.cap.width = c.vw; c.cap.height = c.vh; }
  const g = c.cap.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, c.vw, c.vh);
  return g.getImageData(0, 0, c.vw, c.vh).data.buffer;
}
async function mcShots(n, cams) {
  const gen = MC.gen, L = cams.map(() => []);
  for (let k = 0; k < n; k++) {
    if (k) { const f = cams.map(c => c.fr), t = Date.now(); do { await mcWait(15); } while (gen === MC.gen && Date.now() - t < 150 && cams.some((c, i) => c.fr != null && c.fr === f[i])); if (cams.every(c => c.fr == null)) await mcWait(35); }   // auf ein neues Bild warten
    if (gen !== MC.gen) return null; cams.forEach((c, i) => { const b = mcGrab(c); if (b) L[i].push(b); });
  }
  return L;
}
// warten, bis sich eine Weile nichts bewegt (höchstens max ms)
async function mcCalm(ms = 350, max = 5000) {
  const gen = MC.gen, t0 = Date.now();
  while (gen === MC.gen && Date.now() - t0 < max) { if (MC.quietAt && Date.now() - MC.quietAt >= ms) return true; await mcWait(50); }
  return false;
}

/* ---------- Einstellen ---------- */
/* Nach einer neuen Suche steht das Netz nur bis auf Vielfache von 36° fest (so oft wiederholt sich Rot-Grün).
   War die Kamera schon eingestellt: die Lage nehmen, die der alten am nächsten ist – oder null, wenn sie ganz woanders steht. */
function mcNear(p, old, c) {
  const A = rvCam(old, c.vw, c.vh), a = [0, 0, 0], b = [0, 0, 0]; let best = null;
  for (let j = 0; j < 10; j++) {
    const q = rvTurnP(p, 36 * j), B = rvCam(q, c.vw, c.vh); let s = 0;
    for (let k = 0; k < 8; k++) { const x = Math.cos(k * Math.PI / 4), y = Math.sin(k * Math.PI / 4); rvPr(A, x, y, 0, a); rvPr(B, x, y, 0, b); s += Math.hypot(a[0] - b[0], a[1] - b[1]) / 8; }
    if (!best || s < best.s) best = { q, s };
  }
  return best.s < .08 * c.vw ? best.q : null;
}
/* Netze aller Kameras an den Drähten ausrichten und dabei das echte Board vermessen. o.find = das Board neu suchen.
   keep = die 20 steht schon fest (angetippt).
   Liefert { ok, mm: Genauigkeit je Kamera, lost: Kameras ohne Board, ask: die 20 war nicht sicher zu finden } oder null (abgebrochen) */
async function mcTune(o) {
  const gen = MC.gen, off = () => gen !== MC.gen, res = { ok: false, ask: false, lost: [], mm: [] }, C = MC.cams.filter(c => !c.dead), P = new Map(), sought = new Set(), near = new Set();
  const size = L => L.map(c => [c.vw, c.vh]);
  // das Board ohne Vorwissen suchen
  const seek = async L => {
    const old = new Map(L.map(c => [c, mcP(c)])); for (const c of L) { sought.add(c); P.delete(c); c.tmp = null; }
    for (let k = 0; k < 2 && L.length; k++) {
      await mcCalm(); const imgs = await mcShots(3, L); if (!imgs) return;
      const R = await mcAsk({ do: 'seek', imgs, size: size(L) }, imgs.flat()); if (off() || R.err) return;
      L.forEach((c, i) => { if (!R.P[i]) return; const q = old.get(c) && mcAl(c) && mcNear(R.P[i], old.get(c), c); if (q) near.add(c); P.set(c, q || R.P[i]); c.calRec = { vw: c.vw, vh: c.vh, al: false }; });
      L = L.filter(c => !P.has(c));
    }
  };
  await mcWait(Math.max(0, 900 - (Date.now() - MC.openAt)));   // Belichtung einpendeln lassen
  await mcCalm(); if (off()) return null;
  const none = []; for (const c of C) { const p = o.find ? null : mcP(c); p ? P.set(c, p) : none.push(c); }
  if (none.length) { await seek(none); if (off()) return null; }
  for (let round = 0; round < 4; round++) {
    const L = C.filter(c => P.has(c)); if (!L.length) break;
    await mcCalm(); const imgs = await mcShots(4, L); if (!imgs) return null;
    const turn = o.keep ? null : L.some(c => !mcAl(c) && !near.has(c)) ? 'must' : L.some(c => !c.calRec.x) ? 'try' : null;   // die 20 am Zahlenring suchen
    const R = await mcAsk({ do: 'cal', imgs, size: size(L), P: L.map(c => P.get(c)), g: MC.g, turn }, imgs.flat()); if (off()) return null;
    if (R.err) { console.warn('Kalibrierung', R.err); break; }
    if (R.ask) { L.forEach(c => { c.tmp = P.get(c); c.calRec.al = false; }); res.ask = true; break; }
    const bad = R.bad ? R.bad.map(i => L[i]) : L.filter((c, i) => R.rms[i] > 1.8);   // hier passt das Netz nicht: Kamera verschoben oder Board verdeckt
    if (bad.length) { bad.forEach(c => P.delete(c)); const re = bad.filter(c => !sought.has(c)); if (re.length) await seek(re); if (off()) return null; continue; }
    L.forEach((c, i) => { c.tmp = null; c.calRec = { ...c.calRec, x: R.x[i].map(v => +v.toPrecision(8)), vw: c.vw, vh: c.vh, al: true, mm: +R.mm[i].toFixed(2), n: R.n[i] }; mcApply(c); });
    MC.g = R.g.map(v => +v.toFixed(3)); res.mm = R.mm; res.ok = true; break;
  }
  res.lost = C.filter(c => !P.has(c)); for (const c of res.lost) { c.x = c.cam = null; }
  if (res.ok) { MC.aligned = true; mcSave(); }
  return res;
}
// leeres Board einlesen: ab hier zählt, was dazukommt
async function mcRead() {
  await mcCalm(); const gen = MC.gen, L = MC.act = MC.cams.filter(c => c.x && !c.dead); if (!L.length) return false;
  const imgs = await mcShots(5, L); if (!imgs) return false; const now = L.map(c => c.prev);
  const R = await mcAsk({ do: 'start', imgs, size: L.map(c => [c.vw, c.vh]), x: L.map(c => c.x), g: MC.g, shape: MC.shape, id0: gen * 1000 }, imgs.flat()); if (gen !== MC.gen || R.err) return false;
  L.forEach((c, i) => { c.ref = now[i]; });
  Object.assign(MC, { ready: true, moved: false, takeout: 0, hand: 0, handAt: 0, again: 0, tries: 0, nd: 0, darts: [], late: [], shots: null });
  camPackShot('leer'); return true;
}
// alles einrichten: Netze nachstellen, leeres Board einlesen. Das Board muss dafür leer sein.
async function mcSetup(o = {}) {
  if (!MC.on || MC.calib) return null;
  const gen = MC.gen; MC.calib = true; MC.ready = false; mcState('cal');
  let R = null; try { R = await mcTune(o); if (gen === MC.gen && R && R.ok) R.ok = await mcRead(); } catch (e) { console.warn('Einrichten', e); }
  if (gen !== MC.gen) return null;
  MC.calib = false; MC.moved = false; MC.ask = !!(R && R.ask); if (!R || !R.ok) MC.failAt = Date.now();
  if (!R || (!R.ok && !R.ask)) MC.cams.forEach(c => { c.tmp = null; });
  mcState(R && R.ok ? 'ready' : R && R.ask ? 'ask' : 'bad'); mcDraw(); return R || { ok: false, lost: [], mm: [] };
}
const mcMM = R => MC.cams.filter(c => c.x).map(c => `Kamera ${mcNr(c)}: ±${Math.max(.1, c.calRec.mm || .1).toFixed(1).replace('.', ',')} mm`).join(' · ');
function mcTuned(R) {   // Ergebnis auf der Kamera-Seite anzeigen
  if (!R) return;
  const lost = R.lost && R.lost.length ? `Kamera ${R.lost.map(mcNr).join(', ')}: <b>Board nicht gefunden</b> – ist es ganz im Bild, leer und gut beleuchtet? ` : '';
  if (R.ask) return camPageInfo('Die 20 war nicht sicher zu erkennen. Tippe in <b>jedem</b> Kamerabild auf die echte 20.');
  if (!R.ok) return camPageInfo(lost || 'Das hat nicht geklappt. Ist das Board leer und gut beleuchtet?');
  camPageInfo(`<b>Eingestellt</b> (${mcMM(R)}). ${lost}Steht die grüne „20“ an der echten 20? Dann wirf einen Dart.`);
}
async function mcCalAuto() { camPageInfo('Suche das Board in allen Kameras …'); const R = await mcSetup({ find: true }); mcTuned(R); return R; }
// alle Netze um deg weiterdrehen (Vielfache von 36°) und neu einstellen
async function mcTurn(deg, cams = MC.cams) {
  for (const c of cams) { const p = mcP(c); if (p) { c.tmp = rvTurnP(p.slice(0, 11), deg); c.calRec.al = true; } }
  MC.g = null; if (MC.cams.some(c => c.tmp && !mcAl(c))) return mcDraw();   // noch nicht in jedem Bild getippt
  return mcSetup({ keep: true });
}
async function mcRotateAll() {
  if (!MC.cams.some(c => c.x || c.tmp)) return camPageInfo('Erst kalibrieren.');
  const R = await mcTurn(36); if (R) camPageInfo(R.ok ? 'Netz gedreht. Steht die grüne „20“ jetzt an der echten 20?' : 'Das hat nicht geklappt. Ist das Board leer und gut beleuchtet?');
}
async function mcClear() {
  CAM.visit = []; camPageSlots(); camPageInfo('Lese das leere Board ein …'); const R = await mcSetup();
  if (R) R.ok ? camPageInfo('Bereit – wirf einen Dart') : mcTuned(R);
}

/* ---------- Beobachten ---------- */
// bewegt sich etwas, ist etwas Großes davor, sieht es anders aus als bei der letzten Auswertung?
function mcLook() {
  const o = { seen: 0, moved: false, big: false, diff: false, q: 9 }, D = [], now = Date.now();
  for (const c of MC.cams) {
    if (c.dead) continue;
    c.nw = (c.fr == null || c.fr !== c.fr0) && !!c.video.videoWidth;
    if (c.nw) {
      c.fr0 = c.fr; c.frAt = now; o.seen++; const g = mcSmall(c); let fl = 0;
      if (c.prev) {   // Grundrauschen dieser Kamera: was sich von Bild zu Bild meistens ändert (gedeckelt – eine Hand ist viel mehr)
        const m = mcDiff(c, g, c.prev, 12), L = c.nh; L.push(m); if (L.length > 60) L.shift();
        if (L.length > 5) { const q = L.slice().sort((a, b) => a - b), z = f => q[Math.floor(f * (q.length - 1))]; fl = 2 * Math.min(.003, z(.5)); if (q.length > 50 && z(.9) < 2 * z(.1)) fl = Math.max(fl, 1.4 * Math.min(.05, z(.9))); }   // gleichbleibend unruhig (Flimmern der Lampe): auch das ist Grundrauschen
        c.q = m > .0005 + fl ? 0 : c.q + 1; if (!c.q) o.moved = true;
      }
      c.d = c.ref && c.x ? mcDiff(c, g, c.ref, 14) : 0; c.df = c.d > .0006 + fl; c.prev = g;
    } else if (now - c.frAt > 6000 && o.seen) mcLost(c);
    o.q = Math.min(o.q, c.q); D.push(c.d || 0); if (c.df) o.diff = true;
  }
  // Hand am Board: in einer Kamera viel, in einer zweiten deutlich mehr als ein Dart (ein Dart ändert höchstens gut 1 %)
  D.sort((a, b) => b - a); o.big = D[0] > .04 && (D.length < 2 || D[1] > .015);
  return o;
}
const mcDrop = () => { MC.shots = null; };
function mcTick() {
  if (!MC.on) return;
  if (MC.page ? !document.querySelector('#app .mc-page') : !camGameOn()) { if (MC.page) MC.wiz = null; MC.page = false; MC.autoAt = 0; return void mcStop(); }   // Seite oder Match verlassen. Im nächsten gehen sie von selbst wieder an (mcAuto)
  if (document.hidden) return;
  const now = Date.now(); if (MC.tickAt && now - MC.tickAt > 1500) { MC.hand = 9; MC.cams.forEach(c => { c.frAt = now; }); }   // war weg (anderer Tab): unbekannt, ob jemand am Board war
  MC.tickAt = now;
  const L = mcLook(); if (!L.seen) return;
  if (L.big) MC.hand++;
  if (L.moved) {
    MC.quietAt = 0; MC.moved = true; mcDrop(); MC.busyAt = L.big || !MC.busyAt ? now : MC.busyAt;
    if (MC.ready && now - MC.busyAt > 12000 && !MC.told) { MC.told = true; toast('Das Kamerabild ist sehr unruhig – flimmert das Licht oder wackelt der Ring?'); }
    return;
  }
  if (!MC.quietAt) MC.quietAt = now;
  const calm = now - MC.quietAt; if (calm > 300) MC.busyAt = 0;
  if (!MC.ready && !MC.calib && !MC.ask && !(MC.page && MC.wiz) && MC.moved && calm > 1500 && now - MC.failAt > 6000) return void mcSetup().then(R => { if (MC.page && R) R.ok ? mcReady() : mcTuned(R); });   // Einlesen hat nicht geklappt, danach hat sich etwas getan (Licht an, Darts raus): nochmal
  if (!MC.ready || MC.busy) return;
  mcLate();
  if (!MC.moved && !MC.shots && !L.diff && !(MC.again && now >= MC.again)) {
    // nach dem Ziehen steckt noch ein vergessener Dart, und seit Sekunden rührt sich nichts: er gehört ab jetzt zum Board
    if (MC.takeout && MC.st === 'pull' && calm > 2600 && !MC.again) { MC.takeout = 0; MC.busy = true; const gen = MC.gen; mcAsk({ do: 'resume' }).then(() => { if (gen === MC.gen) { MC.busy = false; mcState('ready'); } }); }
    else if (!MC.again) mcState(MC.takeout ? 'pull' : 'ready');
    return;
  }
  // ruhig, und etwas ist vielleicht anders: ein paar scharfe Bilder sammeln, dann auswerten
  if (L.q < 1) return;
  const need = MC.tries ? 5 : 3; if (!MC.shots) MC.shots = MC.act.map(() => []);
  MC.act.forEach((c, i) => { if (c.nw && !c.dead && MC.shots[i].length < need) { const b = mcGrab(c); if (b) MC.shots[i].push(b); } });
  if (MC.act.every((c, i) => c.dead || MC.shots[i].length >= need)) { const I = MC.shots; mcDrop(); mcEvaluate(I); }
}
async function mcEvaluate(imgs) {
  const gen = MC.gen, A = MC.act, hand = MC.hand >= 3, now = A.map(c => c.prev);
  Object.assign(MC, { busy: true, moved: false, again: 0, hand: 0 }); if (MC.st === 'ready') mcState('calc');
  const R = await mcAsk({ do: 'step', imgs: imgs.map(L => L.length ? L : null), size: A.map(c => [c.vw, c.vh]), info: { hand } }, imgs.flat());
  if (gen !== MC.gen) return;
  A.forEach((c, i) => { c.ref = now[i]; });
  if (R.err) { console.warn('Auswertung', R.err); camPackEv({ step: { err: R.err } }); if (++MC.tries < 3) MC.again = Date.now() + 300; else { MC.tries = 0; MC.busy = false; mcSetup(); return; } MC.busy = false; return; }
  try { await mcResult(R, hand); } catch (e) { console.warn('Kamera-Ergebnis', e); if (typeof onAppError === 'function') onAppError({ m: 'Kamera: ' + (e && e.message || e), s: String(e && e.stack || '').split('\n')[1] || '' }); }   // ein Fehler im Spiel darf die Kameras nicht anhalten
  if (gen === MC.gen) MC.busy = false;
}
/* Ergebnis ans Spiel geben. ev: dart = neue Darts · pull = Darts werden gezogen · empty = Board leer · fell = Dart herausgefallen ·
   hand = etwas verdeckt das Board · unclear = nochmal schauen · same = nichts passiert */
async function mcResult(R, hand) {
  const now = Date.now(), gen = MC.gen, out = R.out.map(d => d.id); MC.nd = R.n;
  camPackEv({ step: { ev: R.ev, more: R.more ? 1 : 0, hand: hand ? 1 : 0, n: R.n, add: R.add.map(mcNote), out: out.length, sh: R.sh.map(v => +v.toFixed(1)), nB: R.nB.map(v => +(v * 100).toFixed(2)), left: R.left && R.left.map(v => +(v * 100).toFixed(2)), half: R.half, ms: R.ms } });
  if (R.shape) { MC.shape = R.shape; mcSave(); }
  if (R.x) { for (const i in R.x) { const c = MC.act[i]; c.calRec.x = R.x[i].map(v => +v.toPrecision(8)); c.calRec.vw = c.vw; c.calRec.vh = c.vh; c.x = R.x[i]; c.cam = rvCam(c.x, c.vw, c.vh); } mcSave(); }   // Kamera hat sich etwas verschoben: Netz sitzt wieder
  if (out.length) MC.darts = MC.darts.filter(d => !out.includes(d.id));
  if (R.ev !== 'hand') { MC.handAt = 0; } else { MC.hand = 9; MC.handAt = MC.handAt || now; MC.again = now + 600; }
  if (R.emptied && !hand && out.length === 1 && !mcFull()) camEvent({ fell: true, ids: out });   // der einzige Dart ist ohne Hand am Board verschwunden: herausgefallen
  else if (R.emptied) { MC.darts = []; MC.late = []; camEvent({ reset: true, ids: out }); }
  else if (out.length && R.ev === 'pull') camEvent({ pulled: true, ids: out });
  else if (out.length) camEvent({ fell: true, ids: out });
  if (R.ev === 'pull') MC.takeout = now;
  if (R.ev === 'empty') { MC.takeout = 0; MC.darts = []; CAMPACK.still = []; if (R.emptied || R.healed) camPackShot('leer'); if (R.healed) toast('Beim Start steckten noch Darts – das leere Board ist jetzt eingelesen'); }
  if (R.ev === 'dart') { MC.takeout = 0; for (const d of R.add) mcHit(d); }
  if (R.ev === 'same' && !hand && !MC.takeout && !mcFull()) camStill(camPackSet('gleich'));
  const open = R.ev === 'unclear' || R.more;   // more = zu den gemeldeten Darts bleibt noch etwas übrig, vielleicht ein zweiter
  if (open && !MC.moved) {
    if (++MC.tries < 3) MC.again = now + 200;
    else {   // auch mit neuen Bildern nicht eindeutig: beste Vermutung als „bitte prüfen“ eintragen
      MC.tries = 0; camStill(camPackShot('unklar')); const T = await mcAsk({ do: 'take' }); if (gen !== MC.gen) return; MC.nd = T.n;
      if (T.dart) mcHit(T.dart, true); else if ((R.left || R.nB).some(v => v > .002)) toast('Kamera: Dart nicht erkannt – bitte eintippen');
    }
  } else if (!open) MC.tries = 0;
  if (MC.handAt && now - MC.handAt > 12000 && now - MC.stuck > 30000) {   // seit einer Weile sieht alles anders aus: Kamera verschoben, Licht aus …
    MC.stuck = now; if (!MC.nd) { setTimeout(() => mcSetup(), 0); return; } toast('Das Kamerabild hat sich stark verändert – Darts ziehen, dann Kamera-Knopf → „Board ist leer“');
  }
  mcState(R.ev === 'hand' ? 'hand' : MC.again ? 'calc' : MC.takeout ? 'pull' : 'ready'); mcDraw();
  if (R.ev === 'empty') mcTakeBack();
}
const mcNote = d => ({ d: segLabel(d.seg), at: camRound([d.x, d.y]), p: +d.p.toFixed(2), alt: d.alt ? segLabel(d.alt) : null, mm: +d.mm.toFixed(1), ok: d.ok, s: +d.s.toFixed(2), sd: [+d.sx.toFixed(2), +d.sy.toFixed(2)] });
function mcHit(d, weak) {
  MC.darts.push(d); MC.miss = null; const unsure = !!weak || d.p < .8;
  camEvent({ dart: { m: d.seg.m, n: d.seg.n }, board: [d.x, d.y], unsure, alt: d.alt && (unsure || d.p < .93) ? { m: d.alt.m, n: d.alt.n } : null, cams: d.ok, id: d.id });
}
// Darts, die flogen, während noch der Gegner dran war (Bot wirft noch, Dialog offen), jetzt eintragen – falls sie noch stecken
function mcLate() {
  if (!MC.late.length || typeof isHumanTurn !== 'function' || !isHumanTurn()) return;
  const L = MC.late.filter(e => Date.now() - e.t < 30000 && MC.darts.some(d => d.id === e.ev.id)); MC.late = [];
  for (const e of L) camToMatch(e.ev);
}

/* ---------- Seite: Ring-Kameras einrichten ---------- */
async function mcPage() {
  camLinkClose(); if (CAM.on) camStop();
  CAM.page = true; MC.page = true; CAM.visit = []; CAM.calibrating = false;
  show(`<div class="page cam-page mc-page" data-run="0">
    <div class="pagehead"><button class="iconbtn" onclick="mcLeave()">${ic('back')}</button><div class="t"><span class="kicker">Beta</span><h1>Ring-Kameras</h1></div><span class="mc-st" data-st="off"></span></div>
    <div id="mc-wiz"></div>
    <div class="mc-grid" id="mc-grid"></div>
    <div class="cam-info" id="cam-info">Kameras werden gestartet …</div>
    <div class="cam-darts need" id="cam-darts"></div>
    <div class="cam-act need">
      <button class="btn" onclick="camAutoCal()">${ic('target', 16)} Automatisch kalibrieren</button>
      <button class="btn ghost" onclick="camClear()">Board ist leer</button>
    </div>
    <div class="cam-act need">
      <button class="btn ghost" onclick="camRotate()">Netz drehen</button>
      <button class="btn ghost" onclick="mcWizStart()">${ic('list', 16)} Einrichtungs-Assistent</button>
    </div>
    <div class="cam-act">
      <button class="btn ghost" onclick="mcChoose()">Kameras wählen</button>
      <button class="btn ghost" onclick="camPackSave()">${ic('dl', 16)} Testpaket speichern</button>
    </div>
    <p class="small mut cam-help">Für Kamera-Ringe mit drei USB-Kameras (z. B. selbst gedruckt oder fertig gekauft), angesteckt an diesen PC. Gleichmäßiges Licht (LED-Ring) hilft sehr. Beim Start muss das Board leer sein: Die App misst dann jeden Draht nach und stellt die Kameras von selbst genau ein, auch die 20 findet sie allein. Danach rechnen alle Kameras gemeinsam, wo ein Dart steckt. Im Match gehen die Kameras von selbst an, aus- und einschalten geht mit dem Kamera-Knopf oben. Andere Programme mit Kamera (zum Beispiel Autodarts) musst du vorher beenden – die Kameras kann immer nur eines benutzen. Die Bilder bleiben auf diesem PC. Wird ein Dart falsch erkannt: im Match antippen und berichtigen. Die Bilder dieses Wurfs hebt die App dann auf (nur auf diesem PC, höchstens acht Würfe), und „Testpaket speichern“ legt sie in eine Datei – damit lässt sich die Erkennung nachbessern.</p>
  </div>`);
  camPageSlots();
  if (!camSupported()) return camPageInfo('Dieser Browser erlaubt hier keine Kamera.');
  const first = !mcHas();
  if (!(await mcUp())) return;
  mcTiles(); camRun(); mcState('cal');
  if (first || MC.wiz) { mcState('off'); return mcWizStart(); }   // beim ersten Mal führt der Assistent durch alles
  camPageInfo('Kameras stellen sich ein – das Board muss leer sein …');
  const R = await mcSetup(); if (!R) return;
  if (!R.ok) return mcTuned(R);
  mcReady();
}
// Kameras sind eingestellt: Genauigkeit zeigen und sagen, wenn eine fehlt
function mcReady() {
  const no = mcGone();
  camPageInfo(no ? `<p class="wiz-warn">${no}</p>Mit den anderen geht es trotzdem – wirf einen Dart.<br><button class="btn ghost sm" onclick="mcPage()">Kameras neu starten</button>` : `Bereit – wirf einen Dart<br><small class="mut">${mcMM()}</small>`);
}
function mcLeave() { mcStop(); MC.page = false; MC.wiz = null; CAM.page = false; camPage(true); }
function mcTiles() {
  const grid = document.getElementById('mc-grid'); if (!grid) return;
  grid.innerHTML = MC.cams.map((c, i) => `<div class="mc-tile" data-i="${i}" onclick="mcTap20(event, ${i})" style="aspect-ratio:${c.vw}/${c.vh}"><canvas class="mc-ov"></canvas><span class="mc-lab">Kamera ${mcNr(c)}</span></div>`).join('');
  MC.cams.forEach((c, i) => { const t = grid.querySelector(`.mc-tile[data-i="${i}"]`); if (t && c.video) { t.prepend(c.video); c.video.play().catch(() => { }); } });
  setTimeout(mcDraw, 50);
}
function mcChoose() {
  const devs = MC.devs || [], cm = APP.settings.camMulti || {}, on = MC.on ? MC.cams.map(c => c.id) : (cm.cams || []).map(c => c.id);
  if (!devs.length) return toast('Noch keine Kamera gefunden');
  if (MC.up) mcStop();   // solange man wählt, nicht weiter probieren
  camPageInfo(`<div class="mc-pick">${devs.map((d, i) => `<label><input type="checkbox" value="${esc(d.deviceId)}" ${on.includes(d.deviceId) ? 'checked' : ''}> ${i + 1}. ${esc(d.label || 'Kamera')}</label>`).join('')}
    <div class="cam-act"><button class="btn" onclick="mcChosen()">Übernehmen</button><button class="btn ghost" onclick="mcPage()">Zurück</button></div></div>`);
}
async function mcChosen() {
  const ids = [...document.querySelectorAll('.mc-pick input:checked')].map(x => x.value).slice(0, 3);
  if (!ids.length) return toast('Mindestens eine Kamera wählen.');
  const old = APP.settings.camMulti || {};
  APP.settings.camMulti = { ...old, aligned: false, picked: true, cams: ids.map(id => ({ id, label: '', cal: ((old.cams || []).find(c => c.id === id) || {}).cal || null })) };
  saveApp(); mcPage();
}
// Netz mit den nachgemessenen Drähten, erkannte Darts mit ihrer Achse
function mcNet(g, c, k) {
  const cam = c.cam || (c.tmp && rvCam(c.tmp, c.vw, c.vh)); if (!cam) return null;
  const o = [0, 0, 0], B = rvBoard(c.cam ? MC.g : null), P = (x, y, mm = 0) => { rvPr(cam, x, y, -mm / 170, o); return o[2] > .05 ? [o[0] * k, o[1] * k] : null; };
  const line = L => { let on = false; for (const p of L) { if (!p) { on = false; continue; } on ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); on = true; } };
  const path = () => {
    g.beginPath(); for (const r of [RV_OBULL, ...B.r]) line(Array.from({ length: 121 }, (_, a) => P(r * Math.cos(a * Math.PI / 60), r * Math.sin(a * Math.PI / 60))));
    for (let i = 0; i < 20; i++) { const t = (i * 18 - 81) * Math.PI / 180, q = B.a[i], a = Math.cos(t), b = Math.sin(t); line([RV_OBULL, .3, .5, .7, .85, 1].map(r => P(r * a - q * b, r * b + q * a))); }
  };
  path(); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke(); path(); g.lineWidth = 1.5; g.strokeStyle = '#4dffa0'; g.stroke();
  const t = P(0, -1.12); if (t) { g.fillStyle = '#50e68c'; g.font = 'bold 26px system-ui'; g.textAlign = 'center'; g.fillText('20', t[0], t[1]); }
  return P;
}
function mcPaint(cv, c, img) {
  const W = cv.width, H = cv.height, g = cv.getContext('2d'); g.clearRect(0, 0, W, H); if (img && c.cap) g.drawImage(c.cap, 0, 0, W, H);
  const P = mcNet(g, c, W / c.vw); if (!P) return;
  for (const d of MC.darts) {
    const a = P(d.g[0], d.g[1]), b = P(d.g[0] + d.g[2] * 80 / 170, d.g[1] + d.g[3] * 80 / 170, 80); if (!a) continue;
    if (b) { g.strokeStyle = 'rgba(40,220,255,.95)'; g.lineWidth = 3; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    g.fillStyle = d.p < .8 ? '#ffb020' : '#ff3d2e'; g.beginPath(); g.arc(a[0], a[1], 5, 0, 7); g.fill();
    const s = segLabel(d.seg); g.font = 'bold 26px system-ui'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(s, a[0], a[1] + 30); g.fillStyle = '#fff'; g.fillText(s, a[0], a[1] + 30);
  }
}
function mcDraw() {
  if (!MC.on) return;
  if (MC.page) mcWizUpdate();
  document.querySelectorAll('.mc-tile').forEach(t => {
    const c = MC.cams[+t.dataset.i], cv = t.querySelector('canvas'); if (!c || !cv) return;
    cv.width = Math.round(t.clientWidth * 2); cv.height = Math.round(t.clientHeight * 2); if (cv.width) mcPaint(cv, c, t.classList.contains('still'));
  });
}
if (typeof addEventListener === 'function') addEventListener('resize', () => { if (MC.on) mcDraw(); });
/* Kamera-Fenster im Spiel (Kamera-Knopf oder Leiste): was die Kameras gesehen haben, neu einlesen, neu starten, ausschalten.
   Laufen sie noch nicht, steht hier, woran es liegt und was zu tun ist */
function mcMenu() {
  if (MC.up) return modal(`<span class="kicker">Ring-Kameras</span><div id="mc-upbox" class="cam-info">${mcUpHTML()}</div><div class="cam-act"><button class="btn ghost" onclick="closeModal();camOff()">Ohne Kameras spielen</button><button class="btn ghost" onclick="closeModal()">Schließen</button></div>`);
  if (!MC.on) return;
  const no = MC.ready ? mcGone() : '';
  modal(`<span class="kicker">Ring-Kameras</span><h2><span class="mc-st" data-st="${MC.st}">${MC_TXT[MC.st] || ''}</span></h2>
    <div class="mc-grid mc-mini">${MC.cams.map((c, i) => `<div class="mc-tile still" data-i="${i}" style="aspect-ratio:${c.vw}/${c.vh}"><canvas></canvas><span class="mc-lab">${mcNr(c)}</span></div>`).join('')}</div>
    ${no ? `<p class="wiz-warn">${no}</p>` : ''}
    <p class="mut small nomt">${MC.st === 'bad' ? 'Die App findet das Board in den Bildern nicht. Alle Darts raus, Licht an, keine Hand im Bild – dann auf „Board ist leer“ tippen.' : MC.st === 'ask' ? 'Die App konnte die 20 nicht sicher finden. Das stellst du einmal ein, das Spiel wird dafür pausiert.' : 'So haben die Kameras den letzten Stand gesehen. Ein falscher Dart lässt sich im Match antippen und korrigieren.'}</p>
    <div class="cam-act">${MC.st === 'ask' ? '<button class="btn" onclick="mcGoNew()">Jetzt einrichten</button>' : '<button class="btn" onclick="closeModal();mcAgain()">Board ist leer</button>'}<button class="btn ghost" onclick="closeModal();camPackSave()">Testpaket speichern</button></div>
    <div class="cam-act"><button class="btn ghost" onclick="closeModal();mcMatch()">Kameras neu starten</button><button class="btn ghost" onclick="closeModal();camOff()">Kameras ausschalten</button></div>
    <div class="cam-act one"><button class="btn ghost" onclick="closeModal()">Weiterspielen</button></div>`);
  setTimeout(mcDraw, 30);
}
async function mcAgain() {
  toast('Lese das leere Board neu ein …'); const R = await mcSetup(); if (!R) return;
  toast(R.ok ? 'Kameras bereit' : 'Board nicht gefunden – ist es leer und gut beleuchtet?');
}

/* =========================================================
   Testpaket: die letzten Kamerabilder (leeres Board und nach jedem Dart, in voller Auflösung), die Kalibrierung
   und was die Erkennung gesehen hat – als eine Datei. Damit lässt sich ein falsch erkannter Dart genau nachstellen.
   Korrigierst du bei laufenden Ring-Kameras einen Dart, werden die Bilder davor und danach aufgehoben (höchstens acht
   Würfe), bis das Testpaket gespeichert ist. Die Bilder bleiben auf dem Gerät, bis du die Datei selbst weitergibst.
   ========================================================= */
const CAMPACK = { shots: [], ev: [], timer: 0, fix: [], db: null, still: [] };   // still = Bilder dieser Aufnahme, auf denen nichts Neues gefunden wurde
function camPackVideos() {
  if (MC.on) return MC.cams.map((c, i) => ({ label: c.label || 'Kamera ' + (i + 1), v: c.video, cap: c.cap, w: c.vw, h: c.vh, cal: c.calRec || null }));
  if (CAM.on && CAM.video) return [{ label: CAMLINK.role === 'view' ? 'Handy (Bild am PC)' : 'Handy', v: CAM.video, w: CAM.video.videoWidth, h: CAM.video.videoHeight, cal: APP.settings.camCal ? { pts: APP.settings.camCal } : null }];
  return [];
}
function camPackShot(kind, info) {
  const vids = camPackVideos(); if (!vids.length) return null;
  const last = CAMPACK.shots[CAMPACK.shots.length - 1];
  if (last && last.kind === kind && kind === 'dart' && Date.now() - last.t < 400) { (last.darts = last.darts || []).push(info); return last; }   // zwei Darts im selben Bild
  return camPackAdd(camPackSet(kind, info, vids));
}
function camPackSet(kind, info, vids = camPackVideos()) {
  return { t: Date.now(), kind, darts: info ? [info] : [], img: vids.map(x => {
    let c = x.cap;   // Ring-Kameras: genau das Bild, das ausgewertet wurde
    if (!c) { const v = x.v; if (!v || !v.videoWidth) return Promise.resolve(null); c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); }
    return new Promise(r => c.toBlob(r, 'image/jpeg', .86));
  }) };
}
function camPackAdd(set) {
  CAMPACK.shots.push(set); CAMPACK.shots.sort((a, b) => a.t - b.t);
  // höchstens 9 Bildsätze; das letzte Bild vom leeren Board bleibt immer drin
  while (CAMPACK.shots.length > 9) {
    const keep = [...CAMPACK.shots].reverse().find(x => x.kind === 'leer');
    const k = CAMPACK.shots.findIndex(x => x !== keep); CAMPACK.shots.splice(k, 1);
  }
  return set;
}
// Es hat sich etwas bewegt, aber kein neuer Dart: Bild merken, falls sich beim Ziehen zeigt, dass einer fehlt
function camStill(set) { const L = CAMPACK.still; if (set) L.push(set); if (L.length > 3) L.splice(1, 1); }
function camPackLater(kind, ms) { clearTimeout(CAMPACK.timer); CAMPACK.timer = setTimeout(() => camPackShot(kind), ms); }
function camPackEv(ev) {
  if (typeof trail === 'function' && !ev.step) trail('kamera', ev.dart ? segLabel(ev.dart) + (ev.unsure ? ' (unsicher)' : '') : ev.reset ? 'Board leer' : ev.fell ? 'Dart gefallen' : ev.fix ? 'korrigiert' : 'Dart gezogen');
  const e = { t: Date.now() };
  if (ev.dart) Object.assign(e, { dart: segLabel(ev.dart), id: ev.id, board: camRound(ev.board), unsure: !!ev.unsure, cams: ev.cams || 1 });
  else if (ev.step) e.step = ev.step; else if (ev.fix) e.fix = ev.fix;
  else Object.assign(e, { ev: ev.reset ? 'leer' : ev.fell ? 'gefallen' : 'gezogen', ids: ev.ids });
  CAMPACK.ev.push(e); if (CAMPACK.ev.length > 240) CAMPACK.ev.shift();
}
// kleine eigene Datenbank nur für die aufgehobenen Bilder (ohne Datenbank bleiben sie im Arbeitsspeicher)
function camFixDb() {
  return CAMPACK.db || (CAMPACK.db = new Promise(res => {
    try { const r = indexedDB.open('dartsKamera', 1); r.onupgradeneeded = () => r.result.createObjectStore('fix', { keyPath: 't' }); r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => res(null); } catch (e) { res(null); }
  }));
}
async function camFixList() {
  const db = await camFixDb(); if (!db) return CAMPACK.fix;
  return new Promise(res => { try { const q = db.transaction('fix').objectStore('fix').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => res(CAMPACK.fix); } catch (e) { res(CAMPACK.fix); } });
}
async function camFixPut(r) {
  CAMPACK.fix.push(r); if (CAMPACK.fix.length > 8) CAMPACK.fix.shift();
  const old = await camFixList(), db = await camFixDb(); if (!db) return;
  try { const s = db.transaction('fix', 'readwrite').objectStore('fix'); s.put(r); old.map(o => o.t).sort((a, b) => a - b).slice(0, Math.max(0, old.length - 7)).forEach(t => s.delete(t)); } catch (e) { console.warn('Kamera-Bilder', e); }
}
async function camFixClear() { CAMPACK.fix = []; const db = await camFixDb(); if (db) try { db.transaction('fix', 'readwrite').objectStore('fix').clear(); } catch (e) { } }
/* Ein Kamera-Dart wurde von Hand berichtigt. was = der eingetragene Dart (null = die Kamera hat ihn nicht gemeldet),
   now = der richtige (null = den Dart gab es gar nicht). Hebt die Bilder davor und danach auf. */
async function camNoteFix(was, now) {
  if (!MC.on || !MC.ready) return;
  const S0 = CAMPACK.shots, k = was && was.cam ? S0.findIndex(s => s.darts.some(d => d && d.id === was.cam)) : -1, lab = d => d ? (d.m ? segLabel(d) : '0') : null;
  camPackEv({ fix: { id: was && was.cam, was: lab(was), now: lab(now) } });
  const miss = was ? null : MC.miss; if (!was) MC.miss = null; let A, B;
  if (k >= 0) { A = S0[k]; B = S0[k - 1]; }
  else if (was) return;
  else if (miss) { A = miss[miss.length - 1] || S0.filter(s => s.kind === 'dart').pop(); const t = (miss[0] || A || {}).t; B = S0.filter(s => s.t < t).pop(); }   // erst nach dem Ziehen nachgetragen: die Bilder von damals
  else { B = S0[S0.length - 1]; A = camPackShot('getippt', { dart: lab(now) }); }
  if (!A) return;
  const img = async s => s ? Promise.all(s.img) : null, E = B && B.kind !== 'leer' ? S0.filter(s => s.kind === 'leer' && s.t < B.t).pop() : null;   // leeres Board dazu: so lassen sich auch angestoßene Darts nachstellen
  camFixPut({ t: Date.now(), build: typeof APP_BUILD !== 'undefined' ? APP_BUILD : null, was: lab(was), now: lab(now), at: now && now.b ? now.b : null, id: was && was.cam, dart: k >= 0 ? A.darts.find(d => d.id === was.cam) : null,
    ev: CAMPACK.ev.slice(-16), cams: MC.cams.map(c => ({ label: c.label, w: c.vw, h: c.vh, x: c.x || null })), g: MC.g, shape: MC.shape, empty: await img(E), before: await img(B), after: await img(A) });
}
// Von Hand getippt, obwohl die Ring-Kameras laufen: der Dart wurde offenbar nicht erkannt
function camTyped(d) { if (MC.on && MC.ready && !CAM.tap && !MC.page && d.m) camNoteFix(null, d); }
const camBlobURL = b => b ? new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(null); f.readAsDataURL(b); }) : Promise.resolve(null);
async function camPackSave() {
  const vids = camPackVideos(), fix = await camFixList();
  if (!vids.length && !CAMPACK.shots.length && !fix.length) return toast('Noch keine Kamerabilder da – sie entstehen, sobald die Kameras laufen');
  toast('Testpaket wird erstellt …');
  camPackShot('jetzt');
  const shots = [], F = [], urls = L => L ? Promise.all(L.map(camBlobURL)) : null;
  for (const x of CAMPACK.shots) shots.push({ t: x.t, kind: x.kind, darts: x.darts, img: await urls(await Promise.all(x.img)) });
  for (const x of fix) F.push({ ...x, empty: await urls(x.empty), before: await urls(x.before), after: await urls(x.after) });
  const now = new Date(), hm = String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
  const pkg = { app: 'darts-kamera-test', v: 2, build: typeof APP_BUILD !== 'undefined' ? APP_BUILD : null, at: now.toISOString(),
    mode: MC.on ? 'ring' : CAMLINK.role === 'view' ? 'handy-am-pc' : 'handy',
    cams: vids.map(x => ({ label: x.label, w: x.w, h: x.h, cal: x.cal })), aligned: MC.on ? !!MC.aligned : null, g: MC.on ? MC.g : null, shape: MC.on ? MC.shape : null,
    starts: MC.starts, events: CAMPACK.ev, shots, fix: F };
  const r = await shareFile(`darts-kamera-test-${ymd()}-${hm}.json`, JSON.stringify(pkg), 'Kamera-Testpaket');
  if (r === 'download') toast('Testpaket gespeichert<small>Die Datei bleibt bei dir, bis du sie weitergibst</small>');
  else if (r === 'shared') toast('Testpaket übergeben');
  if (r === 'download' || r === 'shared') camFixClear();   // jetzt in der Datei: die aufgehobenen Bilder braucht es nicht mehr
}

/* =========================================================
   Einrichtungs-Assistent für den Kamera-Ring: Kameras prüfen (Licht, Schärfe, Auflösung) → kalibrieren →
   20 prüfen → Testwurf. Jeder Schritt sagt, was zu tun ist und was bei Problemen hilft.
   ========================================================= */
const MC_WIZ = ['Kameras', 'Kalibrieren', 'Die 20', 'Testwurf'];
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
  if (!MC.on) return mcPage();
  MC.wiz = { step: 0, q: MC.cams.map(mcQuality), t: Date.now() }; camPageInfo('');
  mcWizRender();
}
function mcWizGo(step) { if (!MC.wiz) return; MC.wiz.step = step; MC.wiz.t = Date.now(); if (step === 3) { CAM.visit = []; camPageSlots(); } mcWizRender(); }
function mcWizClose() { MC.wiz = null; const e = document.getElementById('mc-wiz'); if (e) e.innerHTML = ''; camPageInfo(MC.ready ? 'Bereit – wirf einen Dart' : 'Noch nicht eingerichtet. Mach das Board leer und tippe auf „Automatisch kalibrieren“.'); }
// nach jeder Erkennung: ist der aktuelle Schritt geschafft?
function mcWizUpdate() {
  const W = MC.wiz; if (!W) return;
  if (W.step === 3 && CAM.visit.length >= 3 && !W.asked) { W.asked = true; mcWizRender(); }
}
async function mcWizCal() {
  if (!MC.wiz) return;
  MC.wiz.res = null; MC.wiz.tried = true; const go = mcCalAuto(); mcWizRender();
  const R = await go; if (!MC.wiz || !R) return;
  MC.wiz.res = R; if (R.ok || R.ask) mcWizGo(2); else mcWizRender();
}
const mcNeed20 = () => MC.cams.some(c => c.tmp && !mcAl(c));   // noch nicht in jedem Bild auf die 20 getippt
function mcWizRender() {
  const el = document.getElementById('mc-wiz'), W = MC.wiz; if (!el || !W) return;
  const steps = `<div class="wiz-steps">${MC_WIZ.map((t, k) => `<span class="${k < W.step ? 'done' : k === W.step ? 'on' : ''}"><i>${k < W.step ? ic('check', 12) : k + 1}</i>${t}</span>`).join('')}</div>`;
  let body = '', acts = '';
  if (W.step === 0) {
    const q = W.q || [];
    body = `<b>${MC.cams.length} Kamera${MC.cams.length === 1 ? '' : 's'} gefunden</b>${MC.fail.length ? `<p class="wiz-warn">${mcFailText()}</p>` : MC.cams.length < 3 ? '<p class="wiz-warn">Ein Ring hat meist drei Kameras – sind alle eingesteckt? Mit zwei geht es auch, aber verdeckte Spitzen werden seltener erkannt.</p>' : ''}
      <div class="wiz-q">${MC.cams.map((c, i) => { const x = q[i]; return `<div><b>Kamera ${mcNr(c)}</b><small>${esc(c.label || '')}${x ? ` · ${x.res}` : ''}</small>${!x ? '<em class="warn">kein Bild</em>' : x.tips.length ? x.tips.map(t => `<em class="warn">${esc(t)}</em>`).join('') : '<em class="ok">Bild gut</em>'}</div>`; }).join('')}</div>
      <p class="small mut">Siehst du in jedem Bild unten das ganze Board? Die Kameras sollen flach übers Board schauen, rundherum verteilt.</p>`;
    acts = `<button class="btn ghost" onclick="mcPage()">Kameras neu starten</button><button class="btn" onclick="mcWizGo(1)">Weiter</button>`;
  } else if (W.step === 1) {
    const bad = W.res && W.res.lost ? W.res.lost.map(mcNr) : [];
    body = `<b>Board leer machen und kalibrieren</b><p class="small">Alle Darts raus, Licht an, keine Hand im Bild. Die App misst jeden Draht nach, rechnet die Linsen-Verzerrung heraus und sucht die 20 selbst. Das dauert ein paar Sekunden.</p>
      ${W.res && !W.res.ok ? `<p class="wiz-warn">${bad.length ? `Nicht gefunden: Kamera ${bad.join(', ')}. ` : ''}Sieht jede Kamera das ganze Board (auch die Doppel-Ringe hinten)? Ist das Bild hell genug? Kein Dart, keine Hand im Bild?</p>` : ''}`;
    acts = `<button class="btn" onclick="mcWizCal()" ${MC.calib ? 'disabled' : ''}>${ic('target', 16)} ${MC.calib ? 'Kalibriere …' : W.tried ? 'Nochmal kalibrieren' : 'Kalibrieren'}</button>`;
  } else if (W.step === 2 && mcNeed20()) {
    body = `<b>Wo ist die 20?</b><p class="small">Die App konnte die 20 nicht sicher finden. Tippe in <b>jedem</b> Kamerabild auf ein Feld der echten 20.</p><p class="small mut">${MC.cams.filter(c => c.tmp).map(c => `Kamera ${mcNr(c)}: ${mcAl(c) ? 'erledigt' : 'bitte antippen'}`).join(' · ')}</p>`;
    acts = `<button class="btn ghost" onclick="mcWizGo(1)">Zurück</button>`;
  } else if (W.step === 2) {
    const bad = MC.cams.filter(c => !c.x).map(mcNr);
    body = `<b>Steht die grüne „20“ an der echten 20?</b><p class="small">Schau in ein Kamerabild: Die grüne Zahl muss über der 20 deines Boards stehen und das Netz genau auf den Drähten liegen. Steht die 20 falsch: <b>tippe im Kamerabild auf die echte 20</b> – die App dreht das Netz passend.</p>${bad.length ? `<p class="wiz-warn">Ohne Kamera ${bad.join(', ')} – dort wurde das Board nicht gefunden.</p>` : ''}`;
    acts = `<button class="btn ghost" onclick="mcWizGo(1)">Nochmal kalibrieren</button><button class="btn" onclick="mcWizGo(3)">Ja, passt</button>`;
  } else if (W.step === 3) {
    const v = CAM.visit;
    body = `<b>Testwurf: drei Darts</b><p class="small">Wirf drei Darts und vergleiche die erkannten Felder mit deinem Board. Danach Darts ziehen.</p>
      ${v.length >= 3 ? `<p class="wiz-q1">Erkannt: <b>${v.map(d => d.m ? segLabel(d) : '0').join(' · ')}</b> – stimmt das?</p>` : `<p class="small mut">Erkannt: ${v.length} von 3</p>`}`;
    acts = v.length >= 3 ? `<button class="btn ghost" onclick="camPackSave()">${ic('dl', 16)} Nein – Testpaket speichern</button><button class="btn" onclick="mcWizDone()">Ja – fertig</button>` : `<button class="btn ghost" onclick="mcWizDone()">Überspringen</button>`;
  }
  el.innerHTML = `<div class="wiz">${steps}<div class="wiz-body">${body}</div><div class="cam-act">${acts}</div><button class="wiz-x" onclick="mcWizClose()" title="Assistent schließen">${ic('close', 16)}</button></div>`;
}
function mcWizDone() {
  mcWizClose();
  APP.settings.camAuto = true; saveApp();
  camPageInfo('<b>Fertig eingerichtet.</b> Im Match, in Cricket, den Partyspielen und im Training gehen die Kameras jetzt von selbst an, aus- und einschalten geht mit dem Kamera-Knopf oben. Die Aufnahme zählt, sobald du die Darts ziehst.');
}
/* Tipp ins Kamerabild auf die echte 20. Das Farbmuster wiederholt sich alle 36°, darum kann nur um Vielfache davon gedreht sein.
   Schon eingestellt: alle Netze gemeinsam drehen. Die 20 war nicht zu finden: nur das Netz dieser Kamera. */
async function mcTap20(e, i) {
  const c = MC.cams[i], need = mcNeed20(); if (!c || MC.calib || !(need || (MC.wiz && MC.wiz.step === 2))) return;
  const r = e.currentTarget.getBoundingClientRect(), p = need ? c.tmp : c.x; if (!p) return;
  const b = rvOnBoard(rvCam(p, c.vw, c.vh), (e.clientX - r.left) / r.width * c.vw, (e.clientY - r.top) / r.height * c.vh), d = b ? Math.hypot(b[0], b[1]) : 9;
  if (d < .12 || d > 1.45) return camPageInfo('Tippe auf ein Feld der 20 (nicht aufs Bull und nicht neben das Board).');
  const deg = -36 * Math.round(Math.atan2(b[0], -b[1]) * 180 / Math.PI / 36);
  if (!deg && !need) return camPageInfo('Die 20 sitzt schon richtig.');
  camPageInfo('Einen Moment …'); const R = await mcTurn(deg, need ? [c] : MC.cams); mcWizRender();
  if (!R) return camPageInfo('Jetzt im nächsten Kamerabild auf die 20 tippen.');
  camPageInfo(R.ok ? 'Gedreht – die grüne „20“ sitzt jetzt an der echten 20.' : 'Das hat nicht geklappt. Ist das Board leer und gut beleuchtet?');
}

// Kamera-Zustand für den Fehlerbericht (ohne Bilder)
function camDiag() {
  const st = APP.settings || {}, cm = st.camMulti || {};
  return {
    an: !!(CAM.on || MC.on), modus: MC.on ? 'Ring' : CAMLINK.role ? 'Handy→PC (' + CAMLINK.role + ')' : CAM.on ? 'Handy' : 'aus',
    handyKalibriert: !!st.camCal, ring: (cm.cams || []).map((c, i) => ({ cam: i + 1, name: c.label || '', kalibriert: !!c.cal, ausgerichtet: !!(c.cal && c.cal.al), fein: !!(c.cal && c.cal.x), mm: c.cal ? c.cal.mm : null, kanten: c.cal ? c.cal.n : null })), fehler: MC.fail.map(f => `Kamera ${f.nr}: ${f.msg || f.err}`), starts: MC.starts,
    laufend: MC.on ? MC.cams.map((c, i) => ({ cam: i + 1, aufloesung: `${c.vw}×${c.vh}`, kalibriert: !!c.x, getrennt: !!c.dead })) : CAM.on ? [{ aufloesung: `${CAM.vw || 0}×${CAM.vh || 0}` }] : [],
    zustand: MC.on ? MC.st : null, darts: MC.darts.length, dartForm: MC.shape ? MC.shape.n : 0, faden: !!MC.wk, letzte: (CAMPACK.ev || []).slice(-60)
  };
}
