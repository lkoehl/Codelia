// Die Kategorien des Werkzeugkastens, die nicht fest in der Beschreibung stehen, sondern beim Öffnen berechnet werden.

/** Die Variablentypen im Werkzeugkasten und im Anlegen-Fenster, in dieser Reihenfolge. */
export const VARIABLEN_ABSCHNITTE = [
  { typ: "Zahl", titel: "Zahlen", hinweis: "Startwert 0", setzen: "codelia_var_number_set", lesen: "codelia_var_number_get", aendern: "codelia_var_number_change", vorgabe: { type: "math_number", fields: { NUM: 0 } } },
  { typ: "Text", titel: "Texte", hinweis: "Startwert leer", setzen: "codelia_var_text_set", lesen: "codelia_var_text_get", aendern: null, vorgabe: { type: "text", fields: { TEXT: "" } } },
  { typ: "Wahrheitswert", titel: "Wahrheitswerte", hinweis: "Startwert falsch", setzen: "codelia_var_bool_set", lesen: "codelia_var_bool_get", aendern: null, vorgabe: { type: "logic_boolean", fields: { BOOL: "FALSE" } } },
  { typ: "Farbe", titel: "Farben", hinweis: "Startwert rot", setzen: "codelia_var_colour_set", lesen: "codelia_var_colour_get", aendern: null, vorgabe: { type: "colour_picker", fields: { COLOUR: "#ff0000" } } },
] as const;

export type EinfacherTyp = (typeof VARIABLEN_ABSCHNITTE)[number]["typ"];
