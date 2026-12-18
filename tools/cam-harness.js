// Testkamera für die Kamera-Erkennung (nur für Tests im Browser, nicht Teil der App):
// echtes 3D-Board mit Drähten, Darts mit dünner Stahlspitze, Schatten, Rauschen und Belichtungsschwankung,
// gesehen von einer schräg stehenden Handykamera. camEval() misst Trefferquote und Fehler in Millimetern.
(function () {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => mul(a, 1 / Math.hypot(...a));
  const RING = [6.35, 15.9, 99, 107, 162, 170].map(x => x / 170);
  const DARK = [20, 18, 13, 10, 2, 3, 7, 8, 14, 12];
  let SEED = 7;
  const rnd = () => { SEED = (SEED * 16807) % 2147483647; return (SEED - 1) / 2147483646; };

  window.camSim = async function (o = {}) {
    SEED = o.seed || 7;
    if (typeof ACCT_GATE !== 'undefined') ACCT_GATE = false;
    const W = o.w || 720, H = o.h || 960;
    const pos = o.pos || [-1.7, -1.15, 3.3], f = (o.fl || .95) * W, cx = W / 2, cy = H / 2;
    const fwd = norm(sub(o.look || [.1, .05, 0], pos)), r0 = norm(cross(fwd, [0, 1, 0])), d0 = cross(fwd, r0);
    const rl = (o.roll || 0) * Math.PI / 180, right = add(mul(r0, Math.cos(rl)), mul(d0, Math.sin(rl))), down = add(mul(d0, Math.cos(rl)), mul(r0, -Math.sin(rl)));
    const proj = P => { const d = sub(P, pos), z = dot(d, fwd); return [f * dot(d, right) / z + cx, f * dot(d, down) / z + cy, z]; };
    const world = (bx, by, z = 0) => [bx, -by, z];
    const BP = [[0, -1], [1, 0], [0, 1], [-1, 0]], IP = BP.map(p => proj(world(p[0], p[1])).slice(0, 2));
    const Hc = camHomog(IP, BP);
    // Board einmal sauber zeichnen (2×2 Abtastung pro Pixel)
    const C = document.createElement('canvas'); C.width = W; C.height = H;
    const g = C.getContext('2d', { willReadFrequently: true });
    const bg = g.createImageData(W, H), wire = .0065;
    const RED = [196, 38, 40], GRN = [28, 138, 70], DK = [30, 30, 32], LT = [232, 222, 196], WIRE = [196, 198, 204];
    const colorAt = (u, v) => {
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
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let a = 0, b = 0, c = 0;
      for (const [sx, sy] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) {
        const [u, v] = camMap(Hc, x + sx, y + sy), col = colorAt(u, v), L = 1.04 - .1 * (u * .4 + v * .6);
        a += col[0] * L; b += col[1] * L; c += col[2] * L;
      }
      const k = (y * W + x) * 4; bg.data[k] = a / 4; bg.data[k + 1] = b / 4; bg.data[k + 2] = c / 4; bg.data[k + 3] = 255;
    }
    const darts = [], Ld = norm(o.light || [-.35, 1, .8]);
    const line = (A, B, dia, col, cap) => {
      const a = proj(A), b = proj(B);
      g.strokeStyle = col; g.lineWidth = Math.max(.5, f * dia / ((a[2] + b[2]) / 2)); g.lineCap = cap || 'round';
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    };
    function paintDart(d) {
      const T = world(d.x, d.y), P = s => add(T, mul(d.u, s));
      if (o.shadow) {   // weicher Schatten auf dem Board
        const sp = [0, .16, .42, .62, .8].map(s => { const Q = P(s); return proj(sub(Q, mul(Ld, Q[2] / Ld[2]))); });
        g.save(); g.globalAlpha = .3; g.filter = 'blur(1.5px)'; g.strokeStyle = '#000'; g.lineCap = 'round'; g.lineWidth = f * .03 / sp[1][2];
        g.beginPath(); g.moveTo(sp[0][0], sp[0][1]); for (const p of sp.slice(1)) g.lineTo(p[0], p[1]); g.stroke(); g.restore();
      }
      line(P(0), P(.165), .014, o.pointCol || '#b4b6bb', 'butt');   // Stahlspitze (≈ 28 mm), endet am Board
      line(P(.16), P(.42), .042, '#4d5058');                 // Barrel
      line(P(.18), P(.40), .012, '#a3a7b0');                 // Glanzlicht
      line(P(.42), P(.62), .03, '#18181a');                  // Schaft
      const e1 = norm(cross(d.u, [0, 1, .2])), e2 = cross(d.u, e1);
      g.fillStyle = d.col; g.globalAlpha = .94;
      for (const e of [e1, e2]) {
        const q = [P(.6), add(P(.7), mul(e, .17)), add(P(.88), mul(e, .17)), P(.88), add(P(.88), mul(e, -.17)), add(P(.7), mul(e, -.17))].map(proj);
        g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (const p of q.slice(1)) g.lineTo(p[0], p[1]); g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    }
    const t0 = performance.now();
    function paint() {
      g.putImageData(bg, 0, 0);
      for (const d of [...darts].sort((a, b) => proj(world(b.x, b.y))[2] - proj(world(a.x, a.y))[2])) paintDart(d);
      if (o.blur) { g.filter = `blur(${o.blur}px)`; g.drawImage(C, 0, 0); g.filter = 'none'; }
      if (o.noise || o.drift) {
        const im = g.getImageData(0, 0, W, H), a = im.data, n = o.noise || 0, k = 1 + (o.drift || 0) * Math.sin((performance.now() - t0) / 1300);
        const kb = 1 + (o.drift || 0) * .5 * Math.cos((performance.now() - t0) / 1700);
        for (let i = 0; i < a.length; i += 4) {
          a[i] = a[i] * k + (Math.random() - .5) * n; a[i + 1] = a[i + 1] * k + (Math.random() - .5) * n; a[i + 2] = a[i + 2] * k * kb + (Math.random() - .5) * n;
        }
        g.putImageData(im, 0, 0);
      }
    }
    clearInterval(window.__hp); window.__hp = setInterval(paint, 70); paint();
    // Kalibrierung: exakt, mit Klick-Fehler (calErr Pixel) oder automatisch
    const truthCal = IP.map(([x, y]) => [x / W, y / H]);
    const evs = [];
    if (!window.__origEv) window.__origEv = camEvent;
    window.camEvent = ev => { evs.push(ev); window.__origEv(ev); };
    show(`<div class="page cam-page"><div class="pagehead"><div class="t"><h1>Kamera-Test</h1></div></div><div class="cam-slot"></div>
      <div class="cam-info" id="cam-info"></div><div class="cam-darts" id="cam-darts"></div></div>`);
    camStop(); CAM.page = true;
    const ce = o.calErr || 0;
    APP.settings.camCal = o.autocal ? null : truthCal.map(([x, y]) => [x + (rnd() - .5) * 2 * ce / W, y + (rnd() - .5) * 2 * ce / H]);
    await camStart(C.captureStream(15)); CAM.page = true; camLayout();
    if (o.autocal) { await new Promise(r => setTimeout(r, 700)); window.__acal = await camCalAuto(); }
    const truthHn = camHomog(BP, truthCal);
    return { W, H, darts, evs, proj, world, truthCal, truthHn, paint, C, rnd, sleep: ms => new Promise(r => setTimeout(r, ms)) };
  };

  // Abweichung der Kalibrierung in mm (Mittel / größte) an Punkten auf Bull, Triple und Doppel
  window.camCalErr = function (S) {
    if (!CAM.H) return null;
    const e = [];
    for (const r of [.1, .6, .98]) for (let k = 0; k < 20; k++) {
      const a = k / 20 * Math.PI * 2, p = [r * Math.cos(a), r * Math.sin(a)], q = camMap(S.truthHn, p[0], p[1]), b = camMap(CAM.H, q[0], q[1]);
      e.push(Math.hypot(b[0] - p[0], b[1] - p[1]) * 170);
    }
    return { mean: +(e.reduce((a, b) => a + b) / e.length).toFixed(2), max: +Math.max(...e).toFixed(2) };
  };

  // gleiche Würfe wie camEval (gleicher Zufall), für die Fehlersuche
  window.camThrows = function (n, o = {}) {
    let SD = o.seed || 7; const r_ = () => { SD = (SD * 16807) % 2147483647; return (SD - 1) / 2147483646; };
    const th = [];
    for (let i = 0; i < n; i++) {
      const z = r_(), r = z < .25 ? CAM_R.t1 + r_() * (CAM_R.t2 - CAM_R.t1) : z < .45 ? CAM_R.d1 + r_() * (1 - CAM_R.d1) : z < .55 ? r_() * CAM_R.obull : Math.sqrt(r_()) * .99;
      const a = r_() * Math.PI * 2, x = r * Math.cos(a), y = -r * Math.sin(a), tl = o.tilt == null ? .3 : o.tilt;
      th.push([x, y, norm([(r_() - .5) * tl, (r_() * .8 + .1) * tl, 1])]);
    }
    return th;
  };
  // einzelne Würfe genau ansehen: Abweichung entlang/quer zur erkannten Achse (px) und Protokoll
  window.camDbg = async function (o, throws) {
    const S = await camSim(o); await S.sleep(1500);
    const out = [];
    for (const [x, y, u] of throws) {
      const before = S.evs.length; CAM.debug = [];
      S.darts.push({ x, y, u, col: '#1e6fd6' });
      await S.sleep(o.wait || 1300);
      const evs = S.evs.slice(before), t = S.proj(S.world(x, y)), tn = [t[0] / S.W, t[1] / S.H], e = evs.find(e => e.dart);
      let along = null;
      if (e && CAM.dbg && CAM.dbg.axis) {
        const [a0, a1] = CAM.dbg.axis, ax = (a1[0] - a0[0]) * S.W, ay = (a1[1] - a0[1]) * S.H, al = Math.hypot(ax, ay);
        const dx = (e.at[0] - tn[0]) * S.W, dy = (e.at[1] - tn[1]) * S.H;
        along = [+((dx * ax + dy * ay) / al).toFixed(1), +((-dx * ay + dy * ax) / al).toFixed(1), +al.toFixed(0)];
      }
      const f = S.proj([x + u[0] * .88, -y + u[1] * .88, u[2] * .88]);
      out.push(segLabel(camSeg(x, y)) + ' ' + JSON.stringify(tn.map(v => +v.toFixed(3))) + ' dir' + JSON.stringify([f[0] - t[0], f[1] - t[1]].map(v => +v.toFixed(0))) + ' → '
        + evs.map(e => e.dart ? segLabel(e.dart) + ' ' + (Math.hypot(e.board[0] - x, e.board[1] - y) * 170).toFixed(1) + 'mm' : e.reset ? 'reset' : e.pulled ? 'pulled' : '?').join(',')
        + ' | entlang/quer ' + JSON.stringify(along) + ' | ' + JSON.stringify(CAM.debug));
      if (S.darts.length === 3) { await S.sleep(200); S.darts.length = 0; await S.sleep(1500); }
    }
    return out.join('\n');
  };

  // n Würfe, jeweils 3 pro Aufnahme, dann ziehen. Ergebnis: richtige Felder, Fehler in mm (Median / 90 %)
  window.camEval = async function (n = 15, o = {}) {
    const S = await camSim(o), out = [];
    await S.sleep(1500);
    const calErrPx = CAM.cal ? CAM.cal.map((p, i) => +Math.hypot((p[0] - S.truthCal[i][0]) * S.W, (p[1] - S.truthCal[i][1]) * S.H).toFixed(1)) : null;
    const ce = camCalErr(S);
    if (o.calOnly) return { calErrPx, calMM: ce, acal: window.__acal && (window.__acal.err || { mm: +window.__acal.mm.toFixed(2), fit: +window.__acal.fit.toFixed(2) }) };
    const cols = ['#1e6fd6', '#e8c02a', '#d2342a', '#22b07a', '#f2f2f2'];
    const TH = camThrows(n, o);
    for (let i = 0; i < n; i++) {
      const [x, y, u] = TH[i];
      const before = S.evs.length;
      S.darts.push({ x, y, u, col: cols[i % cols.length] });
      await S.sleep(o.wait || 1300);
      const ev = S.evs.slice(before).find(e => e.dart);
      out.push({ truth: segLabel(camSeg(x, y)), got: ev ? segLabel(ev.dart) + (ev.unsure ? '?' : '') : '–', err: ev ? Math.hypot(ev.board[0] - x, ev.board[1] - y) * 170 : null });
      if (S.darts.length === 3) { await S.sleep(200); S.darts.length = 0; await S.sleep(1500); }
    }
    const errs = out.filter(r => r.err != null).map(r => r.err).sort((a, b) => a - b);
    return {
      ok: out.filter(r => r.truth === r.got.replace('?', '')).length, n, miss: out.filter(r => r.got === '–').length, unsure: out.filter(r => r.got.endsWith('?')).length,
      medMM: errs.length ? +errs[errs.length >> 1].toFixed(1) : null, p90MM: errs.length ? +errs[Math.min(errs.length - 1, Math.floor(errs.length * .9))].toFixed(1) : null,
      calErrPx, calMM: ce, list: out.map(r => r.truth + '→' + r.got + (r.err != null ? ' ' + r.err.toFixed(0) : '')).join(' | ')
    };
  };
})();
