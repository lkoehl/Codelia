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

// --- Namen ---

/**
 * Auf Windows und macOS sind „Test“ und „test“ dieselbe Datei, und der Mac legt Umlaute zerlegt ab. Wer Namen
 * vergleicht, muss deshalb beides gleichsetzen — sonst überschreibt ein Projekt das andere.
 */
const vergleichsname = (name: string) => name.normalize("NFC").toLowerCase();

/** Hängt „-kennung“ vor die Endung: „Spiel.codelia.json“ wird „Spiel-a1b2.codelia.json“. */
const mitSuffix = (dateiname: string, suffix: string) =>
  `${dateiname.slice(0, -DATEIENDUNG.length)}-${suffix}${DATEIENDUNG}`;

/**
 * Der erste Dateiname für ein Projekt, der nicht belegt ist. Zuerst der Name aus dem Projektnamen, dann mit einem
 * Stück der Projektkennung (immer länger, bis der Name frei ist). Die Kennung gehört nur diesem Projekt, so
 * bekommen zwei Projekte mit gleichem Namen nie dieselbe Datei. Groß- und Kleinschreibung zählt nicht.
 */
export function waehleDateiname(projekt: Pick<Projekt, "id" | "name">, kuerzel: string, belegt: Iterable<string>): string {
  const vergeben = new Set([...belegt].map(vergleichsname));
  const frei = (name: string) => !vergeben.has(vergleichsname(name));
  const basis = dateinameFuer(projekt.name, kuerzel);
  if (frei(basis)) return basis;
  // Kennungen aus importierten Dateien können beliebige Zeichen enthalten; in den Dateinamen gehören nur Buchstaben und Ziffern.
  const kennung = projekt.id.replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 36) || "x";
  for (let laenge = 4; laenge < kennung.length; laenge += 4) {
    const name = mitSuffix(basis, kennung.slice(0, laenge));
    if (frei(name)) return name;
  }
  for (let n = 1; ; n++) {
    const name = mitSuffix(basis, n === 1 ? kennung : `${kennung}-${n}`);
    if (frei(name)) return name;
  }
}

// --- Schreiben und Lesen ---

const NAMEN_SCHLUESSEL = "codelia.ordner.dateien";

function leseNamen(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(NAMEN_SCHLUESSEL) ?? "{}"); } catch { return {}; }
}

function merkeNamen(namen: Record<string, string>): void {
  try { localStorage.setItem(NAMEN_SCHLUESSEL, JSON.stringify(namen)); } catch { /* nur Komfort */ }
}

/**
 * Wem gehört die Datei mit diesem Namen im Ordner? „frei“ (gibt es nicht), „leer“ (da, aber ohne Inhalt: der Rest
 * eines abgebrochenen Schreibens, nichts geht verloren), „eigen“ (dasselbe Projekt, erkennbar an der Kennung in der
 * Datei) oder „fremd“ (ein anderes Projekt, eine fremde Datei, ein gleichnamiger Ordner oder nicht lesbar). Nur ein
 * fehlender Eintrag heißt „frei“; jeder andere Fehler beim Suchen (Erlaubnis weg, Ordner fort) geht an den Aufrufer.
 */
async function wemGehoert(ordner: Handle, name: string, projektId: string): Promise<"frei" | "leer" | "eigen" | "fremd"> {
  let datei: FileSystemFileHandle;
  try {
    datei = await ordner.getFileHandle(name);
  } catch (fehler) {
    if (fehler instanceof DOMException && fehler.name === "NotFoundError") return "frei";
    if (fehler instanceof DOMException && fehler.name === "TypeMismatchError") return "fremd";
    throw fehler;
  }
  try {
    const inhalt = (await (await datei.getFile()).text()).trim();
    if (!inhalt) return "leer";
    return (JSON.parse(inhalt) as { id?: unknown } | null)?.id === projektId ? "eigen" : "fremd";
  } catch {
    return "fremd";
  }
}

/** Mehr Versuche braucht es nur, wenn der Ordner voller Dateien mit demselben Namensanfang liegt. */
const MAX_NAMENSVERSUCHE = 50;

/** Der Name, unter dem das Projekt geschrieben wird, und ob es die Datei dazu noch nicht gab. */
async function freierDateiname(ordner: Handle, projekt: Projekt, kuerzel: string): Promise<{ name: string; neu: boolean }> {
  const belegt: string[] = [];
  for (let versuch = 0; versuch < MAX_NAMENSVERSUCHE; versuch++) {
    const name = waehleDateiname(projekt, kuerzel, belegt);
    const besitzer = await wemGehoert(ordner, name, projekt.id);
    if (besitzer !== "fremd") return { name, neu: besitzer === "frei" };
    belegt.push(name);
  }
  throw new Error("Im Ordner „Projekte“ ist kein freier Dateiname zu finden.");
}

/** Schreibvorgänge laufen nacheinander: Sie teilen sich die Namenstabelle und den Ordner. */
let warteschlange: Promise<unknown> = Promise.resolve();

/**
 * Schreibt ein Projekt in den Ordner; wurde es umbenannt, verschwindet die alte Datei. Eine Datei, die einem
 * anderen Projekt gehört (oder nicht als Codelia-Projekt lesbar ist), bleibt unberührt: Das Projekt bekommt dann
 * einen eigenen Namen.
 */
export function schreibeProjektInOrdner(projekt: Projekt, kuerzel = ""): Promise<boolean> {
  const lauf = warteschlange.then(() => schreibeEinzeln(projekt, kuerzel));
  warteschlange = lauf.catch(() => undefined);
  return lauf;
}

async function schreibeEinzeln(projekt: Projekt, kuerzel: string): Promise<boolean> {
  if (!handle || (await handle.queryPermission({ mode: "readwrite" })) !== "granted") return false;
  const ordner = handle;
  const { name: dateiname, neu } = await freierDateiname(ordner, projekt, kuerzel);
  const datei = await ordner.getFileHandle(dateiname, { create: true });
  try {
    const schreiber = await datei.createWritable();
    try {
      await schreiber.write(JSON.stringify(projekt, null, 2));
      await schreiber.close();
    } catch (fehler) {
      await schreiber.abort().catch(() => undefined);
      throw fehler;
    }
  } catch (fehler) {
    // Eine eben angelegte Datei bliebe leer zurück (und mit jedem Versuch käme eine weitere dazu, solange der Platz fehlt).
    if (neu) await ordner.removeEntry(dateiname).catch(() => undefined);
    throw fehler;
  }
  const namen = leseNamen();
  const alt = namen[projekt.id];
  // Nur die eigene alte Datei wegräumen — nicht, was die Tabelle behauptet — und nicht die, die gerade geschrieben wurde:
  // Auf Windows und macOS ist „Test“ zu „test“ umzubenennen dieselbe Datei, auf Linux sind es zwei.
  if (alt && alt !== dateiname) {
    try {
      if ((await wemGehoert(ordner, alt, projekt.id)) === "eigen" && !(await (await ordner.getFileHandle(alt)).isSameEntry(datei))) {
        await ordner.removeEntry(alt);
      }
    } catch { /* war schon weg */ }
  }
  namen[projekt.id] = dateiname;
  merkeNamen(namen);
  merkeSicherung();
  return true;
}

export interface OrdnerDatei {
  name: string;
  /** Zeitpunkt der letzten Änderung; 0, wenn die Datei sich nicht lesen ließ. */
  geaendert: number;
}

/**
 * Die Projektdateien im Ordner, jüngste zuerst. Ein leerer Ordner ist eine leere Liste; ist der Ordner nicht
 * erreichbar oder nicht freigegeben, wirft sie — das ist nicht dasselbe wie „keine Projekte“.
 * Eine einzelne Datei, die sich nicht lesen lässt, steht trotzdem in der Liste (ohne Zeit), damit die übrigen bleiben.
 */
export async function listeOrdnerDateien(): Promise<OrdnerDatei[]> {
  handle ??= await leseHandle();
  if (!handle) throw new Error("Kein Ordner verbunden.");
  if ((await handle.queryPermission({ mode: "readwrite" })) !== "granted") throw new Error("Der Ordner ist nicht freigegeben.");
  const dateien: OrdnerDatei[] = [];
  for await (const [name, eintrag] of handle.entries()) {
    if (eintrag.kind !== "file" || !name.endsWith(DATEIENDUNG)) continue;
    let geaendert = 0;
    try { geaendert = (await (eintrag as FileSystemFileHandle).getFile()).lastModified; } catch { /* bleibt in der Liste */ }
    dateien.push({ name, geaendert });
  }
  return dateien.sort((a, b) => b.geaendert - a.geaendert);
}

export async function liesOrdnerDatei(name: string): Promise<File> {
  if (!handle) throw new Error("Kein Ordner verbunden.");
  return (await handle.getFileHandle(name)).getFile();
}

/** Was nach dem Sichern aller Projekte in den Ordner zu sagen ist: die Zahlen, wie sie sind. */
export function ordnerSicherungMeldung(geschrieben: number, gesamt: number): { kind: "ok" | "error"; text: string } {
  if (geschrieben >= gesamt) {
    return {
      kind: "ok",
      text: gesamt === 1
        ? `1 Projekt ist jetzt auch im Ordner „${ORDNERNAME}“ gesichert.`
        : `${gesamt} Projekte sind jetzt auch im Ordner „${ORDNERNAME}“ gesichert.`,
    };
  }
  if (geschrieben === 0) {
    return {
      kind: "error",
      text: `${gesamt === 1 ? "Das Projekt ließ" : "Die Projekte ließen"} sich nicht in den Ordner „${ORDNERNAME}“ schreiben. Ist er noch verbunden und freigegeben?`,
    };
  }
  const rest = gesamt - geschrieben;
  return {
    kind: "error",
    text: `${geschrieben} von ${gesamt} Projekten ${geschrieben === 1 ? "ist" : "sind"} im Ordner „${ORDNERNAME}“ gesichert. ${rest} ${rest === 1 ? "ließ" : "ließen"} sich nicht schreiben.`,
  };
}
