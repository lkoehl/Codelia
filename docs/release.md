# Release-Ablauf

Diese Schritte sichern einen reproduzierbaren Codelia-Release. Sie gelten für
jede veröffentlichte Version.

1. Versionsnummer in `package.json` und `src/release.ts` erhöhen und den
   Eintrag in `CHANGELOG.md` ergänzen.
2. `npm ci` mit der gelockten Abhängigkeitsversion ausführen, dann
   `npm run check:blocks`, `npm run check:hex` und `npm run build`.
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
wieder ausrollen. Gespeicherte Projekte bleiben davon unberührt, weil sie im
Browser liegen. Änderungen am Projektformat brauchen vorab eine getestete
Migration; ohne sie darf kein Release erfolgen.
