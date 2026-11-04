# Testen in Codelia

Stand: 3. November 2026. Alles hier läuft am Rechner. **Nicht** getestet sind der echte Calliope mini 3, iPad, Chromebook und Screenreader; dafür gibt es den Protokollbogen [HARDWARETEST.md](HARDWARETEST.md), die kurze Checkliste in [EINRICHTUNG-LEHRKRAEFTE.md](EINRICHTUNG-LEHRKRAEFTE.md) (Abschnitt 8) und den Gerätecheck unten. Laut [PLAN.md](PLAN.md) wurde am 11.09.2026 (Stand `fbc3e5d`) einmal von Hand am Gerät beobachtet, dass `main.py` über die REPL ankommt; ein Protokoll dieses Tests gibt es nicht. Seitdem wurden ein Skript je Datei, die Treiberdateien über die REPL, das Aufräumen alter Treiber und das Zerlegen der Antwort geändert. Der heutige Stand ist am Gerät nicht geprüft; maßgeblich ist [HARDWARETEST.md](HARDWARETEST.md).

## Auf einen Blick

`npm run check` führt alle Prüfungen ohne Browser nacheinander aus (rund 30 Sekunden, braucht `python3`). Die Browser-Tests laufen getrennt.

| Was | Befehl | Findet |
| --- | --- | --- |
| Blöcke und Beispiele | `npm run check:blocks` | Jeder Block und jedes Beispiel erzeugt gültiges Python und gültigen Simulatorcode |
| Firmware und .hex | `npm run check:hex` | Aufbau der .hex, schneller USB-Weg, Größenfehler |
| Regressionen (183) | `npm run check:regressions` | Speichern/Laden, Aufgaben, Variablen und Datentypen, Simulator gegen echtes Python (CPython mit Calliope-Attrappe), Lernreihe, Gerätecheck, Dateinamen, Übertragungsprotokoll, Auswertung der Probe am Calliope, Bericht, Vergleiche, Rundung und int()-Regeln des Simulators, Rest und Runden, Taste A+B, Listenfelder und Zählvariable |
| Texte der Lernreihe | `npm run check:texte` | Jeder Name in „…“ in den Aufgabenkarten und Lehrkraft-Hinweisen steht wirklich so auf dem Bildschirm; Karten bleiben unter 600 Zeichen |
| Übertragung ohne Gerät | `npm run check:board` | Die USB-Übertragung und die Probe am Calliope gegen eine Nachbildung des Boards (48 Prüfungen), siehe `scripts/fakeboard.md` |
| Ordner „Projekte“ und Fenster | `npm run check:ordner` | Der Ordner (`ordner.ts`) gegen einen nachgebildeten Ordner, auch einen ohne Unterscheidung von Groß- und Kleinschreibung wie Windows und macOS: Eine Datei eines anderen Projekts wird nie überschrieben oder gelöscht, „Test“ und „test“ teilen sich keine Datei, Lesefehler sind keine leere Liste; die Sperren für mehrere Fenster (`sperre.ts`) gegen eine Nachbildung von `navigator.locks`. Die Nachbildungen stehen in `scripts/browser-attrappen.mjs` |
| Testklasse | `npm run check:klasse` | 182 Dateien (kaputt, riesig, fremde Version …) und eine erzeugte Klasse mit 25 Kindern durch dieselben Wege wie in der App, siehe `tests/fixtures/README.md` |
| Zufallsprüfer | `npm run check:fuzz` | Zufällige Programme laufen in Python und im Simulator; Abweichungen werden auf das kleinste Beispiel verkleinert; mit `--streng` scheitert auch eine noch nicht entschiedene („offene“) Abweichung, siehe `scripts/fuzz/README.md` |
| Browser-Tests | `cd tests/e2e && npm ci && npx playwright test` | Bedienung im echten Chrome: Lernreihe, Aufgaben, mehrere Fenster, Ordner „Projekte“ (`ordner.spec.ts`, mit dem privaten Speicher der Seite statt des Ordnerdialogs), Schrittmodus, Offline, Übertragung (Fakeboard), Testklasse, Barrierefreiheit, Bilder |

`check:regressions`, `check:board` und `check:klasse` laufen auch teilweise: `NUR="Neustart|Variable löschen" npm run check:regressions`. Eine rote Prüfung bricht die anderen nicht ab; am Ende steht die Liste, der Exit-Code ist 1.

## Die drei Werkzeuge, die ohne Gerät und ohne Klasse prüfen

- **Fakeboard** (`src/device/fakeBoard.ts`): ein Calliope mini aus Software. Die Übertragung (`calliope.ts`, `repl.ts`) spricht mit ihm wie mit dem echten Gerät: rohe REPL, Flashen, Dateisystem, Absturzmeldung, Abziehen. `npm run check:board` prüft damit die Übertragung; im Browser macht `?fakeboard` (nur `npm run dev` und der Testbau) die Oberfläche ohne Calliope ausprobierbar, Szenarien wie `?fakeboard=absturz` stehen in `scripts/fakeboard.md`. Der normale Bau enthält es nicht. Es kann Zeitverhalten (UART-Verlust, Pausen) nicht belegen: Das bleibt Sache des echten Geräts.
- **Zufallsprüfer** (`scripts/fuzz`): erzeugt Programme aus 58 Blocktypen und lässt sie zweimal laufen, einmal als Python (mit einer Nachbildung der Calliope-Module nach dem Firmware-Quelltext) und einmal im Simulator. Ein Lauf mit festen Startzahlen ist reproduzierbar. `bekannt.json` trennt **neu** (Exit 1), **offen** (bekannt, noch nicht behoben) und **hingenommen** (steht in [DATENTYPEN.md](DATENTYPEN.md)). Ein Eintrag ohne Treffer über viele Läufe ist wohl behoben und kann weg.
- **Testklasse** (`scripts/klasse`, `tests/fixtures`): 182 Dateien mit der erwarteten Wirkung je Datei in `erwartung.json`; ein `befund` dort ist ein bekannter Mangel. `npm run klasse:erzeugen` macht eine Klasse mit beliebig vielen Kindern (Sicherung, Einzeldateien oder localStorage-Inhalt für den Browser). `tests/e2e/klasse.spec.ts` öffnet jede Datei im echten Chrome.

## Browser-Tests (`tests/e2e`)

- Eigenes Teilprojekt, damit die Abhängigkeiten der App unberührt bleiben. Einmal `npm ci` in `tests/e2e`. Es nimmt das installierte Google Chrome; ohne Chrome `E2E_KANAL=chromium npx playwright install chromium`.
- `npx playwright test` baut die App im Testmodus nach `dist-test`, startet `vite preview` (Port 4173, änderbar mit `E2E_PORT`) und läuft in rund drei Minuten durch (295 Tests). Eine Datei: `npx playwright test tempo`. Bei Fehlern liegen Bild und Ablaufprotokoll in `test-results/`, den Bericht öffnet `npx playwright show-report`. Vom Hauptordner aus: `npm run test:e2e`.
- `schmal.spec.ts` (Handy hochkant und quer: Werkzeugkasten, zugeklappte Aufgabe, „Weiter“ im Editor) und `eingaben.spec.ts` (Knopf „A+B“ im Bild) und `bloecke.spec.ts` (neue Blöcke im Werkzeugkasten); `tempo.spec.ts` prüft auch „Text schnell“ und die rote Markierung des Fehlerblocks.
- `befunde.spec.ts`: ein Test je Fehler, den die unabhängige Prüfung von Phase 5 gefunden hat. Alle schlagen auf dem Stand davor fehl.
- `speichern.spec.ts`: Was ein Kind ändert, ist nach dem Neuladen noch da (Autosave, Umbenennen, Verlassen der Seite über `pagehide` und `visibilitychange`), die Knöpfe der Konfliktleiste („Meine Version behalten“, „Als Kopie speichern“), die Rückfrage beim Öffnen einer vorhandenen Datei („Ersetzen“, „Als Kopie öffnen“), das Löschen des offenen Projekts und der volle Browserspeicher. Das Verstecken der Seite wird dort nachgestellt (Zustand „hidden“ gesetzt, `visibilitychange` ausgelöst): Ein echter Wechsel in eine andere App am iPad bleibt Handarbeit.
- `klassenbetrieb.spec.ts`: Die meisten Tests schreiben direkt in die versteckten Dateifelder. Drei gehen den Weg des Kindes über die sichtbaren Knöpfe: „Sicherung wiederherstellen“ (nach dem Aufklappen von „Alle Projekte sichern“, mit Dateiauswahl), „Datei öffnen“ (Dateiauswahl) und „Alle Projekte sichern“ (Download mit Dateiname und Inhalt).
- **Galerie** (`npx playwright test galerie`): acht Bildschirmzustände in vier Größen (Handy, Tablet, Laptop, Beamer) als Bilder in `tests/e2e/galerie/` (`laptop-start.png` …). Dazu `*.zielgroessen.json` (Tippflächen unter 44 Pixel bei Touch) und die Prüfung, dass nichts waagerecht scrollt. Die Bilder sind zum Anschauen da, kein Pixelvergleich.
- **Barrierefreiheit** (`a11y.spec.ts`): axe-core je Zustand. Bewusst offene Verstöße gehören als `"Zustand: Regel"` in `tests/e2e/a11y-bekannt.json`; neue lassen den Test scheitern. Dazu die Tastaturführung der Fenster „Über Codelia“ und „Neue Variable“ (Fokus im Fenster, Tab im Kreis, Escape). Blockly selbst ist ausgenommen. Axe findet nur einen Teil der Probleme: Tastatur und Screenreader bleiben Handarbeit.

## Zugänge in der App (`window.__codelia`)

`workspace`, `maschine` (`laeuft`, `wartetAufSchritt`, `aktiverBlock`, `zeitfaktor`), `zustand()` (Projekt, Stufe, Aufgabe, ungesichert, gespeicherte Version), `getProgram()`, `getPython()`, `getSimJs()`, `getHex()`, `loadProgram(json)`. Mit `maschine.zeitfaktor = 20` laufen alle Wartezeiten zwanzigmal so schnell (nur für Tests; sonst 1). In den Tests: `schnell(page)` und `zustand(page)` aus `tests/e2e/helfer.ts`.

## Gerätecheck

Im Fenster „Über Codelia“ → „Gerät prüfen“: HTTPS, USB, Offline-Betrieb, Speichern, dauerhafter Speicher, Ordner „Projekte“, mehrere Fenster, freier Platz. Was nicht in Ordnung ist, erklärt das i-Zeichen. Gedacht für die 15 Minuten vor der ersten Stunde, einmal je Gerätetyp der Schule. Die Bewertung steht in `src/pwa/geraetepruefung.ts` und ist ohne Browser testbar.

Mit angeschlossenem Calliope kommt „Calliope prüfen“ dazu (`pruefeBoard` in `calliope.ts`, Fragen in `boardProbe.ts`, Bewertung in `src/pwa/boardpruefung.ts`): Es fragt lesend nach Firmware, Dateien, freiem Speicher und der Länge von `main.py` und vergleicht sie mit dem, was die letzte Übertragung geschrieben hat (nur die Länge, nicht den Inhalt; die Treiberdateien nicht). Namen fremder Dateien auf dem Calliope erscheinen als „…“. Das Programm auf dem Calliope startet danach neu. „Bericht kopieren“ (`src/pwa/bericht.ts`) legt Gerätecheck, Antworten und das Übertragungsprotokoll (`src/device/protokoll.ts`: die letzten 200 Zeilen mit Uhrzeit und Dauer, nie Programmtext, Steuerzeichen als `\x04` geschrieben) als Text in die Zwischenablage; ist das nicht erlaubt, steht er zum Markieren da. So lassen sich Ergebnisse vom Gerät auswerten, ohne das Gerät zu haben: [HARDWARETEST.md](HARDWARETEST.md).

## Einen Fehler festhalten

1. Test schreiben (Browser: `befunde.spec.ts`; reine Logik: eine `pruefung(...)` in `scripts/regressioncheck.mjs`; Dateien: in `tests/fixtures`) und **rot** sehen.
2. Beheben.
3. Gegenprobe: Die Korrektur kurz zurücknehmen und prüfen, dass der Test wirklich scheitert. Ein Test, der nie rot wird, schützt nichts. Alle drei Werkzeuge oben wurden so geprüft (eingepflanzte Fehler: 30 beim Fakeboard, 66 bei der Testklasse, ein Saboteur im Selbsttest des Zufallsprüfers).

## Was die Werkzeuge gefunden haben (und behoben ist)

- Eine Reihe von mehr als 201 Blöcken wurde gespeichert, ließ sich aber nicht mehr öffnen oder aus einer Sicherung wiederherstellen; sehr lange Reihen meldeten englisch „Maximum call stack size exceeded“. Jetzt zählen nur verschachtelte Blöcke als Tiefe.
- Übertragung: Ein zweiter Klick startete eine zweite Übertragung; Abziehen mitten im Flashen ließ die Oberfläche auf „verbunden“ hängen; ein Emoji an der Grenze zweier Schreibstücke wurde zerstört.
- Phase 2 der Roadmap (Klassenbetrieb): Eine Sicherung scheiterte ganz bei einem beschädigten Projekt und doppelte sich beim zweiten Wiederherstellen; auf gemeinsamen Geräten öffnete eine Aufgabe das Projekt eines anderen Kindes; zwei verschiedene Aufgaben mit derselben Kennung wurden verwechselt; Latin-1-Dateien öffneten mit zerstörten Umlauten; absurde Koordinaten, Steuerzeichen in Texten und gleichnamige Variablen erzeugten Konsolenfehler oder ungültigen Code (`tests/e2e/klassenbetrieb.spec.ts`).
- Sicherungen: Die Meldung nannte nicht, welches Projekt beschädigt ist; zu alte oder neue Fassungen meldeten „keine Projektsicherung“; alle Sicherungen hießen gleich (jetzt mit Kürzel); eine Sicherung als einzelnes Projekt geöffnet bekam keinen Hinweis; Projektnamen aus Leerzeichen oder mit Steuerzeichen, und zu lange Dateinamen.
- Simulator: Ganze Zahlen ab etwa 3·10¹³ erschienen mit Nachkommastellen.
- Phase 4 der Roadmap (Simulator gleich Board): Zwei Listen waren nur gleich, wenn es dieselbe war, und `[10] < [9]` zählte als wahr (JavaScript vergleicht Text); Zahl und Text waren mit `=` gleich (`1 = "1"`) und mit `<` still falsch; eine Variable ohne Wert ließ das Programm mit „NaN“ weiterlaufen und eine Farbe aus dem falschen Eingang wurde still weiß; „ändere um“ mit einem Text hängte Text an; die Wartezeit aus einem leeren Text war 0; `"1_000"` war keine Zahl; Texte in Listen hatten immer einfache Anführungszeichen; Funknachrichten über 29 Bytes kamen ganz an; genau halbe vierte Stellen rundeten immer auf.

## Stand und Lücken

- Offen, bekannt („offen“ in `scripts/fuzz/bekannt.json`, ⚠ in `check:board`, `befund` in `tests/fixtures/erwartung.json`): Beim schnellen Weg liest die App nicht selbst zurück, ob `main.py` unverändert ankam (`zeichenverlust`): „Calliope prüfen“ zeigt es von Hand, das selbsttätige Zurücklesen wartet auf Schritt 1.4 des Hardwaretests; der Simulator weicht nur noch in bewusst hingenommenen Fällen vom Board ab ([DATENTYPEN.md](DATENTYPEN.md)); eine UTF-16-Datei ohne Kennung öffnet nur Chrome (`utf16le`).
- Aus der Galerie: Auf dem Handy belegt der Werkzeugkasten zwei Drittel der Breite. Langsam und Schritt für Schritt sind auf schmalen Bildschirmen mühsam, weil „Weiter“ nur im Simulator-Reiter steht.
- CI: `.github/workflows/tests.yml` führt `npm run check` und die Browser-Tests (mit Chromium statt Chrome) bei jedem Push und jeder Pull Request aus und hebt Bericht, Fehlerbilder und Galerie als Artefakt auf. Der Workflow ist geschrieben, aber noch nicht auf GitHub gelaufen; dieselben Schritte liefen im frischen Klon grün (macOS, Chrome statt Chromium). Der Deploy (`deploy-synology.yml`) führt nur die schnellen Prüfungen aus.
