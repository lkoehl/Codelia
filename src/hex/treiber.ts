// Namen der mitgelieferten Treiber. Eigene kleine Datei, damit auch der Teil der
// App, der nur Dateien auf dem Board aufräumt, nicht den Treibertext mitladen muss.
export const TREIBER_MODULE = ["scd40", "ultraschallsensor", "servoboard"] as const;
