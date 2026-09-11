// Lose Blöcke, die nicht an einem "Beim Start"-Hut hängen, werden nicht
// ausgeführt. Damit das sichtbar ist, werden ihre Kettenanfänger ausgegraut
// (eigener Disabled-Grund) und bekommen eine Warnung.
import * as Blockly from "blockly";
const ORPHAN_REASON = "codelia_nicht_angestoepselt";

const WARNTHELM =
  "Dieser Block hängt los herum und wird nicht ausgeführt. " +
  "Hänge ihn an „Beim Start“.";

export function updateOrphanBlocks(workspace: Blockly.Workspace): void {
  // Die Markierung ist Buchhaltung, kein Nutzer-Eingriff — sie soll den
  // Rückgängig-Stapel nicht füllen.
  Blockly.Events.setRecordUndo(false);
  try {
    // Erst alle eigenen Markierungen aufheben, dann neu setzen — so werden
    // angedockte Blöcke automatisch wieder aktiviert, und vom Nutzer selbst
    // deaktivierte Blöcke (eigener Grund) bleiben deaktiviert.
    for (const block of workspace.getAllBlocks(false)) {
      if (block.getDisabledReasons().has(ORPHAN_REASON)) {
        block.setDisabledReason(false, ORPHAN_REASON);
        block.setWarningText(null);
      }
    }

    for (const top of workspace.getTopBlocks(false)) {
      if (top.isShadow() || top.type === "codelia_on_start") continue;
      top.setDisabledReason(true, ORPHAN_REASON);
      top.setWarningText(WARNTHELM);
    }
  } finally {
    Blockly.Events.setRecordUndo(true);
  }
}
