// Formatversionen von Projekten und der Weg von einer zur nächsten.
//
// Jede Änderung am gespeicherten Format bekommt hier einen Eintrag, bevor
// sie ausgeliefert wird: Die neue Version hebt FORMAT_VERSION an und
// beschreibt, wie ein Projekt der Vorgängerversion aussieht, wenn es
// geöffnet wird. Ohne Eintrag gälte die Datei als „aus einer anderen
// Fassung“ und ließe sich nicht mehr öffnen.
//
// Blockumbenennungen gehören ebenfalls hierher: die Migration schreibt dann
// den alten Blocktyp im Arbeitsraum um (`migriere` bekommt das ganze Projekt).

export interface Migration {
  von: number;
  nach: number;
  beschreibung: string;
  migriere(projekt: Record<string, unknown>): Record<string, unknown>;
}

export const MIGRATIONEN: Migration[] = [
  {
    von: 2,
    nach: 3,
    beschreibung: "Mehrere Projekte nebeneinander, jedes mit eigener id.",
    migriere: (projekt) => projekt,
  },
  {
    von: 3,
    nach: 4,
    beschreibung: "Die Werkzeugauswahl reist mit; fehlt sie, wird sie aus den Blöcken abgeleitet (areas.ts).",
    migriere: (projekt) => projekt,
  },
];

/** Neueste Version, die die Migrationen erreichen. */
export const NEUESTE_VERSION = Math.max(...MIGRATIONEN.map((m) => m.nach));

/** Kleinste Version, aus der sich ein Projekt noch öffnen lässt. */
export const AELTESTE_VERSION = Math.min(...MIGRATIONEN.map((m) => m.von));

export function kannMigrieren(version: unknown): version is number {
  return typeof version === "number" && version >= AELTESTE_VERSION && version <= NEUESTE_VERSION;
}

/** Führt ein Projekt Schritt für Schritt auf die neueste Version; null, wenn der Weg fehlt. */
export function migriereAufNeueste<T extends { formatVersion?: unknown }>(projekt: T): (T & { formatVersion: number }) | null {
  if (!kannMigrieren(projekt.formatVersion)) return null;
  let stand: Record<string, unknown> = { ...projekt };
  let version = projekt.formatVersion;
  while (version < NEUESTE_VERSION) {
    const schritt = MIGRATIONEN.find((m) => m.von === version);
    if (!schritt) return null;
    stand = { ...schritt.migriere(stand), formatVersion: schritt.nach };
    version = schritt.nach;
  }
  return stand as T & { formatVersion: number };
}
