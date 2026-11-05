import * as Blockly from "blockly";
import { generatePython } from "../blocks/generator";
import { generateSimJs } from "../sim/generator";
import { ladeHexBuilder } from "../hex/ladeHex";
import { sichereStartblock } from "./startblock";

/**
 * Trägt den Test- und Debug-Zugriff in `window.__codelia` ein. Der Aufruf steht im Aufbau des Arbeitsraums direkt nach dem
 * Laden des Startprojekts. `zusatz` bringt, was nicht aus dem Arbeitsraum selbst kommt: den Schnappschuss des
 * Projektzustands, weil nur die App diesen Zustand kennt.
 */
export function installiereDebugZugang(workspace: Blockly.WorkspaceSvg, zusatz: { zustand: () => unknown }) {
  // Test- und Debug-Zugriff, u. a. für automatisierte Prüfungen des
  // Python-Generators über die Browser-Konsole. Zusammengesetzt statt
  // zugewiesen: Der Simulator trägt sich hier ebenfalls ein, und seine
  // Effekte laufen vor denen dieser Komponente.
  const debugZugang = (window as unknown as { __codelia?: object }).__codelia ?? {};
  (window as unknown as { __codelia: object }).__codelia = Object.assign(debugZugang, {
    workspace,
    loadProgram: (json: object) => {
      Blockly.serialization.workspaces.load(json, workspace);
      sichereStartblock(workspace);
    },
    getProgram: () => Blockly.serialization.workspaces.save(workspace),
    getPython: () => generatePython(workspace),
    getSimJs: () => generateSimJs(workspace),
    getHex: async () => {
      const { buildHex } = await ladeHexBuilder();
      return buildHex(generatePython(workspace));
    },
    // `zustand`: ein Schnappschuss des Projektzustands für Tests und die Konsole (was gilt gerade, was steht im Speicher?).
    ...zusatz,
  });
}
