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
6. Ziel-URL und `base` in `vite.config.ts` überprüfen, dann mit
   `npm run deploy` (committeter Stand, siehe [deploy.md](deploy.md))
   ausschließlich den Inhalt von `dist/` auf dem Server veröffentlichen. Anschließend Offline-Cache und die
   Versionsanzeige erneut kontrollieren. Für Schulen den Schulbau neu bauen
   und prüfen (Abschnitt „Schulbau“ unten: `npm run build:schule`,
   `npm run check:schulbau`, `npm run test:schulbau`).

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
  Schulinstanz (den fertigen Ordner dafür baut `npm run build:schule`, siehe „Schulbau“ unten). `robots.txt` und `sitemap.xml` entstehen beim Bauen aus dieser Adresse (in `public/`
  liegen sie nicht): Mit leerem Wert gibt es nur eine `robots.txt`, die alles sperrt, und keine
  `sitemap.xml`.
- Neue Versionen übernimmt Codelia nur auf Nachfrage („Jetzt aktualisieren“) oder, sobald alle
  Codelia-Fenster einmal geschlossen waren, nie mitten in der Stunde. Geräte, die noch die Fassung
  0.3.0 mit stillem Update haben, brauchen für den Wechsel einmal ein Schließen aller Codelia-Fenster.
  Ein Unterordner-Betrieb braucht die Adresse mit abschließendem „/“ (oder eine Weiterleitung dorthin). Nach dem ersten Aufruf meldet es „läuft jetzt auch ohne
  Internet“. Für Schulgeräte genügt es, die Seite einmal online zu öffnen.
- Für `sw.js`, `index.html` und `manifest.webmanifest` am besten `Cache-Control: no-cache` setzen,
  damit Geräte eine neue Version zeitnah bemerken.

## Schulbau

Eine Schule bekommt Codelia als fertigen Ordner (und als ZIP-Datei), ohne Node und ohne npm. Anleitung
für die Schule: [SCHULBAU.md](SCHULBAU.md); sie liegt im Ordner als `LIESMICH.txt`.

- `npm run build:schule` baut mit leerem `CODELIA_SITE_URL` nach `dist-schule/Codelia-<Version>-Schule/`,
  schreibt die `LIESMICH.txt` hinein (Platzhalter `{{VERSION}}`, `{{DATUM}}`, `{{KONTAKT}}` aus
  `docs/SCHULBAU.md`), prüft den Ordner und packt `dist-schule/Codelia-<Version>-Schule.zip` (braucht das
  Programm `zip`; fehlt es, bleibt es bei einem Hinweis). Die Version kommt aus `src/release.ts` und
  muss mit `package.json` übereinstimmen, sonst bricht der Bau ab. Ist die Prüfung des fertigen Ordners rot,
  heißt der Ordner danach `Codelia-<Version>-Schule-FEHLERHAFT`, und eine ZIP-Datei aus einem früheren Lauf
  ist gelöscht: Ein roter Bau soll nicht wie ein fertiger aussehen. Mit `-- --ausgabe <Ordner>` liegt das
  Ergebnis woanders, mit `-- --ohne-zip` entsteht keine ZIP-Datei.
- `npm run check:schulbau` baut in einen Wegwerfordner unter dem Temp-Ordner, prüft ihn und führt den
  Selbsttest der Prüfung aus (einige Sekunden bis eine halbe Minute); der prüft auch den Abgleich der
  Versionsnummern und den Inhalt der ZIP-Datei. Er gehört nicht zu `npm run check`; die CI ruft ihn
  danach einzeln auf. Einen schon fertigen Ordner prüft `node scripts/schulbau.mjs --ordner <Ordner>`.
- `npm run test:schulbau` ist der Browser-Test: Er baut den Schulordner, liefert ihn mit
  `scripts/statisch.mjs` unter `/codelia/` aus (Port 4180, anders mit `E2E_PORT_SCHULE`) und prüft über die
  Oberfläche, dass die Seite im Unterordner läuft, nie einen fremden Server anfragt, offline startet und
  nichts von der Hauptseite verrät. Ein belegter Port ist ein Fehler.
- `dist-schule/` ist in `.gitignore`: Der Ordner wird nicht committet. **Bei jeder Veröffentlichung neu
  bauen** (und die ZIP-Datei neu weitergeben): Ein alter Ordner trägt die alte Versionsnummer, und die
  Schulen bekommen sonst nie, was in `dist/` längst steht.
- Die geprüften Fremdadressen im Bündel (Namensräume, Hilfe-Verweise in Texten) stehen mit Begründung in
  `scripts/schulbau.mjs` (`ERLAUBTE_ADRESSEN`). Kommt mit einem Paket-Update eine neue Adresse, macht die
  Prüfung rot: Erst klären, ob sie nur Text ist oder geladen wird, dann (nur im ersten Fall) eintragen.
  Ein Eintrag mit `praefix` erlaubt alles, was so beginnt, einer mit `genau` nur genau diese Adresse.
- Blockly holt seine Bilder und Mauszeiger aus `public/blockly-media/` (Einstellung `media` in
  `src/editor/useArbeitsraum.ts`), nicht von `blockly-demo.appspot.com`. Nach einem Blockly-Update die Dateien neu kopieren.
- Der Ordner trägt weder `canonical` noch Open-Graph- oder Twitter-Angaben, eine `robots.txt`, die alles
  sperrt, und keine `sitemap.xml`.
