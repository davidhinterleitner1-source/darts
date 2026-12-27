/* ============================================================
   Online-Selbsttest (ohne Browser, ohne echtes Firebase)
   Mehrere "Geräte" (je eine eigene App-Instanz) teilen sich eine
   nachgebaute Firestore-Datenbank, die auch die Sicherheitsregeln
   prüft. Getestet werden: Konto-Abgleich zwischen zwei Geräten,
   Freundschaftsanfragen, Fernduell X01 (Sätze/Legs) und Cricket
   inklusive Korrekturen und Aufgeben.

   Aufruf im Projektordner:  node tools/test-online.js
   Endet mit Exit-Code 1, wenn ein Fehler auftritt.
   ============================================================ */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const FILES = [...html.matchAll(/<script src="(js\/[\w-]+\.js)"/g)].map(m => m[1]);

/* ---------------- nachgebaute Firestore-Datenbank ---------------- */
const DB = new Map();                 // Pfad → Daten
const LIS = new Map();                // Pfad → Set von Beobachtern
const clone = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const denials = [];
let autoId = 0;

// Regeln wie in der Firebase-Konsole (Build 73)
function rule(op, p, uid, before, after) {
  const [col, id] = p.split('/');
  if (col === 'live' && op === 'get') return true;             // Live-Link: jeder darf zuschauen, auch ohne Konto
  if (!uid) return false;
  const B = () => { if (!before) throw new Error('resource == null'); return before; };
  try {
    switch (col) {
      case 'users': return id === uid;
      case 'pub': return op === 'get' ? true : id === uid;
      case 'codes':
        if (op === 'get') return true;
        if (op === 'create') return after.uid === uid;
        if (op === 'delete') return B().uid === uid;
        return false;
      case 'reqs':
        if (op === 'get') return B().from === uid || B().to === uid;
        if (op === 'create') return after.from === uid;
        if (op === 'update') return B().to === uid;
        if (op === 'delete') return B().from === uid || B().to === uid;
        return false;
      case 'duels':
        if (op === 'get') return B().st === 'wait' || B().a === uid || B().b === uid || B().inv === uid;
        if (op === 'create') return after.a === uid;
        if (op === 'update') return B().a === uid || B().b === uid || (B().st === 'wait' && after.b === uid);
        if (op === 'delete') return B().a === uid;
        return false;
      case 'live':
        if (op === 'create') return after.owner === uid;
        if (op === 'update') return B().owner === uid && after.owner === uid;
        if (op === 'delete') return B().owner === uid;
        return false;
      case 'leagues':
        if (op === 'get') return B().st === 'open' || B().members.includes(uid);
        if (op === 'create') return after.owner === uid && after.members.includes(uid);
        if (op === 'update') return B().members.includes(uid) || (B().st === 'open' && after.members.includes(uid));
        if (op === 'delete') return B().owner === uid;
        return false;
    }
  } catch (e) { return false; }
  return false;
}
// Abfragen: Firestore erlaubt sie nur, wenn die Bedingungen die Regel garantieren
function ruleList(col, uid, wh) {
  if (!uid) return false;
  const eq = (f, v) => wh.some(w => w.f === f && w.op === '==' && w.v === v);
  if (col === 'pub' || col === 'codes') return true;
  if (col === 'reqs') return eq('from', uid) || eq('to', uid);
  if (col === 'duels') return eq('st', 'wait') || eq('a', uid) || eq('b', uid) || eq('inv', uid);
  if (col === 'live') return false;
  if (col === 'leagues') return eq('st', 'open') || wh.some(w => w.f === 'members' && w.op === 'array-contains' && w.v === uid);
  return false;
}
const deny = (dev, what) => { denials.push(`${dev.name}: ${what}`); const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; return e; };
const notify = p => { for (const fn of [...(LIS.get(p) || [])]) setTimeout(fn, 2); };
function setPath(o, k, v) { const ks = k.split('.'); let t = o; while (ks.length > 1) { const x = ks.shift(); t[x] = t[x] || {}; t = t[x]; } t[ks[0]] = v; }

function makeD(dev) {
  const uid = () => dev.uid;
  const docSnap = p => { const d = DB.get(p); return { id: p.split('/').pop(), ref: { path: p, id: p.split('/').pop() }, exists: () => d !== undefined, data: () => clone(d) }; };
  const check = (op, p, before, after) => { if (!rule(op, p, uid(), before, after)) throw deny(dev, `${op} ${p}`); };
  const write = (p, data) => { if (data === undefined) DB.delete(p); else DB.set(p, clone(data)); notify(p); };
  const opSet = (p, data) => { const b = DB.get(p); check(b === undefined ? 'create' : 'update', p, b, data); return () => write(p, data); };
  const opUpdate = (p, patch) => {
    const b = DB.get(p); if (b === undefined) { const e = new Error('No document to update'); e.code = 'not-found'; throw e; }
    const a = clone(b); for (const [k, v] of Object.entries(patch)) setPath(a, k, clone(v));
    check('update', p, b, a); return () => write(p, a);
  };
  const opDel = p => { const b = DB.get(p); if (b !== undefined) check('delete', p, b, null); return () => write(p, undefined); };
  const D = {
    getFirestore: () => ({}),
    collection: (db, c) => ({ type: 'col', path: c, id: c }),
    doc: (a, ...segs) => {
      if (a && a.type === 'col' && !segs.length) { const id = 'id' + (++autoId); return { path: a.path + '/' + id, id }; }
      const p = (a && a.type === 'col' ? [a.path, ...segs] : segs).join('/'); return { path: p, id: p.split('/').pop() };
    },
    getDoc: async r => { const b = DB.get(r.path); check('get', r.path, b, null); return docSnap(r.path); },
    setDoc: async (r, d) => opSet(r.path, d)(),
    updateDoc: async (r, u) => opUpdate(r.path, u)(),
    deleteDoc: async r => opDel(r.path)(),
    addDoc: async (c, d) => { const id = 'id' + (++autoId), p = c.path + '/' + id; opSet(p, d)(); return { id, path: p }; },
    where: (f, op, v) => ({ f, op, v }),
    query: (c, ...wh) => ({ type: 'query', col: c.path, wh }),
    getDocs: async q => {
      const col = q.type === 'query' ? q.col : q.path, wh = q.wh || [];
      if (!ruleList(col, uid(), wh)) throw deny(dev, `list ${col} ${JSON.stringify(wh)}`);
      const docs = [...DB.keys()].filter(p => p.startsWith(col + '/') && p.split('/').length === col.split('/').length + 1)
        .filter(p => wh.every(w => w.op === '==' ? DB.get(p)[w.f] === w.v : w.op === 'array-contains' ? (DB.get(p)[w.f] || []).includes(w.v) : true)).map(docSnap);
      return { docs, empty: !docs.length, size: docs.length, forEach: f => docs.forEach(f) };
    },
    runTransaction: async (db, fn) => {
      for (let attempt = 0; attempt < 5; attempt++) {
        const seen = new Map(), ops = [];
        const tx = {
          get: async r => { const b = DB.get(r.path); check('get', r.path, b, null); seen.set(r.path, JSON.stringify(b)); return docSnap(r.path); },
          set: (r, d) => { ops.push(opSet(r.path, d)); return tx; },
          update: (r, u) => { ops.push(opUpdate(r.path, u)); return tx; },
          delete: r => { ops.push(opDel(r.path)); return tx; },
        };
        const res = await fn(tx);
        if ([...seen].every(([p, j]) => JSON.stringify(DB.get(p)) === j)) { ops.forEach(o => o()); return res; }
      }
      throw new Error('Transaktion: zu viele Konflikte');
    },
    writeBatch: () => { const ops = []; const b = { set: (r, d) => { ops.push(['s', r, d]); return b; }, update: (r, u) => { ops.push(['u', r, u]); return b; }, delete: r => { ops.push(['d', r]); return b; },
      commit: async () => { const fns = ops.map(([k, r, d]) => k === 's' ? opSet(r.path, d) : k === 'u' ? opUpdate(r.path, d) : opDel(r.path)); fns.forEach(f => f()); } }; return b; },
    onSnapshot: (r, cb, err) => {
      let on = true;
      const fire = () => {
        if (!on) return;
        if (!rule('get', r.path, uid(), DB.get(r.path), null)) { on = false; LIS.get(r.path).delete(fire); if (err) err(deny(dev, 'listen ' + r.path)); else denials.push(`${dev.name}: listen ${r.path} (ohne Fehlerbehandlung)`); return; }
        try { cb(docSnap(r.path)); } catch (e) { dev.errors.push('Listener: ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
      };
      if (!LIS.has(r.path)) LIS.set(r.path, new Set());
      LIS.get(r.path).add(fire); setTimeout(fire, 2);
      return () => { on = false; LIS.get(r.path).delete(fire); };
    },
  };
  return D;
}

/* ---------------- ein Gerät = eine App-Instanz ---------------- */
function domStub() {
  const cache = new Map();
  const mk = () => {
    const own = {};
    const p = new Proxy(function () { }, {
      get(t, k) {
        if (k in own) return own[k];
        if (k === Symbol.toPrimitive) return () => '';
        if (k === Symbol.iterator) return function* () { };
        if (k === 'then') return undefined;
        if (k === 'length' || k === 'scrollTop' || k === 'offsetWidth' || k === 'offsetHeight' || k === 'clientWidth' || k === 'scrollHeight') return 0;
        if (k === 'value' || k === 'innerHTML' || k === 'textContent' || k === 'innerText') return '';
        if (k === 'querySelectorAll' || k === 'getElementsByTagName') return () => [];
        if (k === 'getBoundingClientRect') return () => ({ top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 });
        if (k === 'contains' || k === 'matches') return () => false;
        if (k === 'closest') return () => null;
        if (['parentElement', 'parentNode', 'offsetParent', 'nextElementSibling', 'previousElementSibling', 'firstElementChild', 'lastElementChild', 'firstChild', 'lastChild', 'nextSibling', 'previousSibling'].includes(k)) return null;
        return p;
      },
      set(t, k, v) { own[k] = v; return true; },
      apply() { return p; },
      construct() { return p; },
    });
    return p;
  };
  // nur Elemente mit Kennung (#…) gibt es – Klassen-Suchen liefern nichts, wie auf einer leeren Seite
  const q = sel => { if (!/^#[\w-]+$/.test(sel)) return null; if (!cache.has(sel)) cache.set(sel, mk()); return cache.get(sel); };
  const document = mk();
  Object.assign(document, {
    querySelector: s => q(s), getElementById: id => q('#' + id), querySelectorAll: () => [], createElement: () => mk(),
    addEventListener() { }, removeEventListener() { }, body: mk(), head: mk(), documentElement: mk(), visibilityState: 'visible', hidden: false,
  });
  return { document, q, mk };
}

function makeDevice(name, uid, email) {
  const store = {};
  const localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
    key: i => Object.keys(store)[i] ?? null, get length() { return Object.keys(store).length; }, clear() { for (const k in store) delete store[k]; } };
  const { document, q, mk } = domStub();
  const dev = { name, uid, email, errors: [], toasts: [], store, q };
  const ctx = {
    console: { log() { }, warn() { }, error() { }, info() { } }, localStorage, sessionStorage: localStorage, document, Math, Date, JSON, Promise,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval() { }, requestAnimationFrame: f => setTimeout(f, 0), cancelAnimationFrame() { },
    navigator: { onLine: true, userAgent: 'node-test', vibrate() { }, storage: undefined, serviceWorker: undefined, mediaDevices: undefined, share: undefined, clipboard: { writeText: async () => { } } },
    location: { href: 'http://test/', origin: 'http://test', protocol: 'http:', host: 'test', pathname: '/', reload() { }, search: '' },
    history: { replaceState() { }, pushState() { } }, performance: { now: () => Date.now(), getEntriesByType: () => [] },
    CompressionStream, DecompressionStream, Response, Blob, TextEncoder, TextDecoder, btoa, atob, crypto, URL, structuredClone,
    Image: function () { return mk(); }, Audio: function () { return mk(); }, FileReader: function () { return mk(); },
    confirm: () => true, alert() { }, prompt: () => null, matchMedia: () => ({ matches: false, addEventListener() { }, addListener() { } }),
    addEventListener() { }, removeEventListener() { }, getComputedStyle: () => mk(), scrollTo() { }, scrollY: 0, innerWidth: 390, innerHeight: 844,
    MutationObserver: function () { return { observe() { }, disconnect() { } }; }, ResizeObserver: function () { return { observe() { }, disconnect() { } }; },
    IntersectionObserver: function () { return { observe() { }, disconnect() { }, unobserve() { } }; },
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  const src = FILES.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n');
  vm.runInContext(src, ctx, { filename: name });
  dev.ctx = ctx;
  dev.run = code => vm.runInContext(code, ctx);
  ctx.__D = makeD(dev);
  ctx.__dev = dev;
  dev.run(`
    toast = m => __dev.toasts.push(String(m));
    snapshotNow = async () => null; backupMaybe = () => Promise.resolve(null);
    speak = () => {}; if (typeof sfx === 'function') sfx = () => {}; if (typeof callScore === 'function') callScore = () => {};
    FB.mods = { D: __D, U: { signOut: async () => {} }, A: {} }; FB.db = {}; FB.user = { uid: ${JSON.stringify(uid)}, email: ${JSON.stringify(email)}, providerData: [] }; FB.ready = Promise.resolve(FB);
    SYNCM.uid = ${JSON.stringify(uid)}; SYNCM.email = ${JSON.stringify(email)}; SYNCM.device = ${JSON.stringify(name)}; delete SYNCM.noAcct; saveSyncMeta();
    loadPhotos(); loadApp();
  `);
  return dev;
}

/* ---------------- Hilfen ---------------- */
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 4000, what = 'Bedingung') { const t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true; } catch (e) { } await sleep(20); } throw new Error('Zeitüberschreitung: ' + what); }
const step = async (name, fn) => { const n0 = fails.length; try { await Promise.race([fn(), sleep(15000).then(() => { throw new Error('Schritt hängt (15 s)'); })]); console.log((fails.length > n0 ? '  ✗ ' : '  ✓ ') + name); } catch (e) { fails.push(name + ': ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')); console.log('  ✗ ' + name); } };

(async () => {
  console.log('Online-Selbsttest');
  const A = makeDevice('Gerät A', 'uA', 'a@test.invalid');
  const A2 = makeDevice('Gerät A (iPad)', 'uA', 'a@test.invalid');
  const B = makeDevice('Gerät B', 'uB', 'b@test.invalid');
  const C = makeDevice('Gerät C', 'uC', 'c@test.invalid');
  A.run(`addProfile({ name: 'Anna Alt', nick: '', country: 'AUT' }); APP.settings.tourDone = 1; saveApp();
    newCareer({ name: 'Anna Alt', nick: '', country: 'AUT', home: 'Wien', walkon: '', estAvg: 60, diff: 'standard', startCard: true, birth: '2000-05-17', arm: 'R', age: 26, mode: 'card' }, 1); S.money = 4242; save(); unloadCareer();`);
  B.run(`addProfile({ name: 'Ben Berg', nick: '', country: 'GER' }); APP.settings.tourDone = 1; saveApp();`);
  C.run(`addProfile({ name: 'Cleo Kern', nick: '', country: 'SUI' }); APP.settings.tourDone = 1; saveApp();`);

  /* ---- Konto-Abgleich ---- */
  await step('Abgleich: Gerät A lädt hoch', async () => {
    await A.run('acctSyncNow(true)');
    check(DB.has('users/uA/sync/hdr'), 'Kein Online-Stand nach dem Hochladen');
  });
  await step('Abgleich: zweites Gerät übernimmt den Stand', async () => {
    await A2.run('acctSyncNow(true)');
    const r = A2.run(`({ n: APP.profiles.length, name: APP.profiles[0] && APP.profiles[0].name, slot: hasSlot(1), money: loadSlot(1) && S.money })`);
    check(r.n === 1 && r.name === 'Anna Alt', 'Profil nicht übernommen ' + JSON.stringify(r));
    check(r.slot && r.money === 4242, 'Karriere nicht übernommen ' + JSON.stringify(r));
    A2.run('unloadCareer()');
  });
  await step('Abgleich: Änderung am zweiten Gerät kommt auf Gerät A an', async () => {
    await sleep(20);
    A2.run(`loadSlot(1); S.money = 9999; save(); unloadCareer();`);
    await A2.run('acctSyncNow(true)');
    await A.run('acctSyncNow(true)');
    const m = A.run('loadSlot(1) && S.money'); A.run('unloadCareer()');
    check(m === 9999, 'Gerät A hat den neueren Stand nicht geladen (Geld ' + m + ')');
  });
  await step('Abgleich: Kamera-Einrichtung bleibt auf jedem Gerät und zählt nicht als neuer Stand', async () => {
    const ring = { aligned: true, cams: [{ id: 'usb0', label: 'USB Camera', cal: { x: [1, 2, 3] } }] }, get = (D, k) => JSON.stringify(D.run(`APP.settings.${k}`) || null);
    const money = (D, v) => { const m = D.run(`loadSlot(1) && (S.money${v ? ' = ' + v + ', save(), S.money' : ''})`); D.run('unloadCareer()'); return m; };
    await A.run('acctSyncNow(true)'); await A2.run('acctSyncNow(true)'); await sleep(20);
    // Ring am PC eingerichtet, danach am Handy weitergespielt: Der PC lädt den Stand vom Handy und behält den Ring
    A.run(`APP.settings.camMulti = ${JSON.stringify(ring)}; saveApp()`); await sleep(20); money(A2, 6666); await A2.run('acctSyncNow(true)'); await A.run('acctSyncNow(true)');
    check(money(A) === 6666 && get(A, 'camMulti') === JSON.stringify(ring), 'Kamera-Ring verschwindet, wenn am Handy weitergespielt wurde: ' + get(A, 'camMulti') + ' Geld ' + money(A));
    A.run('delete APP.settings.camMulti; saveApp()'); await A.run('acctSyncNow(true)'); await sleep(20);
    // am Handy weitergespielt, danach am PC nur den Kamera-Ring eingerichtet: Der Stand vom Handy gilt, der Ring bleibt
    A2.run('APP.settings.camCal = [[1, 1]]; saveApp()'); money(A2, 7777); await A2.run('acctSyncNow(true)'); await sleep(20);
    A.run(`APP.settings.camMulti = ${JSON.stringify(ring)}; APP.settings.camAuto = true; saveApp()`); await A.run('acctSyncNow(true)');
    check(money(A) === 7777, 'Kamera-Einrichtung am PC hat den neueren Stand vom Handy überschrieben (Geld ' + money(A) + ')');
    check(get(A, 'camMulti') === JSON.stringify(ring) && A.run('APP.settings.camAuto') === true, 'Kamera-Ring am PC ist nach dem Abgleich weg: ' + get(A, 'camMulti'));
    check(JSON.stringify(A.run('JSON.parse(localStorage.getItem(APP_KEY)).settings.camMulti')) === JSON.stringify(ring), 'Kamera-Ring am PC nicht gespeichert');
    check(get(A, 'camCal') === '[[1,1]]', 'Ohne eigene Handy-Kalibrierung gilt die mitgebrachte: ' + get(A, 'camCal'));
    // und umgekehrt: Der PC spielt weiter, das Handy behält seine Kalibrierung
    await sleep(20); A.run('APP.settings.camCal = [[9, 9]]; saveApp()'); money(A, 9999); await A.run('acctSyncNow(true)'); await A2.run('acctSyncNow(true)');
    check(money(A2) === 9999 && get(A2, 'camCal') === '[[1,1]]', 'Handy-Kalibrierung überschrieben: ' + get(A2, 'camCal') + ' Geld ' + money(A2));
    // neues Gerät (oder Browser-Daten gelöscht): die Einrichtung kommt aus dem Konto zurück
    A2.run('delete APP.settings.camMulti; saveApp()'); money(A, 9998); await A.run('acctSyncNow(true)'); await A2.run('acctSyncNow(true)');
    check(get(A2, 'camMulti') === JSON.stringify(ring), 'Einrichtung kommt nicht aus dem Konto zurück: ' + get(A2, 'camMulti'));
    // nur an der Kamera etwas geändert: nichts hochzuladen
    const at = DB.get('users/uA/sync/hdr').savedAt; await sleep(20); A.run('APP.settings.camMulti.aligned = false; saveApp()'); await A.run('acctSyncNow(true)');
    check(DB.get('users/uA/sync/hdr').savedAt === at, 'Kamera-Änderung allein wurde als neuer Stand hochgeladen');
  });
  await step('Abgleich: Fremdes Konto kann den Stand nicht lesen', async () => {
    let denied = false;
    try { await B.run(`FB.mods.D.getDoc(FB.mods.D.doc(FB.db, 'users', 'uA', 'sync', 'hdr'))`); } catch (e) { denied = e.code === 'permission-denied'; }
    check(denied, 'Gerät B durfte den Stand von A lesen');
    denials.length = 0;
  });

  /* ---- Freunde ---- */
  let codeA;
  await step('Freunde: Spielerkarten und Codes', async () => {
    await A.run('socPublish(true)'); await B.run('socPublish(true)');
    codeA = A.run('SYNCM.fcode');
    check(/^[A-Z0-9]{6}$/.test(codeA || ''), 'Kein Freundescode für A');
    check(DB.get('pub/uA') && DB.get('pub/uA').name === 'Anna Alt', 'Spielerkarte A fehlt');
    check(DB.get('codes/' + codeA) && DB.get('codes/' + codeA).uid === 'uA', 'Code A zeigt nicht auf A');
  });
  await step('Freunde: belegter Code wird übersprungen', async () => {
    // B soll denselben Code würfeln wie A → Regel verweigert, nächster Versuch
    const codeB = B.run('SYNCM.fcode');
    B.run(`delete SYNCM.fcode; let __n = 0; const __orig = socCode; socCode = () => (__n++ === 0 ? ${JSON.stringify(codeA)} : __orig());`);
    await B.run(`FB.mods.D.deleteDoc(socRef('codes', ${JSON.stringify(codeB)})).then(() => FB.mods.D.setDoc(socRef('pub', 'uB'), Object.assign(socMyCard(), { code: null })))`);
    const c = await B.run('socEnsureCode()');
    check(c && c !== codeA, 'Belegter Code wurde nicht übersprungen: ' + c);
    check(DB.get('codes/' + codeA).uid === 'uA', 'Code von A wurde überschrieben');
    await B.run('socPublish(true)');
    denials.length = 0;   // die eine Ablehnung war gewollt
  });
  await step('Freunde: Anfrage senden, annehmen, beide befreundet', async () => {
    B.q('#fr_code').value = codeA.toLowerCase();
    await B.run('socReqRefresh().then(() => socAddFriend())');
    check(B.run('SOC.outReq.length') === 1, 'Anfrage nicht als gesendet vermerkt');
    check(!B.run('socIsFriend("uA")'), 'B ist ohne Annahme schon befreundet');
    await A.run('socReqRefresh()');
    const inc = A.run('SOC.inReq.map(r => [r.id, r.fromName])');
    check(inc.length === 1 && inc[0][1] === 'Ben Berg', 'A sieht die Anfrage nicht ' + JSON.stringify(inc));
    await A.run(`socReqAnswer(${JSON.stringify(inc[0] && inc[0][0])}, true)`);
    check(A.run('socIsFriend("uB")'), 'A hat B nach Annahme nicht als Freund');
    await B.run('socReqRefresh()');
    check(B.run('socIsFriend("uA")'), 'B hat A nach Annahme nicht als Freund');
    check(![...DB.keys()].some(k => k.startsWith('reqs/')), 'Erledigte Anfrage liegt noch in der Datenbank');
    await A.run('socLoadFriends(true)');
    check(A.run('SOC.friends.uB && SOC.friends.uB.name') === 'Ben Berg', 'Bestenliste: Karte von B nicht geladen');
  });
  await step('Freunde: Freundschaft beenden wirkt auf beiden Seiten', async () => {
    await A.run('socRemoveFriend("uB")');
    await B.run('socReqRefresh()');
    check(!A.run('socIsFriend("uB")') && !B.run('socIsFriend("uA")'), 'Freundschaft nicht beidseitig beendet');
  });
  await step('Freunde: Anfrage ablehnen', async () => {
    B.q('#fr_code').value = codeA;
    await B.run('socReqRefresh().then(() => socAddFriend())');
    await A.run('socReqRefresh()');
    await A.run(`socReqAnswer(SOC.inReq[0].id, false)`);
    await B.run('socReqRefresh()');
    check(!A.run('socIsFriend("uB")') && !B.run('socIsFriend("uA")'), 'Nach Ablehnung befreundet');
    check(B.toasts.some(t => /abgelehnt/.test(t)), 'B bekommt keine Ablehnungs-Meldung');
    // wieder befreunden für die Duelle
    await B.run('socAddFriend()'); await A.run('socReqRefresh().then(() => socReqAnswer(SOC.inReq[0].id, true))'); await B.run('socReqRefresh()');
    check(A.run('socIsFriend("uB")') && B.run('socIsFriend("uA")'), 'Erneute Freundschaft klappt nicht');
  });

  /* ---- Fernduell X01 ---- */
  const same = () => {
    const a = A.run('AM && [AM.M.rem.join("/"), AM.M.legs.join(""), (AM.M.sets || []).join(""), AM.M.turn, AM.M.done ? 1 : 0].join("|")');
    const b = B.run('AM && [AM.M.rem.join("/"), AM.M.legs.join(""), (AM.M.sets || []).join(""), AM.M.turn, AM.M.done ? 1 : 0].join("|")');
    return [a, b];
  };
  const myTurn = d => d.run('!!AM && !AM.M.done && AM.M.turn === AM.ctx.remote.me && isHumanTurn()');
  let duelId;
  await step('Fernduell X01: Einladung, Beitritt, gleicher Start', async () => {
    A.run(`DUEL_OPT = { game: 'x01', start: 501, mode: 'sets', to: 2, din: false, variant: 'std', inv: 'uB' };`);
    await A.run('duelCreate()');
    duelId = [...DB.keys()].find(k => k.startsWith('duels/')).split('/')[1];
    await B.run('duelRefresh(true)');
    check(B.run('SOC.inv.length') === 1, 'B sieht die Einladung nicht');
    await B.run(`duelJoin(${JSON.stringify(duelId)})`);
    await until(() => A.run('!!AM') && B.run('!!AM'), 4000, 'beide Matches gestartet');
    const [a, b] = same();
    check(a === b, `Startstand unterschiedlich: ${a} / ${b}`);
    check(A.run('AM.ctx.remote.me') === 0 && B.run('AM.ctx.remote.me') === 1, 'Spielerreihenfolge falsch');
  });
  await step('Fernduell X01: Aufnahmen kommen an, Korrektur auf beiden Seiten', async () => {
    const first = myTurn(A) ? A : B, second = first === A ? B : A;
    first.run('submitUser(100)');
    await until(() => same()[0] === same()[1] && myTurn(second), 4000, 'Aufnahme beim Gegner');
    first.run('undo()');
    await until(() => same()[0] === same()[1] && myTurn(first), 4000, 'Korrektur beim Gegner');
    check(same()[0].startsWith('501/501'), 'Korrektur nicht zurückgenommen: ' + same()[0]);
    first.run('submitUser(140)');
    await until(() => myTurn(second), 4000, 'Gegner ist dran');
    second.run('submitUser(60)');
    await until(() => myTurn(first), 4000, 'wieder am Zug');
    first.run('undo()');
    check(first.toasts.some(t => /schon geworfen/.test(t)), 'Korrektur nach Gegnerwurf nicht verhindert');
    const [a, b] = same();
    check(a === b, `Stand nach Korrekturen unterschiedlich: ${a} / ${b}`);
  });
  await step('Fernduell X01: bis zum Ende über 2 Sätze, Ergebnis auf beiden Geräten', async () => {
    let n = 0;
    while (!A.run('AM.M.done') && n++ < 400) {
      const d = myTurn(A) ? A : myTurn(B) ? B : null;
      if (!d) { await sleep(15); continue; }
      const winner = d === B;   // B gewinnt alle Legs
      d.run(winner ? `(() => { const r = AM.M.rem[AM.M.turn]; if (canFinish(r)) commit({ score: r, finished: true, dartsUsed: 3, dblAtt: 1 }); else submitUser(Math.min(180, r - 40)); })()` : 'submitUser(26)');
      await until(() => same()[0] === same()[1], 4000, 'gleicher Stand nach Aufnahme ' + n);
    }
    await until(() => A.run('AM.M.done') && B.run('AM.M.done'), 4000, 'Match auf beiden Geräten beendet');
    await until(() => DB.get('duels/' + duelId).st === 'done', 4000, 'Duell als beendet markiert');
    const d = DB.get('duels/' + duelId);
    check(d.win === 1 && JSON.stringify(d.res) === '[0,2]', 'Ergebnis in der Datenbank falsch ' + JSON.stringify([d.win, d.res]));
    A.run('closeModal(); finishMatch()'); B.run('closeModal(); finishMatch()');
    const ra = A.run('APP.duels[0]'), rb = B.run('APP.duels[0]');
    check(ra && !ra.w && ra.sc === '0–2' && rb && rb.w && rb.sc === '2–0', 'Duell-Bilanz falsch ' + JSON.stringify([ra, rb]));
    check(A.run('!APP.activeMatch && !AM') && B.run('!APP.activeMatch && !AM'), 'Match nach Abschluss noch aktiv');
  });

  /* ---- Fernduell Cricket mit Aufgeben ---- */
  await step('Fernduell Cricket: Würfe, Korrektur, Aufgeben', async () => {
    B.run(`DUEL_OPT = { game: 'cricket', start: 501, mode: 'legs', to: 2, din: false, variant: 'std', inv: 'uA' };`);
    await B.run('duelCreate()');
    const id = [...DB.keys()].filter(k => k.startsWith('duels/')).map(k => k.split('/')[1]).find(k => k !== duelId);
    await A.run(`duelJoin(${JSON.stringify(id)})`);
    await until(() => A.run('!!CG') && B.run('!!CG'), 4000, 'beide Cricket-Spiele gestartet');
    const st = d => d.run('JSON.stringify([CG.turn, CG.marks, CG.pts])');
    const turnCr = d => d.run('!!CG && !CG.done && CG.turn === CG.remote.me && !crBusy');
    const t = d => d.run(`(() => { CG.cur = []; crMult = 3; crTap(20); crMult = 3; crTap(20); crMult = 1; crTap(19); })()`);
    const first = turnCr(A) ? A : B, second = first === A ? B : A;
    t(first);
    await until(() => st(A) === st(B) && turnCr(second), 4000, 'Cricket-Aufnahme beim Gegner');
    first.run('crBack()');
    await until(() => st(A) === st(B) && turnCr(first), 4000, 'Cricket-Korrektur beim Gegner');
    check(first.run('CG.marks[CG.remote.me][20]') === 0, 'Cricket-Korrektur nicht zurückgenommen');
    t(first);
    await until(() => turnCr(second), 4000, 'Gegner dran');
    t(second);
    await until(() => st(A) === st(B) && turnCr(first), 4000, 'gleicher Cricket-Stand');
    // A gibt auf
    A.run(`rmQuit('cr')`);
    await until(() => B.run('CG && CG.done'), 4000, 'Aufgabe kommt bei B an');
    check(B.run('CG.winner') === B.run('CG.remote.me'), 'Nach Aufgabe hat nicht B gewonnen');
    B.run('closeModal(); crFinish()');
    const rb = B.run('APP.duels[0]');
    check(rb && rb.w && rb.quit === 'gegner', 'Aufgabe nicht in der Bilanz von B ' + JSON.stringify(rb));
  });

  /* ---- Freundesliga ---- */
  let lgId;
  await step('Liga: gründen, per Code beitreten, Saison starten', async () => {
    A.run('closeModal(); if (CG) crFinish(); CG = null; APP.activeCricket = null; saveApp()');
    A.run(`LG_OPT = { game: 'x01', start: 301, to: 2, variant: 'std', twice: false, name: 'Stammtisch' };`);
    A.q('#lg_name').value = 'Stammtisch';
    await A.run('lgCreate()');
    lgId = [...DB.keys()].find(k => k.startsWith('leagues/')).split('/')[1];
    const L0 = DB.get('leagues/' + lgId);
    check(L0 && L0.name === 'Stammtisch' && L0.st === 'open' && L0.members.length === 1 && /^[A-Z0-9]{6}$/.test(L0.code), 'Liga nicht richtig angelegt ' + JSON.stringify(L0));
    for (const d of [B, C]) { d.q('#lg_code').value = L0.code.toLowerCase(); await d.run('lgJoinCode()'); }
    let L = DB.get('leagues/' + lgId);
    check(L.members.join() === 'uA,uB,uC' && L.names.uB === 'Ben Berg' && L.names.uC === 'Cleo Kern', 'Beitritt per Code klappt nicht ' + JSON.stringify(L.members));
    await B.run('lgJoinCode()');
    check(DB.get('leagues/' + lgId).members.length === 3, 'Doppelter Beitritt');
    B.run(`LG.cur = LG.list.find(x => x.id === ${JSON.stringify(lgId)})`);
    await B.run('lgStart()');
    check(DB.get('leagues/' + lgId).st === 'open', 'Nur der Gründer darf die Saison starten – ' + DB.get('leagues/' + lgId).st);
    await A.run(`lgLoad(${JSON.stringify(lgId)}).then(L => { LG.cur = L; return lgStart(); })`);
    L = DB.get('leagues/' + lgId);
    const pairs = L.fx.map(f => [f.a, f.b].sort().join('-')).sort();
    check(L.st === 'run' && pairs.join() === 'uA-uB,uA-uC,uB-uC', 'Spielplan falsch ' + JSON.stringify(pairs));
    check(new Set(L.fx.map(f => f.r)).size === 3, 'Bei 3 Spielern braucht es 3 Spieltage');
    denials.length = 0;   // B durfte die Saison nicht starten (erwartet: keine Regel-Ablehnung, aber sicher ist sicher)
  });
  await step('Liga: Ligaspiel als Fernduell, Ergebnis landet in der Tabelle', async () => {
    const L = DB.get('leagues/' + lgId), i = L.fx.findIndex(f => [f.a, f.b].sort().join() === 'uA,uB');
    A.run(`renderLeague(${JSON.stringify(lgId)}, true)`);
    await A.run(`lgLoad(${JSON.stringify(lgId)}).then(L => { LG.cur = L; return lgPlay(${i}); })`);
    const fx = DB.get('leagues/' + lgId).fx[i];
    check(fx.d && DB.get('duels/' + fx.d) && DB.get('duels/' + fx.d).lg.i === i && DB.get('duels/' + fx.d).inv === 'uB', 'Ligaspiel-Duell nicht angelegt ' + JSON.stringify(fx));
    await B.run('duelRefresh(true)');
    check(B.run(`SOC.inv.some(d => d.id === ${JSON.stringify(fx.d)})`), 'B sieht die Einladung zum Ligaspiel nicht');
    check(/^Liga „Stammtisch“/.test(B.run('duelFmtText(SOC.inv[0])')), 'Einladung zeigt nicht, dass es ein Ligaspiel ist');
    await B.run(`LG.cur = null; lgLoad(${JSON.stringify(lgId)}).then(L => { LG.cur = L; return lgPlay(${i}); })`);
    await until(() => A.run('!!AM') && B.run('!!AM'), 4000, 'Ligaspiel auf beiden Geräten gestartet');
    check(A.run('AM.ctx.title') === 'Ligaspiel', 'Match heißt nicht Ligaspiel');
    let n = 0;
    while (!A.run('AM.M.done') && n++ < 200) {
      const d = myTurn(A) ? A : myTurn(B) ? B : null;
      if (!d) { await sleep(15); continue; }
      d.run(d === A ? `(() => { const r = AM.M.rem[AM.M.turn]; if (canFinish(r)) commit({ score: r, finished: true, dartsUsed: 3, dblAtt: 1 }); else submitUser(Math.min(180, r - 40)); })()` : 'submitUser(41)');
      await until(() => same()[0] === same()[1], 4000, 'gleicher Stand im Ligaspiel ' + n);
    }
    await until(() => (DB.get('leagues/' + lgId).fx[i] || {}).w === 'uA', 4000, 'Ergebnis in der Liga');
    await until(() => Object.keys(DB.get('leagues/' + lgId).fx[i].av || {}).length === 2, 4000, 'Averages beider Spieler');
    const f = DB.get('leagues/' + lgId).fx[i];
    check(f.s.uA === 2 && f.s.uB === 0, 'Legs falsch eingetragen ' + JSON.stringify(f.s));
    A.run('closeModal(); finishMatch()'); B.run('closeModal(); finishMatch()');
    check(A.run('LG.cur && LG.cur.id') === lgId, 'Nach dem Ligaspiel nicht zurück in der Liga');
    const T = A.run(`lgTable(DB_L = ${JSON.stringify(DB.get('leagues/' + lgId))}).map(t => [t.uid, t.pts, t.lf, t.la].join(':'))`);
    check(T[0] === 'uA:2:2:0' && T[2] === 'uB:0:0:2', 'Tabelle falsch ' + JSON.stringify(T));
  });
  await step('Liga: Ergebnis wird nachgetragen, wenn die App beim Matchende zu war', async () => {
    const L = DB.get('leagues/' + lgId), i = L.fx.findIndex(f => [f.a, f.b].sort().join() === 'uB,uC');
    // fertiges Duell direkt in die Datenbank (als wäre es woanders zu Ende gespielt worden)
    DB.set('duels/lgx', { v: 2, a: 'uC', b: 'uB', st: 'done', win: 0, res: [2, 1], at: Date.now(), vis: [], lg: { id: lgId, i, s: 1, n: 'Stammtisch' } });
    const fx = clone(L.fx); fx[i].d = 'lgx'; DB.set('leagues/' + lgId, Object.assign(clone(L), { fx }));
    await C.run('lgRefresh(true)');
    const f = DB.get('leagues/' + lgId).fx[i];
    check(f.w === 'uC' && f.s.uC === 2 && f.s.uB === 1, 'Ergebnis nicht nachgetragen ' + JSON.stringify(f));
  });
  await step('Liga: letztes Spiel schließt die Saison, Meister-Zeremonie, neue Saison', async () => {
    const L = DB.get('leagues/' + lgId), i = L.fx.findIndex(f => !f.w);
    DB.set('duels/lgy', { v: 2, a: 'uA', b: 'uC', st: 'done', win: 0, res: [2, 0], at: Date.now(), vis: [], lg: { id: lgId, i, s: 1, n: 'Stammtisch' } });
    await C.run(`lgReportDuel(Object.assign({ id: 'lgy' }, ${JSON.stringify(DB.get('duels/lgy'))}))`);
    const E = DB.get('leagues/' + lgId);
    check(E.st === 'done' && E.hist.length === 1 && E.hist[0].uid === 'uA' && E.hist[0].pts === 4, 'Saison nicht richtig abgeschlossen ' + JSON.stringify([E.st, E.hist]));
    await A.run(`lgLoad(${JSON.stringify(lgId)}).then(L => { LG.cur = L; renderLeague(L.id, true); })`);
    check(A.run(`APP.lgSeen[${JSON.stringify(lgId)}] === 1 && APP.lgTitles.length === 1`), 'Meister-Zeremonie/Titel fehlt');
    await A.run('lgNextSeason()');
    const N = DB.get('leagues/' + lgId);
    check(N.st === 'open' && N.season === 2 && !N.fx.length && N.hist.length === 1, 'Neue Saison falsch ' + JSON.stringify([N.st, N.season]));
    await C.run(`lgLoad(${JSON.stringify(lgId)}).then(L => { LG.cur = L; return lgLeave(); })`);
    check(DB.get('leagues/' + lgId).members.join() === 'uA,uB', 'Austreten klappt nicht');
    check(!C.run('LG.list.length'), 'Ausgetretene Liga noch in der Liste');
  });

  /* ---- Live zuschauen per Link ---- */
  await step('Live: Übertragung starten, Aufnahmen kommen an, Zuschauer-Seite zeigt sie', async () => {
    const W = require(path.join(ROOT, 'js', 'watch.js'));
    A.run(`AM = { M: newMatch([{ name: 'Anna Alt', country: 'AUT' }, { name: 'Gast' }], { legs: 2, sets: 0 }, 0, 501), ctx: { kind: 'local', title: 'Training gegen Gast', sub: '501' }, undo: [], dIn: [], rv: 0 }; persist(); enterMatch();`);
    await A.run('liveStart()');
    const id = A.run('APP.settings.liveId');
    check(/^[A-Za-z0-9]{20}$/.test(id || ''), 'Keine Live-Kennung');
    check(A.run('liveURL()').endsWith('watch.html#' + id), 'Live-Link falsch');
    const path0 = 'live/' + id;
    await until(() => DB.get(path0) && DB.get(path0).st === 'live' && DB.get(path0).g.p[0].rem === 501, 3000, 'Startstand übertragen');
    A.run('submitUser(180)');
    await until(() => DB.get(path0).g.p[0].rem === 321 && DB.get(path0).g.turn === 1, 3000, 'Aufnahme übertragen');
    const html = W.wHTML(DB.get(path0));
    check(html.includes('Anna Alt') && html.includes('321') && html.includes('Training gegen Gast'), 'Zuschauer-Seite zeigt den Stand nicht');
    // Zuschauer ohne Konto: lesen ja, auflisten nein
    check(rule('get', path0, null, DB.get(path0), null) && !ruleList('live', null, []), 'Regeln: Zuschauen ohne Konto falsch');
    check(!rule('update', path0, 'uB', DB.get(path0), { ...DB.get(path0), owner: 'uB' }), 'Fremde dürfen den Live-Stand ändern');
    // großer Moment: 180 erkannt
    const prev = clone(DB.get(path0)); prev.g.nv = 0; prev.g.vis = []; W.wMoment(prev);
    check((W.wMoment(DB.get(path0)) || {}).big === '180', '180 wird beim Zuschauen nicht hervorgehoben');
    // Cricket-Ansicht rendert ohne Fehler
    const cr = { st: 'live', at: Date.now(), name: 'Anna', g: { k: 'cr', t: 'Cricket', sub: 'Standard · First to 1', legNo: 1, round: 2, turn: 0, done: false, w: -1, cur: ['T20'], p: [{ n: 'Anna', pts: 40, legs: 0, mpr: 2.5, m: [3, 2, 1, 0, 0, 0, 0] }, { n: 'Ben', pts: 0, legs: 0, mpr: 1, m: [0, 0, 0, 0, 0, 0, 1] }] } };
    check(W.wHTML(cr).includes('Bull') && W.wHTML(cr).includes('T20'), 'Cricket-Zuschauen fehlerhaft');
    // Pause → „kein Match“, danach beenden
    A.run('pauseMatch()');
    await until(() => DB.get(path0).st === 'idle', 3000, 'Pause übertragen');
    check(W.wHTML(DB.get(path0)).includes('kein Match'), 'Zuschauer sieht die Pause nicht');
    await A.run('liveStop()');
    check(DB.get(path0).st === 'off' && W.wHTML(DB.get(path0)).includes('beendet'), 'Beenden kommt nicht an');
    A.run('APP.activeMatch = null; saveApp()');
  });

  /* ---- Google-Konto: Passwort für die iPhone-App festlegen ---- */
  await step('Konto: Google-Login nur auf der Website, Passwort für die App festlegen', async () => {
    check(B.run(`acctFormHTML(false).includes('acctGoogle()')`), 'Website zeigt keinen Google-Knopf');
    B.run(`window.Capacitor = { isNativePlatform: () => true }`);
    check(!B.run(`acctFormHTML(false).includes('acctGoogle()')`), 'iPhone-App zeigt den Google-Knopf');
    check(B.run(`acctFormHTML(false).includes('Passwort festlegen')`), 'iPhone-App erklärt nicht, wie Google-Nutzer sich anmelden');
    B.run(`delete window.Capacitor`);
    B.run(`window.__linked = null; FB.user.providerData = [{ providerId: 'google.com' }]; SYNCM.provider = 'google.com';
      FB.mods.U.EmailAuthProvider = { credential: (e, p) => ({ e, p }) };
      FB.mods.U.linkWithCredential = async (u, c) => { window.__linked = c; u.providerData.push({ providerId: 'password' }); }`);
    check(B.run(`acctBoxHTML().includes('acctPwAsk()')`), 'Google-Konto bietet kein Passwort an');
    B.run(`acctPwAsk(); document.getElementById('ac_pw').value = 'geheim1'; document.getElementById('ac_pw2').value = 'geheim2'`);
    await B.run('acctPwSet()');
    check(!B.run('window.__linked'), 'Ungleiche Passwörter wurden trotzdem gespeichert');
    B.run(`document.getElementById('ac_pw2').value = 'geheim1'`);
    await B.run('acctPwSet()');
    const c = B.run('window.__linked');
    check(c && c.p === 'geheim1' && c.e === B.run('FB.user.email'), 'Passwort nicht mit der Konto-E-Mail verknüpft ' + JSON.stringify(c));
    check(!B.run(`acctBoxHTML().includes('acctPwAsk()')`), 'Knopf bleibt nach dem Festlegen sichtbar');
  });

  /* ---- Anmeldung ist Pflicht, Abmelden leert das Gerät erst nach sicherem Speichern ---- */
  await step('Konto: Anmeldung beim Start Pflicht, Abmelden speichert zuerst und leert dann das Gerät', async () => {
    check(!B.run(`acctGateRender.toString()`).includes('acctSkip'), 'Startbildschirm bietet noch „Ohne Konto spielen“');
    check(/acctOn\(\) \|\| gistOn\(\)\) return false/.test(B.run(`acctGate.toString()`)), 'Anmeldebildschirm lässt sich noch überspringen');
    const res = B.run(`(async () => {
      const keep = { sync: acctSyncNow, wipe: wipeAll, conf: globalThis.confirm, out: FB.mods.U.signOut, uid: SYNCM.uid, email: SYNCM.email };
      let wiped = 0, outs = 0; const r = {};
      globalThis.wipeAll = () => { wiped++; }; FB.mods.U.signOut = async () => { outs++; };
      // Speichern klappt nicht, Abbrechen → nichts weg
      globalThis.acctSyncNow = async () => { }; let n = 0; globalThis.confirm = () => ++n === 1;
      await acctLogout(); r.failKeep = !wiped && SYNCM.uid === keep.uid;
      // Speichern klappt → abmelden und leeren
      globalThis.acctSyncNow = async () => { SYNC.okAt = Date.now(); }; globalThis.confirm = () => true;
      await acctLogout(); r.okWipe = wiped === 1 && !SYNCM.uid && outs === 1;
      globalThis.acctSyncNow = keep.sync; globalThis.wipeAll = keep.wipe; globalThis.confirm = keep.conf; FB.mods.U.signOut = keep.out;
      SYNCM.uid = keep.uid; SYNCM.email = keep.email; saveSyncMeta();
      return r; })()`);
    const r = await res;
    check(r.failKeep, 'Abmelden löscht trotz fehlgeschlagenem Speichern');
    check(r.okWipe, 'Abmelden leert das Gerät nicht oder meldet nicht ab');
  });

  /* ---- Erste Schritte für neue Spieler (läuft lokal, nutzt hier nur ein vollständiges Gerät) ---- */
  await step('Erste Schritte: Karten erscheinen nur bei Neuanfang und haken sich selbst ab', async () => {
    check(!B.run(`onbAppHTML()`), 'Bestehender Nutzer bekommt die Erste-Schritte-Karte');
    B.run(`APP.settings.onb = 1; APP.settings.onbOff = 0; APP.history = []; APP.records[APP.main] = {}; B_STATS = APP.stats[APP.main]; APP.stats[APP.main] = {}`);
    const h = B.run(`onbAppHTML()`);
    check(h.includes('Erstes Match spielen') && h.includes('quickBot()'), 'Spielen-Karte fehlt oder führt nicht zum Match');
    B.run(`APP.history.unshift({ kind: 'x01', players: [] })`);
    check(/onb-s done[^"]*">[\s\S]*?Erstes Match/.test(B.run(`onbAppHTML()`)), 'Gespieltes Match wird nicht abgehakt');
    B.run(`newCareer({ name: 'Neu Ling', country: 'GER', estAvg: 45 }, 3)`);
    const c = B.run(`onbCareerHTML()`);
    check(c.includes('Erstes Turnier spielen') && (c.includes('simUntilMine()') || c.includes('enterEvent()')), 'Karriere-Karte fehlt oder führt nicht zum Turnier');
    B.run(`onbCareerSeen('pro'); onbCareerSeen('rank'); onbCareerSeen('mail')`);
    check(B.run(`S.onb.pro && S.onb.rank && S.onb.mail`), 'Besuchte Reiter werden nicht abgehakt');
    B.run(`U().sw = 1`);
    check(!B.run(`onbCareerHTML()`) && B.run(`S.onb.off`), 'Karte verschwindet nicht, wenn alles erledigt ist');
    B.run(`deleteSlot(3); APP.stats[APP.main] = B_STATS`);
  });

  /* ---- Showtime: TV-Momente und Pokal (reine Bausteine, ohne Bildschirm) ---- */
  await step('Showtime: 180, High Finish, Game Shot und Tafeln bekommen die richtige Szene', async () => {
    const m = B.run(`[momentHTML('180', 'max'), momentHTML('Neun-Darter<small>Perfektes Leg</small>', 'max'), momentHTML('170<small>The Big Fish</small>', 'max co'),
      momentHTML('Lena gewinnt<small>3–1</small>', 'win'), momentHTML('LEG – Lena<small>15 Darts</small>', ''), momentHTML('Game on<small>Bot beginnt</small>', 'opp')]`);
    check(m[0].kind === 'bn-max' && (m[0].html.match(/<span style="--i:/g) || []).length === 3 && m[0].shake, '180 ist keine Szene mit drei Ziffern');
    check(m[1].kind === 'bn-max gold' && m[1].ms > m[0].ms && m[1].html.includes('mx-word'), 'Neun-Darter ist nicht golden oder zu kurz');
    check(m[2].kind === 'bn-max gold' && m[2].ms === m[0].ms && m[2].html.includes('The Big Fish'), 'High Finish ist nicht golden');
    check(m[3].kind === 'bn-win' && m[3].html.includes('Game shot') && !m[3].shake, 'Game Shot fehlt');
    check(m[4].kind === 'bn-plate' && m[4].html.includes('pl8-t') && m[5].html.includes('pl8 opp'), 'Leg-Tafel fehlt');
    const cups = B.run(`[champCupSVG(150), champCupSVG(62), champStageHTML()]`);
    const ids = cups.map(c => (c.match(/id="(ch\d+)g"/) || [])[1]);
    check(ids[0] && ids[1] && ids[0] !== ids[1], 'Zwei Pokale teilen sich die Farbverläufe');
    check(cups[2].includes('ch-rays') && cups[2].includes('ch-cup') && (cups[2].match(/<i style="--x:/g) || []).length === 16, 'Pokal-Bühne unvollständig');
    check(B.run(`typeof showreelStart === 'function' && typeof showreelPlay === 'function' && !SRL.on`), 'Showreel fehlt oder läuft ungefragt');
    // Kamera-Erkennung: Board-Geometrie und Kalibrierung
    check(B.run(`(() => {
      const L = (x, y) => segLabel(camSeg(x, y)), pol = (n, r) => { const a = CAM_ORDER.indexOf(n) * 18 * Math.PI / 180; return [r * Math.cos(a), -r * Math.sin(a)]; };
      const ok = L(0, 0) === 'Bull' && L(0, -.07) === '25' && L(...pol(20, .6)) === 'T20' && L(...pol(16, .97)) === 'D16' && L(...pol(3, .4)) === '3' && L(...pol(11, .98)) === 'D11' && L(0, -1.05) === '0';
      const img = [[.52, .23], [.83, .52], [.5, .81], [.19, .5]], Hm = camHomog(img, [[0, -1], [1, 0], [0, 1], [-1, 0]]);
      const back = img.every((p, i) => { const q = camMap(Hm, p[0], p[1]), t = [[0, -1], [1, 0], [0, 1], [-1, 0]][i]; return Math.hypot(q[0] - t[0], q[1] - t[1]) < 1e-9; });
      return ok && back;
    })()`), 'Kamera: Segmente oder Kalibrierung falsch');
  });

  /* ---- Konto löschen räumt Online-Daten auf ---- */
  await step('Konto löschen: Karte, Code, Anfragen und eigene Duelle weg', async () => {
    await A.run('socDeleteAll()');
    const left = [...DB.keys()].filter(k => /^(pub\/uA|codes\/)/.test(k) && (k === 'pub/uA' || DB.get(k).uid === 'uA'));
    check(!left.length, 'Reste von A: ' + left.join(', '));
    check(![...DB.entries()].some(([k, v]) => k.startsWith('duels/') && v.a === 'uA'), 'Duelle von A nicht gelöscht');
    check(!DB.has('leagues/' + lgId), 'Liga von A (Gründer) nicht gelöscht');
  });

  for (const d of [A, A2, B, C]) for (const e of d.errors) fails.push(d.name + ': ' + e);
  for (const x of denials) fails.push('Von den Firestore-Regeln abgelehnt: ' + x);
  if (fails.length) { console.log('\nFEHLER:\n- ' + fails.join('\n- ')); process.exit(1); }
  console.log('Alles in Ordnung.');
  process.exit(0);
})().catch(e => { console.log('Abbruch: ' + e.stack); process.exit(1); });
