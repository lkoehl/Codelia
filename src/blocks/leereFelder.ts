// Leere Felder in „erzeuge Liste mit“. Ein Feld, das über das Zahnrad dazukommt, ist leer; Blockly würde daraus None
// (Python) und null (Simulator) machen, und ein Kind sähe in der Liste oder am Calliope etwas, das es nicht erwartet.
// Statt das Feld mit einem Platzhalterblock zu füllen (das stört Blocklys Zahnrad, Rückgängig und Wiederholen), setzen
// beide Generatoren einen Standardwert ein. Die Regel steht hier, damit Board und Simulator dieselbe benutzen.
import type * as Blockly from "blockly";

/** Der Standardwert eines leeren Feldes: ein leerer Text, wenn ein anderes Feld erkennbar Text ist, sonst die Zahl 0. */
export function leeresListenfeld(liste: Blockly.Block, felder: string[]): string {
  const hatText = felder.some((feld) => liste.getInputTargetBlock(feld)?.outputConnection?.getCheck()?.includes("String"));
  return hatText ? "''" : "0";
}

/**
 * Der Code aller Felder der Liste in ihrer Reihenfolge. `feldCode` liefert den Code, den der jeweilige Generator für ein
 * Feld erzeugt (leer, wenn nichts darin steckt).
 */
export function listenfelderCode(liste: Blockly.Block, feldCode: (feld: string) => string): string[] {
  const anzahl = (liste as unknown as { itemCount_: number }).itemCount_;
  const felder = Array.from({ length: anzahl }, (_, i) => `ADD${i}`);
  const standard = leeresListenfeld(liste, felder);
  return felder.map((feld) => feldCode(feld) || standard);
}
