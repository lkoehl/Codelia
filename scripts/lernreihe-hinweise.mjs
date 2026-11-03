// Hinweise für Lehrkräfte zur Lernreihe. Sie stehen absichtlich nicht in der App:
// Lösungen und Stolpersteine gehören nicht in das, was Schülerinnen und Schüler laden.
// Die Texte für die Klasse (Ziel, Schritte, Zusatz) kommen aus src/project/lernreihe.ts;
// daraus und aus dieser Datei entsteht docs/LERNREIHE.md (npm run docs:lernreihe).

export const HINWEISE = {
  'reihe-01-hallo': {
    voraussetzung: 'keine',
    begriffe: ['Programm', 'Block', 'Reihenfolge (Sequenz)'],
    erwartet: 'Der Name läuft über die Matrix, danach erscheint das Herz. Nach dem Tauschen erscheint zuerst das Herz, dann der Text.',
    stolpersteine: [
      'Umlaute und Sonderzeichen im Text: Die Matrix zeigt sie nicht (der Simulator warnt nicht).',
      'Blöcke, die lose neben dem Startblock liegen, werden grau und nicht ausgeführt.',
      '„Ausprobieren“ vergessen: Ohne Klick bleibt der Simulator leer.',
    ],
    loesung: 'Zusatz: Unter den Text einen zweiten Block „Zeige Bild“ hängen.',
    differenzierung: 'Wer langsamer ist, bearbeitet nur die Schritte 1 und 2; schnelle Schülerinnen und Schüler nehmen die Zusatzaufgabe.',
  },
  'reihe-02-herz-blinkt': {
    voraussetzung: 'Programm 1',
    begriffe: ['Endlosschleife („dauerhaft“)', 'Wartezeit in Millisekunden'],
    erwartet: 'Bei 100 ms flimmert das Herz schnell; bei ungleichen Zeiten ist es länger an als aus.',
    stolpersteine: [
      '1000 Millisekunden sind 1 Sekunde.',
      'Ändert man nur eine der beiden Wartezeiten, wirkt das Blinken „schief“: gewollt für Schritt 3.',
      'Ohne „Anzeige löschen“ blinkt nichts, das Herz bleibt stehen.',
    ],
    loesung: 'Zusatz: „Anzeige löschen“ durch ein zweites „Zeige Bild“ ersetzen, zum Beispiel „Kleines Herz“.',
    differenzierung: 'Die Zusatzaufgabe verlangt, einen Block zu ersetzen statt nur Werte zu ändern.',
  },
  'reihe-03-tasten': {
    voraussetzung: 'Programm 2',
    begriffe: ['Verzweigung („wenn“)', 'Bedingung', 'Ereignis „Taste wurde gedrückt“'],
    erwartet: 'A zeigt „Ja“. Nach der Ergänzung zeigt B ein Bild; im Simulator genügt ein Klick auf die Taste.',
    stolpersteine: [
      '„wurde gedrückt“ reagiert einmal, „wird gerade gedrückt“ solange die Taste gehalten wird.',
      'Taste A und B vertauscht.',
      'Das Bild gehört in den „wenn“-Block hinein, nicht darunter.',
    ],
    loesung: 'Lücke: In „wenn Taste B wurde gedrückt“ den Block „Zeige Bild Nein“ ergänzen. Zusatz: „wenn Taste A wird gerade gedrückt und Taste B wird gerade gedrückt“ mit dem Block „und“ aus Logik.',
    differenzierung: 'Die Zusatzaufgabe führt die Verknüpfung von Bedingungen ein (Logik).',
  },
  'reihe-04-zaehler': {
    voraussetzung: 'Programm 3',
    begriffe: ['Variable', 'Wert und Typ (Zahl)', '„setze“ und „ändere um“'],
    erwartet: 'Jeder Druck auf A erhöht die Zahl um 1; die Variable „Punkte“ steht im Feld unter dem Simulator.',
    stolpersteine: [
      '„setze auf“ und „ändere um“ werden verwechselt.',
      'Ohne „Zeige Zahl“ sieht man den Wert nicht, nur in der Variablenleiste.',
      'Die Lücke bei Taste B zeigt nichts an, bis der Block ergänzt ist.',
    ],
    loesung: 'Lücke: In „wenn Taste B“ den Block „setze Zahl Punkte auf 0“ ergänzen (dazu „Zeige Zahl“ wie bei A). 5er-Schritte: „ändere Zahl Punkte um 5“. Zusatz: „wenn Punkte = 10“ mit Vergleich aus Logik, darin „Zeige Text Gewonnen!“.',
    differenzierung: 'Schritt 3 und die Zusatzaufgabe lassen sich unabhängig voneinander lösen.',
  },
  'reihe-05-wuerfel': {
    voraussetzung: 'Programm 4',
    begriffe: ['Zufallszahl', 'Wertebereich (von … bis, beide eingeschlossen)', 'Geste „geschüttelt“'],
    erwartet: 'Bei jedem Schütteln erscheint eine Zahl von 1 bis 6.',
    stolpersteine: [
      'Der Knopf „Schütteln“ erscheint im Simulator nur, wenn das Programm einen Gesten-Block enthält.',
      'Die obere Grenze zählt mit: 1 bis 6 sind sechs mögliche Werte.',
      'Beim 20-fachen Würfeln ist eine Verteilung nicht gleichmäßig: guter Anlass für ein Gespräch über Zufall.',
    ],
    loesung: 'Zusatz: Nach „Zeige Zahl“ ein „wenn Wurf = 6“ mit „Zeige Bild Herz“.',
    differenzierung: 'Schritt 3 kann als Strichliste im Heft oder mit einer eigenen Zählvariablen gelöst werden.',
  },
  'reihe-06-nachtlicht': {
    voraussetzung: 'Programm 3',
    begriffe: ['Sensorwert', 'Schwellenwert', 'Alternative („wenn … sonst“)'],
    erwartet: 'Ist es dunkel (Wert unter 30), leuchten die bunten LEDs weiß; im hellen Fall aus, sobald der „sonst“-Teil ergänzt ist.',
    stolpersteine: [
      'Die Lichtstärke geht von 0 (dunkel) bis 100 (hell); im Simulator stellt man sie mit dem Regler „Licht“ ein.',
      'Leuchtende Matrixpunkte verfälschen die Messung (wie am echten Gerät).',
      'Ohne „sonst“-Zweig bleiben die LEDs nach dem Hellwerden an.',
    ],
    loesung: 'Lücke: Im Teil „sonst“ den Block „Alle LEDs aus“ ergänzen. Zusatz: Im „wenn“-Teil „Zeige Bild Schläft“ ergänzen.',
    differenzierung: 'Der echte Calliope misst das Licht mit der Matrix; Messwerte weichen von denen im Simulator ab.',
  },
  'reihe-07-countdown': {
    voraussetzung: 'Programme 2 und 4',
    begriffe: ['Zählschleife (von, bis, Schritt)', 'Schleifenvariable', 'Abwärtszählen'],
    erwartet: '5, 4, 3, 2, 1 und danach „Los!“; die Variable „Sekunde“ endet bei 1.',
    stolpersteine: [
      'Ist der Start größer als das Ende, zählt Codelia von selbst abwärts; die Schrittweite ist immer eine positive Zahl.',
      'Die Schleife darf auch eine Zahl zeigen, ohne zu warten: Dann rast sie durch. Deshalb steht „warte“ im Rumpf.',
      '„Los!“ steht hinter der Schleife, nicht darin.',
    ],
    loesung: 'Schritt 2: „zähle Sekunde von 10 bis 1“. Schritt 3: „mit Schritt 2“. Zusatz: Den Bereich „Ton“ über „Erweiterungen“ einschalten und nach „Los!“ „Spiele Ton“ ergänzen.',
    differenzierung: 'Schnelle können zusätzlich das Warten kürzer machen und bei jedem Wert einen Ton spielen.',
  },
  'reihe-08-text-zahl': {
    voraussetzung: 'Programm 4',
    begriffe: ['Datentypen Text und Zahl', 'Text verbinden', 'Umwandlung (Zahl aus Text)', 'Fehlermeldung lesen'],
    erwartet: 'Zuerst „Ich bin Mia“, dann „Ich bin 14 Jahre alt“, zuletzt 42. Mit „abc“ stoppt der Simulator, markiert den Block und erklärt, dass „abc“ keine Zahl ist.',
    stolpersteine: [
      '„41“ plus 1 ist nicht „411“: Erst „Zahl aus Text“ macht daraus eine Zahl.',
      'Texte stehen in Anführungszeichen, Zahlen nicht; die Variablenleiste zeigt Text mit „…“.',
      'Auf der Matrix gehen keine Umlaute im Namen.',
    ],
    loesung: 'Schritt 3 absichtlich zum Scheitern bringen und die Meldung besprechen. Zusatz: „Zeige Zahl Alter × 12“ mit dem Rechenblock.',
    differenzierung: 'Gut geeignet für Partnerarbeit: Eine Person sagt voraus, was angezeigt wird, die andere probiert aus.',
  },
  'reihe-09-orakel': {
    voraussetzung: 'Programme 4 und 5',
    begriffe: ['Liste', 'Position (Index, beginnt bei 0)', 'Länge einer Liste'],
    erwartet: 'Jeder Druck auf A zeigt eine der Antworten, zufällig ausgewählt.',
    stolpersteine: [
      'Die erste Position ist 0; deshalb steht „Länge − 1“ als obere Grenze des Zufalls.',
      'Neue Antworten fügt man im Block „Liste mit …“ über das Zahnrad hinzu; der Rest des Programms bleibt unverändert.',
      'Der Bereich „Listen“ ist am Anfang ausgeblendet; die Lernreihe schaltet ihn beim Öffnen ein.',
    ],
    loesung: 'Schritt 2: Im Listenblock über das Zahnrad ein Feld ergänzen und einen Text eintragen. Schritt 3: Gerade weil die Liste bei 0 beginnt. Zusatz: „Zeige Zahl Nummer“ nach der Antwort.',
    differenzierung: 'Die Frage in Schritt 2 trennt „Daten ändern“ von „Programm ändern“: ein wichtiger Gedanke.',
  },
  'reihe-10-funk': {
    voraussetzung: 'Programm 3',
    begriffe: ['Funkgruppe', 'Nachricht senden und empfangen'],
    erwartet: 'A sendet „Hallo!“; ein zweiter Calliope in derselben Gruppe zeigt die Nachricht. Im Simulator erledigt der Funk-Testpartner das Gegenüber.',
    stolpersteine: [
      'Beide Geräte brauchen dieselbe Gruppe; in der Klasse bekommt jeder Tisch eine eigene.',
      'Der Funk-Testpartner sitzt im Simulator unter „Funk“ und braucht dieselbe Gruppe wie das Programm.',
      'Nachrichten auf der Matrix: ohne Umlaute.',
    ],
    loesung: 'Zusatz: Ein zweites „wenn Taste B wurde gedrückt“ mit „Funk sende Text …“.',
    differenzierung: 'Schnelle bauen ein kleines Frage-Antwort-Spiel mit zwei Nachrichten.',
  },
  'reihe-11-funktion': {
    voraussetzung: 'Programme 2 und 7',
    begriffe: ['Funktion', 'Definition und Aufruf', 'Wiederverwendung'],
    erwartet: 'Dreimal schlägt das Herz: klein, dann groß. Ändert man die Funktion, ändern sich alle drei Schläge.',
    stolpersteine: [
      'Eine Definition allein führt nichts aus; erst der Aufruf tut es.',
      'Benennt man die Funktion um, ziehen die Aufrufe von selbst mit.',
      'Die Schleife „wiederhole … mal“ ist ein Endblock: „Los“ muss vor ihr stehen.',
    ],
    loesung: 'Schritt 3: Die drei Aufrufe löschen und „wiederhole 3 mal“ mit einem Aufruf darin einsetzen. Zusatz: Zweite Funktion „Aus“ mit „Anzeige löschen“ und „Alle LEDs aus“.',
    differenzierung: 'Funktionen haben in Codelia keine Eingabewerte: Wer mehr will, baut zwei Funktionen mit anderem Tempo.',
  },
};
