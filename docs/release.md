# Release-Ablauf

Diese Schritte sichern einen reproduzierbaren Codelia-Release. Sie gelten für
jede veröffentlichte Version.

1. Versionsnummer erhöhen: in `package.json`, `package-lock.json` (am
   einfachsten mit `npm version <neue Nummer> --no-git-tag-version`) und in
   `src/release.ts`. Im `CHANGELOG.md` den Abschnitt „Unveröffentlicht“ unter
   der neuen Nummer mit Datum abschließen und darüber einen leeren Abschnitt
   „Unveröffentlicht“ stehen lassen.
2. Mit der gelockten Abhängigkeitsversion prüfen: `npm ci`, `npx tsc --noEmit`,
   `npm run check` (alle Prüfungen ohne Browser, rund eine Minute) und
   `npm run test:e2e` (alle Browser-Tests, rund vier Minuten; der Rechner darf
   dabei nicht einschlafen, sonst ist der Lauf wertlos). Danach `npm run build`.
3. Den Inhalt von `dist/` mit einem frischen Browserprofil prüfen: Start,
   Projektspeichern, Einzel- und Sammlungssicherung, Import, Simulator,
   Download sowie Offline-Neustart. Die Bilder der Galerie
   (`tests/e2e/galerie/`, entstehen bei den Browser-Tests) für Handy, Tablet,
   Laptop und Beamer ansehen.
4. Am echten Calliope mini 3 prüfen (Protokollbogen in
   [HARDWARETEST.md](HARDWARETEST.md)): Download auf `MINI`; in Chrome oder Edge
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

## Eigene Adresse und Unterordner (Schulserver)

- Codelia benutzt relative Adressen (`base: "./"`). Es läuft unter der Hauptadresse einer Domain
  genauso wie in einem Unterordner, ohne Einstellung.
- Die Vorschauangaben (`canonical`, Open Graph) kommen aus der Umgebungsvariable
  `CODELIA_SITE_URL` beim Bauen. Ohne Angabe gilt `https://codelia.lukaskoehl.de/`. Ein leerer Wert
  (`CODELIA_SITE_URL="" npm run build`) lässt diese Zeilen ganz weg, das passt für eine
  Schulinstanz. `robots.txt` und `sitemap.xml` entstehen beim Bauen aus dieser Adresse (in `public/`
  liegen sie nicht): Mit leerem Wert gibt es nur eine `robots.txt`, die alles sperrt, und keine
  `sitemap.xml`.
- Neue Versionen übernimmt Codelia nur auf Nachfrage („Jetzt aktualisieren“) oder, sobald alle
  Codelia-Fenster einmal geschlossen waren, nie mitten in der Stunde. Geräte, die noch die Fassung
  0.3.0 mit stillem Update haben, brauchen für den Wechsel einmal ein Schließen aller Codelia-Fenster.
  Ein Unterordner-Betrieb braucht die Adresse mit abschließendem „/“ (oder eine Weiterleitung dorthin). Nach dem ersten Aufruf meldet es „läuft jetzt auch ohne
  Internet“. Für Schulgeräte genügt es, die Seite einmal online zu öffnen.
- Für `sw.js`, `index.html` und `manifest.webmanifest` am besten `Cache-Control: no-cache` setzen,
  damit Geräte eine neue Version zeitnah bemerken.
