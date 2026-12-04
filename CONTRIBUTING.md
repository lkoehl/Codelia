# Mitmachen

Danke, dass du Codelia verbessern willst. Codelia richtet sich an Grundschule und
Sekundarstufe I; Oberfläche, Meldungen und Dokumentation sind deutsch.

## Fehler melden

Bitte ein Issue mit diesen Angaben:

- Browser und Gerät (z. B. Chrome auf einem Chromebook, Safari auf dem iPad)
- was du getan hast, was du erwartet hast und was passiert ist
- bei Problemen mit der Übertragung den Bericht aus dem Gerätecheck („Bericht kopieren“)
- wenn möglich die Projektdatei (`.codelia.json`)

Bitte keine Namen oder Daten von Schülerinnen und Schülern in Issues, Dateien oder
Bildschirmfotos. Kürzel wie im Unterricht genügen.

## Code beitragen

1. `npm install`, dann `npm run dev`.
2. Änderung machen. Neue Blöcke brauchen Python-Erzeugung, Simulatorcode und einen
   Eintrag in den Prüfungen (siehe [docs/TESTEN.md](docs/TESTEN.md)).
3. Vor dem Pull Request: `npm run check` und die Browser-Tests
   (`cd tests/e2e && npm ci && npx playwright test`).
4. Im Pull Request kurz schreiben, was sich für Kinder und Lehrkräfte ändert und ob
   es an einem echten Calliope mini 3 geprüft wurde.

Texte in der Oberfläche sind kurz, freundlich und ohne Fachjargon. Die Aufgabenkarten
der Lernreihe nennen Blöcke genau so, wie sie im Werkzeugkasten heißen
(`npm run check:texte` prüft das).

## Lizenz

Mit einem Beitrag stimmst du zu, dass er unter der [EUPL-1.2](LICENSE) steht, wie der
Rest von Codelia; Beiträge zum Unterrichtsmaterial zusätzlich unter CC BY-SA 4.0.
