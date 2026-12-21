/* Übersetzungen pflegen.
   node tools/i18n-build.js todo <name> <datei[,datei]|alle> [max]
        → schreibt tools/i18n/todo-<name>.txt: noch nicht übersetzte Textstellen, eine pro Zeile (und gibt sie aus)
   Danach tools/i18n/done-<name>.txt anlegen: gleiche Zeilenzahl, je Zeile die englische Fassung
        („=“ = bleibt gleich, z. B. Namen). Platzhalter {0}, {1} … müssen erhalten bleiben (Reihenfolge frei).
   node tools/i18n-build.js            → führt alle todo/done-Paare in tools/i18n/en.json zusammen und schreibt js/i18n-en.js
   node tools/i18n-build.js stand      → wie viel ist übersetzt? */
const fs = require('fs'), path = require('path');
const { extract } = require('./i18n-extract.js');
const DIR = path.join(__dirname, 'i18n'), ROOT = path.join(__dirname, '..');
const EN = path.join(DIR, 'en.json');
const load = () => fs.existsSync(EN) ? JSON.parse(fs.readFileSync(EN, 'utf8')) : {};
const lines = f => fs.readFileSync(f, 'utf8').replace(/\r/g, '').replace(/\n+$/, '').split('\n');
const phs = s => [...new Set((s.match(/\{\d+(?::[^}]*)?\}/g) || []).map(x => x.replace(/:.*\}/, '}')))].sort().join(',');

const [cmd, name, files, max] = process.argv.slice(2);
if (cmd === 'todo') {
  const D = load(), pending = new Set();
  for (const f of fs.readdirSync(DIR)) if (/^todo-.*\.txt$/.test(f) && !fs.existsSync(path.join(DIR, f.replace('todo-', 'done-')))) lines(path.join(DIR, f)).forEach(k => pending.add(k));
  const sel = files === 'alle' ? null : new Set(files.split(',').map(f => f.includes('/') || f === 'index.html' ? f : 'js/' + f));
  let L = extract().filter(e => !(e.k in D) && !pending.has(e.k) && (!sel || e.f.split(',').some(f => sel.has(f))));
  if (max) L = L.slice(0, +max);
  fs.writeFileSync(path.join(DIR, `todo-${name}.txt`), L.map(e => e.k).join('\n') + '\n');
  console.log(L.map((e, i) => `${i + 1}\t${e.k}`).join('\n'));
  console.error(`${L.length} Zeilen → tools/i18n/todo-${name}.txt`);
} else if (cmd === 'stand') {
  const D = load(), all = extract();
  const done = all.filter(e => e.k in D);
  const words = a => a.reduce((n, e) => n + e.k.split(' ').length, 0);
  console.log(`${done.length}/${all.length} Textstellen übersetzt (${words(done)}/${words(all)} Wörter)`);
  const by = {}; all.filter(e => !(e.k in D)).forEach(e => e.f.split(',').forEach(f => by[f] = (by[f] || 0) + 1));
  console.log('offen:', Object.entries(by).sort((a, b) => b[1] - a[1]).map(([f, n]) => f.replace('js/', '') + ':' + n).join(' '));
} else {
  const D = load(); let added = 0, bad = [];
  for (const f of fs.readdirSync(DIR).filter(f => /^todo-.*\.txt$/.test(f))) {
    const done = path.join(DIR, f.replace('todo-', 'done-'));
    if (!fs.existsSync(done)) continue;
    const K = lines(path.join(DIR, f)), V = lines(done);
    if (K.length !== V.length) { bad.push(`${f}: ${K.length} Zeilen, aber ${V.length} Übersetzungen`); continue; }
    K.forEach((k, i) => {
      let v = V[i].trim();
      if (v === '=' || v === k) { D[k] = 1; added++; return; }
      if (phs(k) !== phs(v)) { bad.push(`${f}:${i + 1} Platzhalter passen nicht: ${k} → ${v}`); return; }
      D[k] = v; added++;
    });
    fs.unlinkSync(path.join(DIR, f)); fs.unlinkSync(done);
  }
  const keys = Object.keys(D).sort();
  const out = {}; keys.forEach(k => out[k] = D[k]);
  fs.writeFileSync(EN, JSON.stringify(out, null, 0).replace(/","/g, '",\n"').replace(/",1,"/g, '",1,\n"'));
  fs.writeFileSync(path.join(ROOT, 'js', 'i18n-en.js'), '/* Englisch – erzeugt von tools/i18n-build.js aus tools/i18n/en.json, nicht von Hand bearbeiten */\nconst I18N_EN = ' + JSON.stringify(out) + ';\n');
  console.log(`${added} neu, ${keys.length} im Wörterbuch` + (bad.length ? '\nPROBLEME:\n' + bad.join('\n') : ''));
}
