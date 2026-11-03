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

### Was geprüft wird (39 Prüfungen, vier davon mit bekanntem Fehler)

- **Die Nachbildung selbst:** Ereignisnamen und Methoden gegen dapjs; Dateisystemgröße und Platzrechnung (Chunks zu 128 Bytes) gegen `@microbit/microbit-fs`; die rohe REPL spricht wie MicroPython; Skripte in unbekannter Form werden laut abgelehnt; **die Skripte aus `repl.ts` und `calliope.ts` werden mit CPython gegengelesen** (60 zufällige Dateiinhalte mit Emoji, NUL, Backslashes und halben Surrogaten plus 12 Randfälle, jeweils Ergebnis und Dateien).
- **Der schnelle Weg (rohe REPL):** schreibt `main.py` und genau die Treiber, die das Programm importiert; räumt nicht mehr gebrauchte Treiber ab; Treiber vor `main.py`; ergibt für fünf Programme dasselbe Dateisystem wie das Flashen der `.hex`; Status und Fortschritt (`uebertraegt`, 0, 1, `verbunden`); Schreibzugriffe höchstens 32 Zeichen; 115200 Baud; Dateien von 0 bis 1000 Zeichen und mit Umlauten, Anführungszeichen, Backslashes, Emoji kommen byte-genau an.
- **Rückfall und Fehler:** fremde Firmware (REPL schweigt, danach Vollflash, danach geht es schnell); keine serielle Konsole; Flashen scheitert; Dateisystem voll (ENOSPC, dann Vollflash); Fehlschlag auf halbem Weg lässt das Board nicht in der rohen REPL; zu kleines Dateisystem; Verbinden scheitert; Gerätewahl abgebrochen.
- **Programm auf dem Board:** Absturz (Traceback) wird zur deutschen Meldung, auch in 7-Byte-Häppchen und nach dem Flashen; das eigene Strg-C ist kein Absturz.
- **Abziehen und Trennen:** mitten im schnellen Weg und mitten im Flashen, in beiden Reihenfolgen, in denen Chrome meldet (Ereignis vor oder nach dem Fehlschlag des Zugriffs); wieder anstecken; trennen mitten in der Übertragung.
- **Die Naht:** ohne Einstellungen spricht `CalliopeVerbindung` unverändert über `navigator.usb` und dapjs; der Produktionsbau zieht die Nachbildung nicht mit (esbuild mit `import.meta.env` wie in Vite); `?fakeboard` aus der Adresse.
- **Kette:** alle Programme der Lernreihe von den Blöcken über Python und `.hex` bis auf das Board, `main.py` dort gleich dem Python.

### Bekannte Fehler in `calliope.ts` und `repl.ts`

Vier Prüfungen verlangen Verhalten, das der Code heute nicht hat. Sie stehen als `BEKANNT` in `boardcheck.mjs`, zählen als Warnung (⚠) und lassen den Lauf grün; mit `--streng` werden sie rot. Ist einer behoben, meldet die Prüfung „scheint behoben“, und die Markierung kann weg.

| Kennung | Was passiert | Wirkung | Behebung |
| --- | --- | --- | --- |
| `abziehen-flash` | `vollFlashen` setzt nach einem Fehlschlag unbedingt „verbunden“. Hat `beiAbziehen` vorher schon „getrennt“ gemeldet (Chrome meldet beides, die Reihenfolge ist offen), bleibt die Oberfläche auf „verbunden“ ohne Verbindung. `trennen()` kehrt ohne Verbindung sofort zurück und meldet nichts, `uebertragen()` liefert still `false`. | Kabel gezogen oder gewackelt mitten im Flashen: „Übertragen“ und „Trennen“ tun nichts mehr, nur Neuladen der Seite hilft (im Versuch bestätigt). | In `vollFlashen` nur dann „verbunden“ melden, wenn `this.link` noch da ist; `trennen()` auch ohne Verbindung „getrennt“ melden. |
| `gleichzeitig` | `uebertragen` hat keine Sperre. In `App.tsx` wird der Knopf erst gesperrt, wenn die Übertragung beginnt; davor liegen `erzeugeHex()` und dort `buildHex` (synchron, blockiert die Seite). Im Browser mit `?fakeboard` nachgestellt: Der Knopf blieb nach dem Klick zwischen unter 0,15 s und 4,8 s frei (je nach Auslastung, am längsten bei der ersten Übertragung nach dem Laden), und ein zweiter Klick in dieser Zeit startete eine zweite, gleichzeitige Übertragung. | Beide teilen sich Mitschnitt und rohe REPL. Wie es ausgeht, hängt vom Takt ab: Im Browser liefen beide einmal sauber durch; in der Prüfung (zweiter Start mitten im Skript des ersten) scheitern beide und flashen beide (zwei Flash-Abläufe zugleich auf einer DAPLink sind unerprobt). | In `uebertragen` eine Sperre (`if (this.laeuft) return false`, Freigabe im `finally`); in `handleUebertragen` den Klick sofort sperren, nicht erst nach `erzeugeHex()`. |
| `zeichenverlust` | Nach dem Schreiben wird nichts zurückgelesen. Geht auf dem Weg DAPLink → UART ein Zeichen verloren, liegt eine verfälschte `main.py` auf dem Board, und `uebertragen` meldet „schnell“. | Unbekannte Wahrscheinlichkeit (die 5 ms Pause je 32 Zeichen soll es verhindern; belegt ist es nicht). Folge: seltsamer SyntaxError auf dem Board oder ein stillschweigend anderes Programm. | Nach jeder Datei die Größe zurücklesen (in der rohen REPL etwa `print(os.stat(name)[6])`; die Firmware kennt `stat`, am Gerät gegenprüfen) und bei Abweichung auf den Vollflash zurückfallen. Die Prüfung steht bereit; die Nachbildung müsste dafür `print` und `os.stat` lesen können (`leseSkript`). |
| `emoji-grenze` | `dateiSchreibProgramm` schneidet mit `slice` nach UTF-16-Einheiten. Ragt ein Emoji über die 128er-Grenze, wird aus seinen beiden Hälften je ein U+FFFD. | Nur Text mit Zeichen außerhalb der Grundebene an genau dieser Stelle; das Programm läuft, der Text ist verfälscht. | An Codepunkt-Grenzen schneiden (`for (const zeichen of inhalt)`) oder erst kodieren und dann Bytes trennen. |

### Gegenprobe: schützen die Prüfungen wirklich?

„Ein Test, der nie rot wird, schützt nichts“ (docs/TESTEN.md). Deshalb wurden 30 Verschlechterungen von `calliope.ts`, `repl.ts` und `boardFehler.ts` jeweils nur im Speicher eingebaut (esbuild-Plugin mit `onLoad`, Dateien im Projekt unberührt), `boardcheck` damit neu gebündelt und gestartet: Treiber nicht abräumen, `main.py` vor den Treibern, Schreibzugriffe zu 64 Zeichen, Rückfall-Merker weg oder nicht zurückgesetzt, `ROH_AUS` im Fehlerfall weg, 9600 statt 115200 Baud, falsche USB-Produktnummer, `beiAbziehen` vergisst die Verbindung, Mitlesen nach dem Flashen nicht neu gestartet, Fortschritt oder Status nicht gemeldet, Fehlertext des Boards ignoriert, kein Neustart, ein Strg-C statt zwei, Standardweg ohne Filter, Abonnement nicht abgemeldet, veraltete Antwort im Mitschnitt, Backslash, Anführungszeichen oder Hexwerte falsch maskiert, Strg-C als Absturz gemeldet, halbe Fehlerzeile gemeldet, REPL-Geplapper in der Konsole und weitere. **Alle 30 ließen mindestens eine Prüfung rot werden.** Dabei fiel eine schwache Prüfung auf (die Absturzmeldung in Häppchen zählte die Meldungen schon beim ersten Treffer); sie wartet jetzt auf die ganze Ausgabe.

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
| `stumm` | die REPL schweigt immer: jede Übertragung ist ein Vollflash |
| `ohne-seriell` | keine serielle Konsole (Hinweis in der App, Übertragung nur per Flash) |
| `kein-usb` | Verbinden scheitert („Ein anderes Programm benutzt den Calliope mini …“) |
| `flashfehler` | Flashen scheitert („Flash error“) |
| `absturz` | `main.py` stürzt nach dem Neustart mit einem NameError ab (rotes Banner) |
| `platz=BYTES` | kleines Dateisystem, z. B. `platz=2048` |
| `abziehen=N` | nach N Schreibzugriffen wird das Board abgezogen |
| `rahmen=N` | höchstens N Bytes je serieller Antwort (zerhackt die Ausgabe) |
| `langsam` | Abfrage wie am echten Gerät (50 ms) und sechs Sekunden Flashen |

Ohne `langsam` flasht das Fakeboard im Browser in 1,5 s, damit man den Fortschritt sieht. Ein unbekanntes Szenario warnt in der Konsole und wird ignoriert.

In der Browser-Konsole steht das Board als `window.fakeboard`:

- ansehen: `dateien()` (Name → Text), `text('main.py')`, `bytes(name)`, `dateiNamen()`, `zustand` (`repl`, `roh`, `programm`, `stumm`), `verbunden`, `baud`, `liest`, `flashAufrufe`, `chunksFrei()`, `protokoll` (Zeilen), `skripte` (was die rohe REPL ausgeführt hat), `schreibAufrufe`
- eingreifen: `sende('Hallo\r\n')` (das „Programm“ schreibt), `abziehen()` oder `abziehen('ereignis-danach')`, `anstecken()`

Playwright im Testbau: `page.goto('/?fakeboard=fremd')`, Verbinden und Übertragen klicken, danach `page.evaluate(() => window.fakeboard.dateien())`. Für dieselbe Adresse bleibt es dasselbe Board (React hängt in der Entwicklung doppelt ein, dabei sollen die Dateien nicht verloren gehen); ein Neuladen der Seite beginnt mit einem frischen Board.

## Was nachgebildet ist, und was nicht

**Nachgebildet** (und gegen die Quelle geprüft, siehe die erste Gruppe der Prüfungen):

- DAPLink über dapjs: `connect`, `disconnect`, Baudrate (bei falscher Rate versteht das Board nichts), `startSerialRead` als Endlosschleife, die nur liest, solange jemand zuhört; Antworten zu höchstens 62 Bytes; `serialWrite` mit höchstens 62 Zeichen (sonst `RangeError` wie in dapjs); `flash` liest die `.hex` mit derselben Bibliothek wie `buildHex`, meldet den Fortschritt wie dapjs und lehnt kaputte oder zu große Abbilder mit „Flash error“ ab; Abziehen in beiden Ereignisreihenfolgen.
- MicroPython: normale REPL (Strg-A/B/C/D), rohe REPL (`OK`, Standardausgabe, `\x04`, Fehlerausgabe, `\x04>`), laufendes Programm mit `KeyboardInterrupt` bei Strg-C, Neustart (`MPY: soft reboot`) mit anschließendem Start von `main.py`.
- Dateisystem: Chunks zu 128 Bytes wie in microbit-fs, `open(…, 'wb')` verwirft die alte Datei, ENOSPC mit Teilschreiben, `os.remove`.

**Nicht nachgebildet:**

- Zeitverhalten der USB-Verbindung und der UART (ob 5 ms Pause genügen, ob 120 ms nach Strg-C reichen). Es gibt nur `abfrageMs`, `flashDauerMs` und die Hilfe `verliertZeichen(nummer, byte)`, mit der man einen Verlust einbauen kann.
- Verschleiß des Flash-Speichers, Speichermangel (`MemoryError`), Bluetooth (dafür gibt es `check:bluetooth`).
- Echte Python-Semantik. Der kleine Leser versteht genau die Formen aus `repl.ts` und `calliope.ts` (`f=open(b'…','wb')`, `f.write(b'…')`, `f.close()`, `import os`, `try: os.remove('…') / except OSError: pass`) und lehnt alles andere mit `SyntaxError: invalid syntax (fakeboard: …)` ab, statt es still zu schlucken. Ändert jemand die Skripte in `repl.ts`, wird die Prüfung rot, bis `leseSkript` in `fakeBoard.ts` mitzieht; die CPython-Gegenprobe zeigt dann, ob es dasselbe versteht wie Python.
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
