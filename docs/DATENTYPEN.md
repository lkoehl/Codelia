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
- **Ganze Zahlen:** Wartezeit, Pixel, Listenposition, Funkgruppe, Tonhöhe, Servowinkel und die
  Anzahl von Wiederholungen schneiden Nachkommastellen ab (`int()`), wie Python es täte.
  Das Board würde dort sonst mit einem Fehler abbrechen.
- **Text zu Zahl:** `Zahl aus Text` versteht „42“ und „3.5“. Alles andere ist ein Fehler
  („…ist keine Zahl“), auf dem Board und im Simulator.
- **Zahl zu Text:** der Block `Text aus Zahl` ruft dieselbe Regel auf. `Text verbinden` benutzt sie
  für jeden Teil, der kein Textblock ist.
- **Farbe:** `colour_picker` erzeugt auf dem Board das Tripel `(r, g, b)`. So kann eine Farbe in
  einer Variablen liegen und trotzdem an die LEDs gehen.
- **Variablennamen:** siehe `src/blocks/namen.ts`. Reservierte Namen bekommen eine Zahl angehängt,
  Umlaute werden umgeschrieben (`Größe` wird `Groesse`).

## Wo eine Änderung hingehört

- Neuer Typ: `src/blocks/typBloecke.ts` (Blöcke), `typedVariables.ts` (Felder), `declarations.ts`
  (Deklaration, Startwert), beide Generatoren, `VARIABLEN_ABSCHNITTE` in `App.tsx`, danach in
  `scripts/blockcheck.mjs` und einen Laufzeitfall in `scripts/regressioncheck.mjs`.
- Noch nicht umgesetzt: den Typ einer vorhandenen Variablen ändern (heute: neue Variable anlegen),
  Runden und Rest als eigene Blöcke.

## Bekannte Abweichungen zwischen Board und Simulator

- Das Board rechnet mit 32-Bit-Kommazahlen und zeigt etwa sieben Stellen; der Simulator rechnet
  genauer. Bei Zahlen mit sehr vielen Nachkommastellen oder über 1e21 können sich die Texte
  unterscheiden. Auch der Fall „genau eine halbe vierte Stelle“ (0,03125 oder 2,00005) kann
  abweichen: Python rundet auf die gerade Ziffer (0,0312), der Simulator immer auf (0,0313).
  Der Zufallsprüfer (`npm run check:fuzz`) führt solche Fälle als „offen“ oder „hingenommen“.
- Eine Funknachricht schneidet das Board laut Firmware-Quelltext nach 29 Bytes ab (am Gerät nicht geprüft); der Simulator schickt sie ganz.
- Wer zwei Listen mit `=` vergleicht, bekommt im Simulator „gleiche Liste“ nur bei derselben
  Liste (Vergleich nach Verweis); auf dem Board zählt der Inhalt.
- Farben im Vergleich (`=`) und Farben in „Text verbinden“: das Board kennt Tripel `(r, g, b)`,
  der Simulator teils Hex-Text. Farben deshalb nur an LED-Blöcke geben.
- Listen in „Text verbinden“ werden wie in Python geschrieben (`[1, 2]`); Farben in Listen nicht.
