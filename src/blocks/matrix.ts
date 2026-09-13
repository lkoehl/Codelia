import * as Blockly from "blockly";

/** Die LED-Anzeige des Calliope besteht immer aus fünf Reihen à fünf Punkten. */
export const MATRIX_GROESSE = 5;
const MATRIX_ZELLGROESSE = 20;
const MATRIX_ABSTAND = 4;
const MATRIX_RAND = 4;
const MATRIX_FELDGROESSE =
  MATRIX_RAND * 2 +
  MATRIX_GROESSE * MATRIX_ZELLGROESSE +
  (MATRIX_GROESSE - 1) * MATRIX_ABSTAND;

/** Ein kleines Herz macht den neuen Zeichenblock auf Anhieb verständlich. */
export const STANDARD_MATRIX: readonly (readonly boolean[])[] = [
  [false, true, false, true, false],
  [true, true, true, true, true],
  [true, true, true, true, true],
  [false, true, true, true, false],
  [false, false, true, false, false],
];

export const STANDARD_MUSTER = STANDARD_MATRIX
  .flat()
  .map((leuchtet) => (leuchtet ? "1" : "0"))
  .join("");

type MatrixFeldOptionen = Blockly.FieldConfig & { muster?: string };

/**
 * Ein zusammenhängendes, direkt anklickbares 5×5-Feld.
 *
 * Die 25 kleinen Felder sind absichtlich kein Stapel einzelner Blockly-
 * Checkboxen: Deren Zeilenabstand ist für Formulare optimiert und macht aus
 * einer Matrix eine lange Liste. Dieses Feld zeichnet das Raster selbst und
 * speichert es kompakt als 25 Zeichen (0 = aus, 1 = an).
 */
class MatrixFeld extends Blockly.Field<string> {
  SERIALIZABLE = true;
  CURSOR = "pointer";
  private zellen: { hintergrund: SVGRectElement; punkt: SVGCircleElement }[] = [];

  constructor(muster = STANDARD_MUSTER) {
    super(muster);
  }

  protected initView(): void {
    super.initView();
    this.getBorderRect().style.display = "none";
    this.getTextElement().style.display = "none";

    const wurzel = this.getSvgRoot();
    if (!wurzel) return;

    for (let zeile = 0; zeile < MATRIX_GROESSE; zeile++) {
      for (let spalte = 0; spalte < MATRIX_GROESSE; spalte++) {
        const index = zeile * MATRIX_GROESSE + spalte;
        const x = MATRIX_RAND + spalte * (MATRIX_ZELLGROESSE + MATRIX_ABSTAND);
        const y = MATRIX_RAND + zeile * (MATRIX_ZELLGROESSE + MATRIX_ABSTAND);
        const hintergrund = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        hintergrund.setAttribute("x", String(x));
        hintergrund.setAttribute("y", String(y));
        hintergrund.setAttribute("width", String(MATRIX_ZELLGROESSE));
        hintergrund.setAttribute("height", String(MATRIX_ZELLGROESSE));
        hintergrund.setAttribute("rx", "4");
        hintergrund.setAttribute("fill", "#fffdfd");
        hintergrund.style.cursor = "pointer";

        const punkt = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        punkt.setAttribute("cx", String(x + MATRIX_ZELLGROESSE / 2));
        punkt.setAttribute("cy", String(y + MATRIX_ZELLGROESSE / 2));
        punkt.setAttribute("r", "4");
        punkt.setAttribute("fill", "#5d6075");
        punkt.style.pointerEvents = "none";

        hintergrund.addEventListener("pointerdown", (ereignis) => {
          ereignis.preventDefault();
          ereignis.stopPropagation();
          this.schaltePunkt(index);
        });
        wurzel.append(hintergrund, punkt);
        this.zellen.push({ hintergrund, punkt });
      }
    }
  }

  protected render_(): void {
    this.size_.width = MATRIX_FELDGROESSE;
    this.size_.height = MATRIX_FELDGROESSE;
    this.positionBorderRect_();

    const muster = this.getValue() ?? STANDARD_MUSTER;
    this.zellen.forEach(({ punkt }, index) => {
      punkt.style.display = muster[index] === "1" ? "block" : "none";
    });
  }

  protected doClassValidation_(wert: unknown): string | null {
    return typeof wert === "string" && /^[01]{25}$/.test(wert) ? wert : null;
  }

  private schaltePunkt(index: number): void {
    const muster = this.getValue() ?? STANDARD_MUSTER;
    const neuerWert = muster[index] === "1" ? "0" : "1";
    this.setValue(`${muster.slice(0, index)}${neuerWert}${muster.slice(index + 1)}`);
  }

  static fromJson(optionen: MatrixFeldOptionen): MatrixFeld {
    return new MatrixFeld(optionen.muster ?? STANDARD_MUSTER);
  }
}

Blockly.fieldRegistry.register("field_matrix", MatrixFeld);

/** Liest das kompakt gespeicherte Muster als Calliope-Helligkeiten (0 oder 9). */
export function matrixAusBlock(block: Blockly.Block): number[][] {
  const muster = block.getFieldValue("MUSTER") ?? STANDARD_MUSTER;
  return Array.from({ length: MATRIX_GROESSE }, (_, zeile) =>
    Array.from({ length: MATRIX_GROESSE }, (_, spalte) =>
      muster[zeile * MATRIX_GROESSE + spalte] === "1" ? 9 : 0,
    ),
  );
}
