import { useState, type FormEvent, type MutableRefObject } from "react";
import type * as Blockly from "blockly";
import { fuegeDeklarationHinzu } from "../blocks/declarations";
import { START_BLOCK_TYPE } from "./startblock";
import type { EinfacherTyp } from "./kategorien";

/**
 * Das Fenster „Neue Variable“ und „Neue Liste“: die fünf Zustände des Fensters, die beiden Öffner für die Knöpfe im
 * Werkzeugkasten und das Anlegen.
 *
 * Der Hook hat keine Wirkung und besitzt weder den Arbeitsraum (kommt als Referenz herein) noch die Variablen selbst;
 * die liegen in Blockly. Die beiden Öffner rufen nur Setter auf, denn der Arbeitsraum bekommt sie beim Aufbau ein einziges
 * Mal und hielte sonst eine veraltete Fassung fest. `handleVariableErstellen` liest dagegen die Formularwerte und ist
 * darum eine Funktion, die bei jedem Rendern neu entsteht und nur im Fenster benutzt wird.
 */
export function useVariablenDialog(workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>) {
  const [variablenDialogOffen, setVariablenDialogOffen] = useState(false);
  const [variablenArt, setVariablenArt] = useState<"variable" | "liste">("variable");
  const [variablenTyp, setVariablenTyp] = useState<EinfacherTyp>("Zahl");
  const [variablenName, setVariablenName] = useState("");
  const [variablenFehler, setVariablenFehler] = useState<string | null>(null);

  /** Der Knopf „Neue Variable anlegen“ im Werkzeugkasten. */
  function oeffneVariablenFenster() {
    setVariablenArt("variable");
    setVariablenTyp("Zahl");
    setVariablenName("");
    setVariablenFehler(null);
    setVariablenDialogOffen(true);
  }

  /** Der Knopf „Neue Liste anlegen“; der Typ bleibt, wie er war, denn bei einer Liste gibt es keine Typwahl. */
  function oeffneListenFenster() {
    setVariablenArt("liste");
    setVariablenName("");
    setVariablenFehler(null);
    setVariablenDialogOffen(true);
  }

  function handleVariableErstellen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const workspace = workspaceRef.current;
    const neuerName = variablenName.trim();
    if (!workspace || !neuerName) {
      setVariablenFehler("Gib deiner Variable einen Namen.");
      return;
    }
    if (workspace.getAllVariables().some((variable) =>
      variable.name.toLocaleLowerCase("de") === neuerName.toLocaleLowerCase("de")
    )) {
      setVariablenFehler(`Die Variable „${neuerName}“ gibt es bereits.`);
      return;
    }

    const typ = variablenArt === "liste" ? "Liste" : variablenTyp;
    const variable = workspace.createVariable(neuerName, typ);
    const start = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
    if (start) fuegeDeklarationHinzu(workspace, start, variable.getId(), typ);
    workspace.refreshToolboxSelection();
    workspace.getToolbox()?.clearSelection();
    setVariablenDialogOffen(false);
  }

  return {
    variablenDialogOffen, setVariablenDialogOffen, variablenArt, variablenTyp, setVariablenTyp,
    variablenName, setVariablenName, variablenFehler, setVariablenFehler,
    oeffneVariablenFenster, oeffneListenFenster, handleVariableErstellen,
  };
}
