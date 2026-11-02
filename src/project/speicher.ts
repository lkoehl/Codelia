// Rohspeicher für Projekte: die Schicht unter storage.ts.
//
// storage.ts kennt Projekte, ihre Formate und Migrationen; diese Datei kennt
// nur Texte unter einer Projekt-ID. So bleibt die Ablage austauschbar — etwa
// für Tests oder, später, für einen Spiegel in den Ordner „Projekte". Der
// Arbeitsspeicher bleibt synchron (localStorage); Ordner und Dateien kommen
// als zusätzliche, asynchrone Schicht darüber, nicht als Ersatz.

export interface ProjektSpeicher {
  /** IDs aller abgelegten Projekte. Wirft, wenn der Speicher nicht lesbar ist. */
  ids(): string[];
  lies(id: string): string | null;
  /** Wirft, wenn der Speicher voll oder gesperrt ist. */
  schreibe(id: string, roh: string): void;
  entferne(id: string): void;
  /** ID des zuletzt geöffneten Projekts. */
  leseAktuell(): string | null;
  schreibeAktuell(id: string | null): void;
  /** Ablage der Einzelprojekt-Fassung (Format 2), aus der migriert wird. */
  leseAltbestand(): string | null;
  entferneAltbestand(): void;
}

/**
 * Bittet den Browser, die Projekte nicht von sich aus zu löschen (etwa bei
 * Speichermangel). Der Browser darf ablehnen; dann ändert sich nichts.
 */
let persistenzGefragt = false;
export async function bittePersistenz(): Promise<void> {
  if (persistenzGefragt) return;
  persistenzGefragt = true;
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* Nicht schlimm: ohne Zusage gilt der normale Browserspeicher. */
  }
}

export const PROJEKT_PRAEFIX = "codelia.projekt.";
const AKTUELL_SCHLUESSEL = "codelia.aktuell";
const ALT_SCHLUESSEL = "codelia.project.current";

/** Standardablage: ein localStorage-Schlüssel je Projekt, keine Index-Datei. */
export const lokalerSpeicher: ProjektSpeicher = {
  ids() {
    const ids: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const schluessel = localStorage.key(i);
      if (schluessel?.startsWith(PROJEKT_PRAEFIX)) ids.push(schluessel.slice(PROJEKT_PRAEFIX.length));
    }
    return ids;
  },
  lies: (id) => localStorage.getItem(PROJEKT_PRAEFIX + id),
  schreibe: (id, roh) => localStorage.setItem(PROJEKT_PRAEFIX + id, roh),
  entferne: (id) => localStorage.removeItem(PROJEKT_PRAEFIX + id),
  leseAktuell: () => localStorage.getItem(AKTUELL_SCHLUESSEL),
  schreibeAktuell: (id) => {
    if (id === null) localStorage.removeItem(AKTUELL_SCHLUESSEL);
    else localStorage.setItem(AKTUELL_SCHLUESSEL, id);
  },
  leseAltbestand: () => localStorage.getItem(ALT_SCHLUESSEL),
  entferneAltbestand: () => localStorage.removeItem(ALT_SCHLUESSEL),
};
