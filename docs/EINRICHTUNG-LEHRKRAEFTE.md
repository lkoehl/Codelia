# Codelia im Unterricht einrichten

Eine Seite für Lehrkräfte: Was Sie brauchen, wie Sie Codelia bereitstellen, Aufgaben verteilen und Projekte sichern lassen. Die Lernreihe mit Lösungen steht in [LERNREIHE.md](LERNREIHE.md).

## 1. Was Sie brauchen

- **Calliope mini 3** (kein älteres Modell) und ein USB-Kabel, das auch Daten überträgt, nicht nur lädt. Ohne Calliope geht alles im Simulator.
- **Chrome oder Edge** am Computer oder Chromebook, wenn direkt per USB übertragen werden soll. In Safari, Firefox und am iPad geht der Weg über die `.hex`-Datei: herunterladen und auf das Laufwerk „MINI“ kopieren.
- **Eine Adresse mit HTTPS** (Schulserver oder Webspace). Ohne HTTPS laufen weder Offline-Betrieb noch USB-Übertragung; nur `localhost` ist ausgenommen.

## 2. Bereitstellen

1. Sie bekommen einen fertigen Ordner `Codelia-<Version>-Schule` (oder die gleichnamige ZIP-Datei) mit einer `LIESMICH.txt`. Node und npm brauchen Sie dafür nicht; der Ordner trägt keine Adresse der Hauptseite (codelia.lukaskoehl.de). Wie er entsteht, steht in [release.md](release.md) (Abschnitt „Schulbau“), die Anleitung für die Schule in [SCHULBAU.md](SCHULBAU.md).
2. Den Ordner auf den Server kopieren, ein Unterordner genügt. Die Adresse mit „/“ am Ende aufrufen. Ein Doppelklick auf `index.html` geht nicht: Offline-Betrieb und USB brauchen eine Webadresse (zum Ausprobieren auf dem eigenen Rechner: `python3 -m http.server 8080` im Ordner, dann `http://localhost:8080/`).
3. Keine Konten, keine Cloud, keine Auswertung: Alles bleibt im Browser der Schülerinnen und Schüler.

## 3. Einmal online öffnen, danach offline

- Beim ersten Aufruf lädt der Browser alles Nötige (etwa 3 MB). Danach meldet Codelia „läuft jetzt auch ohne Internet“.
- Als App installieren: Chrome oder Edge zeigen ein Symbol in der Adressleiste; in Codelia unter „Über“ steht außerdem „Codelia installieren“. Am iPad: Teilen → „Zum Home-Bildschirm“.
- Eine neue Version erscheint als Hinweis „Jetzt aktualisieren“ und wird nie mitten in der Stunde eingespielt. Sie gilt nach dem Klick oder sobald alle Codelia-Fenster einmal geschlossen waren.

## 4. Projekte sichern

- Projekte liegen im Browser, **pro Browserprofil**. Auf Geräten, die sich mehrere teilen, sehen alle alle Projekte. Besser: Jede Schülerin und jeder Schüler sichert in die eigene Ablage. Wird das Profil beim Abmelden zurückgesetzt oder der Browserspeicher gelöscht, sind auch die Projekte weg; dann hilft nur die eigene Ablage.
- **Ordner „Projekte“** (Chrome, Edge, Chromebook): Im Fenster „Projekte“ den Ordner wählen, zum Beispiel auf dem Schullaufwerk. Beim Wählen kommen alle Projekte dieses Browsers als Dateien in den Ordner, danach jede Änderung; die Meldung nennt die Zahl, und was sich nicht schreiben ließ, steht ebenfalls dort. Liegt im Ordner schon eine Datei gleichen Namens, die zu einem anderen Projekt gehört (zum Beispiel von einem anderen Gerät oder nach zurückgesetztem Profil), bleibt sie unberührt: Das Projekt bekommt einen eigenen Namen mit einem Stück seiner Kennung. Nach einem Neustart fragt der Browser kurz nach der Erlaubnis („Ordner freigeben“). Ist der Ordner verbunden, wenn eine Sicherung wiederhergestellt wird, kommen die neu wiederhergestellten Projekte sofort auch als Dateien in den Ordner; die Meldung nennt die Zahl, und was sich nicht schreiben ließ, steht ebenfalls dort.
- **„Dein Kürzel“** im selben Fenster setzt ein Kürzel vor jeden Dateinamen, damit nichts verwechselt wird.
- iPad und Safari: „Projektdatei sichern“ lädt die Datei herunter; später „Datei öffnen“.
- Ist ein Projekt schon in einem anderen Fenster offen, arbeitet das zweite Fenster an einer Kopie oder öffnet das nächste freie Projekt.
- **Sicherung wiederherstellen** („Projekte“ → „Sicherung wiederherstellen“): Ist ein Projekt in der Datei beschädigt, nennt Codelia es mit Grund und stellt auf Wunsch die übrigen wieder her. Blöcke aus einer neueren Fassung lassen sich weglassen; sind mehrere Projekte betroffen, nennt die Rückfrage das erste und sagt, in wie vielen weiteren es ebenso ist, und zählt die fehlenden Blöcke aller Projekte zusammen, dazu die bekannten Blöcke, die in einem fehlenden Block hingen und dabei mit verschwinden. Lässt sich die Aufgabenkarte eines Projekts nicht lesen (zum Beispiel aus einer neueren Fassung), kommt das Programm trotzdem zurück; der Hinweis am Ende nennt, bei wie vielen der neu wiederhergestellten Projekte die Karte fehlt (schon vorhandene Projekte zählen nicht). Dieselbe Sicherung zweimal wiederherzustellen legt nichts doppelt an; was sich seit der Sicherung geändert hat, kommt als eigenes Projekt dazu. Die Zeit der letzten Änderung bleibt erhalten, auch bei einem Projekt, das beim Sichern gerade offen und unverändert ist, und der Dateiname einer Sicherung trägt das Kürzel. Eine Sicherung darf bis zu 64 MB groß sein (mehrere Tausend Projekte); wäre sie größer, bricht „Alle Projekte sichern“ mit einer Meldung ab, statt eine Datei zu schreiben, die sich nicht wieder einlesen ließe.
- **Gemeinsam benutzte Geräte:** Jedes Kind trägt im Fenster „Projekte“ sein **eigenes Kürzel** ein, das in der Klasse nur einmal vorkommt, und zwar bevor es eine Aufgabe oder Lernreihe zum ersten Mal öffnet. Groß- und Kleinschreibung und Leerzeichen am Rand zählen nicht („Mia“, „mia“ und „MIA “ sind dasselbe Kürzel). Dann findet jedes Kind seine eigene Aufgabe wieder, und niemand landet im Projekt eines anderen Kindes. **Zwei Kinder mit demselben Kürzel teilen sich die Aufgabe.** Trägt ein Kind das Kürzel erst nachträglich ein, findet Codelia die frühere Arbeit nicht in der Aufgabe und legt ein neues Projekt an; die frühere Arbeit steht weiter in der Projektliste. Ohne Kürzel öffnet sich weiter das jüngste Projekt zu dieser Aufgabe ohne Kürzel. Neben dem Feld erklärt ein i-Zeichen das in zwei kurzen Absätzen.

## 5. Aufgaben an die Klasse verteilen

1. Programm bauen, das die Klasse als Startpunkt bekommen soll.
2. **Projekte → „Für Lehrkräfte“ → „Als Aufgabe für die Klasse speichern …“**. Titel, Schritte (eine Zeile je Schritt) und Zusatzaufgabe eingeben. Mit den Häkchen legen Sie fest, welche Bereiche des Werkzeugkastens zur Verfügung stehen: alles angehakt heißt keine Einschränkung. Die Stufe aus der Kopfleiste (Einsteiger, Standard, Erweitert) wird mit in die Aufgabe gespeichert: vor dem Speichern also die gewünschte Stufe einstellen.
3. Die Datei `….codelia-aufgabe.json` verteilen (Lernplattform, Laufwerk). Schülerinnen und Schüler öffnen sie über **Projekte → „Datei öffnen“** und bekommen ein eigenes Projekt mit der Aufgabenkarte. „Zurücksetzen“ stellt das Startprogramm wieder her. Dieselbe Aufgabe wird nicht doppelt angelegt.
4. Alternative ohne Dateiübergabe: Die Aufgabendatei in einen Ordner neben Codelia legen (zum Beispiel `aufgaben/`) und diesen Link weitergeben, auch als QR-Code: `https://…/?aufgabe=aufgaben/zaehler.codelia-aufgabe.json`. Nur Dateien von derselben Adresse werden geladen; das Laden braucht Netz.
5. Die Einschränkung ist eine Hilfe, kein Schutz: Wer will, öffnet ein anderes Projekt.
6. Aufgabe geändert (Tippfehler, neue Blöcke)? Speichern Sie sie noch einmal über denselben Dialog: Jede gespeicherte Datei bekommt eine neue Kennung, die Klasse öffnet sie als neue Aufgabe, und der bisherige Stand bleibt als eigenes Projekt erhalten. Auch wenn Sie die Datei von Hand ändern und die Kennung lassen, erkennt Codelia den neuen Inhalt: Wer die Aufgabe schon geöffnet hat, wird gefragt, ob er die neue Fassung als neues Projekt öffnen oder bei seinem Stand bleiben möchte.

Die Lernreihe (elf Programme) ist schon eingebaut: **Projekte → Beispiele**. Wird ein Programm der Lernreihe gelöscht, legt derselbe Weg es neu an (mit dem Startprogramm, ohne den früheren Stand). „Zurücksetzen“ in der Aufgabenkarte überschreibt den Stand nach einer Rückfrage.

## 6. Im Unterricht

- **Stufe** (Kopfleiste): Einsteiger zeigt etwa 20 Blöcke (mit Bildauswahl, Lichtstärke und den drei LEDs einzeln, ohne „gib aus“ und ohne Zählschleife), Standard alle Blöcke außer der Zählschleife, Erweitert dazu die Zählschleife und sämtliche Erweiterungen. In gespeicherten Projekten und Aufgabendateien heißt „Erweitert“ weiter `alles`. Ein Block, der schon im Programm steht (zum Beispiel die Zählschleife in Programm 7 der Lernreihe), läuft in jeder Stufe. In der Lernreihe lässt sich die Stufe frei umstellen; „Zurücksetzen“ stellt die Stufe des Programms wieder her (Programm 1 bis 4: Einsteiger, ab Programm 5: Standard). Gesperrt ist die Auswahl nur bei Aufgaben, die den Werkzeugkasten einschränken.
- **Beamer-Ansicht** (Symbol in der Kopfleiste) macht Oberfläche und Blöcke größer, auf Bildschirmen ab etwa 1100 Pixel Breite.
- **Tempo** im Simulator: „Text schnell“ lässt nur die Laufschrift schneller laufen (der Calliope selbst nicht); „Langsam“ und „Schritt für Schritt“ markieren den laufenden Block. Bei einem Fehler bleibt der betroffene Block rot markiert. Unter dem Simulator stehen alle Variablen mit Typ und Wert. Der Knopf „A+B“ über der Matrix drückt beide Tasten zugleich.
- Auf kleinen Bildschirmen schaltet „Blöcke | Simulator“ zwischen Programm und Simulator um. Am Handy (hochkant und quer) zeigt der Werkzeugkasten nur Symbole mit kleinem Namen, und eine neu geöffnete Aufgabe ist zugeklappt („Aufgabe lesen“); auch „Zurücksetzen“ klappt sie dort nicht wieder auf. Quer ist die Seitenleiste mit dem Simulator schmaler, damit für die Blöcke Platz bleibt. Das gilt für jedes Fenster bis etwa 640 Pixel Höhe, auch am Laptop oder Tablet quer.

## 7. Calliope verbinden und übertragen

1. Calliope per USB anschließen, in Chrome oder Edge **„Calliope verbinden“**, das Gerät im Browserfenster wählen.
2. **„Übertragen“**. Beim ersten Mal wird die Firmware mit geschrieben (geschätzt rund 10 Sekunden), danach geht es deutlich schneller (geschätzt unter einer Sekunde). Beide Zeiten sind Richtwerte und an einem Schulgerät nicht gemessen.
3. Stürzt das Programm auf dem Calliope ab, erscheint eine Meldung auf Deutsch; die Originalmeldung steht hinter dem i-Zeichen. „Gib aus“ schreibt in das Feld „Ausgabe vom Calliope“.
4. Findet der Browser das Gerät nicht: anderes Kabel oder anderen Anschluss probieren und andere Fenster schließen, die den Calliope benutzen (zum Beispiel MakeCode). Auf verwalteten Geräten kann die Schule den USB-Zugriff von Webseiten sperren. Als Ausweg bleibt die .hex-Datei: in Chrome und Edge der Pfeil nach unten in der Kopfleiste, in anderen Browsern die Schaltfläche „.hex laden“; die Datei dann auf das Laufwerk „MINI“ kopieren. Das geht nur, wenn der Rechner USB-Laufwerke zulässt; an manchen Schulrechnern ist das gesperrt.
5. Bluetooth-Übertragung ist noch nicht am Gerät geprüft und deshalb ausgeblendet (zum Testen `?bluetooth` an die Adresse hängen).

## 8. Vor der ersten Stunde (15 Minuten)

Dies wurde am Rechner geprüft, aber **noch nicht an einem echten Calliope, iPad oder Chromebook**. Bitte einmal selbst durchspielen:

- [ ] Seite aufrufen, Hinweis „läuft jetzt auch ohne Internet“ abwarten, WLAN aus, Seite neu laden.
- [ ] Programm 1 öffnen, im Simulator ausprobieren, per USB übertragen.
- [ ] Programm 8 übertragen, vorher den Text „41“ in „abc“ ändern: Kommt die deutsche Fehlermeldung, und steht sie lange genug da?
- [ ] Programm 5 übertragen und schütteln: Erscheint eine Zahl von 1 bis 6?
- [ ] Programm 6 übertragen und die Hand über die Matrix halten: Gehen die bunten LEDs an und aus, und bei welchem Wert? (Die bunten LEDs und die Lichtmessung mit der Matrix sind noch nicht am Gerät geprüft.)
- [ ] Programm 10 auf zwei Calliope in derselben Funkgruppe: Kommt die Nachricht an?
- [ ] Ordner „Projekte“ wählen, etwas ändern, Datei im Ordner prüfen; Chrome neu starten und „freigeben“.
- [ ] Am iPad: `.hex` laden, auf „MINI“ kopieren; Projektdatei sichern und wieder öffnen.
- [ ] Eine eigene Aufgabe speichern und auf einem zweiten Gerät öffnen.
- [ ] **Über Codelia → Gerät prüfen** (mit angeschlossenem Calliope auch **Calliope prüfen**): Alles in Ordnung? Mit **Bericht kopieren** lässt sich das Ergebnis in eine Nachricht einfügen; es enthält keine Projekte.

Der ausführliche Bogen mit Erwartungen und Platz für Ergebnisse steht in [HARDWARETEST.md](HARDWARETEST.md).
