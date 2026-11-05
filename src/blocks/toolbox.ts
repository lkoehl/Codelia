import type * as Blockly from "blockly";
import { BLOCK_FARBEN } from "./palette";

// Die Reihenfolge und Grundfarben folgen der vertrauten MakeCode-Palette.
// Jede Kategorie bündelt auch die Codelia-spezifischen Blöcke, damit man
// nicht zwischen technischen Unterkategorien hin- und hersuchen muss.
const COLOR_AKTION = BLOCK_FARBEN.aktion;
const COLOR_SENSOREN = BLOCK_FARBEN.sensoren;
const COLOR_KONTROLLE = BLOCK_FARBEN.kontrolle;
const COLOR_LOGIK = BLOCK_FARBEN.logik;
const COLOR_MATHEMATIK = BLOCK_FARBEN.mathematik;
const COLOR_TEXT = BLOCK_FARBEN.text;
const COLOR_LEDS = BLOCK_FARBEN.leds;
const COLOR_VARIABLEN = BLOCK_FARBEN.variablen;

export type ErweiterungId = "bodenfeuchte" | "ultraschall" | "co2" | "servoboard";
export type ZusatzbereichId = "listen" | "funk" | "ton" | "pins";

/**
 * Wie viel der Werkzeugkasten zeigt. Die Stufe ändert nur die Auswahl links:
 * Blöcke, die schon im Programm stehen, laufen in jeder Stufe weiter.
 */
export type Stufe = "einsteiger" | "standard" | "alles";

export const STUFEN: Record<Stufe, { name: string; beschreibung: string }> = {
  einsteiger: { name: "Einsteiger", beschreibung: "Nur die wichtigsten Blöcke." },
  standard: { name: "Standard", beschreibung: "Alle Blöcke außer der Zählschleife; Erweiterungen auf Wunsch." },
  // Die Kennung „alles“ bleibt, weil sie in gespeicherten Projekten und Aufgabendateien steht; nur der Name ist neu.
  alles: { name: "Erweitert", beschreibung: "Alle Blöcke samt Zählschleife und alle Erweiterungen sofort." },
};

/**
 * Eine Aufgabe kann den Werkzeugkasten auf bestimmte Bereiche und einzelne Blöcke
 * beschränken. Fehlt die Angabe ganz, gilt die Stufe.
 */
export interface Einschraenkung {
  /** Namen ganzer Bereiche (Kategorien), die erlaubt sind. */
  kategorien?: readonly string[];
  /** Zusätzlich einzeln erlaubte Blocktypen. */
  bloecke?: readonly string[];
}

export function istStufe(wert: unknown): wert is Stufe {
  return typeof wert === "string" && Object.hasOwn(STUFEN, wert);
}

/**
 * Die Blöcke der Stufe „Einsteiger“: Anzeige, Tasten, Ablauf, Rechnen und Variablen.
 * „gib aus“ fehlt mit Absicht: Es schreibt in die Konsole, und die gibt es für Einsteiger nicht.
 */
const EINSTEIGER_BLOECKE = new Set([
  "codelia_display_text", "codelia_display_number", "codelia_display_image", "codelia_display_clear",
  "codelia_button_pressed", "codelia_light", "codelia_temperature",
  "codelia_forever", "codelia_wait", "controls_repeat_ext", "controls_if", "controls_ifelse",
  "logic_compare", "logic_operation", "logic_negate", "logic_boolean",
  "math_number", "math_arithmetic",
  "text",
  "codelia_rgb_one", "codelia_rgb_all", "codelia_rgb_off", "colour_picker",
]);

/** Blöcke, die nur die Stufe „Erweitert“ (Kennung „alles“) im Werkzeugkasten zeigt. Im Programm laufen sie in jeder Stufe. */
const NUR_ERWEITERT = new Set(["codelia_for"]);

export const ERWEITERUNGEN: Record<ErweiterungId, {
  name: string;
  beschreibung: string;
  farbe: string;
}> = {
  bodenfeuchte: { name: "Bodenfeuchtigkeit", beschreibung: "Misst, wie trocken oder feucht die Erde ist.", farbe: BLOCK_FARBEN.bodenfeuchte },
  ultraschall: { name: "Ultraschall-Sensor", beschreibung: "Misst Abstände mit einem Ultraschallimpuls.", farbe: BLOCK_FARBEN.ultraschall },
  co2: { name: "CO₂-Sensor", beschreibung: "Misst CO₂, Temperatur und Luftfeuchtigkeit.", farbe: BLOCK_FARBEN.co2 },
  servoboard: { name: "ServoBoard", beschreibung: "Steuert bis zu vier Servos und zwei Gleichstrommotoren.", farbe: BLOCK_FARBEN.servoboard },
};

/** Bereiche, die erst auf Wunsch als eigener Reiter eingeblendet werden. */
export const ZUSATZBEREICHE: Record<ZusatzbereichId, {
  name: string;
  farbe: string;
}> = {
  listen: { name: "Listen", farbe: BLOCK_FARBEN.listen },
  funk: { name: "Funk", farbe: BLOCK_FARBEN.funk },
  ton: { name: "Ton", farbe: BLOCK_FARBEN.ton },
  pins: { name: "Pins", farbe: BLOCK_FARBEN.pins },
};

/** Prüft, ob ein Blocktyp zu einem optionalen Werkzeugkastenbereich gehört. */
export function gehoertZuZusatzbereich(id: ZusatzbereichId, typ: string): boolean {
  switch (id) {
    case "listen": return typ.startsWith("lists_") || typ.startsWith("codelia_list_");
    case "funk": return typ.startsWith("codelia_radio_");
    case "pins": return typ.startsWith("codelia_pin_read_") || typ.startsWith("codelia_pin_write_");
    case "ton": return ["codelia_play_melody", "codelia_tone", "codelia_sound", "codelia_say"].includes(typ);
  }
}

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
        block("codelia_print", { inputs: { VALUE: { shadow: { type: "text", fields: { TEXT: "Hallo!" } } } } }),
        block("codelia_display_on_off"),
      ],
    },
    {
      // Tasten, Berührungen und Messwerte sind alles Eingaben des Calliope.
      // Eine gemeinsame Kategorie ist für Einsteiger leichter zu verstehen
      // als die technische Trennung zwischen "Eingabe" und "Sensor".
      kind: "category",
      name: "Sensoren",
      colour: COLOR_SENSOREN,
      contents: [
        block("codelia_button_pressed"),
        block("codelia_pin_touched"),
        block("codelia_logo_touched"),
        block("codelia_light"),
        block("codelia_sound_level"),
        block("codelia_temperature"),
        block("codelia_acceleration"),
        block("codelia_gesture"),
        block("codelia_compass"),
      ],
    },
    {
      kind: "category",
      name: "Kontrolle",
      colour: COLOR_KONTROLLE,
      contents: [
        block("codelia_forever"),
        block("codelia_wait", mitZahlvorgaben({ TIME: 500 })),
        block("controls_repeat_ext", mitZahlvorgaben({ TIMES: 10 })),
        block("codelia_for", mitZahlvorgaben({ VON: 1, BIS: 10, SCHRITT: 1 })),
        block("controls_whileUntil"),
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
        block("math_modulo", mitZahlvorgaben({ DIVIDEND: 7, DIVISOR: 2 })),
        block("math_round", mitZahlvorgaben({ NUM: 2.5 })),
        block("math_random_int", mitZahlvorgaben({ FROM: 1, TO: 10 })),
      ],
    },
    {
      kind: "category", name: "Text", colour: COLOR_TEXT,
      contents: [block("text"), block("text_join"), block("codelia_to_text", { inputs: { VALUE: { shadow: { type: "math_number", fields: { NUM: 0 } } } } }), block("codelia_to_number", { inputs: { VALUE: { shadow: { type: "text", fields: { TEXT: "42" } } } } })],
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
      name: "Funktionen",
      colour: BLOCK_FARBEN.funktionen,
      // Blocklys Funktionsblöcke ohne Eingabewerte; der Inhalt entsteht zur Laufzeit (siehe funktionen.ts).
      custom: "CODELIA_FUNCTIONS",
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
      name: "Erweiterungen",
      toolboxitemid: "codelia-extensions",
      colour: "#4D7A73",
      custom: "CODELIA_EXTENSIONS",
    },
  ],
};

const KATEGORIE_SYMBOL: Record<string, string> = {
  Anzeige: "anzeige", Sensoren: "sensoren", Kontrolle: "kontrolle", Logik: "logik",
  Mathematik: "mathematik", Text: "text", LEDs: "leds", Variablen: "variablen",
  Erweiterungen: "erweiterungen", Funktionen: "funktionen", Listen: "listen", Funk: "funk", Ton: "ton", Pins: "pins",
  Bodenfeuchtigkeit: "zubehoer", "Ultraschall-Sensor": "zubehoer", "CO₂-Sensor": "zubehoer", ServoBoard: "zubehoer",
};

/**
 * Die Namen aller Bereiche, die eine Aufgabe freigeben kann — in der Reihenfolge des
 * Werkzeugkastens, mit den optionalen Bereichen dahinter.
 */
export function bereichsnamen(): string[] {
  const statisch = (basisWerkzeugkasten.contents as { name?: string }[]).map((e) => e.name).filter((n): n is string => !!n);
  const zusatz = Object.values(ZUSATZBEREICHE).map((z) => z.name);
  return [...new Set([...statisch.filter((n) => n !== "Erweiterungen"), ...zusatz, "Erweiterungen"])];
}

/** Baut den Werkzeugkasten passend zu den aktivierten Zusatzbereichen. */
export function baueWerkzeugkasten(
  erweiterungen: Iterable<ErweiterungId> = [],
  zusatzbereiche: Iterable<ZusatzbereichId> = [],
  stufe: Stufe = "standard",
  einschraenkung?: Einschraenkung,
): Blockly.utils.toolbox.ToolboxDefinition {
  const eingeschraenkt = !!einschraenkung && (einschraenkung.kategorien !== undefined || einschraenkung.bloecke !== undefined);
  // Eine eingeschränkte Aufgabe legt den Werkzeugkasten selbst fest; die Stufe
  // „Einsteiger“ würde dazu nur zusätzlich Bereiche ausblenden.
  if (eingeschraenkt && stufe === "einsteiger") stufe = "standard";
  const kopie = structuredClone(basisWerkzeugkasten) as { contents: object[] };
  const installiert = new Set<ErweiterungId>(stufe === "alles" ? (Object.keys(ERWEITERUNGEN) as ErweiterungId[]) : stufe === "einsteiger" ? [] : erweiterungen);
  const aktiviert = new Set<ZusatzbereichId>(stufe === "alles" ? (Object.keys(ZUSATZBEREICHE) as ZusatzbereichId[]) : stufe === "einsteiger" ? [] : zusatzbereiche);

  // Eine aktivierte Hardware-Erweiterung bekommt immer ihren eigenen Reiter
  // in der linken Werkzeugleiste. „Erweiterungen“ bleibt ausschließlich der
  // Ort, an dem Hardware hinzugefügt oder entfernt wird.
  const erweiterungenIndex = kopie.contents.findIndex(
    (eintrag) => (eintrag as { custom?: string }).custom === "CODELIA_EXTENSIONS",
  );
  if (erweiterungenIndex < 0) {
    throw new Error("Die Kategorie „Erweiterungen“ fehlt im Werkzeugkasten.");
  }

  const erweiterungsKategorien: object[] = [];
  if (aktiviert.has("listen")) {
    erweiterungsKategorien.push({
      kind: "category",
      name: ZUSATZBEREICHE.listen.name,
      colour: ZUSATZBEREICHE.listen.farbe,
      custom: "CODELIA_LISTS",
    });
  }
  if (aktiviert.has("funk")) {
    erweiterungsKategorien.push({
      kind: "category",
      name: ZUSATZBEREICHE.funk.name,
      colour: ZUSATZBEREICHE.funk.farbe,
      contents: [
        block("codelia_radio_group", mitZahlvorgaben({ GRUPPE: 1 })),
        block("codelia_radio_send", {
          inputs: { NACHRICHT: { shadow: { type: "text", fields: { TEXT: "Hallo!" } } } },
        }),
        block("codelia_radio_available"),
        block("codelia_radio_receive"),
      ],
    });
  }
  if (aktiviert.has("ton")) {
    erweiterungsKategorien.push({
      kind: "category",
      name: ZUSATZBEREICHE.ton.name,
      colour: ZUSATZBEREICHE.ton.farbe,
      contents: [
        block("codelia_play_melody"),
        block("codelia_tone", mitZahlvorgaben({ FREQUENZ: 440, DAUER: 250 })),
        block("codelia_sound"),
        block("codelia_say"),
      ],
    });
  }
  if (aktiviert.has("pins")) {
    erweiterungsKategorien.push({
      kind: "category",
      name: ZUSATZBEREICHE.pins.name,
      colour: ZUSATZBEREICHE.pins.farbe,
      contents: [
        block("codelia_pin_read_digital"),
        block("codelia_pin_read_analog"),
        block("codelia_pin_write_digital"),
        block("codelia_pin_write_analog", mitZahlvorgaben({ WERT: 512 })),
      ],
    });
  }
  if (installiert.has("bodenfeuchte")) {
    erweiterungsKategorien.push({
      kind: "category",
      name: ERWEITERUNGEN.bodenfeuchte.name,
      colour: ERWEITERUNGEN.bodenfeuchte.farbe,
      contents: [block(ERWEITERUNGS_BLOCKTYPEN.bodenfeuchte)],
    });
  }
  if (installiert.has("ultraschall")) {
    erweiterungsKategorien.push({
      kind: "category",
      name: ERWEITERUNGEN.ultraschall.name,
      colour: ERWEITERUNGEN.ultraschall.farbe,
      contents: [block(ERWEITERUNGS_BLOCKTYPEN.ultraschall)],
    });
  }
  if (installiert.has("co2")) {
    erweiterungsKategorien.push({
      kind: "category",
      name: ERWEITERUNGEN.co2.name,
      colour: ERWEITERUNGEN.co2.farbe,
      contents: [block(ERWEITERUNGS_BLOCKTYPEN.co2)],
    });
  }
  if (installiert.has("servoboard")) {
    erweiterungsKategorien.push({
      kind: "category",
      name: ERWEITERUNGEN.servoboard.name,
      colour: ERWEITERUNGEN.servoboard.farbe,
      contents: [
        block("codelia_servoboard_winkel", mitZahlvorgaben({ WINKEL: 90 })),
        block("codelia_servoboard_drehen", mitZahlvorgaben({ TEMPO: 50 })),
        block("codelia_servoboard_stopp"),
        block("codelia_motor_fahren", mitZahlvorgaben({ TEMPO: 50 })),
        block("codelia_motor_stopp"),
      ],
    });
  }
  kopie.contents.splice(erweiterungenIndex, 0, ...erweiterungsKategorien);

  if (stufe === "alles") {
    // Alles ist schon da: Der Reiter zum Hinzufügen wäre wirkungslos.
    kopie.contents = (kopie.contents as { custom?: string }[]).filter((eintrag) => eintrag.custom !== "CODELIA_EXTENSIONS");
  }

  if (stufe === "standard" && !eingeschraenkt) {
    // Eine eingeschränkte Aufgabe legt ihre Blöcke selbst fest und darf die Zählschleife also weiter freigeben.
    kopie.contents = (kopie.contents as { contents?: { type?: string }[] }[])
      .map((eintrag) => eintrag.contents
        ? { ...eintrag, contents: eintrag.contents.filter((b) => !(b.type && NUR_ERWEITERT.has(b.type))) }
        : eintrag);
  }

  if (stufe === "einsteiger") {
    // Nur ausgewählte Blöcke, keine leeren Kategorien, keine Erweiterungen.
    kopie.contents = (kopie.contents as { kind?: string; custom?: string; contents?: { type?: string }[] }[])
      .filter((eintrag) => eintrag.custom !== "CODELIA_EXTENSIONS" && eintrag.custom !== "CODELIA_FUNCTIONS")
      .map((eintrag) => eintrag.contents
        ? { ...eintrag, contents: eintrag.contents.filter((b) => b.type && EINSTEIGER_BLOECKE.has(b.type)) }
        : eintrag)
      .filter((eintrag) => !eintrag.contents || eintrag.contents.length > 0);
  }

  if (einschraenkung && eingeschraenkt) {
    const erlaubteKategorien = new Set(einschraenkung.kategorien ?? []);
    const erlaubteBloecke = new Set(einschraenkung.bloecke ?? []);
    const hardware = new Set(Object.values(ERWEITERUNGEN).map((e) => e.name));
    // „Erweiterungen“ schaltet auch die Hardware-Reiter frei, die das Projekt schon hat.
    const freigegeben = (name?: string) => !!name && (
      erlaubteKategorien.has(name) || (hardware.has(name) && erlaubteKategorien.has("Erweiterungen"))
    );
    type Eintrag = { name?: string; contents?: { type?: string }[] };
    kopie.contents = (kopie.contents as Eintrag[]).flatMap((eintrag): Eintrag[] => {
      if (freigegeben(eintrag.name)) return [eintrag];
      // Dynamische Bereiche (Variablen, Listen …) haben keine Blockliste und brauchen ihren Namen.
      if (!eintrag.contents) return [];
      const einzeln = eintrag.contents.filter((b) => b.type && erlaubteBloecke.has(b.type));
      return einzeln.length ? [{ ...eintrag, contents: einzeln }] : [];
    });
  }

  // Jede Kategorie bekommt ihr Symbol (siehe „Kategorie-Symbole“ in styles.css).
  for (const eintrag of kopie.contents as { kind?: string; name?: string; cssconfig?: object }[]) {
    const symbol = eintrag.kind === "category" && eintrag.name ? KATEGORIE_SYMBOL[eintrag.name] : undefined;
    if (symbol) eintrag.cssconfig = { icon: `tb-${symbol}` };
  }

  return kopie as unknown as Blockly.utils.toolbox.ToolboxDefinition;
}
