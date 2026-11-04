# Hardwaretest: Protokollbogen

Alles in Codelia ist am Rechner geprüft, **nicht** am echten Calliope mini 3, am iPad und am Chromebook ([TESTEN.md](TESTEN.md)). Dieser Bogen holt das nach. Laut [PLAN.md](PLAN.md) wurde am 11.09.2026 (Stand `fbc3e5d`) einmal von Hand am Gerät beobachtet, dass `main.py` über die REPL ankommt; ein Protokoll dieses Tests gibt es nicht. Seitdem wurden ein Skript je Datei, die Treiberdateien über die REPL, das Aufräumen alter Treiber und das Zerlegen der Antwort geändert. Der heutige Stand ist am Gerät nicht geprüft; maßgeblich ist dieser Bogen. Er ist nach Risiko geordnet: Stufe 1 entscheidet, ob der Unterricht überhaupt klappt, Stufe 3 ist gut zu wissen. Wer nur eine Viertelstunde hat, macht Stufe 1.

Dauer: Stufe 1 etwa 20 Minuten, alles am Computer etwa eine Stunde, iPad und Chromebook je 15 Minuten.

## Vorbereitung

- Codelia über HTTPS aufrufen (Schulserver oder die Hauptseite). Einmal online öffnen und warten, bis „läuft jetzt auch ohne Internet“ erscheint.
- Calliope mini 3, USB-Kabel, das Daten überträgt (nicht nur lädt), Chrome oder Edge am Computer.
- Das Ergebnis jedes Schritts in die Tabelle eintragen: ✓ geklappt, ✗ nicht geklappt, – nicht geprüft. Bei ✗ eine Zeile Notiz: Was war zu sehen?

## So kommt ein Ergebnis zu mir, ohne dass ich das Gerät habe

**Über Codelia → Gerät prüfen → (bei angeschlossenem Calliope) Calliope prüfen → Bericht kopieren**, dann in eine Nachricht einfügen. Der Bericht enthält den Gerätecheck, die Antworten des Calliope und das Übertragungsprotokoll mit Uhrzeiten und Dauer („Dauer: 640 ms“); keine Projekte und keine Programme. Von den Dateien auf dem Calliope stehen nur `main.py` und die Treiber von Codelia mit Namen darin; jede andere Datei erscheint als `'…'`, weil ihr Name von einem Kind stammen kann. Steuerzeichen werden als `\x04` geschrieben. „Calliope prüfen“ liest nur, hält aber das Programm kurz an, und es startet danach neu.

Zu jedem ✗ bitte einen Bericht, direkt danach kopiert. Bei einer Fehlermeldung der App zusätzlich die Originalmeldung hinter dem i-Zeichen.

## Stufe 1: ohne das geht der Unterricht nicht

| Nr | Schritt | Erwartung | Ergebnis | Notiz |
| --- | --- | --- | --- | --- |
| 1.1 | **Calliope verbinden** klicken, im Browserfenster das Gerät wählen | Status „verbunden“; im Fenster steht ein Gerät mit „DAPLink“ oder „Calliope“ im Namen | | Name im Fenster: |
| 1.2 | Programm 1 öffnen, **Übertragen** (erstes Mal auf diesem Calliope) | Hinweis „Beim ersten Mal wird die Firmware mit geschrieben“; nach etwa 10 Sekunden (bei fremder Firmware wartet die App vorher 2,5 Sekunden auf die REPL) zeigt der Calliope das Programm; im Bericht steht „flashe vollständig“ | | Dauer laut Bericht: |
| 1.3 | **Ohne neu zu verbinden**: im Programm etwas ändern (anderer Text), **Übertragen** | Schon der schnelle Weg, auch direkt nach dem Vollflash aus 1.2: ein, zwei Sekunden; der Calliope zeigt das geänderte Programm; im Bericht steht „über die REPL übertragen“, nicht „schneller Weg übersprungen“ und nicht „flashe vollständig“ | | Dauer laut Bericht: |
| 1.4 | **Calliope prüfen** (Über Codelia → Gerät prüfen) direkt nach 1.3 | Vier Zeilen, alle ✓: „Calliope mini: antwortet“, „main.py: N Bytes, gleich lang wie übertragen“, „Dateigröße lesen: geht“, „Freier Speicher“; der Calliope startet danach sein Programm neu. Die Prüfung vergleicht nur die Länge von `main.py` mit dem, was übertragen wurde: Der Inhalt selbst wird nicht verglichen, und die Treiberdateien prüft sie nicht | | Bei ✗ oder Abweichung: Bericht |
| 1.5 | Zehnmal hintereinander kleine Änderung und **Übertragen** (ohne neu zu verbinden), danach 1.4 | Jedes Mal ohne Fehlermeldung und schnell, im Bericht jedes Mal „über die REPL übertragen“ und nie ein weiteres „flashe vollständig“; die Prüfung zeigt „gleich lang wie übertragen“ | | Wie oft ging es schief, kam ein Vollflash dazwischen: |
| 1.6 | Programm 10 (das größte der Lernreihe, rund 900 Bytes) übertragen. Dann Blöcke kopieren und einfügen, bis die Prüfung bei „main.py“ mehr als 2000 Bytes zeigt; wieder übertragen, danach 1.4 | Läuft auf dem Calliope; die Prüfung zeigt „gleich lang wie übertragen“. Je länger das Programm, desto eher gingen Zeichen verloren | | Größe in Bytes: |
| 1.7 | Auf dem Computer **.hex laden**, die Datei auf das Laufwerk „MINI“ kopieren | Der Calliope startet neu und zeigt das Programm (dieser Weg muss immer gehen, auch wenn USB gesperrt ist) | | Laufwerk „MINI“ sichtbar? |
| 1.8 | Programm 8 öffnen, den Text „41“ in „abc“ ändern, **Übertragen** | Eine deutsche Fehlermeldung erscheint und bleibt lange genug stehen; die Originalmeldung steht hinter dem i-Zeichen | | Meldung: |

Was nach 1.2 bis 1.5 im Bericht stehen soll:

- **Zeile „dateien“**: Sie stammt aus der Probe von Schritt 1.4 (`os.listdir` in `boardProbe.ts`); die Schritte 1.2, 1.3 und 1.5 führen die Probe nicht aus. Im Bericht steht die Zeile also erst, nachdem **Calliope prüfen** gelaufen ist. Um Reste vom Flash zu sehen, die Prüfung deshalb nach 1.2 einmal zusätzlich ausführen (ohne neu zu verbinden und vor 1.3) und danach den Bericht kopieren. Erwartet: nur `main.py` (und die Treiber, die das Programm braucht, etwa `scd40.py`). Jede andere Datei steht als `'…'` da, ohne Namen: Ein `'…'` ist eine Datei, die nicht von Codelia stammt. Reste vom Flashen, ein `'…'` auf einem frisch geflashten Calliope oder zwei `main.py` wären ein Befund: bitte den Bericht schicken.
- **Braucht 1.3 trotz gelungenem 1.2 wieder rund 10 Sekunden** (im Bericht „schneller Weg übersprungen“ oder „REPL-Weg nicht möglich“): nicht neu verbinden, sondern sofort den Bericht kopieren und schicken. Ein Neuverbinden würde den Zustand verwischen, den wir sehen wollen.
- **Baudrate nach dem Flash** (noch ungeklärt, nur am Gerät zu klären): Die App stellt 115200 Baud beim Verbinden ein, danach wird geflasht. Ob die serielle Leitung nach dem Flashen noch so läuft, zeigt 1.3. Geht 1.3 nicht schnell, bitte gleich danach (ohne neu zu verbinden) ein Programm mit „Gib aus“ übertragen und notieren, ob der Text in „Ausgabe vom Calliope“ erscheint (und lesbar ist oder wirr). Schweigt die REPL auch nach dem Vollflash, wartet die App sie zweimal in Folge je 2,5 Sekunden ab (jede dieser Übertragungen dauert dann rund 12 Sekunden: Warten plus Flashen) und überspringt sie ab der dritten Übertragung, bis neu verbunden wird; im Bericht steht dann bei jeder weiteren Übertragung „schneller Weg übersprungen: in dieser Verbindung schon gescheitert“. Das ist am Fakeboard geprüft (Szenario `stumm`), am Gerät nicht.

Was das Ergebnis von 1.4 bedeutet:

- **„gleich lang wie übertragen“ und „Dateigröße lesen: geht“**: Die Länge stimmt; das beweist nicht, dass jedes Zeichen stimmt (ein vertauschtes Zeichen fiele nicht auf). Der schnelle Weg kann künftig selbst die Länge prüfen und bei Abweichung noch einmal ganz flashen (steht in [ROADMAP.md](ROADMAP.md), Phase 3).
- **„Dateigröße lesen: geht nicht“**, aber „gleich lang wie übertragen“: Das Zurücklesen läuft über die Länge des Inhalts statt über `os.size`.
- **„… statt … Bytes“**: Beim Übertragen gehen Zeichen verloren (der bekannte Mangel `zeichenverlust`). Dann bitte 1.5 und 1.6 mit Bericht wiederholen; die Pausen zwischen den Paketen werden vergrößert.
- **„antwortet nicht“**: Die Firmware auf diesem Calliope meldet sich nicht über die serielle Leitung. Dann gilt der Weg über das ganze Flashen oder die .hex-Datei.

## Stufe 2: ohne das wird der Unterricht mühsam

| Nr | Schritt | Erwartung | Ergebnis | Notiz |
| --- | --- | --- | --- | --- |
| 2.1 | Während einer Übertragung das Kabel ziehen | Deutsche Meldung („wurde abgezogen“), Status „getrennt“; nach Anstecken und „Calliope verbinden“ geht es wieder, auch wenn man schon nach einer Sekunde neu verbindet (**Übertragen** wird nicht stumm ignoriert, und es erscheint keine zweite Meldung) | | |
| 2.2 | WLAN aus, Seite neu laden, Programm 1 öffnen, im Simulator ausprobieren | Läuft ohne Internet | | |
| 2.3 | Chrome oder Edge: Codelia **installieren** (Symbol in der Adressleiste oder „Über“), als App starten, WLAN aus | Eigenes Fenster, läuft ohne Internet | | |
| 2.4 | **Projekte → Ordner wählen** (zum Beispiel auf dem Schullaufwerk), etwas ändern | Im Ordner liegt je Projekt eine Datei (beim Wählen alle Projekte, danach jede Änderung); eine schon vorhandene Datei eines anderen Projekts bleibt unberührt | | |
| 2.5 | Chrome ganz beenden und neu starten, Projekt öffnen | Chrome fragt kurz nach der Erlaubnis („Ordner freigeben“), danach geht es weiter | | |
| 2.6 | Dieselbe Aufgabe oder dasselbe Projekt in zwei Fenstern öffnen | Das zweite Fenster arbeitet an einer Kopie oder öffnet das nächste freie Projekt | | |
| 2.7 | Eine Aufgabe speichern (Projekte → Für Lehrkräfte), auf einem zweiten Gerät öffnen | Aufgabenkarte erscheint, Schritte stimmen | | |
| 2.8 | Gibt der Block „Gib aus“ am Calliope etwas aus? Programm mit „Gib aus“ übertragen | Der Text erscheint in „Ausgabe vom Calliope“ | | |

## Stufe 3: gut zu wissen

| Nr | Schritt | Erwartung | Ergebnis | Notiz |
| --- | --- | --- | --- | --- |
| 3.1 | Programm 5 übertragen, den Calliope schütteln | Eine Zahl von 1 bis 6 erscheint | | |
| 3.2 | Programm 6 übertragen, die Hand über die Matrix halten | Die bunten LEDs gehen an und aus; bei welchem Wert? | | Wert: |
| 3.3 | Programm 10 auf zwei Calliope in derselben Funkgruppe | Die Nachricht kommt an | | |
| 3.4 | Ein Programm mit Servo, SCD40 oder Ultraschallsensor übertragen (wenn vorhanden) | Der Treiber ist auf dem Calliope, das Programm läuft | | Welche Hardware: |
| 3.5 | MakeCode in einem anderen Fenster offen halten, in Codelia **Calliope verbinden** | Verständliche Meldung („Ein anderes Programm benutzt den Calliope mini“) | | |
| 3.6 | Beamer-Ansicht (Symbol in der Kopfleiste) auf dem Beamer | Alles lesbar von hinten | | |

## iPad (Safari)

| Nr | Schritt | Erwartung | Ergebnis | Notiz |
| --- | --- | --- | --- | --- |
| I.1 | Seite aufrufen, **Teilen → Zum Home-Bildschirm**, App starten, Flugmodus an | Läuft ohne Internet | | |
| I.2 | **Über Codelia → Gerät prüfen → Bericht kopieren**, in eine Nachricht einfügen | Der Bericht lässt sich kopieren; „USB-Übertragung: nur .hex-Datei“ | | |
| I.3 | Programm bauen, Blöcke mit dem Finger ziehen, Namen ändern (Bildschirmtastatur), Gerät drehen | Alles gut zu treffen; nichts springt | | Was war schwer zu treffen: |
| I.4 | **.hex laden**, in „Dateien“ speichern, auf den Calliope („MINI“) kopieren | Der Calliope zeigt das Programm (geht nur, wenn das iPad den Calliope als Laufwerk zeigt) | | Laufwerk sichtbar? |
| I.5 | **Projektdatei sichern** und wieder **Datei öffnen** | Das Projekt kommt unverändert zurück | | |

## Chromebook oder Schulrechner

| Nr | Schritt | Erwartung | Ergebnis | Notiz |
| --- | --- | --- | --- | --- |
| C.1 | **Über Codelia → Gerät prüfen → Bericht kopieren** | Zeigt, was die Verwaltung erlaubt (USB, Speicher, Ordner) | | |
| C.2 | **Calliope verbinden** | Entweder verbunden, oder eine verständliche Meldung (bei gesperrtem USB: „Der Browser darf nicht auf den Calliope mini zugreifen (oft sperrt die Verwaltung von Schule oder Gerät den USB-Zugriff) …“); sonst bleibt die .hex-Datei | | USB gesperrt? |
| C.3 | Ordner „Projekte“ auf dem Schullaufwerk | Je Projekt eine Datei; nach Neustart „freigeben“ | | |
| C.4 | Abmelden und neu anmelden, Codelia öffnen | Projekte sind noch da, oder (bei zurückgesetztem Profil) weg; dann ist die Sicherung im Ordner oder als Datei die einzige Rettung | | Profil bleibt erhalten? |

## Weiteres (wenn möglich)

- Screenreader (VoiceOver, NVDA): Menüs und Dialoge ansagen lassen, ein Programm von Hand bauen. Notiz, wo es hakt.
- Nur Tastatur: Kommt man an alle Knöpfe, ohne die Maus zu benutzen? Wo bleibt man hängen?

## Ergebnis zum Einfügen

```text
Gerät: (Computer / iPad / Chromebook), Browser und Version:
Calliope: mini 3, Firmware-Version laut Bericht:
Stufe 1: 1.1 _ 1.2 _ 1.3 _ 1.4 _ 1.5 _ 1.6 _ 1.7 _ 1.8 _
Stufe 2: 2.1 _ 2.2 _ 2.3 _ 2.4 _ 2.5 _ 2.6 _ 2.7 _ 2.8 _
Stufe 3: 3.1 _ 3.2 _ 3.3 _ 3.4 _ 3.5 _ 3.6 _
Auffälligkeiten (je ✗ eine Zeile, dazu der Bericht):
```

Jede Spalte „Ergebnis“ trägt ✓, ✗ oder –. Was nicht am Gerät geprüft wurde, bleibt in den Texten als „nicht am Gerät geprüft“ gekennzeichnet, bis es in diesem Bogen ✓ hat.
