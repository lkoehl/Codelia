// Die vier Farbwelten der Oberfläche. Die Auswahl wirkt auf die HTML-Seite
// über das Attribut data-farbwelt am Wurzelelement und auf die
// Blockly-Arbeitsfläche über das passende Thema.

export type FarbweltId =
  | "beere"
  | "petrol"
  | "koralle"
  | "smaragd"
  | "himmel"
  | "pflaume"
  | "honig";

export const STANDARD_FARBWELT: FarbweltId = "beere";

export const FARBWELTEN: readonly {
  id: FarbweltId;
  name: string;
  /** Kräftige Akzentfarbe, wie sie der Auswahlpunkt zeigt. */
  punkt: string;
}[] = [
  { id: "beere", name: "Beere", punkt: "#c94f7c" },
  { id: "petrol", name: "Petrol", punkt: "#12839b" },
  { id: "koralle", name: "Koralle", punkt: "#e05e3d" },
  { id: "smaragd", name: "Smaragd", punkt: "#27936c" },
  { id: "himmel", name: "Himmel", punkt: "#3b82d4" },
  { id: "pflaume", name: "Pflaume", punkt: "#8e4ec6" },
  { id: "honig", name: "Honig", punkt: "#d99413" },
];
