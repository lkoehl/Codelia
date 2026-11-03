// Eigenes Blockly-Thema: helles Papier statt Blockly-Standardgrau,
// Helles Korallen-Papier für die Arbeitsfläche. Die Blöcke behalten bewusst
// ihre eigene, kräftige Palette.
import * as Blockly from "blockly";
import { BLOCK_FARBEN } from "./palette";

const BASIS_FLAECHEN = {
  // Der Flyout bleibt lesbar, lässt aber die Arbeitsfläche darunter als
  // räumlichen Bezug dezent durchscheinen.
  flyoutOpacity: 0.86,
  scrollbarOpacity: 0.6,
  insertionMarkerOpacity: 0.6,
} as const;

const FLAECHEN = {
  workspace: "#fdf8f5",
  toolbox: "#f8efea",
  flyout: "#fefbfa",
  flyoutText: "#4a342c",
  scrollbar: "#e3d3ca",
  marker: "#cdb9ae",
  accent: "#e05e3d",
  /** Punktmuster der Arbeitsfläche; entspricht --line der Oberfläche. */
  gitter: "#efe1da",
} as const;

/** Leitet alle Farbebenen wie bei unseren eigenen Blöcken aus der Hauptfarbe ab. */
function blockStil(colourPrimary: string) {
  return {
    colourPrimary,
    // Theme.defineTheme führt Stile mit Zelos zusammen. Leere Werte entfernen
    // dessen alte Akzentfarben und lassen den Renderer abgestimmte Töne für
    // Schattenblöcke/Eingaben (secondary) und Ränder/Dropdowns (tertiary) erzeugen.
    colourSecondary: "",
    colourTertiary: "",
  };
}

export function codeliaTheme() {
  return Blockly.Theme.defineTheme("codelia-koralle", {
    name: "codelia-koralle",
    base: Blockly.Themes.Zelos,
    blockStyles: {
      // Blockly-Standardblöcke übernehmen ebenfalls die Kategorie-Farben.
      logic_blocks: blockStil(BLOCK_FARBEN.logik),
      loop_blocks: blockStil(BLOCK_FARBEN.kontrolle),
      math_blocks: blockStil(BLOCK_FARBEN.mathematik),
      text_blocks: blockStil(BLOCK_FARBEN.text),
      list_blocks: blockStil(BLOCK_FARBEN.listen),
      procedure_blocks: blockStil(BLOCK_FARBEN.funktionen),
      colour_blocks: blockStil(BLOCK_FARBEN.leds),
      variable_blocks: blockStil(BLOCK_FARBEN.variablen),
      variable_dynamic_blocks: blockStil(BLOCK_FARBEN.variablen),
    },
    componentStyles: {
      workspaceBackgroundColour: FLAECHEN.workspace,
      toolboxBackgroundColour: FLAECHEN.toolbox,
      flyoutBackgroundColour: FLAECHEN.flyout,
      flyoutForegroundColour: FLAECHEN.flyoutText,
      flyoutOpacity: BASIS_FLAECHEN.flyoutOpacity,
      scrollbarColour: FLAECHEN.scrollbar,
      scrollbarOpacity: BASIS_FLAECHEN.scrollbarOpacity,
      insertionMarkerColour: FLAECHEN.marker,
      insertionMarkerOpacity: BASIS_FLAECHEN.insertionMarkerOpacity,
      cursorColour: FLAECHEN.accent,
      selectedGlowColour: FLAECHEN.accent,
    },
    fontStyle: {
      family: '"Atkinson Hyperlegible", sans-serif',
      size: 12,
    },
  });
}

export function gitterFarbe() {
  return FLAECHEN.gitter;
}
