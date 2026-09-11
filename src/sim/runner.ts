// Führt das erzeugte JavaScript aus.
//
// Der Code läuft in einer async-Funktion, deren einziges Argument die
// Maschine ist. Er kommt aus dem eigenen Generator, nicht von außen —
// hier wird nichts Fremdes ausgeführt.

import { SimFehler, SimGestoppt, type Maschine } from "./machine";

const AsyncFunction = Object.getPrototypeOf(async function () {})
  .constructor as new (...args: string[]) => (m: Maschine) => Promise<void>;

export async function fuehreAus(m: Maschine, code: string): Promise<void> {
  const programm = new AsyncFunction("m", code);
  await programm(m);
}

/** Macht aus einer Ausnahme einen Satz, der einem Kind weiterhilft. */
export function fehlertext(fehler: unknown): string {
  if (fehler instanceof SimGestoppt) return "";
  if (fehler instanceof SimFehler) return fehler.message;
  if (fehler instanceof RangeError) {
    return "Das Programm hat sich verzettelt — vermutlich ruft sich etwas endlos selbst auf.";
  }
  if (fehler instanceof Error) {
    return `Das Programm ist stehen geblieben: ${fehler.message}`;
  }
  return "Das Programm ist stehen geblieben.";
}
