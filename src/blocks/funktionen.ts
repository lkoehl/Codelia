// Eigene Funktionen ohne Eingabewerte: Mehrere Blöcke bekommen einen Namen und lassen sich
// danach mit einem einzigen Block aufrufen.
//
// Codelia benutzt Blocklys fertige Blöcke „Funktion definieren“ und „Funktion aufrufen“.
// Eingabewerte (Parameter) gibt es bewusst nicht: Sie hätten keinen Typ, und Variablen
// ohne Typ passen nicht zu den Datentypen in Codelia. Daher fehlt das Zahnrad zum
// Hinzufügen von Eingaben, und auch der Kommentar, den Blockly sonst mitbringt.
import * as Blockly from "blockly";

export const FUNKTION_DEFINIEREN = "procedures_defnoreturn";
export const FUNKTION_AUFRUFEN = "procedures_callnoreturn";

const definition = Blockly.Blocks[FUNKTION_DEFINIEREN] as {
  init: (this: Blockly.Block) => void;
  codeliaAngepasst?: boolean;
};

// Nur einmal anpassen, auch wenn das Modul im Entwicklungsmodus neu geladen wird.
if (definition && !definition.codeliaAngepasst) {
  const urspruenglich = definition.init;
  definition.init = function (this: Blockly.Block) {
    urspruenglich.call(this);
    (this as Blockly.Block & { setMutator?: (mutator: null) => void }).setMutator?.(null);
    this.setCommentText(null);
  };
  definition.codeliaAngepasst = true;
}

/**
 * Der Inhalt des Werkzeugkasten-Bereichs „Funktionen“: der Definitionsblock und je ein
 * Aufrufblock für jede vorhandene Funktion. Funktionen mit Rückgabewert gibt es nicht.
 */
export function funktionenFlyout(workspace: Blockly.WorkspaceSvg): Element[] {
  return Blockly.Procedures.flyoutCategory(workspace).filter((element) => {
    const typ = element.getAttribute("type");
    return typ === FUNKTION_DEFINIEREN || typ === FUNKTION_AUFRUFEN;
  });
}
