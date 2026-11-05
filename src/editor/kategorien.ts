import * as Blockly from "blockly";
import { funktionenFlyout } from "../blocks/funktionen";

// Die Kategorien des Werkzeugkastens, die nicht fest in der Beschreibung stehen, sondern beim Öffnen berechnet werden.

/** Die Variablentypen im Werkzeugkasten und im Anlegen-Fenster, in dieser Reihenfolge. */
export const VARIABLEN_ABSCHNITTE = [
  { typ: "Zahl", titel: "Zahlen", hinweis: "Startwert 0", setzen: "codelia_var_number_set", lesen: "codelia_var_number_get", aendern: "codelia_var_number_change", vorgabe: { type: "math_number", fields: { NUM: 0 } } },
  { typ: "Text", titel: "Texte", hinweis: "Startwert leer", setzen: "codelia_var_text_set", lesen: "codelia_var_text_get", aendern: null, vorgabe: { type: "text", fields: { TEXT: "" } } },
  { typ: "Wahrheitswert", titel: "Wahrheitswerte", hinweis: "Startwert falsch", setzen: "codelia_var_bool_set", lesen: "codelia_var_bool_get", aendern: null, vorgabe: { type: "logic_boolean", fields: { BOOL: "FALSE" } } },
  { typ: "Farbe", titel: "Farben", hinweis: "Startwert rot", setzen: "codelia_var_colour_set", lesen: "codelia_var_colour_get", aendern: null, vorgabe: { type: "colour_picker", fields: { COLOUR: "#ff0000" } } },
] as const;

export type EinfacherTyp = (typeof VARIABLEN_ABSCHNITTE)[number]["typ"];

/**
 * Meldet die berechneten Kategorien und die beiden Anlegen-Knöpfe (Variable, Liste) beim Arbeitsraum an. Die Fenster zum
 * Anlegen gehören der App; sie kommen als Rückrufe herein.
 */
export function registriereKategorien(
  workspace: Blockly.WorkspaceSvg,
  { beiNeueVariable, beiNeueListe }: { beiNeueVariable: () => void; beiNeueListe: () => void },
) {
  workspace.registerToolboxCategoryCallback("CODELIA_VARIABLES", () => {
    const variablen = workspace.getAllVariables();
    // Ältere Projekte verwendeten noch Variablen ohne festgelegten Typ.
    const alteVariablen = variablen.filter((variable) => variable.type === "");
    const inhalt: object[] = [
      {
        kind: "button",
        text: "＋ Neue Variable anlegen",
        callbackKey: "CODELIA_CREATE_VARIABLE",
      },
    ];

    for (const abschnitt of VARIABLEN_ABSCHNITTE) {
      const dieser = variablen.filter((variable) => variable.type === abschnitt.typ);
      if (!dieser.length) continue;
      const variableId = dieser[0].getId();
      inhalt.push({ kind: "label", text: abschnitt.titel },
        {
          kind: "block", type: abschnitt.setzen,
          fields: { VAR: { id: variableId } },
          inputs: { VALUE: { shadow: abschnitt.vorgabe } },
        },
      );
      if (abschnitt.aendern) inhalt.push({
        kind: "block", type: abschnitt.aendern,
        fields: { VAR: { id: variableId } },
        inputs: { DELTA: { shadow: { type: "math_number", fields: { NUM: 1 } } } },
      });
      for (const variable of dieser) inhalt.push({
        kind: "block", type: abschnitt.lesen, fields: { VAR: { id: variable.getId() } },
      });
    }
    if (alteVariablen.length) {
      const variableId = alteVariablen[0].getId();
      inhalt.push({ kind: "label", text: "Ältere Variablen ohne Typ" },
        {
          kind: "block", type: "variables_set",
          fields: { VAR: { id: variableId } },
          inputs: { VALUE: { shadow: { type: "math_number", fields: { NUM: 0 } } } },
        },
        {
          kind: "block", type: "math_change",
          fields: { VAR: { id: variableId } },
          inputs: { DELTA: { shadow: { type: "math_number", fields: { NUM: 1 } } } },
        },
      );
      for (const variable of alteVariablen) inhalt.push({
        kind: "block", type: "variables_get", fields: { VAR: { id: variable.getId() } },
      });
    }

    return inhalt as unknown as Blockly.utils.toolbox.FlyoutDefinition;
  });

  workspace.registerButtonCallback("CODELIA_CREATE_VARIABLE", beiNeueVariable);

  workspace.registerButtonCallback("CODELIA_CREATE_LIST", beiNeueListe);

  workspace.registerToolboxCategoryCallback(
    "CODELIA_FUNCTIONS",
    (ws) => funktionenFlyout(ws as Blockly.WorkspaceSvg) as unknown as Blockly.utils.toolbox.FlyoutDefinition,
  );

  workspace.registerToolboxCategoryCallback("CODELIA_LISTS", () => {
    const listen = workspace.getAllVariables().filter(
      (variable) => variable.type === "Liste",
    );
    const inhalt: object[] = [
      {
        kind: "button",
        text: "＋ Neue Liste anlegen",
        callbackKey: "CODELIA_CREATE_LIST",
      },
    ];

    if (listen.length) {
      const listenId = listen[0].getId();
      const listeAlsEingabe = {
        block: {
          type: "codelia_var_list_get",
          fields: { VAR: { id: listenId } },
        },
      };
      inhalt.push(
        { kind: "block", type: "lists_create_empty" },
        {
          kind: "block",
          type: "lists_create_with",
          // Drei echte Zahlen als Vorlage: Platzhalterblöcke (shadow) stören das Zahnrad von Blockly beim Entfernen von
          // Feldern und bei Rückgängig und Wiederholen. Leere Felder füllen die Generatoren mit 0 oder einem leeren Text.
          inputs: Object.fromEntries([1, 2, 3].map((zahl, i) => [`ADD${i}`, { block: { type: "math_number", fields: { NUM: zahl } } }])),
        },
        { kind: "block", type: "codelia_list_append", inputs: { LISTE: listeAlsEingabe } },
        { kind: "block", type: "codelia_list_length", inputs: { LISTE: listeAlsEingabe } },
        { kind: "block", type: "codelia_list_is_empty", inputs: { LISTE: listeAlsEingabe } },
        { kind: "block", type: "codelia_list_get", inputs: { LISTE: listeAlsEingabe } },
        { kind: "block", type: "codelia_list_set", inputs: { LISTE: listeAlsEingabe } },
        { kind: "block", type: "codelia_list_remove", inputs: { LISTE: listeAlsEingabe } },
        { kind: "label", text: "Deine Listen" },
      );
      for (const liste of listen) {
        inhalt.push({
          kind: "block",
          type: "codelia_var_list_get",
          fields: { VAR: { id: liste.getId() } },
        });
      }
    }

    return inhalt as unknown as Blockly.utils.toolbox.FlyoutDefinition;
  });

  // Die Kategorie öffnet eine HTML-Kartenauswahl neben dem Werkzeugkasten.
  // Der leere Blockly-Flyout hält die normale Kategorieauswahl intakt.
  workspace.registerToolboxCategoryCallback("CODELIA_EXTENSIONS", () => []);
}
