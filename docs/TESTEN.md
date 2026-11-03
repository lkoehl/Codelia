# Testen in Codelia

Stand: 3. November 2026. Alles hier läuft am Rechner. **Nicht** getestet sind der echte Calliope mini 3, iPad, Chromebook und Screenreader; dafür gibt es die Checkliste in [EINRICHTUNG-LEHRKRAEFTE.md](EINRICHTUNG-LEHRKRAEFTE.md) (Abschnitt 8) und den Gerätecheck unten.

## Auf einen Blick

| Was | Befehl | Findet |
| --- | --- | --- |
| Blöcke und Beispiele | `npm run check:blocks` | Jeder Block und jedes Beispiel erzeugt gültiges Python und gültigen Simulatorcode |
| Firmware und .hex | `npm run check:hex` | Aufbau der .hex, schneller USB-Weg, Größenfehler |
| Regressionen (111) | `npm run check:regressions` | Speichern/Laden, Aufgaben, Variablen und Datentypen, Simulator gegen echtes Python (CPython mit Calliope-Attrappe), Lernreihe, Gerätecheck |
| Texte der Lernreihe | `npm run check:texte` | Jeder Name in „…“ in den Aufgabenkarten und Lehrkraft-Hinweisen steht wirklich so auf dem Bildschirm; Karten bleiben unter 600 Zeichen |
| Alle schnellen Prüfungen | `npm run check` | Block-, Hex-, Regressions- und Textprüfung nacheinander |
| Browser-Tests | `cd tests/e2e && npm ci && npx playwright test` | Bedienung im echten Chrome: Lernreihe, Aufgaben, mehrere Fenster, Schrittmodus, Offline, Barrierefreiheit, Bilder |

`check:regressions` läuft auch teilweise: `NUR="Neustart|Variable löschen" npm run check:regressions`. Eine rote Prüfung bricht die anderen nicht ab; am Ende steht die Liste, der Exit-Code ist 1.

## Browser-Tests (`tests/e2e`)

- Eigenes Teilprojekt, damit die Abhängigkeiten der App unberührt bleiben. Einmal `npm ci` in `tests/e2e`. Es nimmt das installierte Google Chrome; ohne Chrome `E2E_KANAL=chromium npx playwright install chromium`.
- `npx playwright test` baut die App im Testmodus nach `dist-test`, startet `vite preview` (Port 4173, änderbar mit `E2E_PORT`) und läuft in rund zwei Minuten durch. Eine Datei: `npx playwright test tempo`. Bei Fehlern liegen Bild und Ablaufprotokoll in `test-results/`, den Bericht öffnet `npx playwright show-report`.
- `befunde.spec.ts`: ein Test je Fehler, den die unabhängige Prüfung von Phase 5 gefunden hat. Alle zwölf schlagen auf dem Stand davor fehl.
- **Galerie** (`npx playwright test galerie`): acht Bildschirmzustände in vier Größen (Handy, Tablet, Laptop, Beamer) als Bilder in `tests/e2e/galerie/` (`laptop-start.png` …). Dazu `*.zielgroessen.json` (Tippflächen unter 44 Pixel bei Touch) und die Prüfung, dass nichts waagerecht scrollt. Die Bilder sind zum Anschauen da, kein Pixelvergleich.
- **Barrierefreiheit** (`a11y.spec.ts`): axe-core je Zustand. Bewusst offene Verstöße gehören als `"Zustand: Regel"` in `tests/e2e/a11y-bekannt.json`; neue lassen den Test scheitern. Blockly selbst ist ausgenommen. Axe findet nur einen Teil der Probleme: Tastatur und Screenreader bleiben Handarbeit.

## Zugänge in der App (`window.__codelia`)

`workspace`, `maschine` (`laeuft`, `wartetAufSchritt`, `aktiverBlock`, `zeitfaktor`), `zustand()` (Projekt, Stufe, Aufgabe, ungesichert, gespeicherte Version), `getProgram()`, `getPython()`, `getSimJs()`, `getHex()`, `loadProgram(json)`. Mit `maschine.zeitfaktor = 20` laufen alle Wartezeiten zwanzigmal so schnell (nur für Tests; sonst 1). In den Tests: `schnell(page)` und `zustand(page)` aus `tests/e2e/helfer.ts`.

## Gerätecheck

Im Fenster „Über Codelia“ → „Gerät prüfen“: HTTPS, USB, Offline-Betrieb, Speichern, dauerhafter Speicher, Ordner „Projekte“, mehrere Fenster, freier Platz. Was nicht in Ordnung ist, erklärt das i-Zeichen. Gedacht für die 15 Minuten vor der ersten Stunde, einmal je Gerätetyp der Schule. Die Bewertung steht in `src/pwa/geraetepruefung.ts` und ist ohne Browser testbar.

## Einen Fehler festhalten

1. Test schreiben (Browser: `befunde.spec.ts`; reine Logik: eine `pruefung(...)` in `scripts/regressioncheck.mjs`) und **rot** sehen.
2. Beheben.
3. Gegenprobe: Die Korrektur kurz zurücknehmen und prüfen, dass der Test wirklich scheitert. Ein Test, der nie rot wird, schützt nichts.

## Stand und Lücken

- In Arbeit, **noch nicht geprüft und nicht committet**: Zufallsprüfer (`scripts/fuzz`), Attrappe des Boards (`src/device/fakeBoard.ts`, `scripts/boardcheck.mjs`, Naht in `calliope.ts`), Testklasse mit Beispieldateien (`scripts/klasse`, `scripts/klassencheck.mjs`, `tests/fixtures`). Bis zur Durchsicht liegen sie nur im Arbeitsverzeichnis und sind in keinem npm-Skript und nicht in der CI.
- Offen aus der Prüfung von Phase 5: Die Zählschleife nimmt beim Hineinziehen die erste vorhandene Zahlvariable; eine Aufgabe mit gleicher Kennung ersetzt eine bereits geöffnete nicht; bei eingeschränkter Aufgabe tun einzelne Schalter unter „Erweiterungen“ nichts.
- Aus der Galerie: Auf dem Handy belegt der Werkzeugkasten zwei Drittel der Breite. Langsam und Schritt für Schritt sind auf schmalen Bildschirmen mühsam, weil „Weiter“ nur im Simulator-Reiter steht.
- CI: `.github/workflows/tests.yml` führt die Prüfungen und die Browser-Tests (mit Chromium statt Chrome) bei jedem Push und jeder Pull Request aus und hebt Bericht, Fehlerbilder und Galerie als Artefakt auf. Der Workflow ist geschrieben, aber noch nicht auf GitHub gelaufen. Der Deploy (`deploy-synology.yml`) führt nur die schnellen Prüfungen aus.
