// Bausteine, mit denen die Beispielprogramme als Blockly-JSON zusammengesetzt werden.
export interface ProgrammBlock {
  type: string;
  id: string;
  fields?: Record<string, string | number | { id: string }>;
  extraState?: object;
  /** Nur für Blöcke, die für sich im Arbeitsraum stehen (etwa Funktionsdefinitionen). */
  x?: number;
  y?: number;
  inputs?: Record<string, { block?: ProgrammBlock; shadow?: ProgrammBlock }>;
  next?: { block: ProgrammBlock };
}

export function block(
  type: string,
  id: string,
  extras: Omit<ProgrammBlock, "type" | "id"> = {},
): ProgrammBlock {
  return { type, id, ...extras };
}

export function zahl(id: string, wert: number): ProgrammBlock {
  return block("math_number", id, { fields: { NUM: wert } });
}

export function text(id: string, wert: string): ProgrammBlock {
  return block("text", id, { fields: { TEXT: wert } });
}

export function eingabe(block: ProgrammBlock) {
  return { block };
}

export function schatten(block: ProgrammBlock) {
  return { shadow: block };
}

/** Verbindet Blöcke von oben nach unten, ohne ein Objekt nachträglich zu ändern. */
export function kette(...bloecke: ProgrammBlock[]): ProgrammBlock {
  const erster = bloecke.reduceRight<ProgrammBlock | undefined>((naechster, aktuell) => (
    naechster ? { ...aktuell, next: { block: naechster } } : aktuell
  ), undefined);
  // Alle Beispielprogramme enthalten mindestens den Startblock.
  return erster as ProgrammBlock;
}

export function arbeitsraum(...bloecke: ProgrammBlock[]): object {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [kette(...bloecke)],
    },
  };
}

export interface VariablenDefinition {
  id: string;
  name: string;
  type: "Zahl" | "Text" | "Wahrheitswert" | "Farbe" | "Liste";
}

/**
 * Ein Arbeitsraum mit Variablen: Die Deklarationen hängen im Variablenbereich des
 * Startblocks, das erste Argument von `bloecke` ist der Startblock selbst.
 */
export function arbeitsraumMitVariablen(
  variablen: readonly VariablenDefinition[],
  deklarationen: readonly ProgrammBlock[],
  ...bloecke: ProgrammBlock[]
): object {
  const [start, ...rest] = bloecke;
  const mitDeklarationen = { ...start, inputs: { ...start.inputs, DECLARATIONS: eingabe(kette(...deklarationen)) } };
  return {
    variables: variablen.map((v) => ({ ...v })),
    blocks: { languageVersion: 0, blocks: [kette(mitDeklarationen, ...rest)] },
  };
}

export const warte = (id: string, millisekunden: number) => block("codelia_wait", id, {
  inputs: { TIME: schatten(zahl(`${id}-zeit`, millisekunden)) },
});

export const bild = (id: string, image: string) => block("codelia_display_image", id, {
  fields: { IMAGE: image },
});

export const zeigeText = (id: string, wert: string | ProgrammBlock) => block("codelia_display_text", id, {
  inputs: {
    TEXT: typeof wert === "string"
      ? schatten(text(`${id}-text`, wert))
      : eingabe(wert),
  },
});

export const zeigeZahl = (id: string, wert: ProgrammBlock) => block("codelia_display_number", id, {
  inputs: { NUM: eingabe(wert) },
});

export const wenn = (id: string, bedingung: ProgrammBlock, dann: ProgrammBlock) => block("controls_if", id, {
  inputs: { IF0: eingabe(bedingung), DO0: eingabe(dann) },
});

export const taste = (id: string, button: "a" | "b") => block("codelia_button_pressed", id, {
  fields: { BUTTON: button, MODE: "was_pressed" },
});

export const farbe = (id: string, wert: string) => block("colour_picker", id, {
  fields: { COLOUR: wert },
});

export const funkGruppe = (id: string, gruppe: number) => block("codelia_radio_group", id, {
  inputs: { GRUPPE: schatten(zahl(`${id}-gruppe`, gruppe)) },
});

export const funkSenden = (id: string, nachricht: string) => block("codelia_radio_send", id, {
  inputs: { NACHRICHT: schatten(text(`${id}-nachricht`, nachricht)) },
});


// ---------- Bausteine für Programme mit Variablen, Bedingungen und Listen ----------

export const deklariereZahl = (id: string, variable: string, wert: number) => block("codelia_var_number_declare", id, {
  fields: { VAR: { id: variable } },
  inputs: { VALUE: schatten(zahl(`${id}-wert`, wert)) },
});

export const deklariereText = (id: string, variable: string, wert: string) => block("codelia_var_text_declare", id, {
  fields: { VAR: { id: variable } },
  inputs: { VALUE: schatten(text(`${id}-wert`, wert)) },
});

export const deklariereListe = (id: string, variable: string, liste: ProgrammBlock) => block("codelia_list_declare", id, {
  fields: { VAR: { id: variable } },
  inputs: { VALUE: eingabe(liste) },
});

export const zahlVariable = (id: string, variable: string) => block("codelia_var_number_get", id, { fields: { VAR: { id: variable } } });
export const textVariable = (id: string, variable: string) => block("codelia_var_text_get", id, { fields: { VAR: { id: variable } } });
export const listenVariable = (id: string, variable: string) => block("codelia_var_list_get", id, { fields: { VAR: { id: variable } } });

export const setzeZahl = (id: string, variable: string, wert: ProgrammBlock) => block("codelia_var_number_set", id, {
  fields: { VAR: { id: variable } },
  inputs: { VALUE: eingabe(wert) },
});

export const aendereZahl = (id: string, variable: string, delta: number) => block("codelia_var_number_change", id, {
  fields: { VAR: { id: variable } },
  inputs: { DELTA: schatten(zahl(`${id}-delta`, delta)) },
});

export const rechne = (id: string, operation: "ADD" | "MINUS" | "MULTIPLY" | "DIVIDE", a: ProgrammBlock, b: ProgrammBlock) =>
  block("math_arithmetic", id, { fields: { OP: operation }, inputs: { A: eingabe(a), B: eingabe(b) } });

export const vergleiche = (id: string, operation: "EQ" | "NEQ" | "LT" | "LTE" | "GT" | "GTE", a: ProgrammBlock, b: ProgrammBlock) =>
  block("logic_compare", id, { fields: { OP: operation }, inputs: { A: eingabe(a), B: eingabe(b) } });

export const zufallszahl = (id: string, von: ProgrammBlock, bis: ProgrammBlock) =>
  block("math_random_int", id, { inputs: { FROM: eingabe(von), TO: eingabe(bis) } });

/** „wenn“ ohne Anweisung: eine Lücke, die Schülerinnen und Schüler füllen. */
export const wennLeer = (id: string, bedingung: ProgrammBlock) => block("controls_if", id, {
  inputs: { IF0: eingabe(bedingung) },
});

export const wennSonst = (id: string, bedingung: ProgrammBlock, dann: ProgrammBlock | null, sonst: ProgrammBlock | null) =>
  block("controls_ifelse", id, {
    inputs: {
      IF0: eingabe(bedingung),
      ...(dann ? { DO0: eingabe(dann) } : {}),
      ...(sonst ? { ELSE: eingabe(sonst) } : {}),
    },
  });

export const geschuettelt = (id: string) => block("codelia_gesture", id, {
  fields: { MODE: "was_gesture", GESTE: "shake" },
});

export const verbinde = (id: string, ...teile: ProgrammBlock[]) => block("text_join", id, {
  extraState: { itemCount: teile.length },
  inputs: Object.fromEntries(teile.map((teil, index) => [`ADD${index}`, eingabe(teil)])),
});

export const textAusZahl = (id: string, wert: ProgrammBlock) => block("codelia_to_text", id, { inputs: { VALUE: eingabe(wert) } });
export const zahlAusText = (id: string, wert: ProgrammBlock) => block("codelia_to_number", id, { inputs: { VALUE: eingabe(wert) } });

export const listeMit = (id: string, ...eintraege: string[]) => block("lists_create_with", id, {
  extraState: { itemCount: eintraege.length },
  inputs: Object.fromEntries(eintraege.map((eintrag, index) => [`ADD${index}`, schatten(text(`${id}-${index}`, eintrag))])),
});

export const listenElement = (id: string, liste: ProgrammBlock, index: ProgrammBlock) =>
  block("codelia_list_get", id, { inputs: { LISTE: eingabe(liste), INDEX: eingabe(index) } });

export const listenLaenge = (id: string, liste: ProgrammBlock) =>
  block("codelia_list_length", id, { inputs: { LISTE: eingabe(liste) } });

export const zaehleSchleife = (
  id: string,
  variable: string,
  von: number,
  bis: number,
  schritt: number,
  rumpf: ProgrammBlock,
) => block("codelia_for", id, {
  fields: { VAR: { id: variable } },
  inputs: {
    VON: schatten(zahl(`${id}-von`, von)),
    BIS: schatten(zahl(`${id}-bis`, bis)),
    SCHRITT: schatten(zahl(`${id}-schritt`, schritt)),
    DO: eingabe(rumpf),
  },
});

export const alleLeds = (id: string, wert: string) => block("codelia_rgb_all", id, {
  inputs: { FARBE: eingabe(farbe(`${id}-farbe`, wert)) },
});

export const licht = (id: string) => block("codelia_light", id);

export const dauerhaft = (id: string, ...rumpf: ProgrammBlock[]) => block("codelia_forever", id, {
  inputs: { DO: eingabe(kette(...rumpf)) },
});

// ---------- Eigene Funktionen ----------

export const funktionDefinition = (id: string, name: string, x: number, y: number, ...rumpf: ProgrammBlock[]) =>
  block("procedures_defnoreturn", id, {
    x,
    y,
    fields: { NAME: name },
    ...(rumpf.length ? { inputs: { STACK: eingabe(kette(...rumpf)) } } : {}),
  });

export const funktionAufruf = (id: string, name: string) => block("procedures_callnoreturn", id, { extraState: { name } });

/** Das Programm am Startblock, daneben stehen die Funktionsdefinitionen. */
export function arbeitsraumMitFunktionen(funktionen: readonly ProgrammBlock[], ...bloecke: ProgrammBlock[]): object {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [{ ...kette(...bloecke), x: 20, y: 20 }, ...funktionen],
    },
  };
}
