// Erzeugt im Browser aus Python-Code eine fertige .hex für den Calliope mini 3.
// Gleicher Weg wie im Durchstich spike/build-hex.mjs — nur eben ohne Node.
import { MicropythonFsHex } from "@microbit/microbit-fs";
import firmwareHex from "../../firmware/calliope-v3.hex?raw";
import { sensorModules } from "./sensorModules";
import { TREIBER_MODULE } from "./treiber";

const BOARD_ID = 0x9903; // Calliope mini 3

export interface HexResult {
  hex: string;
  /** Alle Dateien, die das Programm auf dem Board braucht (main.py und mitgelieferte Treiber). */
  dateien: Record<string, string>;
  /** Noch freie Bytes im 20-KB-Dateisystem des Boards. */
  storageRemaining: number;
  /** Gesamtgröße des Dateisystems in Bytes. */
  storageSize: number;
}

/** Das Programm (mit Treibern) passt nicht in den Speicher des Boards. */
export class ProgrammZuGross extends Error {
  constructor() {
    super("Das Programm ist zu groß für den Calliope mini (rund 20 KB Speicher). Entferne Blöcke oder Erweiterungen.");
  }
}

/** Welche Treiberdateien ein Programm braucht, erkennt man an seinen Importen. */
export function benoetigteDateien(pythonCode: string): Record<string, string> {
  const dateien: Record<string, string> = { "main.py": pythonCode };
  for (const modul of TREIBER_MODULE) {
    if (new RegExp(`^import ${modul}$`, "m").test(pythonCode)) {
      dateien[`${modul}.py`] = sensorModules[`${modul}.py`];
    }
  }
  return dateien;
}

export function buildHex(pythonCode: string): HexResult {
  // Wichtig: immer eine frische Instanz aus der sauberen Firmware bauen —
  // der Konstruktor lehnt Hex ab, die bereits Dateien enthält.
  const fs = new MicropythonFsHex([{ hex: firmwareHex, boardId: BOARD_ID }]);
  // Die Sensorblöcke importieren kleine, mitgelieferte Treiber. Dateien nur
  // bei Bedarf einzupacken spart Speicher auf allen anderen Projekten.
  const dateien = benoetigteDateien(pythonCode);
  try {
    for (const [name, inhalt] of Object.entries(dateien)) fs.write(name, inhalt);
    return {
      hex: fs.getIntelHex(BOARD_ID),
      dateien,
      storageRemaining: fs.getStorageRemaining(),
      storageSize: fs.getStorageSize(),
    };
  } catch (fehler) {
    if (fehler instanceof Error && /no storage space|not enough space/i.test(fehler.message)) {
      throw new ProgrammZuGross();
    }
    throw fehler;
  }

}
