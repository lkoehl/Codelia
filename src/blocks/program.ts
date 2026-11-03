import type * as Blockly from "blockly";
import { FUNKTION_DEFINIEREN } from "./funktionen";

/** Nur erreichbare, eingeschaltete Blöcke gehören zum ausführbaren Programm. */
export function aktiveBloecke(workspace: Blockly.Workspace): Blockly.Block[] {
  const ergebnis: Blockly.Block[] = [];
  function besuche(block: Blockly.Block | null) {
    if (!block) return;
    if (block.isEnabled()) {
      ergebnis.push(block);
      for (const input of block.inputList) besuche(input.connection?.targetBlock() ?? null);
    }
    // Blockly überspringt ausgeschaltete Anweisungen, führt die nächste aber aus.
    besuche(block.getNextBlock());
  }
  for (const start of workspace.getBlocksByType("codelia_on_start", false)) {
    if (start.isEnabled()) {
      besuche(start.getInputTargetBlock("DECLARATIONS"));
      besuche(start.getNextBlock());
    }
  }
  // Eigene Funktionen stehen für sich im Arbeitsraum, gehören aber zum Programm.
  for (const funktion of workspace.getBlocksByType(FUNKTION_DEFINIEREN, false)) {
    if (funktion.isEnabled()) besuche(funktion.getInputTargetBlock("STACK"));
  }
  return ergebnis;
}
