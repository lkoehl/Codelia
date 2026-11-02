// Namensregeln für Variablen in den erzeugten Programmen.
//
// Der Name, den ein Kind eintippt, bleibt im Arbeitsraum unverändert. Erst
// beim Erzeugen von Python und Simulatorcode wird daraus ein gültiger
// Bezeichner. Zwei Dinge dürfen dabei nicht schiefgehen:
//
// 1. Ein Name darf nichts überdecken, was das Programm selbst braucht —
//    auf dem Board die Calliope-Funktionen (`display`, `sleep` …), im
//    Simulator das Maschinenobjekt `m`. Kollidiert ein Name, hängt Blockly
//    eine Zahl an (`display2`).
// 2. Umlaute und Leerzeichen sollen lesbar bleiben (`Größe` → `Groesse`)
//    statt zu `Gr_C3_B6_C3_9Fe` zu werden.

import type { Workspace } from "blockly";

/** Der Teil eines Blockly-Generators, den die Namensregeln brauchen. */
interface NamensGenerator {
  addReservedWords(woerter: string): void;
  init(workspace: Workspace): void;
  nameDB_?: unknown;
}

/** Namen, die auf dem Calliope bereits belegt sind (Module, Pins, Hilfsfunktionen). */
const BOARD_NAMEN = [
  "display", "sleep", "running_time", "panic", "reset", "temperature",
  "button_a", "button_b", "accelerometer", "compass", "microphone",
  "Image", "Sound", "Pin", "music", "audio", "speech", "radio", "random",
  "neopixel", "pin0", "pin1", "pin2", "pin3", "pin_logo", "pin_speaker",
  "pin_RGB", "pin_M_MODE", "pin_M0_DIR", "pin_M0_SPEED", "pin_M1_DIR",
  "pin_M1_SPEED", "pin_A1_RX", "pin_touched", "pin_read_digital",
  "pin_read_analog", "pin_write_digital", "pin_write_analog",
  "rgb_leds", "motor_tempo", "funk_nachricht_aktualisieren",
  "funk_nachricht_lesen", "text_von", "zahl_aus_text", "Number", "calliopemini", "microbit",
];

/** Namen, die im Simulator (Browser, async-Funktion) tabu sind. */
const SIMULATOR_NAMEN = [
  "m", "window", "document", "globalThis", "self", "top", "parent", "frames",
  "location", "navigator", "history", "localStorage", "sessionStorage",
  "console", "eval", "arguments", "await", "async", "undefined", "NaN",
  "Infinity", "Math", "Number", "String", "Boolean", "Array", "Object",
  "JSON", "Date", "Promise", "Symbol", "Map", "Set", "Error", "Function",
  "RegExp", "parseInt", "parseFloat", "isNaN", "isFinite", "setTimeout",
  "setInterval", "clearTimeout", "clearInterval", "requestAnimationFrame",
  "cancelAnimationFrame", "fetch", "alert", "confirm", "prompt",
];

const UMLAUTE: Record<string, string> = {
  "ä": "ae", "ö": "oe", "ü": "ue", "Ä": "Ae", "Ö": "Oe", "Ü": "Ue", "ß": "ss",
};

/** Macht aus einem getippten Namen einen gültigen, lesbaren Bezeichner. */
export function sichererName(name: string): string {
  const ohneUmlaut = name
    .replace(/[äöüÄÖÜß]/g, (z) => UMLAUTE[z])
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  const bezeichner = ohneUmlaut.trim().replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+(?=\w)|_+$/g, "");
  if (!bezeichner || bezeichner === "_") return "unbenannt";
  return /^[0-9]/.test(bezeichner) ? `v_${bezeichner}` : bezeichner;
}

/**
 * Hängt die Namensregeln an einen Blockly-Generator: reservierte Namen
 * einmalig, die Umschreibung nach jedem `init()`, weil dort die
 * Namensdatenbank neu entsteht.
 */
export function installiereNamensregeln(generator: NamensGenerator, reserviert: string[]): void {
  generator.addReservedWords(reserviert.join(","));
  const urspruenglichesInit = generator.init.bind(generator);
  generator.init = (workspace) => {
    urspruenglichesInit(workspace);
    // `safeName` ist in Blockly privat, aber genau die Stelle, die Namen
    // in Bezeichner verwandelt; sie wird je Namensdatenbank überschrieben.
    const datenbank = generator.nameDB_ as { safeName?: (name: string) => string } | undefined;
    if (datenbank) datenbank.safeName = sichererName;
  };
}

export const RESERVIERT_PYTHON = BOARD_NAMEN;
export const RESERVIERT_SIMULATOR = SIMULATOR_NAMEN;
