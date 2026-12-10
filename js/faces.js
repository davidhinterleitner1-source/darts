/* ============================================================
   DARTS – Spielerfotos
   Fotos werden nach Spielernamen zugeordnet und nur auf diesem
   Gerät gespeichert (IndexedDB). Import: eine Foto-Datei
   ({ _type: 'darts-faces', faces: { Name: dataURL } }) oder
   beliebig viele Bilder, die nach dem Spieler benannt sind.
   Turnier-Logos: dieselbe Datei kann zusätzlich { logos: { Schlüssel: dataURL } }
   enthalten. Schlüssel: Turnierart ('wc', 'matchplay' …) oder Art + Nummer
   ('pc:3', 'pl:5' = Abend 5, 'et:0' = erstes Euro-Tour-Turnier der Saison).
   ============================================================ */
const LOGOS = {};            // Schlüssel → Objekt-URL
let LOGO_LIST = [];
const FACES = {};            // Schlüssel (normalisierter Name) → Objekt-URL
let FACE_LIST = [];
const faceKey = n => String(n || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
// Eigene Fotos zuerst, dann Fotos aus Mods (mods.js)
function faceUrl(name) { const k = faceKey(name); return FACES[k] || (typeof modFace === 'function' ? modFace(k) : null) || null; }

async function loadFaces() {
  try {
    FACE_LIST = (await MEDIA.get('faces:list')) || [];
    // Fotos, die ein abgebrochener Import schon gespeichert, aber noch nicht in die Liste geschrieben hat
    try {
      const lost = ((await MEDIA.keys('face:')) || []).map(k => String(k).slice(5)).filter(k => k && !FACE_LIST.includes(k));
      if (lost.length) { FACE_LIST = FACE_LIST.concat(lost); await MEDIA.put('faces:list', FACE_LIST); }
    } catch (e) { }
    await Promise.all(FACE_LIST.map(async k => { if (FACES[k]) return; const b = await MEDIA.get('face:' + k); if (b) FACES[k] = URL.createObjectURL(b); }));
  } catch (e) { FACE_LIST = []; }
  try {
    LOGO_LIST = (await MEDIA.get('logos:list')) || [];
    // Einmalig: früher importierte Einheits-Logos entfernen – die App zeichnet jetzt eigene Logos je Turnier
    if (LOGO_LIST.length && !(await MEDIA.get('logos:drawn'))) { for (const k of LOGO_LIST) { try { await MEDIA.del('logo:' + k); } catch (e) { } } LOGO_LIST = []; await MEDIA.put('logos:list', []); }
    await MEDIA.put('logos:drawn', 1);
    await Promise.all(LOGO_LIST.map(async k => { if (LOGOS[k]) return; const b = await MEDIA.get('logo:' + k); if (b) LOGOS[k] = URL.createObjectURL(b); }));
  } catch (e) { LOGO_LIST = []; }
  return FACE_LIST.length;
}

// Logo zu einem Kalender-Turnier: erst die genaue Ausgabe (pc:3, pl:5, et:0 …), dann die Turnierart
const LOGO_ZERO = ['et', 'ws']; // diese Serien zählen ab 0 (Position in der Saison)
function eventLogo(ev) {
  if (!ev || (!LOGO_LIST.length && !(typeof modHasLogos === 'function' && modHasLogos()))) return null;
  const lg = k => LOGOS[k] || (typeof modLogo === 'function' ? modLogo(k) : null);
  const t = ev.type;
  let i = ev.night || null;
  if (i == null && typeof S !== 'undefined' && S && S.calendar) {
    const k = S.calendar.filter(e => e.type === t).indexOf(ev);
    if (k >= 0) i = LOGO_ZERO.includes(t) ? k : k + 1;
  }
  if (i == null) { const m = String(ev.name || '').match(/(\d+)$/); if (m) i = +m[1]; }
  return (i != null && lg(t + ':' + i)) || lg(t) || null;
}
const dataBlob = u => fetch(u).then(r => r.blob());
async function storeLogos(map) {
  let n = 0;
  for (const [k0, u] of Object.entries(map || {})) {
    const k = String(k0).replace(/[^a-z0-9:]/gi, '').slice(0, 20); if (!k || typeof u !== 'string' || !/^data:image\//.test(u)) continue;
    try {
      const b = await dataBlob(u); await MEDIA.put('logo:' + k, b);
      if (LOGOS[k]) URL.revokeObjectURL(LOGOS[k]);
      LOGOS[k] = URL.createObjectURL(b); if (!LOGO_LIST.includes(k)) LOGO_LIST.push(k); n++;
    } catch (e) { }
  }
  await MEDIA.put('logos:list', LOGO_LIST);
  return n;
}

// Bild auf 256 × 256 verkleinern (JPEG, dunkler Hintergrund für freigestellte Porträts)
function faceShrink(src) {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => {
      const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 0, s); grd.addColorStop(0, '#3a3d44'); grd.addColorStop(1, '#1c1e22');
      g.fillStyle = grd; g.fillRect(0, 0, s, s);
      const m = Math.min(img.naturalWidth, img.naturalHeight);
      // quadratisch zuschneiden, bei Hochformat oben ansetzen (Gesicht)
      const sx = (img.naturalWidth - m) / 2, sy = img.naturalHeight > img.naturalWidth ? 0 : (img.naturalHeight - m) / 2;
      g.drawImage(img, sx, sy, m, m, 0, 0, s, s);
      c.toBlob(b => b ? ok(b) : no(new Error('Bild konnte nicht umgewandelt werden')), 'image/jpeg', 0.86);
    };
    img.onerror = () => no(new Error('Bild nicht lesbar'));
    img.src = src;
  });
}
async function faceStore(name, blob) {
  const k = faceKey(name); if (!k) return false;
  await MEDIA.put('face:' + k, blob);
  if (FACES[k]) URL.revokeObjectURL(FACES[k]);
  FACES[k] = URL.createObjectURL(blob);
  if (!FACE_LIST.includes(k)) FACE_LIST.push(k);
  return true;
}
const readAs = (f, how) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r[how](f); });

async function importFaces(files) {
  files = [...(files || [])]; if (!files.length) return;
  const items = []; let logos = 0;
  for (const f of files) {
    if (/\.json$/i.test(f.name) || f.type === 'application/json') {
      try {
        const j = JSON.parse(await readAs(f, 'readAsText'));
        if (j && j.faces) for (const [n, u] of Object.entries(j.faces)) items.push([n, u]);
        if (j && j.logos) { const el = $('#facesprog'); if (el) el.textContent = 'Logos werden gespeichert …'; logos += await storeLogos(j.logos); }
      }
      catch (e) { toast('Datei ' + f.name + ' ist keine Foto-Datei'); }
    } else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name)) items.push([f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), f]);
  }
  if (!items.length) { if (logos) facesDialog(`${logos} Turnier-Logos gespeichert.`); else toast('Keine Fotos gefunden'); return; }
  const known = new Map(); // nur Namen, die es in der App gibt (oder als Nachwuchs noch kommen), zählen als Treffer
  const addNames = L => (L || []).forEach(p => p && p.name && known.set(faceKey(p.name), p.name));
  if (typeof S !== 'undefined' && S && S.players) { addNames(S.players); addNames(S.reserve); }
  let done = 0, ok = 0; const miss = [];
  const prog = t => { const el = $('#facesprog'); if (el) el.textContent = t; };
  const wake = await faceWake(true);
  try {
    for (const [n, src] of items) {
      try {
        const url = typeof src === 'string' ? src : URL.createObjectURL(src);
        const b = await faceShrink(url); if (typeof src !== 'string') URL.revokeObjectURL(url);
        await faceStore(n, b); ok++;
        if (known.size && !known.has(faceKey(n))) miss.push(n);
      } catch (e) { miss.push(n); }
      done++;
      // Liste zwischendurch sichern: Bricht der Import ab (Sperre, App gewechselt), bleibt das Geschaffte
      if (done % 25 === 0) await MEDIA.put('faces:list', FACE_LIST);
      if (done % 5 === 0 || done === items.length) prog(`Fotos werden gespeichert … ${done}/${items.length} – App bitte geöffnet lassen`);
    }
    await MEDIA.put('faces:list', FACE_LIST);
  } finally { await faceWake(false, wake); }
  const many = miss.length >= 20 && known.size;
  facesDialog(`${ok} Fotos${logos ? ` und ${logos} Turnier-Logos` : ''} gespeichert.${miss.length && known.size ? ` ${miss.length} davon passen (noch) zu keinem Spieler in diesem Spielstand: ${miss.slice(0, 8).map(esc).join(', ')}${miss.length > 8 ? ' …' : ''}` : ''}${many ? '<br><br>Diese Spieler fehlen in deiner Karriere. Installiere den passenden Mod unter <b>Mehr → Mods</b> und übernimm ihn – dann sind sie dabei, mit Foto. Oder benenne Spieler im <b>Spieler-Editor</b> um.' : ''}`);
}
// Während eines großen Imports den Bildschirm anlassen – sonst sperrt das iPhone und der Import stockt
async function faceWake(on, lock) {
  try {
    const ka = typeof nativePlugin === 'function' ? nativePlugin('KeepAwake') : null;
    if (ka) { await (on ? ka.keepAwake() : ka.allowSleep()); return null; }
    if (on) return 'wakeLock' in navigator ? await navigator.wakeLock.request('screen') : null;
    if (lock) await lock.release();
  } catch (e) { }
  return null;
}
async function clearFaces() {
  // auch Fotos eines abgebrochenen Imports, die noch in keiner Liste stehen
  const all = new Set(FACE_LIST);
  try { ((await MEDIA.keys('face:')) || []).forEach(k => all.add(String(k).slice(5))); } catch (e) { }
  for (const k of all) { try { await MEDIA.del('face:' + k); } catch (e) { } if (FACES[k]) URL.revokeObjectURL(FACES[k]); delete FACES[k]; }
  FACE_LIST = []; await MEDIA.put('faces:list', []);
  for (const k of LOGO_LIST) { try { await MEDIA.del('logo:' + k); } catch (e) { } if (LOGOS[k]) URL.revokeObjectURL(LOGOS[k]); delete LOGOS[k]; }
  LOGO_LIST = []; await MEDIA.put('logos:list', []);
  facesDialog('Alle Spielerfotos und Logos wurden entfernt.');
}
function facesDialog(msg) {
  const inGame = typeof S !== 'undefined' && S && S.players;
  const act = inGame ? activePlayers().filter(p => !p.user) : [];
  const withFace = act.filter(p => faceUrl(p.name));
  modal(`<h2>Spielerfotos & Logos</h2>
    <p class="hint">Fotos werden nach dem Namen zugeordnet und bleiben nur auf diesem Gerät. Wähle eine Bilder-Datei (.json, auch mit Turnier-Logos) oder Bilder, die wie der Spieler heißen – z. B. „Max Muster.jpg“.</p>
    ${msg ? `<p class="faces-msg">${msg}</p>` : ''}
    <div class="faces-stat"><b>${FACE_LIST.length}</b><span>${FACE_LIST.length === 1 ? 'Foto' : 'Fotos'} gespeichert${inGame ? ` · ${withFace.length} von ${act.length} Spielern in diesem Spielstand mit Foto` : ''}${LOGO_LIST.length ? ` · ${LOGO_LIST.length} Turnier-Logo${LOGO_LIST.length === 1 ? '' : 's'}` : ''}</span></div>
    ${withFace.length ? `<div class="faces-row">${withFace.slice(0, 12).map(p => avatar(p, 40)).join('')}</div>` : ''}
    <p class="hint" id="facesprog"></p>
    <button class="btn primary block" onclick="$('#faceimp').click()">${ic('plus', 16)} Fotos importieren</button>
    <input id="faceimp" type="file" accept=".json,application/json,image/*" multiple class="hidden" onchange="importFaces(this.files)">
    ${FACE_LIST.length || LOGO_LIST.length ? `<button class="btn block" style="margin-top:8px" onclick="if(confirm('Alle Spielerfotos und Logos von diesem Gerät entfernen?'))clearFaces()">${ic('trash', 16)} Alles entfernen</button>` : ''}
    <button class="btn block" style="margin-top:8px" onclick="closeModal();if(typeof modRefresh==='function')modRefresh();else if(typeof S!=='undefined'&&S&&typeof renderHub==='function')renderHub()">Fertig</button>`);
}
