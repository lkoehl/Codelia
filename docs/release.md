# Release-Ablauf

Diese Schritte sichern einen reproduzierbaren Codelia-Release. Sie gelten für
jede veröffentlichte Version.

1. Versionsnummer in `package.json` und `src/release.ts` erhöhen und den
   Eintrag in `CHANGELOG.md` ergänzen.
2. `npm ci` mit der gelockten Abhängigkeitsversion ausführen, dann
   `npm run check:blocks`, `npm run check:hex`, `npm run check:regressions`
   und `npm run build`.
3. Den Inhalt von `dist/` mit einem frischen Browserprofil prüfen: Start,
   Projektspeichern, Einzel- und Sammlungssicherung, Import, Simulator,
   Download sowie Offline-Neustart.
4. Am echten Calliope mini 3 prüfen: Download auf `MINI`; in Chrome oder Edge
   zusätzlich WebUSB, serielle Ausgabe und Funk mit zwei Boards.
5. Auf dem iPad Safari die Touch-Bedienung und den Dateitransfer auf `MINI`
   durchspielen.
6. Ziel-URL und `base` in `vite.config.ts` überprüfen, dann ausschließlich den
   Inhalt von `dist/` veröffentlichen. Anschließend Offline-Cache und die
   Versionsanzeige erneut kontrollieren.

## Rückfall

Bei einem fehlerhaften Web-Release die vorherige vollständige `dist/`-Version
wieder ausrollen. Vor einem Rückfall die Kompatibilität mit dem inzwischen
gespeicherten Projektformat prüfen: Fassung 0.3.0 kann neue Format-4-Dateien
nicht öffnen. Die Daten bleiben im Browser, benötigen aber einen kompatiblen
Editor. Änderungen am Projektformat brauchen vorab eine getestete Migration;
ohne sie darf kein Release erfolgen.

Asset-Dateien älterer Releases werden während des Deployments nicht gelöscht,
damit bereits offene Seiten ihre Firmware weiterhin nachladen können. Eine
Bereinigung braucht eine getrennte Aufbewahrungsregel für alte Releases.
