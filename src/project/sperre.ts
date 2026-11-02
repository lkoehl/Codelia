// Ein Projekt gehört zur Zeit genau einem Fenster.
//
// Wer ein Projekt öffnet, belegt dafür eine Sperre (Web Locks). Ist sie
// schon vergeben, ist das Projekt in einem anderen Tab oder Fenster offen —
// dort wird dann an einer Kopie weitergearbeitet, statt dass sich zwei
// Fenster gegenseitig überschreiben. Die Sperre endet von allein, wenn der
// Tab geschlossen wird.
//
// Browser ohne Web Locks (sehr alt) bekommen keine Sperre; dort schützt nur
// die Versionsnummer in storage.ts vor stillem Überschreiben.

import { PROJEKT_PRAEFIX } from "./speicher";

const gehalten = new Map<string, () => void>();
const ausstehend = new Map<string, Promise<boolean>>();

function sperrenVorhanden(): boolean {
  return typeof navigator !== "undefined" && !!navigator.locks;
}

function versuche(id: string): Promise<boolean> {
  return new Promise<boolean>((fertig) => {
    navigator.locks
      .request(PROJEKT_PRAEFIX + id, { ifAvailable: true }, (sperre) => {
        if (!sperre) {
          fertig(false);
          return;
        }
        fertig(true);
        // Die Sperre bleibt, bis dieses Versprechen erfüllt wird.
        return new Promise<void>((frei) => gehalten.set(id, frei));
      })
      .catch(() => fertig(true));
  });
}

/**
 * Belegt ein Projekt für dieses Fenster. Nach einem Neuladen gibt der Browser
 * die alte Sperre einen Augenblick später frei, deshalb ein zweiter Versuch.
 */
export function belegeProjekt(id: string): Promise<boolean> {
  if (!sperrenVorhanden() || gehalten.has(id)) return Promise.resolve(true);
  // Ein zweiter Aufruf für dasselbe Projekt (etwa durch React im Entwicklungsmodus)
  // wartet auf den ersten, statt an der eigenen Sperre zu scheitern.
  let laufend = ausstehend.get(id);
  if (!laufend) {
    laufend = (async () => {
      if (await versuche(id)) return true;
      await new Promise((weiter) => window.setTimeout(weiter, 400));
      return gehalten.has(id) || await versuche(id);
    })().finally(() => ausstehend.delete(id));
    ausstehend.set(id, laufend);
  }
  return laufend;
}

/** Gibt alle Projekte frei, außer dem angegebenen. */
export function gibAlleFreiAusser(behalten: string | null): void {
  for (const [id, frei] of gehalten) {
    if (id === behalten) continue;
    gehalten.delete(id);
    frei();
  }
}

/** Ist das Projekt in einem anderen Fenster geöffnet? */
export async function istAnderswoOffen(id: string): Promise<boolean> {
  if (!sperrenVorhanden() || gehalten.has(id)) return false;
  try {
    const stand = await navigator.locks.query();
    return !!stand.held?.some((sperre) => sperre.name === PROJEKT_PRAEFIX + id);
  } catch {
    return false;
  }
}
