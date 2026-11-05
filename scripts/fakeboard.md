# Fakeboard: ein Calliope mini ohne Calliope mini

Die USB-Übertragung (`src/device/calliope.ts`) lief bisher nur am echten Gerät. Ein Fehler im Escaping, in der Reihenfolge der Dateien oder im Rückfall aufs Flashen fiel erst im Klassenraum auf. `src/device/fakeBoard.ts` ersetzt dapjs' `DAPLink` durch eine Nachbildung des Boards, und derselbe Code aus `calliope.ts` und `repl.ts` spricht mit ihr wie mit dem echten Gerät. Zwei Wege führen hinein: die Prüfung in Node (`npm run check:board`) und `?fakeboard` im Browser.

## Prüfen: `npm run check:board`

```
"check:board": "esbuild scripts/boardcheck.mjs --bundle --platform=node --format=cjs --loader:.hex=text --packages=external --outfile=node_modules/.cache/boardcheck.cjs --log-level=warning && node node_modules/.cache/boardcheck.cjs"
```

Dauer rund 13 Sekunden (vier Prüfungen laufen zugleich), braucht `python3` wie `check:blocks`. Gebündelt wird als CJS, weil Node die UMD-Datei von dapjs nur so mit benannten Importen lädt.

| Aufruf | Wirkung |
| --- | --- |
| `NUR="Fremde" npm run check:board` | nur Prüfungen, deren Name zum Muster passt (regulärer Ausdruck ohne Beachtung der Groß- und Kleinschreibung, wie bei `check:regressions`) |
| `npm run check:board -- --streng` | bekannte Fehler (unten) zählen als Fehlschlag; auch `BOARDCHECK_STRENG=1` |
| `BOARDCHECK_PARALLEL=1 npm run check:board` | nacheinander statt vier zugleich (Vorgabe 4; allein rund 40 s) |
| `BOARDCHECK_FRIST=120000` | Frist je Prüfung in Millisekunden (Vorgabe 60000; wer länger braucht, hängt) |

Eine rote Prüfung bricht die anderen nicht ab. Am Ende steht die Liste der Fehlschläge, der Exit-Code ist dann 1. Bei einem Fehlschlag steht das Protokoll des Boards und der App dabei (letzte Zeilen).

### Was geprüft wird (77 Prüfungen, eine davon mit bekanntem Fehler)

- **Die Nachbildung selbst:** Ereignisnamen und Methoden gegen dapjs; Dateisystemgröße und Platzrechnung (Chunks zu 128 Bytes) gegen `@microbit/microbit-fs`; die rohe REPL spricht wie MicroPython; Skripte in unbekannter Form werden laut abgelehnt; **die Skripte aus `repl.ts` und `calliope.ts` werden mit CPython gegengelesen** (60 zufällige Dateiinhalte mit Emoji, NUL, Backslashes und halben Surrogaten plus 12 Randfälle, jeweils Ergebnis und Dateien).
- **Der schnelle Weg (rohe REPL):** schreibt `main.py` und genau die Treiber, die das Programm importiert; räumt nicht mehr gebrauchte Treiber ab; Treiber vor `main.py`; ergibt für fünf Programme dasselbe Dateisystem wie das Flashen der `.hex`; Status und Fortschritt (`uebertraegt`, 0, 1, `verbunden`); Schreibzugriffe höchstens 32 Zeichen; 115200 Baud; Dateien von 0 bis 1000 Zeichen und mit Umlauten, Anführungszeichen, Backslashes, Emoji kommen byte-genau an.
- **Rückfall und Fehler:** fremde Firmware (REPL schweigt, danach Vollflash, danach geht es auf derselben Verbindung schnell); ein einmaliger Fehler der REPL (volles Dateisystem) sperrt den schnellen Weg nur bis zum gelungenen Vollflash; schweigt die REPL auch nach dem Vollflash, wird sie nach zwei Fehlschlägen in Folge nicht mehr abgewartet (gezählt werden Fehlschläge des schnellen Wegs ohne gelungenen dazwischen, gleich aus welchem Grund; ein hängender USB-Zugriff zählt nicht), ein gelungener Weg über die REPL setzt den Zähler zurück; scheitert auch das Flashen, bleibt die Sperre; keine serielle Konsole; Flashen scheitert; Dateisystem voll (ENOSPC, dann Vollflash); Fehlschlag auf halbem Weg lässt das Board nicht in der rohen REPL; zu kleines Dateisystem; Verbinden scheitert; Gerätewahl abgebrochen.
- **Programm auf dem Board:** Absturz (Traceback) wird zur deutschen Meldung, auch in 7-Byte-Häppchen und nach dem Flashen; das eigene Strg-C ist kein Absturz.
- **Abziehen und Trennen:** mitten im schnellen Weg und mitten im Flashen, in beiden Reihenfolgen, in denen Chrome meldet (Ereignis vor oder nach dem Fehlschlag des Zugriffs); wieder anstecken; trennen mitten in der Übertragung.
- **Hängender USB-Zugriff und beendete Sitzungen:** hängt ein Schreibzugriff (`schreibenHaengtNach`), endet die Übertragung nach der Frist mit einer Meldung, ohne Rückfall aufs Flashen, ohne weiteres Aufräumen und mit freier Sperre; hängt erst das Aufräumen nach einer schweigenden REPL, gilt dasselbe. Dasselbe gilt für die Probe, und ein hängendes `disconnect()` hält `trennen()` nicht länger als die Frist auf. Ohne eigene Einstellung gelten 5 s je Schreibzugriff und 3 s für das Trennen; zwei Prüfungen warten diese Zeit wirklich ab. Eine abgebrochene Übertragung überlebt Abziehen oder Trennen nicht: Nach dem Neuverbinden (auch mit einem anderen Board) flasht sie nichts, setzt keinen Merker, meldet nichts und schreibt nichts mehr; der nächste Klick wird nicht abgewiesen. Endet die Sitzung genau während des letzten Strg-D, meldet der Lauf keinen Erfolg; ein Flashen, das erst nach Trennen und Neuverbinden zurückkehrt, startet das Mitlesen nicht am alten Board neu und ändert weder den Merker noch das „erwartet“ der neuen Sitzung; eine alte Probe löst die Sperre einer neuen Übertragung nicht. Diese drei Fälle stellt eine Hülle um den Link nach (`mitHaken` in `boardcheck.mjs`: sie läuft nach einem Schreibzugriff oder nach dem Flashen, bevor der Aufruf zurückkehrt), weil das Fakeboard selbst jeden Zugriff nach dem Trennen ablehnt. Ein Flashen, das nach dem Trennen noch gelingt, ist damit eine Annahme über das Verhalten von DAPLink, am Gerät nicht belegt.
- **Zeitverhalten, soweit nachgebildet:** nach Strg-B wartet die App auf die Eingabeaufforderung, sodass bei 50 ms Abfrage und kleinen Rahmen kein Banner in „Ausgabe vom Calliope“ landet; bleibt sie aus, geht es nach 1,5 s weiter. Die Pausen (120 ms nach Strg-C, 5 ms zwischen den Häppchen) sind nur auf ihr Dasein geprüft (`schreibZeiten`), nicht auf ihre Eignung.
- **Die Naht:** ohne Einstellungen spricht `CalliopeVerbindung` unverändert über `navigator.usb` und dapjs; der Produktionsbau zieht die Nachbildung nicht mit (esbuild mit `import.meta.env` wie in Vite); `?fakeboard` aus der Adresse.
- **Probe und Protokoll (Phase 3):** `pruefeBoard()` stellt dem Board sechs lesende Fragen (`os.uname`, `gc.mem_free`, `os.listdir`, `os.size`, `os.stat`, Länge von `main.py`), schreibt nichts und startet das Programm danach neu; sie weiß nach Übertragung (schnell und voll), neuem Verbinden und gescheiterter Übertragung, was auf dem Board liegen müsste; eine Firmware ohne `os.size` wird erkannt; ein verlorenes Zeichen zeigt sich als Abweichung von einem Byte; stumme REPL, nicht verbunden und „beschäftigt“ geben Auskunft, ohne zu schreiben. Das Gedächtnis der Verbindung (`uebertragungsprotokoll()`) hat Uhrzeiten, Dateien mit Größe, den Grund eines Rückfalls und keinen Programmtext.
- **Kette:** alle Programme der Lernreihe von den Blöcken über Python und `.hex` bis auf das Board, `main.py` dort gleich dem Python.

### Bekannte Fehler in `calliope.ts` und `repl.ts`

Eine Prüfung verlangt Verhalten, das der Code heute nicht hat. Sie steht als `BEKANNT` in `boardcheck.mjs`, zählt als Warnung (⚠) und lässt den Lauf grün; mit `--streng` wird sie rot. Ist der Fehler behoben, meldet die Prüfung „scheint behoben“, und die Markierung kann weg.

| Kennung | Was passiert | Wirkung | Behebung |
| --- | --- | --- | --- |
| `zeichenverlust` | Nach dem Schreiben wird nichts zurückgelesen. Geht auf dem Weg DAPLink → UART ein Zeichen verloren, liegt eine verfälschte `main.py` auf dem Board, und `uebertragen` meldet „schnell“. | Unbekannte Wahrscheinlichkeit (die 5 ms Pause je 32 Zeichen soll es verhindern; belegt ist es nicht). Folge: seltsamer SyntaxError auf dem Board oder ein stillschweigend anderes Programm. | Die Probe (`pruefeBoard`, „Calliope prüfen“ im Gerätecheck) erkennt die Abweichung schon jetzt von Hand. Selbst zurücklesen und bei Abweichung auf den Vollflash zurückfallen: erst, wenn der Hardwaretest (`docs/HARDWARETEST.md`, Schritt 1.4) zeigt, dass `os.size` oder die Länge des Inhalts am echten Gerät antwortet. Die Nachbildung kann es lesen. |

Drei weitere Fehler, die diese Prüfungen gefunden haben, sind behoben (3. November 2026): `abziehen-flash` (nach einem Fehlschlag meldete `vollFlashen` unbedingt „verbunden“, `trennen()` ohne Verbindung meldete nichts: die Oberfläche blieb hängen), `gleichzeitig` (zwei Übertragungen zugleich: `uebertragen` hat jetzt eine Sperre, der Knopf in `Uebertragungsleiste.tsx` wird sofort gesperrt) und `emoji-grenze` (`dateiSchreibProgramm` schneidet jetzt an Zeichengrenzen, nicht in der Mitte eines Emoji).

### Gegenprobe: schützen die Prüfungen wirklich?

„Ein Test, der nie rot wird, schützt nichts“ (docs/TESTEN.md). Deshalb wurden zuerst 30 Verschlechterungen von `calliope.ts`, `repl.ts` und `boardFehler.ts` jeweils nur im Speicher eingebaut (esbuild-Plugin mit `onLoad`, Dateien im Projekt unberührt), `boardcheck` damit neu gebündelt und gestartet: Treiber nicht abräumen, `main.py` vor den Treibern, Schreibzugriffe zu 64 Zeichen, Rückfall-Merker weg oder nicht zurückgesetzt, `ROH_AUS` im Fehlerfall weg, 9600 statt 115200 Baud, falsche USB-Produktnummer, `beiAbziehen` vergisst die Verbindung, Mitlesen nach dem Flashen nicht neu gestartet, Fortschritt oder Status nicht gemeldet, Fehlertext des Boards ignoriert, kein Neustart, ein Strg-C statt zwei, Standardweg ohne Filter, Abonnement nicht abgemeldet, veraltete Antwort im Mitschnitt, Backslash, Anführungszeichen oder Hexwerte falsch maskiert, Strg-C als Absturz gemeldet, halbe Fehlerzeile gemeldet, REPL-Geplapper in der Konsole und weitere. **Alle 30 ließen mindestens eine Prüfung rot werden.** Für die Sitzungsnummer, die Fristen und das Warten auf die Eingabeaufforderung kamen 26 weitere Verschlechterungen dazu (Merker nach dem Vollflash nicht gelöscht, Schreiben oder Trennen ohne Frist, Rückfall aufs Flashen trotz hängendem USB, Aufräumen auf toter Leitung, Sperre nicht oder zu früh gelöst, Warten ohne Abbruch bei beendeter Sitzung, Sitzung beim Abziehen oder Trennen nicht beendet, Schreiben und Flashen eines beendeten Laufs, feste Pause statt Aufforderung, kein Warten, Warten mit Wurf, Pausen entfernt oder halbiert): Alle machten mindestens eine Prüfung rot. Dabei fiel eine schwache Prüfung auf (die Absturzmeldung in Häppchen zählte die Meldungen schon beim ersten Treffer); sie wartet jetzt auf die ganze Ausgabe. Die Nachlese zu den Sitzungen und Fristen kam in zwei Teilen dazu. Diese Verschlechterungen betrafen Code, der schon da war, und ließen zuvor alle Prüfungen grün; jetzt macht jede mindestens eine Prüfung rot: das Gültigkeitsprüfen nach dem letzten Strg-D und nach dem Vollflash weglassen, das Mitlesen auch auf dem alten Link neu starten, die Sperre in der Probe bedingungslos lösen, das Strg-B nach einer gescheiterten Probe weglassen und die Vorgaben für Schreiben und Trennen auf 500000 ms setzen. Die übrigen gehören zu den Korrekturen der Nachlese selbst (Zähler der Fehlschläge, Zeitüberschreitung beim Aufräumen, Wortlaut der Sperre) und wurden gleich mit ihnen geprüft, jede machte mindestens eine Prüfung rot: den Merker nach einem gescheiterten Vollflash löschen, den Zähler nie zurücksetzen oder die Schwelle ändern, die Zeitüberschreitung beim Aufräumen verschlucken und den alten Wortlaut der Sperre. Dazu kommen zwei Prüfungen gegen Abwandlungen: Wer den Fehler eines gewöhnlich gescheiterten Aufräumens statt des Grundes der REPL weiterreicht, oder ein hängendes Schreiben als Fehlschlag der REPL zählt, macht je eine rot.

In Phase 6 kamen weitere Verschlechterungen dazu (Fristen, Sitzungen, Zähler der stummen REPL, Aufräumen nach einem Fehler, Wortlaut der Meldungen), jede mit mindestens einer Prüfung, die rot wurde; die Zahl wird hier nicht mitgezählt.

Wer `calliope.ts` ändert, sollte dasselbe tun: eine Zeile verschlechtern, `npm run check:board` laufen lassen, rot sehen.

## Im Browser: `?fakeboard`

```
npm run dev      →   http://localhost:5173/?fakeboard
```

„Calliope verbinden“ verbindet dann mit dem Fakeboard, „Übertragen“ schreibt in sein Dateisystem. Gedacht zum Ausprobieren der Oberfläche (Fortschritt, Fehlermeldungen, Absturzbanner) auch dort, wo es kein WebUSB gibt, und für Browser-Tests. Der Schalter wirkt **nur**, wenn die App im Entwicklungsmodus läuft (`npm run dev`) oder im Testbau (`vite build --mode test`, den `tests/e2e` benutzt). Im normalen Bau (`npm run build`) steht weder der Schalter noch die Nachbildung in der Seite.

Szenarien hinter `=`, durch Komma getrennt, z. B. `?fakeboard=fremd,langsam`:

| Szenario | Wirkung |
| --- | --- |
| *(keines)* | funktionierendes Board mit der Firmware, ohne Dateien |
| `laeuft` | beim Einschalten läuft schon ein Programm (das Strg-C zeigt sich im Protokoll) |
| `fremd` | fremde Firmware: die REPL schweigt, bis geflasht wurde (erste Übertragung dauert 2,5 s länger und flasht) |
| `stumm` | die REPL schweigt immer, auch nach dem Flashen: jede Übertragung ist ein Vollflash; die ersten zwei warten vorher je 2,5 s auf die REPL, ab der dritten wird sie übersprungen (bis zum neuen Verbinden) |
| `ohne-seriell` | keine serielle Konsole (Hinweis in der App, Übertragung nur per Flash) |
| `kein-usb` | Verbinden scheitert („Ein anderes Programm benutzt den Calliope mini …“) |
| `flashfehler` | Flashen scheitert („Flash error“) |
| `ohne-groesse` | die Firmware kennt `os.size` und `os.stat` nicht („Calliope prüfen“ meldet „Dateigröße lesen: geht nicht“) |
| `absturz` | `main.py` stürzt nach dem Neustart mit einem NameError ab (rotes Banner) |
| `platz=BYTES` | kleines Dateisystem, z. B. `platz=2048` |
| `abziehen=N` | nach N Schreibzugriffen wird das Board abgezogen |
| `haengt=N` | nach N Schreibzugriffen hängt der USB-Zugriff: kein Fehler, keine Antwort (die App meldet nach 5 s, dass der Calliope nicht antwortet) |
| `rahmen=N` | höchstens N Bytes je serieller Antwort (zerhackt die Ausgabe) |
| `langsam` | Abfrage wie am echten Gerät (50 ms) und sechs Sekunden Flashen |

Ohne `langsam` flasht das Fakeboard im Browser in 1,5 s, damit man den Fortschritt sieht. Ein unbekanntes Szenario warnt in der Konsole und wird ignoriert.

In der Browser-Konsole steht das Board als `window.fakeboard`:

- ansehen: `dateien()` (Name → Text), `text('main.py')`, `bytes(name)`, `dateiNamen()`, `zustand` (`repl`, `roh`, `programm`, `stumm`), `verbunden`, `baud`, `liest`, `flashAufrufe`, `chunksFrei()`, `protokoll` (Zeilen), `skripte` (was die rohe REPL ausgeführt hat), `schreibAufrufe`, `schreibZeiten` (wann sie ankamen), `haengendeAufrufe` (wie viele hingen)
- eingreifen: `sende('Hallo\r\n')` (das „Programm“ schreibt), `abziehen()` oder `abziehen('ereignis-danach')`, `anstecken()` (behebt auch einen hängenden Zugriff)

Playwright im Testbau: `page.goto('/?fakeboard=fremd')`, Verbinden und Übertragen klicken, danach `page.evaluate(() => window.fakeboard.dateien())`. Für dieselbe Adresse bleibt es dasselbe Board (React hängt in der Entwicklung doppelt ein, dabei sollen die Dateien nicht verloren gehen); ein Neuladen der Seite beginnt mit einem frischen Board.

## Was nachgebildet ist, und was nicht

**Nachgebildet** (und gegen die Quelle geprüft, siehe die erste Gruppe der Prüfungen):

- DAPLink über dapjs: `connect`, `disconnect`, Baudrate (bei falscher Rate versteht das Board nichts), `startSerialRead` als Endlosschleife, die nur liest, solange jemand zuhört; Antworten zu höchstens 62 Bytes; `serialWrite` mit höchstens 62 Zeichen (sonst `RangeError` wie in dapjs); `flash` liest die `.hex` mit derselben Bibliothek wie `buildHex`, meldet den Fortschritt wie dapjs und lehnt kaputte oder zu große Abbilder mit „Flash error“ ab; Abziehen in beiden Ereignisreihenfolgen.
- MicroPython: normale REPL (Strg-A/B/C/D), rohe REPL (`OK`, Standardausgabe, `\x04`, Fehlerausgabe, `\x04>`), laufendes Programm mit `KeyboardInterrupt` bei Strg-C, Neustart (`MPY: soft reboot`) mit anschließendem Start von `main.py`.
- Dateisystem: Chunks zu 128 Bytes wie in microbit-fs, `open(…, 'wb')` verwirft die alte Datei, ENOSPC mit Teilschreiben, `os.remove`.

**Nicht nachgebildet:**

- Zeitverhalten der USB-Verbindung und der UART (ob 5 ms Pause genügen, ob 120 ms nach Strg-C reichen, wie viel DAPLink puffert, ob die Baudrate das Flashen überlebt). Es gibt nur `abfrageMs`, `flashDauerMs`, `schreibenHaengtNach` und die Hilfe `verliertZeichen(nummer, byte)`, mit der man einen Verlust einbauen kann. Eine Nachbildung mit erfundenen Schwellen (zum Beispiel „das Board überhört 100 ms nach Strg-C“) würde nur belegen, dass die Pause länger ist als die erfundene Zahl; die echten Werte klärt der Hardwaretest (Schritte 1.2, 1.3, 1.5 und 1.6 in `docs/HARDWARETEST.md`).
- Verschleiß des Flash-Speichers, Speichermangel (`MemoryError`), Bluetooth (dafür gibt es `check:bluetooth`).
- **Was das Flashen mit dem Dateisystem macht:** `flash()` leert hier das ganze Dateisystem und legt nur die Dateien der `.hex` an. Die echte `.hex` beschreibt am Gerät nur die Seiten, die sie enthält; fremde Dateien auf dem Calliope könnten ein Flashen also überleben (oder halb überschrieben werden). Was nach dem Vollflash auf dem echten Board liegt, zeigt erst der Hardwaretest (1.2, Zeile „dateien“).
- **Die Abfragezeit:** Die Nachbildung liefert Ausgabe nach 5 ms (Vorgabe) oder 20 ms (`?fakeboard`), die App fragt das Board am echten Gerät nur alle 50 ms ab; mit `abfrageMs: 50` und `langsam` lässt sich das nachstellen, aber die meisten Prüfungen laufen schneller als das Gerät.
- **Die Fehlertexte von Chrome:** Die Nachbildung meldet ein abgezogenes Gerät als „The device was disconnected.“. Chrome sagt je nach Zugriff auch „A transfer error has occurred.“ (`NetworkError`), „The transfer was cancelled.“ (`AbortError`) oder „The device must be opened first.“ (`InvalidStateError`); die Prüfung zur Übersetzung in `boardcheck.mjs` gibt der Verbindung diesen Wortlaut über eine Hülle (`mitChromeWortlaut`), das Fakeboard selbst tut es nicht. Welche Texte Chrome, Edge und ChromeOS wirklich liefern, kann nur das Gerät zeigen.
- Echte Python-Semantik. Der kleine Leser versteht genau die Formen aus `repl.ts` und `calliope.ts` (`f=open(b'…','wb')`, `f.write(b'…')`, `f.close()`, `import os`, `import gc`, `try: os.remove('…') / except OSError: pass`) und die sechs `print(…)` der Probe (`boardProbe.ts`: `os.uname()`, `gc.mem_free()`, `os.listdir()`, `os.size('…')`, `os.stat('…')`, `len(open('…','rb').read())`; die Standardausgabe kommt zwischen `OK` und dem ersten `\x04` zurück; mit `fehlendeFunktionen` fehlt eine davon wie auf einer älteren Firmware) und lehnt alles andere mit `SyntaxError: invalid syntax (fakeboard: …)` ab, statt es still zu schlucken. Ändert jemand die Skripte in `repl.ts`, wird die Prüfung rot, bis `leseSkript` in `fakeBoard.ts` mitzieht; die CPython-Gegenprobe zeigt dann, ob es dasselbe versteht wie Python.
- Eingaben von Hand in die normale REPL (Codelia tippt nie etwas ein).

## Erweitern

- **Neues Szenario:** Option in `FakeBoardOptionen` (`fakeBoard.ts`), Verhalten in `FakerCalliope`, Name in `optionenAusText` (und in der Tabelle oben), eine Prüfung in `boardcheck.mjs`. Bei jeder neuen Prüfung die Gegenprobe machen.
- **Neue Skriptform:** in `leseSkript` und `fuehreSkriptAus` aufnehmen, dann die Fälle der CPython-Gegenprobe in `boardcheck.mjs` ergänzen.
- **Neues Verhalten von dapjs:** Wird in `calliope.ts` mehr von `DAPLink` benutzt, steht es in `DapLinkTeil` (`fakeBoard.ts`); der Typprüfer zeigt dann, dass auch die Nachbildung mitziehen muss.
- **Einen Fehler festhalten, den noch niemand behoben hat:** Prüfung schreiben, `{ bekannt: BEKANNT.name }` anhängen, die Fundstelle in `BEKANNT` eintragen und in die Tabelle oben aufnehmen.

## Die Naht in der App

`CalliopeVerbindung` nimmt als zweites Argument optional `CalliopeEinstellungen` (`calliope.ts`): `fordereGeraet` (ersetzt `navigator.usb.requestDevice`), `erzeugeLink` (ersetzt `new DAPLink(new WebUSB(…))`), `beobachteAbziehen` (ersetzt das `disconnect`-Ereignis). **Ohne Angabe läuft alles wie vorher**, über `navigator.usb` und dapjs; eine Prüfung hält das fest. `useCalliope.ts` setzt die Einstellungen nur, wenn die Adresse `fakeboard` enthält und `import.meta.env.DEV` oder `import.meta.env.MODE === "test"` gilt; die Nachbildung wird dann per `import()` nachgeladen. `calliope.ts` importiert aus `fakeBoard.ts` nur einen Typ (zur Laufzeit gelöscht).

Dass der normale Bau sauber bleibt, lässt sich von Hand nachprüfen:

```
npx vite build --outDir /tmp/codelia-bau --emptyOutDir
grep -rl "MPY: soft reboot" /tmp/codelia-bau        # darf nichts finden
npx vite build --mode test --outDir /tmp/codelia-test --emptyOutDir
grep -rl "MPY: soft reboot" /tmp/codelia-test       # findet den Brocken fakeBoard-….js
```

`check:board` prüft dasselbe mit esbuild und denselben `import.meta.env`-Werten.
