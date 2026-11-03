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
import { baueWerkzeugkasten } from "../src/blocks/toolbox.ts";
import { generatePython } from "../src/blocks/generator.ts";
import { generateSimJs } from "../src/sim/generator.ts";
import { beispielprogramme } from "../src/project/examples.ts";

// Der Simulatorcode läuft später in einer async-Funktion; nur die kann
// await auf oberster Ebene. Der Konstruktor führt nichts aus, er übersetzt
// nur — und wirft bei einem Syntaxfehler.
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

Blockly.defineBlocksWithJsonArray(blockDefinitions);

// Kategorien, die ihren Inhalt erst zur Laufzeit im Browser aufbauen, haben
// im Werkzeugkasten keine Blockliste, die sich hier auslesen ließe. Damit sie
// trotzdem mitgeprüft werden, stehen ihre Blöcke hier — sonst fielen sie
// unbemerkt aus der Prüfung, sobald eine Kategorie dynamisch wird.
const BLOECKE_DYNAMISCHER_KATEGORIEN = {
  CODELIA_VARIABLES: [
    "codelia_var_number_set", "codelia_var_number_get", "codelia_var_number_change",
    "codelia_var_text_set", "codelia_var_text_get",
    "codelia_var_bool_set", "codelia_var_bool_get", "codelia_var_colour_set", "codelia_var_colour_get",
    "variables_set", "variables_get", "math_change",
  ],
  CODELIA_FUNCTIONS: ["procedures_defnoreturn", "procedures_callnoreturn"],
  CODELIA_LISTS: [
    "lists_create_empty", "lists_create_with", "codelia_var_list_get",
    "codelia_list_append", "codelia_list_length", "codelia_list_is_empty",
    "codelia_list_get", "codelia_list_set", "codelia_list_remove",
  ],
  // „Erweiterungen“ öffnet die Kartenauswahl zum Aktivieren von Bereichen,
  // keine Blöcke. Die aktivierten Bereiche stehen als normale Kategorien
  // beziehungsweise als CODELIA_LISTS oben im Werkzeugkasten.
  CODELIA_EXTENSIONS: [],
};

const ALLE_ZUSATZBEREICHE = ["listen", "funk", "ton", "pins"];
const START_DEKLARATIONEN = new Set([
  "codelia_var_number_declare", "codelia_var_text_declare", "codelia_list_declare",
  "codelia_var_bool_declare", "codelia_var_colour_declare",
]);

function sammleTypen(knoten, hinein = []) {
  for (const kind of knoten.contents ?? []) {
    if (kind.custom) {
      const bekannt = BLOECKE_DYNAMISCHER_KATEGORIEN[kind.custom];
      if (!bekannt) {
        throw new Error(
          `Die Kategorie „${kind.name}" baut ihren Inhalt dynamisch auf ` +
            `(custom: "${kind.custom}"). Trage ihre Blöcke in ` +
            `BLOECKE_DYNAMISCHER_KATEGORIEN ein, sonst prüft sie niemand.`,
        );
      }
      hinein.push(...bekannt);
    } else if (kind.kind === "category") sammleTypen(kind, hinein);
    else if (kind.type) hinein.push(kind.type);
  }
  return hinein;
}

// Alle optionalen Pakete aktivieren, damit ihre Blöcke genauso streng wie
// der Einstiegs-Werkzeugkasten geprüft werden.
const typen = [...new Set([...sammleTypen(baueWerkzeugkasten([
  "bodenfeuchte", "ultraschall", "co2",
  "servoboard",
], ALLE_ZUSATZBEREICHE)), ...START_DEKLARATIONEN])];
const ergebnis = { programme: {}, fehler: [], simFehler: [], uebersprungen: [] };

for (const typ of typen) {
  const ws = new Blockly.Workspace();
  try {
    if (typ === "procedures_defnoreturn" || typ === "procedures_callnoreturn") {
      // Funktionsblöcke stehen für sich im Arbeitsraum: Definition und Aufruf prüft man nur zusammen.
      Blockly.serialization.workspaces.load({ blocks: { blocks: [
        { type: "codelia_on_start", next: { block: { type: "procedures_callnoreturn", extraState: { name: "pruefe" } } } },
        { type: "procedures_defnoreturn", x: 300, y: 0, fields: { NAME: "pruefe" }, inputs: { STACK: { block: { type: "codelia_display_clear" } } } },
      ] } }, ws);
      ergebnis.programme[typ] = generatePython(ws);
      try {
        new AsyncFunction("m", generateSimJs(ws));
      } catch (fehler) {
        ergebnis.simFehler.push({ typ, meldung: String(fehler?.message ?? fehler) });
      }
      continue;
    }
    const hut = ws.newBlock("codelia_on_start");
    const block = ws.newBlock(typ);
    if (START_DEKLARATIONEN.has(typ)) {
      hut.getInput("DECLARATIONS").connection.connect(block.previousConnection);
    } else if (block.previousConnection) {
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

// Die Vorlagen sind von Hand zusammengesetzte Blockly-Serialisierungen.
// Sie bekommen deshalb eine eigene Prüfung: Ein Tippfehler in einem Input- oder
// Feldnamen darf nicht erst beim Klick auf „Öffnen" auffallen.
for (const beispiel of beispielprogramme) {
  const ws = new Blockly.Workspace();
  const typ = `Beispiel: ${beispiel.name}`;
  try {
    Blockly.serialization.workspaces.load(beispiel.workspace, ws);
    const start = ws.getBlocksByType("codelia_on_start", false);
    if (start.length !== 1 || !start[0].getNextBlock()) {
      throw new Error("braucht genau einen Startblock mit angeschlossenem Programm");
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
