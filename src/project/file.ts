// Projekte als Datei weitergeben — der einzige Weg, etwas von einem Gerät auf
// ein anderes zu bekommen, solange es bewusst keine Cloud gibt.
import {
  FORMAT_VERSION,
  neueId,
  type Projekt,
} from "./storage";
import { projektBereiche } from "./areas";
import { pruefeArbeitsraum, UnbekannteBloeckeFehler, type PruefOptionen } from "./workspace";
import { ladeDateiHerunter } from "./download";
import { merkeSicherung } from "./sicherung";
import { istStufe } from "../blocks/toolbox";
import { AUFGABE_TYP, istAufgabeDatei, liesAufgabeDatei, projektAusAufgabe, type AufgabenInfo } from "./aufgabe";
import { kannMigrieren, migriereAufNeueste } from "./migrationen";

export const DATEIENDUNG = ".codelia.json";
export const SAMMLUNG_DATEIENDUNG = ".codelia-sammlung.json";
const SAMMLUNG_FORMAT = "codelia-projektsammlung";

/** Macht aus einem Projektnamen einen brauchbaren Dateinamen. */
export function dateinameFuer(name: string, kuerzel = ""): string {
  const vorne = bereinigeFuerDateiname(kuerzel);
  // Dateisysteme lehnen Namen über 255 Byte ab; Umlaute zählen doppelt. 60 Zeichen bleiben weit darunter.
  const mitte = bereinigeFuerDateiname(name).slice(0, 60).replace(/-+$/g, "");
  return (vorne ? `${vorne}-` : "") + (mitte || "projekt") + DATEIENDUNG;
}

function bereinigeFuerDateiname(text: string): string {
  return text
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

/** Der Dateiname einer Sicherung: Mit dem Kürzel der Schülerin oder des Schülers, damit 25 Sicherungen in einem Ordner nicht gleich heißen. */
export function sammlungsDateiname(kuerzel = ""): string {
  const vorne = bereinigeFuerDateiname(kuerzel).slice(0, 20);
  return (vorne ? `${vorne}-` : "") + `codelia-sicherung${SAMMLUNG_DATEIENDUNG}`;
}

export function exportiereProjekt(projekt: Projekt, kuerzel = ""): void {
  ladeDateiHerunter(JSON.stringify(projekt, null, 2), dateinameFuer(projekt.name, kuerzel));
  merkeSicherung();
}

/** Sichert alle lokalen Projekte in einer einzigen, portablen Datei. */
export function exportiereProjektsammlung(projekte: readonly Projekt[], kuerzel = ""): void {
  const inhalt = {
    typ: SAMMLUNG_FORMAT,
    formatVersion: FORMAT_VERSION,
    erstelltAm: new Date().toISOString(),
    projekte,
  };
  ladeDateiHerunter(JSON.stringify(inhalt, null, 2), sammlungsDateiname(kuerzel));
  merkeSicherung();
}

/**
 * Liest eine zuvor exportierte Datei.
 *
 * Das Ergebnis behält die id aus der Datei, damit dasselbe Projekt nicht bei
 * jedem Öffnen eine neue Kopie wird. Gibt es die id hier schon, entscheidet
 * der Aufrufer zwischen Ersetzen und Kopie.
 *
 * Wirft mit erklärendem Text, wenn die Datei nicht passt.
 */
export async function importiereProjekt(datei: File, optionen: PruefOptionen = {}): Promise<Projekt> {
  return (await importiereDatei(datei, optionen)).projekt;
}

/**
 * Wie importiereProjekt, sagt aber zusätzlich, ob es eine Aufgabendatei der
 * Lehrkraft war. Aus ihr entsteht ein neues Projekt; ein gesichertes
 * Schülerprojekt mit Aufgabe behält dagegen seine Kennung.
 */
export async function importiereDatei(
  datei: File,
  optionen: PruefOptionen = {},
): Promise<{ projekt: Projekt; ausAufgabendatei: boolean }> {
  const wert = await liesJson(datei);
  // Eine Aufgabendatei der Lehrkraft wird zu einem neuen Projekt mit Aufgabenkarte.
  if (istAufgabeDatei(wert)) {
    return { projekt: projektAusAufgabe(liesAufgabeDatei(wert, optionen)), ausAufgabendatei: true };
  }
  if ((wert as { typ?: unknown } | null)?.typ === SAMMLUNG_FORMAT) {
    throw new Error("Das ist eine Projektsicherung mit mehreren Projekten. Öffne sie im Fenster „Projekte“ mit „Sicherung wiederherstellen“.");
  }
  return { projekt: projektAusWert(wert, true, optionen), ausAufgabendatei: false };
}

/**
 * Liest eine vollständige Sicherung. Erst wenn jedes Projekt geprüft wurde,
 * gibt die Funktion etwas zurück; damit entsteht nie eine halbe Wiederherstellung.
 */
export async function importiereProjektsammlung(datei: File): Promise<Projekt[]> {
  const wert = await liesJson(datei);
  const sammlung = wert as {
    typ?: unknown;
    formatVersion?: unknown;
    projekte?: unknown;
  } | null;
  if (
    !sammlung ||
    sammlung.typ !== SAMMLUNG_FORMAT ||
    !kannMigrieren(sammlung.formatVersion) || sammlung.formatVersion < 3 ||
    !Array.isArray(sammlung.projekte)
  ) {
    const andereFassung = sammlung?.typ === SAMMLUNG_FORMAT && sammlung.formatVersion !== undefined &&
      (!kannMigrieren(sammlung.formatVersion) || sammlung.formatVersion < 3);
    if (andereFassung) {
      throw new Error(`Diese Projektsicherung stammt aus einer anderen Fassung von Codelia (Format ${String(sammlung?.formatVersion)}) und lässt sich nicht öffnen.`);
    }
    throw new Error("Diese Datei ist keine Codelia-Projektsicherung.");
  }
  if (sammlung.projekte.length === 0) {
    throw new Error("In dieser Projektsicherung sind keine Projekte enthalten.");
  }
  return sammlung.projekte.map((p, index) => {
    try {
      return projektAusWert(p);
    } catch (fehler) {
      // Bei 25 Projekten in einer Datei muss die Meldung sagen, welches gemeint ist.
      if (fehler instanceof UnbekannteBloeckeFehler || !(fehler instanceof Error)) throw fehler;
      const name = (p as { name?: unknown } | null)?.name;
      const wer = typeof name === "string" && name.trim() ? `„${name.trim().slice(0, 40)}“` : `Nr. ${index + 1}`;
      throw new Error(`Projekt ${wer} in der Sicherung: ${fehler.message}`);
    }
  });
}

async function liesJson(datei: File): Promise<unknown> {
  if (datei.size > 5 * 1024 * 1024) throw new Error("Diese Projektdatei ist zu groß (höchstens 5 MB).");
  try {
    return JSON.parse(await datei.text());
  } catch {
    throw new Error("Diese Datei lässt sich nicht lesen. Passt sie zu Codelia?");
  }
}

/** Sammlungen bekommen frische ids: Eine Wiederherstellung soll nie still etwas überschreiben. */
function projektAusWert(wert: unknown, behalteId = false, optionen: PruefOptionen = {}): Projekt {
  const p = wert as Partial<Projekt> | null;
  if (!p || !p.workspace || typeof p.name !== "string") {
    throw new Error("In dieser Datei steckt kein Codelia-Projekt.");
  }
  const aktuell = migriereAufNeueste(p);
  if (!aktuell) {
    throw new Error(
      `Diese Datei stammt aus einer anderen Fassung von Codelia (Format ${
        p.formatVersion ?? "unbekannt"
      }, erwartet ${FORMAT_VERSION}) und lässt sich nicht öffnen.`,
    );
  }
  const workspace = pruefeArbeitsraum(aktuell.workspace as object, optionen);
  return {
    id: behalteId && typeof p.id === "string" && p.id ? p.id : neueId(),
    formatVersion: FORMAT_VERSION,
    // Steuerzeichen (Zeilenumbruch, Umkehrung der Schreibrichtung …) und ein leerer Name hätten in Liste, Titelzeile und Dateiname nichts zu suchen.
    name: p.name.replace(/\p{C}+/gu, " ").trim() || "Mein Programm",
    workspace,
    ...projektBereiche(workspace, p),
    ...(istStufe(p.stufe) ? { stufe: p.stufe } : {}),
    ...aufgabeAusProjekt(p.aufgabe, optionen),
    geaendertAm: new Date().toISOString(),
  };
}

/** Die Aufgabe eines gesicherten Projekts bleibt erhalten; ist sie beschädigt, öffnet das Projekt ohne sie. */
function aufgabeAusProjekt(wert: unknown, optionen: PruefOptionen): { aufgabe?: AufgabenInfo } {
  if (!wert || typeof wert !== "object") return {};
  try {
    const roh = wert as Partial<AufgabenInfo>;
    return { aufgabe: liesAufgabeDatei({ ...roh, typ: AUFGABE_TYP, formatVersion: 1, workspace: roh.start }, optionen) };
  } catch {
    return {};
  }
}
