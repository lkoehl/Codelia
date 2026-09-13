// Kleine, sofort ausführbare Programme für den ersten Test mit einem echten
// Calliope mini. Jedes Beispiel wird beim Auswählen als neues Projekt kopiert;
// das aktuell offene Projekt bleibt deshalb immer erhalten.
import type { ErweiterungId } from "../blocks/toolbox";

interface ProgrammBlock {
  type: string;
  id: string;
  fields?: Record<string, string | number>;
  inputs?: Record<string, { block?: ProgrammBlock; shadow?: ProgrammBlock }>;
  next?: { block: ProgrammBlock };
}

function block(
  type: string,
  id: string,
  extras: Omit<ProgrammBlock, "type" | "id"> = {},
): ProgrammBlock {
  return { type, id, ...extras };
}

function zahl(id: string, wert: number): ProgrammBlock {
  return block("math_number", id, { fields: { NUM: wert } });
}

function text(id: string, wert: string): ProgrammBlock {
  return block("text", id, { fields: { TEXT: wert } });
}

function eingabe(block: ProgrammBlock) {
  return { block };
}

function schatten(block: ProgrammBlock) {
  return { shadow: block };
}

/** Verbindet Blöcke von oben nach unten, ohne ein Objekt nachträglich zu ändern. */
function kette(...bloecke: ProgrammBlock[]): ProgrammBlock {
  const erster = bloecke.reduceRight<ProgrammBlock | undefined>((naechster, aktuell) => (
    naechster ? { ...aktuell, next: { block: naechster } } : aktuell
  ), undefined);
  // Alle Beispielprogramme enthalten mindestens den Startblock.
  return erster as ProgrammBlock;
}

function arbeitsraum(...bloecke: ProgrammBlock[]): object {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [kette(...bloecke)],
    },
  };
}

const warte = (id: string, millisekunden: number) => block("codelia_wait", id, {
  inputs: { TIME: schatten(zahl(`${id}-zeit`, millisekunden)) },
});

const bild = (id: string, image: string) => block("codelia_display_image", id, {
  fields: { IMAGE: image },
});

const zeigeText = (id: string, wert: string | ProgrammBlock) => block("codelia_display_text", id, {
  inputs: {
    TEXT: typeof wert === "string"
      ? schatten(text(`${id}-text`, wert))
      : eingabe(wert),
  },
});

const zeigeZahl = (id: string, wert: ProgrammBlock) => block("codelia_display_number", id, {
  inputs: { NUM: eingabe(wert) },
});

const wenn = (id: string, bedingung: ProgrammBlock, dann: ProgrammBlock) => block("controls_if", id, {
  inputs: { IF0: eingabe(bedingung), DO0: eingabe(dann) },
});

const taste = (id: string, button: "a" | "b") => block("codelia_button_pressed", id, {
  fields: { BUTTON: button, MODE: "was_pressed" },
});

const farbe = (id: string, wert: string) => block("colour_picker", id, {
  fields: { COLOUR: wert },
});

const funkGruppe = (id: string, gruppe: number) => block("codelia_radio_group", id, {
  inputs: { GRUPPE: schatten(zahl(`${id}-gruppe`, gruppe)) },
});

const funkSenden = (id: string, nachricht: string) => block("codelia_radio_send", id, {
  inputs: { NACHRICHT: schatten(text(`${id}-nachricht`, nachricht)) },
});

export interface Beispielprogramm {
  id: string;
  name: string;
  beschreibung: string;
  hinweis?: string;
  /** Pakete, die beim Öffnen des Beispiels automatisch sichtbar werden. */
  erweiterungen?: readonly ErweiterungId[];
  workspace: object;
}

export const beispielprogramme: readonly Beispielprogramm[] = [
  {
    id: "funk-sender",
    name: "Funk: Sender",
    beschreibung: "Taste A sendet „Hallo!“ an alle Calliope in Funkgruppe 1.",
    hinweis: "Öffne zusätzlich „Funk: Empfänger“ auf einem zweiten Calliope oder sende im Simulator über den Funk-Testpartner.",
    workspace: arbeitsraum(
      block("codelia_on_start", "start-funk-sender"),
      funkGruppe("funk-sender-gruppe", 1),
      zeigeText("funk-sender-hinweis", "A sendet"),
      block("codelia_forever", "funk-sender-immer", {
        inputs: {
          DO: eingabe(kette(
            wenn(
              "funk-sender-wenn-a",
              taste("funk-sender-taste-a", "a"),
              kette(funkSenden("funk-sender-senden", "Hallo!"), bild("funk-sender-ja", "YES")),
            ),
            warte("funk-sender-pause", 30),
          )),
        },
      }),
    ),
  },
  {
    id: "funk-empfaenger",
    name: "Funk: Empfänger",
    beschreibung: "Zeigt jede Nachricht aus Funkgruppe 1 auf der Matrix.",
    hinweis: "Sender und Empfänger müssen dieselbe Funkgruppe eingestellt haben.",
    workspace: arbeitsraum(
      block("codelia_on_start", "start-funk-empfaenger"),
      funkGruppe("funk-empfaenger-gruppe", 1),
      zeigeText("funk-empfaenger-hinweis", "Warte auf Funk"),
      block("codelia_forever", "funk-empfaenger-immer", {
        inputs: {
          DO: eingabe(kette(
            wenn(
              "funk-empfaenger-wenn",
              block("codelia_radio_available", "funk-empfaenger-da"),
              zeigeText(
                "funk-empfaenger-zeige",
                block("codelia_radio_receive", "funk-empfaenger-lies"),
              ),
            ),
            warte("funk-empfaenger-pause", 30),
          )),
        },
      }),
    ),
  },
  {
    id: "blinkendes-herz",
    name: "Blinkendes Herz",
    beschreibung: "Prüft LED-Matrix und das Ausführen einer Endlosschleife.",
    workspace: arbeitsraum(
      block("codelia_on_start", "start-herz"),
      zeigeText("gruss-herz", "Hallo!"),
      block("codelia_forever", "immer-herz", {
        inputs: {
          DO: eingabe(kette(
            bild("herz-an", "HEART"),
            warte("herz-warte-an", 500),
            block("codelia_display_clear", "herz-aus"),
            warte("herz-warte-aus", 500),
          )),
        },
      }),
    ),
  },
  {
    id: "tasten-antwort",
    name: "Tasten antworten",
    beschreibung: "Taste A zeigt ein Ja, Taste B ein Nein.",
    hinweis: "Drücke die Tasten nacheinander; die Anzeige bestätigt jeden Druck.",
    workspace: arbeitsraum(
      block("codelia_on_start", "start-tasten"),
      zeigeText("tasten-hinweis", "A ja, B nein"),
      block("codelia_forever", "immer-tasten", {
        inputs: {
          DO: eingabe(kette(
            wenn("wenn-a", taste("taste-a", "a"), bild("bild-ja", "YES")),
            wenn("wenn-b", taste("taste-b", "b"), bild("bild-nein", "NO")),
            warte("tasten-pause", 30),
          )),
        },
      }),
    ),
  },
  {
    id: "farben-lauflicht",
    name: "RGB-Farben",
    beschreibung: "Lässt die drei bunten LEDs unten am Board rot, grün und blau leuchten.",
    workspace: arbeitsraum(
      block("codelia_on_start", "start-rgb"),
      zeigeText("rgb-hinweis", "Farben"),
      block("codelia_forever", "immer-rgb", {
        inputs: {
          DO: eingabe(kette(
            block("codelia_rgb_one", "rgb-rot", {
              fields: { LED: "0" }, inputs: { FARBE: eingabe(farbe("farbe-rot", "#e53935")) },
            }),
            warte("rgb-rot-warte", 550),
            block("codelia_rgb_one", "rgb-gruen", {
              fields: { LED: "1" }, inputs: { FARBE: eingabe(farbe("farbe-gruen", "#43a047")) },
            }),
            warte("rgb-gruen-warte", 550),
            block("codelia_rgb_one", "rgb-blau", {
              fields: { LED: "2" }, inputs: { FARBE: eingabe(farbe("farbe-blau", "#1e88e5")) },
            }),
            warte("rgb-blau-warte", 550),
            block("codelia_rgb_off", "rgb-aus"),
            warte("rgb-aus-warte", 300),
          )),
        },
      }),
    ),
  },
  {
    id: "logo-beruehren",
    name: "Logo berühren",
    beschreibung: "Prüft die Touch-Fläche mit dem Calliope-Logo.",
    hinweis: "Lege einen Finger auf das goldene Logo oben am Board.",
    workspace: arbeitsraum(
      block("codelia_on_start", "start-logo"),
      zeigeText("logo-hinweis", "Logo beruehren"),
      block("codelia_forever", "immer-logo", {
        inputs: {
          DO: eingabe(kette(
            wenn(
              "wenn-logo",
              block("codelia_logo_touched", "logo-beruehrt"),
              kette(bild("logo-lachen", "HAPPY"), warte("logo-warte", 250)),
            ),
            warte("logo-pause", 30),
          )),
        },
      }),
    ),
  },
  {
    id: "schuettel-test",
    name: "Schüttel-Test",
    beschreibung: "Prüft den Bewegungssensor: Beim Schütteln blinken Matrix und RGB-LEDs.",
    hinweis: "Halte das Board gut fest und schüttle es kurz.",
    workspace: arbeitsraum(
      block("codelia_on_start", "start-schuetteln"),
      zeigeText("schuettel-hinweis", "Schuetteln!"),
      block("codelia_forever", "immer-schuetteln", {
        inputs: {
          DO: eingabe(kette(
            wenn(
              "wenn-schuetteln",
              block("codelia_gesture", "geste-schuetteln", {
                fields: { MODE: "was_gesture", GESTE: "shake" },
              }),
              kette(
                bild("schuettel-bild", "SURPRISED"),
                block("codelia_rgb_all", "schuettel-rgb", {
                  inputs: { FARBE: eingabe(farbe("schuettel-farbe", "#ffca28")) },
                }),
                block("codelia_tone", "schuettel-ton", {
                  inputs: { FREQUENZ: schatten(zahl("schuettel-hz", 880)), DAUER: schatten(zahl("schuettel-ms", 120)) },
                }),
                block("codelia_rgb_off", "schuettel-aus"),
              ),
            ),
            warte("schuettel-pause", 30),
          )),
        },
      }),
    ),
  },
  {
    id: "licht-und-lautstaerke",
    name: "Licht & Lautstärke",
    beschreibung: "Zeigt abwechselnd Lichtstärke und Lautstärke als Prozentwert.",
    hinweis: "Leuchte mit einer Taschenlampe darauf oder klatsche in die Nähe des Mikrofons.",
    workspace: arbeitsraum(
      block("codelia_on_start", "start-sensoren"),
      block("codelia_forever", "immer-sensoren", {
        inputs: {
          DO: eingabe(kette(
            zeigeText("licht-label", "Licht %"),
            zeigeZahl("licht-wert", block("codelia_light", "licht-sensor")),
            warte("licht-warte", 700),
            zeigeText("laut-label", "Laut %"),
            zeigeZahl("laut-wert", block("codelia_sound_level", "laut-sensor")),
            warte("laut-warte", 700),
          )),
        },
      }),
    ),
  },
  {
    id: "ton-und-sprache",
    name: "Ton & Sprache",
    beschreibung: "Taste A spielt einen Ton; Taste B lässt den Calliope Hallo sagen.",
    workspace: arbeitsraum(
      block("codelia_on_start", "start-ton"),
      zeigeText("ton-hinweis", "A Ton B Hallo"),
      block("codelia_forever", "immer-ton", {
        inputs: {
          DO: eingabe(kette(
            wenn(
              "wenn-ton-a",
              taste("ton-taste-a", "a"),
              block("codelia_tone", "ton-a", {
                inputs: { FREQUENZ: schatten(zahl("ton-a-hz", 523)), DAUER: schatten(zahl("ton-a-ms", 300)) },
              }),
            ),
            wenn(
              "wenn-ton-b",
              taste("ton-taste-b", "b"),
              block("codelia_say", "sprache-b", {
                inputs: { TEXT: schatten(text("sprache-text", "Hallo")) },
              }),
            ),
            warte("ton-pause", 30),
          )),
        },
      }),
    ),
  },
  {
    id: "motor-m0-test",
    name: "Motor M0 testen",
    beschreibung: "Taste A dreht M0 kurz vorwärts, Taste B kurz rückwärts – jeweils mit 30 % Tempo.",
    hinweis: "Halte Räder oder andere bewegliche Teile frei. Nach jedem Test hält der Motor selbstständig an.",
    erweiterungen: ["servoboard"],
    workspace: arbeitsraum(
      block("codelia_on_start", "start-m0"),
      zeigeText("m0-hinweis", "A vor B rueck"),
      block("codelia_forever", "immer-m0", {
        inputs: {
          DO: eingabe(kette(
            wenn(
              "wenn-m0-vor",
              taste("m0-taste-a", "a"),
              kette(
                bild("m0-pfeil-vor", "ARROW_E"),
                block("codelia_motor_fahren", "m0-vor", {
                  fields: { MOTOR: "M0", RICHTUNG: "0" },
                  inputs: { TEMPO: schatten(zahl("m0-vor-tempo", 30)) },
                }),
                warte("m0-vor-warte", 800),
                block("codelia_motor_stopp", "m0-vor-stopp", { fields: { MOTOR: "M0" } }),
              ),
            ),
            wenn(
              "wenn-m0-rueck",
              taste("m0-taste-b", "b"),
              kette(
                bild("m0-pfeil-rueck", "ARROW_W"),
                block("codelia_motor_fahren", "m0-rueck", {
                  fields: { MOTOR: "M0", RICHTUNG: "1" },
                  inputs: { TEMPO: schatten(zahl("m0-rueck-tempo", 30)) },
                }),
                warte("m0-rueck-warte", 800),
                block("codelia_motor_stopp", "m0-rueck-stopp", { fields: { MOTOR: "M0" } }),
              ),
            ),
            warte("m0-pause", 30),
          )),
        },
      }),
    ),
  },
];
