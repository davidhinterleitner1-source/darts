/* =========================================================
   Kamera-Erkennung (Beta): eine Handykamera auf dem Stativ erkennt neue Darts im Board
   und schlägt sie in der Einzeldart-Eingabe vor. Alles läuft auf dem Gerät – kein Bild verlässt es.
   Ablauf: 4 Punkte am Doppelring antippen → Bildvergleich vorher/nachher → Dart-Spitze → Segment.
   ========================================================= */
const CAM = { on: false, stream: null, video: null, cv: null, ctx: null, w: 0, h: 0, timer: 0,
  prev: null, ref: null, mask: null, moving: false, still: 0, H: null, Hi: null,
  onBoard: [], visit: [], cal: null, calPts: [], page: false, last: '', fails: 0 };
const CAM_ORDER = [6, 13, 4, 18, 1, 20, 5, 12, 9, 14, 11, 8, 16, 7, 19, 3, 17, 2, 15, 10];   // gegen den Uhrzeigersinn ab „rechts“
const CAM_R = { bull: 6.35 / 170, obull: 15.9 / 170, t1: 99 / 170, t2: 107 / 170, d1: 162 / 170 };
const CAM_CAL = [
  ['20', 'oben', [0, -1]], ['6', 'rechts', [1, 0]], ['3', 'unten', [0, 1]], ['11', 'links', [-1, 0]]
];

/* ---------- Geometrie ---------- */
// Homographie aus 4 Punktpaaren (src → dst)
function camHomog(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  for (let c = 0; c < 8; c++) {   // Gauß mit Pivotsuche
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) if (r !== c) {
      const f = A[r][c] / A[c][c]; if (!f) continue;
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  return [...b.map((v, i) => v / A[i][i]), 1];
}
function camMap(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}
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
  CAM.mask = null; CAM.ref = null; CAM.onBoard = []; CAM.pose = undefined;
  // nur den Bereich ums Board auswerten – mehr Pixel pro Segment
  CAM.crop = null;
  if (CAM.Hi) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (let a = 0; a < 48; a++) { const t = a / 48 * Math.PI * 2, [x, y] = camMap(CAM.Hi, 1.22 * Math.cos(t), 1.22 * Math.sin(t)); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1);
    if (x1 - x0 > .05 && y1 - y0 > .05) CAM.crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
}
/* Lage der Kamera aus der Kalibrierung schätzen (Brennweite über die Rechtwinkligkeit des Boards).
   Damit weiß die App, in welche Richtung im Bild ein Dart aus dem Board „herausragt“ –
   der Flight liegt immer auf dieser Seite, die Spitze auf der anderen. */
function camPose() {
  const v = CAM.video, h = CAM.Hi;
  if (!h || !v || !v.videoWidth) return null;
  const vw = v.videoWidth, vh = v.videoHeight, cx = vw / 2, cy = vh / 2;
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
async function camStart(stream) {
  if (CAM.on) return true;
  try {
    CAM.stream = stream || await navigator.mediaDevices.getUserMedia({ audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } } });
  } catch (e) {
    toast(e && e.name === 'NotAllowedError' ? 'Kamera nicht erlaubt – in den Einstellungen freigeben' : 'Keine Kamera gefunden');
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
  CAM.on = true; CAM.prev = CAM.ref = CAM.mask = null; CAM.onBoard = []; CAM.moving = false; CAM.still = 0;
  camSetCal(APP.settings.camCal);
  clearInterval(CAM.timer); CAM.timer = setInterval(camTick, 110);
  camLayout();
  return true;
}
function camStop() {
  clearInterval(CAM.timer); CAM.timer = 0; CAM.on = false;
  if (CAM.stream) CAM.stream.getTracks().forEach(t => t.stop());
  CAM.stream = null;
  const dock = document.getElementById('cam-dock'); if (dock) dock.remove();
  document.querySelectorAll('.cambtn').forEach(b => b.classList.remove('on'));
}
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

/* ---------- Bildvergleich ---------- */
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
// shadow = true: nur gleichmäßig dunkler (gleiche Farbe) zählt als Schatten, nicht als Dart
function camDiff(a, b, thr, shadow) {
  const N = CAM.mask.length, out = new Uint8Array(N); let n = 0;
  for (let i = 0, j = 0; i < N; i++, j += 3) {
    if (!CAM.mask[i]) continue;
    const dr = Math.abs(a[j] - b[j]), dg = Math.abs(a[j + 1] - b[j + 1]), db = Math.abs(a[j + 2] - b[j + 2]);
    if ((dr > dg ? (dr > db ? dr : db) : (dg > db ? dg : db)) <= thr) continue;
    if (shadow && a[j] <= b[j] && a[j + 1] <= b[j + 1] && a[j + 2] <= b[j + 2] && b[j] + b[j + 1] + b[j + 2] > 60) {
      const kr = (a[j] + 4) / (b[j] + 4), kg = (a[j + 1] + 4) / (b[j + 1] + 4), kb = (a[j + 2] + 4) / (b[j + 2] + 4), km = (kr + kg + kb) / 3;
      if (km > .3 && Math.abs(kr - km) < .1 && Math.abs(kg - km) < .1 && Math.abs(kb - km) < .1) continue;   // Schatten
    }
    out[i] = 1; n++;
  }
  return { m: out, n };
}
// wie länglich ist eine Fläche? Ein Dart ist von der Seite immer ein Strich
function camElong(px, W) {
  let mx = 0, my = 0; for (const k of px) { mx += k % W; my += (k / W) | 0; } mx /= px.length; my /= px.length;
  let a = 0, b = 0, c = 0;
  for (const k of px) { const dx = k % W - mx, dy = ((k / W) | 0) - my; a += dx * dx; b += dy * dy; c += dx * dy; }
  a /= px.length; b /= px.length; c /= px.length;
  const tr = (a + b) / 2, q = Math.sqrt(Math.max(0, tr * tr - (a * b - c * c)));
  return Math.sqrt((tr + q) / Math.max(.25, tr - q));
}
function camTick() {
  if (CAM.on && CAM.page && !document.querySelector('#app .cam-page')) {   // Seite verlassen → Kamera aus
    CAM.page = false; if (typeof camLinkClose === 'function') camLinkClose(); document.body.classList.remove('cam-linked'); return camStop();
  }
  if (!CAM.on || !CAM.H || document.hidden) return;
  if (!CAM.page && (typeof AM === 'undefined' || !AM || !AM.M || !document.querySelector('#app .match'))) return camStop();   // Match verlassen
  const g = camGray(); if (!g) return;
  if (!CAM.mask) CAM.mask = camMask();
  if (!CAM.prev || !CAM.ref) { CAM.prev = CAM.ref = CAM.clean = g; return; }
  const mot = camDiff(g, CAM.prev, 22).n;
  CAM.prev = g;
  if (mot > Math.max(6, CAM.maskN * .0004)) { CAM.moving = true; CAM.still = 0; return; }
  if (++CAM.still < 3) return;
  // nach einer Bewegung sofort, sonst alle ~0,5 s nachsehen – ein einzelner Dart ist oft zu klein für „Bewegung“
  if (CAM.moving || CAM.still % 5 === 0) { CAM.moving = false; camChange(g); }
}
// Bild hat sich beruhigt: was ist seit dem letzten Stand dazugekommen?
function camChange(g) {
  const W = CAM.w, d = camDiff(g, CAM.ref, 26, true), ref = CAM.ref;
  CAM.ref = g;
  const minPx = Math.max(12, CAM.maskN * .0004), maxPx = CAM.maskN * .09;
  if (d.n < minPx) return;
  if (d.n > maxPx) { CAM.clean = g; return camEvent({ reset: true }); }   // Hand, Person oder Licht – neu anfangen
  const blobs = camBlobs(d.m, W, CAM.h).filter(b => b.length >= minPx * .6 && camElong(b, W) >= 1.7);
  if (!blobs.length) return;
  CAM.dbg = { px: blobs.slice(0, 3), tip: null, w: W, h: CAM.h, crop: CAM.crop };
  // sieht die Stelle wieder aus wie das leere Board? Dann wurde gezogen, nicht geworfen
  const back = camLikeClean(blobs[0], g);
  if (blobs.length > 1 && blobs[1].length > blobs[0].length * .45) {
    if (back) { CAM.clean = g; return camEvent({ reset: true }); }   // mehrere Darts gezogen
  }
  const tip = camTip(blobs[0], W);
  const [nx, ny] = camN(tip[0], tip[1]);
  CAM.dbg.tip = [nx, ny];
  if (back) {
    let k = -1, best = Infinity;
    CAM.onBoard.forEach((p, i) => { const e = Math.hypot(p[0] - nx, p[1] - ny); if (e < best) { best = e; k = i; } });
    if (k >= 0) CAM.onBoard.splice(k, 1);
    if (!CAM.onBoard.length) CAM.clean = g;
    return camEvent({ pulled: true });
  }
  // mehrere neue Darts in einem Bild (schnell hintereinander geworfen): jeden einzeln melden
  const news = blobs.filter((b, i) => i === 0 || (i < 3 && b.length > blobs[0].length * .45 && !camLikeClean(b, g)));
  for (const b of news) {
    const t = b === blobs[0] ? tip : camTip(b, W), [x, y] = camN(t[0], t[1]);
    const [bx, by] = camMap(CAM.H, x, y);
    CAM.onBoard.push([x, y]);
    camEvent({ dart: camSeg(bx, by), at: [x, y], board: [bx, by], size: b.length, ref });
  }
}
function camLikeClean(px, g) {
  const c = CAM.clean; if (!c) return false;
  let same = 0;
  for (const k of px) {
    const j = k * 3;
    if (Math.abs(g[j] - c[j]) < 26 && Math.abs(g[j + 1] - c[j + 1]) < 26 && Math.abs(g[j + 2] - c[j + 2]) < 26) same++;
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
// Dart-Spitze: Hauptachse der Fläche, das schmalere Ende ist die Spitze (der Flight ist breit)
function camTip(px, W) {
  let mx = 0, my = 0;
  for (const k of px) { mx += k % W; my += (k / W) | 0; }
  mx /= px.length; my /= px.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const k of px) { const dx = k % W - mx, dy = ((k / W) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  // bekannte Richtung „aus dem Board heraus“: die Spitze ist das Ende auf der Gegenseite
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
  if (len < 4) return [mx, my];   // Dart frontal von vorn – Mitte nehmen
  // Fläche je Ende zählen – robuster gegen Bildrauschen als die äußersten Pixel
  const band = len * .3, spread = end => pr.reduce((n, p) => n + (end ? p[0] > hi - band : p[0] < lo + band), 0);
  const tipHi = spread(true) <= spread(false);
  // Mittel der äußersten 4 % – robuster als ein einzelnes Pixel
  const cut = len * .04;
  const sel = pr.filter(p => tipHi ? p[0] >= hi - cut : p[0] <= lo + cut);
  let tx = 0, ty = 0; for (const p of sel) { tx += p[0]; ty += p[1]; } tx /= sel.length; ty /= sel.length;
  return [mx + tx * ax - ty * ay, my + tx * ay + ty * ax];
}

/* ---------- Ereignisse ---------- */
function camEvent(ev) {
  if (ev.reset || ev.pulled) {
    if (ev.reset) { CAM.onBoard = []; CAM.visit = []; }
    if (CAM.page) { camPageInfo(ev.reset ? 'Board geleert – bereit' : 'Dart gezogen'); camDraw(); }
    return;
  }
  CAM.last = segLabel(ev.dart);
  if (CAM.page) {
    if (CAM.visit.length >= 3) CAM.visit = [];
    CAM.visit.push({ ...ev.dart, at: ev.at });
    sfx('dart'); camPageInfo('Erkannt: ' + (ev.dart.m ? segLabel(ev.dart) : 'daneben'));
    camPageSlots(); camDraw();
    return;
  }
  camToMatch(ev.dart);
}
// im Match: als Einzeldart eintragen – du bestätigst mit OK oder korrigierst
function camToMatch(d) {
  if (typeof AM === 'undefined' || !AM || !AM.M || AM.M.done || typeof isHumanTurn !== 'function' || !isHumanTurn()) return;
  if (!setting('dartInput')) { APP.settings.dartInput = true; AM.dIn = []; inp = ''; }
  if (AM.dIn.length >= 3) return;
  dMult = d.m || 1; dTap(d.m ? d.n : 0);
  toast(`Kamera: ${d.m ? segLabel(d) : 'daneben'}`);
}
function camBtn() {
  if (!camSupported() || !APP.settings.camCal) return '';
  return `<button class="cambtn ${CAM.on ? 'on' : ''}" onclick="camToggle()" title="Kamera-Erkennung">${ic('photo')}</button>`;
}
async function camToggle() {
  if (CAM.on) { camStop(); toast('Kamera aus'); return; }
  CAM.page = false;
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
      <button class="btn" onclick="camCalStart()">${ic('target', 16)} Kalibrieren</button>
      <button class="btn ghost" onclick="camClear()">Board ist leer</button>
    </div>
    <div class="cam-act cam-link">
      <button class="btn ghost" onclick="camLinkCam()">${ic('photo', 16)} Handy ist die Kamera</button>
      <button class="btn ghost" onclick="camLinkView()">${ic('expand', 16)} Bild vom Handy</button>
    </div>
    <p class="small mut cam-help">Handy aufs Stativ, seitlich vor dem Board, das ganze Board im Bild. Zum bequemen Einrichten: am Handy „Handy ist die Kamera“, am PC „Bild vom Handy“ – dann am PC kalibrieren und zuschauen (gleiches Konto, gleiches WLAN). Nach dem Kalibrieren einfach werfen – die erkannten Darts erscheinen hier. Im Match startest du die Kamera mit dem Kamera-Knopf oben (Einzeldart-Eingabe). Die Bilder bleiben auf deinem Gerät.</p>
  </div>`);
  camPageSlots();
  // am PC (Maus statt Finger) nicht die eigene Webcam starten – dort holt man sich das Bild vom Handy
  if (window.matchMedia && !matchMedia('(pointer: coarse)').matches) return camPageInfo('<b>Am PC:</b> Stell das Handy ans Board, tippe dort „Handy ist die Kamera“ und klick hier auf <b>„Bild vom Handy“</b>.');
  if (!camSupported()) return camPageInfo('Dieses Gerät erlaubt hier keine Kamera.');
  if (!(await camStart())) return camPageInfo('Keine Kamera hier. Am PC: „Bild vom Handy“ antippen. Am Handy: Zugriff erlauben (Einstellungen → Darts Career bzw. Safari → Kamera) und die Seite neu öffnen.');
  CAM.page = true; camLayout(); setTimeout(camLayout, 600);   // nach dem Einblenden der Seite neu ausrichten
  camPageInfo(CAM.H ? 'Bereit – wirf einen Dart' : 'Tippe auf „Kalibrieren“');
  if (!CAM.H) camCalStart();
}
function camLeave() { CAM.page = false; camLinkClose(); document.body.classList.remove('cam-linked'); camStop(); go('profile'); }
function camPageInfo(t) { const e = document.getElementById('cam-info'); if (e) e.innerHTML = t; }
function camPageSlots() {
  const e = document.getElementById('cam-darts'); if (!e) return;
  const sum = CAM.visit.reduce((a, d) => a + (d.m ? (d.n === 25 ? (d.m === 2 ? 50 : 25) : d.n * d.m) : 0), 0);
  e.innerHTML = [0, 1, 2].map(k => { const d = CAM.visit[k]; return `<span class="${d ? '' : 'e'}">${d ? (d.m ? segLabel(d) : '0') : ''}</span>`; }).join('')
    + `<b>${sum}</b>`;
}
function camClear() {
  if (CAMLINK.role === 'view') camLinkSend({ clear: 1 });
  CAM.ref = null; CAM.clean = null; CAM.prev = null; CAM.onBoard = []; CAM.visit = [];
  camPageSlots(); camDraw(); camPageInfo('Bereit – wirf einen Dart');
}
function camCalStart() {
  if (!CAM.on) return;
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
  APP.settings.camCal = CAM.cal.map(p => p.slice()); saveApp();
  if (typeof camLinkSend === 'function') camLinkSend({ cal: APP.settings.camCal });
  camPageInfo('Punkt verschoben' + (typeof CAMLINK !== 'undefined' && CAMLINK.role === 'view' ? ' und ans Handy geschickt' : '') + '. Liegt das Netz genau auf den Drähten?');
}
function camTap(e) {
  if (!CAM.calibrating) return;
  const r = e.currentTarget.getBoundingClientRect();
  CAM.calPts.push([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
  if (typeof haptic === 'function') haptic('tap');
  if (CAM.calPts.length < 4) { camCalHint(); camDraw(); return; }
  CAM.calibrating = false;
  APP.settings.camCal = CAM.calPts.slice(); saveApp();
  camSetCal(APP.settings.camCal);
  if (!CAM.H) { APP.settings.camCal = null; saveApp(); camPageInfo('Das hat nicht geklappt – bitte nochmal kalibrieren.'); return; }
  camLinkSend({ cal: APP.settings.camCal });   // Handy am Board übernimmt die Punkte
  camPageInfo((CAMLINK.role === 'view' ? 'Kalibriert und ans Handy geschickt. ' : 'Kalibriert. ') + 'Liegt das Netz nicht genau auf den Drähten, zieh die gelben Punkte zurecht. Dann wirf einen Dart.');
  camDraw();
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
      for (let a = 0; a <= 96; a++) { const t = a / 96 * Math.PI * 2, [x, y] = P(r * Math.cos(t), r * Math.sin(t)); a ? g.lineTo(x, y) : g.moveTo(x, y); }
    for (let i = 0; i < 20; i++) {
      const t = (i * 18 + 9) * Math.PI / 180, [x1, y1] = P(CAM_R.obull * Math.cos(t), CAM_R.obull * Math.sin(t)), [x2, y2] = P(Math.cos(t), Math.sin(t));
      g.moveTo(x1, y1); g.lineTo(x2, y2);
    }
  };
  path(); g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.55)'; g.stroke();
  path(); g.lineWidth = 2.5; g.strokeStyle = '#4dffa0'; g.stroke();
  for (const [x, y] of CAM.cal || []) { g.strokeStyle = '#ffd34d'; g.lineWidth = 3; g.beginPath(); g.arc(x * W, y * H, 11, 0, 7); g.stroke(); }
  const [tx, ty] = P(0, -1.1); g.fillStyle = '#50e68c'; g.font = 'bold 26px system-ui'; g.textAlign = 'center'; g.fillText('20', tx, ty);
  // was die App zuletzt gesehen hat: Fläche türkis, Spitze als Kreuz
  if (CAM.dbg && CAM.dbg.crop === CAM.crop) {
    const D = CAM.dbg, c = D.crop || { x: 0, y: 0, w: 1, h: 1 }, sx = c.w / D.w * W, sy = c.h / D.h * H;
    g.fillStyle = 'rgba(40,220,255,.45)';
    for (const b of D.px) for (let i = 0; i < b.length; i += b.length > 4000 ? 2 : 1) { const k = b[i]; g.fillRect((c.x + (k % D.w) / D.w * c.w) * W, (c.y + ((k / D.w) | 0) / D.h * c.h) * H, Math.max(1, sx), Math.max(1, sy)); }
  }
  for (const d of CAM.visit) {
    const x = d.at[0] * W, y = d.at[1] * H;
    g.fillStyle = '#ff3d2e'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 24px system-ui'; g.fillText(d.m ? segLabel(d) : '0', x, y - 14);
  }
}
if (typeof addEventListener === 'function') addEventListener('resize', () => { if (CAM.on) camLayout(); });

/* =========================================================
   Handy als Kamera, PC zum Einrichten: das Handy steht am Board und schickt sein Bild
   direkt im WLAN an den PC (WebRTC). Gefunden wird es über das eigene Konto
   (users/{uid}/cam/link – nur Verbindungsdaten, kein Bild). Der PC kalibriert und
   schickt die vier Punkte ans Handy zurück.
   ========================================================= */
const CAMLINK = { role: null, pc: null, dc: null, unsub: null, offerAt: 0, req: 0 };
function camLinkRef() { return FB.mods.D.doc(FB.db, 'users', FB.user.uid, 'cam', 'link'); }
async function camLinkReady() {
  try { await fbLoad(); } catch (e) { }
  if (typeof FB === 'undefined' || !FB.user) { camPageInfo('Dafür musst du auf beiden Geräten mit demselben Konto angemeldet sein.'); return false; }
  if (!window.RTCPeerConnection) { camPageInfo('Dieser Browser kann kein Live-Bild übertragen.'); return false; }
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
  if (CAMLINK.unsub) { try { CAMLINK.unsub(); } catch (e) { } }
  if (CAMLINK.pc) { try { CAMLINK.pc.close(); } catch (e) { } }
  Object.assign(CAMLINK, { role: null, pc: null, dc: null, unsub: null });
  if (typeof setAwake === 'function') setAwake(false);
}
function camLinkSend(o) { try { if (CAMLINK.dc && CAMLINK.dc.readyState === 'open') CAMLINK.dc.send(JSON.stringify(o)); } catch (e) { } }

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
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') camPageInfo('<b>Mit dem PC verbunden.</b> Am PC kalibrieren – das Handy übernimmt die Punkte. Bildschirm bleibt an.');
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
  if (m.cal && m.cal.length === 4) {
    APP.settings.camCal = m.cal; saveApp(); camSetCal(m.cal); camDraw();
    toast('Kalibrierung vom PC übernommen');
  }
  if (m.clear) camClear();
}

/* ---------- PC: Bild vom Handy ---------- */
async function camLinkView() {
  if (!(await camLinkReady())) return;
  if (CAM.on) camStop();
  camLinkClose(); CAMLINK.role = 'view';
  camPageInfo('Warte auf das Handy … Öffne dort Kamera-Erkennung und tippe „Handy ist die Kamera“.');
  const D = FB.mods.D;
  CAMLINK.req = Date.now();
  await D.setDoc(camLinkRef(), { req: CAMLINK.req }, { merge: true });
  let answered = 0;
  CAMLINK.unsub = D.onSnapshot(camLinkRef(), async s => {
    const d = s.data(); if (!d || CAMLINK.role !== 'view' || !d.offer || d.at <= CAMLINK.req || d.at === answered) return;
    answered = d.at;
    if (CAMLINK.pc) { try { CAMLINK.pc.close(); } catch (e) { } }
    const pc = CAMLINK.pc = new RTCPeerConnection({ iceServers: [] });
    pc.ondatachannel = e => { CAMLINK.dc = e.channel; };
    pc.ontrack = async e => {
      const st = e.streams[0] || new MediaStream([e.track]);
      if (CAM.on) camStop();
      CAM.page = true;
      if (await camStart(st)) {
        CAM.page = true; camLayout(); setTimeout(camLayout, 400);
        camPageInfo(CAM.H ? 'Live-Bild vom Handy. Liegt das Netz richtig? Sonst neu kalibrieren.' : 'Live-Bild vom Handy – klick auf „Kalibrieren“.');
      }
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') camPageInfo('Verbindung fehlgeschlagen – sind Handy und PC im selben WLAN?'); };
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: d.offer });
      await pc.setLocalDescription(await pc.createAnswer());
      await camIce(pc);
      await D.setDoc(camLinkRef(), { ans: pc.localDescription.sdp, aw: d.at }, { merge: true });
    } catch (e) { console.warn('Kamera-Verbindung', e); camPageInfo('Verbindung hat nicht geklappt – nochmal „Bild vom Handy“ antippen.'); }
  });
}
