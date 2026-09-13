# Datenschutz und Lizenzen

Codelia verarbeitet keine personenbezogenen Daten auf einem Server. Es gibt
keine Konten, keine Analyse- oder Werbedienste und keine Netzwerk-API. Projekte
und Einstellungen werden nur im `localStorage` des jeweils verwendeten Browsers
gespeichert. Eine Übertragung per WebUSB kommuniziert ausschließlich mit dem
vom Nutzer gewählten Calliope mini. Exportierte Projekte und .hex-Dateien
werden direkt im Browser erzeugt.

Wer Browserdaten löscht oder das Gerät wechselt, sollte vorher eine
Projektsicherung exportieren. Eine Sicherung enthält Blockdaten und
Projektnamen; sie wird nur dort gespeichert, wo der Nutzer sie ablegt.

| Bestandteil | Lizenz |
| --- | --- |
| Codelia | eigener Quellcode |
| Blockly, @blockly/field-colour | Apache-2.0 |
| React, React DOM, DAP.js, microbit-fs, Vite PWA | MIT |
| eingebettete Calliope-mini-3-MicroPython-Firmware | MIT |

Die genaue Firmware-Herkunft und -Version ist in `firmware/README.md`
dokumentiert. Vollständige Texte von Drittanbieter-Lizenzen stehen in den
jeweiligen Quellpaketen.
