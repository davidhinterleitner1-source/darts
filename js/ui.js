/* ============================================================
   DARTS – gemeinsame UI-Helfer + Karrieremodus-Oberfläche
   ============================================================ */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let TAB = 'home';
let SUBTAB = { rank: 'oom', stats: 'season' };
let lastTourResult = null;

let SCREEN_KEY = '';
function show(html) {
  const mh = document.getElementById('mhint'); if (mh) mh.remove();   // Eingabe-Hinweis gehört nur zum Match
  if (typeof walkonAudio !== 'undefined' && walkonAudio && html.indexOf('class="walkon') < 0) stopWalkon();   // Walk-on endet mit dem Einlauf
  const isMatch = html.indexOf('class="match') >= 0;
  const title = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || html.match(/class="t">(?:<span class="kicker">[\s\S]*?<\/span>)?<b>([\s\S]*?)<\/b>/) || [])[1] || html.slice(0, 40);
  const key = (typeof NAV !== 'undefined' ? NAV : '') + '|' + (NAV === 'career' && typeof TAB !== 'undefined' && html.indexOf('class="chead') >= 0 ? TAB : '') + '|' + title;
  const same = key === SCREEN_KEY && !isMatch, y = window.scrollY;
  SCREEN_KEY = isMatch ? '' : key;
  const app = $('#app');
  app.innerHTML = html;
  // gleicher Bildschirm (z. B. Filter umgeschaltet): an der Stelle bleiben; neuer Bildschirm: nach oben und sanft einblenden
  if (same) window.scrollTo(0, y);
  else {
    window.scrollTo(0, 0);
    if (!isMatch && !(typeof PREFS !== 'undefined' && PREFS.calm)) { app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter'); clearTimeout(show.t); show.t = setTimeout(() => app.classList.remove('enter'), 900); }
  }
  if (typeof setAwake === 'function') setAwake(isMatch);
  fitTitles(app);
  if (typeof navGlide === 'function') navGlide();
  if (!same && typeof countUp === 'function') countUp(app);
  if (typeof drawCharts === 'function') drawCharts(app);
  if (typeof a11yLabels === 'function') a11yLabels(app);
}
// lange Titel oben (z. B. lange Turniernamen) und Knöpfe wie „Zum nächsten Turnier“ lieber etwas kleiner schreiben als abschneiden
function fitTitles(root) {
  root.querySelectorAll('.mhead .t b, .pagehead .t b, .hero-go .btn, .fh-foot .btn, .feedcard .row .btn').forEach(b => {
    if (b.scrollWidth <= b.clientWidth) return;
    let s = parseFloat(getComputedStyle(b).fontSize); const s0 = s;
    while (b.scrollWidth > b.clientWidth && s > 14) { s -= 1; b.style.fontSize = s + 'px'; }
    if (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth) { b.style.fontSize = Math.min(18, s0) + 'px'; b.style.whiteSpace = 'normal'; b.style.lineHeight = '1.05'; }
  });
}
function modal(html) { if (typeof trail === 'function') { const h = /<h2[^>]*>(.*?)<\/h2>/.exec(html); trail('fenster', h ? h[1].replace(/<[^>]+>/g, '') : '…'); } const m = $('#modal'); m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grip"></div>${html}</div>`; m.classList.remove('hidden'); if (typeof a11yLabels === 'function') a11yLabels(m); }
function closeModal() { const m = $('#modal'); m.classList.add('hidden'); m.innerHTML = ''; delete m.dataset.lock; }
$('#modal')?.addEventListener('click', e => { if (e.target.id === 'modal' && !$('#modal').dataset.lock) closeModal(); });
function toast(msg, cls = '') {
  if (typeof trail === 'function') trail('toast', String(msg).replace(/<[^>]+>/g, ' '));
  const t = document.createElement('div'); t.className = 't ' + cls; t.innerHTML = msg;
  $('#toast').appendChild(t); setTimeout(() => t.remove(), 2800);
}
function flushAchievements() {
  newAchievements.forEach((a, i) => setTimeout(() => toast(`Erfolg freigeschaltet<b>${esc(a.t)}</b>`, 'ach'), i * 700));
  newAchievements = [];
}
function f1(x) { return (x || 0).toFixed(1); }
function pct(a, b) { return b ? (a / b * 100).toFixed(1) + '%' : '–'; }
function shortMoney(n) {
  n = n || 0;
  if (n >= 1e6) return (n / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' Mio. €';
  if (n >= 1e4) return Math.round(n / 1000) + 'k €';
  return money(n);
}
function tierCls(type) {
  if (type === 'wc') return 'wm';
  if (type === 'pl' || type === 'plo') return 'pl';
  if (type === 'dt') return 'dt';
  if (type === 'ws' || type === 'wsf') return 'ws';
  if (type === 'wcup') return 'wcup';
  if (type === 'pub' || type === 'am') return 'am';
  return EV[type].major ? 'major' : type === 'qs' ? 'qs' : type === 'ct' ? 'ct' : type === 'et' ? 'et' : 'tour';
}
// Turnierart zum Anzeigen: ein Mod mit eigenen Namen benennt Liga und Serien um
const TIER_KEY = { pl: 'pl', plo: 'pl', pc: 'pc', et: 'et', ws: 'ws', wsf: 'ws', wcup: 'wcup' };
function tierName(type) { const t = EV[type] ? EV[type].tier : ''; return TIER_KEY[type] ? evName(TIER_KEY[type], t) : t; }
// Kurzname für kleine Chips: Serien- und Liganamen vorne weglassen – auch die Namen aus einem Mod
function shortEvName(n) {
  n = String(n || '');
  const pre = [evName('pc', ''), evName('et', '') && evName('et', '') + ' ·', evName('pl', '') && evName('pl', '') + ' ·', 'Players Series', 'Euro Tour ·', 'Challenge Tour', 'Elite League ·'];
  for (const p of pre) if (p && n.startsWith(p)) return n.slice(p.length).trim() || n;
  return n;
}
function tierBadge(type) { return `<span class="tag t-${tierCls(type)}">${esc(tierName(type))}</span>`; }
function pname(id, withFlag = true) { const p = P(id); if (!p) return 'Freilos'; return (withFlag ? `<span class="fl">${flagOf(p.country)}</span> ` : '') + esc(p.name); }

/* ---------------- Icons (Linien, keine Emojis) ---------------- */
const ICONS = {
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4', back: 'M15 5l-7 7 7 7', menu: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', cal: 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', more: 'M5 12h.01M12 12h.01M19 12h.01', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4', bot: 'M6 9h12v10H6zM12 5v4M9 13h.01M15 13h.01M9 16h6M3 13v2M21 13v2',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3a4 4 0 0 1 0 8M22 21a7 7 0 0 0-5-6.7', grid: 'M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16',
  train: 'M3 17l6-6 4 4 8-8M15 7h6v6', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', check: 'M5 12l5 5L20 7', play: 'M7 4l13 8-13 8z',
  up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M18 13l-6 6-6-6', save: 'M5 3h11l3 3v15H5zM8 3v6h8V3M8 21v-7h8v7', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3',
  card: 'M3 6h18v12H3zM3 10h18', expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', mail: 'M3 6h18v12H3zM3 7l9 7 9-7', feed: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5', plane: 'M2 16l20-8-6 12-3-5-5-2zM13 15l-2 5', exit: 'M10 17l-5-5 5-5M5 12h12M14 4h6v16h-6', edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4', star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 2.9 1-6.2L3 9.6l6.2-.9z', mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6M19.5 6a8 8 0 0 1 0 12', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  phone: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2', tv: 'M3 6h18v12H3zM8 21h8M9 2l3 3 3-3', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01',
  cloud: 'M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2', dl: 'M12 4v11M7 10l5 5 5-5M5 20h14', ul: 'M12 16V5M7 10l5-5 5 5M5 20h14',
  sliders: 'M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M7 16v4', photo: 'M3 6h18v13H3zM7 16l4-4 3 3 2-2 4 4M8 10h.01', shrink: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5', chev: 'M6 9l6 6 6-6',
};
function ic(name, size = 20) {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] || ''}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/* ---------------- Avatare ---------------- */
function hueOf(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
function initials(n) { const w = String(n || '?').trim().split(/\s+/); return ((w[0] || '')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); }
function avatar(p, size = 40, cls = '') {
  const key = p ? (p.photoKey ?? (p.id != null && SLOT ? ck(p.id) : null)) : null;
  let ph = key != null ? PHOTOS[key] : null;
  // importierte Spielerfotos (nach Namen, nur auf diesem Gerät) – nie für dich selbst
  if (!ph && p && !p.user && p.pid == null && p.name && typeof faceUrl === 'function') ph = faceUrl(p.name);
  const st = `width:${size}px;height:${size}px;`;
  if (ph) return `<img class="av ${cls}" src="${ph}" style="${st}" alt="">`;
  if (p && p.bot && p.id == null) return `<div class="av ini botav ${cls}" style="${st}">${ic('bot', Math.round(size * 0.55))}</div>`;
  const h = hueOf(p ? p.name : '?');
  return `<div class="av ini ${cls}" style="${st}font-size:${Math.round(size * 0.38)}px;background:hsl(${h},28%,30%)">${esc(initials(p && p.name))}</div>`;
}
function readPhoto(file, cb) {
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'), s = 192;
    c.width = c.height = s;
    const m = Math.min(img.width, img.height);
    c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
    URL.revokeObjectURL(url);
    cb(c.toDataURL('image/jpeg', 0.82));
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Bild konnte nicht gelesen werden'); };
  img.src = url;
}
function boardSVG(size = 150) {
  const cx = 50, cy = 50; let out = '';
  const ring = (r1, r2, i, col) => {
    const a1 = (i * 18 - 99) * Math.PI / 180, a2 = ((i + 1) * 18 - 99) * Math.PI / 180;
    const p = (r, a) => `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
    return `<path d="M${p(r1, a1)} L${p(r2, a1)} A${r2},${r2} 0 0 1 ${p(r2, a2)} L${p(r1, a2)} A${r1},${r1} 0 0 0 ${p(r1, a1)}Z" fill="${col}"/>`;
  };
  for (let i = 0; i < 20; i++) {
    const dark = i % 2 === 0;
    out += ring(4.5, 25, i, dark ? '#16171a' : '#e9e2cf');
    out += ring(25, 29, i, dark ? '#c8322b' : '#2f8a5b');
    out += ring(29, 42, i, dark ? '#16171a' : '#e9e2cf');
    out += ring(42, 46, i, dark ? '#c8322b' : '#2f8a5b');
  }
  return `<svg class="board" width="${size}" height="${size}" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#0c0d0f"/>${out}<circle cx="50" cy="50" r="4.5" fill="#2f8a5b"/><circle cx="50" cy="50" r="2" fill="#c8322b"/></svg>`;
}

/* ================= Embleme (eigene, neutrale Turnier-Logos) ================= */
const EMB_LABEL = { pub: 'KL', am: 'AO', dt: 'DT', ws: 'GS', wsf: 'GSF', wcup: 'NC', qs: 'QS', ct: 'CT', pc: 'PS', et: 'ET', open: 'OC', masters: 'M', pl: 'EL', plo: 'EL', matchplay: 'MP', gp: 'GP', ec: 'EC', gs: 'GS', finals: 'SF', wc: 'WM' };
const EMB_COLOR = { am: '#9a7b56', dt: '#e07b39', ws: '#33b5c9', wcup: '#8cbf3f', qs: '#4b8fd6', ct: '#8a74d8', tour: '#2f9e63', et: '#2aa59b', pl: '#c4508a', major: '#d6a634', wm: '#e3342b' };
function embLabel(type) {
  if (type === 'wc') return 'WM';
  const n = S && S.eventNames && S.eventNames[type === 'plo' ? 'pl' : type];
  if (n) { const w = n.replace(/[^A-Za-zÄÖÜäöü ]/g, '').split(/\s+/).filter(x => x && x[0] === x[0].toUpperCase()); if (w.length) return w.map(x => x[0]).join('').slice(0, 3); }
  return EMB_LABEL[type] || '';
}
function emblem(type, size = 48, ev) {
  // Turnier-Logo: importiertes Bild (nur auf diesem Gerät) hat Vorrang,
  // sonst das gezeichnete Logo des Turniers (js/logos.js)
  const lg = ev ? ((typeof eventLogo === 'function' && eventLogo(ev)) || (typeof genLogo === 'function' && genLogo(ev)) || null) : null;
  if (lg) return `<img class="emb evlogo" src="${lg}" width="${size}" height="${size}" alt="" loading="lazy">`;
  const t = tierCls(type), col = EMB_COLOR[t] || '#8b8d93', lab = embLabel(type);
  const shapes = {
    wm: `<path d="M50 4 L90 18 V50 C90 74 72 90 50 97 C28 90 10 74 10 50 V18 Z" fill="${col}"/><path d="M30 22 L38 12 L50 20 L62 12 L70 22 Z" fill="#fff" opacity=".85"/>`,
    major: `<path d="M50 4 L90 18 V50 C90 74 72 90 50 97 C28 90 10 74 10 50 V18 Z" fill="${col}"/>`,
    pl: `<path d="M50 3 L91 26 V74 L50 97 L9 74 V26 Z" fill="${col}"/>`,
    et: `<path d="M50 3 L97 50 L50 97 L3 50 Z" fill="${col}"/>`,
    ct: `<rect x="8" y="8" width="84" height="84" rx="18" fill="${col}"/>`,
    qs: `<circle cx="50" cy="50" r="44" fill="none" stroke="${col}" stroke-width="8"/>`,
    tour: `<circle cx="50" cy="50" r="46" fill="${col}"/>`,
  };
  const fs = lab.length > 2 ? 30 : 38;
  const shape = shapes[{ dt: 'ct', ws: 'pl', wcup: 'major' }[t] || t] || shapes.tour;
  return `<svg class="emb" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${shape}
    <text x="50" y="${t === 'wm' ? 66 : 62}" text-anchor="middle" font-family="DIN Condensed, Bahnschrift, Arial Narrow, sans-serif" font-weight="700" font-size="${fs}" fill="${t === 'qs' ? col : '#fff'}" letter-spacing="1">${esc(lab)}</text></svg>`;
}

/* ================= Wohnort ================= */
function homeOpts(sel) {
  const by = {};
  Object.entries(CITY).forEach(([c, v]) => (by[v[2]] = by[v[2]] || []).push(c));
  return Object.keys(COUNTRIES).filter(k => by[k]).map(k => `<optgroup label="${COUNTRIES[k].flag} ${COUNTRIES[k].name}">${by[k].sort().map(c => `<option value="${c}" ${c === sel ? 'selected' : ''}>${c}</option>`).join('')}</optgroup>`).join('');
}

/* ================= Postfach ================= */
function inboxBtn() {
  const n = unreadMails();
  return `<button class="iconbtn mailbtn" onclick="TAB='mail';renderHub()" title="Postfach">${ic('mail')}${n ? `<i class="badge-n">${n}</i>` : ''}</button>`;
}
function mailStatus(m) {
  if (!m.offer) return '';
  return { open: '<span class="tag t-next">Angebot offen</span>', accepted: '<span class="tag t-tour">Angenommen</span>', declined: '<span class="tag">Abgelehnt</span>', expired: '<span class="tag">Abgelaufen</span>' }[m.status] || '';
}
function hubInbox() {
  expireOffers();
  const L = S.inbox || [];
  if (!L.length) return `<div class="empty-state">${ic('mail', 34)}<b>Keine Nachrichten</b><span>Sponsoren und Veranstalter melden sich hier.</span></div>`;
  return `<div class="sec nomt">Postfach<span>${unreadMails()} ungelesen</span></div><div class="list mails">${L.map(m => `
    <div class="mail ${m.read ? '' : 'unread'}" onclick="openMail(${m.id})">
      <div class="mail-av" style="background:hsl(${hueOf(m.from)},26%,28%)">${esc(initials(m.from))}</div>
      <div class="nmc"><div class="mail-top"><b>${esc(m.from)}</b><span>KW ${m.kw} · ${m.y}</span></div>
        <div class="mail-sub">${esc(m.subject)}</div>
        <small>${esc(tr(m.body).replace(/\n+/g, ' ').slice(0, 80))}…</small>${mailStatus(m)}</div>
    </div>`).join('')}</div>`;
}
function openMail(id) {
  const m = (S.inbox || []).find(x => x.id === id);
  if (!m) return;
  m.read = true; save();
  const o = m.offer;
  const terms = o ? `<div class="offer">
      <div class="offer-head"><span class="kicker">${SPONSOR_CATS[o.cat]}</span><b>${esc(o.name)}</b></div>
      <div class="offer-grid">
        <div><b>${money(o.base)}</b><span>Gage pro Saison</span></div>
        <div><b>${money(o.winBonus)}</b><span>pro Matchsieg</span></div>
        <div><b>${money(o.titleBonus)}</b><span>pro Titel</span></div>
        <div><b>${o.seasons}</b><span>Saison${o.seasons > 1 ? 's' : ''}</span></div>
      </div>
      ${activeSponsor(o.cat) && activeSponsor(o.cat).name !== o.name ? `<p class="hint">Achtung: Dein aktueller ${SPONSOR_CATS[o.cat]} ${esc(activeSponsor(o.cat).name)} wird ersetzt.</p>` : ''}
    </div>` : '';
  const actions = o && m.status === 'open'
    ? `<div class="row"><button class="btn" onclick="answerOffer(${m.id},false);closeModal();renderHub()">Ablehnen</button><button class="btn primary" onclick="answerOffer(${m.id},true);closeModal();toast('Vertrag unterschrieben');renderHub()">Unterschreiben</button></div>`
    : `<button class="btn block" onclick="closeModal();renderHub()">Schließen</button>`;
  modal(`<div class="mail-open"><div class="mail-from"><div class="mail-av" style="background:hsl(${hueOf(m.from)},26%,28%)">${esc(initials(m.from))}</div>
      <div><b>${esc(m.from)}</b><span>KW ${m.kw} · ${m.y}</span></div>${mailStatus(m)}</div>
    <h2>${esc(m.subject)}</h2>
    <div class="mail-body">${esc(tr(m.body)).replace(/\n/g, '<br>')}</div>${terms}${actions}</div>`);
}
function sponsorsHTML() {
  const L = S.sponsors || [];
  return `<div class="sec">Deine Sponsoren</div>${L.length ? `<div class="list">${L.map(c => `<div class="li">
      <div class="mail-av" style="background:hsl(${hueOf(c.name)},26%,28%)">${esc(initials(c.name))}</div>
      <div class="nmc"><b>${esc(c.name)}</b><small>${SPONSOR_CATS[c.cat]} · ${money(c.winBonus)} pro Sieg · ${money(c.titleBonus)} pro Titel</small></div>
      <div class="val">${shortMoney(c.base)}<small>noch ${c.seasonsLeft} Saison${c.seasonsLeft > 1 ? 's' : ''}</small></div></div>`).join('')}</div>`
    : '<p class="hint">Noch keine Verträge. Angebote kommen im Laufe der Saison per Mail – vor allem nach guten Ergebnissen.</p>'}`;
}

/* ================= Auslosung ================= */
function renderDraw(T) {
  const ev = S.calendar[T.evIdx];
  let body = '';
  if (T.stage === 'wcup') body = renderWcupDraw(T);
  else if (T.stage === 'groups') {
    const mine = T.groups.findIndex(g => g.includes(0));
    body = `<p class="hint center">Gelost aus vier Töpfen – aus jedem Topf landet ein Spieler in jeder Gruppe.</p>
      <div class="draw-groups">${T.groups.map((g, gi) => `<div class="dg ${gi === mine ? 'me' : ''}"><b>Gruppe ${'ABCD'[gi]}</b>${g.map((id, k) => `<div class="dg-p" style="animation-delay:${(k * 4 + gi) * 0.12}s"><i>${k + 1}</i>${pname(id)}</div>`).join('')}</div>`).join('')}</div>`;
  } else {
    const opp = userOpponent(T);
    const pairs = (T.res[0] || []).filter(x => x.a != null && x.b != null);
    const byeR1 = T.round > 1 || (T.res[0] || []).some(x => x.bye && (x.a === 0 || x.b === 0));
    body = `<div class="reel-wrap"><span class="kicker">${T.type === 'pl' ? 'Viertelfinale' : byeR1 ? 'Freilos in Runde 1 · dein Gegner in ' + roundName(T.rounds, T.round) : 'Dein Gegner in ' + roundName(T.rounds, T.round)}</span>
        <div class="reel" id="reel"><div class="reel-name">…</div></div></div>`;
    body += `<div class="draw-rest" id="drawrest">`;
    if (T.nseeds) {
      const seeds = Object.entries(T.seeds).filter(([, s]) => s <= Math.min(8, T.nseeds)).sort((a, b) => a[1] - b[1]);
      body += `<div class="sec">Gesetzt</div><div class="seedlist">${seeds.map(([id, s]) => `<span class="${+id === 0 ? 'me' : ''}"><i>${s}</i>${esc(P(+id).name)}</span>`).join('')}</div>`;
    }
    const featured = T.type === 'pl' ? pairs : pairs.filter(x => (T.seeds[x.a] || 99) <= 4 || (T.seeds[x.b] || 99) <= 4 || x.a === 0 || x.b === 0).slice(0, 5);
    if (featured.length) body += `<div class="sec">${T.type === 'pl' ? 'Die Paarungen des Abends' : 'Ausgewählte Erstrundenspiele'}</div><div class="list">${featured.map(x => `<div class="match-row ${x.a === 0 || x.b === 0 ? 'me' : ''}"><div class="a">${pname(x.a)}</div><div class="sc bye">vs</div><div>${pname(x.b)}</div></div>`).join('')}</div>`;
    body += `</div>`;
    setTimeout(() => spinReel(opp), 60);
  }
  show(tourHead(T) + `<main class="content draw">
    <div class="draw-hero">${emblem(T.type, 64, ev)}<div><span class="kicker">${esc(ev.city || '')} · ${fmtRange(ev)}</span><h1>Auslosung</h1></div></div>
    ${body}
    <button class="btn primary block lg" style="margin-top:16px" onclick="S.activeTour.drawn=true;save();renderTour();tourSetup(true)">Weiter</button></main>`);
}
function spinReel(opp) {
  const el = $('#reel'); if (!el) return;
  const names = activePlayers().filter(p => !p.user).map(p => p.name);
  let i = 0, delay = 40;
  const tick = () => {
    if (!$('#reel')) return;
    if (i++ < 18) {
      el.innerHTML = `<div class="reel-name spin">${esc(R.pick(names))}</div>`;
      delay *= 1.1; sfx('tick');
      setTimeout(tick, delay);
    } else {
      el.innerHTML = opp != null
        ? `<div class="reel-final">${avatar(P(opp), 64)}<div><b>${esc(P(opp).name)}</b><span><span class="fl">${flagOf(P(opp).country)}</span> ${P(opp).am ? 'Amateur' : 'Weltrangliste #' + rankOf(opp)}${P(opp).nick ? ' · „' + esc(P(opp).nick) + '“' : ''}</span></div></div>`
        : `<div class="reel-final"><div><b>Wird noch ermittelt</b><span>Dein Gegner steht nach der ersten Runde fest.</span></div></div>`;
      sfx('win');
      const rest = $('#drawrest'); if (rest) setTimeout(() => rest.classList.add('show'), 350);
    }
  };
  tick();
}

/* ================= Start ================= */
function boot() {
  loadPhotos();
  loadApp();
  if (typeof applyLook === 'function') applyLook();
  migrateOldSave();
  preloadWalkons();
  if (typeof loadFaces === 'function') loadFaces().then(n => { if (n && typeof S !== 'undefined' && S && !AM && NAV === 'career' && $('#modal').classList.contains('hidden')) renderHub(); });
  if (typeof modBoot === 'function') modBoot().catch(() => { });
  if (typeof preloadCalls === 'function') preloadCalls();
  if (/[?&]showreel\b/.test(location.search) && typeof showreelStart === 'function') return showreelStart();   // Werbefilm (moments.js)
  if (typeof acctGate === 'function' && acctGate()) return;   // Anmeldebildschirm (account.js)
  bootGo();
}
function bootGo() {
  if (!APP.profiles.length) return renderOnboarding();
  if (APP.activeMatch) return resumeMatch('app');
  if (APP.activeCricket) return resumeCricket();
  if (APP.activeParty) return resumeParty();
  const m = readMeta();
  if (m.last && m[m.last] && m[m.last].inMatch && loadSlot(m.last) && S.activeMatch) return resumeMatch('career');
  go('play');
}
function renderTitle() { go('play'); }
function renderPractice() { openSetup(true); }

/* ================= Karriere: Speicherplätze ================= */
function renderCareerMenu() {
  NAV = 'career';
  const m = readMeta();
  const slot = n => {
    const i = m[n];
    if (!i || !hasSlot(n)) return `<div class="slot-card empty" onclick="renderCreate(${n})">
      <div class="slot-no">${n}</div><div class="slot-body"><b>Freier Speicherplatz</b><span>Neue Karriere starten</span></div>${ic('plus', 22)}</div>`;
    const when = new Date(i.updated);
    return `<div class="slot-card ${SLOT === n ? 'loaded' : ''}">
      <div class="slot-no">${n}</div>
      <div class="slot-body" onclick="openSlot(${n})">
        <b>${esc(i.name)}</b>${typeof pathTags === 'function' && (i.hc || i.mode) ? `<span class="slot-tags">${pathTags(i)}</span>` : ''}
        <span>Saison ${i.year} · ${i.rank ? 'Weltrangliste #' + i.rank : 'ohne Ranking'} · ${i.titles} Titel</span>
        <span class="mut">${i.inMatch ? 'Match pausiert · ' : ''}Nächstes: ${esc(i.next || '')}</span>
        <span class="mut tiny">Zuletzt gespielt ${when.toLocaleDateString('de-DE')} ${when.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      <button class="iconbtn ghost" onclick="askDeleteSlot(${n})" title="Löschen">${ic('trash', 18)}</button></div>`;
  };
  show(`<div class="page career-menu">
    <div class="pagehead"><button class="iconbtn" onclick="go('play')">${ic('back')}</button><div class="t"><span class="kicker">Hauptmenü</span><h1>Karriere</h1></div></div>
    <div class="cm-hero"><div class="cm-board">${boardSVG(260)}</div>
      <span class="kicker">Karriere-Modus</span><h2>Vom Kneipenboard<br>zum <em>Weltmeister</em></h2>
      <p>Du spielst jedes Match am echten Board. Um dich herum lebt eine ganze Tour: Rangliste, Sponsoren, Rivalen, Presse und Fans.</p>
      <div class="cm-road">${['Q-School', 'Tour Card', 'Euro Tour', 'Majors', 'WM-Titel'].map((t, i) => `<span${i === 4 ? ' class="gold"' : ''}>${t}</span>`).join('<i></i>')}</div></div>
    <div class="sec">Spielstände</div>
    ${[1, 2, 3].map(slot).join('')}
    <button class="rowbtn" onclick="renderHallOfFame('menu')">${ic('trophy', 20)}<span>Hall of Fame</span><small>${(APP.hof || []).length ? (APP.hof || []).length + ' abgeschlossene Karriere' + ((APP.hof || []).length > 1 ? 'n' : '') : 'noch leer'}</small></button>
    ${typeof renderMods === 'function' ? `<button class="rowbtn" style="margin-top:8px" onclick="renderMods('menu')">${ic('users', 20)}<span>Mods</span><small>${MODS.length ? MODS.length + ' installiert' : 'eigene Spieler, Fotos & Turniere'}</small></button>` : ''}
    <div class="sec">Saisonablauf</div>
    <div class="facts">
      <div><b>90+</b><span>Turniere pro Saison, nach Kalenderwoche</span></div>
      <div><b>215</b><span>Spieler mit Entwicklung und Karriereende</span></div>
      <div><b>16</b><span>Liga-Abende: Top 4 + 4 Nominierte</span></div>
      <div><b>128</b><span>Spieler bei der Weltmeisterschaft</span></div>
    </div>
  </div>`);
}
function openSlot(n) {
  if (SLOT !== n && !loadSlot(n)) return toast('Spielstand konnte nicht geladen werden');
  TAB = 'home';
  renderHub();
}
function askDeleteSlot(n) {
  const i = readMeta()[n];
  modal(`<h2>Spielstand ${n} löschen?</h2><p class="mut">Die Karriere von <b>${esc(i ? i.name : '')}</b> (Saison ${i ? i.year : ''}) wird endgültig gelöscht.</p>
    <div class="row"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn danger" onclick="deleteSlot(${n});saveWalkon('walkon_c${n}',null);closeModal();renderCareerMenu()">Löschen</button></div>`);
}
function exitCareer() { if (S) save(); unloadCareer(); renderCareerMenu(); }

/* ================= Karriere erstellen ================= */
let createPhoto = null, createSlot = 1, createSong = null;
function countryOpts(sel) { return Object.entries(COUNTRIES).map(([k, c]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${c.flag}  ${c.name}</option>`).join(''); }
function songPicker(id, hasSong, startVal) {
  return `<label>Walk-on-Song (MP3)</label>
    <div class="song-pick"><button class="btn sm" onclick="$('#${id}_file').click()">${ic('mic', 16)} Datei wählen</button>
      <span id="${id}_name" class="mut small">${hasSong ? 'Song gespeichert' : 'kein Song'}</span></div>
    <input id="${id}_file" type="file" accept="audio/*,.mp3,.m4a,.aac,.wav" class="hidden" onchange="pickSong('${id}', this.files[0])">
    <div class="row2" style="margin-top:8px"><div><label class="nomt">Start bei Sekunde</label><input id="${id}_start" type="number" min="0" max="600" value="${startVal || 0}"></div>
      <div style="display:flex;align-items:flex-end"><button class="btn sm block" onclick="previewSong('${id}')">Probehören</button></div></div>`;
}
let songPick = {};
function pickSong(id, f) {
  if (!f) return;
  if (f.size > 25 * 1024 * 1024) return toast('Die Datei ist zu groß (max. 25 MB)');
  songPick[id] = f;
  $('#' + id + '_name').textContent = f.name;
}
let previewAudio = null;
function previewSong(id) {
  if (previewAudio) { previewAudio.pause(); previewAudio = null; return; }
  const f = songPick[id];
  const url = f ? URL.createObjectURL(f) : AUDIO_URLS[id === 'c_song' ? null : id === 'e_song' ? 'walkon_c' + SLOT : 'walkon_p' + editProfilePid];
  if (!url) return toast('Noch kein Song gewählt');
  previewAudio = new Audio(url);
  previewAudio.currentTime = +($('#' + id + '_start').value || 0);
  previewAudio.play().catch(() => toast('Wiedergabe nicht möglich'));
  setTimeout(() => { if (previewAudio) { previewAudio.pause(); previewAudio = null; } }, 15000);
}
function renderCreate(slot) {
  createSlot = slot || createSlot;
  createPhoto = null; songPick = {};
  show(`<div class="page">
    <div class="pagehead"><button class="iconbtn" onclick="renderCareerMenu()">${ic('back')}</button><div class="t"><span class="kicker">Speicherplatz ${createSlot}</span><h1>Neue Karriere</h1></div></div>
    <div class="sec">Spieler</div>
    <div class="card">
      <div class="photo-pick" onclick="$('#c_photo').click()"><div id="c_av">${avatar({ name: '?' }, 84)}</div><span>Foto wählen</span></div>
      <input id="c_photo" type="file" accept="image/*" class="hidden" onchange="pickCreatePhoto(this.files[0])">
      <label>Name</label><input id="c_name" maxlength="24" placeholder="Vor- und Nachname" oninput="updCreateAv()">
      <label>Spitzname</label><input id="c_nick" maxlength="24" placeholder="optional">
      <div class="row2"><div><label>Nation</label><select id="c_country" onchange="$('#c_home').value=CAPITAL[this.value]||$('#c_home').value">${countryOpts('GER')}</select></div>
      <div><label>Wohnort</label><select id="c_home">${homeOpts('Berlin')}</select></div></div>
      <p class="hint">Vom Wohnort aus zahlst du Flüge, Fahrten und Hotels zu den Turnieren.</p>
      <div class="row2"><div><label>Geburtsdatum</label><input id="c_birth" type="date" value="2000-01-01" min="1940-01-01" max="2014-12-31"></div>
      <div><label>Wurfarm</label><select id="c_arm"><option value="R">Rechts</option><option value="L">Links</option></select></div></div>
    </div>
    <div class="sec">Walk-on</div>
    <div class="card">
      <label class="nomt">Song-Titel</label><input id="c_songname" maxlength="40" placeholder="z. B. Interpret – Titel">
      ${songPicker('c_song', false, 0)}
      <p class="hint">Der Song läuft beim Einlauf vor jedem Karriere-Match. Er wird nur auf diesem Gerät gespeichert.</p>
    </div>
    <div class="sec">Karriere</div>
    <div class="card">
      <label class="nomt">CPU-Schwierigkeit</label>
      <input type="hidden" id="c_diff" value="standard"><div class="diff-grid in-card">${DIFFS.map(d => `<button type="button" class="${d[0] === 'standard' ? 'on' : ''}" onclick="$('#c_diff').value='${d[0]}';this.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===this))">${diffTileText(d)}</button>`).join('')}</div>
      <p class="hint">Bestimmt, wie stark die Gegner auf der Tour spielen. Die Spitzenspieler liegen am oberen Ende des Bereichs, schwächere Tour-Spieler am unteren. Formate (301/501, Legs, Sets) legst du vor jedem Turnier fest.</p>
      <label>Start</label>
      ${typeof startOptsHTML === 'function' ? startOptsHTML() : '<select id="c_start"><option value="qs" selected>Ohne Tour Card – Q-School & Challenge Tour</option><option value="card">Mit Tour Card</option></select>'}
      <label>Spieler</label>
      <select id="c_roster" onchange="$('#c_rfile_wrap').classList.toggle('hidden',this.value!=='file')">
        <option value="fict" selected>Erfundene Spieler (Standard)</option>
        ${typeof MODS !== 'undefined' ? MODS.filter(m => m.n).map(m => `<option value="mod:${esc(m.id)}">Mod: ${esc(m.name)} · ${m.n} Spieler</option>`).join('') : ''}
        ${window.PRIVATE_ROSTER ? '<option value="private">Echte Spieler (private Kaderdatei)</option>' : ''}<option value="file">Kaderdatei vom Gerät …</option></select>
      <div id="c_rfile_wrap" class="hidden"><input id="c_rfile" type="file" accept=".json,.csv,application/json,text/csv" style="margin-top:8px"></div>
      <p class="hint">${typeof MODS !== 'undefined' && MODS.some(m => m.n) ? 'Mods installierst und verwaltest du unter Karriere → Mods.' : 'Eigene Spieler mit Fotos bringst du mit Mods ins Spiel (Karriere → Mods). Die Spieler kannst du auch später noch ändern.'}</p>
    </div>
    <button class="btn primary block lg" onclick="doCreate()">Karriere starten</button>
  </div>`);
  setTimeout(prefillCreate);
}
function prefillCreate() {
  const m = mainProfile(); if (!m || !$('#c_name')) return;
  $('#c_name').value = m.name; $('#c_nick').value = m.nick || ''; $('#c_country').value = m.country || 'GER';
  if (CAPITAL[m.country]) $('#c_home').value = CAPITAL[m.country];
  if (PHOTOS[m.photoKey]) { createPhoto = PHOTOS[m.photoKey]; $('#c_av').innerHTML = `<img class="av" src="${createPhoto}" style="width:84px;height:84px">`; }
  else updCreateAv();
}
function updCreateAv() { if (!createPhoto) $('#c_av').innerHTML = avatar({ name: $('#c_name').value || '?' }, 84); }
function pickCreatePhoto(f) { readPhoto(f, d => { createPhoto = d; $('#c_av').innerHTML = `<img class="av" src="${d}" style="width:84px;height:84px">`; }); }
async function loadRosterChoice(v) {
  if (v && v.startsWith('mod:')) {
    const rec = await modRecord(v.slice(4));
    if (!rec || !rec.players.length) throw new Error('Mod nicht gefunden');
    return { list: rec.players, history: rec.history, events: rec.events, sponsors: rec.sponsors, reserve: rec.reserve, mod: modRef(rec.meta) };
  }
  if (v === 'private') {
    if (!window.PRIVATE_ROSTER) throw new Error('Private Kaderdatei nicht gefunden (rosters/private-echte-spieler.js)');
    return parseRosterFull(window.PRIVATE_ROSTER);
  }
  if (v === 'file') {
    const f = $('#c_rfile').files[0];
    if (!f) throw new Error('Bitte eine Kaderdatei auswählen');
    if (/\.(csv|txt)$/i.test(f.name) && typeof modParseCSV === 'function') {
      const c = modParseCSV(await modText(f));
      if (!c.players.length) throw new Error('In der Tabelle wurden keine Spieler gefunden');
      return { list: c.players, history: null, events: null, sponsors: null, reserve: c.reserve };
    }
    return parseRosterFull(JSON.parse(await f.text()));
  }
  return null;
}
async function doCreate() {
  const name = $('#c_name').value.trim();
  if (!name) return toast('Bitte gib einen Namen ein');
  const birth = $('#c_birth').value;
  if (!birth) return toast('Bitte gib dein Geburtsdatum ein');
  if (hasSlot(createSlot) && !confirm(`Speicherplatz ${createSlot} ist belegt und wird überschrieben. Fortfahren?`)) return;
  let roster = null;
  try { roster = await loadRosterChoice($('#c_roster').value); } catch (e) { return toast(esc(e.message)); }
  const by = +birth.slice(0, 4), now = new Date().getFullYear();
  const d = diffInfo($('#c_diff').value);
  const o = {
    name, nick: $('#c_nick').value.trim(), country: $('#c_country').value, home: $('#c_home').value, walkon: $('#c_songname').value.trim(),
    walkonStart: +$('#c_song_start').value || 0, birth, arm: $('#c_arm').value,
    age: now - by, estAvg: d && d[2] != null ? (d[2] + d[3]) / 2 : 50, diff: $('#c_diff').value,
    startCard: $('#c_start').value === 'card', roster, mode: $('#c_start').value, hardcore: !!($('#c_hc') && $('#c_hc').checked)
  };
  if (o.mode === 's:comeback') { o.age = 40; o.birth = `${now - 40}${birth.slice(4)}`; }
  if (o.mode === 's:prodigy') { o.age = 17; o.birth = `${now - 17}${birth.slice(4)}`; }
  const photo = createPhoto, slot = createSlot, song = songPick.c_song;
  show(`<div class="loading">${boardSVG(96)}<b>Tour wird erstellt</b><span>Eine komplette Saison wird im Hintergrund simuliert …</span></div>`);
  if (song) await saveWalkon('walkon_c' + slot, song); else await saveWalkon('walkon_c' + slot, null);
  setTimeout(() => {
    newCareer(o, slot);
    if (photo) { PHOTOS[ck(0)] = photo; savePhotos(); }
    TAB = 'home';
    renderHub();
  }, 80);
}

/* ================= Karriere-Hub (eigene Navigation) ================= */
function careerNav() {
  const items = [['home', 'home', 'Übersicht'], ['cal', 'cal', 'Kalender'], ['rank', 'list', 'Tabellen'], ['pro', 'target', 'Profi'], ['stats', 'chart', 'Statistik'], ['more', 'more', 'Mehr']];
  return `<nav class="nav"><div class="in">${items.map(([k, i, t]) => `<button class="${TAB === k || (k === 'pro' && PRO_SUBS.includes(TAB)) ? 'on' : ''}" onclick="TAB='${k}';renderHub()">${ic(i, 22)}<span>${t}</span></button>`).join('')}</div></nav>`;
}
function renderHub() {
  if (!S) return renderCareerMenu();
  NAV = 'career';
  if (typeof modSync === 'function') modSync();
  if (typeof proOnHub === 'function') proOnHub();
  if (typeof paperOnHub === 'function') paperOnHub();
  if (typeof storageCheckHint === 'function') storageCheckHint();
  const u = U();
  const rk = rankOf(0), mv = rankMove(0);
  const ev = currentEvent();
  const top = `<header class="chead">
    <div class="chead-row">
      <button class="iconbtn" onclick="careerMenu()" title="Menü">${ic('menu')}</button>
      <div class="chead-who" onclick="editPlayer(0)">${avatar(u, 36)}
        <div><b>${esc(u.name)}</b><span>${oom(u) > 0 ? '#' + rk + ' der Welt' : 'Ohne Weltrang'}${mv ? ` <i class="${mv > 0 ? 'upc' : 'dnc'}">${mv > 0 ? '▲' : '▼'}${Math.abs(mv)}</i>` : ''} · ${ev ? 'KW ' + ev.kw : 'Saisonende ' + seasonYear()}</span></div></div>
      <div class="chead-btns">${typeof feedBtn === 'function' ? feedBtn() : ''}${inboxBtn()}</div>
    </div></header>`;
  let body = '';
  if (TAB === 'home') body = hubHome();
  else if (TAB === 'cal') body = hubCalendar();
  else if (TAB === 'rank') body = hubRankings();
  else if (TAB === 'stats') body = hubStats();
  else if (TAB === 'more') body = hubMore();
  else if (TAB === 'pro') body = typeof hubPro === 'function' ? hubPro() : '';
  else if (TAB === 'brand') body = typeof hubBrand === 'function' ? hubBrand() : '';
  else if (TAB === 'gear') body = typeof hubGear === 'function' ? hubGear() : '';
  else if (TAB === 'life') body = typeof hubLife === 'function' ? hubLife() : '';
  else if (TAB === 'tl') body = typeof hubTimeline === 'function' ? hubTimeline() : '';
  else if (PRO_SUBS.includes(TAB) && typeof PRO_PAGES !== 'undefined' && PRO_PAGES[TAB]) body = PRO_PAGES[TAB]();
  else if (TAB === 'mail') body = hubInbox();
  show(top + `<main class="content">${body}</main>` + careerNav());
  const now = document.querySelector('.ss-row .now'); if (now) now.parentNode.scrollLeft = Math.max(0, now.offsetLeft - 70);
  // lange Reiter: Sprungleiste zu den Abschnitten
  if (['stats', 'more', 'brand'].includes(TAB)) jumpBar();
  // Kalender: beim Öffnen direkt zur aktuellen Woche
  if (TAB === 'cal' && window.scrollY === 0) { const k = document.querySelector('.kwhead.now'); if (k) window.scrollTo(0, Math.max(0, k.getBoundingClientRect().top + window.scrollY - 76)); }
  flushAchievements();
  if (typeof onbCareerSeen === 'function') onbCareerSeen(TAB);
  if (typeof tourMaybe === 'function') tourMaybe();
  if (S.farewell && S.farewell.due && !S.ended && !S.activeTour && TAB === 'home' && !renderHub._fw && typeof farewellEnd === 'function') { renderHub._fw = 1; setTimeout(farewellEnd, 400); }
  if (S.ivPending && $('#modal').classList.contains('hidden')) setTimeout(showInterview, 300);
  else if (S.pressPending && $('#modal').classList.contains('hidden')) setTimeout(showPress, 300);
}
const PRO_SUBS = ['brand', 'gear', 'life', 'tl', 'p_coach', 'p_camp', 'p_equip', 'p_spons', 'p_vision', 'rival', 'rec'];
function jumpBar() {
  const main = document.querySelector('main.content'); if (!main) return;
  const secs = [...main.querySelectorAll(':scope > .sec')];
  if (secs.length < 4) return;
  const bar = document.createElement('div'); bar.className = 'jumpbar';
  secs.forEach((el, i) => {
    const t = (el.childNodes[0] && el.childNodes[0].textContent || el.textContent).trim(); if (!t) return;
    el.id = 'sec' + i;
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = t;
    b.onclick = () => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 120, behavior: 'smooth' });
    bar.appendChild(b);
  });
  main.insertBefore(bar, main.firstChild);
}
function careerMenu() {
  const u = U(), ev = currentEvent(), nU = unreadMails(), iss = (S.paper && S.paper.issues) || [];
  const got = ACHIEVEMENTS.filter(a => S.achievements[a.id]).length;
  const to = (tab, more) => `closeModal();TAB='${tab}';${more ? `MORE_TAB='${more}';` : ''}renderHub();window.scrollTo(0,0)`;
  const tiles = [['mail', 'Postfach', nU ? `${nU} ungelesen` : 'alles gelesen', to('mail'), nU > 0],
    ...(iss.length && typeof showPaper === 'function' ? [['feed', 'Kurier', iss[0].read ? 'zum Nachlesen' : 'neue Ausgabe', 'closeModal();showPaper(0)', !iss[0].read]] : [['feed', 'Nachrichten', 'alle Meldungen', to('more', 'news')]]),
    ['trophy', 'Erfolge', `${got} / ${ACHIEVEMENTS.length}`, to('more', 'ach')], ['card', 'Finanzen', shortMoney(S.money), to('more', 'money')],
    ['star', 'Darts-Welt', 'Rekorde & mehr', to('more', 'world')], ['sliders', 'Einstellungen', diffInfo(S.settings.diff) ? diffInfo(S.settings.diff)[1] : 'Schwierigkeit', to('more', 'save')]];
  modal(`<div class="km-head">${avatar(u, 52)}<div class="km-who"><span class="kicker">Karriere · Spielstand ${SLOT}</span><b>${esc(u.name)}</b>
      <small>${oom(u) > 0 ? '#' + rankOf(0) + ' der Welt' : 'Noch ohne Weltrang'}${ev ? ' · KW ' + ev.kw : ''} · ${seasonYear()}</small></div>
      <button class="km-x" onclick="closeModal()" aria-label="Schließen">${ic('close', 18)}</button></div>
    <div class="km-grid">${tiles.map(([i, t, s, a, dot]) => `<button onclick="${a}"><span class="km-ic">${ic(i, 20)}${dot ? '<i class="km-dot"></i>' : ''}</span><b>${t}</b><small>${esc(String(s))}</small></button>`).join('')}</div>
    <div class="km-acts">
      <button class="km-act" onclick="closeModal();startTour()"><span class="km-ic">${ic('info', 20)}</span><span><b>Kurze Tour</b><small>Zeigt dir, wo du was findest</small></span></button>
      <button class="km-act" onclick="closeModal();exitCareer()"><span class="km-ic">${ic('save', 20)}</span><span><b>Spielstände</b><small>Speichern und Spielstand wechseln</small></span></button>
      <button class="km-act" onclick="closeModal();if(S)save();unloadCareer();go('play')"><span class="km-ic">${ic('exit', 20)}</span><span><b>Zum Hauptmenü</b><small>Speichern und zurück zur App</small></span></button>
    </div>`);
}

// Schwierigkeits-Kachel: Name (mit Trennstelle fürs Handy) und CPU-Bereich
function diffTileText(d) { return `<b>${d[1].replace('geschritten', 'ge&shy;schritten')}</b><small>${d[0] === 'real' ? 'echte Profis' : d[2] ? `Ø ${d[2]}–${d[3]}` : 'passt sich an'}</small>`; }
// Menü-Blatt für laufende Spiele (Match, Cricket, Partyspiele)
function gameMenu(kicker, title, sub, acts, tip = '') {
  modal(`<div class="pm-head"><span class="kicker">${kicker}</span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>
    <div class="km-acts">${acts.map(a => `<button class="km-act ${a.cls || ''}" onclick="closeModal();${a.act || ''}"><span class="km-ic">${ic(a.ic, 20)}</span><span><b>${a.t}</b>${a.s ? `<small>${a.s}</small>` : ''}</span></button>`).join('')}</div>
    ${tip ? `<p class="pm-tip">${tip}</p>` : ''}`);
}
function goalsHTML() {
  if (!S.goals || S.goals.season !== S.season) return '';
  return `<div class="sec">Saisonziele ${seasonYear()}<span>Prämie zum Saisonende</span></div><div class="list">${S.goals.list.map(g => {
    const st = goalStatus(g);
    return `<div class="li goal"><i class="ach-mark ${st.done ? 'ok' : ''}">${st.done ? ic('check', 16) : ''}</i><div class="nmc"><b>${esc(g.t)}</b><small>${goalBy(g) ? `<em class="g-by">${esc(goalBy(g))}</em> · ` : ''}${esc(st.prog)}</small>${st.bar != null && !st.done ? `<i class="fbar sm"><em style="width:${Math.round(clamp(st.bar, 0, 1) * 100)}%"></em></i>` : ''}</div><div class="val">${shortMoney(g.reward)}</div></div>`;
  }).join('')}</div>${S.goals.list.some(g => g.by === 'sp' && activeSponsor('main')) ? '<p class="hint">Verfehlte Ziele deines Hauptsponsors drücken seine Laune – zu oft, und er steigt aus.</p>' : ''}`;
}
function hubHome() {
  const nUnread = unreadMails();
  const offers = (S.inbox || []).filter(m => m.status === 'open').length;
  const mail = nUnread ? `<button class="mailbanner" onclick="TAB='mail';renderHub()">${ic('mail', 20)}<span><b>${nUnread} neue Nachricht${nUnread > 1 ? 'en' : ''}</b>${offers ? `<small>${offers} Sponsoring-Angebot${offers > 1 ? 'e' : ''} wartet auf deine Antwort</small>` : ''}</span>${ic('back', 18).replace('M15 5l-7 7 7 7', 'M9 5l7 7-7 7')}</button>` : '';
  const iss = (S.paper && S.paper.issues) || [], paperNew = iss[0] && !iss[0].read;
  const paperCard = typeof paperCardHTML === 'function' ? paperCardHTML() : '';
  // nur Warnungen (Formkrise, Trainingslager) – die Form selbst steht unter Profi
  const proWarn = typeof proStripHTML === 'function' && !S.ended ? proStripHTML().replace(/<button class="prostrip"[\s\S]*?<\/button>/, '') : '';
  let h = playerBannerHTML() + mail + (typeof onbCareerHTML === 'function' ? onbCareerHTML() : '') + nextEventCard()
    + (typeof pathHomeHTML === 'function' ? pathHomeHTML() : '')
    + (typeof brandHomeHTML === 'function' ? brandHomeHTML() : '') + proWarn
    + seasonStripHTML()
    + (paperNew ? paperCard : '')
    + (typeof mygCardHTML === 'function' ? mygCardHTML() : '')
    + homeGoalsHTML()
    + (typeof feedHomeHTML === 'function' ? feedHomeHTML() : '')
    + (paperNew ? '' : paperCard);
  if (S.pl && S.pl.season === S.season && (S.pl.players.includes(0) || (currentEvent() && ['pl', 'plo'].includes(currentEvent().type)))) h += `<div class="sec">${esc(evName('pl', 'Elite League'))}</div>${plTableHTML(true)}`;
  h += tickerHTML();
  return h;
}
// Ziele kompakt: Herausforderungen der Woche und Saisonziele in einer Karte
let HOME_GOALS = null;
function homeGoalsHTML() {
  if (S.post || S.ended) return '';
  const C = typeof chalWeek === 'function' ? chalWeek() : null;
  const G = S.goals && S.goals.season === S.season ? S.goals.list : [];
  if (!C && !G.length) return '';
  const openC = C ? C.list.filter(c => !c.done).length : 0;
  let tab = HOME_GOALS || (C && openC ? 'week' : G.length ? 'season' : 'week');
  if (tab === 'week' && !C) tab = 'season';
  if (tab === 'season' && !G.length) tab = 'week';
  const row = (done, t, sub, bar, val) => `<div class="gr ${done ? 'done' : ''}"><i>${done ? ic('check', 13) : ''}</i><div><b>${esc(t)}</b><small>${sub}</small>${!done && bar != null ? `<em><s style="width:${Math.round(clamp(bar, 0, 1) * 100)}%"></s></em>` : ''}</div><span>${val}</span></div>`;
  const rows = tab === 'week'
    ? C.list.map(c => row(c.done, c.t, c.done ? 'geschafft' : ['hico', 'avg', 'co'].includes(c.id) ? (c.prog ? 'bisher ' + c.prog + (c.id === 'co' ? ' %' : '') : 'noch offen') : c.prog + ' / ' + c.n, c.prog / c.n, shortMoney(c.cash)))
    : G.map(g => { const st = goalStatus(g); return row(st.done, g.t, (goalBy(g) ? esc(goalBy(g)) + ' · ' : '') + esc(st.prog), st.bar, shortMoney(g.reward)); });
  const gDone = G.filter(g => goalStatus(g).done).length;
  const spWarn = tab === 'season' && G.some(g => g.by === 'sp' && activeSponsor('main'));
  return `<div class="goalcard"><div class="gc-seg">${C ? `<button class="${tab === 'week' ? 'on' : ''}" onclick="HOME_GOALS='week';renderHub()">Diese Woche <b>${C.list.length - openC}/${C.list.length}</b></button>` : ''}${G.length ? `<button class="${tab === 'season' ? 'on' : ''}" onclick="HOME_GOALS='season';renderHub()">Saisonziele <b>${gDone}/${G.length}</b></button>` : ''}</div>
    ${rows.join('')}<p class="gc-hint">${tab === 'week' ? `Herausforderungen KW ${C.kw} – nur selbst gespielte Matches zählen.` : `Prämie zum Saisonende.${spWarn ? ' Verfehlte Ziele deines Hauptsponsors drücken seine Laune.' : ''}`}</p></div>`;
}
// die letzten Meldungen – alle stehen unter Mehr → Nachrichten
function tickerHTML() {
  if (!S.news || !S.news.length) return '';
  return `<div class="ticker"><div class="tk-h"><span class="kicker">Ticker</span><button onclick="TAB='more';MORE_TAB='news';renderHub()">Alle Meldungen ›</button></div>${S.news.slice(0, 3).map(x => `<div class="tk-it ${x.type || ''}"><span>KW ${x.kw}</span><p>${esc(x.text)}</p></div>`).join('')}</div>`;
}
// Spielerkarte: wer du bist, wo du stehst, wie du drauf bist
function playerBannerHTML() {
  const u = U(), rk = oom(u) > 0 ? rankOf(0) : null, mv = rankMove(0);
  const st = seasonStatsObj(), savg = st.darts ? st.points / st.darts * 3 : 0;
  const lastM = S.avgHistory.slice(-10), tit = S.titles.filter(t => t.season === S.season).length;
  const c = COUNTRIES[u.country] || {};
  return `<div class="pbanner">
    <div class="pb-main" onclick="editPlayer(0)">${avatar(u, 66, 'pb-av')}
      <div class="pb-id"><span class="pb-k"><span class="fl">${flagOf(u.country)}</span> ${esc(c.name || '')}${u.nick ? ' · „' + esc(u.nick) + '“' : ''}</span><b>${esc(u.name)}</b>
        <small>${u.card ? 'Tour Card bis ' + seasonYear(u.cardUntil) : 'Ohne Tour Card'} · ${esc(homeCity())}</small></div></div>
    <button class="pb-rank" onclick="TAB='rank';renderHub()"><span>Weltrang</span><b class="${rk ? '' : 'nr'}">${rk ? rk : 'NR'}</b>${mv ? `<i class="${mv > 0 ? 'upc' : 'dnc'}">${mv > 0 ? '▲' : '▼'} ${Math.abs(mv)}</i>` : `<i class="mut">${rk ? 'unverändert' : 'noch offen'}</i>`}</button>
    <div class="pb-stats">
      <div><b>${shortMoney(oom(u))}</b><span>Ranglisten-€</span></div>
      <div><b>${savg ? f1(savg) : f1(userRating())}</b><span>${savg ? 'Saison-Ø' : 'Form-Ø'}</span></div>
      <div><b>${u.sw}–${u.sl}</b><span>Bilanz</span></div>
      <div><b>${shortMoney(S.money)}</b><span>Konto</span></div></div>
    <div class="pb-form"><span>Form</span><div class="form-dots">${lastM.length ? lastM.map(x => `<i class="${x.w ? 'w' : 'l'}" title="Ø ${x.a}">${x.w ? 'S' : 'N'}</i>`).join('') : '<em>noch keine Matches</em>'}</div>${tit ? `<span class="pb-tit">${ic('trophy', 13)} ${tit} Titel ${seasonYear()}</span>` : ''}</div>
  </div>`;
}
// Saison-Zeitstrahl: zuletzt gespielte und kommende Turniere auf einen Blick
const RES_SHORT = { Sieger: 'Titel', Finalist: 'Finale', Halbfinale: 'Halbfinale', Viertelfinale: 'Viertelf.' };
function seasonStripHTML() {
  const L = S.calendar; if (!L || !L.length || S.ended) return '';
  const cur = Math.min(S.evIdx, L.length), from = Math.max(0, cur - 3), to = Math.min(L.length, cur + 10);
  const curKw = currentEvent() ? currentEvent().kw : 53;
  const items = [];
  for (let i = from; i < to; i++) {
    const ev = L[i], past = i < cur, now = i === cur;
    let badge = '', cls = '';
    if (past) {
      const h = S.history.find(x => x.season === S.season && x.name === ev.name);
      if (h) { badge = RES_SHORT[h.res] || String(h.res).replace('Letzte ', 'L'); cls = h.res === 'Sieger' ? 'win' : h.res === 'Finalist' ? 'fin' : 'played'; }
      else { badge = ev.winner != null && P(ev.winner) ? P(ev.winner).name.split(' ').slice(-1)[0] : '–'; cls = 'skip'; }
    } else if (now) badge = 'Jetzt';
    else { const w = ev.kw - curKw; badge = w <= 0 ? 'diese Woche' : 'in ' + w + ' Wo.'; }
    items.push(`<button class="ss-it t-${tierCls(ev.type)} ${past ? 'past ' + cls : ''} ${now ? 'now' : ''}" onclick="TAB='cal';renderHub()">${emblem(ev.type, 38, ev)}<b>${esc(ev.name)}</b><small>KW ${ev.kw}</small><em>${esc(badge)}</em></button>`);
  }
  const pct = Math.round(cur / L.length * 100);
  return `<div class="sstrip"><div class="ss-h"><span class="kicker">Saison ${seasonYear()}</span><i class="ss-bar"><em style="width:${pct}%"></em></i><span class="ss-p">${cur}/${L.length}</span></div><div class="ss-row">${items.join('')}</div></div>`;
}
function tierDot(type) { return `<i class="dot t-${tierCls(type)}"></i>`; }
function newsList(n) {
  if (!S.news.length) return '<div class="li mut small">Keine Nachrichten.</div>';
  return S.news.slice(0, n).map(x => `<div class="news-item ${x.type}"><span>KW ${x.kw} · ${x.year || ''}</span>${esc(x.text)}</div>`).join('');
}
function nextEventCard() {
  if (S.activeMatch) {
    const A = S.activeMatch;
    return `<div class="hero t-resume"><div class="hero-top"><span class="tag">Pausiert</span></div><div class="evname">${esc(A.ctx.title)}</div>
      <div class="meta">${esc(A.M.p[0].name)} gegen ${esc(A.M.p[1].name)} · Stand ${scoreText(A.M)}</div>
      <button class="btn primary block" onclick="resumeMatch('career')">Match fortsetzen</button></div>`;
  }
  if (S.activeTour) {
    const T = S.activeTour;
    return `<div class="hero t-${tierCls(T.type)}"><div class="hero-top">${tierBadge(T.type)}<span>läuft</span></div><div class="evname">${esc(T.name)}</div>
      <div class="meta">${T.stage === 'qual' ? 'Qualifikation' : T.stage === 'groups' ? 'Gruppenphase · Spieltag ' + T.md : roundName(T.rounds, T.round)}</div>
      <button class="btn primary block" onclick="renderTour()">Zum Turnier</button></div>`;
  }
  if (S.ended && typeof postCardHTML === 'function') return postCardHTML();
  if (S.ended) return `<div class="hero t-wm"><div class="hero-top"><span class="tag">Karriereende</span></div><div class="evname">Karriere beendet</div><div class="meta">${S.ended.tier ? 'Hall of Fame: ' + esc(S.ended.tier) : 'Ehrengalerie'} · ${S.ended.score} Punkte · ${S.ended.y}</div><button class="btn primary block" onclick="renderHallOfFame()">Hall of Fame</button></div>`;
  if (seasonOver()) {
    return `<div class="hero t-wm"><div class="hero-top"><span class="tag">Saisonende</span></div><div class="evname">Saison ${seasonYear()} beendet</div>
      <div class="meta">Alle Turniere sind gespielt.</div>
      <button class="btn primary block" onclick="doEndSeason()">Saisonbilanz</button></div>`;
  }
  const ev = currentEvent();
  const e = EV[ev.type];
  const el = eligibility(ev);
  const isW = ev.type === 'wcup';
  const n = isW ? wcupTeams(el !== 'no').length : fieldFor(ev, el !== 'no').length; let size = 2; while (size < n) size *= 2;
  const rounds = Math.log2(size);
  const first = ev.type === 'gs' ? `Gruppen FT ${groupFmt(true).legs}` : fmtText(roundFmt(ev.type, rounds, 1, true)).replace('First to ', 'FT ');
  const fin = fmtText(roundFmt(ev.type, rounds, rounds, true)).replace('First to ', 'FT ');
  let action;
  if (el !== 'no' && typeof proRest === 'function' && proRest(ev)) action = `<p class="meta">Hier hast du eine Pause eingeplant.</p><div class="row"><button class="btn primary lg" onclick="simUntilMine()">Pause einlegen</button><button class="btn" style="flex:.6" onclick="enterEvent()">Doch antreten</button></div>`;
  else if (el === 'yes') action = (isW && typeof wcupPartnerHTML === 'function' ? wcupPartnerHTML() : '') + `<div class="row"><button class="btn primary lg" onclick="enterEvent()">Antreten</button><button class="btn" style="flex:.6" onclick="skipCurrent()">Auslassen</button></div>`;
  else if (el === 'qual') action = `<p class="meta">Nicht gesetzt – du musst durch die Qualifikation (1 Match).</p>
      <div class="row"><button class="btn primary lg" onclick="enterEvent()">Qualifikation</button><button class="btn" style="flex:.6" onclick="skipCurrent()">Auslassen</button></div>`;
  else action = `<p class="meta">${notEligibleText(ev)}</p>
      <div class="row hero-go"><button class="btn" onclick="skipCurrent()">Simulieren</button><button class="btn primary" onclick="simUntilMine()">Zum nächsten Turnier</button></div>`;
  const prize = ev.type === 'pl' ? ['5 Pkt.', 'Abendsieg'] : e.prize[0] ? [shortMoney(e.prize[0]), isW ? 'Siegprämie (Team)' : 'Siegprämie'] : ['Tour Card', 'für den Sieger'];
  const tp = el !== 'no' ? travelPlan(ev) : null;
  const travel = tp ? `<div class="travel">${ic('plane', 18)}<span>${tp.note ? esc(tp.note) : tp.total ? `Anreise ab ${esc(homeCity())}: <b>${money(tp.total)}</b><small>${tp.items.map(x => esc(x[0].replace(/ \(.*\)/, ''))).join(' · ')}</small>` : 'Keine Reisekosten'}</span></div>` : '';
  return `<div class="hero t-${tierCls(ev.type)}">
    <div class="hero-wm">${emblem(ev.type, 180, ev)}</div>
    <div class="hero-head">${emblem(ev.type, 56, ev)}<div>
      <span class="kicker">${esc(tierName(ev.type))} · KW ${ev.kw}</span>
      <div class="evname">${esc(ev.name)}</div>
      <div class="venue">${ev.city ? esc(ev.city) + ' · ' : ''}${fmtRange(ev)}</div></div></div>
    <div class="facts3"><div><b>${n}</b><span>${isW ? 'Nationen' : 'Spieler'}</span></div><div><b>${first}</b><span>${first === fin ? 'Format' : 'Finale ' + fin}</span></div><div><b>${prize[0]}</b><span>${prize[1]}</span></div></div>
    ${travel}
    ${action}</div>`;
}
function notEligibleText(ev) {
  if (typeof pathNotEligible === 'function') { const t = pathNotEligible(ev); if (t) return t; }
  const t = ev.type;
  if (t === 'qs') return 'Du hast bereits eine Tour Card.';
  if (t === 'ct') return 'Die Challenge Tour ist nur für Spieler ohne Tour Card.';
  if (t === 'dt') return 'Die Development Tour ist für Spieler bis 23 Jahre.';
  if (t === 'ws') return 'Nur auf Einladung: die Top 6 der Weltrangliste, die Liga-Spieler und Spieler aus der Region.';
  if (t === 'wsf') return 'Dabei sind die Top 24 der Global-Series-Wertung.';
  if (t === 'wcup') return 'Für jede Nation spielen die zwei Bestplatzierten der Weltrangliste.';
  if (t === 'pl' || t === 'plo') return 'In der Liga spielen die Top 4 der Weltrangliste und 4 vom Veranstalter nominierte Spieler.';
  if (!U().card) return 'Für dieses Turnier brauchst du eine Tour Card.';
  if (t === 'masters') return 'Nur die Top 16 der Weltrangliste sind eingeladen.';
  if (t === 'matchplay' || t === 'gp') return 'Nur die Top 32 der Weltrangliste sind dabei.';
  if (t === 'ec') return 'Nur die Top 32 der Euro-Tour-Rangliste sind qualifiziert.';
  if (t === 'gs') return 'Eingeladen sind die Top 8 der Weltrangliste und die 8 formstärksten Spieler der Saison.';
  if (t === 'finals') return 'Nur die Top 64 der Players-Series-Rangliste sind qualifiziert.';
  if (t === 'wc') return 'Nicht für die WM qualifiziert.';
  return 'Du bist nicht qualifiziert.';
}
function skipCurrent() {
  const ev = currentEvent();
  skipEvent();
  toast(`${esc(ev.name)}: ${pname(ev.winner)} gewinnt`);
  renderHub();
}
function simUntilMine() {
  let n = 0;
  show(`<div class="loading">${boardSVG(80)}<b>Simuliere Turniere …</b></div>`);
  setTimeout(() => {
    while (!seasonOver() && (eligibility(currentEvent()) === 'no' || (typeof proRest === 'function' && proRest(currentEvent()))) && n < 80) { skipEvent(); n++; }
    toast(`${n} Turnier${n === 1 ? '' : 'e'} simuliert`);
    renderHub();
  }, 30);
}
function enterEvent() {
  if (S.ended) return toast('Deine Karriere ist beendet');
  const T = startUserEvent();
  T.ucfg = T.ucfg || defaultUcfg(T, S.lastLen || 'normal', S.lastStart || 501);
  save();
  tourViewRound = null;
  // Pressekonferenz kommt vor der Auslosung – erst danach wird gelost
  if (T.stage !== 'qual' && !T.drawn && typeof maybePress === 'function' && maybePress(T)) return renderPreDraw(T);
  renderTour();
  if (T.stage === 'qual') tourSetup(true);
}
function renderPreDraw(T) {
  const ev = S.calendar[T.evIdx];
  show(tourHead(T) + `<main class="content draw">
    <div class="draw-hero">${emblem(T.type, 64, ev)}<div><span class="kicker">${esc(ev.city || '')} · ${fmtRange(ev)}</span><h1>Medientag</h1></div></div>
    <div class="card center"><p>Vor der Auslosung stellst du dich den Fragen der Presse.</p>
    <button class="btn primary block" onclick="showPress()">Zur Pressekonferenz</button></div></main>`);
}
// nach der Pressekonferenz: weiter zur Auslosung
function pressDone() {
  delete $('#modal').dataset.lock; closeModal();
  if (S && S.activeTour && !S.activeTour.drawn && !S.activeTour.done) renderTour();
}
// Format-Dialog: 301/501, Länge und Legs/Sets pro Runde
let TS_FIRST = false;
function tourSetup(first) {
  if (first !== undefined) TS_FIRST = first; else first = TS_FIRST;
  const T = S.activeTour; if (!T) return;
  const c = T.ucfg || (T.ucfg = defaultUcfg(T));
  const rounds = tourRounds(T);
  const koRounds = T.stage === 'groups' ? 3 : rounds;
  const curR = T.stage ? 0 : T.round;
  const rows = [];
  if (c.fmt.q) rows.push(['q', 'Qualifikation']);
  if (c.fmt.g) rows.push(['g', 'Gruppenphase']);
  for (let r = 1; r <= koRounds; r++) rows.push([r, roundName(koRounds, r)]);
  const row = ([k, label]) => {
    const f = c.fmt[k]; if (!f) return '';
    const past = typeof k === 'number' && k < curR;
    const unit = f.sets ? 'Sets' : 'Legs', v = f.sets || f.legs;
    return `<div class="fmt-row ${past ? 'past' : ''}"><span>${label}</span>
      <button class="iconbtn sm" ${past ? 'disabled' : ''} onclick="fmtStep('${k}',-1)">${ic('minus', 16)}</button>
      <b>FT ${v}</b><button class="iconbtn sm" ${past ? 'disabled' : ''} onclick="fmtStep('${k}',1)">${ic('plus', 16)}</button><em>${unit}</em></div>`;
  };
  const chip = (cur, val, label, fn) => `<button class="chip ${cur === val ? 'on' : ''}" onclick="${fn}">${label}</button>`;
  modal(`<span class="kicker">${esc(T.name)}</span><h2>Turnier-Einstellungen</h2>
    <label>Startpunktzahl</label><div class="chips">${[301, 501].map(v => chip(c.start, v, v, `S.activeTour.ucfg.start=${v};tourSetup(${first})`)).join('')}</div>
    <label>Matchlänge</label><div class="chips">${Object.entries(LENGTHS).map(([k, [t]]) => chip(c.len, k, t, `setTourLen('${k}',${first})`)).join('')}</div>
    <label>Format pro Runde</label><div class="fmt-list">${rows.map(row).join('')}</div>
    <p class="hint">„Normal“ entspricht den echten Formaten. Du kannst jede Runde einzeln anpassen – auch später noch für kommende Runden.${EV[T.type].sets ? ` Bei Sets ist jeder Satz First to ${EV[T.type].setLegs || 3} Legs.` : ''}${EV[T.type].din ? ' Double-In: Jedes Leg muss mit einem Doppel begonnen werden.' : ''}</p>
    <button class="btn primary block lg" onclick="S.lastLen=S.activeTour.ucfg.len;S.lastStart=S.activeTour.ucfg.start;save();closeModal();renderTour()">${first ? 'Turnier starten' : 'Übernehmen'}</button>`);
}
function setTourLen(len, first) {
  const T = S.activeTour, start = T.ucfg.start;
  T.ucfg = defaultUcfg(T, len, start);
  tourSetup(first);
}
function fmtStep(k, d) {
  const f = S.activeTour.ucfg.fmt[isNaN(+k) ? k : +k];
  if (f.sets) f.sets = clamp(f.sets + d, 1, 13); else f.legs = clamp(f.legs + d, 1, 25);
  tourSetup();
}
function doEndSeason() {
  const sum = endSeason(false);
  if (typeof galaStart === 'function' && galaStart(sum)) return;
  showSeasonReview(sum);
}
function showSeasonReview(sum) {
  show(`<div class="page review"><div class="pagehead"><div class="t"><span class="kicker">Saisonrückblick</span><h1>${sum.year}</h1></div></div>
    ${reviewHTML(sum.review, sum)}
    ${sum.events.length ? `<div class="sec">Tour Card</div>${sum.events.map(e => `<p class="hint">${esc(e)}</p>`).join('')}` : ''}
    ${sum.goals ? `<div class="sec">Saisonziele</div><div class="list">${sum.goals.map(g => `<div class="li"><i class="ach-mark ${g.done ? 'ok' : ''}">${g.done ? ic('check', 16) : ''}</i><div class="nmc"><b>${esc(g.t)}</b>${g.by ? `<small>${esc(g.by)}</small>` : ''}</div><div class="val ${g.done ? 'green' : 'mut'}">${g.done ? '+' + shortMoney(g.reward) : '–'}</div></div>`).join('')}</div>` : ''}
    ${sum.awards ? `<div class="sec">Auszeichnungen ${sum.year}</div><div class="list">
      <div class="li"><div class="nmc"><b>Spieler des Jahres</b></div><div class="val">${P(sum.awards.poy).user ? 'Du' : esc(P(sum.awards.poy).name)}</div></div>
      ${sum.awards.newc != null ? `<div class="li"><div class="nmc"><b>Newcomer des Jahres</b></div><div class="val">${P(sum.awards.newc).user ? 'Du' : esc(P(sum.awards.newc).name)}</div></div>` : ''}
      ${sum.awards.m180 != null ? `<div class="li"><div class="nmc"><b>Meiste 180er</b></div><div class="val">${P(sum.awards.m180).user ? 'Du' : esc(P(sum.awards.m180).name)} (${sum.awards.n180})</div></div>` : ''}</div>` : ''}
    <p class="mut small">Die Saison ${seasonYear()} beginnt. Spieler sind älter geworden, Talente rücken nach, Preisgeld, das älter als zwei Jahre ist, fällt aus der Rangliste.</p>
    <button class="btn primary block lg" onclick="TAB='home';renderHub()">Weiter in die Saison ${seasonYear()}</button></div>`);
  if (sum.titles) confetti();
}

/* ================= Kalender (nach KW) ================= */
const MONTH_L = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
let CAL_F = 'all', CAL_PAST = false;
function calBig(ev) { return isTv(ev.type) || !!(EV[ev.type] && EV[ev.type].major) || ev.type === 'wc'; }
function calRowHTML(ev, i) {
  const cur = i === S.evIdx, d = evDate(ev), curKw = currentEvent() ? currentEvent().kw : 99;
  const mine = S.history.find(x => x.season === S.season && x.name === ev.name);
  let right = '';
  if (ev.done && mine) right = `<span class="resb ${RES_CLS(mine.res)}">${esc(RES_SHORT[mine.res] || mine.res)}</span>`;
  else if (ev.done) right = `<div class="ce-win">${ev.winTeam ? `<span class="fl">${flagOf(ev.winTeam)}</span>` : ev.winner === 0 ? '<b class="gold">Du</b>' : esc((P(ev.winner) || { name: '–' }).name.split(' ').slice(-1)[0])}<small>Sieger</small></div>`;
  else if (cur) right = `<span class="ce-next">Jetzt</span>`;
  else { const w = ev.kw - curKw; right = `<span class="ce-in">${w <= 0 ? 'diese Wo.' : w === 1 ? 'nächste Wo.' : 'in ' + w + ' Wo.'}</span>`; }
  return `<div class="cal-ev t-${tierCls(ev.type)} ${ev.done ? 'done' : ''} ${cur ? 'now' : ''} ${calBig(ev) ? 'big' : ''}">
    <div class="ce-date"><b>${d.getDate()}</b><span>${WD[d.getDay()]}</span></div>${emblem(ev.type, 34, ev)}
    <div class="nmc"><b>${esc(ev.name)}</b><small>KW ${ev.kw}${ev.city ? ' · ' + esc(ev.city) : ''}${ev.name.toLowerCase().includes(tierName(ev.type).toLowerCase()) ? '' : ' · ' + esc(tierName(ev.type))}${(ev.days || 1) > 1 ? ' · ' + ev.days + ' Tage' : ''}</small></div>${right}</div>`;
}
function hubCalendar() {
  const L = S.calendar, cur = Math.min(S.evIdx, L.length);
  const keep = ([ev]) => CAL_F === 'big' ? calBig(ev) : CAL_F === 'done' ? ev.done : true;
  let items = L.map((ev, i) => [ev, i]).filter(keep);
  const past = items.filter(([, i]) => i < cur);
  if (CAL_F === 'done') items = items.slice().reverse();
  else if (!CAL_PAST) items = items.filter(([, i]) => i >= cur);
  // Kopf: was als Nächstes kommt und das nächste große Turnier
  const ev0 = L[cur], hl = L.slice(cur + 1).find(calBig), curKw = ev0 ? ev0.kw : 99;
  const played = L.filter(e => e.done).length;
  let h = ev0 && !S.ended ? `<div class="cal-next t-${tierCls(ev0.type)}"><div class="cn-top">${emblem(ev0.type, 54, ev0)}<div><span class="kicker">Als Nächstes · KW ${ev0.kw}</span><b>${esc(ev0.name)}</b><small>${fmtRange(ev0)}${ev0.city ? ' · ' + esc(ev0.city) : ''}</small></div></div>
      ${hl ? `<div class="cn-hl">${emblem(hl.type, 26, hl)}<span>Nächstes Highlight</span><b>${esc(hl.name)}</b><em>${hl.kw - curKw <= 0 ? 'diese Wo.' : 'in ' + (hl.kw - curKw) + ' Wo.'}</em></div>` : ''}
      <div class="cn-bar"><i style="width:${Math.round(played / L.length * 100)}%"></i></div><small class="cn-p">${played} von ${L.length} Turnieren gespielt</small></div>` : '';
  const nBig = L.filter(calBig).length;
  h += `<div class="cal-f">${[['all', 'Alle', L.length], ['big', 'Highlights', nBig], ['done', 'Ergebnisse', played]].map(([k, t, n]) => `<button class="${CAL_F === k ? 'on' : ''}" onclick="CAL_F='${k}';renderHub()">${t}<b>${n}</b></button>`).join('')}</div>`;
  if (CAL_F !== 'done' && past.length) h += `<button class="cal-past" onclick="CAL_PAST=!CAL_PAST;renderHub()">${CAL_PAST ? 'Frühere Turniere ausblenden' : `Frühere Turniere einblenden (${past.length})`}</button>`;
  if (!items.length) return h + `<p class="hint">${CAL_F === 'done' ? 'Noch keine Turniere gespielt.' : 'Keine Turniere mehr in dieser Saison.'}</p>`;
  // nach Monaten gruppiert, mit Sprungleiste
  const groups = [];
  for (const it of items) { const m = evDate(it[0]).getMonth(); let g = groups[groups.length - 1]; if (!g || g.m !== m) groups.push(g = { m, list: [] }); g.list.push(it); }
  if (groups.length > 2) h += `<div class="cal-months">${groups.map(g => `<button onclick="const e=document.getElementById('cm${g.m}');if(e)window.scrollTo({top:e.getBoundingClientRect().top+scrollY-120,behavior:'smooth'})">${MON[g.m]}</button>`).join('')}</div>`;
  for (const g of groups) h += `<div class="cal-month" id="cm${g.m}"><b>${MONTH_L[g.m]}</b><span>${g.list.length} Turnier${g.list.length > 1 ? 'e' : ''}</span></div><div class="cal-list">${g.list.map(([ev, i]) => calRowHTML(ev, i)).join('')}</div>`;
  return h;
}

/* ================= Tabellen ================= */
const RANK_MAIN = [['oom', 'Weltrangliste'], ['series', 'Serien'], ['pl', 'Liga'], ['best', 'Bestenliste'], ['tal', 'Talente'], ['hof', 'Ehrentafel']];
const RANK_SERIES = [['pc', 'Players'], ['et', 'Euro Tour'], ['ws', 'Global'], ['dt', 'Dev Tour'], ['ct', 'Challenge']];
function rankNav(k) {
  SUBTAB.rank = k === 'series' ? (SUBTAB.ser || 'pc') : k;
  if (RANK_SERIES.some(x => x[0] === SUBTAB.rank)) SUBTAB.ser = SUBTAB.rank;
  renderHub(); window.scrollTo(0, 0);
}
function hubRankings() {
  const sub = SUBTAB.rank, isSer = RANK_SERIES.some(x => x[0] === sub);
  const seg = `<div class="rk-nav">${RANK_MAIN.map(([k, t]) => `<button class="${(k === 'series' ? isSer : sub === k) ? 'on' : ''}" onclick="rankNav('${k}')">${t}</button>`).join('')}</div>`
    + (isSer ? `<div class="rk-sub">${RANK_SERIES.map(([k, t]) => `<button class="${sub === k ? 'on' : ''}" onclick="rankNav('${k}')">${t}</button>`).join('')}</div>` : '');
  if (sub === 'best') return `${seg}${leadersHTML()}`;
  if (sub === 'tal') return `${seg}${typeof talentsHTML === 'function' ? talentsHTML() : ''}`;
  if (sub === 'hof') return `${seg}${honoursHTML()}`;
  if (sub === 'pl') return `${seg}${S.pl && S.pl.season === S.season ? plTableHTML(false) : `<p class="hint">Die ${esc(evName('pl', 'Elite League'))} startet in KW 6. Dabei sind die Top 4 der Weltrangliste und 4 nominierte Spieler.</p>`}`;
  let list, valFn, note;
  if (sub === 'oom') {
    list = ranking().filter(p => oom(p) > 0 || p.user); valFn = p => shortMoney(oom(p)); // wie in echt: nur Spieler mit Ranglisten-Preisgeld
    const dfd = defending(U(), 4);
    note = `<b>Order of Merit</b> – die Weltrangliste. Rollierend: Preisgeld der letzten zwei Jahre aus Ranglistenturnieren – das Geld eines Turniers zählt, bis es zwei Jahre später erneut gespielt wird. Top 64 behalten ihre Tour Card.${dfd ? ` <b>Bei dir fallen in den nächsten 4 Wochen ${money(dfd)} heraus.</b>` : ''}`;
  }
  else if (sub === 'dt') { list = dtRanking(); valFn = p => shortMoney(p.dt || 0); note = 'Development Tour (bis 23 Jahre). Die Top 2 ohne Tour Card bekommen eine Tour Card, die Top 4 spielen die WM.'; }
  else if (sub === 'ws') { list = wsRanking(); valFn = p => shortMoney(p.ws || 0); note = `${esc(evName('ws', 'Global Series'))} – Einladungsturniere. Die Top 24 spielen die ${esc(evName('wsf', 'Global Series Finals'))}.`; }
  else if (sub === 'pc') { list = pcRanking(); valFn = p => shortMoney(p.pc); note = `${esc(evName('pc', 'Players Series'))} ${seasonYear()}. Top 64 spielen die ${esc(evName('finals', 'Series Finals'))}.`; }
  else if (sub === 'et') { list = etRanking(); valFn = p => shortMoney(p.et); note = `${esc(evName('et', 'Euro Tour'))} ${seasonYear()}. Top 32 spielen die ${esc(evName('ec', 'Euro Championship'))}.`; }
  else { list = ctRanking(); valFn = p => shortMoney(p.ct); note = 'Nur Spieler ohne Tour Card. Top 2 erhalten eine Tour Card, Top 24 spielen die WM.'; }
  const numFn = { oom: p => oom(p), dt: p => p.dt || 0, ws: p => p.ws || 0, pc: p => p.pc || 0, et: p => p.et || 0 }[sub] || (p => p.ct || 0);
  const cuts = { oom: { 16: 'Top 16', 32: 'Top 32', 64: 'Tour-Card-Grenze' }, pc: { 64: esc(evName('finals', 'Series Finals')) }, et: { 32: esc(evName('ec', 'Euro Championship')) }, ws: { 24: esc(evName('wsf', 'Global Series Finals')) },
    ct: { 2: 'Tour Card', 24: 'WM-Startplatz' }, dt: { 2: 'Tour Card', 4: 'WM-Startplatz' } }[sub] || {};
  const myIdx = list.findIndex(p => p.user);
  const lim = RANK_SHOW[sub] || 50;
  let part = false;   // ausgeblendete Plätze erst bei Suche ins Dokument (spart auf dem iPhone viel Zeit)
  const top = numFn(list[0] || {}) || 1;
  const podium = list.length >= 3 && numFn(list[2]) > 0;
  let rows = '';
  list.forEach((p, i) => {
    if (podium && i < 3) return;
    const hidden = i >= lim && !p.user;
    if (hidden && !RANK_ALL[sub]) { part = true; return; }
    rows += rankRow(p, i + 1, valFn, sub === 'oom', numFn(p) / top, hidden);
    if (cuts[i + 1] && i + 1 < list.length && (i < lim || RANK_ALL[sub])) rows += `<div class="rk-cut ${i >= lim ? 'xh' : ''}"><span>${cuts[i + 1]}</span></div>`;
  });
  if (list.length > lim) rows += `<div class="li rank-more"><button class="btn sm" onclick="RANK_SHOW['${sub}']=${lim + 50};renderHub()">Weitere 50</button><button class="btn sm" onclick="RANK_SHOW['${sub}']=${list.length};renderHub()">Alle ${list.length}</button></div>`;
  if (myIdx < 0 && sub !== 'oom') rows = `<div class="li mut small">Du bist in dieser Wertung nicht geführt.</div>` + rows;
  if (!list.length) rows = `<div class="li mut small">Noch keine Ergebnisse – die Wertung startet mit dem ersten Turnier der Serie.</div>`;
  const pod = podium ? `<div class="podium">${[1, 0, 2].map(k => { const p = list[k]; return `<button class="pod p${k + 1} ${p.user ? 'me' : ''}" onclick="showProfile(${p.id})">
      ${avatar(p, k === 0 ? 62 : 50)}<i class="medal">${k + 1}</i><b>${esc(p.name)}</b><small><span class="fl">${flagOf(p.country)}</span> ${valFn(p)}</small><div class="step"></div></button>`; }).join('')}</div>` : '';
  let me = '';
  if (myIdx >= 0) {
    const r = myIdx + 1, mine = numFn(list[myIdx]), above = myIdx > 0 ? list[myIdx - 1] : null, gap = above ? numFn(above) - mine : 0;
    const cutK = Object.keys(cuts).map(Number).sort((a, b) => a - b), nr = !mine && sub === 'oom';
    me = `<div class="rk-me"><div class="rm-top"><div class="rm-rank"><span>Dein Platz</span><b class="${nr ? 'nr' : ''}">${nr ? 'NR' : r}</b></div>
      <div class="rm-mid"><b>${nr ? 'Noch ohne Preisgeld' : valFn(list[myIdx])}</b><small>${nr ? 'Ranglistenturniere spielen, um einzusteigen' : !mine ? 'Noch kein Preisgeld in dieser Wertung' : !above ? 'Ganz oben – Respekt!' : gap > 0 ? `noch ${shortMoney(gap)} bis Platz ${r - 1}` : `gleichauf mit Platz ${r - 1}`}</small></div>
      ${nr ? '' : `<button class="btn sm" onclick="const m=document.querySelector('.rklist .me');if(m){m.classList.remove('xh');m.scrollIntoView({block:'center',behavior:'smooth'})}">Zu mir</button>`}</div>
      ${cutK.length && !nr ? `<div class="rm-cuts">${cutK.map(c => `<span class="${r <= c ? 'ok' : ''}">${r <= c ? ic('check', 12) : ''}${cuts[c]}${r <= c ? '' : ` <em>${r - c} Pl.</em>`}</span>`).join('')}</div>` : ''}</div>`;
  }
  return `${seg}${me}${pod}
    <div class="rk-tools" ${list.length ? '' : 'style="display:none"'}><input class="rk-search" type="search" placeholder="Spieler suchen …" oninput="rankSearch(this.value)"></div>
    <div class="list table rklist" ${part ? 'data-part="1"' : ''}>${rows}</div><details class="rk-info"><summary>So funktioniert die Wertung</summary><p>${note}</p></details>`;
}
const RANK_SHOW = {}; // wie viele Plätze je Rangliste sichtbar sind
const RANK_ALL = {};  // alle Plätze im Dokument (sobald gesucht wird)
function rankSearch(q) {
  let L = document.querySelector('.rklist'); if (!L) return;
  if (q.trim() && L.dataset.part) {
    RANK_ALL[SUBTAB.rank] = 1; renderHub();
    const inp = document.querySelector('.rk-search'); if (inp) { inp.value = q; inp.focus(); }
    L = document.querySelector('.rklist'); if (!L) return;
  }
  q = q.trim().toLowerCase();
  L.classList.toggle('searching', !!q);
  const pod = document.querySelector('.podium'); if (pod) pod.style.display = q ? 'none' : '';
  L.querySelectorAll('.li[data-n]').forEach(r => r.classList.toggle('nm', !!q && !r.dataset.n.includes(q)));
}
function rankRow(p, r, valFn, showMove, share = 0, hidden = false) {
  const mv = showMove ? rankMove(p.id) : 0;
  const sa = seasonAvg(p);
  return `<div class="li click rkrow ${p.user ? 'me' : ''} ${hidden ? 'xh' : ''}" data-n="${esc(p.name.toLowerCase())}" onclick="showProfile(${p.id})">
    <div class="rk">${r}</div>${avatar(p, 34)}
    <div class="nmc"><b><span class="fl">${flagOf(p.country)}</span> <span class="nmt">${esc(p.name)}</span></b><small>${typeof ovrPill === 'function' ? ovrPill(p) : ''}${mv ? `<em class="mv ${mv > 0 ? 'up' : 'dn'}">${mv > 0 ? '▲' : '▼'}${Math.abs(mv)}</em>` : ''}${p.card ? '' : 'ohne Tour Card · '}${p.titles ? p.titles + ' Titel · ' : ''}${sa ? 'Ø ' + f1(p.user ? sa : sa * diffFactor()) : 'noch ohne Match'}</small></div>
    <div class="val">${valFn(p)}<i class="vbar"><i style="width:${Math.max(2, Math.round(share * 100))}%"></i></i></div></div>`;
}
// Bestenliste: je Kategorie ein Spitzenreiter groß, dahinter die Verfolger
function leadersHTML() {
  const act = activePlayers();
  const sc = p => p.user ? seasonAvg(p) : seasonAvg(p) * diffFactor();
  const cats = [
    { t: 'Average', ico: 'chart', note: 'ab 8 Matches', rel: true, L: act.filter(p => p.sw + p.sl >= 8).sort((a, b) => sc(b) - sc(a)), num: sc, val: p => f1(sc(p)), sub: p => `${p.sw + p.sl} Matches` },
    { t: '180er', ico: 'target', L: act.filter(p => p.s180).sort((a, b) => b.s180 - a.s180), num: p => p.s180, val: p => p.s180, sub: p => `${p.s180c} in der Karriere` },
    { t: 'Höchstes Finish', ico: 'check', L: act.filter(p => p.hiCo).sort((a, b) => b.hiCo - a.hiCo), num: p => p.hiCo, val: p => p.hiCo, sub: p => p.hiCo >= 170 ? 'Big Fish' : p.hiCo >= 150 ? '150+' : '' },
    { t: 'Siege', ico: 'trophy', L: act.filter(p => p.sw).sort((a, b) => b.sw - a.sw || a.sl - b.sl), num: p => p.sw, val: p => `${p.sw}–${p.sl}`, sub: p => `${Math.round(p.sw / Math.max(1, p.sw + p.sl) * 100)} % gewonnen` },
    { t: 'Neun-Darter', ico: 'star', L: act.filter(p => p.nine).sort((a, b) => b.nine - a.nine), num: p => p.nine, val: p => p.nine, sub: p => `${p.nineC} in der Karriere`, opt: true },
  ];
  const card = c => {
    if (c.opt && !c.L.length) return '';
    const top = c.L.slice(0, 10), lead = top[0], mx = lead ? c.num(lead) || 1 : 1, myI = c.L.findIndex(p => p.user);
    const lo = c.rel && top.length > 1 ? c.num(top[top.length - 1]) - (mx - c.num(top[top.length - 1])) * 0.25 - 0.1 : 0; // Average: Abstände sichtbar machen
    const rows = top.slice(1).map((p, i) => `<div class="li click ldrow ${p.user ? 'me' : ''} ${i >= 4 ? 'xh' : ''}" onclick="showProfile(${p.id})"><div class="rk">${i + 2}</div>${avatar(p, 28)}
        <div class="nmc"><b><span class="fl">${flagOf(p.country)}</span> ${esc(p.name)}</b></div><div class="val">${c.val(p)}<i class="vbar"><i style="width:${Math.max(3, Math.round((c.num(p) - lo) / Math.max(0.1, mx - lo) * 100))}%"></i></i></div></div>`).join('');
    const mine = myI >= 10 ? `<div class="li ldrow me ld-mine"><div class="rk">${myI + 1}</div>${avatar(c.L[myI], 28)}<div class="nmc"><b>Du</b></div><div class="val">${c.val(c.L[myI])}</div></div>` : '';
    return `<div class="ldcard">
      <div class="ld-head">${ic(c.ico, 16)}<span>${c.t}</span>${c.note ? `<small>${c.note}</small>` : ''}</div>
      ${lead ? `<button class="ld-lead ${lead.user ? 'me' : ''}" onclick="showProfile(${lead.id})">${avatar(lead, 52)}<i class="medal">1</i>
        <div class="nmc"><b>${lead.user ? 'Du' : esc(lead.name)}</b><small><span class="fl">${flagOf(lead.country)}</span> ${c.sub(lead) || '&nbsp;'}</small></div><div class="ld-val">${c.val(lead)}</div></button>
      <div class="list table ldlist">${rows}${mine}</div>
      ${top.length > 5 ? `<button class="ld-more" onclick="this.parentNode.classList.toggle('open');this.textContent=this.parentNode.classList.contains('open')?'Weniger':'Top 10 zeigen'">Top 10 zeigen</button>` : ''}`
      : '<div class="li mut small">Noch keine Daten.</div>'}</div>`;
  };
  return `<p class="hint nomt">Saison ${seasonYear()} · alle Turniere der Tour. Averages auf deine Schwierigkeit umgerechnet.</p><div class="ldgrid">${cats.map(card).join('')}</div>`;
}
// Ehrentafel: Auszeichnungen, Sieger je Turnier, ewige Titelliste
function honoursHTML() {
  const H = S.honours || {};
  const order = [['wc', 'Weltmeisterschaft'], ['matchplay', 'Matchplay'], ['gs', 'Grand Slam'], ['plo', 'Elite League'], ['gp', 'Grand Prix'], ['open', 'Open Cup'], ['ec', 'Euro Championship'], ['finals', 'Series Finals'], ['masters', 'Masters'], ['wcup', 'Nations Cup'], ['wsf', 'Global Series Finals']];
  const nm = (id, wn) => id == null ? esc(wn || '–') : (P(id).user ? '<b class="gold">Du</b>' : esc(P(id).name));
  let h = '';
  const aw = S.awards || [];
  if (aw.length) {
    const a = aw[0], poy = a.poy != null ? P(a.poy) : null;
    const mini = (lbl, id, v) => `<div class="aw-mini ${id != null && P(id).user ? 'me' : ''}" ${id != null ? `onclick="showProfile(${id})"` : ''}><small>${lbl}</small><b>${id != null ? (P(id).user ? 'Du' : esc(P(id).name)) : '–'}</b>${v ? `<em>${v}</em>` : ''}</div>`;
    h += `<div class="sec nomt">Auszeichnungen ${a.y}</div><div class="aw-card">
      ${poy ? `<button class="aw-poy ${poy.user ? 'me' : ''}" onclick="showProfile(${poy.id})">${avatar(poy, 60)}<div><span class="kicker">Spieler des Jahres</span><b>${poy.user ? 'Du' : esc(poy.name)}</b><small><span class="fl">${flagOf(poy.country)}</span> ${poy.titles} Titel · ${poy.majors} Majors</small></div></button>` : ''}
      <div class="aw-grid">${mini('Newcomer', a.newc)}${mini('Bester Ø', a.avg, a.avg != null ? f1(a.avgV * diffFactor()) : '')}${mini('Meiste 180er', a.m180, a.m180 != null ? a.n180 : '')}</div>
      ${aw.length > 1 ? `<div class="aw-past">${aw.slice(1, 6).map(x => `<span><b>${x.y}</b> ${nm(x.poy)}</span>`).join('')}</div>` : ''}</div>`;
  }
  let cards = '';
  for (const [k, t] of order) {
    const L = H[k]; if (!L || !L.length) continue;
    const c = L[0], champ = c.w != null ? P(c.w) : null;
    const cnt = {}; L.forEach(x => { const key = x.w != null ? 'i' + x.w : 'n' + x.wn; cnt[key] = (cnt[key] || 0) + 1; });
    const [recK, recN] = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    const recName = recK[0] === 'i' ? (P(+recK.slice(1)).user ? 'Du' : esc(P(+recK.slice(1)).name)) : esc(recK.slice(1));
    cards += `<div class="hon-card ${champ && champ.user ? 'me' : ''}">
      <div class="hon-head"><div class="hon-cup">${typeof trophySVG === 'function' ? trophySVG(k, 44) : ic('trophy', 30)}</div>
        <div class="hon-t"><span class="kicker">${esc(evName(k === 'plo' ? 'pl' : k, t))}</span><b ${champ ? `onclick="showProfile(${champ.id})"` : ''}>${champ && champ.user ? 'Du' : nm(c.w, c.wn)}</b>
        <small>${c.y}${c.ru != null ? ' · Finale gegen ' + esc(P(c.ru).name) : k === 'wcup' ? ' · Team-Sieger' : ''}${c.sc ? ' · ' + esc(c.sc) : ''}</small></div>
        ${champ ? avatar(champ, 42) : ''}</div>
      ${L.length > 1 ? `<div class="hon-past">${L.slice(1, 7).map(x => `<div class="${x.w != null && P(x.w).user ? 'me' : ''}"><span class="hy">${x.y}</span><span class="hn">${nm(x.w, x.wn)}</span><span class="hs">${esc(x.sc || '')}</span></div>`).join('')}</div>` : ''}
      ${recN > 1 ? `<div class="hon-rec">Rekordsieger: <b>${recName}</b> · ${recN}×</div>` : ''}</div>`;
  }
  if (cards) h += `<div class="sec">Siegerlisten</div><div class="hon-grid">${cards}</div>`;
  const allTime = S.players.filter(p => p.titles).sort((a, b) => b.majors - a.majors || b.titles - a.titles).slice(0, 10);
  if (allTime.length) {
    const mx = Math.max(...allTime.map(p => p.majors)) || 1;
    const pod = allTime.length >= 3 ? `<div class="podium">${[1, 0, 2].map(k => { const p = allTime[k]; return `<button class="pod p${k + 1} ${p.user ? 'me' : ''}" onclick="showProfile(${p.id})">
      ${avatar(p, k === 0 ? 58 : 46)}<i class="medal">${k + 1}</i><b>${esc(p.name)}</b><small>${p.majors} Majors · ${p.titles} Titel</small><div class="step"></div></button>`; }).join('')}</div>` : '';
    h += `<div class="sec">Meiste Majors (seit Spielbeginn)</div>${pod}<div class="list table rklist">${allTime.slice(pod ? 3 : 0).map((p, i) => `<div class="li click rkrow ${p.user ? 'me' : ''}" onclick="showProfile(${p.id})"><div class="rk">${i + (pod ? 4 : 1)}</div>${avatar(p, 34)}
      <div class="nmc"><b><span class="fl">${flagOf(p.country)}</span> ${esc(p.name)}</b><small>${p.titles} Titel${p.retired ? ' · zurückgetreten' : ''}</small></div>
      <div class="val">${p.majors}<i class="vbar"><i style="width:${Math.max(3, Math.round(p.majors / mx * 100))}%"></i></i></div></div>`).join('')}</div>`;
  }
  if (typeof hallOfFameHTML === 'function') h += hallOfFameHTML();
  return h || '<p class="hint">Die Ehrentafel füllt sich mit den ersten großen Turnieren.</p>';
}
// Elite League: Tabelle mit Abend-Fortschritt, Play-off-Linie und Punktebalken
function plTableHTML(compact) {
  const rows = plTable();
  const evs = S.calendar.filter(e => e.type === 'pl'), nights = evs.filter(e => e.done).length, next = evs.find(e => !e.done);
  const mx = Math.max(1, ...rows.map(r => r.pts));
  const lead = rows[0] && rows[1] ? rows[0].pts - rows[1].pts : 0;
  const body = rows.map((r, i) => { const p = P(r.id);
    return `<div class="li click rkrow plrow ${p.user ? 'me' : ''} ${i < 4 ? 'po' : ''}" onclick="showProfile(${r.id})"><div class="rk">${i + 1}</div>${avatar(p, compact ? 28 : 34)}
      <div class="nmc"><b><span class="fl">${flagOf(p.country)}</span> <span class="nmt">${esc(p.name)}</span></b><small>${typeof ovrPill === 'function' ? ovrPill(p) : ''}${r.wins} ${r.wins === 1 ? 'Sieg' : 'Siege'} · Legs ${r.legs > 0 ? '+' : ''}${r.legs}</small></div>
      <div class="val">${r.pts}<i class="vbar"><i style="width:${Math.max(3, Math.round(r.pts / mx * 100))}%"></i></i></div></div>`
      + (i === 3 && rows.length > 4 ? '<div class="rk-cut"><span>Play-offs</span></div>' : ''); }).join('');
  if (compact) return `<div class="list table rklist pltab compact">${body}</div>`;
  const top = rows[0] ? P(rows[0].id) : null;
  return `<div class="pl-head">
      <div class="plh-top"><div><span class="kicker">${esc(evName('pl', 'Elite League'))} ${seasonYear()}</span><b>Abend ${nights} von 16</b></div>
        ${next ? `<div class="plh-next"><small>Nächster Abend</small><b>KW ${next.kw}</b><small>${esc(next.city || '')}</small></div>` : '<div class="plh-next"><small>Liga-Phase</small><b>beendet</b></div>'}</div>
      <div class="plh-bar">${Array.from({ length: 16 }, (_, i) => `<i class="${i < nights ? 'on' : ''}"></i>`).join('')}</div>
      ${top && nights ? `<div class="plh-lead">${avatar(top, 26)}<span><b>${top.user ? 'Du führst' : esc(top.name) + ' führt'}</b> ${lead > 0 ? `mit ${lead} Punkt${lead === 1 ? '' : 'en'} Vorsprung` : 'punktgleich'}</span></div>` : ''}</div>
    <div class="list table rklist pltab"><div class="li thead2"><div class="rk">#</div><div class="nmc">Spieler</div><div class="val">Pkt</div></div>${body}</div>
    <p class="hint">Top 4 der Weltrangliste gesetzt, 4 Spieler vom Veranstalter nominiert. Jeder Abend: Viertelfinale, Halbfinale, Finale – Abendsieg 5 Punkte, Finale 3, Halbfinale 2. Jeder trifft jeden zweimal im Viertelfinale. Bei Punktgleichheit zählen Abendsiege, dann die Leg-Differenz. Die Top 4 spielen die Play-offs in KW 22.</p>`;
}
function showProfile(id) {
  const p = P(id);
  const h = S.h2h[id], log = (S.h2hLog || {})[id] || [];
  const sa = seasonAvg(p);
  modal(`<div class="profile-head">${avatar(p, 88)}
      <div><span class="kicker"><span class="fl">${flagOf(p.country)}</span> ${COUNTRIES[p.country]?.name || p.country} · ${p.age} Jahre${p.born ? ' (Jg. ' + p.born + ')' : ''}${p.arm ? ' · ' + (p.arm === 'L' ? 'Linkshänder' : 'Rechtshänder') : ''}</span>
      <h2>${esc(p.name)}</h2>${p.nick ? `<div class="nickl">„${esc(p.nick)}“</div>` : ''}
      ${p.retired ? '<span class="tag">Karriere beendet</span>' : p.card ? `<span class="tag t-tour">Tour Card bis ${seasonYear(p.cardUntil)}</span>` : '<span class="tag">Ohne Tour Card</span>'}</div></div>
    <div class="statline">
      <div><b>${rankOf(id) ? '#' + rankOf(id) : '–'}</b><span>Welt</span></div><div><b>${sa ? f1(p.user ? sa : sa * diffFactor()) : '–'}</b><span>Ø ${seasonYear()}</span></div>
      <div><b>${p.sw}–${p.sl}</b><span>Matches</span></div><div><b>${shortMoney(oom(p))}</b><span>Ranglisten-€</span></div></div>
    <div class="statline">
      <div><b>${p.titles}</b><span>Titel</span></div><div><b>${p.majors}</b><span>Majors${p.wc ? ' · ' + p.wc + '× WM' : ''}</span></div>
      <div><b>${shortMoney(p.earn || 0)}</b><span>Karriere-€</span></div><div><b>${f1(displayAvg(p))}</b><span>Stärke</span></div></div>
    <div class="statline">
      <div><b>${p.s180 || 0}</b><span>180er ${seasonYear()}</span></div><div><b>${p.s180c || 0}</b><span>180er gesamt</span></div>
      <div><b>${p.hiCo || '–'}</b><span>High Finish</span></div><div><b>${p.nineC || 0}</b><span>Neun-Darter</span></div></div>
    ${typeof attrsHTML === 'function' ? attrsHTML(p) : ''}
    ${typeof gearProfileHTML === 'function' ? gearProfileHTML(p) : ''}
    ${!p.user ? `<p class="hint">Unter Druck: <b>${nervesLabel(clutchOf(p))}</b> · Bekanntheit ${Math.round(aiPop(p))}/100${rivalOf(id) && rivalOf(id).m >= 2 ? ` · ${heatLabel(rivalOf(id).heat)} (${rivalOf(id).w}:${rivalOf(id).l})` : ''}</p>` : `<p class="hint">Popularität: <b>${popLabel()}</b> · ${fmtFans(fansOf())} Follower</p>`}
    ${defending(p, 8) ? `<p class="hint">In den nächsten 8 Wochen fallen ${money(defending(p, 8))} aus der Weltrangliste.</p>` : ''}
    ${p.recent && p.recent.length ? `<div class="sec">Letzte Turniere</div><div class="recent">${p.recent.map(r => `<span class="${r.r === 'S' ? 'win' : r.r === 'F' ? 'fin' : ''}" title="${esc(r.e)}"><b>${r.r}</b>${esc(shortEvName(r.e).slice(0, 14))}</span>`).join('')}</div>` : ''}
    ${typeof rankHistoryHTML === 'function' ? rankHistoryHTML(p) : ''}
    ${typeof talentHistHTML === 'function' ? talentHistHTML(p) : ''}
    ${p.titleList && p.titleList.length ? `<div class="sec">Titel</div><div class="list">${p.titleList.slice(0, 8).map(t => `<div class="li"><div class="kw">${t.y}</div><div class="nmc"><b>${esc(t.n)}</b></div>${t.major ? '<span class="tag t-major">Major</span>' : ''}</div>`).join('')}</div>` : ''}
    ${!p.user ? `<div class="sec">Duelle mit dir · ${h ? h.w + ':' + h.l : '0:0'}</div>${log.length ? `<div class="list">${log.map(x => `<div class="li"><div class="kw">${x.y}</div><div class="nmc"><b>${esc(x.e)}</b><small>${x.sim ? 'simuliert' : 'Dein Ø ' + f1(x.a)}</small></div><div class="val ${x.w ? 'green' : 'redt'}">${esc(x.s)}</div></div>`).join('')}</div>` : '<p class="hint">Noch kein Duell.</p>'}` : ''}
    ${!p.user && !p.retired && typeof friendlyDialog === 'function' && !S.ended ? `<button class="btn block" style="margin-top:14px" onclick="closeModal();friendlyDialog(${id})">${ic('play', 16)} Freundschaftsspiel gegen ${esc(p.name.split(' ').slice(-1)[0])}${S.friendly && S.friendly[id] ? ` · ${S.friendly[id].w}:${S.friendly[id].l}` : ''}</button>` : ''}
    <div class="row" style="margin-top:14px"><button class="btn" onclick="editPlayer(${id})">${ic('edit', 18)} Bearbeiten</button><button class="btn" onclick="closeModal()">Schließen</button></div>`);
}

/* ================= Spieler bearbeiten (einzeln; Liste: mods.js) ================= */
let editPhoto, EDIT_BACK = null;
function editPlayer(id, back) {
  const p = P(id);
  editPhoto = undefined; songPick = {}; EDIT_BACK = back || null;
  if (typeof edCropReset === 'function') edCropReset();
  const opts = countryOpts(p.country);
  const own = p.user ? !!PHOTOS[ck(id)] : typeof edOwnPhoto === 'function' && edOwnPhoto(p);
  modal(`<h2>${p.user ? 'Dein Karriere-Profil' : 'Spieler bearbeiten'}</h2>
    <div class="ed-photo"><div id="e_av" class="ed-av">${avatar(p, 96)}</div>
      <div class="ed-pb"><button class="btn sm" onclick="$('#e_photo').click()">${ic('photo', 15)} Foto wählen</button>${own ? `<button class="btn sm ghost" id="e_prm" onclick="edPhotoRemove(${id})">Entfernen</button>` : ''}</div>
      <small id="e_psrc" class="mut">${p.user ? (own ? 'Eigenes Foto' : 'Noch kein Foto') : typeof edPhotoSrc === 'function' ? edPhotoSrc(p) : ''}</small></div>
    <input id="e_photo" type="file" accept="image/*" class="hidden" onchange="edCropStart(this.files[0]);this.value=''">
    <label>Name</label><input id="e_name" maxlength="40" value="${esc(p.name)}" oninput="edNameInput(${id})" autocomplete="off">
    <small id="e_nmw" class="ed-warn hidden">Diesen Namen gibt es schon in deiner Karriere</small>
    <label>Spitzname</label><input id="e_nick" maxlength="40" value="${esc(p.nick || '')}" autocomplete="off">
    <div class="row2"><div><label>Nation</label><select id="e_country">${opts}</select></div>
    <div><label>Alter</label><input id="e_age" type="number" inputmode="numeric" min="14" max="80" value="${p.age}"></div></div>
    ${p.user ? `<label>Walk-on-Song (Titel)</label><input id="e_songname" maxlength="40" value="${esc(S.user.walkon || '')}">${songPicker('e_song', !!AUDIO_URLS['walkon_c' + SLOT], S.user.walkonStart)}`
      : `<label>Stärke (Profi-Average): <b id="e_avgv">${f1(p.avg)}</b></label><input id="e_avg" type="range" min="50" max="110" step="0.5" value="${p.avg}" oninput="e_avgv.textContent=(+this.value).toFixed(1)">${typeof attrsEditHTML === 'function' ? attrsEditHTML(p) : ''}`}
    <p class="hint">${p.user ? 'Fotos werden nur auf diesem Gerät gespeichert.' : 'Fotos gehören zum Namen und bleiben nur auf diesem Gerät. Mit „Als Mod speichern“ nimmst du sie mit.'}</p>
    <div class="row"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" id="e_save" onclick="saveEdit(${id})">Speichern</button></div>`);
}
async function saveEdit(id) {
  const p = P(id);
  const name = $('#e_name').value.trim();
  if (!name) return toast('Name darf nicht leer sein');
  const k = typeof faceKey === 'function' ? faceKey(name) : name.toLowerCase();
  if (k && S.players.some(q => q.id !== id && (typeof faceKey === 'function' ? faceKey(q.name) : q.name.toLowerCase()) === k)) return toast('Diesen Namen gibt es schon in deiner Karriere');
  const btn = $('#e_save'); if (btn) btn.disabled = true;
  // neues Foto zuschneiden (dein Foto als kleines Bild im Spielstand, Tour-Spieler als Foto zum Namen)
  let data = null, blob = null;
  if (typeof edCropActive === 'function' && edCropActive()) {
    try { if (p.user) data = edCropData(192); else blob = await edCropBlob(256); }
    catch (e) { if (btn) btn.disabled = false; return toast('Foto konnte nicht verarbeitet werden'); }
  }
  const oldName = p.name;
  p.name = name; p.nick = $('#e_nick').value.trim(); p.country = $('#e_country').value;
  if (p.user) {
    p.age = +$('#e_age').value || p.age;
    S.user.name = p.name; S.user.nick = p.nick; S.user.country = p.country; S.user.walkon = $('#e_songname').value.trim();
    S.user.walkonStart = +$('#e_song_start').value || 0;
    if (songPick.e_song) saveWalkon('walkon_c' + SLOT, songPick.e_song).then(() => toast('Walk-on-Song gespeichert'));
    if (data) PHOTOS[ck(id)] = data; else if (editPhoto === null) delete PHOTOS[ck(id)];
  }
  else {
    const age = clamp(Math.round(+$('#e_age').value || p.age), 14, 80);
    if (age !== p.age) { p.age = age; if (p.born) p.born = seasonYear() - age; }
    const before = typeof playerAttrs === 'function' ? playerAttrs(p) : null;
    p.avg = +$('#e_avg').value;
    if (before) { const w = {}; for (const k of ['dbl', 'men', 'kon']) { const el = $('#e_' + k); if (el && (+el.value !== before[k] || k === 'dbl')) w[k] = +el.value; } setAttrs(p, w); }
    if (oldName !== name && S.recs) for (const r of Object.values(S.recs)) if (r && r.id === id) r.n = name;
    if (blob) {
      delete PHOTOS[ck(id)];
      if (!(await faceStore(name, blob))) toast('Für ein Foto braucht der Name Buchstaben von A bis Z');
      else { try { await MEDIA.put('faces:list', FACE_LIST); } catch (e) { toast('Speicher voll – Foto nicht gespeichert'); } }
    } else if (editPhoto === null) { delete PHOTOS[ck(id)]; if (typeof edOwnDelete === 'function') await edOwnDelete(oldName); }
  }
  if (!savePhotos()) toast('Speicher voll – Foto konnte nicht gespeichert werden');
  if (typeof edCropReset === 'function') edCropReset();
  save(); closeModal(); toast('Gespeichert');
  if (EDIT_BACK === 'ed' && typeof renderSquadEditor === 'function') renderSquadEditor(); else renderHub();
  EDIT_BACK = null;
}

/* ================= Statistik ================= */
function trophyBannerHTML() {
  const T = S.titles, maj = T.filter(t => t.major).length, wc = T.filter(t => t.type === 'wc').length;
  const best = wc ? 'wc' : maj ? 'matchplay' : 'pc';
  return `<button class="trophy-banner ${T.length ? '' : 'empty'}" onclick="renderTrophies()"><span class="tb-cup">${trophySVG(best, 54)}</span>
    <div><span class="kicker">Trophäenschrank</span><b>${T.length ? T.length + ' Pokal' + (T.length > 1 ? 'e' : '') : 'Noch leer'}</b><small>${T.length ? `${maj} Major${maj === 1 ? '' : 's'}${wc ? ` · ${wc}× Weltmeister` : ''}` : 'Dein erster Titel wartet'}</small></div><i class="tb-go">›</i></button>`;
}
const RES_CLS = r => r === 'Sieger' ? 'gold' : r === 'Finalist' ? 'silver' : r === 'Halbfinale' ? 'bronze' : '';
let STATS_ALL = false;
function hubStats() {
  const sub = SUBTAB.stats;
  const seg = [['season', 'Saison ' + seasonYear()], ['career', 'Karriere'], ['fans', 'Fans']]
    .map(([k, t]) => `<button class="${sub === k ? 'on' : ''}" onclick="SUBTAB.stats='${k}';renderHub()">${t}</button>`).join('');
  if (sub === 'fans') return `<div class="seg">${seg}</div>${fansStatsHTML()}`;
  const C = sub === 'career' ? S.career : seasonStatsObj(), u = U();
  const hist = S.avgHistory.filter(x => sub === 'career' || x.s === S.season).slice(-40);
  const rkTxt = oom(u) > 0 ? '#' + rankOf(0) + ' der Welt' : 'ohne Weltrang';
  const subTxt = `${sub === 'career' ? (S.season + 1) + ' Saison' + (S.season ? 's' : '') : 'Saison ' + seasonYear()} · ${C.wins}–${C.matches - C.wins} · ${rkTxt}`;
  let h = `<div class="seg">${seg}</div>` + avgHeroHTML(u, subTxt, C, hist, '3-Dart-Average', 'Noch keine Matches gespielt');
  h += trophyBannerHTML();
  if (!C.matches) h += `<div class="st-empty">${ic('target', 26)}<div><b>Noch keine Matches</b><small>Spiel dein erstes Turnier – hier erscheinen dann Average, Checkout-Quote, 180er und Rekorde.</small></div><button class="btn primary sm" onclick="TAB='home';renderHub()">Los</button></div>`;
  else h += x01CardsHTML(C);
  if (C.matches && typeof statsTilesHTML === 'function') h += statsTilesHTML(sub, C);
  if (C.simM) h += `<p class="hint">${C.simM} simulierte${C.simM === 1 ? 's' : ''} Match${C.simM === 1 ? '' : 'es'} – zählen für Bilanz und Rangliste, nicht für Average, Checkout & Co.</p>`;
  if (hist.length > 1) { const best = Math.max(...hist.map(x => x.a)); h += `<div class="sec">Average-Verlauf</div><div class="card chartcard"><div class="cc-h"><span>Letzte ${hist.length} Matches</span><b>Bestes ${f1(best)}</b></div>${avgChart(hist)}</div>`; }
  const rh = (S.rankHist || []).filter(x => sub === 'career' || x.y === seasonYear());
  if (rh.length > 1) h += `<div class="sec">Weltranglisten-Verlauf</div><div class="card chartcard">${rankChart(rh)}</div>`;
  if (C.matches) h += dblStatsHTML(C);
  if (typeof heatSectionHTML === 'function' && C.seg) h += heatSectionHTML(C.seg);
  const hsAll = S.history.filter(x => sub === 'career' || x.season === S.season), hs = hsAll.slice(0, STATS_ALL ? 50 : 8);
  if (hsAll.length && typeof resultTilesHTML === 'function') h += resultTilesHTML(hsAll);
  h += `<div class="sec">Turnierergebnisse</div><div class="list reslist">${hs.length ? hs.map(x => `<div class="li"><div class="kw">KW<b>${x.kw ?? ''}</b></div><i class="bar t-${tierCls(x.type)}"></i><div class="nmc"><b>${esc(x.name)}</b><small>${x.year || ''}${x.prize ? ' · ' + money(x.prize) : ''}</small></div><span class="resb ${RES_CLS(x.res)}">${esc(x.res)}</span></div>`).join('') : '<div class="li mut small">Noch keine Turniere gespielt.</div>'}</div>`;
  if (hsAll.length > 8) h += `<button class="btn block ghost sm" style="margin-top:8px" onclick="STATS_ALL=!STATS_ALL;renderHub()">${STATS_ALL ? 'Weniger anzeigen' : `Alle ${Math.min(50, hsAll.length)} Ergebnisse anzeigen`}</button>`;
  if (S.titles.length) h += `<div class="sec">Titel (${S.titles.length})</div><div class="titlegrid">${S.titles.map(t => `<div class="${t.major ? 'maj' : ''}">${trophySVG(t.type, 46)}<b>${esc(t.name)}</b><small>${t.year || ''}${t.major ? ' · Major' : ''}</small></div>`).join('')}</div>`;
  if (S.seasonSummaries?.length && sub === 'career') {
    h += `<div class="sec">Saisons</div><div class="list">${S.seasonSummaries.map((s, i) => `<div class="li ${s.review ? 'click' : ''}" ${s.review ? `onclick="showReview(${i})"` : ''}><div class="kw">${s.year || s.season}</div><div class="nmc"><b>Platz ${s.rank}</b><small>${s.titles} Titel · ${s.record || ''}${s.review ? ' · Rückblick ansehen' : ''}</small></div><div class="val">${shortMoney(s.earnings)}</div></div>`).join('')}</div>`;
  }
  return h;
}
function rankChart(rh) {
  const W = 320, H = 130, pad = 26;
  const vals = rh.map(x => x.r);
  const best = Math.min(...vals), worst = Math.max(...vals);
  const lo = Math.max(1, best - 2), hi = worst + 2;
  const X = i => pad + i * (W - pad - 6) / Math.max(1, rh.length - 1);
  const Y = r => 10 + (r - lo) / Math.max(1, hi - lo) * (H - 28);
  const pts = rh.map((x, i) => `${X(i).toFixed(1)},${Y(x.r).toFixed(1)}`).join(' ');
  const yearMarks = rh.map((x, i) => i > 0 && x.y !== rh[i - 1].y ? `<line x1="${X(i)}" x2="${X(i)}" y1="6" y2="${H - 14}" stroke="var(--line)" stroke-dasharray="3 3"/><text x="${X(i) + 3}" y="${H - 2}" fill="var(--mut)" font-size="9">${x.y}</text>` : '').join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${yearMarks}
    <text x="0" y="${Y(lo) + 4}" fill="var(--mut)" font-size="10">#${lo}</text><text x="0" y="${Y(hi) + 4}" fill="var(--mut)" font-size="10">#${hi}</text>
    <polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${X(rh.length - 1)}" cy="${Y(rh[rh.length - 1].r)}" r="3.5" fill="var(--accent)"/></svg>
    <div class="legend"><span>Bester Platz #${best}</span><span>Aktuell #${rh[rh.length - 1].r}</span></div>`;
}
// Doppel- und Triple-Statistik (aus der Einzeldart-Eingabe)
function dblStatsHTML(C) {
  const dd = C && C.dd ? Object.entries(C.dd).filter(([, v]) => v[0] > 0) : [];
  const sc = (C && C.sc) || [0, 0, 0];
  if (!dd.length && !sc[0]) return `<div class="sec">Doppel & Triple</div><p class="hint">Wird erfasst, wenn du im Match auf „Einzeldarts“ umschaltest. Daraus entstehen deine Trefferquote pro Doppel, deine Lieblingsdoppel und persönliche Checkout-Wege.</p>`;
  const rated = dd.filter(([, v]) => v[0] >= 8).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0]);
  const fav = rated[0];
  const label = n => n == 25 ? 'Bull' : 'D' + n;
  const att = dd.reduce((a, [, v]) => a + v[0], 0), hit = dd.reduce((a, [, v]) => a + v[1], 0);
  return `<div class="sec">Doppel & Triple</div>
    <div class="statline"><div><b>${pct(hit, att)}</b><span>Doppelquote</span></div><div><b>${fav ? label(fav[0]) : '–'}</b><span>Lieblingsdoppel</span></div>
      <div><b>${sc[0] ? pct(sc[1], sc[0]) : '–'}</b><span>Triple-Quote</span></div><div><b>${sc[0] ? pct(sc[2], sc[0]) : '–'}</b><span>T20-Quote</span></div></div>
    <div class="dblgrid">${dd.sort((a, b) => +a[0] - +b[0]).map(([n, v]) => `<div class="${fav && fav[0] === n ? 'fav' : ''}"><b>${label(n)}</b><span>${v[1]}/${v[0]}</span><i style="width:${Math.round(v[1] / v[0] * 100)}%"></i></div>`).join('')}</div>
    <p class="hint">Ab 30 Würfen auf Doppel schlägt dir das Spiel Checkout-Wege über deine stärksten Doppel vor (gelb markiert im Match).</p>`;
}
function ringGauge(v, max = 110, color = 'var(--accent)') {
  const r = 30, c = 2 * Math.PI * r, f = clamp(v / max, 0, 1);
  return `<svg width="76" height="76" viewBox="0 0 78 78"><circle cx="39" cy="39" r="${r}" fill="none" stroke="var(--line)" stroke-width="7"/>
    <circle cx="39" cy="39" r="${r}" fill="none" stroke="${color}" stroke-width="7" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 39 39)"/></svg>`;
}
function avgChart(hist) {
  const W = 320, H = 130, pad = 22;
  const vals = hist.map(x => x.a);
  const mn = Math.floor(Math.min(...vals) / 10) * 10, mx = Math.ceil(Math.max(...vals) / 10) * 10 || 10;
  const X = i => pad + i * (W - pad - 6) / (hist.length - 1);
  const Y = v => H - 16 - (v - mn) / Math.max(1, mx - mn) * (H - 28);
  const pts = hist.map((x, i) => `${X(i).toFixed(1)},${Y(x.a).toFixed(1)}`);
  const dots = hist.map((x, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(x.a).toFixed(1)}" r="2.8" fill="${x.w ? 'var(--green)' : 'var(--accent)'}"/>`).join('');
  const area = `${X(0).toFixed(1)},${H - 16} ${pts.join(' ')} ${X(hist.length - 1).toFixed(1)},${H - 16}`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="avgArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3d2e" stop-opacity=".28"/><stop offset="1" stop-color="#ff3d2e" stop-opacity="0"/></linearGradient></defs>
    <polygon points="${area}" fill="url(#avgArea)"/>
    <line x1="${pad}" x2="${W}" y1="${Y(mx)}" y2="${Y(mx)}" stroke="var(--line)"/><line x1="${pad}" x2="${W}" y1="${Y(mn)}" y2="${Y(mn)}" stroke="var(--line)"/>
    <text x="0" y="${Y(mx) + 4}" fill="var(--mut)" font-size="10">${mx}</text><text x="0" y="${Y(mn) + 4}" fill="var(--mut)" font-size="10">${mn}</text>
    <polyline points="${pts.join(' ')}" fill="none" stroke="var(--txt)" stroke-width="1.6" stroke-linejoin="round"/>${dots}</svg>
    <div class="legend"><span><i class="dot" style="background:var(--green)"></i>Sieg</span><span><i class="dot" style="background:var(--accent)"></i>Niederlage</span></div>`;
}

/* ================= Mehr ================= */
let MORE_TAB = 'ach';
function achieveHTML() {
  const got = ACHIEVEMENTS.filter(a => S.achievements[a.id]).length, n = ACHIEVEMENTS.length;
  const L = [...ACHIEVEMENTS].sort((a, b) => (S.achievements[b.id] ? 1 : 0) - (S.achievements[a.id] ? 1 : 0));
  return `<div class="ach-hero"><div><span class="kicker">Erfolge</span><b>${got}<small> / ${n}</small></b></div><div class="ach-bar"><i style="width:${Math.round(got / Math.max(1, n) * 100)}%"></i></div><small>${got === n ? 'Alles geschafft – Respekt!' : `Noch ${n - got} zu holen`}</small></div>
    <div class="achgrid">${L.map(a => { const on = !!S.achievements[a.id]; return `<div class="achb ${on ? 'on' : ''}"><i>${on ? ic('trophy', 15) : ic('lock', 13)}</i><b>${esc(a.t)}</b><small>${esc(a.d)}</small></div>`; }).join('')}</div>`;
}
function hubMore() {
  const got = ACHIEVEMENTS.filter(a => S.achievements[a.id]).length;
  const st = S.settings;
  const hasWorld = typeof tvMoreHTML === 'function';
  const tiles = [['ach', 'trophy', 'Erfolge', `${got} / ${ACHIEVEMENTS.length}`], ['money', 'card', 'Finanzen', shortMoney(S.money)],
    ...(hasWorld ? [['world', 'star', 'Darts-Welt', 'Kurier · Rekorde · HoF']] : []),
    ['squad', 'users', 'Mods', S.mod ? S.mod.name : 'Spieler & Fotos'], ['news', 'feed', 'Nachrichten', 'Alle Meldungen'], ['save', 'sliders', 'Einstellungen', `Platz ${SLOT} · ${(diffInfo(st.diff) ? diffLabel(st.diff) : 'Dynamisch').split(' – ')[0]}`]];
  if (!tiles.some(t => t[0] === MORE_TAB)) MORE_TAB = 'ach';
  let h = `<div class="more-tiles">${tiles.map(([k, i, t, sub]) => `<button class="${MORE_TAB === k ? 'on' : ''}" onclick="MORE_TAB='${k}';renderHub()"><span class="sti">${ic(i, 18)}</span><b>${t}</b><small>${esc(String(sub))}</small></button>`).join('')}</div><div class="set-body">`;
  if (MORE_TAB === 'ach') h += (S.scenario && typeof scnHomeHTML === 'function' ? `<div class="sec nomt">Szenario</div>${scnHomeHTML()}<div class="sec">Erfolge</div>` : '') + achieveHTML();
  else if (MORE_TAB === 'money') h += financeHTML();
  else if (MORE_TAB === 'world') h += tvMoreHTML() + (typeof legacyHTML === 'function' ? legacyHTML() : '');
  else if (MORE_TAB === 'news') h += `<div class="sec nomt">Alle Nachrichten</div><div class="list news">${newsList(150)}</div>`;
  else if (MORE_TAB === 'squad') {
    const act = activePlayers().filter(p => !p.user), withF = typeof edHasPhoto === 'function' ? act.filter(edHasPhoto).length : 0;
    h += sgGroup('Spieler', [
      sgLink('edit', 'c-gold', 'Spieler-Editor', `Namen, Nationen, Stärken und Fotos · ${withF} von ${act.length} mit Foto`, 'renderSquadEditor()'),
      typeof facesDialog === 'function' ? sgLink('photo', 'c-purple', 'Fotos & Logos', FACE_LIST.length ? `${FACE_LIST.length === 1 ? '1 eigenes Foto' : FACE_LIST.length + ' eigene Fotos'} auf diesem Gerät` : 'viele Bilder auf einmal laden', 'facesDialog()') : ''])
    + sgGroup('Mods', [
      sgLink('users', 'c-blue', 'Mods', `${esc(modCareerLabel())}${MODS.length ? ' · ' + MODS.length + ' installiert' : ''}`, "renderMods('hub')"),
      sgLink('ul', 'c-green', 'Als Mod speichern', 'diesen Kader mit Fotos als Datei teilen', 'modExportDialog()'),
      window.PRIVATE_ROSTER ? sgLink('dl', 'c-gray', 'Echte Spieler laden', 'aus der privaten Datei auf diesem Gerät', 'importPrivateRoster()') : ''],
      'Ein Mod bringt eigene Spieler, Fotos und Turniernamen mit. Deine Karriere, Titel und Statistiken bleiben beim Wechsel erhalten.');
  }
  else {
    const dOn = d => st.diff === d[0];
    h += `<div class="sgrp"><div class="sg-h">CPU-Schwierigkeit</div><div class="diff-grid">${DIFFS.map(d => `<button class="${dOn(d) ? 'on' : ''}" onclick="S.settings.diff='${d[0]}';save();renderHub()">${diffTileText(d)}</button>`).join('')}
        ${!diffInfo(st.diff) ? `<button class="on"><b>Alt</b><small>${esc(st.diff)}</small></button>` : ''}</div>
      <p class="sg-foot"><b>${esc(diffLabel(st.diff))}.</b> Formate (301/501, Legs, Sets) legst du vor jedem Turnier fest. Caller, Sounds und Doppel-Erfassung stellst du im Hauptmenü unter Profil ein.</p></div>`
      + sgGroup(`Spielstand ${SLOT}`, [
        sgLink('ul', 'c-green', 'Spielstand exportieren', 'als Datei sichern', 'exportSave()'),
        sgLink('dl', 'c-blue', 'Spielstand importieren', 'in diesen Platz laden', "$('#imp').click()"),
        sgLink('trash', 'c-red', 'Spielstand löschen', 'mit Sicherheitsabfrage', `askDeleteSlot(${SLOT})`, '', 'danger')])
      + `<input id="imp" type="file" accept=".json,application/json" class="hidden" onchange="importSave(this.files[0])">`;
  }
  return h + '</div>';
}
function financeHTML() {
  const y = seasonYear(), cur = ledgerSum(y);
  const L = (S.ledger || []).slice(0, 25);
  return `<div class="money-hero"><span class="kicker">Kontostand</span><b class="${S.money < 0 ? 'redt' : ''}">${money(S.money)}</b>
      <div class="mh-row"><div><b class="green">+${shortMoney(cur.inc)}</b><span>Einnahmen ${y}</span></div><div><b class="redt">−${shortMoney(-cur.out)}</b><span>Ausgaben ${y}</span></div><div><b class="gold">${shortMoney(S.earnings)}</b><span>Preisgeld gesamt</span></div></div></div>
    <div class="sec">Buchungen</div>
    <div class="list">${L.length ? L.map(x => `<div class="li"><div class="kw">KW<b>${x.kw}</b></div><div class="nmc"><b>${esc(x.what)}</b><small>${x.y}</small></div><div class="val ${x.amt > 0 ? 'green' : 'redt'}">${x.amt > 0 ? '+' : '−'}${money(Math.abs(x.amt))}</div></div>`).join('') : '<div class="li mut small">Noch keine Buchungen.</div>'}</div>
    <label>Wohnort (Startpunkt deiner Reisen)</label><select onchange="S.user.home=this.value;save();renderHub()">${homeOpts(homeCity())}</select>
    <p class="hint">Flüge bzw. Fahrten und Hotels richten sich nach der Entfernung von deinem Wohnort. Zwei Turniere hintereinander am selben Ort zählen als eine Reise. Liga und Masters zahlt der Veranstalter.</p>`;
}
function downloadJSON(obj, name) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportSave() {
  const photos = Object.fromEntries(Object.entries(PHOTOS).filter(([k]) => k.startsWith('c' + SLOT + '_')).map(([k, v]) => [k.split('_')[1], v]));
  downloadJSON({ ...S, _photos: photos }, `darts-karriere-${seasonYear()}.json`);
}
function importSave(file) {
  if (!file) return;
  if (S && S.hardcore) return toast('Hardcore-Modus: Alte Spielstände können nicht geladen werden');
  file.text().then(t => {
    try {
      const d = JSON.parse(t);
      if (!d.players || !d.calendar) throw new Error();
      const ph = d._photos; delete d._photos;
      S = d; upgradeSave(); upgradeV3(); upgradeV4();
      if (ph) { for (const [k, v] of Object.entries(ph)) PHOTOS[ck(k)] = v; savePhotos(); }
      save(); toast('Spielstand geladen'); TAB = 'home'; renderHub();
    } catch (e) { toast('Ungültige Datei'); }
  });
}
function exportRoster() { downloadJSON(rosterExport(), 'darts-kader.json'); }
// Kaderdatei übernehmen. Sind schon Spieler aus der Datei in der Karriere (neuere Fassung derselben
// Datei), wird nur ergänzt (mergeRoster) – sonst wie beim Karrierestart alle Namen nach der Rangliste.
let ROSTER_IN = null;
const rosterKey = n => typeof faceKey === 'function' ? faceKey(n) : String(n || '').toLowerCase();
function confirmRoster(r) {
  ROSTER_IN = r;
  const names = new Set(S.players.map(p => rosterKey(p.name)));
  const have = r.list.filter(x => x && x.name && names.has(rosterKey(x.name))).length;
  if (have < 10) {
    const ai = activePlayers().filter(p => !p.user).sort((a, b) => oom(b) - oom(a) || b.avg - a.avg), n = Math.min(r.list.length, ai.length);
    // Ein Mod ersetzt die ganze Welt: Wer danach nicht mehr im Kader steht, bekommt einen erfundenen Namen (modAfterApply)
    const keys = new Set(r.list.map(x => rosterKey(x && x.name)));
    const lose = r.mod ? ai.slice(n).filter(p => !isGenName(p.name) && !keys.has(rosterKey(p.name))).length : 0, res = r.reserve ? r.reserve.length : 0;
    return modal(`<span class="kicker">${r.mod ? 'Mod übernehmen' : 'Kader übernehmen'}</span><h2>${r.mod ? `„${esc(r.mod.name)}“ übernehmen?` : `${n} Spieler übernehmen?`}</h2>
      <p>Die besten ${n} Spieler der Tour bekommen Namen, Nationen und Stärken ${r.mod ? 'aus dem Mod' : 'aus der Datei'} – samt ihren bisherigen Ergebnissen.${res ? (res === 1 ? ' 1 Talent kommt später als Nachwuchs dazu.' : ` ${res} Talente kommen nach und nach als Nachwuchs dazu.`) : ''}${lose ? ` ${lose === 1 ? '1 weiterer Spieler' : lose + ' weitere Spieler'} mit echtem oder eigenem Namen ${lose === 1 ? 'bekommt einen erfundenen Namen' : 'bekommen erfundene Namen'}.` : ''}</p>
      <p class="mut small">Deine Karriere, Rangliste, Titel und Statistiken bleiben.${r.mod ? ' Turniernamen und Fotos kommen aus dem Mod.' : ''}</p>
      <div class="stack-btns"><button class="btn primary block" onclick="closeModal();rosterReplace()">${ic('users', 16)} Übernehmen</button>
      <button class="btn ghost block" onclick="ROSTER_IN=null;closeModal()">Abbrechen</button></div>`);
  }
  const gen = activePlayers().filter(p => !p.user && isGenName(p.name)).length;
  const queued = new Set((S.reserve || []).map(x => rosterKey(x && x.name)));
  const add = Math.min(r.list.length - have, gen), res = (r.reserve || []).filter(x => x && x.name && !names.has(rosterKey(x.name)) && !queued.has(rosterKey(x.name))).length;
  modal(`<span class="kicker">${r.mod ? 'Mod „' + esc(r.mod.name) + '“' : 'Kader aktualisieren'}</span><h2>${add ? `${add} Spieler ergänzen?` : res ? 'Nachwuchs übernehmen?' : 'Schon alle dabei'}</h2>
    <p>${have} Spieler aus dieser Datei sind schon in deiner Karriere.${add ? ` ${add} weitere übernehmen die Plätze von Spielern, die das Spiel erfunden hat – mit deren bisherigen Ergebnissen.` : ''}${res ? (res === 1 ? ' Dazu kommt 1 Talent später als Nachwuchs auf die Tour.' : ` Dazu kommen ${res} Talente nach und nach als Nachwuchs auf die Tour.`) : ''}</p>
    <p class="mut small">Deine Karriere, Rangliste, Titel und Statistiken bleiben. Echte und von dir umbenannte Spieler werden nicht angetastet.</p>
    <div class="stack-btns">${add || res || (r.mod && !(S.mod && S.mod.id === r.mod.id)) ? `<button class="btn primary block" onclick="rosterMerge()">${ic('users', 16)} ${add ? `${add} Spieler ergänzen` : res ? 'Nachwuchs übernehmen' : 'Mod verwenden'}</button>` : ''}
    <button class="btn block" onclick="rosterReplaceTap(this)">Alle Namen neu vergeben</button>
    <button class="btn ghost block" onclick="closeModal()">Abbrechen</button></div>`);
}
function rosterNames(r) {
  if (r.mod) { S.eventNames = r.events || null; S.sponsorNames = r.sponsors || null; S.mod = r.mod; } // ein Mod bringt seine eigene Welt mit
  else { if (r.events) S.eventNames = r.events; if (r.sponsors) S.sponsorNames = r.sponsors; }
  S.realNames = true;
}
// Nach dem Übernehmen zurück zur Mods-Seite, falls sie offen war
function rosterBack() { if (document.querySelector('.page.mods') && typeof renderMods === 'function') renderMods(); else renderHub(); }
function rosterMerge() {
  const r = ROSTER_IN; ROSTER_IN = null; closeModal(); if (!r) return;
  const m = mergeRoster(r.list, r.reserve);
  rosterNames(r); save();
  if (r.mod && typeof modAfterApply === 'function') modAfterApply(r, false);
  const keys = new Set(r.list.map(x => rosterKey(x && x.name)));
  const noFace = typeof faceUrl === 'function' ? activePlayers().filter(p => !p.user && keys.has(rosterKey(p.name)) && !faceUrl(p.name)).length : 0;
  toast(m.added ? `${m.added} Spieler ergänzt${noFace > 5 ? `<small>${noFace} noch ohne Foto – im Spieler-Editor ergänzen</small>` : ''}` : r.mod ? `Mod „${esc(r.mod.name)}“ aktiv` : 'Nachwuchs übernommen');
  rosterBack();
}
function rosterReplaceTap(b) {
  if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Wirklich? Namen und Titellisten werden neu vergeben'; return; }
  closeModal(); rosterReplace();
}
function rosterReplace() {
  const r = ROSTER_IN; ROSTER_IN = null; if (!r) return;
  rosterNames(r);
  const n = applyRoster(r.list, r.history);
  if (r.reserve || r.mod) S.reserve = (r.reserve || []).slice();
  if (r.mod && typeof modAfterApply === 'function') modAfterApply(r, true);
  save(); toast(r.mod ? `Mod „${esc(r.mod.name)}“ übernommen<small>${n} Spieler mit neuen Namen</small>` : `${n} Spieler übernommen`); rosterBack();
}
function importPrivateRoster() {
  if (!window.PRIVATE_ROSTER) return toast('Private Kaderdatei nicht gefunden');
  confirmRoster(parseRosterFull(window.PRIVATE_ROSTER));
}
function importRosterFile(f) {
  if (!f) return;
  f.text().then(t => { let r; try { r = parseRosterFull(JSON.parse(t)); } catch (e) { return toast('Ungültige Kaderdatei'); } confirmRoster(r); });
}

/* ================= Turnier-Bildschirm ================= */
let tourViewRound = null;
function tourHead(T) {
  const ev = S.calendar[T.evIdx];
  return `<header class="pagehead sticky"><button class="iconbtn" onclick="renderHub()">${ic('back')}</button>${emblem(T.type, 36, ev)}
    <div class="t"><span class="kicker">${esc(tierName(T.type))} · KW ${ev.kw}${ev.city ? ' · ' + esc(ev.city) : ''}</span><b>${esc(T.name)}</b></div>
    <button class="iconbtn" onclick="tourSetup(false)" title="Format">${ic('edit', 18)}</button></header>`;
}
function renderTour() {
  const T = S.activeTour;
  if (!T) { if (lastTourResult) return renderTourResult(); return renderHub(); }
  if (T.stage === 'qual') {
    show(tourHead(T) + `<main class="content">
      <div class="hero t-${tierCls(T.type)}"><div class="hero-top"><span class="tag">Qualifikation</span><span>${fmtText((T.ucfg && T.ucfg.fmt.q) || qualFmt())} · ${(T.ucfg && T.ucfg.start) || 501}</span></div>
      ${vsCard(0, T.qualOpp)}
      <button class="btn primary block lg" onclick="startTourMatch()">Zum Match</button>${typeof simButtonsHTML === 'function' ? simButtonsHTML() : ''}</div>
      <p class="hint center">Mit einem Sieg bist du im Hauptfeld.</p></main>`);
    return;
  }
  if (!T.drawn && !T.done) return renderDraw(T);
  if (T.stage === 'wcup') return renderWcup(T);
  if (T.stage === 'groups') return renderGroups(T);
  autoAdvance(T);
  if (T.done) { finishTour(T, false); lastTourResult = T; save(); return renderTourResult(); }
  const opp = userOpponent(T);
  let top = '';
  if (opp != null) {
    const fmt = userRoundFmt(T, T.round);
    top = `<div class="hero t-${tierCls(T.type)}"><div class="hero-top"><span class="tag">${roundName(T.rounds, T.round)}</span><span>${(T.ucfg && T.ucfg.start) || 501} · ${fmtText(fmt)}${fmt.sets ? ' · Set = FT 3 Legs' : ''}</span></div>
      ${vsCard(0, opp, T)}
      <button class="btn primary block lg" onclick="startTourMatch()">Zum Match</button>${typeof simButtonsHTML === 'function' ? simButtonsHTML() : ''}</div>`;
  } else if (T.userOut || !T.userIn) {
    top = `<div class="card"><b>${T.userIn ? (T.userGroupOut ? 'In der Gruppenphase ausgeschieden.' : 'Ausgeschieden – ' + roundName(T.rounds, T.elim[0])) : 'Du nimmst nicht teil.'}</b>
      <button class="btn primary block" style="margin-top:12px" onclick="finishRest()">Turnier zu Ende simulieren</button></div>`;
  }
  const inPath = T.userIn && T.res[0] && T.res[0].some(x => x && (x.a === 0 || x.b === 0));
  const canFocus = inPath && !T.userOut && T.rounds - T.round >= 3;
  const rv = tourViewRound === 'tree' ? 'tree' : tourViewRound === 'final' ? 'final' : tourViewRound === 'path' && inPath ? 'path' : tourViewRound == null && inPath ? 'path' : tourViewRound != null && tourViewRound !== 'path' && tourViewRound <= T.round ? tourViewRound : T.round;
  const chips = (inPath ? `<button class="chip ${rv === 'path' ? 'on' : ''}" onclick="tourViewRound='path';renderTour()">Mein Weg</button>` : '') + (canFocus ? `<button class="chip ${rv === 'tree' ? 'on' : ''}" onclick="tourViewRound='tree';renderTour()">Mein Baum</button>` : '') + `<button class="chip ${rv === 'final' || (rv === 'tree' && !canFocus) ? 'on' : ''}" onclick="tourViewRound='final';renderTour()">${canFocus ? 'Endrunde' : 'Turnierbaum'}</button>` + (T.groups ? `<button class="chip ${rv === 0 ? 'on' : ''}" onclick="tourViewRound=0;renderTour()">Gruppen</button>` : '')
    + T.res.map((_, i) => `<button class="chip ${rv === i + 1 ? 'on' : ''}" onclick="tourViewRound=${i + 1};renderTour()">${roundName(T.rounds, i + 1)}</button>`).join('');
  const body = rv === 'path' ? pathHTML(T) : rv === 'tree' ? bracketHTML(T, canFocus) : rv === 'final' ? bracketHTML(T, false) : rv === 0 && T.groups ? groupTablesHTML(T, T.groupTabs) : `<div class="list">${(T.res[rv - 1] || []).filter(x => !(x.bye && x.w == null)).map(matchRow).join('')}</div>`;
  show(tourHead(T) + `<main class="content">${top}<div class="sec">Turnier</div><div class="chips">${chips}</div>${body}</main>`);
}
function renderGroups(T) {
  const opp = userOpponent(T);
  let top = '';
  if (opp != null) {
    top = `<div class="hero t-${tierCls(T.type)}"><div class="hero-top"><span class="tag">Gruppe ${'ABCD'[T.gm[T.pending].g]} · Spieltag ${T.md}</span><span>${fmtText(groupFmt(true))}</span></div>
      ${vsCard(0, opp, T)}<button class="btn primary block lg" onclick="startTourMatch()">Zum Match</button>${typeof simButtonsHTML === 'function' ? simButtonsHTML() : ''}</div>`;
  } else {
    top = `<div class="card"><b>Spieltag ${T.md} von 3 ist gespielt.</b><button class="btn primary block" style="margin-top:12px" onclick="nextMatchday()">${T.md < 3 ? 'Nächster Spieltag' : 'K.-o.-Runde auslosen'}</button></div>`;
  }
  show(tourHead(T) + `<main class="content">${top}<div class="sec">Gruppen · die Top 2 kommen weiter</div>${groupTablesHTML(T)}</main>`);
}
function nextMatchday() {
  const T = S.activeTour;
  const K = groupAdvance(T);
  save();
  if (K !== T && K.userGroupOut) toast('In der Gruppenphase ausgeschieden');
  tourViewRound = null; renderTour();
}
function groupTablesHTML(T, tabs) {
  return [0, 1, 2, 3].map(g => {
    const t = tabs ? tabs[g] : groupTable(T, g);
    return `<div class="list table grp"><div class="li thead2"><div class="rk">${'ABCD'[g]}</div><div class="nmc">Gruppe ${'ABCD'[g]}</div><div class="avgc">S–N</div><div class="avgc">Legs</div><div class="val">Pkt</div></div>
      ${t.map((r, i) => `<div class="li ${r.id === 0 ? 'me' : ''} ${i === 1 ? 'cut' : ''}"><div class="rk">${i + 1}</div><div class="nmc"><b>${pname(r.id)}</b></div><div class="avgc">${r.w}–${r.l}</div><div class="avgc">${r.lf - r.la > 0 ? '+' : ''}${r.lf - r.la}</div><div class="val">${r.p}</div></div>`).join('')}</div>`;
  }).join('');
}
// Paarung k in Runde r – gespielt, oder aus den Siegern der Vorrunde vorausberechnet
function bkMatch(T, r, k) {
  const x = T.res[r - 1] && T.res[r - 1][k];
  if (x) return x;
  if (r <= 1 || (T.type === 'open' && r > T.round)) return { a: null, b: null, tbd: true };
  const fa = bkMatch(T, r - 1, 2 * k), fb = bkMatch(T, r - 1, 2 * k + 1);
  return { a: fa.w ?? null, b: fb.w ?? null, proj: true, fa, fb };
}
function bkLosers(T) { const L = new Set(); T.res.forEach(R_ => (R_ || []).forEach(x => { if (x && x.w != null && !x.bye) L.add(x.w === x.a ? x.b : x.a); })); return L; }
// Wer kann aus diesem Viertel/Achtel noch kommen?
function bkAlive(T, r, k, losers) {
  const n = Math.pow(2, r - 1), out = [];
  for (let m = k * n; m < (k + 1) * n; m++) { const x = T.res[0] && T.res[0][m]; if (!x) continue; [x.a, x.b].forEach(id => { if (id != null && id !== 0 && !losers.has(id)) out.push(id); }); }
  return out.sort((a, b) => (rankOf(a) || 999) - (rankOf(b) || 999));
}
function bkName(id, T) {
  if (id == null) return '';
  const p = P(id); if (!p) return 'Freilos';
  const sd = T.seeds && T.seeds[id] && T.seeds[id] <= (T.nseeds || 0) ? `<i class="sd">${T.seeds[id]}</i>` : '';
  return `<span class="fl">${flagOf(p.country)}</span><span class="nm">${esc(id === 0 ? p.name.split(' ')[0] : p.name.split(' ').slice(-1)[0])}</span>${sd}`;
}
function bracketHTML(T, focus) {
  // focus: nur dein Teil des Baums ab der aktuellen Runde (8 Paarungen breit)
  const k0 = focus && T.res[T.round - 1] ? T.res[T.round - 1].findIndex(x => x && (x.a === 0 || x.b === 0)) : -1;
  const useFocus = k0 >= 0 && T.rounds - T.round >= 3;
  const from = useFocus ? T.round : Math.max(1, T.rounds - 3), blk = useFocus ? k0 >> 3 : 0;
  const feedTxt = f => f && (f.a != null || f.b != null) ? [f.a, f.b].filter(v => v != null).map(id => P(id) ? esc(P(id).name.split(' ').slice(-1)[0]) : '').join(' / ') : '';
  const box = (x, live) => {
    const me = x.a === 0 || x.b === 0;
    const line = (id, sc, win, feed) => `<div class="bk-p ${win ? 'w' : ''} ${x.w != null && !win && id != null ? 'l' : ''} ${id === 0 ? 'me' : ''}">${id != null ? bkName(id, T) : `<span class="nm tbd">${feed ? feed : 'offen'}</span>`}<b>${sc ?? ''}</b></div>`;
    return `<div class="bk-m ${me ? 'me' : ''} ${live ? 'live' : ''} ${x.proj || x.tbd ? 'proj' : ''}">${line(x.a, x.bye ? '' : x.sa, x.w != null && x.w === x.a, feedTxt(x.fa))}${line(x.b, x.bye ? '' : x.sb, x.w != null && x.w === x.b, feedTxt(x.fb))}</div>`;
  };
  const cols = [];
  const upto = useFocus ? from + 3 : T.rounds;
  for (let r = from; r <= upto; r++) {
    const n = T.size / Math.pow(2, r), last = r === upto, ms = [];
    const w = useFocus ? 8 >> (r - from) : n, k1 = useFocus ? blk * w : 0;
    for (let k = k1; k < k1 + w; k++) { const x = bkMatch(T, r, k); ms.push(box(x, r === T.round && x.user && x.w == null)); }
    let inner = '';
    if (last) inner = `<div class="bk-pair solo">${ms[0]}</div>`;
    else for (let k = 0; k < ms.length; k += 2) inner += `<div class="bk-pair">${ms[k]}${ms[k + 1] || ''}</div>`;
    cols.push(`<div class="bk-col ${r === T.round ? 'cur' : ''} ${last ? 'fin' : ''}"><div class="bk-h">${roundName(T.rounds, r)}</div><div class="bk-list">${inner}</div></div>`);
  }
  if (useFocus) return `<div class="bracket2">${cols.join('')}<div class="bk-col champ"><div class="bk-h">Danach</div><div class="bk-list"><div class="bk-pair solo"><div class="bk-cup next">${ic('trophy', 20)}<b>${roundName(T.rounds, upto + 1)}</b><small>bis zum Titel noch ${T.rounds - upto} Runde${T.rounds - upto > 1 ? 'n' : ''}</small></div></div></div></div></div><p class="hint">Dein Teil des Turnierbaums ab ${roundName(T.rounds, from)}. Die Endrunde siehst du unter „Endrunde“.</p>`;
  const w = T.winner != null ? P(T.winner) : null;
  cols.push(`<div class="bk-col champ"><div class="bk-h">Sieger</div><div class="bk-list"><div class="bk-pair solo"><div class="bk-cup">${ic('trophy', 22)}<b>${w ? esc(w.name) : '?'}</b></div></div></div></div>`);
  return `<div class="bracket2">${cols.join('')}</div>${from > 1 ? '<p class="hint">Gezeigt werden die letzten vier Runden – frühere Runden über die Auswahl oben. Wischen zum Blättern.</p>' : ''}`;
}
// Mein Weg: jede Runde deines Turniers – geschafft, jetzt dran, wer noch kommen kann
function pathHTML(T) {
  const k0 = T.res[0] ? T.res[0].findIndex(x => x && (x.a === 0 || x.b === 0)) : -1;
  if (k0 < 0) return '<p class="hint">Du bist in diesem Turnier nicht im Hauptfeld.</p>';
  const losers = bkLosers(T), steps = [], prize = EV[T.type].prize || [];
  let out = false;
  for (let r = 1; r <= T.rounds; r++) {
    const k = k0 >> (r - 1), x = bkMatch(T, r, k), opp = x.a === 0 ? x.b : x.b === 0 ? x.a : null;
    const rn = roundName(T.rounds, r);
    if (out) { steps.push(`<div class="wp-step gone"><i class="wp-dot"></i><div class="wp-r">${rn}</div></div>`); continue; }
    if (x.w != null && (x.a === 0 || x.b === 0)) {
      const won = x.w === 0, sc = x.a === 0 ? `${x.sa}–${x.sb}` : `${x.sb}–${x.sa}`;
      steps.push(`<div class="wp-step ${won ? 'won' : 'lost'}"><i class="wp-dot">${won ? ic('check', 12) : ic('close', 12)}</i><div class="wp-r">${rn}</div>
        <div class="wp-c">${opp != null ? avatar(P(opp), 34) : ''}<div class="nmc"><b>${opp != null ? pname(opp) : 'Freilos'}</b><small>${x.bye ? 'Freilos' : (won ? 'Gewonnen ' : 'Verloren ') + sc}</small></div></div></div>`);
      if (!won) out = true;
      continue;
    }
    if (x.user && x.w == null) {
      steps.push(`<div class="wp-step now"><i class="wp-dot"></i><div class="wp-r">${rn} · jetzt</div>
        <div class="wp-c">${avatar(P(opp), 40)}<div class="nmc"><b>${pname(opp)}</b><small>${rankOf(opp) ? '#' + rankOf(opp) + ' der Welt' : 'Amateur'} · Ø ${f1(displayAvg(P(opp)))}</small></div><button class="btn primary sm" onclick="startTourMatch()">Spielen</button></div></div>`);
      continue;
    }
    // Zukunft: direkte Zuführung bekannt oder mögliche Gegner aus dem anderen Ast
    const sib = k ^ 1, fe = r > 1 ? bkMatch(T, r - 1, sib) : null;
    let body;
    if (T.type === 'open' && r > T.round) body = '<small>Wird nach jeder Runde neu ausgelost.</small>';
    else if (fe && fe.w != null) body = `<div class="wp-c">${avatar(P(fe.w), 30)}<div class="nmc"><b>${pname(fe.w)}</b><small>steht schon fest</small></div></div>`;
    else if (fe && fe.a != null && fe.b != null) body = `<div class="wp-c wp-duo">${[fe.a, fe.b].filter(v => v != null).map(id => `<div class="wp-o">${avatar(P(id), 28)}<b>${pname(id)}</b>${rankOf(id) ? `<small>#${rankOf(id)}</small>` : ''}</div>`).join('<em>oder</em>')}</div>`;
    else {
      const al = bkAlive(T, r - 1, sib, losers);
      body = al.length ? `<small>Noch ${al.length} im Rennen · stärkster: ${pname(al[0])}${rankOf(al[0]) ? ' (#' + rankOf(al[0]) + ')' : ''}</small>` : '<small>offen</small>';
    }
    steps.push(`<div class="wp-step next"><i class="wp-dot"></i><div class="wp-r">${rn}${prize[T.rounds - r + 1] ? ` · ab ${shortMoney(prize[T.rounds - r + 1])}` : ''}</div>${body}</div>`);
  }
  if (!out) steps.push(`<div class="wp-step cup ${T.winner === 0 ? 'won' : ''}"><i class="wp-dot">${ic('trophy', 12)}</i><div class="wp-r">Titel${prize[0] ? ' · ' + shortMoney(prize[0]) : ''}</div></div>`);
  return `<div class="wpath">${steps.join('')}</div>`;
}
function vsCard(a, b, T) {
  const pa = P(a), pb = P(b);
  const h = S.h2h[b];
  const seed = id => T && T.seeds && T.seeds[id] && T.seeds[id] <= (T.nseeds || 0) ? ` <span class="seed">${T.seeds[id]}</span>` : '';
  const sa = seasonAvg(pb);
  return `<div class="vs-card"><div>${avatar(pa, 72)}<div class="n">${esc(pa.name)}${seed(a)}</div><div class="k"><span class="fl">${flagOf(pa.country)}</span> Form-Ø ${f1(displayAvg(pa))}</div></div>
    <div class="vs">vs</div>
    <div onclick="showProfile(${b})" style="cursor:pointer">${avatar(pb, 72)}<div class="n">${esc(pb.name)}${seed(b)}</div><div class="k">${pb.nick ? '„' + esc(pb.nick) + '“<br>' : ''}<span class="fl">${flagOf(pb.country)}</span> ${rankOf(b) ? "#" + rankOf(b) : "Amateur"} · Ø ${f1(sa ? sa * diffFactor() : displayAvg(pb))}</div></div></div>
    <p class="vs-foot">${h ? `Bilanz gegen ${esc(pb.name.split(' ').slice(-1)[0])}: ${h.w}:${h.l}` : 'Erstes Duell'}${pb.recent && pb.recent.length ? ` · Form: ${pb.recent.slice(0, 5).map(r => r.r).join(' ')}` : ''}</p>
    ${(() => { const r = rivalOf(b), ls = storyLines(b, T); return (r && r.ann ? `<div class="rival-tag">${heatLabel(r.heat)}</div>` : '') + (ls.length ? `<div class="story">${ls.map(l => `<span>${esc(l)}</span>`).join('')}</div>` : ''); })()}`;
}
function matchRow(x) {
  if (x.user && x.w == null) return `<div class="match-row me"><div class="a">${pname(x.a)}</div><div class="sc">–</div><div>${pname(x.b)}</div></div>`;
  if (x.bye) return `<div class="match-row"><div class="a w">${pname(x.w)}</div><div class="sc bye">Freilos</div><div class="l"></div></div>`;
  const aw = x.w === x.a;
  const sc = v => x.user ? f1(v) : f1(v * diffFactor());
  return `<div class="match-row ${x.a === 0 || x.b === 0 ? 'me' : ''}"><div class="a ${aw ? 'w' : 'l'}">${pname(x.a)}<small>Ø ${sc(x.aa)}</small></div>
    <div class="sc">${x.sa}–${x.sb}</div><div class="${aw ? 'l' : 'w'}">${pname(x.b)}<small>Ø ${sc(x.ab)}</small></div></div>`;
}
function qualFmt() { return { legs: Math.max(2, Math.round(6 * lengthFactor())), sets: 0 }; }
function finishRest() {
  let T = S.activeTour;
  T = runTourToEnd(T);
  finishTour(T, false);
  lastTourResult = T;
  save();
  renderTourResult();
}
function renderTourResult() {
  const T = lastTourResult; lastTourResult = null;
  if (!T) return renderHub();
  const ev = S.calendar[T.evIdx];
  if (T.stage === 'wcup') {
    const won = T.winner === T.userTeam, Wt = T.teams[T.winner];
    const mine = S.history.find(x => x.season === S.season && x.name === T.name);
    if (won && typeof champStageHTML === 'function') {
      show(`<div class="result won champ">${champStageHTML()}
        <span class="ch-kick">${ic('trophy', 14)} Champion</span>
        <span class="kicker">${esc(tierName('wcup'))} · KW ${ev.kw} · ${seasonYear()}</span><h1 class="ch-title">${esc(T.name)}</h1>
        <div class="ch-who"><span class="fl ch-flag">${flagOf(Wt.c)}</span><div><b>${Wt.p.map(id => esc(P(id).user ? U().name : P(id).name)).join(' & ')}</b><small>Ihr gewinnt den ${esc(evName('wcup', 'Nations Cup'))}</small></div></div>
        ${mine ? `<div class="statline"><div><b>${esc(mine.res)}</b><span>Euer Ergebnis</span></div><div><b data-count="${mine.prize}" data-fmt="money" data-delay="1000">${money(mine.prize)}</b><span>Dein Anteil</span></div></div>` : ''}
        <button class="btn primary block lg" onclick="TAB='home';renderHub()">Weiter</button></div>`);
      setTimeout(confetti, 800);
      return flushAchievements();
    }
    show(`<div class="result ${won ? 'won' : ''}"><span class="kicker">${esc(tierName('wcup'))} · KW ${ev.kw} · ${seasonYear()}</span><h1>${esc(T.name)}</h1>
      <div class="result-av"><span class="fl" style="font-size:96px">${flagOf(Wt.c)}</span></div>
      <div class="winner-n">${won ? 'Ihr gewinnt den ' + esc(evName('wcup', 'Nations Cup')) : esc(teamName(T, T.winner))}</div>
      <p class="mut">${Wt.p.map(id => esc(P(id).user ? U().name : P(id).name)).join(' & ')}</p>
      ${mine ? `<div class="statline"><div><b>${esc(mine.res)}</b><span>Euer Ergebnis</span></div><div><b>${money(mine.prize)}</b><span>Dein Anteil</span></div></div>` : ''}
      <button class="btn primary block lg" onclick="TAB='home';renderHub()">Weiter</button></div>`);
    if (won) confetti();
    return flushAchievements();
  }
  const mine = S.history.find(x => x.season === S.season && x.name === T.name);
  const won = T.winner === 0;
  const W = P(T.winner);
  const qsHTML = T.type === 'qs' && !U().card ? `<p>Deine Q-School-Punkte: <b>${S.qsPts[0] || 0}</b><br><span class="mut small">Tagessieger bekommen sofort eine Tour Card, nach Tag 3 zusätzlich die besten 4 der Punkteliste.</span></p>` : '';
  if (won && typeof champStageHTML === 'function') {
    // Turniersieg: Pokal-Zeremonie statt schlichter Seite
    show(`<div class="result won champ">${champStageHTML()}
      <span class="ch-kick">${ic('trophy', 14)} Champion</span>
      <span class="kicker">${esc(tierName(T.type))} · KW ${ev.kw} · ${seasonYear()}</span>
      <h1 class="ch-title">${esc(T.name)}</h1>
      <div class="ch-who">${avatar(W, 46, 'ringgold')}<div><b>${esc(W.name)}</b><small>Du gewinnst das Turnier</small></div></div>
      ${ev.final ? `<p class="mut ch-final">Finale: ${esc(ev.final)}</p>` : ''}
      ${qsHTML}
      ${mine ? `<div class="statline"><div><b>${esc(mine.res)}</b><span>Dein Ergebnis</span></div><div><b data-count="${mine.prize}" data-fmt="money" data-delay="1000">${money(mine.prize)}</b><span>Preisgeld</span></div></div>` : ''}
      <button class="btn primary block lg" onclick="TAB='home';renderHub()">Weiter</button></div>`);
    speak(`And the winner of the ${T.name.replace(/·/g, '')} is ${U().name}!`); setTimeout(confetti, 800);
    return flushAchievements();
  }
  show(`<div class="result ${won ? 'won' : ''}">
    <span class="kicker">${esc(tierName(T.type))} · KW ${ev.kw} · ${seasonYear()}</span>
    <h1>${esc(T.name)}</h1>
    <div class="result-av">${avatar(W, 120, 'ringgold')}</div>
    <div class="winner-n">${won ? 'Du gewinnst das Turnier' : esc(W.name)}</div>
    <p class="mut">${won ? '' : 'gewinnt das Turnier · '}Finale ${esc(ev.final || '')}</p>
    ${qsHTML}
    ${mine ? `<div class="statline"><div><b>${esc(mine.res)}</b><span>Dein Ergebnis</span></div><div><b>${money(mine.prize)}</b><span>Preisgeld</span></div></div>` : ''}
    <button class="btn primary block lg" onclick="TAB='home';renderHub()">Weiter</button></div>`);
  if (won) { speak(`And the winner of the ${T.name.replace(/·/g, '')} is ${U().name}!`); confetti(); }
  flushAchievements();
}
function confetti() {
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;inset:0;z-index:80;pointer-events:none';
  c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c);
  const x = c.getContext('2d');
  const ps = Array.from({ length: 120 }, () => ({ x: Math.random() * c.width, y: -Math.random() * c.height, vx: (Math.random() - .5) * 2.5, vy: 2 + Math.random() * 3.5, r: Math.random() * 6.28, col: ['#e5332a', '#ece9e2', '#d9a93b', '#2f8a5b'][Math.floor(Math.random() * 4)] }));
  let f = 0;
  (function loop() {
    x.clearRect(0, 0, c.width, c.height);
    ps.forEach(p => { p.x += p.vx; p.y += p.vy; p.r += 0.08; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.col; x.fillRect(-5, -1.5, 10, 3); x.restore(); });
    if (++f < 220) requestAnimationFrame(loop); else c.remove();
  })();
}
