// Hinweise für Lehrkräfte zur Lernreihe. Sie stehen absichtlich nicht in der App:
// Lösungen und Stolpersteine gehören nicht in das, was Schülerinnen und Schüler laden.
// Die Texte für die Klasse (Ziel, Schritte, Zusatz) kommen aus src/project/lernreihe.ts;
// daraus und aus dieser Datei entsteht docs/LERNREIHE.md (npm run docs:lernreihe).
//
// Namen in „…“ müssen genau so auf dem Bildschirm stehen (Blöcke, Bereiche, Schaltflächen, Namen aus dem
// Programm); scripts/textcheck.mjs prüft das. Zeiten und Verhalten sind im Simulator gemessen; was am
// Calliope nur vermutet ist, steht als vermutet da.

export const HINWEISE = {
  'reihe-01-hallo': {
    voraussetzung: 'keine',
    begriffe: ['Programm', 'Block', 'Reihenfolge (Sequenz)'],
    erwartet: 'Der Name läuft über die Matrix, danach bleibt das Herz stehen. Nach dem Tauschen ist das Herz nicht zu sehen: Der Text überschreibt es sofort, und am Ende ist die Matrix leer (im Simulator so gemessen, am Calliope vermutlich ebenso, nicht am Gerät geprüft). Sichtbar wird das Herz mit „Tempo“ auf „Schritt für Schritt“: Nach dem ersten Klick auf „Weiter“ steht es da, bis der nächste Block läuft.',
    stolpersteine: [
      'Umlaute und Sonderzeichen im Text: Die Matrix zeigt sie nicht (der Simulator warnt nicht).',
      'Blöcke, die lose neben dem Startblock liegen, werden grau und nicht ausgeführt.',
      '„Ausprobieren“ vergessen: Ohne Klick bleibt der Simulator leer.',
      'Zwei Bilder direkt hintereinander: Das zweite überschreibt das erste sofort, man sieht nur eines. Dazwischen braucht es den Block „Warte“.',
    ],
    loesung: 'Zusatz: Unter „Zeige Bild“ einen Block „Warte“ (zum Beispiel 1000 Millisekunden) und darunter einen zweiten „Zeige Bild“ hängen. Ohne „Warte“ bleibt nur das zweite Bild zu sehen.',
    differenzierung: 'Wer langsamer ist, bearbeitet nur die Schritte 1 und 2; schnelle Schülerinnen und Schüler nehmen die Zusatzaufgabe.',
  },
  'reihe-02-herz-blinkt': {
    voraussetzung: 'Programm 1',
    begriffe: ['Endlosschleife („Wiederhole endlos“)', 'Wartezeit in Millisekunden'],
    erwartet: 'Bei 100 ms flimmert das Herz schnell; bei ungleichen Zeiten ist es länger an als aus.',
    stolpersteine: [
      '1000 Millisekunden sind 1 Sekunde.',
      'Ändert man nur eine der beiden Wartezeiten, wirkt das Blinken schief: gewollt für Schritt 3.',
      'Ohne „Bildschirm löschen“ blinkt nichts, das Herz bleibt stehen.',
    ],
    loesung: 'Zusatz: „Bildschirm löschen“ durch ein zweites „Zeige Bild“ ersetzen, zum Beispiel mit dem Bild „Kleines Herz“.',
    differenzierung: 'Die Zusatzaufgabe verlangt, einen Block zu ersetzen statt nur Werte zu ändern.',
  },
  'reihe-03-tasten': {
    voraussetzung: 'Programm 2',
    begriffe: ['Verzweigung („wenn“)', 'Bedingung', 'Taste „wurde gedrückt“'],
    erwartet: 'A zeigt „Ja“. Nach der Ergänzung zeigt B ein Bild; im Simulator genügt ein Klick auf die Taste.',
    stolpersteine: [
      '„wurde gedrückt“ reagiert einmal, „wird gerade gedrückt“ solange die Taste gehalten wird.',
      'Taste A und B vertauscht.',
      'Das Bild gehört in den „wenn“-Block hinter „dann“, nicht darunter.',
      'Die Zusatzaufgabe (A und B zusammen) lässt sich am Computer im Simulator nicht ausprobieren: Die Maus hält nur eine Taste. Am Tablet geht es wahrscheinlich mit zwei Fingern (nicht geprüft), am Calliope sicher. Sonst genügt es, den Aufbau der Blöcke zu prüfen.',
    ],
    loesung: 'Lücke: Hinter „dann“ des zweiten „wenn“-Blocks (Taste B) den Block „Zeige Bild“ ergänzen, zum Beispiel mit dem Bild „Nein“. Zusatz: Ein dritter „wenn“-Block mit dem Block „und“ aus dem Bereich „Logik“ als Bedingung; darin zweimal „Taste“ mit „wird gerade gedrückt“, einmal für A und einmal für B; hinter „dann“ ein Bild. Er steht am besten unter den beiden anderen „wenn“-Blöcken: Davor blitzen beim ersten Durchlauf kurz deren Bilder auf (im Simulator gemessen), danach bleibt sein Bild stehen.',
    differenzierung: 'Die Zusatzaufgabe führt die Verknüpfung von Bedingungen ein (Logik).',
  },
  'reihe-04-zaehler': {
    voraussetzung: 'Programm 3',
    begriffe: ['Variable', 'Wert und Typ (Zahl)', '„setze Zahl“ und „ändere Zahl“'],
    erwartet: 'Jeder Druck auf A erhöht „Punkte“ um 1, und die neue Zahl läuft über die Matrix. Gezählt wird nur, wenn man wartet, bis die Zahl durchgelaufen ist (siehe Stolpersteine). Die Variable „Punkte“ steht in der Leiste unter dem Simulator; sie erscheint, sobald das Programm gestartet wurde.',
    stolpersteine: [
      '„setze Zahl“ und „ändere Zahl“ werden verwechselt: Das eine ersetzt den Wert, das andere zählt etwas dazu.',
      'Ohne „Zeige Zahl“ sieht man den Wert nicht, nur in der Variablenleiste.',
      'Die Lücke bei Taste B zeigt nichts an, bis der Block ergänzt ist.',
      'Die Zahl braucht im Simulator 1,5 bis 2 Sekunden, bis sie über die Matrix gelaufen ist, und das Programm wartet darauf. Drückt man in dieser Zeit mehrmals A, merkt es sich nur einen Druck (gemessen: fünf schnelle Klicks erhöhten „Punkte“ nur auf 2). Das Programm ist in Ordnung; die Klasse soll warten, bis die Zahl durchgelaufen ist. Am Calliope vermutlich ebenso (nicht am Gerät geprüft).',
    ],
    loesung: 'Lücke: Hinter „dann“ des zweiten „wenn“-Blocks (Taste B) den Block „setze Zahl“ ergänzen: „Punkte“ auf 0 (dazu „Zeige Zahl“ wie bei A, wenn man die 0 sehen soll). 5er-Schritte: Im Block „ändere Zahl“ die 1 durch 5 ersetzen. Zusatz: Ein „wenn“ mit einem Vergleich aus dem Bereich „Logik“ (Punkte = 10) und darin „Zeige Text“ mit dem Text „Gewonnen!“.',
    differenzierung: 'Schritt 3 und die Zusatzaufgabe lassen sich unabhängig voneinander lösen.',
  },
  'reihe-05-wuerfel': {
    voraussetzung: 'Programm 4',
    begriffe: ['Zufallszahl', 'Wertebereich (von … bis, beide eingeschlossen)', 'Geste „geschüttelt“'],
    erwartet: 'Bei jedem Schütteln erscheint eine Zahl von 1 bis 6, sobald der Text „Schuettle mich“ durchgelaufen ist.',
    stolpersteine: [
      'Der Knopf „Schütteln“ erscheint im Simulator nur, wenn das Programm einen Gesten-Block enthält.',
      'Die obere Grenze zählt mit: 1 bis 6 sind sechs mögliche Werte.',
      'Beim 20-fachen Würfeln ist eine Verteilung nicht gleichmäßig: guter Anlass für ein Gespräch über Zufall.',
      'Der Text „Schuettle mich“ läuft im Simulator gut 10 Sekunden. Ein Schütteln in dieser Zeit wird gemerkt, der erste Wurf erscheint aber erst danach. Auch beim Würfeln zählt während einer laufenden Zahl nur ein Schütteln. Am Calliope vermutlich ebenso (nicht am Gerät geprüft). Wem das Warten zu lang ist, der kürzt den Text im Programm.',
    ],
    loesung: 'Zusatz: Unter „Zeige Zahl“ ein „wenn“ mit einem Vergleich aus dem Bereich „Logik“ („Wurf“ = 6) und hinter „dann“ den Block „Zeige Bild“ mit dem Bild „Herz“.',
    differenzierung: 'Schritt 3 kann als Strichliste im Heft oder mit einer eigenen Zählvariablen gelöst werden.',
  },
  'reihe-06-nachtlicht': {
    voraussetzung: 'Programm 3',
    begriffe: ['Sensorwert', 'Schwellenwert', 'Alternative („wenn“ und „sonst“)'],
    erwartet: 'Ist es dunkel (Wert unter 30), leuchten die bunten LEDs weiß; im hellen Fall aus, sobald der „sonst“-Teil ergänzt ist.',
    stolpersteine: [
      'Die Lichtstärke geht von 0 (dunkel) bis 100 (hell); im Simulator stellt man sie mit dem Regler „Umgebungslicht (%)“ ein.',
      'Leuchtende Matrixpunkte verfälschen die Messung. Im Simulator ist das eingebaut; am Calliope vermutlich ebenso, denn die Matrix dient dort als Lichtsensor (am Gerät noch nicht geprüft, ebenso die bunten LEDs).',
      'Ohne „sonst“-Zweig bleiben die LEDs nach dem Hellwerden an.',
      'Beim Zusatz bleibt das Bild „Schläft“ stehen, wenn es wieder hell wird, solange hinter „sonst“ nicht „Bildschirm löschen“ steht.',
    ],
    loesung: 'Lücke: Hinter „sonst“ den Block „LEDs aus“ (Bereich „LEDs“) ergänzen. Zusatz: Hinter „dann“ zusätzlich „Zeige Bild“ mit dem Bild „Schläft“ ergänzen.',
    differenzierung: 'Der echte Calliope misst das Licht mit der Matrix; die Messwerte können von denen im Simulator abweichen (nicht am Gerät geprüft).',
  },
  'reihe-07-countdown': {
    voraussetzung: 'Programme 2 und 4',
    begriffe: ['Zählschleife (von, bis, Schritt)', 'Schleifenvariable', 'Abwärtszählen'],
    erwartet: '5, 4, 3, 2, 1 und danach „Los!“; die Variable „Sekunde“ endet bei 1.',
    stolpersteine: [
      'Ist der Start größer als das Ende, zählt Codelia von selbst abwärts; die Schrittweite ist immer eine positive Zahl.',
      'Auch ohne „Warte“ rast die Schleife nicht durch: „Zeige Zahl“ wartet selbst, bis die Zahl über die Matrix gelaufen ist (im Simulator etwa 1,5 Sekunden je Ziffer).',
      'Die Variable heißt „Sekunde“, ein Schritt dauert aber etwa 2 Sekunden (gut 1,5 Sekunden Laufschrift plus 500 Millisekunden „Warte“); der Countdown von 5 bis 1 braucht im Simulator rund 10 Sekunden. Für echte Sekunden statt der Zahl ein Bild zeigen und 1000 Millisekunden warten.',
      '„Los!“ steht hinter der Schleife, nicht darin.',
    ],
    loesung: 'Schritt 2: Im Block „zähle“ bei „von“ die 5 durch 10 ersetzen. Schritt 3: Bei „mit Schritt“ die 1 durch 2 ersetzen. Zusatz: Den Bereich „Ton“ über „Erweiterungen“ einschalten und nach „Los!“ „Spiele Ton“ ergänzen.',
    differenzierung: 'Schnelle können zusätzlich das Warten kürzer machen und bei jedem Wert einen Ton spielen.',
  },
  'reihe-08-text-zahl': {
    voraussetzung: 'Programm 4',
    begriffe: ['Datentypen Text und Zahl', 'Text verbinden', 'Umwandlung (Zahl aus Text)', 'Fehlermeldung lesen'],
    erwartet: 'Zuerst läuft der Satz Ich bin Mia über die Matrix, dann der Satz Ich bin 14 Jahre alt, zuletzt die Zahl 42. Mit „abc“ stoppt der Simulator, markiert den Block und erklärt, dass „abc“ keine Zahl ist.',
    stolpersteine: [
      'Aus dem Text „41“ wird erst mit dem Block „Zahl aus“ eine Zahl, mit der man rechnen kann. Zwei Texte würden nur aneinandergehängt: 41 und 1 ergäben 411.',
      'Die Variablenleiste zeigt Texte in Anführungszeichen, Zahlen ohne: So erkennt man den Typ.',
      'Auf der Matrix gehen keine Umlaute im Namen.',
      'Bis zur Fehlermeldung bei „abc“ vergehen im Simulator gut 20 Sekunden (gemessen: rund 22), weil zuerst beide Sätze über die Matrix laufen. Wer nicht warten möchte, kürzt die Texte.',
    ],
    loesung: 'Schritt 3 absichtlich zum Scheitern bringen und die Meldung besprechen. Zusatz: „Zeige Zahl“ mit dem Rechenblock füllen: Alter × 12.',
    differenzierung: 'Gut geeignet für Partnerarbeit: Eine Person sagt voraus, was angezeigt wird, die andere probiert aus.',
  },
  'reihe-09-orakel': {
    voraussetzung: 'Programme 4 und 5',
    begriffe: ['Liste', 'Position (Index, beginnt bei 0)', 'Länge einer Liste'],
    erwartet: 'Jeder Druck auf A zeigt eine der Antworten, zufällig ausgewählt, sobald der Text „Frag mich“ durchgelaufen ist.',
    stolpersteine: [
      'Die erste Position ist 0; deshalb steht „Länge der Liste“ minus 1 als obere Grenze des Zufalls.',
      'Neue Antworten fügt man im Block „erzeuge Liste mit“ über das Zahnrad hinzu. Das neue Feld ist zuerst leer: Ein Textblock aus dem Bereich „Text“ muss hineingezogen und beschriftet werden. Der Rest des Programms bleibt unverändert.',
      'Bleibt das neue Feld leer, steht in der Liste ein leerer Wert: Der Simulator zeigt dann manchmal das Wort None. Am Calliope gibt das vermutlich eine Fehlermeldung (nicht am Gerät geprüft).',
      'Der Bereich „Listen“ ist am Anfang ausgeblendet; die Lernreihe schaltet ihn beim Öffnen ein.',
      'Der Text „Frag mich“ braucht im Simulator gut 7 Sekunden, eine Antwort je nach Wort 2 bis 10 Sekunden. Ein Druck auf A in dieser Zeit wird gemerkt, mehrere zählen als einer.',
    ],
    loesung: 'Schritt 2: Im Block „erzeuge Liste mit“ über das Zahnrad ein Feld ergänzen, einen Textblock hineinziehen und die Antwort eintragen. Das übrige Programm bleibt gleich, weil „Länge der Liste“ von selbst mitwächst. Schritt 3: Gerade weil die Liste bei 0 beginnt. Zusatz: Nach der Antwort „Zeige Zahl“ mit der Variablen „Nummer“; die erste Antwort hat dabei die Nummer 0.',
    differenzierung: 'Die Frage in Schritt 2 trennt zwei Dinge: Daten ändern und das Programm ändern. Das ist ein wichtiger Gedanke.',
  },
  'reihe-10-funk': {
    voraussetzung: 'Programm 3',
    begriffe: ['Funkgruppe', 'Nachricht senden und empfangen'],
    erwartet: 'A sendet „Hallo!“; ein zweiter Calliope in derselben Gruppe zeigt die Nachricht. Im Simulator erledigt der „Funk-Testpartner“ das Gegenüber.',
    stolpersteine: [
      'Beide Geräte brauchen dieselbe Gruppe; in der Klasse bekommt jeder Tisch eine eigene.',
      'Der „Funk-Testpartner“ steht unten im Simulator, sobald das Programm einen Funkblock enthält. Er startet mit Gruppe 0, das Programm sendet in Gruppe 1: Seine „Gruppe“ muss dieselbe sein, sonst kommt nichts an.',
      'Nachrichten auf der Matrix: ohne Umlaute.',
      'Funk braucht zwei Calliope und ist noch nicht am Gerät geprüft.',
    ],
    loesung: 'Zusatz: Ein zweiter „wenn“-Block für Taste B („wurde gedrückt“) und darin „Sende per Funk“ mit einem anderen Text.',
    differenzierung: 'Schnelle bauen ein kleines Frage-Antwort-Spiel mit zwei Nachrichten.',
  },
  'reihe-11-funktion': {
    voraussetzung: 'Programme 2 und 7',
    begriffe: ['Funktion', 'Definition und Aufruf', 'Wiederverwendung'],
    erwartet: 'Dreimal schlägt das Herz: klein, dann groß. Ändert man die Funktion, ändern sich alle drei Schläge.',
    stolpersteine: [
      'Eine Definition allein führt nichts aus; erst der Aufruf tut es.',
      'Benennt man die Funktion um, ziehen die Aufrufe von selbst mit.',
      'Der Block „wiederhole“ ist ein Endblock, darunter lässt sich nichts anhängen: „Zeige Text“ mit „Los“ muss davor stehen.',
    ],
    loesung: 'Schritt 3: Zwei der drei Aufrufe löschen und den dritten in einen Block „wiederhole“ (Bereich „Kontrolle“) setzen, mit der Zahl 3; der Block kommt hinter „Zeige Text“. Zusatz: Eine zweite Funktion „Aus“ mit „Bildschirm löschen“ und „LEDs aus“.',
    differenzierung: 'Funktionen haben in Codelia keine Eingabewerte: Wer mehr will, baut zwei Funktionen mit anderem Tempo.',
  },
};
