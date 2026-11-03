// Namen von Schaltflächen, die Meldungen nennen. Eine Quelle für die Oberfläche (App.tsx) und die Meldungen
// (calliope.ts): Wer eine Schaltfläche umbenennt, benennt damit auch die Meldung um, und die Prüfung in
// scripts/regressioncheck.mjs schlägt an, wenn eine Meldung einen Namen nennt, den es nicht gibt.

/** Der Pfeil nach unten neben „Übertragen“ (Chrome und Edge): Er hat keine Beschriftung, nur diesen Namen. */
export const HEX_SYMBOL = "Programm als .hex-Datei herunterladen";

/** Die beschriftete Schaltfläche in Browsern ohne WebUSB (Safari, Firefox, iPad). */
export const HEX_KNOPF = ".hex laden";
