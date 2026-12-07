/* ============================================================
   DARTS – iPhone-Projekt einrichten (nach `npx cap add ios`)
   Trägt App-Icon, Startbild und Versionsnummer ein, macht die App
   zur reinen iPhone-App im Hochformat und setzt die Texte für die
   Abfragen von Mikrofon, Spracherkennung und Kamera.
   Darf beliebig oft laufen – steckt deshalb auch in `npm run ios`.
   Aufruf: node tools/ios-setup.js [Pfad zu ios/App/App]
   ============================================================ */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const APP = path.resolve(ROOT, process.argv[2] || 'ios/App/App');
const rel = f => path.relative(ROOT, f).split(path.sep).join('/');
let warn = 0;
const ok = m => console.log('✓ ' + m), hint = m => { console.warn('⚠ ' + m); warn++; };

if (!fs.existsSync(path.join(APP, 'Info.plist'))) {
  console.error(`Kein iOS-Projekt unter ${rel(APP)} – zuerst „npx cap add ios“ ausführen.`);
  process.exit(1);
}

// ---------- 1) Bilder: jede Datei ersetzen, die das Bilder-Set in Contents.json nennt ----------
function fillSet(set, src, fits) {
  const dir = path.join(APP, 'Assets.xcassets', set), cj = path.join(dir, 'Contents.json');
  if (!fs.existsSync(cj)) return hint(`${set} nicht gefunden – ${src} in Xcode von Hand eintragen`);
  let n = 0;
  for (const im of JSON.parse(fs.readFileSync(cj, 'utf8')).images || []) {
    if (!im.filename) continue;
    if (fits && !fits(im)) { hint(`${set}: ${im.filename} (${im.size || '?'}) bleibt – in Xcode beim App-Icon „Single Size“ wählen`); continue; }
    fs.copyFileSync(path.join(ROOT, src), path.join(dir, im.filename)); n++;
  }
  if (n) ok(`${set}: ${n} ${n === 1 ? 'Bild' : 'Bilder'} aus ${src}`);
  else hint(`${set}: kein Bild ersetzt – ${src} in Xcode von Hand eintragen`);
}
fillSet('AppIcon.appiconset', 'icons/appstore-1024.png', im => im.size === '1024x1024');
fillSet('Splash.imageset', 'icons/ios-splash-2732.png');

// ---------- 2) Info.plist: Abfragetexte und Hochformat ----------
const PL = path.join(APP, 'Info.plist');
let plist = fs.readFileSync(PL, 'utf8');
const xmlEsc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function setKey(key, value) {
  const re = new RegExp(`(<key>${key}</key>\\s*)(<string>[\\s\\S]*?</string>|<array>[\\s\\S]*?</array>|<true\\s*/>|<false\\s*/>)`);
  if (re.test(plist)) plist = plist.replace(re, (m, k) => k + value);
  else {
    const i = plist.lastIndexOf('</dict>');
    if (i < 0) throw new Error('Info.plist hat ein unerwartetes Format');
    plist = plist.slice(0, i) + `\t<key>${key}</key>\n\t${value}\n` + plist.slice(i);
  }
}
const str = s => `<string>${xmlEsc(s)}</string>`;
setKey('NSMicrophoneUsageDescription', str('Für die Spracheingabe deiner Scores und für eigene Ansagen.'));
setKey('NSSpeechRecognitionUsageDescription', str('Damit du deine Scores ansagen kannst, statt sie einzutippen.'));
setKey('NSCameraUsageDescription', str('Für ein Profilfoto direkt mit der Kamera.'));
setKey('UISupportedInterfaceOrientations', '<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>');
fs.writeFileSync(PL, plist);
ok('Info.plist: Mikrofon, Spracherkennung, Kamera, nur Hochformat');

// ---------- 3) Xcode-Projekt: Version wie in der App, nur iPhone ----------
const PBX = path.join(APP, '..', 'App.xcodeproj', 'project.pbxproj');
if (!fs.existsSync(PBX)) hint('App.xcodeproj nicht gefunden – Version und Geräte in Xcode von Hand setzen');
else {
  const about = fs.readFileSync(path.join(ROOT, 'js', 'about.js'), 'utf8');
  const ver = (about.match(/APP_VERSION = '([^']+)'/) || [])[1], build = (about.match(/APP_BUILD = (\d+)/) || [])[1];
  let pbx = fs.readFileSync(PBX, 'utf8');
  const set = (re, val, what) => { if (re.test(pbx)) { pbx = pbx.replace(new RegExp(re.source, 'g'), val); return true; } hint(`${what} nicht gefunden – in Xcode von Hand setzen`); return false; };
  const v = ver && set(/MARKETING_VERSION = [^;]+;/, `MARKETING_VERSION = ${ver};`, 'MARKETING_VERSION');
  const b = build && set(/CURRENT_PROJECT_VERSION = [^;]+;/, `CURRENT_PROJECT_VERSION = ${build};`, 'CURRENT_PROJECT_VERSION');
  // 1 = iPhone (auf dem iPad läuft sie trotzdem, im iPhone-Format) – dann braucht der Store keine iPad-Bilder
  const d = set(/TARGETED_DEVICE_FAMILY = [^;]+;/, 'TARGETED_DEVICE_FAMILY = 1;', 'TARGETED_DEVICE_FAMILY');
  fs.writeFileSync(PBX, pbx);
  if (v && b) ok(`Version ${ver} (Build ${build}) aus js/about.js`);
  if (d) ok('Geräte: nur iPhone');
}

console.log(warn ? `\nFertig, ${warn} ${warn === 1 ? 'Hinweis' : 'Hinweise'} oben beachten.` : '\nFertig – das iOS-Projekt ist eingerichtet.');
