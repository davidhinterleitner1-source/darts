// Testaufbau für die Ring-Kameras (nur für Tests im Browser, nicht Teil der App):
// drei virtuelle USB-Kameras an einem Lichtring, flach übers Board, mit Weitwinkel-Verzerrung.
// mcEval() wirft Darts und misst, wie genau die Treffer sind. mcSeek() prüft die Board-Suche jeder Kamera für sich.
// mcReplay(Testpaket) rechnet die Bilder eines Testpakets mit der jetzigen Erkennung nach.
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
  // Zahlenring: ohne Zahlen kann die App die 20 nicht finden. Oben stehen die Zahlen mit dem Fuß zur Mitte, unten mit dem Kopf.
  const DW = 1600, DS = DW / 2.8, DIG = (() => {
    const c = document.createElement('canvas'); c.width = c.height = DW; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${Math.round(27 / 170 * DS)}px Arial, sans-serif`;
    [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5].forEach((n, k) => { const a = k * Math.PI / 10, dn = Math.cos(a) < -.05; g.save(); g.translate(DW / 2 + 1.18 * DS * Math.sin(a), DW / 2 - 1.18 * DS * Math.cos(a)); g.rotate(a + (dn ? Math.PI : 0)); g.fillText(n, 0, 0); g.restore(); });
    const d = g.getImageData(0, 0, DW, DW).data; return (u, v) => { const x = Math.round(DW / 2 + u * DS), y = Math.round(DW / 2 + v * DS); return x < 0 || y < 0 || x >= DW || y >= DW ? 0 : d[(y * DW + x) * 4 + 3] / 255; };
  })();
  let o_ = {};
  const colorAt = (u, v) => {
    const RED = [196, 38, 40], GRN = [28, 138, 70], DK = [30, 30, 32], LT = [232, 222, 196], WIRE = [196, 198, 204], wire = .0065;
    const r = Math.hypot(u, v);
    if (r > 1.33) return r > 2.1 ? [196, 192, 184] : [36, 36, 40];
    if (r > 1) { const q = o_.zahlen === false ? 0 : DIG(u, v); return [20 + 195 * q, 20 + 197 * q, 22 + 198 * q]; }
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
    o_ = o;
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
    const R = o.autocal ? await mcCalAuto() : await mcSetup();
    return { cams, R, darts, evs, truth, paint, sleep: ms => new Promise(r => setTimeout(r, ms)) };
  };

  // Abweichung eines Netzes (rvCam) von der Wahrheit in mm – bei der besten der 10 Drehungen (rot = Stufe, 0 = stimmt)
  function rotErr(K, N) {
    let best = null;
    for (let k = 0; k < 10; k++) {
      const a = k * 36 * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), e = [];
      for (const r of [.1, .6, .98]) for (let j = 0; j < 20; j++) {
        const t = j / 20 * Math.PI * 2, p = [r * Math.cos(t), r * Math.sin(t)], q = K.proj(world(p[0], p[1])), b = rvOnBoard(N, q[0], q[1]) || [9, 9];
        e.push(Math.hypot(cs * b[0] - sn * b[1] - p[0], sn * b[0] + cs * b[1] - p[1]) * 170);
      }
      const m = e.reduce((x, y) => x + y) / e.length;
      if (!best || m < best.mean) best = { mean: +m.toFixed(2), max: +Math.max(...e).toFixed(2), rot: k };
    }
    return best;
  }
  // Kalibrierfehler je Kamera in mm (gegen die Wahrheit; rot ≠ 0: Netz um rot·36° verdreht)
  window.mcCalErr = S => MC.cams.map((c, i) => c.cam ? { ...rotErr(S.cams[i], c.cam), mm: c.calRec.mm, n: c.calRec.n } : null);
  // Board-Suche jeder Kamera für sich: gefunden? wie weit daneben (vor dem Feinabgleich)?
  window.mcSeek = async function (o) {
    const S = await mcSim(o), rgb = im => { const d = new Float32Array(im.width * im.height * 3); for (let i = 0, j = 0; i < d.length; i += 3, j += 4) { d[i] = im.data[j]; d[i + 1] = im.data[j + 1]; d[i + 2] = im.data[j + 2]; } return { w: im.width, h: im.height, d }; };
    return S.cams.map(K => { const t = performance.now(), r = rvSeek(rgb(K.g.getImageData(0, 0, K.W, K.H))), ms = Math.round(performance.now() - t); return r ? { v: +r.v.toFixed(2), ms, ...rotErr(K, rvCam(r.p, K.W, K.H)) } : { ms, weg: true }; });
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
    const S = await mcSim(o), out = [], ce = mcCalErr(S);
    if (o.calOnly || !MC.ready) return { cal: ce, zustand: MC.st, frage: !!MC.ask };
    const cols = ['#1e6fd6', '#e8c02a', '#d2342a', '#22b07a', '#f2f2f2'];
    const TH = camThrows(n, o);
    for (let i = 0; i < n; i++) {
      const [x, y, u] = TH[i], before = S.evs.length;
      S.darts.push({ x, y, u, col: cols[i % cols.length] });
      const t0 = performance.now(); while (!S.evs.slice(before).some(e => e.dart) && performance.now() - t0 < (o.wait || 7000)) await S.sleep(50);   // das Zeichnen der Testbilder bremst, darum aufs Ergebnis warten
      await S.sleep(250); const ev = S.evs.slice(before).find(e => e.dart);
      out.push({ truth: segLabel(camSeg(x, y)), got: ev ? segLabel(ev.dart) + (ev.unsure ? '?' : '') : '–', err: ev ? Math.hypot(ev.board[0] - x, ev.board[1] - y) * 170 : null, cams: ev && ev.cams });
      if (S.darts.length === 3) { S.darts.length = 0; const t1 = performance.now(), n0 = S.evs.length; while (!S.evs.slice(n0).some(e => e.reset) && performance.now() - t1 < 7000) await S.sleep(50); await S.sleep(400); }
    }
    const errs = out.filter(r => r.err != null).map(r => r.err).sort((a, b) => a - b);
    return {
      ok: out.filter(r => r.truth === r.got.replace('?', '')).length, n, miss: out.filter(r => r.got === '–').length, unsure: out.filter(r => r.got.endsWith('?')).length,
      medMM: errs.length ? +errs[errs.length >> 1].toFixed(1) : null, p90MM: errs.length ? +errs[Math.min(errs.length - 1, Math.floor(errs.length * .9))].toFixed(1) : null,
      cal: ce, list: out.map(r => r.truth + '→' + r.got + (r.err != null ? ' ' + r.err.toFixed(1) : '') + (r.cams ? '/' + r.cams : '')).join(' | ')
    };
  };
  /* Testpaket nachrechnen (Datei „darts-kamera-test-….json“ aus der App): die gespeicherten Bilder gehen der Reihe nach in die
     Auswertung. o.cal = false → Netze von null einstellen statt der gespeicherten. Ergebnis: Kalibrierung, je Bildsatz „damals“
     und „jetzt“, und für jeden berichtigten Dart (fix): was die App eingetragen hatte, was richtig war, was jetzt herauskommt. */
  window.mcReplay = async function (P, o = {}) {
    if (typeof P === 'string') P = JSON.parse(P);
    const size = P.cams.map(c => [c.w || 1280, c.h || 720]), lab = d => (d.seg.m ? segLabel(d.seg) : '0') + '@' + Math.round(d.x * 170) + ',' + Math.round(d.y * 170) + (d.alt ? '?' : '');
    const load = u => u ? new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = u; }) : null;
    const px = L => Promise.all(L.map(async (u, i) => { const im = await load(u); if (!im) return null; const c = document.createElement('canvas'); [c.width, c.height] = size[i]; const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); return [g.getImageData(0, 0, c.width, c.height).data.buffer]; }));
    const E = P.shots.find(s => s.kind === 'leer') || P.shots[0], I = await px(E.img); let x = P.cams.map(c => c.cal && c.cal.x), g = P.g || null, cal = 'gespeichert';
    if (o.cal === false || x.some(v => !v)) {
      const Q = rvJob({ do: 'seek', imgs: I, size }); if (Q.P.some(p => !p)) return { cal: 'Board nicht gefunden', guete: Q.v };
      const C = rvJob({ do: 'cal', imgs: I, size, P: Q.P, turn: 'must' }); if (!C.x) return { cal: C.ask ? '20 unklar' : 'passt nicht', C }; x = C.x; g = C.g; cal = 'neu: ' + C.mm.map(v => v.toFixed(2)).join('/') + ' mm';
    }
    const start = (I, x, g, shape) => rvJob({ do: 'start', imgs: I, size, x, g, shape: shape || null }), shots = [], fix = [];
    start(I, x, g, P.shape);
    for (const s of P.shots) {
      const J = await px(s.img), R = rvJob({ do: 'step', imgs: J, size, info: { hand: false } });
      shots.push({ art: s.kind, damals: (s.darts || []).map(d => d && d.dart).join(' '), jetzt: R.ev + ' ' + R.add.map(lab).join(' '), stecken: R.n });
    }
    for (const f of P.fix || []) {
      if (!f.before || !f.after || !f.cams.every(c => c.x)) { fix.push({ war: f.was, richtig: f.now, jetzt: 'Bilder fehlen' }); continue; }
      const fx = f.cams.map(c => c.x); start(await px(f.empty || f.before), fx, f.g, f.shape); if (f.empty) rvJob({ do: 'step', imgs: await px(f.before), size, info: { hand: false } }); const R = rvJob({ do: 'step', imgs: await px(f.after), size, info: { hand: false } });
      fix.push({ war: f.was, richtig: f.now, jetzt: R.ev + ' ' + R.add.map(lab).join(' ') });
    }
    return { cal, shots, fix };
  };
})();
