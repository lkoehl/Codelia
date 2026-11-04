import { type RefObject, useEffect, useState } from "react";
import * as Blockly from "blockly";
import { beiBildschirmwechsel, schmalerBildschirm } from "./bildschirm";

export type Ansicht = "editor" | "simulator";

/**
 * Auf schmalen Bildschirmen ist der Simulator im Editor-Reiter unsichtbar und soll
 * dann ruhen. Der Aufruf steht in App an der Stelle der ersten Wirkung, damit die
 * Reihenfolge der Wirkungen unverändert bleibt.
 */
export function useSchmalerBildschirm() {
  const [schmal, setSchmal] = useState(schmalerBildschirm);
  useEffect(() => beiBildschirmwechsel(() => setSchmal(schmalerBildschirm())), []);
  return schmal;
}

/**
 * Beamer-Ansicht: größere Oberfläche und Blöcke für die Projektion im Klassenraum.
 * Die Wirkung muss nach dem Aufbau des Arbeitsraums laufen, sonst trifft setScale
 * einen leeren Arbeitsraum; der Hook wird deshalb erst hinter dem Arbeitsraum aufgerufen.
 */
export function useBeamer(workspaceRef: RefObject<Blockly.WorkspaceSvg | null>) {
  const [beamer, setBeamer] = useState(() => {
    try { return localStorage.getItem("codelia.beamer") === "1"; } catch { return false; }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("beamer", beamer);
    try { localStorage.setItem("codelia.beamer", beamer ? "1" : "0"); } catch { /* nur Komfort */ }
    const workspace = workspaceRef.current;
    if (workspace) {
      workspace.setScale(beamer ? 1.35 : 0.95);
      Blockly.svgResize(workspace);
    }
  }, [beamer]);

  return [beamer, setBeamer] as const;
}

/**
 * Auf schmalen Bildschirmen zeigt die Seite entweder die Blöcke oder den Simulator.
 * Der Schritt-Zustand gehört dazu: Im Schritt-Tempo steht „Weiter“ auch im Reiter „Blöcke“.
 */
export function useAnsicht(workspaceRef: RefObject<Blockly.WorkspaceSvg | null>) {
  const [ansicht, setAnsicht] = useState<Ansicht>("editor");
  const [schritt, setSchritt] = useState<{ wartet: boolean; weiter: () => void } | null>(null);

  // Nach dem Umschalten der schmalen Ansicht braucht Blockly die neue Größe.
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (workspace) window.requestAnimationFrame(() => Blockly.svgResize(workspace));
  }, [ansicht]);

  return { ansicht, setAnsicht, schritt, setSchritt };
}
