# Codelia

Blockly-Editor für den Calliope mini 3, als Website. Blöcke werden zu Python übersetzt
und im Browser in eine fertige `.hex` eingebettet — ohne Server.

- **Umsetzungsplan:** [docs/PLAN.md](docs/PLAN.md); **Audit und weiterer Weg:** [docs/AUDIT-PLAN-2026-11-02.md](docs/AUDIT-PLAN-2026-11-02.md), [docs/ROADMAP.md](docs/ROADMAP.md)
- **Hardware- und API-Referenz:** [docs/hardware-mini3.md](docs/hardware-mini3.md)
- **Durchstich zum Ausprobieren:** [spike/](spike/)
- **Für Lehrkräfte:** [Einrichtung und Aufgaben](docs/EINRICHTUNG-LEHRKRAEFTE.md), [Lernreihe mit Lösungen](docs/LERNREIHE.md), [Datentypen](docs/DATENTYPEN.md)
- **Veröffentlichen:** läuft von Hand mit `npm run deploy`, siehe [docs/deploy.md](docs/deploy.md)
- **Testen:** [docs/TESTEN.md](docs/TESTEN.md); am Gerät: [docs/HARDWARETEST.md](docs/HARDWARETEST.md)

## Editor (Meilenstein 2)

Vite + React + TypeScript + Blockly. Blöcke → Python → `.hex`, alles im Browser.

```bash
npm install
npm run dev           # Entwicklung, http://localhost:5173
npm run build         # Typ-Check + Produktionsbuild nach dist/
npm run check         # alle Prüfungen ohne Browser nacheinander (rund 30 Sekunden, braucht python3)
npm run check:blocks  # jeder Block erzeugt gültiges Python und Simulatorcode?
npm run check:hex     # Zusatztreiber liegen nur bei Bedarf in der .hex
npm run check:regressions # Projektdateien, Speicherfehler, Simulator und Sprachverhalten
npm run check:texte   # die Namen in den Aufgabenkarten der Lernreihe stimmen mit der Oberfläche überein
npm run check:board   # die USB-Übertragung gegen eine Nachbildung des Boards
npm run check:ordner  # Ordner „Projekte“ und Sperren für mehrere Fenster gegen Attrappen
npm run check:klasse  # 184 Testdateien und eine erzeugte Klasse mit 25 Kindern
npm run check:fuzz    # zufällige Programme: Python gegen Simulator
npm run check:fuzz:selbst # Selbsttest des Zufallsprüfers (Erzeuger, Läufer, Verkleinerer, Baseline)
npm run test:e2e      # Browser-Tests (Playwright, eigenes Teilprojekt tests/e2e; einmal `npm ci` dort)
npm run build:schule  # Schulbau: fertiger Ordner und ZIP in dist-schule/ (ohne Node und npm lauffähig), siehe docs/release.md
npm run check:schulbau # Schulbau bauen, den Ordner prüfen und den Selbsttest der Prüfung (einige Sekunden bis eine halbe Minute)
npm run test:schulbau # Browser-Test des Schulbaus unter einem Unterordner (Port 4180)
```

Was jede Prüfung abdeckt, wie man einen Fehler festhält und was sich nur am echten Gerät
prüfen lässt, steht in [docs/TESTEN.md](docs/TESTEN.md).

Die 1,2-MB-Firmware wird beim Bauen direkt aus `firmware/calliope-v3.hex` in das
Bundle eingebettet — es gibt keinen Server und keinen Download zur Laufzeit.
Projekte liegen automatisch im `localStorage`, Format siehe `src/project/storage.ts`.

Projekte lassen sich anlegen, umbenennen, kopieren und löschen; alles liegt im
`localStorage` dieses Browsers. Zum Mitnehmen auf ein anderes Gerät gibt es Sichern
und Öffnen als `.codelia.json`-Datei. Der Produktionsbuild ist eine PWA und läuft
nach dem ersten Aufruf offline — die Firmware steckt im vorgehaltenen Bundle.

Projektformat 4 enthält auch die aktivierten Erweiterungen und Zusatzbereiche.
Vorhandene Projekte aus Format 3 bleiben lesbar; benötigte Werkzeugbereiche
werden aus ihren Blöcken rekonstruiert. Einzeldateien aus Format 2 werden ebenfalls
importiert. Importe werden vor dem Projektwechsel in einem separaten Arbeitsraum
geprüft. Ein Speicherfehler bleibt sichtbar und bietet eine direkte Dateisicherung.

Für einen Gerätewechsel oder als Vorsorge lässt sich außerdem eine vollständige
Projektsammlung als `.codelia-sammlung.json` sichern und wiederherstellen. Codelia
hat keine Konten, keine Cloud und kein Tracking; Details zu Datenschutz, Lizenzen,
Versionen und dem Veröffentlichungsablauf stehen in
[docs/datenschutz-lizenzen.md](docs/datenschutz-lizenzen.md),
[CHANGELOG.md](CHANGELOG.md) und [docs/release.md](docs/release.md).

Ausprobieren ohne Board: Der Simulator zeigt einen nachgebauten Calliope mini 3.
Ein Klick auf **Ausprobieren** lässt das Programm dort laufen — LED-Matrix, bunte LEDs,
Tasten, Ringpads, Motoren und Ton. Dafür entsteht aus denselben Blöcken ein
zweites Programm in JavaScript (`src/sim/`). Ändert man etwas, während es läuft,
startet der Simulator von allein neu.

Der Simulator zeigt nur Einstellungen für angeschlossene, aktive Blöcke:
beispielsweise den Temperaturregler beim Temperaturblock. Lose und ausgeschaltete
Blöcke zählen nicht. Beim SCD40 richtet sich die Auswahl auch nach dem Messwert
im Dropdown. Das Herzprogramm bleibt der schlichte Einstieg ohne geführte Aufgaben.

Zwei Wege aufs Board: In Chrome und Edge überträgt der Editor direkt per WebUSB;
Abstürze des Programms erscheinen auf Deutsch, und „gib aus“ schreibt in das Feld
„Ausgabe vom Calliope“. Wo es kein WebUSB gibt — Safari, iPad —
bleibt der Download, und die Datei wandert von Hand auf das Laufwerk `MINI`.
Ohne Calliope lässt sich die Übertragung mit `?fakeboard` in der Adresse ausprobieren
(nur `npm run dev` und der Testbau, siehe [scripts/fakeboard.md](scripts/fakeboard.md)).

`check:regressions` führt ausgewählte generierte Programme sowohl mit CPython
(und einer kleinen Calliope-API-Attrappe) als auch mit der Simulator-Maschine aus.
Geprüft werden unter anderem Listen-Grenzfälle, Rechnen, Bedingungen, Schleifen,
Temperatur und Textumwandlung. Das ersetzt nicht die Abnahme am echten mini 3.

Über „Erweiterungen“ lässt sich außerdem Funk einblenden: Calliope in derselben
Gruppe können kurze Textnachrichten senden und empfangen. Im Simulator steht dafür
ein zweiter, lokaler Test-Calliope bereit.

```bash
cd spike && npm install && node build-hex.mjs
```

Erzeugt `spike/programm.hex`. Diese Datei auf das USB-Laufwerk `MINI` kopieren —
auf dem Board sollte ein Herz blinken.
