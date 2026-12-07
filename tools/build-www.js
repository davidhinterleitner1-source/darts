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

// Sicherheitsnetz: nichts Privates im Ergebnis
const all = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : all.push(path.relative(OUT, p)); } })(OUT);
const bad = all.filter(f => /rosters|private|Fuers-Handy|\.claude/i.test(f));
if (bad.length || /rosters\//.test(fs.readFileSync(idx, 'utf8'))) { console.error('ABBRUCH – private Dateien in www/: ' + bad.join(', ')); process.exit(1); }
const mb = all.reduce((a, f) => a + fs.statSync(path.join(OUT, f)).size, 0) / 1048576;
console.log(`www/ gebaut: ${all.length} Dateien, ${mb.toFixed(1)} MB`);
