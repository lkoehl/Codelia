# Phase 6: Unabhängige Durchsicht (3. und 4. November 2026)

Was die Durchsicht gefunden hat, wie jeder Fund behandelt wurde und was offen bleibt. Gelesen wurde alles aus Phase 2 bis 5 und `fakeBoard.ts`. Die Arbeitsweise steht in [ROADMAP.md](ROADMAP.md).

## Vorgehen

1. **Vier Prüfer** (frische Agenten, nur lesend, ohne Kenntnis der Arbeit davor): A Daten und Klassenbetrieb, B Übertragung und Fakeboard, C Simulator gleich Board, D Oberfläche und Blockly.
2. **Gegenprüfung:** Jeden der 55 Befunde versuchten zwei weitere, unabhängige Prüfer zu widerlegen (bei Uneinigkeit ein dritter). 53 blieben bestehen, 2 wurden verworfen (C6d, C6e; siehe unten).
3. **Umsetzung** in Paketen (Übertragung, Ordner, Dateien und Sicherung, Speichern und Bedienung, Simulator in drei Paketen, Oberfläche, Nachlese). Je Paket: Test zuerst, **rot gesehen**, dann Korrektur, dann Gegenprobe (die Korrektur oder ein naheliegender Fehler wird wieder eingepflanzt, die Prüfung muss rot werden). Danach las ein **frischer Prüfer** das Ergebnis, pflanzte selbst mindestens fünf Fehler in einen Klon ein und prüfte die neuen Tests gegen den Stand davor. Erst dann kam der Commit.
4. **Abschluss:** `npm run check`, alle Browser-Tests und ein Blick auf die Galerie-Bilder.

Wo ein Test erst nach der Korrektur geschrieben wurde, steht es im jeweiligen Bericht; sein Schutz ist dann nur durch die Gegenprobe belegt, nicht durch ein Rot vor der Korrektur.

## Befunde und was daraus wurde

### A: Daten und Klassenbetrieb

| Nr. | Befund | Behandlung |
|---|---|---|
| A1 | Der Ordner „Projekte“ sicherte nur das offene Projekt, die Meldung versprach „Deine Projekte“. | Beim Verbinden und bei „Erlaubnis erneuern“ gehen alle gespeicherten Projekte in den Ordner, das offene mit dem aktuellen Stand; die Meldung nennt die Zahl ehrlich. Eine wiederhergestellte Sicherung wird bei verbundenem Ordner ebenfalls dorthin geschrieben. |
| A2 | Der Ordner überschrieb fremde Dateien gleichen Namens und verwechselte „Test“ mit „test“. | Dateinamen werden ohne Unterschied von Groß- und Kleinschreibung gewählt; vor dem Schreiben wird die vorhandene Datei gelesen: die eigene (gleiche Kennung) wird ersetzt, eine fremde nie überschrieben. Schreibvorgänge laufen nacheinander. |
| A3 | „Alle Projekte sichern“ konnte Dateien erzeugen, die Codelia selbst nicht mehr einlas (5-MB-Grenze). | Sicherungen lesen bis 64 MB (Einzelprojekte und Aufgaben 5 MB); darüber bricht das Sichern vorher mit klarer Meldung ab. |
| A4 | Das Kürzel als Besitzer: exakter Text, uneindeutig, Doku stimmte nicht. | Der Vergleich ignoriert Groß- und Kleinschreibung und Leerzeichen; ein i-Zeichen am Feld erklärt es; EINRICHTUNG-LEHRKRAEFTE.md sagt ehrlich, dass gleiche Kürzel eine Aufgabe teilen. |
| A5 | Eine unlesbare Aufgabenkarte in einer Sicherung verschwand ohne Hinweis. | Der Abschlusshinweis nennt, bei wie vielen Projekten die Karte fehlt. Gezählt werden nur Projekte, die wirklich neu gespeichert werden; dieselbe Sicherung zweimal meldet nichts Falsches mehr. |
| A6 | „Ohne diese Blöcke …“: Der Inhalt eines unbekannten Blocks ging mit verloren, die Zählung nannte ihn nicht. | Meldung und Rückfrage nennen auch die bekannten Blöcke, die mit verloren gehen (bei Sicherungen mit dem Projektnamen). Bei mehreren betroffenen Projekten einer Sicherung nennt die Rückfrage das erste, die weiteren und die Summen; Einzahl und Mehrzahl sind getrennt formuliert. |
| A7 | Gültiges UTF-8 mit dem Zeichen U+FFFD wurde als „nicht UTF-8“ abgelehnt. | Abgelehnt wird nur, wenn die Bytes wirklich kein UTF-8 sind (Dateien, Sicherungen, Aufgaben per Adresse). Auch die dritte Stelle (Aufgabe über die Adresse) ist mit Browser-Tests belegt. |
| A8 | Ungespeicherte Änderungen rettete nur `pagehide`. | Zusätzlich rettet `visibilitychange` (versteckt) den Stand; wichtig am iPad beim Wechsel der App. |
| A9 | Feindliche Dateien: quadratischer Aufwand bei gleichnamigen Variablen, englische Meldung bei einer sehr langen Reihe. | Je Name wird die nächste freie Zahl gemerkt (8000 Variablen: 9,7 s, jetzt unter 2 s); eine Aufgabendatei wird vor der Prüfsumme als Arbeitsraum geprüft und bekommt die deutsche Meldung. |
| A10a | Kein Browser-Test änderte ein Programm und prüfte danach Speicher oder Neuladen. | `speichern.spec.ts`: Änderung, Neuladen, Umbenennen, Konfliktleiste, Importfrage, Löschen des offenen Projekts, voller Speicher. Dazu ein Test, dass das Verlassen des Namensfelds ohne Änderung nichts neu schreibt (vorher gab es dabei eine neue Zeit und eine neue Fassung). |
| A10b | Ordnerlogik, Sperren und Mehrfenster ohne direkten Test. | `check:ordner` und `ordner.spec.ts`, dazu zwei Mehrfenster-Tests. Ein Browser-Test belegt außerdem die Spiegelung nach „Sicherung wiederherstellen“. |
| A10c | Alle Datei-Tests schrieben in versteckte Felder; die sichtbaren Knöpfe waren ungeprüft. | Drei Browser-Tests über die sichtbaren Knöpfe (Dateiauswahl, Download). |
| A10d | Ein Konsolenfilter in `klasse.spec.ts` verschluckte Blockly-Fehler. | Filter entfernt. |
| A10e | Der Dateinamen-Test der Klasse prüfte nur, was sein Helfer selbst nummerierte. | Der Test schreibt alle Projekte der Klasse über die echte App-Funktion in einen Ordner ohne Groß-/Kleinunterscheidung. |
| A10f | Veraltete Doku in `tests/fixtures/README.md`. | Auf den heutigen Stand gebracht. |
| A11 | Das offene Projekt wurde in jeder Datei und Sicherung mit der aktuellen Zeit gestempelt. | Ohne ungesicherte Änderungen tragen Datei und Sicherung die gespeicherte Zeit. |
| A12 | Das Fenster „Über Codelia“ hatte keine Fokusführung. | Es nutzt wie die anderen Fenster `useDialogFokus` (Fokus ins Fenster, Tab-Kreis, Fokus zurück); dasselbe gilt für das neue Fenster „Neue Variable“. Das Fenster „Projekte“ hat eine eigene Führung und bleibt für Phase 7. |
| A13 | Ein Lesefehler des Ordners zeigte „Keine Projektdateien im Ordner.“ | Lesefehler von Ordner und Datei werden unterschieden, unlesbare Dateien bleiben in der Liste, „Format null“ heißt „Format unbekannt“. |

### B: Übertragung und Fakeboard

| Nr. | Befund | Behandlung |
|---|---|---|
| B1 | Nach einem Vollflash blieb der schnelle Weg die ganze Sitzung gesperrt. | Nach gelungenem Vollflash wird der Merker gelöscht. Schweigt die REPL zweimal in Folge nach einem Vollflash, bleibt der schnelle Weg bis zum Neuverbinden gesperrt (Zähler), damit nicht jede Übertragung dauerhaft 2,5 Sekunden länger dauert. |
| B2 | Hing ein USB-Zugriff, blieb die Sperre bis zum Neuladen. | Jedes Schreiben hat eine Frist (5 s, Trennen 3 s); eine Zeitüberschreitung gibt die Sperre frei und meldet, ohne aufs Flashen zurückzufallen. Auch eine Zeitüberschreitung beim Aufräumen nach einem Fehler führt nicht mehr zum Flashen über eine hängende Leitung. |
| B3 | Eine abgebrochene Übertragung überlebte das Neuverbinden und flashte das alte Programm aufs neue Board. | Sitzungszähler: eine beendete Übertragung oder Probe setzt nichts mehr und startet nichts. Die Wächter sind mit Szenarien am Fakeboard geprüft (Sitzung endet am letzten Strg-D, späte Ergebnisse einer alten Sitzung, alte Probe neben neuer Übertragung, echte Fristen). |
| B4 | Fehlerübersetzung sah nur `message`, nicht `name`; die Zeitüberschreitung nannte eine Schaltfläche „Als …“ falsch. | Name und Text werden übersetzt (Chrome-Wortlaut); die Bezeichnung des .hex-Symbols steht einmal im Code. Die Meldung bei verweigertem Gerätezugriff nennt die Verwaltung nur noch als häufige Ursache, statt es zu behaupten. |
| B5 | REPL-Reste landeten in „Ausgabe vom Calliope“. | Nach Strg-B wartet die App bis zu 1,5 s auf „>>> “ statt fest 60 ms. |
| B6 | Der Bericht enthielt Dateinamen vom Board und ein Rohbyte, obwohl die Texte „keine Namen“ versprachen. | Namen außer `main.py` und den Treiberdateien werden weggelassen, Steuerzeichen als `\xNN` geschrieben, die Texte sagen es ehrlich. |
| B7 | „wie übertragen“ prüfte nur die Länge von `main.py`, der Text versprach mehr. | Der Text sagt „gleich lang wie übertragen“ und nennt die Grenze. |
| K1 | Ablehnungen von `requestDevice` wurden verschluckt. | Nur der geschlossene Dialog bleibt still, alles andere wird übersetzt gemeldet. Der Text sagt offen, dass oft die Verwaltung dahintersteckt. |
| K2 | Die Probe setzte keinen Status; ein Klick während einer Übertragung gab stumm `false`. | Meldung „gerade beschäftigt“. |
| K3 | Fehlte `main.py` nach gemeldetem Erfolg, stand nur „Achtung“. | Der Bericht zeigt einen Fehler mit Hinweis. |
| K5 | Widerspruch in der Doku über den Test am Gerät vom 11.09.2026. | PLAN, TESTEN und HARDWARETEST sagen dasselbe: von Hand beobachtet, kein Protokoll, seitdem geändert, heutiger Stand ungeprüft. |

### C: Simulator gleich Board

| Nr. | Befund | Behandlung |
|---|---|---|
| C2 | Zufallszahl: Simulator tauschte Grenzen und nahm Kommazahlen, das Board nicht. | Beide schneiden die Grenzen mit `int()` ab und tauschen sie (Hilfe `zufall()` am Board). |
| C3 | Text aus einer Liste in Zahleneingängen (Pixel, Servo, Pin, Ton, Position): Doku und Simulator widersprachen sich. | Alle diese Eingänge nehmen `int()`; Kommazahlen werden abgeschnitten, ein Text aus einer Liste muss eine ganze Zahl sein. |
| C4a | Leere Liste als Bedingung: Python tut nichts, der Simulator führt aus. | Hingenommen und dokumentiert (DATENTYPEN.md), in `bekannt.json` eng gefasst. |
| C4b | Rechnen mit Text oder Liste: das Board verkettet, der Simulator bricht ab. | Hingenommen und dokumentiert. |
| C4c | Ganzzahlige Kommazahl aus einer Liste im Texteingang: „2.0“ am Board, „2“ im Simulator. | Hingenommen und dokumentiert. |
| C5 | Listenvariable ohne Wert: englische JavaScript-Meldung. | Deutscher Fehler bei Länge, Anhängen und Position; „ist leer“ läuft weiter wie am Board. |
| C6a | Der Zufallsprüfer wertete jede Abweichung um 0,0001 als Rundung. | Nur noch, wenn im Lauf eine Zahl nahe einer halben vierten Stelle vorkommt. |
| C6b | Ein Eintrag in `bekannt.json` war zu weit gefasst. | Er nimmt nur Stellenzahl und `1.0` gegen `1` hin, keine andere Abweichung in derselben Zeile. |
| C6c | Mutanten überlebten `check:regressions` und den festen Fuzz-Lauf. | Mutanten- und Selbsttests schließen die Lücken. |
| C6d | Die ROADMAP nannte Seeds 1 bis 14 „ohne Neues“, andere Optionen finden Neues. | Verworfen als Fehler (die Aussage ist wahr), aber ergänzt: sie gilt für die Standardoptionen. |
| C6e | Fehlerfälle würden nur als „Fehler ja/nein“ verglichen. | In dieser Breite verworfen (die Klasse `SimFehler` wurde schon geprüft); in enger Form umgesetzt: die Fehlerart (Python-Fehlerklasse und Kernsatz der Simulator-Meldung) wird verglichen. Acht von 31 `SimFehler`-Stellen lassen sich aus Blöcken nicht auslösen und bleiben ungeprüft. |
| C6f | Taste A+B nur gegen den Python-Text und mit „A gedrückt, B nicht“ geprüft. | A+B wird in allen Zuständen gegen CPython simuliert. |
| C6g | DATENTYPEN.md nannte Runden und Rest „noch nicht umgesetzt“. | Auf den Stand gebracht. |
| C7 | `runde(x)` rechnet über 32-Bit-Kommazahlen: Ganzzahlen über 2²⁴ werden falsch. | Hingenommen und dokumentiert; am Gerät nicht geprüft. |
| C8 | „A+B wurde gedrückt“ ergab `bool & bool`, in MicroPython ein Zahlenwert. | Das Board schreibt `bool(… & …)`. |

### D: Oberfläche und Blockly

| Nr. | Befund | Behandlung |
|---|---|---|
| D1 | Zahnrad am Block „erzeuge Liste mit“: Ein Feld entfernen verlor Werte und ließ einen losen Block zurück. | Der Platzhalter-Mechanismus (Schattenblöcke) ist ausgebaut. Leere Felder füllen die beiden Generatoren (0, bei Textnachbarn ein leerer Text); Zahnrad, Rückgängig und Wiederholen wirken auf echte Blöcke. |
| D2 | Rückgängig und Wiederholen nach Zahnrad-Änderungen: leere Felder und eine Ausnahme. | Mit D1 behoben. |
| D3 | Die Hilfsnamen `runde`, `aufrunden`, `abrunden` waren nicht reserviert. | Eine Namensliste (`HILFSNAMEN`); sie speist Reservierung und Typ der Hilfen, ein Unterschied scheitert im Typ-Check. |
| D4 | Werkzeugkasten am Handy: „Erweiterungen“ wurde abgeschnitten. | Kasten 5 rem breit, Etiketten dürfen umbrechen. |
| D5 | Schmale und kurze Bildschirme nur für 390×844 belegt; „Zurücksetzen“ klappte die Aufgabe am Handy auf. | Eine Quelle für „klein“ und „schmal“ (`src/ui/bildschirm.ts`); Tests für 375×667, 360×640 und 844×390 (Blöcke dort 501 statt 189 px breit). Handy quer 667×375 bleibt eng, siehe unten. |
| D7a | Der Zählschleifen-Test prüfte nicht, was sein Name versprach. | Er liest den Variablennamen in der Vorschau; ein zweiter Test für die unbenutzte Variable. |
| D7b | Tippflächen unter 44 px standen nur in einer JSON-Datei. | „A+B“ hat eine größere Fläche, die Regler im Simulator sind auf Touch 44 px hoch, ein Test misst es. |
| D7c | axe lief nur in Desktopgröße. | Zusätzlich zwei Handy-Zustände. |
| D7d | Eingaben-Tests lösten `pointerdown` aus statt eines echten Klicks. | A+B und Taste A mit echter Maus. |
| D7e | Der schwebende „Weiter“ überdeckte einen Teil des Papierkorbs. | Er sitzt unten in der Mitte und berührt weder Papierkorb, Zoom, Werkzeugkasten noch Rollbalken. |
| D7f | Die Listenprüfung testete nur „Feld hinzufügen“. | Leere Felder, Zahnrad (Mitte, erstes, letztes), Hinzufügen mit Rückgängig und Wiederholen, `loadExtraState`, alte Projekte mit Schattenblöcken, Variablenzahl nach Zählschleifen. |

## Weitere Funde aus dem Abschluss

Beim Abschlusslauf selbst gefunden (nicht von den Prüfern), jeweils mit Test:

- **W1** Der Selbsttest des Zufallsprüfers (`npm run check:fuzz:selbst`) war an zwei Stellen rot und stand nicht in `npm run check`, weil Phase 4 alle „offen“-Einträge behoben hatte. Er ist repariert, prüft den „offen“-Mechanismus mit künstlichen Daten und läuft jetzt in `npm run check`.
- **W2** Ein axe-Test maß gelegentlich mitten im Einblenden einer Meldung (halb durchsichtiger Text, zu wenig Kontrast). Die Hilfsfunktion wartet jetzt, bis alle endlichen Animationen zu Ende sind; ein eigener Test dehnt das Einblenden auf zehn Sekunden.
- **W3** „Rückgängig“ und „Wiederholen“ blieben nach einer abgelehnten Projektdatei bis zum Neuladen wirkungslos: Blockly stellt beim Laden die Aufzeichnung nur im Erfolgsfall zurück. Betroffen waren handgemachte Dateien, die die einfachen Vorprüfungen bestehen und erst in Blockly scheitern (zum Beispiel ein Textblock im Zahleneingang). Der Prüf-Arbeitsraum und das Laden in den sichtbaren Arbeitsraum stellen Aufzeichnung und Ereignisgruppe jetzt selbst zurück. Blocklys Textbreiten-Zwischenspeicher und die Größenanpassung bleiben nach einem Ladefehler im Blockly-Zustand; das steht als Grenze im Kommentar.
- **W4** Der Hinweis „Codelia läuft jetzt auch ohne Internet“ ersetzte jede „ok“-Meldung, die gerade stand, auch das Ergebnis einer Wiederherstellung, wenn beides im selben Zug fertig wurde. Das war die Ursache des flackernden Tests „Dieselbe Sicherung zweimal“ (aus Trace und Bildern eines Fehlschlags abgelesen und mit einer Reihe von Läufen bestätigt, in der die Freigabe des Service Workers verschoben wurde: 3 von 78 rot mit der alten Regel, 0 von 118 mit der neuen). Jetzt wartet der Hinweis, bis keine Meldung mehr steht.

## Offen und nur mit Lehrkraft oder Gerät zu klären

- **Am Gerät zu klären** (alles läuft bisher nur gegen das Fakeboard, siehe [HARDWARETEST.md](HARDWARETEST.md)): die Fristen von 5 und 3 Sekunden, das Warten auf „>>> “ (1,5 s), ob die REPL nach dem Flash antwortet (Baudrate), die Chrome-Texte bei verweigertem Gerätezugriff, ob ein Flashen nach dem Trennen noch gelingt (Annahme über DAPLink), die MicroPython-Seite von `zufall()`, den `int()`-Regeln, Pin-Werten und „A+B“ (bisher nur gegen CPython), `runden` über 2²⁴, der echte Ordnerdialog und ein Schullaufwerk.
- **Schnelles Zurücklesen von `main.py`** (Phase 2 und 3) ist weiter nicht eingebaut: Es wartet auf Schritt 1.4 des Hardwaretests.
- **Entscheidungen der Lehrkraft:** Handy quer (667×375) lässt der Blockfläche mit Aufgabenzeile nur rund 137 Pixel Höhe (Abhilfe: die Reiter in die Kopfleiste ziehen); die Regel „niedrig“ (Fensterhöhe bis 640 Pixel) trifft auch Laptops und Tablets quer; die Schwelle von zwei stummen REPL-Antworten ist eine Vorgabe.
- **Bekannte Grenzen:** Das Fenster „Projekte“ nutzt `useDialogFokus` nicht (eigener Tab-Kreis, Phase 7). Acht von 31 `SimFehler`-Stellen lassen sich aus Blöcken nicht auslösen und bleiben ungeprüft. Zwei Fenster, die gleichzeitig gleichnamige Projekte in denselben Ordner schreiben, können sich überholen (die Warteschlange gilt je Fenster). Beim Entfernen eines Feldes über das Zahnrad kann ein altes Projekt mit Schattenblöcken in Listenfeldern einen losen Block zurücklassen (hingenommen, Verhalten von Blockly).
- **Unter Beobachtung:** Unter extremer Last fielen der `pagehide`-Test und eine Prüfung der Eingabeaufforderung im Fakeboard je einmal durch; nachstellen ließ sich beides nicht.
