// Eigene Blöcke für Codelia. Definiert als JSON, damit sie später
// einfach erweitert werden können (Blockkatalog v1, siehe docs/PLAN.md).
//
// Die eigenen Blöcke folgen denselben neun Kategorien wie der Werkzeugkasten.
import { STANDARD_MUSTER } from "./matrix";
import { bildOptionen } from "./bildwahl";
import "./typedVariables";
import "./declarations";
import { BLOCK_FARBEN } from "./palette";
import { typBloeckeDefinitionen } from "./typBloecke";
import "./funktionen";

const COLOR_AKTION = BLOCK_FARBEN.aktion;
const COLOR_SENSOREN = BLOCK_FARBEN.sensoren;
const COLOR_KONTROLLE = BLOCK_FARBEN.kontrolle;
const COLOR_FARBEN = BLOCK_FARBEN.leds;
const COLOR_BILDER = BLOCK_FARBEN.aktion;
const COLOR_VARIABLEN = BLOCK_FARBEN.variablen;
const COLOR_LISTEN = BLOCK_FARBEN.listen;

// Die Beschriftungen entsprechen direkt dem Aufdruck auf dem ServoBoard.
// Damit muss niemand eine willkürliche Portnummer zur richtigen Buchse
// zurückübersetzen.
const SERVOBOARD_PORTS = [
  ["C15 · links oben", "15"],
  ["C14 · links unten", "14"],
  ["C9 · rechts oben", "9"],
  ["C8 · rechts unten", "8"],
];

export interface BlockDefinition {
  type: string;
  [key: string]: unknown;
}

export const blockDefinitions: BlockDefinition[] = [
  // ---------- Grundlagen ----------
  {
    // Der einzige Startblock — wie „Wenn Fahne geklickt" in Scratch:
    // ein Hut-Element, an das unten Blöcke andocken. Oben lässt sich nichts
    // anschließen, und er umrahmt die Blöcke nicht, sondern steht nur davor.
    type: "codelia_on_start",
    message0: "Beim Start",
    message1: "Variablen %1",
    args1: [{ type: "input_statement", name: "DECLARATIONS", check: "CodeliaDeclaration" }],
    nextStatement: null,
    hat: "cap",
    colour: COLOR_KONTROLLE,
    tooltip:
      "Diese Blöcke werden genau einmal ausgeführt, direkt wenn der Calliope startet. " +
      "Nur was hier dranhängt, landet im Programm.",
  },
  {
    type: "codelia_forever",
    message0: "Wiederhole endlos",
    message1: "%1",
    args1: [{ type: "input_statement", name: "DO" }],
    previousStatement: null,
    colour: COLOR_KONTROLLE,
    tooltip:
      "Diese Blöcke laufen immer wieder von vorne, bis der Calliope ausgeschaltet wird.",
  },
  // Eigene Variablenblöcke halten den beim Anlegen gewählten Typ fest.
  // Blocklys allgemeine Variablenblöcke bleiben für ältere Projekte erhalten.
  {
    type: "codelia_var_number_declare",
    message0: "Erstelle Variable %1 vom Typ Zahl",
    args0: [{ type: "field_codelia_number_declaration", name: "VAR" }],
    message1: "mit Startwert %1",
    args1: [{ type: "input_value", name: "VALUE", check: "Number" }],
    previousStatement: "CodeliaDeclaration",
    nextStatement: "CodeliaDeclaration",
    colour: COLOR_VARIABLEN,
    extensions: ["codelia_declaration_menu"],
    tooltip: "Legt eine Zahlenvariable an. Der Startwert wird beim Programmstart gesetzt.",
  },
  {
    type: "codelia_var_text_declare",
    message0: "Erstelle Variable %1 vom Typ Text",
    args0: [{ type: "field_codelia_text_declaration", name: "VAR" }],
    message1: "mit Startwert %1",
    args1: [{ type: "input_value", name: "VALUE", check: "String" }],
    previousStatement: "CodeliaDeclaration",
    nextStatement: "CodeliaDeclaration",
    colour: COLOR_VARIABLEN,
    extensions: ["codelia_declaration_menu"],
    tooltip: "Legt eine Textvariable an. Der Startwert wird beim Programmstart gesetzt.",
  },
  {
    type: "codelia_list_declare",
    message0: "Erstelle Liste %1",
    args0: [{ type: "field_codelia_list_declaration", name: "VAR" }],
    message1: "mit Startwert %1",
    args1: [{ type: "input_value", name: "VALUE", check: "Array" }],
    previousStatement: "CodeliaDeclaration",
    nextStatement: "CodeliaDeclaration",
    colour: COLOR_VARIABLEN,
    extensions: ["codelia_declaration_menu"],
    tooltip: "Legt eine leere Liste beim Programmstart an.",
  },
  {
    type: "codelia_var_number_get",
    message0: "Zahl %1",
    args0: [{ type: "field_codelia_number_variable", name: "VAR" }],
    output: "Number",
    colour: COLOR_VARIABLEN,
    tooltip: "Liest den Wert dieser Zahlenvariable.",
  },
  {
    type: "codelia_var_number_set",
    message0: "setze Zahl %1 auf %2",
    args0: [
      { type: "field_codelia_number_variable", name: "VAR" },
      { type: "input_value", name: "VALUE", check: "Number" },
    ],
    previousStatement: null,
    nextStatement: null,
    inputsInline: true,
    colour: COLOR_VARIABLEN,
    tooltip: "Setzt eine Zahlenvariable auf einen Zahlenwert.",
  },
  {
    type: "codelia_var_number_change",
    message0: "ändere Zahl %1 um %2",
    args0: [
      { type: "field_codelia_number_variable", name: "VAR" },
      { type: "input_value", name: "DELTA", check: "Number" },
    ],
    previousStatement: null,
    nextStatement: null,
    inputsInline: true,
    colour: COLOR_VARIABLEN,
    tooltip: "Addiert einen Zahlenwert zu dieser Variablen.",
  },
  {
    type: "codelia_var_text_get",
    message0: "Text %1",
    args0: [{ type: "field_codelia_text_variable", name: "VAR" }],
    output: "String",
    colour: COLOR_VARIABLEN,
    tooltip: "Liest den Wert dieser Textvariable.",
  },
  {
    type: "codelia_var_text_set",
    message0: "setze Text %1 auf %2",
    args0: [
      { type: "field_codelia_text_variable", name: "VAR" },
      { type: "input_value", name: "VALUE", check: "String" },
    ],
    previousStatement: null,
    nextStatement: null,
    inputsInline: true,
    colour: COLOR_VARIABLEN,
    tooltip: "Setzt eine Textvariable auf einen Textwert.",
  },
  {
    // Eine Wiederholung ist hier bewusst ein Endblock: Was danach käme,
    // würde für Kinder leicht wie ein Teil der Schleife wirken. Ohne unteren
    // Anschluss ist klar, dass die folgenden Anweisungen in den Schleifenrumpf
    // gehören.
    type: "controls_repeat_ext",
    message0: "%{BKY_CONTROLS_REPEAT_TITLE}",
    args0: [{ type: "input_value", name: "TIMES", check: "Number" }],
    message1: "%{BKY_CONTROLS_REPEAT_INPUT_DO} %1",
    args1: [{ type: "input_statement", name: "DO" }],
    previousStatement: null,
    style: "loop_blocks",
    tooltip: "%{BKY_CONTROLS_REPEAT_TOOLTIP}",
    helpUrl: "%{BKY_CONTROLS_REPEAT_HELPURL}",
  },
  {
    type: "codelia_wait",
    message0: "Warte %1 Millisekunden",
    args0: [
      {
        type: "input_value",
        name: "TIME",
        check: "Number",
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_KONTROLLE,
    inputsInline: true,
    tooltip: "Pausiert das Programm. 1000 Millisekunden sind 1 Sekunde.",
  },

  // ---------- Listen ----------
  // Blockly bringt einen sehr allgemeinen Block zum Einfügen an einer
  // beliebigen Stelle mit. Das häufigste Muster verdient aber einen eigenen,
  // klaren Block: einen neuen Wert am Ende sammeln.
  {
    type: "codelia_list_append",
    message0: "füge %1 zur Liste %2 hinzu",
    args0: [
      { type: "input_value", name: "WERT" },
      { type: "input_value", name: "LISTE", check: "Array" },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_LISTEN,
    inputsInline: true,
    tooltip: "Hängt einen neuen Wert an das Ende einer Liste an.",
  },
  {
    type: "codelia_list_length",
    message0: "Länge der Liste %1",
    args0: [{ type: "input_value", name: "LISTE", check: "Array" }],
    output: "Number",
    colour: COLOR_LISTEN,
    tooltip: "Gibt zurück, wie viele Elemente die Liste enthält.",
  },
  {
    type: "codelia_list_is_empty",
    message0: "Liste %1 ist leer",
    args0: [{ type: "input_value", name: "LISTE", check: "Array" }],
    output: "Boolean",
    colour: COLOR_LISTEN,
    tooltip: "Ist wahr, wenn die Liste kein Element enthält.",
  },
  {
    type: "codelia_list_get",
    message0: "Element mit Index %1 aus Liste %2",
    args0: [
      { type: "input_value", name: "INDEX", check: "Number" },
      { type: "input_value", name: "LISTE", check: "Array" },
    ],
    output: null,
    colour: COLOR_LISTEN,
    inputsInline: true,
    tooltip: "Liest ein Element aus der Liste. Das erste Element hat den Index 0.",
  },
  {
    type: "codelia_list_set",
    message0: "setze Element mit Index %1 in Liste %2 auf %3",
    args0: [
      { type: "input_value", name: "INDEX", check: "Number" },
      { type: "input_value", name: "LISTE", check: "Array" },
      { type: "input_value", name: "WERT" },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_LISTEN,
    inputsInline: true,
    tooltip: "Ersetzt ein Element in der Liste. Das erste Element hat den Index 0.",
  },
  {
    type: "codelia_list_remove",
    message0: "entferne Element mit Index %1 aus Liste %2",
    args0: [
      { type: "input_value", name: "INDEX", check: "Number" },
      { type: "input_value", name: "LISTE", check: "Array" },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_LISTEN,
    inputsInline: true,
    tooltip: "Entfernt ein Element aus der Liste. Das erste Element hat den Index 0.",
  },

  // ---------- Anzeige ----------
  {
    type: "codelia_display_image",
    message0: "Zeige Bild %1",
    args0: [
      {
        type: "field_dropdown",
        name: "IMAGE",
        options: bildOptionen([
          ["Herz", "HEART"],
          ["Kleines Herz", "HEART_SMALL"],
          ["Lächeln", "HAPPY"],
          ["Grinsen", "SMILE"],
          ["Traurig", "SAD"],
          ["Verärgert", "ANGRY"],
          ["Überrascht", "SURPRISED"],
          ["Schläft", "ASLEEP"],
          ["Ja", "YES"],
          ["Nein", "NO"],
          ["Pfeil hoch", "ARROW_N"],
          ["Pfeil rechts", "ARROW_E"],
          ["Pfeil runter", "ARROW_S"],
          ["Pfeil links", "ARROW_W"],
          ["Ente", "DUCK"],
          ["Geist", "GHOST"],
          ["Strichmännchen", "STICKFIGURE"],
        ]),
      },
    ],
    extensions: ["codelia_bildwahl"],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_BILDER,
    tooltip: "Zeigt ein festes Bild auf der LED-Matrix.",
  },
  {
    type: "codelia_display_pattern",
    message0: "Zeige eigenes Bild",
    message1: "%1",
    args1: [{ type: "field_matrix", name: "MUSTER", muster: STANDARD_MUSTER }],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_BILDER,
    tooltip:
      "Klicke auf die Punkte, die auf der 5×5-LED-Matrix leuchten sollen.",
  },
  {
    type: "codelia_display_text",
    message0: "Zeige Text %1",
    args0: [{ type: "input_value", name: "TEXT", check: "String" }],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    inputsInline: true,
    tooltip: "Der Text läuft einmal von rechts nach links über die LED-Matrix.",
  },
  {
    type: "codelia_display_number",
    message0: "Zeige Zahl %1",
    args0: [{ type: "input_value", name: "NUM", check: "Number" }],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    inputsInline: true,
    tooltip: "Die Zahl läuft einmal über die LED-Matrix.",
  },
  {
    type: "codelia_display_clear",
    message0: "Bildschirm löschen",
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    tooltip: "Schaltet alle Leuchtpunkte der LED-Matrix aus.",
  },
  {
    type: "codelia_display_on_off",
    message0: "Anzeige %1",
    args0: [
      {
        type: "field_dropdown",
        name: "STATUS",
        options: [
          ["einschalten", "AN"],
          ["ausschalten", "AUS"],
        ],
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    tooltip:
      "Schaltet die ganze LED-Matrix an oder aus. Bei „aus“ reagiert sie auf keine Anzeigeblöcke mehr.",
  },
  {
    type: "codelia_set_pixel",
    message0: "Punkt X %1 Y %2 %3",
    args0: [
      { type: "input_value", name: "X", check: "Number" },
      { type: "input_value", name: "Y", check: "Number" },
      {
        type: "field_dropdown",
        name: "STATUS",
        options: [
          ["an", "AN"],
          ["aus", "AUS"],
        ],
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    inputsInline: true,
    tooltip:
      "Schaltet einen einzelnen Leuchtpunkt. X und Y gehen von 0 bis 4, oben links ist 0/0.",
  },

  // ---------- Eingabe ----------
  {
    type: "codelia_button_pressed",
    message0: "Taste %1 %2",
    args0: [
      {
        type: "field_dropdown",
        name: "BUTTON",
        options: [
          ["A", "a"],
          ["B", "b"],
          ["A+B", "ab"],
        ],
      },
      {
        type: "field_dropdown",
        name: "MODE",
        options: [
          ["wird gerade gedrückt", "is_pressed"],
          ["wurde gedrückt", "was_pressed"],
        ],
      },
    ],
    output: "Boolean",
    colour: COLOR_SENSOREN,
    tooltip:
      "„Wird gerade gedrückt“ ist wahr, solange der Finger drauf ist. „Wurde gedrückt“ ist einmal wahr, nachdem jemand gedrückt hat. „A+B“ gilt nur, wenn beide Tasten zugleich gedrückt sind.",
  },
  {
    type: "codelia_pin_touched",
    message0: "Pin %1 wird berührt",
    args0: [
      {
        type: "field_dropdown",
        name: "PIN",
        options: [
          ["0", "0"],
          ["1", "1"],
          ["2", "2"],
          ["3", "3"],
        ],
      },
    ],
    output: "Boolean",
    colour: COLOR_SENSOREN,
    tooltip:
      "Wahr, solange du den Bananenstecker (mit der anderen Hand am Minuspol bzw. GND) berührst.",
  },
  {
    type: "codelia_logo_touched",
    message0: "Logo wird berührt",
    output: "Boolean",
    colour: COLOR_SENSOREN,
    tooltip:
      "Wahr, solange du die goldene Touch-Fläche mit dem Logo an der Oberseite berührst.",
  },

  // ---------- Sensoren ----------
  {
    type: "codelia_acceleration",
    message0: "Beschleunigung %1",
    args0: [
      {
        type: "field_dropdown",
        name: "ACHSE",
        options: [
          ["X (links–rechts)", "get_x"],
          ["Y (vor–zurück)", "get_y"],
          ["Z (oben–unten)", "get_z"],
        ],
      },
    ],
    output: "Number",
    colour: COLOR_SENSOREN,
    tooltip:
      "Beschleunigung auf einer Achse, von −2000 bis 2000. Ruhig liegend zeigt die Z-Achse etwa 1000 (Erdanziehung).",
  },
  {
    type: "codelia_gesture",
    message0: "Geste %1 %2",
    args0: [
      {
        type: "field_dropdown",
        name: "MODE",
        options: [
          ["wurde erkannt", "was_gesture"],
          ["wird gerade erkannt", "current_gesture"],
        ],
      },
      {
        type: "field_dropdown",
        name: "GESTE",
        options: [
          ["geschüttelt", "shake"],
          ["nach oben gekippt", "up"],
          ["nach unten gekippt", "down"],
          ["nach links gekippt", "left"],
          ["nach rechts gekippt", "right"],
          ["Bildschirm nach oben", "face up"],
          ["Bildschirm nach unten", "face down"],
          ["freier Fall", "freefall"],
        ],
      },
    ],
    output: "Boolean",
    colour: COLOR_SENSOREN,
    tooltip:
      "Erkennt Bewegungen des Boards, z. B. Schütteln oder Kippen. „Wurde erkannt“ reagiert einmalig auf die Bewegung.",
  },
  {
    type: "codelia_compass",
    message0: "Kompassrichtung",
    output: "Number",
    colour: COLOR_SENSOREN,
    tooltip:
      "Richtung des Boards in Grad (0–359), 0 ist Norden. Muss beim ersten Nutzen kalibriert werden — das Board zeigt dann ein Muster zum Drehen an.",
  },
  {
    type: "codelia_temperature",
    message0: "Temperatur am Chip (°C)",
    output: "Number",
    colour: COLOR_SENSOREN,
    tooltip:
      "Das ist die Temperatur im Prozessorchip selbst, nicht die Raumtemperatur. Der Chip liegt meist ein paar Grad über der Raumtemperatur.",
  },
  {
    type: "codelia_light",
    message0: "Lichtstärke (%)",
    output: "Number",
    colour: COLOR_SENSOREN,
    tooltip:
      "Wie hell es rund um das Board ist: 0 % ist dunkel, 100 % sehr hell. Die LED-Matrix wirkt dabei als Lichtsensor; es ist kein Lux-Wert.",
  },
  {
    type: "codelia_sound_level",
    message0: "Lautstärke (%)",
    output: "Number",
    colour: COLOR_SENSOREN,
    tooltip:
      "Wie laut es gerade ist: 0 % ist fast still, 100 % sehr laut. Das Mikrofon misst einen relativen Pegel, keine Dezibel.",
  },
  {
    type: "codelia_scd40",
    message0: "SCD40 %1",
    args0: [
      {
        type: "field_dropdown",
        name: "WERT",
        options: [
          ["CO₂ (ppm)", "co2"],
          ["Temperatur (°C)", "temperatur"],
          ["Luftfeuchtigkeit (%)", "luftfeuchtigkeit"],
        ],
      },
    ],
    output: "Number",
    colour: COLOR_SENSOREN,
    tooltip:
      "Liest den SCD40. Er gehört fest an den linken Grove-Anschluss A0 (I²C, C19/C20). Eine neue CO₂-Messung steht ungefähr alle 5 Sekunden bereit.",
  },
  {
    type: "codelia_soil_moisture",
    message0: "Bodenfeuchtigkeit (A1)",
    output: "Number",
    colour: COLOR_SENSOREN,
    tooltip:
      "Liest den kapazitiven Bodenfeuchtesensor am rechten Grove-Anschluss A1 (analog, C16/RX). 0–1023: Der Wert wird bei feuchter Erde normalerweise kleiner.",
  },
  {
    type: "codelia_ultrasonic",
    message0: "Abstand Ultraschall (cm, A1)",
    output: "Number",
    colour: COLOR_SENSOREN,
    tooltip:
      "Misst 2–350 cm mit dem Ultraschallsensor am rechten Grove-Anschluss A1 (PWM über C16/RX). An A1 kann immer nur ein Sensor gleichzeitig stecken.",
  },

  // ---------- Funk ----------
  {
    type: "codelia_radio_group",
    message0: "Funkgruppe %1 einstellen",
    args0: [{ type: "input_value", name: "GRUPPE", check: "Number" }],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_SENSOREN,
    inputsInline: true,
    tooltip: "Nur Calliope in derselben Funkgruppe können einander hören. Gruppen gehen von 0 bis 255.",
  },
  {
    type: "codelia_radio_send",
    message0: "Sende per Funk %1",
    args0: [{ type: "input_value", name: "NACHRICHT", check: "String" }],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_SENSOREN,
    inputsInline: true,
    tooltip: "Sendet eine kurze Textnachricht an alle Calliope in derselben Funkgruppe.",
  },
  {
    type: "codelia_radio_available",
    message0: "Funknachricht angekommen",
    output: "Boolean",
    colour: COLOR_SENSOREN,
    tooltip: "Ist wahr, wenn eine neue Nachricht für diese Funkgruppe da ist. Lies sie danach mit „Empfangene Funknachricht“ aus.",
  },
  {
    type: "codelia_radio_receive",
    message0: "Empfangene Funknachricht",
    output: "String",
    colour: COLOR_SENSOREN,
    tooltip: "Liest die älteste angekommene Funknachricht. Danach kann die nächste Nachricht empfangen werden.",
  },

  // ---------- Ton ----------
  {
    type: "codelia_play_melody",
    message0: "Spiele Melodie %1",
    args0: [
      {
        type: "field_dropdown",
        name: "MELODIE",
        options: [
          ["Beethoven (Ta-ta-ta-tááá)", "DADADADUM"],
          ["Ode an die Freude", "ODE"],
          ["Der Entertainer", "ENTERTAINER"],
          ["Präludium", "PRELUDE"],
          ["Hochzeitsmarsch", "WEDDING"],
          ["Geburtstagslied", "BIRTHDAY"],
          ["Trauermarsch", "FUNERAL"],
          ["Klingelton", "RINGTONE"],
          ["Funk", "FUNK"],
          ["Blues", "BLUES"],
          ["Nyan Cat", "NYAN"],
          ["Witz-Refrain", "PUNCHLINE"],
          ["Bösewicht", "BADDY"],
          ["Verfolgungsjagd", "CHASE"],
          ["Kurzes Piepen", "BA_DING"],
          ["Seufzer", "WAWAWAWAA"],
          ["Sprung nach oben", "JUMP_UP"],
          ["Sprung nach unten", "JUMP_DOWN"],
          ["Einschalten", "POWER_UP"],
          ["Ausschalten", "POWER_DOWN"],
        ],
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    tooltip: "Spielt eine eingebaut Melodie über den Lautsprecher ab.",
  },
  {
    type: "codelia_tone",
    message0: "Spiele Ton %1 Hz für %2 Millisekunden",
    args0: [
      { type: "input_value", name: "FREQUENZ", check: "Number" },
      { type: "input_value", name: "DAUER", check: "Number" },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    inputsInline: true,
    tooltip:
      "Spielt einen einzelnen Ton. Menschliche Stimmen liegen etwa bei 85–255 Hz, eine Geige bis etwa 3000 Hz.",
  },
  {
    type: "codelia_sound",
    message0: "Spiele Geräusch %1",
    args0: [
      {
        type: "field_dropdown",
        name: "GERAEUSCH",
        options: [
          ["Kichern", "GIGGLE"],
          ["Fröhlich", "HAPPY"],
          ["Hallo", "HELLO"],
          ["Traurig", "SAD"],
          ["Albern", "SILLY"],
          ["Funkeln", "TWINKLE"],
          ["Gähnen", "YAWN"],
        ],
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    tooltip: "Spielt ein eingebautes Geräusch ab.",
  },
  {
    type: "codelia_say",
    message0: "Sage %1",
    args0: [{ type: "input_value", name: "TEXT", check: "String" }],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    inputsInline: true,
    tooltip:
      "Lässt das Board den Text vorlesen (Roboterstimme). Funktioniert am besten mit kurzen, einfachen Wörtern.",
  },

  // ---------- RGB-LEDs ----------
  {
    type: "codelia_rgb_one",
    message0: "Setze LED %1 auf %2",
    args0: [
      {
        type: "field_dropdown",
        name: "LED",
        options: [
          ["links", "0"],
          ["mitte", "1"],
          ["rechts", "2"],
        ],
      },
      { type: "input_value", name: "FARBE", check: "Colour" },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_FARBEN,
    inputsInline: true,
    tooltip:
      "Setzt eine der drei bunten LEDs unter dem Board. Die Farbe leuchtet sofort.",
  },
  {
    type: "codelia_rgb_all",
    message0: "Setze alle LEDs auf %1",
    args0: [{ type: "input_value", name: "FARBE", check: "Colour" }],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_FARBEN,
    inputsInline: true,
    tooltip: "Setzt alle drei bunten LEDs auf dieselbe Farbe.",
  },
  {
    type: "codelia_rgb_off",
    message0: "LEDs aus",
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_FARBEN,
    tooltip: "Schaltet alle drei bunten LEDs aus.",
  },

  // ---------- Farben ----------
  // Blockly 11 hat die Farbblöcke entfernt; mit dem Plugin @blockly/field-colour
  // bauen wir uns einen schlichten Farbwähler-Block zurück.
  {
    type: "colour_picker",
    message0: "%1",
    args0: [
      {
        type: "field_colour",
        name: "COLOUR",
        colour: "#ff0000",
      },
    ],
    output: "Colour",
    colour: COLOR_FARBEN,
    tooltip: "Wähle eine Farbe, z. B. für die RGB-LEDs.",
  },
  {
    type: "codelia_colour_rgb",
    message0: "RGB Rot %1 Grün %2 Blau %3",
    args0: [
      {
        type: "field_number",
        name: "ROT",
        value: 255,
        min: 0,
        max: 255,
        precision: 1,
      },
      {
        type: "field_number",
        name: "GRUEN",
        value: 0,
        min: 0,
        max: 255,
        precision: 1,
      },
      {
        type: "field_number",
        name: "BLAU",
        value: 0,
        min: 0,
        max: 255,
        precision: 1,
      },
    ],
    output: "Colour",
    colour: COLOR_FARBEN,
    inputsInline: true,
    tooltip:
      "Erstellt eine Farbe aus Rot, Grün und Blau. Jeder Wert liegt zwischen 0 und 255.",
  },

  // ---------- ServoBoard ----------
  {
    type: "codelia_servoboard_winkel",
    message0: "180°-Servo %1 auf %2 Grad stellen",
    args0: [
      { type: "field_dropdown", name: "PORT", options: SERVOBOARD_PORTS },
      { type: "input_value", name: "WINKEL", check: "Number" },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    inputsInline: true,
    tooltip:
      "Stellt einen 180°-Servo auf einen Winkel von 0 bis 180 Grad. Der Anschluss steht direkt auf dem ServoBoard.",
  },
  {
    type: "codelia_servoboard_drehen",
    message0: "360°-Servo %1 %2 mit Tempo %3 drehen",
    args0: [
      { type: "field_dropdown", name: "PORT", options: SERVOBOARD_PORTS },
      {
        type: "field_dropdown",
        name: "RICHTUNG",
        options: [
          ["vorwärts", "1"],
          ["rückwärts", "-1"],
        ],
      },
      { type: "input_value", name: "TEMPO", check: "Number" },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    inputsInline: true,
    tooltip:
      "Lässt einen 360°-Servo drehen. Tempo geht von 0 (aus) bis 100 (volle Kraft).",
  },
  {
    type: "codelia_servoboard_stopp",
    message0: "Stoppe 360°-Servo %1",
    args0: [{ type: "field_dropdown", name: "PORT", options: SERVOBOARD_PORTS }],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    inputsInline: true,
    tooltip: "Hält einen 360°-Servo mit seinem neutralen Steuersignal an.",
  },

  // ---------- Gleichstrommotoren am ServoBoard ----------
  // Das ServoBoard führt die beiden Motorkanäle des mini 3 auf Schraubklemmen.
  {
    type: "codelia_motor_fahren",
    message0: "Motor %1 %2 mit Tempo %3",
    args0: [
      {
        type: "field_dropdown",
        name: "MOTOR",
        options: [
          ["M0", "M0"],
          ["M1", "M1"],
        ],
      },
      {
        type: "field_dropdown",
        name: "RICHTUNG",
        options: [
          ["vorwärts", "0"],
          ["rückwärts", "1"],
        ],
      },
      { type: "input_value", name: "TEMPO", check: "Number" },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    inputsInline: true,
    tooltip:
      "Lässt einen Motor laufen. Tempo geht von 0 (aus) bis 100 (volle Kraft). Der Motor läuft weiter, bis du ihn stoppst.",
  },
  {
    type: "codelia_motor_stopp",
    message0: "Stoppe Motor %1",
    args0: [
      {
        type: "field_dropdown",
        name: "MOTOR",
        options: [
          ["M0", "M0"],
          ["M1", "M1"],
          ["M0 und M1", "BEIDE"],
        ],
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_AKTION,
    inputsInline: true,
    tooltip: "Hält den Motor an.",
  },

  // ---------- Pins ----------
  {
    type: "codelia_pin_read_digital",
    message0: "Lies Pin %1 digital",
    args0: [
      {
        type: "field_dropdown",
        name: "PIN",
        options: [
          ["0", "0"],
          ["1", "1"],
          ["2", "2"],
          ["3", "3"],
        ],
      },
    ],
    output: "Number",
    colour: COLOR_SENSOREN,
    tooltip:
      "Liest 0 (aus) oder 1 (an) vom Bananenstecker, z. B. von einer Taste zwischen Pin und 3V.",
  },
  {
    type: "codelia_pin_read_analog",
    message0: "Lies Pin %1 analog",
    args0: [
      {
        type: "field_dropdown",
        name: "PIN",
        options: [
          ["0", "0"],
          ["1", "1"],
          ["2", "2"],
          ["3", "3"],
        ],
      },
    ],
    output: "Number",
    colour: COLOR_SENSOREN,
    tooltip: "Liest eine Spannung am Bananenstecker als Zahl von 0 bis 1023.",
  },
  {
    type: "codelia_pin_write_digital",
    message0: "Schreibe Pin %1 %2",
    args0: [
      {
        type: "field_dropdown",
        name: "PIN",
        options: [
          ["0", "0"],
          ["1", "1"],
          ["2", "2"],
          ["3", "3"],
        ],
      },
      {
        type: "field_dropdown",
        name: "WERT",
        options: [
          ["an", "1"],
          ["aus", "0"],
        ],
      },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_SENSOREN,
    inputsInline: true,
    tooltip: "Setzt den Bananenstecker auf 3 Volt (an) oder 0 Volt (aus).",
  },
  {
    type: "codelia_pin_write_analog",
    message0: "Schreibe Pin %1 Wert %2",
    args0: [
      {
        type: "field_dropdown",
        name: "PIN",
        options: [
          ["0", "0"],
          ["1", "1"],
          ["2", "2"],
          ["3", "3"],
        ],
      },
      { type: "input_value", name: "WERT", check: "Number" },
    ],
    previousStatement: null,
    nextStatement: null,
    colour: COLOR_SENSOREN,
    inputsInline: true,
    tooltip:
      "Gibt eine Spannung zwischen 0 und 3,3 Volt aus — als Zahl von 0 bis 1023. Damit lassen z. B. LEDs dimmen.",
  },
];

blockDefinitions.push(...(typBloeckeDefinitionen as unknown as BlockDefinition[]));
