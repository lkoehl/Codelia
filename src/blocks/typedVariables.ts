import * as Blockly from "blockly";

/** Wählt bei neuen Blöcken eine vorhandene Variable des passenden Typs. */
class TypisiertesVariablenFeld extends Blockly.FieldVariable {
  constructor(private readonly typ: "Zahl" | "Text" | "Liste", deklaration = false) {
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

Blockly.fieldRegistry.register("field_codelia_number_variable", ZahlenFeld);
Blockly.fieldRegistry.register("field_codelia_text_variable", TextFeld);
Blockly.fieldRegistry.register("field_codelia_number_declaration", ZahlenDeklarationsFeld);
Blockly.fieldRegistry.register("field_codelia_text_declaration", TextDeklarationsFeld);
Blockly.fieldRegistry.register("field_codelia_list_declaration", ListenDeklarationsFeld);
