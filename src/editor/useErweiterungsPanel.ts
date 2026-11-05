import { useState, type MutableRefObject } from "react";
import type * as Blockly from "blockly";
import {
  ERWEITERUNGS_ALLE_BLOCKTYPEN,
  ERWEITERUNGEN,
  gehoertZuZusatzbereich,
  ZUSATZBEREICHE,
  type ErweiterungId,
  type ZusatzbereichId,
} from "../blocks/toolbox";
import type { Toast } from "../ui/hinweise";
import type { useProjektStand } from "../project/useProjektStand";

interface Optionen {
  workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>;
  blocklyDivRef: MutableRefObject<HTMLDivElement | null>;
  stand: ReturnType<typeof useProjektStand>;
  scheduleAutosave: () => void;
  setToast: (meldung: Toast) => void;
}

/**
 * Das Panel „Erweiterungen“: ob es offen ist, und was beim Hinzufügen und Entfernen von Hardware und Zusatzbereichen
 * geschieht (Sperre, solange Blöcke dazu im Programm liegen, Meldung, Speichern).
 *
 * Besitzt `erweiterungen` und `zusatzbereiche` nicht; sie liegen in useProjektStand, der Hook ändert sie nur über die
 * Setter. Den Werkzeugkasten baut useWerkzeugkasten danach neu auf. Der Hook hat keine Wirkung; `erweiterungenOffen`
 * setzt außerdem der Zuhörer des Arbeitsraums, wenn der Reiter „Erweiterungen“ gewählt wird. `handleZusatzbereichToggle`
 * liest `zusatzbereiche` aus dem Rendern und entsteht darum bei jedem Rendern neu.
 */
export function useErweiterungsPanel({ workspaceRef, blocklyDivRef, stand, scheduleAutosave, setToast }: Optionen) {
  const { setErweiterungen, setZusatzbereiche, zusatzbereiche } = stand;
  const [erweiterungenOffen, setErweiterungenOffen] = useState(false);

  function handleErweiterungenSchliessen() {
    setErweiterungenOffen(false);
    const toolbox = workspaceRef.current?.getToolbox();
    toolbox?.clearSelection();
    blocklyDivRef.current?.querySelector<HTMLElement>('[role="tree"]')?.focus({ preventScroll: true });
  }

  function handleErweiterungHinzufuegen(id: ErweiterungId) {
    setErweiterungen((vorher) =>
      vorher.includes(id) ? vorher : [...vorher, id],
    );
    scheduleAutosave();
  }

  function handleZusatzbereichToggle(id: ZusatzbereichId) {
    if (!zusatzbereiche.includes(id)) {
      setZusatzbereiche((vorher) => [...vorher, id]);
      scheduleAutosave();
      return;
    }

    const workspace = workspaceRef.current;
    if (workspace?.getAllBlocks(false).some((block) => gehoertZuZusatzbereich(id, block.type))) {
      setToast({
        kind: "error",
        text: `Entferne zuerst die ${ZUSATZBEREICHE[id].name}-Blöcke aus deinem Programm.`,
      });
      return;
    }
    setZusatzbereiche((vorher) => vorher.filter((bereich) => bereich !== id));
    scheduleAutosave();
    setToast({ kind: "ok", text: `${ZUSATZBEREICHE[id].name} wurde entfernt.` });
  }

  function handleErweiterungEntfernen(id: ErweiterungId) {
    const workspace = workspaceRef.current;
    if (workspace && ERWEITERUNGS_ALLE_BLOCKTYPEN[id].some(
      (typ) => workspace.getBlocksByType(typ, false).length > 0,
    )) {
      setToast({
        kind: "error",
        text: `Entferne zuerst die ${ERWEITERUNGEN[id].name}-Blöcke aus deinem Programm.`,
      });
      return;
    }
    setErweiterungen((vorher) => vorher.filter((erweiterung) => erweiterung !== id));
    scheduleAutosave();
    setToast({ kind: "ok", text: `${ERWEITERUNGEN[id].name} wurde entfernt.` });
  }

  return {
    erweiterungenOffen, setErweiterungenOffen,
    handleErweiterungenSchliessen, handleErweiterungHinzufuegen, handleZusatzbereichToggle, handleErweiterungEntfernen,
  };
}
