import * as Blockly from "blockly";
import { sichererName } from "../blocks/namen";
import { FUNKTION_AUFRUFEN, FUNKTION_DEFINIEREN } from "../blocks/funktionen";

/** Eine Meldung, die für Kinder und Lehrkräfte geschrieben ist (anders als Fehler aus Blockly selbst, die Englisch sind). */
class ProjektFehler extends Error {}

/** Funktionen mit Eingaben oder Rückgabewert gibt es in Codelia nicht; Generatoren und Simulator kennen sie nicht. */
const FUNKTIONSBLOECKE_MIT_RUECKGABE = new Set(["procedures_defreturn", "procedures_callreturn", "procedures_ifreturn"]);

const KOORDINATEN_GRENZE = 100000;

/** Wagenrücklauf und Steuerzeichen in Texten machen Python- und JavaScript-Code ungültig und kommen nur aus von Hand veränderten Dateien. */
function saeubereText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
}

function klemmeKoordinate(wert: unknown): number {
  return typeof wert === "number" && Number.isFinite(wert) ? Math.max(-KOORDINATEN_GRENZE, Math.min(KOORDINATEN_GRENZE, wert)) : 0;
}

/**
 * Zwei Variablen, die im erzeugten Python denselben Namen bekämen („Größe“ und „Groesse“), bekommen verschiedene.
 * Je Ausgangsname wird gemerkt, wo die Suche nach einer freien Zahl endete: Belegte Namen werden nie wieder frei,
 * also muss die nächste gleichnamige Variable dort weitersuchen. Sonst kostete die Suche bei n gleichnamigen
 * Variablen n² Schritte (8000 Stück: gut 9 Sekunden).
 */
export function macheVariablenNamenEindeutig(variablen: unknown): void {
  if (!Array.isArray(variablen)) return;
  const schluessel = (name: string) => sichererName(name).toLowerCase();
  const belegt = new Set<string>();
  const naechsteZahl = new Map<string, number>();
  for (const variable of variablen) {
    if (!objekt(variable) || typeof variable.name !== "string") continue;
    const ausgang = variable.name;
    let name = ausgang;
    if (belegt.has(schluessel(name))) {
      let n = naechsteZahl.get(ausgang) ?? 2;
      while (belegt.has(schluessel(`${ausgang} ${n}`))) n++;
      naechsteZahl.set(ausgang, n + 1);
      name = `${ausgang} ${n}`;
    }
    variable.name = name;
    belegt.add(schluessel(name));
  }
}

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
  /**
   * @param anzahl die unbekannten Blöcke selbst
   * @param mitverloren bekannte Blöcke, die in deren Eingängen hingen und mit verschwinden
   * @param projekt bei einer Sicherung: das erste Projekt, in dem sie stehen
   * @param weitere bei einer Sicherung: in wie vielen weiteren Projekten es ebenso ist (`anzahl` und `mitverloren` zählen dann alle)
   */
  constructor(readonly anzahl: number, readonly mitverloren = 0, readonly projekt = "", readonly weitere = 0) {
    const dazu = mitverloren === 0 ? "" : `, dazu ${mitverloren === 1 ? "ein bekannter Block" : `${mitverloren} bekannte Blöcke`} darin`;
    const bloeckeText = `${anzahl === 1 ? "einen Block, den" : `${anzahl} Blöcke, die`} diese Version nicht kennt${dazu}.`;
    super(weitere > 0
      ? `Projekt ${projekt} und ${weitere === 1 ? "ein weiteres Projekt" : `${weitere} weitere Projekte`} in der Sicherung: Zusammen enthalten sie ${bloeckeText}`
      : `${projekt ? `Projekt ${projekt} in der Sicherung: ` : ""}Dieses Projekt enthält ${bloeckeText}`);
  }
}

/**
 * Der Satz in der Rückfrage, wenn bekannte Blöcke mit unbekannten verschwinden; leer, wenn keiner mitgeht.
 * Das Verb richtet sich nach den verlorenen Blöcken, nicht nach den unbekannten: „geht“ und „hing“ nur bei genau einem.
 */
export function verlustSatz(anzahl: number, mitverloren: number): string {
  if (mitverloren === 0) return "";
  const wo = anzahl === 1 ? "diesem Block" : "diesen Blöcken";
  return mitverloren === 1
    ? `Mit ${wo} geht auch ein bekannter Block verloren, der daran hing.`
    : `Mit ${wo} gehen auch ${mitverloren} bekannte Blöcke verloren, die daran hingen.`;
}

/** Bekannte Blöcke in einer Reihe und in deren Eingängen, ohne Platzhalter (die sind ohnehin nur Vorgaben). Reihen laufen in einer Schleife: Sie dürfen lang sein. */
function zaehleBekannte(erster: unknown): number {
  let anzahl = 0;
  for (let block = erster; objekt(block); block = objekt(block.next) ? block.next.block : undefined) {
    if (typeof block.type === "string" && Object.hasOwn(Blockly.Blocks, block.type)) anzahl++;
    if (objekt(block.inputs)) {
      for (const eingabe of Object.values(block.inputs)) if (objekt(eingabe)) anzahl += zaehleBekannte(eingabe.block);
    }
  }
  return anzahl;
}

/**
 * Entfernt Blöcke mit unbekanntem Typ. Folgeblöcke rücken nach, damit eine
 * Reihe nicht abreißt; Eingaben, die dadurch leer werden, bleiben leer.
 * Was in den Eingängen eines unbekannten Blocks hing, geht mit: `mitverloren` zählt die bekannten Blöcke darunter.
 */
export function entferneUnbekannteBloecke(wert: unknown): { workspace: object; anzahl: number; mitverloren: number } {
  const kopie = structuredClone(wert) as Record<string, unknown>;
  let anzahl = 0;
  let mitverloren = 0;
  function saeubere(block: unknown): Record<string, unknown> | null {
    if (!objekt(block) || typeof block.type !== "string") return null;
    const folgt = objekt(block.next) ? block.next.block : undefined;
    if (!Object.hasOwn(Blockly.Blocks, block.type)) {
      anzahl++;
      if (objekt(block.inputs)) {
        for (const eingabe of Object.values(block.inputs)) if (objekt(eingabe)) mitverloren += zaehleBekannte(eingabe.block);
      }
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
  return { workspace: kopie, anzahl, mitverloren };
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

/** Aufrufe brauchen eine Definition, und Funktionen mit Eingaben oder Rückgabewert gibt es nicht: sonst scheitert das Programm erst beim Ausprobieren, auf Board und Simulator verschieden. */
function pruefeFunktionen(bloecke: Record<string, unknown>[]): void {
  const definiert = new Set<string>();
  for (const block of bloecke) {
    if (block.type === FUNKTION_DEFINIEREN && objekt(block.fields) && typeof block.fields.NAME === "string") definiert.add(block.fields.NAME);
  }
  for (const block of bloecke) {
    const zustand = objekt(block.extraState) ? block.extraState : {};
    if (typeof block.type === "string" && FUNKTIONSBLOECKE_MIT_RUECKGABE.has(block.type)) {
      throw new ProjektFehler("Funktionen mit Rückgabewert gibt es in Codelia nicht.");
    }
    if ((block.type === FUNKTION_DEFINIEREN || block.type === FUNKTION_AUFRUFEN) && Array.isArray(zustand.params) && zustand.params.length > 0) {
      throw new ProjektFehler("Funktionen mit Eingaben gibt es in Codelia nicht.");
    }
    if (block.type === FUNKTION_AUFRUFEN) {
      const name = typeof zustand.name === "string" ? zustand.name : "";
      if (!definiert.has(name)) throw new ProjektFehler(`Die Funktion „${name}“ wird aufgerufen, ist aber nicht definiert.`);
    }
  }
}

function pruefeArbeitsraumIntern(wert: unknown, optionen: PruefOptionen): object {
  if (!objekt(wert)) throw new ProjektFehler("In dieser Datei fehlt ein gültiger Arbeitsraum.");
  const gekuerzt = entferneUnbekannteBloecke(wert);
  if (gekuerzt.anzahl > 0 && !optionen.unbekannteWeglassen) throw new UnbekannteBloeckeFehler(gekuerzt.anzahl, gekuerzt.mitverloren);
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
      if (++anzahl > 5000 || tiefe > 200) throw new ProjektFehler("Dieses Projekt ist zu groß oder zu tief verschachtelt.");
      if (!objekt(block) || typeof block.type !== "string" || !Object.hasOwn(Blockly.Blocks, block.type)) {
        throw new ProjektFehler("Dieses Projekt enthält einen unbekannten oder beschädigten Block.");
      }
      block.id ??= Blockly.utils.idGenerator.genUid();
      if (typeof block.id !== "string" || !BLOCK_ID_ZEICHEN.test(block.id) || ids.has(block.id)) {
        throw new ProjektFehler("Dieses Projekt enthält ungültige Block-IDs.");
      }
      ids.add(block.id);
      if (live) liveBloecke.push(block);
      if (block.fields !== undefined && !objekt(block.fields)) throw new ProjektFehler("Die Felder eines Blocks sind beschädigt.");
      if (objekt(block.fields)) {
        for (const [name, wert] of Object.entries(block.fields)) if (typeof wert === "string") block.fields[name] = saeubereText(wert);
      }
      if (block.inputs !== undefined) {
        if (!objekt(block.inputs)) throw new ProjektFehler("Die Eingaben eines Blocks sind beschädigt.");
        for (const input of Object.values(block.inputs)) {
          if (!objekt(input)) throw new ProjektFehler("Eine Blockverbindung ist beschädigt.");
          if (input.block !== undefined) blockPruefen(input.block, tiefe + 1, live);
          if (input.shadow !== undefined) blockPruefen(input.shadow, tiefe + 1, live && input.block === undefined);
        }
      }
      if (block.next === undefined) break;
      if (!objekt(block.next) || !block.next.block) throw new ProjektFehler("Eine Blockverbindung ist beschädigt.");
      block = block.next.block;
    }
  }
  if (daten.blocks !== undefined) {
    if (!objekt(daten.blocks) || !Array.isArray(daten.blocks.blocks)) throw new ProjektFehler("Die Blockliste ist beschädigt.");
    daten.blocks.blocks.forEach((block) => {
      // Nur Blöcke ganz oben haben einen Ort; 1e300 oder „Unendlich“ lässt Blockly im Browser Fehler melden.
      if (objekt(block)) {
        if (block.x !== undefined) block.x = klemmeKoordinate(block.x);
        if (block.y !== undefined) block.y = klemmeKoordinate(block.y);
      }
      blockPruefen(block);
    });
    macheVariablenNamenEindeutig(daten.variables);
    pruefeFunktionen(liveBloecke);
  }
  const test = new Blockly.Workspace();
  Blockly.Events.disable();
  try {
    ladeMitErhaltenemZustand(daten, test);
    // Blockly toleriert z. B. unbekannte Eingaben und ungültige Dropdownwerte.
    // Beim Import dürfen solche Teile nicht stillschweigend verschwinden.
    for (const original of liveBloecke) {
      const block = test.getBlockById(original.id as string);
      if (!block) throw new ProjektFehler("Ein Block konnte nicht vollständig geladen werden.");
      for (const [name, quelle] of Object.entries((original.inputs ?? {}) as object)) {
        const input = block.getInput(name);
        if (!input) throw new ProjektFehler(`Der Block „${block.type}“ hat keine Eingabe „${name}“.`);
        const verbindung = quelle as { block?: { id: string }; shadow?: { id: string } };
        const ziel = verbindung.block ?? verbindung.shadow;
        if (ziel && input.connection?.targetBlock()?.id !== ziel.id) {
          throw new ProjektFehler("Zwei Blöcke passen an dieser Verbindung nicht zusammen.");
        }
      }
      const naechster = original.next as { block: { id: string } } | undefined;
      if (naechster && block.getNextBlock()?.id !== naechster.block.id) {
        throw new ProjektFehler("Die Reihenfolge der Blöcke konnte nicht vollständig geladen werden.");
      }
      for (const [name, erwartet] of Object.entries((original.fields ?? {}) as object)) {
        const feld = block.getField(name);
        if (!feld) throw new ProjektFehler(`Der Block „${block.type}“ hat kein Feld „${name}“.`);
        if ((typeof erwartet === "string" || typeof erwartet === "number" || typeof erwartet === "boolean") &&
            String(feld.getValue()).toLowerCase() !== String(erwartet).toLowerCase()) {
          throw new ProjektFehler(`Der Wert im Feld „${name}“ ist ungültig.`);
        }
      }
    }
    if (test.getBlocksByType("codelia_on_start", false).length > 1) {
      throw new ProjektFehler("Ein Projekt darf nur einen „Beim Start“-Block enthalten.");
    }
    return Blockly.serialization.workspaces.save(test);
  } catch (error) {
    if (error instanceof RangeError) throw error;
    if (error instanceof ProjektFehler) throw new Error("Dieses Projekt lässt sich nicht öffnen. " + error.message);
    // Alles andere kommt aus Blockly selbst: auf Englisch und für ein Kind nicht zu verstehen.
    throw new Error("Dieses Projekt lässt sich nicht öffnen. Die Blöcke darin sind beschädigt oder passen nicht zusammen.", { cause: error });
  } finally {
    test.dispose();
    Blockly.Events.enable();
  }
}

/**
 * Wie `Blockly.serialization.workspaces.load`, lässt aber die Aufzeichnung für „Rückgängig“ und die Ereignisgruppe auch bei einem
 * Fehler so, wie sie waren. Blockly schaltet beides während des Ladens um und stellt es nur im Erfolgsfall zurück: Nach einer
 * abgelehnten Datei (ein Textblock im Zahleneingang, ein Eingang, den es nicht gibt …) wäre „Rückgängig“ sonst bis zum Neuladen der
 * Seite wirkungslos, und alle weiteren Änderungen landeten in einer einzigen offenen Gruppe.
 *
 * Bekannte Grenze: Mehr stellt sie nicht zurück. Blockly zählt bei einem Ladefehler den Textbreiten-Zwischenspeicher hoch, ohne ihn
 * wieder anzuhalten (er bleibt dann an, ein paar Texte merken sich ihre Breite), und bei einem sichtbaren Arbeitsraum bleibt das
 * Anpassen der Größe aus, bis das zweite Laden in `ladeArbeitsraumSicher` es zurücksetzt. Beides ist harmlos und nicht im Betrieb gemessen.
 */
function ladeMitErhaltenemZustand(daten: object, arbeitsraum: Blockly.Workspace): void {
  const aufzeichnung = Blockly.Events.getRecordUndo();
  const gruppe = Blockly.Events.getGroup();
  try {
    Blockly.serialization.workspaces.load(daten, arbeitsraum);
  } finally {
    Blockly.Events.setRecordUndo(aufzeichnung);
    // Eine leere Gruppe bedeutet „keine“; setGroup(false) schließt die offene.
    Blockly.Events.setGroup(gruppe || false);
  }
}

/** Auch ein Fehler des SVG-Renderers darf das offene Projekt nicht zerstören. */
export function ladeArbeitsraumSicher(workspace: Blockly.Workspace, vorbereitet: object): void {
  const vorher = Blockly.serialization.workspaces.save(workspace);
  Blockly.Events.disable();
  try {
    ladeMitErhaltenemZustand(vorbereitet, workspace);
  } catch (error) {
    ladeMitErhaltenemZustand(vorher, workspace);
    throw error;
  } finally {
    Blockly.Events.enable();
  }
}
