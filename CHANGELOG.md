# Changelog

Alle wichtigen Änderungen an Codelia stehen hier. Das Projekt folgt der
[semantischen Versionierung](https://semver.org/lang/de/).

## Unveröffentlicht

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
