// Simuliertes Board als Kamera-Stream für die Kamera-Erkennung (nur für Tests im Browser)
window.camHarness = async function (opts = {}) {
  ACCT_GATE = false;
  const W = 480, H = 640, C = document.createElement('canvas'); C.width = W; C.height = H; const g = C.getContext('2d');
  const BP = [[0, -1], [1, 0], [0, 1], [-1, 0]], CP = opts.cp || [[250, 150], [400, 330], [238, 520], [92, 318]];
  const Hb = camHomog(BP, CP), Hc = camHomog(CP, BP);
  const bg = g.createImageData(W, H), DARK = [20, 18, 13, 10, 2, 3, 7, 8, 14, 12];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = camMap(Hc, x + .5, y + .5), s = camSeg(u, v), r = Math.hypot(u, v); let c;
    if (r > 1.35) c = [120, 110, 100]; else if (r > 1) c = [20, 20, 22];
    else if (s.n === 25) c = s.m === 2 ? [200, 40, 40] : [40, 140, 80];
    else { const dark = DARK.includes(s.n); c = s.m === 1 ? (dark ? [25, 25, 28] : [230, 222, 200]) : (dark ? [200, 50, 43] : [47, 138, 91]); }
    const k = (y * W + x) * 4; bg.data[k] = c[0]; bg.data[k + 1] = c[1]; bg.data[k + 2] = c[2]; bg.data[k + 3] = 255;
  }
  const darts = [], noise = opts.noise || 0, sc = opts.scale || 1;
  function paint() {
    g.putImageData(bg, 0, 0);
    for (const d of darts) {
      let [tx, ty] = camMap(Hb, d[0], d[1]), ex = tx + d[2], ey = ty + d[3];
      if (opts.phys && window.__pose) {   // Dart ragt senkrecht aus dem Board – wie eine echte Kamera es sieht
        const P = window.__pose, X0 = [0, 1, 2].map(i => d[0] * P.r1[i] + d[1] * P.r2[i] + P.t[i]), X1 = X0.map((x, i) => x + (d[5] || .55) * P.r3[i]);
        const p0 = camProj(P, X0), p1 = camProj(P, X1); ex = tx + (p1[0] - p0[0]) * W; ey = ty + (p1[1] - p0[1]) * H;
      }
      if (opts.shadow) {   // weicher Schatten daneben: gleichmäßig dunkler
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 7 * sc; g.lineCap = 'round';
        g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + (ex - tx) * .9 - 25 * sc, ty + (ey - ty) * .9 + 30 * sc); g.stroke();
      }
      const at = f => [tx + (ex - tx) * f, ty + (ey - ty) * f];
      g.lineCap = 'round';
      g.strokeStyle = '#cfd3d8'; g.lineWidth = 2.5 * sc; g.beginPath(); g.moveTo(tx, ty); g.lineTo(...at(.25)); g.stroke();
      g.strokeStyle = '#3a3f47'; g.lineWidth = 6 * sc; g.beginPath(); g.moveTo(...at(.25)); g.lineTo(...at(.75)); g.stroke();
      const nx = -(ey - ty), ny = ex - tx, L = Math.hypot(nx, ny);
      g.fillStyle = d[4] || '#1e6fd6'; g.beginPath(); g.moveTo(...at(.72)); g.lineTo(ex + nx / L * 12 * sc, ey + ny / L * 12 * sc); g.lineTo(ex - nx / L * 12 * sc, ey - ny / L * 12 * sc); g.closePath(); g.fill();
    }
    if (noise) { const im = g.getImageData(0, 0, W, H), a = im.data, f = (Math.random() - .5) * noise * .6;
      for (let i = 0; i < a.length; i += 4) { const n = (Math.random() - .5) * noise + f; a[i] += n; a[i + 1] += n; a[i + 2] += n; } g.putImageData(im, 0, 0); }
  }
  clearInterval(window.__hp); window.__hp = setInterval(paint, 80); paint();
  APP.settings.camCal = CP.map(([x, y]) => [x / W, y / H]);
  const hits = []; if (!window.__origEv) window.__origEv = camEvent;
  window.camEvent = ev => { hits.push(ev.dart ? segLabel(ev.dart) : ev.reset ? 'RESET' : 'PULL'); window.__origEv(ev); };
  CAM.page = true;
  show(`<div class="page cam-page"><div class="pagehead"><div class="t"><h1>Kamera-Test</h1></div></div><div class="cam-slot"></div><div class="cam-info" id="cam-info"></div><div class="cam-darts" id="cam-darts"></div></div>`);
  camStop(); CAM.page = true; await camStart(C.captureStream(12)); CAM.page = true; camLayout();
  window.__pose = camPose();
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const pol = (n, r, off = 0) => { const a = (CAM_ORDER.indexOf(n) * 18 + off) * Math.PI / 180; return [r * Math.cos(a), -r * Math.sin(a)]; };
  return { darts, hits, sleep, pol, paint };
};
// zufällige Würfe: Ergebnis = Trefferquote
window.camRun = async function (n = 18, opts = {}) {
  const T = await camHarness(opts), want = [], R = Math.random;
  await T.sleep(1500); T.hits.length = 0;
  const radii = [.03, .07, .3, .605, .8, .975], labs = [];
  for (let i = 0; i < n; i++) {
    const seg = CAM_ORDER[(R() * 20) | 0], r = radii[(R() * radii.length) | 0], off = (R() - .5) * 10, p = T.pol(seg, r, off);
    const ang = (opts.dirs ? R() * 360 : 90 + (R() - .5) * 120) * Math.PI / 180, len = (45 + R() * 25) * (opts.scale || 1);
    T.darts.push([p[0], p[1], Math.cos(ang) * len, Math.sin(ang) * len, ['#1e6fd6', '#e8c02a', '#d2342a', '#f2f2f2'][i % 4], .45 + R() * .2]);
    want.push(segLabel(camSeg(p[0], p[1])));
    await T.sleep(1400);
    if (T.darts.length === 3) { await T.sleep(200); T.darts.length = 0; await T.sleep(1500); }
  }
  const got = T.hits.filter(h => h !== 'RESET' && h !== 'PULL');
  let ok = 0; want.forEach((w, i) => { if (got[i] === w) ok++; });
  return { ok, n, want: want.join(' '), got: T.hits.join(' ') };
};
