<!-- Diese Datei wird erzeugt: npm run docs:lernreihe. Texte ändern in src/project/lernreihe.ts oder scripts/lernreihe-hinweise.mjs. -->

# Lernreihe: Begleitblatt für Lehrkräfte

Elf kleine Programme für den Calliope mini 3, geschrieben für Klasse 9 und 10 ohne Vorkenntnisse. Sie bauen aufeinander auf, jedes hat eine Aufgabenkarte in Codelia (Ziel, Schritte, Zusatzaufgabe).

**Richtwerte, noch nicht im Unterricht erprobt:** Pro Programm sind 10 bis 20 Minuten gedacht. Sie brauchen keinen Calliope: Fast alles lässt sich im Simulator lösen. Die eine Ausnahme ist die Zusatzaufgabe von Programm 3 (A und B zusammen drücken): Die Maus hält nur eine Taste. Am Computer lässt sie sich im Simulator nicht ausprobieren, am Tablet wahrscheinlich mit zwei Fingern (nicht geprüft), am Calliope sicher. Mit Gerät kommt das Übertragen dazu (Chrome oder Edge am Computer, sonst die .hex-Datei auf das Laufwerk „MINI“).

**Am Gerät noch nicht geprüft:** Die Programme wurden am Rechner getestet (Simulator und Python-Test), aber noch nicht auf einem echten Calliope mini 3. Das gilt besonders für Programm 5 (Schütteln), Programm 6 (bunte LEDs und Lichtmessung mit der Matrix) und Programm 10 (Funk, dafür braucht man zwei Calliope). Bitte diese drei vor der Stunde einmal ausprobieren.

So öffnen Schülerinnen und Schüler ein Programm: **Projekte → Beispiele → Lernreihe → Öffnen**. Es entsteht ein eigenes Projekt, das Startprogramm lässt sich über „Zurücksetzen“ in der Aufgabenkarte jederzeit wiederherstellen. Wer ein Programm schon begonnen hat, kommt beim erneuten Öffnen zu seinem Stand zurück.

Programme „mit Lücke“ enthalten absichtlich einen leeren Block, der ergänzt werden soll. Die Lösungen stehen unten; sie sind nicht in Codelia selbst hinterlegt.

## Überblick

| Nr. | Programm | Kern | Voraussetzung |
|---|---|---|---|
| 1 | Hallo Calliope | Programm, Block, Reihenfolge (Sequenz) | keine |
| 2 | Das Herz blinkt | Endlosschleife („Wiederhole endlos“), Wartezeit in Millisekunden | Programm 1 |
| 3 | Tasten A und B (mit Lücke) | Verzweigung („wenn“), Bedingung, Taste „wurde gedrückt“ | Programm 2 |
| 4 | Zähler (mit Lücke) | Variable, Wert und Typ (Zahl), „setze Zahl“ und „ändere Zahl“ | Programm 3 |
| 5 | Würfel | Zufallszahl, Wertebereich (von … bis, beide eingeschlossen), Geste „geschüttelt“ | Programm 4 |
| 6 | Nachtlicht (mit Lücke) | Sensorwert, Schwellenwert, Alternative („wenn“ und „sonst“) | Programm 3 |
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
3. Tausche die beiden Blöcke unter „Beim Start“. Was ändert sich? Tipp: Stelle „Tempo“ auf „Schritt für Schritt“, klicke auf „Ausprobieren“ und dann auf „Weiter“. So siehst du, was jeder Block macht.

**Zusatzaufgabe:** Zeige hinter deinem Namen noch ein zweites Bild. Tipp: Zwischen den beiden Bildern muss das Programm warten, sonst siehst du nur das zweite. Den Block „Warte“ findest du im Bereich „Kontrolle“.

**Erwartetes Ergebnis:** Der Name läuft über die Matrix, danach bleibt das Herz stehen. Nach dem Tauschen ist das Herz nicht zu sehen: Der Text überschreibt es sofort, und am Ende ist die Matrix leer (im Simulator so gemessen, am Calliope vermutlich ebenso, nicht am Gerät geprüft). Sichtbar wird das Herz mit „Tempo“ auf „Schritt für Schritt“: Nach dem ersten Klick auf „Weiter“ steht es da, bis der nächste Block läuft.

**Typische Stolpersteine:**

- Umlaute und Sonderzeichen im Text: Die Matrix zeigt sie nicht (der Simulator warnt nicht).
- Blöcke, die lose neben dem Startblock liegen, werden grau und nicht ausgeführt.
- „Ausprobieren“ vergessen: Ohne Klick bleibt der Simulator leer.
- Zwei Bilder direkt hintereinander: Das zweite überschreibt das erste sofort, man sieht nur eines. Dazwischen braucht es den Block „Warte“.

**Lösung:** Zusatz: Unter „Zeige Bild“ einen Block „Warte“ (zum Beispiel 1000 Millisekunden) und darunter einen zweiten „Zeige Bild“ hängen. Ohne „Warte“ bleibt nur das zweite Bild zu sehen.

**Differenzierung:** Wer langsamer ist, bearbeitet nur die Schritte 1 und 2; schnelle Schülerinnen und Schüler nehmen die Zusatzaufgabe.

## 2. Das Herz blinkt

**Ziel:** Du kennst „Wiederhole endlos“ und „Warte“ und weißt, was sie bewirken.

**Voraussetzung:** Programm 1. **Stufe in Codelia:** Einsteiger.

**Aufgaben für die Klasse:**

1. Probiere das Programm aus.
2. Ändere beide Wartezeiten auf 100. Was siehst du?
3. Mache das Herz länger an, als es aus ist.

**Zusatzaufgabe:** Lass abwechselnd zwei verschiedene Bilder blinken.

**Erwartetes Ergebnis:** Bei 100 ms flimmert das Herz schnell; bei ungleichen Zeiten ist es länger an als aus.

**Typische Stolpersteine:**

- 1000 Millisekunden sind 1 Sekunde.
- Ändert man nur eine der beiden Wartezeiten, wirkt das Blinken schief: gewollt für Schritt 3.
- Ohne „Bildschirm löschen“ blinkt nichts, das Herz bleibt stehen.

**Lösung:** Zusatz: „Bildschirm löschen“ durch ein zweites „Zeige Bild“ ersetzen, zum Beispiel mit dem Bild „Kleines Herz“.

**Differenzierung:** Die Zusatzaufgabe verlangt, einen Block zu ersetzen statt nur Werte zu ändern.

## 3. Tasten A und B (mit Lücke)

**Ziel:** Du reagierst mit „wenn“ auf eine Taste.

**Voraussetzung:** Programm 2. **Stufe in Codelia:** Einsteiger.

**Aufgaben für die Klasse:**

1. Klicke auf „Ausprobieren“. Klicke dann im Simulator auf Taste A. Was passiert?
2. Bei Taste B fehlt noch etwas hinter „dann“. Ergänze ein Bild.
3. Tausche beide Bilder gegen andere.

**Zusatzaufgabe:** Lass etwas Besonderes passieren, wenn du A und B zusammen drückst. Du brauchst dafür den Block „und“ im Bereich „Logik“. Mit der Maus geht das im Simulator nicht, weil du nur eine Taste halten kannst. Am Tablet klappt es vielleicht mit zwei Fingern, am Calliope sicher.

**Erwartetes Ergebnis:** A zeigt „Ja“. Nach der Ergänzung zeigt B ein Bild; im Simulator genügt ein Klick auf die Taste.

**Typische Stolpersteine:**

- „wurde gedrückt“ reagiert einmal, „wird gerade gedrückt“ solange die Taste gehalten wird.
- Taste A und B vertauscht.
- Das Bild gehört in den „wenn“-Block hinter „dann“, nicht darunter.
- Die Zusatzaufgabe (A und B zusammen) lässt sich am Computer im Simulator nicht ausprobieren: Die Maus hält nur eine Taste. Am Tablet geht es wahrscheinlich mit zwei Fingern (nicht geprüft), am Calliope sicher. Sonst genügt es, den Aufbau der Blöcke zu prüfen.

**Lösung:** Lücke: Hinter „dann“ des zweiten „wenn“-Blocks (Taste B) den Block „Zeige Bild“ ergänzen, zum Beispiel mit dem Bild „Nein“. Zusatz: Ein dritter „wenn“-Block mit dem Block „und“ aus dem Bereich „Logik“ als Bedingung; darin zweimal „Taste“ mit „wird gerade gedrückt“, einmal für A und einmal für B; hinter „dann“ ein Bild. Er steht am besten unter den beiden anderen „wenn“-Blöcken: Davor blitzen beim ersten Durchlauf kurz deren Bilder auf (im Simulator gemessen), danach bleibt sein Bild stehen.

**Differenzierung:** Die Zusatzaufgabe führt die Verknüpfung von Bedingungen ein (Logik).

## 4. Zähler (mit Lücke)

**Ziel:** Du benutzt eine Variable, die sich merkt, wie oft du gedrückt hast.

**Voraussetzung:** Programm 3. **Stufe in Codelia:** Einsteiger.

**Aufgaben für die Klasse:**

1. Klicke auf „Ausprobieren“. Drücke mehrmals Taste A. Warte jedes Mal, bis die Zahl durchgelaufen ist. Schau auf die Zahl und auf die Variable „Punkte“ unter dem Simulator.
2. Zähle in 5er-Schritten statt in 1er-Schritten.
3. Bei Taste B fehlt noch etwas: Setze „Punkte“ wieder auf 0.

**Zusatzaufgabe:** Zeige „Gewonnen!“, sobald „Punkte“ 10 erreicht. Den Vergleich dafür findest du im Bereich „Logik“.

**Erwartetes Ergebnis:** Jeder Druck auf A erhöht „Punkte“ um 1, und die neue Zahl läuft über die Matrix. Gezählt wird nur, wenn man wartet, bis die Zahl durchgelaufen ist (siehe Stolpersteine). Die Variable „Punkte“ steht in der Leiste unter dem Simulator; sie erscheint, sobald das Programm gestartet wurde.

**Typische Stolpersteine:**

- „setze Zahl“ und „ändere Zahl“ werden verwechselt: Das eine ersetzt den Wert, das andere zählt etwas dazu.
- Ohne „Zeige Zahl“ sieht man den Wert nicht, nur in der Variablenleiste.
- Die Lücke bei Taste B zeigt nichts an, bis der Block ergänzt ist.
- Die Zahl braucht im Simulator 1,5 bis 2 Sekunden, bis sie über die Matrix gelaufen ist, und das Programm wartet darauf. Drückt man in dieser Zeit mehrmals A, merkt es sich nur einen Druck (gemessen: fünf schnelle Klicks erhöhten „Punkte“ nur auf 2). Das Programm ist in Ordnung; die Klasse soll warten, bis die Zahl durchgelaufen ist. Am Calliope vermutlich ebenso (nicht am Gerät geprüft).

**Lösung:** Lücke: Hinter „dann“ des zweiten „wenn“-Blocks (Taste B) den Block „setze Zahl“ ergänzen: „Punkte“ auf 0 (dazu „Zeige Zahl“ wie bei A, wenn man die 0 sehen soll). 5er-Schritte: Im Block „ändere Zahl“ die 1 durch 5 ersetzen. Zusatz: Ein „wenn“ mit einem Vergleich aus dem Bereich „Logik“ (Punkte = 10) und darin „Zeige Text“ mit dem Text „Gewonnen!“.

**Differenzierung:** Schritt 3 und die Zusatzaufgabe lassen sich unabhängig voneinander lösen.

## 5. Würfel

**Ziel:** Du erzeugst Zufallszahlen und merkst sie dir in einer Variablen.

**Voraussetzung:** Programm 4. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Klicke auf „Ausprobieren“. Zuerst läuft der Text „Schuettle mich“ durch; im Simulator dauert das gut 10 Sekunden. Schüttle dann den Calliope (im Simulator: Knopf „Schütteln“).
2. Mache einen Würfel mit 10 Seiten.
3. Würfle 20-mal und zähle: Wie oft kommt die höchste Zahl? Warte jedes Mal, bis die Zahl durchgelaufen ist.

**Zusatzaufgabe:** Zeige bei einer 6 zusätzlich ein Herz. Du brauchst dafür „wenn“ und einen Vergleich aus dem Bereich „Logik“.

**Erwartetes Ergebnis:** Bei jedem Schütteln erscheint eine Zahl von 1 bis 6, sobald der Text „Schuettle mich“ durchgelaufen ist.

**Typische Stolpersteine:**

- Der Knopf „Schütteln“ erscheint im Simulator nur, wenn das Programm einen Gesten-Block enthält.
- Die obere Grenze zählt mit: 1 bis 6 sind sechs mögliche Werte.
- Beim 20-fachen Würfeln ist eine Verteilung nicht gleichmäßig: guter Anlass für ein Gespräch über Zufall.
- Der Text „Schuettle mich“ läuft im Simulator gut 10 Sekunden. Ein Schütteln in dieser Zeit wird gemerkt, der erste Wurf erscheint aber erst danach. Auch beim Würfeln zählt während einer laufenden Zahl nur ein Schütteln. Am Calliope vermutlich ebenso (nicht am Gerät geprüft). Wem das Warten zu lang ist, der kürzt den Text im Programm.

**Lösung:** Zusatz: Unter „Zeige Zahl“ ein „wenn“ mit einem Vergleich aus dem Bereich „Logik“ („Wurf“ = 6) und hinter „dann“ den Block „Zeige Bild“ mit dem Bild „Herz“.

**Differenzierung:** Schritt 3 kann als Strichliste im Heft oder mit einer eigenen Zählvariablen gelöst werden.

## 6. Nachtlicht (mit Lücke)

**Ziel:** Du entscheidest mit „wenn“ und „sonst“ anhand eines Sensorwerts.

**Voraussetzung:** Programm 3. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Klicke auf „Ausprobieren“. Stelle im Simulator den Regler „Umgebungslicht (%)“ auf dunkel. Was passiert?
2. Im Teil „sonst“ fehlt etwas: Schalte die bunten LEDs aus, wenn es hell ist. Den Block „LEDs aus“ findest du im Bereich „LEDs“.
3. Ändere die Grenze von 30 auf 60.

**Zusatzaufgabe:** Zeige bei Dunkelheit zusätzlich das Bild „Schläft“.

**Erwartetes Ergebnis:** Ist es dunkel (Wert unter 30), leuchten die bunten LEDs weiß; im hellen Fall aus, sobald der „sonst“-Teil ergänzt ist.

**Typische Stolpersteine:**

- Die Lichtstärke geht von 0 (dunkel) bis 100 (hell); im Simulator stellt man sie mit dem Regler „Umgebungslicht (%)“ ein.
- Leuchtende Matrixpunkte verfälschen die Messung. Im Simulator ist das eingebaut; am Calliope vermutlich ebenso, denn die Matrix dient dort als Lichtsensor (am Gerät noch nicht geprüft, ebenso die bunten LEDs).
- Ohne „sonst“-Zweig bleiben die LEDs nach dem Hellwerden an.
- Beim Zusatz bleibt das Bild „Schläft“ stehen, wenn es wieder hell wird, solange hinter „sonst“ nicht „Bildschirm löschen“ steht.

**Lösung:** Lücke: Hinter „sonst“ den Block „LEDs aus“ (Bereich „LEDs“) ergänzen. Zusatz: Hinter „dann“ zusätzlich „Zeige Bild“ mit dem Bild „Schläft“ ergänzen.

**Differenzierung:** Der echte Calliope misst das Licht mit der Matrix; die Messwerte können von denen im Simulator abweichen (nicht am Gerät geprüft).

## 7. Countdown

**Ziel:** Du wiederholst Blöcke mit einer Zählschleife.

**Voraussetzung:** Programme 2 und 4. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Probiere das Programm aus und beobachte die Variable „Sekunde“.
2. Zähle von 10 bis 1.
3. Zähle nur jede zweite Zahl (Schritt 2).

**Zusatzaufgabe:** Spiele nach dem Countdown einen Ton. Den Bereich „Ton“ schaltest du unter „Erweiterungen“ ein.

**Erwartetes Ergebnis:** 5, 4, 3, 2, 1 und danach „Los!“; die Variable „Sekunde“ endet bei 1.

**Typische Stolpersteine:**

- Ist der Start größer als das Ende, zählt Codelia von selbst abwärts; die Schrittweite ist immer eine positive Zahl.
- Auch ohne „Warte“ rast die Schleife nicht durch: „Zeige Zahl“ wartet selbst, bis die Zahl über die Matrix gelaufen ist (im Simulator etwa 1,5 Sekunden je Ziffer).
- Die Variable heißt „Sekunde“, ein Schritt dauert aber etwa 2 Sekunden (gut 1,5 Sekunden Laufschrift plus 500 Millisekunden „Warte“); der Countdown von 5 bis 1 braucht im Simulator rund 10 Sekunden. Für echte Sekunden statt der Zahl ein Bild zeigen und 1000 Millisekunden warten.
- „Los!“ steht hinter der Schleife, nicht darin.

**Lösung:** Schritt 2: Im Block „zähle“ bei „von“ die 5 durch 10 ersetzen. Schritt 3: Bei „mit Schritt“ die 1 durch 2 ersetzen. Zusatz: Den Bereich „Ton“ über „Erweiterungen“ einschalten und nach „Los!“ „Spiele Ton“ ergänzen.

**Differenzierung:** Schnelle können zusätzlich das Warten kürzer machen und bei jedem Wert einen Ton spielen.

## 8. Text und Zahl

**Ziel:** Du unterscheidest Text und Zahl und wandelst zwischen beiden um.

**Voraussetzung:** Programm 4. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Klicke auf „Ausprobieren“. Schau dann auf die drei Variablen unter dem Simulator. Welchen Typ hat jede?
2. Ersetze „Mia“ und das Alter durch deine Angaben.
3. Setze „Eingabe“ auf „abc“ und probiere es aus. Was meldet der Simulator, und warum? Die Meldung kommt erst, wenn beide Sätze über die Matrix gelaufen sind. Das dauert gut 20 Sekunden.

**Zusatzaufgabe:** Rechne dein Alter in Monate um.

**Erwartetes Ergebnis:** Zuerst läuft der Satz Ich bin Mia über die Matrix, dann der Satz Ich bin 14 Jahre alt, zuletzt die Zahl 42. Mit „abc“ stoppt der Simulator, markiert den Block und erklärt, dass „abc“ keine Zahl ist.

**Typische Stolpersteine:**

- Aus dem Text „41“ wird erst mit dem Block „Zahl aus“ eine Zahl, mit der man rechnen kann. Zwei Texte würden nur aneinandergehängt: 41 und 1 ergäben 411.
- Die Variablenleiste zeigt Texte in Anführungszeichen, Zahlen ohne: So erkennt man den Typ.
- Auf der Matrix gehen keine Umlaute im Namen.
- Bis zur Fehlermeldung bei „abc“ vergehen im Simulator gut 20 Sekunden (gemessen: rund 22), weil zuerst beide Sätze über die Matrix laufen. Wer nicht warten möchte, kürzt die Texte.

**Lösung:** Schritt 3 absichtlich zum Scheitern bringen und die Meldung besprechen. Zusatz: „Zeige Zahl“ mit dem Rechenblock füllen: Alter × 12.

**Differenzierung:** Gut geeignet für Partnerarbeit: Eine Person sagt voraus, was angezeigt wird, die andere probiert aus.

## 9. Orakel

**Ziel:** Du speicherst mehrere Werte in einer Liste und greifst über die Position darauf zu.

**Voraussetzung:** Programme 4 und 5. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Klicke auf „Ausprobieren“. Warte, bis der Text „Frag mich“ durchgelaufen ist, und drücke dann A: Der Calliope antwortet zufällig. Warte vor dem nächsten Druck, bis die Antwort durchgelaufen ist.
2. Füge der Liste eine weitere Antwort hinzu. Klicke am Block „erzeuge Liste mit“ auf das Zahnrad und füge ein Feld hinzu. Ziehe aus dem Bereich „Text“ einen Textblock in das neue Feld und schreibe die Antwort hinein. Muss dafür noch etwas anderes im Programm geändert werden?
3. Warum steht im Programm „Länge der Liste“ minus 1? Tipp: Die erste Position in einer Liste ist die 0.

**Zusatzaufgabe:** Zeige zusätzlich die Nummer der Antwort an.

**Erwartetes Ergebnis:** Jeder Druck auf A zeigt eine der Antworten, zufällig ausgewählt, sobald der Text „Frag mich“ durchgelaufen ist.

**Typische Stolpersteine:**

- Die erste Position ist 0; deshalb steht „Länge der Liste“ minus 1 als obere Grenze des Zufalls.
- Neue Antworten fügt man im Block „erzeuge Liste mit“ über das Zahnrad hinzu. Das neue Feld ist zuerst leer: Ein Textblock aus dem Bereich „Text“ muss hineingezogen und beschriftet werden. Der Rest des Programms bleibt unverändert.
- Bleibt das neue Feld leer, steht in der Liste ein leerer Wert: Der Simulator zeigt dann manchmal das Wort None. Am Calliope gibt das vermutlich eine Fehlermeldung (nicht am Gerät geprüft).
- Der Bereich „Listen“ ist am Anfang ausgeblendet; die Lernreihe schaltet ihn beim Öffnen ein.
- Der Text „Frag mich“ braucht im Simulator gut 7 Sekunden, eine Antwort je nach Wort 2 bis 10 Sekunden. Ein Druck auf A in dieser Zeit wird gemerkt, mehrere zählen als einer.

**Lösung:** Schritt 2: Im Block „erzeuge Liste mit“ über das Zahnrad ein Feld ergänzen, einen Textblock hineinziehen und die Antwort eintragen. Das übrige Programm bleibt gleich, weil „Länge der Liste“ von selbst mitwächst. Schritt 3: Gerade weil die Liste bei 0 beginnt. Zusatz: Nach der Antwort „Zeige Zahl“ mit der Variablen „Nummer“; die erste Antwort hat dabei die Nummer 0.

**Differenzierung:** Die Frage in Schritt 2 trennt zwei Dinge: Daten ändern und das Programm ändern. Das ist ein wichtiger Gedanke.

## 10. Funk-Nachrichten

**Ziel:** Du verschickst und empfängst Nachrichten per Funk.

**Voraussetzung:** Programm 3. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Beide Calliope brauchen dieselbe Funkgruppe. Im Simulator hilft der „Funk-Testpartner“. Er steht unten im Simulator, sobald das Programm Funkblöcke hat. Stelle dort dieselbe „Gruppe“ ein wie im Programm.
2. Klicke auf „Ausprobieren“ und drücke A: Die Nachricht geht an alle in der Gruppe.
3. Ändere die Nachricht und wähle eine eigene Gruppe, damit sich nicht alle stören. Stelle sie auch beim „Funk-Testpartner“ ein.

**Zusatzaufgabe:** Schicke mit Taste B eine zweite Nachricht.

**Erwartetes Ergebnis:** A sendet „Hallo!“; ein zweiter Calliope in derselben Gruppe zeigt die Nachricht. Im Simulator erledigt der „Funk-Testpartner“ das Gegenüber.

**Typische Stolpersteine:**

- Beide Geräte brauchen dieselbe Gruppe; in der Klasse bekommt jeder Tisch eine eigene.
- Der „Funk-Testpartner“ steht unten im Simulator, sobald das Programm einen Funkblock enthält. Er startet mit Gruppe 0, das Programm sendet in Gruppe 1: Seine „Gruppe“ muss dieselbe sein, sonst kommt nichts an.
- Nachrichten auf der Matrix: ohne Umlaute.
- Funk braucht zwei Calliope und ist noch nicht am Gerät geprüft.

**Lösung:** Zusatz: Ein zweiter „wenn“-Block für Taste B („wurde gedrückt“) und darin „Sende per Funk“ mit einem anderen Text.

**Differenzierung:** Schnelle bauen ein kleines Frage-Antwort-Spiel mit zwei Nachrichten.

## 11. Eigene Funktion

**Ziel:** Du fasst Blöcke zu einer eigenen Funktion zusammen und rufst sie mehrmals auf.

**Voraussetzung:** Programme 2 und 7. **Stufe in Codelia:** Standard.

**Aufgaben für die Klasse:**

1. Probiere das Programm aus. Der Block „Herzschlag“ steht dreimal unter „Beim Start“, aber nur einmal in der Funktion.
2. Ändere die Wartezeiten in der Funktion. Alle drei Aufrufe verhalten sich dann anders.
3. Ersetze die drei Aufrufe durch eine Schleife. Tipp: Den Block „wiederhole“ findest du im Bereich „Kontrolle“.

**Zusatzaufgabe:** Baue eine zweite Funktion „Aus“, die das Bild löscht und die bunten LEDs ausschaltet.

**Erwartetes Ergebnis:** Dreimal schlägt das Herz: klein, dann groß. Ändert man die Funktion, ändern sich alle drei Schläge.

**Typische Stolpersteine:**

- Eine Definition allein führt nichts aus; erst der Aufruf tut es.
- Benennt man die Funktion um, ziehen die Aufrufe von selbst mit.
- Der Block „wiederhole“ ist ein Endblock, darunter lässt sich nichts anhängen: „Zeige Text“ mit „Los“ muss davor stehen.

**Lösung:** Schritt 3: Zwei der drei Aufrufe löschen und den dritten in einen Block „wiederhole“ (Bereich „Kontrolle“) setzen, mit der Zahl 3; der Block kommt hinter „Zeige Text“. Zusatz: Eine zweite Funktion „Aus“ mit „Bildschirm löschen“ und „LEDs aus“.

**Differenzierung:** Funktionen haben in Codelia keine Eingabewerte: Wer mehr will, baut zwei Funktionen mit anderem Tempo.

## Hinweise für alle Programme

- Texte, die auf der LED-Matrix laufen, ohne Umlaute und ß schreiben: Die Matrix kann sie nicht zeigen.
- Unter dem Simulator zeigt eine Leiste alle Variablen mit Typ und Wert; sie erscheint, sobald das Programm gestartet wurde. Mit „Tempo“ auf „Schritt für Schritt“ und der Schaltfläche „Weiter“ lässt sich jeder Block einzeln ausführen; bei einem Fehler bleibt der betroffene Block markiert.
- Text und Zahlen laufen Spalte für Spalte über die Matrix, und das Programm wartet, bis sie durch sind. Im Simulator braucht eine Ziffer etwa 1,5 Sekunden, ein Satz 7 bis 14 Sekunden. In dieser Zeit merkt sich das Programm höchstens einen Tastendruck oder ein Schütteln: Mehrere schnelle Drücke zählen als einer. Am Calliope vermutlich ebenso (nicht am Gerät geprüft).
- Die Beamer-Ansicht (Symbol in der Kopfleiste) vergrößert Oberfläche und Blöcke für die Projektion.
- Eigene Aufgaben mit eingeschränktem Werkzeugkasten: siehe docs/EINRICHTUNG-LEHRKRAEFTE.md.
