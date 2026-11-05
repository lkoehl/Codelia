// Die Bildauswahl im Block „Zeige Bild“: Jeder Eintrag zeigt das Bild selbst, als kleine 5×5-Matrix.
// Kinder wählen so nach dem Aussehen und müssen keinen Namen lesen. Die Werte („HEART“ …) bleiben
// dieselben wie vorher; gespeicherte Projekte, der Python-Code und der Simulator ändern sich nicht.

import * as Blockly from "blockly";
import { BILDER } from "../sim/font";

/** Kantenlänge eines Bildes im Block und im Auswahlmenü, in Pixeln. */
const GROESSE = 34;

function matrixAlsSvg(name: string): string {
  const bild = BILDER[name];
  const punkte = bild.flatMap((zeile, y) => zeile.map((hell, x) => {
    const cx = 7.2 + x * 6.4;
    const cy = 7.2 + y * 6.4;
    return hell > 0
      ? `<circle cx="${cx}" cy="${cy}" r="2.7" fill="#ff5a3c" fill-opacity="${(0.4 + 0.6 * hell / 9).toFixed(2)}"/>`
      : `<circle cx="${cx}" cy="${cy}" r="1.2" fill="#6b5650"/>`;
  })).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="${GROESSE}" height="${GROESSE}">`
    + `<rect width="40" height="40" rx="6" fill="#2b1f1b"/>${punkte}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Die Einträge für ein Auswahlfeld: ein Bild statt eines Namens, der Name dient als Alternativtext. */
export function bildOptionen(eintraege: readonly (readonly [string, string])[]): unknown[] {
  return eintraege.map(([name, wert]) => [
    { src: matrixAlsSvg(wert), width: GROESSE, height: GROESSE, alt: name },
    wert,
  ]);
}

// Das Menü bekommt eine Klasse, damit das Stylesheet die Bilder als Raster statt als lange Liste zeigt.
// Das Menü entsteht bei jedem Öffnen neu; die Klasse muss also jedes Mal gesetzt werden.
Blockly.Extensions.register("codelia_bildwahl", function (this: Blockly.Block) {
  const feld = this.getField("IMAGE") as Blockly.FieldDropdown | null;
  if (!feld) return;
  const innen = feld as unknown as {
    showEditor_: (ereignis?: Event) => void;
    menu_?: { getElement(): HTMLElement | null } | null;
  };
  const original = innen.showEditor_.bind(feld);
  innen.showEditor_ = (ereignis) => {
    original(ereignis);
    innen.menu_?.getElement()?.classList.add("codelia-bildmenue");
  };
});
