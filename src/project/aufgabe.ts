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
import { projektBereiche, type ProjektBereiche } from "./areas";
import { ladeDateiHerunter } from "./download";
import { FORMAT_VERSION, neueId, type Projekt } from "./storage";
import { pruefeArbeitsraum, type PruefOptionen } from "./workspace";

export const AUFGABE_DATEIENDUNG = ".codelia-aufgabe.json";
export const AUFGABE_TYP = "codelia-aufgabe";
const AUFGABE_FORMAT = 1;

/** Grenzen, damit eine kaputte oder riesige Datei die Oberfläche nicht sprengt. */
const MAX_TITEL = 100;
const MAX_TEXT = 600;
const MAX_SCHRITTE = 20;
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
  const bloecke = stringListe(roh.bloecke, "bloecke", undefined, /^[A-Za-z0-9_]+$/);
  const erweiterungen = stringListe(roh.erweiterungen, "erweiterungen", new Set(Object.keys(ERWEITERUNGEN))) as ErweiterungId[] | undefined;
  const zusatzbereiche = stringListe(roh.zusatzbereiche, "zusatzbereiche", new Set(Object.keys(ZUSATZBEREICHE))) as ZusatzbereichId[] | undefined;

  const id = kurzerText(roh.id, "Kennung", 80) ?? neueId();
  const info: AufgabenInfo = {
    id,
    titel,
    schritte,
    start: pruefeArbeitsraum(roh.workspace, optionen),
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
export function projektAusAufgabe(info: AufgabenInfo): Projekt {
  return {
    id: neueId(),
    formatVersion: FORMAT_VERSION,
    name: info.titel,
    workspace: info.start,
    ...projektBereiche(info.start, { erweiterungen: info.erweiterungen, zusatzbereiche: info.zusatzbereiche }),
    ...(info.stufe ? { stufe: info.stufe } : {}),
    aufgabe: info,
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

export function speichereAufgabeAlsDatei(entwurf: AufgabenEntwurf, workspace: object, bereiche: ProjektBereiche): void {
  ladeDateiHerunter(aufgabeAlsText(entwurf, workspace, bereiche), aufgabeDateiname(entwurf.titel));
}
