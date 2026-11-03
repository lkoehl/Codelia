// Die Probe am Board: sechs lesende Fragen über die rohe REPL. Sie sagen, was die Firmware am echten
// Gerät versteht (os.size? os.stat?) und ob main.py so lang ist wie das, was gesendet wurde (der Inhalt
// selbst wird nicht verglichen). Nichts wird geschrieben. Ohne Gerät läuft sie gegen das Fakeboard
// (scripts/boardcheck.mjs); Auswertung und Anzeige stehen in src/pwa/boardpruefung.ts.

import { TREIBER_MODULE } from "../hex/treiber";
import { ersetzeSteuerzeichen } from "./protokoll";

export type MessungsId = "firmware" | "speicher" | "dateien" | "groesse" | "status" | "inhalt";

/** Eine Frage an das Board, so wie sie die rohe REPL bekommt. */
export const MESSUNGEN: ReadonlyArray<{ id: MessungsId; skript: string }> = [
  { id: "firmware", skript: "import os\r\nprint(os.uname())" },
  { id: "speicher", skript: "import gc\r\nprint(gc.mem_free())" },
  { id: "dateien", skript: "import os\r\nprint(os.listdir())" },
  { id: "groesse", skript: "import os\r\nprint(os.size('main.py'))" },
  { id: "status", skript: "import os\r\nprint(os.stat('main.py'))" },
  { id: "inhalt", skript: "print(len(open('main.py','rb').read()))" },
];

/** Die Antwort des Boards auf eine Frage. */
export interface Messung {
  id: MessungsId;
  /** Hat das Board geantwortet, statt einen Fehler zu melden? */
  ok: boolean;
  /** Die Antwort in einer Zeile, oder die letzte Zeile der Fehlermeldung. */
  wert: string;
}

export interface BoardProbe {
  /**
   * ok: das Board hat auf alles geantwortet (einzelne Fragen können trotzdem Fehler melden);
   * keine-antwort: die rohe REPL meldet sich nicht oder bricht ab;
   * nicht-verbunden / beschaeftigt: es wurde nichts gefragt.
   */
  stand: "ok" | "keine-antwort" | "nicht-verbunden" | "beschaeftigt";
  messungen: Messung[];
  /** Was die letzte gelungene Übertragung auf das Board gelegt hat (Dateiname → Bytes); leer, wenn seit dem Verbinden nichts übertragen wurde. */
  erwartet: Record<string, number>;
}

const MAX_WERT = 400;

/** Die Dateien, die Codelia selbst auf das Board schreibt; ihre Namen dürfen im Bericht stehen. */
const EIGENE_DATEIEN = new Set(["main.py", ...TREIBER_MODULE.map((modul) => `${modul}.py`)]);

/**
 * Ersetzt in der Dateiliste („['main.py', 'a.py']“) jeden Namen außer den eigenen durch „…“. Ein Calliope, der schon
 * in einer Klasse war, trägt Dateien mit Namen von Kindern (Max_Mustermann_Klasse9b.py); sie gehören nicht in einen
 * Bericht, der in eine Nachricht eingefügt wird. Python schreibt einen Namen mit Apostroph in doppelte Anführungszeichen.
 */
function ohneFremdeNamen(liste: string): string {
  return liste.replace(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g, (_treffer, einfach?: string, doppelt?: string) => {
    const name = einfach ?? doppelt ?? "";
    return EIGENE_DATEIEN.has(name) ? `'${name}'` : "'…'";
  });
}

/** Macht aus Ausgabe und Fehlerausgabe einer Frage eine Messung. */
export function leseMessung(id: MessungsId, ausgabe: string, fehler: string): Messung {
  const kurz = (text: string) => {
    const sauber = ersetzeSteuerzeichen(text);
    return sauber.length > MAX_WERT ? `${sauber.slice(0, MAX_WERT)}…` : sauber;
  };
  if (fehler) return { id, ok: false, wert: kurz((fehler.split("\n").pop() ?? fehler).trim()) };
  // Erst ersetzen, dann kürzen: Die Namen sind danach kurz, und main.py bleibt länger in der Liste sichtbar.
  const antwort = id === "dateien" ? ohneFremdeNamen(ausgabe) : ausgabe;
  return { id, ok: true, wert: kurz(antwort.replace(/\s*\n\s*/g, " ").trim()) };
}
