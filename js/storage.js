/* ============================================================
   DARTS – Spielstände klein halten
   Alte Daten verkleinern (zurückgetretene Spieler, lange Listen),
   Notfall-Aufräumen, wenn der Speicher voll ist, Speicheranzeige
   ============================================================ */

const STORE_LIMIT = 5 * 1024 * 1024; // grobe Grenze des Browser-Speichers (Zeichen)

// Verkleinert einen Karriere-Spielstand. Nichts, was für Ranglisten, Titel oder
// Rekorde zählt, geht verloren – nur Verläufe und Details alter Einträge.
function compactState(st, deep) {
  if (!st || !st.players) return 0;
  const before = JSON.stringify(st).length;
  const cut = (a, n) => Array.isArray(a) && a.length > n ? a.slice(0, n) : a;
  const tail = (a, n) => Array.isArray(a) && a.length > n ? a.slice(-n) : a;
  for (const p of st.players) {
    if (p.user) continue;
    if (p.retired) {
      p.recent = []; p.pe = []; p.oomC = 0;
      p.hist = tail(p.hist, 3);
      p.titleList = cut(p.titleList, 10);
      if (st.h2hLog && st.h2hLog[p.id]) st.h2hLog[p.id] = cut(st.h2hLog[p.id], 3);
    } else {
      // Ranglisten-Preisgeld derselben Woche zusammenfassen (gleiches Ergebnis, weniger Einträge)
      if (Array.isArray(p.pe) && p.pe.length > 1) {
        const m = new Map(); for (const [w, a] of p.pe) m.set(w, (m.get(w) || 0) + a);
        p.pe = [...m.entries()];
      }
      p.recent = cut(p.recent, deep ? 4 : 6);
      p.titleList = cut(p.titleList, deep ? 20 : 40);
      p.hist = tail(p.hist, deep ? 6 : 10);
    }
  }
  // Titel: „kein Major“ muss nicht in jedem Eintrag stehen
  for (const p of st.players) for (const t of p.titleList || []) if (t && t.major === false) delete t.major;
  // überlange Kommazahlen kürzen
  for (const p of st.players) {
    for (const k of ['hiAvg', 'sAvg', 'avg']) if (typeof p[k] === 'number') p[k] = +p[k].toFixed(2);
    for (const k of ['dbl', 'clutch', 'talent']) if (typeof p[k] === 'number') p[k] = +p[k].toFixed(3);
  }
  // Rivalen-Einträge ohne Geschichte (ein Duell, keine Brisanz)
  if (st.rivals) for (const [id, r] of Object.entries(st.rivals)) if (!r.ann && !r.young && (r.m || 0) <= 1 && (r.heat || 0) < 10) delete st.rivals[id];
  if (deep) {
    st.mlog = tail(st.mlog, 250);
    st.news = cut(st.news, 100);
    st.inbox = cut(st.inbox, 60);
    st.rankHist = tail(st.rankHist, 200);
    st.avgHistory = tail(st.avgHistory, 150);
    if (st.h2hLog) for (const k of Object.keys(st.h2hLog)) st.h2hLog[k] = cut(st.h2hLog[k], 5);
    // Saisonrückblicke älter als 5 Jahre ohne Detail-Rückblick
    (st.seasonSummaries || []).forEach((x, i) => { if (i >= 5 && x.review) delete x.review; });
    if (st.paper && st.paper.issues) st.paper.issues = cut(st.paper.issues, 10);
  }
  return before - JSON.stringify(st).length;
}
function compactSave(deep) { return S ? compactState(S, deep) : 0; }

// Speichern mit Rettungsversuch: bei vollem Speicher erst verkleinern, dann erneut
function storeSlot(key, st) {
  try { kvSet(key, JSON.stringify(st)); return true; }
  catch (e) {
    compactState(st, true);
    try { kvSet(key, JSON.stringify(st)); toast('Speicher fast voll – der Spielstand wurde verkleinert'); return true; }
    catch (e2) { storageAlarm(); return false; }
  }
}
let STORE_ALARMED = false;
function storageAlarm() {
  if (STORE_ALARMED) return;
  STORE_ALARMED = true;
  modal(`<span class="kicker">Speicher voll</span><h2>Spielstand konnte nicht gespeichert werden</h2>
    <p>Der Speicher dieser App im Browser ist voll. Damit nichts verloren geht:</p>
    <p class="mut">1. Erstelle jetzt eine Sicherungsdatei (Profil → Daten).<br>2. Verkleinere alle Spielstände oder lösche einen Speicherplatz, den du nicht mehr brauchst.<br>3. Große Profilfotos kosten viel Platz – ein kleineres Foto hilft.</p>
    <div class="row"><button class="btn" onclick="closeModal()">Später</button><button class="btn primary" onclick="closeModal();compactAllSlots(true)">Jetzt verkleinern</button></div>`);
}

/* ---------------- Speicherbelegung ---------------- */
function storageUsage() {
  const parts = { slots: {}, photos: 0, app: 0, other: 0 };
  let total = 0;
  const big = typeof kvKeys === 'function' ? kvKeys() : [];
  const all = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); all.push([k, (localStorage.getItem(k) || '').length + k.length]); }
  let small = 0; for (const [, n] of all) small += n;
  for (const k of big) all.push([k, (KV.size && KV.size.has(k) ? KV.size.get(k) : (kvGet(k) || '').length) + k.length]);   // gepackt: tatsächliche Größe
  for (const [k, n] of all) {
    total += n;
    const m = /(\d+)$/.exec(k);
    if (typeof SLOT_KEY === 'function' && m && SLOT_KEY(+m[1]) === k) parts.slots[m[1]] = n;
    else if (typeof PHOTO_KEY !== 'undefined' && k === PHOTO_KEY) parts.photos = n;
    else if (typeof APP_KEY !== 'undefined' && k === APP_KEY) parts.app = n;
    else parts.other += n;
  }
  return { total, parts, pct: small / STORE_LIMIT * 100, big: big.length > 0 || (typeof KV !== 'undefined' && KV.on) };
}
function storageHTML() {
  const u = storageUsage(), P_ = u.parts;
  const meta = typeof readMeta === 'function' ? readMeta() : {};
  const rows = Object.entries(P_.slots).map(([n, b]) => [`Karriere ${n}${meta[n] ? ' · ' + meta[n].name : ''}`, b]);
  rows.push(['Fotos', P_.photos], ['Profile, Statistik & Training', P_.app], ['Sonstiges', P_.other]);
  const warn = u.pct >= 70;
  const stat = (t, v) => `<div class="sg-row stat"><span class="sg-t"><b>${t}</b></span><em class="sg-val">${v}</em></div>`;
  return `<div class="sgrp"><div class="sg-h">Speicherplatz</div><div class="sg-list">
    <div class="store-hero">${u.big ? `<div class="sth-top"><b>${fmtKB(u.total)}</b><span>belegt · Karrieren gepackt im großen Gerätespeicher</span></div></div>`
      : `<div class="sth-top"><b class="${warn ? 'redt' : ''}">${fmtKB(u.total)}</b><span>von ca. ${fmtKB(STORE_LIMIT)} belegt</span><em class="${warn ? 'warn' : ''}">${Math.max(1, Math.round(u.pct))} %</em></div>
    <div class="store-bar"><i style="width:${Math.min(100, u.pct).toFixed(1)}%;${warn ? 'background:var(--accent)' : ''}"></i></div></div>`}
    ${rows.filter(r => r[1]).map(([t, b]) => stat(esc(t), fmtKB(b))).join('')}
    <button class="sg-row" onclick="compactAllSlots(true)"><span class="sg-ic c-gold">${ic('shrink', 17)}</span><span class="sg-t"><b>Spielstände verkleinern</b><small>kürzt alte Verläufe – Titel und Statistiken bleiben</small></span></button></div>
    <p class="sg-foot">Spielstände wachsen mit jeder Saison. Am Saisonende wird automatisch aufgeräumt; „Verkleinern“ kürzt zusätzlich alte Verläufe (Matchlog, News, Duell-Historie). Titel, Ranglisten, Rekorde und Statistiken bleiben vollständig.${warn ? ' <b>Der Speicher wird knapp – erstelle sicherheitshalber eine Sicherungsdatei.</b>' : ''}</p></div>`;
}
// alle Speicherplätze verkleinern (auch die gerade nicht geladenen)
function compactAllSlots(deep) {
  const before = storageUsage().total;
  for (let n = 1; n <= 3; n++) {
    const k = SLOT_KEY(n), raw = kvGet(k); if (!raw) continue;
    try {
      if (S && SLOT === n) { compactState(S, deep); storeSlot(k, S); }
      else { const st = JSON.parse(raw); compactState(st, deep); storeSlot(k, st); }
    } catch (e) { }
  }
  STORE_ALARMED = false;
  const saved = before - storageUsage().total;
  toast(saved > 1024 ? `${fmtKB(saved)} Platz gewonnen` : 'Die Spielstände sind schon kompakt');
  if (typeof NAV !== 'undefined' && NAV === 'profile' && typeof go === 'function') go('profile');
  return saved;
}
// Hinweis beim Öffnen einer Karriere, wenn es eng wird (einmal pro Sitzung)
let STORE_HINTED = false;
function storageCheckHint() {
  if (STORE_HINTED) return;
  STORE_HINTED = true;
  try { const u = storageUsage(); if (u.pct >= 80) toast(`Speicher zu ${Math.round(u.pct)} % voll – unter Profil → Daten kannst du Platz schaffen`); } catch (e) { }
}
