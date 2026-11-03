import * as Blockly from "blockly";

function objekt(wert: unknown): wert is Record<string, unknown> {
  return !!wert && typeof wert === "object" && !Array.isArray(wert);
}

/**
 * Blockly erzeugt Block-Ids nur aus diesen Zeichen. Alles andere (Anführungszeichen, Leerzeichen,
 * Zeilenumbrüche, Backslash) stammt nie von Codelia, sondern aus einer von Hand veränderten Datei.
 */
const BLOCK_ID_ZEICHEN = /^[A-Za-z0-9!#$%()*+,\-./:;=?@[\]^_`{|}~]{1,100}$/;

export interface PruefOptionen {
  /** Blöcke, die diese Version nicht kennt, weglassen statt abzulehnen. */
  unbekannteWeglassen?: boolean;
}

/** Das Projekt enthält Blöcke aus einer anderen Version von Codelia. */
export class UnbekannteBloeckeFehler extends Error {
  constructor(readonly anzahl: number) {
    super(`Dieses Projekt enthält ${anzahl === 1 ? "einen Block" : `${anzahl} Blöcke`}, die diese Version nicht kennt.`);
  }
}

/**
 * Entfernt Blöcke mit unbekanntem Typ. Folgeblöcke rücken nach, damit eine
 * Reihe nicht abreißt; Eingaben, die dadurch leer werden, bleiben leer.
 */
export function entferneUnbekannteBloecke(wert: unknown): { workspace: object; anzahl: number } {
  const kopie = structuredClone(wert) as Record<string, unknown>;
  let anzahl = 0;
  function saeubere(block: unknown): Record<string, unknown> | null {
    if (!objekt(block) || typeof block.type !== "string") return null;
    const folgt = objekt(block.next) ? block.next.block : undefined;
    if (!Object.hasOwn(Blockly.Blocks, block.type)) {
      anzahl++;
      return folgt === undefined ? null : saeubere(folgt);
    }
    if (objekt(block.inputs)) {
      for (const [name, eingabe] of Object.entries(block.inputs)) {
        if (!objekt(eingabe)) continue;
        if (eingabe.block !== undefined) {
          const neu = saeubere(eingabe.block);
          if (neu) eingabe.block = neu; else delete eingabe.block;
        }
        if (eingabe.shadow !== undefined && !saeubere(eingabe.shadow)) delete eingabe.shadow;
        if (eingabe.block === undefined && eingabe.shadow === undefined) delete block.inputs[name];
      }
    }
    if (folgt !== undefined) {
      const neu = saeubere(folgt);
      if (neu) block.next = { block: neu }; else delete block.next;
    }
    return block;
  }
  if (objekt(kopie.blocks) && Array.isArray(kopie.blocks.blocks)) {
    kopie.blocks.blocks = kopie.blocks.blocks.map((oben: unknown) => {
      const neu = saeubere(oben);
      // Rückt ein Folgeblock an die Stelle eines entfernten Blocks, behält er dessen Platz.
      if (neu && neu !== oben && objekt(oben) && objekt(neu)) { neu.x = oben.x; neu.y = oben.y; }
      return neu;
    }).filter(Boolean);
  }
  return { workspace: kopie, anzahl };
}

/** Vollständig laden, bevor der sichtbare Arbeitsraum angefasst wird. */
export function pruefeArbeitsraum(wert: unknown, optionen: PruefOptionen = {}): object {
  try {
    return pruefeArbeitsraumIntern(wert, optionen);
  } catch (fehler) {
    // Eine sehr lange Reihe sprengt irgendwo den Stapel des Browsers (Kopie, Aufräumen, Laden in Blockly):
    // Die Meldung dazu ist Englisch und sagt nichts. Die Datei ist zu groß, und das steht dann auch da.
    if (fehler instanceof RangeError || (fehler instanceof Error && /call stack/i.test(fehler.message))) {
      throw new Error("Dieses Projekt ist zu groß oder zu tief verschachtelt.");
    }
    throw fehler;
  }
}

function pruefeArbeitsraumIntern(wert: unknown, optionen: PruefOptionen): object {
  if (!objekt(wert)) throw new Error("In dieser Datei fehlt ein gültiger Arbeitsraum.");
  const gekuerzt = entferneUnbekannteBloecke(wert);
  if (gekuerzt.anzahl > 0 && !optionen.unbekannteWeglassen) throw new UnbekannteBloeckeFehler(gekuerzt.anzahl);
  wert = optionen.unbekannteWeglassen ? gekuerzt.workspace : structuredClone(wert);
  const daten = wert as Record<string, unknown>;
  let anzahl = 0;
  const ids = new Set<string>();
  const liveBloecke: Record<string, unknown>[] = [];
  /**
   * Prüft einen Block und alles, was darunter und dahinter hängt. Die Folgeblöcke einer Reihe werden
   * nacheinander abgearbeitet, nicht ineinander: Eine lange Reihe ist nicht „tief verschachtelt“ (der Editor
   * speichert sie ja auch), und der Stapel wächst nur mit der Verschachtelung durch Eingaben.
   */
  function blockPruefen(erster: unknown, tiefe = 0, live = true): void {
    let block: unknown = erster;
    while (block !== undefined) {
      if (++anzahl > 5000 || tiefe > 200) throw new Error("Dieses Projekt ist zu groß oder zu tief verschachtelt.");
      if (!objekt(block) || typeof block.type !== "string" || !Object.hasOwn(Blockly.Blocks, block.type)) {
        throw new Error("Dieses Projekt enthält einen unbekannten oder beschädigten Block.");
      }
      block.id ??= Blockly.utils.idGenerator.genUid();
      if (typeof block.id !== "string" || !BLOCK_ID_ZEICHEN.test(block.id) || ids.has(block.id)) {
        throw new Error("Dieses Projekt enthält ungültige Block-IDs.");
      }
      ids.add(block.id);
      if (live) liveBloecke.push(block);
      if (block.fields !== undefined && !objekt(block.fields)) throw new Error("Die Felder eines Blocks sind beschädigt.");
      if (block.inputs !== undefined) {
        if (!objekt(block.inputs)) throw new Error("Die Eingaben eines Blocks sind beschädigt.");
        for (const input of Object.values(block.inputs)) {
          if (!objekt(input)) throw new Error("Eine Blockverbindung ist beschädigt.");
          if (input.block !== undefined) blockPruefen(input.block, tiefe + 1, live);
          if (input.shadow !== undefined) blockPruefen(input.shadow, tiefe + 1, live && input.block === undefined);
        }
      }
      if (block.next === undefined) break;
      if (!objekt(block.next) || !block.next.block) throw new Error("Eine Blockverbindung ist beschädigt.");
      block = block.next.block;
    }
  }
  if (daten.blocks !== undefined) {
    if (!objekt(daten.blocks) || !Array.isArray(daten.blocks.blocks)) throw new Error("Die Blockliste ist beschädigt.");
    daten.blocks.blocks.forEach((block) => blockPruefen(block));
  }
  const test = new Blockly.Workspace();
  Blockly.Events.disable();
  try {
    Blockly.serialization.workspaces.load(daten, test);
    // Blockly toleriert z. B. unbekannte Eingaben und ungültige Dropdownwerte.
    // Beim Import dürfen solche Teile nicht stillschweigend verschwinden.
    for (const original of liveBloecke) {
      const block = test.getBlockById(original.id as string);
      if (!block) throw new Error("Ein Block konnte nicht vollständig geladen werden.");
      for (const [name, quelle] of Object.entries((original.inputs ?? {}) as object)) {
        const input = block.getInput(name);
        if (!input) throw new Error(`Der Block „${block.type}“ hat keine Eingabe „${name}“.`);
        const verbindung = quelle as { block?: { id: string }; shadow?: { id: string } };
        const ziel = verbindung.block ?? verbindung.shadow;
        if (ziel && input.connection?.targetBlock()?.id !== ziel.id) {
          throw new Error("Zwei Blöcke passen an dieser Verbindung nicht zusammen.");
        }
      }
      const naechster = original.next as { block: { id: string } } | undefined;
      if (naechster && block.getNextBlock()?.id !== naechster.block.id) {
        throw new Error("Die Reihenfolge der Blöcke konnte nicht vollständig geladen werden.");
      }
      for (const [name, erwartet] of Object.entries((original.fields ?? {}) as object)) {
        const feld = block.getField(name);
        if (!feld) throw new Error(`Der Block „${block.type}“ hat kein Feld „${name}“.`);
        if ((typeof erwartet === "string" || typeof erwartet === "number" || typeof erwartet === "boolean") &&
            String(feld.getValue()).toLowerCase() !== String(erwartet).toLowerCase()) {
          throw new Error(`Der Wert im Feld „${name}“ ist ungültig.`);
        }
      }
    }
    if (test.getBlocksByType("codelia_on_start", false).length > 1) {
      throw new Error("Ein Projekt darf nur einen „Beim Start“-Block enthalten.");
    }
    return Blockly.serialization.workspaces.save(test);
  } catch (error) {
    throw new Error("Dieses Projekt lässt sich nicht öffnen. " + (error instanceof Error ? error.message : "Die Blöcke sind beschädigt."));
  } finally {
    test.dispose();
    Blockly.Events.enable();
  }
}

/** Auch ein Fehler des SVG-Renderers darf das offene Projekt nicht zerstören. */
export function ladeArbeitsraumSicher(workspace: Blockly.Workspace, vorbereitet: object): void {
  const vorher = Blockly.serialization.workspaces.save(workspace);
  Blockly.Events.disable();
  try {
    Blockly.serialization.workspaces.load(vorbereitet, workspace);
  } catch (error) {
    Blockly.serialization.workspaces.load(vorher, workspace);
    throw error;
  } finally {
    Blockly.Events.enable();
  }
}
