// Gemeinsam für Blöcke, Standardblöcke und Kategorien. Jeder Grundton hat
// mindestens 4,5:1 Kontrast zur weißen Blockly-Beschriftung. Gesättigte
// Farbtöne machen die Kategorien auch in verschachtelten Programmen erkennbar.
export const BLOCK_FARBEN = {
  aktion: "#2563EB",
  sensoren: "#00864A",
  kontrolle: "#D52E40",
  logik: "#007E99",
  mathematik: "#916900",
  text: "#B72887",
  leds: "#B94A14",
  variablen: "#803DE0",
  listen: "#4B6128",
  funktionen: "#546A9A",
  // Erweiterungen und optionale Bereiche. Auch sie erreichen 4,5:1 zur weißen
  // Schrift; scripts/regressioncheck.mjs prüft jeden Eintrag dieser Liste.
  bodenfeuchte: "#5B7F2F",
  ultraschall: "#4277B7",
  co2: "#B75A3A",
  servoboard: "#5E4E94",
  funk: "#6A7C00",
  ton: "#93649F",
  pins: "#637593",
} as const;
