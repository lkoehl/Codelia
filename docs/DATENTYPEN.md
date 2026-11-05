# Datentypen in Codelia

Ein Typ gehört zur Variablen und zeigt sich an ihrer Farbe und Form im Block. Blockly lässt
nur zusammenpassende Blöcke zusammenstecken, falsche Typen gehen also gar nicht erst.

| Typ (im Fenster) | Blockly-Prüfung | Python auf dem Board | Simulator (JavaScript) | Startwert |
|---|---|---|---|---|
| Zahl | `Number` | `int` oder `float`, wie Python es entscheidet | `number` | 0 |
| Text | `String` | `str` | `string` | leer |
| Wahrheitswert | `Boolean` | `True` / `False` | `true` / `false` | falsch |
| Farbe | `Colour` | Tripel `(r, g, b)` | `'#rrggbb'` oder `[r, g, b]` | rot |
| Liste | `Array` | `list` | `Array` | leer |

## Regeln, die auf Board und im Simulator gleich sind

- **Zahl zu Text:** ganze Zahlen ohne `.0` (`6 / 2` zeigt „3“), sonst auf vier Stellen gerundet
  (`1 / 3` zeigt „0.3333“). Auf dem Board übernimmt das die Hilfsfunktion `text_von()`, im
  Simulator `machine.text()`. Beide stehen in `scripts/regressioncheck.mjs` nebeneinander.
- **Ganze Zahlen:** Wartezeit, Pixel, Listenposition, Funkgruppe, Tonhöhe, Servowinkel, Pin-Wert,
  die Anzahl von Wiederholungen und die Grenzen der Zufallszahl schneiden Nachkommastellen ab
  (`int()`), wie Python es täte. Das Board würde dort sonst mit einem Fehler abbrechen. Steckt dort
  ein Text aus einer Liste, muss er eine ganze Zahl sein (`"12"` geht, `"1.5"`, `"0x1"`, `"1e0"` und
  leerer Text nicht); „nan“, unendlich und eine Variable ohne Wert sind ein Fehler, auf dem Board und
  im Simulator.
- **Zufallszahl:** „Ganzzahlige Zufallszahl zwischen a und b“ schneidet beide Grenzen ab und tauscht
  sie, wenn a größer als b ist (5 und 3 geben eine Zahl von 3 bis 5; 12 ÷ 2 ist als Grenze 6, nicht
  ein Fehler). Auf dem Board übernimmt das die Hilfsfunktion `zufall()` im Programm, im Simulator
  `zufallszahl()` in `values.ts`. Pythons `random.randint` allein bricht bei vertauschten Grenzen und
  bei Kommazahlen ab (in CPython belegt, auf dem Board nicht am Gerät geprüft). Die Hilfsfunktion
  `zufall()` ist ebenfalls nicht am Gerät geprüft.
- **Text zu Zahl:** `Zahl aus Text` versteht „42“, „3.5“ und „1_000“ (Unterstriche zwischen Ziffern).
  Alles andere ist ein Fehler („…ist keine Zahl“), auf dem Board und im Simulator.
- **Vergleiche:** Zahlen und Wahrheitswerte zählen nach Wert (`wahr = 1`), Texte nach Zeichen, Listen
  Element für Element (`[1, 2] = [1, 2]` ist wahr, `[10] < [9]` falsch). Zahl und Text sind nie gleich und
  lassen sich nicht der Größe nach vergleichen: Das ist auf dem Board ein Fehler, im Simulator ein
  deutscher Satz („Eine Zahl und ein Text lassen sich nicht der Größe nach vergleichen.“).
- **Leeres Feld in „erzeuge Liste mit“:** Ein Feld, das über das Zahnrad dazukommt und leer bleibt, wird zur
  Zahl 0, oder zu einem leeren Text, wenn mindestens ein anderes Feld erkennbar ein Text ist (ein Textblock,
  eine Textvariable, „Text verbinden“). Bei Blöcken ohne festen Typ, etwa einem Listenelement, bleibt es bei 0.
  Das gilt auf dem Board und im Simulator gleich (`src/blocks/leereFelder.ts`); ohne diese Regel stünde dort
  `None` und im Simulator `null`.
- **Namen:** Heißt eine Variable oder eigene Funktion wie eine Hilfsfunktion des Programms (`runde`, `zaehle`,
  `text_von` …), hängt der Python-Text eine Zahl an (`runde2`), damit die Hilfe nicht überdeckt wird und das
  Programm am Board nicht abbricht. Die Namen stehen an einer Stelle (`HILFSNAMEN` in `src/blocks/namen.ts`).
- **Fehlende Werte:** Eine Variable, die noch keinen Wert hat (ein Startwert liest sie vor ihrer
  Deklaration), ist beim Rechnen, Vergleichen, Warten, als Farbe und in „zeige Text“ ein Fehler. Der
  Simulator sagt „Eine Variable hat noch keinen Wert“, statt mit „NaN“ weiterzulaufen. Bei einer Liste
  ohne Wert gilt dasselbe für „Länge“ und „hinzufügen“; „ist leer“ ist dort wahr und das Programm läuft
  weiter, wie `not None` auf dem Board.
- **Rest und Runden:** „Rest von a ÷ b“ hat das Vorzeichen des Teilers (−7 Rest 3 ist 2), Teilen durch 0
  ist ein Fehler. „Runden“ rundet wie in der Schule (2,5 wird 3, −2,5 wird −3), nicht wie Pythons
  `round()` zur geraden Zahl; „aufrunden“ und „abrunden“ gehen zur nächsten ganzen Zahl nach oben und
  unten. Das Ergebnis ist eine ganze Zahl. Auf dem Board sind es die Hilfsfunktionen `runde()`,
  `aufrunden()` und `abrunden()` im Programm, im Simulator `rest()` und `runden()` in `values.ts`.
- **Taste A+B:** gilt nur, wenn beide Tasten zugleich gedrückt sind. „Wurde gedrückt“ fragt beide
  Tasten ab (auf dem Board mit `&` statt `and`), damit keine Taste für später stehen bleibt. Das
  `bool(…)` darum macht sicher einen Wahrheitswert daraus: `&` zweier Wahrheitswerte ergibt in
  MicroPython vermutlich die Zahl 0 oder 1, als Text „1“ statt „True“ (nicht am Gerät geprüft).
- **Funk** sendet nur Text, höchstens 29 Bytes (Umlaute zählen doppelt); der Rest wird abgeschnitten,
  laut Firmware-Quelltext (`drv_radio.c`), am Gerät nicht geprüft.
- **Listen als Text:** Texte mit Anführungszeichen wie in Python (`['a']`, bei einem Apostroph `["it's"]`,
  Backslash verdoppelt), Kommazahlen mit bis zu sieben Stellen und Exponent ab 1e-5 (`0.3333333`, `5e-05`).
- **Zahl zu Text:** der Block `Text aus Zahl` ruft dieselbe Regel auf. `Text verbinden` benutzt sie
  für jeden Teil, der kein Textblock ist.
- **Farbe:** `colour_picker` erzeugt auf dem Board das Tripel `(r, g, b)`. So kann eine Farbe in
  einer Variablen liegen und trotzdem an die LEDs gehen.
- **Variablennamen:** siehe `src/blocks/namen.ts`. Reservierte Namen bekommen eine Zahl angehängt,
  Umlaute werden umgeschrieben (`Größe` wird `Groesse`).

## Wo eine Änderung hingehört

- Neuer Typ: `src/blocks/typBloecke.ts` (Blöcke), `typedVariables.ts` (Felder), `declarations.ts`
  (Deklaration, Startwert), beide Generatoren, `VARIABLEN_ABSCHNITTE` in `src/editor/kategorien.ts`, danach in
  `scripts/blockcheck.mjs` und einen Laufzeitfall in `scripts/regressioncheck.mjs`.
- Noch nicht umgesetzt: den Typ einer vorhandenen Variablen ändern (heute: neue Variable anlegen).

## Bekannte Abweichungen zwischen Board und Simulator

- Das Board rechnet mit 32-Bit-Kommazahlen und zeigt etwa sieben Stellen; der Simulator rechnet
  genauer. Beim Runden auf vier Stellen gewinnt bei genau halber Stelle die gerade Ziffer
  (0,03125 zeigt „0.0312“), auf dem Board und im Simulator. Zahlen, die nur im Dezimalen auf der Mitte
  liegen (2,00005 oder 0,00005), entscheidet die Binärdarstellung: Board (32 Bit), CPython und Simulator
  (64 Bit) können verschieden runden. Der Zufallsprüfer (`npm run check:fuzz`) führt solche Fälle als
  „hingenommen“.
- Ganze Zahlen über 9 · 10¹⁵ rechnet das Board beliebig genau, der Simulator mit 64-Bit-Kommazahlen:
  Die letzten Stellen stimmen dann nicht mehr. Ab 1e21 schreibt JavaScript Zahlen mit Exponent
  (8.1e+21), Python ausgeschrieben.
- Kommazahlen in Listen schreibt das Board mit bis zu sieben Stellen, ab 1e-5 mit Exponent und ganze
  Kommazahlen als `1.0`. Der Simulator schreibt sieben Stellen und den Exponenten, aber `1` statt `1.0`
  (JavaScript kennt den Unterschied nicht). Eine Kommazahl, die als Listenelement in einem Texteingang
  steckt (zeige Text), zeigt das Board mit bis zu sieben Stellen, der Simulator mit vier.
- Eine ganzzahlige Kommazahl, die als Listenelement in einem Texteingang steckt (zeige Text), zeigt das
  Board mit „.0“ („2.0“), der Simulator ohne („2“): JavaScript kennt den Unterschied nicht. Beispiel:
  `zeige Text` mit dem ersten Element der Liste `[4 / 2]`. Richtig gebaut: die Zahl zuerst mit „Text
  aus Zahl“ umwandeln; das zeigt auf beiden Seiten „2“. Der Zufallsprüfer führt es als
  `ganzzahlige-kommazahl-im-texteingang`; die Stellenzahl ab fünf Nachkommastellen steht in
  `kommazahl-im-texteingang`.
- Eine leere Liste als Bedingung (nur über ein Listenelement ohne festen Typ erreichbar, etwa das erste
  Element einer Liste von Listen): Python wertet `[]` als falsch, der Simulator (JavaScript) als wahr;
  bei „nan“ ist es umgekehrt. Beispiel: Bei `Liste = [[]]` tut `wenn Liste[0]` auf dem Board nichts,
  im Simulator läuft der Zweig. Richtig gebaut: `wenn Länge der Liste > 0` statt der Liste selbst als
  Bedingung. Zahlen (außer „nan“), Text und Wahrheitswerte sind nicht betroffen (0, leerer Text und falsch gelten
  in beiden als falsch). Der Zufallsprüfer führt es als `liste-als-bedingung`.
- Rechnen mit Text oder Liste (wieder nur über ein Listenelement ohne festen Typ): Das Board verkettet
  („a“ + „b“ ist „ab“, „ab“ · 2 ist „abab“, `[1] + [2]` ist `[1, 2]`), der Simulator bricht mit
  „Zum Rechnen werden zwei Zahlen benötigt“ ab. Das ist gewollt, die Meldung hilft mehr als ein stilles
  Ergebnis. Richtig gebaut: erst mit „Zahl aus Text“ umwandeln, oder die Zahlen gar nicht erst in eine
  gemischte Liste legen. Der Zufallsprüfer führt es als `rechnen-mit-text-oder-liste`.
- Der Block „runden“ rechnet auf dem Board mit der Hilfsfunktion `runde(x) = int(x + 0.5)`. Ganze Zahlen
  über 2^24 (16 777 216) werden dort vermutlich über 32-Bit-Kommazahlen gerechnet und können sich
  dabei ändern (16 777 217 würde 16 777 216); der Simulator lässt sie unverändert. Am Gerät nicht
  geprüft; CPython löst es nicht aus, darum gibt es dafür keinen Eintrag in `bekannt.json`. Ganze
  Zahlen muss man nicht runden: bei so großen Zahlen den Block weglassen.
- Eine negative Zahl hoch einer Kommazahl (`-3 ** 1.5`) ist auf dem Board eine komplexe Zahl, im
  Simulator „nan“.
- Farben im Vergleich (`=`) und Farben in „Text verbinden“: das Board kennt Tripel `(r, g, b)`,
  der Simulator teils Hex-Text. Farben deshalb nur an LED-Blöcke geben.
- Farben in Listen, die zu Text werden, schreibt der Simulator nicht wie das Board: als Hex-Text oder
  `[r, g, b]` statt `(r, g, b)`.
