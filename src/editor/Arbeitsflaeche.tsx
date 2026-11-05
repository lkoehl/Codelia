import type { RefObject } from "react";
import { ErweiterungenPanel } from "../blocks/ErweiterungenPanel";
import { ZUSATZBEREICHE, type ZusatzbereichId } from "../blocks/toolbox";
import { schraenktEin } from "../project/aufgabe";
import type { useProjektStand } from "../project/useProjektStand";
import type { Ansicht, useAnsicht } from "../ui/useAnsicht";
import type { useErweiterungsPanel } from "./useErweiterungsPanel";

interface Props {
  blocklyDivRef: RefObject<HTMLDivElement>;
  stand: ReturnType<typeof useProjektStand>;
  panel: ReturnType<typeof useErweiterungsPanel>;
  isEmpty: boolean;
  schmal: boolean;
  ansicht: Ansicht;
  schritt: ReturnType<typeof useAnsicht>["schritt"];
}

/**
 * Die linke Hälfte: das Blockly-Feld mit Erweiterungen-Fenster, Leerhinweis und dem Schweber „Weiter“ für den
 * Einzelschritt auf schmalen Bildschirmen. Das Blockly-div trägt den Ref, den useArbeitsraum beim Aufbau liest;
 * deshalb steht es ohne Wrapper direkt im workspace-pane.
 */
export function Arbeitsflaeche({ blocklyDivRef, stand, panel, isEmpty, schmal, ansicht, schritt }: Props) {
  const { erweiterungen, zusatzbereiche, aufgabe } = stand;
  const {
    erweiterungenOffen, handleErweiterungenSchliessen, handleErweiterungHinzufuegen,
    handleZusatzbereichToggle, handleErweiterungEntfernen,
  } = panel;
  return (
    <div className="workspace-pane">
      <div ref={blocklyDivRef} className="blockly-div" />
      {erweiterungenOffen && (
        <ErweiterungenPanel
          erweiterungen={erweiterungen}
          zusatzbereiche={zusatzbereiche}
          gesperrteZusatzbereiche={schraenktEin(aufgabe) && !aufgabe?.bloecke?.length
            ? (Object.keys(ZUSATZBEREICHE) as ZusatzbereichId[]).filter((id) => !aufgabe?.kategorien?.includes(ZUSATZBEREICHE[id].name))
            : []}
          onErweiterungToggle={(id) => {
            if (erweiterungen.includes(id)) handleErweiterungEntfernen(id);
            else handleErweiterungHinzufuegen(id);
          }}
          onZusatzbereichToggle={handleZusatzbereichToggle}
          onSchliessen={handleErweiterungenSchliessen}
        />
      )}
      {isEmpty && !erweiterungenOffen && (
        <div className="empty-hint">
          <p>Ziehe Blöcke hierher.</p>
        </div>
      )}
      {schmal && ansicht === "editor" && schritt && (
        // Bleibt während des Laufs stehen und ist nur ausgegraut, solange ein Block arbeitet (wie im Simulator).
        <button
          className="btn-primary schritt-schweber"
          aria-disabled={!schritt.wartet}
          onClick={() => { if (schritt.wartet) schritt.weiter(); }}
        >
          Weiter
        </button>
      )}
    </div>
  );
}
