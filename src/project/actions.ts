import { defaultProgram } from "./defaultProgram";
import { freierName, ladeProjekt, listeProjekte, loescheProjekt, neueId, type Projekt } from "./storage";

type Wechselziel = Pick<Projekt, "id" | "name" | "workspace">;

/** Der Wechsel speichert noch den alten Stand; gelöscht wird deshalb erst danach. */
export function loescheMitWechsel(
  id: string,
  aktuelleId: string,
  wechseln: (projekt: Wechselziel) => boolean,
  /** Projekte, die in einem anderen Fenster offen sind und nicht Ziel des Wechsels sein sollen. */
  belegt: ReadonlySet<string> = new Set(),
): boolean {
  if (id === aktuelleId) {
    const rest = listeProjekte().filter((p) => p.id !== id && !belegt.has(p.id));
    const ziel = (rest[0] && ladeProjekt(rest[0].id)) || {
      id: neueId(), name: freierName("Mein Programm"), workspace: defaultProgram,
    };
    if (!wechseln(ziel)) return false;
  }
  loescheProjekt(id);
  return true;
}
