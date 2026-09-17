import type * as Blockly from "blockly";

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
  return ergebnis;
}
