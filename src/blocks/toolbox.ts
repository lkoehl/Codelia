import type * as Blockly from "blockly";

// Die Grundfarben müssen zu definitions.ts passen — dort stehen sie den
// Blöcken selbst, hier den Werkzeugkasten-Kategorien zu.
const COLOR_GRUNDLAGEN = "#0E7C86";
const COLOR_ANZEIGE = "#E8A013";
const COLOR_EINGABE = "#9C4FD1";
const COLOR_SENSOREN = "#2E8B57";
const COLOR_TON = "#C2185B";
const COLOR_RGB = "#E85D2F";
const COLOR_MOTOREN = "#1D6FA3";
const COLOR_PINS = "#6B5B95";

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
      name: "Grundlagen",
      colour: COLOR_GRUNDLAGEN,
      contents: [
        block("codelia_on_start"),
        block("codelia_forever"),
        block("codelia_wait", {
          inputs: {
            TIME: { shadow: { type: "math_number", fields: { NUM: 500 } } },
          },
        }),
      ],
    },
    {
      kind: "category",
      name: "Anzeige",
      colour: COLOR_ANZEIGE,
      contents: [
        block("codelia_display_image"),
        block("codelia_display_text", {
          inputs: {
            TEXT: { shadow: { type: "text", fields: { TEXT: "Hallo!" } } },
          },
        }),
        block("codelia_display_number", {
          inputs: { NUM: { shadow: { type: "math_number", fields: { NUM: 0 } } } },
        }),
        block("codelia_set_pixel", {
          inputs: {
            X: { shadow: { type: "math_number", fields: { NUM: 0 } } },
            Y: { shadow: { type: "math_number", fields: { NUM: 0 } } },
          },
        }),
        block("codelia_display_clear"),
        block("codelia_display_on_off"),
      ],
    },
    {
      kind: "category",
      name: "Eingabe",
      colour: COLOR_EINGABE,
      contents: [
        block("codelia_button_pressed"),
        block("codelia_pin_touched"),
        block("codelia_logo_touched"),
      ],
    },
    {
      kind: "category",
      name: "Sensoren",
      colour: COLOR_SENSOREN,
      contents: [
        block("codelia_acceleration"),
        block("codelia_gesture"),
        block("codelia_compass"),
        block("codelia_temperature"),
        block("codelia_light"),
        block("codelia_sound_level"),
      ],
    },
    {
      kind: "category",
      name: "Ton",
      colour: COLOR_TON,
      contents: [
        block("codelia_play_melody"),
        block("codelia_tone", {
          inputs: {
            FREQUENZ: { shadow: { type: "math_number", fields: { NUM: 440 } } },
            DAUER: { shadow: { type: "math_number", fields: { NUM: 250 } } },
          },
        }),
        block("codelia_sound"),
        block("codelia_say", {
          inputs: { TEXT: { shadow: { type: "text", fields: { TEXT: "Hallo" } } } },
        }),
      ],
    },
    {
      kind: "category",
      name: "RGB-LEDs",
      colour: COLOR_RGB,
      contents: [
        block("codelia_rgb_one", {
          inputs: {
            FARBE: { shadow: { type: "colour_picker", fields: { COLOUR: "#ff0000" } } },
          },
        }),
        block("codelia_rgb_all", {
          inputs: {
            FARBE: { shadow: { type: "colour_picker", fields: { COLOUR: "#00cc44" } } },
          },
        }),
        block("codelia_rgb_off"),
        block("colour_picker"),
      ],
    },
    {
      kind: "category",
      name: "Motoren",
      colour: COLOR_MOTOREN,
      contents: [
        block("codelia_motor_fahren", {
          inputs: {
            TEMPO: { shadow: { type: "math_number", fields: { NUM: 60 } } },
          },
        }),
        block("codelia_motor_stopp"),
      ],
    },
    {
      kind: "category",
      name: "Pins",
      colour: COLOR_PINS,
      contents: [
        block("codelia_pin_read_digital"),
        block("codelia_pin_read_analog"),
        block("codelia_pin_write_digital"),
        block("codelia_pin_write_analog", {
          inputs: { WERT: { shadow: { type: "math_number", fields: { NUM: 512 } } } },
        }),
      ],
    },
    {
      kind: "category",
      name: "Logik",
      colour: "#5C81A6",
      contents: [
        block("controls_if"),
        block("controls_ifelse"),
        block("logic_compare"),
        block("logic_operation"),
        block("logic_negate"),
        block("logic_boolean"),
      ],
    },
    {
      kind: "category",
      name: "Schleifen",
      colour: "#5CA65C",
      contents: [
        block("codelia_forever"),
        block("controls_repeat_ext", {
          inputs: {
            TIMES: { shadow: { type: "math_number", fields: { NUM: 10 } } },
          },
        }),
        block("controls_whileUntil"),
      ],
    },
    {
      kind: "category",
      name: "Mathematik",
      colour: "#5C68A6",
      contents: [
        block("math_number"),
        block("math_arithmetic"),
        block("math_random_int", {
          inputs: {
            FROM: { shadow: { type: "math_number", fields: { NUM: 1 } } },
            TO: { shadow: { type: "math_number", fields: { NUM: 6 } } },
          },
        }),
      ],
    },
    {
      kind: "category",
      name: "Variablen",
      colour: "#A65C81",
      contents: [
        block("variables_set", {
          inputs: { VALUE: { shadow: { type: "math_number", fields: { NUM: 0 } } } },
        }),
        block("variables_get"),
        block("math_change", {
          inputs: { DELTA: { shadow: { type: "math_number", fields: { NUM: 1 } } } },
        }),
      ],
    },
    {
      kind: "category",
      name: "Text",
      colour: "#5CA68A",
      contents: [block("text"), block("text_join")],
    },
  ],
} as unknown as Blockly.utils.toolbox.ToolboxDefinition;
