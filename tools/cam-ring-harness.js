// Testaufbau für die Ring-Kameras (nur für Tests im Browser, nicht Teil der App):
// drei virtuelle USB-Kameras an einem Lichtring, flach übers Board, mit Weitwinkel-Verzerrung.
// mcEval() wirft Darts und misst, wie genau die zusammengerechneten Treffer sind.
(function () {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => mul(a, 1 / Math.hypot(...a));
  const RING = [6.35, 15.9, 99, 107, 162, 170].map(x => x / 170);
  const DARK = [20, 18, 13, 10, 2, 3, 7, 8, 14, 12];

  // eine Kamera: Position auf dem Ring (Winkel im Board, Abstand R, Höhe Z vor dem Board), Brennweite, Verzerrung
  function makeCam(o, ang, i) {
    const W = o.w || 1280, H = o.h || 720, R = o.R || 1.8, Z = (o.Z || .55) + (o.dz ? o.dz[i] : 0), a = ang * Math.PI / 180;
    const pos = [R * Math.cos(a), R * Math.sin(a), Z], look = o.look ? o.look(pos) : [.25 * Math.cos(a), .25 * Math.sin(a), 0];
    const fwd = norm(sub(look, pos)), r0 = norm(cross(fwd, [0, 0, 1])), d0 = cross(fwd, r0);
    const rl = ((o.roll && o.roll[i]) || 0) * Math.PI / 180, right = add(mul(r0, Math.cos(rl)), mul(d0, Math.sin(rl))), down = add(mul(d0, Math.cos(rl)), mul(r0, -Math.sin(rl)));
    const f = (o.fl || .55) * W, cx = W / 2, cy = H / 2, k1 = o.k1 == null ? -.12 : o.k1, s2 = Math.pow(Math.max(W, H) / 2, 2);
    const dist = (x, y) => { const dx = x - cx, dy = y - cy, q = 1 + k1 * (dx * dx + dy * dy) / s2; return [cx + dx * q, cy + dy * q]; };
    const undist = (x, y) => { let ux = x, uy = y; for (let k = 0; k < 15; k++) { const dx = ux - cx, dy = uy - cy, q = 1 + k1 * (dx * dx + dy * dy) / s2; ux = cx + (x - cx) / q; uy = cy + (y - cy) / q; } return [ux, uy]; };
    const projU = P => { const d = sub(P, pos), z = dot(d, fwd); return [f * dot(d, right) / z + cx, f * dot(d, down) / z + cy, z]; };
    const proj = P => { const u = projU(P); return [...dist(u[0], u[1]), u[2]]; };
    return { W, H, pos, fwd, right, down, f, cx, cy, k1, dist, undist, projU, proj };
  }
  const world = (bx, by, z = 0) => [bx, -by, z];
  const colorAt = (u, v) => {
    const RED = [196, 38, 40], GRN = [28, 138, 70], DK = [30, 30, 32], LT = [232, 222, 196], WIRE = [196, 198, 204], wire = .0065;
    const r = Math.hypot(u, v);
    if (r > 1.33) return r > 2.1 ? [196, 192, 184] : [36, 36, 40];
    if (r > 1) return [20, 20, 22];
    for (const R of RING) if (Math.abs(r - R) < wire / 2) return WIRE;
    if (r > RING[1]) {
      const deg = (Math.atan2(-v, u) * 180 / Math.PI + 360) % 360, dl = ((deg - 9) % 18 + 18) % 18;
      if (Math.min(dl, 18 - dl) * Math.PI / 180 * r < wire / 2) return WIRE;
    }
    const s = camSeg(u, v);
    if (s.n === 25) return s.m === 2 ? RED : GRN;
    const dark = DARK.includes(s.n);
    return s.m === 1 ? (dark ? DK : LT) : (dark ? RED : GRN);
  };
  function renderBg(K, g, light) {
    const { W, H } = K, im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let a = 0, b = 0, c = 0;
      for (const [sx, sy] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) {
        const [ux, uy] = K.undist(x + sx, y + sy);
        const d = add(add(K.fwd, mul(K.right, (ux - K.cx) / K.f)), mul(K.down, (uy - K.cy) / K.f));
        let col = [70, 70, 76];
        if (d[2] < -1e-6) { const t = -K.pos[2] / d[2], hx = K.pos[0] + t * d[0], hy = K.pos[1] + t * d[1]; const L = light(hx, -hy); col = colorAt(hx, -hy).map(v => v * L); }
        a += col[0]; b += col[1]; c += col[2];
      }
      const k = (y * W + x) * 4; im.data[k] = a / 4; im.data[k + 1] = b / 4; im.data[k + 2] = c / 4; im.data[k + 3] = 255;
    }
    return im;
  }

  window.mcSim = async function (o = {}) {
    if (typeof ACCT_GATE !== 'undefined') ACCT_GATE = false;
    const angs = o.angles || [-70, 50, 170];
    const cams = angs.map((a, i) => makeCam(o, a, i));
    const light = o.light || ((u, v) => 1.02 - .05 * Math.hypot(u, v) - .04 * u * (o.grad || 0));
    const darts = [];
    for (const K of cams) {
      K.C = document.createElement('canvas'); K.C.width = K.W; K.C.height = K.H;
      K.g = K.C.getContext('2d', { willReadFrequently: true });
      K.bg = renderBg(K, K.g, light);
    }
    const strokePath = (K, pts, width, col) => {
      const g = K.g; g.strokeStyle = col; g.lineCap = 'butt'; g.lineJoin = 'round';
      for (let i = 0; i < pts.length - 1; i++) {
        const a = K.proj(pts[i]), b = K.proj(pts[i + 1]);
        g.lineWidth = Math.max(.5, K.f * width / ((a[2] + b[2]) / 2));
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
    };
    const seg = (A, B, n) => Array.from({ length: n + 1 }, (_, i) => add(A, mul(sub(B, A), i / n)));
    function paintDart(K, d) {
      const T = world(d.x, d.y), P = s => add(T, mul(d.u, s));
      strokePath(K, seg(P(0), P(.165), 4), .014, o.pointCol || '#b4b6bb');
      strokePath(K, seg(P(.16), P(.42), 5), .042, '#4d5058');
      strokePath(K, seg(P(.18), P(.40), 4), .012, '#a3a7b0');
      strokePath(K, seg(P(.42), P(.62), 3), .03, '#18181a');
      const e1 = norm(cross(d.u, [0, 1, .2])), e2 = cross(d.u, e1), g = K.g;
      g.fillStyle = d.col; g.globalAlpha = .94;
      for (const e of [e1, e2]) {
        const q = [P(.6), add(P(.7), mul(e, .17)), add(P(.88), mul(e, .17)), P(.88), add(P(.88), mul(e, -.17)), add(P(.7), mul(e, -.17))].map(K.proj);
        g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (const p of q.slice(1)) g.lineTo(p[0], p[1]); g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    }
    function paint() {
      for (const K of cams) {
        K.g.putImageData(K.bg, 0, 0);
        const ds = [...darts].sort((a, b) => Math.hypot(...sub(world(b.x, b.y), K.pos)) - Math.hypot(...sub(world(a.x, a.y), K.pos)));
        for (const d of ds) paintDart(K, d);
        if (o.blur) { K.g.filter = `blur(${o.blur}px)`; K.g.drawImage(K.C, 0, 0); K.g.filter = 'none'; }
        if (o.noise) {
          const im = K.g.getImageData(0, 0, K.W, K.H), a = im.data, n = o.noise;
          for (let i = 0; i < a.length; i += 4) { a[i] += (Math.random() - .5) * n; a[i + 1] += (Math.random() - .5) * n; a[i + 2] += (Math.random() - .5) * n; }
          K.g.putImageData(im, 0, 0);
        }
      }
    }
    clearInterval(window.__mp); window.__mp = setInterval(paint, 80); paint();
    const evs = [];
    if (!window.__origEv) window.__origEv = camEvent;
    window.camEvent = ev => { evs.push(ev); window.__origEv(ev); };
    // wahre Kalibrierung je Kamera (entzerrt, 0…1) – für Tests ohne Selbst-Kalibrierung
    const truth = cams.map(K => ({
      pts: [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([u, v]) => { const p = K.projU(world(u, v)); return [p[0] / K.W, p[1] / K.H]; }),
      k1: K.k1, vw: K.W, vh: K.H
    }));
    APP.settings.camMulti = o.autocal ? null : { aligned: true, cams: truth.map((cal, i) => ({ id: 'sim' + i, label: 'Test', cal: { ...cal, al: true } })) };
    mcStop();
    show(`<div class="page cam-page mc-page"><div class="pagehead"><div class="t"><h1>Ring-Test</h1></div></div><div class="mc-grid" id="mc-grid"></div>
      <div class="cam-info" id="cam-info"></div><div class="cam-darts" id="cam-darts"></div></div>`);
    CAM.page = true; MC.page = true; CAM.visit = [];
    await mcStart({ streams: cams.map(K => K.C.captureStream(15)) });
    mcTiles();
    await new Promise(r => setTimeout(r, 600));
    if (o.autocal) await mcCalAuto();
    return { cams, darts, evs, truth, paint, sleep: ms => new Promise(r => setTimeout(r, ms)) };
  };

  // Selbst-Kalibrierung jeder Kamera einzeln ansehen (Protokoll der Zwischenschritte)
  window.mcDbgCal = async function (o) {
    const S = await mcSim(o); window.__S = S; await S.sleep(800);
    return MC.cams.map((c, i) => {
      camUse(c); CAM.debug = [];
      const t0 = performance.now(), r = camFindBoard(camGrab(o.gw || 1400), camGrab(2000), { flat: true });
      const K = S.cams[i], out = { err: r.err, mm: r.mm && +r.mm.toFixed(2), k1: r.k1 && +r.k1.toFixed(4), ms: Math.round(performance.now() - t0), dbg: CAM.debug.filter(x => x.cc || x.ref || typeof x === 'string') };
      if (!r.err) { camSetCal(camCalFromH(r.Hn), r.k1, c.vw, c.vh); const e = rotErr(K); out.errMM = e.mean; out.rot = e.rot; out.maxMM = e.max; }
      CAM.debug = null; return out;
    });
  };
  // Abweichung der aktuellen Kamera (CAM) von der Wahrheit in mm – bei der besten der 10 Drehungen (rot = Stufe, 0 = stimmt)
  function rotErr(K) {
    let best = null;
    for (let k = 0; k < 10; k++) {
      const a = k * 36 * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), e = [];
      for (const r of [.1, .6, .98]) for (let j = 0; j < 20; j++) {
        const t = j / 20 * Math.PI * 2, p = [r * Math.cos(t), r * Math.sin(t)], q = K.proj(world(p[0], p[1])), b = camI2B(q[0] / K.W, q[1] / K.H);
        e.push(Math.hypot(cs * b[0] - sn * b[1] - p[0], sn * b[0] + cs * b[1] - p[1]) * 170);
      }
      const m = e.reduce((x, y) => x + y) / e.length;
      if (!best || m < best.mean) best = { mean: +m.toFixed(2), max: +Math.max(...e).toFixed(2), rot: k };
    }
    return best;
  }
  // Kalibrierfehler je Kamera in mm (gegen die Wahrheit; rot ≠ 0: Netz um rot·36° verdreht)
  window.mcCalErr = function (S) {
    return MC.cams.map((c, i) => { camUse(c); if (!CAM.H) return null; return { ...rotErr(S.cams[i]), k1: +CAM.k1.toFixed(3) }; });
  };
  // nach dem Ausrichten: die gemeinsame Drehung so wählen, dass die 20 stimmt (macht sonst der Nutzer mit „Netz drehen“)
  window.mcFix20 = function (S) {
    const i0 = Math.max(0, MC.cams.findIndex(c => c.calRec && c.calRec.al)), c = MC.cams[i0]; camUse(c); if (!CAM.H) return null;
    const K = S.cams[i0], q = K.proj(world(0, -.8)), b = camI2B(q[0] / K.W, q[1] / K.H);
    let best = 0, bd = Infinity;
    for (let k = 0; k < 10; k++) { const a = k * 36 * Math.PI / 180, x = Math.cos(a) * b[0] - Math.sin(a) * b[1], y = Math.sin(a) * b[0] + Math.cos(a) * b[1], d = Math.hypot(x, y + .8); if (d < bd) { bd = d; best = k; } }
    if (best) for (const cc of MC.cams) mcRotCam(cc, best * 36);
    mcSave();
    return best;
  };

  // so tun, als hingen die Testkameras per USB am PC (plus eine Laptop-Webcam, die nicht gewählt werden soll)
  window.mcFakeDevices = function (S) {
    const md = navigator.mediaDevices;
    if (!md.__orig) md.__orig = { e: md.enumerateDevices.bind(md), g: md.getUserMedia.bind(md) };
    md.enumerateDevices = async () => [{ kind: 'videoinput', deviceId: 'int', label: 'Integrated Webcam (0bda:5634)' },
      ...S.cams.map((K, i) => ({ kind: 'videoinput', deviceId: 'usb' + i, label: 'USB Camera ' + (i + 1) + ' (1bcf:2c99)' })), { kind: 'audioinput', deviceId: 'mic', label: 'Mic' }];
    md.getUserMedia = async c => {
      const id = c && c.video && c.video.deviceId && c.video.deviceId.exact, i = id && id.startsWith('usb') ? +id.slice(3) : -1;
      if (i >= 0) return S.cams[i].C.captureStream(15);
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 48; return cv.captureStream(5);
    };
  };
  window.mcRealDevices = function () { const md = navigator.mediaDevices; if (md.__orig) { md.enumerateDevices = md.__orig.e; md.getUserMedia = md.__orig.g; } };

  // n Würfe, je 3 pro Aufnahme, dann ziehen
  window.mcEval = async function (n = 15, o = {}) {
    const S = await mcSim(o), out = [];
    await S.sleep(1500);
    if (o.autocal) {
      // erster Wurf zum Ausrichten
      S.darts.push({ x: .45, y: -.3, u: norm([.05, .1, 1]), col: '#1e6fd6' }); await S.sleep(o.wait || 1600);
      S.darts.length = 0; await S.sleep(1800);
      mcFix20(S); await S.sleep(300);
    }
    const ce = mcCalErr(S);
    if (o.calOnly) return { cal: ce, aligned: MC.aligned };
    const cols = ['#1e6fd6', '#e8c02a', '#d2342a', '#22b07a', '#f2f2f2'];
    const TH = camThrows(n, o);
    for (let i = 0; i < n; i++) {
      const [x, y, u] = TH[i], before = S.evs.length;
      S.darts.push({ x, y, u, col: cols[i % cols.length] });
      await S.sleep(o.wait || 1600);
      const ev = S.evs.slice(before).find(e => e.dart);
      out.push({ truth: segLabel(camSeg(x, y)), got: ev ? segLabel(ev.dart) + (ev.unsure ? '?' : '') : '–', err: ev ? Math.hypot(ev.board[0] - x, ev.board[1] - y) * 170 : null, cams: ev && ev.cams });
      if (S.darts.length === 3) { await S.sleep(200); S.darts.length = 0; await S.sleep(1800); }
    }
    const errs = out.filter(r => r.err != null).map(r => r.err).sort((a, b) => a - b);
    return {
      ok: out.filter(r => r.truth === r.got.replace('?', '')).length, n, miss: out.filter(r => r.got === '–').length, unsure: out.filter(r => r.got.endsWith('?')).length,
      medMM: errs.length ? +errs[errs.length >> 1].toFixed(1) : null, p90MM: errs.length ? +errs[Math.min(errs.length - 1, Math.floor(errs.length * .9))].toFixed(1) : null,
      cal: ce, list: out.map(r => r.truth + '→' + r.got + (r.err != null ? ' ' + r.err.toFixed(1) : '') + (r.cams ? '/' + r.cams : '')).join(' | ')
    };
  };
  /* Testpaket nachspielen (Datei „darts-kamera-test-….json“ aus der App): die gespeicherten Bilder werden der
     Reihe nach als Kamerabild gezeigt, die Erkennung läuft wie am echten Ring. o.cal = false → neu kalibrieren.
     Ergebnis: was die App jetzt erkennt, neben dem, was sie damals erkannt hat. */
  window.mcReplay = async function (P, o = {}) {
    if (typeof P === 'string') P = JSON.parse(P);
    const load = u => u ? new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = u; }) : Promise.resolve(null);
    const imgs = await Promise.all(P.shots.map(s => Promise.all(s.img.map(load))));
    const cvs = P.cams.map(c => { const v = document.createElement('canvas'); v.width = c.w || 1280; v.height = c.h || 720; return v; });
    let cur = 0;
    const draw = () => cvs.forEach((c, i) => { const im = imgs[cur] && imgs[cur][i]; if (im) c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); });
    draw(); clearInterval(window.__rpT); window.__rpT = setInterval(draw, 60);
    APP.settings.camMulti = o.cal === false ? null : { aligned: P.aligned, cams: P.cams.map((c, i) => ({ id: 'rp' + i, label: c.label, cal: c.cal })) };
    const evs = [];
    if (!window.__origEv) window.__origEv = camEvent;
    window.camEvent = ev => { evs.push({ k: cur, ...ev }); window.__origEv(ev); };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    await mcStart({ streams: cvs.map(c => c.captureStream(15)) });
    await sleep(1200);
    if (o.cal === false) { await mcCalAuto(); await sleep(300); }
    MC.log = []; CAMPACK.ev = [];
    for (cur = 0; cur < P.shots.length; cur++) { draw(); await sleep(o.wait || 1700); }
    const old = P.shots.filter(s => s.kind === 'dart').map(s => (s.darts || []).map(d => d.dart).join('+')).join(' | ');
    const now = evs.filter(e => e.dart).map(e => `${segLabel(e.dart)}${e.unsure ? '?' : ''}@${P.shots[e.k].kind}${e.k}`).join(' | ');
    clearInterval(window.__rpT);
    return { damals: old, jetzt: now, obs: CAMPACK.ev.filter(e => e.obs), log: MC.log };
  };
})();
