# Codelia

Blockly-Editor für den Calliope mini 3, als Website. Blöcke werden zu Python übersetzt
und im Browser in eine fertige `.hex` eingebettet — ohne Server.

- **Umsetzungsplan:** [docs/PLAN.md](docs/PLAN.md)
- **Hardware- und API-Referenz:** [docs/hardware-mini3.md](docs/hardware-mini3.md)
- **Durchstich zum Ausprobieren:** [spike/](spike/)

## Editor (Meilenstein 2)

Vite + React + TypeScript + Blockly. Blöcke → Python → `.hex`, alles im Browser.

```bash
npm install
npm run dev           # Entwicklung, http://localhost:5173
npm run build         # Typ-Check + Produktionsbuild nach dist/
npm run check:blocks  # jeder Block erzeugt gültiges Python und Simulatorcode?
npm run check:hex     # Zusatztreiber liegen nur bei Bedarf in der .hex
```

Die 1,2-MB-Firmware wird beim Bauen direkt aus `firmware/calliope-v3.hex` in das
Bundle eingebettet — es gibt keinen Server und keinen Download zur Laufzeit.
Projekte liegen automatisch im `localStorage`, Format siehe `src/project/storage.ts`.

Projekte lassen sich anlegen, umbenennen, kopieren und löschen; alles liegt im
`localStorage` dieses Browsers. Zum Mitnehmen auf ein anderes Gerät gibt es Sichern
und Öffnen als `.codelia.json`-Datei. Der Produktionsbuild ist eine PWA und läuft
nach dem ersten Aufruf offline — die Firmware steckt im vorgehaltenen Bundle.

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

Zwei Wege aufs Board: In Chrome und Edge überträgt der Editor direkt per WebUSB und
zeigt die serielle Ausgabe des Boards an. Wo es kein WebUSB gibt — Safari, iPad —
bleibt der Download, und die Datei wandert von Hand auf das Laufwerk `MINI`.

Unter den fortgeschrittenen Blöcken gibt es außerdem Funk: Calliope in derselben
Gruppe können kurze Textnachrichten senden und empfangen. Im Simulator steht dafür
ein zweiter, lokaler Test-Calliope bereit.

```bash
cd spike && npm install && node build-hex.mjs
```

Erzeugt `spike/programm.hex`. Diese Datei auf das USB-Laufwerk `MINI` kopieren —
auf dem Board sollte ein Herz blinken.
