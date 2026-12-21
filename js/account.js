/* ============================================================
   DARTS APP – Konto (Firebase): Anmelden mit E-Mail oder Google,
   Spielstände automatisch zwischen allen Geräten abgleichen.
   Nutzt den Abgleich aus backup.js (Konflikte, Sicherung vor dem
   Laden), speichert aber im eigenen Konto statt in einem Gist.
   Zugriff: Firestore-Regeln erlauben nur users/{eigene uid}/…
   ============================================================ */

// öffentliche Projekt-Angaben (keine Geheimnisse – stehen in jeder Firebase-Web-App im Code)
const FB_CFG = {
  apiKey: 'AIzaSyBtl32N0K8Jh__jqrmjMh_FYyBPJrem6gI',
  authDomain: 'darts-career.firebaseapp.com',
  projectId: 'darts-career',
  storageBucket: 'darts-career.firebasestorage.app',
  messagingSenderId: '309678750521',
  appId: '1:309678750521:web:ad7ca513ac4500432346e8',
};
const FB_VER = '12.12.0';
const FB_CHUNK = 700000;                // Zeichen pro Dokument (Firestore erlaubt knapp 1 MB)
const FB = { mods: null, app: null, auth: null, db: null, user: undefined, ready: null };

/* ---------------- Firebase laden (nur wenn ein Konto genutzt wird) ---------------- */
function fbLoad() {
  if (FB.ready) return FB.ready;
  FB.ready = (async () => {
    const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
    // bei wackeligem Netz nicht ewig hängen – nach 20 s aufgeben, beim nächsten Abgleich neu versuchen
    let tm;
    const late = new Promise((_, rej) => { tm = setTimeout(() => rej(new SyncErr('net', 'Keine Verbindung – wird später automatisch abgeglichen')), 20000); });
    late.catch(() => { });
    const [A, U, D] = await Promise.race([Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]), late]).finally(() => clearTimeout(tm));
    FB.mods = { A, U, D };
    FB.app = A.getApps().length ? A.getApp() : A.initializeApp(FB_CFG);
    // In der iPhone-App (WKWebView) lädt der Baustein für Google-Anmeldefenster eine unsichtbare Google-Seite,
    // die dort nie ankommt – Firebase wartet dann endlos. In der App gibt es keinen Google-Login, also weglassen.
    const native = typeof isNative === 'function' && isNative();
    try { FB.auth = U.initializeAuth(FB.app, native ? { persistence: U.indexedDBLocalPersistence } : { persistence: [U.indexedDBLocalPersistence, U.browserLocalPersistence], popupRedirectResolver: U.browserPopupRedirectResolver }); }
    catch (e) { FB.auth = U.getAuth(FB.app); }
    FB.auth.languageCode = 'de';
    FB.db = D.getFirestore(FB.app);
    await fbTimeout(new Promise(res => { const off = U.onAuthStateChanged(FB.auth, u => { FB.user = u; off(); res(); }); }), 15000);
    U.onAuthStateChanged(FB.auth, u => { FB.user = u; acctUserChanged(u); });
    return FB;
  })();
  FB.ready.catch(() => { FB.ready = null; });
  return FB.ready;
}
function acctOn() { return !!SYNCM.uid; }
// nie endlos warten: kommt keine Antwort, gibt es eine klare Meldung statt eines hängenden Knopfs
function fbTimeout(p, ms) {
  let tm;
  const late = new Promise((_, rej) => { tm = setTimeout(() => rej(new SyncErr('net', 'Keine Antwort vom Anmeldedienst – bitte Internet prüfen und gleich nochmal versuchen.')), ms); });
  late.catch(() => { });
  return Promise.race([p, late]).finally(() => clearTimeout(tm));
}
function acctUserChanged(u) {
  // Abgemeldet heißt abgemeldet: eine übrig gebliebene Sitzung im Browser nicht stillschweigend wieder aufnehmen
  if (u && !SYNCM.uid && !FB.loggingIn) { try { FB.mods.U.signOut(FB.auth); } catch (e) { } FB.user = null; refreshSyncBox(); return; }
  if (u && SYNCM.uid !== u.uid) { SYNCM.uid = u.uid; SYNCM.email = u.email || ''; SYNCM.provider = (u.providerData[0] || {}).providerId || 'password'; saveSyncMeta(); }
  if (!u && SYNCM.uid) { acctForget(); toast('Vom Konto abgemeldet'); }
  refreshSyncBox();
}
function acctForget() {
  for (const k of ['uid', 'email', 'provider', 'pwSet', 'remoteAt', 'remoteDevice', 'lastSyncAt', 'pushAt', 'conflict', 'syncHash']) delete SYNCM[k];
  saveSyncMeta();
}

/* ---------------- Fehlermeldungen auf Deutsch ---------------- */
const FB_ERR = {
  'auth/invalid-email': 'Diese E-Mail-Adresse ist ungültig.',
  'auth/missing-password': 'Bitte ein Passwort eingeben.',
  'auth/weak-password': 'Das Passwort braucht mindestens 6 Zeichen.',
  'auth/email-already-in-use': 'Für diese E-Mail gibt es schon ein Konto – bitte anmelden.',
  'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
  'auth/wrong-password': 'E-Mail oder Passwort stimmt nicht.',
  'auth/user-not-found': 'Zu dieser E-Mail gibt es kein Konto.',
  'auth/too-many-requests': 'Zu viele Versuche – bitte kurz warten.',
  'auth/network-request-failed': 'Keine Verbindung zum Internet.',
  'auth/popup-blocked': 'Das Anmeldefenster wurde blockiert. Bitte erlaube Pop-ups oder melde dich mit E-Mail an.',
  'auth/popup-closed-by-user': 'Anmeldung abgebrochen.',
  'auth/cancelled-popup-request': 'Anmeldung abgebrochen.',
  'auth/operation-not-supported-in-this-environment': 'Die Google-Anmeldung klappt in dieser App-Version nicht – bitte mit E-Mail und Passwort anmelden.',
  'auth/unauthorized-domain': 'Die Google-Anmeldung ist für diese Adresse nicht freigegeben – bitte mit E-Mail anmelden.',
  'auth/requires-recent-login': 'Aus Sicherheitsgründen bitte einmal ab- und wieder anmelden und es dann erneut versuchen.',
  'permission-denied': 'Kein Zugriff auf die Online-Daten (Regeln in Firebase prüfen).',
  'unavailable': 'Der Server ist gerade nicht erreichbar.',
};
function fbErr(e) { return FB_ERR[e && e.code] || (e && e.message && /Failed to fetch|import/i.test(e.message) ? 'Keine Verbindung – Anmeldung braucht Internet.' : 'Das hat nicht geklappt' + (e && e.code ? ` (${e.code})` : '') + '.'); }

/* ---------------- Online-Stand lesen & schreiben ---------------- */
function fbRef(id) { const { D } = FB.mods; return D.doc(FB.db, 'users', FB.user.uid, 'sync', id); }
async function acctNeedUser() {
  await fbLoad();
  if (!FB.user) { acctForget(); throw new SyncErr('auth', 'Bitte wieder anmelden'); }
}
async function acctRead() {
  await acctNeedUser();
  const s = await FB.mods.D.getDoc(fbRef('hdr'));
  return s.exists() ? { hdr: s.data() } : null;
}
async function acctDownload(rem) {
  const { D } = FB.mods, parts = [];
  for (let i = 1; i <= rem.hdr.parts; i++) {
    const s = await D.getDoc(fbRef('p' + i));
    if (!s.exists()) throw new SyncErr('http', 'Online-Stand ist unvollständig');
    parts.push(s.data().d);
  }
  return unpackJSON(rem.hdr.enc, fromB64(parts.join('')));
}
async function acctPush(oldParts = 0) {
  await acctNeedUser();
  const { D } = FB.mods;
  const d = collectBackup(), hash = await stateHash(d), p = await packJSON(d);
  const b64 = toB64(p.bytes), parts = [];
  for (let i = 0; i < b64.length; i += FB_CHUNK) parts.push(b64.slice(i, i + FB_CHUNK));
  const hdr = { app: 'darts-app', v: 1, savedAt: Date.now(), device: SYNCM.device || deviceGuess(), enc: p.enc, parts: parts.length, size: p.size };
  // Teile zuerst, Kopf zuletzt – so liest ein anderes Gerät nie einen halben Stand
  for (let i = 0; i < parts.length; i += 8) {
    const b = D.writeBatch(FB.db);
    parts.slice(i, i + 8).forEach((c, k) => b.set(fbRef('p' + (i + k + 1)), { d: c }));
    await b.commit();
  }
  const b = D.writeBatch(FB.db);
  b.set(fbRef('hdr'), hdr);
  for (let i = parts.length + 1; i <= oldParts; i++) b.delete(fbRef('p' + i));
  await b.commit();
  SYNCM.remoteAt = hdr.savedAt; SYNCM.remoteDevice = hdr.device;
  SYNCM.lastSyncAt = SYNCM.pushAt = Date.now(); SYNCM.conflict = null; SYNCM.syncHash = hash;
  markExported(); saveSyncMeta();
  if (typeof socPublish === 'function') socPublish();
  return hdr;
}
async function acctPull(rem) {
  const d = await acctDownload(rem);
  await snapshotNow('Vor Abgleich');
  applyBackup(d);
  SYNCM.remoteAt = rem.hdr.savedAt; SYNCM.remoteDevice = rem.hdr.device;
  SYNCM.lastSyncAt = Date.now(); SYNCM.conflict = null;
  SYNCM.syncHash = await stateHash(collectBackup());
  saveSyncMeta();
}
// gleicher Ablauf wie beim Gist-Abgleich
async function acctSyncNow(manual) {
  if (SYNC.busy) return;
  if (!navigator.onLine && !manual) return;
  SYNC.busy = true; SYNC.lastCheck = Date.now(); syncStatus('Abgleich läuft …');
  try {
    const rem = await acctRead();
    let dirty = (SYNCM.changedAt || 0) > (SYNCM.lastSyncAt || 0);
    if (dirty && SYNCM.syncHash && (await stateHash(collectBackup())) === SYNCM.syncHash) { dirty = false; SYNCM.lastSyncAt = Date.now(); saveSyncMeta(); }
    if (!rem) { if (APP.profiles.length) { await acctPush(); syncStatus('Hochgeladen'); } else syncStatus('Noch nichts gespeichert'); }
    else if (rem.hdr.savedAt === SYNCM.remoteAt) {
      if (dirty) { await acctPush(rem.hdr.parts); syncStatus('Alles gespeichert'); }
      else syncStatus('Alles aktuell');
    } else if (!dirty || !APP.profiles.length || (SYNCM.remoteAt ? rem.hdr.savedAt > (SYNCM.changedAt || 0) : await acctRemoteNewer(rem))) {
      // Online ist neuer → laden (der Stand dieses Geräts wird vorher gesichert)
      if (gameOnScreen()) { syncStatus('Neuer Stand wird nach dem Spiel geladen'); return; }
      const had = APP.profiles.length;
      await acctPull(rem);
      if (had) toast(`Stand von ${esc(rem.hdr.device || 'anderem Gerät')} geladen`);
      if (!ACCT_GATE) go(NAV === 'profile' ? 'profile' : NAV === 'career' ? 'career' : 'play');
      syncStatus('Alles aktuell');
    } else {
      // dieses Gerät ist neuer → hochladen; der ältere Online-Stand landet vorher in den Sicherungen
      await acctKeepRemote(rem);
      await acctPush(rem.hdr.parts);
      syncStatus('Alles gespeichert');
    }
    SYNC.okAt = Date.now();
  } catch (e) {
    const m = e instanceof SyncErr ? e.message : fbErr(e);
    syncStatus(m);
    if (manual || (e && e.code === 'auth')) toast(esc(m));
    if (!(e instanceof SyncErr)) console.warn(e);
  } finally { SYNC.busy = false; refreshSyncBox(); }
}
// letzte echte Spielaktivität eines Stands (Spiele, Karriere-Speicherstände) – unabhängig von bloßem Speichern
function lastPlay(d) {
  let t = 0;
  for (const h of ((d.app && d.app.history) || []).slice(0, 20)) t = Math.max(t, h.at || 0);
  for (const v of Object.values(d.meta || {})) if (v && typeof v === 'object') t = Math.max(t, v.updated || 0);
  return t;
}
// erstes Anmelden auf diesem Gerät, beide Seiten haben Daten: der zuletzt gespielte Stand gewinnt
async function acctRemoteNewer(rem) {
  try { return lastPlay(await acctDownload(rem)) >= lastPlay(collectBackup()); }
  catch (e) { return true; }
}
// älteren Online-Stand als Sicherung auf diesem Gerät ablegen, bevor er überschrieben wird
async function acctKeepRemote(rem) {
  try {
    const d = await acctDownload(rem), p = await packJSON(d);
    await BDB.add({ at: Date.now(), reason: 'Online-Stand von ' + (rem.hdr.device || 'anderem Gerät'), enc: p.enc, bytes: p.bytes, size: p.bytes.length, raw: p.size, sum: backupSummary(d) });
    await pruneSnaps();
  } catch (e) { console.warn('Online-Stand nicht gesichert', e); }
}
async function acctResolve(how) {
  SYNC.busy = true; syncStatus(how === 'pull' ? 'Lade Online-Stand …' : 'Lade hoch …');
  try {
    const rem = await acctRead();
    if (how === 'pull' && rem) { await acctPull(rem); toast('Online-Stand geladen'); go('play'); }
    else { await acctPush(rem ? rem.hdr.parts : 0); toast('Stand hochgeladen'); }
    syncStatus('Alles aktuell');
  } catch (e) { const m = e instanceof SyncErr ? e.message : fbErr(e); toast(esc(m)); syncStatus(m); }
  finally { SYNC.busy = false; refreshSyncBox(); }
}

/* ---------------- Anmelden, Registrieren, Abmelden ---------------- */
let ACCT_MODE = 'in', ACCT_GATE = false;
const G_LOGO = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.7-4.9H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.4a7.2 7.2 0 0 1 0-4.7V6.6H1.3a12 12 0 0 0 0 10.9l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></svg>';
// Google-Anmeldung nur auf der Website: In der iPhone-App sperrt Google Anmeldungen im eingebetteten
// Browser, und Apple verlangt dort zusätzlich „Mit Apple anmelden“. Wer mit Google registriert ist,
// legt auf der Website ein Passwort fest (acctPwAsk) und meldet sich in der App mit E-Mail an.
const acctGoogleOK = () => !(typeof isNative === 'function' && isNative());
function acctHasPw() { return FB.user ? FB.user.providerData.some(p => p.providerId === 'password') : SYNCM.provider !== 'google.com' || !!SYNCM.pwSet; }
function acctFormHTML(reg) {
  return `<div class="seg acct-seg"><button class="${reg ? '' : 'on'}" onclick="acctLogin('in')">Anmelden</button><button class="${reg ? 'on' : ''}" onclick="acctLogin('up')">Neues Konto</button></div>
    ${acctGoogleOK() ? `<button class="btn block acct-g" onclick="acctGoogle()">${G_LOGO} Mit Google ${reg ? 'registrieren' : 'anmelden'}</button>
    <div class="acct-or"><span>oder mit E-Mail</span></div>` : ''}
    <label>E-Mail</label><input id="ac_mail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" value="${esc(SYNCM.email || '')}">
    <label>Passwort${reg ? ' (mind. 6 Zeichen)' : ''}</label><input id="ac_pw" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}">
    ${reg ? '<label>Passwort wiederholen</label><input id="ac_pw2" type="password" autocomplete="new-password">' : ''}
    <div id="ac_msg" class="hint redt"></div>
    ${!acctGoogleOK() && !reg ? '<p class="hint">Mit Google registriert? Lege auf der Website unter <b>Profil → Daten → Passwort festlegen</b> ein Passwort fest – dann meldest du dich hier mit deiner E-Mail an.</p>' : ''}
    <button class="btn primary block" id="ac_go" onclick="acctEmail()">${reg ? 'Konto erstellen' : 'Anmelden'}</button>
    ${reg ? '' : '<button class="btn ghost block" onclick="acctForgot()">Passwort vergessen?</button>'}`;
}
function acctLogin(mode) {
  ACCT_MODE = mode || ACCT_MODE;
  const reg = ACCT_MODE === 'up';
  if (ACCT_GATE) return acctGateRender();
  modal(`<div class="acct-m"><span class="acct-ic">${ic('cloud', 26)}</span><h2>${reg ? 'Konto erstellen' : 'Anmelden'}</h2>
    <p class="hint nomt">Mit einem Konto sind deine Spielstände, Profile und Fotos auf iPhone, PC und Website automatisch gleich – und sicher, falls ein Gerät verloren geht.</p>
    ${acctFormHTML(reg)}
    <p class="hint">Gespeichert wird bei Google Firebase in Frankfurt. Nur du kannst deine Daten lesen. Mehr dazu in der <a href="${privacyURL()}" target="_blank" rel="noopener">Datenschutzerklärung</a>.</p>
    <button class="btn block" onclick="closeModal()">Abbrechen</button></div>`);
}
/* Startbildschirm: Ohne Anmeldung geht es nicht weiter – auch nach dem Abmelden landet man wieder hier */
function acctGate() {
  if (acctOn() || gistOn()) return false;
  ACCT_GATE = true; acctGateRender(); return true;
}
// Dart für die Eröffnung: Spitze links bei (0|13), fliegt entlang seiner Achse ins Bull
const AG_DART = `<svg class="ag-dart" width="112" height="26" viewBox="0 0 120 26" aria-hidden="true"><defs>
  <linearGradient id="agB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6f7fa"/><stop offset=".5" stop-color="#8e96a6"/><stop offset="1" stop-color="#3a404c"/></linearGradient>
  <linearGradient id="agF" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a45"/><stop offset=".5" stop-color="#ff3d2e"/><stop offset="1" stop-color="#a5150e"/></linearGradient></defs>
  <path d="M0 13 L17 11.4 L17 14.6 Z" fill="#d7dce5"/><rect x="17" y="8.6" width="30" height="8.8" rx="3.4" fill="url(#agB)"/>
  <path d="M23 9v8M27 9v8M31 9v8M35 9v8M39 9v8" stroke="rgba(0,0,0,.32)" stroke-width="1.1"/>
  <rect x="47" y="11" width="25" height="4" rx="1.6" fill="#1d2129"/><path d="M70 13 L95 1.5 L118 3 L99 13 L118 23 L95 24.5 Z" fill="url(#agF)"/>
  <path d="M70 13 L118 3 M70 13 L118 23" stroke="rgba(255,255,255,.25)" stroke-width=".8"/></svg>`;
let AG_SEEN = false;   // Einschlag nur beim ersten Anzeigen, nicht bei jedem Umschalten Anmelden/Neues Konto
function acctGateRender() {
  const reg = ACCT_MODE === 'up', still = AG_SEEN; AG_SEEN = true;
  show(`<div class="page onboard acct-gate ${still ? 'ag-still' : ''}">
    <div class="ag-hero">
      <div class="ag-stage"><div class="ag-board">${boardSVG(150)}<i class="ag-burst"></i>${AG_DART}</div></div>
      <h1 class="ag-title">Darts <em>Career</em></h1>
      <p class="ag-tag">Von der Q-School bis zur WM – jedes Match wirfst du selbst am echten Board.</p>
      <div class="ag-chips"><span>${ic('trophy', 14)}Karriere</span><span>${ic('train', 14)}Training</span><span>${ic('users', 14)}Online-Duelle</span></div>
    </div>
    <p class="lead ag-lead">${reg ? 'Erstelle ein Konto' : 'Melde dich an'} – Karriere, Statistiken und Profile sind dann auf iPhone, PC und Website immer auf dem gleichen Stand.</p>
    <div class="card acct-m">${acctFormHTML(reg)}</div>
    <p class="ag-lang" data-notr>${[['de', 'Deutsch'], ['en', 'English']].map(([v, l]) => `<button class="${LANG === v ? 'on' : ''}" onclick="setLang('${v}')">${l}</button>`).join('<span>·</span>')}</p>
    <p class="ob-privacy">${ic('lock', 13)} <span>Gespeichert bei Google Firebase in Frankfurt, nur für dich lesbar · <a href="${privacyURL()}" target="_blank" rel="noopener">Datenschutz</a></span></p>
  </div>`);
}
function acctSkip() {
  if (APP.profiles.length && !confirm('Ohne Konto spielen?\n\nDeine Daten bleiben nur auf diesem Gerät. Anmelden kannst du dich später jederzeit unter Profil → Daten.')) return;
  SYNCM.noAcct = 1; saveSyncMeta(); acctGateDone();
}
function acctGateDone() { if (!ACCT_GATE) return; ACCT_GATE = false; bootGo(); }
function acctMsg(t) { const el = document.getElementById('ac_msg'); if (el) el.textContent = t; }
async function acctEmail() {
  const mail = ($('#ac_mail').value || '').trim(), pw = $('#ac_pw').value, reg = ACCT_MODE === 'up';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return acctMsg('Bitte eine gültige E-Mail-Adresse eingeben.');
  if (reg && pw.length < 6) return acctMsg('Das Passwort braucht mindestens 6 Zeichen.');
  if (reg && pw !== $('#ac_pw2').value) return acctMsg('Die Passwörter stimmen nicht überein.');
  const btn = $('#ac_go'); btn.disabled = true; btn.textContent = reg ? 'Erstelle Konto …' : 'Melde an …';
  try {
    await fbLoad();
    const { U } = FB.mods;
    FB.loggingIn = true;
    const cred = await fbTimeout(reg ? U.createUserWithEmailAndPassword(FB.auth, mail, pw) : U.signInWithEmailAndPassword(FB.auth, mail, pw), 25000);
    await acctAfterLogin(cred.user, reg);
  } catch (e) { FB.loggingIn = false; acctMsg(e instanceof SyncErr ? e.message : fbErr(e)); btn.disabled = false; btn.textContent = reg ? 'Konto erstellen' : 'Anmelden'; if (typeof onAppError === 'function') onAppError({ m: 'Konto: ' + (e && [e.code, e.message].filter(Boolean).join(' – ') || e) }); }
}
async function acctGoogle() {
  try {
    await fbLoad();
    const { U } = FB.mods;
    FB.loggingIn = true;
    const cred = await U.signInWithPopup(FB.auth, new U.GoogleAuthProvider());
    await acctAfterLogin(cred.user, false);
  } catch (e) { FB.loggingIn = false; acctMsg(fbErr(e)); }
}
async function acctAfterLogin(u, isNew) {
  FB.user = u; FB.loggingIn = false;
  SYNCM.uid = u.uid; SYNCM.email = u.email || ''; SYNCM.provider = (u.providerData[0] || {}).providerId || 'password';
  SYNCM.remoteAt = null; SYNCM.lastSyncAt = 0; SYNCM.auto = true;
  if (!SYNCM.device) SYNCM.device = deviceGuess();
  saveSyncMeta();
  delete SYNCM.noAcct;
  saveSyncMeta();
  if (!ACCT_GATE) closeModal();
  toast(isNew ? 'Konto erstellt' : 'Angemeldet');
  // Konto steht – der erste Abgleich darf den Start nicht aufhalten, er läuft sonst später automatisch nach
  await fbTimeout(Promise.resolve().then(() => acctSyncNow(true)), 20000).catch(() => { });
  if (ACCT_GATE) acctGateDone();
  else if (typeof go === 'function' && NAV === 'profile') go('profile');
}
async function acctForgot() {
  const mail = ($('#ac_mail').value || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return acctMsg('Gib oben deine E-Mail ein, dann schicken wir dir einen Link.');
  try { await fbLoad(); await FB.mods.U.sendPasswordResetEmail(FB.auth, mail); acctMsg(''); toast('Link zum Zurücksetzen verschickt – schau in dein Postfach'); }
  catch (e) { acctMsg(fbErr(e)); }
}
async function acctLogout() {
  if (!confirm('Abmelden?\n\nDein Spielstand wird vorher in deinem Konto gespeichert und dann von diesem Gerät entfernt. Wenn du dich wieder anmeldest, ist alles wieder da.')) return;
  if (gameOnScreen()) return toast('Bitte erst das laufende Spiel beenden.');
  toast('Spielstand wird gespeichert …');
  // erst sicher speichern – sonst ginge alles seit dem letzten Abgleich verloren
  for (let i = 0; i < 60 && SYNC.busy; i++) await new Promise(r => setTimeout(r, 250));
  const t0 = Date.now();
  try { await fbTimeout(acctSyncNow(true), 40000); } catch (e) { }
  if (!((SYNC.okAt || 0) >= t0)
    && !confirm('Dein Spielstand konnte gerade nicht im Konto gespeichert werden – meist fehlt das Internet.\n\nTrotzdem abmelden? Dann ist alles verloren, was seit dem letzten Abgleich auf diesem Gerät passiert ist.')) return;
  FB.loggingIn = false; acctForget(); saveSyncMeta();
  try { await fbTimeout(fbLoad(), 15000); await fbTimeout(FB.mods.U.signOut(FB.auth), 15000); } catch (e) { }
  FB.user = null;
  if (typeof rmDetach === 'function') rmDetach();
  wipeAll();   // löscht Profile, Karrieren, Fotos, Sicherungen auf dem Gerät und startet neu → Anmeldebildschirm
}
function acctDeleteAsk() {
  modal(`<div class="acct-m"><span class="acct-ic warn">${ic('trash', 24)}</span><h2>Konto löschen?</h2>
    <p class="hint nomt">Dein Konto und alle online gespeicherten Spielstände werden endgültig gelöscht. Das lässt sich nicht rückgängig machen. Die Spielstände auf diesem Gerät bleiben erhalten.</p>
    <div id="ac_msg" class="hint redt"></div>
    <div class="row"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" id="ac_del" onclick="acctDelete()">Endgültig löschen</button></div></div>`);
}
async function acctDelete() {
  const btn = $('#ac_del'); if (btn) { btn.disabled = true; btn.textContent = 'Lösche …'; }
  try {
    await acctNeedUser();
    const { D, U } = FB.mods;
    if (typeof socDeleteAll === 'function') await socDeleteAll();
    const h = await D.getDoc(fbRef('hdr')), n = h.exists() ? (h.data().parts || 0) : 0;
    const b = D.writeBatch(FB.db);
    b.delete(fbRef('hdr')); for (let i = 1; i <= Math.max(n, 1); i++) b.delete(fbRef('p' + i));
    await b.commit();
    await U.deleteUser(FB.user);
    acctForget(); closeModal(); toast('Konto gelöscht');
    ACCT_GATE = true; ACCT_MODE = 'up'; acctGateRender();   // ohne Konto geht es nicht weiter – die Daten auf dem Gerät bleiben für ein neues Konto
  } catch (e) { acctMsg(e instanceof SyncErr ? e.message : fbErr(e)); if (btn) { btn.disabled = false; btn.textContent = 'Endgültig löschen'; } }
}

/* ---------------- Passwort zum Google-Konto hinzufügen ---------------- */
function acctPwAsk() {
  modal(`<div class="acct-m"><span class="acct-ic">${ic('lock', 24)}</span><h2>Passwort festlegen</h2>
    <p class="hint nomt">Damit kannst du dich in der iPhone-App mit <b>${esc(SYNCM.email || 'deiner E-Mail')}</b> und diesem Passwort anmelden. Die Google-Anmeldung auf der Website bleibt.</p>
    <label>Passwort (mind. 6 Zeichen)</label><input id="ac_pw" type="password" autocomplete="new-password">
    <label>Passwort wiederholen</label><input id="ac_pw2" type="password" autocomplete="new-password">
    <div id="ac_msg" class="hint redt"></div>
    <div class="row"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" id="ac_pwgo" onclick="acctPwSet()">Speichern</button></div></div>`);
}
async function acctPwSet() {
  const pw = ($('#ac_pw') || {}).value || '', pw2 = ($('#ac_pw2') || {}).value || '';
  if (pw.length < 6) return acctMsg('Das Passwort braucht mindestens 6 Zeichen.');
  if (pw !== pw2) return acctMsg('Die Passwörter sind nicht gleich.');
  const btn = $('#ac_pwgo'); if (btn) { btn.disabled = true; btn.textContent = 'Speichere …'; }
  try {
    await acctNeedUser();
    const { U } = FB.mods;
    await U.linkWithCredential(FB.user, U.EmailAuthProvider.credential(FB.user.email, pw));
    SYNCM.pwSet = 1; saveSyncMeta();
    closeModal(); toast('Passwort gespeichert – in der App jetzt mit E-Mail anmelden'); if (typeof refreshSyncBox === 'function') refreshSyncBox();
  } catch (e) { acctMsg(e && e.code === 'auth/provider-already-linked' ? 'Für dieses Konto gibt es schon ein Passwort.' : fbErr(e)); if (btn) { btn.disabled = false; btn.textContent = 'Speichern'; } }
}

/* ---------------- Anzeige in Profil → Daten ---------------- */
function acctBoxHTML() {
  if (!acctOn()) return `<div class="sg-pad"><div class="sg-tip flat">${sgIc('cloud', 'c-blue')}<p>Melde dich an, und deine Spielstände sind auf iPhone, PC und Website automatisch gleich – ${acctGoogleOK() ? 'mit E-Mail oder Google' : 'mit E-Mail und Passwort'}.</p></div>
    <button class="btn primary block" onclick="acctLogin('in')">Anmelden</button><button class="btn block" onclick="acctLogin('up')">Konto erstellen</button>
    </div>`;
  return `${sgStat('Konto', esc(SYNCM.email || 'angemeldet') + (SYNCM.provider === 'google.com' ? ' · Google' : ''))}
    ${sgStat('Abgleich', esc(SYNC.status || 'Automatisch'), 'sy_status', 'ok')}
    ${sgStat('Zuletzt gespeichert', agoText(SYNCM.lastSyncAt))}
    ${sgStat('Dieses Gerät', esc(SYNCM.device || deviceGuess()))}
    <p class="sg-foot">Deine Daten werden automatisch gespeichert – beim Öffnen, nach jeder Änderung und beim Schließen der App. Ältere Stände findest du oben unter „Automatische Sicherungen“.</p>
    <div class="sg-pad">${acctHasPw() ? '' : '<button class="btn block" onclick="acctPwAsk()">Passwort festlegen (für die iPhone-App)</button>'}<button class="btn block" onclick="acctLogout()">Abmelden</button>
    <button class="btn ghost block sm redt" onclick="acctDeleteAsk()">Konto löschen</button></div>`;
}
