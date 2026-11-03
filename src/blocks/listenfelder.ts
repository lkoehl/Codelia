// Neue Felder im Block „erzeuge Liste mit“. Ein Feld, das über das Zahnrad dazukommt, ist leer; im Programm
// steht dann None (und der Simulator zeigt manchmal das Wort), das ein Kind nicht erwartet. Deshalb bekommt
// jedes neue Feld einen Platzhalter: eine leere Zeile Text oder eine 0, je nachdem, was in den anderen Feldern
// steht. Er lässt sich direkt beschriften oder durch einen Block ersetzen.
import * as Blockly from "blockly";
import "blockly/blocks";

type Platzhalter = { type: string; fields: Record<string, string | number> };

const ZAHL: Platzhalter = { type: "math_number", fields: { NUM: 0 } };
const TEXT: Platzhalter = { type: "text", fields: { TEXT: "" } };

/** Der Platzhalter passend zu den Feldern, die schon belegt sind (Zahlen: eine 0, sonst ein leerer Text). */
function platzhalterFuer(liste: Blockly.Block): Platzhalter {
  for (let i = 0; liste.getInput(`ADD${i}`)?.connection; i++) {
    const nachbar = liste.getInputTargetBlock(`ADD${i}`);
    const pruefung = nachbar?.outputConnection?.getCheck();
    if (pruefung?.includes("Number")) return ZAHL;
    if (pruefung?.includes("String")) return TEXT;
  }
  return TEXT;
}

function fuelleLeereFelder(liste: Blockly.Block): void {
  const platzhalter = platzhalterFuer(liste);
  for (let i = 0; ; i++) {
    const verbindung = liste.getInput(`ADD${i}`)?.connection;
    if (!verbindung) break;
    if (!verbindung.targetBlock()) verbindung.setShadowState(platzhalter);
  }
}

const vorlage = Blockly.Blocks["lists_create_with"] as
  | { compose: (this: Blockly.Block, container: Blockly.Block) => void; codeliaListenfelder?: boolean }
  | undefined;
if (vorlage && !vorlage.codeliaListenfelder) {
  const original = vorlage.compose;
  vorlage.compose = function (this: Blockly.Block, container: Blockly.Block): void {
    original.call(this, container);
    fuelleLeereFelder(this);
  };
  vorlage.codeliaListenfelder = true;
}
