// Prüft Import, Wiederherstellung und Code-Erzeugung an einer Testklasse und an Dateien aus dem Klassenzimmer.
//
// Teil 1 geht jede Datei unter tests/fixtures durch (kaputt, alt, riesig, feindlich) und vergleicht das
// Ergebnis der echten Importfunktionen (importiereDatei, importiereProjektsammlung, liesAufgabeDatei,
// pruefeArbeitsraum) und die deutsche Meldung mit tests/fixtures/erwartung.json. Teil 2 erzeugt eine Klasse
// (scripts/klasse/klasse.mjs) und prüft Eigenschaften, die für jedes Kind gelten müssen. Teil 3 misst 150
// Projekte auf einem gemeinsam benutzten Gerät, Teil 4 Namen, die mit Schlüsselwörtern zusammenfallen, und
// Teil 5 die Aufgabe der Lehrkraft (pruefeEntwurf), die Block-Kennungen und Szenarien im Klassenzimmer.
//
// Läuft ohne Browser und ohne Calliope. Python wird nur auf Syntax geprüft (CPython, nicht MicroPython).
// Aufruf aus dem Projektverzeichnis: npm run check:klasse
//
// Wie scripts/regressioncheck.mjs: Eine rote Prüfung bricht die übrigen nicht ab, am Ende steht die Liste
// der Fehlschläge, und der Exit-Code ist 1. Mit NUR=Muster (Suchmuster für den Namen) läuft nur ein Teil:
//   NUR="Aufgabe erstellen" npm run check:klasse
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import * as Blockly from "blockly";
import { Zufall, bereiteBlocklyVor, einzeldateien, erzeugeKlasse, liesFixtureAufgaben, speicherEintraege } from "./klasse/klasse.mjs";
import { LokalerSpeicher, Verzeichnis, neueIndexedDb, setzeGlobal } from "./browser-attrappen.mjs";
import { schreibeProjektInOrdner, trenneOrdner, waehleOrdner } from "../src/project/ordner.ts";
import { SammlungBeschaedigtFehler, dateinameFuer, exportiereProjekt, exportiereProjektsammlung, importiereDatei, importiereProjektsammlung, pruefeKodierung, trenneSchonVorhandene } from "../src/project/file.ts";
import {
  MAX_SCHRITTE, MAX_TEXT, MAX_TITEL, aufgabeAlsText, aufgabeDateiname, liesAufgabeDatei, projektAusAufgabe, pruefeEntwurf,
  schraenktEin, speichereAufgabeAlsDatei,
} from "../src/project/aufgabe.ts";
import {
  FORMAT_VERSION, findeAufgabenProjekt, sucheAufgabenProjekt, freierName, ladeProjekt, leseAktuelleId, listeProjekte, merkeAktuelleId, oeffneStartprojekt,
  setzeProjektSpeicher, speichereNeueProjekte, speichereProjekt,
} from "../src/project/storage.ts";
import { UnbekannteBloeckeFehler, ladeArbeitsraumSicher, pruefeArbeitsraum } from "../src/project/workspace.ts";
import { baueWerkzeugkasten } from "../src/blocks/toolbox.ts";
import { lernreihe } from "../src/project/lernreihe.ts";
import { generatePython } from "../src/blocks/generator.ts";
import { generateSimJs } from "../src/sim/generator.ts";
import { Maschine, SimFehler, SimGestoppt } from "../src/sim/machine.ts";

/** So heißt ein Projekt nach dem Import: ohne Steuerzeichen und Leerraum am Rand, und ein leerer Name wird „Mein Programm“ (file.ts projektAusWert). */
const nachImport = (name) => name.replace(/\p{C}+/gu, " ").trim() || "Mein Programm";

const wurzel = process.cwd();
const fixtures = join(wurzel, "tests/fixtures");
if (!existsSync(join(fixtures, "erwartung.json"))) throw new Error("tests/fixtures/erwartung.json fehlt. Bitte im Projektverzeichnis ausführen.");

bereiteBlocklyVor();
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
// Der Simulator braucht ein paar Browserfunktionen; die Läufe unten ersetzen alles, was Zeit kostet.
const fensterAttrappe = { clearTimeout, setTimeout };
globalThis.window = fensterAttrappe;
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};

let bestanden = 0;
const fehlschlaege = [];
const nurMuster = process.env.NUR ? new RegExp(process.env.NUR, "i") : null;
async function pruefung(name, fn) {
  if (nurMuster && !nurMuster.test(name)) return;
  const t0 = performance.now();
  try {
    await fn();
    bestanden++;
    console.log(`✓ ${name} (${(performance.now() - t0).toFixed(0)} ms)`);
  } catch (fehler) {
    fehlschlaege.push({ name, fehler });
    console.log(`✗ ${name}`);
    // Die Tabellenprüfung meldet jede Datei einzeln; deshalb lieber viele Zeilen als abgeschnittene.
    const zeilen = String(fehler?.message ?? fehler).split("\n");
    console.log(zeilen.slice(0, 80).map((zeile) => `    ${zeile}`).join("\n"));
    if (zeilen.length > 80) console.log(`    … und ${zeilen.length - 80} weitere Zeilen`);
  }
}

/** Was beim Prüfen der Klasse aufgefallen ist, ohne dass etwas rot wird (nur Beobachtungen, die gemessen sind). */
const beobachtungen = [];
const beobachte = (text) => beobachtungen.push(text);

// ---------- Ablage und Browserattrappen ----------

/**
 * Wie die Ablage in scripts/regressioncheck.mjs: Rohtexte im Arbeitsspeicher. Mit `limit` ist der Speicher nach so
 * vielen Projekten voll (schreibe wirft wie localStorage bei QuotaExceededError).
 */
function neueAblage() {
  const daten = new Map();
  let aktuell = null;
  const ablage = {
    daten,
    limit: Infinity,
    ids: () => [...daten.keys()], lies: (id) => daten.get(id) ?? null,
    schreibe: (id, roh) => {
      if (!daten.has(id) && daten.size >= ablage.limit) throw new Error("QuotaExceededError");
      daten.set(id, roh);
    },
    entferne: (id) => { daten.delete(id); }, leseAktuell: () => aktuell, schreibeAktuell: (id) => { aktuell = id; },
    leseAltbestand: () => null, entferneAltbestand: () => {},
  };
  return ablage;
}

globalThis.localStorage = new LokalerSpeicher();

/** Führt fn mit einer frischen Ablage aus und stellt danach die richtige wieder her. */
async function mitAblage(fn) {
  const ablage = neueAblage();
  setzeProjektSpeicher(ablage);
  try { return await fn(ablage); } finally { setzeProjektSpeicher(); }
}

/**
 * Lässt die echten Exportfunktionen laufen und fängt die Datei ab, die der Browser herunterladen würde.
 * Wirft die Funktion, darf dabei keine Datei entstanden sein; der Fehler geht dann weiter an den Aufrufer.
 */
async function ladeAb(fn) {
  const vorherDokument = globalThis.document;
  const vorherUrl = { erzeugen: URL.createObjectURL, freigeben: URL.revokeObjectURL };
  const blobs = [];
  const dateiNamen = [];
  URL.createObjectURL = (blob) => { blobs.push(blob); return `blob:attrappe/${blobs.length}`; };
  URL.revokeObjectURL = () => {};
  // Die Freigabe nach einer Minute soll den Test nicht eine Minute lang offen halten.
  globalThis.window = { ...fensterAttrappe, setTimeout: () => 0 };
  globalThis.document = {
    createElement: () => ({ click() { dateiNamen.push(this.download); }, remove() {} }),
    body: { append() {} },
  };
  let geworfen;
  try { fn(); } catch (fehler) { geworfen = { fehler }; } finally {
    globalThis.document = vorherDokument;
    globalThis.window = fensterAttrappe;
    URL.createObjectURL = vorherUrl.erzeugen;
    URL.revokeObjectURL = vorherUrl.freigeben;
  }
  if (geworfen) {
    assert.equal(blobs.length, 0, "Bei einem Fehler darf keine Datei entstehen");
    throw geworfen.fehler;
  }
  assert.equal(blobs.length, 1, "genau ein Download");
  return { inhalt: await blobs[0].text(), dateiname: dateiNamen[0] };
}

const leise = async (fn) => {
  const { warn, error } = console;
  console.warn = () => {}; console.error = () => {};
  try { return await fn(); } finally { console.warn = warn; console.error = error; }
};

const dateiAus = (text, name = "test.codelia.json") => new File([text], name, { type: "application/json" });
const json = (wert) => (wert === undefined ? undefined : JSON.parse(JSON.stringify(wert))); // wie nach dem Speichern: ohne Infinity, undefined …
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * Die Zeichen, aus denen Blockly Kennungen würfelt (Blockly.utils.idGenerator). Hier unabhängig vom
 * Import hingeschrieben: Der Test unten prüft, dass Blockly nichts anderes erzeugt.
 */
const BLOCKLY_ALPHABET = "!#$%()*+,-./:;=?@[]^_`{|}~ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** Alle Blöcke eines gespeicherten Arbeitsraums, auch die in Eingaben (Block und Schatten) und die Folgeblöcke. */
function bloeckeIn(workspace) {
  const alle = [];
  const lauf = (block) => {
    if (!block || typeof block !== "object") return;
    alle.push(block);
    for (const eingabe of Object.values(block.inputs ?? {})) { lauf(eingabe.block); lauf(eingabe.shadow); }
    lauf(block.next?.block);
  };
  (workspace?.blocks?.blocks ?? []).forEach(lauf);
  return alle;
}

/** Was für jede Kennung in einem importierten Arbeitsraum gelten muss; leer, wenn alles stimmt. */
function kennungsProbleme(workspace) {
  const ids = bloeckeIn(workspace).map((block) => block.id);
  const probleme = [];
  const schlecht = ids.filter((id) => typeof id !== "string" || id.length < 1 || id.length > 100 || [...id].some((z) => !BLOCKLY_ALPHABET.includes(z)));
  if (schlecht.length) probleme.push(`${schlecht.length} Block-Kennung(en) außerhalb des Blockly-Alphabets oder zu lang/kurz (${JSON.stringify(String(schlecht[0]).slice(0, 30))})`);
  if (new Set(ids).size !== ids.length) probleme.push("doppelte Block-Kennungen");
  return probleme;
}

// ---------- Programme prüfen: Code erzeugen, Syntax, Simulatorlauf ----------

function erzeugeCode(workspaceJson) {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(structuredClone(workspaceJson), ws);
    const starts = ws.getBlocksByType("codelia_on_start", false).length;
    if (starts !== 1) return { starts };
    return { starts, python: generatePython(ws), js: generateSimJs(ws), bloecke: ws.getAllBlocks(false).length };
  } finally {
    ws.dispose();
  }
}

/** Alle Python-Programme auf einmal von CPython lesen lassen: Wer fehlerhafte Syntax erzeugt, fällt auf. */
function pythonFehler(programme) {
  if (!programme.length) return new Map();
  const skript = `
import ast, json, sys
fehler = {}
for p in json.load(sys.stdin):
    try: ast.parse(p['code'])
    except (SyntaxError, ValueError) as e: fehler[p['name']] = str(e)
print(json.dumps(fehler))
`;
  const antwort = execFileSync("python3", ["-I", "-c", skript], { input: JSON.stringify(programme), encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
  return new Map(Object.entries(JSON.parse(antwort)));
}

function jsFehler(js) {
  try { new AsyncFunction("m", js); return null; } catch (fehler) { return fehler.message; }
}

class LaufEnde extends Error {}

/** Lässt das Simulatorprogramm mit begrenzter Schrittzahl laufen. Zeit kostet hier nichts. */
async function simulatorLauf(js, grenze = 400) {
  const m = new Maschine();
  let schritte = 0;
  const zaehle = () => { if (++schritte > grenze) throw new LaufEnde(); };
  m.schlafe = async () => zaehle();
  m.atme = async () => zaehle();
  m.laufschrift = async () => zaehle();
  m.zuruecksetzen();
  try {
    await new AsyncFunction("m", js)(m);
    return { art: "fertig" };
  } catch (fehler) {
    if (fehler instanceof LaufEnde) return { art: "grenze" };
    if (fehler instanceof SimFehler) return { art: "SimFehler", meldung: fehler.message };
    if (fehler instanceof SimGestoppt) return { art: "SimGestoppt" };
    return { art: fehler?.name ?? "Fehler", meldung: String(fehler?.message ?? fehler) };
  } finally {
    m.ausFunknetzEntfernen();
  }
}

// ======================================================================
// Teil 1: Dateien aus tests/fixtures gegen erwartung.json
// ======================================================================

const erwartung = JSON.parse(readFileSync(join(fixtures, "erwartung.json"), "utf8"));
const befunde = [];

function artVon(datei) {
  return datei.endsWith(".codelia-sammlung.json") ? "sammlung" : datei.endsWith(".codelia-aufgabe.json") ? "aufgabe" : "projekt";
}

function typenIn(wert, typen = new Set()) {
  if (Array.isArray(wert)) wert.forEach((e) => typenIn(e, typen));
  else if (wert && typeof wert === "object") {
    if (typeof wert.type === "string") typen.add(wert.type);
    Object.values(wert).forEach((e) => typenIn(e, typen));
  }
  return typen;
}

await pruefung("erwartung.json beschreibt genau die Dateien unter tests/fixtures", () => {
  const eintraege = new Set();
  // Ein Tippfehler in einem Schlüssel würde die Erwartung still unwirksam machen.
  const EINTRAG = ["datei", "importierbar", "meldungMuster", "bemerkung", "erwartet", "weglassen", "ueberspringen", "chrome", "befund"];
  const ERWARTET = ["anzahl", "name", "id", "erweiterungen", "zusatzbereiche", "stufe", "ausAufgabendatei", "aufgabe", "blockTypen", "keineBlockTypen",
    "anzahlBloecke", "code", "lauf", "dateinameZuLang", "rundwegStabil", "hinweis", "uebersprungen"];
  for (const e of erwartung) {
    assert.equal(typeof e.datei, "string", "Eintrag ohne datei");
    assert.deepEqual(Object.keys(e).filter((k) => !EINTRAG.includes(k)), [], `${e.datei}: unbekannte Schlüssel im Eintrag`);
    assert.deepEqual(Object.keys(e.erwartet ?? {}).filter((k) => !ERWARTET.includes(k)), [], `${e.datei}: unbekannte Schlüssel in erwartet`);
    assert.deepEqual(Object.keys(e.weglassen?.erwartet ?? {}).filter((k) => !ERWARTET.includes(k)), [], `${e.datei}: unbekannte Schlüssel in weglassen.erwartet`);
    assert.ok(!eintraege.has(e.datei), `${e.datei}: doppelt`);
    eintraege.add(e.datei);
    assert.equal(typeof e.importierbar, "boolean", `${e.datei}: importierbar fehlt`);
    assert.ok(typeof e.bemerkung === "string" && e.bemerkung.length > 10, `${e.datei}: bemerkung fehlt`);
    if (e.meldungMuster !== undefined) new RegExp(e.meldungMuster, "u");
    if (!e.importierbar) assert.ok(e.meldungMuster, `${e.datei}: Eine abgelehnte Datei braucht ein meldungMuster, damit der Text nicht unbemerkt wechselt`);
    if (e.weglassen) assert.equal(typeof e.weglassen.importierbar, "boolean", `${e.datei}: weglassen.importierbar fehlt`);
    // „chrome“ beschreibt eine Abweichung im Browser (Browsertests); diese Prüfung läuft in Node und liest es nur gegen.
    if (e.chrome) {
      assert.equal(typeof e.chrome.importierbar, "boolean", `${e.datei}: chrome.importierbar fehlt`);
      assert.ok(typeof e.befund === "string", `${e.datei}: Eine Abweichung im Browser gehört als befund erklärt`);
      assert.deepEqual(Object.keys(e.chrome.erwartet ?? {}).filter((k) => !ERWARTET.includes(k)), [], `${e.datei}: unbekannte Schlüssel in chrome.erwartet`);
    }
    assert.ok(existsSync(join(fixtures, e.datei)), `${e.datei}: Datei fehlt`);
  }
  const auf_platte = ["projekte", "aufgaben", "sammlungen"].flatMap((d) => readdirSync(join(fixtures, d)).map((f) => `${d}/${f}`));
  const ohneEintrag = auf_platte.filter((d) => !eintraege.has(d));
  assert.deepEqual(ohneEintrag, [], `Dateien ohne Eintrag in erwartung.json: ${ohneEintrag.join(", ")}`);
});

/** Das Ergebnis eines Imports als Liste von Projekten oder als Fehler. */
async function importiere(art, bytes, name, optionen = {}) {
  const datei = new File([bytes], name, { type: "application/json" });
  const hinweise = [];
  const uebersprungen = [];
  try {
    if (art === "sammlung") {
      return { projekte: await importiereProjektsammlung(datei, { ...optionen, hinweise, uebersprungen }), ausAufgabendatei: false, hinweise, uebersprungen };
    }
    const r = await importiereDatei(datei, { ...optionen, hinweise });
    return { projekte: [r.projekt], ausAufgabendatei: r.ausAufgabendatei, hinweise };
  } catch (fehler) {
    return { fehler };
  }
}

function pruefeErwartet(erwartet, ergebnis, abweichung) {
  const [projekt] = ergebnis.projekte;
  const gleich = (name, ist, soll) => {
    try { assert.deepEqual(ist, soll); } catch { abweichung(`${name}: ist ${JSON.stringify(ist)?.slice(0, 120)}, erwartet ${JSON.stringify(soll)?.slice(0, 120)}`); }
  };
  if ("anzahl" in erwartet) gleich("anzahl", ergebnis.projekte.length, erwartet.anzahl);
  if ("uebersprungen" in erwartet) gleich("übersprungen", ergebnis.uebersprungen?.length ?? 0, erwartet.uebersprungen);
  // Hinweise („Aufgabe konnte nicht gelesen werden“) gibt es nur, wo die Erwartung sie nennt.
  if ("hinweis" in erwartet) {
    if (!(ergebnis.hinweise ?? []).some((h) => h.includes(erwartet.hinweis))) abweichung(`hinweis: erwartet „${erwartet.hinweis}“, ist ${JSON.stringify(ergebnis.hinweise ?? [])}`);
  } else if (ergebnis.hinweise?.length) {
    abweichung(`unerwarteter Hinweis: ${JSON.stringify(ergebnis.hinweise)}`);
  }
  if ("name" in erwartet) gleich("name", projekt.name, erwartet.name);
  if ("id" in erwartet) {
    if (erwartet.id === "frisch") { if (!UUID.test(projekt.id)) abweichung(`id: erwartet eine frische Kennung, ist ${projekt.id}`); }
    else gleich("id", projekt.id, erwartet.id);
  }
  if ("erweiterungen" in erwartet) gleich("erweiterungen", projekt.erweiterungen, erwartet.erweiterungen);
  if ("zusatzbereiche" in erwartet) gleich("zusatzbereiche", projekt.zusatzbereiche, erwartet.zusatzbereiche);
  if ("stufe" in erwartet) gleich("stufe", projekt.stufe ?? null, erwartet.stufe);
  if ("ausAufgabendatei" in erwartet) gleich("ausAufgabendatei", ergebnis.ausAufgabendatei, erwartet.ausAufgabendatei);
  if ("aufgabe" in erwartet) {
    if (typeof erwartet.aufgabe === "boolean") gleich("hat Aufgabe", Boolean(projekt.aufgabe), erwartet.aufgabe);
    else if (!projekt.aufgabe) abweichung("aufgabe: erwartet eine Aufgabe, es gibt keine");
    else {
      for (const [schluessel, soll] of Object.entries(erwartet.aufgabe)) {
        if (soll === "frisch") { if (!UUID.test(projekt.aufgabe[schluessel])) abweichung(`aufgabe.${schluessel}: erwartet eine frische Kennung, ist ${projekt.aufgabe[schluessel]}`); }
        else if (soll === "abgeleitet") { if (!/^h-[0-9a-z]+$/.test(projekt.aufgabe[schluessel])) abweichung(`aufgabe.${schluessel}: erwartet eine aus dem Inhalt abgeleitete Kennung („h-…“), ist ${projekt.aufgabe[schluessel]}`); }
        else gleich(`aufgabe.${schluessel}`, projekt.aufgabe[schluessel], soll);
      }
    }
  }
  const typen = typenIn(projekt.workspace);
  for (const typ of erwartet.blockTypen ?? []) if (!typen.has(typ)) abweichung(`blockTypen: „${typ}“ fehlt im Arbeitsraum`);
  for (const typ of erwartet.keineBlockTypen ?? []) if (typen.has(typ)) abweichung(`keineBlockTypen: „${typ}“ steht im Arbeitsraum`);
}

/** Prüfungen, die für jedes angenommene Projekt gelten, egal woher es kommt. */
async function pruefeAngenommenes(projekt, erwartet, abweichung, programme, label) {
  if (projekt.formatVersion !== FORMAT_VERSION) abweichung(`formatVersion ${projekt.formatVersion}`);
  if (typeof projekt.id !== "string" || !projekt.id) abweichung(`id fehlt`);
  if (typeof projekt.name !== "string") abweichung(`name ist kein Text`);
  if (!projekt.workspace || typeof projekt.workspace !== "object" || Array.isArray(projekt.workspace)) abweichung(`workspace ist kein Objekt`);
  if (!Number.isFinite(Date.parse(projekt.geaendertAm))) abweichung(`geaendertAm ist kein Datum`);
  if (!Array.isArray(projekt.erweiterungen) || !Array.isArray(projekt.zusatzbereiche)) abweichung(`Werkzeugauswahl fehlt`);

  // Was der Import liefert, muss sich wieder öffnen lassen und dabei unverändert bleiben.
  try { assert.deepEqual(json(pruefeArbeitsraum(projekt.workspace)), json(projekt.workspace)); }
  catch (fehler) { abweichung(`der Arbeitsraum ist nach dem Import nicht stabil (${String(fehler.message).split("\n")[0].slice(0, 100)})`); }
  // Jeder Block hat danach eine Kennung aus dem Blockly-Alphabet, keine doppelt; das gilt auch für das Startprogramm der Aufgabe.
  for (const problem of kennungsProbleme(projekt.workspace)) abweichung(problem);
  if (projekt.aufgabe) for (const problem of kennungsProbleme(projekt.aufgabe.start)) abweichung(`Startprogramm der Aufgabe: ${problem}`);

  // Speichern und von dort wieder öffnen, wie die App beim nächsten Start.
  await mitAblage(() => {
    try {
      speichereProjekt(projekt);
      const geladen = ladeProjekt(projekt.id);
      if (!geladen) abweichung(`gespeichert, aber nicht wieder ladbar`);
      else {
        if (geladen.name !== projekt.name) abweichung(`Name nach dem Speichern verändert`);
        pruefeArbeitsraum(geladen.workspace);
      }
    } catch (fehler) { abweichung(`Speichern und Öffnen scheitert: ${fehler.message.slice(0, 120)}`); }
  });

  // Rundweg über das Dateiformat der App.
  const zurueck = await importiere("projekt", JSON.stringify(projekt, null, 2), "rundweg.codelia.json");
  if (zurueck.fehler) abweichung(`Export und erneuter Import scheitern: ${zurueck.fehler.message.slice(0, 120)}`);
  else {
    if (erwartet.rundwegStabil !== false) {
      try { assert.deepEqual(json(zurueck.projekte[0].workspace), json(projekt.workspace)); } catch { abweichung(`Arbeitsraum nach Export und Import verändert`); }
    }
    if (zurueck.projekte[0].id !== projekt.id) abweichung(`Kennung nach Export und Import verändert`);
    try { assert.deepEqual(json(zurueck.projekte[0].aufgabe), json(projekt.aufgabe)); } catch { abweichung(`Aufgabe nach Export und Import verändert`); }
  }

  // Dateiname: kein Pfad, keine Steuerzeichen, und nicht länger als Dateisysteme erlauben.
  const dateiname = dateinameFuer(projekt.name, "MIA");
  if (/[/\\\u0000-\u001f]/.test(dateiname) || !dateiname.endsWith(".codelia.json")) abweichung(`unbrauchbarer Dateiname ${JSON.stringify(dateiname.slice(0, 60))}`);
  // Auch ohne Kürzel und bei Namen ohne ein einziges brauchbares Zeichen entsteht ein Dateiname mit Buchstaben oder Ziffern am Anfang.
  const ohneKuerzel = dateinameFuer(projekt.name);
  if (!/^[\p{L}\p{N}_]/u.test(ohneKuerzel)) abweichung(`Dateiname ohne Kürzel beginnt nicht mit Buchstabe oder Ziffer: ${JSON.stringify(ohneKuerzel.slice(0, 40))}`);
  const lang = Buffer.byteLength(dateiname) > 255;
  if (lang !== Boolean(erwartet.dateinameZuLang)) abweichung(`Dateiname ${lang ? "länger" : "nicht länger"} als 255 Byte, erwartet ${erwartet.dateinameZuLang ? "länger" : "höchstens 255"}`);

  // Code erzeugen und prüfen.
  let code;
  try { code = erzeugeCode(projekt.workspace); } catch (fehler) { abweichung(`Code erzeugen scheitert: ${fehler.message.slice(0, 120)}`); return; }
  if (code.starts !== 1) return;
  if ("anzahlBloecke" in erwartet && code.bloecke !== erwartet.anzahlBloecke) abweichung(`anzahlBloecke: ist ${code.bloecke}, erwartet ${erwartet.anzahlBloecke}`);
  const jsProblem = jsFehler(code.js);
  const sollUngueltig = erwartet.code === "ungueltig";
  programme.push({ name: label, code: code.python, sollUngueltig, jsProblem });
  const lauf = await simulatorLauf(code.js);
  const erlaubt = erwartet.lauf ? [erwartet.lauf] : ["fertig", "grenze", "SimFehler"];
  if (!jsProblem && !erlaubt.includes(lauf.art)) abweichung(`Simulatorlauf endet mit ${lauf.art}${lauf.meldung ? ` (${lauf.meldung.slice(0, 80)})` : ""}, erlaubt: ${erlaubt.join("/")}`);
}

await pruefung(`Alle ${erwartung.length} Dateien: Import, Meldungen, Speichern, Rundweg und Code stimmen mit erwartung.json`, async () => {
  const abweichungen = [];
  const programme = [];
  const zaehler = { angenommen: 0, abgelehnt: 0, weglassen: 0 };
  const vorherigeSchluessel = Object.getOwnPropertyNames(Object.prototype).sort().join();
  const vorherigeBlocks = Object.keys(Blockly.Blocks).length;

  /** Prüft eine Datei. Stürzt die Prüfung selbst ab, wird auch das als Abweichung gemeldet statt alles abzubrechen. */
  async function pruefeEintrag(eintrag, abweichung) {
    const art = artVon(eintrag.datei);
    const bytes = readFileSync(join(fixtures, eintrag.datei));
    const ergebnis = await leise(() => importiere(art, bytes, basename(eintrag.datei)));
    if (eintrag.befund) befunde.push(`${eintrag.datei}: ${eintrag.befund}`);

    if (ergebnis.fehler) {
      zaehler.abgelehnt++;
      const meldung = ergebnis.fehler instanceof Error ? ergebnis.fehler.message : "";
      if (eintrag.importierbar) abweichung(`erwartet: importierbar, abgelehnt mit „${meldung.slice(0, 140)}“`);
      else if (!new RegExp(eintrag.meldungMuster, "u").test(meldung)) abweichung(`Meldung „${meldung.slice(0, 140)}“ passt nicht zu /${eintrag.meldungMuster}/`);
      // Was Kinder und Lehrkräfte lesen, darf keine Programmierfehler verraten.
      if (!meldung || /\b(undefined|null|NaN)\b|\[object/.test(meldung)) abweichung(`Meldung enthält Technikreste: „${meldung.slice(0, 140)}“`);
      // Bei unbekannten Blöcken hängt die Rückfrage der App („ohne diese Blöcke öffnen“) an der Fehlerklasse und an der Zahl.
      if (/Blöcke?, die diese Version nicht kennt/.test(eintrag.meldungMuster ?? "")) {
        if (!(ergebnis.fehler instanceof UnbekannteBloeckeFehler)) abweichung("Unbekannte Blöcke kommen nicht als UnbekannteBloeckeFehler an: Die App würde nicht nachfragen");
        else if (!(ergebnis.fehler.anzahl >= 1)) abweichung(`UnbekannteBloeckeFehler ohne Anzahl (${ergebnis.fehler.anzahl})`);
      }
    } else {
      zaehler.angenommen++;
      if (!eintrag.importierbar) abweichung(`erwartet: abgelehnt (/${eintrag.meldungMuster}/), wurde aber angenommen`);
      else {
        pruefeErwartet(eintrag.erwartet ?? {}, ergebnis, abweichung);
        for (const [i, projekt] of ergebnis.projekte.entries()) {
          const label = ergebnis.projekte.length > 1 ? `${eintrag.datei}#${i + 1}` : eintrag.datei;
          const meldung = ergebnis.projekte.length > 1 ? (text) => abweichung(`Projekt ${i + 1}: ${text}`) : abweichung;
          // Bei Sicherungen steht die Erwartung für das erste Projekt; für alle gelten die allgemeinen Prüfungen.
          await leise(() => pruefeAngenommenes(projekt, i === 0 ? (eintrag.erwartet ?? {}) : {}, meldung, programme, label));
        }
        if (art === "sammlung") {
          // Eine Sicherung ist keine Einzeldatei: Sie muss dort verständlich abgelehnt werden.
          const alsEinzel = await leise(() => importiere("projekt", bytes, basename(eintrag.datei)));
          if (!alsEinzel.fehler) abweichung("Sicherung wird als Einzelprojekt angenommen");
          // Wiederherstellen: Namen werden eindeutig, nichts geht verloren.
          await mitAblage(() => {
            speichereNeueProjekte(ergebnis.projekte);
            const namen = listeProjekte().map((p) => p.name);
            if (namen.length !== ergebnis.projekte.length) abweichung(`Wiederherstellung: ${namen.length} von ${ergebnis.projekte.length} Projekten gespeichert`);
            if (new Set(namen).size !== namen.length) abweichung("Wiederherstellung: Namen nicht eindeutig");
          });
        }
      }
    }

    // Eine Aufgabe ohne Kennung bekommt ihre aus dem Inhalt: Dieselbe Datei ist beim zweiten Öffnen dieselbe Aufgabe.
    if (eintrag.erwartet?.aufgabe?.id === "abgeleitet" && !ergebnis.fehler) {
      const nochmal = await leise(() => importiere(art, bytes, basename(eintrag.datei)));
      if (nochmal.projekte?.[0]?.aufgabe?.id !== ergebnis.projekte[0].aufgabe?.id) abweichung("zweites Öffnen ergibt eine andere Aufgabenkennung, erwartet: dieselbe");
    }

    // Lehnt der Import ein Projekt wegen des Arbeitsraums ab, sagt pruefeArbeitsraum für sich genommen dasselbe.
    if (art === "projekt" && ergebnis.fehler) {
      let roh;
      try { roh = JSON.parse(bytes.toString("utf8")); } catch { roh = undefined; }
      if (roh && typeof roh === "object" && roh.workspace && typeof roh.workspace === "object" && !Array.isArray(roh.workspace)) {
        const direkt = await leise(() => { try { pruefeArbeitsraum(roh.workspace); return null; } catch (fehler) { return fehler; } });
        if (direkt && direkt.message !== ergebnis.fehler.message) abweichung(`pruefeArbeitsraum meldet für sich etwas anderes: „${direkt.message.slice(0, 100)}“`);
      }
    }

    if (eintrag.weglassen) {
      zaehler.weglassen++;
      const gekuerzt = await leise(() => importiere(art, bytes, basename(eintrag.datei), { unbekannteWeglassen: true }));
      if (Boolean(gekuerzt.fehler) === eintrag.weglassen.importierbar) {
        abweichung(`mit unbekannteWeglassen: erwartet ${eintrag.weglassen.importierbar ? "importierbar" : "abgelehnt"}, ${gekuerzt.fehler ? `abgelehnt mit „${gekuerzt.fehler.message.slice(0, 100)}“` : "angenommen"}`);
      } else if (!gekuerzt.fehler) {
        pruefeErwartet(eintrag.weglassen.erwartet ?? {}, gekuerzt, (text) => abweichung(`mit unbekannteWeglassen: ${text}`));
        await leise(() => pruefeAngenommenes(gekuerzt.projekte[0], eintrag.weglassen.erwartet ?? {}, (text) => abweichung(`mit unbekannteWeglassen: ${text}`), programme, `${eintrag.datei} (gekürzt)`));
      } else if (eintrag.weglassen.meldungMuster && !new RegExp(eintrag.weglassen.meldungMuster, "u").test(gekuerzt.fehler.message)) {
        abweichung(`mit unbekannteWeglassen: Meldung „${gekuerzt.fehler.message.slice(0, 100)}“ passt nicht`);
      }
    }

    if (eintrag.ueberspringen) {
      const teil = await leise(() => importiere(art, bytes, basename(eintrag.datei), { beschaedigteUeberspringen: true }));
      if (teil.fehler) abweichung(`mit beschaedigteUeberspringen: abgelehnt mit „${teil.fehler.message.slice(0, 100)}“`);
      else pruefeErwartet(eintrag.ueberspringen.erwartet ?? {}, teil, (text) => abweichung(`mit beschaedigteUeberspringen: ${text}`));
    }

    // Aufgabendateien: liesAufgabeDatei direkt muss dasselbe sagen wie importiereDatei.
    if (art === "aufgabe") {
      let roh;
      try { roh = JSON.parse(bytes.toString("utf8")); } catch { roh = undefined; }
      if (roh?.typ === "codelia-aufgabe") {
        const direkt = await leise(async () => { try { return { info: liesAufgabeDatei(roh) }; } catch (fehler) { return { fehler }; } });
        if (Boolean(direkt.fehler) !== Boolean(ergebnis.fehler)) abweichung("liesAufgabeDatei und importiereDatei sind sich nicht einig");
        else if (direkt.fehler && direkt.fehler.message !== ergebnis.fehler.message) abweichung(`liesAufgabeDatei meldet etwas anderes: „${direkt.fehler.message.slice(0, 100)}“`);
        else if (direkt.info && eintrag.importierbar) {
          try { assert.deepEqual(json(direkt.info.schritte), json(ergebnis.projekte[0].aufgabe.schritte)); } catch { abweichung("liesAufgabeDatei und importiereDatei liefern verschiedene Schritte"); }
        }
      }
    }
  }

  for (const eintrag of erwartung) {
    const abweichung = (text) => abweichungen.push(`${eintrag.datei}: ${text}`);
    try {
      await pruefeEintrag(eintrag, abweichung);
    } catch (fehler) {
      abweichung(`die Prüfung selbst ist abgestürzt: ${String(fehler?.stack ?? fehler).split("\n").slice(0, 3).join(" | ")}`);
    }
  }

  // Die Python-Programme aller angenommenen Dateien auf einmal von CPython lesen lassen.
  const fehler = pythonFehler(programme.map(({ name, code }) => ({ name, code })));
  for (const p of programme) {
    const python = fehler.get(p.name);
    if (p.jsProblem && !p.sollUngueltig) abweichungen.push(`${p.name}: erzeugter Simulatorcode ist ungültig (${p.jsProblem})`);
    if (python && !p.sollUngueltig) abweichungen.push(`${p.name}: erzeugtes Python ist ungültig (${python.slice(0, 100)})`);
    if (!python && !p.jsProblem && p.sollUngueltig) abweichungen.push(`${p.name}: erwartet ungültigen Code (bekannter Befund), der Code ist aber gültig`);
  }

  // Keine Datei darf die Grundlagen der Sprache oder von Blockly verändert haben.
  assert.equal(Object.getOwnPropertyNames(Object.prototype).sort().join(), vorherigeSchluessel, "Object.prototype wurde verändert");
  assert.equal(({}).gepollt, undefined, "Prototype Pollution: ({}).gepollt");
  assert.equal([].gepollt, undefined, "Prototype Pollution: [].gepollt");
  assert.equal(globalThis.gepollt, undefined, "Eine Kennung hat im erzeugten Code etwas ausgeführt (globalThis.gepollt)");
  assert.equal(Object.keys(Blockly.Blocks).length, vorherigeBlocks, "Blockly.Blocks wurde verändert");

  assert.deepEqual(abweichungen, [], `${abweichungen.length} Abweichung(en):\n  ${abweichungen.join("\n  ")}`);
  console.log(`  ${zaehler.angenommen} angenommen, ${zaehler.abgelehnt} abgelehnt, ${zaehler.weglassen} zusätzlich mit „unbekannte Blöcke weglassen“; ${programme.length} Programme als Python und Simulator geprüft`);
});

await pruefung("Sicherung mit unbekannten Blöcken: Die Meldung nennt das Projekt, die unbekannten und die mitverlorenen Blöcke", async () => {
  const projekt = (name, wurzel) => ({ id: `u-${name}`, name, formatVersion: 4, geaendertAm: "2026-11-02T09:30:00.000Z", workspace: { blocks: { languageVersion: 0, blocks: [wurzel] } } });
  const start = (naechster) => ({ type: "codelia_on_start", id: "s", next: { block: naechster } });
  const fremd = { type: "zukunftsblock", id: "f", inputs: { X: { block: { type: "codelia_display_clear", id: "k" } } }, next: { block: { type: "codelia_display_clear", id: "n" } } };
  const sicherung = JSON.stringify({ typ: "codelia-projektsammlung", formatVersion: 4, projekte: [projekt("Heil", { type: "codelia_on_start", id: "h" }), projekt("Aus der Zukunft", start(fremd))] });
  const { fehler } = await importiere("sammlung", sicherung, "x.codelia-sammlung.json");
  assert.ok(fehler instanceof UnbekannteBloeckeFehler, "Die App fragt nur nach, wenn es dieser Fehler ist");
  assert.equal(fehler.anzahl, 1);
  assert.equal(fehler.mitverloren, 1);
  assert.equal(fehler.message, "Projekt „Aus der Zukunft“ in der Sicherung: Dieses Projekt enthält einen Block, den diese Version nicht kennt, dazu ein bekannter Block darin.");
  // Mit „ohne diese Blöcke“ kommen beide Projekte, im zweiten fehlt nur der unbekannte Block samt Inhalt.
  const gekuerzt = await importiere("sammlung", sicherung, "x.codelia-sammlung.json", { unbekannteWeglassen: true });
  assert.equal(gekuerzt.projekte.length, 2);
});

await pruefung("Das Zeichen U+FFFD in gültigem UTF-8 (Textblock, Projektname, Aufgabenschritt) übersteht Export und Import; echtes Latin-1 wird weiter erkannt", async () => {
  // JSON.stringify schreibt U+FFFD unmaskiert: Die Datei ist gültiges UTF-8 und darf nicht als „nicht UTF-8“ gelten.
  const FFFD = "\uFFFD";
  const text = `Fragezeichen ${FFFD} im Text`;
  const workspace = { blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", id: "s", next: { block: { type: "codelia_display_text", id: "t", inputs: { TEXT: { shadow: { type: "text", id: "tt", fields: { TEXT: text } } } } } } }] } };
  const zeigtText = (projekt) => JSON.stringify(projekt.workspace).includes(text);
  const bereiche = { erweiterungen: [], zusatzbereiche: [] };
  const projekt = { id: "ersatzzeichen", name: `Name ${FFFD}`, formatVersion: 4, geaendertAm: "2026-11-02T09:30:00.000Z", workspace, ...bereiche };

  // Einzelprojekt
  const einzel = await ladeAb(() => exportiereProjekt(projekt));
  const { projekt: zurueck } = await importiereDatei(dateiAus(einzel.inhalt, einzel.dateiname));
  assert.equal(zurueck.name, projekt.name);
  assert.ok(zeigtText(zurueck), "Der Text im Block ist verändert");

  // Sicherung
  const sicherung = await ladeAb(() => exportiereProjektsammlung([projekt, { ...projekt, id: "zweites", name: "Zweites" }]));
  const projekte = await importiereProjektsammlung(dateiAus(sicherung.inhalt, sicherung.dateiname));
  assert.equal(projekte.length, 2);
  assert.equal(projekte[0].name, projekt.name);
  assert.ok(projekte.every(zeigtText));

  // Aufgabe der Lehrkraft (Titel, Schritt und Startprogramm)
  const entwurf = { titel: `Titel ${FFFD}`, schritte: [`Schritt ${FFFD} eins`], ziel: `Ziel ${FFFD}` };
  const aufgabeDatei = await ladeAb(() => speichereAufgabeAlsDatei(entwurf, workspace, bereiche));
  const aus = await importiereDatei(dateiAus(aufgabeDatei.inhalt, aufgabeDatei.dateiname));
  assert.equal(aus.ausAufgabendatei, true);
  assert.equal(aus.projekt.aufgabe.titel, entwurf.titel);
  assert.deepEqual(aus.projekt.aufgabe.schritte, entwurf.schritte);
  assert.ok(JSON.stringify(aus.projekt.aufgabe.start).includes(text));
  // Ein Projekt mit dieser Aufgabe in einer Sicherung
  const mitAufgabe = projektAusAufgabe(aus.projekt.aufgabe);
  const sicherungMitAufgabe = await ladeAb(() => exportiereProjektsammlung([mitAufgabe]));
  const [zurueckMitAufgabe] = await importiereProjektsammlung(dateiAus(sicherungMitAufgabe.inhalt, sicherungMitAufgabe.dateiname));
  assert.deepEqual(zurueckMitAufgabe.aufgabe.schritte, entwurf.schritte);

  // Die Prüfung selbst: gültiges UTF-8 mit dem Zeichen geht durch, Latin-1 mit Umlauten nicht (auch nicht, wenn auch ein echtes U+FFFD dabei ist).
  const utf8 = new TextEncoder().encode(`{"a":"${FFFD}"}`);
  pruefeKodierung(new TextDecoder().decode(utf8), utf8);
  const latin1 = Buffer.from(`{"a":"Gr\u00f6\u00dfe"}`, "latin1");
  assert.throws(() => pruefeKodierung(new TextDecoder().decode(latin1), latin1), /nicht als UTF-8 gespeichert/);
  const gemischt = Buffer.concat([new TextEncoder().encode(`{"a":"${FFFD}`), Buffer.from("\u00f6", "latin1"), new TextEncoder().encode('"}')]);
  assert.throws(() => pruefeKodierung(new TextDecoder().decode(gemischt), gemischt), /nicht als UTF-8 gespeichert/);
  const dateiLatin1 = Buffer.from(JSON.stringify({ ...projekt, name: "Größe" }), "latin1");
  assert.match((await importiere("projekt", dateiLatin1, "x.codelia.json")).fehler?.message ?? "", /nicht als UTF-8 gespeichert/);
});

await pruefung("Dateigröße: genau 5 MB wird gelesen, ein Byte mehr nicht", async () => {
  const projekt = { id: "grenze", name: "Grenze", formatVersion: 4, geaendertAm: "2026-11-02T09:30:00.000Z", workspace: { blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", id: "s" }] } } };
  const gerippe = JSON.stringify({ ...projekt, fuellung: "" });
  const auffuellen = (bytes) => gerippe.replace('"fuellung":""', `"fuellung":"${" ".repeat(bytes - Buffer.byteLength(gerippe))}"`);
  const genau = auffuellen(5 * 1024 * 1024);
  assert.equal(Buffer.byteLength(genau), 5 * 1024 * 1024);
  assert.equal((await importiere("projekt", genau, "x.codelia.json")).projekte[0].name, "Grenze");
  const ueber = (await importiere("projekt", auffuellen(5 * 1024 * 1024 + 1), "x.codelia.json")).fehler;
  assert.match(ueber?.message ?? "", /zu groß/);
});

// ======================================================================
// Teil 2: Eine Klasse
// ======================================================================

const aufgabenAusFixtures = liesFixtureAufgaben(wurzel);
const klasse = erzeugeKlasse({ schueler: 25, seed: 7, aufgaben: aufgabenAusFixtures });
const alleEintraege = klasse.schueler.flatMap((s) => s.projekte);

await pruefung("Die Klasse ist bei gleichem Startwert gleich, bei anderem anders, und enthält die versprochenen Fälle", () => {
  const nochmal = erzeugeKlasse({ schueler: 25, seed: 7, aufgaben: aufgabenAusFixtures });
  assert.equal(JSON.stringify(nochmal.sammlung), JSON.stringify(klasse.sammlung), "gleicher Startwert, andere Klasse");
  assert.notEqual(JSON.stringify(erzeugeKlasse({ schueler: 25, seed: 8, aufgaben: aufgabenAusFixtures }).sammlung), JSON.stringify(klasse.sammlung));
  // Eine größere Klasse beginnt mit denselben Kindern.
  const groesser = erzeugeKlasse({ schueler: 30, seed: 7, aufgaben: aufgabenAusFixtures });
  assert.deepEqual(json(groesser.schueler.slice(0, 25)), json(klasse.schueler));
  assert.equal(klasse.schueler.length, 25);
  assert.equal(new Set(klasse.schueler.map((s) => s.kuerzel)).size, 25, "Kürzel eindeutig");
  assert.ok(klasse.schueler.every((s) => s.projekte.length >= 1 && s.projekte.length <= 4), "ein bis vier Projekte je Kind");
  assert.ok(klasse.schueler.every((s) => /^[A-Z]{3}\d*$/.test(s.kuerzel)));
  const arten = new Set(alleEintraege.map((p) => p.art));
  for (const art of ["fertig", "luecke", "halbfertig", "kaputt"]) assert.ok(arten.has(art), `Es fehlt ein Projekt der Art „${art}“`);
  const zweimal = klasse.schueler.filter((s) => {
    const ids = s.projekte.map((p) => p.aufgabeId).filter(Boolean);
    return ids.length !== new Set(ids).size;
  });
  assert.ok(zweimal.length >= 2, `Mindestens zwei Kinder mit derselben Aufgabe zweimal, gefunden ${zweimal.length}`);
  assert.ok(alleEintraege.some((p) => p.aufgabeId && p.programm.startsWith("aufgabe:")), "kein Projekt aus einer Lehreraufgabe");
  const namen = alleEintraege.map((p) => p.name);
  assert.ok(new Set(namen).size < namen.length, "Es gibt gleiche Projektnamen in der Klasse");
  assert.ok(namen.some((n) => n !== n.trim()), "Es gibt einen Namen mit Leerzeichen am Rand");
  assert.ok(namen.some((n) => /[äöüß]/i.test(n)), "Es gibt einen Namen mit Umlauten");
  assert.equal(new Set(klasse.projekte.map((p) => p.id)).size, klasse.projekte.length, "Projektkennungen eindeutig");
  // Das Kürzel steht in den Aufgaben so, wie die Kinder es eintragen: auch klein oder mit Leerzeichen. Sonst forderte der
  // Test unten („findet jedes Kind die eigene Aufgabe“) nie, dass der Vergleich Schreibweisen übergeht.
  const eingetragen = klasse.projekte.flatMap((p) => (p.aufgabe?.fuer === undefined ? [] : [p.aufgabe.fuer]));
  assert.ok(eingetragen.some((k) => k !== k.trim()), "Es gibt ein Kürzel mit Leerzeichen am Rand");
  assert.ok(eingetragen.some((k) => k.trim() !== k.trim().toUpperCase()), "Es gibt ein Kürzel in Klein- oder gemischter Schreibung");
  // Die Ablage kennt nur die Felder des Formats.
  for (const p of klasse.projekte) assert.deepEqual(Object.keys(p).filter((k) => !["id", "name", "formatVersion", "workspace", "geaendertAm", "erweiterungen", "zusatzbereiche", "stufe", "aufgabe", "rev"].includes(k)), []);
});

const sicherungsText = JSON.stringify(klasse.sammlung, null, 2);
/** Liest die Sicherung der Klasse so, wie die Lehrkraft sie öffnet (jedes Mal neu: Die Wiederherstellung ändert die Namen). */
const liesKlassenSicherung = () => importiereProjektsammlung(dateiAus(sicherungsText, "klasse.codelia-sammlung.json"));

await pruefung("Die Sicherung der Klasse lässt sich wiederherstellen: alle Projekte da, Namen eindeutig, Kennungen frisch", async () => {
  await mitAblage(async (ablage) => {
    let t = performance.now();
    const projekte = await liesKlassenSicherung();
    const lesen = performance.now() - t;
    assert.equal(projekte.length, klasse.projekte.length);
    const originale = klasse.projekte.map((p) => nachImport(p.name));
    t = performance.now();
    speichereNeueProjekte(projekte);
    const speichern = performance.now() - t;
    const belegt = [...ablage.daten.values()].reduce((summe, roh) => summe + roh.length, 0);
    console.log(`  ${klasse.schueler.length} Kinder, ${projekte.length} Projekte: Sicherung ${(sicherungsText.length / 1024).toFixed(0)} KB, Lesen ${lesen.toFixed(0)} ms, Speichern ${speichern.toFixed(0)} ms, im Browserspeicher ${(belegt / 1024).toFixed(0)} KB (${(belegt / 5 / 1024 / 1024 * 100).toFixed(1)} % von 5 MiB)`);
    const liste = listeProjekte();
    assert.equal(liste.length, klasse.projekte.length);
    assert.equal(new Set(liste.map((p) => p.name)).size, liste.length, "Namen nach der Wiederherstellung nicht eindeutig");
    const urspruenglich = new Set(klasse.projekte.map((p) => p.id));
    assert.ok(liste.every((p) => !urspruenglich.has(p.id)), "Kennungen der Sicherung wurden übernommen statt neu vergeben");
    // Jeder neue Name ist der alte, höchstens mit „ (n)“ dahinter.
    const nachher = projekte.map((p) => p.name);
    nachher.forEach((name, i) => assert.ok(name === originale[i] || name.startsWith(`${originale[i]} (`), `„${originale[i]}“ wurde zu „${name}“`));
  });
});

await pruefung("Jedes Projekt der Klasse öffnet sich wieder, und Python und Simulatorcode entstehen und sind gültig", async () => {
  const programme = [];
  const jsProbleme = [];
  await mitAblage(async (ablage) => {
    speichereNeueProjekte(await liesKlassenSicherung());
    for (const eintrag of listeProjekte()) {
      const projekt = ladeProjekt(eintrag.id);
      assert.ok(projekt, `Projekt „${eintrag.name}“ lässt sich nicht laden`);
      const ws = new Blockly.Workspace();
      try {
        ladeArbeitsraumSicher(ws, pruefeArbeitsraum(projekt.workspace));
        const starts = ws.getBlocksByType("codelia_on_start", false).length;
        assert.equal(starts, 1, `„${eintrag.name}“: ${starts} Startblöcke`);
      } finally { ws.dispose(); }
      const code = erzeugeCode(projekt.workspace);
      programme.push({ name: eintrag.name + "|" + eintrag.id, code: code.python });
      const problem = jsFehler(code.js);
      if (problem) jsProbleme.push(`${eintrag.name}: ${problem}`);
    }
    assert.equal(ablage.ids().length, klasse.projekte.length);
  });
  assert.deepEqual(jsProbleme, []);
  const fehler = pythonFehler(programme);
  assert.deepEqual([...fehler.entries()].map(([n, f]) => `${n}: ${f}`), [], "Python mit Syntaxfehlern");
  assert.equal(programme.length, klasse.projekte.length);
});

await pruefung("Im Simulator laufen die Programme: fertige ohne unerwarteten Fehler, kaputte mit verständlicher Meldung", async () => {
  const projekteNachId = new Map(klasse.projekte.map((p) => [p.id, p]));
  const unerwartet = [];
  const bilanz = { fertig: 0, grenze: 0, SimFehler: 0 };
  for (const eintrag of alleEintraege) {
    const code = erzeugeCode(projekteNachId.get(eintrag.id).workspace);
    const lauf = await simulatorLauf(code.js);
    if (lauf.art in bilanz) bilanz[lauf.art]++;
    if (eintrag.erwarteSimFehler) {
      if (lauf.art !== "SimFehler") unerwartet.push(`${eintrag.name} (${eintrag.bearbeitungen.join("+")}): erwartet SimFehler, ist ${lauf.art}`);
      else if (!lauf.meldung || /undefined|\[object/.test(lauf.meldung)) unerwartet.push(`${eintrag.name}: Meldung unbrauchbar: ${lauf.meldung}`);
    } else if (!["fertig", "grenze", "SimFehler"].includes(lauf.art)) {
      unerwartet.push(`${eintrag.name} (${eintrag.programm}, ${eintrag.bearbeitungen.join("+")}): ${lauf.art}: ${lauf.meldung}`);
    }
  }
  assert.deepEqual(unerwartet, []);
  console.log(`  Läufe: ${bilanz.fertig} fertig, ${bilanz.grenze} bis zur Schrittgrenze (Endlosschleife), ${bilanz.SimFehler} mit Simulatorfehler`);
});

await pruefung("Die Aufgabe jedes Kindes wird wiedergefunden, auch wenn es sie zweimal hat", async () => {
  let geprueft = 0;
  for (const kind of klasse.schueler) {
    const eigene = klasse.projekte.filter((p) => kind.projekte.some((e) => e.id === p.id));
    // Jedes Kind arbeitet im eigenen Browser: Seine Sicherung allein kommt in eine frische Ablage.
    const sicherung = JSON.stringify({ ...klasse.sammlung, projekte: eigene, _klasse: undefined });
    await mitAblage(async () => {
      speichereNeueProjekte(await importiereProjektsammlung(dateiAus(sicherung, `${kind.kuerzel}.codelia-sammlung.json`)));
      for (const aufgabeId of new Set(kind.projekte.map((p) => p.aufgabeId).filter(Boolean))) {
        const gefunden = findeAufgabenProjekt(aufgabeId, kind.kuerzel);
        assert.ok(gefunden, `${kind.kuerzel}: Aufgabe ${aufgabeId} wird nicht gefunden`);
        assert.equal(ladeProjekt(gefunden).aufgabe.id, aufgabeId);
        // Es ist eines der Projekte dieses Kindes zu dieser Aufgabe (bei zwei gleichen, eines davon).
        const anzahl = kind.projekte.filter((p) => p.aufgabeId === aufgabeId).length;
        assert.ok(listeProjekte().filter((p) => ladeProjekt(p.id).aufgabe?.id === aufgabeId).length === anzahl);
        geprueft++;
      }
      assert.equal(findeAufgabenProjekt("gibt-es-nicht"), null);
    });
  }
  console.log(`  ${geprueft} Aufgaben bei ${klasse.schueler.length} Kindern wiedergefunden`);
});

await pruefung("Jede Einzeldatei hat das Kürzel im Namen, lässt sich öffnen und behält Kennung und Aufgabe", async () => {
  const dateien = einzeldateien(klasse);
  assert.equal(dateien.length, klasse.projekte.length);
  for (const d of dateien) {
    assert.ok(d.dateiname.startsWith(`${d.kuerzel}-`), `${d.dateiname}: Kürzel fehlt`);
    assert.ok(/\.json$/.test(d.dateiname));
    const { projekt, ausAufgabendatei } = await importiereDatei(dateiAus(d.inhalt, d.dateiname));
    const original = klasse.projekte.find((p) => p.id === d.projektId);
    assert.equal(ausAufgabendatei, false);
    assert.equal(projekt.id, original.id, "Einzeldateien behalten ihre Kennung");
    assert.equal(projekt.name, nachImport(original.name));
    assert.deepEqual(json(projekt.aufgabe?.id), json(original.aufgabe?.id));
    assert.equal(JSON.parse(d.inhalt).rev, undefined, "eine Einzeldatei trägt keine Schreibnummer");
  }
});

/**
 * Führt fn mit einem verbundenen Ordner „Projekte“ aus, und zwar einem, der „Test“ und „test“ für dieselbe Datei hält
 * (Windows, macOS): das strengere der beiden Schulrechner-Dateisysteme. Das Profil ist leer wie am ersten Tag.
 */
async function mitOrdnerAttrappe(fn) {
  const zurueck = [
    setzeGlobal("localStorage", new LokalerSpeicher()),
    setzeGlobal("indexedDB", neueIndexedDb()),
  ];
  const ordner = new Verzeichnis("Projekte", { ohneGrossKlein: true });
  zurueck.push(setzeGlobal("window", { ...fensterAttrappe, showDirectoryPicker: async () => ordner }));
  try {
    await waehleOrdner();
    return await fn(ordner);
  } finally {
    await trenneOrdner();
    for (const z of zurueck.reverse()) z();
  }
}

await pruefung("Im Ordner „Projekte“ bekommt jedes Projekt seine eigene Datei, auch bei gleichen Namen, anderer Schreibweise und gemeinsamem Gerät", async () => {
  const mitInhalt = (ordner, projekte) => {
    assert.equal(ordner.namen.length, projekte.length, `Dateien und Projekte passen nicht zusammen:\n${ordner.stand().join("\n")}`);
    assert.equal(new Set(ordner.namen.map((n) => n.toLowerCase())).size, projekte.length, "Dateinamen im Ordner nicht eindeutig");
    for (const p of projekte) {
      const datei = ordner.namen.find((n) => ordner.idIn(n) === p.id);
      assert.ok(datei, `Projekt „${p.name}“ (${p.id}) hat keine Datei`);
      assert.deepEqual(JSON.parse(ordner.lies(datei)).workspace, json(p.workspace), `${datei} enthält den Stand eines anderen Projekts`);
    }
  };
  const kopie = (p, id, name) => ({ ...p, id, name });
  let geschrieben = 0;
  // Jedes Kind hat seinen eigenen Browser und seinen eigenen Ordner. Dazu drei Projekte, die sich nur in der Schreibweise unterscheiden.
  for (const kind of klasse.schueler) {
    const eigene = klasse.projekte.filter((p) => kind.projekte.some((e) => e.id === p.id));
    const vorlage = eigene[0];
    const ausserdem = ["Spiel", "spiel", "SPIEL"].map((name, i) => kopie(vorlage, `${kind.kuerzel}-schreibweise-${i}`, name));
    const alle = [...eigene, ...ausserdem];
    await mitOrdnerAttrappe(async (ordner) => {
      for (const p of alle) await schreibeProjektInOrdner(p, kind.kuerzel);
      mitInhalt(ordner, alle);
      // Ein zweiter Durchgang (das Kind arbeitet weiter) legt keine neuen Dateien an.
      for (const p of alle) await schreibeProjektInOrdner(p, kind.kuerzel);
      mitInhalt(ordner, alle);
    });
    geschrieben += alle.length;
  }
  // Ein gemeinsam benutztes Gerät: alle Kinder, ein Ordner. Die Kinder tragen ihr Kürzel ein; wer keines hat, teilt sich den Anfang des Namens.
  await mitOrdnerAttrappe(async (ordner) => {
    const ohneKuerzel = klasse.schueler.map((kind, i) => (i % 5 === 0 ? { kind, kuerzel: "" } : { kind, kuerzel: kind.kuerzel }));
    const alle = [];
    for (const { kind, kuerzel } of ohneKuerzel) {
      for (const e of kind.projekte) {
        const p = klasse.projekte.find((x) => x.id === e.id);
        await schreibeProjektInOrdner(p, kuerzel);
        alle.push(p);
      }
    }
    mitInhalt(ordner, alle);
  });
  console.log(`  ${geschrieben} Projekte einzeln und ${klasse.projekte.length} auf einem gemeinsamen Gerät in den Ordner geschrieben, jedes in seiner eigenen Datei`);
});

await pruefung("Exportieren und wieder Öffnen behält die Aufgabe und ihre Einschränkung (Einzeldatei und Sicherung)", async () => {
  const mitEinschraenkung = klasse.projekte.filter((p) => p.aufgabe && schraenktEin(p.aufgabe));
  assert.ok(mitEinschraenkung.length >= 1, "Die Klasse hat kein Projekt mit eingeschränktem Werkzeugkasten (Aufgabenfixtures fehlen?)");
  const proben = [...mitEinschraenkung.slice(0, 3), ...klasse.projekte.filter((p) => p.aufgabe && !schraenktEin(p.aufgabe)).slice(0, 3)];
  const werkzeug = (aufgabe, projekt) => baueWerkzeugkasten(projekt.erweiterungen, projekt.zusatzbereiche, projekt.stufe ?? "standard", schraenktEin(aufgabe) ? { kategorien: aufgabe.kategorien, bloecke: aufgabe.bloecke } : undefined);
  const namen = (kasten) => json(kasten.contents.map((c) => c.name ?? c.custom));
  for (const projekt of proben) {
    // Einzeldatei über die echte Exportfunktion
    const heruntergeladen = await ladeAb(() => exportiereProjekt(projekt, "MIA"));
    assert.match(heruntergeladen.dateiname, /^MIA-.+\.codelia\.json$/);
    // Das Kürzel steht nur im Dateinamen: Es steckt weder in der Datei noch im Projekt, das daraus entsteht.
    assert.ok(!heruntergeladen.inhalt.includes("MIA"), "Das Kürzel steht in der Datei");
    const { projekt: zurueck } = await importiereDatei(dateiAus(heruntergeladen.inhalt, heruntergeladen.dateiname));
    assert.equal(zurueck.id, projekt.id);
    assert.equal(zurueck.name, projekt.name, "Der Import verändert den Namen (zum Beispiel um das Kürzel aus dem Dateinamen)");
    assert.deepEqual(json(zurueck.aufgabe.kategorien), json(projekt.aufgabe.kategorien));
    assert.deepEqual(json(zurueck.aufgabe.bloecke), json(projekt.aufgabe.bloecke));
    assert.deepEqual(json(zurueck.aufgabe.erweiterungen), json(projekt.aufgabe.erweiterungen));
    assert.deepEqual(json(zurueck.aufgabe.zusatzbereiche), json(projekt.aufgabe.zusatzbereiche));
    assert.equal(zurueck.aufgabe.titel, projekt.aufgabe.titel);
    assert.equal(zurueck.aufgabe.id, projekt.aufgabe.id);
    assert.equal(schraenktEin(zurueck.aufgabe), schraenktEin(projekt.aufgabe));
    assert.deepEqual(json(zurueck.erweiterungen), json(projekt.erweiterungen));
    assert.deepEqual(json(zurueck.zusatzbereiche), json(projekt.zusatzbereiche));
    assert.equal(zurueck.stufe, projekt.stufe);
    // Der Werkzeugkasten, den die Schülerin danach sieht, ist derselbe.
    assert.deepEqual(namen(werkzeug(zurueck.aufgabe, zurueck)), namen(werkzeug(projekt.aufgabe, projekt)));
    // Das Startprogramm der Aufgabe übersteht den Weg (es wird beim Import geprüft und dabei sortiert).
    assert.deepEqual(json(pruefeArbeitsraum(zurueck.aufgabe.start)), json(zurueck.aufgabe.start));
    assert.deepEqual(json(zurueck.workspace), json(pruefeArbeitsraum(projekt.workspace)));
  }
  // Sammlung über die echte Exportfunktion, bei gesetztem Kürzel (wie bei einem Kind, das es im Projekte-Fenster eingetragen hat)
  const sicherung = await ladeAb(() => exportiereProjektsammlung(proben, "MIA"));
  // Mit Kürzel heißt die Sicherung anders als die der anderen Kinder: 25 Dateien in einem Ordner bleiben auseinanderzuhalten.
  assert.equal(sicherung.dateiname, "MIA-codelia-sicherung.codelia-sammlung.json");
  const zurueck = await importiereProjektsammlung(dateiAus(sicherung.inhalt, sicherung.dateiname));
  assert.equal(zurueck.length, proben.length);
  zurueck.forEach((p, i) => {
    assert.equal(p.aufgabe.id, proben[i].aufgabe.id);
    assert.deepEqual(json(p.aufgabe.kategorien), json(proben[i].aufgabe.kategorien));
    assert.deepEqual(json(p.aufgabe.bloecke), json(proben[i].aufgabe.bloecke));
    assert.notEqual(p.id, proben[i].id, "Sicherungen bekommen frische Kennungen");
  });
  assert.ok(globalThis.localStorage.getItem("codelia.sicherung"), "der Export merkt sich den Zeitpunkt der Sicherung");
});

await pruefung("Vorbelegen des Browserspeichers wie in tests/fixtures/README.md: Liste, letztes Projekt und Kürzel stimmen", () => {
  const einzel = klasse.schueler[0];
  const eintraege = speicherEintraege(klasse, { kuerzel: einzel.kuerzel });
  const bisher = globalThis.localStorage;
  const frisch = new LokalerSpeicher();
  globalThis.localStorage = frisch;
  setzeProjektSpeicher(); // die echte Ablage auf Basis von localStorage
  try {
    for (const [schluessel, wert] of Object.entries(eintraege)) frisch.setItem(schluessel, wert);
    assert.deepEqual(listeProjekte().map((p) => p.id).sort(), einzel.projekte.map((p) => p.id).sort());
    const start = oeffneStartprojekt();
    assert.equal(start.id, eintraege["codelia.aktuell"]);
    assert.equal(frisch.getItem("codelia.kuerzel"), einzel.kuerzel);
    for (const p of einzel.projekte) assert.ok(pruefeArbeitsraum(ladeProjekt(p.id).workspace));
    // Alle Kinder in einem Browser (ein gemeinsam benutztes Gerät)
    const alle = new LokalerSpeicher();
    globalThis.localStorage = alle;
    for (const [schluessel, wert] of Object.entries(speicherEintraege(klasse))) alle.setItem(schluessel, wert);
    assert.equal(listeProjekte().length, klasse.projekte.length);
  } finally {
    globalThis.localStorage = bisher;
  }
});

// ======================================================================
// Teil 3: 150 Projekte auf einem gemeinsam benutzten Gerät
// ======================================================================

const gross = erzeugeKlasse({ schueler: 90, seed: 11, projekteGesamt: 150, aufgaben: aufgabenAusFixtures });

await pruefung("150 Projekte: Wiederherstellung, Liste und Aufgabensuche bleiben schnell; Speicherbedarf wird gemessen", async () => {
  assert.equal(gross.projekte.length, 150);
  const grosseSicherung = JSON.stringify(gross.sammlung, null, 2);
  await mitAblage(async (ablage) => {
    let t = performance.now();
    const projekte = await importiereProjektsammlung(dateiAus(grosseSicherung, "gross.codelia-sammlung.json"));
    const lesen = performance.now() - t;
    t = performance.now();
    speichereNeueProjekte(projekte);
    const speichern = performance.now() - t;

    t = performance.now();
    const liste = listeProjekte();
    const listeMs = performance.now() - t;
    assert.equal(liste.length, 150);
    assert.equal(new Set(liste.map((p) => p.name)).size, 150, "Namen eindeutig");
    assert.ok(listeMs < 2000, `listeProjekte() mit 150 Projekten dauert ${listeMs.toFixed(0)} ms`);

    t = performance.now();
    assert.equal(findeAufgabenProjekt("gibt-es-nicht"), null);
    const suchen = performance.now() - t;
    assert.ok(suchen < 4000, `findeAufgabenProjekt dauert ${suchen.toFixed(0)} ms`);

    t = performance.now();
    freierName("Mein Programm");
    const namen = performance.now() - t;

    // Speicherbedarf: so, wie die Ablage ihn braucht, und so, wie die Sicherungsdatei ihn braucht.
    const gespeichert = [...ablage.daten.values()].map((roh) => roh.length).sort((a, b) => a - b);
    const summe = gespeichert.reduce((a, b) => a + b, 0);
    const mittel = summe / gespeichert.length;
    const grenze = 5 * 1024 * 1024;
    const aufgabenAnteil = klasse.projekte.filter((p) => p.aufgabe).reduce((a, p) => a + JSON.stringify(p.aufgabe.start).length, 0) /
      klasse.projekte.reduce((a, p) => a + JSON.stringify(p).length, 0);
    console.log(`  Lesen der Sicherung ${lesen.toFixed(0)} ms, Speichern von 150 Projekten ${speichern.toFixed(0)} ms (jedes ruft freierName und damit listeProjekte auf)`);
    console.log(`  listeProjekte() ${listeMs.toFixed(0)} ms, findeAufgabenProjekt (ohne Treffer) ${suchen.toFixed(0)} ms, freierName ${namen.toFixed(0)} ms`);
    console.log(`  Ablage je Projekt: Mittel ${(mittel / 1024).toFixed(1)} KB, Median ${(gespeichert[75] / 1024).toFixed(1)} KB, größtes ${(gespeichert[149] / 1024).toFixed(1)} KB; zusammen ${(summe / 1024).toFixed(0)} KB`);
    console.log(`  Bei 5 MiB localStorage passen etwa ${Math.floor(grenze / mittel)} solche Projekte (Zeichen gezählt; Browser rechnen verschieden)`);
    console.log(`  Sicherungsdatei: ${(grosseSicherung.length / 1024 / 1024).toFixed(2)} MB für 150 Projekte; die Wiederherstellung nimmt höchstens 64 MB, das wären etwa ${Math.floor(64 * 1024 * 1024 / (grosseSicherung.length / 150))} Projekte`);
    console.log(`  Das Startprogramm der Aufgabe liegt in jedem Aufgabenprojekt ein zweites Mal im Projekt: etwa ${(aufgabenAnteil * 100).toFixed(0)} % der Größe`);
  });
});

await pruefung("Sicherung mit 700 Projekten: Export und Import im Rundweg (über 5 MB, unter 64 MB)", async () => {
  // Eine Lehrkraft stellt mehrere Kurse auf einem Gerät wieder her: Die Datei, die Codelia selbst schreibt, muss es auch lesen.
  const projekte = Array.from({ length: 700 }, (_, i) => ({ ...gross.projekte[i % gross.projekte.length], id: `rundweg-${i}`, name: `Projekt ${i}` }));
  const { inhalt } = await ladeAb(() => exportiereProjektsammlung(projekte, "LEH"));
  assert.ok(Buffer.byteLength(inhalt) > 5 * 1024 * 1024, `Die Probe muss über der Grenze für Einzeldateien liegen (${Buffer.byteLength(inhalt)} Bytes)`);
  const gelesen = await importiereProjektsammlung(dateiAus(inhalt, "LEH-codelia-sicherung.codelia-sammlung.json"));
  assert.equal(gelesen.length, 700);
  assert.deepEqual(gelesen.map((p) => p.name), projekte.map((p) => p.name));
});

await pruefung("Sicherung: über 64 MB bricht der Export ab, bevor etwas heruntergeladen wird; der Import nennt seine Grenze", async () => {
  const riesig = [{ ...gross.projekte[0], name: "x".repeat(65 * 1024 * 1024) }];
  await assert.rejects(
    () => ladeAb(() => exportiereProjektsammlung(riesig)),
    (fehler) => /64 MB/.test(fehler.message) && /Sicherung/.test(fehler.message),
  );
  // Die Meldung beim Lesen nennt die Grenze der jeweiligen Art von Datei.
  const sammlungKopf = '{"typ":"codelia-projektsammlung","formatVersion":4,"projekte":[],"fuellung":"';
  const zuGross = await importiere("sammlung", sammlungKopf + " ".repeat(64 * 1024 * 1024) + '"}', "x.codelia-sammlung.json");
  assert.match(zuGross.fehler?.message ?? "", /höchstens 64 MB/);
  const einzel = await importiere("projekt", " ".repeat(5 * 1024 * 1024 + 1), "x.codelia.json");
  assert.match(einzel.fehler?.message ?? "", /höchstens 5 MB/);
});

// ======================================================================
// Teil 4: Namen, die nicht kollidieren dürfen
// ======================================================================

await pruefung("Variablen- und Funktionsnamen aus Schlüsselwörtern und Funktionsnamen ergeben gültigen Code", () => {
  const woerter = JSON.parse(execFileSync("python3", ["-I", "-c", "import keyword, builtins, json; print(json.dumps(keyword.kwlist + keyword.softkwlist + [n for n in dir(builtins) if not n.startswith('_')]))"], { encoding: "utf8" }));
  const javascript = "break case catch class const continue debugger default delete do else enum export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield await arguments eval undefined NaN Infinity name length constructor __proto__ Object Array Math toString hasOwnProperty".split(" ");
  const namen = [...new Set([...woerter, ...javascript])];
  const programme = [];
  const problemeJs = [];
  for (const name of namen) {
    for (const als of ["variable", "funktion"]) {
      const ws = als === "variable"
        ? { variables: [{ id: "v1", name, type: "Zahl" }], blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", id: "s", inputs: { DECLARATIONS: { block: { type: "codelia_var_number_declare", id: "d", fields: { VAR: { id: "v1" } }, inputs: { VALUE: { shadow: { type: "math_number", id: "n", fields: { NUM: 5 } } } } } } },
          next: { block: { type: "codelia_display_number", id: "a", inputs: { NUM: { block: { type: "codelia_var_number_get", id: "g", fields: { VAR: { id: "v1" } } } } } } } }] } }
        : { blocks: { languageVersion: 0, blocks: [
          { type: "codelia_on_start", id: "s", next: { block: { type: "procedures_callnoreturn", id: "c", extraState: { name } } } },
          { type: "procedures_defnoreturn", id: "f", x: 300, y: 20, fields: { NAME: name }, inputs: { STACK: { block: { type: "codelia_display_clear", id: "k" } } } },
        ] } };
      const code = erzeugeCode(ws);
      programme.push({ name: `${als} ${name}`, code: code.python });
      const problem = jsFehler(code.js);
      if (problem) problemeJs.push(`${als} ${name}: ${problem}`);
    }
  }
  assert.deepEqual(problemeJs, [], "Simulatorcode ungültig");
  const fehler = [...pythonFehler(programme).keys()];
  assert.deepEqual(fehler, [], `Python ungültig für: ${fehler.join(", ")}`);
  console.log(`  ${namen.length} Namen als Variable und als Funktion`);
});

// ======================================================================
// Teil 5: Die Lehrkraft erstellt Aufgaben; Kennungen; die Klasse im Klassenzimmer
// ======================================================================

await pruefung("Aufgabe erstellen: Was pruefeEntwurf durchlässt, lässt sich als Datei wieder öffnen", async () => {
  const ws = lernreihe[3].workspace;
  const bereiche = { erweiterungen: [], zusatzbereiche: [] };
  const lang = (n, zeichen = "s") => zeichen.repeat(n);
  const ok = { titel: "Würfel", schritte: ["Probiere es aus."] };
  const lesen = (entwurf) => {
    try { return { info: liesAufgabeDatei(JSON.parse(aufgabeAlsText(entwurf, ws, bereiche, "fixture-entwurf"))) }; } catch (fehler) { return { fehler }; }
  };
  // Der Entwurf darf nie milder sein als das Öffnen. Strenger ist er nur bei Aufgaben ohne Schritt: Die Datei wäre lesbar, die Karte aber leer.
  const vergleiche = (entwurf, meldung) => {
    const gelesen = lesen(entwurf);
    if (meldung === null) {
      assert.ok(gelesen.info, `durchgelassen, aber die Datei lässt sich nicht öffnen: ${gelesen.fehler?.message}`);
      assert.equal(gelesen.info.titel, entwurf.titel.trim());
      assert.deepEqual(gelesen.info.schritte, entwurf.schritte.map((s) => s.trim()).filter(Boolean));
      assert.equal(gelesen.info.ziel, entwurf.ziel?.trim() || undefined);
      assert.equal(gelesen.info.zusatz, entwurf.zusatz?.trim() || undefined);
    } else if (!/mindestens einen Schritt/.test(meldung)) {
      assert.ok(gelesen.fehler, `pruefeEntwurf lehnt ab („${meldung}“), obwohl sich die Datei öffnen ließe`);
    }
  };

  const faelle = [
    [ok, null],
    [{ ...ok, titel: lang(MAX_TITEL, "T") }, null],
    [{ ...ok, titel: `  ${lang(MAX_TITEL, "T")}  ` }, null],
    [{ ...ok, titel: lang(MAX_TITEL + 1, "T") }, /Titel ist zu lang/],
    [{ ...ok, titel: "😀".repeat(MAX_TITEL / 2) }, null], // gezählt wird in UTF-16-Einheiten, hier wie beim Öffnen
    [{ ...ok, titel: "😀".repeat(MAX_TITEL / 2 + 1) }, /Titel ist zu lang/],
    [{ ...ok, titel: "   " }, /Gib der Aufgabe einen Titel/],
    [{ ...ok, schritte: [] }, /mindestens einen Schritt/],
    [{ ...ok, schritte: ["", "  "] }, /mindestens einen Schritt/],
    [{ ...ok, schritte: Array(MAX_SCHRITTE).fill("s") }, null],
    [{ ...ok, schritte: [" ", ...Array(MAX_SCHRITTE + 1).fill("s")] }, /höchstens 20 Schritte möglich \(jetzt 21\)/],
    [{ ...ok, schritte: ["a", "", lang(MAX_TEXT)] }, null],
    [{ ...ok, schritte: ["a", "", lang(MAX_TEXT + 1)] }, /Schritt 2 ist zu lang/],
    [{ ...ok, ziel: lang(MAX_TEXT) }, null],
    [{ ...ok, ziel: lang(MAX_TEXT + 1) }, /„Ziel“ ist zu lang/],
    [{ ...ok, zusatz: lang(MAX_TEXT) }, null],
    [{ ...ok, zusatz: lang(MAX_TEXT + 1) }, /„Zusatzaufgabe“ ist zu lang/],
  ];
  for (const [entwurf, muster] of faelle) {
    const meldung = pruefeEntwurf(entwurf);
    const wer = JSON.stringify(entwurf).slice(0, 90);
    if (muster === null) assert.equal(meldung, null, `${wer}: erwartet ohne Meldung`);
    else assert.match(meldung ?? "", muster, wer);
    vergleiche(entwurf, meldung);
  }

  // Viele Entwürfe an den Grenzen: Beide Seiten müssen vorkommen, sonst prüft das nichts.
  const zufall = Zufall.fuer(11, "entwuerfe");
  const laenge = (grenze) => zufall.wahl([0, 1, grenze - 1, grenze, grenze + 1, zufall.ganz(2, grenze)]);
  const text = (n, rand) => (rand ? " ".repeat(zufall.ganz(0, 3)) : "") + "ä".repeat(n) + (rand ? "\t ".slice(0, zufall.ganz(0, 2)) : "");
  let durchgelassen = 0;
  const abgelehnt = {};
  for (let i = 0; i < 600; i++) {
    const rand = zufall.wahr(0.5);
    const entwurf = {
      titel: text(laenge(MAX_TITEL), rand),
      ziel: zufall.wahr(0.5) ? undefined : text(laenge(MAX_TEXT), rand),
      zusatz: zufall.wahr(0.5) ? undefined : text(laenge(MAX_TEXT), rand),
      schritte: Array.from({ length: zufall.wahl([0, 1, 2, MAX_SCHRITTE - 1, MAX_SCHRITTE, MAX_SCHRITTE + 1, MAX_SCHRITTE + 3]) }, () => (zufall.wahr(0.15) ? "  " : text(Math.max(1, laenge(MAX_TEXT)), rand))),
    };
    const meldung = pruefeEntwurf(entwurf);
    vergleiche(entwurf, meldung);
    if (meldung === null) durchgelassen++; else abgelehnt[meldung.replace(/[0-9]+/g, "n")] = (abgelehnt[meldung.replace(/[0-9]+/g, "n")] ?? 0) + 1;
  }
  assert.ok(durchgelassen >= 30, `nur ${durchgelassen} durchgelassene Entwürfe: Die Zufallsentwürfe prüfen zu wenig`);
  assert.ok(Object.keys(abgelehnt).length >= 5, `nur ${Object.keys(abgelehnt).length} Arten von Meldungen: Die Zufallsentwürfe prüfen zu wenig`);
  console.log(`  600 Zufallsentwürfe: ${durchgelassen} durchgelassen, ${600 - durchgelassen} abgelehnt in ${Object.keys(abgelehnt).length} Arten; Entwurf und Öffnen waren sich immer einig`);

  // Die Lehrkraft speichert, die Klasse öffnet.
  const gut = { titel: "Würfel & Co.", ziel: "Du würfelst.", schritte: ["Eins", "Zwei"], zusatz: "Mehr", stufe: "einsteiger", kategorien: ["Anzeige", "Kontrolle"] };
  const datei = await ladeAb(() => speichereAufgabeAlsDatei(gut, ws, bereiche));
  assert.equal(datei.dateiname, aufgabeDateiname(gut.titel));
  assert.ok(datei.dateiname.endsWith(".codelia-aufgabe.json") && !/[/\\\u0000-\u001f]/.test(datei.dateiname), datei.dateiname);
  const geoeffnet = await importiereDatei(dateiAus(datei.inhalt, datei.dateiname));
  assert.equal(geoeffnet.ausAufgabendatei, true);
  assert.equal(geoeffnet.projekt.name, gut.titel);
  assert.equal(geoeffnet.projekt.stufe, "einsteiger");
  assert.deepEqual(json(geoeffnet.projekt.aufgabe.kategorien), gut.kategorien);
  assert.deepEqual(json(geoeffnet.projekt.aufgabe.schritte), gut.schritte);
  assert.equal(geoeffnet.projekt.aufgabe.zusatz, "Mehr");
  assert.deepEqual(json(geoeffnet.projekt.workspace), json(pruefeArbeitsraum(ws)));
  // Jedes Speichern schreibt eine neue Kennung: Zwei Dateien aus derselben Vorlage sind zwei Aufgaben.
  const nochmal = await ladeAb(() => speichereAufgabeAlsDatei(gut, ws, bereiche));
  assert.notEqual(JSON.parse(nochmal.inhalt).id, JSON.parse(datei.inhalt).id);

  // Was nicht lesbar wäre, wird gar nicht erst geschrieben (ladeAb prüft: keine Datei, wenn die Funktion wirft).
  await assert.rejects(ladeAb(() => speichereAufgabeAlsDatei({ ...ok, schritte: Array(MAX_SCHRITTE + 1).fill("s") }, ws, bereiche)), /höchstens 20 Schritte/);
  await assert.rejects(ladeAb(() => speichereAufgabeAlsDatei({ ...ok, titel: " " }, ws, bereiche)), /Titel/);
  // Auch was pruefeEntwurf nicht kennt (kein einziger erlaubter Bereich), fängt die Probe vor dem Speichern ab.
  await assert.rejects(ladeAb(() => speichereAufgabeAlsDatei({ ...ok, kategorien: [] }, ws, bereiche)), /Diese Aufgabe lässt sich nicht speichern\. Die Aufgabe erlaubt keinen einzigen Block/);
});

await pruefung("Block-Kennungen: Erlaubt ist, was Blockly selbst würfelt; alles andere lehnt der Import ab", () => {
  // Lose Blöcke nebeneinander: Für die Kennungen braucht es keinen Startblock.
  const lose = (...ids) => ({ blocks: { languageVersion: 0, blocks: ids.map((id, i) => ({ type: "codelia_display_clear", id, x: 20 * (i % 50), y: 20 * Math.floor(i / 50) })) } });
  const lehntAb = (arbeitsraum, name) => {
    for (const optionen of [{}, { unbekannteWeglassen: true }]) assert.throws(() => pruefeArbeitsraum(arbeitsraum, optionen), /ungültige Block-IDs/, name);
  };

  // Das Alphabet oben stimmt mit dem von Blockly überein: nichts fehlt, nichts ist zu viel.
  const gewuerfelt = new Set(Array.from({ length: 3000 }, () => Blockly.utils.idGenerator.genUid()));
  assert.deepEqual([...new Set([...gewuerfelt].join(""))].sort(), [...BLOCKLY_ALPHABET].sort(), "Blockly würfelt andere Zeichen als die erlaubten");
  assert.ok(pruefeArbeitsraum(lose(...gewuerfelt)), "von Blockly gewürfelte Kennungen");
  // Und so, wie der Editor sie macht: Blöcke ohne Kennung bekommen eine, die der Import annimmt.
  const echt = new Blockly.Workspace();
  try {
    for (let i = 0; i < 300; i++) echt.newBlock("codelia_display_clear");
    const gespeichert = Blockly.serialization.workspaces.save(echt);
    assert.deepEqual(kennungsProbleme(gespeichert), []);
    assert.ok(pruefeArbeitsraum(gespeichert));
  } finally { echt.dispose(); }
  // Jedes erlaubte Zeichen einzeln, das ganze Alphabet, genau 100 Zeichen, und Kennungen, die wie Code aussehen.
  for (const ids of [[...BLOCKLY_ALPHABET], [BLOCKLY_ALPHABET], ["k".repeat(100)], ["${globalThis.gepollt=1}", "`x`", "x);//", "*/x/*", "a.b-c_d:e", "0"]]) assert.ok(pruefeArbeitsraum(lose(...ids)));
  // Fehlt die Kennung (oder ist null), vergibt der Import eine.
  for (const ohne of [{}, { id: null }]) {
    const ergebnis = pruefeArbeitsraum({ blocks: { blocks: [{ type: "codelia_display_clear", ...ohne }] } });
    assert.deepEqual(kennungsProbleme(ergebnis), []);
    assert.equal(bloeckeIn(ergebnis).length, 1);
  }

  // Abgelehnt: jedes Zeichen außerhalb des Alphabets (auch unsichtbare), leer, zu lang, keine Zeichenkette, doppelt.
  const verboten = [" ", '"', "'", "<", ">", "&", "\\", "\n", "\r", "\t", "\u0000", "\u007f", " ", "ä", "ß", "€", "😀", "‮", "​", " "];
  for (const zeichen of verboten) lehntAb(lose(`a${zeichen}b`), `Kennung mit ${JSON.stringify(zeichen)}`);
  lehntAb(lose(""), "leer");
  lehntAb(lose("k".repeat(101)), "101 Zeichen");
  for (const falsch of [5, 0, true, false, {}, []]) lehntAb({ blocks: { blocks: [{ type: "codelia_display_clear", id: falsch }] } }, `Kennung ${JSON.stringify(falsch)}`);
  lehntAb(lose("a", "a"), "doppelt");
  // Auch Eingaben und Platzhalter (Schatten) tragen Kennungen, die stimmen müssen.
  const text = (id) => ({ type: "text", id, fields: { TEXT: "x" } });
  lehntAb({ blocks: { blocks: [{ type: "codelia_display_text", id: "a", inputs: { TEXT: { block: text("ein block") } } }] } }, "schlechte Kennung in einer Eingabe");
  lehntAb({ blocks: { blocks: [{ type: "codelia_display_text", id: "a", inputs: { TEXT: { shadow: text("b") } } }, { type: "codelia_display_clear", id: "b" }] } }, "Schatten und Block mit derselben Kennung");
  lehntAb({ blocks: { blocks: [{ type: "codelia_display_text", id: "a", inputs: { TEXT: { block: text("b"), shadow: text("b") } } }] } }, "Block und Schatten derselben Eingabe mit derselben Kennung");
});

await pruefung("Zwei verschiedene Aufgaben mit derselben Kennung: Die Fassung unterscheidet sie, die App fragt", async () => {
  const lies = (name) => liesAufgabeDatei(JSON.parse(readFileSync(join(fixtures, "aufgaben", name), "utf8")));
  const a = lies("gleiche-kennung-a.codelia-aufgabe.json");
  const b = lies("gleiche-kennung-b.codelia-aufgabe.json");
  assert.equal(a.id, b.id);
  assert.notEqual(a.titel, b.titel);
  assert.notEqual(a.fassung, b.fassung, "Verschiedene Aufgaben haben dieselbe Prüfsumme");
  await mitAblage(() => {
    const projektA = projektAusAufgabe(a);
    speichereProjekt(projektA);
    // Dieselbe Fassung: gewöhnliches Wiederöffnen („Du arbeitest schon an dieser Aufgabe“).
    assert.deepEqual(sucheAufgabenProjekt(a.id, "", a.fassung), { id: projektA.id, gleicheFassung: true });
    // Andere Fassung unter derselben Kennung: useAufgabenAblauf.ts (oeffneAufgabe) fragt, statt still das alte Projekt zu öffnen.
    assert.deepEqual(sucheAufgabenProjekt(b.id, "", b.fassung), { id: projektA.id, gleicheFassung: false });
    // Ein Projekt von vor der Prüfsumme (ohne Fassung) passt zu jeder Fassung, damit alte Projekte nichts Neues fragen.
    const alt = projektAusAufgabe({ ...a, id: "alt-ohne-fassung", fassung: undefined });
    speichereProjekt(alt);
    assert.equal(sucheAufgabenProjekt("alt-ohne-fassung", "", b.fassung)?.gleicheFassung, true);
    // Nach dem Öffnen der neuen Fassung als eigenes Projekt findet jede Fassung ihr Projekt.
    const projektB = projektAusAufgabe(b);
    speichereProjekt(projektB);
    assert.equal(sucheAufgabenProjekt(a.id, "", a.fassung)?.id, projektA.id);
    assert.equal(sucheAufgabenProjekt(b.id, "", b.fassung)?.id, projektB.id);
  });
});

await pruefung("Kürzel als Besitzer einer Aufgabe: Groß- und Kleinschreibung und Leerzeichen am Rand zählen nicht, ein anderes Kürzel schon", async () => {
  const aufgabe = liesAufgabeDatei(JSON.parse(readFileSync(join(fixtures, "aufgaben", "gleiche-kennung-a.codelia-aufgabe.json"), "utf8")));
  await mitAblage(() => {
    const miaProjekt = projektAusAufgabe(aufgabe, "MIA");
    speichereProjekt(miaProjekt);
    const leoProjekt = projektAusAufgabe(aufgabe, "LEO");
    speichereProjekt(leoProjekt);
    // So tippt ein Kind sein Kürzel beim nächsten Mal ein: Autokorrektur am iPad, Umschalttaste vergessen, Leerzeichen angehängt.
    for (const schreibweise of ["MIA", "mia", "Mia", "MIA ", " mia", "\tMIA\n"]) {
      assert.equal(sucheAufgabenProjekt(aufgabe.id, schreibweise, aufgabe.fassung)?.id, miaProjekt.id, `„${schreibweise}“ findet das Projekt von MIA nicht`);
      assert.equal(findeAufgabenProjekt(aufgabe.id, schreibweise), miaProjekt.id);
    }
    assert.equal(sucheAufgabenProjekt(aufgabe.id, "leo ", aufgabe.fassung)?.id, leoProjekt.id);
    // Ein anderes oder kein Kürzel bekommt nie das Projekt eines anderen Kindes.
    for (const fremd of ["", "  ", "MI", "MIAA", "M IA", "BEN"]) {
      assert.equal(sucheAufgabenProjekt(aufgabe.id, fremd, aufgabe.fassung), null, `„${fremd}“ bekommt ein fremdes Projekt`);
    }
    // Die Schreibweise zur Anzeige bleibt, wie sie eingetragen wurde.
    assert.equal(ladeProjekt(miaProjekt.id).aufgabe.fuer, "MIA");
  });
});

await pruefung("Gemeinsam benutztes Gerät: Mit seinem Kürzel findet jedes Kind die eigene Aufgabe wieder, nie die eines anderen", () => {
  const bisher = globalThis.localStorage;
  const alle = new LokalerSpeicher();
  globalThis.localStorage = alle;
  setzeProjektSpeicher(); // die echte Ablage auf Basis von localStorage
  try {
    for (const [schluessel, wert] of Object.entries(speicherEintraege(klasse))) alle.setItem(schluessel, wert);
    const liste = listeProjekte();
    assert.equal(liste.length, klasse.projekte.length);
    assert.ok(liste.every((p, i) => i === 0 || liste[i - 1].geaendertAm >= p.geaendertAm), "Die Liste ist nicht nach Änderungszeit sortiert");
    const besitzer = new Map(klasse.schueler.flatMap((kind) => kind.projekte.map((p) => [p.id, kind.kuerzel])));
    let paare = 0;
    for (const kind of klasse.schueler) {
      for (const aufgabeId of new Set(kind.projekte.map((p) => p.aufgabeId).filter(Boolean))) {
        const gefunden = findeAufgabenProjekt(aufgabeId, kind.kuerzel);
        assert.ok(gefunden, `${kind.kuerzel}: Aufgabe ${aufgabeId} wird nicht gefunden`);
        assert.equal(besitzer.get(gefunden), kind.kuerzel, `${kind.kuerzel} bekommt das Projekt von ${besitzer.get(gefunden)}`);
        // Ohne eingetragenes Kürzel gehört keines der Projekte dazu: Es entsteht ein eigenes statt eines fremden.
        assert.equal(findeAufgabenProjekt(aufgabeId, ""), null);
        paare++;
      }
    }
    assert.ok(paare > 0);
    beobachte(`Auf einem gemeinsam benutzten Gerät findet jedes Kind seine Aufgabe über das Kürzel (${paare} von ${paare} Fällen richtig). Wer kein Kürzel eingetragen hat, bekommt ein eigenes Projekt, nicht das eines anderen (storage.ts sucheAufgabenProjekt).`);
  } finally {
    globalThis.localStorage = bisher;
  }
});

await pruefung("Dieselbe Sicherung zweimal wiederherstellen: Beim zweiten Mal ist alles schon da, die Änderungszeiten bleiben", async () => {
  await mitAblage(async () => {
    speichereNeueProjekte(await liesKlassenSicherung());
    const vorhandene = listeProjekte().map((eintrag) => ladeProjekt(eintrag.id));
    assert.equal(vorhandene.length, klasse.projekte.length);
    // Die Zeiten der Sicherung bleiben erhalten, die Liste behält ihre Reihenfolge „zuletzt geändert“.
    const originale = new Set(klasse.projekte.map((p) => p.geaendertAm));
    assert.ok(vorhandene.every((p) => originale.has(p.geaendertAm)), "Die Änderungszeiten der Sicherung gingen verloren");
    const zweite = await liesKlassenSicherung();
    const { neu, doppelt } = trenneSchonVorhandene(zweite, vorhandene);
    assert.equal(doppelt.length, klasse.projekte.length, "Beim zweiten Wiederherstellen sind nicht alle Projekte als „schon da“ erkannt");
    assert.equal(neu.length, 0);
    // Was sich seit der Sicherung geändert hat, ist etwas anderes und kommt dazu.
    const geaendert = zweite.map((p, i) => i === 0 ? { ...p, workspace: { ...p.workspace, blocks: { ...p.workspace.blocks, blocks: [] } } } : p);
    assert.equal(trenneSchonVorhandene(geaendert, vorhandene).neu.length, 1);
  });
});

await pruefung("Voller Browserspeicher mitten in der Wiederherstellung: Es bleibt nichts Halbes zurück", async () => {
  const ablage = neueAblage();
  setzeProjektSpeicher(ablage);
  try {
    // Ein Kind hat schon Projekte im Browser.
    const eigene = JSON.stringify({ ...klasse.sammlung, projekte: klasse.projekte.slice(0, 3), _klasse: undefined });
    speichereNeueProjekte(await importiereProjektsammlung(dateiAus(eigene)));
    merkeAktuelleId(listeProjekte()[0].id);
    const vorher = { daten: new Map(ablage.daten), aktuell: leseAktuelleId() };
    ablage.limit = 3 + 20; // Platz für 20 weitere, die Sicherung hat 59
    const projekte = await liesKlassenSicherung();
    assert.ok(projekte.length > 23);
    assert.throws(() => speichereNeueProjekte(projekte), /Es wurden keine Projekte hinzugefügt/);
    assert.deepEqual([...ablage.daten.keys()], [...vorher.daten.keys()], "Nach dem Abbruch liegen andere Projekte im Speicher");
    for (const [id, roh] of vorher.daten) assert.equal(ablage.lies(id), roh, "Ein vorhandenes Projekt wurde verändert");
    assert.equal(leseAktuelleId(), vorher.aktuell);
    // Mit mehr Platz klappt derselbe Versuch.
    ablage.limit = Infinity;
    speichereNeueProjekte(await liesKlassenSicherung());
    assert.equal(listeProjekte().length, 3 + klasse.projekte.length);
  } finally { setzeProjektSpeicher(); }
});

// ---------- Schluss ----------

if (beobachtungen.length) {
  console.log(`\nBeobachtungen an der Klasse (gemessen, kein Fehler): ${beobachtungen.length}`);
  for (const b of beobachtungen) console.log(`  - ${b}`);
}
if (befunde.length) {
  console.log(`\nBekannte Auffälligkeiten (befund in erwartung.json, werden hier nur gezeigt): ${befunde.length}`);
  for (const b of befunde) console.log(`  - ${b}`);
}
if (fehlschlaege.length) {
  console.log(`\n${fehlschlaege.length} von ${bestanden + fehlschlaege.length} Prüfungen sind fehlgeschlagen:`);
  for (const { name } of fehlschlaege) console.log(`  ✗ ${name}`);
  process.exitCode = 1;
} else {
  console.log(`\n${bestanden} Prüfungen der Testklasse bestanden.`);
}
