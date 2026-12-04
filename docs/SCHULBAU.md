# Codelia {{VERSION}} für die Schule

Stand: {{DATUM}}

## Was ist das?

Dieser Ordner ist Codelia {{VERSION}} als fertige Webseite: ein Programmierwerkzeug mit Blöcken für den Calliope mini 3. Es braucht keine Installation, keine Konten und kein Tracking. Die Seite fragt keine fremden Server an: Schriften, Bilder und alles andere liegen in diesem Ordner. Projekte bleiben im Browser der Schülerin oder des Schülers.

## Was braucht es?

- Einen Webserver, der Dateien ausliefert (Schulserver, Webspace, ein NAS). Mehr nicht: keine Datenbank, kein PHP, kein Node.
- Eine Adresse mit HTTPS. Ohne HTTPS laufen weder der Betrieb ohne Internet noch die USB-Übertragung. Ausgenommen ist der eigene Rechner mit der Adresse localhost.
- Chrome oder Edge an den Schülergeräten, wenn direkt auf den Calliope übertragen werden soll. In anderen Browsern geht der Weg über die .hex-Datei (siehe ganz unten).

## Wie kommt es auf den Server?

Den ganzen Ordner auf den Server kopieren; ein Unterordner genügt, zum Beispiel codelia. Dann die Adresse mit „/“ am Ende aufrufen, zum Beispiel https://schule.example/codelia/ (ohne das „/“ am Ende fehlt der Seite ihr Ordner).

Ein Doppelklick auf index.html geht nicht. Die Seite braucht eine Webadresse, sonst arbeiten weder der Betrieb ohne Internet noch die USB-Übertragung.

## Vier Wege

1. Schulserver oder Webspace: Ordner kopieren, Adresse aufrufen, fertig. Das ist der übliche Weg.
2. Der eigene Rechner zum Ausprobieren (kein Betrieb für eine Klasse): Im Ordner ein Terminal öffnen und eingeben

        python3 -m http.server 8080

   Dann im Browser http://localhost:8080/ öffnen. Das geht auf macOS und Linux. Unter Windows lautet der Befehl "py -m http.server 8080"; das ist nicht geprüft.
3. Synology Web Station: Den Ordner in die Freigabe „web“ legen (zum Beispiel web/codelia) und mit einem Zertifikat über HTTPS erreichbar machen. Nicht geprüft für Ihr Gerät.
4. Apache, nginx, IIS: Zwei Einstellungen sind wichtig. Der Dateityp .webmanifest soll application/manifest+json sein, und die Dateien sw.js, index.html und manifest.webmanifest sollen mit "Cache-Control: no-cache" ausgeliefert werden, damit Geräte eine neue Fassung bald bemerken. Beispiele, alle nicht geprüft:

   Apache (Modul mod_headers nötig):

        AddType application/manifest+json .webmanifest
        <FilesMatch "^(sw\.js|index\.html|manifest\.webmanifest)$">
          Header set Cache-Control "no-cache"
        </FilesMatch>

   nginx (im Block des Servers):

        include mime.types;
        types { application/manifest+json webmanifest; }
        location ~ /(sw\.js|index\.html|manifest\.webmanifest)$ {
          add_header Cache-Control "no-cache";
        }

   IIS (Datei web.config im Ordner; für sw.js und index.html entsprechend je ein Abschnitt "location"):

        <configuration>
          <system.webServer>
            <staticContent>
              <mimeMap fileExtension=".webmanifest" mimeType="application/manifest+json" />
            </staticContent>
          </system.webServer>
          <location path="manifest.webmanifest">
            <system.webServer>
              <staticContent><clientCache cacheControlMode="DisableCache" /></staticContent>
            </system.webServer>
          </location>
        </configuration>

## Die ersten fünf Minuten

1. Die Seite öffnen. Es erscheint der Editor mit dem Projekt „Mein Programm“.
2. Einmal mit Internet (oder mit dem Schulnetz) warten, bis Codelia „läuft jetzt auch ohne Internet“ meldet. Danach geht es auch ohne Netz.
3. Unter „Über“ stehen die Versionsnummer {{VERSION}} und der Gerätecheck. „Gerät prüfen“ zeigt, was dieses Gerät kann; die Zeile „Sichere Adresse“ soll „ja“ zeigen.
4. Ein Programm bauen oder aus „Projekte“ → „Beispiele“ eines öffnen und im Simulator mit „Ausprobieren“ laufen lassen.

## Aktualisieren

Den neuen Ordner über den alten kopieren. Die Geräte fragen dann „Jetzt aktualisieren“; eine neue Fassung kommt nie mitten in der Stunde von allein. Alte Dateien dürfen liegen bleiben: Fenster, die noch offen sind, brauchen sie vielleicht noch.

## Wenn etwas schiefgeht

Den alten Ordner zurückkopieren. Aber: Projekte, die mit Codelia {{VERSION}} gespeichert wurden, kann die Fassung 0.3.0 nicht öffnen (neues Dateiformat, „Format 4“). Die Projekte bleiben im Browser, brauchen aber eine passende Fassung; sobald wieder {{VERSION}} oder neuer läuft, sind sie da. Auch eine Sicherung („Projekte“ → „Alle Projekte sichern“) hilft beim Zurückgehen nicht: Sie hat dasselbe neue Format und öffnet sich nur mit {{VERSION}} oder neuer. Sie schützt vor dem Verlust des Browserspeichers, nicht vor einer älteren Fassung.

## Datenschutz

Codelia hat keine Konten, keine Cloud und kein Tracking. Alle Projekte liegen im Browser der Schülerin oder des Schülers auf diesem Gerät; auf dem Server liegen nur die Dateien dieses Ordners. Wird der Browserspeicher gelöscht, sind die Projekte weg, darum bitte regelmäßig sichern.

## Lizenz

Codelia ist freie Software unter der Europäischen Open-Source-Lizenz EUPL-1.2. Sie dürfen den Ordner kostenlos nutzen, kopieren und weitergeben. Veränderte Fassungen müssen wieder unter der EUPL stehen, ihren Quellcode offenlegen und die Urheber nennen. Quellcode und Lizenztext: https://github.com/lkoehl/Codelia. Enthaltene Bestandteile anderer Projekte (Blockly, React, die MicroPython-Firmware des Calliope mini 3, Schriften) stehen unter ihren eigenen freien Lizenzen; die Liste steht in der Datei THIRD_PARTY_NOTICES.md im Quellcode.

## Fragen

{{KONTAKT}}

## Zum Schluss, ehrlich

Die Übertragung per USB ist mit einem echten Calliope mini 3 noch nicht von der Lehrkraft geprüft: Sie wurde bisher nur gegen eine Nachbildung des Geräts getestet. Bitte vor der ersten Stunde einmal ausprobieren. Klappt sie nicht, hilft der Weg über die .hex-Datei: Die Datei herunterladen (in Chrome und Edge der Pfeil nach unten in der Kopfleiste, sonst die Schaltfläche „.hex laden“) und auf das Laufwerk „MINI“ kopieren, das der angeschlossene Calliope anzeigt.
