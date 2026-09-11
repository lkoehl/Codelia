// Prüft, dass jeder Block des Werkzeugkastens gültigen Code erzeugt —
// Python für das Board und JavaScript für den Simulator.
//
// Läuft ohne Browser: Blockly kann einen Arbeitsraum auch ohne DOM aufbauen,
// solange man ihn nicht anzeigt. Jeder Block wird einzeln an einen
// "Beim Start"-Hut gehängt (Werteblöcke über ein "setze Variable"), dann wird
// der erzeugte Python-Code eingesammelt.
//
// Die Syntaxprüfung übernimmt anschließend echtes Python — siehe
// scripts/blockcheck.py, aufgerufen über "npm run check:blocks".
import * as Blockly from "blockly";
// Das Farbfeld ist seit Blockly 11 ein Plugin und muss auch hier registriert
// werden — sonst kann der Farbblock sein Feld nicht anlegen und die Prüfung
// liefe an ihm vorbei. Gleiche Einbindung wie in src/main.tsx.
import * as fieldColourNS from "@blockly/field-colour";
const fieldColour = fieldColourNS.default ?? fieldColourNS;
fieldColour.registerFieldColour?.();
import { blockDefinitions } from "../src/blocks/definitions.ts";
import { toolbox } from "../src/blocks/toolbox.ts";
import { generatePython } from "../src/blocks/generator.ts";
import { generateSimJs } from "../src/sim/generator.ts";

// Der Simulatorcode läuft später in einer async-Funktion; nur die kann
// await auf oberster Ebene. Der Konstruktor führt nichts aus, er übersetzt
// nur — und wirft bei einem Syntaxfehler.
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

Blockly.defineBlocksWithJsonArray(blockDefinitions);

function sammleTypen(knoten, hinein = []) {
  for (const kind of knoten.contents ?? []) {
    if (kind.kind === "category") sammleTypen(kind, hinein);
    else if (kind.type) hinein.push(kind.type);
  }
  return hinein;
}

const typen = [...new Set(sammleTypen(toolbox))];
const ergebnis = { programme: {}, fehler: [], simFehler: [], uebersprungen: [] };

for (const typ of typen) {
  const ws = new Blockly.Workspace();
  try {
    const hut = ws.newBlock("codelia_on_start");
    const block = ws.newBlock(typ);
    if (block.previousConnection) {
      hut.nextConnection.connect(block.previousConnection);
    } else if (block.outputConnection) {
      // "setze Variable" prüft seinen Eingang nicht auf einen Typ und nimmt
      // daher jeden Werteblock an.
      const setzer = ws.newBlock("variables_set");
      hut.nextConnection.connect(setzer.previousConnection);
      setzer.getInput("VALUE").connection.connect(block.outputConnection);
    } else {
      ergebnis.uebersprungen.push(typ);
      continue;
    }
    ergebnis.programme[typ] = generatePython(ws);
    try {
      const simCode = generateSimJs(ws);
      new AsyncFunction("m", simCode);
    } catch (fehler) {
      ergebnis.simFehler.push({
        typ,
        meldung: String(fehler?.message ?? fehler),
      });
    }
  } catch (fehler) {
    ergebnis.fehler.push({ typ, meldung: String(fehler?.message ?? fehler) });
  } finally {
    ws.dispose();
  }
}

process.stdout.write(JSON.stringify(ergebnis, null, 2));
