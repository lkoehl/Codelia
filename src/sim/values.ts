import { SimFehler } from "./errors";

function listenIndex(liste: unknown, index: unknown): { liste: unknown[]; index: number } {
  if (!Array.isArray(liste)) throw new SimFehler("Dieser Block braucht eine Liste.");
  const zahl = typeof index === "boolean" ? Number(index) : index;
  if (typeof zahl !== "number" || !Number.isInteger(zahl)) {
    throw new SimFehler("Die Position in einer Liste muss eine ganze Zahl sein.");
  }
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
