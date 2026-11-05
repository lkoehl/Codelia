# Deployment

Die Hauptseite von Codelia läuft auf einem eigenen Webserver unter <https://codelia.lukaskoehl.de/>. Das
Deployment startet von Hand auf dem Mac, es gibt keinen Hook und keinen
GitHub-Workflow dafür. Ein Push veröffentlicht nichts.

## Ablauf

```bash
npm run deploy            # baut HEAD
scripts/deploy.sh <commit>   # baut einen bestimmten Commit
```

[`scripts/deploy.sh`](../scripts/deploy.sh) arbeitet so:

1. Der Commit wird in einem eigenen Arbeitsbaum (`~/Library/Caches/codelia-deploy`)
   ausgecheckt. Es landen nur committete Stände auf dem Server.
2. Es laufen `check:blocks`, `check:hex`, `check:regressions` und `build`.
   Scheitert eine Prüfung, wird nichts hochgeladen. Danach prüft das Skript,
   dass `dist/index.html` die Adresse `https://codelia.lukaskoehl.de/` als
   `canonical` trägt (Standard in `vite.config.ts`, `CODELIA_SITE_URL` wird dazu
   ausdrücklich nicht gesetzt).
3. Upload per rsync in dieser Reihenfolge:
   1. `assets/` ohne Löschen. Offene Seiten laden alte Firmware-Dateien aus
      `assets/` nach, außerdem verweist `index.html` auf Dateien mit Inhaltshash.
   2. Alles außer `assets/` und `index.html` (Service Worker, Manifest, Icons).
   3. `index.html` zuletzt. Sie schaltet den neuen Stand frei.
4. Zum Schluss wird jede Datei aus `dist/` per SHA-256 mit dem Server verglichen.

Alte, nicht mehr referenzierte Dateien bleiben liegen (siehe
[release.md](release.md), Abschnitt Rückfall).

## Einrichtung auf dem Mac

`.deploy.env` aus [`.deploy.env.beispiel`](../.deploy.env.beispiel) kopieren. Die
Datei steht nicht im Repo. Der
SSH-Schlüssel muss ohne Passwortabfrage funktionieren (`BatchMode`).

## Einrichtung auf dem Server

Der Server liefert den Inhalt von `dist/` als statische Dateien aus (hier Caddy).
Wichtig sind nur die Cache-Header: `no-cache` für `/`, `index.html`, `sw.js`,
`registerSW.js` und `manifest.webmanifest`; `public, max-age=31536000, immutable`
für `/assets/*`. Die Einzelheiten der Servereinrichtung stehen nicht im Repo.

## Prüfen nach dem Deploy

```bash
curl -sI https://codelia.lukaskoehl.de/
curl -sI https://codelia.lukaskoehl.de/sw.js
```

Erwartet: Status 200, `Cache-Control: no-cache` für die Einstiegsdateien und
`public, max-age=31536000, immutable` für Dateien unter `/assets/`. Keine
Angriffs- oder Lasttests gegen die Domain.

## Neue Version auf Geräten

Neue Versionen übernimmt Codelia nur auf Nachfrage („Jetzt aktualisieren“) oder,
sobald alle Codelia-Fenster einmal geschlossen waren. Wer Codelia noch von der
früheren Adresse oder einem alten Stand installiert hat, bekommt die neue
Fassung erst nach diesem Schließen.
