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

export function codeliaTheme() {
  return Blockly.Theme.defineTheme("codelia-koralle", {
    name: "codelia-koralle",
    base: Blockly.Themes.Zelos,
    blockStyles: {
      // Blockly-Standardblöcke übernehmen ebenfalls die Kategorie-Farben.
      logic_blocks: { colourPrimary: "#32B5C5" },
      loop_blocks: { colourPrimary: "#D94645" },
      math_blocks: { colourPrimary: "#0876AD" },
      text_blocks: { colourPrimary: "#B8C91B" },
      list_blocks: { colourPrimary: "#745AC6" },
      colour_blocks: { colourPrimary: "#F2C500" },
      variable_blocks: { colourPrimary: "#9186B9" },
      variable_dynamic_blocks: { colourPrimary: "#9186B9" },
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
