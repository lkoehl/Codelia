// Aufgaben für den Unterricht: Eine Lehrkraft legt ein Startprogramm, einen Text und
// auf Wunsch eine Einschränkung des Werkzeugkastens fest und gibt das als Datei
// (.codelia-aufgabe.json) weiter. Schülerinnen und Schüler öffnen die Datei und
// bekommen ein eigenes Projekt mit Aufgabenkarte; „Zurücksetzen“ stellt das
// Startprogramm wieder her.
//
// Die Einschränkung ist eine Hilfe für den Unterricht, kein Schutz: Alles läuft im
// Browser, und wer will, kann ein anderes Projekt öffnen.
import {
  ERWEITERUNGEN,
  ZUSATZBEREICHE,
  bereichsnamen,
  istStufe,
  type ErweiterungId,
  type Stufe,
  type ZusatzbereichId,
} from "../blocks/toolbox";
import * as Blockly from "blockly";
import { projektBereiche, type ProjektBereiche } from "./areas";
import { ladeDateiHerunter } from "./download";
import { FORMAT_VERSION, neueId, type Projekt } from "./storage";
import { pruefeArbeitsraum, type PruefOptionen } from "./workspace";

export const AUFGABE_DATEIENDUNG = ".codelia-aufgabe.json";
export const AUFGABE_TYP = "codelia-aufgabe";
const AUFGABE_FORMAT = 1;

/** Grenzen, damit eine kaputte oder riesige Datei die Oberfläche nicht sprengt. */
export const MAX_TITEL = 100;
export const MAX_TEXT = 600;
export const MAX_SCHRITTE = 20;
const MAX_BLOECKE = 300;

export interface AufgabenInfo {
  /** Stabile Kennung: Dieselbe Aufgabe wird nicht doppelt angelegt. */
  id: string;
  titel: string;
  /** Ein Satz: Was sollst du nach der Aufgabe können? */
  ziel?: string;
  /** Die Schritte, die bearbeitet werden. */
  schritte: string[];
  /** Zusatzaufgabe für alle, die früher fertig sind. */
  zusatz?: string;
  /** Das Startprogramm (Blockly-Arbeitsraum); „Zurücksetzen“ lädt es neu. */
  start: object;
  stufe?: Stufe;
  /** Erlaubte Bereiche des Werkzeugkastens. Ohne Angabe: keine Einschränkung. */
  kategorien?: string[];
  /** Einzeln erlaubte Blöcke zusätzlich zu den Bereichen. */
  bloecke?: string[];
  erweiterungen?: ErweiterungId[];
  zusatzbereiche?: ZusatzbereichId[];
  /**
   * Prüfsumme des Inhalts. Dieselbe Kennung mit anderer Prüfsumme ist eine andere Fassung der Aufgabe
   * (die Lehrkraft hat die Datei geändert, ohne die Kennung zu ändern).
   */
  fassung?: string;
  /** Kürzel dessen, der die Aufgabe geöffnet hat: Auf gemeinsam benutzten Geräten findet jedes Kind seine eigene wieder. */
  fuer?: string;
  /** Aus der Lernreihe von Codelia: Karte und Startprogramm folgen der App, der Stand des Kindes bleibt. */
  eingebaut?: boolean;
}

/** Was eine Lehrkraft beim Erstellen einer Aufgabe eingibt. */
export interface AufgabenEntwurf {
  titel: string;
  ziel?: string;
  schritte: string[];
  zusatz?: string;
  stufe?: Stufe;
  kategorien?: string[];
  bloecke?: string[];
}

export function istAufgabeDatei(wert: unknown): boolean {
  return !!wert && typeof wert === "object" && (wert as { typ?: unknown }).typ === AUFGABE_TYP;
}

/** Hat die Aufgabe den Werkzeugkasten eingeschränkt? */
export function schraenktEin(aufgabe: Pick<AufgabenInfo, "kategorien" | "bloecke"> | null | undefined): boolean {
  return !!aufgabe && (aufgabe.kategorien !== undefined || aufgabe.bloecke !== undefined);
}

/** Kurze Prüfsumme (cyrb53) für „ist das noch dieselbe Aufgabe?“; kein Schutz gegen Absicht. */
export function pruefsumme(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const zeichen = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ zeichen, 2654435761);
    h2 = Math.imul(h2 ^ zeichen, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function kurzerText(wert: unknown, name: string, max: number): string | undefined {
  if (wert === undefined || wert === null || wert === "") return undefined;
  if (typeof wert !== "string") throw new Error(`In der Aufgabe ist „${name}“ kein Text.`);
  const text = wert.trim();
  if (text.length > max) throw new Error(`In der Aufgabe ist „${name}“ zu lang (höchstens ${max} Zeichen).`);
  return text || undefined;
}

/**
 * Liest eine Aufgabendatei und prüft sie. Das Startprogramm läuft durch dieselbe
 * Prüfung wie jeder Import. Wirft mit erklärendem Text, wenn etwas nicht passt.
 */
export function liesAufgabeDatei(wert: unknown, optionen: PruefOptionen = {}): AufgabenInfo {
  const roh = wert as Record<string, unknown> | null;
  if (!roh || roh.typ !== AUFGABE_TYP) throw new Error("Diese Datei ist keine Codelia-Aufgabe.");
  if (roh.formatVersion !== AUFGABE_FORMAT) {
    if (roh.formatVersion !== undefined && typeof roh.formatVersion !== "number") {
      throw new Error("Die Formatangabe in dieser Aufgabe ist beschädigt (sie muss eine Zahl sein).");
    }
    throw new Error(`Diese Aufgabe stammt aus einer anderen Fassung von Codelia (Format ${String(roh.formatVersion ?? "unbekannt")}) und lässt sich nicht öffnen.`);
  }
  const titel = kurzerText(roh.titel, "Titel", MAX_TITEL);
  if (!titel) throw new Error("Die Aufgabe hat keinen Titel.");
  if (!Array.isArray(roh.schritte) || roh.schritte.length > MAX_SCHRITTE) {
    throw new Error(`In der Aufgabe fehlen die Schritte, oder es sind mehr als ${MAX_SCHRITTE}.`);
  }
  const schritte = roh.schritte.map((s) => kurzerText(s, "Schritt", MAX_TEXT)).filter((s): s is string => !!s);
  if (roh.stufe !== undefined && !istStufe(roh.stufe)) throw new Error("In der Aufgabe steht eine unbekannte Stufe.");

  const stringListe = (w: unknown, name: string, erlaubt?: ReadonlySet<string>, muster?: RegExp): string[] | undefined => {
    if (w === undefined || w === null) return undefined;
    if (!Array.isArray(w) || w.length > MAX_BLOECKE) throw new Error(`In der Aufgabe ist „${name}“ keine brauchbare Liste.`);
    const text = w.filter((e): e is string => typeof e === "string" && e.length <= 80);
    return text.filter((e) => (erlaubt ? erlaubt.has(e) : muster ? muster.test(e) : true));
  };
  const kategorien = stringListe(roh.kategorien, "kategorien", new Set(bereichsnamen()));
  // Nur Blöcke, die es gibt: Ein Tippfehler im Namen soll nicht still einen leeren Werkzeugkasten ergeben.
  const bloecke = stringListe(roh.bloecke, "bloecke", undefined, /^[A-Za-z0-9_]+$/)?.filter((name) => Object.hasOwn(Blockly.Blocks, name));
  const erweiterungen = stringListe(roh.erweiterungen, "erweiterungen", new Set(Object.keys(ERWEITERUNGEN))) as ErweiterungId[] | undefined;
  const zusatzbereiche = stringListe(roh.zusatzbereiche, "zusatzbereiche", new Set(Object.keys(ZUSATZBEREICHE))) as ZusatzbereichId[] | undefined;
  // Eine Einschränkung, von der nichts übrig bleibt, ließe einen leeren Werkzeugkasten zurück,
  // den auch „Zurücksetzen“ nicht retten kann. Dann lieber ablehnen und sagen, woran es liegt.
  const eingetragen = (w: unknown) => (Array.isArray(w) ? w.length : 0);
  if (eingetragen(roh.kategorien) > 0 && kategorien?.length === 0 && !bloecke?.length) {
    throw new Error("In der Aufgabe stehen Bereiche, die diese Fassung von Codelia nicht kennt. Lade die Seite neu oder bitte um eine aktuelle Aufgabendatei.");
  }
  if (eingetragen(roh.bloecke) > 0 && bloecke?.length === 0 && !kategorien?.length) {
    throw new Error("In der Aufgabe stehen Blöcke, die Codelia nicht kennt.");
  }
  if ((kategorien !== undefined || bloecke !== undefined) && !kategorien?.length && !bloecke?.length) {
    throw new Error("Die Aufgabe erlaubt keinen einzigen Block. Erlaube mindestens einen Bereich.");
  }

  // Erst prüfen, dann die Prüfsumme bilden: Eine sehr lange Blockreihe sprengt schon in JSON.stringify den Stapel
  // (englisch: „Maximum call stack size exceeded“), und pruefeArbeitsraum weiß, das auf Deutsch zu sagen.
  const start = pruefeArbeitsraum(roh.workspace, optionen);
  // Die Prüfsumme geht vom Inhalt aus, wie er in der Datei steht (Blöcke ohne Kennung bekommen beim Prüfen eine zufällige).
  const fassung = pruefsumme(JSON.stringify([roh.titel, roh.ziel, roh.schritte, roh.zusatz, roh.stufe, roh.kategorien, roh.bloecke, roh.erweiterungen, roh.zusatzbereiche, roh.workspace]));
  // Ohne Kennung entsteht sie aus dem Inhalt: Dieselbe Datei ist beim zweiten Öffnen dieselbe Aufgabe, nicht noch eine.
  const id = kurzerText(roh.id, "Kennung", 80) ?? `h-${fassung}`;
  const info: AufgabenInfo = {
    id,
    titel,
    schritte,
    start,
    fassung,
  };
  const ziel = kurzerText(roh.ziel, "Ziel", MAX_TEXT);
  const zusatz = kurzerText(roh.zusatz, "Zusatzaufgabe", MAX_TEXT);
  if (ziel) info.ziel = ziel;
  if (zusatz) info.zusatz = zusatz;
  if (istStufe(roh.stufe)) info.stufe = roh.stufe;
  if (kategorien) info.kategorien = kategorien;
  if (bloecke) info.bloecke = bloecke;
  if (erweiterungen?.length) info.erweiterungen = erweiterungen;
  if (zusatzbereiche?.length) info.zusatzbereiche = zusatzbereiche;
  return info;
}

/** Aus einer gelesenen Aufgabe wird ein eigenes Schülerprojekt. */
export function projektAusAufgabe(info: AufgabenInfo, fuer = ""): Projekt {
  return {
    id: neueId(),
    formatVersion: FORMAT_VERSION,
    name: info.titel,
    workspace: info.start,
    ...projektBereiche(info.start, { erweiterungen: info.erweiterungen, zusatzbereiche: info.zusatzbereiche }),
    ...(info.stufe ? { stufe: info.stufe } : {}),
    aufgabe: fuer ? { ...info, fuer } : info,
    geaendertAm: new Date().toISOString(),
  };
}

/** Der Inhalt einer Aufgabendatei aus dem Entwurf der Lehrkraft und dem offenen Programm. */
export function aufgabeAlsText(entwurf: AufgabenEntwurf, workspace: object, bereiche: ProjektBereiche, id = neueId()): string {
  return JSON.stringify({
    typ: AUFGABE_TYP,
    formatVersion: AUFGABE_FORMAT,
    id,
    titel: entwurf.titel.trim(),
    ...(entwurf.ziel?.trim() ? { ziel: entwurf.ziel.trim() } : {}),
    schritte: entwurf.schritte.map((s) => s.trim()).filter(Boolean),
    ...(entwurf.zusatz?.trim() ? { zusatz: entwurf.zusatz.trim() } : {}),
    ...(entwurf.stufe ? { stufe: entwurf.stufe } : {}),
    ...(entwurf.kategorien ? { kategorien: entwurf.kategorien } : {}),
    ...(entwurf.bloecke?.length ? { bloecke: entwurf.bloecke } : {}),
    ...(bereiche.erweiterungen.length ? { erweiterungen: bereiche.erweiterungen } : {}),
    ...(bereiche.zusatzbereiche.length ? { zusatzbereiche: bereiche.zusatzbereiche } : {}),
    workspace,
  }, null, 2);
}

export function aufgabeDateiname(titel: string): string {
  const sauber = titel.trim().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "");
  return (sauber || "aufgabe") + AUFGABE_DATEIENDUNG;
}

/**
 * Prüft den Entwurf, bevor eine Datei daraus wird: Was hier durchgeht, lässt sich auch wieder öffnen.
 * Gibt eine Meldung für die Lehrkraft zurück oder null, wenn alles passt.
 */
export function pruefeEntwurf(entwurf: AufgabenEntwurf): string | null {
  const grenze = (text: string | undefined, name: string) =>
    (text?.trim().length ?? 0) > MAX_TEXT ? `„${name}“ ist zu lang (höchstens ${MAX_TEXT} Zeichen).` : null;
  if (!entwurf.titel.trim()) return "Gib der Aufgabe einen Titel.";
  if (entwurf.titel.trim().length > MAX_TITEL) return `Der Titel ist zu lang (höchstens ${MAX_TITEL} Zeichen).`;
  const schritte = entwurf.schritte.map((s) => s.trim()).filter(Boolean);
  if (!schritte.length) return "Schreibe mindestens einen Schritt, eine pro Zeile.";
  if (schritte.length > MAX_SCHRITTE) return `Es sind höchstens ${MAX_SCHRITTE} Schritte möglich (jetzt ${schritte.length}).`;
  const langerSchritt = schritte.findIndex((s) => s.length > MAX_TEXT);
  if (langerSchritt >= 0) return `Schritt ${langerSchritt + 1} ist zu lang (höchstens ${MAX_TEXT} Zeichen). Teile ihn in zwei Schritte.`;
  return grenze(entwurf.ziel, "Ziel") ?? grenze(entwurf.zusatz, "Zusatzaufgabe");
}

/** Schreibt die Aufgabendatei. Wirft, wenn die Datei sich nicht wieder öffnen ließe (dann wird nichts gespeichert). */
export function speichereAufgabeAlsDatei(entwurf: AufgabenEntwurf, workspace: object, bereiche: ProjektBereiche): void {
  const meldung = pruefeEntwurf(entwurf);
  if (meldung) throw new Error(meldung);
  const text = aufgabeAlsText(entwurf, workspace, bereiche);
  // Probe: Was die Klasse später öffnet, muss auch die Lehrkraft jetzt öffnen können.
  try {
    liesAufgabeDatei(JSON.parse(text));
  } catch (fehler) {
    throw new Error(`Diese Aufgabe lässt sich nicht speichern. ${fehler instanceof Error ? fehler.message : ""}`.trim());
  }
  ladeDateiHerunter(text, aufgabeDateiname(entwurf.titel));
}
