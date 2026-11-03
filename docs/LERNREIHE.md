<!-- Diese Datei wird erzeugt: npm run docs:lernreihe. Texte ändern in src/project/lernreihe.ts oder scripts/lernreihe-hinweise.mjs. -->

# Lernreihe: Begleitblatt für Lehrkräfte

Elf kleine Programme für den Calliope mini 3, geschrieben für Klasse 9 und 10 ohne Vorkenntnisse. Sie bauen aufeinander auf, jedes hat eine Aufgabenkarte in Codelia (Ziel, Schritte, Zusatzaufgabe).

**Richtwerte, noch nicht im Unterricht erprobt:** Pro Programm sind 10 bis 20 Minuten gedacht. Sie brauchen keinen Calliope: Alles lässt sich im Simulator lösen; mit Gerät kommt das Übertragen dazu (Chrome oder Edge am Computer, sonst die .hex-Datei auf das Laufwerk „MINI“).

So öffnen Schülerinnen und Schüler ein Programm: **Projekte → Beispiele → Lernreihe → Öffnen**. Es entsteht ein eigenes Projekt, das Startprogramm lässt sich über „Zurücksetzen“ in der Aufgabenkarte jederzeit wiederherstellen. Wer ein Programm schon begonnen hat, kommt beim erneuten Öffnen zu seinem Stand zurück.

Programme „mit Lücke“ enthalten absichtlich einen leeren Block, der ergänzt werden soll. Die Lösungen stehen unten; sie sind nicht in Codelia selbst hinterlegt.

## Überblick

| Nr. | Programm | Kern | Voraussetzung |
|---|---|---|---|
| 1 | Hallo Calliope | Programm, Block, Reihenfolge (Sequenz) | keine |
| 2 | Das Herz blinkt | Endlosschleife („dauerhaft“), Wartezeit in Millisekunden | Programm 1 |
| 3 | Tasten A und B (mit Lücke) | Verzweigung („wenn“), Bedingung, Ereignis „Taste wurde gedrückt“ | Programm 2 |
| 4 | Zähler (mit Lücke) | Variable, Wert und Typ (Zahl), „setze“ und „ändere um“ | Programm 3 |
| 5 | Würfel | Zufallszahl, Wertebereich (von … bis, beide eingeschlossen), Geste „geschüttelt“ | Programm 4 |
| 6 | Nachtlicht (mit Lücke) | Sensorwert, Schwellenwert, Alternative („wenn … sonst“) | Programm 3 |
| 7 | Countdown | Zählschleife (von, bis, Schritt), Schleifenvariable, Abwärtszählen | Programme 2 und 4 |
| 8 | Text und Zahl | Datentypen Text und Zahl, Text verbinden, Umwandlung (Zahl aus Text), Fehlermeldung lesen | Programm 4 |
| 9 | Orakel | Liste, Position (Index, beginnt bei 0), Länge einer Liste | Programme 4 und 5 |
| 10 | Funk-Nachrichten | Funkgruppe, Nachricht senden und empfangen | Programm 3 |
| 11 | Eigene Funktion | Funktion, Definition und Aufruf, Wiederverwendung | Programme 2 und 7 |

## 1. Hallo Calliope

**Ziel:** Du weißt, dass ein Programm die Blöcke von oben nach unten ausführt.

**Voraussetzung:** keine. **Stufe in Codelia:** Einsteiger.

**Aufgaben für die Klasse:**

1. Klicke auf „Ausprobieren“ und schau auf die LED-Matrix.
2. Ändere den Text „Hallo!“, sodass dein Name dort steht. Schreibe ohne Umlaute (ä, ö, ü): Die Matrix kann sie nicht anzeigen.
3. Tausche die beiden Blöcke unter „Beim Start“. Was ändert sich?

**Zusatzaufgabe:** Zeige hinter deinem Namen noch ein zweites Bild.

**Erwartetes Ergebnis:** Der Name läuft über die Matrix, danach erscheint das Herz. Nach dem Tauschen erscheint zuerst das Herz, dann der Text.

**Typische Stolpersteine:**

- Umlaute und Sonderzeichen im Text: Die Matrix zeigt sie nicht (der Simulator warnt nicht).
- Blöcke, die lose neben dem Startblock liegen, werden grau und nicht ausgeführt.
- „Ausprobieren“ vergessen: Ohne Klick bleibt der Simulator leer.

**Lösung:** Zusatz: Unter den Text einen zweiten Block „Zeige Bild“ hängen.

**Differenzierung:** Wer langsamer ist, bearbeitet nur die Schritte 1 und 2; schnelle Schülerinnen und Schüler nehmen die Zusatzaufgabe.

## 2. Das Herz blinkt

**Ziel:** Du kennst „dauerhaft“ und „warte“ und weißt, was sie bewirken.

**Voraussetzung:** Programm 1. **Stufe in Codelia:** Einsteiger.

**Aufgaben für die Klasse:**

1. Probiere das Programm aus.
2. Ändere beide Wartezeiten auf 100. Was siehst du?
3. Mache das Herz länger an, als es aus ist.

**Zusatzaufgabe:** Lass abwechselnd zwei verschiedene Bilder blinken.

**Erwartetes Ergebnis:** Bei 100 ms flimmert das Herz schnell; bei ungleichen Zeiten ist es länger an als aus.

**Typische Stolpersteine:**

- 1000 Millisekunden sind 1 Sekunde.
- Ändert man nur eine der beiden Wartezeiten, wirkt das Blinken „schief“: gewollt für Schritt 3.
- Ohne „Anzeige löschen“ blinkt nichts, das Herz bleibt stehen.

**Lösung:** Zusatz: „Anzeige löschen“ durch ein zweites „Zeige Bild“ ersetzen, zum Beispiel „Kleines Herz“.

**Differenzierung:** Die Zusatzaufgabe verlangt, einen Block zu ersetzen statt nur Werte zu ändern.

## 3. Tasten A und B (mit Lücke)

**Ziel:** Du reagierst mit „wenn“ auf eine Taste.

**Voraussetzung:** Programm 2. **Stufe in Codelia:** Einsteiger.

**Aufgaben für die Klasse:**

1. Klicke im Simulator auf Taste A. Was passiert?
2. Bei Taste B fehlt noch etwas. Ergänze ein Bild.
3. Tausche beide Bilder gegen andere.

**Zusatzaufgabe:** Lass etwas Besonderes passieren, wenn du A und B zusammen drückst.

**Erwartetes Ergebnis:** A zeigt „Ja“. Nach der Ergänzung zeigt B ein Bild; im Simulator genügt ein Klick auf die Taste.

**Typische Stolpersteine:**

- „wurde gedrückt“ reagiert einmal, „wird gerade gedrückt“ solange die Taste gehalten wird.
- Taste A und B vertauscht.
- Das Bild gehört in den „wenn“-Block hinein, nicht darunter.

**Lösung:** Lücke: In „wenn Taste B wurde gedrückt“ den Block „Zeige Bild Nein“ ergänzen. Zusatz: „wenn Taste A wird gerade gedrückt und Taste B wird gerade gedrückt“ mit dem Block „und“ aus Logik.

**Differenzierung:** Die Zusatzaufgabe führt die Verknüpfung von Bedingungen ein (Logik).

## 4. Zähler (mit Lücke)

**Ziel:** Du benutzt eine Variable, die sich merkt, wie oft du gedrückt hast.

**Voraussetzung:** Programm 3. **Stufe in Codelia:** Einsteiger.

**Aufgaben für die Klasse:**

1. Drücke mehrmals Taste A. Schau auf die Zahl und auf die Variable „Punkte“ unter dem Simulator.
2. Zähle in 5er-Schritten statt in 1er-Schritten.
3. Bei Taste B fehlt noch etwas: Setze „Punkte“ wieder auf 0.

**Zusatzaufgabe:** Zeige „Gewonnen!“, sobald „Punkte“ 10 erreicht.

**Erwartetes Ergebnis:** Jeder Druck auf A erhöht die Zahl um 1; die Variable „Punkte“ steht im Feld unter dem Simulator.

**Typische Stolpersteine:**

- „setze auf“ und „ändere um“ werden verwechselt.
- Ohne „Zeige Zahl“ sieht man den Wert nicht, nur in der Variablenleiste.
- Die Lücke bei Taste B zeigt nichts an, bis der Block ergänzt ist.

**Lösung:** Lücke: In „wenn Taste B“ den Block „setze Zahl Punkte auf 0“ ergänzen (dazu „Zeige Zahl“ wie bei A). 5er-Schritte: „ändere Zahl Punkte um 5“. Zusatz: „wenn Punkte = 10“ mit Vergleich aus Logik, darin „Zeige Text Gewonnen!“.

**Differenzierung:** Schritt 3 und die Zusatzaufgabe lassen sich unabhängig voneinander lösen.

## 5. Würfel

**Ziel:** Du erzeugst Zufallszahlen und merkst sie dir in einer Variablen.

**Voraussetzung:** Programm 4. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Schüttle den Calliope (im Simulator: Knopf „Schütteln“).
2. Mache einen Würfel mit 10 Seiten.
3. Würfle 20-mal und zähle: Wie oft kommt die höchste Zahl?

**Zusatzaufgabe:** Zeige bei einer 6 zusätzlich ein Herz.

**Erwartetes Ergebnis:** Bei jedem Schütteln erscheint eine Zahl von 1 bis 6.

**Typische Stolpersteine:**

- Der Knopf „Schütteln“ erscheint im Simulator nur, wenn das Programm einen Gesten-Block enthält.
- Die obere Grenze zählt mit: 1 bis 6 sind sechs mögliche Werte.
- Beim 20-fachen Würfeln ist eine Verteilung nicht gleichmäßig: guter Anlass für ein Gespräch über Zufall.

**Lösung:** Zusatz: Nach „Zeige Zahl“ ein „wenn Wurf = 6“ mit „Zeige Bild Herz“.

**Differenzierung:** Schritt 3 kann als Strichliste im Heft oder mit einer eigenen Zählvariablen gelöst werden.

## 6. Nachtlicht (mit Lücke)

**Ziel:** Du entscheidest mit „wenn … sonst“ anhand eines Sensorwerts.

**Voraussetzung:** Programm 3. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Stelle im Simulator den Regler „Licht“ auf dunkel. Was passiert?
2. Im Teil „sonst“ fehlt etwas: Schalte die bunten LEDs aus, wenn es hell ist.
3. Ändere die Grenze von 30 auf 60.

**Zusatzaufgabe:** Zeige bei Dunkelheit zusätzlich das Bild „Schläft“.

**Erwartetes Ergebnis:** Ist es dunkel (Wert unter 30), leuchten die bunten LEDs weiß; im hellen Fall aus, sobald der „sonst“-Teil ergänzt ist.

**Typische Stolpersteine:**

- Die Lichtstärke geht von 0 (dunkel) bis 100 (hell); im Simulator stellt man sie mit dem Regler „Licht“ ein.
- Leuchtende Matrixpunkte verfälschen die Messung (wie am echten Gerät).
- Ohne „sonst“-Zweig bleiben die LEDs nach dem Hellwerden an.

**Lösung:** Lücke: Im Teil „sonst“ den Block „Alle LEDs aus“ ergänzen. Zusatz: Im „wenn“-Teil „Zeige Bild Schläft“ ergänzen.

**Differenzierung:** Der echte Calliope misst das Licht mit der Matrix; Messwerte weichen von denen im Simulator ab.

## 7. Countdown

**Ziel:** Du wiederholst Blöcke mit einer Zählschleife.

**Voraussetzung:** Programme 2 und 4. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Probiere das Programm aus und beobachte die Variable „Sekunde“.
2. Zähle von 10 bis 1.
3. Zähle nur jede zweite Zahl (Schritt 2).

**Zusatzaufgabe:** Spiele nach dem Countdown einen Ton.

**Erwartetes Ergebnis:** 5, 4, 3, 2, 1 und danach „Los!“; die Variable „Sekunde“ endet bei 1.

**Typische Stolpersteine:**

- Ist der Start größer als das Ende, zählt Codelia von selbst abwärts; die Schrittweite ist immer eine positive Zahl.
- Die Schleife darf auch eine Zahl zeigen, ohne zu warten: Dann rast sie durch. Deshalb steht „warte“ im Rumpf.
- „Los!“ steht hinter der Schleife, nicht darin.

**Lösung:** Schritt 2: „zähle Sekunde von 10 bis 1“. Schritt 3: „mit Schritt 2“. Zusatz: Den Bereich „Ton“ über „Erweiterungen“ einschalten und nach „Los!“ „Spiele Ton“ ergänzen.

**Differenzierung:** Schnelle können zusätzlich das Warten kürzer machen und bei jedem Wert einen Ton spielen.

## 8. Text und Zahl

**Ziel:** Du unterscheidest Text und Zahl und wandelst zwischen beiden um.

**Voraussetzung:** Programm 4. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Schau auf die drei Variablen unter dem Simulator. Welchen Typ hat jede?
2. Ersetze „Mia“ und das Alter durch deine Angaben.
3. Setze „Eingabe“ auf „abc“ und probiere es aus. Was meldet der Simulator, und warum?

**Zusatzaufgabe:** Rechne dein Alter in Monate um.

**Erwartetes Ergebnis:** Zuerst „Ich bin Mia“, dann „Ich bin 14 Jahre alt“, zuletzt 42. Mit „abc“ stoppt der Simulator, markiert den Block und erklärt, dass „abc“ keine Zahl ist.

**Typische Stolpersteine:**

- „41“ plus 1 ist nicht „411“: Erst „Zahl aus Text“ macht daraus eine Zahl.
- Texte stehen in Anführungszeichen, Zahlen nicht; die Variablenleiste zeigt Text mit „…“.
- Auf der Matrix gehen keine Umlaute im Namen.

**Lösung:** Schritt 3 absichtlich zum Scheitern bringen und die Meldung besprechen. Zusatz: „Zeige Zahl Alter × 12“ mit dem Rechenblock.

**Differenzierung:** Gut geeignet für Partnerarbeit: Eine Person sagt voraus, was angezeigt wird, die andere probiert aus.

## 9. Orakel

**Ziel:** Du speicherst mehrere Werte in einer Liste und greifst über die Position darauf zu.

**Voraussetzung:** Programme 4 und 5. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Drücke A: Der Calliope antwortet zufällig.
2. Füge der Liste eine weitere Antwort hinzu. Muss dafür noch etwas anderes im Programm geändert werden?
3. Warum steht im Programm „Länge − 1“? Tipp: Die erste Position in einer Liste ist die 0.

**Zusatzaufgabe:** Zeige zusätzlich die Nummer der Antwort an.

**Erwartetes Ergebnis:** Jeder Druck auf A zeigt eine der Antworten, zufällig ausgewählt.

**Typische Stolpersteine:**

- Die erste Position ist 0; deshalb steht „Länge − 1“ als obere Grenze des Zufalls.
- Neue Antworten fügt man im Block „Liste mit …“ über das Zahnrad hinzu; der Rest des Programms bleibt unverändert.
- Der Bereich „Listen“ ist am Anfang ausgeblendet; die Lernreihe schaltet ihn beim Öffnen ein.

**Lösung:** Schritt 2: Im Listenblock über das Zahnrad ein Feld ergänzen und einen Text eintragen. Schritt 3: Gerade weil die Liste bei 0 beginnt. Zusatz: „Zeige Zahl Nummer“ nach der Antwort.

**Differenzierung:** Die Frage in Schritt 2 trennt „Daten ändern“ von „Programm ändern“: ein wichtiger Gedanke.

## 10. Funk-Nachrichten

**Ziel:** Du verschickst und empfängst Nachrichten per Funk.

**Voraussetzung:** Programm 3. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Beide Calliope brauchen dieselbe Funkgruppe. Im Simulator hilft der Funk-Testpartner.
2. Drücke A: Die Nachricht geht an alle in der Gruppe.
3. Ändere die Nachricht und wähle eine eigene Gruppe, damit sich nicht alle stören.

**Zusatzaufgabe:** Schicke mit Taste B eine zweite Nachricht.

**Erwartetes Ergebnis:** A sendet „Hallo!“; ein zweiter Calliope in derselben Gruppe zeigt die Nachricht. Im Simulator erledigt der Funk-Testpartner das Gegenüber.

**Typische Stolpersteine:**

- Beide Geräte brauchen dieselbe Gruppe; in der Klasse bekommt jeder Tisch eine eigene.
- Der Funk-Testpartner sitzt im Simulator unter „Funk“ und braucht dieselbe Gruppe wie das Programm.
- Nachrichten auf der Matrix: ohne Umlaute.

**Lösung:** Zusatz: Ein zweites „wenn Taste B wurde gedrückt“ mit „Funk sende Text …“.

**Differenzierung:** Schnelle bauen ein kleines Frage-Antwort-Spiel mit zwei Nachrichten.

## 11. Eigene Funktion

**Ziel:** Du fasst Blöcke zu einer eigenen Funktion zusammen und rufst sie mehrmals auf.

**Voraussetzung:** Programme 2 und 7. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Probiere das Programm aus. Der Block „Herzschlag“ steht dreimal unter „Beim Start“, aber nur einmal in der Funktion.
2. Ändere die Wartezeiten in der Funktion. Alle drei Aufrufe verhalten sich dann anders.
3. Ersetze die drei Aufrufe durch eine Schleife.

**Zusatzaufgabe:** Baue eine zweite Funktion „Aus“, die das Bild löscht und die bunten LEDs ausschaltet.

**Erwartetes Ergebnis:** Dreimal schlägt das Herz: klein, dann groß. Ändert man die Funktion, ändern sich alle drei Schläge.

**Typische Stolpersteine:**

- Eine Definition allein führt nichts aus; erst der Aufruf tut es.
- Benennt man die Funktion um, ziehen die Aufrufe von selbst mit.
- Die Schleife „wiederhole … mal“ ist ein Endblock: „Los“ muss vor ihr stehen.

**Lösung:** Schritt 3: Die drei Aufrufe löschen und „wiederhole 3 mal“ mit einem Aufruf darin einsetzen. Zusatz: Zweite Funktion „Aus“ mit „Anzeige löschen“ und „Alle LEDs aus“.

**Differenzierung:** Funktionen haben in Codelia keine Eingabewerte: Wer mehr will, baut zwei Funktionen mit anderem Tempo.

## Hinweise für alle Programme

- Texte, die auf der LED-Matrix laufen, ohne Umlaute und ß schreiben: Die Matrix kann sie nicht zeigen.
- Unter dem Simulator zeigt eine Leiste alle Variablen mit Typ und Wert. Mit „Tempo → Schritt für Schritt“ lässt sich jeder Block einzeln ausführen; bei einem Fehler bleibt der betroffene Block markiert.
- Die Beamer-Ansicht (Symbol in der Kopfleiste) vergrößert Oberfläche und Blöcke für die Projektion.
- Eigene Aufgaben mit eingeschränktem Werkzeugkasten: siehe docs/EINRICHTUNG-LEHRKRAEFTE.md.
