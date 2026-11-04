// Python-Generator für die Codelia-Blöcke.
// Import von "blockly/python" registriert zusätzlich die Generatoren des
// Standardkatalogs (Logik, Schleifen, Mathematik, Text, Variablen).
import type * as Blockly from "blockly";
import { pythonGenerator, Order } from "blockly/python";
import { matrixAusBlock } from "./matrix";
import { aktiveBloecke } from "./program";
import { FUNKTION_DEFINIEREN } from "./funktionen";
import { listenfelderCode } from "./leereFelder";
import { HILFSNAMEN, installiereNamensregeln, RESERVIERT_PYTHON, type Hilfsname } from "./namen";

installiereNamensregeln(pythonGenerator, RESERVIERT_PYTHON);

// ---------- Registrierung der Generatorfunktionen ----------

pythonGenerator.forBlock["codelia_on_start"] = () => {
  // Der Hut selbst erzeugt keinen Code — die daran angedockten Blöcke werden
  // in generatePython() eingesammelt und an den Programmanfang gestellt
  // (MicroPython führt main.py von oben nach unten aus).
  return null;
};

/**
 * Zahlen, die an einen Platz für ganze Zahlen kommen (Wartezeit, Pixel, Index,
 * Tonhöhe …), werden mit int() abgeschnitten. Das Board lehnt Kommazahlen dort
 * mit einem Fehler ab; der Simulator schneidet genauso ab.
 */
function ganzzahl(code: string): string {
  return /^-?\d+$/.test(code.trim()) ? code : `int(${code})`;
}

// „Rest“ ist a % b, wie in Blockly (Python gibt dem Rest das Vorzeichen des Teilers: −7 % 3 ist 2).
// „Runden“ bekommt eigene Hilfsfunktionen, siehe ZAHLEN_HILFEN.
pythonGenerator.forBlock["math_round"] = (block) => {
  const funktion = { ROUND: "runde", ROUNDUP: "aufrunden", ROUNDDOWN: "abrunden" }[String(block.getFieldValue("OP"))] ?? "runde";
  const zahl = pythonGenerator.valueToCode(block, "NUM", Order.NONE) || "0";
  return [`${funktion}(${zahl})`, Order.FUNCTION_CALL];
};

// Blocklys random.randint(a, b) bricht in CPython bei a > b und bei Kommazahlen ab (12 / 2 ist 6.0; auf dem Board nicht am Gerät
// geprüft); zufall() schneidet ab und tauscht.
pythonGenerator.forBlock["math_random_int"] = (block) => {
  const von = pythonGenerator.valueToCode(block, "FROM", Order.NONE) || "0";
  const bis = pythonGenerator.valueToCode(block, "TO", Order.NONE) || "0";
  // Wie der Standardblock: Die Hilfsfunktion braucht random, und der Import läuft durch pruefeImporte.
  (pythonGenerator as unknown as { definitions_: Record<string, string> }).definitions_["import_random"] = "import random";
  return [`zufall(${von}, ${bis})`, Order.FUNCTION_CALL];
};

// „erzeuge Liste mit“: ein leeres Feld wird 0 oder ein leerer Text statt None, siehe leereFelder.ts.
pythonGenerator.forBlock["lists_create_with"] = (block) => {
  const felder = listenfelderCode(block, (feld) => pythonGenerator.valueToCode(block, feld, Order.NONE));
  return [`[${felder.join(", ")}]`, Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_forever"] = (block) => {
  const body = pythonGenerator.statementToCode(block, "DO") || "    pass\n";
  return "while True:\n" + body;
};

pythonGenerator.forBlock["codelia_wait"] = (block) => {
  const time =
    pythonGenerator.valueToCode(block, "TIME", Order.NONE) || "1000";
  return `sleep(${ganzzahl(time)})\n`;
};

pythonGenerator.forBlock["codelia_list_append"] = (block) => {
  const liste =
    pythonGenerator.valueToCode(block, "LISTE", Order.MEMBER) || "[]";
  const wert =
    pythonGenerator.valueToCode(block, "WERT", Order.NONE) || "None";
  return `${liste}.append(${wert})\n`;
};

pythonGenerator.forBlock["codelia_list_length"] = (block) => {
  const liste = pythonGenerator.valueToCode(block, "LISTE", Order.NONE) || "[]";
  return [`len(${liste})`, Order.FUNCTION_CALL];
};

pythonGenerator.forBlock["codelia_list_is_empty"] = (block) => {
  const liste = pythonGenerator.valueToCode(block, "LISTE", Order.NONE) || "[]";
  return [`not ${liste}`, Order.LOGICAL_NOT];
};

pythonGenerator.forBlock["codelia_list_get"] = (block) => {
  const liste = pythonGenerator.valueToCode(block, "LISTE", Order.MEMBER) || "[]";
  const index = pythonGenerator.valueToCode(block, "INDEX", Order.NONE) || "0";
  return [`${liste}[${ganzzahl(index)}]`, Order.MEMBER];
};

pythonGenerator.forBlock["codelia_list_set"] = (block) => {
  const liste = pythonGenerator.valueToCode(block, "LISTE", Order.MEMBER) || "[]";
  const index = pythonGenerator.valueToCode(block, "INDEX", Order.NONE) || "0";
  const wert = pythonGenerator.valueToCode(block, "WERT", Order.NONE) || "None";
  return `${liste}[${ganzzahl(index)}] = ${wert}\n`;
};

pythonGenerator.forBlock["codelia_list_remove"] = (block) => {
  const liste = pythonGenerator.valueToCode(block, "LISTE", Order.MEMBER) || "[]";
  const index = pythonGenerator.valueToCode(block, "INDEX", Order.NONE) || "0";
  return `${liste}.pop(${ganzzahl(index)})\n`;
};

pythonGenerator.forBlock["codelia_display_image"] = (block) => {
  const image = block.getFieldValue("IMAGE");
  return `display.show(Image.${image})\n`;
};

pythonGenerator.forBlock["codelia_display_pattern"] = (block) => {
  const bild = matrixAusBlock(block).map((zeile) => zeile.join("")).join(":");
  return `display.show(Image('${bild}'))\n`;
};

pythonGenerator.forBlock["codelia_display_text"] = (block) => {
  const text = pythonGenerator.valueToCode(block, "TEXT", Order.NONE) || "''";
  return `display.scroll(${text})\n`;
};

pythonGenerator.forBlock["codelia_display_number"] = (block) => {
  const num = pythonGenerator.valueToCode(block, "NUM", Order.NONE) || "0";
  return `display.scroll(text_von(${num}))\n`;
};

pythonGenerator.forBlock["codelia_display_clear"] = () => {
  return "display.clear()\n";
};

pythonGenerator.forBlock["codelia_display_on_off"] = (block) => {
  return block.getFieldValue("STATUS") === "AN"
    ? "display.on()\n"
    : "display.off()\n";
};

pythonGenerator.forBlock["codelia_set_pixel"] = (block) => {
  const x = pythonGenerator.valueToCode(block, "X", Order.NONE) || "0";
  const y = pythonGenerator.valueToCode(block, "Y", Order.NONE) || "0";
  const hell = block.getFieldValue("STATUS") === "AN" ? 9 : 0;
  return `display.set_pixel(${ganzzahl(x)}, ${ganzzahl(y)}, ${hell})\n`;
};

pythonGenerator.forBlock["codelia_button_pressed"] = (block) => {
  const button = block.getFieldValue("BUTTON");
  const mode = block.getFieldValue("MODE");
  // A+B: beide Tasten zugleich. Bei „wurde gedrückt“ mit &, damit beide Tasten abgefragt werden: Ein „and“ ließe die
  // zweite aus, wenn die erste nicht gedrückt wurde, und ihr „wurde gedrückt“ bliebe für später stehen. bool() darum,
  // weil & zweier Wahrheitswerte in MicroPython vermutlich eine Zahl (0 oder 1) ergibt und als Text „1“ statt „True“
  // erschiene (nicht am Gerät geprüft).
  if (button === "ab") {
    return [mode === "was_pressed" ? `bool(button_a.was_pressed() & button_b.was_pressed())` : `(button_a.is_pressed() and button_b.is_pressed())`, Order.ATOMIC];
  }
  return [`button_${button}.${mode}()`, Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_pin_touched"] = (block) => {
  return [`pin${block.getFieldValue("PIN")}.is_touched()`, Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_logo_touched"] = () => {
  return ["pin_logo.is_touched()", Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_acceleration"] = (block) => {
  return [`accelerometer.${block.getFieldValue("ACHSE")}()`, Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_gesture"] = (block) => {
  const gesture = block.getFieldValue("GESTE");
  if (block.getFieldValue("MODE") === "was_gesture") {
    return [`accelerometer.was_gesture('${gesture}')`, Order.ATOMIC];
  }
  return [`accelerometer.current_gesture() == '${gesture}'`, Order.RELATIONAL];
};

pythonGenerator.forBlock["codelia_compass"] = () => {
  return ["compass.heading()", Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_temperature"] = () => {
  return ["temperature()", Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_light"] = () => {
  // Das Board liefert 0–255. Die Blöcke zeigen absichtlich die vertrautere
  // Skala 0–100 %; +127 rundet dabei auf die nächste ganze Prozentzahl.
  return ["(display.read_light_level() * 100 + 127) // 255", Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_sound_level"] = () => {
  return ["(microphone.sound_level() * 100 + 127) // 255", Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_scd40"] = (block) => {
  const funktionen: Record<string, string> = {
    co2: "get_co2",
    temperatur: "get_temperature",
    luftfeuchtigkeit: "get_relative_humidity",
  };
  return [
    `scd40.${funktionen[block.getFieldValue("WERT")] ?? "get_co2"}()`,
    Order.ATOMIC,
  ];
};

pythonGenerator.forBlock["codelia_soil_moisture"] = () => {
  return ["pin_A1_RX.read_analog()", Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_ultrasonic"] = () => {
  return ["ultraschallsensor.measure_in_cm(pin_A1_RX)", Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_radio_group"] = (block) => {
  const gruppe = pythonGenerator.valueToCode(block, "GRUPPE", Order.NONE) || "0";
  return `radio.config(group=max(0, min(255, ${ganzzahl(gruppe)})))\n`;
};

pythonGenerator.forBlock["codelia_radio_send"] = (block) => {
  const nachricht = pythonGenerator.valueToCode(block, "NACHRICHT", Order.NONE) || "''";
  return `radio.send(${nachricht})\n`;
};

pythonGenerator.forBlock["codelia_radio_available"] = () => [
  "funk_nachricht_aktualisieren()",
  Order.FUNCTION_CALL,
];

pythonGenerator.forBlock["codelia_radio_receive"] = () => [
  "funk_nachricht_lesen()",
  Order.FUNCTION_CALL,
];

pythonGenerator.forBlock["codelia_play_melody"] = (block) => {
  return `music.play(music.${block.getFieldValue("MELODIE")})\n`;
};

pythonGenerator.forBlock["codelia_tone"] = (block) => {
  const freq =
    pythonGenerator.valueToCode(block, "FREQUENZ", Order.NONE) || "440";
  const dauer =
    pythonGenerator.valueToCode(block, "DAUER", Order.NONE) || "250";
  return `music.pitch(${ganzzahl(freq)}, ${ganzzahl(dauer)})\n`;
};

pythonGenerator.forBlock["codelia_sound"] = (block) => {
  return `audio.play(Sound.${block.getFieldValue("GERAEUSCH")})\n`;
};

pythonGenerator.forBlock["codelia_say"] = (block) => {
  const text = pythonGenerator.valueToCode(block, "TEXT", Order.NONE) || "''";
  return `speech.say(${text})\n`;
};

// „#rrggbb“ aus dem Farbfeld in „r, g, b“ umrechnen.
function farbeZuRgb(feld: string): string {
  const wert = parseInt(feld.replace(/[^0-9a-fA-F]/g, ""), 16);
  if (Number.isNaN(wert)) return "255, 255, 255";
  return `${(wert >> 16) & 255}, ${(wert >> 8) & 255}, ${wert & 255}`;
}

function rgbFarbe(block: Blockly.Block): string {
  return pythonGenerator.valueToCode(block, "FARBE", Order.NONE) || "(255, 0, 0)";
}

pythonGenerator.forBlock["codelia_rgb_one"] = (block) => {
  const led = block.getFieldValue("LED");
  return `rgb_leds[${led}] = ${rgbFarbe(block)}\nrgb_leds.show()\n`;
};

pythonGenerator.forBlock["codelia_rgb_all"] = (block) => {
  return `rgb_leds.fill(${rgbFarbe(block)})\nrgb_leds.show()\n`;
};

pythonGenerator.forBlock["codelia_rgb_off"] = () => {
  return "rgb_leds.clear()\n";
};

// Motoren. Der DRV8835 läuft im PHASE/ENABLE-Betrieb: pin_M_MODE auf 1,
// die DIR-Leitung gibt digital die Richtung vor, die SPEED-Leitung bekommt
// ein PWM-Signal. Siehe docs/hardware-mini3.md — dort steht auch, was davon
// noch am Gerät zu bestätigen ist.
pythonGenerator.forBlock["codelia_motor_fahren"] = (block) => {
  const motor = block.getFieldValue("MOTOR");
  const richtung = block.getFieldValue("RICHTUNG");
  const tempo = pythonGenerator.valueToCode(block, "TEMPO", Order.NONE) || "0";
  return (
    `pin_${motor}_DIR.write_digital(${richtung})\n` +
    `motor_tempo(pin_${motor}_SPEED, ${tempo})\n`
  );
};

pythonGenerator.forBlock["codelia_motor_stopp"] = (block) => {
  const motor = block.getFieldValue("MOTOR");
  if (motor === "BEIDE") {
    return "motor_tempo(pin_M0_SPEED, 0)\nmotor_tempo(pin_M1_SPEED, 0)\n";
  }
  return `motor_tempo(pin_${motor}_SPEED, 0)\n`;
};

// Das ServoBoard reicht vier freie GPIOs direkt an seine Servo-Buchsen durch.
// Die Zeitkritik (20-ms-PWM und Pulsbreite) liegt im kleinen mitgelieferten
// Treiber, damit die Blöcke selbst gut lesbar bleiben.
pythonGenerator.forBlock["codelia_servoboard_winkel"] = (block) => {
  const winkel =
    pythonGenerator.valueToCode(block, "WINKEL", Order.NONE) || "90";
  return `servoboard.angle(${block.getFieldValue("PORT")}, ${ganzzahl(winkel)})\n`;
};

pythonGenerator.forBlock["codelia_servoboard_drehen"] = (block) => {
  const tempo =
    pythonGenerator.valueToCode(block, "TEMPO", Order.NONE) || "0";
  return (
    `servoboard.rotate(${block.getFieldValue("PORT")}, ` +
    `${block.getFieldValue("RICHTUNG")}, ${tempo})\n`
  );
};

pythonGenerator.forBlock["codelia_servoboard_stopp"] = (block) => {
  return `servoboard.stop(${block.getFieldValue("PORT")})\n`;
};

pythonGenerator.forBlock["codelia_pin_read_digital"] = (block) => {
  return [`pin${block.getFieldValue("PIN")}.read_digital()`, Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_pin_read_analog"] = (block) => {
  return [`pin${block.getFieldValue("PIN")}.read_analog()`, Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_pin_write_digital"] = (block) => {
  return `pin${block.getFieldValue("PIN")}.write_digital(${block.getFieldValue("WERT")})\n`;
};

pythonGenerator.forBlock["codelia_pin_write_analog"] = (block) => {
  const wert =
    pythonGenerator.valueToCode(block, "WERT", Order.NONE) || "0";
  return `pin${block.getFieldValue("PIN")}.write_analog(${ganzzahl(wert)})\n`;
};

// Blocklys Standardgenerator schreibt für "ändere Variable um" einen
// Typtest und dafür "from numbers import Number" an den Programmanfang.
// Dieses Modul gibt es in MicroPython nicht (manifest.py friert nur neopixel
// ein) — das Programm bricht auf dem Board sofort mit einem ImportError ab.
// Die einfache Form ist ohnehin die, die Kinder erwarten.
pythonGenerator.forBlock["math_change"] = (block) => {
  const delta =
    pythonGenerator.valueToCode(block, "DELTA", Order.ADDITIVE) || "0";
  const name = pythonGenerator.getVariableName(block.getFieldValue("VAR"));
  return `${name} = ${name} + ${delta}\n`;
};

pythonGenerator.forBlock["codelia_var_number_get"] = pythonGenerator.forBlock["variables_get"];
pythonGenerator.forBlock["codelia_var_text_get"] = pythonGenerator.forBlock["variables_get"];
pythonGenerator.forBlock["codelia_var_number_set"] = (block) => {
  const name = pythonGenerator.getVariableName(block.getFieldValue("VAR"));
  const value = pythonGenerator.valueToCode(block, "VALUE", Order.NONE) || "0";
  return `${name} = ${value}\n`;
};
pythonGenerator.forBlock["codelia_var_text_set"] = (block) => {
  const name = pythonGenerator.getVariableName(block.getFieldValue("VAR"));
  const value = pythonGenerator.valueToCode(block, "VALUE", Order.NONE) || "''";
  return `${name} = ${value}\n`;
};
pythonGenerator.forBlock["codelia_var_bool_get"] = pythonGenerator.forBlock["variables_get"];
pythonGenerator.forBlock["codelia_var_colour_get"] = pythonGenerator.forBlock["variables_get"];
pythonGenerator.forBlock["codelia_var_list_get"] = pythonGenerator.forBlock["variables_get"];
pythonGenerator.forBlock["codelia_var_bool_set"] = (block) => {
  const name = pythonGenerator.getVariableName(block.getFieldValue("VAR"));
  const value = pythonGenerator.valueToCode(block, "VALUE", Order.NONE) || "False";
  return `${name} = ${value}\n`;
};
pythonGenerator.forBlock["codelia_var_colour_set"] = (block) => {
  const name = pythonGenerator.getVariableName(block.getFieldValue("VAR"));
  const value = pythonGenerator.valueToCode(block, "VALUE", Order.NONE) || "(255, 0, 0)";
  return `${name} = ${value}\n`;
};
pythonGenerator.forBlock["codelia_var_bool_declare"] = pythonGenerator.forBlock["codelia_var_bool_set"];
pythonGenerator.forBlock["codelia_var_colour_declare"] = pythonGenerator.forBlock["codelia_var_colour_set"];

// Umwandlung zwischen Zahl und Text; die Hilfsfunktionen stehen im Vorbau.
pythonGenerator.forBlock["codelia_for"] = (block) => {
  const name = pythonGenerator.getVariableName(block.getFieldValue("VAR"));
  const von = pythonGenerator.valueToCode(block, "VON", Order.NONE) || "0";
  const bis = pythonGenerator.valueToCode(block, "BIS", Order.NONE) || "0";
  const schritt = pythonGenerator.valueToCode(block, "SCHRITT", Order.NONE) || "1";
  const rumpf = pythonGenerator.addLoopTrap(pythonGenerator.statementToCode(block, "DO") || "    pass\n", block);
  return `for ${name} in zaehle(${von}, ${bis}, ${schritt}):\n${rumpf}`;
};

pythonGenerator.forBlock["codelia_print"] = (block) => {
  const wert = pythonGenerator.valueToCode(block, "VALUE", Order.NONE) || "''";
  return `print(text_von(${wert}))\n`;
};

pythonGenerator.forBlock["codelia_to_text"] = (block) => {
  const wert = pythonGenerator.valueToCode(block, "VALUE", Order.NONE) || "0";
  return [`text_von(${wert})`, Order.FUNCTION_CALL];
};
pythonGenerator.forBlock["codelia_to_number"] = (block) => {
  const wert = pythonGenerator.valueToCode(block, "VALUE", Order.NONE) || "''";
  return [`zahl_aus_text(${wert})`, Order.FUNCTION_CALL];
};

// Zusammengesetzter Text: Zahlen laufen durch text_von, damit 6 / 2 auf dem
// Board „3“ zeigt und nicht „3.0“ — genau wie im Simulator.
pythonGenerator.forBlock["text_join"] = (block) => {
  const teile = block.inputList
    .filter((eingabe) => /^ADD\d+$/.test(eingabe.name))
    .map((eingabe) => {
      const code = pythonGenerator.valueToCode(block, eingabe.name, Order.NONE) || "''";
      return block.getInputTargetBlock(eingabe.name)?.type === "text" ? code : `text_von(${code})`;
    });
  if (teile.length === 0) return ["''", Order.ATOMIC];
  return [`''.join([${teile.join(", ")}])`, Order.FUNCTION_CALL];
};

pythonGenerator.forBlock["codelia_var_number_change"] = pythonGenerator.forBlock["math_change"];
pythonGenerator.forBlock["codelia_var_number_declare"] = pythonGenerator.forBlock["codelia_var_number_set"];
pythonGenerator.forBlock["codelia_var_text_declare"] = pythonGenerator.forBlock["codelia_var_text_set"];
pythonGenerator.forBlock["codelia_list_declare"] = (block) => {
  const name = pythonGenerator.getVariableName(block.getFieldValue("VAR"));
  const value = pythonGenerator.valueToCode(block, "VALUE", Order.NONE) || "[]";
  return `${name} = ${value}\n`;
};

// Farben sind auf dem Board immer ein Tripel (r, g, b) — auch wenn sie in einer
// Variablen liegen.
pythonGenerator.forBlock["colour_picker"] = (block) => {
  return [`(${farbeZuRgb(String(block.getFieldValue("COLOUR")))})`, Order.ATOMIC];
};

pythonGenerator.forBlock["codelia_colour_rgb"] = (block) => {
  return [
    `(${block.getFieldValue("ROT")}, ${block.getFieldValue("GRUEN")}, ${block.getFieldValue("BLAU")})`,
    Order.ATOMIC,
  ];
};

// ---------- Programmzusammenbau ----------

/**
 * Eine Zahl wird immer gleich zu Text: ganze Zahlen ohne „.0“, sonst auf
 * vier Stellen gerundet. Der Simulator (machine.text) folgt derselben Regel.
 */
export const ZAHLEN_HILFEN: Record<Hilfsname, string> = {
  text_von: "def text_von(x):\n" +
    "    if isinstance(x, float) and x - x == 0:\n" +
    "        x = round(x, 4)\n" +
    "        if x == int(x):\n" +
    "            return str(int(x))\n" +
    "    return str(x)\n",
  zaehle: "def zaehle(von, bis, schritt=1):\n" +
    "    von = int(von)\n" +
    "    bis = int(bis)\n" +
    "    schritt = abs(int(schritt)) or 1\n" +
    "    if von <= bis:\n" +
    "        return range(von, bis + 1, schritt)\n" +
    "    return range(von, bis - 1, -schritt)\n",
  // Ganzzahlige Zufallszahl: int() auf beide Grenzen (randint nimmt keine Kommazahlen) und Tausch bei von > bis.
  zufall: "def zufall(von, bis):\n" +
    "    von = int(von)\n" +
    "    bis = int(bis)\n" +
    "    if von > bis:\n" +
    "        von, bis = bis, von\n" +
    "    return random.randint(von, bis)\n",
  // Runden wie in der Schule: 2,5 wird 3 und −2,5 wird −3 (Pythons round() ginge zur geraden Zahl: 2).
  runde: "def runde(x):\n" +
    "    return int(x + 0.5) if x >= 0 else -int(-x + 0.5)\n",
  aufrunden: "def aufrunden(x):\n" +
    "    n = int(x)\n" +
    "    return n + 1 if x > n else n\n",
  abrunden: "def abrunden(x):\n" +
    "    n = int(x)\n" +
    "    return n - 1 if x < n else n\n",
  zahl_aus_text: "def zahl_aus_text(t):\n" +
    "    try:\n" +
    "        return int(t)\n" +
    "    except ValueError:\n" +
    "        return float(t)\n",
};

// Blöcke, die zusätzliche Python-Module brauchen (im Blockkatalog mit
// docs/hardware-mini3.md gegen den Firmware-Quellcode verifiziert:
// music und speech sind C-Module, neopixel ein eingefrorenes Modul).
const MOTORBLOECKE = new Set([
  "codelia_motor_fahren",
  "codelia_motor_stopp",
]);

const MODUL_JE_BLOCK: Record<string, string[]> = {
  codelia_play_melody: ["music"],
  codelia_tone: ["music"],
  codelia_say: ["speech"],
  codelia_rgb_one: ["neopixel"],
  codelia_rgb_all: ["neopixel"],
  codelia_rgb_off: ["neopixel"],
  codelia_scd40: ["scd40"],
  codelia_ultrasonic: ["ultraschallsensor"],
  codelia_servoboard_winkel: ["servoboard"],
  codelia_servoboard_drehen: ["servoboard"],
  codelia_servoboard_stopp: ["servoboard"],
  codelia_radio_group: ["radio"],
  codelia_radio_send: ["radio"],
  codelia_radio_available: ["radio"],
  codelia_radio_receive: ["radio"],
};

const FUNKBLOECKE = new Set([
  "codelia_radio_group",
  "codelia_radio_send",
  "codelia_radio_available",
  "codelia_radio_receive",
]);

// Erzeugt das komplette Python-Programm für einen Workspace.
//
// Es wird ausschließlich der Code erzeugt, der an "Beim Start"-Hüten hängt.
// Lose Blöcke im Raum gelten als nicht fertig und werden ignoriert (sie
// werden zusätzlich ausgegraut, siehe orphans.ts).
export function generatePython(workspace: Blockly.Workspace): string {
  // init() baut die Namensdatenbank für Variablen auf und leert die Sammlung
  // der angeforderten Importe. Ohne diesen Aufruf wirft jeder Block aus den
  // Kategorien Variablen, Schleifen und Mathematik beim Erzeugen eine
  // Ausnahme ("Name database is not defined").
  pythonGenerator.init(workspace);

  const alleBloecke = aktiveBloecke(workspace);
  // Ein neues main.py startet zwar die Python-Laufzeit neu, der Zustand der
  // WS2812-LEDs selbst bleibt aber am Board erhalten. Deshalb steht neopixel
  // bewusst in *jedem* Programm: So kann der Startzustand die RGB-LEDs auch
  // dann ausschalten, wenn das vorherige Projekt sie eingeschaltet hatte.
  const module = new Set<string>(["neopixel"]);
  for (const block of alleBloecke) {
    for (const m of MODUL_JE_BLOCK[block.type] ?? []) module.add(m);
  }

  // Vorbau, der vor allen Blöcken einmalig laufen muss.
  // Eingebaute Ausgaben beginnen immer in einem definierten Zustand. Das
  // verhindert insbesondere, dass bunte LEDs oder eine ausgeschaltete Matrix
  // aus dem vorherigen Programm sichtbar in das nächste Projekt hineinragen.
  let prelude =
    "# Startzustand der eingebauten Ausgaben\n" +
    "display.on()\n" +
    "display.clear()\n" +
    "rgb_leds = neopixel.NeoPixel(pin_RGB, 3)\n" +
    "rgb_leds.clear()\n" +
    "rgb_leds.show()\n" +
    "pin_M0_SPEED.write_digital(0)\n" +
    "pin_M1_SPEED.write_digital(0)\n";
  if (
    alleBloecke.some((block) => MOTORBLOECKE.has(block.type))
  ) {
    // Tempo kommt als 0 bis 100 aus den Blöcken, write_analog will 0 bis 1023
    // und wirft außerhalb davon einen ValueError. Der Hilfsaufruf begrenzt
    // deshalb, statt das Programm auf dem Board abstürzen zu lassen — und
    // hält die einzelnen Blockzeilen kurz genug zum Lesen.
    prelude +=
      "pin_M_MODE.write_digital(1)\n" +
      "\n" +
      "def motor_tempo(pin, prozent):\n" +
      "    pin.write_analog(int(max(0, min(100, prozent)) * 1023 // 100))\n";
  }
  if (alleBloecke.some((block) => FUNKBLOECKE.has(block.type))) {
    // radio.receive() nimmt eine Nachricht aus der Firmware-Warteschlange.
    // Der kleine Zwischenspeicher lässt eine Bedingung und den Leseblock im
    // selben Schleifendurchlauf sicher dieselbe Nachricht verwenden.
    prelude +=
      "radio.on()\n" +
      "funk_nachricht = None\n" +
      "\n" +
      "def funk_nachricht_aktualisieren():\n" +
      "    global funk_nachricht\n" +
      "    if funk_nachricht is None:\n" +
      "        funk_nachricht = radio.receive()\n" +
      "    return funk_nachricht is not None\n" +
      "\n" +
      "def funk_nachricht_lesen():\n" +
      "    global funk_nachricht\n" +
      "    funk_nachricht_aktualisieren()\n" +
      "    ergebnis = funk_nachricht\n" +
      "    funk_nachricht = None\n" +
      "    return ergebnis if ergebnis is not None else ''\n";
  }

  // Eigene Funktionen stehen für sich im Arbeitsraum; ihre Definitionen kommen vor den Startcode.
  for (const funktion of workspace.getBlocksByType(FUNKTION_DEFINIEREN, false)) {
    if (funktion.isEnabled()) pythonGenerator.blockToCode(funktion);
  }

  let startCode = "";
  for (const hat of workspace.getBlocksByType("codelia_on_start")) {
    if (!hat.isEnabled()) continue;
    const ersteDeklaration = hat.getInputTargetBlock("DECLARATIONS");
    if (ersteDeklaration) {
      const deklarationen = pythonGenerator.blockToCode(ersteDeklaration);
      if (typeof deklarationen === "string") startCode += deklarationen;
    }
    const first = hat.getNextBlock();
    if (!first) continue;
    const body = pythonGenerator.blockToCode(first);
    if (typeof body === "string" && body.trim()) startCode += body;
  }

  // finish() stellt die Importe voran, die Standardblöcke unterwegs
  // angefordert haben (etwa "import random" für die Zufallszahl), und setzt
  // den Generator anschließend zurück.
  // Leerzeile zwischen Vorbau und eigentlichem Programm — sonst klebt etwa
  // die Motor-Hilfsfunktion direkt am ersten Block.
  // Hilfsfunktionen für Text und Zahlen stehen nur im Programm, wenn es sie braucht.
  // Auch Blöcke in eigenen Funktionen können die Hilfen brauchen; ihr Code liegt in den Definitionen.
  const definitionen = Object.values(
    (pythonGenerator as unknown as { definitions_: Record<string, string> }).definitions_,
  ).join("\n");
  for (const name of HILFSNAMEN) {
    if (startCode.includes(`${name}(`) || definitionen.includes(`${name}(`)) prelude += (prelude ? "\n" : "") + ZAHLEN_HILFEN[name];
  }
  const fertig = pythonGenerator.finish(
    prelude ? prelude + "\n" + startCode : startCode,
  );
  const { importe: fremdeImporte, rumpf } = trenneImporte(fertig);

  const importe = [
    "from calliopemini import *",
    ...[...module].sort().map((name) => `import ${name}`),
    ...fremdeImporte,
  ];

  pruefeImporte(importe);

  const teile = [[...new Set(importe)].join("\n")];
  if (rumpf.trim()) teile.push(rumpf.trim());
  // finish() trennt seine Blöcke mit drei Leerzeilen. Für Kinder, die hier
  // zum ersten Mal Python lesen, ist ein kompakter Text angenehmer.
  return teile.join("\n\n").replace(/\n{3,}/g, "\n\n") + "\n";
}

// Module, die die Firmware wirklich mitbringt — gegen mpconfigport.h und
// manifest.py des Branches oct24-mini3 geprüft.
//
// Blockly-Standardblöcke stellen gelegentlich eigene Importe voran (so wollte
// "ändere Variable um" ein "from numbers import Number"). Was hier nicht
// steht, existiert auf dem Board nicht: das Programm bräche beim Start mit
// einem ImportError ab, lange bevor irgendetwas sichtbar wird. Lieber hier
// laut scheitern als still eine kaputte .hex ausliefern.
const VERFUEGBARE_MODULE = new Set([
  "calliopemini",
  "audio",
  "log",
  "machine",
  "music",
  "neopixel",
  "scd40",
  "servoboard",
  "ultraschallsensor",
  "os",
  "power",
  "radio",
  "random",
  "speech",
  "time",
  "utime",
]);

function pruefeImporte(importe: string[]): void {
  for (const zeile of importe) {
    const treffer = zeile.match(/^(?:from\s+(\S+)\s+)?import\s+(\S+)/);
    const modul = treffer?.[1] ?? treffer?.[2];
    if (modul && !VERFUEGBARE_MODULE.has(modul.split(".")[0])) {
      throw new Error(
        `Das Modul „${modul}" gibt es auf dem Calliope mini nicht. ` +
          `Der Block, der „${zeile.trim()}" erzeugt, braucht einen eigenen ` +
          `Generator in src/blocks/generator.ts.`,
      );
    }
  }
}

// Trennt die Importzeilen, die finish() vorangestellt hat, vom eigentlichen
// Programm ab. So stehen am Ende alle Importe als ein Block ganz oben, statt
// verstreut über mehrere Absätze.
//
// Bewusst textbasiert statt über pythonGenerator.definitions_: das Feld ist
// Blockly-intern und könnte sich beim nächsten Versionssprung ändern.
function trenneImporte(code: string): { importe: string[]; rumpf: string } {
  const zeilen = code.split("\n");
  const importe: string[] = [];
  let i = 0;
  for (; i < zeilen.length; i++) {
    const zeile = zeilen[i];
    if (zeile.trim() === "") continue;
    if (!/^(from\s+\S+\s+)?import\s/.test(zeile)) break;
    importe.push(zeile.trim());
  }
  return { importe, rumpf: zeilen.slice(i).join("\n") };
}
