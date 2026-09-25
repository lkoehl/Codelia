# Bluetooth für Codelia

Stand: 23.09.2026. Zielgerät: Calliope mini 3.

## Umgesetzter Weg

Codelia erzeugt MicroPython-HEX-Dateien im Browser. Die verwendete Firmware
setzt `MICROBIT_BLE_ENABLED: 0`. Während das Programm läuft, gibt es deshalb
keine BLE-Live-Daten oder serielle Konsole. Für die Übertragung muss der mini 3
mit dreimal Reset in den Bluetooth-Modus gebracht werden. Nach dem Flashen
startet das Programm; zum nächsten drahtlosen Flashen ist erneut dreimal Reset
nötig.

Die Weboberfläche bietet in einem sicheren Chromium-Browser eine separate
Web-Bluetooth-Verbindung. Sie verlangt den Partial-Flashing-Dienst
`E97DD91D-251D-470A-A062-FA1922DFA9A8` und dessen Eigenschaft
`E97D3B10-251D-470A-A062-FA1922DFA9A8` an. Der Nutzer wählt das Gerät
selbst im Browser-Dialog. Die Verbindung behandelt Trennung und Fehler.
USB-Verbindung und HEX-Download bleiben verfügbar.

Für eine Übertragung wird die MicroPython-Regionstabelle in der erzeugten HEX
geprüft. Die Website liest zuerst BLE-Modus, DAL-Hash und Code-Anfang vom
Gerät. Nur wenn Hash und Adresse mit der HEX übereinstimmen, sendet sie die
Dateisystem-Daten in Viererblöcken und wartet auf deren Bestätigung. Bei
abweichender Firmware verweist sie auf eine einmalige vollständige
Übertragung per USB oder Calliope-App. Die native Calliope-App nutzt dieselbe
Grundidee und kann zusätzlich einen vollständigen Nordic-DFU-Transfer.

Auf dem iPad unterstützt Safari kein Web Bluetooth. Dort lässt sich die
Codelia-HEX in Safari herunterladen und in die offizielle Calliope-App
importieren. Die App registriert `.hex`-Dateien und bietet dafür einen
Datei-Import und Bluetooth-Upload. Der Weg ist in der Hilfe der Website
beschrieben; die Website kann die App nicht direkt steuern.

## Prüfung und verbleibende Abnahme

- `npm run check:bluetooth` erzeugt zwei verschiedene Codelia-HEX-Dateien,
  vergleicht deren Firmware-Hash, prüft die Pakete und eine beschädigte
  Prüfsumme. Ein simulierter GATT-Dienst bestätigt den Befehlsablauf und die
  Viererblöcke einschließlich Auffüllen des letzten Blocks.
- `npm run build` prüft TypeScript und erzeugt die Produktionsdateien.
- Die neue Schaltfläche und der Web-Bluetooth-Auswahldialog wurden in Chrome
  auf `localhost` geprüft. Beim ersten Scan wurde kein Gerät gefunden.
- **Offen:** Mit einem mini 3 im Bluetooth-Modus verbinden; zwei verschiedene
  Programme nacheinander per BLE übertragen und auf dem Board prüfen. Dazu
  das Gerät nach jedem Lauf erneut mit dreimal Reset in den Bluetooth-Modus
  setzen. Anschließend die veröffentlichte HTTPS-Seite, Verbindungsabbruch,
  Firmware-Abweichung und den iPad-Dateiimport prüfen.

Die Implementierung ist bis zu diesem Hardwaretest als unbestätigt zu behandeln.
Eine echte Geräteübertragung sollte erst nach zwei erfolgreichen
Programmwechseln als verlässlich gelten.

## Quellen

- [Calliope: Bluetooth-Modus](https://calliope.cc/programmieren/mobil/hilfe)
- [Calliope: iPad-Anleitung](https://calliope.cc/programmieren/mobil/ipad)
- [Calliope-App iOS: Partial Flashing und BLE-Profil](https://github.com/calliope-edu/calliope-mini-flash-app-iOS)
- [Calliope MicroPython: Firmware-Konfiguration](https://github.com/calliope-edu/calliope-mini-micropython)
- [MDN: Web Bluetooth](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API)
