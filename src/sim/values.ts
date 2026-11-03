import { SimFehler } from "./errors";

function listenIndex(liste: unknown, index: unknown): { liste: unknown[]; index: number } {
  if (!Array.isArray(liste)) throw new SimFehler("Dieser Block braucht eine Liste.");
  // Wie int() in Python: 2.7 meint Position 2.
  const roh = typeof index === "boolean" ? Number(index) : index;
  if (typeof roh !== "number" || Number.isNaN(roh)) {
    throw new SimFehler("Die Position in einer Liste muss eine Zahl sein.");
  }
  const zahl = Math.trunc(roh);
  const position = zahl < 0 ? liste.length + zahl : zahl;
  if (position < 0 || position >= liste.length) {
    throw new SimFehler(liste.length === 0
      ? "Die Liste ist leer. Füge zuerst einen Wert hinzu."
      : `Position ${zahl} liegt außerhalb der Liste. Die Positionen beginnen bei 0 und enden bei ${liste.length - 1}.`);
  }
  return { liste, index: position };
}

export function listeLesen(liste: unknown, index: unknown): unknown {
  const ziel = listenIndex(liste, index);
  return ziel.liste[ziel.index];
}

export function listeSetzen(liste: unknown, index: unknown, wert: unknown): void {
  const ziel = listenIndex(liste, index);
  ziel.liste[ziel.index] = wert;
}

export function listeEntfernen(liste: unknown, index: unknown): void {
  const ziel = listenIndex(liste, index);
  ziel.liste.splice(ziel.index, 1);
}

/**
 * Eine Zahl als Text, so wie das Board sie ausgibt: ganze Zahlen ohne „.0“,
 * sonst auf vier Stellen gerundet. Muss zu text_von() in blocks/generator.ts passen.
 */
export function zahlAlsText(zahl: number): string {
  if (Number.isNaN(zahl)) return "nan";
  if (!Number.isFinite(zahl)) return zahl < 0 ? "-inf" : "inf";
  // Ganze Zahlen bleiben, wie sie sind: Math.round(zahl * 1e4) / 1e4 macht aus 123456789012345 sonst 123456789012345.02.
  if (Number.isInteger(zahl)) return String(Math.trunc(zahl) || 0);
  const gerundet = Math.round(zahl * 1e4) / 1e4;
  return Number.isInteger(gerundet) ? String(Math.trunc(gerundet) || 0) : String(gerundet);
}

/** Text → Zahl wie int() und dann float() in Python; sonst ein erklärender Fehler. */
export function zahlAusText(text: unknown): number {
  if (typeof text !== "string") throw new SimFehler("Hier wird ein Text gebraucht.");
  const kurz = text.trim();
  if (/^[+-]?\d+$/.test(kurz)) return Number.parseInt(kurz, 10);
  const sonder = /^([+-]?)(nan|inf|infinity)$/i.exec(kurz);
  if (sonder) return sonder[2].toLowerCase() === "nan" ? Number.NaN : sonder[1] === "-" ? -Infinity : Infinity;
  if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(kurz)) return Number(kurz);
  throw new SimFehler(`„${text}“ ist keine Zahl und lässt sich nicht umwandeln.`);
}

export interface VariablenAnzeige {
  name: string;
  typ: string;
  text: string;
  /** Bei Farben: die Farbe als #rrggbb für einen Farbfleck. */
  farbe?: string;
}

function alsHex(wert: unknown): string | undefined {
  if (typeof wert === "string" && /^#[0-9a-fA-F]{6}$/.test(wert)) return wert.toLowerCase();
  if (Array.isArray(wert) && wert.length === 3 && wert.every((t) => typeof t === "number")) {
    return `#${wert.map((t) => Math.max(0, Math.min(255, Math.round(t))).toString(16).padStart(2, "0")).join("")}`;
  }
  return undefined;
}

/** Ein Variablenwert in lesbarer Form für die Variablenleiste. */
export function zeigeVariable(name: string, typ: string, wert: unknown): VariablenAnzeige {
  const rein = (w: unknown): string => {
    if (w === undefined) return "–";
    if (typeof w === "boolean") return w ? "wahr" : "falsch";
    if (typeof w === "number") return zahlAlsText(w);
    if (typeof w === "string") return `„${w}“`;
    if (Array.isArray(w)) {
      // Lange Listen (etwa in einer Endlosschleife gefüllt) werden gekürzt.
      const teile = w.slice(0, 12).map(rein);
      return `[${teile.join(", ")}${w.length > 12 ? `, … (${w.length})` : ""}]`;
    }
    return "–";
  };
  if (typ === "Farbe") {
    const farbe = alsHex(wert);
    return { name, typ, text: farbe ?? rein(wert), farbe };
  }
  return { name, typ, text: rein(wert) };
}

export function rechne(operation: string, a: number | boolean, b: number | boolean): number {
  // In Python sind True und False beim Rechnen 1 und 0.
  if (typeof a === "boolean") a = Number(a);
  if (typeof b === "boolean") b = Number(b);
  if (typeof a !== "number" || typeof b !== "number") throw new SimFehler("Zum Rechnen werden zwei Zahlen benötigt.");
  if ((operation === "DIVIDE" && b === 0) || (operation === "POWER" && a === 0 && b < 0)) {
    throw new SimFehler("Durch 0 kannst du nicht teilen. Ändere die Zahl im Rechenblock.");
  }
  switch (operation) {
    case "ADD": return a + b;
    case "MINUS": return a - b;
    case "MULTIPLY": return a * b;
    case "DIVIDE": return a / b;
    case "POWER": return a ** b;
    default: throw new SimFehler("Diese Rechenart ist unbekannt.");
  }
}
