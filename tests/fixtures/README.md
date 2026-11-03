# Testdateien und Testklasse

Dateien, wie sie im Klassenzimmer vorkommen: alte Formate, abgebrochene Downloads, von Hand veränderte und absichtlich feindliche Dateien. Dazu ein Generator für eine virtuelle Klasse. Beides nutzen die Node-Prüfung `scripts/klassencheck.mjs`, Browsertests (Playwright) und Handproben.

## Inhalt

| Ordner | Inhalt | Gelesen von |
|---|---|---|
| `projekte/` | Projektdateien `*.codelia.json`: gültig, alt (Format 2 und 3), leer, kaputt, riesig, feindlich | `importiereDatei` |
| `aufgaben/` | Aufgabendateien der Lehrkraft `*.codelia-aufgabe.json` | `importiereDatei`, `liesAufgabeDatei` |
| `sammlungen/` | Sicherungen `*.codelia-sammlung.json`, darunter `klasse-25` (25 Kinder, 59 Projekte) | `importiereProjektsammlung` |
| `erwartung.json` | Was der Code mit jeder Datei heute tut | `scripts/klassencheck.mjs`, `klasse.spec.ts` |
| `../e2e/klasse.spec.ts` | Browsertest über alle Dateien | Playwright (`npm run test:e2e`) |

Die Dateinamen sagen, worum es geht (`format3-…`, `name-…`, `proto-…`, `block-id-…`). Fast alle Dateien entstehen in `scripts/klasse/fixtures-bauen.mjs`; dort sieht man, worin sich zwei Dateien unterscheiden. Die Erwartungen stehen bewusst nicht dort, sondern von Hand in `erwartung.json`: Ob eine Datei angenommen wird, soll im Diff sichtbar sein.

## Fehlerfälle auf einen Blick

| Fall | Dateien (Beispiele) | Meldung |
|---|---|---|
| kaputt | `projekte/kein-json`, `abgeschnitten`, `binaer`, `leer-0-bytes`, `html-statt-json`; `sammlungen/kein-json` | „Diese Datei lässt sich nicht lesen. Passt sie zu Codelia?“ |
| keine Projektdatei | `projekte/json-fremdes-objekt`, `workspace-fehlt`, `sammlung-als-einzelprojekt` | „In dieser Datei steckt kein Codelia-Projekt.“ |
| beschädigter Arbeitsraum | `projekte/blockliste-kein-array`, `felder-kein-objekt`, `feld-wert-ungueltig`, `zwei-startbloecke` | „Dieses Projekt lässt sich nicht öffnen …“ oder eine genauere deutsche Meldung |
| zu groß | `projekte/gross-ueber-5mb`, `bloecke-5001-zu-viele`, `verschachtelt-tiefe-201-abgelehnt`; `aufgaben/absurde-laengen-*` | „… zu groß (höchstens 5 MB)“ (Einzeldateien und Aufgaben; Sicherungen dürfen 64 MB groß sein), „… zu groß oder zu tief verschachtelt“, „… zu lang“ |
| zu lang für den Stapel | `projekte/kette-5000-zu-lang`, `aufgaben/kette-5000-zu-lang` (je 300 KB) | „… zu groß oder zu tief verschachtelt“ |
| fremde Version | `projekte/format99-zukunft`, `format5-naechste-version`, `format1-uralt`; `sammlungen/zukunftsformat-in-einem-projekt`; `aufgaben/format-2` | „… aus einer anderen Fassung von Codelia (Format 99, erwartet 4) …“ |
| fremde Version einer Sicherung | `sammlungen/format-2`, `format-99` (Format 3 und 4 gehen: `gueltig-format-3`) | „Diese Projektsicherung stammt aus einer anderen Fassung von Codelia (Format 99) …“ |
| unbekannte Blöcke | `projekte/unbekannte-bloecke`, `proto-blocktyp`; `aufgaben/unbekannter-block`; `sammlungen/unbekannter-block-in-einem-projekt` | „Dieses Projekt enthält 2 Blöcke, die diese Version nicht kennt.“ Hingen bekannte Blöcke in einem unbekannten, steht „, dazu 3 bekannte Blöcke darin“ dabei; bei Sicherungen mit dem Namen des Projekts. Einzeldateien lassen sich mit „unbekannte Blöcke weglassen“ öffnen (`weglassen` in `erwartung.json`). |
| doppelte Kennungen | `projekte/doppelte-block-ids`, `doppelte-block-id-schatten`; `sammlungen/doppelte-block-ids-in-einem-projekt` | „Dieses Projekt enthält ungültige Block-IDs.“ |
| ungültige Kennungen | `projekte/block-id-mit-leerzeichen`, `-anfuehrungszeichen`, `-backslash`, `-zeilenumbruch`, `-umlaut`, `-zu-lang`, `-leer` | dieselbe Meldung; erlaubt sind nur die Zeichen, die Blockly selbst würfelt (`block-id-alle-erlaubten-zeichen`, `block-id-100-zeichen-ok`) |
| gleiche Projektkennungen | `sammlungen/gueltig-gleiche-kennungen` | angenommen: Jedes Projekt einer Sicherung bekommt eine neue Kennung |
| gleiche Aufgabenkennung | `aufgaben/gleiche-kennung-a`, `-b` | angenommen; die Prüfsumme (`fassung`) unterscheidet die beiden, und die App fragt, welche Fassung gemeint ist (`klassenbetrieb.spec.ts`) |
| Aufgabe in einem Projekt beschädigt | `projekte/aufgabe-*`; `sammlungen/aufgabe-unlesbar-in-zwei-projekten` | Das Projekt öffnet ohne Aufgabenkarte; der Hinweis „Die Aufgabe in diesem Projekt konnte nicht gelesen werden …“ (Einzeldatei) oder „Bei 2 Projekten fehlt die Aufgabenkarte …“ (Sicherung) sagt es (`hinweis` in `erwartung.json`) |

## erwartung.json

Ein Eintrag je Datei. Sie beschreibt, was der Code **heute** tut, nicht was er tun sollte.

- `datei`, `importierbar`, `bemerkung`: Pflicht.
- `meldungMuster`: regulärer Ausdruck für die deutsche Fehlermeldung. Pflicht bei abgelehnten Dateien, damit ein geänderter Text auffällt.
- `erwartet`: Prüfung des Ergebnisses. Möglich sind `name`, `id` (`"frisch"` heißt: neue UUID), `erweiterungen`, `zusatzbereiche`, `stufe`, `aufgabe` (true/false oder Teilobjekt; auch dort bedeutet `"id": "frisch"`: bei jedem Öffnen eine neue Kennung), `ausAufgabendatei`, `anzahl` (Sicherungen), `blockTypen`, `keineBlockTypen`, `anzahlBloecke`, `code: "ungueltig"`, `lauf`, `dateinameZuLang`, `rundwegStabil: false`.
- `weglassen`: dasselbe für den Import mit „unbekannte Blöcke weglassen“.
- `chrome`: Abweichung im Browser (`importierbar`, `erwartet`). Node und Chrome lesen Dateien verschieden: `File.text()` in Node kennt nur UTF-8, Chrome erkennt UTF-16 mit Kennung am Anfang. Die Node-Prüfung ignoriert den Schlüssel, `klasse.spec.ts` wendet ihn an. Dazu gehört ein `befund`.
- `befund`: Die Datei zeigt fragwürdiges Verhalten. `check:klasse` listet alle Befunde am Ende. Wird der Code geändert, ändert sich die Erwartung im selben Schritt.

## Neue Datei hinzufügen

1. Datei ablegen: ein `lege("projekte/…", …)` in `scripts/klasse/fixtures-bauen.mjs` ergänzen und `npm run klasse:fixtures` ausführen, oder (Fund aus dem Unterricht) die Datei von Hand in den passenden Ordner kopieren.
2. Eintrag in `erwartung.json` schreiben.
3. `npm run check:klasse`. Fehlt ein Eintrag oder eine Datei, oder passt die Meldung nicht, schlägt die erste Prüfung an. `klasse.spec.ts` nimmt neue Einträge von selbst auf.

`npm run klasse:fixtures -- --pruefen` meldet, wo die Dateien vom Bauskript abweichen. Das ist zu erwarten, wenn sich `src/project/lernreihe.ts` geändert hat: `format4-mit-aufgabe`, `gueltig-lernreihe-4`, `klasse-25` und einige andere entstehen aus der Lernreihe; dann neu bauen und, falls nötig, Zahlen in `erwartung.json` nachziehen.

## Die Prüfung

`npm run check:klasse` braucht weder Browser noch Calliope, nur Node und `python3` (Syntaxprüfung). Sie schickt jede Datei durch dieselben Funktionen wie die App (`importiereDatei`, `importiereProjektsammlung`, `liesAufgabeDatei`, `pruefeArbeitsraum`) und vergleicht Ergebnis und Meldung mit `erwartung.json`. Außerdem prüft sie an einer erzeugten Klasse: Wiederherstellen, Öffnen aller Projekte, Python und Simulator, Aufgabensuche, Export und Import, Aufgabe erstellen (`pruefeEntwurf`), Kennungen, vollen Browserspeicher. Wie `check:regressions` bricht eine rote Prüfung die übrigen nicht ab; am Ende stehen die Fehlschläge, der Exit-Code ist 1. Mit `NUR="Aufgabe erstellen" npm run check:klasse` läuft nur ein Teil. Zum Schluss zeigt sie „Beobachtungen“ (an der Klasse gemessen) und die `befund`-Einträge.

## Die virtuelle Klasse

`scripts/klasse/erzeugen.mjs` baut aus den elf Programmen der Lernreihe eine Klasse mit 30 festen Vornamen (Kürzel: die ersten drei Buchstaben). Jedes Kind hat ein bis vier Projekte mit unordentlichen Namen, geänderten Zahlen und Texten, gelöschten und losen Blöcken, umbenannten Variablen und offenen Lücken. Einige Kinder haben ein halbfertiges oder ein beim Ausprobieren scheiterndes Programm oder dieselbe Aufgabe zweimal. Gleicher `--seed`, gleiche Klasse (Byte für Byte). In den Aufgaben (`aufgabe.fuer`) steht das Kürzel so, wie Kinder es eintragen: sauber, „Mia“, „mia“ oder „MIA “ mit Leerzeichen (`kuerzelSchreibweise` in `klasse.mjs`; `kuerzelEingetragen` in `_klasse`). `klassencheck.mjs` fordert damit, dass die Aufgabensuche Schreibweisen übergeht.

```
npm run klasse:erzeugen -- --schueler 25 --seed 7 --ausgabe /tmp/klasse.codelia-sammlung.json
npm run klasse:erzeugen -- --einzeldateien /tmp/klasse        # MIA-5-Würfel.codelia.json … und _klasse.json
npm run klasse:erzeugen -- --speicher /tmp/speicher.json      # localStorage eines gemeinsam benutzten Geräts
npm run klasse:erzeugen -- --speicher /tmp/mia.json --nur MIA # nur die Projekte eines Kindes
npm run klasse:erzeugen -- --schueler 90 --projekte 150 --aufgaben  # große Klasse, mit Aufgaben aus aufgaben/
```

`--hilfe` zeigt alle Angaben. `--aufgaben` nimmt nur gültige Aufgaben mit fester Kennung und ohne `befund`; kommt eine solche Aufgabendatei dazu, ändert sich die Klasse mit `--aufgaben`. Ohne `--aufgaben` hängt sie nur von der Lernreihe ab (so entsteht `sammlungen/klasse-25`).

## Aus einem Playwright-Test

`klasse.spec.ts` ist ein fertiger Test: Er öffnet jede Datei aus `erwartung.json` im Browser (abgelehnte zeigen ihre Meldung, angenommene öffnen sich ohne Fehler in der Konsole), belegt den Browserspeicher eines Kindes und der ganzen Klasse vor und stellt die Sicherung `klasse-25` wieder her. Mit Chrome 156 laufen alle 185 Prüfungen grün (rund eine Minute). Er liegt in `tests/e2e/`.

Die Bausteine daraus:

`speicherVon()` in `klasse.spec.ts` baut die localStorage-Einträge aus `klasse-25`; dasselbe schreibt `npm run klasse:erzeugen -- --speicher`. Die Schlüssel entsprechen denen der App (`src/project/speicher.ts`, `sicherung.ts`): `codelia.projekt.<id>` (ein Projekt als Text), `codelia.aktuell` (das jüngste Projekt) und `codelia.kuerzel`. Die Projekte tragen ihre ursprünglichen Kennungen; sie sind nicht durch die Wiederherstellung gelaufen. Der Helfer aus `tests/e2e/helfer.ts` nimmt das Objekt direkt:

```ts
import { readFileSync } from "node:fs";
import { startApp } from "./helfer";

const speicher = JSON.parse(readFileSync("/tmp/speicher.json", "utf8"));
await startApp(page, { speicher });
```

Ohne den Helfer geht es mit `page.addInitScript((daten) => { for (const [k, v] of Object.entries(daten)) localStorage.setItem(k, v); }, speicher)`. Das läuft bei jedem Laden, auch nach `page.reload()`; der Helfer schützt davor.

Eine Datei aus diesem Ordner öffnet `setInputFiles` am Dateifeld des Projekte-Fensters. Es gibt zwei: `.first()` für Projekt- und Aufgabendateien („Datei öffnen“), `.nth(1)` für Sicherungen („Sicherung wiederherstellen“). Der Pfad genügt:

```ts
const dialog = await projekteOeffnen(page);
await dialog.locator('input[type="file"]').nth(1).setInputFiles("tests/fixtures/sammlungen/klasse-25.codelia-sammlung.json");
await expect.poll(async () => (await zustand(page)).projekte).toBe(vorher + 59);
```

Fehlermeldungen erscheinen im `.toast`; bei unbekannten Blöcken in einer Einzeldatei fragt die App stattdessen nach (`alertdialog`). Vorsicht beim Prüfen des Hinweises nach Erfolg: Der Hinweis „Codelia läuft jetzt auch ohne Internet“ des Service Workers kann ihn überdecken; `klasse.spec.ts` prüft darum den Zustand (`zustand(page)`) und sammelt Fehlerhinweise mit einem `MutationObserver` (`merkeHinweise`). In Node liefern `erzeugeKlasse()`, `speicherEintraege()` und `einzeldateien()` aus `scripts/klasse/klasse.mjs` dasselbe ohne Umweg über Dateien.

## Skriptzeilen für package.json

```
"check:klasse": "esbuild scripts/klassencheck.mjs --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.cache/klassencheck.mjs --log-level=warning && node node_modules/.cache/klassencheck.mjs",
"klasse:erzeugen": "esbuild scripts/klasse/erzeugen.mjs --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.cache/klasse-erzeugen.mjs --log-level=warning && node node_modules/.cache/klasse-erzeugen.mjs",
"klasse:fixtures": "esbuild scripts/klasse/fixtures-bauen.mjs --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.cache/klasse-fixtures.mjs --log-level=warning && node node_modules/.cache/klasse-fixtures.mjs"
```
