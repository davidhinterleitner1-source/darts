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
function camSetCal(pts) {
  CAM.cal = pts && pts.length === 4 ? pts : null;
  CAM.H = CAM.cal ? camHomog(CAM.cal, CAM_CAL.map(c => c[2])) : null;
  CAM.Hi = CAM.cal ? camHomog(CAM_CAL.map(c => c[2]), CAM.cal) : null;
  CAM.mask = null; CAM.ref = null; CAM.hiRef = null; CAM.onBoard = []; CAM.pose = undefined;
  // nur den Bereich ums Board auswerten – mehr Pixel pro Segment
  CAM.crop = null;
  if (CAM.Hi) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (let a = 0; a < 48; a++) { const t = a / 48 * Math.PI * 2, [x, y] = camMap(CAM.Hi, 1.22 * Math.cos(t), 1.22 * Math.sin(t)); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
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
    const [u, v] = camMap(CAM.H, ...camN(x, y));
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
  if (!CAM.page && (typeof AM === 'undefined' || !AM || !AM.M || !document.querySelector('#app .match'))) { camLinkClose(); return camStop(); }   // Match verlassen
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
    const [bx, by] = camMap(CAM.H, t[0], t[1]);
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
    const sh = camShape(b, W), c = sh.c, [bx, by] = camMap(CAM.H, ...camN(c[0], c[1])), o = Math.hypot(bx, by) < 1.4 ? camOut(bx, by) : null;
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
  const [cx, cy] = camN(mx, my), [bx, by] = CAM.H ? camMap(CAM.H, cx, cy) : [0, 0];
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
  const nc = [c.x + (rx + mx + .5) / A.width * c.w, c.y + (ry + my + .5) / A.height * c.h], bc = camMap(CAM.H, nc[0], nc[1]);
  const out = Math.hypot(bc[0], bc[1]) < 1.4 ? camOut(bc[0], bc[1]) : null;
  if (out && Math.hypot(out[0], out[1]) > 3) { if (ax * out[0] * sx + ay * out[1] * sy < 0) { ax = -ax; ay = -ay; } }
  else {
    const s = proj(P); let lo_ = Infinity, hi_ = -Infinity; for (const v of s) { if (v < lo_) lo_ = v; if (v > hi_) hi_ = v; }
    const band = (hi_ - lo_) * .3; let nLo = 0, nHi = 0; for (const v of s) { if (v < lo_ + band) nLo++; if (v > hi_ - band) nHi++; }
    if (nLo > nHi) { ax = -ax; ay = -ay; }
  }
  // Maßstab an dieser Stelle: Pixel (volle Auflösung) pro Board-Einheit – Barrel- und Drahtbreite skalieren damit
  const toHi = (u, v) => { const [x, y] = camMap(CAM.Hi, u, v); return [(x - c.x) / c.w * A.width, (y - c.y) / c.h * A.height]; };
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
function camEvent(ev) {
  if (CAMLINK.role === 'cam') camLinkSend({ ev: { dart: ev.dart, at: ev.at, board: ev.board, unsure: ev.unsure, reset: ev.reset, pulled: ev.pulled }, dbg: CAM.dbg || null });
  if (ev.reset || ev.pulled) {
    if (ev.reset) { CAM.onBoard = []; CAM.visit = []; }
    if (CAM.page) { camPageInfo(ev.reset ? 'Board geleert – bereit' : 'Dart gezogen'); camPageSlots(); camDraw(); }
    return;
  }
  CAM.last = segLabel(ev.dart);
  if (CAM.page) {
    if (CAM.visit.length >= 3) CAM.visit = [];
    CAM.visit.push({ ...ev.dart, at: ev.at, unsure: ev.unsure });
    sfx('dart'); camPageInfo('Erkannt: ' + (ev.dart.m ? segLabel(ev.dart) : 'daneben') + (ev.unsure ? ' – <b>Spitze verdeckt, bitte prüfen</b>' : ''));
    camPageSlots(); camDraw();
    return;
  }
  camToMatch(ev.dart, ev.unsure);
}
// im Match: als Einzeldart eintragen – du bestätigst mit OK oder korrigierst
function camToMatch(d, unsure) {
  if (typeof AM === 'undefined' || !AM || !AM.M || AM.M.done || typeof isHumanTurn !== 'function' || !isHumanTurn()) return;
  if (!setting('dartInput')) { APP.settings.dartInput = true; AM.dIn = []; inp = ''; }
  if (AM.dIn.length >= 3) return;
  dMult = d.m || 1; dTap(d.m ? d.n : 0);
  toast(`Kamera: ${d.m ? segLabel(d) : 'daneben'}${unsure ? ' – Spitze verdeckt, bitte prüfen' : ''}`);
}
function camBtn() {
  if (!camSupported() || !APP.settings.camCal) return '';
  return `<button class="cambtn ${CAM.on ? 'on' : ''}" onclick="camToggle()" title="Kamera-Erkennung">${ic('photo')}</button>`;
}
async function camToggle() {
  if (CAM.on || CAMLINK.role === 'view') { camLinkClose(); camStop(); toast('Kamera aus'); return; }
  CAM.page = false;
  // am PC: das Bild und die Treffer kommen vom Handy am Board
  if (camDesk()) { toast('Verbinde mit dem Handy …'); return camLinkView(true); }
  if (await camStart()) {
    toast('Kamera an – Darts werden vorgeschlagen, mit OK bestätigen');
    document.querySelectorAll('.cambtn').forEach(b => b.classList.add('on'));
    if (!setting('dartInput') && AM) { APP.settings.dartInput = true; AM.dIn = []; inp = ''; renderMatch(); }
  }
}

/* ---------- Seite: einrichten und testen ---------- */
async function camPage() {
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
    <p class="small mut cam-help">Handy aufrecht aufs Stativ, schräg seitlich vom Board (etwa 30–45° von der Seite, nicht genau von vorne – sonst verdecken die Flights die Spitzen), das ganze Board im Bild. Board leer machen und „Automatisch kalibrieren“ – die App findet das Board selbst und gleicht das Netz an allen Drähten ab. Bequem einrichten: am Handy „Handy ist die Kamera“, am PC „Bild vom Handy“ (gleiches Konto, gleiches WLAN). Erkannt wird immer am Handy in voller Bildqualität, der PC zeigt die Treffer. Im Match startest du die Kamera mit dem Kamera-Knopf oben (Einzeldart-Eingabe) – am PC verbindet er sich mit dem Handy. Die Bilder bleiben auf deinen Geräten.</p>
  </div>`);
  camPageSlots();
  // am PC (Maus statt Finger) nicht die eigene Webcam starten – dort holt man sich das Bild vom Handy
  if (camDesk()) return camPageInfo('<b>Am PC:</b> Stell das Handy ans Board, tippe dort „Handy ist die Kamera“ und klick hier auf <b>„Bild vom Handy“</b>.');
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
  if (CAMLINK.role === 'view') camLinkSend({ clear: 1 });
  CAM.ref = null; CAM.clean = null; CAM.prev = null; CAM.hiRef = null; CAM.onBoard = []; CAM.visit = []; CAM.dbg = null;
  camPageSlots(); camDraw(); camPageInfo('Bereit – wirf einen Dart');
}
function camAutoCal() {
  if (CAMLINK.role === 'view') {
    if (camLinkSend({ autocal: 1 })) camPageInfo('Das Handy sucht das Board …');
    else camPageInfo('Noch keine Verbindung zum Handy.');
    return;
  }
  camCalAuto();
}
// Netz um ein rotes Feld (36°) weiterdrehen – falls die App die 20 an der falschen Stelle sieht
function camRotate() {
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
  const P = (x, y) => { const [u, v] = camMap(CAM.Hi, x, y); return [u * W, v * H]; };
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
