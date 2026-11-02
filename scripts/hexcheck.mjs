// Prüft die bedarfsgesteuerten Zusatzdateien in einer fertigen .hex. Anders
// als ein String-Vergleich öffnet dieser Test die resultierende MicroPython-
// Dateisystemstruktur noch einmal mit derselben Bibliothek wie der Editor.
import { MicropythonFsHex } from "@microbit/microbit-fs";
import firmwareHex from "../firmware/calliope-v3.hex";
import { buildHex, benoetigteDateien, ProgrammZuGross } from "../src/hex/buildHex.ts";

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

// Der schnelle USB-Weg schreibt genau die Dateien, die auch in der .hex liegen.
for (const [modul, code] of [
  ["servoboard", "from calliopemini import *\nimport servoboard\nservoboard.angle(15, 90)\n"],
  ["scd40", "from calliopemini import *\nimport scd40\nx = scd40.get_co2()\n"],
  ["ultraschallsensor", "from calliopemini import *\nimport ultraschallsensor\nx = ultraschallsensor.measure_in_cm(pin_A1_RX)\n"],
]) {
  const dateien = Object.keys(benoetigteDateien(code)).sort();
  if (JSON.stringify(dateien) !== JSON.stringify(["main.py", `${modul}.py`])) throw new Error(`Dateien für ${modul}: ${dateien}`);
  const fs = dateisystem(code);
  if (!fs.exists(`${modul}.py`)) throw new Error(`${modul}.py fehlt in der .hex`);
}
if (Object.keys(benoetigteDateien("from calliopemini import *\n")).join() !== "main.py") throw new Error("Ohne Treiber nur main.py erwartet.");

// Ein zu großes Programm meldet einen verständlichen Fehler statt einer englischen Ausnahme.
let grosserFehler;
try { buildHex("x = 1\n".repeat(6000)); } catch (fehler) { grosserFehler = fehler; }
if (!(grosserFehler instanceof ProgrammZuGross)) throw new Error(`Zu großes Programm: ${grosserFehler}`);
console.log("Schneller USB-Weg und Größenfehler stimmen.");
