// Eigenes Blockly-Thema: warmes Papier statt Blockly-Standardgrau,
// Schriften passend zur Oberfläche.
import * as Blockly from "blockly";

export const codeliaTheme = Blockly.Theme.defineTheme("codelia", {
  name: "codelia",
  base: Blockly.Themes.Zelos,
  componentStyles: {
    workspaceBackgroundColour: "#faf7ef",
    toolboxBackgroundColour: "#f3efe4",
    flyoutBackgroundColour: "#fdfbf5",
    flyoutForegroundColour: "#4a4437",
    flyoutOpacity: 1,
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
