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
- Geprüft: 34 neue Fälle in `check:regressions` (zusammen 159; 27 davon laufen gegen CPython), `check:fuzz` mit `--streng` (Seeds 1 bis 3 fest, zusätzlich Seeds 1 bis 14 mit je 300 Programmen ohne Neues, mit den Standardoptionen; `--gemischt` und `--exotisch` finden mehr, siehe `scripts/fuzz/README.md`), 23 eingepflanzte Fehler ließen jeweils die zuständige Prüfung rot werden.

## Phase 5 — Bedienung und Lernreihe (L)

- [x] Schmale Bildschirme: Werkzeugkasten mit Symbol und kleinem Namen (Handy hochkant: etwa ein Fünftel der Breite statt zwei Drittel), Aufgabenkarte auf kleinen Bildschirmen zugeklappt („Aufgabe lesen“)
- [x] Schmale Bildschirme: „Weiter“ im Schritt-Tempo steht jetzt auch im Reiter „Blöcke“ (schwebender Knopf unten in der Mitte), die Kopfleiste braucht eine Zeile weniger
- [x] Simulator: Taste „A+B“ (Block und Knopf im Bild), schnellerer Textlauf („Text schnell“, nur Simulator), Fehlerblock mit eigener roter Markierung
- [x] Blöcke: neue Listenfelder ohne „None“ (zuerst mit Platzhalterblöcken gelöst, in Phase 6 durch eine Regel der Erzeuger ersetzt: ein leeres Feld ergibt 0 oder einen leeren Text); Zählschleife nimmt eine freie Variable („runden“ und „Rest“ sind neu)
- [ ] „Typ ändern“ im Variablenmenü (heute: neue Variable anlegen)
- [ ] Lernreihe: Reihenfolge der Begriffe, kürzere Texte, Aufgabendateien und QR-Links zum Verteilen: eine Frage des Unterrichts, nicht der Technik; gehört zu „Mit der Lehrkraft“. Geändert ist nur Programm 9 (Orakel): Seine Karte sagt wieder, dass ein Textblock in das neue Feld gezogen wird (Phase 6)
- [ ] Tastaturbedienung der Blöcke mit Test der Tab-Reihenfolge: Blockly 11 bringt dafür kein fertiges Modul mit, das Plugin gehört zum Blockly-Wechsel in Phase 7
- [x] Jede Oberflächenänderung mit Galerie-Bildern: Handy-Bilder vorher und nachher angesehen (`tests/e2e/galerie`)

Ergebnis (3. November 2026):

- Neue Blöcke „Rest von a ÷ b“ (mit dem Vorzeichen des Teilers wie in Python, Division durch 0 ist ein Fehler) und „runden“, „aufrunden“, „abrunden“ (kaufmännisch: 2,5 wird 3, nicht wie Pythons `round()` 2); im Werkzeugkasten ab Stufe Standard. Der Zufallsprüfer kennt sie (60 Blocktypen).
- „Taste A+B“ als dritte Auswahl im Tastenblock; der Python-Text nimmt bei „wurde gedrückt“ `&` statt `and`, damit beide Tasten abgefragt werden. Im Bild liegt der Knopf „A+B“ über der Matrix.
- Fehlerblock: Die Markierung ist jetzt rot und bleibt nach dem Fehler stehen. Vorher hat der Aufräumschritt des Simulators nach einem Fehler die Hervorhebung wieder gelöscht (nur die Auswahl blieb); der Test prüfte bisher nur den Zustand der Maschine, nicht das Bild.
- Zählschleife und Listenfelder: Eine neue Schleife nimmt eine unbenutzte Zahl-Variable oder legt „i“, „j“ … an, statt „Punkte“ zu überschreiben; ein neues Feld im Block „erzeuge Liste mit“ bekam einen Platzhalterblock vom Typ der anderen Felder (Text oder 0), die Vorlage im Werkzeugkasten drei Zahlen statt dreier leerer Felder. Die Platzhalterblöcke stören Blocklys Zahnrad, Rückgängig und Wiederholen und sind in Phase 6 wieder ausgebaut.
- Geprüft: 24 neue Fälle in `check:regressions` (zusammen 183), 10 neue Browser-Tests (zusammen 295: schmal, eingaben, bloecke, Text schnell, Fehlerblock und „Weiter“ im Editor), axe unverändert grün; 22 eingepflanzte Fehler ließen jeweils die zuständige Prüfung rot werden (bei den Rest- und Rundenblöcken 9, bei A+B, Tempo, Fehlerblock, Listenfeldern, Zählschleife, schmalem Bildschirm und „Weiter“ 13).

## Phase 6 — Unabhängige Durchsicht (M, einmal)

- [x] Frische, nur lesende Prüfer über alles aus Phase 2 bis 5 und über `fakeBoard.ts` (1224 Zeilen, bisher nur vom Autor gelesen); Zweitprüfer versuchen, Befunde zu widerlegen; was bleibt, wird Test, dann Korrektur
- [x] Jeder bestätigte Befund in Paketen umgesetzt: Test zuerst rot, Korrektur, Gegenprobe, danach ein weiterer frischer Prüfer; zum Schluss alle Prüfungen und die Galerie-Bilder angesehen
- [ ] Schneller USB-Weg liest `main.py` zurück (aus Phase 2 und 3): wartet weiter auf Schritt 1.4 des Hardwaretests

Ergebnis (4. November 2026); die Tabelle aller Befunde mit ihrer Behandlung steht in [DURCHSICHT-PHASE-6.md](DURCHSICHT-PHASE-6.md):

- Vier Prüfer (Daten und Klassenbetrieb, Übertragung, Simulator gleich Board, Oberfläche und Blockly) meldeten 55 Befunde, zwei weitere Prüfer je Befund versuchten, ihn zu widerlegen: 53 blieben, 2 fielen (C6d, C6e; C6e wurde in enger Form trotzdem umgesetzt).
- Daten: Der Ordner „Projekte“ sichert alle Projekte (auch eine wiederhergestellte Sicherung), überschreibt nie fremde Dateien und verwechselt „Test“ und „test“ nicht mehr; Sicherungen bis 64 MB; das Kürzel gilt ohne Groß-/Kleinschreibung und Leerzeichen; unlesbare Aufgabenkarten und mit verlorene Blöcke werden genannt; das Zeichen U+FFFD ist kein Kodierungsfehler mehr; ungesicherte Änderungen rettet auch `visibilitychange`; feindliche Dateien kosten keine Sekunden mehr.
- Übertragung: Jedes USB-Schreiben hat eine Frist (5 s, Trennen 3 s); eine beendete Sitzung setzt nach dem Neuverbinden nichts mehr; der schnelle Weg ist nach einem Vollflash wieder frei (nach zwei stummen Antworten in Folge nicht mehr); Fehler werden mit Name und Text übersetzt; Namen fremder Dateien stehen nicht im Bericht.
- Simulator gleich Board: Zufallszahl, `int()`-Regeln (Pixel, Ton, Servo, Pin, Listenposition), Listenvariable ohne Wert, „A+B“ als Wahrheitswert; vier Abweichungen bleiben hingenommen und dokumentiert (leere Liste und `nan` als Bedingung, Rechnen mit Text oder Liste, ganzzahlige Kommazahl im Texteingang, `runden` über 2²⁴).
- Oberfläche: Die Platzhalterblöcke in Listenfeldern sind ausgebaut (leere Felder ergeben 0 oder einen leeren Text; Zahnrad, Rückgängig und Wiederholen wirken auf echte Blöcke); die Namen der Hilfsfunktionen stehen in einer Liste; „klein“ und „schmal“ sind an einer Stelle festgelegt; der Werkzeugkasten am Handy schneidet keine Namen mehr ab; „Weiter“ überdeckt nichts mehr.
- Aus dem Abschluss: „Rückgängig“ blieb nach einer abgelehnten Projektdatei bis zum Neuladen tot (Blockly lässt nach einem Ladefehler die Aufzeichnung aus); der Hinweis „läuft jetzt auch ohne Internet“ ersetzte gelegentlich das Ergebnis einer Wiederherstellung (daher das Flackern von „Dieselbe Sicherung zweimal“); der Selbsttest des Zufallsprüfers war rot und stand nicht in `check`; ein axe-Test maß mitten im Einblenden einer Meldung. Alle vier sind behoben, mit Test.
- Geprüft: `npm run check` (292 Regressionen, 77 Board-Prüfungen, 36 zum Ordner, 184 Dateien und 25 Prüfungen der Testklasse, Zufallsprüfer mit Selbsttest), 370 Browser-Tests, Galerie-Bilder angesehen. Die Umsetzer pflanzten 155 Fehler ein; bis auf einen machte jeder die zuständige Prüfung rot (der Zufallsprüfer sieht eine gemeinsame falsche Regel beider Seiten nicht, dafür steht `check:regressions`). Die Prüfer pflanzten je Paket mindestens fünf eigene.
- Nicht am Gerät geprüft: die Fristen von 5 und 3 Sekunden, das Warten auf „>>> “ (1,5 s), ob die REPL nach dem Flash antwortet, die Chrome-Texte bei verweigertem Zugriff, die MicroPython-Seite von `zufall()`, `int()` und „A+B“, ob ein Flashen nach dem Trennen noch gelingt (Annahme über DAPLink) und der echte Ordnerdialog.
- Unter extremer Last (viele Hintergrundprozesse) fielen ein Browser-Test (`pagehide`) und ein Fakeboard-Test (Eingabeaufforderung) je einmal durch; nachstellen ließ sich beides nicht. Sie bleiben unter Beobachtung.

## Phase 7 — Wartbarkeit (L)

- [x] `App.tsx` (rund 2000 Zeilen) in Hooks aufteilen: Arbeitsraum, Projektsitzung, Aufgabe, Übertragung, Seitenleiste; nach jedem Schritt alle Tests
- [x] `App.tsx` weiter verkleinern: die Ansicht in Komponenten zerlegen (Kopfleiste, Hinweisleisten, Arbeitsfläche), das Ziel war rund 200 Zeilen, heute sind es 268, weil die Dialoge und die Hook-Aufrufe in `App.tsx` bleiben
- [x] Das Fenster „Projekte“ (`ProjektDialog.tsx`) auf `useDialogFokus` umstellen (heute eigene Tab-Führung; aus Phase 6)
- [ ] Ein Block gleich eine Datei (Definition, Werkzeugkasten, Python, Simulator, Info-Text)
- [ ] Blockly 11 → 13, Vite, TypeScript, React in einem eigenen Zweig; nur übernehmen, wenn alle Tests und die Galerie unverändert sind

Ergebnis (5. November 2026): Hooks und Komponenten sind fertig. Verhalten und Aussehen sind unverändert.

- `App.tsx` ist von 2161 auf 268 Zeilen geschrumpft. Neue Dateien liegen in `src/editor/` (Arbeitsfläche, Arbeitsraum, Codevorschau, Variablenfenster, Erweiterungen, Werkzeugkasten, Blockmarkierung, Startblock, Kategorien, Debug-Zugang), `src/project/` (Projektstand, Autospeichern, Speicherwirkungen, Projektsitzung, Aufgabenablauf, Import, Sicherung, Rückfragen), `src/device/` (Übertragung und ihre Leiste), `src/ui/` (Ansicht, Seitenleiste, Meldung, Hinweise, Kopfleiste, Hinweisleisten) und `src/hex/ladeHex.ts`. Das Fenster „Projekte“ führt Tab und Fokus jetzt mit `useDialogFokus`.
- Vorgehen: elf Pakete, jedes für sich geprüft und einzeln committet. Vor jedem Umbau hielt ein Lückentest fest, was bisher nur von Hand zu sehen war (73 neue Browser-Tests, davon 66 in zehn neuen Dateien: `ansicht`, `arbeitsraum`, `aufgabewege`, `autosave`, `codevorschau`, `erweiterungen`, `sicherung`, `sitzung`, `uebertragung`, `variablen`; jeder wurde zuerst rot gesehen, indem die geschützte Zeile ausgebaut wurde; wo das nicht gelang, steht es unter den Eigenheiten). Nach jedem Schritt: `tsc`, `npm run check`, ein Vergleich des Markups in 46 Zuständen der Oberfläche mit dem Stand davor (Start, Fenster, Beamer, schmal, Übertragung …), ein Protokoll aller Wirkungen (Reihenfolge, Abhängigkeiten, Aufräumer), ein Abgleich der verschobenen Zeilen (gelesen wurde nur, was sich nicht bloß bewegt hat), der Produktionsbau (14 Teile wie vorher, die Hauptdatei ist um 7 KB größer: Hüllen der Hooks), der Entwicklungsmodus mit StrictMode ohne Warnungen und alle Browser-Tests; je Paket sah ein zweiter, unabhängiger Prüfer das Ergebnis durch.
- Geprüft am Ende (Stand `3e6272e`): `tsc`, `npm run check`, 442 Browser-Tests (4,7 Minuten), 35 Tests im Entwicklungsmodus mit StrictMode ohne React-Warnung, Markup in 46 Zuständen und Wirkungsprotokoll unverändert, Produktionsbau und Schulbau (9 Tests). Fehlerpflanzung: Zehn Fehler in die Hooks (Wechsel trotz misslungenem Speichern, `pagehide` nicht angemeldet, Groß- und Kleinschreibung der Variablennamen, Typ beim Öffnen des Variablenfensters, Mindestbreite der Seitenleiste, Doppelklicksperre beim Übertragen, Zusatzbereiche der Aufgabe, Doppelungen beim Import, Fehlerblock bleibt rot, Arbeitsraum wird nicht abgebaut): Jeder wurde von mindestens einem Test gefunden, der letzte nur im Entwicklungsmodus, weil erst das doppelte Einhängen von StrictMode den nicht abgebauten Arbeitsraum sichtbar macht. Vierzehn Fehler in die drei Komponenten des letzten Pakets: Elf wurden gefunden (drei davon erst von der ganzen Suite, nicht von den einschlägigen Testdateien), drei nicht: die gemerkte Stufe für neue Projekte, der Vorrang der Konfliktleiste vor der Speicherfehler-Leiste und der nur verborgene statt nicht gebaute „Weiter“-Knopf in der Simulator-Ansicht. Dafür kamen drei Prüfungen hinzu (je rot gesehen); danach laufen 443 Browser-Tests grün (in einer sauberen Kopie des Stands, während eine andere Sitzung am Arbeitsbaum arbeitete).
- Nicht am Gerät geprüft: alles, was schon vorher nur am Gerät zu prüfen war (Bluetooth-Übertragung, echter Ordnerdialog, echter Calliope mini 3); die Tests laufen mit Attrappen. Die 64-MB-Grenze der Sicherungsdatei ist nur mit einer vorgetäuschten Größe geprüft, nicht mit einer echten Datei.
- Offen: Punkt 3 (ein Block gleich eine Datei) und Punkt 4 (Versionssprünge) sind nicht begonnen.

Eigenheiten, die der Umbau bewusst nicht behoben hat (alle waren schon vorher so; ein Test hält sie fest oder sie sind von außen nicht zu sehen):

- Beim allerersten Start gilt das neue Projekt schon als bearbeitet: Der Tipp zum Sichern erscheint nach fünf Minuten auch ohne Eingabe, und der erste Autosave räumt eine Konfliktleiste weg, die ein anderes Fenster ausgelöst hat (die Fremdänderung besteht weiter). Nach einem Neuladen mit gespeichertem Projekt tritt beides nicht auf.
- Beim Verlassen der Seite leert der Ordner sich, bevor der Autosave den jüngsten Stand vormerkt; die Reihenfolge ist Pflicht (Kommentar in `App.tsx`). Laut Wirkungsprotokoll laufen beide Wirkungen beim Start zweimal (vermutlich hängt die Komponente beim Start neu ein; nicht untersucht), `pagehide` ist dann doppelt angemeldet.
- Escape in der Rückfrage über „Projekte“ schließt auch „Projekte“, denn das Fenster behält seinen eigenen Escape-Zuhörer. Auch andere Fenster hören mit eigenen Escape-Zuhörern. Ein Projekt mit unbekannten Blöcken aus der Liste zu öffnen lässt „Projekte“ offen, die Rückfrage liegt darüber.
- „Aufgabe speichern“ fügt freigegebene Zusatzbereiche hinzu, entfernt aber keine, die die Lehrkraft in der Auswahl abwählt (`aufgabewege.spec.ts` hält das fest). Ein Fehler irgendwo in `oeffneAufgabe` erscheint als „Die Aufgabe lässt sich nicht öffnen.“.
- Die Speicherwarnung vor der Übertragung wird sofort von der Erfolgsmeldung überschrieben (es gibt nur einen Meldungsplatz) und ist nur kurz zu sehen. Die Bluetooth-Übertragung hat keine eigene Doppelklicksperre (nur der gesperrte Knopf).
- Die Seitenleiste kennt beim Ziehen kein `pointercancel`; bricht das Ziehen ab, bleibt sie im Zustand „ziehend“ bis zum nächsten `pointerup`. Nach „Abbrechen“ im Variablenfenster bleibt der Reiter „Variablen“ offen (Blockly). Die Meldung „… wurde entfernt.“ erscheint auch bei einer Erweiterung, die gar nicht eingeschaltet war (über die Oberfläche nicht erreichbar).
- Einige Wirkungen (`useBeamer`, `useAnsicht`) führen Referenzen nicht in der Abhängigkeitsliste; da kein ESLint läuft, ist das folgenlos.
- Einige Zeilen haben von außen keine Wirkung und blieben wörtlich stehen, ohne dass ein Test sie schützt: `aktuellRef.current.name = neu` in `setzeName`, `ordnerSpiegelRef.current = ordnerSpiegle`, das Nachziehen von `beiSimulatorBlockRef`, die Präfixprüfung im `storage`-Zuhörer, das Zurücksetzen von `variablenTyp` bei „Neue Liste“ und das von `startFallbackLaeuftRef` (wirkt nur im Entwicklungsmodus mit StrictMode, dort laufen 35 Tests ohne Warnung).
- Die Leiste „Eine neue Version von Codelia ist bereit.“ (`Hinweisleisten.tsx`) hat weder einen Test noch einen Zustand im Markup-Vergleich, weil ihre Quelle (`virtual:pwa-register`) im Testbau fehlt; ihr Umzug ist nur durch den Abgleich der verschobenen Zeilen belegt. Der Speicher-Titel in `Kopfleiste.tsx` liest bei jedem Rendern aus dem Browserspeicher (wie vorher).
- Tests, die an der Uhr hängen: Die Tipp-Tests in `autosave.spec.ts` spielen mehrere Minuten Zeit ab und brauchen 20 bis 27 Sekunden. Der Meldungstest in `ansicht.spec.ts` wartet zwei `MessageChannel`-Runden ab (Arbeitsweise von React 18); wird er rot, ohne dass sich Verhalten geändert hat, zuerst dort suchen.

## Phase 8 — Release vorbereiten (S)

- [x] Version 0.4.0, Changelog-Abschnitt, `docs/release.md` abgleichen
- [x] Schulbau (`CODELIA_SITE_URL=""`) als fertiger Ordner mit Anleitung
- [x] Abnahmelauf: `npm run check`, alle Browser-Tests, Galerie ansehen, Barrierefreiheit

Ergebnis (4. November 2026):

- Version 0.4.0 steht in `package.json`, `package-lock.json` und `src/release.ts`; der Changelog schließt „0.4.0 — 2026-11-04“ ab (das Datum beim Veröffentlichen prüfen); `docs/release.md` nennt die heutigen Prüfungen und beschreibt den Schulbau.
- Schulbau: `npm run build:schule` baut `dist-schule/Codelia-0.4.0-Schule/` (38 Dateien, 2,9 MB) und eine ZIP-Datei (1,1 MB) mit `LIESMICH.txt`, der Anleitung für Lehrkraft und IT (Schulserver, eigener Rechner, Synology, Apache, nginx, IIS, Aktualisieren, Rückfall, Datenschutz). `npm run check:schulbau` prüft den Ordner mit neun Regeln und einem Selbsttest mit eingepflanzten Fehlern; `npm run test:schulbau` startet ihn unter `/codelia/` im Browser (9 Tests: keine Anfrage an einen fremden Server, Service Worker mit Umfang `/codelia/`, Neustart ohne Netz, Version im Fenster „Über“, `robots.txt` sperrt alles, die Wurzel gibt 404). Beides läuft auch in der CI (`tests.yml`; dort noch nie gelaufen).
- Der Browser-Test fand zwei Fehler im Produkt, beide behoben und mit Test belegt: Blockly holte Papierkorb und Mauszeiger von einem fremden Server (`blockly-demo.appspot.com`), auch auf der Hauptseite, und ohne Netz fehlten sie; die Dateien liegen jetzt in `public/blockly-media/` und im Vorrat des Service Workers. Und im Schulbau blieben Zeilen der Vorschaukarte (`og:`) stehen.
- Abnahme: `npx tsc --noEmit` und `npm run check` grün (292 Regressionen, 77 Übertragungsprüfungen, 36 zum Ordner, 184 Dateien und 25 Prüfungen der Testklasse, Zufallsprüfer mit Selbsttest), alle 370 Browser-Tests und die 9 des Schulbaus grün, `npm audit` für die Laufzeit ohne Funde (die 10 Funde der Bauwerkzeug-Kette von vite-plugin-pwa bleiben, siehe Phase 1), die Bilder der Galerie für Handy, Tablet und Laptop angesehen (unverändert), axe ohne Verstoß in allen 12 Zuständen. Den fertigen Ordner habe ich mit `python3 -m http.server` im Browser geöffnet: Nur Anfragen an die eigene Adresse, richtige Dateitypen.
- Nicht geprüft: Der Service Worker läuft im eingebauten Browserfenster dieser Umgebung nicht (in Chrome über Playwright schon); die Anleitung unter Windows, Synology, Apache, nginx und IIS; die neuen Schritte in der GitHub-CI; alles am Gerät (siehe unten).

## Mit der Lehrkraft (nicht ohne Gerät oder Entscheidung)

- Hardware: Calliope mini 3 (USB schnell und voll, `.hex` auf MINI, Absturzmeldung, Offline-Neustart), iPad, Chromebook oder Schulrechner (USB-Sperre, Ordner „Projekte“), Screenreader, Funk mit zwei Geräten
- Entscheidungen: Umfang der Lernreihe und Bewertung, dunkles Design ja oder nein, Bluetooth freischalten, Push mit CI-Lauf auf GitHub und Deploy, Pilotklasse
- Entscheidungen aus Phase 6: Handy quer (667×375): Die Blockfläche ist mit Aufgabenzeile nur rund 137 Pixel hoch; Abhilfe wäre, die Reiter in die Kopfleiste zu ziehen. Die Regel „niedrig“ (Fensterhöhe bis 640 Pixel) trifft auch Laptops und Tablets quer und Geräte mit Bildschirmtastatur; sie auf höchstens 52 rem Breite zu begrenzen wäre eine Entscheidung, ein Android-Tablet mit Tastatur ist ungeprüft. Die Schwelle von zwei stummen REPL-Antworten in Folge, bevor der schnelle Weg bis zum Neuverbinden ruht, ist eine Vorgabe.
- Alles, was am Gerät nicht geprüft ist, bleibt in den Texten als „nicht am Gerät geprüft“ gekennzeichnet.
