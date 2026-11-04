// Projekte als Datei weitergeben — der einzige Weg, etwas von einem Gerät auf
// ein anderes zu bekommen, solange es bewusst keine Cloud gibt.
import {
  FORMAT_VERSION,
  neueId,
  type Projekt,
} from "./storage";
import { projektBereiche } from "./areas";
import { pruefeArbeitsraum, UnbekannteBloeckeFehler, type PruefOptionen } from "./workspace";
import { ladeDateiHerunter } from "./download";
import { merkeSicherung } from "./sicherung";
import { istStufe } from "../blocks/toolbox";
import { AUFGABE_TYP, istAufgabeDatei, liesAufgabeDatei, projektAusAufgabe, type AufgabenInfo } from "./aufgabe";
import { kannMigrieren, migriereAufNeueste } from "./migrationen";

/** Was beim Lesen einer Datei zusätzlich eingestellt oder gemeldet werden kann. */
export interface ImportOptionen extends PruefOptionen {
  /** Hier landen Hinweise („Die Aufgabe in diesem Projekt konnte nicht gelesen werden …“); gelesen wird trotzdem. */
  hinweise?: string[];
  /** Die Änderungszeit aus der Datei übernehmen (Sicherungen) statt „jetzt“. */
  behalteZeit?: boolean;
}

export interface UebersprungenesProjekt {
  /** Platz in der Sicherung, ab 1. */
  nummer: number;
  /** Der Name des Projekts, leer wenn die Datei keinen hat. */
  name: string;
  grund: string;
}

export interface SammlungsOptionen extends ImportOptionen {
  /** Beschädigte Projekte weglassen, statt die ganze Sicherung abzulehnen; sie landen in `uebersprungen`. */
  beschaedigteUeberspringen?: boolean;
  uebersprungen?: UebersprungenesProjekt[];
  /** Die gelesenen Projekte, deren Aufgabenkarte sich nicht lesen ließ (sie kommen ohne Karte zurück). */
  ohneAufgabenkarte?: Projekt[];
}

const megabyte = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`;

const beschreibe = (u: Pick<UebersprungenesProjekt, "nummer" | "name">) => (u.name ? `„${u.name}“` : `Nr. ${u.nummer}`);

/** Mindestens ein Projekt der Sicherung ist beschädigt. Die Meldung nennt das erste, `beschaedigt` hat alle. */
export class SammlungBeschaedigtFehler extends Error {
  constructor(readonly gesamt: number, readonly beschaedigt: readonly UebersprungenesProjekt[]) {
    super(`Projekt ${beschreibe(beschaedigt[0])} in der Sicherung: ${beschaedigt[0].grund}`);
  }
}

export const DATEIENDUNG = ".codelia.json";
export const SAMMLUNG_DATEIENDUNG = ".codelia-sammlung.json";
const SAMMLUNG_FORMAT = "codelia-projektsammlung";

/** Einzelprojekte und Aufgabendateien: Mehr ist beschädigt oder falsch benannt. */
const MAX_EINZELDATEI = 5 * 1024 * 1024;
/** Eine Sicherung hält alle Projekte eines Geräts (Lehrkräfte mit mehreren Kursen); der Export prüft dieselbe Grenze, die der Import liest. */
const MAX_SAMMLUNG = 64 * 1024 * 1024;

/** Macht aus einem Projektnamen einen brauchbaren Dateinamen. */
export function dateinameFuer(name: string, kuerzel = ""): string {
  const vorne = bereinigeFuerDateiname(kuerzel);
  // Dateisysteme lehnen Namen über 255 Byte ab; Umlaute zählen doppelt. 60 Zeichen bleiben weit darunter.
  const mitte = bereinigeFuerDateiname(name).slice(0, 60).replace(/-+$/g, "");
  return (vorne ? `${vorne}-` : "") + (mitte || "projekt") + DATEIENDUNG;
}

function bereinigeFuerDateiname(text: string): string {
  return text
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

/** Der Dateiname einer Sicherung: Mit dem Kürzel der Schülerin oder des Schülers, damit 25 Sicherungen in einem Ordner nicht gleich heißen. */
export function sammlungsDateiname(kuerzel = ""): string {
  const vorne = bereinigeFuerDateiname(kuerzel).slice(0, 20);
  return (vorne ? `${vorne}-` : "") + `codelia-sicherung${SAMMLUNG_DATEIENDUNG}`;
}

export function exportiereProjekt(projekt: Projekt, kuerzel = ""): void {
  ladeDateiHerunter(JSON.stringify(projekt, null, 2), dateinameFuer(projekt.name, kuerzel));
  merkeSicherung();
}

/**
 * Sichert alle lokalen Projekte in einer einzigen, portablen Datei. Wirft, bevor etwas heruntergeladen wird, wenn
 * die Datei größer würde, als Codelia sie wieder einliest: Sonst steht „gesichert“ da, und die Wiederherstellung scheitert.
 */
export function exportiereProjektsammlung(projekte: readonly Projekt[], kuerzel = ""): void {
  const inhalt = {
    typ: SAMMLUNG_FORMAT,
    formatVersion: FORMAT_VERSION,
    erstelltAm: new Date().toISOString(),
    projekte,
  };
  const datei = new Blob([JSON.stringify(inhalt, null, 2)], { type: "application/json" });
  if (datei.size > MAX_SAMMLUNG) {
    throw new Error(`Diese Sicherung wäre größer als ${megabyte(MAX_SAMMLUNG)} und ließe sich nicht wieder einlesen. Lösche Projekte, die du nicht mehr brauchst, und versuche es noch einmal.`);
  }
  ladeDateiHerunter(datei, sammlungsDateiname(kuerzel));
  merkeSicherung();
}

/**
 * Liest eine zuvor exportierte Datei.
 *
 * Das Ergebnis behält die id aus der Datei, damit dasselbe Projekt nicht bei
 * jedem Öffnen eine neue Kopie wird. Gibt es die id hier schon, entscheidet
 * der Aufrufer zwischen Ersetzen und Kopie.
 *
 * Wirft mit erklärendem Text, wenn die Datei nicht passt.
 */
export async function importiereProjekt(datei: File, optionen: ImportOptionen = {}): Promise<Projekt> {
  return (await importiereDatei(datei, optionen)).projekt;
}

/**
 * Wie importiereProjekt, sagt aber zusätzlich, ob es eine Aufgabendatei der
 * Lehrkraft war. Aus ihr entsteht ein neues Projekt; ein gesichertes
 * Schülerprojekt mit Aufgabe behält dagegen seine Kennung.
 */
export async function importiereDatei(
  datei: File,
  optionen: ImportOptionen = {},
): Promise<{ projekt: Projekt; ausAufgabendatei: boolean; hinweise: string[] }> {
  const wert = await liesJson(datei);
  const hinweise = optionen.hinweise ?? [];
  // Eine Aufgabendatei der Lehrkraft wird zu einem neuen Projekt mit Aufgabenkarte.
  if (istAufgabeDatei(wert)) {
    return { projekt: projektAusAufgabe(liesAufgabeDatei(wert, optionen)), ausAufgabendatei: true, hinweise };
  }
  if ((wert as { typ?: unknown } | null)?.typ === SAMMLUNG_FORMAT) {
    throw new Error("Das ist eine Projektsicherung mit mehreren Projekten. Öffne sie im Fenster „Projekte“: Klappe „Alle Projekte sichern“ auf und wähle „Sicherung wiederherstellen“.");
  }
  return { projekt: projektAusWert(wert, true, { ...optionen, hinweise }), ausAufgabendatei: false, hinweise };
}

/**
 * Liest eine vollständige Sicherung. Ist ein Projekt darin beschädigt, scheitert sie ganz (mit dem Namen des
 * Projekts): Es entsteht nie eine halbe Wiederherstellung, von der niemand weiß. Wer sich dafür entscheidet,
 * bekommt mit `beschaedigteUeberspringen` die übrigen Projekte und in `uebersprungen` die Liste der anderen.
 */
export async function importiereProjektsammlung(datei: File, optionen: SammlungsOptionen = {}): Promise<Projekt[]> {
  const wert = await liesJson(datei, MAX_SAMMLUNG, "Projektsicherung");
  const sammlung = wert as {
    typ?: unknown;
    formatVersion?: unknown;
    projekte?: unknown;
  } | null;
  if (
    !sammlung ||
    sammlung.typ !== SAMMLUNG_FORMAT ||
    !kannMigrieren(sammlung.formatVersion) || sammlung.formatVersion < 3 ||
    !Array.isArray(sammlung.projekte)
  ) {
    const andereFassung = sammlung?.typ === SAMMLUNG_FORMAT && sammlung.formatVersion !== undefined &&
      (!kannMigrieren(sammlung.formatVersion) || sammlung.formatVersion < 3);
    if (andereFassung) {
      // Von Hand bearbeitet kann die Angabe alles sein; ein Objekt hieße „[object Object]“. Genannt wird nur Zahl oder Text.
      const angabe = sammlung?.formatVersion;
      const format = typeof angabe === "number" || typeof angabe === "string" ? angabe : "unbekannt";
      throw new Error(`Diese Projektsicherung stammt aus einer anderen Fassung von Codelia (Format ${format}) und lässt sich nicht öffnen.`);
    }
    throw new Error("Diese Datei ist keine Codelia-Projektsicherung.");
  }
  if (sammlung.projekte.length === 0) {
    throw new Error("In dieser Projektsicherung sind keine Projekte enthalten.");
  }
  const gelesen: Projekt[] = [];
  const beschaedigt: UebersprungenesProjekt[] = [];
  // Alle Projekte mit unbekannten Blöcken werden gesammelt, nicht nur das erste: Die Rückfrage soll den ganzen Verlust nennen.
  const unbekannt: { projekt: string; fehler: UnbekannteBloeckeFehler }[] = [];
  sammlung.projekte.forEach((p, index) => {
    // Eigene Hinweise je Projekt, damit sich sagen lässt, welche Projekte ohne Aufgabenkarte zurückkommen.
    const eigene: string[] = [];
    try {
      const projekt = projektAusWert(p, false, { ...optionen, behalteZeit: true, hinweise: eigene });
      gelesen.push(projekt);
      if (eigene.length) optionen.ohneAufgabenkarte?.push(projekt);
    } catch (fehler) {
      if (!(fehler instanceof Error)) throw fehler;
      const name = (p as { name?: unknown } | null)?.name;
      const projekt = { nummer: index + 1, name: typeof name === "string" ? name.trim().slice(0, 40) : "" };
      if (fehler instanceof UnbekannteBloeckeFehler) unbekannt.push({ projekt: beschreibe(projekt), fehler });
      else beschaedigt.push({ ...projekt, grund: fehler.message });
    } finally {
      optionen.hinweise?.push(...eigene);
    }
  });
  if (unbekannt.length) {
    // Die Rückfrage („ohne diese Blöcke wiederherstellen?“) soll sagen, wo und wie viele Blöcke fehlen.
    const summe = (wert: (f: UnbekannteBloeckeFehler) => number) => unbekannt.reduce((s, u) => s + wert(u.fehler), 0);
    throw new UnbekannteBloeckeFehler(summe((f) => f.anzahl), summe((f) => f.mitverloren), unbekannt[0].projekt, unbekannt.length - 1);
  }
  if (beschaedigt.length) {
    if (!optionen.beschaedigteUeberspringen || gelesen.length === 0) throw new SammlungBeschaedigtFehler(sammlung.projekte.length, beschaedigt);
    optionen.uebersprungen?.push(...beschaedigt);
  }
  return gelesen;
}

/** Wie viele der neu gespeicherten Projekte ohne ihre Aufgabenkarte zurückkommen (schon vorhandene werden nicht angefasst, also fehlt dort nichts). */
export function zaehleOhneAufgabenkarte(neu: readonly Projekt[], ohneKarte: readonly Projekt[]): number {
  const ohne = new Set(ohneKarte);
  return neu.filter((projekt) => ohne.has(projekt)).length;
}

/** Der Hinweis nach dem Wiederherstellen einer Sicherung; `ohneKarte` zählt nur Projekte, die wirklich neu gespeichert wurden. */
export function sammlungsMeldung(ergebnis: { neu: number; doppelt: number; uebersprungen: readonly UebersprungenesProjekt[]; ohneKarte: number }): { kind: "ok" | "error"; text: string } {
  const { neu, doppelt, uebersprungen, ohneKarte } = ergebnis;
  const teile = [
    neu === 0 && doppelt > 0
      ? `${doppelt === 1 ? "Das Projekt ist" : `Alle ${doppelt} Projekte sind`} schon da, nichts wurde doppelt angelegt.`
      : `${neu} ${neu === 1 ? "Projekt wurde" : "Projekte wurden"} wiederhergestellt${doppelt ? `, ${doppelt} ${doppelt === 1 ? "war" : "waren"} schon da` : ""}.`,
  ];
  if (uebersprungen.length) {
    const namen = uebersprungen.slice(0, 3).map(beschreibe).join(", ");
    teile.push(`${uebersprungen.length} beschädigt und übersprungen: ${namen}${uebersprungen.length > 3 ? " …" : ""}.`);
  }
  // Jeder Zähler steht für ein Projekt, dessen Aufgabenkarte sich nicht lesen ließ (wie bei einer Einzeldatei).
  if (ohneKarte > 0) {
    teile.push(`Bei ${ohneKarte} ${ohneKarte === 1 ? "Projekt fehlt" : "Projekten fehlt"} die Aufgabenkarte, weil sie sich nicht lesen ließ (vielleicht stammt sie aus einer neueren Fassung von Codelia). Das Programm selbst ist da.`);
  }
  return { kind: uebersprungen.length || ohneKarte > 0 ? "error" : "ok", text: teile.join(" ") };
}

/** „Mein Programm (2)“ und „Mein Programm“ sind für diese Frage derselbe Name. */
const stamm = (name: string) => name.replace(/ \(\d+\)$/, "");

/**
 * Trennt Projekte, die es schon gibt (gleicher Inhalt, gleicher Name bis auf ein „ (2)“), von neuen: Wer eine
 * Sicherung zweimal wiederherstellt, soll nicht alles doppelt haben. Was sich seit der Sicherung geändert hat,
 * ist ein anderer Inhalt und kommt als eigenes Projekt dazu.
 */
export function trenneSchonVorhandene(neue: readonly Projekt[], vorhandene: readonly Projekt[]): { neu: Projekt[]; doppelt: Projekt[] } {
  const schluessel = (p: Projekt) => `${stamm(p.name)}\u0000${JSON.stringify(p.workspace)}`;
  const da = new Set(vorhandene.map(schluessel));
  const neu: Projekt[] = [];
  const doppelt: Projekt[] = [];
  for (const projekt of neue) (da.has(schluessel(projekt)) ? doppelt : neu).push(projekt);
  return { neu, doppelt };
}

/**
 * Ein Ersatzzeichen (�) im Text heißt: Die Datei war vielleicht nicht UTF-8 (ältere Editoren speichern „ANSI“), und die
 * Umlaute sind beim Lesen schon verloren. Dann lieber ablehnen, als das Projekt mit kaputten Namen zu öffnen.
 * Das Zeichen kann aber auch echt im Text stehen: JSON.stringify schreibt es unmaskiert, der Export ist dann gültiges
 * UTF-8. Darum entscheiden die Bytes: Abgelehnt wird nur, wenn sie sich nicht als UTF-8 lesen lassen.
 */
export function pruefeKodierung(text: string, bytes: Uint8Array): void {
  if (!text.includes("\uFFFD")) return;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("Diese Datei ist nicht als UTF-8 gespeichert: Umlaute und Sonderzeichen darin sind unleserlich. Speichere sie im Editor mit der Kodierung „UTF-8“ und öffne sie noch einmal.");
  }
}

async function liesJson(datei: File, grenze = MAX_EINZELDATEI, was = "Projektdatei"): Promise<unknown> {
  if (datei.size > grenze) throw new Error(`Diese ${was} ist zu groß (höchstens ${megabyte(grenze)}).`);
  // text() bleibt die Quelle des Textes (Chrome erkennt UTF-16 mit Kennung); die Bytes dienen nur der Entscheidung bei U+FFFD.
  const text = await datei.text().catch(() => "");
  let wert: unknown;
  try {
    wert = JSON.parse(text);
  } catch {
    throw new Error("Diese Datei lässt sich nicht lesen. Passt sie zu Codelia?");
  }
  // Erst nach dem Lesen: Eine Binärdatei ist „nicht lesbar“, eine Latin-1-Datei dagegen gültiges JSON mit kaputten Umlauten.
  if (text.includes("\uFFFD")) pruefeKodierung(text, new Uint8Array(await datei.arrayBuffer()));
  return wert;
}

/** Sammlungen bekommen frische ids: Eine Wiederherstellung soll nie still etwas überschreiben. */
function projektAusWert(wert: unknown, behalteId = false, optionen: ImportOptionen = {}): Projekt {
  const p = wert as Partial<Projekt> | null;
  if (!p || !p.workspace || typeof p.name !== "string") {
    throw new Error("In dieser Datei steckt kein Codelia-Projekt.");
  }
  const aktuell = migriereAufNeueste(p);
  if (!aktuell) {
    if (p.formatVersion !== undefined && typeof p.formatVersion !== "number") {
      throw new Error("Die Formatangabe in dieser Datei ist beschädigt (sie muss eine Zahl sein).");
    }
    throw new Error(
      `Diese Datei stammt aus einer anderen Fassung von Codelia (Format ${
        p.formatVersion ?? "unbekannt"
      }, erwartet ${FORMAT_VERSION}) und lässt sich nicht öffnen.`,
    );
  }
  const workspace = pruefeArbeitsraum(aktuell.workspace as object, optionen);
  return {
    id: behalteId && typeof p.id === "string" && p.id ? p.id : neueId(),
    formatVersion: FORMAT_VERSION,
    // Steuerzeichen (Zeilenumbruch, Umkehrung der Schreibrichtung …) und ein leerer Name hätten in Liste, Titelzeile und Dateiname nichts zu suchen.
    name: p.name.replace(/\p{C}+/gu, " ").trim() || "Mein Programm",
    workspace,
    ...projektBereiche(workspace, p),
    ...(istStufe(p.stufe) ? { stufe: p.stufe } : {}),
    ...aufgabeAusProjekt(p.aufgabe, optionen),
    geaendertAm: optionen.behalteZeit && typeof p.geaendertAm === "string" && !Number.isNaN(Date.parse(p.geaendertAm))
      ? p.geaendertAm
      : new Date().toISOString(),
  };
}

/** Die Aufgabe eines gesicherten Projekts bleibt erhalten; ist sie beschädigt, öffnet das Projekt ohne sie, und das wird gemeldet. */
function aufgabeAusProjekt(wert: unknown, optionen: ImportOptionen): { aufgabe?: AufgabenInfo } {
  if (!wert || typeof wert !== "object") return {};
  try {
    const roh = wert as Partial<AufgabenInfo>;
    const info = liesAufgabeDatei({ ...roh, typ: AUFGABE_TYP, formatVersion: 1, workspace: roh.start }, optionen);
    // Prüfsumme, Besitzer und Herkunft gehören zum gespeicherten Projekt und werden beim Lesen nicht neu gebildet.
    if (typeof roh.fassung === "string") info.fassung = roh.fassung;
    if (typeof roh.fuer === "string") info.fuer = roh.fuer;
    if (roh.eingebaut === true) info.eingebaut = true;
    return { aufgabe: info };
  } catch {
    optionen.hinweise?.push("Die Aufgabe in diesem Projekt konnte nicht gelesen werden (vielleicht stammt sie aus einer neueren Fassung von Codelia). Das Projekt ist ohne Aufgabenkarte geöffnet.");
    return {};
  }
}
