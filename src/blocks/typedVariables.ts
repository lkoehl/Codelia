import * as Blockly from "blockly";

/** Wählt bei neuen Blöcken eine vorhandene Variable des passenden Typs. */
class TypisiertesVariablenFeld extends Blockly.FieldVariable {
  constructor(private readonly typ: "Zahl" | "Text" | "Liste" | "Wahrheitswert" | "Farbe", deklaration = false) {
    super(null, undefined, [typ], typ);
    if (deklaration) {
      // Eine Deklaration bleibt an die beim Anlegen gewählte Variable gebunden.
      // Umbenennen und Löschen sind weiterhin über das Feld möglich.
      this.menuGenerator_ = () => {
        const optionen = Blockly.FieldVariable.dropdownCreate.call(this);
        const ids = new Set(this.getSourceBlock()?.workspace.getAllVariables().map((variable) => variable.getId()));
        const eigeneId = this.getValue();
        return optionen.filter(([, id]) => !ids.has(id) || id === eigeneId);
      };
    }
  }

  override initModel(): void {
    if (!this.getVariable()) {
      const erste = this.getSourceBlock()?.workspace.getVariablesOfType(this.typ)[0];
      if (erste) this.setValue(erste.getId());
    }
    super.initModel();
  }
}

/**
 * Die Zählvariable einer Zählschleife: eine Zahl-Variable, die noch nirgends benutzt wird. Gibt es keine, legt
 * Blockly eine neue an (i, j, k …). So überschreibt eine Schleife keine Variable des Programms (zum Beispiel
 * „Punkte“), und eine Schleife in einer Schleife zählt mit einer anderen Variablen als die äußere.
 */
class ZaehlerFeld extends TypisiertesVariablenFeld {
  constructor() { super("Zahl"); }
  static fromJson(): ZaehlerFeld { return new ZaehlerFeld(); }

  override initModel(): void {
    if (!this.getVariable()) {
      const arbeitsraum = this.getSourceBlock()?.workspace as Blockly.WorkspaceSvg | undefined;
      // Im Werkzeugkasten gehört die Vorschau zu einer eigenen Fläche; benutzt wird eine Variable im Programm.
      const programm = arbeitsraum?.targetWorkspace ?? arbeitsraum;
      const frei = programm?.getVariablesOfType("Zahl").find((variable) => programm.getVariableUsesById(variable.getId()).length === 0);
      if (frei) this.setValue(frei.getId());
    }
    // Nicht TypisiertesVariablenFeld.initModel: Das nähme die erste Variable des Programms.
    Blockly.FieldVariable.prototype.initModel.call(this);
  }
}

class ZahlenFeld extends TypisiertesVariablenFeld {
  constructor() { super("Zahl"); }
  static fromJson(): ZahlenFeld { return new ZahlenFeld(); }
}

class TextFeld extends TypisiertesVariablenFeld {
  constructor() { super("Text"); }
  static fromJson(): TextFeld { return new TextFeld(); }
}

class ZahlenDeklarationsFeld extends TypisiertesVariablenFeld {
  constructor() { super("Zahl", true); }
  static fromJson(): ZahlenDeklarationsFeld { return new ZahlenDeklarationsFeld(); }
}

class TextDeklarationsFeld extends TypisiertesVariablenFeld {
  constructor() { super("Text", true); }
  static fromJson(): TextDeklarationsFeld { return new TextDeklarationsFeld(); }
}

class ListenDeklarationsFeld extends TypisiertesVariablenFeld {
  constructor() { super("Liste", true); }
  static fromJson(): ListenDeklarationsFeld { return new ListenDeklarationsFeld(); }
}

class WahrheitsFeld extends TypisiertesVariablenFeld {
  constructor() { super("Wahrheitswert"); }
  static fromJson(): WahrheitsFeld { return new WahrheitsFeld(); }
}

class FarbFeld extends TypisiertesVariablenFeld {
  constructor() { super("Farbe"); }
  static fromJson(): FarbFeld { return new FarbFeld(); }
}

class ListenFeld extends TypisiertesVariablenFeld {
  constructor() { super("Liste"); }
  static fromJson(): ListenFeld { return new ListenFeld(); }
}

class WahrheitsDeklarationsFeld extends TypisiertesVariablenFeld {
  constructor() { super("Wahrheitswert", true); }
  static fromJson(): WahrheitsDeklarationsFeld { return new WahrheitsDeklarationsFeld(); }
}

class FarbDeklarationsFeld extends TypisiertesVariablenFeld {
  constructor() { super("Farbe", true); }
  static fromJson(): FarbDeklarationsFeld { return new FarbDeklarationsFeld(); }
}

Blockly.fieldRegistry.register("field_codelia_bool_variable", WahrheitsFeld);
Blockly.fieldRegistry.register("field_codelia_colour_variable", FarbFeld);
Blockly.fieldRegistry.register("field_codelia_list_variable", ListenFeld);
Blockly.fieldRegistry.register("field_codelia_bool_declaration", WahrheitsDeklarationsFeld);
Blockly.fieldRegistry.register("field_codelia_colour_declaration", FarbDeklarationsFeld);
Blockly.fieldRegistry.register("field_codelia_number_variable", ZahlenFeld);
Blockly.fieldRegistry.register("field_codelia_counter_variable", ZaehlerFeld);
Blockly.fieldRegistry.register("field_codelia_text_variable", TextFeld);
Blockly.fieldRegistry.register("field_codelia_number_declaration", ZahlenDeklarationsFeld);
Blockly.fieldRegistry.register("field_codelia_text_declaration", TextDeklarationsFeld);
Blockly.fieldRegistry.register("field_codelia_list_declaration", ListenDeklarationsFeld);
