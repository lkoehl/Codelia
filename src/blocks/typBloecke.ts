// Variablenblöcke für die Typen Wahrheitswert und Farbe, dazu der Listen-
// Leseblock und die Umwandlung zwischen Zahl und Text.
//
// Wie bei Zahl und Text gilt: Der Typ steht in der Variablen selbst. Ein
// Wahrheitswert passt nur in Wahr/Falsch-Steckplätze, eine Farbe nur in
// Farb-Steckplätze — das Zusammenstecken falscher Typen geht gar nicht erst.
// Das gesamte Typmodell steht in docs/DATENTYPEN.md.

import { BLOCK_FARBEN } from "./palette";

type Definition = Record<string, unknown>;

interface Typ {
  name: string;
  check: string;
  /** Feldtyp für Leser/Setzer/Deklaration, siehe typedVariables.ts */
  feld: string;
  deklFeld: string;
  id: string;
}

const TYPEN: Typ[] = [
  { name: "Wahrheitswert", check: "Boolean", feld: "field_codelia_bool_variable", deklFeld: "field_codelia_bool_declaration", id: "bool" },
  { name: "Farbe", check: "Colour", feld: "field_codelia_colour_variable", deklFeld: "field_codelia_colour_declaration", id: "colour" },
];

function blockeFuer(typ: Typ): Definition[] {
  const colour = BLOCK_FARBEN.variablen;
  return [
    {
      type: `codelia_var_${typ.id}_declare`,
      message0: `Erstelle Variable %1 vom Typ ${typ.name}`,
      args0: [{ type: typ.deklFeld, name: "VAR" }],
      message1: "mit Startwert %1",
      args1: [{ type: "input_value", name: "VALUE", check: typ.check }],
      previousStatement: "CodeliaDeclaration",
      nextStatement: "CodeliaDeclaration",
      colour,
      extensions: ["codelia_declaration_menu"],
      tooltip: `Legt eine ${typ.name}-Variable an. Der Startwert wird beim Programmstart gesetzt.`,
    },
    {
      type: `codelia_var_${typ.id}_get`,
      message0: `${typ.name} %1`,
      args0: [{ type: typ.feld, name: "VAR" }],
      output: typ.check,
      colour,
      tooltip: `Liest den Wert dieser ${typ.name}-Variable.`,
    },
    {
      type: `codelia_var_${typ.id}_set`,
      message0: `setze ${typ.name} %1 auf %2`,
      args0: [
        { type: typ.feld, name: "VAR" },
        { type: "input_value", name: "VALUE", check: typ.check },
      ],
      previousStatement: null,
      nextStatement: null,
      inputsInline: true,
      colour,
      tooltip: `Setzt eine ${typ.name}-Variable auf einen neuen Wert.`,
    },
  ];
}

export const typBloeckeDefinitionen: Definition[] = [
  {
    // Zählschleife über eine Zahl-Variable. Zählt von selbst auch abwärts, wenn der Start
    // größer ist als das Ende; der Schritt ist immer eine positive Größe.
    type: "codelia_for",
    message0: "zähle %1 von %2 bis %3 mit Schritt %4",
    args0: [
      { type: "field_codelia_counter_variable", name: "VAR" },
      { type: "input_value", name: "VON", check: "Number" },
      { type: "input_value", name: "BIS", check: "Number" },
      { type: "input_value", name: "SCHRITT", check: "Number" },
    ],
    message1: "%1",
    args1: [{ type: "input_statement", name: "DO" }],
    previousStatement: null,
    nextStatement: null,
    inputsInline: true,
    colour: BLOCK_FARBEN.kontrolle,
    tooltip: "Zählt die Variable von … bis … und wiederholt die Blöcke darin bei jedem Wert. Ist der Start größer als das Ende, zählt sie abwärts.",
  },
  {
    // Schreibt auf dem Calliope in die serielle Ausgabe, im Simulator ins Protokoll.
    type: "codelia_print",
    message0: "gib aus %1",
    args0: [{ type: "input_value", name: "VALUE" }],
    previousStatement: null,
    nextStatement: null,
    inputsInline: true,
    colour: BLOCK_FARBEN.aktion,
    tooltip: "Schreibt einen Wert in die Ausgabe. Am Calliope siehst du ihn im Feld „Ausgabe vom Calliope“, im Simulator im Protokoll.",
  },
  ...TYPEN.flatMap(blockeFuer),
  {
    // Der Leseblock für Listen hat einen eigenen Ausgabetyp. Ältere Projekte
    // benutzen weiter den allgemeinen Variablenblock.
    type: "codelia_var_list_get",
    message0: "Liste %1",
    args0: [{ type: "field_codelia_list_variable", name: "VAR" }],
    output: "Array",
    colour: BLOCK_FARBEN.listen,
    tooltip: "Liest diese Liste. Sie passt nur dort, wo eine Liste gebraucht wird.",
  },
  {
    type: "codelia_to_text",
    message0: "Text aus %1",
    args0: [{ type: "input_value", name: "VALUE", check: ["Number", "Boolean", "String"] }],
    output: "String",
    inputsInline: true,
    colour: BLOCK_FARBEN.text,
    tooltip: "Macht aus einer Zahl oder einem Wahrheitswert einen Text.",
  },
  {
    type: "codelia_to_number",
    message0: "Zahl aus %1",
    args0: [{ type: "input_value", name: "VALUE", check: "String" }],
    output: "Number",
    inputsInline: true,
    colour: BLOCK_FARBEN.mathematik,
    tooltip: "Macht aus einem Text wie „42“ oder „3.5“ eine Zahl. Steht etwas anderes darin, meldet der Calliope einen Fehler.",
  },
];
