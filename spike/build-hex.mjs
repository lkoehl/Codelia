// Durchstich: Python-Programm in die Calliope-MicroPython-Firmware einbetten.
// Erzeugt programm.hex, das per WebUSB oder Drag&Drop auf den mini 3 wandert.
// Genau dieser Code läuft später unverändert im Browser.
import { MicropythonFsHex } from "@microbit/microbit-fs";
import fs from "node:fs";

const BOARD_ID = 0x9903; // Calliope mini 3, wie micro:bit v2
const firmware = fs.readFileSync("../firmware/calliope-v3.hex", "utf8");

const programm = `from calliopemini import *

while True:
    display.show(Image.HEART)
    sleep(500)
    display.clear()
    sleep(500)
    if button_a.was_pressed():
        display.scroll("Hallo Codelia")
`;

const fsHex = new MicropythonFsHex([{ hex: firmware, boardId: BOARD_ID }]);
console.log("Dateisystem:", fsHex.getStorageSize(), "Bytes");

fsHex.write("main.py", programm);
console.log("Dateien:", fsHex.ls(), "| frei:", fsHex.getStorageRemaining(), "Bytes");

const ausgabe = fsHex.getIntelHex(BOARD_ID);
fs.writeFileSync("programm.hex", ausgabe);
console.log("programm.hex geschrieben:", (Buffer.byteLength(ausgabe) / 1024 / 1024).toFixed(2), "MB");

// Gegenprobe: Skript aus der erzeugten Hex zurücklesen.
// Wichtig: dafür eine frische Instanz aus der SAUBEREN Firmware bauen,
// der Konstruktor lehnt Hex-Dateien ab, die bereits Dateien enthalten.
const pruefer = new MicropythonFsHex([{ hex: firmware, boardId: BOARD_ID }]);
pruefer.importFilesFromIntelHex(ausgabe, { overwrite: true, formatFirst: true });
console.log("Rücklesen identisch:", pruefer.read("main.py") === programm);
