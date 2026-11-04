// Die Testklasse: virtuelle Schülerinnen und Schüler mit ihren Projekten.
//
// Eine Klasse besteht aus Dutzenden Projekten, die einander ähneln (alle beginnen bei
// denselben Aufgaben) und sich doch unordentlich unterscheiden. Von Hand lässt sich das
// nicht pflegen. Hier entsteht es aus den elf Programmen der Lernreihe und kleinen
// zufälligen Änderungen über die Blockly-Schnittstelle, die ein Kind im Editor auch
// machen würde. Bei gleichem Startwert kommt immer dieselbe Klasse heraus: Zufall
// stammt nur aus dem Startwert, Zeitstempel und Kennungen sind errechnet.
//
// Die Bibliothek braucht keinen Browser. Das Kommandozeilenwerkzeug steht in
// erzeugen.mjs, die Prüfungen in scripts/klassencheck.mjs.
import * as Blockly from "blockly";
import * as fieldColourNS from "@blockly/field-colour";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { blockDefinitions } from "../../src/blocks/definitions.ts";
import { lernreihe } from "../../src/project/lernreihe.ts";
import { aufgabeAusBeispiel } from "../../src/project/examples.ts";
import { defaultProgram } from "../../src/project/defaultProgram.ts";
import { liesAufgabeDatei, projektAusAufgabe } from "../../src/project/aufgabe.ts";
import { projektBereiche } from "../../src/project/areas.ts";
import { FORMAT_VERSION } from "../../src/project/storage.ts";
import { dateinameFuer } from "../../src/project/file.ts";
import { updateOrphanBlocks } from "../../src/blocks/orphans.ts";
import { aktualisiereVariablenbereich, fuegeDeklarationHinzu, sichereDeklarationen } from "../../src/blocks/declarations.ts";

// ---------- Blockly vorbereiten ----------

let vorbereitet = false;

/** Registriert die Codelia-Blöcke wie die App; mehrfaches Aufrufen schadet nicht. */
export function bereiteBlocklyVor() {
  if (vorbereitet) return;
  vorbereitet = true;
  (fieldColourNS.default ?? fieldColourNS).registerFieldColour?.();
  // Die App überschreibt controls_repeat_ext mit Absicht; Blockly meldet das bei jedem Start.
  const warnen = console.warn;
  console.warn = (...meldung) => { if (!String(meldung[0]).includes("overwrites previous definition")) warnen(...meldung); };
  try { Blockly.defineBlocksWithJsonArray(blockDefinitions); } finally { console.warn = warnen; }
}

// ---------- Zufall ----------

function pruefsumme(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * Kleiner Zufallsgenerator (mulberry32). Jede Schülerin hat einen eigenen Strom, der nur
 * von Startwert und Nummer abhängt: Eine größere Klasse enthält dieselben ersten Kinder.
 */
export class Zufall {
  constructor(startwert) { this.zustand = startwert >>> 0; }

  static fuer(startwert, ...schluessel) { return new Zufall(pruefsumme(`${startwert}:${schluessel.join(":")}`)); }

  naechste() {
    this.zustand = (this.zustand + 0x6d2b79f5) >>> 0;
    let t = this.zustand;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Ganze Zahl von `von` bis `bis`, beide eingeschlossen. */
  ganz(von, bis) { return von + Math.floor(this.naechste() * (bis - von + 1)); }
  wahr(wahrscheinlichkeit) { return this.naechste() < wahrscheinlichkeit; }
  wahl(liste) { return liste[Math.floor(this.naechste() * liste.length)]; }

  /** Wählt aus Paaren [Wert, Gewicht]. */
  gewichtet(paare) {
    let rest = this.naechste() * paare.reduce((summe, [, gewicht]) => summe + gewicht, 0);
    for (const [wert, gewicht] of paare) { rest -= gewicht; if (rest < 0) return wert; }
    return paare[paare.length - 1][0];
  }

  mischen(liste) {
    const kopie = [...liste];
    for (let i = kopie.length - 1; i > 0; i--) { const j = this.ganz(0, i); [kopie[i], kopie[j]] = [kopie[j], kopie[i]]; }
    return kopie;
  }

  /** Eine Kennung in der Form von crypto.randomUUID(), damit Schlüssel wie im echten Browser aussehen. */
  uuid() {
    const b = Array.from({ length: 16 }, () => this.ganz(0, 255));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = b.map((x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
}

// ---------- Die Kinder ----------

/** Erfundene Vornamen, nach den ersten drei Buchstaben eindeutig (daraus entsteht das Kürzel). */
export const VORNAMEN = [
  "Mia", "Ben", "Emma", "Leon", "Hannah", "Paul", "Sophia", "Elias", "Lina", "Noah",
  "Lea", "Finn", "Marie", "Jonas", "Emily", "Luis", "Anna", "Felix", "Clara", "Tim",
  "Nele", "Jan", "Greta", "Max", "Ida", "Lukas", "Zoe", "Moritz", "Pia", "Theo",
];

/** Kürzel wie in der Schule üblich; ab dem 31. Kind kommt eine Zahl dazu, damit es eindeutig bleibt. */
export function kuerzelFuer(nummer) {
  const runde = Math.floor(nummer / VORNAMEN.length);
  return VORNAMEN[nummer % VORNAMEN.length].slice(0, 3).toUpperCase() + (runde ? String(runde + 1) : "");
}

/**
 * Wie das Kürzel eines Kindes in dessen Aufgaben (`aufgabe.fuer`) landet: Was die Autokorrektur am iPad oder die
 * Umschalttaste daraus macht („Mia“, „mia“, „MIA “). Jedes vierte Kind trägt es sauber ein; für die übrigen muss der
 * Vergleich in storage.ts (sucheAufgabenProjekt) Groß- und Kleinschreibung und Leerzeichen am Rand übergehen.
 */
export function kuerzelSchreibweise(kuerzel, nummer) {
  switch (nummer % 4) {
    case 1: return kuerzel.charAt(0) + kuerzel.slice(1).toLowerCase();
    case 2: return kuerzel.toLowerCase();
    case 3: return `${kuerzel} `;
    default: return kuerzel;
  }
}

/**
 * Wie sorgfältig ein Kind arbeitet: Die Wahrscheinlichkeit je Änderung hängt davon ab.
 * `luecke` ist die Wahrscheinlichkeit, dass die Lücke in einem Lückenprogramm gefüllt wird.
 */
const PROFILE = {
  ordentlich: { gewicht: 4, zahlen: 0.6, texte: 0.5, bilder: 0.3, loeschen: 0.05, lose: 0.05, variable: 0.15, neueVariable: 0.05, luecke: 0.95 },
  durchschnitt: { gewicht: 4, zahlen: 0.7, texte: 0.6, bilder: 0.4, loeschen: 0.15, lose: 0.25, variable: 0.2, neueVariable: 0.1, luecke: 0.6 },
  chaotisch: { gewicht: 2, zahlen: 0.8, texte: 0.6, bilder: 0.5, loeschen: 0.4, lose: 0.7, variable: 0.3, neueVariable: 0.15, luecke: 0.2 },
};

// ---------- Ein Arbeitsraum wie in der App öffnen, ändern und speichern ----------

/** Lädt ein Programm so, wie die App es nach dem Öffnen vorfindet (feste Startblöcke und Deklarationen). */
function oeffne(workspaceJson) {
  const ws = new Blockly.Workspace();
  Blockly.Events.disable();
  try {
    Blockly.serialization.workspaces.load(structuredClone(workspaceJson), ws);
    // Wie sichereStartblock in src/editor/startblock.ts: Ein Arbeitsraum ohne Startblock bekommt einen.
    let start = ws.getBlocksByType("codelia_on_start", false)[0];
    if (!start) {
      start = ws.newBlock("codelia_on_start", "kl-start");
      start.moveBy(40, 40);
    }
    start.setDeletable(false);
    start.setMovable(false);
    sichereDeklarationen(ws, start);
    aktualisiereVariablenbereich(ws, start);
  } finally {
    Blockly.Events.enable();
  }
  return ws;
}

/** Die Blockly-Bausteine erzeugen manche Kennungen zufällig; hier werden sie durch errechnete ersetzt. */
function benenneZufallsIdsUm(workspaceJson, bekannt) {
  let zaehler = 0;
  const lauf = (block) => {
    if (!block || typeof block !== "object") return;
    if (typeof block.id === "string" && !bekannt.has(block.id) && !block.id.startsWith("kl-")) block.id = `kl-r${++zaehler}`;
    for (const eingabe of Object.values(block.inputs ?? {})) { lauf(eingabe.block); lauf(eingabe.shadow); }
    lauf(block.next?.block);
  };
  workspaceJson.blocks?.blocks?.forEach(lauf);
}

function sammleIds(wert, ids = new Set()) {
  if (Array.isArray(wert)) wert.forEach((e) => sammleIds(e, ids));
  else if (wert && typeof wert === "object") {
    if (typeof wert.id === "string") ids.add(wert.id);
    Object.values(wert).forEach((e) => sammleIds(e, ids));
  }
  return ids;
}

function elternEingabe(block) {
  const eltern = block.getParent();
  if (!eltern) return ["", ""];
  const eingabe = eltern.inputList.find((i) => i.connection?.targetBlock() === block);
  return [eltern.type, eingabe?.name ?? ""];
}

function neueZahl(zufall, block) {
  const [typ, eingabe] = elternEingabe(block);
  if (typ === "codelia_wait") return zufall.wahl([10, 20, 30, 50, 100, 200, 250, 300, 500, 750, 1000, 1500, 2000]);
  if (typ === "codelia_for") return eingabe === "SCHRITT" ? zufall.ganz(1, 3) : zufall.ganz(0, 12);
  if (typ === "math_random_int") return zufall.ganz(1, 20);
  if (typ === "logic_compare") return zufall.ganz(5, 95);
  if (typ.endsWith("_change")) return zufall.ganz(1, 5);
  if (typ === "codelia_radio_group") return zufall.ganz(0, 20);
  return zufall.ganz(0, 10);
}

/** Texte, wie Kinder sie eintippen: eigener Name, Umlaute, Anführungszeichen, Leeres, Tippfehler. */
function neuerText(zufall, vorname, alt) {
  const tippfehler = () => {
    if (alt.length < 3) return `${alt}x`;
    const i = zufall.ganz(0, alt.length - 2);
    return alt.slice(0, i) + alt[i + 1] + alt[i] + alt.slice(i + 2);
  };
  return zufall.wahl([
    vorname, `Hallo ${vorname}!`, "Hallo Welt", "Moin", "Hi", `Ich bin ${vorname}`, "Gewonnen!", "Game over", "Level 2",
    "Größe", "Süße Grüße", "ja", "Nein", "12", "3,5", "   ", "", "Das ist's", 'Er sagte "Hi"', "a\\b", "HALLO", "hallo", "❤",
    "Hallo Frau Müller", tippfehler(), tippfehler(),
  ]);
}

const LOSE_BLOECKE = ["codelia_display_clear", "codelia_display_image", "codelia_wait", "text", "math_number", "controls_if", "codelia_rgb_off"];

/** Die Änderungen, die ein Kind im Editor macht. Jede meldet ihren Namen, wenn sie etwas bewirkt hat. */
function bearbeitungen(k) {
  const { ws, zufall } = k;
  const alle = () => ws.getAllBlocks(false);
  return {
    zahlen() {
      const kandidaten = alle().filter((b) => b.type === "math_number");
      if (!kandidaten.length) return null;
      for (const b of zufall.mischen(kandidaten).slice(0, zufall.ganz(1, 3))) b.setFieldValue(neueZahl(zufall, b), "NUM");
      return "zahlen";
    },
    texte() {
      const kandidaten = alle().filter((b) => b.type === "text");
      if (!kandidaten.length) return null;
      for (const b of zufall.mischen(kandidaten).slice(0, zufall.ganz(1, 2))) b.setFieldValue(neuerText(zufall, k.vorname, b.getFieldValue("TEXT") ?? ""), "TEXT");
      return "texte";
    },
    bilder() {
      const kandidaten = alle().filter((b) => b.type === "codelia_display_image");
      if (!kandidaten.length) return null;
      const block = zufall.wahl(kandidaten);
      block.setFieldValue(zufall.wahl(block.getField("IMAGE").getOptions(false))[1], "IMAGE");
      return "bilder";
    },
    loeschen() {
      // Wie im Editor: Der Startblock und seine Deklarationen lassen sich nicht löschen, Funktionen bleiben.
      const kandidaten = alle().filter((b) => !b.isShadow() && b.getParent() && b.type !== "codelia_on_start"
        && !b.type.endsWith("_declare") && b.type !== "procedures_defnoreturn");
      if (!kandidaten.length) return null;
      const block = zufall.wahl(kandidaten);
      block.dispose(Boolean(block.previousConnection));
      return "loeschen";
    },
    lose() {
      const anzahl = zufall.ganz(1, 3);
      for (let i = 0; i < anzahl; i++) {
        const typ = zufall.wahl(LOSE_BLOECKE);
        const block = ws.newBlock(typ, k.neueId());
        if (typ === "codelia_display_image") block.setFieldValue(zufall.wahl(block.getField("IMAGE").getOptions(false))[1], "IMAGE");
        if (typ === "text") block.setFieldValue(neuerText(zufall, k.vorname, ""), "TEXT");
        if (typ === "math_number") block.setFieldValue(zufall.ganz(0, 99), "NUM");
        if (typ === "codelia_wait") block.getInput("TIME").connection.setShadowState({ type: "math_number", fields: { NUM: zufall.wahl([100, 500, 1000]) } });
        block.moveBy(28 * zufall.ganz(10, 34), 28 * zufall.ganz(1, 18));
      }
      return "lose";
    },
    variable() {
      const variablen = ws.getAllVariables();
      if (!variablen.length) return null;
      const vergeben = new Set(variablen.map((v) => v.name.toLowerCase()));
      const frei = ["Score", "Punkte2", "Zähler", "meine zahl", "x", "p1", "Anzahl", "Würfelwurf", "zahl", "Zeit", "Leben", "Antwort", "Ergebnis"]
        .filter((n) => !vergeben.has(n.toLowerCase()));
      ws.renameVariableById(zufall.wahl(variablen).getId(), zufall.wahl(frei));
      return "variable";
    },
    neueVariable() {
      const start = ws.getBlocksByType("codelia_on_start", false)[0];
      if (!start) return null;
      const vergeben = new Set(ws.getAllVariables().map((v) => v.name.toLowerCase()));
      const name = zufall.wahl(["Leben", "Level", "Runde", "Highscore", "Sekunden"].filter((n) => !vergeben.has(n.toLowerCase())));
      if (!name) return null;
      const id = k.neueVariablenId();
      ws.createVariable(name, "Zahl", id);
      fuegeDeklarationHinzu(ws, start, id, "Zahl");
      const setzer = Blockly.serialization.blocks.append({
        type: "codelia_var_number_set", id: k.neueId(), fields: { VAR: { id } },
        inputs: { VALUE: { block: { type: "math_number", id: k.neueId(), fields: { NUM: zufall.ganz(1, 9) } } } },
      }, ws);
      start.nextConnection.connect(setzer.previousConnection);
      return "neueVariable";
    },
  };
}

/** Die Lücken der Lernreihe (Programme 3, 4 und 6) schließen, wie es die Aufgabe verlangt. */
function fuelleLuecken(k) {
  const { ws, zufall } = k;
  let gefuellt = false;
  const verbinde = (block, eingabe, typ, extras = {}) => {
    const ziel = block.getInput(eingabe)?.connection;
    if (!ziel || ziel.targetBlock()) return;
    const neu = Blockly.serialization.blocks.append({ type: typ, id: k.neueId(), ...extras }, ws);
    ziel.connect(neu.previousConnection);
    gefuellt = true;
  };
  for (const block of ws.getBlocksByType("controls_if", false)) {
    const zahlenVariable = ws.getAllVariables().find((v) => v.type === "Zahl");
    if (zahlenVariable) {
      verbinde(block, "DO0", "codelia_var_number_set", {
        fields: { VAR: { id: zahlenVariable.getId() } },
        inputs: { VALUE: { block: { type: "math_number", id: k.neueId(), fields: { NUM: 0 } } } },
      });
    } else {
      verbinde(block, "DO0", "codelia_display_image", { fields: { IMAGE: zufall.wahl(["HAPPY", "YES", "HEART", "SMILE"]) } });
    }
  }
  for (const block of ws.getBlocksByType("controls_ifelse", false)) {
    verbinde(block, "DO0", "codelia_display_image", { fields: { IMAGE: "SAD" } });
    verbinde(block, "ELSE", "codelia_rgb_off");
  }
  return gefuellt;
}

/** Ein Kind hat nach dem ersten Schritt aufgehört. */
function haelfteFertig(k) {
  const start = k.ws.getBlocksByType("codelia_on_start", false)[0];
  const erster = start?.getNextBlock();
  if (!erster) return false;
  const rest = erster.getNextBlock();
  if (rest) {
    rest.dispose(false);
    return true;
  }
  // Das Programm besteht nur aus einer Anweisung (meist „Wiederhole endlos“): Ihr Inhalt bleibt unfertig.
  for (const eingabe of erster.inputList) {
    const innen = eingabe.type === Blockly.inputs.inputTypes.STATEMENT ? eingabe.connection?.targetBlock() : null;
    if (!innen) continue;
    (innen.getNextBlock() ?? innen).dispose(false);
    return true;
  }
  return false;
}

/**
 * Ein Programm, das beim Ausprobieren scheitert: Der Simulator meldet einen verständlichen Fehler
 * (Division durch null, Funktion ruft sich selbst). Das Programm bleibt als Datei gültig.
 */
function macheKaputt(k) {
  const { ws } = k;
  const funktion = ws.getBlocksByType("procedures_defnoreturn", false)[0];
  if (funktion) {
    let letzter = funktion.getInputTargetBlock("STACK");
    while (letzter?.getNextBlock()) letzter = letzter.getNextBlock();
    const aufruf = Blockly.serialization.blocks.append({
      type: "procedures_callnoreturn", id: k.neueId(), extraState: { name: funktion.getFieldValue("NAME") },
    }, ws);
    if (letzter) letzter.nextConnection.connect(aufruf.previousConnection);
    else funktion.getInput("STACK").connection.connect(aufruf.previousConnection);
    return "rekursion";
  }
  const start = ws.getBlocksByType("codelia_on_start", false)[0];
  if (!start) return null;
  const zahl = (id, wert) => ({ block: { type: "math_number", id, fields: { NUM: wert } } });
  const teilen = Blockly.serialization.blocks.append({
    type: "codelia_display_number", id: k.neueId(),
    inputs: { NUM: { block: { type: "math_arithmetic", id: k.neueId(), fields: { OP: "DIVIDE" }, inputs: { A: zahl(k.neueId(), 7), B: zahl(k.neueId(), 0) } } } },
  }, ws);
  start.nextConnection.connect(teilen.previousConnection);
  return "division-durch-null";
}

// ---------- Projektnamen, wie Kinder sie vergeben ----------

function unordentlicherName(zufall, basis, schueler) {
  const art = zufall.gewichtet([
    ["gleich", 30], ["klein", 8], ["rand", 6], ["kuerzel", 10], ["standard", 10], ["kopie", 10],
    ["tippfehler", 8], ["schmuck", 7], ["nummer", 5], ["lang", 3], ["umlaute", 3],
  ]);
  switch (art) {
    case "klein": return basis.toLowerCase();
    case "rand": return `  ${basis}  `;
    case "kuerzel": return zufall.wahr(0.5) ? `${schueler.kuerzel} ${basis}` : `${basis} - ${schueler.name}`;
    case "standard": return zufall.wahl(["Mein Programm", "Projekt 1", "test", "asdf", "neu", "Unbenannt", "123"]);
    case "kopie": return zufall.wahr(0.5) ? `${basis} Kopie` : `Kopie von ${basis}`;
    case "tippfehler": return basis.length > 3 ? basis.slice(0, 2) + basis.slice(3) : `${basis}x`;
    case "schmuck": return zufall.wahl([`${basis}!!!`, `${basis} ❤`, `${basis} (fertig)`, `${basis} FERTIG`]);
    case "nummer": return `${basis} (${zufall.ganz(2, 5)})`;
    case "lang": return `${basis} - ${schueler.name} hat das in der Stunde bei Herrn Schulz gemacht und noch ein bisschen verbessert`;
    case "umlaute": return zufall.wahl(["Größe prüfen", "Würfel für Mädchen", "Süßigkeiten-Automat", "Übung äöüß"]);
    default: return basis;
  }
}

// ---------- Eine Klasse erzeugen ----------

const BASISZEIT = Date.UTC(2026, 10, 2, 8, 0, 0);
const MINUTE = 60_000;

/**
 * Baut aus einem Ausgangsprojekt (Lernreihe, Lehreraufgabe oder leeres Programm) das Projekt
 * eines Kindes: Änderungen anwenden, wie die App speichern, Kennungen errechnen.
 */
function baueProjekt(optionen) {
  const { zufall, schueler, profil, ausgang, art: gewuenscht, zeit } = optionen;
  const bekannt = sammleIds(ausgang.workspace);
  const ws = oeffne(ausgang.workspace);
  let blockZaehler = 0;
  let variablenZaehler = 0;
  const k = {
    ws, zufall, vorname: schueler.name,
    neueId: () => `kl-b${++blockZaehler}`,
    neueVariablenId: () => `kl-v${++variablenZaehler}`,
  };
  const angewandt = [];
  let art = "unveraendert";
  // Ereignisse braucht hier niemand; ohne sie bleibt die Erzeugung schnell und ohne nachlaufende Zeitgeber.
  Blockly.Events.disable();
  try {
    const aktionen = bearbeitungen(k);
    const hatLuecke = Boolean(ausgang.luecke);
    if (gewuenscht === "halbfertig") {
      if (haelfteFertig(k)) { angewandt.push("halbfertig"); art = "halbfertig"; }
    } else if (gewuenscht === "kaputt") {
      const was = macheKaputt(k);
      if (was) { angewandt.push(was); art = "kaputt"; }
    } else {
      const p = PROFILE[profil];
      for (const name of ["zahlen", "texte", "bilder", "loeschen", "lose", "variable", "neueVariable"]) {
        if (zufall.wahr(p[name]) && aktionen[name]()) angewandt.push(name);
      }
      if (hatLuecke) {
        if (zufall.wahr(p.luecke) && fuelleLuecken(k)) { angewandt.push("luecke-gefuellt"); art = "fertig"; }
        else art = "luecke";
      } else if (angewandt.length) art = "fertig";
    }
    if (art === "unveraendert" && angewandt.length) art = "fertig";
    // Wie die App beim Speichern: lose Blöcke werden ausgegraut markiert.
    updateOrphanBlocks(ws);
    const start = ws.getBlocksByType("codelia_on_start", false)[0];
    if (start && start.getRelativeToSurfaceXY().x === 0) start.moveBy(28 * zufall.ganz(1, 4), 28 * zufall.ganz(1, 3));
    const workspace = Blockly.serialization.workspaces.save(ws);
    benenneZufallsIdsUm(workspace, bekannt);
    const hatStart = ws.getBlocksByType("codelia_on_start", false).length === 1;
    return { workspace, angewandt, art, hatStart, zeit };
  } finally {
    Blockly.Events.enable();
    ws.dispose();
  }
}

function projektAusAusgang(ausgang, ergebnis, id, name, zeit, kuerzelAlsEingetragen) {
  const aufgabe = ausgang.aufgabe ? { ...structuredClone(ausgang.aufgabe), ...(kuerzelAlsEingetragen ? { fuer: kuerzelAlsEingetragen } : {}) } : undefined;
  return {
    id,
    name,
    formatVersion: FORMAT_VERSION,
    workspace: ergebnis.workspace,
    geaendertAm: new Date(zeit).toISOString(),
    ...projektBereiche(ergebnis.workspace, aufgabe ?? ausgang),
    ...(ausgang.stufe ? { stufe: ausgang.stufe } : {}),
    ...(aufgabe ? { aufgabe } : {}),
  };
}

/** Ausgangspunkte: die Lernreihe, ein leeres Programm und (auf Wunsch) Lehreraufgaben. */
function ausgaenge(aufgaben) {
  const reihe = lernreihe.map((beispiel) => {
    const aufgabe = aufgabeAusBeispiel(beispiel);
    return { programm: beispiel.id, basisName: aufgabe.titel, workspace: beispiel.workspace, aufgabe, stufe: beispiel.stufe, luecke: Boolean(beispiel.reihe?.luecke) };
  });
  const frei = { programm: "frei", basisName: "Mein Programm", workspace: defaultProgram, stufe: "standard", luecke: false };
  const lehrer = aufgaben.map((aufgabe) => ({ programm: `aufgabe:${aufgabe.id}`, basisName: aufgabe.titel, workspace: aufgabe.start, aufgabe, stufe: aufgabe.stufe, luecke: false }));
  return { reihe, frei, lehrer };
}

/**
 * Erzeugt eine Klasse.
 *
 * @param {object} optionen
 * @param {number} [optionen.schueler=25]
 * @param {number} [optionen.seed=7]
 * @param {object[]} [optionen.aufgaben] Gelesene Lehreraufgaben (AufgabenInfo) zusätzlich zur Lernreihe.
 * @param {number} [optionen.projekteGesamt] Höchstzahl aller Projekte; das letzte Kind bekommt ggf. weniger.
 */
export function erzeugeKlasse(optionen = {}) {
  bereiteBlocklyVor();
  const { schueler: anzahl = 25, seed = 7, aufgaben = [], projekteGesamt = Infinity } = optionen;
  const quellen = ausgaenge(aufgaben);
  const kinder = [];
  const projekte = [];

  for (let nummer = 0; nummer < anzahl && projekte.length < projekteGesamt; nummer++) {
    const zufall = Zufall.fuer(seed, "schueler", nummer);
    const kind = { name: VORNAMEN[nummer % VORNAMEN.length], kuerzel: kuerzelFuer(nummer), projekte: [] };
    kind.kuerzelEingetragen = kuerzelSchreibweise(kind.kuerzel, nummer);
    kind.profil = zufall.gewichtet(Object.entries(PROFILE).map(([name, p]) => [name, p.gewicht]));
    // Stets ein paar Kinder mit kaputtem Programm und mit doppelter Aufgabe, unabhängig vom Startwert.
    kind.kaputt = nummer % 9 === 4;
    kind.zweimal = nummer % 8 === 2;

    // Wer weiter ist, hat die späteren Programme der Lernreihe.
    const stand = Math.min(10, Math.floor(zufall.naechste() ** 1.5 * 11));
    const wie = zufall.gewichtet([[1, 3], [2, 4], [3, 3], [4, 1]]);
    const gewaehlt = [];
    for (let i = 0; i < wie && stand - i >= 0; i++) gewaehlt.push(quellen.reihe[stand - i]);
    if (gewaehlt.length < 4 && zufall.wahr(0.2)) gewaehlt.push(quellen.frei);
    if (quellen.lehrer.length && zufall.wahr(0.3)) gewaehlt[gewaehlt.length - 1 || 0] = zufall.wahl(quellen.lehrer);
    // Jedes zweite Kind mit kaputtem Programm hat die Funktion aus Programm 11: Dort läuft eine Funktion in sich selbst.
    if (kind.kaputt && Math.floor(nummer / 9) % 2 === 1) gewaehlt[Math.min(1, gewaehlt.length - 1)] = quellen.reihe[10];
    if (kind.zweimal) {
      const mitAufgabe = gewaehlt.find((a) => a.aufgabe);
      if (mitAufgabe && gewaehlt.length < 4) gewaehlt.push({ ...mitAufgabe, doppelt: true });
      else if (mitAufgabe) gewaehlt[gewaehlt.length - 1] = { ...mitAufgabe, doppelt: true };
    }

    gewaehlt.forEach((ausgang, laufend) => {
      if (projekte.length >= projekteGesamt) return;
      const strom = Zufall.fuer(seed, "projekt", nummer, laufend);
      let art;
      if (kind.kaputt) {
        art = gewaehlt.length === 1 ? strom.wahl(["halbfertig", "kaputt"]) : laufend === 0 ? "halbfertig" : laufend === 1 ? "kaputt" : undefined;
      }
      // Neuere Programme zuletzt: die späteren Nummern sind die jüngeren Änderungen.
      const zeit = BASISZEIT + (nummer * 13 + (gewaehlt.length - laufend) * 5 + strom.ganz(0, 4)) * MINUTE;
      const ergebnis = baueProjekt({ zufall: strom, schueler: kind, profil: kind.profil, ausgang, art, zeit });
      const basisName = ausgang.doppelt ? `${ausgang.basisName} Kopie` : ausgang.basisName;
      const name = ausgang.doppelt ? basisName : unordentlicherName(strom, basisName, kind);
      const projekt = projektAusAusgang(ausgang, ergebnis, strom.uuid(), name, zeit, kind.kuerzelEingetragen);
      const eintrag = {
        id: projekt.id, name, programm: ausgang.programm, art: ergebnis.art, bearbeitungen: ergebnis.angewandt,
        aufgabeId: projekt.aufgabe?.id ?? null, hatStart: ergebnis.hatStart,
        // Diese Projekte scheitern beim Ausprobieren mit einer verständlichen Fehlermeldung.
        erwarteSimFehler: ergebnis.art === "kaputt",
        schraenktEin: Boolean(projekt.aufgabe && (projekt.aufgabe.kategorien !== undefined || projekt.aufgabe.bloecke !== undefined)),
      };
      kind.projekte.push(eintrag);
      projekte.push({ projekt, kind, eintrag });
    });
    kinder.push(kind);
  }

  // Wie die App beim Sichern: jüngste Projekte zuerst, jedes mit seiner Schreibnummer.
  const geordnet = [...projekte].sort((a, b) => b.projekt.geaendertAm.localeCompare(a.projekt.geaendertAm));
  const mitNummer = geordnet.map(({ projekt }, i) => ({ ...projekt, rev: 1 + ((i * 7) % 40) }));
  const meta = { seed, schueler: kinder.map((kind) => ({ name: kind.name, kuerzel: kind.kuerzel, kuerzelEingetragen: kind.kuerzelEingetragen, profil: kind.profil, projekte: kind.projekte })) };
  return {
    seed,
    schueler: meta.schueler,
    projekte: mitNummer,
    sammlung: {
      typ: "codelia-projektsammlung",
      formatVersion: FORMAT_VERSION,
      erstelltAm: new Date(BASISZEIT + 6 * 60 * MINUTE).toISOString(),
      projekte: mitNummer,
      // Gehört nicht zum Dateiformat; der Import ignoriert es. Hilft Tests, Kinder und Projekte zuzuordnen.
      _klasse: meta,
    },
  };
}

// ---------- Ausgaben ----------

/** Alles, was ein Kind als eigene Dateien ablegen würde: je Projekt eine Datei mit Kürzel im Namen. */
export function einzeldateien(klasse) {
  const vergeben = new Set();
  const dateien = [];
  for (const kind of klasse.schueler) {
    for (const eintrag of kind.projekte) {
      const projekt = klasse.projekte.find((p) => p.id === eintrag.id);
      const { rev, ...ohneNummer } = projekt; // eine exportierte Datei trägt keine Schreibnummer
      void rev;
      let dateiname = dateinameFuer(projekt.name, kind.kuerzel);
      // Wie der Browser: Derselbe Name im selben Ordner bekommt „ (1)“ vor die letzte Endung.
      for (let n = 1; vergeben.has(dateiname.toLowerCase()); n++) dateiname = dateinameFuer(projekt.name, kind.kuerzel).replace(/\.json$/, ` (${n}).json`);
      vergeben.add(dateiname.toLowerCase());
      dateien.push({ dateiname, kuerzel: kind.kuerzel, projektId: projekt.id, inhalt: JSON.stringify(ohneNummer, null, 2) });
    }
  }
  return dateien;
}

/**
 * Die localStorage-Einträge, die ein Browser nach der Arbeit der Kinder hätte. Das Format
 * entspricht tests/e2e/helfer.ts (startApp mit `speicher`) und page.addInitScript.
 * Mit `kuerzel` nur die Projekte dieses Kindes, sonst alle (ein gemeinsam benutztes Gerät).
 */
export function speicherEintraege(klasse, { kuerzel } = {}) {
  const ids = kuerzel ? new Set(klasse.schueler.filter((s) => s.kuerzel === kuerzel).flatMap((s) => s.projekte.map((p) => p.id))) : null;
  const eintraege = {};
  let neuestes = null;
  for (const projekt of klasse.projekte) {
    if (ids && !ids.has(projekt.id)) continue;
    eintraege[`codelia.projekt.${projekt.id}`] = JSON.stringify(projekt);
    if (!neuestes) neuestes = projekt; // die Projekte sind nach Änderungszeit sortiert
  }
  if (neuestes) eintraege["codelia.aktuell"] = neuestes.id;
  if (kuerzel) eintraege["codelia.kuerzel"] = kuerzel;
  return eintraege;
}

/**
 * Liest die Lehreraufgaben aus tests/fixtures/aufgaben, die erwartungsgemäß importierbar sind und
 * eine feste Kennung haben (ohne Kennung bekäme jede Erzeugung eine andere).
 */
export function liesFixtureAufgaben(wurzel = process.cwd()) {
  bereiteBlocklyVor(); // liesAufgabeDatei prüft das Startprogramm gegen die registrierten Blöcke
  const erwartung = JSON.parse(readFileSync(join(wurzel, "tests/fixtures/erwartung.json"), "utf8"));
  // Dateien mit einem bekannten Befund (leerer Werkzeugkasten, fehlende Kennung …) bevölkern keine Klasse.
  const gueltig = erwartung.filter((e) => e.datei.startsWith("aufgaben/") && e.importierbar && !e.befund);
  const aufgaben = [];
  for (const eintrag of gueltig) {
    const pfad = join(wurzel, "tests/fixtures", eintrag.datei);
    if (!existsSync(pfad)) continue;
    const roh = JSON.parse(readFileSync(pfad, "utf8"));
    if (typeof roh.id !== "string") continue;
    aufgaben.push(liesAufgabeDatei(roh));
  }
  return aufgaben;
}

