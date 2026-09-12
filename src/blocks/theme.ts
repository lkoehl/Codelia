// Eigenes Blockly-Thema: helles Papier statt Blockly-Standardgrau,
// Schriften passend zur Oberfläche. Es gibt sieben Farbwelten; die
// Arbeitsfläche folgt dabei immer der Oberfläche, die Blöcke behalten
// bewusst ihre eigene, kräftige Palette.
import * as Blockly from "blockly";
import type { FarbweltId } from "./farbwelten";

const BASIS_FLAECHEN = {
  // Der Flyout bleibt lesbar, lässt aber die Arbeitsfläche darunter als
  // räumlichen Bezug dezent durchscheinen.
  flyoutOpacity: 0.86,
  scrollbarOpacity: 0.6,
  insertionMarkerOpacity: 0.6,
} as const;

const FLAECHEN: Record<
  FarbweltId,
  {
    workspace: string;
    toolbox: string;
    flyout: string;
    flyoutText: string;
    scrollbar: string;
    marker: string;
    accent: string;
    /** Punktmuster der Arbeitsfläche; entspricht --line der Oberfläche. */
    gitter: string;
  }
> = {
  beere: {
    workspace: "#fbf7f9",
    toolbox: "#f5edf0",
    flyout: "#fdfafb",
    flyoutText: "#463243",
    scrollbar: "#dbcfd6",
    marker: "#bfaebb",
    accent: "#c94f7c",
    gitter: "#eadfe4",
  },
  petrol: {
    workspace: "#f5f9f8",
    toolbox: "#e9f2f1",
    flyout: "#fbfdfd",
    flyoutText: "#2c464d",
    scrollbar: "#c9dcdd",
    marker: "#aec5c7",
    accent: "#12839b",
    gitter: "#dce7e8",
  },
  koralle: {
    workspace: "#fdf8f5",
    toolbox: "#f8efea",
    flyout: "#fefbfa",
    flyoutText: "#4a342c",
    scrollbar: "#e3d3ca",
    marker: "#cdb9ae",
    accent: "#e05e3d",
    gitter: "#efe1da",
  },
  smaragd: {
    workspace: "#f6faf7",
    toolbox: "#eaf3ec",
    flyout: "#fbfdfc",
    flyoutText: "#314737",
    scrollbar: "#cddfce",
    marker: "#b0c6b3",
    accent: "#27936c",
    gitter: "#dde8df",
  },
  himmel: {
    workspace: "#f6f9fc",
    toolbox: "#eaf1f8",
    flyout: "#fbfcfe",
    flyoutText: "#2e3f57",
    scrollbar: "#cbd8e4",
    marker: "#adbfce",
    accent: "#3b82d4",
    gitter: "#dde6ef",
  },
  pflaume: {
    workspace: "#faf7fb",
    toolbox: "#f3edf4",
    flyout: "#fcfafc",
    flyoutText: "#453350",
    scrollbar: "#d9cbdb",
    marker: "#bdaac2",
    accent: "#8e4ec6",
    gitter: "#e9dfea",
  },
  honig: {
    workspace: "#fdfaf3",
    toolbox: "#f7f1e3",
    flyout: "#fefdf8",
    flyoutText: "#4d4229",
    scrollbar: "#e0d5b8",
    marker: "#c9ba95",
    accent: "#d99413",
    gitter: "#ece3cd",
  },
};

export function codeliaTheme(farbwelt: FarbweltId) {
  const f = FLAECHEN[farbwelt];
  return Blockly.Theme.defineTheme(`codelia-${farbwelt}`, {
    name: `codelia-${farbwelt}`,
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
      workspaceBackgroundColour: f.workspace,
      toolboxBackgroundColour: f.toolbox,
      flyoutBackgroundColour: f.flyout,
      flyoutForegroundColour: f.flyoutText,
      flyoutOpacity: BASIS_FLAECHEN.flyoutOpacity,
      scrollbarColour: f.scrollbar,
      scrollbarOpacity: BASIS_FLAECHEN.scrollbarOpacity,
      insertionMarkerColour: f.marker,
      insertionMarkerOpacity: BASIS_FLAECHEN.insertionMarkerOpacity,
      cursorColour: f.accent,
      selectedGlowColour: f.accent,
    },
    fontStyle: {
      family: '"Atkinson Hyperlegible", sans-serif',
      size: 12,
    },
  });
}

export function gitterFarbe(farbwelt: FarbweltId) {
  return FLAECHEN[farbwelt].gitter;
}
