// Zweiter Generator: derselbe Arbeitsraum, aber als JavaScript für den
// Simulator statt als Python für das Board.
//
// Warum zwei Generatoren und kein Python im Browser? Ein MicroPython im
// Browser wäre ein mehrere Megabyte großes WebAssembly-Paket, das auch noch
// offline mitzuschleppen wäre. Die Blöcke kennen wir dagegen selbst — und
// aus ihnen entsteht JavaScript, das der Browser ohnehin ausführt.
//
// Die Regel dabei: Jeder Block, der im Werkzeugkasten steht, braucht hier
// eine Entsprechung. „npm run check:blocks" prüft das mit.
//
// Alles, was Zeit kostet, wird mit await aufgerufen; jede Schleife bekommt
// zusätzlich einen Atemzug (INFINITE_LOOP_TRAP). Das erzeugte Programm läuft
// deshalb in einer async-Funktion, die jederzeit abgebrochen werden kann.

import { Names } from "blockly";
import type * as Blockly from "blockly";
import { javascriptGenerator, Order } from "blockly/javascript";
import { matrixAusBlock } from "../blocks/matrix";
import { FUNKTION_DEFINIEREN } from "../blocks/funktionen";
import { listenfelderCode } from "../blocks/leereFelder";
import { installiereNamensregeln, RESERVIERT_SIMULATOR } from "../blocks/namen";

installiereNamensregeln(javascriptGenerator, RESERVIERT_SIMULATOR);

/** Name des Maschinenobjekts im erzeugten Code. */
const M = "m";

javascriptGenerator.forBlock["math_arithmetic"] = (block) => {
  const a = javascriptGenerator.valueToCode(block, "A", Order.NONE) || "0";
  const b = javascriptGenerator.valueToCode(block, "B", Order.NONE) || "0";
  return [`${M}.rechne(${JSON.stringify(block.getFieldValue("OP"))}, ${a}, ${b})`, Order.FUNCTION_CALL];
};

// „Rest“ und „runden“ mit den Regeln von Python (Vorzeichen des Rests, 2,5 wird 3) statt denen von JavaScript.
javascriptGenerator.forBlock["math_modulo"] = (block) => {
  const a = javascriptGenerator.valueToCode(block, "DIVIDEND", Order.NONE) || "0";
  const b = javascriptGenerator.valueToCode(block, "DIVISOR", Order.NONE) || "0";
  return [`${M}.rest(${a}, ${b})`, Order.FUNCTION_CALL];
};
javascriptGenerator.forBlock["math_round"] = (block) => {
  const zahl = javascriptGenerator.valueToCode(block, "NUM", Order.NONE) || "0";
  return [`${M}.runden(${JSON.stringify(block.getFieldValue("OP"))}, ${zahl})`, Order.FUNCTION_CALL];
};

// „erzeuge Liste mit“: ein leeres Feld wird 0 oder ein leerer Text statt null, wie auf dem Board (siehe leereFelder.ts).
javascriptGenerator.forBlock["lists_create_with"] = (block) => {
  const felder = listenfelderCode(block, (feld) => javascriptGenerator.valueToCode(block, feld, Order.NONE));
  return [`[${felder.join(", ")}]`, Order.ATOMIC];
};

// Vergleiche mit den Regeln des Boards (Listen nach Inhalt, Zahl und Text nie gleich, Zahl mit Text nicht ordenbar),
// nicht mit JavaScripts == und <.
javascriptGenerator.forBlock["logic_compare"] = (block) => {
  const a = javascriptGenerator.valueToCode(block, "A", Order.NONE) || "0";
  const b = javascriptGenerator.valueToCode(block, "B", Order.NONE) || "0";
  return [`${M}.vergleiche(${JSON.stringify(block.getFieldValue("OP"))}, ${a}, ${b})`, Order.FUNCTION_CALL];
};

// Blocklys Zufallszahl tauscht zwar die Grenzen, nimmt aber Kommazahlen und Text hin; das Board schneidet sie mit int() ab.
javascriptGenerator.forBlock["math_random_int"] = (block) => {
  const von = javascriptGenerator.valueToCode(block, "FROM", Order.NONE) || "0";
  const bis = javascriptGenerator.valueToCode(block, "TO", Order.NONE) || "0";
  return [`${M}.zufallszahl(${von}, ${bis})`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["text_join"] = (block) => {
  const teile = block.inputList.filter((input) => /^ADD\d+$/.test(input.name))
    .map((input) => javascriptGenerator.valueToCode(block, input.name, Order.NONE) || "''");
  return [`${M}.textTeile([${teile.join(", ")}])`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["codelia_on_start"] = () => null;

javascriptGenerator.forBlock["codelia_var_number_get"] = javascriptGenerator.forBlock["variables_get"];
javascriptGenerator.forBlock["codelia_var_text_get"] = javascriptGenerator.forBlock["variables_get"];
javascriptGenerator.forBlock["codelia_var_number_set"] = (block) => {
  const name = javascriptGenerator.getVariableName(block.getFieldValue("VAR"));
  const value = javascriptGenerator.valueToCode(block, "VALUE", Order.NONE) || "0";
  return `${name} = ${value};\n`;
};
javascriptGenerator.forBlock["codelia_var_text_set"] = (block) => {
  const name = javascriptGenerator.getVariableName(block.getFieldValue("VAR"));
  const value = javascriptGenerator.valueToCode(block, "VALUE", Order.NONE) || "''";
  return `${name} = ${value};\n`;
};
javascriptGenerator.forBlock["codelia_var_bool_get"] = javascriptGenerator.forBlock["variables_get"];
javascriptGenerator.forBlock["codelia_var_colour_get"] = javascriptGenerator.forBlock["variables_get"];
javascriptGenerator.forBlock["codelia_var_list_get"] = javascriptGenerator.forBlock["variables_get"];
javascriptGenerator.forBlock["codelia_var_bool_set"] = (block) => {
  const name = javascriptGenerator.getVariableName(block.getFieldValue("VAR"));
  const value = javascriptGenerator.valueToCode(block, "VALUE", Order.NONE) || "false";
  return `${name} = ${value};\n`;
};
javascriptGenerator.forBlock["codelia_var_colour_set"] = (block) => {
  const name = javascriptGenerator.getVariableName(block.getFieldValue("VAR"));
  const value = javascriptGenerator.valueToCode(block, "VALUE", Order.NONE) || "'#ff0000'";
  return `${name} = ${value};\n`;
};
javascriptGenerator.forBlock["codelia_var_bool_declare"] = javascriptGenerator.forBlock["codelia_var_bool_set"];
javascriptGenerator.forBlock["codelia_var_colour_declare"] = javascriptGenerator.forBlock["codelia_var_colour_set"];

// Zählschleife: Die Variable bekommt bei jedem Durchlauf den nächsten Wert und behält am
// Ende den letzten, genau wie in Python (bei leerer Zählung bleibt sie unverändert).
javascriptGenerator.forBlock["codelia_for"] = (block) => {
  const name = javascriptGenerator.getVariableName(block.getFieldValue("VAR"));
  const von = javascriptGenerator.valueToCode(block, "VON", Order.NONE) || "0";
  const bis = javascriptGenerator.valueToCode(block, "BIS", Order.NONE) || "0";
  const schritt = javascriptGenerator.valueToCode(block, "SCHRITT", Order.NONE) || "1";
  const rumpf = javascriptGenerator.addLoopTrap(javascriptGenerator.statementToCode(block, "DO"), block);
  const wert = javascriptGenerator.nameDB_!.getDistinctName("zaehlwert", Names.NameType.VARIABLE);
  return `for (const ${wert} of ${M}.zaehle(${von}, ${bis}, ${schritt})) {\n  ${name} = ${wert};\n${rumpf}}\n`;
};

// Eigene Funktionen: Die Definition wird zu einer async-Funktion, der Aufruf wartet auf sie.
javascriptGenerator.forBlock["procedures_defnoreturn"] = (block) => {
  const name = javascriptGenerator.nameDB_!.getName(block.getFieldValue("NAME"), Names.NameType.PROCEDURE);
  const rumpf = javascriptGenerator.statementToCode(block, "STACK");
  // definitions_ ist in Blocklys Typen geschützt, wird aber von allen Generatoren so benutzt.
  (javascriptGenerator as unknown as { definitions_: Record<string, string> }).definitions_[`%${name}`] =
    `async function ${name}() {\n  await ${M}.funktionStart();\n${rumpf}  ${M}.funktionEnde();\n}`;
  return null;
};

javascriptGenerator.forBlock["procedures_callnoreturn"] = (block) => {
  const name = javascriptGenerator.nameDB_!.getName(block.getFieldValue("NAME"), Names.NameType.PROCEDURE);
  return `await ${name}();\n`;
};

javascriptGenerator.forBlock["codelia_print"] = (block) => {
  const wert = javascriptGenerator.valueToCode(block, "VALUE", Order.NONE) || "''";
  return `${M}.melde(${M}.text(${wert}));\n`;
};

javascriptGenerator.forBlock["codelia_to_text"] = (block) => {
  const wert = javascriptGenerator.valueToCode(block, "VALUE", Order.NONE) || "0";
  return [`${M}.text(${wert})`, Order.FUNCTION_CALL];
};
javascriptGenerator.forBlock["codelia_to_number"] = (block) => {
  const wert = javascriptGenerator.valueToCode(block, "VALUE", Order.NONE) || "''";
  return [`${M}.zahlAusText(${wert})`, Order.FUNCTION_CALL];
};

// Wiederholungen: Die Anzahl wird einmal vorab zur ganzen Zahl abgeschnitten,
// wie range(int(n)) in Python.
javascriptGenerator.forBlock["controls_repeat_ext"] = (block) => {
  const anzahl = javascriptGenerator.valueToCode(block, "TIMES", Order.ASSIGNMENT) || "0";
  const rumpf = javascriptGenerator.addLoopTrap(javascriptGenerator.statementToCode(block, "DO"), block);
  const zaehler = javascriptGenerator.nameDB_!.getDistinctName("count", Names.NameType.VARIABLE);
  const ende = javascriptGenerator.nameDB_!.getDistinctName("repeat_end", Names.NameType.VARIABLE);
  return `var ${ende} = ${M}.ganz(${anzahl});\nfor (var ${zaehler} = 0; ${zaehler} < ${ende}; ${zaehler}++) {\n${rumpf}}\n`;
};

// „ändere um“: wie x += delta in Python. Ein Text oder eine Variable ohne Wert ist dort ein Fehler (Blocklys Vorgabe
// würde still mit 0 beginnen oder Text anhängen).
javascriptGenerator.forBlock["codelia_var_number_change"] = (block) => {
  const name = javascriptGenerator.getVariableName(block.getFieldValue("VAR"));
  const delta = javascriptGenerator.valueToCode(block, "DELTA", Order.ASSIGNMENT) || "0";
  return `${name} = ${M}.rechne("ADD", ${name}, ${delta});\n`;
};
javascriptGenerator.forBlock["codelia_var_number_declare"] = javascriptGenerator.forBlock["codelia_var_number_set"];
javascriptGenerator.forBlock["codelia_var_text_declare"] = javascriptGenerator.forBlock["codelia_var_text_set"];
javascriptGenerator.forBlock["codelia_list_declare"] = (block) => {
  const name = javascriptGenerator.getVariableName(block.getFieldValue("VAR"));
  const value = javascriptGenerator.valueToCode(block, "VALUE", Order.NONE) || "[]";
  return `${name} = ${value};\n`;
};

javascriptGenerator.forBlock["codelia_forever"] = (block) => {
  const rumpf = javascriptGenerator.statementToCode(block, "DO");
  return `while (true) {\n  await ${M}.atme();\n${rumpf}}\n`;
};

javascriptGenerator.forBlock["codelia_wait"] = (block) => {
  const zeit = javascriptGenerator.valueToCode(block, "TIME", Order.NONE) || "1000";
  return `await ${M}.schlafe(${zeit});\n`;
};

javascriptGenerator.forBlock["codelia_list_append"] = (block) => {
  const liste =
    javascriptGenerator.valueToCode(block, "LISTE", Order.NONE) || "[]";
  const wert =
    javascriptGenerator.valueToCode(block, "WERT", Order.NONE) || "null";
  return `${M}.listeAnhaengen(${liste}, ${wert});\n`;
};

javascriptGenerator.forBlock["codelia_list_length"] = (block) => {
  const liste = javascriptGenerator.valueToCode(block, "LISTE", Order.NONE) || "[]";
  return [`${M}.listeLaenge(${liste})`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["codelia_list_is_empty"] = (block) => {
  const liste = javascriptGenerator.valueToCode(block, "LISTE", Order.NONE) || "[]";
  return [`${M}.listeIstLeer(${liste})`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["codelia_list_get"] = (block) => {
  const liste = javascriptGenerator.valueToCode(block, "LISTE", Order.MEMBER) || "[]";
  const index = javascriptGenerator.valueToCode(block, "INDEX", Order.NONE) || "0";
  return [`${M}.listeLesen(${liste}, ${index})`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["codelia_list_set"] = (block) => {
  const liste = javascriptGenerator.valueToCode(block, "LISTE", Order.MEMBER) || "[]";
  const index = javascriptGenerator.valueToCode(block, "INDEX", Order.NONE) || "0";
  const wert = javascriptGenerator.valueToCode(block, "WERT", Order.NONE) || "null";
  return `${M}.listeSetzen(${liste}, ${index}, ${wert});\n`;
};

javascriptGenerator.forBlock["codelia_list_remove"] = (block) => {
  const liste = javascriptGenerator.valueToCode(block, "LISTE", Order.MEMBER) || "[]";
  const index = javascriptGenerator.valueToCode(block, "INDEX", Order.NONE) || "0";
  return `${M}.listeEntfernen(${liste}, ${index});\n`;
};

javascriptGenerator.forBlock["codelia_display_image"] = (block) => {
  return `${M}.zeigeBild('${block.getFieldValue("IMAGE")}');\n`;
};

javascriptGenerator.forBlock["codelia_display_pattern"] = (block) => {
  return `${M}.zeigeMuster(${JSON.stringify(matrixAusBlock(block))});\n`;
};

javascriptGenerator.forBlock["codelia_display_text"] = (block) => {
  const text = javascriptGenerator.valueToCode(block, "TEXT", Order.NONE) || "''";
  return `await ${M}.laufschrift(${M}.anzeigeText(${text}));\n`;
};

javascriptGenerator.forBlock["codelia_display_number"] = (block) => {
  const zahl = javascriptGenerator.valueToCode(block, "NUM", Order.NONE) || "0";
  return `await ${M}.laufschrift(${M}.text(${zahl}));\n`;
};

javascriptGenerator.forBlock["codelia_display_clear"] = () => `${M}.loeschen();\n`;

javascriptGenerator.forBlock["codelia_display_on_off"] = (block) => {
  const an = block.getFieldValue("STATUS") === "AN";
  return `${M}.anzeigeSchalten(${an});\n`;
};

javascriptGenerator.forBlock["codelia_set_pixel"] = (block) => {
  const x = javascriptGenerator.valueToCode(block, "X", Order.NONE) || "0";
  const y = javascriptGenerator.valueToCode(block, "Y", Order.NONE) || "0";
  const hell = block.getFieldValue("STATUS") === "AN" ? 9 : 0;
  return `${M}.setzePunkt(${x}, ${y}, ${hell});\n`;
};

javascriptGenerator.forBlock["codelia_button_pressed"] = (block) => {
  const taste = block.getFieldValue("BUTTON");
  const modus = block.getFieldValue("MODE");
  return [`${M}.taste('${taste}', '${modus}')`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["codelia_pin_touched"] = (block) => {
  return [`${M}.pinBeruehrt(${block.getFieldValue("PIN")})`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["codelia_logo_touched"] = () => {
  return [`${M}.logo()`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["codelia_acceleration"] = (block) => {
  return [`${M}.achse('${block.getFieldValue("ACHSE")}')`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["codelia_gesture"] = (block) => {
  const geste = block.getFieldValue("GESTE");
  if (block.getFieldValue("MODE") === "was_gesture") {
    return [`${M}.gesteWar('${geste}')`, Order.FUNCTION_CALL];
  }
  return [`${M}.aktuelleGeste() === '${geste}'`, Order.EQUALITY];
};

javascriptGenerator.forBlock["codelia_compass"] = () => [
  `${M}.kompass()`,
  Order.FUNCTION_CALL,
];

javascriptGenerator.forBlock["codelia_temperature"] = () => [
  `${M}.temperatur()`,
  Order.FUNCTION_CALL,
];

javascriptGenerator.forBlock["codelia_light"] = () => [
  `${M}.lichtstaerke()`,
  Order.FUNCTION_CALL,
];

javascriptGenerator.forBlock["codelia_sound_level"] = () => [
  `${M}.schallpegel()`,
  Order.FUNCTION_CALL,
];

javascriptGenerator.forBlock["codelia_scd40"] = (block) => [
  `${M}.scd40('${block.getFieldValue("WERT")}')`,
  Order.FUNCTION_CALL,
];

javascriptGenerator.forBlock["codelia_soil_moisture"] = () => [
  `${M}.bodenfeuchte()`,
  Order.FUNCTION_CALL,
];

javascriptGenerator.forBlock["codelia_ultrasonic"] = () => [
  `${M}.ultraschallAbstand()`,
  Order.FUNCTION_CALL,
];

javascriptGenerator.forBlock["codelia_radio_group"] = (block) => {
  const gruppe = javascriptGenerator.valueToCode(block, "GRUPPE", Order.NONE) || "0";
  return `${M}.funkGruppe(${gruppe});\n`;
};

javascriptGenerator.forBlock["codelia_radio_send"] = (block) => {
  const nachricht = javascriptGenerator.valueToCode(block, "NACHRICHT", Order.NONE) || "''";
  return `${M}.funkSenden(${nachricht});\n`;
};

javascriptGenerator.forBlock["codelia_radio_available"] = () => [
  `${M}.funkNachrichtVorhanden()`,
  Order.FUNCTION_CALL,
];

javascriptGenerator.forBlock["codelia_radio_receive"] = () => [
  `${M}.funkNachrichtLesen()`,
  Order.FUNCTION_CALL,
];

javascriptGenerator.forBlock["codelia_play_melody"] = (block) => {
  return `await ${M}.melodie('${block.getFieldValue("MELODIE")}');\n`;
};

javascriptGenerator.forBlock["codelia_tone"] = (block) => {
  const hz = javascriptGenerator.valueToCode(block, "FREQUENZ", Order.NONE) || "440";
  const ms = javascriptGenerator.valueToCode(block, "DAUER", Order.NONE) || "250";
  return `await ${M}.ton(${hz}, ${ms});\n`;
};

javascriptGenerator.forBlock["codelia_sound"] = (block) => {
  return `await ${M}.geraeusch('${block.getFieldValue("GERAEUSCH")}');\n`;
};

javascriptGenerator.forBlock["codelia_say"] = (block) => {
  const text = javascriptGenerator.valueToCode(block, "TEXT", Order.NONE) || "''";
  return `await ${M}.sprich(${text});\n`;
};

javascriptGenerator.forBlock["codelia_rgb_one"] = (block) => {
  const farbe =
    javascriptGenerator.valueToCode(block, "FARBE", Order.NONE) || "'#ff0000'";
  return `${M}.rgbEine(${block.getFieldValue("LED")}, ${farbe});\n`;
};

javascriptGenerator.forBlock["codelia_rgb_all"] = (block) => {
  const farbe =
    javascriptGenerator.valueToCode(block, "FARBE", Order.NONE) || "'#ff0000'";
  return `${M}.rgbAlle(${farbe});\n`;
};

javascriptGenerator.forBlock["codelia_rgb_off"] = () => `${M}.rgbAus();\n`;

javascriptGenerator.forBlock["codelia_motor_fahren"] = (block) => {
  const tempo = javascriptGenerator.valueToCode(block, "TEMPO", Order.NONE) || "0";
  return (
    `${M}.motor('${block.getFieldValue("MOTOR")}', ` +
    `${block.getFieldValue("RICHTUNG")}, ${tempo});\n`
  );
};

javascriptGenerator.forBlock["codelia_motor_stopp"] = (block) => {
  return `${M}.motorStopp('${block.getFieldValue("MOTOR")}');\n`;
};

javascriptGenerator.forBlock["codelia_servoboard_winkel"] = (block) => {
  const winkel = javascriptGenerator.valueToCode(block, "WINKEL", Order.NONE) || "90";
  return `${M}.servoWinkel(${block.getFieldValue("PORT")}, ${winkel});\n`;
};

javascriptGenerator.forBlock["codelia_servoboard_drehen"] = (block) => {
  const tempo = javascriptGenerator.valueToCode(block, "TEMPO", Order.NONE) || "0";
  return (
    `${M}.servoDrehen(${block.getFieldValue("PORT")}, ` +
    `${block.getFieldValue("RICHTUNG")}, ${tempo});\n`
  );
};

javascriptGenerator.forBlock["codelia_servoboard_stopp"] = (block) => {
  return `${M}.servoStopp(${block.getFieldValue("PORT")});\n`;
};

javascriptGenerator.forBlock["codelia_pin_read_digital"] = (block) => {
  return [`${M}.pinLiesDigital(${block.getFieldValue("PIN")})`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["codelia_pin_read_analog"] = () => {
  return [`${M}.pinLiesAnalog()`, Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock["codelia_pin_write_digital"] = (block) => {
  return (
    `${M}.pinSchreibeDigital(${block.getFieldValue("PIN")}, ` +
    `${block.getFieldValue("WERT")});\n`
  );
};

javascriptGenerator.forBlock["codelia_pin_write_analog"] = (block) => {
  const wert = javascriptGenerator.valueToCode(block, "WERT", Order.NONE) || "0";
  return `${M}.pinSchreibeAnalog(${block.getFieldValue("PIN")}, ${wert});\n`;
};

// Der Farbwähler ist ein eigener Block (Blockly 11 hat die Farbblöcke
// ausgelagert) und braucht darum auch hier einen Generator.
javascriptGenerator.forBlock["colour_picker"] = (block) => {
  return [`'${block.getFieldValue("COLOUR")}'`, Order.ATOMIC];
};

javascriptGenerator.forBlock["codelia_colour_rgb"] = (block) => {
  return [
    `[${block.getFieldValue("ROT")}, ${block.getFieldValue("GRUEN")}, ${block.getFieldValue("BLAU")}]`,
    Order.ATOMIC,
  ];
};

/**
 * Erzeugt das lauffähige JavaScript für einen Arbeitsraum.
 *
 * Wie beim Python-Generator zählt nur, was an einem „Beim Start"-Hut hängt.
 * Zurück kommt der Rumpf einer async-Funktion, die das Maschinenobjekt
 * unter dem Namen `m` erwartet.
 */
export function generateSimJs(workspace: Blockly.Workspace): string {
  javascriptGenerator.init(workspace);
  // Vor jeder Anweisung meldet sich der Block beim Simulator: So lässt sich der Ablauf
  // verlangsamen, Schritt für Schritt gehen und bei einem Fehler der Block zeigen.
  javascriptGenerator.STATEMENT_PREFIX = `await ${M}.block(%1);\n`;
  // Blockly setzt die Id in einfache Anführungszeichen, ohne sie zu schützen. Eine Id aus einer
  // fremden Datei könnte dann Programmcode einschleusen; als JSON-Zeichenkette bleibt sie Text.
  javascriptGenerator.injectId = (text, block) => text.replace(/%1/g, () => JSON.stringify(block.id));
  // Jede Schleife — auch „wiederhole solange" aus dem Standardkatalog —
  // bekommt einen Atemzug an den Anfang. Ohne ihn friert eine Schleife ohne
  // Warte-Block die Seite ein und ließe sich nicht mehr anhalten.
  javascriptGenerator.INFINITE_LOOP_TRAP = `await ${M}.atme();\n`;

  // Die Variablen melden sich beim Simulator an; er zeigt ihre Werte neben dem Board.
  const variablen = workspace.getAllVariables()
    .filter((variable) => workspace.getVariableUsesById(variable.getId()).length > 0)
    .map((variable) =>
    `[${JSON.stringify(variable.name)}, ${JSON.stringify(variable.type || "Zahl")}, () => ${javascriptGenerator.getVariableName(variable.getId())}]`);
  // Die Definitionen eigener Funktionen kommen vor das Programm.
  for (const funktion of workspace.getBlocksByType(FUNKTION_DEFINIEREN, false)) {
    if (funktion.isEnabled()) javascriptGenerator.blockToCode(funktion);
  }

  let code = variablen.length ? `${M}.beobachte([${variablen.join(", ")}]);\n` : "";
  for (const hut of workspace.getBlocksByType("codelia_on_start")) {
    if (!hut.isEnabled()) continue;
    const ersteDeklaration = hut.getInputTargetBlock("DECLARATIONS");
    if (ersteDeklaration) {
      const deklarationen = javascriptGenerator.blockToCode(ersteDeklaration);
      if (typeof deklarationen === "string") code += deklarationen;
    }
    const erster = hut.getNextBlock();
    if (!erster) continue;
    const rumpf = javascriptGenerator.blockToCode(erster);
    if (typeof rumpf === "string") code += rumpf;
  }

  return javascriptGenerator.finish(code);
}
