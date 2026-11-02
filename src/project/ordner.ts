// Projekte zusätzlich in einen Ordner schreiben (File System Access API).
//
// Der Browserspeicher bleibt die Arbeitsablage; der Ordner ist eine Kopie, die
// das Kind selbst sehen, mitnehmen und sichern kann (etwa auf dem Schul-
// laufwerk oder dem USB-Stick). Das gibt es nur in Chrome, Edge und auf
// Chromebooks. Safari, Firefox und das iPad kennen es nicht — dort bleibt es
// bei „Projektdatei sichern“, und die Oberfläche zeigt nichts Totes an.
//
// Der Ordner heißt „Projekte“: Wählt das Kind einen anderen Ordner, legt
// Codelia darin einen Unterordner „Projekte“ an.

import { dateinameFuer, DATEIENDUNG } from "./file";
import type { Projekt } from "./storage";
import { merkeSicherung } from "./sicherung";

export const ORDNERNAME = "Projekte";

interface Handle extends FileSystemDirectoryHandle {
  queryPermission(opt: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission(opt: { mode: "readwrite" }): Promise<PermissionState>;
  entries(): AsyncIterableIterator<[string, FileSystemHandle]>;
}

export function ordnerUnterstuetzt(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

// --- gemerkter Ordner (IndexedDB, weil localStorage keine Handles speichern kann) ---

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fehler) => {
    const anfrage = indexedDB.open("codelia-ordner", 1);
    anfrage.onupgradeneeded = () => anfrage.result.createObjectStore("handles");
    anfrage.onsuccess = () => ok(anfrage.result);
    anfrage.onerror = () => fehler(anfrage.error);
  });
}

async function leseHandle(): Promise<Handle | null> {
  try {
    const d = await db();
    return await new Promise((ok) => {
      const a = d.transaction("handles").objectStore("handles").get("projekte");
      a.onsuccess = () => ok((a.result as Handle | undefined) ?? null);
      a.onerror = () => ok(null);
    });
  } catch {
    return null;
  }
}

async function schreibeHandle(handle: Handle | null): Promise<void> {
  const d = await db();
  await new Promise<void>((ok, fehler) => {
    const t = d.transaction("handles", "readwrite");
    if (handle) t.objectStore("handles").put(handle, "projekte");
    else t.objectStore("handles").delete("projekte");
    t.oncomplete = () => ok();
    t.onerror = () => fehler(t.error);
  });
}

// --- Zustand ---

export interface OrdnerZustand {
  unterstuetzt: boolean;
  /** Ordner ist gewählt (auch wenn die Erlaubnis noch erneuert werden muss). */
  verbunden: boolean;
  /** Schreiben ist erlaubt. */
  bereit: boolean;
  /** Das letzte Schreiben ist fehlgeschlagen. */
  fehler: boolean;
}

export const KEIN_ORDNER: OrdnerZustand = { unterstuetzt: ordnerUnterstuetzt(), verbunden: false, bereit: false, fehler: false };

let handle: Handle | null = null;

export async function ladeOrdnerZustand(): Promise<OrdnerZustand> {
  if (!ordnerUnterstuetzt()) return { ...KEIN_ORDNER, unterstuetzt: false };
  handle ??= await leseHandle();
  if (!handle) return { ...KEIN_ORDNER };
  let bereit = false;
  try { bereit = (await handle.queryPermission({ mode: "readwrite" })) === "granted"; } catch { /* dann eben nicht bereit */ }
  return { unterstuetzt: true, verbunden: true, bereit, fehler: false };
}

/** Muss aus einem Klick aufgerufen werden. */
export async function waehleOrdner(): Promise<OrdnerZustand> {
  const gewaehlt = await (window as unknown as {
    showDirectoryPicker(opt: object): Promise<Handle>;
  }).showDirectoryPicker({ id: "codelia-projekte", mode: "readwrite", startIn: "documents" });
  handle = gewaehlt.name === ORDNERNAME
    ? gewaehlt
    : (await gewaehlt.getDirectoryHandle(ORDNERNAME, { create: true })) as Handle;
  await schreibeHandle(handle);
  return ladeOrdnerZustand();
}

/** Muss aus einem Klick aufgerufen werden. */
export async function erneuereErlaubnis(): Promise<OrdnerZustand> {
  handle ??= await leseHandle();
  if (handle) await handle.requestPermission({ mode: "readwrite" });
  return ladeOrdnerZustand();
}

export async function trenneOrdner(): Promise<OrdnerZustand> {
  handle = null;
  try { await schreibeHandle(null); } catch { /* der Eintrag bleibt dann ungenutzt liegen */ }
  return { ...KEIN_ORDNER };
}

// --- Schreiben und Lesen ---

const NAMEN_SCHLUESSEL = "codelia.ordner.dateien";

function leseNamen(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(NAMEN_SCHLUESSEL) ?? "{}"); } catch { return {}; }
}

function merkeNamen(namen: Record<string, string>): void {
  try { localStorage.setItem(NAMEN_SCHLUESSEL, JSON.stringify(namen)); } catch { /* nur Komfort */ }
}

/** Schreibt ein Projekt in den Ordner; wurde es umbenannt, verschwindet die alte Datei. */
export async function schreibeProjektInOrdner(projekt: Projekt, kuerzel = ""): Promise<boolean> {
  if (!handle || (await handle.queryPermission({ mode: "readwrite" })) !== "granted") return false;
  const namen = leseNamen();
  let dateiname = dateinameFuer(projekt.name, kuerzel);
  // Zwei verschiedene Projekte dürfen sich keine Datei teilen („Mein Programm“ und „Mein-Programm“).
  if (Object.entries(namen).some(([id, name]) => id !== projekt.id && name === dateiname)) {
    dateiname = dateiname.replace(DATEIENDUNG, `-${projekt.id.slice(0, 4)}${DATEIENDUNG}`);
  }
  const datei = await handle.getFileHandle(dateiname, { create: true });
  const schreiber = await datei.createWritable();
  await schreiber.write(JSON.stringify(projekt, null, 2));
  await schreiber.close();
  const alt = namen[projekt.id];
  if (alt && alt !== dateiname) {
    try { await handle.removeEntry(alt); } catch { /* war schon weg */ }
  }
  namen[projekt.id] = dateiname;
  merkeNamen(namen);
  merkeSicherung();
  return true;
}

export interface OrdnerDatei {
  name: string;
  geaendert: number;
}

export async function listeOrdnerDateien(): Promise<OrdnerDatei[]> {
  handle ??= await leseHandle();
  if (!handle || (await handle.queryPermission({ mode: "readwrite" })) !== "granted") return [];
  const dateien: OrdnerDatei[] = [];
  for await (const [name, eintrag] of handle.entries()) {
    if (eintrag.kind !== "file" || !name.endsWith(DATEIENDUNG)) continue;
    const datei = await (eintrag as FileSystemFileHandle).getFile();
    dateien.push({ name, geaendert: datei.lastModified });
  }
  return dateien.sort((a, b) => b.geaendert - a.geaendert);
}

export async function liesOrdnerDatei(name: string): Promise<File> {
  if (!handle) throw new Error("Kein Ordner verbunden.");
  return (await handle.getFileHandle(name)).getFile();
}
