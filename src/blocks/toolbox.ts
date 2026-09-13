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
const COLOR_LEDS = "#D600D7";
const COLOR_VARIABLEN = "#9186B9";
const COLOR_LISTEN = "#745AC6";

export type ErweiterungId = "bodenfeuchte" | "ultraschall" | "co2" | "servoboard";

export const ERWEITERUNGEN: Record<ErweiterungId, {
  name: string;
  beschreibung: string;
  farbe: string;
}> = {
  bodenfeuchte: { name: "Bodenfeuchtigkeit", beschreibung: "Misst, wie trocken oder feucht die Erde ist.", farbe: "#6F9C3A" },
  ultraschall: { name: "Ultraschall-Sensor", beschreibung: "Misst Abstände mit einem Ultraschallimpuls.", farbe: "#467EC1" },
  co2: { name: "CO₂-Sensor", beschreibung: "Misst CO₂, Temperatur und Luftfeuchtigkeit.", farbe: "#D86A45" },
  servoboard: { name: "ServoBoard", beschreibung: "Steuert bis zu vier Servos und zwei Gleichstrommotoren.", farbe: "#C8732E" },
};

export const ERWEITERUNGS_BLOCKTYPEN: Record<ErweiterungId, string> = {
  bodenfeuchte: "codelia_soil_moisture",
  ultraschall: "codelia_ultrasonic",
  co2: "codelia_scd40",
  servoboard: "codelia_servoboard_winkel",
};

/** Alle Blocktypen, die eine Erweiterung tatsächlich benutzt. */
export const ERWEITERUNGS_ALLE_BLOCKTYPEN: Record<ErweiterungId, readonly string[]> = {
  bodenfeuchte: ["codelia_soil_moisture"],
  ultraschall: ["codelia_ultrasonic"],
  co2: ["codelia_scd40"],
  servoboard: [
    "codelia_servoboard_winkel",
    "codelia_servoboard_drehen",
    "codelia_servoboard_stopp",
    "codelia_motor_fahren",
    "codelia_motor_stopp",
  ],
};

function block(type: string, extras?: Record<string, unknown>): object {
  return { kind: "block", type, ...extras };
}

/**
 * Zahlenfelder bekommen im Flyout einen direkt editierbaren Schattenblock.
 * So ist ein gezogener Aktionsblock sofort lauffähig: Für den ersten Versuch
 * muss niemand extra zur Mathematik-Kategorie wechseln und eine Zahl suchen.
 */
function mitZahlvorgaben(vorgaben: Record<string, number>): Record<string, unknown> {
  return {
    inputs: Object.fromEntries(
      Object.entries(vorgaben).map(([name, wert]) => [
        name,
        { shadow: { type: "math_number", fields: { NUM: wert } } },
      ]),
    ),
  };
}

/** Eine sofort sichtbare, per Farbwähler änderbare Startfarbe für LED-Blöcke. */
function mitFarbvorgabe(farbe = "#ff0000"): Record<string, unknown> {
  return {
    inputs: {
      FARBE: { shadow: { type: "colour_picker", fields: { COLOUR: farbe } } },
    },
  };
}

// Bewusst als schlichtes Objekt aufgebaut und einmal gecastet — der
// Blockly-Typbaum dafür ist viel ausführlicher, als wir brauchen.
const basisWerkzeugkasten = {
  kind: "categoryToolbox",
  contents: [
    {
      kind: "category",
      name: "Anzeige",
      colour: COLOR_AKTION,
      contents: [
        block("codelia_display_text", { inputs: { TEXT: { shadow: { type: "text", fields: { TEXT: "Hallo!" } } } } }),
        block("codelia_display_number", mitZahlvorgaben({ NUM: 0 })),
        block("codelia_display_image"),
        block("codelia_display_pattern"),
        block("codelia_set_pixel", mitZahlvorgaben({ X: 0, Y: 0 })),
        block("codelia_display_clear"),
        block("codelia_display_on_off"),
      ],
    },
    {
      kind: "category",
      name: "Eingaben",
      colour: COLOR_SENSOREN,
      contents: [
        block("codelia_button_pressed"), block("codelia_pin_touched"), block("codelia_logo_touched"),
      ],
    },
    {
      // Diese drei Messwerte kommen ohne Zusatzteil direkt vom Calliope.
      // Sie gehören nicht in die versteckten fortgeschrittenen Kategorien:
      // Gerade Licht und Lautstärke sind gute erste Experimente.
      kind: "category",
      name: "Sensoren",
      colour: COLOR_SENSOREN,
      contents: [
        block("codelia_light"),
        block("codelia_sound_level"),
        block("codelia_temperature"),
      ],
    },
    {
      kind: "category",
      name: "Ablauf",
      colour: COLOR_KONTROLLE,
      contents: [
        block("codelia_forever"),
        block("codelia_wait", mitZahlvorgaben({ TIME: 500 })),
        block("controls_repeat_ext", mitZahlvorgaben({ TIMES: 10 })),
        block("controls_if"), block("controls_ifelse"),
      ],
    },
    {
      kind: "category", name: "Logik", colour: COLOR_LOGIK,
      contents: [block("logic_compare"), block("logic_operation"), block("logic_negate"), block("logic_boolean")],
    },
    {
      kind: "category", name: "Mathematik", colour: COLOR_MATHEMATIK,
      contents: [
        block("math_number", { fields: { NUM: 0 } }),
        block("math_arithmetic", mitZahlvorgaben({ A: 1, B: 1 })),
        block("math_random_int", mitZahlvorgaben({ FROM: 1, TO: 10 })),
      ],
    },
    {
      kind: "category", name: "Text", colour: COLOR_TEXT,
      contents: [block("text"), block("text_join")],
    },
    {
      kind: "category", name: "LEDs", colour: COLOR_LEDS,
      contents: [
        block("codelia_rgb_one", mitFarbvorgabe()),
        block("codelia_rgb_all", mitFarbvorgabe()),
        block("codelia_rgb_off"),
        block("colour_picker"),
        block("codelia_colour_rgb"),
      ],
    },
    {
      kind: "category",
      name: "Variablen",
      colour: COLOR_VARIABLEN,
      // Codelia erzeugt diese Kategorie dynamisch: zunächst nur einen
      // gestalteten Erstellen-Knopf, danach passende Blöcke für die eigenen
      // Variablen.
      custom: "CODELIA_VARIABLES",
    },
    {
      kind: "category",
      name: "Erweiterungen +",
      colour: "#4D7A73",
      custom: "CODELIA_EXTENSIONS",
    },
    {
      kind: "category", name: "▸ Fortgeschrittene Blöcke", colour: "#706F58", custom: "CODELIA_ADVANCED",
    },
  ],
};

/** Baut den Werkzeugkasten passend zu den installierten Hardware-Paketen. */
export function baueWerkzeugkasten(
  erweiterungen: Iterable<ErweiterungId> = [],
  fortgeschrittenGeoeffnet = false,
): Blockly.utils.toolbox.ToolboxDefinition {
  const kopie = structuredClone(basisWerkzeugkasten) as { contents: object[] };
  const installiert = new Set(erweiterungen);
  const weitereKategorien: object[] = [];

  if (fortgeschrittenGeoeffnet) {
    weitereKategorien.push(
      { kind: "category", name: "Bewegung", colour: "#4C93A8", contents: [block("codelia_acceleration"), block("codelia_gesture"), block("codelia_compass")] },
      {
        kind: "category",
        name: "Pins",
        colour: "#6B7E9F",
        contents: [
          block("codelia_pin_read_digital"),
          block("codelia_pin_read_analog"),
          block("codelia_pin_write_digital"),
          block("codelia_pin_write_analog", mitZahlvorgaben({ WERT: 512 })),
        ],
      },
      {
        kind: "category",
        name: "Ton",
        colour: "#9B6AA8",
        contents: [
          block("codelia_play_melody"),
          block("codelia_tone", mitZahlvorgaben({ FREQUENZ: 440, DAUER: 250 })),
          block("codelia_sound"),
          block("codelia_say"),
        ],
      },
      {
        kind: "category",
        name: "Funk",
        colour: COLOR_SENSOREN,
        contents: [
          block("codelia_radio_group", mitZahlvorgaben({ GRUPPE: 1 })),
          block("codelia_radio_send", {
            inputs: { NACHRICHT: { shadow: { type: "text", fields: { TEXT: "Hallo!" } } } },
          }),
          block("codelia_radio_available"),
          block("codelia_radio_receive"),
        ],
      },
      // Die Blockly-Listen werden direkt als MicroPython-Listen übersetzt.
      // Der Modus „füge als letztes“ entspricht dem vertrauten „zur Liste
      // hinzufügen“ aus MakeCode.
      {
        kind: "category",
        name: "Listen",
        colour: COLOR_LISTEN,
        contents: [
          block("lists_create_empty"),
          block("lists_create_with"),
          block("lists_repeat"),
          block("lists_length"),
          block("lists_isEmpty"),
          block("lists_getIndex"),
          block("lists_setIndex"),
          block("lists_indexOf"),
          block("lists_getSublist"),
        ],
      },
    );
  }

  // Erweiterungen bleiben oberhalb des ausklappbaren Bereichs. Der Bereich
  // selbst ist somit stets der letzte feste Eintrag der Werkzeugleiste.
  const extensionsIndex = kopie.contents.findIndex(
    (eintrag) => (eintrag as { custom?: string }).custom === "CODELIA_EXTENSIONS",
  );
  const erweiterungsKategorien: object[] = [];
  if (installiert.has("bodenfeuchte")) erweiterungsKategorien.push({ kind: "category", name: "Bodenfeuchtigkeit", colour: ERWEITERUNGEN.bodenfeuchte.farbe, contents: [block(ERWEITERUNGS_BLOCKTYPEN.bodenfeuchte)] });
  if (installiert.has("ultraschall")) erweiterungsKategorien.push({ kind: "category", name: "Ultraschall-Sensor", colour: ERWEITERUNGEN.ultraschall.farbe, contents: [block(ERWEITERUNGS_BLOCKTYPEN.ultraschall)] });
  if (installiert.has("co2")) erweiterungsKategorien.push({ kind: "category", name: "CO₂-Sensor", colour: ERWEITERUNGEN.co2.farbe, contents: [block(ERWEITERUNGS_BLOCKTYPEN.co2)] });
  if (installiert.has("servoboard")) erweiterungsKategorien.push({
    kind: "category",
    name: "ServoBoard",
    colour: ERWEITERUNGEN.servoboard.farbe,
    contents: [
      block("codelia_servoboard_winkel", mitZahlvorgaben({ WINKEL: 90 })),
      block("codelia_servoboard_drehen", mitZahlvorgaben({ TEMPO: 50 })),
      block("codelia_servoboard_stopp"),
      block("codelia_motor_fahren", mitZahlvorgaben({ TEMPO: 50 })),
      block("codelia_motor_stopp"),
    ],
  });
  kopie.contents.splice(extensionsIndex, 0, ...erweiterungsKategorien);

  const advancedIndex = kopie.contents.findIndex(
    (eintrag) => (eintrag as { custom?: string }).custom === "CODELIA_ADVANCED",
  );
  const advancedKategorie = kopie.contents[advancedIndex] as { name: string };
  advancedKategorie.name = `${fortgeschrittenGeoeffnet ? "▾" : "▸"} Fortgeschrittene Blöcke`;
  kopie.contents.splice(advancedIndex + 1, 0, ...weitereKategorien);
  return kopie as unknown as Blockly.utils.toolbox.ToolboxDefinition;
}
