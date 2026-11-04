# Zufallsprüfer: Python gegen Simulator

Ein Differenzialtest. Er baut Zufallsprogramme aus Blöcken, erzeugt daraus beide Texte (Python für das
Board, JavaScript für den Simulator) und lässt jeden auf seiner Seite laufen. Beide Läufe schreiben
dieselbe Art Protokoll: was auf der Matrix, den LEDs, im Funk und in der Ausgabe geschieht, in
welcher Reihenfolge und ob das Programm mit einem Fehler endet. Weichen die Protokolle voneinander ab, schrumpft der
Prüfer das Programm auf das Kleinste, das noch dasselbe zeigt, fasst gleiche Ursachen zusammen und
gleicht sie mit `bekannt.json` ab.

Er ersetzt weder `check:regressions` (feste Fälle, die jemand ausgedacht hat) noch einen Test am Gerät. Er findet,
was sich niemand ausdenkt: eine Rundung, die kippt, ein Listenelement an der falschen Stelle, einen Fehler, den nur eine
Seite meldet.

## Aufruf

Vom Projektordner aus (die Skripte importieren `.ts`-Dateien und werden deshalb wie die anderen `check:`-Skripte
mit esbuild gebündelt):

```
npm run check:fuzz                                   # feste Startzahlen, siehe unten, mit --streng: Exit 1 bei Neuem und bei Offenem
npm run check:fuzz -- --seed 10-20 --anzahl 300      # weitersuchen; Optionen nach "--" überschreiben die festen
npm run check:fuzz -- --seed 4 --programm 154 --zeige   # ein Programm nachstellen, mit Code und Protokollen
npm run check:fuzz:selbst                            # Selbsttest des Prüfers (einige Sekunden; steht auch in npm run check)
```

Ohne npm: `esbuild scripts/fuzz/fuzz.mjs --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.cache/fuzz.mjs`,
danach `node node_modules/.cache/fuzz.mjs --hilfe`.

`--hilfe` listet alle Optionen. Python 3 muss als `python3` im Pfad stehen; die Version ist gleichgültig
(geprüft mit 3.14). Der Python-Läufer nutzt `SIGALRM`: macOS und Linux, nicht Windows.

Der Prüfer endet mit **0**, wenn nichts Neues dabei ist, mit **1** bei neuen Abweichungen (mit `--streng` auch bei
offenen, mit `--alle-melden` bei jeder) und mit **2**, wenn der Test selbst nicht richtig lief (erzeugte
Programme ließen sich nicht laden, `bekannt.json` ist kaputt).

## Reproduzierbar

- Jedes Programm ergibt sich allein aus **(Seed, Nummer)** und den Erzeuger-Optionen (`--tiefe`, `--gemischt`,
  `--wagemut`, `--grenzfaelle`, `--exotisch`, `--ohne`). Der Bericht nennt in der Zeile „Optionen“ den Aufruf.
- `--programm N` stellt Programm N des ersten Seeds nach, `--ausgeben N` gibt seinen Arbeitsraum als JSON aus,
  `--beispiele ORDNER` legt das kleinste Programm jeder Gruppe als `<Kennung>.codelia.json` ab (im Editor über „Öffnen“
  zu laden).
- Auch das Verkleinern ist reproduzierbar: Es zählt Versuche (`--versuche`, Standard 1500 je Gruppe), nicht Sekunden.
  `--zeit` ist nur eine Notbremse für den ganzen Lauf; löst sie aus, steht im Bericht eine Warnung.
- `--selbsttest` prüft unter anderem, dass zwei Läufe mit demselben Seed dieselben Gruppen ergeben (die Probe nimmt
  `--exotisch` und viele untypisierte Listenelemente, damit sie sicher mehrere Gruppen findet; ein Lauf ohne Fund
  könnte einen Erzeuger, der würfelt, nicht verraten).

Der **feste Lauf** von `npm run check:fuzz` nimmt die Seeds 1 bis 3 mit je 200 Programmen und verkleinert je Sorte nur
ein Beispiel (`--stichproben 1`). Er dauert auf einem ruhigen Rechner etwa 10 Sekunden (die Programme laufen schnell, die
Zeit geht ins Verkleinern); ist der Rechner ausgelastet, ein Vielfaches. Wer ihn ändert, ändert, was „grün“ heißt:
Neue Seeds finden Neues.

## Was verglichen wird

Beide Seiten schreiben dieselben Zeilen (siehe Kopf von `ausfuehren.mjs`):

| Zeile | Quelle |
|---|---|
| `text:<Text>` | `display.scroll` und Laufschrift (auch jede Zahl auf der Matrix) |
| `warte:<ms>` | `sleep` und `schlafe` (Wartezeiten werden nicht wirklich abgewartet) |
| `zeige:bild:<NAME>`, `zeige:muster:<5×5>`, `leer`, `anzeige:an`, `anzeige:aus`, `pixel:x,y,hell` | Matrix |
| `leds:<a>,<b>,<c>` | Farben der drei RGB-LEDs nach jedem Schreiben (`-` heißt aus) |
| `funk:<Text>`, `funkgruppe:<n>` | Funk (nur Senden) |
| `ausgabe:<Text>` | „gib aus“ (`print`) |

Dazu kommt, ob das Programm mit einem Fehler endet. Der Wortlaut des Fehlers (Python:
`ZeroDivisionError`, Simulator: ein deutscher Satz) wird nur zum Gruppieren und im Bericht benutzt.

**Board** heißt hier: der erzeugte Python-Text läuft in **CPython** gegen eine Attrappe der Module `calliopemini`,
`neopixel` und `radio`. Die Attrappe folgt dem Quelltext der Firmware (`calliope-edu/micropython-calliope-mini-v3`,
Zweig `oct24-mini3`, `src/codal_port`), ist aber **nicht am Gerät geprüft**:

- `display.scroll` nimmt Text, ganze Zahlen und Kommazahlen, alles andere ist ein `TypeError`; `set_pixel` nur ganze Zahlen
  im Bereich; `sleep` Zahlen; `radio.send` nur Text und **kürzt auf 29 Bytes**, ohne Fehler.
- `neopixel.NeoPixel` ist der Treiber der Firmware: `clear()` schreibt selbst, `fill()` und `rgb_leds[i] = …` erst `show()`.
- Der Vorbau von `generatePython` (Anzeige an, LEDs aus …) wird nicht protokolliert.

**Simulator** heißt: derselbe Arbeitsraum als JavaScript auf der echten `Maschine` (`src/sim`). Nur Anzeige, Warten, LEDs
und Funk sind durch Zeilenschreiber ersetzt; Rechnen, Text, Listen und Vergleiche sind die echten Regeln, und auch die Zeilenschreiber
prüfen mit den echten Funktionen (`ganzeZahl` für das Warten, `funkText` für den Funk). Früher taten sie das nicht, und „wartet NaN“
fiel deshalb nie als Fehler auf.

## Arten von Abweichungen

Der Vergleich meldet die **erste harte** Abweichung eines Programms:

| Art | Bedeutung |
|---|---|
| `ereignis` | An derselben Stelle steht auf jeder Seite etwas anderes. |
| `zusatz-sim`, `zusatz-python` | Eine Seite macht etwas mehr (eine Einfügung); die andere endet dort ohne Fehler. |
| `python-bricht-ab`, `sim-bricht-ab` | Nur eine Seite endet an dieser Stelle mit einem Fehler, die andere macht weiter. |
| `rundung` | Die Zahlen unterscheiden sich um eine Einheit der vierten Nachkommastelle, **und** im Lauf kommt eine Zahl vor, bei der die Rundung kippt. Feld `tie`: `genau` (ungerades Vielfaches von 1/32, etwa 0.03125) oder `ungenau` (2.00005). Ohne solche Zahl ist ein Unterschied um 0.0001 keine Rundung, sondern ein `ereignis`: Sonst bliebe ein Fehler unbemerkt, der Kommazahlen um genau diesen Betrag verfälscht. |
| `funk-gekuerzt` | Das Board hat eine Funknachricht nach 29 Bytes abgeschnitten, der Simulator sendet sie ganz. |
| `zeit` | Nur eine Seite läuft zu lange (Schrittgrenze im Simulator, Zeitgrenze in Python). |
| `generator` | Ein Generator wirft. |

`rundung` ist **weich**: Sie kommt so oft vor, dass sie alles Spätere verdecken würde. Der Vergleich geht an ihr vorbei weiter und meldet sie nur,
wenn sonst nichts abweicht. Alle anderen Abweichungen verdecken, was in demselben Programm danach käme; deshalb viele Seeds.

Programme, die auf beiden Seiten zu lange laufen (Endlosschleifen ohne Warteblock), zählen als „verworfen: zu lang“, ebenso
solche, bei denen beide Generatoren werfen. Die Tick-Grenze (`--grenze`, Standard 300 Anzeige- und Warteereignisse) beendet
„Wiederhole endlos“ auf beiden Seiten an derselben Stelle ohne Fehler.

## Den Bericht lesen

Der Bericht hat drei Abschnitte, getrennt nach dem, was mit der Abweichung geschehen soll:

1. **NEU** (nirgends verzeichnet): lässt den Lauf scheitern. Jede Gruppe zeigt das kleinste Programm, beide
   Texte, den Eintrag, an dem die Protokolle auseinandergehen (`>`), und wie man sie nachstellt.
2. **OFFEN**: echte Abweichungen, die in `bekannt.json` stehen, aber noch niemand entschieden hat. Der Lauf scheitert
   nicht (mit `--streng` schon).
3. **HINGENOMMEN**: bewusst hingenommen, mit Begründung und Verweis auf `docs/DATENTYPEN.md`.

Eine **Gruppe** ist eine Ursache: Programme, die verkleinert dasselbe zeigen, landen zusammen. Je Sorte
(Art, Form der Einträge, Fehlerart) wird nur an den kleinsten `--stichproben` Programmen verkleinert, die übrigen werden der
häufigsten Gruppe der Sorte zugeordnet („davon n nur zugeordnet“).

Am Ende nennt der Bericht Einträge aus `bekannt.json`, die in diesem Lauf nichts getroffen haben. Bei kleinen Läufen ist das
normal; bleibt ein Eintrag über viele Läufe ohne Treffer, ist die Abweichung wohl behoben, und der Eintrag kann gelöscht werden.

## bekannt.json pflegen

Format 2: `{ "format": 2, "eintraege": [ … ] }`. Die Reihenfolge zählt, der **erste** passende Eintrag gilt. Ein Eintrag hat:

- `id` (eindeutig), `status` (`"hingenommen"` oder `"offen"`), `warum` (Pflicht), optional `quelle` (wo die Datei oder
  `docs/DATENTYPEN.md` es nennt) und `beispiel` (das kleinste Programm, nur zum Lesen);
- **Regeln**, die alle passen müssen: `art` (auch eine Liste), `tie`, `python` und `sim` (regulärer Ausdruck für den ersten
  abweichenden Protokolleintrag), `fehlerPython` und `fehlerSim` (für die Fehlermeldung), `enthaelt` und `enthaeltNicht`
  (Blocktypen im kleinsten Programm), `programm` (regulärer Ausdruck für den Programmtext) und `gleichNachZahlen`
  (`true`: beide Protokolleinträge sind gleich, wenn man jede Zahl auf sieben gültige Stellen rundet und ohne „.0“ schreibt;
  so deckt ein Eintrag nur die Schreibweise der Zahlen ab, nicht jede andere Abweichung in derselben Zeile);
- oder statt der Regeln eine genaue `signatur` (so schreibt es `--schreibe-baseline`, dazu `beispiel`, `beispielPython` und `beispielSim` zum Lesen).

Im Programmtext stehen Markierungen, auf die sich `programm`-Regeln stützen können:
`«als Zahl»`, `«als Text»`, `«als Wahrheitswert»` (ein Listenelement ohne festen Typ steckt in einem Eingang mit diesem Typ;
im Vergleich zählt der Typ des anderen Eingangs), `«Liste»` und `«Farbe»` (hinter dem Vergleichszeichen: Listen oder Farben werden verglichen) und
`«noch ohne Wert»` (ein Startwert liest eine Variable, die noch keinen Wert hat).

Die mitgelieferte Datei darf ohne jeden `offen`-Eintrag sein (das ist der Normalfall, wenn alles entschieden ist), muss aber mindestens
einen `hingenommen`-Eintrag haben. Dass `offen` weiter richtig behandelt wird, prüft der Selbsttest mit einem künstlichen Eintrag.

**Neue Gruppe aufnehmen:** erst klären, ob es ein Fehler im Produkt ist. Wenn ja, beheben (der Eintrag kommt nie in die Datei).
Sonst `--schreibe-baseline` trägt die neuen Gruppen als `offen` mit „TODO“ ein; danach den Eintrag zu einer Regel
verallgemeinern (sonst trifft er nur genau diese Gruppe), die Begründung schreiben und bei einer bewussten Entscheidung auf
`hingenommen` stellen. Eine bewusste Entscheidung gehört auch in `docs/DATENTYPEN.md` („Bekannte Abweichungen“).

**Abweichung behoben:** Eintrag löschen, danach `npm run check:fuzz`, am besten mit `--ohne-baseline`, um zu sehen, dass sie
nicht mehr auftritt.

## Grenzen

- **CPython ist nicht MicroPython.** Das Board rechnet mit 32-Bit-Kommazahlen, CPython mit 64; Python-Texte von Kommazahlen
  (`str(1/3)`) und Fehlermeldungen unterscheiden sich. Deshalb bleiben Rundungen an der fünften Nachkommastelle (`rundung` mit
  `tie: ungenau`) unentscheidbar, und Kommazahlen in Listen sind nur ungefähr zu vergleichen.
- Der Prüfer kennt nur Blöcke mit festem Verhalten: Anzeige, Rechnen, Text, Listen, Variablen, Schleifen, Bedingungen, eigene
  Funktionen, LEDs und Funk (nur Senden). Zufall, Sensoren, Tasten, Zeit, Ton und Motoren fehlen absichtlich, damit
  beide Seiten dasselbe sehen.
- Gelegentlich bleibt ein Feld von „erzeuge Liste mit“ leer (nur in Zahl- und Textlisten): Beide Seiten setzen dann 0 oder einen
  leeren Text ein (`src/blocks/leereFelder.ts`).
- Mehrere Abweichungen in einem Programm erscheinen nacheinander über viele Seeds, nicht gemeinsam.
- `--gemischt` (Standard 0.05) steckt untypisierte Listenelemente in Eingänge anderer Typen. Das lässt der Editor zu, es führt
  aber oft zu Unterschieden; mit `--gemischt 0` verschwinden sie, mit `--ohne codelia_list_get` auch die Listenzugriffe.
  `--grenzfaelle 0` nimmt die Zahlen heraus, bei denen die Rundung auf vier Stellen kippt. Beides zusammen zeigt, was sonst
  im Rauschen untergeht.
- `--exotisch` fügt hinzu, was nur Randfälle trifft: Farben in Texten und Vergleichen (`hingenommen`), negative Basis mit
  Bruch-Exponent (`hingenommen`) und Unterstriche in Zahlen (beide Seiten nehmen sie an) sowie sehr große Zahlen. Es steht nicht im festen Lauf.
- Die Attrappe ist nur so gut wie der Firmware-Quelltext, nach dem sie gebaut ist (siehe oben).

## Erweitern

- **Neuer Block:** in `generator.mjs` die Tabellen `AUSGABE` (Ausgabetyp) und `EINGANG` (Typ je Eingang) ergänzen und den
  Block in `anweisung` oder `ausdruck` erzeugen. `--selbsttest` vergleicht die Tabellen mit den echten Blockdefinitionen und
  prüft, dass alle erzeugten Programme in Blockly laden. Für `alsText` in `verkleinern.mjs` (lesbare Darstellung) fehlt
  ein Block nicht, er erscheint dann als `blocktyp(...)`.
- **Neue Protokollzeile:** in beiden Läufern von `ausfuehren.mjs` schreiben (Attrappe in `PYTHON_LAEUFER`, Zeilenschreiber in
  `simLauf`) und im Kopf der Datei eintragen.
- **Neue Art von Abweichung:** in `vergleiche` (`ausfuehren.mjs`) und `klassenSchluessel` (`verkleinern.mjs`) ergänzen.

## Dateien

| Datei | Inhalt |
|---|---|
| `fuzz.mjs` | Aufruf, Ablauf, Baseline-Abgleich, Bericht, Selbsttest |
| `generator.mjs` | Zufallsprogramme als Blockly-JSON, Typtabellen |
| `ausfuehren.mjs` | beide Läufer (Python-Attrappe, Simulator), Vergleich |
| `verkleinern.mjs` | Verkleinerer, Programmtext (`alsText`), Kennung einer Gruppe |
| `bekannt.json` | bekannte Unterschiede (`offen` und `hingenommen`) |
