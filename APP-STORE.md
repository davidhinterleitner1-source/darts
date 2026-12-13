# Darts Career als iPhone-App (App Store)

**Stand:** Die App ist als Web-App (PWA) fertig und läuft auf dem iPhone. Für den App Store wird derselbe Code mit [Capacitor](https://capacitorjs.com) in eine echte iOS-App verpackt. Im Projekt ist dafür alles vorbereitet. Was noch fehlt, braucht einen Mac und ein Apple-Konto.

## Schon vorbereitet

| Was | Wo |
|---|---|
| Capacitor-Einstellungen (App-ID `app.dartscareer.ios`, Name, dunkler Hintergrund) | `capacitor.config.json` |
| Öffentliche App-Dateien in `www/` sammeln. Die private Kaderdatei bleibt draußen; das Skript bricht ab, falls doch etwas Privates hineingerät. | `npm run build` → `tools/build-www.js` |
| Xcode-Projekt einrichten: App-Icon, Startbild, Version und Build aus `js/about.js`, nur iPhone, nur Hochformat, Texte für Mikrofon, Spracherkennung und Kamera | `npm run ios:setup` → `tools/ios-setup.js` |
| App-Store-Icon 1024 × 1024 ohne Transparenz | `icons/appstore-1024.png` |
| Startbild der App | `icons/ios-splash-2732.png` |
| Datenschutzerklärung: in der App unter *Profil → Über die App*, online unter <https://davidhinterleitner1-source.github.io/darts/datenschutz.html> | `datenschutz.html` |
| Statusleiste (hell/dunkel) und „Bildschirm bleibt an“ nutzen in der iPhone-App automatisch die passenden Plugins. Update-Hinweis und Installations-Tipp sind dort aus, weil Updates über den App Store kommen. | `js/about.js`, `js/app.js` |
| iPhone-App automatisch bauen lassen (ohne Mac) | `.github/workflows/ios-app.yml` |

## Ohne Mac: gratis aufs eigene iPhone mit Sideloadly

GitHub baut die App auf einem Mac in der Cloud. Du installierst sie dann von Windows aus mit [Sideloadly](https://sideloadly.io) und deiner normalen Apple-ID. Das kostet nichts. Der Haken: Mit einer kostenlosen Apple-ID läuft die App nur **7 Tage**, danach muss sie neu signiert werden (geht in einer Minute, Daten bleiben erhalten).

**1. App-Datei holen**
- Der Bau startet von selbst bei jedem Hochladen, das die App betrifft. Von Hand: auf GitHub im Repo → **Actions** → **„iPhone-App bauen“** → **Run workflow**.
- Nach etwa 10 Minuten (manchmal länger, wenn GitHubs Macs ausgelastet sind) den neuesten Lauf mit grünem Haken öffnen. Unten bei **Artifacts** auf **DartsCareer-ipa** klicken (dafür bei GitHub angemeldet sein).
- Die geladene ZIP-Datei entpacken, darin liegt **DartsCareer.ipa**.

**2. Einmalig am PC einrichten**
- **iTunes** und **iCloud** direkt von apple.com installieren (die Versionen *ohne* Microsoft Store, sonst erkennt Sideloadly das iPhone nicht).
- Sideloadly von sideloadly.io installieren.

**3. Installieren**
- iPhone per Kabel anschließen, entsperren, „Diesem Computer vertrauen“ bestätigen.
- In Sideloadly die `DartsCareer.ipa` hineinziehen, deine Apple-ID eintragen, **Start**. Das Passwort gibst du nur in Sideloadly ein.
- Am iPhone: *Einstellungen → Datenschutz & Sicherheit → Entwicklermodus* einschalten (iPhone startet neu). Falls die App beim Öffnen „Nicht vertrauenswürdiger Entwickler“ meldet: *Einstellungen → Allgemein → VPN & Geräteverwaltung* → deine Apple-ID → **Vertrauen**.

**4. Alle 7 Tage erneuern**
- iPhone anstecken, in Sideloadly dieselbe IPA nochmal installieren. Oder in Sideloadly **Auto-Refresh** einschalten, dann erneuert es die App von selbst, solange der PC läuft und das iPhone im selben WLAN ist.
- Mit einer kostenlosen Apple-ID sind höchstens 3 solcher Apps gleichzeitig möglich.

**5. Deine Daten mitnehmen**
Die App hat einen eigenen Speicher, getrennt von der Web-App auf dem Home-Bildschirm. Deshalb:
- In der **Web-App**: *Profil → Daten → Sicherungsdatei erstellen* und in „Dateien“ sichern.
- In der **neuen App**: *Profil → Daten → Sicherungsdatei laden* und dieselbe Datei wählen. Danach die eigenen Kader- und Fotodateien wie gewohnt importieren.
- Die Web-App erst löschen, wenn in der neuen App alles da ist.

**6. Einmal durchprobieren:** Spracheingabe, Ton und Caller, Bildschirm bleibt an, Sicherungsdatei speichern.

**Neue Version:** Nach jedem Update wartest du den neuen Bau ab und installierst die neue IPA mit Sideloadly über die alte drüber. Die Daten bleiben erhalten.

## Was du brauchst

- **Einen Mac mit aktuellem Xcode** (kostenlos im Mac App Store). Ohne eigenen Mac geht auch ein Mac in der Cloud (z. B. MacinCloud) oder ein Build-Dienst mit macOS (Codemagic, GitHub Actions).
- **Node.js** (LTS-Version) von nodejs.org.
- **Für TestFlight und App Store:** das Apple Developer Program (99 € bzw. 99 $ pro Jahr). Fürs eigene iPhone reicht zum Ausprobieren eine normale Apple-ID (siehe unten).
- Ein iPhone mit Kabel zum Testen.

## Schritt für Schritt am Mac

1. **Projekt holen:**
   ```bash
   git clone https://github.com/davidhinterleitner1-source/darts.git
   cd darts
   ```
2. **Capacitor und Plugins installieren** (einmalig):
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/status-bar @capacitor-community/keep-awake
   ```
   Hauptversionen gleich halten: Alle `@capacitor/…`-Pakete brauchen dieselbe Hauptversion, und das Keep-Awake-Plugin muss zu ihr passen.
3. **iOS-Projekt anlegen** (einmalig):
   ```bash
   npm run build
   npx cap add ios
   ```
4. **Bauen, einrichten, Xcode öffnen** (nach jeder Änderung):
   ```bash
   npm run ios
   ```
   Das sammelt die Dateien in `www/`, kopiert sie ins iOS-Projekt und richtet Icon, Startbild, Version und Berechtigungen ein. Danach öffnet sich Xcode.
5. **In Xcode:** links „App“ anklicken → Reiter *Signing & Capabilities* → bei *Team* dein Apple-Konto wählen. Meldet Xcode, dass die App-ID schon vergeben ist, ändere den *Bundle Identifier* (z. B. `de.deinname.darts`) und trage denselben Wert in `capacitor.config.json` bei `appId` ein.
6. **Aufs iPhone:**
   - iPhone anschließen, oben als Ziel wählen und ▶ drücken.
   - Beim ersten Mal am iPhone den *Entwicklermodus* einschalten: *Einstellungen → Datenschutz & Sicherheit*.
   - Falls nötig, unter *Einstellungen → Allgemein → VPN & Geräteverwaltung* dem Entwickler vertrauen.

## Auf dem iPhone durchtesten

Im Browser funktioniert alles. In der App-Hülle (WKWebView) sind diese Punkte nicht garantiert, deshalb vor einer Veröffentlichung einmal prüfen:

- [x] **Spracheingabe** im Match: Kommt die Abfrage für Mikrofon und Spracherkennung, und werden Scores erkannt? Falls der Mikrofon-Knopf fehlt oder nichts erkannt wird, das Plugin `@capacitor-community/speech-recognition` einbauen.
- [x] **Sicherungsdatei erstellen** (*Profil → Daten*): Öffnet sich das Teilen-Menü? Falls nicht, `@capacitor/share` und `@capacitor/filesystem` nutzen.
- [x] **Sicherungsdatei laden**, danach Neustart: Ist alles wieder da?
- [x] **Ton:** Caller-Ansagen, Walk-on-Songs und eigene Ansagen (Stummschalter am iPhone beachten).
- [x] **Profilfoto** aus der Galerie und mit der Kamera (13.12.2026 am iPhone geprüft).
- [x] **Walk-on-Song** endet mit dem Einlauf (Build 89, am iPhone bestätigt).
- [x] **Bildschirm bleibt an** während eines Matches.
- [x] **Hell und dunkel:** Uhrzeit und Akku oben gut lesbar.
- [x] **Daten bleiben erhalten**, wenn die App geschlossen und neu gestartet wird.

  Hinweis: iOS darf den Speicher von Web-Ansichten bei sehr knappem Platz leeren. Die App sichert deshalb automatisch und erinnert an die Sicherungsdatei. Für später wäre `@capacitor/preferences` oder das Speichern in Dateien noch robuster.

## Nur für dich, ohne Veröffentlichung

- **Am einfachsten:** weiter die Web-App nutzen. In Safari *Teilen → Zum Home-Bildschirm*; sie läuft offline und holt sich Updates selbst.
- **Kostenlos über Xcode:** Mit einer normalen Apple-ID lässt sich die App aufs eigene iPhone spielen. Sie läuft dann 7 Tage und muss danach neu aus Xcode installiert werden.
- **TestFlight** (mit Developer Program):
  1. In Xcode *Product → Archive → Distribute App → App Store Connect*.
  2. In App Store Connect unter *TestFlight* dich selbst als internen Tester eintragen.
  3. Die TestFlight-App auf dem iPhone installiert den Build. Ein Build läuft 90 Tage, für interne Tests ohne Prüfung durch Apple.

## Veröffentlichen – Checkliste

### Vorher klären
- [x] **Kontakt in der Datenschutzerklärung:** (erledigt mit Build 83, dazu impressum.html) Für eine Veröffentlichung in der EU gehören dein Name und eine Kontaktadresse (E-Mail) in `datenschutz.html`. Je nach Land kann zusätzlich ein Impressum nötig sein.
- [ ] **Caller-Ansagen:** Sie sind mit ElevenLabs erzeugt. Kommerziell verwenden darfst du sie nur, wenn sie mit einem bezahlten ElevenLabs-Tarif erstellt wurden. Sonst mit einem bezahlten Tarif neu erzeugen (siehe README, „Studio-Caller erzeugen“).
- [ ] **Name „Darts Career“:** kurz auf Markenrechte prüfen (z. B. Markensuche bei EUIPO bzw. dem nationalen Patentamt). Der Name muss außerdem im App Store noch frei sein.
- [ ] **Nur fiktive Spieler:** Echte Namen und Fotos (private Kaderdatei) gehören nie ins Paket. `npm run build` prüft das.

### App Store Connect
- **Neue App:** Plattform iOS, Primärsprache Deutsch, Bundle-ID wie in Xcode, SKU z. B. `darts-career`.
- **Kategorie:** Sport. **Preis:** kostenlos.
- **Datenschutz-URL:** <https://davidhinterleitner1-source.github.io/darts/datenschutz.html>
- **Support-URL:** eine Seite, auf der man dich erreicht, z. B. die GitHub-Seite des Projekts oder eine eigene Seite mit E-Mail-Adresse.
- **App-Datenschutz (Fragebogen):** „Keine Daten erfasst“.
  - Alles bleibt auf dem Gerät.
  - Der freiwillige Abgleich landet verschlüsselt im eigenen GitHub-Konto des Nutzers; du als Entwickler hast keinen Zugriff.
- **Altersfreigabe:** Fragebogen ehrlich ausfüllen. Es gibt seltene, milde Bezüge zu Alkohol: die Kneipenliga und eine Bier-Frage in der Pressekonferenz. Kein Glücksspiel, keine Gewalt, kein Chat mit anderen Nutzern.
- **Verschlüsselung (Export):**
  - Beim ersten Build fragt Apple danach.
  - Die App nutzt nur die Verschlüsselung, die iOS selbst mitbringt: HTTPS und beim Abgleich AES über die Krypto-Funktionen des Systems.
  - Das ist laut Apple normalerweise von den Export-Dokumenten befreit. Lies die Fragen trotzdem in Ruhe durch.
- **EU (Digital Services Act):**
  - Du musst angeben, ob du als „Händler“ auftrittst. Für eine kostenlose Hobby-App ohne Einnahmen ist das in der Regel nicht der Fall.
  - Als Händler werden Adresse, Telefonnummer und E-Mail im Store öffentlich angezeigt.
- **Screenshots:** 1 bis 10 Bilder für 6,9-Zoll-iPhones (1320 × 2868 Pixel, Hochformat).
  - Am einfachsten im Simulator auf einem „Pro Max“-iPhone mit ⌘S.
  - Weil die App nur fürs iPhone ist, brauchst du keine iPad-Bilder.
- **Hinweis für die Prüfung durch Apple:**
  > Kein Login nötig. Die App ist ein Zähler für echte Steeldarts mit Trainingsspielen und einer Karriere-Simulation. Zum Testen: Profil anlegen → Spielen → 501 gegen einen Bot. Die Spracheingabe startet über das Mikrofon-Symbol im Match.

### Store-Texte (Vorschlag)

**Untertitel** (max. 30 Zeichen):
> Zählen, Training & Karriere

**Werbetext** (max. 170 Zeichen):
> Der Zähler fürs echte Board: Caller, Spracheingabe, Trainingsspiele, Statistiken und eine ganze Profikarriere vom Kneipenboard bis zum WM-Titel.

**Keywords** (max. 100 Zeichen, nur Kommas):
> darts,dartzähler,scorer,501,cricket,checkout,training,steeldart,caller,karriere,average,doppel

**Beschreibung:**
> Darts Career ist der Begleiter für dein echtes Steeldart-Board: Die App zählt, sagt an, trainiert mit dir – und schickt dich auf eine komplette Profikarriere.
>
> ZÄHLEN & SPIELEN
> • X01 mit Checkout-Wegen, Bots in jeder Stärke und 2 gegen 2
> • Cricket: Standard, Cut-Throat oder ohne Punkte
> • Partyspiele: Killer, Shanghai, Halve-It und Bermuda
> • Scores per Spracheingabe ansagen statt tippen
> • Caller „Harry“ ruft Scores und Checkouts aus, dazu deine eigenen Walk-on-Songs
> • Großanzeige für die Distanz vom Oche, der Bildschirm bleibt im Match an
>
> TRAINING
> • 9 Trainingsspiele von Around the Clock bis Doppel-Rundlauf, jedes mit Rekord und Verlauf
> • Tagesplan mit drei Aufgaben und deiner Serie
> • Statistiken zu Average, Doppelquote, 180ern und Checkouts – und wie du dich entwickelst
>
> KARRIERE
> • Starte in der Kneipenliga, spiel dich über die Q-School auf die Tour und kämpfe um den WM-Titel
> • Ranglisten, Turniere, Sponsoren, Fans, Pressekonferenzen und eine eigene Darts-Zeitung
> • Dein echtes Training hebt deine Form in der Karriere
>
> DEINE DATEN
> • Kein Konto, keine Werbung, kein Tracking – alles bleibt auf deinem Gerät
> • Sicherungsdatei und auf Wunsch verschlüsselter Abgleich über dein eigenes GitHub-Konto
> • Hell- und Dunkelmodus, große Schrift, VoiceOver
>
> Alle Spieler-, Turnier- und Sponsorennamen in der App sind frei erfunden. Die App steht in keiner Verbindung zu Darts-Verbänden oder Turnierveranstaltern.

## Neue Version veröffentlichen

1. In `js/about.js`:
   - `APP_VERSION` und `APP_BUILD` erhöhen.
   - Einen Eintrag oben in `CHANGELOG` ergänzen.
2. In `sw.js` die `VERSION` auf denselben Build setzen (`'dc-v' + APP_BUILD`). `npm test` prüft, dass beides zusammenpasst.
3. Hochladen:
   - Web-App: auf GitHub pushen.
   - iPhone-App: `npm run ios` ausführen, danach in Xcode *Archive* → hochladen.
   - Die Build-Nummer kommt automatisch aus `APP_BUILD`.
