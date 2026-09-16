import type * as Blockly from "blockly";

import { aktiveBloecke } from "../blocks/program";

export function simulatorEingaben(workspace: Blockly.Workspace) {
  const bloecke = aktiveBloecke(workspace);
  const hat = (typ: string) => bloecke.some((block) => block.type === typ);
  const gesten = bloecke.filter((b) => b.type === "codelia_gesture").map((b) => b.getFieldValue("GESTE"));
  const achsen = bloecke.filter((b) => b.type === "codelia_acceleration").map((b) => b.getFieldValue("ACHSE"));
  const scd40 = bloecke.filter((b) => b.type === "codelia_scd40").map((b) => b.getFieldValue("WERT"));
  return {
    neigungX: achsen.includes("get_x") || achsen.includes("get_z") || gesten.some((g) => ["left", "right", "face up", "face down", "freefall"].includes(g)),
    neigungY: achsen.includes("get_y") || achsen.includes("get_z") || gesten.some((g) => ["up", "down", "face up", "face down", "freefall"].includes(g)),
    schuetteln: gesten.includes("shake"),
    // Diese Lagen lassen sich nicht allein durch die beiden Neigungsregler setzen.
    umdrehen: gesten.includes("face down"),
    freierFall: gesten.includes("freefall"),
    licht: hat("codelia_light"),
    temperatur: hat("codelia_temperature"),
    lautstaerke: hat("codelia_sound_level"),
    kompass: hat("codelia_compass"),
    pin: hat("codelia_pin_read_analog") || hat("codelia_pin_read_digital"),
    bodenfeuchte: hat("codelia_soil_moisture"),
    ultraschall: hat("codelia_ultrasonic"),
    co2: scd40.includes("co2"),
    scdTemperatur: scd40.includes("temperatur"),
    luftfeuchte: scd40.includes("luftfeuchtigkeit"),
    funk: bloecke.some((b) => b.type.startsWith("codelia_radio_")),
    ton: ["codelia_tone", "codelia_play_melody", "codelia_sound", "codelia_say"].some(hat),
    servoBoard: bloecke.some((b) => b.type.startsWith("codelia_servoboard_") || b.type.startsWith("codelia_motor_")),
  };
}

export type SimulatorEingaben = ReturnType<typeof simulatorEingaben>;
