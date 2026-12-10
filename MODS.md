# Mods für Darts Career

Mit einem **Mod** bringst du eigene Spieler, Fotos, Turniernamen, Sponsoren und Siegerlisten in deine Karriere.
Ein Mod ist **eine einzige Datei** (`name-1.0.darts-mod.json`). Du kannst sie verschicken wie ein Foto, zum Beispiel per AirDrop, WhatsApp oder Mail.

- **Kader-Mod**: enthält Spieler. Er gilt für die Karriere, die ihn nutzt.
- **Fotopaket**: enthält nur Fotos (und eventuell Logos). Die Fotos erscheinen in jeder Karriere bei allen Spielern, deren Name passt.

Mods bleiben auf dem Gerät, auf dem sie installiert sind. Die App lädt nichts hoch und bietet selbst keine Mods zum Herunterladen an.

---

## Drei Wege zum eigenen Mod

### 1. Am Handy (ohne PC)

1. Starte eine Karriere und öffne **Mehr → Mods → Spieler-Editor**.
2. Tippe auf einen Spieler und ändere Name, Spitzname, Nation, Stärke, Werte und Foto. Fotos wählst du aus deiner Mediathek und schneidest sie mit zwei Fingern zu.
3. Tippe auf **Als Mod speichern**. Die App fragt nach Name, Version und Autor und erstellt die Datei.
4. Mit **Datei teilen** schickst du sie weiter.

### 2. Am PC mit Excel

1. Hol dir die Vorlage: **Mods → So baust du einen Mod → Tabelle als Vorlage**. Aus einer laufenden Karriere gibt es dort auch eine Tabelle mit allen Spielern.
2. Trag eine Zeile pro Spieler ein. Die Reihenfolge ist die Rangliste: Platz 1 steht oben.
3. Speichere die Tabelle als **CSV**.
4. Benenne Fotos wie die Spieler, zum Beispiel `Max Muster.jpg`.
5. Schick Tabelle und Fotos aufs Handy. Wähle sie unter **Mods → Mod installieren** alle zusammen aus. Daraus wird ein Mod, den du wieder als eine Datei teilen kannst.

### 3. Von Hand oder mit einem eigenen Programm

Schreib die Datei selbst im JSON-Format. Der Aufbau steht unten unter [Das Dateiformat](#das-dateiformat).

---

## Installieren und verwenden

- **Installieren:** Karriere → **Mods** → **Mod installieren**. Du kannst mehrere Dateien auf einmal wählen, etwa eine Tabelle mit Fotos.
- **Update:** Hat ein Mod dieselbe Kennung (`mod.id`) wie ein installierter, ersetzt er ihn. Fotos, die es in der neuen Fassung nicht mehr gibt, werden gelöscht.
- **In die Karriere übernehmen:** Die besten Spieler der Tour bekommen der Reihe nach Namen, Nationen und Stärken aus dem Mod. Ihre bisherigen Ergebnisse bleiben. Deine eigene Karriere, die Rangliste, deine Titel und Statistiken bleiben unverändert.
- **Fehlende Spieler ergänzen:** Nutzt die Karriere den Mod schon (zum Beispiel nach einem Update), kommen nur neue Spieler dazu. Sie übernehmen die Plätze von Spielern, die das Spiel erfunden hat.
- **Neue Karriere mit diesem Mod:** Beim Anlegen einer Karriere kannst du unter „Spieler“ jeden installierten Kader-Mod wählen.
- **Wechseln:** Übernimmst du einen anderen Kader-Mod, vergibt die App alle Namen neu. Spieler des alten Mods, die im neuen fehlen, bekommen wieder erfundene Namen. Haben beide Mods viele Spieler gemeinsam, kannst du wählen: nur ergänzen oder alle Namen neu vergeben.
- **Zurück zum Standard:** Mods → **Zurück zu erfundenen Spielern**. Alle Spieler bekommen wieder erfundene Namen, Turniere und Sponsoren ihre normalen Namen.
- **Löschen:** Mods → Mod antippen → **Löschen**. Eine Karriere, die ihn nutzt, behält die Namen; nur die Fotos fehlen dann.

### Welches Foto gewinnt?

1. **Eigene Fotos**: aus dem Spieler-Editor oder unter „Fotos & Logos“.
2. **Fotos des Kader-Mods**, den die Karriere nutzt.
3. **Fotopakete**.

---

## Das Dateiformat

Eine Mod-Datei ist eine JSON-Datei in UTF-8. Nur `players` ist für einen Kader-Mod nötig; alles andere ist freiwillig. Unbekannte Felder werden ignoriert.

```json
{
  "_type": "darts-mod",
  "format": 1,
  "mod": {
    "id": "fantasy-tour",
    "name": "Fantasy Tour",
    "version": "1.0",
    "author": "Max",
    "description": "Erfundene Spieler mit eigenen Turniernamen",
    "date": "2026-12-08"
  },
  "players": [
    { "name": "Max Muster", "nick": "Der Hammer", "country": "GER", "born": 1994, "avg": 96.5,
      "werte": { "doppel": 15, "mentalitaet": 14, "konstanz": 13 }, "titles": 12, "majors": 2, "wc": 1 },
    { "name": "Jan Voorbeeld", "nick": "Tulpe", "country": "NED", "born": 1989, "avg": 94.2 },
    { "name": "Tom Example", "country": "ENG", "born": 2001, "avg": 91.8 }
  ],
  "reserve": [
    { "name": "Leo Talent", "country": "AUT", "born": 2008, "avg": 78 }
  ],
  "events": {
    "wc": "Fantasy-Weltmeisterschaft",
    "pc": "Fantasy Players Series",
    "etList": ["Rhein Open", "Baltic Classic", "Alpen Trophy"]
  },
  "sponsors": {
    "darts": ["Pfeil & Co", "Flight Factory", "Barrel Lab", "Oche Pro"]
  },
  "history": {
    "wc": [[2026, "Max Muster"], [2025, "Jan Voorbeeld"]]
  },
  "faces": {
    "Max Muster": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ…"
  },
  "logos": {
    "wc": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg…"
  }
}
```

### `mod`: Angaben zum Mod

| Feld | Bedeutung |
|---|---|
| `id` | Kennung aus `a–z`, `0–9` und `-`. Sie bleibt bei Updates gleich. Fehlt sie, entsteht sie aus dem Namen. |
| `name` | Name, wie er in der App steht (bis 40 Zeichen). |
| `version` | Frei wählbar, zum Beispiel `1.0` oder `2026-2` (bis 12 Zeichen). |
| `author` | Wer den Mod gebaut hat (freiwillig). |
| `description` | Kurze Beschreibung (bis 240 Zeichen, freiwillig). |
| `date` | Datum im Format `JJJJ-MM-TT` (freiwillig). |

### `players`: Spieler

Die Reihenfolge ist die Startrangliste: Der erste Spieler übernimmt Platz 1. Eine Karriere hat rund 300 Plätze für Tour-Spieler. Stehen mehr Spieler im Mod, bleiben die letzten außen vor. Wer später auf die Tour kommen soll, gehört unter `reserve`. Höchstens 400 Spieler.

| Feld | Bedeutung | Erlaubt |
|---|---|---|
| `name` | **Pflicht.** Vor- und Nachname, mit mindestens zwei Buchstaben A–Z. Umlaute und Akzente sind erlaubt. Jeder Name darf nur einmal vorkommen. | bis 40 Zeichen |
| `nick` | Spitzname | bis 40 Zeichen |
| `country` | Nation als Code mit drei Buchstaben, siehe [Nationen](#nationen). Auch `DE`, `NL` oder `Deutschland` gehen. | Standard: `ENG` |
| `born` | Geburtsjahr. Das Alter rechnet die App selbst aus. | 1930–2025 |
| `age` | Alter, falls kein Geburtsjahr bekannt ist | 14–80 |
| `avg` | Stärke als 3-Dart-Average | 40–110 |
| `werte` | `doppel`, `mentalitaet` und `konstanz` | je 1–20 |
| `titles`, `majors`, `wc` | Bisherige Titel, Major-Titel und WM-Titel | 0–500 |

Statt der englischen Feldnamen gehen auch die deutschen Spaltennamen aus der Tabelle, zum Beispiel `spitzname`, `land` oder `geburtsjahr`. Die Werte dürfen auch direkt im Spieler stehen statt unter `werte`.

### `reserve`: Nachwuchs

Gleicher Aufbau wie `players`. Diese Talente kommen der Reihe nach als junge Spieler auf die Tour, wenn andere aufhören. Höchstens 400.

### `events`: Turniernamen

| Schlüssel | Turnier |
|---|---|
| `wc` | Weltmeisterschaft |
| `matchplay` | Summer Matchplay |
| `gp` | Grand Prix |
| `gs` | Grand Slam |
| `ec` | Euro Championship |
| `finals` | Series Finals |
| `open` | Open Cup |
| `masters` | Champions Masters |
| `pl` | Elite League (die App ergänzt „· Abend 3“ bzw. „· Play-offs“) |
| `pc` | Players Series (die App hängt die Nummer an) |
| `et` | Euro Tour (die App hängt den Turniernamen an) |
| `ws` | Global Series (die App hängt den Ort an) |
| `wsf` | Global Series Finals |
| `wcup` | Nations Cup |
| `etList` | Liste mit bis zu 12 vollständigen Namen für die Euro-Tour-Turniere einer Saison, in Kalender-Reihenfolge |
| `wsList` | Liste mit bis zu 4 vollständigen Namen für die Global-Series-Turniere |

Jeder Name darf bis zu 50 Zeichen lang sein. Q-School, Challenge Tour und Development Tour behalten ihre Namen.

### `sponsors`: Sponsoren

Drei Listen: `darts` (Dart-Marken), `main` (Hauptsponsoren) und `partner` (Partner). Jede Liste braucht mindestens zwei Namen, höchstens 30. Sortiere nach Größe: Die erste Hälfte der Liste bietet Spielern aus der Weltspitze Verträge an, die zweite Hälfte dem Mittelfeld. Für Neulinge auf der Tour gibt es weiter kleine Sponsoren aus der Region.

### `history`: Siegerlisten

Pro Turnier eine Liste mit `[Jahr, "Name"]`, das **neueste Jahr zuerst**, höchstens 40 Einträge. Schlüssel wie bei `events`, dazu `plo` für die Play-offs der Elite League. Bei der WM zählt das Jahr des Finales. Steht der Sieger auch in `players`, bekommt er den Titel in seine Titelliste.

### `faces`: Fotos

Ein Eintrag pro Spieler: `"Spielername": "data:image/jpeg;base64,…"`. Erlaubt sind JPEG, PNG, WebP und GIF als Base64-Daten-URL. Die App schneidet jedes Foto quadratisch zu (bei Hochformat von oben, wo das Gesicht ist) und verkleinert es auf 256 × 256 Pixel. Am besten wirken Porträts, auf denen Kopf und Schultern zu sehen sind.

Fotos werden über den Namen zugeordnet. Groß- und Kleinschreibung, Leerzeichen, Bindestriche und Akzente spielen dabei keine Rolle: `max-muster.jpg` passt zu „Max Müster“ genauso wie zu „Max Muster“.

### `logos`: Turnier-Logos

`"Schlüssel": "data:image/png;base64,…"`. Am besten PNG mit durchsichtigem Hintergrund, höchstens 1,5 MB pro Logo.

| Schlüssel | gilt für |
|---|---|
| `wc`, `matchplay`, `gp` … | alle Turniere dieser Art (Schlüssel wie bei `events`) |
| `pc:3` | nur Players Series 3 |
| `pl:5` | nur Elite League, Abend 5 |
| `et:0` | nur das erste Euro-Tour-Turnier der Saison (zählt ab 0) |
| `ws:0` | nur das erste Global-Series-Turnier (zählt ab 0) |

Ein Logo mit Nummer hat Vorrang vor dem allgemeinen Logo seiner Turnierart.

---

## Die Tabelle (CSV)

- Erste Zeile: Spaltennamen. Nur `name` ist Pflicht, die Reihenfolge der Spalten ist egal.
- Trennzeichen: Semikolon, Komma oder Tab. Die App erkennt es selbst.
- Kommazahlen wie `96,5` sind erlaubt.
- Umlaute: Speichern als „CSV UTF-8“ ist am sichersten. Normales Excel-CSV geht aber auch.
- Ohne Kopfzeile gilt diese feste Reihenfolge: Name, Spitzname, Land, Geburtsjahr, Average, Doppel, Mentalität, Konstanz.

| Spalte | auch erkannt als | Inhalt |
|---|---|---|
| `name` | spieler, player | Name (Pflicht) |
| `spitzname` | nick, nickname | Spitzname |
| `land` | country, nation | Nation, z. B. `GER` |
| `geburtsjahr` | born, jahrgang | Geburtsjahr |
| `alter` | age | Alter (wenn kein Geburtsjahr) |
| `average` | avg, stärke | Stärke 40–110 |
| `doppel` | dbl | 1–20 |
| `mentalität` | mentalitaet, nerven | 1–20 |
| `konstanz` | consistency | 1–20 |
| `titel` | titles | Anzahl Titel |
| `majors` | | Anzahl Major-Titel |
| `wm` | wc | Anzahl WM-Titel |
| `typ` | type, gruppe | `nachwuchs` für Talente, sonst leer |

Beispiel:

```
name;spitzname;land;geburtsjahr;average;doppel;mentalitaet;konstanz;typ
Max Muster;Der Hammer;GER;1994;96,5;15;14;13;
Jan Voorbeeld;Tulpe;NED;1989;94,2;13;12;15;
Leo Talent;;AUT;2008;78;9;10;8;nachwuchs
```

---

## Fotos über den Dateinamen

Wählst du bei **Mod installieren** Bilder aus, nimmt die App den Dateinamen als Spielernamen: `Max Muster.jpg`, `Max_Muster.png` und `max-muster.webp` gehören alle zu „Max Muster“. Wählst du nur Bilder aus, wird daraus ein **Fotopaket**.

Für eigene Fotos ohne Mod gibt es außerdem **Mehr → Mods → Fotos & Logos**. Diese Fotos haben immer Vorrang.

---

## Nationen

`GER` Deutschland · `ENG` England · `NED` Niederlande · `SCO` Schottland · `WAL` Wales · `IRL` Irland · `NIR` Nordirland · `BEL` Belgien · `AUT` Österreich · `POL` Polen · `AUS` Australien · `USA` USA · `SWE` Schweden · `JPN` Japan · `SUI` Schweiz · `LAT` Lettland · `POR` Portugal · `CZE` Tschechien · `CAN` Kanada · `NZL` Neuseeland · `FRA` Frankreich · `HUN` Ungarn · `PHI` Philippinen · `DEN` Dänemark · `FIN` Finnland · `NOR` Norwegen · `ISL` Island · `ITA` Italien · `ESP` Spanien · `CRO` Kroatien · `SLO` Slowenien · `SVK` Slowakei · `SRB` Serbien · `ROU` Rumänien · `GRE` Griechenland · `TUR` Türkei · `CYP` Zypern · `MLT` Malta · `LTU` Litauen · `EST` Estland · `LUX` Luxemburg · `RUS` Russland · `UKR` Ukraine · `GIB` Gibraltar · `JER` Jersey · `GUE` Guernsey · `IOM` Isle of Man · `RSA` Südafrika · `KEN` Kenia · `CPV` Kap Verde · `ISR` Israel · `IND` Indien · `CHN` China · `HKG` Hongkong · `TPE` Taiwan · `KOR` Südkorea · `MGL` Mongolei · `MAS` Malaysia · `SGP` Singapur · `THA` Thailand · `BRA` Brasilien · `ARG` Argentinien · `SUR` Suriname · `MEX` Mexiko

Statt des Codes gehen auch der Name aus dieser Liste (zum Beispiel `Österreich`) und die üblichen Codes mit zwei Buchstaben (`DE`, `NL`, `AT` …). Andere Codes mit drei Buchstaben sind erlaubt; sie erscheinen mit einer weißen Fahne. Ohne gültige Angabe gilt `ENG`.

---

## Grenzen

| | höchstens |
|---|---|
| Spieler | 400 |
| Nachwuchs | 400 |
| Fotos | 1.500 |
| Logos | 200 |
| ein Foto in der Datei | 3 MB |
| ein Logo | 1,5 MB |
| Dateien bei einer Installation | 150 MB zusammen |
| Namen, Spitznamen | 40 Zeichen |
| Turniernamen | 50 Zeichen |

Ein Mod mit vielen Fotos braucht beim Installieren einen Moment. Lass die App dabei geöffnet.

---

## Was die App beim Einlesen prüft

Mods enthalten nur Daten, keinen Programmcode. Beim Einlesen gilt:

- Aus Texten werden Steuerzeichen und die Zeichen `< > " \` und Backtick entfernt. Ein Apostroph wird zu `’`.
- Zahlen werden auf die erlaubten Bereiche begrenzt. Unbekannte Felder, Turniere und Nationen-Angaben werden ignoriert oder ersetzt.
- Bilder werden nur als `data:image/…;base64` angenommen und neu gespeichert.
- Doppelte Spielernamen zählen nur einmal.
- Sicherungsdateien und Spielstände werden erkannt und nicht als Mod installiert.

---

## Rechte

Du bist selbst verantwortlich für die Inhalte, die du in einen Mod packst und weitergibst. Teile nur Namen, Fotos und Logos, an denen du die Rechte hast. Das gilt besonders für Fotos echter Personen und für geschützte Marken. Die App selbst enthält nur erfundene Spieler.
