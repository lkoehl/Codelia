# Codelia

Ein Blockeditor für den **Calliope mini 3**, der ganz im Browser läuft. Kinder
setzen Programme aus Blöcken zusammen, Codelia übersetzt sie in MicroPython,
baut daraus eine fertige `.hex`-Datei und überträgt sie per USB auf das Board.
Es gibt keinen Server, keine Konten und kein Tracking.

**Ausprobieren:** <https://codelia.lukaskoehl.de/>

![Codelia](public/og-image.png)

## Was Codelia kann

- **Blöcke, Python, Board:** Jeder Block erzeugt lesbares MicroPython, das neben
  der Arbeitsfläche mitläuft. Die Firmware steckt im Programm, die `.hex` entsteht
  im Browser.
- **Übertragen per USB:** In Chrome und Edge direkt per WebUSB. Fehlermeldungen des
  Boards erscheinen auf Deutsch, Ausgaben mit „gib aus“ im Feld „Ausgabe vom Calliope“.
  Wo es kein WebUSB gibt (Safari, iPad), lädt man die `.hex` herunter und kopiert
  sie auf das Laufwerk `MINI`.
- **Simulator:** Ein nachgebauter Calliope mini 3 mit LED-Matrix, bunten LEDs,
  Tasten, Ringpads, Motoren, Ton, Sensoren und Funk zu einem zweiten Test-Calliope.
  Wer etwas ändert, während das Programm läuft, sieht es sofort.
- **Für den Unterricht:** Stufen von „Einsteiger“ bis „Erweitert“, eine
  [Lernreihe](docs/LERNREIHE.md) mit Aufgabenkarten und Lösungen, eigene Aufgaben
  für die Klasse und Sicherungen mit dem Kürzel des Kindes im Dateinamen.
- **Offline:** Nach dem ersten Aufruf läuft Codelia als PWA ohne Internet. Für
  Schulen gibt es einen [fertigen Ordner](docs/SCHULBAU.md), der auf jedem
  Webserver läuft und keine fremden Server anfragt.
- **Datenschutz:** Projekte liegen nur im Browser (`localStorage`) und in
  Dateien, die man selbst sichert. Siehe
  [Datenschutz und Lizenzen](docs/datenschutz-lizenzen.md).

## Für Lehrkräfte

- [Einrichtung und Aufgaben](docs/EINRICHTUNG-LEHRKRAEFTE.md)
- [Lernreihe mit Lösungen](docs/LERNREIHE.md)
- [Datentypen im Unterricht](docs/DATENTYPEN.md)
- [Codelia auf dem eigenen Schulserver](docs/SCHULBAU.md)

Die USB-Übertragung ist bisher nur gegen eine Nachbildung des Boards getestet,
nicht im Klassenbetrieb mit vielen echten Geräten. Vor der ersten Stunde bitte
einmal mit einem Calliope ausprobieren; der Weg über die `.hex`-Datei
funktioniert immer.

## Entwickeln

Voraussetzungen: Node.js 22 und npm, für `npm run check` außerdem `python3`.

```bash
npm install
npm run dev     # Entwicklungsserver auf http://localhost:5173
npm run build   # Typprüfung und Produktionsbau nach dist/
npm run check   # alle Prüfungen ohne Browser (etwa eine Minute)
```

Die Browser-Tests (Playwright) sind ein eigenes Teilprojekt:

```bash
cd tests/e2e && npm ci && npx playwright test
```

Ohne Calliope lässt sich die Übertragung mit `?fakeboard` in der Adresse
ausprobieren (nur im Entwicklungsserver, siehe [scripts/fakeboard.md](scripts/fakeboard.md)).

| Befehl | Was er prüft |
| --- | --- |
| `npm run check:blocks` | Jeder Block erzeugt gültiges Python und Simulatorcode. |
| `npm run check:hex` | Zusatztreiber landen nur bei Bedarf in der `.hex`. |
| `npm run check:regressions` | Projektdateien, Speicherfehler, Simulator gegen CPython. |
| `npm run check:texte` | Die Aufgabenkarten nennen Blöcke so wie die Oberfläche. |
| `npm run check:board` | USB-Übertragung gegen eine Nachbildung des Boards. |
| `npm run check:ordner` | Ordner „Projekte“ und Sperren über mehrere Fenster. |
| `npm run check:klasse` | Testdateien und eine erzeugte Klasse mit 25 Kindern. |
| `npm run check:fuzz` | Zufällige Programme: Python gegen Simulator. |
| `npm run build:schule` | Fertiger Schulordner und ZIP-Datei in `dist-schule/`. |

Mehr dazu in [docs/TESTEN.md](docs/TESTEN.md), am echten Gerät in
[docs/HARDWARETEST.md](docs/HARDWARETEST.md).

### Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/blocks/` | Blockdefinitionen, Werkzeugkasten, Python-Erzeugung |
| `src/editor/`, `src/ui/` | Arbeitsfläche, Kopfleiste, Fenster |
| `src/sim/` | Simulator: dieselben Blöcke als JavaScript |
| `src/device/` | WebUSB-Übertragung (DAP.js) |
| `src/hex/` | `.hex` bauen (microbit-fs und Firmware) |
| `src/project/` | Speichern, Importieren, Aufgaben, Sicherungen |
| `firmware/` | MicroPython-Firmware des Calliope mini 3, siehe [firmware/README.md](firmware/README.md) |
| `scripts/` | Prüfungen, Fuzzer, Schulbau, Deployment |
| `tests/` | Browser-Tests und Testdateien |
| `spike/` | Erster Durchstich: ein Herz als `.hex`, ohne Editor |

Die Hardware- und API-Referenz steht in [docs/hardware-mini3.md](docs/hardware-mini3.md),
Versionen und Veröffentlichung in [CHANGELOG.md](CHANGELOG.md) und
[docs/release.md](docs/release.md). Die Arbeitsnotizen der bisherigen Entwicklung
(Plan, Audits, Roadmap) liegen ebenfalls in [docs/](docs/).

## Mitmachen

Fehlerberichte, Ideen aus dem Unterricht und Pull Requests sind willkommen,
siehe [CONTRIBUTING.md](CONTRIBUTING.md).

## Lizenz

Codelia ist freie Software unter der
[Europäischen Open-Source-Lizenz EUPL-1.2](LICENSE)
([amtliche deutsche Fassung](https://interoperable-europe.ec.europa.eu/collection/eupl/eupl-text-eupl-12)).
Sie dürfen Codelia kostenlos nutzen, verändern und weitergeben. Wer eine
veränderte Fassung weitergibt oder als Webseite betreibt, muss sie wieder unter
der EUPL veröffentlichen, den Quellcode offenlegen und die Urheber nennen.

Das Unterrichtsmaterial in [docs/LERNREIHE.md](docs/LERNREIHE.md),
[docs/DATENTYPEN.md](docs/DATENTYPEN.md) und
[docs/EINRICHTUNG-LEHRKRAEFTE.md](docs/EINRICHTUNG-LEHRKRAEFTE.md) steht zusätzlich
unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de):
Es darf für den Unterricht kopiert, angepasst und weitergegeben werden, mit
Namensnennung und unter derselben Lizenz.

Mit ausgeliefert werden Bestandteile anderer Projekte (Blockly, React, die
MicroPython-Firmware, Schriften), jeweils unter ihrer eigenen freien Lizenz. Die
Liste steht in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Calliope und Calliope mini sind Marken der Calliope gGmbH. Codelia ist ein
unabhängiges Projekt und steht in keiner Verbindung zur Calliope gGmbH.

© 2026 Lukas Köhl
