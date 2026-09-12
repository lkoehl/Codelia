# Automatisches Deployment auf die Synology

Bei jedem Push auf `main` baut GitHub Actions die Website mit `npm run build`
und synchronisiert sie über WebDAV auf dem NAS. Die Verbindung läuft ausschließlich
im privaten Tailscale-Netz. Der Workflow ist in
[`.github/workflows/deploy-synology.yml`](../.github/workflows/deploy-synology.yml).

## Verbindungskonzept

GitHub baut auf einem kurzlebigen GitHub-Runner und verbindet sich nur für den
Deploy über Tailscale mit dem NAS. Die Dateien werden anschließend über WebDAV
mit dem eingeschränkten Benutzer `codelia-deploy` synchronisiert. Die Website
selbst läuft danach vollständig auf der Synology; ein eigener Rechner muss
weder eingeschaltet sein noch als Server dienen. SSH wird nicht benötigt und
nicht öffentlich ins Internet freigegeben.

## Tailscale auf der Synology einrichten

1. In DSM **Paket-Zentrum** nach *Tailscale* suchen, das offizielle Paket
   installieren und öffnen.
2. Mit einem Tailscale-Konto anmelden. Falls noch keines existiert, kann es beim
   Anmelden angelegt werden. Das NAS erscheint danach in der
   [Tailscale-Geräteliste](https://login.tailscale.com/admin/machines).
3. In der Geräteliste den DNS-Namen des NAS notieren, etwa
   `mein-nas.mein-tailnet.ts.net`. Diesen Namen verwenden wir als `NAS_HOST`;
   er ist nur im privaten Tailscale-Netz erreichbar.
4. In der Tailscale-Admin-Konsole unter **Access controls** sicherstellen, dass
   Geräte mit dem Tag `tag:codelia-deploy` das NAS auf TCP-Port 22 erreichen
   dürfen. In einem neuen persönlichen Tailnet ist die Standardregel meist
   bereits ausreichend; bei eigenen restriktiven Regeln muss diese Freigabe
   explizit ergänzt werden.
5. In **Settings → Keys / Trust credentials** einen OAuth-Client erstellen. Er
   braucht die Berechtigungen **Devices: Core: Write** und **Auth keys: Write**
   sowie das Tag `tag:codelia-deploy`. Client-ID und Secret direkt sicher
   kopieren; das Secret wird nur einmal angezeigt.

## NAS vorbereiten

1. In DSM **Paket-Zentrum**: *Web Station* installieren. Unter **Webportal**
   ein virtuelles Host-Portal für die gewünschte Subdomain anlegen. Als
   Dokumentenstamm `.../web/codelia/current` wählen (in der Shell üblicherweise
   `/volume1/web/codelia/current`). PHP oder eine Datenbank werden nicht
   benötigt.
2. Unter **Systemsteuerung → Sicherheit → Zertifikat** ein Let's-Encrypt-
   Zertifikat für die Subdomain anfordern und diesem Portal zuordnen. Im DNS
   zeigt ein `A`-/`AAAA`-Record der Subdomain auf den Internetzugang; am Router
   werden nur HTTP/HTTPS auf die Synology weitergeleitet.
3. Einen eigenen DSM-Benutzer, etwa `codelia-deploy`, anlegen. Ihm nur
   Lese-/Schreibzugriff auf die Freigabe `web` geben, sämtliche DSM-Anwendungen
   verweigern und anschließend ausschließlich **WebDAV Server** erlauben.
   Nicht mit einem Administrator-Konto deployen.
4. Im Paket-Zentrum **WebDAV Server** installieren. Dort nur HTTP auf Port 5005
   aktivieren. Dieser Port darf nicht im Router freigegeben werden: Er wird
   ausschließlich durch Tailscale erreicht.
5. In File Station unter `web` die Ordner `codelia/current` erstellen, falls sie
   noch nicht existieren.

## GitHub konfigurieren

Im Repository unter **Settings → Environments → production** ein Environment
anlegen und dort die folgenden Secrets hinterlegen:

| Secret | Beispiel / Inhalt |
| --- | --- |
| `NAS_HOST` | `mein-nas.mein-tailnet.ts.net` (Tailscale-DNS-Name) |
| `NAS_WEBDAV_USER` | `codelia-deploy` |
| `NAS_WEBDAV_PASSWORD` | Passwort dieses DSM-Benutzers |
| `TS_OAUTH_CLIENT_ID` | Tailscale OAuth Client-ID |
| `TS_OAUTH_SECRET` | Tailscale OAuth Client-Secret |

Danach löst jeder Push auf `main` den Workflow aus; unter **Actions → Build and
deploy to Synology** ist der Status sichtbar. Über **Run workflow** lässt sich
ein Deploy auch manuell starten.
