import * as Blockly from "blockly";
import { setzeDeutscheMeldungen } from "../blocks/meldungen";
import { blockDefinitions } from "../blocks/definitions";

/**
 * Die einmalige Grundeinrichtung von Blockly. Sie muss vor dem ersten
 * Blockly.inject laufen (Meldungen, Blockdefinitionen und Knopfmaße); App.tsx ruft
 * sie deshalb im Modulrumpf auf, direkt nach allen Importen.
 */
export function initialisiereBlockly() {
  setzeDeutscheMeldungen();
  Blockly.defineBlocksWithJsonArray(blockDefinitions as never[]);
  // Die Erstellen-Knöpfe in Variablen und Listen sind kompakt und gut zu treffen.
  Blockly.FlyoutButton.TEXT_MARGIN_X = 7;
  Blockly.FlyoutButton.TEXT_MARGIN_Y = 17;
  Blockly.FlyoutButton.BORDER_RADIUS = 12;
}
