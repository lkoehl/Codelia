import * as Blockly from "blockly";

const PLUS_ICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cpath d='M14 5v18M5 14h18' stroke='%23fffaf5' stroke-width='4' stroke-linecap='round'/%3E%3C/svg%3E";

/** Ein direkter, gut sichtbarer Einstieg zum Anlegen einer Start-Variable. */
class StartPlusFeld extends Blockly.FieldImage {
  constructor() {
    super(PLUS_ICON, 28, 28, "Variable anlegen", () => {
      window.dispatchEvent(new Event("codelia-neue-variable"));
    });
  }

  static fromJson(): StartPlusFeld {
    return new StartPlusFeld();
  }
}

Blockly.fieldRegistry.register("field_start_plus", StartPlusFeld);
