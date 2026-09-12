import type * as Blockly from "blockly";

// Die Reihenfolge und Grundfarben folgen der vertrauten MakeCode-Palette.
// Jede Kategorie bündelt auch die Codelia-spezifischen Blöcke, damit man
// nicht zwischen technischen Unterkategorien hin- und hersuchen muss.
const COLOR_AKTION = "#E9AE00";
const COLOR_SENSOREN = "#8EA600";
const COLOR_KONTROLLE = "#D94645";
const COLOR_LOGIK = "#32B5C5";
const COLOR_MATHEMATIK = "#0876AD";
const COLOR_TEXT = "#B8C91B";
const COLOR_FARBEN = "#F2C500";
const COLOR_BILDER = "#D600D7";
const COLOR_VARIABLEN = "#9186B9";

function block(type: string, extras?: Record<string, unknown>): object {
  return { kind: "block", type, ...extras };
}

// Bewusst als schlichtes Objekt aufgebaut und einmal gecastet — der
// Blockly-Typbaum dafür ist viel ausführlicher, als wir brauchen.
export const toolbox = {
  kind: "categoryToolbox",
  contents: [
    {
      kind: "category",
      name: "Aktion",
      colour: COLOR_AKTION,
      contents: [
        block("codelia_display_text", { inputs: { TEXT: { shadow: { type: "text", fields: { TEXT: "Hallo!" } } } } }),
        block("codelia_display_number", { inputs: { NUM: { shadow: { type: "math_number", fields: { NUM: 0 } } } } }),
        block("codelia_set_pixel", { inputs: { X: { shadow: { type: "math_number", fields: { NUM: 0 } } }, Y: { shadow: { type: "math_number", fields: { NUM: 0 } } } } }),
        block("codelia_display_clear"),
        block("codelia_display_on_off"),
        block("codelia_play_melody"),
        block("codelia_tone", { inputs: { FREQUENZ: { shadow: { type: "math_number", fields: { NUM: 440 } } }, DAUER: { shadow: { type: "math_number", fields: { NUM: 250 } } } } }),
        block("codelia_sound"),
        block("codelia_say", { inputs: { TEXT: { shadow: { type: "text", fields: { TEXT: "Hallo" } } } } }),
        block("codelia_motor_fahren", { inputs: { TEMPO: { shadow: { type: "math_number", fields: { NUM: 60 } } } } }),
        block("codelia_motor_stopp"),
      ],
    },
    {
      kind: "category",
      name: "Sensoren",
      colour: COLOR_SENSOREN,
      contents: [
        block("codelia_button_pressed"), block("codelia_pin_touched"), block("codelia_logo_touched"),
        block("codelia_acceleration"), block("codelia_gesture"), block("codelia_compass"),
        block("codelia_temperature"), block("codelia_light"), block("codelia_sound_level"),
        block("codelia_scd40"), block("codelia_soil_moisture"), block("codelia_ultrasonic"),
        block("codelia_pin_read_digital"), block("codelia_pin_read_analog"),
        block("codelia_pin_write_digital"),
        block("codelia_pin_write_analog", { inputs: { WERT: { shadow: { type: "math_number", fields: { NUM: 512 } } } } }),
      ],
    },
    {
      kind: "category",
      name: "Kontrolle",
      colour: COLOR_KONTROLLE,
      contents: [
        block("codelia_forever"),
        block("codelia_wait", { inputs: { TIME: { shadow: { type: "math_number", fields: { NUM: 500 } } } } }),
        block("controls_repeat_ext", { inputs: { TIMES: { shadow: { type: "math_number", fields: { NUM: 10 } } } } }),
        block("controls_whileUntil"), block("controls_if"), block("controls_ifelse"),
      ],
    },
    {
      kind: "category", name: "Logik", colour: COLOR_LOGIK,
      contents: [block("logic_compare"), block("logic_operation"), block("logic_negate"), block("logic_boolean")],
    },
    {
      kind: "category", name: "Mathematik", colour: COLOR_MATHEMATIK,
      contents: [
        block("math_number"), block("math_arithmetic"),
        block("math_random_int", { inputs: { FROM: { shadow: { type: "math_number", fields: { NUM: 1 } } }, TO: { shadow: { type: "math_number", fields: { NUM: 6 } } } } }),
      ],
    },
    { kind: "category", name: "Text", colour: COLOR_TEXT, contents: [block("text"), block("text_join")] },
    {
      kind: "category", name: "Farben", colour: COLOR_FARBEN,
      contents: [
        block("codelia_rgb_one", { inputs: { FARBE: { shadow: { type: "colour_picker", fields: { COLOUR: "#ff0000" } } } } }),
        block("codelia_rgb_all", { inputs: { FARBE: { shadow: { type: "colour_picker", fields: { COLOUR: "#00cc44" } } } } }),
        block("codelia_rgb_off"), block("colour_picker"), block("codelia_colour_rgb"),
      ],
    },
    { kind: "category", name: "Bilder", colour: COLOR_BILDER, contents: [block("codelia_display_image")] },
    {
      kind: "category",
      name: "Variablen",
      colour: COLOR_VARIABLEN,
      // Codelia erzeugt diese Kategorie dynamisch: zunächst nur einen
      // gestalteten Erstellen-Knopf, danach passende Blöcke für die eigenen
      // Variablen.
      custom: "CODELIA_VARIABLES",
    },
  ],
} as unknown as Blockly.utils.toolbox.ToolboxDefinition;
