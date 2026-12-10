# 🎯 Darts Career

Eine Darts-App fürs echte Board: lokale Matches gegen Freunde oder Bots, Trainingsspiele und Statistiken. Dazu gibt es als Extra einen kompletten Karrieremodus.
Technisch ist es eine **installierbare App (PWA)**: Sie bekommt ein eigenes Icon auf dem Home-Bildschirm, startet im Vollbild ohne Browserleiste und läuft auch offline.

## Aufs iPhone bringen

**Variante A – sofort testen (gleiches WLAN):**
1. Am PC im Projektordner: `python -m http.server 8765`
2. Am iPhone in **Safari**: `http://<IP-deines-PCs>:8765` öffnen (die IP findest du mit `ipconfig`).
3. Teilen-Symbol → **„Zum Home-Bildschirm“**. Fertig, das Spiel liegt jetzt als App mit Icon auf dem iPhone.
   *(Offline-Modus gibt es hier nicht, weil iOS dafür HTTPS verlangt.)*

**Variante B – richtig installiert und offline (empfohlen):**
Lade den Ordner bei einem kostenlosen HTTPS-Hoster hoch (z. B. GitHub Pages oder Netlify). Dann in Safari öffnen → „Zum Home-Bildschirm“.
Danach läuft das Spiel komplett offline.
⚠️ Den Ordner `rosters/private-*` **nicht** öffentlich hochladen (steht deshalb in `.gitignore`).

**Variante C – echte iPhone-App / App Store:**
Mit [Capacitor](https://capacitorjs.com) wird derselbe Code zur iOS-App. Im Projekt ist alles vorbereitet (`npm run ios`). Ohne Mac geht es gratis: GitHub baut die App automatisch, du installierst sie mit Sideloadly (alle 7 Tage neu signieren). Das und den Weg in den App Store beschreibt [APP-STORE.md](APP-STORE.md).

## Echte Spieler & Fotos
- `rosters/private-echte-spieler.js` enthält eine **private** Kaderdatei mit echten Spielernamen. Laden kannst du sie beim Erstellen der Karriere (Auswahl „Spieler“) oder in der Karriere unter *Mehr → Mods → Echte Spieler laden*.
  Averages und Alter darin sind grobe Schätzungen. Du kannst sie in der Datei oder direkt im Spiel anpassen.
- **Spieler-Editor:** *Mehr → Mods → Spieler-Editor* (alle Spieler mit Suche) oder in der Rangliste auf einen Spieler tippen → *Bearbeiten*. Dort kannst du Name, Spitzname, Nation, Alter, Stärke, Werte und **Foto** ändern (Foto aus deiner Galerie, mit zwei Fingern zuschneiden, wird nur auf dem Gerät gespeichert). Dein eigenes Profil öffnest du über deinen Avatar oben links.
- Eigene Kader: *Mehr → Mods → Als Mod speichern* (oder im Spieler-Editor *Tabelle für Excel*), die Datei bearbeiten und unter *Mods → Mod installieren* wieder laden. Wie ein Mod aufgebaut ist, steht in [MODS.md](MODS.md).

**Wichtig vor einer Veröffentlichung:** Echte Spielernamen, Fotos, Spitznamen und Turnier- bzw. Verbandsmarken sind nicht lizenziert. Für eine öffentliche Version braucht es entsprechende Lizenzen (Spieler bzw. Management, Veranstalter). Ohne Lizenzen veröffentlichst du nur mit den fiktiven Standardspielern. Spieler können sich ihren eigenen Kader dann selbst als Mod installieren.

## Features
**Spielen**
- X01 (301/501/701, Double Out, optional Double-In) mit 2–4 Spielern: eigene Profile, Gäste und Bots (Stärke frei einstellbar) in beliebiger Mischung
- „Gegen Bot“ mit einem Tipp; der Bot passt sich deinem Average an
- **Ausbullen** vor dem Match: gegen Bots meldest du, wo dein Dart gelandet ist (Bullseye, Single Bull, knapp oder weit daneben), der Bot wirft je nach Stärke – der Nähere beginnt, beide im Bull heißt neu werfen
- Legs oder Sets, Checkout-Wege, Darts aufs Doppel, Rücknahme, Pause, Caller-Sprachausgabe
- **Spracheingabe**: Score ansagen („hundertvierzig“, „Check“, „zurück“) oder einzelne Darts („Triple zwanzig, Doppel acht“) – auch in Cricket und Training
- **Eingabe pro Aufnahme oder Dart für Dart**; mit Einzeldarts gibt es Trefferquote je Doppel, Triple-Quote, Lieblingsdoppel und persönliche Checkout-Wege (★, gleicher Profi-Weg auf ein deutlich sichereres eigenes Doppel)
- **Karriere-Realismus**: Sponsoren passend zum Ranglistenplatz (anfangs Firmen aus der Region), Order of Merit mit allen Spielern, Siegerpodest, Suche, Tour-Card-Grenze und Bewegungen, Pressekonferenz vor der Auslosung
- **Tabellen neu gestaltet**: Talente mit Potenzial-Sternen und Ranglisten-Kurve, Liga-Tabelle mit Abend-Fortschritt und Play-off-Linie, Bestenliste mit Spitzenreiter je Kategorie, Ehrentafel mit Pokal-Karten, Rekordsiegern und Auszeichnungen
- **Spielerwerte (1–20)**: Scoring, Doppel, Mentalität, Konstanz und Erfahrung plus Gesamtwert im Spielerprofil und als Werte-Duell beim Walk-on vor jedem Karriere-Match – sie steuern direkt die Simulation (Average, Doppelquote, Nerven unter Druck, Formschwankung). Im Spieler-Editor einstellbar; eine private Kaderdatei kann sie mit `werte: {doppel, mentalitaet, konstanz}` vorgeben
- **Matches simulieren**: eigene Karriere-Matches einzeln oder das ganze Turnier simulieren – mit deinem echten Form-Average und deiner Doppelquote gegen die Werte des Gegners. Ergebnis, Preisgeld und Rangliste zählen normal, deine Wurfstatistik (Average, Checkout, 180er) bleibt unberührt
- **Lebendige Spielerwelt**: Werte entwickeln sich jede Saison (Junge werden konstanter, Titelgewinner nervenstärker, Ältere verlieren an den Doppeln; ▲▼ im Profil), Gesamtwert und Form-Flamme in allen Ranglisten, Gegner-Analyse mit Siegchance und Tipps vor jedem Match, Live-Ticker beim Simulieren, Saisonziele von Sponsor und Manager mit Fortschritt und Folgen, Müdigkeit wirkt schrittweise und wird am Turnier angezeigt
- **Mehr Welt drumherum**: Freundschaftsspiel gegen jeden Profi (zählt nicht für die Karriere, eigene Bilanz im Profil), Ranglisten-Verlauf als Kurve im Profil, Darts-Gala am Saisonende mit Nominierten und Umschlag, Top-Spieler lassen kleine Turniere aus und werden müde, Hall of Fame für zurückgetretene Legenden, wöchentliche Herausforderungen mit Prämie
- **Studio-Caller**: fertig aufgenommene Ansagen (alle Scores 0–180, Restpunkte, Game shot, Game on …) statt der Gerätestimme – Englisch und Deutsch, offline speicherbar. Namen sagt weiterhin die Gerätestimme. Erzeugt mit `tools/make-calls.js` (siehe unten)
- **Spielerfotos**: Fotos per Sammel-Import (eine Foto-Datei oder Bilder, die nach dem Spieler benannt sind). Zuordnung über den Namen, gespeichert nur auf dem Gerät – zu finden unter Mehr → Mods → Fotos & Logos
- **Turnier-Logos**: jedes Turnier hat ein eigenes, in der App gezeichnetes Logo (Form, Farbe und Symbol je Turnierart, Serien mit Nummer, Euro Tour und Global Series in Landesfarben). Eigene Bilder lassen sich über die Bilder-Datei importieren (z. B. `pc:3`, `pl:5`, `wc`) und haben Vorrang – gespeichert nur auf dem Gerät
- **Kaderdateien**: optional mit Nachwuchsliste (`reserve`, kommt nach und nach auf die Tour) und eigenen Turniernamen pro Ausgabe (`events.etList`, `events.wsList`); Nationen auch ohne Namensliste möglich
- **Match-Komfort**: frühere Aufnahme antippen und korrigieren (spätere Aufnahmen werden wieder eingetragen), Schnellwahl lernt deine häufigsten Scores, Hinweis ohne Finish („Kein Finish · 119 → 40“), Leg-Übersicht und **Revanche** am Matchende, Tastatur: Esc = Menü, Z = Zurück
- **Design „Primetime“**: wie eine TV-Übertragung – Bühnenlicht, Glas-Kopfzeilen, große Zahlen, Turnierfarben als Licht, sanftes Einblenden. Karriere-Übersicht mit Spielerkarte (Weltrang, Preisgeld, Form) und Saison-Zeitstrahl; Turnierbaum mit Linien und vorausberechneten Paarungen, „Mein Baum“ (dein Teil ab der aktuellen Runde) und „Mein Weg“ (jede Runde, mögliche Gegner, Preisgeld); Karriere-Menü als Plakat; Sprungleiste in langen Reitern; Kalender springt zur aktuellen Woche; beim Umschalten bleibt die Scrollposition. Passt auch auf kleine Handys (iPhone SE) ohne Scrollen im Match
- **Match-Bildschirm wie im TV**: Spielstand-Leiste mit Legs/Sets in der Mitte, leuchtender Balken beim Spieler am Wurf, letzte Aufnahme als Chip, Checkout-Wege als goldene Chips, Live-Vorschau „Rest X / Bust / Check!“ beim Eintippen; passt auf jedes Handy ohne Scrollen, auch in großer Ansicht und im hellen Modus
- **Statistik & Profil im Primetime-Look**: Spielerkarte mit großem Average, Level-Ring, Trend und Form der letzten 10 Matches; Kennzahlen mit Balken, 180er/140+/100+ pro Match, Rekord-Kacheln, Verlauf mit Farbverlauf, Trainingsrekorde als Karten. Profil als Spieler-Poster mit Foto, Spitzname und Walk-on; weitere Spieler als Karten; Einstellungen in vier Kacheln (Match & Eingabe, Darstellung, Caller & Sound, Daten & Sicherung) statt einer langen Liste
- **Karriere-Reiter Profi, Statistik & Mehr neu**: Profi mit Form-Karte (Vorteil, Coach, Lager), Coaches und Trainingslager als Angebotskarten zum Wischen, Vermächtnis mit Fortschritt zur nächsten Hall-of-Fame-Stufe; Statistik mit Spielerkarte, Trophäenschrank-Banner, Kennzahlen, Ergebnis-Abzeichen (Sieger/Finalist/Halbfinale) und Titeln als Pokal-Kacheln; Mehr mit sechs Kacheln (Erfolge, Finanzen, Darts-Welt, Kader & Fotos, Nachrichten, Spielstand), Erfolge als Abzeichen mit Fortschritt, Kontostand groß
- **Aufgeräumt**: Die Karriere-Übersicht ist nur noch halb so lang – Spielerkarte, nächstes Turnier, Saison-Zeitstrahl, Darts-Kurier, eine Ziele-Karte (Herausforderungen der Woche / Saisonziele umschaltbar), Social Media und ein kurzer Ticker. Sponsoren stehen unter Profi, Szenario unter Mehr → Erfolge, Vermächtnis unter Mehr → Darts-Welt. Der **Darts-Kurier** erscheint als Titelseite auf Zeitungspapier mit „Neu“-Stempel und Hinweis bei jeder neuen Ausgabe, zum Lesen als richtige Zeitung mit Archiv. **Fans** mit großer Follower-Karte, Popularitäts-Ring, Verlauf, Rivalen-Karten mit Hitzebalken und Interview-Zitaten
- **Kalender & Tabellen neu**: Der Kalender zeigt oben das nächste Turnier und das nächste Highlight, darunter Filter (Alle / Highlights / Ergebnisse), Monate zum Springen und gut lesbare Turnierzeilen mit Datum, Ergebnis oder Sieger – frühere Turniere lassen sich einblenden. Die Tabellen haben sechs klare Reiter (Serien gesammelt), eine „Dein Platz"-Karte mit Abstand nach oben und Grenzen wie der Tour Card, und die Erklärung zur Wertung klappt bei Bedarf auf.
- **Menü & Einstellungen neu**: Das Karriere-Menü zeigt deine Spielerkarte und Kacheln zu Postfach, Kurier, Erfolgen, Finanzen, Darts-Welt und Einstellungen. Match-, Cricket- und Party-Menü haben denselben Look. Die Einstellungen sind in Gruppen mit Symbolen sortiert, das Farbschema wählst du per Vorschau, die Schwierigkeit per Kachel – auch beim Anlegen einer Karriere.
- **Match-Setup neu**: Spielart als große Kacheln (X01, Cricket, Party), oben ein „VS“-Kopf mit beiden Spielern bzw. Teams, Spieler als Karten mit Bot-Stärke (Ø und Level), Regeln als Umschalter, Länge mit großem Plus/Minus (inkl. „Best of“) und eine feste Start-Leiste unten, die das Format zusammenfasst.
- **Training neu**: Übungen als Kacheln mit Farbe nach Bereich (Scoring, Doppel, Checkout, Allround) und deinem Rekord, Tagesplan mit Fortschrittsring und Serie, Einstellungen als Umschalter mit kurzer Erklärung, im Training groß das Ziel mit deinem Rekord daneben und am Ende eine Ergebnis-Karte, die einen neuen Rekord feiert.
- **Spiel-Bildschirm neu**: Leg-Punkte in der Spielstand-Leiste, Eingabe als Konsole unten mit „Dein Wurf“-Anzeige, Bot-Wurf mit „Am Oche“, Einlauf mit Spielerkarten und VS-Plakette, Spielende als TV-Statistik-Duell mit Balken (X01 und Cricket), Cricket- und Party-Karten im gleichen Look. Cricket und Party (Shanghai & Co.) passen jetzt auch auf kleine Handys ohne Scrollen; auf dem Einlauf sind die Knöpfe im hellen Modus wieder lesbar.
- **Fehlerjagd**: fertige Spiele zeigen nach dem Wiederaufnehmen wieder ihr Ergebnis (X01, Cricket, Party), Cricket-Ergebnis schließt nicht mehr aus Versehen, Trainings zählen nur einmal und nehmen nach dem Ende keine Eingaben mehr an, Rückgängig nach Spielende gesperrt, Neun-Darter und bestes Leg nur bei 501, „First to 1 Leg/Set“ statt „1 Legs“, unlesbare Daten werden beim Start gesichert statt verworfen, Offline-Modus lädt nicht mehr ewig bei schlechtem Netz, lange Turniernamen passen ganz in die Kopfzeile
- **Langzeit-Test über 25 Saisons**: Die Gegner werden über die Jahre nicht mehr immer stärker – die Verteilung des Feldes wird beim ersten Saisonende gemerkt und danach stabil gehalten (vorher stieg der Average von Platz 100 in 25 Jahren von 81 auf 89). Spielstand nach 25 Saisons rund 1,1 MB, Speichern im Match unter 25 ms, keine kaputten Werte; der Selbsttest prüft jetzt auch die Feld-Stärke
- **Fertig für den Alltag (Version 4.0)**: *Profil → Über die App* mit Version, Neuigkeiten, Datenschutz, Lizenzen und Fehlerprotokoll; Hinweis, sobald ein Update bereitsteht; Fehlerschutz mit Rettungsmodus und Sicherungsdatei; Startbild statt weißem Blitz; „Alle Daten löschen“; bessere Bedienung mit VoiceOver; [Datenschutzerklärung](datenschutz.html); alles vorbereitet für die iPhone-App (siehe [APP-STORE.md](APP-STORE.md))
- **Kader ergänzen (Version 4.1)**: Eine neuere Kaderdatei lässt sich in eine laufende Karriere laden – „Spieler ergänzen“ ersetzt nur die vom Spiel erfundenen Spieler, vorhandene und selbst umbenannte Spieler samt Titeln bleiben; *Fotos & Logos* zeigt, wie viele Spieler der Karriere ein Foto haben; der Foto-Import hält den Bildschirm an und verliert bei einem Abbruch nichts mehr
- **Mods & Spieler-Editor (Version 4.2)**: Eigene Spieler, Fotos, Turniernamen, Sponsoren und Siegerlisten als eine Mod-Datei – installieren (auch Excel-Tabellen und Fotos, die wie die Spieler heißen), teilen, wechseln und zurück zu erfundenen Spielern, im Karriere-Menü und unter *Mehr → Mods*; Spieler-Editor mit Suche, Filter „Ohne Foto“ und Foto-Zuschnitt mit zwei Fingern; *Als Mod speichern* macht aus dem Kader einer Karriere samt Fotos eine Datei; neue Karriere direkt mit einem Mod; erfundene Spieler aus Nationen ohne eigene Namensliste bekommen wieder richtige Namen. Wie man Mods baut, steht in [MODS.md](MODS.md). Dazu **Checkout-Wege wie bei den Profis** nach der gängigen Checkout-Tabelle (z. B. 75 → T17 D12, 129 → T19 T16 D12, 170 → T20 T20 Bull); bei Dart-für-Dart-Eingabe passt der Weg zu den übrigen Darts
- **Dartboard-Anzeige**: Bot-Pfeile landen einzeln auf dem Board, nach deiner Aufnahme zeigt es kurz, wo deine Darts stecken (bei Score-Eingabe geschätzt, z. B. 60 → 20 · 20 · 20) – abschaltbar im Profil
- **Großanzeige** für die Distanz vom Oche und **Bildschirm bleibt an** während des Matches
- **Cricket** (15–20 & Bull) für 2–4 Spieler: Standard, Cut-Throat oder Ohne Punkte, optionales Rundenlimit, Eingabe Dart für Dart, MPR-Statistik, Bots
- **2 gegen 2** im X01: Partner werfen abwechselnd, Statistik zählt für jeden Spieler einzeln, auch mit Bot als Partner
- **Turnier mit Freunden**: K.-o.-Baum (mit Freilosen) oder Liga für 4–16 Spieler aus Profilen, Gästen und Bots; Spiele in der App spielen, von Hand eintragen oder Bot-Duelle simulieren
- **Partyspiele** für bis zu 8 Spieler: Killer (3/5 Leben, Doppel- oder Segment-Modus), Shanghai (Sofortsieg), Halve-It, Bermuda und Mensch ärgere dich nicht (bis genau 301, Gegner zurück auf 0) – mit Bots, Spracheingabe und Statistik

**Training**
- Around the Clock (Singles/Doppel/Triple), Bob's 27, Checkout-Leiter (61/81/121), Scoring (10/20/33 Aufnahmen), Doppel-Training, Nachwuchs-Challenge (Shanghai + Doppel), 121 mit Leben, Catch 40, Doppel-Rundlauf gegen die Uhr
- Persönliche Rekorde pro Profil
- **Täglicher Trainingsplan**: drei Aufgaben pro Tag passend zum Niveau, mit Serie (Streak) und Wochenübersicht
- **Statistik zum eigenen Spiel**: Trefferbild auf der Scheibe, Fortschritt nach Woche/Monat, Training gegen Match und eine Schwächen-Analyse mit passenden Übungen
- **Bedienung**: heller/dunkler Modus (oder wie das Handy), drei Schriftgrößen, Vibration bei Treffern, Caller auf Englisch oder Deutsch mit Stimmwahl, Tempo und Tonhöhe, eigene Ansagen aufnehmen, vier Soundpakete, Einführung beim ersten Start
- **Profi-Leben in der Karriere** (Reiter „Profi“):
  - Karriere-Form: echtes Training in der App hebt die Form
  - Coach (drei Stufen) mit Trainingstipps aus deiner Schwächen-Analyse, Trainingslager mit echten Trainingseinheiten
  - Formkrisen
  - Ausrüstung mit kleinen Effekten, Pressekonferenzen vor TV-Turnieren (über 100 Fragen je nach Lage), Interviews nach dem Match (über 100 Fragen: Entscheidungsleg, 180er, Finish, Serien, Turnierart …), Social-Media-Feed (rund 190 Texte, Fans, Profis, Medien, Umfragen, Antworten unter Beiträgen; Karte auf der Übersicht und Symbol mit Zähler oben) mit eigenen Posts
  - TV-Feeling: Kommentator-Einblendungen (Finishes, Breaks, Matchdarts, Neun-Darter-Alarm), Publikum mit Jubel, Applaus und Raunen je nach Bühne und Heimvorteil, Ergebnisse von den anderen Boards
  - Wöchentliche Darts-Zeitung mit Schlagzeilen, Sensationen, Weltrangliste, Zahl der Woche und Vorschau
  - Rekordbuch mit Allzeit-Rekorden der Karriere-Welt, die du selbst brechen kannst
  - Karriere-Vision (mehrjährige Ziele) und Hall of Fame beim Karriereende
  - **Eigene Marke**: Manager (verhandelt bessere Sponsorenverträge, bringt Showkämpfe, kassiert 8–20 % Provision), Showkämpfe (Gage, auf Wunsch live am Board), Merch in drei Stufen, eigene Signature-Darts und eine eigene Akademie, die jedes Jahr Talente auf die Tour schickt

**Karriere (eigener Modus, 3 Speicherplätze)**
- **Karriere-Wege**: ganz unten in der Kneipenliga mit Amateur Opens starten (Top 2 der Amateur-Rangliste oder ein Open-Sieg führen zur Q-School), klassisch über die Q-School oder direkt mit Tour Card
- **Szenarien** mit fester Startlage und Ziel: Tourkarte retten (Herbst, knapp außerhalb der Top 64), Comeback mit 40, Titelverteidiger als Weltmeister, Wunderkind mit 17
- **Nations Cup**: Partner aus den besten Spielern deines Landes selbst wählen (ein Rivale an deiner Seite drückt auf den Teamgeist)
- **Talente-Radar** (Tabellen → Talente): die größten Talente mit ihrem Weg durch die Weltrangliste, jedes Jahr ein neues Wunderkind, Senkrechtstarter in den News, Werdegang im Spielerprofil – junge Spieler, die dich schlagen oder überholen, werden schnell zu Rivalen
- **Rituale vor dem Match** beim Walk-on: Einwerfen, Walk-on feiern oder Fokus-Routine – mit kleinem Einfluss auf Gegner und Nerven, Gewohnheit verstärkt die Wirkung
- **Hardcore-Modus**: nur eine Korrektur pro Leg, kein Laden alter Spielstände, Aufgeben zählt als Niederlage
- **Nach dem Karriereende** weiter als TV-Experte (Sieger tippen, Gagen, Ansehen) oder als Trainer eines Talents (Trainingsschwerpunkt, Trainingsmatches, 10 % vom Preisgeld, Meilensteine bis zum WM-Titel)
- Karriere-Erstellung mit Geburtsdatum, Wurfarm, Nation (mit Flagge), Walk-on-Song als Audiodatei (MP3 u. a., inkl. Startzeit) und CPU-Schwierigkeit in Average-Stufen (Beginner 30–40 bis Weltklasse 90–100, Realistisch, Dynamisch)
- Postfach: Sponsoren melden sich im Saisonverlauf per Mail (Ausrüster, Hauptsponsor, Partner) – nach guten Ergebnissen öfter; Angebote laufen nach 4 Wochen ab
- Wohnort: Flüge/Fahrten und Hotels werden nach Entfernung zum Turnierort berechnet; Q-School je nach Wohnort in England oder Deutschland
- Elite League nach echten Regeln: Top 4 der Weltrangliste gesetzt + 4 Nominierte, 16 Abende (jeder trifft jeden zweimal), Play-offs der Top 4
- Auslosungen wie in echt: Setzliste je Turnier, Rest wird zugelost; Open Cup mit offener Auslosung jeder Runde; Grand Slam mit Töpfen; WM mit 128 Spielern (32 gesetzt)
- Vor jedem Turnier: 301 oder 501, Matchlänge (Kurz / Normal wie in echt / Lang) und Legs bzw. Sets für jede Runde einzeln
- Echte Spieler (private Datei) mit recherchierten Geburtsjahren, Titeln, Majors, WM-Titeln und echten Siegerlisten 2015–2026 der großen Turniere
- Eigenes Menü mit eigener Navigation: Übersicht, Kalender, Tabellen, Statistik, Mehr
- Rund 95 Turniere pro Saison nach Kalenderwoche und echtem Datum: Q-School (KW 3, 4 Tage), Masters, Elite League (16 Abende + Play-offs), Players Series, Euro Tour, Challenge Tour, Development Tour (U23), Global Series (Einladungsturniere + Finals), Nations Cup (Paare pro Nation, Doppel + Einzel), Open Cup, Matchplay, Grand Prix (Sätze, Double-In), Euro Championship, Grand Slam (Gruppenphase + K.-o.), Series Finals, Weltmeisterschaft (128 Spieler, Sätze)
- 128 Tour Cards: Vergabe über Weltrangliste, Q-School, Challenge Tour und Development Tour
- Rollierende Weltrangliste (Preisgeld der letzten zwei Jahre, Woche für Woche) mit Auf-/Abstiegspfeilen und „zu verteidigen“; Players-Series-, Euro-Tour-, Global-Series-, Development- und Challenge-Tour-Wertung, Elite-League-Tabelle
- Spielerprofile mit Saison-Average, Bilanz, letzten Turnieren, Titelliste und Duell-Historie gegen dich
- Rund 215 KI-Spieler, Sponsoren, Erfolge, Nachrichten; optional echte Spieler (private Kaderdatei) und Spieler-Editor mit Fotos
- Saisonziele mit Prämie, Saison-Awards (Spieler des Jahres, Newcomer, bester Average, meiste 180er)
- Bestenliste der Saison (Average, 180er, High Finish, Siege, Neun-Darter) und Ehrentafel mit Siegerlisten aller Majors
- Weltranglisten-Verlauf als Diagramm, Turnierbaum, Austragungsorte
- Finanzen: Preisgeld, Sponsor-Zahlungen, Reise- und Hotelkosten, Startgeld – mit Kontoauszug
- **Popularität & Follower**: wirken auf Sponsoren, Fanartikel-Einnahmen und die Elite-League-Nominierung
- **Interviews** nach Matches (selbstbewusst / bescheiden / provokant) mit Folgen für Fans, Sponsoren und Gegner
- **Rivalitäten & Storylines** mit Schlagzeilen; **Druck** bei Matchdarts und in Finals (Nervenstärke je Spieler)
- **Trophäenschrank** als beleuchtete Vitrine (größter Triumph im Rampenlicht, Namensschilder, noch fehlende Majors, alle 12 Euro-Tour-Stationen und 24 Players-Series-Turniere als eigene Plätze) – und **Saisonrückblick** mit Highlights, bestem Match und Ranglisten-Verlauf

**Profil & Statistik**
- Mehrere Spielerprofile mit Foto, X01-Statistiken, Average-Verlauf, Trainings-Rekorde
- Komplette Sicherung (Profile, Statistiken, Karriere, Fotos) als Datei – auf dem iPhone über „Teilen → In Dateien sichern“
- **Automatische Sicherungen** im Gerätespeicher mit Wiederherstellen
- **Speicherplatz im Blick**: Anzeige unter Profil → Daten, automatisches Aufräumen am Saisonende, Notfall-Verkleinern und Warnung, bevor der Speicher voll ist
- **Online-Abgleich Handy ↔ PC**: verschlüsselt (PBKDF2 + AES-GCM) in einem geheimen Gist deines GitHub-Kontos

## Online-Abgleich einrichten
1. Kostenloses Konto auf github.com anlegen.
2. Token erstellen: [github.com/settings/tokens/new?scopes=gist](https://github.com/settings/tokens/new?scopes=gist&description=Darts-Abgleich) – nur „gist“ anhaken, „Generate token“, Token kopieren. Alternativ ein Fine-grained Token mit „Gists: Read and write“.
3. In der App: **Profil → Daten → Online-Abgleich → Abgleich einrichten**, Token und ein eigenes Passwort eingeben.
4. Auf dem zweiten Gerät dasselbe mit **demselben Token und Passwort**. Beim ersten Verbinden fragt die App, welcher Stand gelten soll.

Das Passwort verlässt das Gerät nie und kann nicht wiederhergestellt werden. Der Token liegt nur auf deinen Geräten. Walk-on-Songs (Audiodateien) werden nicht mit abgeglichen.

## Code
- `js/core.js` – Checkouts, KI-Wurfmodell, Match-Logik
- `js/career.js` – Spielstand, Kalender, Turnierbäume, Ranglisten, Saisons, Kader-Import, Erfolge
- `js/app.js` – Profile, App-Einstellungen, Statistiken, Trainings-Rekorde, Spracheingabe, Bildschirm-an, Walk-on-Audio
- `js/home.js` – App-Navigation, Spielen, Match-Setup, Statistik, Profil, Onboarding
- `js/training.js` – Trainingsspiele
- `js/cricket.js` – Cricket (Regeln, Bots, Bildschirm)
- `js/ui.js` – Karriere-Hub, Ranglisten, Spieler-Editor, Turnieransicht, Hilfsfunktionen
- `js/match.js` – X01-Match-Bildschirm (2–4 Spieler, Paare), Einzeldart-Eingabe, Großanzeige, Bots, Caller
- `js/wcup.js` – Nations Cup (Team-Turnier der Nationen)
- `js/story.js` – Popularität, Interviews, Rivalitäten, Storylines, Trophäenschrank, Saisonrückblick
- `js/party.js` – Partyspiele (Killer, Shanghai, Halve-It, Bermuda, Mensch ärgere dich nicht)
- `js/plan.js` – Täglicher Trainingsplan mit Serie
- `js/insights.js` – Trefferbild, Fortschritt, Training gegen Match, Schwächen-Analyse
- `js/pro.js` – Profi-Leben: Form, Coach, Trainingslager, Ausrüstung, Presse, Feed, Vision, Hall of Fame
- `js/prefs.js` – Darstellung, Vibration, Caller-Stimme & eigene Ansagen, Soundpakete, Einführung
- `js/cup.js` – Turnier mit Freunden (K.-o. oder Liga)
- `js/tv.js` – TV-Feeling: Kommentator, Publikum, andere Boards, Darts-Kurier, Rekordbuch
- `js/paths.js` – Karriere-Wege: Amateur-Start, Szenarien, Hardcore-Modus, TV-Experte und Trainer nach dem Karriereende
- `js/brand.js` – Eigene Marke: Manager, Showkämpfe, Merch, Signature-Darts, Akademie
- `js/extras.js` – Nations-Cup-Partner, Talente-Radar mit Werdegang und Wunderkindern, Rituale vor dem Match
- `js/attrs.js` – Spielerwerte (Scoring, Doppel, Mentalität, Konstanz, Erfahrung), Anzeige im Profil und Editor
- `js/world.js` – Freundschaftsspiel, Ranglisten-Verlauf, Gala, Turnierplanung der Gegner, Hall of Fame, Herausforderungen
- `js/calls.js` – Studio-Caller: Ansage-Liste und Abspielen der Aufnahmen
- `js/logos.js` – zeichnet die Turnier-Logos (SVG)
- `js/faces.js` – Spielerfotos und importierte Turnier-Logos: Import, Verkleinern, Speichern im Gerät, Zuordnung nach Namen bzw. Turnier
- `js/board.js` – Dartboard-Anzeige: zeigt, wo die Pfeile stecken (bei Score-Eingabe geschätzt)
- `js/storage.js` – Spielstände klein halten, Speicheranzeige, Notfall-Speichern
- `js/backup.js` – Automatische Sicherungen, Sicherungsdatei, verschlüsselter Online-Abgleich
- `js/about.js` – Über die App: Version & Neuigkeiten, Fehlerprotokoll, Update-Hinweis, Rettungsmodus, Alle Daten löschen, VoiceOver-Beschriftungen
- `sw.js` + `manifest.webmanifest` – Offline & App-Installation
- `tools/make-icons.js` – erzeugt App-Icons, App-Store-Icon und Startbilder (`--links` gibt die Zeilen für index.html aus)
- `tools/build-www.js` – sammelt die öffentlichen Dateien für die iPhone-App in `www/` (`npm run build`)
- `tools/ios-setup.js` – richtet das Xcode-Projekt ein: Icon, Startbild, Version, Berechtigungen (`npm run ios:setup`)
- `datenschutz.html` – Datenschutzerklärung (auch für den App Store)
- `tools/test-career.js` – Selbsttest ohne Browser: spielt Saisons durch und prüft Marke, Extras und Speicher (`node tools/test-career.js 3`)


## Studio-Caller erzeugen

Die Ansagen entstehen einmalig mit ElevenLabs (KI-Stimme). Den API-Schlüssel trägst du nur in deinem Terminal ein, er wird nirgends gespeichert:

```powershell
$env:ELEVENLABS_API_KEY = "dein-schlüssel"
node tools/make-calls.js en --voices          # verfügbare Stimmen anzeigen
node tools/make-calls.js en --test            # 6 Proben zum Anhören
node tools/make-calls.js all                  # alle Ansagen, Englisch und Deutsch
```

Pro Sprache sind es rund 360 Ansagen und etwa 8.000 Zeichen. Ein abgebrochener Lauf setzt beim nächsten Start fort. Bitte keine Stimme verwenden, die einen echten Caller nachahmt.
