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
import { lokalerSpeicher, type ProjektSpeicher } from "./speicher";
import { migriereAufNeueste, NEUESTE_VERSION } from "./migrationen";
import type { Stufe } from "../blocks/toolbox";
import type { AufgabenInfo } from "./aufgabe";

/** Die Ablage, auf der alle Funktionen hier arbeiten; für Tests austauschbar. */
let speicher: ProjektSpeicher = lokalerSpeicher;
export function setzeProjektSpeicher(neu: ProjektSpeicher = lokalerSpeicher): void {
  speicher = neu;
}

// Version 4: Die Werkzeugauswahl reist mit dem Projekt mit.
export const FORMAT_VERSION = NEUESTE_VERSION;

export interface Projekt extends Partial<ProjektBereiche> {
  id: string;
  formatVersion: number;
  name: string;
  /** Blockly-Arbeitsraum als JSON (Blockly.serialization.workspaces.save). */
  workspace: object;
  geaendertAm: string;
  /**
   * Zählt mit, wie oft das Projekt geschrieben wurde. Wer mit einer anderen
   * Nummer speichern will, als gerade abgelegt ist, hätte sonst eine
   * Änderung aus einem anderen Fenster überschrieben.
   */
  rev?: number;
  /** Wie viel der Werkzeugkasten zeigt (Einsteiger, Standard, Alles). */
  stufe?: Stufe;
  /** Das Projekt gehört zu einer Aufgabe (Lernreihe oder Datei der Lehrkraft). */
  aufgabe?: AufgabenInfo;
}

/** Das Projekt wurde in einem anderen Fenster geändert oder gelöscht. */
export class SpeicherKonflikt extends Error {
  constructor(readonly grund: "geaendert" | "geloescht") {
    super(grund === "geloescht"
      ? "Dieses Projekt wurde in einem anderen Fenster gelöscht."
      : "Dieses Projekt wurde in einem anderen Fenster geändert.");
  }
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
    typeof p.formatVersion === "number" && p.formatVersion >= 3 && migriereAufNeueste(p) !== null
  );
}

function lies(id: string): Projekt | null {
  try {
    const roh = speicher.lies(id);
    if (!roh) return null;
    const wert: unknown = JSON.parse(roh);
    if (!istProjekt(wert)) return null;
    const aktuell = migriereAufNeueste(wert);
    // Ältere Einträge haben noch keine Versionsnummer: sie zählen als Stand 0.
    return aktuell ? { ...aktuell, rev: aktuell.rev ?? 0, ...projektBereiche(aktuell.workspace, aktuell) } : null;
  } catch {
    return null;
  }
}

/**
 * Die Zeit der letzten Änderung, die Export, Sicherung und Ordner für das offene Projekt schreiben: Nur ein Projekt mit
 * ungesicherten Änderungen ist „jetzt“ geändert. Sonst bliebe von der Reihenfolge „zuletzt geändert“ nach jeder Sicherung
 * nichts übrig, denn dann trüge das gerade offene Projekt immer die Zeit der Sicherung.
 */
export function aenderungszeitFuerAbzug(ungesichert: boolean, gespeichertAm: string | undefined, jetzt = new Date()): string {
  if (!ungesichert && gespeichertAm !== undefined && !Number.isNaN(Date.parse(gespeichertAm))) return gespeichertAm;
  return jetzt.toISOString();
}

/** Alle Projekte, zuletzt geändertes zuerst. */
export function listeProjekte(): ProjektEintrag[] {
  const eintraege: ProjektEintrag[] = [];
  try {
    for (const id of speicher.ids()) {
      const projekt = lies(id);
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
export function speichereProjekt(projekt: Projekt, optionen: { ueberschreiben?: boolean; behalteZeit?: boolean } = {}): number {
  let abgelegt: number | null | undefined;
  const bisher = speicher.lies(projekt.id);
  if (bisher !== null) {
    try {
      const alt = JSON.parse(bisher) as { rev?: unknown };
      abgelegt = typeof alt.rev === "number" ? alt.rev : 0;
    } catch {
      abgelegt = undefined; // beschädigter Eintrag: wird einfach ersetzt
    }
  } else {
    abgelegt = null;
  }
  if (!optionen.ueberschreiben && projekt.rev !== undefined && abgelegt !== undefined) {
    if (abgelegt === null) throw new SpeicherKonflikt("geloescht");
    if (abgelegt !== projekt.rev) throw new SpeicherKonflikt("geaendert");
  }
  const rev = (abgelegt ?? projekt.rev ?? 0) + 1;
  const vollstaendig: Projekt = {
    ...projekt,
    ...projektBereiche(projekt.workspace, projekt),
    formatVersion: FORMAT_VERSION,
    // Eine wiederhergestellte Sicherung behält die Zeit der letzten Änderung, sonst wären alle Projekte „gerade eben“ geändert.
    geaendertAm: optionen.behalteZeit && !Number.isNaN(Date.parse(projekt.geaendertAm)) ? projekt.geaendertAm : new Date().toISOString(),
    rev,
  };
  speicher.schreibe(projekt.id, JSON.stringify(vollstaendig));
  return rev;
}

export function loescheProjekt(id: string): void {
  speicher.entferne(id);
  if (leseAktuelleId() === id) speicher.schreibeAktuell(null);
}

/** Importierte Projekte sind neue IDs; bei Platzmangel alle wieder entfernen. */
export function speichereNeueProjekte(projekte: Projekt[]): void {
  const geschrieben: string[] = [];
  try {
    for (const projekt of projekte) {
      if (speicher.lies(projekt.id) !== null) {
        throw new Error("Dieses Projekt existiert bereits.");
      }
      projekt.name = freierName(projekt.name);
      speichereProjekt(projekt, { behalteZeit: true });
      geschrieben.push(projekt.id);
    }
  } catch {
    for (const id of geschrieben) speicher.entferne(id);
    throw new Error("Die Sicherung konnte nicht vollständig gespeichert werden. Es wurden keine Projekte hinzugefügt. Schaffe Platz im Browserspeicher und versuche es erneut.");
  }
}

export function leseAktuelleId(): string | null {
  try {
    return speicher.leseAktuell();
  } catch {
    return null;
  }
}

export function merkeAktuelleId(id: string): void {
  try {
    speicher.schreibeAktuell(id);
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
    roh = speicher.leseAltbestand();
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
      speicher.entferneAltbestand();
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

export interface AufgabenTreffer {
  id: string;
  /** Die gespeicherte Aufgabe hat denselben Inhalt wie die gesuchte (oder eines von beiden kennt noch keine Prüfsumme). */
  gleicheFassung: boolean;
}

/**
 * Das Kürzel, wie der Vergleich es sieht: „Mia“, „mia“ und „MIA “ (Autokorrektur am iPad hängt gern ein Leerzeichen an)
 * sind dasselbe Kind. Die Schreibweise zur Anzeige bleibt, wie sie eingetragen wurde.
 */
export function kuerzelSchluessel(kuerzel: string): string {
  return kuerzel.trim().toLocaleLowerCase("de");
}

/**
 * Gibt es schon ein Projekt zu dieser Aufgabe? Dann wird es wieder geöffnet statt doppelt angelegt.
 * Gesucht wird nur unter den Projekten desselben Kürzels: Auf einem gemeinsam benutzten Gerät soll niemand das
 * Projekt eines anderen Kindes bekommen. Ein Projekt mit derselben Fassung gewinnt vor einem mit anderer.
 */
export function sucheAufgabenProjekt(aufgabeId: string, fuer = "", fassung?: string): AufgabenTreffer | null {
  let andere: AufgabenTreffer | null = null;
  const gesucht = kuerzelSchluessel(fuer);
  for (const eintrag of listeProjekte()) {
    const aufgabe = ladeProjekt(eintrag.id)?.aufgabe;
    if (aufgabe?.id !== aufgabeId || kuerzelSchluessel(aufgabe.fuer ?? "") !== gesucht) continue;
    if (!fassung || !aufgabe.fassung || aufgabe.fassung === fassung) return { id: eintrag.id, gleicheFassung: true };
    andere ??= { id: eintrag.id, gleicheFassung: false };
  }
  return andere;
}

export function findeAufgabenProjekt(aufgabeId: string, fuer = ""): string | null {
  return sucheAufgabenProjekt(aufgabeId, fuer)?.id ?? null;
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
