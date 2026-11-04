// Firmware und Hex-Bibliothek machen fast das gesamte bisherige Start-Bundle
// aus. Erst im Leerlauf laden; bei einem sehr frühen Klick wartet der Handler
// auf dieselbe Promise, statt das Modul doppelt anzufordern.
let hexBuilderPromise: Promise<typeof import("./buildHex")> | null = null;

export function ladeHexBuilder() {
  hexBuilderPromise ??= import("./buildHex");
  return hexBuilderPromise;
}

// Ein fehlgeschlagener Vorab-Ladeversuch darf spätere Klicks nicht auf einer
// gescheiterten Promise festhalten. Von außen lässt sich die Variable nicht
// zurücksetzen, deshalb gibt es diese Funktion.
export function vergissHexBuilder() {
  hexBuilderPromise = null;
}
