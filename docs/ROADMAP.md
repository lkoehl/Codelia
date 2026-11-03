# Weiterer Weg (ab 3. November 2026)

Was nach dem Audit ([AUDIT-PLAN-2026-11-02.md](AUDIT-PLAN-2026-11-02.md)), seinen fünf umgesetzten Phasen und den Prüfwerkzeugen ([TESTEN.md](TESTEN.md)) noch zu tun ist. Alles hier lässt sich ohne Hardware und ohne weiteren Input erledigen; was nur mit Gerät, Klasse oder Entscheidung geht, steht unten unter „Mit der Lehrkraft“.

Aufwand: S ein Arbeitsgang, M mehrere, L größer über mehrere Commits. Jede Phase endet mit Commits und einem kurzen Bericht; ein Punkt ist erst erledigt, wenn sein Test zuerst rot war, dann grün ist und die Gegenprobe (Korrektur zurücknehmen) wieder rot macht.

## Phase 1 — Bestehendes absichern (S)

- [x] CI-Probelauf im frischen Klon (`npm ci`, `npm run check`, Browser-Tests)
- [x] Pakete prüfen: `npm audit` (Laufzeit: 0 Funde), `npm outdated`
- [x] README, Docs und Stand im Audit-Plan abgleichen

Ergebnis (3. November 2026):

- Probelauf im frischen Klon des committeten Stands: `npm ci`, `tsc`, `npm run check` und alle 268 Browser-Tests grün (mit dem installierten Chrome, auf macOS). Nicht abgedeckt: Linux, Chromium statt Chrome und die GitHub-Umgebung selbst; das zeigt erst der erste Lauf auf GitHub.
- `npm audit`: Laufzeit-Abhängigkeiten 0 Funde. `npm audit fix` ohne Hauptversionssprung (nur `package-lock.json`: Vite 6.4.3 → 6.4.5, brace-expansion, source-map-js, fast-uri, serialize-javascript) hat alle drei hohen Funde behoben; alle Tests blieben grün. Übrig sind 10 mittlere und niedrige Funde in der Kette vite-plugin-pwa → workbox-build → ejs/minimatch/glob (nur beim Bauen, nichts davon landet im Browser); behoben werden sie erst mit vite-plugin-pwa 2 (Phase 7).
- Veraltete Hauptversionen: Blockly 11 → 13, React 18 → 19, TypeScript 5.6 → 7, Vite 6 → 8, vite-plugin-pwa 1 → 2, @vitejs/plugin-react 4 → 6 (Phase 7). dapjs 2.2 → 2.3 liegt im erlaubten Bereich, bleibt aber ohne Gerätetest unberührt.

## Phase 2 — Daten und Klassenbetrieb (M–L)

Leitplanke: nichts geht verloren, auch bei vielen Kindern und gemeinsamen Geräten. Grundlage sind die 18 `befund`-Einträge in `tests/fixtures/erwartung.json`.

- [ ] Sicherung: beschädigtes Projekt überspringen und nennen; unbekannte Blöcke auch hier weglassbar; doppeltes Wiederherstellen erkennen; Änderungszeiten bleiben
- [ ] Aufgaben: gleiche oder fehlende Kennung, beschädigte Aufgabe in einem Projekt (heute still verworfen), geänderte Fassung erkennen; auf gemeinsamen Geräten das Projekt des eigenen Kürzels öffnen
- [ ] Import härten: Latin-1, absurde Koordinaten, gleichnamige Variablen verschiedener Typen, Zeilenende und Nullzeichen in Texten, Aufruf ohne Definition, englische Blockly-Meldungen, „Format 4, erwartet 4“
- [ ] Schneller USB-Weg liest `main.py` zurück und flasht bei Abweichung ganz (am Fakeboard testbar; kann das Gerät nicht lesen, bleibt der bisherige Weg)

## Phase 3 — Hardware-Übergabepaket (S–M)

Früh, damit jederzeit parallel am Gerät getestet werden kann.

- [ ] `docs/HARDWARETEST.md`: Protokollbogen für Calliope mini 3, iPad, Chromebook (Schritt, Erwartung, Ergebnis), nach Risiko geordnet
- [ ] „Bericht kopieren“ im Gerätecheck und „Übertragungsprotokoll kopieren“: Text zum Einfügen in den Chat, damit sich Ergebnisse ohne Gerät auswerten lassen

## Phase 4 — Simulator gleich Board (M)

Grundlage sind die offenen Gruppen in `scripts/fuzz/bekannt.json`.

- [ ] Rundung bei genau halber vierter Stelle (Python rundet zur geraden Ziffer)
- [ ] Listen: `=` vergleicht den Inhalt; Text aus Listen wie in Python (Anführungszeichen, `1.0`, `5e-05`)
- [ ] Variable ohne Wert: deutsche Fehlermeldung statt „wartet NaN“; falsch typisierte Listenelemente: Fehler wie am Board
- [ ] `zahl("1_000")`, Funknachricht über 29 Byte (als vermutet gekennzeichnet)
- [ ] Rest bleibt „hingenommen“ (`docs/DATENTYPEN.md`); Zufallsprüfer in der CI mit `--streng`

## Phase 5 — Bedienung und Lernreihe (L)

- [ ] Schmale Bildschirme: Werkzeugkasten nur mit Symbolen, Aufgabenkarte auf kurzen Bildschirmen eingeklappt, laufender Block und „Weiter“ erreichbar
- [ ] Simulator: Taste „A+B“, schnellerer Textlauf (nur Simulator), Fehlerblock mit eigener Markierung
- [ ] Blöcke: neue Listenfelder leer statt „None“; Zählschleife nimmt eine freie Variable; „runden“ und „Rest“; „Typ ändern“
- [ ] Lernreihe: Reihenfolge der Begriffe, kürzere Texte, Aufgabendateien und QR-Links zum Verteilen
- [ ] Tastaturbedienung der Blöcke mit Test der Tab-Reihenfolge
- [ ] Jede Oberflächenänderung mit Galerie-Bildern vorher und nachher

## Phase 6 — Unabhängige Durchsicht (M, einmal)

- [ ] Frische, nur lesende Prüfer über alles aus Phase 2 bis 5 und über `fakeBoard.ts` (1224 Zeilen, bisher nur vom Autor gelesen); Zweitprüfer versuchen, Befunde zu widerlegen; was bleibt, wird Test, dann Korrektur

## Phase 7 — Wartbarkeit (L)

- [ ] `App.tsx` (rund 2000 Zeilen) in Hooks aufteilen: Arbeitsraum, Projektsitzung, Aufgabe, Übertragung, Seitenleiste; nach jedem Schritt alle Tests
- [ ] Ein Block gleich eine Datei (Definition, Werkzeugkasten, Python, Simulator, Info-Text)
- [ ] Blockly 11 → 13, Vite, TypeScript, React in einem eigenen Zweig; nur übernehmen, wenn alle Tests und die Galerie unverändert sind

## Phase 8 — Release vorbereiten (S)

- [ ] Version 0.4.0, Changelog-Abschnitt, `docs/release.md` abgleichen
- [ ] Schulbau (`CODELIA_SITE_URL=""`) als fertiger Ordner mit Anleitung
- [ ] Abnahmelauf: `npm run check`, alle Browser-Tests, Galerie ansehen, Barrierefreiheit

## Mit der Lehrkraft (nicht ohne Gerät oder Entscheidung)

- Hardware: Calliope mini 3 (USB schnell und voll, `.hex` auf MINI, Absturzmeldung, Offline-Neustart), iPad, Chromebook oder Schulrechner (USB-Sperre, Ordner „Projekte“), Screenreader, Funk mit zwei Geräten
- Entscheidungen: Umfang der Lernreihe und Bewertung, dunkles Design ja oder nein, Bluetooth freischalten, Push mit CI-Lauf auf GitHub und Deploy, Pilotklasse
- Alles, was am Gerät nicht geprüft ist, bleibt in den Texten als „nicht am Gerät geprüft“ gekennzeichnet.
