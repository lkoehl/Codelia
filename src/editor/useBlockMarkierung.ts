import { useCallback, useRef, type MutableRefObject } from "react";
import type * as Blockly from "blockly";

/**
 * Markiert im Editor den Block, den der Simulator gerade ausführt, und liefert dem Simulator dafür die Rückrufe.
 *
 * Der Hook hat keine Wirkung und besitzt den Arbeitsraum nicht (er kommt als Referenz herein und wird erst beim Aufruf
 * gelesen). `beiSimulatorBlockStabil` bleibt über alle Renderings dieselbe Funktion, `beiSimulatorBlock` selbst entsteht
 * wie bisher bei jedem Rendern neu und wird in die Referenz nachgezogen.
 */
export function useBlockMarkierung(workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>) {
  /** Markiert im Editor den Block, den der Simulator gerade ausführt (oder bei einem Fehler den Übeltäter). */
  function beiSimulatorBlock(id: string | null, fehler = false) {
    const ws = workspaceRef.current;
    if (!ws) return;
    // Der Fehlerblock hat eine eigene, rote Markierung; sie gilt nur bis zum nächsten Lauf.
    try { fehlerBlockRef.current?.getSvgRoot()?.classList.remove("codelia-fehlerblock"); } catch { /* der Block ist schon weg */ }
    fehlerBlockRef.current = null;
    ws.highlightBlock(id);
    if (!id) return;
    const block = ws.getBlockById(id) as Blockly.BlockSvg | null;
    // Der Umriss des Blocks selbst: Die Gruppe um ihn enthält auch alle Folgeblöcke und wäre bei langen
    // Programmen fast immer „irgendwo sichtbar“, der Block selbst aber längst aus dem Bild.
    const huelle = (block?.pathObject?.svgPath ?? block?.getSvgRoot())?.getBoundingClientRect();
    const sicht = ws.getParentSvg().getBoundingClientRect();
    // Liegt der Block außerhalb des sichtbaren Bereichs, wird er ins Bild geholt.
    if (block && huelle && (huelle.bottom < sicht.top || huelle.top > sicht.bottom || huelle.right < sicht.left || huelle.left > sicht.right)) {
      ws.centerOnBlock(id, true);
    }
    if (fehler && block) {
      block.select();
      block.getSvgRoot().classList.add("codelia-fehlerblock");
      fehlerBlockRef.current = block;
    }
  }
  const fehlerBlockRef = useRef<Blockly.BlockSvg | null>(null);

  // Stabile Identität: Sonst zeichnet sich der ganze Simulator (memo) bei jedem Zeichnen der App neu,
  // auch bei Ausgaben vom Calliope oder Meldungen.
  const beiSimulatorBlockRef = useRef(beiSimulatorBlock);
  beiSimulatorBlockRef.current = beiSimulatorBlock;
  const beiSimulatorBlockStabil = useCallback(
    (id: string | null, fehler?: boolean) => beiSimulatorBlockRef.current(id, fehler),
    [],
  );

  return { beiSimulatorBlock, beiSimulatorBlockStabil };
}
