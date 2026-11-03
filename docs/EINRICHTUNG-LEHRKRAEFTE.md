# Codelia im Unterricht einrichten

Eine Seite für Lehrkräfte: Was Sie brauchen, wie Sie Codelia bereitstellen, Aufgaben verteilen und Projekte sichern lassen. Die Lernreihe mit Lösungen steht in [LERNREIHE.md](LERNREIHE.md).

## 1. Was Sie brauchen

- **Calliope mini 3** (kein älteres Modell) und ein USB-Kabel, das auch Daten überträgt, nicht nur lädt. Ohne Calliope geht alles im Simulator.
- **Chrome oder Edge** am Computer oder Chromebook, wenn direkt per USB übertragen werden soll. In Safari, Firefox und am iPad geht der Weg über die `.hex`-Datei: herunterladen und auf das Laufwerk „MINI“ kopieren.
- **Eine Adresse mit HTTPS** (Schulserver oder Webspace). Ohne HTTPS laufen weder Offline-Betrieb noch USB-Übertragung; nur `localhost` ist ausgenommen.

## 2. Bereitstellen

1. `npm install` und `npm run build`. Der Ordner `dist/` ist die fertige Seite: auf den Server kopieren, ein Unterordner genügt. Die Adresse mit „/“ am Ende aufrufen.
2. Für eine Schulinstanz ohne Vorschauangaben bauen: `CODELIA_SITE_URL="" npm run build`. Mehr dazu in [release.md](release.md).
3. Keine Konten, keine Cloud, keine Auswertung: Alles bleibt im Browser der Schülerinnen und Schüler.

## 3. Einmal online öffnen, danach offline

- Beim ersten Aufruf lädt der Browser alles Nötige (etwa 3 MB). Danach meldet Codelia „läuft jetzt auch ohne Internet“.
- Als App installieren: Chrome oder Edge zeigen ein Symbol in der Adressleiste; in Codelia unter „Über“ steht außerdem „Codelia installieren“. Am iPad: Teilen → „Zum Home-Bildschirm“.
- Eine neue Version erscheint als Hinweis „Jetzt aktualisieren“ und wird nie mitten in der Stunde eingespielt. Sie gilt nach dem Klick oder sobald alle Codelia-Fenster einmal geschlossen waren.

## 4. Projekte sichern

- Projekte liegen im Browser, **pro Browserprofil**. Auf Geräten, die sich mehrere teilen, sehen alle alle Projekte. Besser: Jede Schülerin und jeder Schüler sichert in die eigene Ablage.
- **Ordner „Projekte“** (Chrome, Edge, Chromebook): Im Fenster „Projekte“ den Ordner wählen, zum Beispiel auf dem Schullaufwerk. Jedes Projekt wird dort zusätzlich als Datei abgelegt. Nach einem Neustart fragt der Browser kurz nach der Erlaubnis („Ordner freigeben“).
- **„Dein Kürzel“** im selben Fenster setzt ein Kürzel vor jeden Dateinamen, damit nichts verwechselt wird.
- iPad und Safari: „Projektdatei sichern“ lädt die Datei herunter; später „Datei öffnen“.
- Ist ein Projekt schon in einem anderen Fenster offen, arbeitet das zweite Fenster an einer Kopie oder öffnet das nächste freie Projekt.

## 5. Aufgaben an die Klasse verteilen

1. Programm bauen, das die Klasse als Startpunkt bekommen soll.
2. **Projekte → „Für Lehrkräfte“ → „Als Aufgabe für die Klasse speichern …“**. Titel, Schritte (eine Zeile je Schritt) und Zusatzaufgabe eingeben. Mit den Häkchen legen Sie fest, welche Bereiche des Werkzeugkastens zur Verfügung stehen: alles angehakt heißt keine Einschränkung.
3. Die Datei `….codelia-aufgabe.json` verteilen (Lernplattform, Laufwerk). Schülerinnen und Schüler öffnen sie über **Projekte → „Datei öffnen“** und bekommen ein eigenes Projekt mit der Aufgabenkarte. „Zurücksetzen“ stellt das Startprogramm wieder her. Dieselbe Aufgabe wird nicht doppelt angelegt.
4. Alternative ohne Dateiübergabe: Die Aufgabendatei in einen Ordner neben Codelia legen (zum Beispiel `aufgaben/`) und diesen Link weitergeben, auch als QR-Code: `https://…/?aufgabe=aufgaben/zaehler.codelia-aufgabe.json`. Nur Dateien von derselben Adresse werden geladen; das Laden braucht Netz.
5. Die Einschränkung ist eine Hilfe, kein Schutz: Wer will, öffnet ein anderes Projekt.

Die Lernreihe (elf Programme) ist schon eingebaut: **Projekte → Beispiele**.

## 6. Im Unterricht

- **Stufe** (Kopfleiste): Einsteiger zeigt etwa 20 Blöcke, Standard alle, Alles dazu sämtliche Erweiterungen.
- **Beamer-Ansicht** (Symbol in der Kopfleiste) macht Oberfläche und Blöcke größer, auf Bildschirmen ab etwa 1100 Pixel Breite.
- **Tempo** im Simulator: „Langsam“ und „Schritt für Schritt“ markieren den laufenden Block, bei einem Fehler bleibt der betroffene Block markiert. Unter dem Simulator stehen alle Variablen mit Typ und Wert.
- Auf kleinen Bildschirmen schaltet „Blöcke | Simulator“ zwischen Programm und Simulator um.

## 7. Calliope verbinden und übertragen

1. Calliope per USB anschließen, in Chrome oder Edge **„Calliope verbinden“**, das Gerät im Browserfenster wählen.
2. **„Übertragen“**. Beim ersten Mal wird die Firmware mit geschrieben (rund 10 Sekunden), danach geht es in Sekundenbruchteilen.
3. Stürzt das Programm auf dem Calliope ab, erscheint eine Meldung auf Deutsch; die Originalmeldung steht hinter dem i-Zeichen. „Gib aus“ schreibt in das Feld „Ausgabe vom Calliope“.
4. Findet der Browser das Gerät nicht: anderes Kabel oder anderen Anschluss probieren und andere Fenster schließen, die den Calliope benutzen (zum Beispiel MakeCode). Immer möglich: „.hex laden“ und die Datei auf das Laufwerk „MINI“ kopieren.
5. Bluetooth-Übertragung ist noch nicht am Gerät geprüft und deshalb ausgeblendet (zum Testen `?bluetooth` an die Adresse hängen).

## 8. Vor der ersten Stunde (15 Minuten)

Dies wurde am Rechner geprüft, aber **noch nicht an einem echten Calliope, iPad oder Chromebook**. Bitte einmal selbst durchspielen:

- [ ] Seite aufrufen, Hinweis „läuft jetzt auch ohne Internet“ abwarten, WLAN aus, Seite neu laden.
- [ ] Programm 1 öffnen, im Simulator ausprobieren, per USB übertragen.
- [ ] Programm 8 übertragen, vorher den Text „41“ in „abc“ ändern: Kommt die deutsche Fehlermeldung, und steht sie lange genug da?
- [ ] Ordner „Projekte“ wählen, etwas ändern, Datei im Ordner prüfen; Chrome neu starten und „freigeben“.
- [ ] Am iPad: `.hex` laden, auf „MINI“ kopieren; Projektdatei sichern und wieder öffnen.
- [ ] Eine eigene Aufgabe speichern und auf einem zweiten Gerät öffnen.
