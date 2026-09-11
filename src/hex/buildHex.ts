// Erzeugt im Browser aus Python-Code eine fertige .hex für den Calliope mini 3.
// Gleicher Weg wie im Durchstich spike/build-hex.mjs — nur eben ohne Node.
import { MicropythonFsHex } from "@microbit/microbit-fs";
import firmwareHex from "../../firmware/calliope-v3.hex?raw";

const BOARD_ID = 0x9903; // Calliope mini 3

export interface HexResult {
  hex: string;
  /** Noch freie Bytes im 20-KB-Dateisystem des Boards. */
  storageRemaining: number;
}

export function buildHex(pythonCode: string): HexResult {
  // Wichtig: immer eine frische Instanz aus der sauberen Firmware bauen —
  // der Konstruktor lehnt Hex ab, die bereits Dateien enthält.
  const fs = new MicropythonFsHex([{ hex: firmwareHex, boardId: BOARD_ID }]);
  fs.write("main.py", pythonCode);
  return {
    hex: fs.getIntelHex(BOARD_ID),
    storageRemaining: fs.getStorageRemaining(),
  };
}
