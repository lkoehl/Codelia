// Prüft die bedarfsgesteuerten Zusatzdateien in einer fertigen .hex. Anders
// als ein String-Vergleich öffnet dieser Test die resultierende MicroPython-
// Dateisystemstruktur noch einmal mit derselben Bibliothek wie der Editor.
import { MicropythonFsHex } from "@microbit/microbit-fs";
import firmwareHex from "../firmware/calliope-v3.hex";
import { buildHex } from "../src/hex/buildHex.ts";

const BOARD_ID = 0x9903;

function dateisystem(python) {
  const fs = new MicropythonFsHex([{ hex: firmwareHex, boardId: BOARD_ID }]);
  fs.importFilesFromIntelHex(buildHex(python).hex);
  return fs;
}

const ohneServo = dateisystem("from calliopemini import *\ndisplay.clear()\n");
if (ohneServo.exists("servoboard.py")) {
  throw new Error("servoboard.py darf ohne ServoBoard-Import nicht in der .hex liegen.");
}

const mitServo = dateisystem(
  "from calliopemini import *\nimport servoboard\nservoboard.angle(15, 90)\n",
);
if (!mitServo.exists("servoboard.py")) {
  throw new Error("servoboard.py fehlt trotz ServoBoard-Import in der .hex.");
}
if (!mitServo.read("servoboard.py").includes("_PERIODE_US = 20000")) {
  throw new Error("servoboard.py enthält nicht den erwarteten PWM-Treiber.");
}

console.log("ServoBoard-Treiber wird nur bei Bedarf in die .hex eingebettet.");
