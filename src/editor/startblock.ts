import * as Blockly from "blockly";
import { aktualisiereVariablenbereich, sichereDeklarationen } from "../blocks/declarations";

export const START_BLOCK_TYPE = "codelia_on_start";

/**
 * Jeder Arbeitsraum hat genau einen festen Einstiegspunkt. Der Block wird
 * bewusst nicht im Werkzeugkasten angeboten: Ein neues oder importiertes
 * Programm beginnt immer an derselben, verlässlichen Stelle.
 */
export function sichereStartblock(workspace: Blockly.WorkspaceSvg) {
  let start = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
  if (!start) {
    const neuerStart = workspace.newBlock(START_BLOCK_TYPE) as Blockly.BlockSvg;
    neuerStart.initSvg();
    neuerStart.moveBy(40, 40);
    neuerStart.render();
    start = neuerStart;
  }
  start.setDeletable(false);
  start.setMovable(false);
  sichereDeklarationen(workspace, start);
  aktualisiereVariablenbereich(workspace, start);
}

/**
 * Schiebt ein frisch geladenes Programm nach rechts, wenn es teilweise hinter dem
 * Werkzeugkasten beginnt. Blockly lässt die Ansicht nicht weit genug scrollen, deshalb
 * bewegt sich das ganze Programm (alle Blöcke gemeinsam, ohne eine Änderung zu melden).
 */
export function zeigeProgrammAnfang(workspace: Blockly.WorkspaceSvg) {
  const werkzeugkasten = document.querySelector(".blocklyToolboxDiv");
  const oben = workspace.getTopBlocks(false) as Blockly.BlockSvg[];
  if (!werkzeugkasten || !oben.length) return;
  const rechterRand = werkzeugkasten.getBoundingClientRect().right;
  const linkeKante = Math.min(...oben.map((block) => block.getSvgRoot().getBoundingClientRect().left));
  if (!Number.isFinite(linkeKante) || linkeKante >= rechterRand) return;
  const verschiebung = (rechterRand + 24 - linkeKante) / workspace.scale;
  Blockly.Events.disable();
  try {
    for (const block of oben) block.moveBy(verschiebung, 0);
  } finally {
    Blockly.Events.enable();
  }
}
