import { useEffect, type MutableRefObject } from "react";
import * as Blockly from "blockly";
import { baueWerkzeugkasten } from "../blocks/toolbox";
import { schraenktEin } from "../project/aufgabe";
import type { useProjektStand } from "../project/useProjektStand";

type Stand = ReturnType<typeof useProjektStand>;

interface Werte {
  erweiterungen: Stand["erweiterungen"];
  zusatzbereiche: Stand["zusatzbereiche"];
  stufe: Stand["stufe"];
  aufgabe: Stand["aufgabe"];
}

/**
 * Baut den Werkzeugkasten neu auf, sobald sich Erweiterungen, Zusatzbereiche, Stufe oder Aufgabe ändern. Die Wirkung muss
 * nach dem Aufbau des Arbeitsraums laufen (der Aufruf steht in App dahinter), sonst gäbe es noch keinen Werkzeugkasten.
 *
 * Besitzt nichts: Die vier Werte kommen einzeln aus useProjektStand und stehen einzeln in der Abhängigkeitsliste, nie das
 * Ergebnisobjekt, das bei jedem Rendern neu ist.
 */
export function useWerkzeugkasten(
  workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>,
  { erweiterungen, zusatzbereiche, stufe, aufgabe }: Werte,
) {
  // Die Werkzeugauswahl gehört zum Projekt, auch beim Import auf einem anderen Gerät.
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (workspace) {
      const toolbox = workspace.getToolbox();
      const auswahlOffen = toolbox?.getSelectedItem()?.getId() === "codelia-extensions";
      workspace.updateToolbox(baueWerkzeugkasten(
        erweiterungen, zusatzbereiche, stufe,
        aufgabe && schraenktEin(aufgabe) ? { kategorien: aufgabe.kategorien, bloecke: aufgabe.bloecke } : undefined,
      ));
      if (auswahlOffen && toolbox instanceof Blockly.Toolbox) {
        toolbox.setSelectedItem(toolbox.getToolboxItemById("codelia-extensions"));
      }
      // Die gewählte Kategorie bleibt nach dem Hinzufügen aktuell.
      workspace.refreshToolboxSelection();
    }
    // Kein Autosave hier: Dieser Effekt läuft auch beim bloßen Öffnen eines
    // Projekts. Geändert wird die Auswahl nur in den Handlern von useErweiterungsPanel.
  }, [erweiterungen, zusatzbereiche, stufe, aufgabe]);
}
