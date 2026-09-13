/** Sichtbarer Produktstand; bei jedem veröffentlichten Paket mit CHANGELOG abgleichen. */
export const VERSION = "0.2.0";

export const DATENHINWEIS = [
  "Codelia hat keine Konten, keine Cloud und kein Tracking.",
  "Projekte, Einstellungen und der Zeitpunkt der letzten Sicherung liegen ausschließlich im localStorage dieses Browsers.",
  "Beim Herunterladen einer .hex- oder Sicherungsdatei wird die Datei direkt von deinem Browser erzeugt. Beim Übertragen per WebUSB spricht der Browser nur mit deinem angeschlossenen Calliope mini.",
  "Löschst du Browserdaten, gehen lokale Projekte verloren. Sichere sie deshalb regelmäßig als Projektsammlung.",
] as const;

export const LIZENZEN = [
  ["Codelia", "eigener Quellcode"],
  ["Blockly und @blockly/field-colour", "Apache-2.0"],
  ["React, DAP.js, microbit-fs und Vite PWA", "MIT"],
  ["Calliope-mini-3-MicroPython-Firmware 2.1.2b", "MIT"],
] as const;
