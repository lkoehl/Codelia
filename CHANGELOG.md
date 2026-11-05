# Changelog

Alle wichtigen Änderungen an Codelia stehen hier. Das Projekt folgt der
[semantischen Versionierung](https://semver.org/lang/de/).

## Unveröffentlicht

- Kopfleiste und Knöpfe: Alle Knöpfe und Auswahlfelder (Kopfleiste, Simulator, Fenster) haben dieselbe Höhe, Rundung und Schrift; „Ausprobieren“, „Stopp“ und „Weiter“ sind so hoch wie die Knöpfe oben. Das Logo sitzt mittig zum Namen und öffnet „Über Codelia“ (der Knopf „Über“ entfällt). Der Speicherstand steht als Wort „Gespeichert“ neben dem Projektnamen statt als einzelnes Häkchen darunter. „Projekte“ ist ein Knopf mit Ordnersymbol. Rückgängig und Wiederholen sind ein Doppelknopf. Die Stufenwahl und das Tempo im Simulator sehen aus wie die Knöpfe; das Tempo hat eine eigene Zeile, damit „Schritt für Schritt“ nicht abgeschnitten wird.
- Stufen: „Alles“ heißt jetzt „Erweitert“ (die Kennung `alles` in Dateien bleibt). Die Zählschleife „zähle … von … bis … mit Schritt“ steht nur noch in „Erweitert“ im Werkzeugkasten; eine Aufgabe mit eingeschränktem Werkzeugkasten kann sie weiter freigeben, und eine Schleife im Programm läuft in jeder Stufe.
- Einsteiger: „Zeige Bild“ zeigt die 17 Bilder als kleine 5×5-Matrix im Block und in der Auswahl (statt als Namen); der Block „Setze LED“ (links, mitte, rechts) steht neben „Setze alle LEDs“; „Lichtstärke (%)“ steht bei den Sensoren; „gib aus“ ist ausgeblendet.

- Intern: `App.tsx` ist in Hooks und Komponenten aufgeteilt (von 2161 auf 268 Zeilen); für Kinder und Lehrkräfte ändert sich nichts. 72 neue Browser-Tests halten das bisher nur von Hand sichtbare Verhalten fest.
- Das Fenster „Projekte“ führt Tab und Fokus mit derselben Hilfe wie die übrigen Fenster.

## 0.4.0 — 2026-11-04

- Projekte: Ordner „Projekte“ (Chrome, Edge, Chromebook) als zusätzliche Dateiablage, ein Projekt gehört
  immer nur einem Fenster, Versionsnummer gegen stilles Überschreiben, Import behält die Kennung
  und fragt bei Doppelungen, Migrationstabelle, gekürzte Kopie bei unbekannten Blöcken.
- Variablen und Datentypen: Wahrheitswert und Farbe, geprüfter Listenblock, eine gemeinsame Regel für
  Zahl und Text auf Board und Simulator, ganze Zahlen mit `int()`, Namensregeln (Umlaute, reservierte
  Namen), Variablenleiste im Simulator, Blöcke „Text aus“ und „Zahl aus“. Siehe docs/DATENTYPEN.md.
- Oberfläche: ein Hauptknopf zum Übertragen, i-Zeichen statt langer Hilfetexte, Symbole im
  Werkzeugkasten, Stufen Einsteiger/Standard/Alles, Umschalter Blöcke|Simulator auf schmalen
  Bildschirmen, Beamer-Ansicht, durchgehend ausreichende Kontraste.
- Übertragung und PWA: schneller USB-Weg schreibt auch die Treiberdateien, Absturzmeldungen des Boards
  auf Deutsch, Block „gib aus“ mit Ausgabefeld, Größenfehler verständlich, neue Versionen nur auf
  Nachfrage, Hinweis „läuft ohne Internet“, Installationshinweis, relative Adressen, `CODELIA_SITE_URL`.
- Unterricht: Lernreihe mit elf Programmen (Aufgabenkarte mit Ziel, Schritten und Zusatzaufgabe, drei mit
  absichtlicher Lücke), Aufgabendateien für die Klasse (`.codelia-aufgabe.json`, auch per `?aufgabe=`),
  Einschränkung des Werkzeugkastens, Zurücksetzen, Zählschleife „zähle von bis“, eigene Funktionen,
  Tempo „Langsam“ und „Schritt für Schritt“ mit markiertem Block, Fehlerblock bleibt markiert. Siehe
  docs/EINRICHTUNG-LEHRKRAEFTE.md und docs/LERNREIHE.md.
- Bluetooth-Übertragung ist nur mit `?bluetooth` in der Adresse sichtbar, bis sie am Gerät geprüft ist.
- Korrekturen nach unabhängiger Prüfung der Unterrichtsfunktionen: Der Schrittmodus hängt nach einem Neustart
  nicht mehr fest; „Rückgängig“ führt nicht mehr hinter ein Zurücksetzen oder in ein anderes Projekt;
  Block-Kennungen aus fremden Dateien können keinen Programmcode mehr einschleusen; der Zähler einer
  Zählschleife lässt sich löschen; ein Klassenlink in einem zweiten Fenster landet in der Aufgabe (als Kopie);
  der Aufgabendialog behält den Fokus und schreibt nur Dateien, die sich wieder öffnen lassen; Meldungen
  liegen über Fenstern; Rückfragen sind mit der Tastatur bedienbar (Fokus auf der harmlosen Antwort,
  Escape bricht ab). Blöcke heißen „wenn … dann … sonst“. Auf schmalen Bildschirmen laufen „Langsam“ und
  „Schritt“ weiter, wenn man in den Editor wechselt.
- Gerätecheck im Fenster „Über Codelia“ (HTTPS, USB, Offline-Betrieb, Speichern, Ordner, mehrere Fenster,
  freier Platz); auf Touchgeräten sind alle Bedienelemente mindestens 44 Pixel hoch; das Board im
  Simulator ist für Screenreader eine Gruppe mit bedienbaren Tasten.
- Behoben, gefunden von den neuen Prüfwerkzeugen: Ein Programm mit mehr als 201 Blöcken hintereinander
  ließ sich nach dem Speichern nicht mehr öffnen; ein zweiter Klick auf „Übertragen“ startete eine zweite
  Übertragung; Abziehen mitten im Übertragen ließ die Oberfläche auf „verbunden“ hängen; ein Emoji im
  Programmtext konnte beim schnellen Übertragen zerstört werden; ganze Zahlen ab etwa 3·10¹³ erschienen im
  Simulator mit Nachkommastellen. Sicherungen: Die Fehlermeldung nennt das beschädigte Projekt, die Datei
  trägt das Kürzel, eine Sicherung als Einzelprojekt geöffnet erklärt, was zu tun ist; Projektnamen werden
  von Steuerzeichen befreit, und lange Namen kürzen den Dateinamen.
- Klassenbetrieb: Eine Sicherung mit beschädigten Projekten nennt sie und stellt auf Wunsch die übrigen wieder
  her (auch ohne unbekannte Blöcke); dieselbe Sicherung zweimal legt nichts doppelt an und behält die Zeiten der
  letzten Änderung. Aufgaben ohne Kennung bekommen sie aus dem Inhalt; dieselbe Kennung mit anderem Inhalt fragt
  nach (Lernreihe: der Text folgt der App, der Stand bleibt). Mit eingetragenem Kürzel findet jedes Kind auf einem
  gemeinsam benutzten Gerät seine eigene Aufgabe. Dateien: Latin-1 wird erkannt, absurde Koordinaten und
  Steuerzeichen in Texten bereinigt, gleichnamige Variablen umbenannt, Funktionsaufrufe ohne Definition abgelehnt;
  Meldungen sind Deutsch, eine nicht lesbare Aufgabe in einem Projekt wird gemeldet statt still verworfen.
- Hardwaretest vorbereitet: Im Gerätecheck fragt „Calliope prüfen“ den angeschlossenen Calliope lesend nach Firmware,
  Dateien, freiem Speicher und der Größe von `main.py` und vergleicht sie mit der letzten Übertragung (Zeichenverlust
  auf der Leitung würde so sichtbar); „Bericht kopieren“ legt Gerätecheck, Antworten des Calliope und ein
  Übertragungsprotokoll mit Uhrzeiten in die Zwischenablage (ohne Projekte). Protokollbogen: docs/HARDWARETEST.md.
- Neue Blöcke „Rest von a ÷ b“, „runden“, „aufrunden“, „abrunden“ und die Auswahl „A+B“ im Tastenblock (Knopf „A+B“ im
  Simulator-Bild); Tempo „Text schnell“ für die Laufschrift im Simulator; der Fehlerblock bleibt rot markiert. Leere
  Felder im Block „erzeuge Liste mit“ ergeben 0 oder einen leeren Text statt None, eine neue Zählschleife nimmt eine freie
  Variable. Auf dem Handy braucht der Werkzeugkasten ein Fünftel der Breite, und eine neue Aufgabe ist zugeklappt.
- Simulator gleich Board: Vergleiche mit den Regeln von Python (Listen nach Inhalt, `1 = "1"` ist falsch, Zahl mit Text lässt
  sich nicht ordnen), „ändere um“, Warten, Wiederholen, Funkgruppe und Farben nur mit passenden Werten (sonst ein
  deutscher Fehlersatz am Block, etwa „Eine Variable hat noch keinen Wert“), genau halbe vierte Stellen runden zur
  geraden Ziffer, `1_000` ist eine Zahl, Listen als Text mit Anführungszeichen und Kommazahlen wie in Python, Funk
  sendet nur Text und höchstens 29 Bytes. Der Zufallsprüfer läuft in der CI mit `--streng`.
- Unabhängige Durchsicht (Phase 6, 55 Befunde, Einzelheiten in docs/DURCHSICHT-PHASE-6.md): Der Ordner „Projekte“ sichert alle
  Projekte, auch eine wiederhergestellte Sicherung, und überschreibt nie fremde Dateien; Sicherungen bis 64 MB; das Kürzel gilt
  ohne Groß-/Kleinschreibung; verlorene Blöcke, unlesbare Aufgabenkarten und mehrere betroffene Projekte werden genannt; das Zeichen
  U+FFFD ist kein Kodierungsfehler mehr; ungesicherte Änderungen rettet auch das Verstecken der Seite; „Rückgängig“ bleibt nach einer
  abgelehnten Datei nutzbar; der Hinweis „läuft jetzt auch ohne Internet“ ersetzt keine andere Meldung mehr. Übertragung: Frist für
  jedes USB-Schreiben, eine beendete Sitzung setzt nach dem Neuverbinden nichts mehr, bessere Fehlertexte, keine Dateinamen vom Board
  im Bericht, eine auch nach dem Flash stumme REPL bremst nur zweimal. Simulator gleich Board: Zufallszahl mit `int()` und
  vertauschten Grenzen, `int()` bei Pixel, Ton, Servo, Pin und Listenposition, Listenvariable ohne Wert, „A+B“ als Wahrheitswert.
  Blöcke und Oberfläche: leere Listenfelder ohne Platzhalterblöcke (Zahnrad, Rückgängig und Wiederholen wirken auf echte Blöcke),
  eine Namensliste für die Hilfsfunktionen, am Handy ein Werkzeugkasten ohne abgeschnittene Namen, „Weiter“ überdeckt nichts.
- Schulbau: `npm run build:schule` erzeugt einen fertigen Ordner `Codelia-0.4.0-Schule` samt ZIP-Datei und Anleitung
  (`LIESMICH.txt`) ohne feste Internetadresse, ohne Node und ohne Anfragen an fremde Server. `npm run check:schulbau` prüft den
  Ordner (mit Selbsttest), `npm run test:schulbau` startet ihn im Browser unter einem Unterordner und offline neu. Dabei fielen zwei
  Fehler auf, die behoben sind: Blockly holte Papierkorb und Mauszeiger von einem fremden Server (auch auf der Hauptseite; jetzt
  gehören die Dateien zum Bau und zum Vorrat für den Betrieb ohne Internet), und im Schulbau blieben Zeilen der Vorschaukarte stehen.
- Prüfungen: Fakeboard (Übertragung ohne Calliope, `?fakeboard`), Zufallsprüfer (Python gegen Simulator, mit Selbsttest),
  Testklasse (184 Dateien, 25 Kinder), Textprüfung der Lernreihe, `npm run check`; Browser-Tests mit Playwright (Lernreihe, Aufgaben, mehrere Fenster, Schrittmodus, Offline,
  Barrierefreiheit mit axe, Bildergalerie in vier Größen), `check:regressions` zeigt alle Fehlschläge und
  kennt `NUR="Muster"`. Siehe docs/TESTEN.md.

- Simulator-Einstellungen folgen den angeschlossenen, aktiven Blöcken und bei
  mehrteiligen Sensoren dem ausgewählten Messwert. Projektwechsel setzt den
  Simulator zurück; unbenötigte Regler und der Funk-Testpartner bleiben verborgen.
- Kräftige Blockfarben für klar unterscheidbare Kategorien eingeführt: Blau für
  Anzeige, Grün für Sensoren und Korallrot für Start und Kontrollblöcke.
  Alle Grundfarben erreichen mindestens 4,5:1 Kontrast zur weißen Beschriftung.
- „Ausprobieren“ hervorgehoben und Projektdatei sowie Calliope-Download klarer
  unterschieden.
- Speicherstatus am Projektnamen und dauerhafte Hilfe bei Speicherfehlern ergänzt.
- Projektimport vorab validiert und Laden mit Wiederherstellung abgesichert.
  Das offene Projekt wird nach einer Löschung nicht erneut gespeichert.
- Projektformat 4 nimmt Erweiterungen und Zusatzbereiche mit; ältere Projektdateien
  bleiben importierbar. Eine unvollständige Wiederherstellung wird bei Platzmangel
  zurückgenommen; fehlgeschlagene Altdatenmigration bewahrt das Original.
- Listen-Zugriffe, Division durch null und zusammengesetzte Texte im Simulator
  näher an das Python-Verhalten angeglichen und durch Ausführungstests abgesichert.
- Block-, Hex- und Regressionsprüfungen vor dem Deployment aufgenommen; bisherige
  Asset-Dateien bleiben für noch offene Seiten erreichbar.
- Einstieg und Herzprogramm bleiben schlicht; die Board-Ausgabe bleibt ausgeblendet.

## 0.3.0 — 2026-09-14

- Erweiterungen als scrollbare Kartenauswahl mit eigenen Illustrationen,
  kurzen Beschreibungen und sichtbarem Aktivierungsstatus gestaltet. Die
  Auswahl bleibt beim Hinzufügen und Entfernen geöffnet und passt sich an
  schmale Bildschirme an.
- Listen, Funk, Ton und Pins lassen sich einzeln über die Erweiterungen als
  eigene Kategorien einblenden. Die Auswahl wird auf dem Gerät gespeichert
  und ersetzt den bisherigen Bereich „Fortgeschrittene Blöcke“.
- Tasten, Berührungen, Bewegung und Messwerte unter „Sensoren“ zusammengeführt;
  „Ablauf“ heißt jetzt „Kontrolle“.
- Variablen lassen sich über ein Plus direkt am Startblock anlegen. Neue
  Variablen und Listen erhalten automatisch einen Initialisierungsblock am
  Programmanfang.
- Eigene Listenblöcke zum Hinzufügen, Lesen, Ersetzen und Entfernen von Werten
  sowie zum Prüfen von Länge und Leerzustand ergänzt, einschließlich
  Python- und Simulatorcode. Listen werden getrennt von normalen Variablen
  im Werkzeugkasten angezeigt.
- Simulator-Geräusche durch unterschiedliche Tonfolgen, Rhythmen und
  Wellenformen besser unterscheidbar gemacht.
- Die automatische Sicherungserinnerung aus der Kopfleiste entfernt.
  Projektsicherungen bleiben im Projektfenster verfügbar.

## 0.2.0 — 2026-09-13

- Funkblöcke für Senden, Empfangen und Gruppen ergänzt.
- Simulator kann Funknachrichten eines virtuellen zweiten Calliope empfangen
  und gesendete Nachrichten sichtbar machen.
- Projektsicherungen exportieren und importieren alle lokalen Projekte in einer
  Datei; eine Erinnerung weist auf fällige Sicherungen hin.
- Offline verfügbare Datenschutz-, Lizenz- und Versionsinformationen ergänzt.

## 0.1.0 — 2026-09-11

- Erster vollständiger Blockly-Editor für den Calliope mini 3: lokales
  Speichern, PWA, Simulator, .hex-Erzeugung und WebUSB-Übertragung.
