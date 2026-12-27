/* ============================================================
   DARTS – Über die App
   Version & Neuigkeiten · Fehlerprotokoll · Update-Hinweis ·
   Rettungsmodus · Alle Daten löschen · Installationshinweis ·
   Beschriftungen für VoiceOver
   ============================================================ */

// Version der App. APP_BUILD muss zur Cache-Version in sw.js passen ('dc-v' + APP_BUILD) –
// der Selbsttest (tools/test-career.js) prüft das.
const APP_VERSION = '4.2';
const APP_BUILD = 110;

const CHANGELOG = [
  { v: '4.2', t: 'Mods & Spieler-Editor', items: [
    'Ring-Kameras starten zuverlässig: Im Match, in Cricket, den Partyspielen und im Training gehen sie jetzt von selbst an. Klappt es nicht, bleibt der Grund stehen (zum Beispiel „Ein anderes Programm benutzt die Kameras“), und sobald sie frei sind, geht es von selbst weiter. Fehlt eine Kamera, spielst du mit den anderen und sie kommt später dazu. Die Kamera-Einrichtung bleibt am PC, auch wenn du am Handy weitergespielt hast',
    'Ring-Kameras: Fehlt beim Ziehen ein Dart, steht jetzt „Nur 2 Darts gesehen“ in der Leiste (Match, Cricket, Partyspiele, Training). Ein Tipp darauf holt die Aufnahme zurück, die erkannten Darts stehen wieder da, du trägst nur den fehlenden nach',
    'Ring-Kameras mit neuer Erkennung: Alle Kameras suchen jeden Dart jetzt gemeinsam im Raum. Dicht beieinander steckende, verdeckte und angestoßene Darts werden erkannt, Ziehen wird nicht mehr als Wurf gezählt, Abpraller lösen nichts aus, und die Ausrichtung stellt sich beim Start selbst nach. Ist ein Dart unsicher, steht ein Fragezeichen dabei und die andere Möglichkeit ist einen Tipp entfernt.',
    'Ring-Kameras an echten Kameras verbessert: Das Board wird jetzt auch bei dünnen Ringen, dicken Drähten und steckenden Darts gefunden, Bildrauschen blockiert die Erkennung nicht mehr, belegte oder fehlende Kameras werden genau gemeldet, und die Seite öffnet am PC direkt die Ring-Kameras',
    'Live zuschauen per Link: im Match-Menü die Übertragung starten und den Link teilen – Freunde sehen Spielstand, Averages, Checkout-Wege und mit Kamera die Darts am Board live im Browser, ohne App und ohne Konto',
    'Freundesliga online: eine Saison mit Tabelle für bis zu 8 Freunde – Liga gründen, Code teilen, jeder spielt gegen jeden als Fernduell (X01 oder Cricket, auf Wunsch mit Rückrunde), Ergebnisse tragen sich selbst ein, am Ende Meister-Zeremonie mit Pokal und neue Saison.',
    'Die App gibt es jetzt auch auf Englisch: unter Profil → Sprache oder direkt bei der Anmeldung umschalten – Karriere, Zeitung, Interviews, Mails und alle Spiele sind komplett übersetzt, Zahlen und Daten im englischen Format.',
    'Neues Training „Checkout-Wissen“: 10 Fragen ohne Werfen – welcher erste Dart bei 2 oder 3 Darts in der Hand, welcher Rest verzeiht Fehlwürfe besser, was ist checkbar (Bogey-Zahlen) – jede Antwort mit Erklärung. Neu in Statistik → Analyse: „Unter Druck“ zeigt, wie du bei Matchdarts, im Entscheidungs-Leg, wenn der Gegner auf Finish steht, nach seiner starken Aufnahme und nach 30 Minuten Spielzeit spielst. Fehlerbericht als Datei (Profil → Über die App) mit den letzten Schritten vor einem Fehler und dem Kamera-Zustand',
    'Kamera überall: Cricket und alle Partyspiele (Killer, Shanghai, Halve-It, Bermuda, Mensch ärgere dich nicht) zählen mit Kamera von selbst – Darts ziehen übernimmt die Aufnahme, antippen korrigiert. Leg-Rückblick nach Kamera-Matches: Aufnahme für Aufnahme jeden Dart an der echten Stelle sehen, bei Finish-Darts mit Abstand zum Doppel in mm (die letzten 5 Matches auch unter Statistik → Trefferbild). Einrichtungs-Assistent für Ring-Kameras: prüft Licht, Schärfe und Auflösung jeder Kamera, kalibriert, richtet aus und lässt dich die 20 per Tipp festlegen. Dein Doppel-Training: aus deiner Streuung die schwächsten Doppel mit Ziel-Tipp (z. B. 4 mm zu weit innen)',
    'Kamera im Alltag: Die Aufnahme zählt, sobald du die Darts ziehst – vorher jeden Dart antippen und auf dem Board korrigieren, herausfallende Darts werden als Bounce-out erkannt. Trainings mit Kamera (Around the Clock, Doppel, Bob\'s 27, Scoring, Checkout, 121, Catch 40 und mehr) zählen von selbst. Neue Streuung in Millimetern in der Statistik (wie weit deine Darts neben dem Ziel landen, mit Tendenz). Im Fernduell siehst du die Darts deines Gegners an der echten Stelle, wenn er mit Kamera spielt. „Testpaket speichern“ legt die letzten Kamerabilder als Datei ab. Spielstände werden im Gerätespeicher gepackt (etwa 10× kleiner)',
    'Ring-Kameras (Beta, am PC): Kamera-Ringe mit drei USB-Kameras (selbst gedruckt oder fertig gekauft) werden direkt unterstützt – jede Kamera kalibriert sich selbst samt Weitwinkel-Verzerrung, die Kameras richten sich am ersten Dart aufeinander aus, und die Treffer werden aus allen Ansichten zusammengerechnet (auch wenn eine Spitze verdeckt ist). Einrichten unter Kamera-Erkennung → Ring-Kameras, im Match über den Kamera-Knopf',
    'Kamera-Erkennung neu gebaut: kalibriert sich selbst (findet das Board, gleicht das Netz an allen Drähten ab und erkennt die 20 über die Lage des Handys), sucht die Spitze im vollen Kamerabild entlang des Darts, gleicht Helligkeit und Weißabgleich aus und fasst Flight und Barrel auch bei schräg steckenden Darts zusammen. Verdeckte Spitzen werden mit „?“ markiert. Am PC erkennt das Handy in voller Qualität und schickt die Treffer – auch im Match (Kamera-Knopf). Das Kamerabild scrollt mit der Seite mit.',
    'Kamera-Erkennung: findet die Dart-Spitze über die Lage der Kamera (der Flight zeigt immer zum Werfer), Schatten zählen nicht mehr als Dart, nur längliche Flächen gelten als Dart, deutlicheres Netz und die erkannte Fläche wird türkis angezeigt. Der PC springt beim Abgleich nicht mehr aus der Kamera-Ansicht.',
    'Kamera-Erkennung genauer: wertet nur den Board-Ausschnitt in höherer Auflösung aus, erkennt auch kleine, weit entfernte Darts ohne große Bewegung, Kalibrierpunkte lassen sich mit Maus oder Finger fein verschieben; Kamerabild schließt sich beim Verlassen der Seite.',
    'Kamera-Erkennung: Handy als Kamera, PC zum Einrichten – am Handy „Handy ist die Kamera“, am PC „Bild vom Handy“, dann am PC kalibrieren und die erkannten Darts live sehen (gleiches Konto, gleiches WLAN). Mehrere schnell geworfene Darts werden einzeln erkannt.',
    'Neu (Beta): Kamera-Erkennung – Handy aufs Stativ, Board einmal kalibrieren, dann erkennt die Kamera deine Darts und trägt sie in die Einzeldart-Eingabe ein. Zu finden unter Profil → Match & Eingabe.',
    'Große Zahlen in den TV-Szenen (180, High Finish, Game Shot) werden am iPhone nicht mehr oben und unten abgeschnitten.',
    'Showreel überarbeitet: zeigt jetzt auch die Karriere (Startseite, Kalender, Weltrangliste), weiche Übergänge, lange Namen passen ganz ins Bild, ohne Web-Adresse am Ende.',
    'Showreel: ca. 30 Sekunden Werbefilm aus den echten Szenen der App (Einlauf, 180er, High Finish, Pokal) – unter Über die App → „Showreel abspielen“ starten und mit der Bildschirmaufnahme filmen.',
    'Neues Design „Showtime“: 180er, High Finishes und Game Shot als große TV-Szenen mit Licht und Funken, Legs und Sets als TV-Tafeln, „Game on“ zum Matchstart. Der Rest zählt herunter, der geworfene Score steigt aus der Zahl auf, Checkout-Wege springen ein. Turniersiege mit Pokal-Zeremonie, Einlauf mit Scheinwerfern, neue Anmeldeseite, gleitende Navigation, Zahlen und Diagramme bauen sich auf.',
    'Englische Spracheingabe am iPhone: Scores, die das iPhone als „1:40“, „1 40“ oder „one 40“ schreibt, werden jetzt richtig als 140 erkannt.',
    'Walk-on-Song endet jetzt mit dem Einlauf (auf dem iPhone lief er bisher bis zum Schluss weiter) und spielt höchstens 40 Sekunden. Spracheingabe auch auf Englisch („one forty“, „ton eighty“, „no score“, „treble twenty“) – umstellen unter Profil → Match & Eingabe.',
    'Konto ist jetzt Pflicht: Beim ersten Start meldest du dich an oder erstellst ein Konto. Abmelden speichert deinen Spielstand im Konto, leert das Gerät und führt zurück zur Anmeldung – beim nächsten Anmelden ist alles wieder da.',
    'Abmelden hält jetzt zuverlässig: Eine übrig gebliebene Sitzung im Browser meldet dich nicht mehr unbemerkt wieder an.',
    'iPhone-App: Konto erstellen und Anmelden blieben auf „Erstelle Konto …“ hängen – behoben. Kommt keine Antwort vom Anmeldedienst, erscheint jetzt eine klare Meldung statt eines hängenden Knopfs.',
    'Leichterer Einstieg für neue Spieler: „Erste Schritte“ auf der Spielen-Seite (erstes Match, Training, Karriere) und „Deine ersten Wochen“ in einer neuen Karriere (erstes Turnier, Postfach, Profi, Rangliste) – jede Aufgabe hakt sich selbst ab. Im ersten Match erklärt ein kurzer Hinweis die Score-Eingabe.',
    'Feinschliff fürs iPhone: Namen in Ranglisten werden nicht mehr mit „…“ abgekürzt (Gesamtwert und Form stehen jetzt in der zweiten Zeile), der Kalender wiederholt die Serie nicht mehr, und bei Schrift „Groß“/„Sehr groß“ brechen Texte sauber um statt abgeschnitten zu werden. Die Caller-Stimme nennt jetzt elevenlabs.io.',
    'Impressum ergänzt (Profil → Über die App), die Datenschutzerklärung nennt jetzt den Verantwortlichen und deine Rechte.',
    'iPhone-App: Anmeldung nur noch mit E-Mail und Passwort (die Google-Anmeldung funktioniert in Apps nicht zuverlässig). Mit Google registriert? Auf der Website unter Profil → Daten „Passwort festlegen“, dann klappt die Anmeldung in der App mit derselben E-Mail – die Spielstände bleiben dieselben.',
    '„Zum nächsten Turnier“ auf der Karriere-Startseite steht wieder in einer Zeile statt auf drei.',
    'Form-Anzeige: Niederlagen (N) sind jetzt rot, Siege (S) bleiben grün.',
    'Das Match passt jetzt immer auf eine Seite – kein Scrollen mehr bis zu „No Score“. Auf kleineren iPhones und mit Notch/Home-Leiste wird die Anzeige automatisch etwas kompakter (gilt für X01, Cricket, 3–4 Spieler und die Großanzeige).',
    'iPhone-App startet schneller: alle Programmteile stecken jetzt in einer Datei. Kleine Knöpfe (Segmente, Chips, „Alle Meldungen“, Namen in der Hall of Fame, Umschalter im Match) sind leichter zu treffen, ohne anders auszusehen. In der Schriftgröße „Sehr groß“ wird der Statistik-Knopf im Profil nicht mehr abgeschnitten, und der Datenschutz-Link beim Anmelden funktioniert auch in der App.',
    'Flüssiger beim Spielen: Nach jeder Aufnahme wird nur noch das laufende Spiel gesichert statt der ganzen Karriere – ein unterbrochenes Match geht trotzdem nicht verloren. Die Online-Bausteine liegen jetzt im Offline-Speicher: schnellerer Start, Hinweis auf der Online-Seite, wenn kein Internet da ist.',
    'Aufgeräumt: Das Design-Stylesheet ist um überholte und doppelte Regeln erleichtert – die App lädt etwas schneller, sieht aber exakt gleich aus.',
    'Mehr Platz: Karrieren und Fotos liegen jetzt im großen Gerätespeicher statt im kleinen Browser-Speicher (ca. 5 MB). Lange Karrieren in allen drei Speicherplätzen sind damit kein Problem mehr. Bestehende Spielstände ziehen beim ersten Start automatisch um.',
    'Schneller und sicherer: Der Online-Abgleich lädt während eines Spiels nicht mehr ständig hoch, sondern erst danach. Ein Stand von einem anderen Gerät wird nur übernommen, wenn er komplett passt – sonst bleibt alles wie es war. Die Weltrangliste öffnet etwa dreimal so schnell.',
    'Fernduell wie ein normales Match: X01 mit Sätzen, Legs und Double-In oder Cricket – gleiche Anzeige, Statistik und Caller, Revanche mit einem Tipp. Freunde jetzt mit Freundschaftsanfrage zum Annehmen oder Ablehnen.',
    'Online: Freunde per Code, Bestenliste (Average, Form, 180er, Finish, Karriere, Duelle) und Fernduell – jeder an seinem eigenen Board, Stand live auf beiden Handys mit Caller. Karriere: eigene Saisonziele (sicher, ehrgeizig, verrückt) und Gerüchte im Ticker, die sich bewahrheiten oder auch nicht.',
    'Konto: Anmeldung gleich beim Start, Spielstände werden komplett automatisch im Hintergrund gespeichert und geladen – ohne Nachfragen.',
    'Konto: mit E-Mail oder Google anmelden – Spielstände gleichen sich automatisch zwischen iPhone, PC und Website ab (Profil → Daten). Passwort vergessen und Konto löschen inklusive.',
    'Profi-Reiter aufgeräumt: Kacheln für Coach, Trainingslager, Ausrüstung, Sponsoren, Lebensstil, Vision, Rivalen, Zeitleiste und Rekorde',
    'Match: TV-Zeile unter der Anzeigetafel (Leg-Average, Checkout-Chancen, Kommentar) statt Einblendungen, Stimmung in der Halle',
    'Druck-Momente: Matchdarts, Matchdart gegen dich und Entscheidungsleg werden angezeigt',
    'Rivalen-Seite: Erzrivale mit Bilanz, Sprüchen, Presse-Auftritt und Revanche-Bonus',
    'Abschiedssaison mit Gala und Hall of Fame, neue Seite „Rekorde“ mit deinen Bestwerten',
    'Austragungsort im Match, Pokale in der Zeitleiste',
    'Statistik: Turnier-Bilanz, Bilanz nach Gegnerstärke und Leg-Quote als Kacheln',
    'Kurze Tour für neue Spieler (auch im Karriere-Menü)',
    'Match: Restpunkte am iPhone nicht mehr oben abgeschnitten, Legs-Anzeige größer, keine Dartboard-Einblendung mehr',
    'Deine Ausrüstung im Match: Walk-on mit Trikot und Darts, Trikotfarben auf der Anzeigetafel, deine Darts im Trefferbild',
    'Jeder Profi hat jetzt eigene Darts und ein eigenes Trikot – im Profil, beim Walk-on und als „Was die Top 10 spielen“',
    'Fan-Shop: deine Dart-Sets und Trikots verkaufen sich, mit Bestseller-Liste auf der Marken-Seite',
    'Lebensstil: Wohnung bis Villa, Auto bis Tourbus und Extras mit kleinen Effekten auf Training, Krisen, Presse und Popularität',
    'Karriere-Zeitleiste: Titel, Ranglisten-Meilensteine, Coaches, Ausrüstung und Lebensstil auf einen Blick',
    'Profi: Dart-Schrank – bis zu 12 eigene Dart-Sets sammeln, wechseln, umbauen und verkaufen',
    'Dart-Editor mit Reitern: Gewicht, Länge, Durchmesser, Wolfram, Form, Grip-Muster, -Zone und -Tiefe, Beschichtung oder eigene Farbe, Oberfläche, Farb-Akzent, Gravur, Spitze, Schaft (Länge, Material, Drehkopf) und Flights (Form, Muster, Farben, Stärke) – mit Vorlagen und Werten fürs Wurfgefühl. Der Wolfram-Anteil bestimmt deinen Vorteil',
    'Kleiderschrank: mehrere eigene Bühnen-Trikots mit 15 Mustern, Seitenstreifen, fünf Kragen, kurzen oder langen Ärmeln, Logo in Position und Größe, Brust-Schriftzug, Flagge am Ärmel, Rückenname und -nummer in drei Schriften. Das getragene Trikot gibt deiner Marke die Farben',
    'Profi: Coaches und Manager wechseln – alle paar Wochen stellen sich neue Kandidaten mit eigenen Stärken vor',
    'Eigene Marke: auffälliger Einstieg im Profi-Reiter und neu gestaltete Seite mit Wappen, Marken-Stufe, Einnahmen nach Quellen und Merch-Leiter',
    'Mods: eigene Spieler, Fotos, Turniernamen, Sponsoren und Siegerlisten in einer Datei – installieren, teilen und jederzeit wechseln. Zu finden im Karriere-Menü und in der Karriere unter Mehr → Mods',
    'Spieler-Editor: Namen, Nationen, Stärken, Werte und Fotos aller Spieler ändern, mit Suche und Filter „Ohne Foto“',
    'Fotos aus der Mediathek wählen und mit zwei Fingern zuschneiden',
    'Als Mod speichern: dein Kader samt Fotos als Datei zum Weitergeben – oder als Excel-Tabelle zum Bearbeiten am PC',
    'Neue Karriere direkt mit einem Mod starten; zurück zu erfundenen Spielern geht jederzeit',
    'Checkout-Wege wie bei den Profis, z. B. 75 → T17 D12 statt 25 Bull – bei Dart-für-Dart-Eingabe passend zu den übrigen Darts. Persönliche Wege (★) erst mit genug Würfen und nie übers Bull',
    'Neues Partyspiel „Mensch ärgere dich nicht“: alle zählen hoch bis genau 301 (oder 201/501) – wer genau auf dem Stand eines Gegners landet, schickt ihn zurück auf 0. Gespielt wird auf einem Spielbrett wie beim Klassiker: jeder Spieler mit Foto in seiner Ecke, die Figuren hüpfen Feld für Feld, und wer rausfliegt, landet im hohen Bogen wieder im Haus. Mit Bots, Double-Out-Option und Hinweisen auf Brett und Tastatur',
    'Partyspiele mit vielen Spielern: die Tastatur bleibt am Handy immer im Bild, nur die Spielerliste scrollt',
    'Turniernamen aus dem Mod jetzt überall: Liga-Tabelle, Kalender, Turnierkarten, Serien-Tabellen, Ehrentafel, Erfolge und Trophäenschrank',
    'Behoben: Bei Nationen wie Spanien oder Dänemark bekamen erfundene Spieler keinen richtigen Namen',
    'Behoben: Gesperrte Pokale im Trophäenschrank standen auf dem iPhone verschoben oder fehlten',
    'Behoben: Der Weltrang auf der Spielerkarte war am iPhone oben abgeschnitten, dreistellige Plätze passten auf dem Startbildschirm nicht in die Box',
    'Behoben: Am iPhone verwischte iOS 26 den Namen und die Titel ganz oben – die Kopfleisten sitzen jetzt etwas tiefer, die Weltrang-Zahl ragt nicht mehr in die Beschriftung',
  ] },
  { v: '4.1', t: 'Kader ergänzen', items: [
    'Neuere Kaderdatei in eine laufende Karriere laden: „Spieler ergänzen“ ersetzt nur die vom Spiel erfundenen Spieler – deine Karriere, Titel und Statistiken bleiben',
    'Fotos & Logos zeigt, wie viele Spieler deiner Karriere ein Foto haben, und sagt, was fehlt',
    'Foto-Import robuster: Der Bildschirm bleibt dabei an, und ein Abbruch verliert keine Fotos mehr',
  ] },
  { v: '4.0', t: 'Fertig für den Alltag', items: [
    'Über die App unter Profil: Version, Datenschutz, Lizenzen und Fehlerprotokoll',
    'Hinweis, sobald eine neue Version bereitsteht – ein Tipp lädt sie',
    'Fehlerschutz: Fehler werden mitgeschrieben, bei Startproblemen hilft ein Rettungsmodus mit Sicherungsdatei',
    'Startbild beim Öffnen statt weißem Blitz – bei neu zum Home-Bildschirm hinzugefügter App. Vorher eine Sicherungsdatei erstellen: Beim Löschen der App löscht das iPhone ihre Daten.',
    '„Alle Daten löschen“, falls du ganz neu anfangen willst',
    'Bessere Bedienung mit VoiceOver, Einführung auf den neuesten Stand gebracht',
  ] },
  { t: 'Langzeit-Test über 25 Saisons', items: [
    'Die Gegner werden über die Jahre nicht mehr immer stärker – das Feld bleibt so stark wie zum Karrierestart',
  ] },
  { t: 'Fehlerjagd', items: [
    'Fertige Spiele zeigen nach dem Wiederöffnen ihr Ergebnis',
    'Trainings zählen nur einmal, Rückgängig nach Spielende gesperrt',
    'Neun-Darter und bestes Leg nur bei 501',
    'Schnellerer Start bei schlechtem Netz',
  ] },
  { t: 'Spiel-Bildschirm neu', items: ['Leg-Punkte in der Spielstand-Leiste, Eingabe als Konsole, „Am Oche“ bei Bot-Würfen, Spielende als TV-Statistik-Duell'] },
  { t: 'Training neu', items: ['Übungen als Kacheln mit Rekord, Tagesplan mit Fortschrittsring, Ergebnis-Karte mit Rekord-Jubel'] },
  { t: 'Match-Setup neu', items: ['Spielart als Kacheln, „VS“-Kopf, Spieler als Karten, feste Start-Leiste'] },
  { t: 'Menü & Einstellungen neu', items: ['Einstellungen in Gruppen mit Symbolen, Farbschema mit Vorschau'] },
  { t: 'Kalender & Tabellen neu', items: ['Nächstes Turnier oben, Filter und Monate, sechs klare Tabellen-Reiter'] },
];

const isNative = () => !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
// Zusatzmodule der iPhone-App (Capacitor-Plugins) – im Browser immer null
const nativePlugin = name => (isNative() && window.Capacitor.Plugins && window.Capacitor.Plugins[name]) || null;
// Uhrzeit und Akku oben in heller Schrift auf dunklem Grund und umgekehrt
function nativeStatusBar(light) {
  const sb = nativePlugin('StatusBar');
  if (sb) Promise.resolve(sb.setStyle({ style: light ? 'LIGHT' : 'DARK' })).catch(() => { });
}
if (isNative()) { nativeStatusBar(document.documentElement.dataset.theme === 'light'); document.documentElement.classList.add('native'); }
// Datenschutzerklärung als eigene Seite – der App Store verlangt sie als Webadresse und in der App.
// In der iPhone-App liegt sie nicht im Paket, dort öffnet Safari die Webfassung.
const PRIVACY_WEB = 'https://davidhinterleitner1-source.github.io/darts/datenschutz.html';
const privacyURL = () => isNative() || location.protocol === 'file:' ? PRIVACY_WEB : 'datenschutz.html';
const imprintURL = () => privacyURL().replace('datenschutz.html', 'impressum.html');
const abEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------------- Spur: die letzten Schritte (Bildschirme, Fenster, Meldungen, Kamera) ----------------
   Nur im Speicher; bei einem Fehler werden die letzten 12 Schritte mit ins Protokoll geschrieben. */
const TRAIL = [];
function trail(k, t) { TRAIL.push([Date.now(), k, String(t || '').slice(0, 90)]); if (TRAIL.length > 80) TRAIL.shift(); }
const trailLine = ([t, k, x]) => `${new Date(t).toTimeString().slice(0, 8)} ${k}: ${x}`;
/* ---------------- Fehlerprotokoll ---------------- */
// index.html fängt Fehler schon vor dem Laden der Skripte ab (window.ERRQ) und reicht sie hierher weiter
const ERR_KEY = 'dc_errlog';
function errLogRead() { try { return JSON.parse(localStorage.getItem(ERR_KEY) || '[]') || []; } catch (e) { return []; } }
function onAppError(x) {
  if (!x || !x.m) return;
  // Rauschen ausfiltern: Ton darf erst nach dem ersten Antippen starten, abgebrochene Ladevorgänge, Netzwerk weg
  if (/NotAllowedError|AbortError|ResizeObserver|play\(\)|operation was aborted|Load failed|NetworkError|Failed to fetch|cancelled|canceled/i.test(x.m)) return;
  const L = errLogRead();
  const where = (typeof NAV !== 'undefined' ? NAV : '') + (typeof NAV !== 'undefined' && NAV === 'career' && typeof TAB !== 'undefined' ? '/' + TAB : '')
    + (typeof AM !== 'undefined' && AM ? ' (Match)' : '');
  // derselbe Fehler kurz hintereinander zählt nur einmal
  if (L[0] && L[0].m === String(x.m).slice(0, 300) && Date.now() - L[0].t < 5000) { L[0].n = (L[0].n || 1) + 1; }
  else L.unshift({ t: x.t || Date.now(), m: String(x.m).slice(0, 300), s: String(x.s || '').slice(0, 120), w: where, v: APP_VERSION + '/' + APP_BUILD, tr: TRAIL.slice(-12).map(trailLine) });
  if (L.length > 30) L.length = 30;
  try { localStorage.setItem(ERR_KEY, JSON.stringify(L)); } catch (e) { }
  // echte Abstürze einmal pro Minute melden – ohne Panik, der Spielstand ist gespeichert
  if (x.kind === 'error' && typeof toast === 'function' && Date.now() - (onAppError.last || 0) > 60000) {
    onAppError.last = Date.now();
    toast('Da ist etwas schiefgelaufen – dein Spielstand ist sicher.<small>Details: Profil → Über die App</small>', 'err');
  }
}
(window.ERRQ || []).splice(0).forEach(onAppError);
function errLogText() {
  return errLogRead().map(e => `${new Date(e.t).toISOString().replace('T', ' ').slice(0, 19)} · v${e.v} · ${e.w || '–'}${e.n ? ' · ' + e.n + '×' : ''}\n${e.m}${e.s ? '\n  @ ' + e.s : ''}${e.tr && e.tr.length ? '\n  davor:\n    ' + e.tr.join('\n    ') : ''}`).join('\n\n');
}
function showErrLog() {
  const L = errLogRead();
  modal(`<span class="kicker">Fehlerprotokoll</span><h2>${L.length ? L.length + (L.length === 1 ? ' Eintrag' : ' Einträge') : 'Alles in Ordnung'}</h2>
    <p class="mut small">${L.length ? 'Fehler, die beim Spielen aufgetreten sind. Wenn dir etwas komisch vorkommt: kopieren und mitschicken.' : 'Bisher ist kein Fehler aufgetreten.'}</p>
    ${L.length ? `<div class="errlog">${L.map(e => `<div class="er"><b>${abEsc(e.m)}</b><small>${abEsc(typeof fmtDT === 'function' ? fmtDT(e.t) : new Date(e.t).toLocaleString())} · ${abEsc(e.w || '–')}${e.n ? ' · ' + e.n + '×' : ''} · v${abEsc(e.v)}${e.s ? '<br>' + abEsc(e.s) : ''}</small></div>`).join('')}</div>` : ''}
    <div class="row">${L.length ? `<button class="btn" onclick="errLogClear()">Leeren</button><button class="btn" onclick="errLogCopy()">Kopieren</button>` : `<button class="btn" onclick="closeModal()">Schließen</button>`}<button class="btn primary" onclick="errReportSave()">${ic('dl', 16)} Bericht</button></div>
    <p class="mut small" style="margin-top:8px">„Bericht“ speichert eine Datei mit Fehlern, den letzten Schritten in der App, Gerät, Speicher und Kamera-Zustand – ohne Spielstände, Fotos oder Kamerabilder.</p>`);
}
// Fehlerbericht als Datei: alles, was man zum Nachvollziehen braucht – aber keine Spielstände, Bilder oder Zugangsdaten
function errReportSave() {
  const st = (typeof APP !== 'undefined' && APP && APP.settings) || {};
  const safe = {}; for (const [k, v] of Object.entries(st)) if (!/cam(Cal|Multi)|token|key|pass|secret|gist|walk|song|photo/i.test(k) && (v == null || typeof v !== 'object')) safe[k] = v;
  let mem = null; try { mem = typeof storageUsage === 'function' ? storageUsage() : null; } catch (e) { }
  const rep = { app: 'darts-fehlerbericht', v: 1, build: APP_BUILD, version: APP_VERSION, at: new Date().toISOString(), geraet: navigator.userAgent, bildschirm: `${screen.width}×${screen.height} @${devicePixelRatio}`, fenster: `${innerWidth}×${innerHeight}`, nativ: isNative(), online: navigator.onLine,
    wo: (typeof NAV !== 'undefined' ? NAV : ''), spiel: { match: !!(typeof AM !== 'undefined' && AM), cricket: !!(typeof CG !== 'undefined' && CG), party: !!(typeof PG !== 'undefined' && PG), training: typeof TR !== 'undefined' && TR ? TR.game : null },
    profile: (typeof APP !== 'undefined' && APP && APP.profiles || []).length, einstellungen: safe, speicher: mem && { gesamt: mem.total, teile: mem.parts && { app: mem.parts.app, fotos: mem.parts.photos, sonst: mem.parts.other } },
    kamera: typeof camDiag === 'function' ? camDiag() : null, fehler: errLogRead(), schritte: TRAIL.map(trailLine) };
  const d = new Date(), p = n => String(n).padStart(2, '0');
  shareFile(`darts-fehlerbericht-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`, JSON.stringify(rep, null, 1), 'Darts – Fehlerbericht', 'application/json');
}
function errLogClear() { try { localStorage.removeItem(ERR_KEY); } catch (e) { } closeModal(); toast('Fehlerprotokoll geleert'); }
async function errLogCopy() {
  const txt = `Darts Career ${APP_VERSION} (${APP_BUILD}) · ${navigator.userAgent}\n\n${errLogText()}`;
  try { await navigator.clipboard.writeText(txt); toast('Fehlerprotokoll kopiert'); }
  catch (e) { try { await navigator.share({ title: 'Darts – Fehlerprotokoll', text: txt }); } catch (_) { toast('Kopieren nicht möglich'); } }
}

/* ---------------- Neuigkeiten ---------------- */
function showWhatsNew() {
  const [cur, ...old] = CHANGELOG, en = typeof LANG !== 'undefined' && LANG === 'en';   // Englisch: nur die neuesten Punkte übersetzt
  modal(`<div class="wn"><span class="kicker">Neu in Version ${cur.v}</span><h2>${cur.t}</h2>
    <ul class="wn-list">${(en ? cur.items.slice(0, 8) : cur.items).map(x => `<li>${ic('check', 15)}<span>${x}</span></li>`).join('')}</ul>
    <div class="sec">Frühere Updates</div>
    <div class="wn-old">${old.map(c => `<div><b>${c.t}</b>${en ? '' : `<span>${c.items.join(' · ')}</span>`}</div>`).join('')}</div>
    <button class="btn primary block" onclick="closeModal()">Weiter</button></div>`);
}
// nach einem Update einmal zeigen – nicht beim allerersten Start und nicht mitten im Spiel
function whatsNewCheck() {
  if (typeof APP === 'undefined' || !APP || !APP.settings) return;
  const st = APP.settings;
  if (st.seenVersion === APP_VERSION) return;
  if (!APP.profiles.length) { st.seenVersion = APP_VERSION; return saveApp(); }
  const busy = (typeof AM !== 'undefined' && AM) || (typeof CG !== 'undefined' && CG) || (typeof PG !== 'undefined' && PG) || (typeof TR !== 'undefined' && TR);
  if (busy) return; // beim nächsten Start
  st.seenVersion = APP_VERSION; saveApp();
  setTimeout(() => { if ($('#modal').classList.contains('hidden')) showWhatsNew(); }, 900);
}

/* ---------------- Über die App ---------------- */
function showAbout() {
  const n = errLogRead().length;
  modal(`<div class="about">
    <div class="ab-hero">${typeof boardSVG === 'function' ? boardSVG(58) : ''}<div><span class="kicker">Über die App</span><h2>Darts Career</h2><small>Version ${APP_VERSION} · Build ${APP_BUILD}${isNative() ? ' · App' : ''}</small></div></div>
    <p class="ab-lead">Zählen, Ansagen, Training und eine komplette Profikarriere – für dein echtes Board. Ohne Werbung, ohne Tracking.</p>
    ${sgGroup('', [
      sgLink('star', 'c-gold', 'Was ist neu', `Version ${APP_VERSION}: ${CHANGELOG[0].t}`, 'showWhatsNew()'),
      sgLink('info', 'c-blue', 'Einführung ansehen', 'Die wichtigsten Funktionen in einer Minute', 'showTutorial()'),
      sgLink('play', 'c-red', 'Showreel abspielen', 'Ca. 40 Sekunden Werbefilm zum Filmen mit der Bildschirmaufnahme', 'showreelStart()'),
      sgLink('clock', n ? 'c-red' : 'c-gray', 'Fehlerprotokoll & Bericht', n ? `${n} ${n === 1 ? 'Eintrag' : 'Einträge'} – als Datei weitergeben` : 'Keine Fehler – Bericht trotzdem möglich (z. B. bei Kamera-Problemen)', 'showErrLog()'),
    ])}
    <div class="ab-sec"><h3>Datenschutz</h3><ul>
      <li><b>Ohne Konto bleibt alles auf deinem Gerät.</b> Profile, Statistiken, Karrieren, Fotos, Walk-on-Songs und eigene Ansagen liegen nur im Speicher dieser App.</li>
      <li><b>Konto (freiwillig):</b> Meldest du dich an, wird eine Kopie deiner Daten bei Google Firebase in Frankfurt gespeichert, damit sie auf all deinen Geräten gleich ist. Nur du kannst sie lesen. Gespeichert werden außerdem deine E-Mail-Adresse und die Anmeldezeiten.</li>
      <li><b>Keine Werbung, kein Tracking.</b></li>
      <li><b>Internet</b> braucht die App nur, um Updates und die Caller-Ansagen zu laden.</li>
      <li><b>Spracheingabe:</b> Tippst du aufs Mikrofon, nutzt die App die Spracherkennung deines Geräts bzw. Browsers. Je nach Gerät verarbeitet der Hersteller (z. B. Apple) die Aufnahme dafür. Die App speichert keine Aufnahmen.</li>
      <li><b>Abgleich über GitHub (freiwillig, ältere Variante):</b> Deine Daten werden mit deinem Passwort verschlüsselt und in einem geheimen Gist deines eigenen GitHub-Kontos abgelegt.</li>
      <li><b>Löschen:</b> „Alle Daten löschen“ unten entfernt alles auf diesem Gerät. Dein Konto samt Online-Daten löschst du unter Daten &amp; Sicherung → Konto löschen.</li>
    </ul><a class="ab-more" href="${privacyURL()}" target="_blank" rel="noopener">Ganze Datenschutzerklärung lesen <i class="ab-arr">${ic('back', 14)}</i></a></div>
    <div class="ab-sec"><h3>Hinweise &amp; Lizenzen</h3><ul>
      <li>Alle mitgelieferten Spieler-, Turnier-, Sponsoren- und Firmennamen sind frei erfunden. Ähnlichkeiten mit echten Personen, Veranstaltungen oder Marken sind nicht beabsichtigt.</li>
      <li>Die App steht in keiner Verbindung zu Darts-Verbänden oder Turnierveranstaltern.</li>
      <li>Caller-Stimme „Harry“: KI-Ansagen erzeugt mit ElevenLabs (elevenlabs.io). Schrift und Flaggen stammen vom System deines Geräts.</li>
    </ul><a class="ab-more" href="${imprintURL()}" target="_blank" rel="noopener">Impressum <i class="ab-arr">${ic('back', 14)}</i></a></div>
    ${sgGroup('', [sgLink('trash', 'c-red', 'Alle Daten löschen', 'Neu anfangen – alles auf diesem Gerät entfernen', 'askWipeAll()')])}
    <button class="btn block" onclick="closeModal()">Schließen</button></div>`);
}

/* ---------------- Alle Daten löschen ---------------- */
function askWipeAll() {
  modal(`<span class="kicker">Neu anfangen</span><h2>Alle Daten löschen?</h2>
    <p>Profile, Statistiken, Trainingsrekorde, alle Karrieren, Fotos, Walk-on-Songs, eigene Ansagen und die automatischen Sicherungen auf diesem Gerät werden gelöscht. Das lässt sich nicht rückgängig machen.</p>
    <p class="mut small">Tipp: Erstelle vorher eine Sicherungsdatei – damit holst du alles zurück.</p>
    <div class="stack-btns"><button class="btn block" onclick="shareBackup()">${ic('ul', 16)} Sicherungsdatei erstellen</button>
    <button class="btn danger block" onclick="wipeTap(this)">Alles löschen</button>
    <button class="btn ghost block" onclick="closeModal()">Abbrechen</button></div>`);
}
function wipeTap(b) {
  if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Wirklich? Nochmal tippen zum Löschen'; return; }
  wipeAll();
}
let WIPING = false;
async function wipeAll() {
  WIPING = true;
  try { if (typeof MEDIA !== 'undefined' && MEDIA.db) MEDIA.db.close(); } catch (e) { }
  try { if (typeof BDB !== 'undefined' && BDB.db) BDB.db.close(); } catch (e) { }
  const del = name => new Promise(res => { try { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch (e) { res(); } setTimeout(res, 1500); });
  try { if (typeof KV !== 'undefined' && KV.db) { KV.db.close(); KV.on = false; } } catch (e) { }
  try { if (typeof CAMPACK !== 'undefined' && CAMPACK.db) { const d = await CAMPACK.db; if (d) d.close(); } } catch (e) { }
  await Promise.all(['dartsBackup', 'dartsMedia', 'dartsStore', 'dartsKamera'].map(del));
  // nur die eigenen Schlüssel – andere Seiten unter derselben Adresse bleiben unberührt
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(darts|dc_)/.test(k)) keys.push(k); }
  keys.forEach(k => localStorage.removeItem(k));
  location.reload();
}

/* ---------------- Rettungsmodus (wenn der Start scheitert) ---------------- */
function rescueScreen(err) {
  const app = document.getElementById('app'); if (!app) return;
  const m = document.getElementById('modal'); if (m) { m.classList.add('hidden'); m.innerHTML = ''; }
  app.innerHTML = `<div class="page rescue">
    <div class="brand">${typeof boardSVG === 'function' ? boardSVG(60) : ''}<div><h1>Darts</h1><span>Rettungsmodus</span></div></div>
    <div class="card"><h2>Die App konnte nicht richtig starten</h2>
      <p class="mut">Deine Daten sind noch da. Sichere sie zuerst als Datei – danach kannst du in Ruhe neu laden.</p>
      <p class="tiny mut">${abEsc(err && err.message || err)}</p></div>
    <button class="btn primary block lg" onclick="rescueExport()">Daten als Datei sichern</button>
    <button class="btn block" onclick="location.reload()">Neu laden</button>
    <button class="btn ghost block" onclick="showErrLog()">Fehlerprotokoll</button></div>`;
}
// Rohsicherung aller App-Schlüssel – funktioniert auch, wenn die Daten nicht mehr lesbar sind.
// Laden über Profil → Daten → Sicherungsdatei laden.
function rescueExport() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(darts|dc_)/.test(k)) data[k] = localStorage.getItem(k); }
  if (typeof kvKeys === 'function') for (const k of kvKeys()) data[k] = kvGet(k);   // Karrieren/Fotos aus dem Gerätespeicher
  const name = 'darts-rettung-' + new Date().toISOString().slice(0, 10) + '.json';
  const blob = new Blob([JSON.stringify({ _type: 'darts-raw', at: Date.now(), data })], { type: 'application/json' });
  let file = null; try { file = new File([blob], name, { type: 'application/json' }); } catch (e) { }
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: 'Darts-Rettungsdatei' }).catch(() => { });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
function applyRawBackup(d) {
  if (!d || d._type !== 'darts-raw' || !d.data) throw new Error('Keine Rettungsdatei');
  for (const [k, v] of Object.entries(d.data)) if (/^(darts|dc_)/.test(k) && typeof v === 'string') kvSet(k, v);
}

/* ---------------- Updates ---------------- */
function swInit() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:' || isNative()) return;
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) { had = true; return; } // erste Installation: nichts zu melden
    // Die Seite lädt online ohnehin die neuesten Dateien – nur melden, wenn die laufende Fassung wirklich älter ist
    caches.keys().then(ks => {
      const newest = Math.max(0, ...ks.map(k => +((/^dc-v(\d+)$/.exec(k) || [])[1] || 0)));
      if (newest > APP_BUILD) updateReady();
    }).catch(() => { });
  });
  navigator.serviceWorker.register('sw.js').then(reg => {
    // Home-Bildschirm-Apps laufen oft tagelang im Hintergrund weiter: beim Zurückkommen nach Updates schauen
    let lastCheck = Date.now();
    const check = () => { if (document.visibilityState === 'visible' && Date.now() - lastCheck > 10 * 60000) { lastCheck = Date.now(); reg.update().catch(() => { }); } };
    document.addEventListener('visibilitychange', check);
    setInterval(check, 30 * 60000);
  }).catch(() => { });
}
function updateReady() {
  if (document.getElementById('updbar')) return;
  const b = document.createElement('div'); b.id = 'updbar'; b.className = 'updbar'; b.setAttribute('role', 'status');
  b.innerHTML = `<span class="ub-ic">${ic('dl', 17)}</span><span class="ub-t"><b>Neue Version bereit</b><small>Dein Spielstand bleibt erhalten</small></span>
    <button class="ub-go" onclick="location.reload()">Laden</button><button class="ub-x" aria-label="Später" onclick="this.parentNode.remove()">${ic('close', 15)}</button>`;
  document.body.appendChild(b);
}

/* ---------------- Installationshinweis (Safari auf dem iPhone) ---------------- */
function installHintHTML() {
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  if (!ios || standalone || isNative() || !APP || APP.settings.installHintOff) return '';
  return `<div class="remind inst"><div><span class="kicker">Als App installieren</span><b>Teilen ${ic('ul', 15)} → „Zum Home-Bildschirm“</b>
    <small>Dann startet Darts im Vollbild, läuft auch offline und deine Daten sind besser geschützt.</small></div>
    <div class="row"><button class="btn sm" onclick="APP.settings.installHintOff=true;saveApp();renderPlay()">Ausblenden</button></div></div>`;
}

/* ---------------- VoiceOver: Knöpfe nur mit Symbol bekommen einen Namen ---------------- */
const IC_LABEL = { menu: 'Menü', close: 'Schließen', back: 'Zurück', plus: 'Hinzufügen', minus: 'Weniger', mic: 'Spracheingabe', expand: 'Großanzeige',
  undo: 'Rückgängig', edit: 'Bearbeiten', trash: 'Löschen', mail: 'Posteingang', feed: 'Social Media', info: 'Info', play: 'Abspielen', sound: 'Ton',
  check: 'Bestätigen', star: 'Favorit', save: 'Speichern', photo: 'Foto', cal: 'Kalender', list: 'Liste', chart: 'Statistik', user: 'Profil', target: 'Ziel',
  trophy: 'Trophäen', bot: 'Bot', users: 'Spieler', grid: 'Ansicht', train: 'Training', up: 'Nach oben', down: 'Nach unten', card: 'Karte', exit: 'Beenden',
  sun: 'Bildschirm wach halten', tv: 'TV', cloud: 'Online-Abgleich', clock: 'Verlauf', dl: 'Laden', ul: 'Teilen', sliders: 'Einstellungen', shrink: 'Verkleinern',
  chev: 'Weiter', more: 'Mehr', home: 'Übersicht', lock: 'Gesperrt', plane: 'Reise' };
let IC_BY_PATH = null;
function a11yLabels(root) {
  if (!root || typeof ICONS === 'undefined') return;
  if (!IC_BY_PATH) { IC_BY_PATH = {}; for (const [k, d] of Object.entries(ICONS)) IC_BY_PATH[d] = k; }
  root.querySelectorAll('button:not([aria-label])').forEach(b => {
    if (b.textContent.trim()) return;
    if (b.title) return b.setAttribute('aria-label', b.title);
    const p = b.querySelector('svg.ic path'), k = p && IC_BY_PATH[p.getAttribute('d')];
    if (k && IC_LABEL[k]) b.setAttribute('aria-label', IC_LABEL[k]);
  });
}
