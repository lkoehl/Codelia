// Projekte als Datei weitergeben — der einzige Weg, etwas von einem Gerät auf
// ein anderes zu bekommen, solange es bewusst keine Cloud gibt.
import {
  FORMAT_VERSION,
  neueId,
  type Projekt,
} from "./storage";
import { projektBereiche } from "./areas";
import { pruefeArbeitsraum } from "./workspace";

export const DATEIENDUNG = ".codelia.json";
export const SAMMLUNG_DATEIENDUNG = ".codelia-sammlung.json";
const SAMMLUNG_FORMAT = "codelia-projektsammlung";

/** Macht aus einem Projektnamen einen brauchbaren Dateinamen. */
export function dateinameFuer(name: string): string {
  const sauber = name
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return (sauber || "projekt") + DATEIENDUNG;
}

export function exportiereProjekt(projekt: Projekt): void {
  ladeDatei(JSON.stringify(projekt, null, 2), dateinameFuer(projekt.name));
}

function ladeDatei(inhalt: string, dateiname: string): void {
  const url = URL.createObjectURL(
    new Blob([inhalt], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = dateiname;
  link.click();
  URL.revokeObjectURL(url);
}

/** Sichert alle lokalen Projekte in einer einzigen, portablen Datei. */
export function exportiereProjektsammlung(projekte: readonly Projekt[]): void {
  const inhalt = {
    typ: SAMMLUNG_FORMAT,
    formatVersion: FORMAT_VERSION,
    erstelltAm: new Date().toISOString(),
    projekte,
  };
  ladeDatei(JSON.stringify(inhalt, null, 2), `codelia-sicherung${SAMMLUNG_DATEIENDUNG}`);
}

/**
 * Liest eine zuvor exportierte Datei.
 *
 * Das Ergebnis bekommt immer eine frische id: Sonst würde das Einlesen einer
 * Datei, die aus diesem Browser stammt, das vorhandene Projekt überschreiben —
 * gemeint ist aber fast immer „zusätzlich dazu".
 *
 * Wirft mit erklärendem Text, wenn die Datei nicht passt.
 */
export async function importiereProjekt(datei: File): Promise<Projekt> {
  return projektAusWert(await liesJson(datei));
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
    (sammlung.formatVersion !== 3 && sammlung.formatVersion !== FORMAT_VERSION) ||
    !Array.isArray(sammlung.projekte)
  ) {
    throw new Error("Diese Datei ist keine Codelia-Projektsicherung.");
  }
  if (sammlung.projekte.length === 0) {
    throw new Error("In dieser Projektsicherung sind keine Projekte enthalten.");
  }
  return sammlung.projekte.map(projektAusWert);
}

async function liesJson(datei: File): Promise<unknown> {
  if (datei.size > 5 * 1024 * 1024) throw new Error("Diese Projektdatei ist zu groß (höchstens 5 MB).");
  try {
    return JSON.parse(await datei.text());
  } catch {
    throw new Error("Diese Datei lässt sich nicht lesen. Passt sie zu Codelia?");
  }
}

function projektAusWert(wert: unknown): Projekt {
  const p = wert as Partial<Projekt> | null;
  if (!p || !p.workspace || typeof p.name !== "string") {
    throw new Error("In dieser Datei steckt kein Codelia-Projekt.");
  }
  if (p.formatVersion !== 2 && p.formatVersion !== 3 && p.formatVersion !== FORMAT_VERSION) {
    throw new Error(
      `Diese Datei stammt aus einer anderen Fassung von Codelia (Format ${
        p.formatVersion ?? "unbekannt"
      }, erwartet ${FORMAT_VERSION}) und lässt sich nicht öffnen.`,
    );
  }
  const workspace = pruefeArbeitsraum(p.workspace);
  return {
    id: neueId(),
    formatVersion: FORMAT_VERSION,
    name: p.name,
    workspace,
    ...projektBereiche(workspace, p),
    geaendertAm: new Date().toISOString(),
  };
}
