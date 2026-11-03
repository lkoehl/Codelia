// Lose Blöcke, die nicht an einem "Beim Start"-Hut hängen, werden nicht
// ausgeführt. Damit das sichtbar ist, werden ihre Kettenanfänger ausgegraut
// (eigener Disabled-Grund) und bekommen eine Warnung.
import * as Blockly from "blockly";
import { FUNKTION_DEFINIEREN } from "./funktionen";
const ORPHAN_REASON = "codelia_nicht_angestoepselt";

const WARNTHELM =
  "Dieser Block hängt los herum und wird nicht ausgeführt. " +
  "Hänge ihn an „Beim Start“.";

export function updateOrphanBlocks(workspace: Blockly.Workspace): void {
  // Die Markierung ist reine Buchhaltung. setDisabledReason und
  // setWarningText erzeugen selbst Blockly-Ereignisse; würden die wieder im
  // allgemeinen Workspace-Zuhörer landen, entstünde mit jedem losen Block
  // immer mehr Folgearbeit. Darum während dieser internen Änderungen gar
  // keine Ereignisse versenden.
  Blockly.Events.disable();
  try {
    const loseAnfaenge = new Set(
      workspace
        .getTopBlocks(false)
        .filter((block) => !block.isShadow() && block.type !== "codelia_on_start" && block.type !== FUNKTION_DEFINIEREN),
    );

    // Nur tatsächlich geänderte Markierungen anfassen. Das vermeidet unnötige
    // SVG-Neuberechnungen, wenn mehrere Blockly-Ereignisse zu derselben
    // Nutzeraktion gehören.
    for (const block of workspace.getAllBlocks(false)) {
      const istLose = loseAnfaenge.has(block);
      const warLose = block.getDisabledReasons().has(ORPHAN_REASON);
      if (istLose) {
        if (!warLose) block.setDisabledReason(true, ORPHAN_REASON);
        block.setWarningText(WARNTHELM, ORPHAN_REASON);
      } else if (warLose) {
        block.setDisabledReason(false, ORPHAN_REASON);
        block.setWarningText(null, ORPHAN_REASON);
      }
    }
  } finally {
    Blockly.Events.enable();
  }
}
