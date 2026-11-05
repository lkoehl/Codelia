# Codelia — Umsetzungsplan

Übergabedokument. Wer hier weitermacht, liest zuerst diese Datei und dann
`docs/hardware-mini3.md`. Beide sind die Faktenbasis; sie wurden aus Quellcode
verifiziert, nicht aus Dokumentation abgeschrieben.

## Ziel

Eine **Website**, auf der man den **Calliope mini 3** mit **Blockly** programmiert.
Vorbild in der Funktion sind MakeCode und Open Roberta, im Aussehen und in der
Blockauswahl bewusst nicht — die Oberfläche soll eigenständig sein.

Blöcke → Python → fertige `.hex` → aufs Board.

## Nicht-Ziele (bewusst ausgeschlossen)

- Kein Login, keine Konten, keine Cloud, kein Tracking. Alles bleibt im Browser.
- Keine Beispielaufgaben oder Unterrichtsmaterialien.
- Keine externen Sensoren und Grove-Module in Version 1.
- Kein Server. Das Projekt ist eine statische Seite.
- Kein Nachbau des MakeCode-Compilers. Begründung siehe unten.

## Randbedingungen

- Einsatz privat **und** in der Schule. Daraus folgt: Offline-Betrieb per PWA ist Pflicht,
  Datensparsamkeit ist Designvorgabe, nicht Beiwerk.
- **Soll auf dem iPad benutzbar sein.** Safari hat kein WebUSB, kein Web Serial und kein
  Web Bluetooth. Auf dem iPad gibt es deshalb nur einen Weg: `.hex` herunterladen, in der
  Dateien-App auf das Laufwerk `MINI` kopieren.
  → **Der Download-Weg ist der Hauptweg. WebUSB ist der Komfort-Bonus am Rechner.**
  Nie umgekehrt bauen.

## Stand: was bereits fertig und verifiziert ist

| Was | Wo | Status |
|---|---|---|
| Hardware- und Pin-Referenz | `docs/hardware-mini3.md` | aus CODAL-Quellcode verifiziert |
| MicroPython-Firmware mini 3 | `firmware/calliope-v3.hex` | eingecheckt, Herkunft dokumentiert |
| Python → fertige .hex | `spike/build-hex.mjs` | laut M1 am 11.09.2026 von Hand am Gerät beobachtet (kein Protokoll im Repo) |
| Blockly-Editor, Blockkatalog v1 | `src/` | Editor und .hex-Download laut M2 am 11.09.2026 von Hand am Gerät beobachtet; die Blöcke des Katalogs am Gerät **nicht** ausprobiert (M3) |
| WebUSB-Übertragung und Konsole | `src/device/` | gebaut; laut M4 am 11.09.2026 einmal von Hand beobachtet, dass `main.py` über die REPL ankommt, seitdem mehrfach geändert: der heutige Stand ist **am Gerät nicht geprüft** (maßgeblich: `docs/HARDWARETEST.md`) |
| Simulator | `src/sim/` | gebaut, im Browser geprüft |

Der Durchstich ist damit **auf Software-Seite bewiesen**: `@microbit/microbit-fs@0.9.2`
liest die Calliope-Firmware mit Board-ID `0x9903`, findet 20.480 Bytes Dateisystem,
schreibt `main.py` hinein und erzeugt eine gültige Intel-Hex von 1,19 MB. Der Test läuft mit:

```bash
cd spike && npm install && node build-hex.mjs
```

**Zu diesem Zeitpunkt noch nicht bewiesen:** dass die erzeugte Hex auf einem echten mini 3 startet.
Das war der erste Schritt unten (M1) und braucht Hardware; laut M1 wurde er am 11.09.2026
von Hand erledigt, ein Protokoll davon gibt es im Repo nicht.

## Warum MicroPython und nicht der MakeCode-Weg

MakeCode übersetzt Blöcke in Static TypeScript und kompiliert das mit einem in
TypeScript geschriebenen Compiler im Browser zu ARM-Thumb-Maschinencode, der gegen einen
vorkompilierten C++-Kern gelinkt wird. Das ist schnell und serverlos, aber der
Codegenerator plus das Base-Image-Linking sind Jahre Teamarbeit. Ein Fork von `pxt` +
`pxt-calliope` würde bedeuten, eine riesige fremde Codebasis zu pflegen und gegen deren
Oberfläche zu arbeiten — das Gegenteil des Projektziels.

Der Preis von MicroPython ist Ausführungstempo auf dem Board. Für Anzeige, Sensoren, Töne
und Motoren ist das irrelevant. Spürbar wird es nur bei schnellen Neopixel-Animationen,
sehr engen Schleifen und Audio-Synthese.

## Festgelegte Architektur

| Baustein | Wahl | Anmerkung |
|---|---|---|
| Build | Vite | |
| Sprache | TypeScript | strikt |
| Oberfläche | React 18 | Blockly lebt in einem eigenen `<div>` und wird **nicht** von React verwaltet |
| Blöcke | `blockly` (Apache-2.0) | eigene Blöcke als JSON, eigener Python-Generator |
| Hex-Erzeugung | `@microbit/microbit-fs@^0.9.2` | im Browser, kein Server |
| Flashen | `dapjs@2.2.0` über WebUSB | nur Chrome/Edge am Rechner |
| Serielle Konsole | Web Serial | nur Chrome/Edge am Rechner |
| Speichern | localStorage, Export/Import als `.json` | ein Schlüssel je Projekt; Begründung bei M5 |
| Offline | PWA mit Service Worker | muss die 1,2-MB-Firmware mit cachen |
| Sprache der Oberfläche | Deutsch, Englisch vorbereiten | |
| Simulator | zweiter Generator: Blöcke → JavaScript | kein MicroPython-WebAssembly, Begründung unten |

Diese Kombination ist keine Spekulation: Der offizielle Calliope Python Editor
(`calliope-edu/calliope-mini-python-editor`) benutzt exakt `@microbit/microbit-fs@^0.9.2`
und `dapjs@2.2.0` mit React. Bei Zweifeln zur Verdrahtung ist dieses Repo die beste
Referenz.

## Meilensteine

Jeder Meilenstein hat ein Akzeptanzkriterium. Nicht weitergehen, bevor es erfüllt ist.

### M1 — Durchstich auf echter Hardware

Ohne Oberfläche. `spike/programm.hex` von Hand auf das Laufwerk `MINI` kopieren.

**Fertig, wenn:** Auf dem mini 3 blinkt ein Herz und ein Druck auf Taste A lässt
„Hallo Codelia" über die Matrix laufen.

✅ **Erledigt am 11.09.2026.** Damit sind zugleich bestätigt: die Firmware startet,
die Einbettung über microbit-fs stimmt, `display`, `sleep` und die Tasten tun es.

Schlägt das fehl, ist die Firmware oder die Board-ID das Problem — dann zuerst prüfen, ob
die unveränderte `firmware/calliope-v3.hex` selbst startet und einen REPL auf der seriellen
Schnittstelle zeigt. **Alles Weitere hängt hieran; nicht darüber hinwegarbeiten.**

### M2 — Projekt steht, Blockly läuft

Vite + React + TypeScript + Blockly. Ein Dutzend Blöcke reicht. Python-Ausgabe sichtbar,
Download-Knopf erzeugt die `.hex` im Browser.

**Fertig, wenn:** Ein im Browser zusammengeklicktes Blinkprogramm heruntergeladen, aufs
Board kopiert und ausgeführt wird.

✅ **Erledigt am 11.09.2026.** Die .hex entsteht in rund 140 ms vollständig im Browser.

### M3 — Blockkatalog v1

Siehe Liste unten. Dazu die Ausgabe des Serial-Monitors, sobald M4 steht.

**Fertig, wenn:** Jeder Block der Liste erzeugt gültigen Python-Code und ist am echten
Gerät einmal ausprobiert worden.

🔸 **Erster Teil erledigt am 11.09.2026.** Die fehlende Kategorie **Motoren** ist
ergänzt; damit ist der Blockkatalog v1 vollständig. Alle 47 Blocktypen erzeugen
nachweislich gültiges Python — geprüft von Pythons eigenem Compiler, wiederholbar über:

```bash
npm run check:blocks
```

Das Skript baut jeden Block einzeln in einen Arbeitsraum ohne Browser, erzeugt den
Code und lässt ihn syntaktisch prüfen. Neue Blöcke gehören hier durchgereicht,
bevor sie als fertig gelten.

**Noch offen:** das Ausprobieren am Gerät. Bei den Motoren steckt dahinter eine echte
Unbekannte — die Betriebsart des DRV8835 ist aus dem Quellcode abgeleitet, nicht
bestätigt. Siehe unten.

### M4 — WebUSB und Konsole

`dapjs`-Flashen am Rechner, Web Serial für `print()`-Ausgaben und Fehlermeldungen.
Beides mit sauberem Rückfall auf den Download-Weg, wenn der Browser es nicht kann.

**Fertig, wenn:** Auf einem iPad in Safari die Seite voll benutzbar ist und der
Download-Weg angeboten wird, ohne dass irgendwo ein toter WebUSB-Knopf steht.

🔸 **Gebaut am 11.09.2026; der heutige Stand ist am Gerät nicht geprüft** (was am 11.09.2026 von Hand beobachtet wurde, steht am Ende dieses Abschnitts). Umgesetzt sind: Verbinden per
WebUSB (`dapjs`, Filter `0x0D28:0x0204`), Übertragen mit Fortschrittsanzeige, serielle
Konsole über dieselbe Verbindung mit 115200 Baud, übersetzte Fehlermeldungen und
Erkennen des Abziehens. Ohne WebUSB — also in Safari und auf dem iPad — verschwinden
Verbindungsknopf und Konsole vollständig, und die Anleitung beschreibt den Weg über die
Dateien-App. Beides ist im Browser geprüft, die gestapelte Ansicht auch in iPad-Breite.

**Zwei Wege aufs Board, in dieser Reihenfolge:**

1. **Über die serielle REPL** — MicroPython schreibt sich `main.py` selbst ins
   Dateisystem, dann Soft-Reset. Ein paar hundert Bytes, ein Sekundenbruchteil.
   Dasselbe Verfahren benutzt `microfs` beim micro:bit.
2. **Vollständiges Flashen** — die komplette 1,2-MB-Hex, rund zehn Sekunden.
   Nötig beim ersten Mal und immer dann, wenn Weg 1 nicht antwortet.

Der Grund für den Aufwand: Gemessen ändern sich zwischen zwei Programmen rund
**260 Bytes von 1,2 MB**. Die zehn Sekunden gingen also fast vollständig für
Daten drauf, die schon unverändert auf dem Board lagen.

Der Rückfall auf Weg 2 passiert von allein, sobald die REPL nicht wie erwartet
antwortet — etwa weil noch eine fremde Firmware auf dem Board liegt. Scheitert
Weg 1 auf halbem Weg, wird das Board mit Strg-B aus der rohen REPL zurückgeholt,
damit der Rückfall auf sauberem Zustand aufsetzt.

Das Escaping des Programmtexts für die REPL (`pythonBytesLiteral` in
`src/device/repl.ts`) ist gegen echtes Python geprüft — Umlaute, Emoji,
Anführungszeichen, Backslashes, Tabs und leerer Text laufen verlustfrei durch.

**Zu diesem Zeitpunkt noch offen:** eine echte Übertragung auf ein angeschlossenes Board (siehe das Ende dieses Abschnitts).

**Ursache gefunden (11.09.2026): `startSerialRead()` darf nicht awaitet werden.**

In dapjs ist `startSerialRead()` eine Endlosschleife — sie pollt, schläft und
pollt weiter, und kehrt erst zurück, wenn `stopSerialRead()` gerufen wird. Ein
`await` darauf wird also **nie** erfüllt. Belegt im Quelltext von
`dapjs/dist/dap.esm.js`.

Daran hingen nacheinander alle drei beobachteten Symptome:

1. Das ursprüngliche dauerhafte „Verbinde …": Der Verbindungsaufbau wartete am
   `await` und kam nie beim Statuswechsel an.
2. Nachdem jeder Schritt ein Zeitlimit bekam, lief dieses Zeitlimit ab und die
   serielle Konsole galt fälschlich als **nicht verfügbar** — obwohl die
   Abfrageschleife in Wahrheit lief.
3. Und weil sie als nicht verfügbar galt, wurde der schnelle Weg über die REPL
   nie versucht. Es wurde immer vollständig geflasht — daher „tut sich nicht
   viel".

Die Schleife wird jetzt ohne `await` angestoßen; bricht sie ab, meldet ein
`catch` das nachträglich. Zwei Ergänzungen dazu: zwischen den Sendehäppchen an
die REPL liegt eine kurze Pause, weil DAPLink nur wenig puffert, und ein
gescheiterter REPL-Weg wird für diese Verbindung nicht erneut versucht — bis ein
Vollflash gelungen ist, denn danach läuft sicher unsere Firmware auf dem Board.
Schweigt die REPL auch danach (oder scheitert sie zweimal hintereinander, gleich aus welchem
Grund), bleibt sie nach dem zweiten Fehlschlag in Folge bis
zum neuen Verbinden gesperrt (sonst kostete jede Übertragung die Wartezeit zusätzlich).

🔸 **REPL-Übertragungsweg: einmal von Hand am Gerät beobachtet (11.09.2026, Stand
`fbc3e5d`).** Laut diesem Plan kam `main.py` damals über die REPL an. Ein Protokoll
dieses Tests gibt es nicht. Seitdem wurden ein Skript je Datei, die Treiberdateien
über die REPL, das Aufräumen alter Treiber und das Zerlegen der Antwort geändert.
**Der heutige Stand ist am Gerät nicht geprüft;** maßgeblich ist
`docs/HARDWARETEST.md`. Die Konsole bleibt ein eigener, kleiner Abnahmepunkt:
eine `print()`-Ausgabe und ein Python-Fehler sollen dort noch sichtbar geprüft
werden, falls das nicht bereits im selben Test geschehen ist.

### M5 — Alltagstauglich

Projekte speichern, laden, umbenennen, duplizieren. Autosave. Undo. Verständliche
Fehlermeldungen. PWA mit Offline-Cache. Deutsche Oberfläche.

🔸 **Umgesetzt am 11.09.2026.** Projektfenster mit Anlegen, Öffnen, Umbenennen,
Kopieren, Löschen sowie Sichern und Öffnen als Datei. Autosave, Undo, deutsche
Oberfläche und übersetzte Fehlermeldungen standen schon.

**Abweichung vom Plan: localStorage statt IndexedDB.** Ein Projekt sind wenige
Kilobyte Block-JSON, es gibt nichts abzufragen, und localStorage ist synchron —
damit bleiben Laden und Speichern Einzeiler, statt überall `await` zu brauchen.
Ein Schlüssel je Projekt (`codelia.projekt.<id>`), sodass Autosave nicht bei jeder
Änderung alle Projekte neu schreibt; die Liste entsteht aus den Schlüsseln selbst
und kann so nicht auseinanderlaufen. Kommen später Bilder oder Klänge in Projekte,
ist das der Zeitpunkt für IndexedDB.

Projekte aus der Einzelprojekt-Fassung (Format 2) werden beim ersten Start
übernommen — geprüft.

✅ **Offline-Betrieb im echten Browser bestätigt (11.09.2026).** Die PWA lässt
sich nach dem ersten Aufruf offline verwenden. Der eingebettete Browser bleibt
für diese Prüfung ungeeignet, weil er keine Service Worker registriert; maßgeblich
ist deshalb der erfolgreiche Test im echten Browser. Der Build legt weiterhin
alle 44 Dateien einschließlich des 2,3-MB-Bundles mit der Firmware im Precache ab.
Workbox würde Dateien über 2 MB sonst stillschweigend übergehen, weshalb
`maximumFileSizeToCacheInBytes` bewusst hochgesetzt ist.

**Vor dem Veröffentlichen beachten:** `start_url` und `scope` stehen auf `./`. Wird
die Seite nicht im Wurzelverzeichnis einer Domain abgelegt, sondern in einem
Unterpfad (etwa als GitHub-Pages-Projektseite), muss zusätzlich `base` in
`vite.config.ts` gesetzt werden, sonst findet der Service Worker seine Dateien nicht.

### M6 — Kür, erst danach

Funk zwischen zwei Boards, Grove und externe Sensoren, Umschalten
Blöcke ↔ Python-Text.

#### Simulator — umgesetzt am 11.09.2026

Ein nachgebauter Calliope mini 3 in der Seitenspalte: Start, Stopp, LED-Matrix,
die drei bunten LEDs, Taste A und B, die vier Ringpads, Motoren, Lautsprecher,
dazu Regler für Licht, Temperatur, Lautstärke, Kompass, Neigung und einen
Pin-Eingang. Tasten, Ringpads und der Schriftzug sind direkt auf dem Bild
anklickbar. Ändert sich das Programm, während es läuft, startet der Simulator
von allein neu.

**Nicht die Vorlage `calliope-edu/micropython-simulator`, sondern ein zweiter
Generator.** Jener Simulator ist ein nach WebAssembly übersetztes MicroPython:
mehrere Megabyte, die die PWA zusätzlich zur 1,2-MB-Firmware offline vorhalten
müsste, plus eine fremde Codebasis. Die Blöcke kennen wir dagegen selbst — und
aus ihnen entsteht in `src/sim/generator.ts` JavaScript, das der Browser ohnehin
ausführt. Preis dieser Wahl: **Zwei Generatoren müssen zusammenpassen.** Darum
prüft `npm run check:blocks` jetzt beides, Python und Simulatorcode, für jeden
Block des Werkzeugkastens.

Zwei Dinge, die beim Nachbauen leicht schiefgehen und hier gelöst sind:

1. **Eine Endlosschleife darf die Seite nicht einfrieren.** Jede Schleife bekommt
   einen Atemzug vorangestellt (`INFINITE_LOOP_TRAP`), der abbricht und dem
   Browser alle zwölf Millisekunden die Kontrolle zurückgibt. Das ganze Programm
   läuft deshalb in einer `async`-Funktion.
2. **Zwei Programme dürfen nie gleichzeitig auf demselben Gerät laufen.** Wird das
   Programm während einer Pause ersetzt, wacht das alte danach wieder auf. Die
   Maschine zählt darum ihre Läufe; wer beim Aufwachen nicht mehr an der Reihe
   ist, hört auf. Ohne das würgte ein alter Lauf den neuen ab — der Simulator
   stand dann still, obwohl er „läuft" meldete.

**Bewusst nachempfunden statt nachgebaut** — und an der Oberfläche so benannt:
Der 5x5-Zeichensatz ist eigener Entwurf, die Melodien stimmen nur teilweise mit
denen der Firmware überein (siehe `genau`-Feld in `src/sim/audio.ts`), und die
eingebauten Geräusche sind Tonrutschen statt Aufnahmen. Was der Simulator nicht
kennt, zeigt er wie das Board als Fragezeichen.

Das Bild der Platine in `src/sim/Board.tsx` ist selbst gezeichnet, die
Proportionen sind aber am offiziellen Bild von calliope.cc ausgemessen: Umriss
als Kurve über den Winkel, Lage von Matrix, Tasten, Ringpads, Stiftleiste und
Motorklemmen. **Kein fremdes Asset ist übernommen.**

**Funk und Licht — umgesetzt in 0.2.0.** Die Funkblöcke konfigurieren Gruppen,
senden und empfangen Text. Der Simulator hat dazu einen zweiten, lokalen
Test-Calliope auf demselben Funknetz. Die Lichtmessung startet beim
Umgebungslicht-Regler und wird durch leuchtende Matrixpunkte gedämpft, weil die
Matrix am echten Board zugleich als Lichtsensor arbeitet. Die Browserstimme für
`speech` bleibt eine Annäherung, nicht die Firmware-Stimme.

### M7 — Produktreife und Veröffentlichung

Erst nach der verbleibenden Hardware-Abnahme. Diese Arbeit erweitert den
Funktionsumfang nicht wahllos, sondern macht den vorhandenen Editor dauerhaft
vertrauenswürdig und einfach auslieferbar.

#### M7.1 — Wiederholbare Qualitätsprüfung

- Eine kleine Testmatrix für Chrome/Edge am Rechner, Safari auf dem iPad und
  mindestens einen echten mini 3 anlegen. Sie enthält Verbindung, Download,
  Offline-Neustart, Import/Export, Simulator und die kritischen Hardwareblöcke.
- Die vorhandenen Blockprüfungen in CI bei jedem Commit ausführen; dazu Build
  und ein Browser-Smoke-Test für Laden, Programm erzeugen und Simulator starten.
- Regressionstests für gespeicherte Projektformate ergänzen, damit Änderungen
  an Blockly-Blöcken keine bestehenden Kinderprojekte beschädigen.

#### M7.2 — Robuste Geräteerfahrung

- Die serielle Konsole mit einer echten `print()`-Ausgabe und einem absichtlichen
  Python-Fehler abnehmen; Fehlermeldungen auf klare, kindgerechte Hinweise prüfen.
- Eine sichtbare Geräte-/Übertragungsdiagnose ergänzen: erkannter Browserweg,
  Fortschritt, Rückfall von REPL auf Komplett-Flash und konkrete Hilfe, wenn kein
  Board erreichbar ist.
- Speichergrenze des Boards mit einem absichtlich großen Programm prüfen und die
  verständliche Fehlermeldung samt möglichem Ausweg testen.

#### M7.3 — Zugänglichkeit und iPad-Abnahme

- Einen Touch-Test auf einem echten iPad durchführen: Blöcke ziehen, Kontextmenü,
  Zoom, Papierkorb, Dialoge und die schmale Simulatoransicht.
- Tastaturbedienung, sichtbaren Fokus, Kontraste und Screenreader-Beschriftungen
  prüfen. Besonders Blockly-Steuerung und Modal-Dialoge sind dabei Risikostellen.
- Die Download-Anleitung am iPad einmal von einer frischen Seite bis zur Datei auf
  `MINI` durchspielen und auf unnötige Fachbegriffe kürzen.

#### M7.4 — Release-Grundlage

- Ziel-URL und Hosting festlegen. Bei einem Unterpfad `base` in `vite.config.ts`
  setzen und erneut Offline-Cache sowie Importpfade prüfen.
- Eine kurze Datenschutz- und Lizenzseite ergänzen: keine Konten, kein Tracking,
  lokale Projektdaten sowie Lizenzen der verwendeten Bibliotheken und Firmware.
- Versionsnummer, Changelog und einen reproduzierbaren Release-Ablauf definieren;
  besonders Firmware-Version und unterstützte mini-Generation sichtbar festhalten.

🔸 **Dokumentationsgrundlage umgesetzt in 0.2.0.** Datenschutz und Lizenzen sind
offline im Info-Dialog sowie in `docs/datenschutz-lizenzen.md` erklärt;
`CHANGELOG.md` und `docs/release.md` definieren Versionierung und den
Veröffentlichungsablauf. Die praktische Browser- und Hardware-Abnahme bleibt
vor jedem Release Pflicht.

## Blockkatalog v1

Kategorien und Blöcke. Deutsche Beschriftung, Python-Ausgabe daneben.

**Grundlagen** — `beim Start` (Rumpf einmal), `dauerhaft` (`while True:`),
`warte N ms` (`sleep(N)`)

**Anzeige** — `zeige Bild`, `zeige Text` (`display.scroll`), `zeige Zahl`,
`Punkt x,y an/aus` (`set_pixel`), `Bildschirm löschen`, `Anzeige an/aus`

**Eingabe** — `wenn Taste A/B gedrückt`, `Taste A wurde gedrückt`,
`Pin 0/1/2/3 wird berührt`, `Logo wird berührt`

**Sensoren** — `Beschleunigung x/y/z`, `Geste erkannt` (geschüttelt, gekippt …),
`Kompassrichtung`, `Temperatur` (ehrlich als Chiptemperatur benennen),
`Lichtstärke`, `Lautstärke` (`microphone.sound_level`)

**Ton** — `spiele Melodie`, `spiele Ton mit Höhe H für N ms`, `spiele Geräusch`
(`audio.play(Sound.*)`), `sage Text` (`speech.say`)

**RGB-LEDs** — `setze LED N auf Farbe`, `alle LEDs auf Farbe`, `LEDs aus`.
Braucht `neopixel.NeoPixel(pin_RGB, 3)` — genau ein Objekt pro Programm, der Generator
muss das oben einmalig anlegen.

**Motoren** — `Motor M0/M1 mit Tempo T vorwärts/rückwärts`, `Motoren stopp`.
Rezept und offene Fragen stehen in `docs/hardware-mini3.md`.

**Pins** — `lies Pin digital/analog`, `schreibe Pin digital/analog`.
Bei `pin4`, `pin6`, `pin7`, `pin10`, `pin18` muss der Generator `display.off()`
mitgenerieren oder warnen (Matrix-Konflikt, siehe Hardware-Doku).

**Logik, Schleifen, Mathematik, Variablen, Text** — Blockly-Standard, deutsche
Beschriftung, gegen den Python-Generator geprüft.

## Regeln und bekannte Fallen

1. **Programmformat ab dem ersten Commit versionieren.** In jede gespeicherte Datei gehört
   eine `formatVersion`. Ohne sie zerstört die erste Blockumbenennung alle gespeicherten
   Projekte der Nutzer. Migrationen ab Tag 1 vorsehen.

2. **`MicropythonFsHex` lehnt Firmware-Hex ab, die schon Dateien enthält.** Zum Zurücklesen
   immer eine frische Instanz aus der sauberen Firmware bauen und
   `importFilesFromIntelHex()` benutzen. Siehe `spike/build-hex.mjs`.

3. **Nur 20.480 Bytes Dateisystem.** Große generierte Programme können anstoßen.
   `getStorageRemaining()` prüfen und eine verständliche Meldung zeigen, statt
   die Ausnahme durchschlagen zu lassen.

4. **Blockly ist auf Maus voreingestellt.** Für das iPad: größere Renderer-Konstanten,
   Zoom-Bedienelemente, Papierkorb, Kontextmenü per langem Antippen. Auf 10 Zoll testen.

5. **Fehler auf dem Gerät sind für Kinder unlesbar.** Stürzt MicroPython ab, scrollt eine
   kryptische Meldung über die Matrix. Der Serial-Monitor mit übersetzten Meldungen ist
   Pflichtprogramm, kein Zusatz.

6. **Der Python-Generator braucht `init()` und `finish()`.** `generatePython()` muss
   `pythonGenerator.init(workspace)` aufrufen, sonst wirft jeder Block aus den
   Kategorien Variablen, Schleifen und Mathematik („Name database is not defined"),
   und `finish()` muss das Ergebnis einsammeln, sonst fehlen angeforderte Importe.

7. **Blockly-Standardblöcke erzeugen CPython-Importe, die es auf dem Board nicht gibt.**
   Siehe die Falle in `docs/hardware-mini3.md`. Jeder neu aufgenommene Standardblock
   gehört einmal durchgespielt und sein erzeugter Python-Code angesehen.

8. **Fehler beim Codeerzeugen dürfen nie stillschweigend durchschlagen.** Sonst friert
   die Python-Spalte auf dem vorigen Stand ein und niemand merkt es. `App.tsx` (heute der Hook `useCodeVorschau`) fängt
   sie ab und speichert grundsätzlich vor dem Erzeugen.

9. **`master` von `micropython-calliope-mini-v3` ist eine Falle** — das ist der
   unveränderte micro:bit-Port. Der Calliope-Stand liegt auf `oct24-mini3`.

10. **Keine Assets von MakeCode oder Open Roberta übernehmen** und deren Compile-Server
   nicht anzapfen. Blockly ist Apache-2.0, MicroPython und microbit-fs sind MIT — das ist
   alles unproblematisch.

## Am Gerät zu verifizieren

Diese Punkte sind aus Quellcode abgeleitet, aber ungetestet. Vor dem Bau der zugehörigen
Blöcke prüfen und das Ergebnis in `docs/hardware-mini3.md` nachtragen:

- Startet `firmware/calliope-v3.hex` und meldet sich ein REPL auf der seriellen Schnittstelle?
- RGB-LEDs über `neopixel.NeoPixel(pin_RGB, 3)`
- Motoren über `pin_M_MODE` / `pin_M0_DIR` / `pin_M0_SPEED` — Betriebsart, Richtungslogik,
  passende PWM-Frequenz. Die Blöcke gehen von PHASE/ENABLE aus (`MODE` auf 1,
  `DIR` digital, `SPEED` als PWM). Trifft das nicht zu, ist nur
  `codelia_motor_fahren` in `src/blocks/generator.ts` anzupassen — die Blöcke
  selbst bleiben, wie sie sind.
- Liefert `display.read_light_level()` sinnvolle Werte?
- Liefert `temperature()` sinnvolle Werte?
- Erscheint das Laufwerk `MINI` im iPad-Dateimanager und lässt sich die Hex dorthin kopieren?

## Nützliche fremde Repos

| Repo | Wofür |
|---|---|
| `calliope-edu/calliope-mini-python-editor` | Referenz für microbit-fs + dapjs + React. Quelle der Firmware. |
| `calliope-edu/micropython-calliope-mini-v3` (Branch `oct24-mini3`) | Firmware-Quellcode, Pin-Objekte, API-Oberfläche |
| `calliope-edu/codal-microbit-v2` (Branch `calliope`) | Pin-Mapping der Hardware |
| `calliope-edu/mini-connection` | WebUSB und Web Bluetooth, falls dapjs zu roh ist |
| `calliope-edu/micropython-simulator` | Vorlage für M6 |
| `calliope-edu/micropython-calliope-stubs` | Typinformationen zur MicroPython-API |
