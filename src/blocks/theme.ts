// Eigenes Blockly-Thema: helles Papier statt Blockly-Standardgrau,
// Helles Korallen-Papier für die Arbeitsfläche. Die Blöcke behalten bewusst
// ihre eigene, kräftige Palette.
import * as Blockly from "blockly";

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
      logic_blocks: blockStil("#32B5C5"),
      loop_blocks: blockStil("#D94645"),
      math_blocks: blockStil("#0876AD"),
      text_blocks: blockStil("#B8C91B"),
      list_blocks: blockStil("#745AC6"),
      colour_blocks: blockStil("#F2C500"),
      variable_blocks: blockStil("#9186B9"),
      variable_dynamic_blocks: blockStil("#9186B9"),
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
