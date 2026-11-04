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

Leitplanke: nichts geht verloren, auch bei vielen Kindern und gemeinsamen Geräten. Grundlage waren die 18 `befund`-Einträge in `tests/fixtures/erwartung.json`; 17 sind behoben, der letzte (`utf16le`) hängt am Browser und ist dokumentiert.

- [x] Sicherung: beschädigtes Projekt überspringen und nennen (Rückfrage); unbekannte Blöcke auch hier weglassbar; doppeltes Wiederherstellen erkennen; Änderungszeiten bleiben; Dateiname mit Kürzel
- [x] Aufgaben: Kennung aus dem Inhalt, wenn sie fehlt; Prüfsumme (`fassung`): gleiche Kennung mit anderem Inhalt fragt nach (Lernreihe: Karte folgt der App, Stand bleibt); Besitzer-Kürzel (`fuer`): auf gemeinsamen Geräten findet jedes Kind seine eigene; beschädigte Aufgabe in einem Projekt wird gemeldet; Blocknamen werden gegen vorhandene Blöcke geprüft
- [x] Import gehärtet: Latin-1 erkannt, Koordinaten begrenzt, gleichnamige Variablen umbenannt, Steuerzeichen in Texten entfernt, Aufruf ohne Definition und Funktionen mit Eingaben oder Rückgabewert abgelehnt, Blockly-Meldungen auf Deutsch, Formatangabe als Text erklärt
- [ ] Schneller USB-Weg liest `main.py` zurück: **verschoben**. Ob `os.size` am echten Gerät antwortet, ist ungeprüft; Phase 3 hat dafür die Probe gebaut (unten), scharf geschaltet wird das Zurücklesen nach Schritt 1.4 des Hardwaretests

## Phase 3 — Hardware-Übergabepaket (S–M)

Früh, damit jederzeit parallel am Gerät getestet werden kann.

- [x] `docs/HARDWARETEST.md`: Protokollbogen für Calliope mini 3, iPad, Chromebook (Schritt, Erwartung, Ergebnis), nach Risiko geordnet
- [x] Probe am Board: „Calliope prüfen“ im Gerätecheck (`pruefeBoard`; nur lesend: `os.uname`, `gc.mem_free`, `os.listdir`, `os.size`, `os.stat`, Länge von `main.py`) vergleicht `main.py` mit dem, was die letzte Übertragung geschrieben hat
- [ ] Zurücklesen im schnellen Weg mit Rückfall auf Vollflash: **wartet auf Schritt 1.4 des Hardwaretests** (ob `os.size` oder die Länge des Inhalts am echten Gerät antwortet)
- [x] „Bericht kopieren“ im Gerätecheck: Gerätecheck, Antworten des Calliope und Übertragungsprotokoll als Text zum Einfügen in den Chat (ein Knopf statt zwei: das Protokoll steht im Bericht)

Ergebnis (3. November 2026):

- Neu in der App: Die Verbindung führt ein Protokoll der letzten 200 Zeilen (Uhrzeit, Dateien mit Größe, Dauer, Grund eines Rückfalls; nie Programmtext) und merkt sich, was die letzte gelungene Übertragung auf das Board gelegt hat. „Calliope prüfen“ und „Bericht kopieren“ stehen im Gerätecheck; wo der Browser das Kopieren verweigert, steht der Text zum Markieren da; der Bericht nennt die Adresse ohne Suchteil.
- Geprüft ohne Gerät: Das Fakeboard antwortet auf die sechs Fragen (Szenario `ohne-groesse` für eine Firmware ohne `os.size`); 9 neue Prüfungen am Fakeboard (zusammen 48), 9 reine (zusammen 125), 8 Browser-Tests (zusammen 285, darunter zwei axe-Zustände für die neue Oberfläche). 21 eingepflanzte Fehler (Probe ohne Neustart, Sperre nicht freigegeben, Größen nicht gemerkt oder nicht vergessen, Programmtext im Protokoll, Abweichung unbemerkt, Bericht ohne Protokoll, Adresse mit Suchteil u. a.) ließen jeweils die zuständige Prüfung rot werden.
- Nicht belegt: Ob die Firmware am echten Calliope auf `os.uname`, `os.size`, `os.stat` und `len(open(…).read())` antwortet und ob beim schnellen Weg Zeichen verloren gehen. Das klärt Schritt 1.4 bis 1.6 des Hardwaretests; bis dahin ändert sich am Übertragen nichts.

## Phase 4 — Simulator gleich Board (M)

Grundlage sind die offenen Gruppen in `scripts/fuzz/bekannt.json`.

- [x] Rundung bei genau halber vierter Stelle (gerade Ziffer, wie Python und das Board)
- [x] Listen: `=` vergleicht den Inhalt (auch `<` und `>`, Zahl mit Text ist ein Fehler); Text aus Listen wie in Python (Anführungszeichen, Backslash, Kommazahlen mit bis zu sieben Stellen und `5e-05`; `1.0` bleibt `1`, weil JavaScript es nicht unterscheidet)
- [x] Variable ohne Wert: deutsche Fehlermeldung statt „wartet NaN“; falsch typisierte Listenelemente: Fehler wie am Board (Warten, Wiederholen, Funkgruppe, Farbe, „zeige Text“, „ändere um“, Funk nur mit Text)
- [x] `zahl("1_000")`, Funknachricht über 29 Byte (als „aus dem Quelltext gelesen, nicht am Gerät geprüft“ gekennzeichnet)
- [x] Rest bleibt „hingenommen“ (`docs/DATENTYPEN.md`); Zufallsprüfer in der CI mit `--streng` (`npm run check:fuzz`)

Ergebnis (3. November 2026):

- Von elf offenen Gruppen sind sieben behoben (Rundung genau auf halber Stelle, Listen vergleichen, Listen als Text mit Anführungszeichen, Variable ohne Wert, Zahl aus Text mit Unterstrich, „nan“ und unendlich als Zahl, Funk über 29 Bytes) und die Listenelemente im falschen Eingang zu einem Rest verkleinert; vier bleiben bewusst hingenommen und stehen mit Begründung in `docs/DATENTYPEN.md`: Ganzzahlen über 9 · 10¹⁵, negative Zahl hoch Kommazahl, `1.0` und Kommazahlen in Listen, Kommazahl als Listenelement in einem Texteingang.
- Die Prüfung des Zufallsprüfers umging an drei Stellen die echten Regeln des Simulators (Warten, Funk, „zeige Text“): Sie ruft jetzt dieselben Funktionen auf. Das war der Grund, warum „wartet NaN“ dort nie auffiel.
- Neu im Simulator: Vergleiche (`vergleiche`) und int()-Regeln (`ganzeZahl`) nach Python, Farben nur als Farben, „ändere um“ nur mit Zahlen. Ein Fehler zeigt jetzt den betroffenen Block und sagt auf Deutsch, was fehlt („Eine Variable hat noch keinen Wert. Gib ihr zuerst einen Wert.“).
- Geprüft: 34 neue Fälle in `check:regressions` (zusammen 159; 27 davon laufen gegen CPython), `check:fuzz` mit `--streng` (Seeds 1 bis 3 fest, zusätzlich Seeds 1 bis 14 mit je 300 Programmen ohne Neues), 23 eingepflanzte Fehler ließen jeweils die zuständige Prüfung rot werden.

## Phase 5 — Bedienung und Lernreihe (L)

- [x] Schmale Bildschirme: Werkzeugkasten mit Symbol und kleinem Namen (Handy hochkant: etwa ein Fünftel der Breite statt zwei Drittel), Aufgabenkarte auf kleinen Bildschirmen zugeklappt („Aufgabe lesen“)
- [x] Schmale Bildschirme: „Weiter“ im Schritt-Tempo steht jetzt auch im Reiter „Blöcke“ (schwebender Knopf unten in der Mitte), die Kopfleiste braucht eine Zeile weniger
- [x] Simulator: Taste „A+B“ (Block und Knopf im Bild), schnellerer Textlauf („Text schnell“, nur Simulator), Fehlerblock mit eigener roter Markierung
- [x] Blöcke: neue Listenfelder mit Platzhalter statt „None“; Zählschleife nimmt eine freie Variable („runden“ und „Rest“ sind neu)
- [ ] „Typ ändern“ im Variablenmenü (heute: neue Variable anlegen)
- [ ] Lernreihe: Reihenfolge der Begriffe, kürzere Texte, Aufgabendateien und QR-Links zum Verteilen: eine Frage des Unterrichts, nicht der Technik; gehört zu „Mit der Lehrkraft“. Geändert ist nur Programm 9 (Orakel), weil das neue Listenfeld einen Platzhalter mitbringt
- [ ] Tastaturbedienung der Blöcke mit Test der Tab-Reihenfolge: Blockly 11 bringt dafür kein fertiges Modul mit, das Plugin gehört zum Blockly-Wechsel in Phase 7
- [x] Jede Oberflächenänderung mit Galerie-Bildern: Handy-Bilder vorher und nachher angesehen (`tests/e2e/galerie`)

Ergebnis (3. November 2026):

- Neue Blöcke „Rest von a ÷ b“ (mit dem Vorzeichen des Teilers wie in Python, Division durch 0 ist ein Fehler) und „runden“, „aufrunden“, „abrunden“ (kaufmännisch: 2,5 wird 3, nicht wie Pythons `round()` 2); im Werkzeugkasten ab Stufe Standard. Der Zufallsprüfer kennt sie (60 Blocktypen).
- „Taste A+B“ als dritte Auswahl im Tastenblock; der Python-Text nimmt bei „wurde gedrückt“ `&` statt `and`, damit beide Tasten abgefragt werden. Im Bild liegt der Knopf „A+B“ über der Matrix.
- Fehlerblock: Die Markierung ist jetzt rot und bleibt nach dem Fehler stehen. Vorher hat der Aufräumschritt des Simulators nach einem Fehler die Hervorhebung wieder gelöscht (nur die Auswahl blieb); der Test prüfte bisher nur den Zustand der Maschine, nicht das Bild.
- Zählschleife und Listenfelder: Eine neue Schleife nimmt eine unbenutzte Zahl-Variable oder legt „i“, „j“ … an, statt „Punkte“ zu überschreiben; ein neues Feld im Block „erzeuge Liste mit“ bringt einen Platzhalter vom Typ der anderen Felder mit (Text oder 0), die Vorlage im Werkzeugkasten drei Zahlen statt dreier leerer Felder.
- Geprüft: 24 neue Fälle in `check:regressions` (zusammen 183), 10 neue Browser-Tests (zusammen 295: schmal, eingaben, bloecke, Text schnell, Fehlerblock und „Weiter“ im Editor), axe unverändert grün; 22 eingepflanzte Fehler ließen jeweils die zuständige Prüfung rot werden (bei den Rest- und Rundenblöcken 9, bei A+B, Tempo, Fehlerblock, Listenfeldern, Zählschleife, schmalem Bildschirm und „Weiter“ 13).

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
