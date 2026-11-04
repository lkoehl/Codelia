import { SimFehler } from "./errors";

const FEHLT_WERT = "Eine Variable hat noch keinen Wert. Gib ihr zuerst einen Wert.";

/** Eine Liste, die da ist: ohne Wert (Startwert vor der Deklaration) und alles andere als eine Liste ist ein Fehler. */
function pruefeListe(liste: unknown): unknown[] {
  if (istOhneWert(liste)) throw new SimFehler(FEHLT_WERT);
  if (!Array.isArray(liste)) throw new SimFehler("Dieser Block braucht eine Liste.");
  return liste;
}

function listenIndex(listeWert: unknown, index: unknown): { liste: unknown[]; index: number } {
  const liste = pruefeListe(listeWert);
  // Wie int() in Python: 2.7 meint Position 2, der Text „1“ Position 1, „1.5“ ist ein Fehler.
  const zahl = ganzeZahl(index);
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

/** len(liste): Eine Liste ohne Wert ist auch auf dem Board ein Fehler (None hat keine Länge). */
export function listeLaenge(liste: unknown): number {
  return pruefeListe(liste).length;
}

/** liste.append(wert): Auf None bricht das Board ab. */
export function listeAnhaengen(liste: unknown, wert: unknown): void {
  pruefeListe(liste).push(wert);
}

/** `not liste`: Auch eine Liste ohne Wert (None) gilt auf dem Board als leer, das Programm läuft weiter. */
export function listeIstLeer(liste: unknown): boolean {
  return istOhneWert(liste) || (Array.isArray(liste) && liste.length === 0);
}

/**
 * Ganzzahlige Zufallszahl wie die Hilfsfunktion zufall() auf dem Board: Beide Grenzen werden wie mit int()
 * abgeschnitten, vertauschte Grenzen getauscht. `zufall` liefert eine Zahl von 0 bis unter 1 (für Tests festlegbar).
 */
export function zufallszahl(von: unknown, bis: unknown, zufall: () => number): number {
  let klein = ganzeZahl(von);
  let gross = ganzeZahl(bis);
  if (klein > gross) [klein, gross] = [gross, klein];
  return Math.floor(zufall() * (gross - klein + 1)) + klein;
}

/**
 * round(x, 4) wie Python und das Board: Liegt die Zahl genau in der Mitte zwischen zwei Werten
 * (nur ungerade Vielfache von 1/32 sind im Binären so genau, etwa 0.03125), gewinnt die gerade
 * Ziffer: 0.0312, nicht 0.0313. Math.round würde immer aufrunden.
 */
function aufVierStellen(zahl: number): number {
  const produkt = zahl * 1e4;
  const unten = Math.floor(produkt);
  if (produkt - unten === 0.5) return (unten % 2 === 0 ? unten : unten + 1) / 1e4;
  return Math.round(produkt) / 1e4;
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
  const gerundet = aufVierStellen(zahl);
  return Number.isInteger(gerundet) ? String(Math.trunc(gerundet) || 0) : String(gerundet);
}

/** Unterstriche dürfen wie in Python (und in der Firmware) Ziffern trennen: 1_000 ist 1000, 1__0 und _1 nicht. */
const MIT_UNTERSTRICHEN = /^[+-]?(?:\d+(?:_\d+)*)?(?:\.(?:\d+(?:_\d+)*)?)?(?:[eE][+-]?\d+(?:_\d+)*)?$/;

/**
 * Text → Zahl wie int() und dann float() in Python; sonst ein erklärender Fehler. Eine Zahl, die über ein
 * Listenelement hierher kommt, geht wie bei int() durch (2.9 wird 2); ein fehlender Wert ist ein Fehler.
 */
export function zahlAusText(text: unknown): number {
  if (typeof text === "boolean") return Number(text);
  if (typeof text === "number") {
    if (Number.isNaN(text)) return text;
    if (!Number.isFinite(text)) throw new SimFehler("Hier wird eine Zahl gebraucht. „unendlich“ geht nicht.");
    return Math.trunc(text);
  }
  if (text === undefined || text === null) throw new SimFehler(FEHLT_WERT);
  if (typeof text !== "string") throw new SimFehler("Hier wird ein Text gebraucht.");
  const roh = text.trim();
  const kurz = roh.includes("_") && MIT_UNTERSTRICHEN.test(roh) ? roh.replace(/_/g, "") : roh;
  if (/^[+-]?\d+$/.test(kurz)) return Number.parseInt(kurz, 10);
  const sonder = /^([+-]?)(nan|inf|infinity)$/i.exec(kurz);
  if (sonder) return sonder[2].toLowerCase() === "nan" ? Number.NaN : sonder[1] === "-" ? -Infinity : Infinity;
  if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(kurz)) return Number(kurz);
  throw new SimFehler(`„${text}“ ist keine Zahl und lässt sich nicht umwandeln.`);
}

/** Ein Text, wie Python ihn in einer Liste schreibt (repr): meist ', bei einem Apostroph im Text ", Backslash verdoppelt. */
export function textInListe(text: string): string {
  const anfuehrung = text.includes("'") && !text.includes('"') ? '"' : "'";
  let aus = "";
  for (const zeichen of text) {
    if (zeichen === "\\") aus += "\\\\";
    else if (zeichen === anfuehrung) aus += `\\${zeichen}`;
    else if (zeichen === "\n") aus += "\\n";
    else if (zeichen === "\r") aus += "\\r";
    else if (zeichen === "\t") aus += "\\t";
    else if (zeichen < " " || zeichen === "\x7f") aus += `\\x${zeichen.charCodeAt(0).toString(16).padStart(2, "0")}`;
    else aus += zeichen;
  }
  return anfuehrung + aus + anfuehrung;
}

/**
 * Eine Zahl in einer Liste. Das Board schreibt Kommazahlen dort mit bis zu sieben Stellen und ab 1e-5
 * mit Exponent (0.3333333, 5e-05); ob eine ganze Zahl 1 oder 1.0 ist, weiß JavaScript nicht und der
 * Simulator schreibt 1 (docs/DATENTYPEN.md).
 */
export function zahlInListe(zahl: number): string {
  if (Number.isNaN(zahl)) return "nan";
  if (!Number.isFinite(zahl)) return zahl < 0 ? "-inf" : "inf";
  if (Number.isInteger(zahl)) return String(Math.trunc(zahl) || 0);
  const [mantisse, exponent] = zahl.toExponential(6).split("e");
  const hochzahl = Number(exponent);
  if (hochzahl < -4) {
    const kurz = mantisse.includes(".") ? mantisse.replace(/0+$/, "").replace(/\.$/, "") : mantisse;
    return `${kurz}e${hochzahl < 0 ? "-" : "+"}${String(Math.abs(hochzahl)).padStart(2, "0")}`;
  }
  return String(Number(zahl.toPrecision(7)));
}

/** Ein Listenelement als Text, so wie das Board die Liste schreibt. */
export function elementAlsText(wert: unknown): string {
  if (typeof wert === "string") return textInListe(wert);
  if (typeof wert === "number") return zahlInListe(wert);
  if (typeof wert === "boolean") return wert ? "True" : "False";
  if (wert === null || wert === undefined) return "None";
  if (Array.isArray(wert)) return `[${wert.map(elementAlsText).join(", ")}]`;
  return String(wert);
}

/** Mehr als so viele Bytes Text passen nicht in eine Funknachricht des Boards. */
export const FUNK_MAX_BYTES = 29;

/**
 * Was das Board von einer Funknachricht wirklich sendet: nur Text; das Funkpaket fasst 32 Bytes, drei davon
 * sind Kopf, der Rest wird still abgeschnitten (aus drv_radio.c gelesen, nicht am Gerät geprüft). Umlaute
 * zählen zwei Bytes; ein zerschnittenes Zeichen wird zu „�“.
 */
export function funkText(nachricht: unknown): string {
  if (typeof nachricht !== "string") {
    throw new SimFehler(istOhneWert(nachricht) ? FEHLT_WERT : "Funk kann nur Text senden. Wandle die Zahl vorher mit „Text aus“ um.");
  }
  const bytes = new TextEncoder().encode(nachricht);
  return bytes.length > FUNK_MAX_BYTES ? new TextDecoder().decode(bytes.slice(0, FUNK_MAX_BYTES)) : nachricht;
}

/** Was „zeige Text“ anzeigen kann: Text und Zahlen. Ein fehlender Wert oder eine Liste ist auf dem Board ein Fehler. */
export function anzeigeText(wert: unknown, alsText: (wert: unknown) => string): string {
  if (istOhneWert(wert)) throw new SimFehler(FEHLT_WERT);
  if (Array.isArray(wert)) throw new SimFehler("Eine Liste lässt sich nicht als Text anzeigen. Wandle sie vorher mit „Text verbinden“ um.");
  return alsText(wert);
}

/** Ganze Zahl wie int() in Python: Nachkommastellen fallen weg, ein Text muss eine ganze Zahl sein. */
export function ganzeZahl(wert: unknown): number {
  if (typeof wert === "boolean") return Number(wert);
  if (typeof wert === "number") {
    if (!Number.isFinite(wert)) throw new SimFehler("Hier wird eine Zahl gebraucht. „nan“ und „unendlich“ gehen nicht.");
    return Math.trunc(wert);
  }
  if (typeof wert === "string") {
    const kurz = wert.trim();
    if (/^[+-]?\d+(?:_\d+)*$/.test(kurz)) return Number.parseInt(kurz.replace(/_/g, ""), 10);
    throw new SimFehler(`„${wert}“ ist keine ganze Zahl und lässt sich nicht umwandeln.`);
  }
  if (wert === undefined || wert === null) throw new SimFehler(FEHLT_WERT);
  throw new SimFehler("Hier wird eine Zahl gebraucht.");
}

type Wertart = "Zahl" | "Wahrheitswert" | "Text" | "Liste" | "Wert";
const art = (wert: unknown): Wertart =>
  typeof wert === "number" ? "Zahl" : typeof wert === "boolean" ? "Wahrheitswert" : typeof wert === "string" ? "Text" : Array.isArray(wert) ? "Liste" : "Wert";
const MIT_ARTIKEL: Record<Wertart, string> = {
  Zahl: "Eine Zahl", Wahrheitswert: "Ein Wahrheitswert", Text: "Ein Text", Liste: "Eine Liste", Wert: "Ein Wert",
};
const ARTIKEL_KLEIN: Record<Wertart, string> = {
  Zahl: "eine Zahl", Wahrheitswert: "ein Wahrheitswert", Text: "ein Text", Liste: "eine Liste", Wert: "ein Wert",
};

const istZahlenartig = (wert: unknown): wert is number | boolean => typeof wert === "number" || typeof wert === "boolean";
function istOhneWert(wert: unknown): boolean {
  return wert === undefined || wert === null;
}

/** == wie in Python: Zahlen und Wahrheitswerte nach Wert (True ist 1), Texte nach Zeichen, Listen Element für Element, alles andere ungleich. */
export function pythonGleich(a: unknown, b: unknown): boolean {
  if (istZahlenartig(a) && istZahlenartig(b)) return Number(a) === Number(b);
  if (typeof a === "string" && typeof b === "string") return a === b;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((element, i) => pythonGleich(element, b[i]));
  if (istOhneWert(a) && istOhneWert(b)) return true;
  return false;
}

/** Ordnung wie in Python: -1, 0, 1 — oder NaN, wenn eine Seite „nan“ ist; Zahl mit Text oder ein fehlender Wert ist ein Fehler. */
function pythonOrdnung(a: unknown, b: unknown): number {
  if (istZahlenartig(a) && istZahlenartig(b)) {
    const x = Number(a);
    const y = Number(b);
    return x < y ? -1 : x > y ? 1 : x === y ? 0 : Number.NaN;
  }
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  if (Array.isArray(a) && Array.isArray(b)) {
    // Wie Python: die erste Stelle suchen, an der die Listen nicht gleich sind, und nur dort der Größe nach vergleichen.
    const gemeinsam = Math.min(a.length, b.length);
    for (let i = 0; i < gemeinsam; i++) if (!pythonGleich(a[i], b[i])) return pythonOrdnung(a[i], b[i]);
    return a.length < b.length ? -1 : a.length > b.length ? 1 : 0;
  }
  if (istOhneWert(a) || istOhneWert(b)) throw new SimFehler(`${FEHLT_WERT} Vorher lässt sie sich nicht vergleichen.`);
  throw new SimFehler(`${MIT_ARTIKEL[art(a)]} und ${ARTIKEL_KLEIN[art(b)]} lassen sich nicht der Größe nach vergleichen.`);
}

/** Der Vergleichsblock mit den Regeln des Boards. op ist die Auswahl des Blocks: EQ, NEQ, LT, LTE, GT, GTE. */
export function vergleiche(op: string, a: unknown, b: unknown): boolean {
  if (op === "EQ") return pythonGleich(a, b);
  if (op === "NEQ") return !pythonGleich(a, b);
  const ordnung = pythonOrdnung(a, b);
  switch (op) {
    case "LT": return ordnung < 0;
    case "LTE": return ordnung <= 0;
    case "GT": return ordnung > 0;
    case "GTE": return ordnung >= 0;
    default: throw new SimFehler("Diese Vergleichsart ist unbekannt.");
  }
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

/** Eine Zahl für „Rest“ und „runden“: Wahrheitswerte zählen als 1 und 0, ein fehlender Wert und alles andere ist ein Fehler. */
function rechenzahl(wert: unknown, wozu: string): number {
  if (typeof wert === "boolean") return Number(wert);
  if (typeof wert === "number") return wert;
  if (istOhneWert(wert)) throw new SimFehler(FEHLT_WERT);
  throw new SimFehler(`${wozu} wird eine Zahl benötigt.`);
}

/** Der Rest einer Division wie in Python: Er hat das Vorzeichen des Teilers (−7 Rest 3 ist 2), nicht des Teilers von JavaScript (−1). */
export function rest(a: unknown, b: unknown): number {
  const x = rechenzahl(a, "Für den Rest");
  const y = rechenzahl(b, "Für den Rest");
  if (y === 0) throw new SimFehler("Durch 0 kannst du nicht teilen. Ändere die Zahl im Rechenblock.");
  const r = x % y;
  return r !== 0 && (r < 0) !== (y < 0) ? r + y : r;
}

/** Runden wie in der Schule (2,5 wird 3, −2,5 wird −3), auf- und abrunden wie math.ceil und math.floor. Das Ergebnis ist eine ganze Zahl. */
export function runden(art: string, wert: unknown): number {
  const x = rechenzahl(wert, "Zum Runden");
  if (!Number.isFinite(x)) throw new SimFehler("Hier wird eine Zahl gebraucht. „nan“ und „unendlich“ lassen sich nicht runden.");
  const n = Math.trunc(x);
  if (art === "ROUNDUP") return x > n ? n + 1 : n;
  if (art === "ROUNDDOWN") return x < n ? n - 1 : n;
  return (x >= 0 ? Math.trunc(x + 0.5) : -Math.trunc(-x + 0.5)) || 0;
}

export function rechne(operation: string, a: number | boolean, b: number | boolean): number {
  // In Python sind True und False beim Rechnen 1 und 0.
  if (typeof a === "boolean") a = Number(a);
  if (typeof b === "boolean") b = Number(b);
  if (istOhneWert(a) || istOhneWert(b)) throw new SimFehler(FEHLT_WERT);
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
