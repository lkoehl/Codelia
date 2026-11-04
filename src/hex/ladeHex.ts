import { useEffect } from "react";
import { leerlaufApi } from "../ui/leerlauf";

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

/**
 * Lädt die Hex-Bibliothek im Leerlauf vor.
 *
 * Nur ein Fehlschlag setzt die Promise zurück (vergissHexBuilder); ein früher
 * Klick wartet sonst einfach auf dieselbe Promise.
 */
export function useHexVorladen() {
  // Die schwere Firmware wird erst geladen, wenn der erste Seitenaufbau und
  // die initiale Blockly-Darstellung erledigt sind. So ist der Editor früher
  // interaktiv, ohne dass der spätere Download warten muss.
  useEffect(() => {
    const leerlauf = leerlaufApi();
    if (leerlauf.requestIdleCallback) {
      const id = leerlauf.requestIdleCallback(() => { void ladeHexBuilder().catch(() => { vergissHexBuilder(); }); }, {
        timeout: 5000,
      });
      return () => leerlauf.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => { void ladeHexBuilder().catch(() => { vergissHexBuilder(); }); }, 2000);
    return () => window.clearTimeout(id);
  }, []);
}
