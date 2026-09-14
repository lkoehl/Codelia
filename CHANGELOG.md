# Changelog

Alle wichtigen Änderungen an Codelia stehen hier. Das Projekt folgt der
[semantischen Versionierung](https://semver.org/lang/de/).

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
