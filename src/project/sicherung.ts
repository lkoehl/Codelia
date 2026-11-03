// Merkt sich, wann zuletzt eine Datei oder ein Ordner gesichert wurde, und
// das Kürzel, das Schülerinnen und Schüler ihren Dateinamen voranstellen.

const SICHERUNG_SCHLUESSEL = "codelia.sicherung";
const KUERZEL_SCHLUESSEL = "codelia.kuerzel";

export function merkeSicherung(): void {
  try { localStorage.setItem(SICHERUNG_SCHLUESSEL, new Date().toISOString()); } catch { /* nur Komfort */ }
}

export function letzteSicherung(): Date | null {
  try {
    const roh = localStorage.getItem(SICHERUNG_SCHLUESSEL);
    const datum = roh ? new Date(roh) : null;
    return datum && !Number.isNaN(datum.getTime()) ? datum : null;
  } catch {
    return null;
  }
}

const STUFE_SCHLUESSEL = "codelia.stufe";

/** Die zuletzt gewählte Stufe; neue Projekte beginnen damit. */
export function leseStandardStufe(): "einsteiger" | "standard" | "alles" {
  try {
    const wert = localStorage.getItem(STUFE_SCHLUESSEL);
    return wert === "einsteiger" || wert === "alles" ? wert : "standard";
  } catch {
    return "standard";
  }
}

export function speichereStandardStufe(stufe: string): void {
  try { localStorage.setItem(STUFE_SCHLUESSEL, stufe); } catch { /* nur Komfort */ }
}

export function leseKuerzel(): string {
  try { return (localStorage.getItem(KUERZEL_SCHLUESSEL) ?? "").trim(); } catch { return ""; }
}

export function speichereKuerzel(kuerzel: string): void {
  // Ohne Leerzeichen am Rand: Sie landen sonst in jedem Dateinamen und in jeder Aufgabe, die das Kind öffnet.
  try { localStorage.setItem(KUERZEL_SCHLUESSEL, kuerzel.trim()); } catch { /* nur Komfort */ }
}

/** „vor 5 Min.“, „vor 2 Std.“ oder „vor 3 Tagen“. */
export function vorZeit(datum: Date, jetzt = new Date()): string {
  const minuten = Math.max(0, Math.round((jetzt.getTime() - datum.getTime()) / 60000));
  if (minuten < 1) return "gerade eben";
  if (minuten < 60) return `vor ${minuten} Min.`;
  const stunden = Math.round(minuten / 60);
  if (stunden < 24) return `vor ${stunden} Std.`;
  const tage = Math.round(stunden / 24);
  return `vor ${tage} ${tage === 1 ? "Tag" : "Tagen"}`;
}
