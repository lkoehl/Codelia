// Projekte als Datei weitergeben — der einzige Weg, etwas von einem Gerät auf
// ein anderes zu bekommen, solange es bewusst keine Cloud gibt.
import {
  FORMAT_VERSION,
  neueId,
  type Projekt,
} from "./storage";

export const DATEIENDUNG = ".codelia.json";

/** Macht aus einem Projektnamen einen brauchbaren Dateinamen. */
export function dateinameFuer(name: string): string {
  const sauber = name
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return (sauber || "projekt") + DATEIENDUNG;
}

export function exportiereProjekt(projekt: Projekt): void {
  const inhalt = JSON.stringify(projekt, null, 2);
  const url = URL.createObjectURL(
    new Blob([inhalt], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = dateinameFuer(projekt.name);
  link.click();
  URL.revokeObjectURL(url);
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
  let wert: unknown;
  try {
    wert = JSON.parse(await datei.text());
  } catch {
    throw new Error(
      "Diese Datei lässt sich nicht lesen. Passt sie zu Codelia?",
    );
  }

  const p = wert as Partial<Projekt> | null;
  if (!p || !p.workspace || typeof p.name !== "string") {
    throw new Error(
      "In dieser Datei steckt kein Codelia-Projekt.",
    );
  }
  if (p.formatVersion !== FORMAT_VERSION) {
    throw new Error(
      `Diese Datei stammt aus einer anderen Fassung von Codelia (Format ${
        p.formatVersion ?? "unbekannt"
      }, erwartet ${FORMAT_VERSION}) und lässt sich nicht öffnen.`,
    );
  }

  return {
    id: neueId(),
    formatVersion: FORMAT_VERSION,
    name: p.name,
    workspace: p.workspace,
    geaendertAm: new Date().toISOString(),
  };
}
