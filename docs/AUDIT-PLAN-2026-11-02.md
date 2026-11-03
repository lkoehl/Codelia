# Codelia: Audit und Plan (2. November 2026)

Ziel: Einsatz im Unterricht, Klasse 9/10, Programmieren des Calliope mini 3 für Anfänger.
Hardware: **nur mini 3** (Entscheidung der Lehrkraft, 2. November 2026).
Der Audit wurde ohne Codeänderung erstellt; Stand: Version 0.3.0, Typprüfung sauber,
85 Blockprüfungen und 36 Regressionen grün. Nichts davon ist am Gerät oder am iPad neu geprüft.

## Leitplanken

- Projekte speichern und wieder laden, auch bei mehreren Tabs; Ablage im Ordner „Projekte“.
- Schlichte Oberfläche: wenig Text, Zusatzinfos hinter einem i-Zeichen.
- Einfach, leicht erweiterbar, anfängertauglich.
- Variablen und Datentypen müssen funktionieren und mitgedacht sein.
- Läuft als Progressive Web App; Programme gelangen zuverlässig auf den Calliope.

## Befunde

### Speichern und Laden
- Kein Ordner „Projekte“: Export ist ein normaler Download (`src/project/file.ts`), keine File System Access API.
- Mehrere Tabs: letzter Schreiber gewinnt; Löschen in einem Tab wird vom Autosave des anderen rückgängig gemacht; Öffnen schreibt das Projekt mit neuem Zeitstempel neu.
- Gemeinsame Schulrechner: alle Projekte eines Browserprofils sind für alle sichtbar und löschbar; Dateien tragen keinen Schülernamen.
- Datenverlust: Browserdaten löschen leert alles; kein `navigator.storage.persist()`, keine Sicherungserinnerung.
- Projekt-Download gibt den Blob-Link sofort frei, der `.hex`-Download erst nach 60 s (Safari/iPad möglicherweise betroffen, ungeprüft).
- Stark: Importprüfung, Rücksetzen bei Ladefehler, ehrliche Speicheranzeige.

### Variablen und Datentypen
- Variable `m` zerstört den Simulator (`m` ist das Maschinenobjekt).
- Namen wie `display`, `sleep`, `music` können Calliope-Funktionen auf dem Board überdecken; Umlaute und Leerzeichen werden zu unlesbaren Namen (`Größe` → `Gr_C3_B6_C3_9Fe`).
- Division: Simulator zeigt `3`, Board `3.0`; Kommazahlen in Ganzzahl-Plätzen verhalten sich unterschiedlich.
- Typen: nur Zahl, Text, Liste. Kein Wahr/Falsch, keine Farbe, kein Umwandeln Text↔Zahl; Listen sind nicht typgeprüft.
- Keine Live-Anzeige der Variablenwerte. Regressionstests decken Variablen und Division nicht ab.

### PWA und Übertragung
- Der schnelle USB-Weg schreibt nur `main.py`; Erweiterungstreiber fehlen auf dem Board.
- Boardfehler sind unsichtbar (`SerialMonitor.tsx` nirgends eingebunden; Toast 8 s, englisch).
- Stilles Auto-Update mitten im Unterricht; kein „Offline bereit“, kein Installationshinweis.
- Absolute Pfade in `index.html`, Canonical/Open-Graph auf die persönliche Domain, kein Manifest-`id`, abweichende Themefarben.
- Bluetooth wird Schülern angezeigt, ist aber am Gerät ungeprüft.

### Oberfläche
- Erste Seite: etwa 9 gleichrangige Bedienelemente; „Übertragen“ erscheint erst nach „Per Kabel verbinden“.
- Dauerhafte Hilfe in der Seitenleiste (ca. 190 Wörter, Fachbegriffe).
- Das „i“ ist ein Buchstabe und öffnet nur Datenschutz/Lizenzen; keine wiederverwendbare Info-Komponente.
- Kontrast Weiß auf Funk (2,8:1), Bodenfeuchte (3,2:1), CO₂ (3,5:1) unter 4,5:1.
- Kein Einsteigermodus, kein Dunkel-/Beamermodus; schmale Ansichten stapeln nur.

### Erweiterbarkeit
- Neuer Block: 4–5 Dateien; neue Erweiterung: etwa 9 Stellen, darunter Textsuche in `buildHex.ts`.
- `App.tsx`: 1368 Zeilen, ca. 49 Hooks. Blockly zwei Hauptversionen zurück (vor dem Pilotversuch nicht ändern).

### Unterricht
- Zehn Beispiele, alle Hardwaretests; keine Lernfolge, kein Beispiel zu Variablen, Schleifen, Listen.
- Kein Lehrkraftmodus (gesperrter Werkzeugkasten, Aufgabendatei, Zurücksetzen).
- Kein Hervorheben des laufenden Blocks, keine Schrittansicht, nur Blockly-Mausbedienung.

## Plan

Aufwand: S unter 1 Tag, M einige Tage, L etwa eine Woche oder mehr.

### Phase 0: Hardware
1. Bestehenden Stand an einem mini 3 prüfen: USB, `.hex` auf MINI, Offline-Neustart, Seriell mit absichtlichem Fehler; am iPad und an einem Schul-Chromebook oder Windows-Laptop.

### Phase 1: Datensicherheit
2. **S** Speicherschicht hinter eine Schnittstelle (list/load/save/delete), `localStorage` als erste Umsetzung; alle Regressionen bleiben grün.
3. **M** „Ordner Projekte verbinden“ (`showDirectoryPicker` in Chrome/Edge/Chromebook, Ordner merken, Berechtigung pro Sitzung erneuern); Safari/iPad: „Speichern als Datei“ über das Teilen-Menü.
4. **M** Mehrere Tabs absichern: Revisionsnummer vor jedem Schreiben, Web Locks je Projekt, Storage-Ereignis; „Als Kopie öffnen“.
5. **S** `storage.persist()`, „zuletzt gesichert vor X“, Erinnerung vor dem Schließen, kein Neuschreiben beim Öffnen, Import behält die Datei-ID („Ersetzen / Kopie“), Schülerkürzel im Dateinamen, ein gemeinsamer sicherer Download.
6. **M** Echte Migrationstabelle je Format; unbekannte Blöcke: „Ohne diese Blöcke öffnen“.

### Phase 2: Variablen und Datentypen
8. **S** Gemeinsame Namensregeln: reservierte Namen (`m`, Calliope-API, Python/JS) für beide Generatoren, Umlaute umschreiben (ä→ae, ß→ss), Regressionstests für `m`, Umlautnamen. *Begonnen am 2. November 2026.*
9. **M** Typmodell auf einer Seite (Zahl, Text, Wahr/Falsch, Liste, dann Farbe: Python- und JS-Darstellung, erlaubte Blöcke); Variablen Wahrheitswert und Farbe; eigene Farbe/Form je Typ.
10. **M** Eine Regel für Zahl→Text und Ganzzahl-Plätze (`int()` im Python, gleiches Abschneiden im Simulator), Block „Text aus Zahl / Zahl aus Text“.
11. **M** Typisierter Listenzugriff; „Typ ändern“ im Variablenmenü.
12. **M** Variablenleiste unter dem Simulator (Name, Typ, Wert), per Info-Icon einblendbar.

### Phase 3: Schlichte Oberfläche
13. **M** `src/ui/` mit `InfoIcon` (echte Schaltfläche, Tippen/Tastatur, 44-px-Trefferfläche, kein reines Hover), `IconButton`, `Dialog`.
14. **M** Kopfleiste: eine Hauptschaltfläche „Auf Calliope“ (Verbinden → Übertragen → `.hex laden`), „Ausprobieren“ neben dem Board, Speicherstatus als Icon, Bluetooth hinter einem Schalter.
15. **S–M** Dauerhafte Hilfe und lange Dialogtexte durch Kurztexte plus i-Zeichen ersetzen; nur den passenden Übertragungsweg zeigen; Icon je Kategorie.
16. **M** Stufe je Projekt (Einsteiger ca. 14 Blöcke / Standard / Alles).
17. **S** Kategoriefarben zentral, sechs zu helle abdunkeln, Kontrastprüfung in `check:blocks`.
18. **M–L** Umschalter Editor/Simulator auf schmalen Geräten, Beamermodus, optional dunkles Design.

### Phase 4: PWA und Übertragung
19. **S** Schneller USB-Weg schreibt alle nötigen Dateien, sonst volles Flashen; Test in `check:hex`.
20. **M** Einklappbares „Ausgabe“-Feld; Boardfehler auf Deutsch, bis zum Schließen sichtbar; Block „Gib aus“ (`print`).
21. **S** Update nur auf Nachfrage und nach dem Speichern; „Offline bereit“; Installationshinweis, auch iPad.
22. **S** `base: './'`, relative Links, Canonical/OG über Umgebungsvariable, Manifest-`id`, eine Themefarbe, USB-Filter oder Hinweis „nur Calliope mini 3“.
23. **S** Nur `woff2` und lateinische Schriften vorhalten; Fehler „Programm zu groß (20 KB)“ auf Deutsch, Größenanzeige.
24. (entfällt: nur mini 3)

### Phase 5: Unterricht
25. **M** Nummerierte Beispielreihe: Hallo, Herz blinkt, Taste A/B, Zähler, Würfel, Wenn/Sonst, Schleife, Text+Zahl, Liste, Funk; einige Lückenprogramme.
26. **M** Aufgabendatei (`.codelia-aufgabe.json`): Startprogramm, erlaubte Blöcke, Zurücksetzen.
27. **M–L** `controls_for` und einfache Funktionen; Hervorheben des laufenden Blocks, Schrittmodus; Tastaturbedienung.
28. **S** Einseitige Einrichtungsanleitung für Lehrkräfte (einmal online öffnen, Home-Bildschirm, Updates).

### Phase 6: Wartbarkeit (nebenbei)
29. **M** `App.tsx` in Hooks aufteilen (Arbeitsraum, Projektsitzung, Seitenleiste), ohne Verhaltensänderung.
30. **M–L** Je ein deklaratives Spec für Blöcke und Erweiterungen; Info-Texte speisen die i-Zeichen.
31. **M** vitest und ein Browser-Rauchtest (Laden, Speichern, Neuladen, Offline).

### Reihenfolge
Schritt 8 zuerst. Danach Phase 1, dann 19–21, dann 13–15, dann 9–12, dann Phase 5.

## Stand der Umsetzung (3. November 2026)

Umgesetzt und committet: Phasen 1 bis 5 (Schritte 2 bis 6, 8 bis 23, 25 bis 28; Schritt 24 entfiel). Danach hat eine
unabhängige Prüfung von Phase 5 echte Fehler gefunden (Rückgängig über ein Zurücksetzen hinaus, Schrittmodus nach
Neustart, Code über Block-Kennungen aus fremden Dateien, Texte der Lernreihe mit falschen Blocknamen u. a.); sie sind
behoben und durch Tests festgehalten. Dazu kamen Browser-Tests mit Galerie und Barrierefreiheitsprüfung, ein Gerätecheck,
eine Nachbildung des Boards (`?fakeboard`), ein Zufallsprüfer (Python gegen Simulator), eine Testklasse mit 182 Dateien
und eine Textprüfung der Lernreihe; siehe [TESTEN.md](TESTEN.md). Alle Prüfungen laufen grün.
**Noch nicht geprüft:** echter mini 3 (USB-Übertragung, schneller Weg mit Treibern, Absturzmeldung), iPad und Chromebook,
Ordnerwahl in Chrome, Screenreader, Funk mit zwei Geräten.

Offen: Typ einer Variablen ändern (Schritt 11), Runden und Rest als Blöcke, dunkles Design, Tastaturbedienung der Blöcke
(Schritt 27), Phase 6 (`App.tsx` aufteilen, Block-Spezifikationen), Blockly zwei Hauptversionen zurück. Ausstehende
Prüfpunkte: Seriell-Dekodierung bei UTF-8-Umlauten über mehrere Abfragen (dapjs), Fehlermeldungen ohne „Error“ im Namen
(StopIteration, SystemExit). Der weitere Weg in Phasen steht in [ROADMAP.md](ROADMAP.md).
