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

Codelia steht unter der [EUPL-1.2](../LICENSE). Das Unterrichtsmaterial
([LERNREIHE.md](LERNREIHE.md), [DATENTYPEN.md](DATENTYPEN.md),
[EINRICHTUNG-LEHRKRAEFTE.md](EINRICHTUNG-LEHRKRAEFTE.md)) steht zusätzlich unter
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de).

| Bestandteil | Lizenz |
| --- | --- |
| Codelia | EUPL-1.2 |
| Blockly, @blockly/field-colour | Apache-2.0 |
| React, React DOM, DAP.js, microbit-fs, events, Vite PWA (Workbox) | MIT |
| Schriften Atkinson Hyperlegible, Baloo 2, JetBrains Mono | SIL OFL 1.1 |
| eingebettete Calliope-mini-3-MicroPython-Firmware | MIT |

Die Urheberhinweise und die MIT-Texte der Firmware stehen in
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md), Herkunft und Version der
Firmware in `firmware/README.md`.
