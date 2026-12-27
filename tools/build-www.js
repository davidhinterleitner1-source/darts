/* ============================================================
   Baut den Ordner www/ für die App-Store-Fassung (Capacitor).
   Übernimmt nur Dateien, die im Git-Repo stehen – die private
   Kaderdatei, Fotos fürs Handy und lokale Probe-Ansagen kommen
   so nie in die App.

   Aufruf im Projektordner:  node tools/build-www.js
   ============================================================ */
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'www');

const ALLOWED = /^(index\.html|style\.css|manifest\.webmanifest|sw\.js|js\/[^/]+\.js|icons\/[^/]+\.png|audio\/calls\/en\/[^/]+\.(mp3|json))$/;
const files = execSync('git ls-files', { cwd: ROOT }).toString().split('\n').filter(Boolean)
  .filter(f => ALLOWED.test(f) && !/^rosters\//.test(f) && !/private/i.test(f));

fs.rmSync(OUT, { recursive: true, force: true });
for (const f of files) {
  const dst = path.join(OUT, f);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), dst);
}
// Verweis auf die private Kaderdatei aus der App-Fassung entfernen
const idx = path.join(OUT, 'index.html');
fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace(/<script src="rosters\/[^"]*"[^>]*><\/script>\r?\n?/g, ''));

// Alle Skripte zu einer Datei bündeln: die App liest beim Start 1 statt ~40 Dateien (spürbar schnellerer Kaltstart).
// Nur aneinandergehängt, nichts umbenannt – die Dateien teilen sich ohnehin einen globalen Bereich wie bisher.
// Jede Datei beginnt mit einer Markierung, damit sich Zeilen im Fehlerprotokoll (app.bundle.js:Zeile) zuordnen lassen.
{
  let html = fs.readFileSync(idx, 'utf8');
  const tags = [...html.matchAll(/<script src="(js\/[\w-]+\.js)"><\/script>\r?\n?/g)];
  if (tags.length < 10) { console.error('ABBRUCH – Skript-Liste in index.html nicht gefunden'); process.exit(1); }
  let bundle = '/* Darts Career – gebündelt von tools/build-www.js */\n', line = 2;
  const map = [];
  for (const t of tags) {
    const code = fs.readFileSync(path.join(OUT, t[1]), 'utf8').replace(/\r\n/g, '\n');
    map.push([line + 1, t[1]]);
    bundle += `;// ==== ${t[1]} ====\n${code}${code.endsWith('\n') ? '' : '\n'}`;
    line += 1 + code.split('\n').length - (code.endsWith('\n') ? 1 : 0);
    if (t[1] !== 'js/ring.js') fs.rmSync(path.join(OUT, t[1]));   // ring.js läuft zusätzlich als eigener Rechen-Faden (Worker)
  }
  fs.writeFileSync(path.join(OUT, 'js', 'app.bundle.js'), bundle);
  html = html.replace(tags[0][0], '<script src="js/app.bundle.js"></script>\n');
  for (const t of tags.slice(1)) html = html.replace(t[0], '');
  fs.writeFileSync(idx, html);
  console.log(`Skripte gebündelt: ${tags.length} Dateien → js/app.bundle.js (${(bundle.length / 1024).toFixed(0)} KB)`);
  console.log('Zeilen-Zuordnung: ' + map.map(([l, f]) => `${l}=${f.slice(3)}`).join(' '));
}

// Sicherheitsnetz: nichts Privates im Ergebnis
const all = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : all.push(path.relative(OUT, p)); } })(OUT);
const bad = all.filter(f => /rosters|private|Fuers-Handy|\.claude/i.test(f));
if (bad.length || /rosters\//.test(fs.readFileSync(idx, 'utf8'))) { console.error('ABBRUCH – private Dateien in www/: ' + bad.join(', ')); process.exit(1); }
const mb = all.reduce((a, f) => a + fs.statSync(path.join(OUT, f)).size, 0) / 1048576;
console.log(`www/ gebaut: ${all.length} Dateien, ${mb.toFixed(1)} MB`);
