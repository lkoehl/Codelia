// Projektverwaltung.
//
// Ablage: ein localStorage-Schlüssel je Projekt ("codelia.projekt.<id>"), dazu
// ein Schlüssel für das zuletzt geöffnete. Kein Index — die Liste entsteht aus
// den Schlüsseln selbst, so kann sie gar nicht erst auseinanderlaufen.
//
// Bewusst nicht IndexedDB, obwohl docs/PLAN.md das ursprünglich vorsah: Ein
// Projekt sind wenige Kilobyte Block-JSON, es gibt nichts abzufragen, und
// localStorage ist synchron — Laden und Speichern bleiben damit ein Einzeiler
// statt überall await zu brauchen. Sollten später Bilder oder Klänge in
// Projekten landen, ist das der Zeitpunkt zum Umziehen.
//
// Jedes Projekt trägt seine formatVersion (Regel 1 in docs/PLAN.md). Ohne sie
// würde die erste Blockumbenennung alle gespeicherten Projekte zerstören.

// Version 2: „Beim Start" ist ein Hut-Block — Blöcke hängen per next-Kerbe
// dran statt in einem Rahmen-Input.
// Version 3: mehrere Projekte nebeneinander, jedes mit eigener id.
import { projektBereiche, type ProjektBereiche } from "./areas";

// Version 4: Die Werkzeugauswahl reist mit dem Projekt mit.
export const FORMAT_VERSION = 4;

const PROJEKT_PRAEFIX = "codelia.projekt.";
const AKTUELL_SCHLUESSEL = "codelia.aktuell";
/** Ablage der Einzelprojekt-Fassung, aus der migriert wird. */
const ALT_SCHLUESSEL = "codelia.project.current";

export interface Projekt extends Partial<ProjektBereiche> {
  id: string;
  formatVersion: number;
  name: string;
  /** Blockly-Arbeitsraum als JSON (Blockly.serialization.workspaces.save). */
  workspace: object;
  geaendertAm: string;
}

/** Kurzfassung für die Liste im Auswahlfenster. */
export interface ProjektEintrag {
  id: string;
  name: string;
  geaendertAm: string;
}

export function neueId(): string {
  // randomUUID gibt es nur in sicheren Kontexten; über file:// oder in älteren
  // Browsern fehlt es, deshalb der Rückfall.
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function istProjekt(wert: unknown): wert is Projekt {
  const p = wert as Projekt | null;
  return (
    !!p &&
    typeof p.id === "string" &&
    typeof p.name === "string" &&
    typeof p.geaendertAm === "string" &&
    !!p.workspace && typeof p.workspace === "object" && !Array.isArray(p.workspace) &&
    (p.formatVersion === 3 || p.formatVersion === FORMAT_VERSION)
  );
}

function lies(id: string): Projekt | null {
  try {
    const roh = localStorage.getItem(PROJEKT_PRAEFIX + id);
    if (!roh) return null;
    const wert: unknown = JSON.parse(roh);
    return istProjekt(wert) ? {
      ...wert,
      ...projektBereiche(wert.workspace, wert),
      formatVersion: FORMAT_VERSION,
    } : null;
  } catch {
    return null;
  }
}

/** Alle Projekte, zuletzt geändertes zuerst. */
export function listeProjekte(): ProjektEintrag[] {
  const eintraege: ProjektEintrag[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const schluessel = localStorage.key(i);
      if (!schluessel?.startsWith(PROJEKT_PRAEFIX)) continue;
      const projekt = lies(schluessel.slice(PROJEKT_PRAEFIX.length));
      if (projekt) {
        eintraege.push({
          id: projekt.id,
          name: projekt.name,
          geaendertAm: projekt.geaendertAm,
        });
      }
    }
  } catch {
    // Speicher nicht verfügbar (etwa privater Modus) — dann eben leer.
  }
  return eintraege.sort((a, b) => b.geaendertAm.localeCompare(a.geaendertAm));
}

export function ladeProjekt(id: string): Projekt | null {
  return lies(id);
}

/**
 * Schreibt ein Projekt. Wirft, wenn der Speicher voll ist — der Aufrufer muss
 * das dem Kind sagen, statt still nicht zu speichern.
 */
export function speichereProjekt(projekt: Projekt): void {
  const vollstaendig: Projekt = {
    ...projekt,
    ...projektBereiche(projekt.workspace, projekt),
    formatVersion: FORMAT_VERSION,
    geaendertAm: new Date().toISOString(),
  };
  localStorage.setItem(
    PROJEKT_PRAEFIX + projekt.id,
    JSON.stringify(vollstaendig),
  );
}

export function loescheProjekt(id: string): void {
  localStorage.removeItem(PROJEKT_PRAEFIX + id);
  if (leseAktuelleId() === id) localStorage.removeItem(AKTUELL_SCHLUESSEL);
}

/** Importierte Projekte sind neue IDs; bei Platzmangel alle wieder entfernen. */
export function speichereNeueProjekte(projekte: Projekt[]): void {
  const geschrieben: string[] = [];
  try {
    for (const projekt of projekte) {
      if (localStorage.getItem(PROJEKT_PRAEFIX + projekt.id) !== null) {
        throw new Error("Dieses Projekt existiert bereits.");
      }
      projekt.name = freierName(projekt.name);
      speichereProjekt(projekt);
      geschrieben.push(projekt.id);
    }
  } catch {
    for (const id of geschrieben) localStorage.removeItem(PROJEKT_PRAEFIX + id);
    throw new Error("Die Sicherung konnte nicht vollständig gespeichert werden. Es wurden keine Projekte hinzugefügt. Schaffe Platz im Browserspeicher und versuche es erneut.");
  }
}

export function leseAktuelleId(): string | null {
  try {
    return localStorage.getItem(AKTUELL_SCHLUESSEL);
  } catch {
    return null;
  }
}

export function merkeAktuelleId(id: string): void {
  try {
    localStorage.setItem(AKTUELL_SCHLUESSEL, id);
  } catch {
    /* Nicht schlimm: dann startet der Editor beim nächsten Mal beim jüngsten. */
  }
}

/**
 * Holt die Einzelprojekt-Ablage der Fassung 2 in die neue Form herüber.
 * Läuft genau einmal; danach ist der alte Schlüssel weg.
 */
function migriereAltbestand(): void {
  let roh: string | null = null;
  try {
    roh = localStorage.getItem(ALT_SCHLUESSEL);
  } catch {
    return;
  }
  if (!roh) return;
  try {
    const alt = JSON.parse(roh) as {
      formatVersion?: number;
      name?: string;
      workspace?: object;
    };
    // Nur Fassung 2 lässt sich übernehmen; ältere Blockformate passen nicht mehr.
    if (alt.formatVersion === 2 && alt.workspace && typeof alt.name === "string") {
      const id = neueId();
      speichereProjekt({
        id,
        formatVersion: FORMAT_VERSION,
        name: alt.name,
        workspace: alt.workspace,
        geaendertAm: new Date().toISOString(),
      });
      merkeAktuelleId(id);
      localStorage.removeItem(ALT_SCHLUESSEL);
    }
  } catch {
    // Das Original bleibt erhalten, auch wenn der Speicher vorübergehend voll ist.
  }
}

/**
 * Ermittelt beim Start, welches Projekt zu öffnen ist: das zuletzt benutzte,
 * sonst das jüngste, sonst keines (dann legt der Aufrufer ein neues an).
 */
export function oeffneStartprojekt(): Projekt | null {
  migriereAltbestand();
  const aktuelle = leseAktuelleId();
  if (aktuelle) {
    const projekt = ladeProjekt(aktuelle);
    if (projekt) return projekt;
  }
  const erster = listeProjekte()[0];
  return erster ? ladeProjekt(erster.id) : null;
}

/** Findet einen freien Namen wie „Mein Programm (2)". */
export function freierName(vorschlag: string): string {
  const vergeben = new Set(listeProjekte().map((p) => p.name));
  if (!vergeben.has(vorschlag)) return vorschlag;
  for (let n = 2; n < 1000; n++) {
    const kandidat = `${vorschlag} (${n})`;
    if (!vergeben.has(kandidat)) return kandidat;
  }
  return `${vorschlag} (${Date.now()})`;
}
