import * as Blockly from "blockly";

export type VariablenTyp = "Zahl" | "Text" | "Wahrheitswert" | "Farbe" | "Liste";

const DEKLARATION: Record<VariablenTyp, string> = {
  Zahl: "codelia_var_number_declare",
  Text: "codelia_var_text_declare",
  Wahrheitswert: "codelia_var_bool_declare",
  Farbe: "codelia_var_colour_declare",
  Liste: "codelia_list_declare",
};

const STARTWERT: Record<VariablenTyp, string> = {
  Zahl: "math_number",
  Text: "text",
  Wahrheitswert: "logic_boolean",
  Farbe: "colour_picker",
  Liste: "lists_create_empty",
};

const STARTFELDER: Partial<Record<VariablenTyp, Record<string, unknown>>> = {
  Zahl: { NUM: 0 },
  Text: { TEXT: "" },
  Wahrheitswert: { BOOL: "FALSE" },
  Farbe: { COLOUR: "#ff0000" },
};

// Blockly entsorgt beim Löschen einer Variable jede Verwendung einzeln. Steckt eine Verwendung in einer
// anderen (der Zähler einer Zählschleife samt Inhalt), ist sie bei ihrer Runde schon weg, und Blockly
// bricht mitten im Löschen mit einem Fehler ab: Schleife und Inhalt sind fort, die Variable bleibt.
// Schon entsorgte Blöcke werden darum übersprungen.
Blockly.VariableMap.prototype.deleteVariableInternal = function (
  this: Blockly.VariableMap,
  variable: Blockly.VariableModel,
  verwendungen: Blockly.Block[],
): void {
  const bisherigeGruppe = Blockly.Events.getGroup();
  if (!bisherigeGruppe) Blockly.Events.setGroup(true);
  try {
    for (const block of verwendungen) {
      if (!block.isDeadOrDying()) block.dispose(true);
    }
    this.deleteVariable(variable);
  } finally {
    Blockly.Events.setGroup(bisherigeGruppe);
  }
};

Blockly.Extensions.registerMixin("codelia_declaration_menu", {
  customContextMenu(
    this: Blockly.Block,
    optionen: Array<Blockly.ContextMenuRegistry.ContextMenuOption | Blockly.ContextMenuRegistry.LegacyContextMenuOption>,
  ) {
    if (this.isInFlyout) return;
    const variable = (this.getField("VAR") as Blockly.FieldVariable | null)?.getVariable();
    if (!variable) return;
    const variableId = variable.getId();
    optionen.unshift({
      text: `Variable „${variable.name}“ löschen`,
      enabled: true,
      callback: () => {
        if (this.workspace.getVariableById(variableId)) {
          this.workspace.deleteVariableById(variableId);
        }
      },
    });
  },
});

function svgVorbereiten(block: Blockly.Block) {
  if (block instanceof Blockly.BlockSvg) block.initSvg();
}

function svgRendern(block: Blockly.Block) {
  if (block instanceof Blockly.BlockSvg) block.render();
}

function sperreDeklaration(block: Blockly.Block) {
  block.setMovable(false);
  block.setDeletable(false);
}

/** Der Variablenbereich braucht erst Platz, sobald es eine Variable gibt. */
export function aktualisiereVariablenbereich(workspace: Blockly.Workspace, start: Blockly.Block): void {
  const eingang = start.getInput("DECLARATIONS");
  if (workspace.getAllVariables().length > 0) {
    if (!eingang) {
      start.appendStatementInput("DECLARATIONS")
        .setCheck("CodeliaDeclaration")
        .appendField("Variablen");
      svgRendern(start);
    }
  } else if (eingang && !eingang.connection?.targetBlock()) {
    start.removeInput("DECLARATIONS");
    svgRendern(start);
  }
}

function letzteDeklarationsVerbindung(start: Blockly.Block): Blockly.Connection | null {
  let verbindung = start.getInput("DECLARATIONS")?.connection ?? null;
  while (verbindung?.targetBlock()) {
    verbindung = verbindung.targetBlock()!.nextConnection;
  }
  return verbindung;
}

/** Legt eine feste Deklaration im Variablenbereich des Startblocks an. */
export function fuegeDeklarationHinzu(
  workspace: Blockly.Workspace,
  start: Blockly.Block,
  variableId: string,
  typ: VariablenTyp,
): Blockly.Block {
  aktualisiereVariablenbereich(workspace, start);
  const verbindung = letzteDeklarationsVerbindung(start);
  if (!verbindung) throw new Error("Am Startblock fehlt der Variablenbereich.");
  const deklaration = workspace.newBlock(DEKLARATION[typ]);
  svgVorbereiten(deklaration);
  deklaration.setFieldValue(variableId, "VAR");
  deklaration.getInput("VALUE")?.connection?.setShadowState({
    type: STARTWERT[typ],
    ...(STARTFELDER[typ] ? { fields: STARTFELDER[typ] } : {}),
  });
  if (deklaration.previousConnection) {
    verbindung.connect(deklaration.previousConnection);
  }
  sperreDeklaration(deklaration);
  svgRendern(deklaration);
  return deklaration;
}

function alterStartwertTyp(block: Blockly.Block): VariablenTyp | null {
  if (!block.isEnabled()) return null;
  if (block.type === "codelia_var_number_set") return "Zahl";
  if (block.type === "codelia_var_text_set") return "Text";
  if (block.type === "variables_set") {
    const variable = block.workspace.getVariableById(block.getFieldValue("VAR"));
    if (variable?.type === "Liste" && block.getInputTargetBlock("VALUE")?.type === "lists_create_empty") {
      return "Liste";
    }
  }
  return null;
}

/** Überführt die bisherigen Start-Setzer, ohne spätere Zuweisungen zu ändern. */
export function sichereDeklarationen(workspace: Blockly.Workspace, start: Blockly.Block): void {
  if (!start.getInput("DECLARATIONS")) return;
  Blockly.Events.disable();
  try {
    let kandidat = start.getNextBlock();
    const verarbeitet = new Set<string>();
    while (kandidat) {
      if (verarbeitet.has(kandidat.id)) throw new Error("Die Startwerte konnten nicht überführt werden.");
      verarbeitet.add(kandidat.id);
      const typ = alterStartwertTyp(kandidat);
      if (!typ) break;
      const variableId = kandidat.getFieldValue("VAR");
      const schonDeklariert = workspace.getBlocksByType(DEKLARATION[typ], false)
        .some((block) => block.getFieldValue("VAR") === variableId);
      if (schonDeklariert) break;
      const naechster = kandidat.getNextBlock();
      const kommentar = kandidat.getCommentText();
      kandidat.nextConnection?.disconnect();
      start.nextConnection?.disconnect();
      const startwert = kandidat.getInputTargetBlock("VALUE");
      if (startwert) kandidat.getInput("VALUE")?.connection?.disconnect();
      const deklaration = fuegeDeklarationHinzu(workspace, start, variableId, typ);
      if (kommentar) deklaration.setCommentText(kommentar);
      if (startwert) {
        if (startwert.outputConnection) {
          deklaration.getInput("VALUE")?.connection?.connect(startwert.outputConnection);
        }
        svgRendern(startwert);
        svgRendern(deklaration);
      }
      kandidat.dispose(false);
      if (naechster?.previousConnection) start.nextConnection?.connect(naechster.previousConnection);
      kandidat = start.getNextBlock();
    }
    let deklaration = start.getInputTargetBlock("DECLARATIONS");
    while (deklaration) {
      sperreDeklaration(deklaration);
      deklaration = deklaration.getNextBlock();
    }
  } finally {
    Blockly.Events.enable();
  }
}
