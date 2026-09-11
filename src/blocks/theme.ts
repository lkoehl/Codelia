// Eigenes Blockly-Thema: warmes Papier statt Blockly-Standardgrau,
// Schriften passend zur Oberfläche.
import * as Blockly from "blockly";

export const codeliaTheme = Blockly.Theme.defineTheme("codelia", {
  name: "codelia",
  base: Blockly.Themes.Zelos,
  blockStyles: {
    // Blockly-Standardblöcke übernehmen ebenfalls die Kategorie-Farben.
    logic_blocks: { colourPrimary: "#32B5C5" },
    loop_blocks: { colourPrimary: "#D94645" },
    math_blocks: { colourPrimary: "#0876AD" },
    text_blocks: { colourPrimary: "#B8C91B" },
    colour_blocks: { colourPrimary: "#F2C500" },
    variable_blocks: { colourPrimary: "#9186B9" },
    variable_dynamic_blocks: { colourPrimary: "#9186B9" },
  },
  componentStyles: {
    workspaceBackgroundColour: "#faf7ef",
    toolboxBackgroundColour: "#f3efe4",
    flyoutBackgroundColour: "#fdfbf5",
    flyoutForegroundColour: "#4a4437",
    // Der Flyout bleibt lesbar, lässt aber die Arbeitsfläche darunter als
    // räumlichen Bezug dezent durchscheinen.
    flyoutOpacity: 0.86,
    scrollbarColour: "#d8d1bf",
    scrollbarOpacity: 0.6,
    insertionMarkerColour: "#b8ae97",
    insertionMarkerOpacity: 0.6,
    cursorColour: "#e8a013",
    selectedGlowColour: "#e8a013",
  },
  fontStyle: {
    family: '"Atkinson Hyperlegible", sans-serif',
    size: 12,
  },
});
