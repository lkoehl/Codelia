// Baut die Testdateien unter tests/fixtures neu.
//
// Die meisten Dateien sind klein und könnten von Hand entstehen. Die Grenzfälle (5000 Blöcke,
// 5 MB, Tiefe 200) nicht, und für alle gilt: Aus dem Bauskript sieht man, worin sich zwei
// Dateien unterscheiden. Die Erwartungen stehen bewusst NICHT hier, sondern von Hand in
// tests/fixtures/erwartung.json: Ob eine Datei angenommen wird, soll in einem Diff sichtbar sein.
//
//   npm run klasse:fixtures            schreibt die Dateien neu (nur geänderte)
//   npm run klasse:fixtures -- --pruefen   meldet Abweichungen zwischen Skript und Dateien
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  aendereZahl, arbeitsraum, arbeitsraumMitVariablen, bild, block, deklariereListe, deklariereText,
  deklariereZahl, eingabe, farbe, funkGruppe, funkSenden, listeMit, listenElement, listenVariable, rechne,
  schatten, setzeZahl, textVariable, wenn, zahl, zahlVariable, zeigeText, zeigeZahl,
} from "../../src/project/bausteine.ts";
import { lernreihe } from "../../src/project/lernreihe.ts";
import { ausprobierProgramme, aufgabeAusBeispiel } from "../../src/project/examples.ts";
import { defaultProgram } from "../../src/project/defaultProgram.ts";
import { aufgabeAlsText } from "../../src/project/aufgabe.ts";
import { erzeugeKlasse } from "./klasse.mjs";

const GRENZE_BYTES = 5 * 1024 * 1024;
const ZEIT = "2026-11-02T09:30:00.000Z";
/** Alle Zeichen, aus denen Blockly Kennungen würfelt (Blockly.utils.idGenerator). Nur diese lässt der Import zu. */
const BLOCKLY_ALPHABET = "!#$%()*+,-./:;=?@[]^_`{|}~ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

// ---------- Bausteine für die Dateien ----------

const schoen = (wert) => JSON.stringify(wert, null, 2) + "\n";
const kompakt = (wert) => JSON.stringify(wert) + "\n";

/** Ein Projekt, so wie die App es als Datei schreibt (ohne Schreibnummer). */
const projekt = (name, workspace, zusatz = {}) => ({
  id: `fixture-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "projekt"}`,
  name,
  formatVersion: 4,
  workspace,
  geaendertAm: ZEIT,
  erweiterungen: [],
  zusatzbereiche: [],
  ...zusatz,
});

const start = (...folge) => arbeitsraum(block("codelia_on_start", "start"), ...folge);
const hallo = () => start(zeigeText("hallo", "Hallo!"));
const beispiel = (id) => ausprobierProgramme.find((b) => b.id === id).workspace;

/** Eine Aufgabendatei von Hand: Pflichtfelder, alles Weitere über `zusatz` (undefined entfernt ein Feld). */
const aufgabe = (zusatz = {}) => {
  const datei = { typ: "codelia-aufgabe", formatVersion: 1, id: "fixture-aufgabe", titel: "Eine Aufgabe", schritte: ["Probiere es aus."], workspace: hallo(), ...zusatz };
  return Object.fromEntries(Object.entries(datei).filter(([, wert]) => wert !== undefined));
};

const sammlung = (projekte, zusatz = {}) => ({
  typ: "codelia-projektsammlung", formatVersion: 4, erstelltAm: ZEIT, projekte, ...zusatz,
});

/** Start mit n Blöcken dahinter, alle in einer Reihe. */
function reihe(n) {
  let folge;
  for (let i = n; i >= 1; i--) folge = { ...block("codelia_display_clear", `k${i}`), ...(folge ? { next: { block: folge } } : {}) };
  return { blocks: { languageVersion: 0, blocks: [{ ...block("codelia_on_start", "start"), next: { block: folge } }] } };
}

/**
 * Wie reihe(n), aber als Text zusammengesetzt: JSON.stringify scheitert bei dieser Tiefe selbst mit
 * „Maximum call stack size exceeded“, und genau darum geht es hier.
 */
function reiheAlsText(n, kopf) {
  const innen = Array.from({ length: n }, (_, i) => `,"next":{"block":{"type":"codelia_display_clear","id":"k${i + 1}"`).join("");
  return `${kopf}{"type":"codelia_on_start","id":"start"${innen}${"}".repeat(2 * n)}}]}}}\n`;
}

/** Eine Wahrheitswert-Verneinung in der anderen, n-mal; ganz innen ein „wahr“. */
function verschachtelt(n) {
  let innen = block("logic_boolean", "wahr", { fields: { BOOL: "TRUE" } });
  for (let i = 1; i <= n; i++) innen = block("logic_negate", `nicht${i}`, { inputs: { BOOL: { block: innen } } });
  return { blocks: { languageVersion: 0, blocks: [block("codelia_on_start", "start"), innen] } };
}

/** Start und n lose Blöcke daneben. */
function loseBloecke(n) {
  const lose = Array.from({ length: n }, (_, i) => ({ ...block("codelia_display_clear", `l${i}`), x: (i % 100) * 28, y: 120 + Math.floor(i / 100) * 28 }));
  return { blocks: { languageVersion: 0, blocks: [block("codelia_on_start", "start"), ...lose] } };
}

/** Bytes, die wie Müll aussehen, aber bei jedem Bauen gleich sind. */
function muell(laenge) {
  const bytes = Buffer.alloc(laenge);
  let z = 12345;
  for (let i = 0; i < laenge; i++) { z = (Math.imul(z, 1103515245) + 12345) >>> 0; bytes[i] = z >>> 24; }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bytes]);
}

// ---------- Programme für die gültigen Dateien ----------

const alleTypen = arbeitsraumMitVariablen(
  [
    { id: "v-zahl", name: "Punkte", type: "Zahl" },
    { id: "v-text", name: "Gruss", type: "Text" },
    { id: "v-wahr", name: "Fertig", type: "Wahrheitswert" },
    { id: "v-farbe", name: "Lichtfarbe", type: "Farbe" },
    { id: "v-liste", name: "Messwerte", type: "Liste" },
  ],
  [
    deklariereZahl("d-zahl", "v-zahl", 3),
    deklariereText("d-text", "v-text", "Moin"),
    block("codelia_var_bool_declare", "d-wahr", { fields: { VAR: { id: "v-wahr" } }, inputs: { VALUE: schatten(block("logic_boolean", "d-wahr-wert", { fields: { BOOL: "TRUE" } })) } }),
    block("codelia_var_colour_declare", "d-farbe", { fields: { VAR: { id: "v-farbe" } }, inputs: { VALUE: schatten(farbe("d-farbe-wert", "#00ff00")) } }),
    deklariereListe("d-liste", "v-liste", listeMit("d-liste-wert", "a", "b")),
  ],
  block("codelia_on_start", "start"),
  setzeZahl("s-zahl", "v-zahl", rechne("s-rechne", "ADD", zahlVariable("s-lies", "v-zahl"), zahl("s-eins", 1))),
  zeigeZahl("a-zahl", zahlVariable("a-zahl-lies", "v-zahl")),
  zeigeText("a-text", textVariable("a-text-lies", "v-text")),
  wenn("a-wenn", block("codelia_var_bool_get", "a-wahr-lies", { fields: { VAR: { id: "v-wahr" } } }), bild("a-bild", "HEART")),
  block("codelia_rgb_all", "a-farbe", { inputs: { FARBE: eingabe(block("codelia_var_colour_get", "a-farbe-lies", { fields: { VAR: { id: "v-farbe" } } })) } }),
  zeigeText("a-liste", listenElement("a-liste-element", listenVariable("a-liste-lies", "v-liste"), zahl("a-liste-index", 0))),
);

const mitHardware = arbeitsraum(
  block("codelia_on_start", "start"),
  funkGruppe("hw-gruppe", 3),
  funkSenden("hw-senden", "Hallo!"),
  zeigeZahl("hw-co2", block("codelia_scd40", "hw-scd", { fields: { WERT: "co2" } })),
  block("codelia_motor_fahren", "hw-motor", { fields: { MOTOR: "M0", RICHTUNG: "0" }, inputs: { TEMPO: schatten(zahl("hw-tempo", 30)) } }),
  block("codelia_tone", "hw-ton", { inputs: { FREQUENZ: schatten(zahl("hw-hz", 440)), DAUER: schatten(zahl("hw-ms", 200)) } }),
);

const sonderzeichenTexte = [
  "O'Brien", 'Er sagte "Hi"', "a\\b", "Ende\\", "'''", '"""', "'; import os; os.system('x') #", "Zeile1\nZeile2", "Tab\tTab",
  "Größe äöüß", "😀 Emoji", "${hack}", "`tick`", "{{x}}", "%s %d", "</script><img src=x onerror=alert(1)>", "  ",
];
const sonderzeichen = start(...sonderzeichenTexte.map((t, i) => zeigeText(`t${i}`, t)));

const unbekannteBloecke = {
  blocks: {
    languageVersion: 0,
    blocks: [{
      ...block("codelia_on_start", "start"),
      next: { block: {
        ...block("zukunftsblock_a", "fremd1"),
        next: { block: block("codelia_display_number", "anzeige", {
          inputs: { NUM: { block: block("zukunftsblock_b", "fremd2"), shadow: zahl("anzeige-ersatz", 5) } },
        }) },
      } },
    }],
  },
};

// ---------- Die Dateien ----------

const dateien = new Map();
const lege = (pfad, inhalt) => dateien.set(pfad, inhalt);

// --- Gültige Projekte, aktuelles Format ---
lege("projekte/format4-minimal.codelia.json", schoen(projekt("Minimal", hallo())));
lege("projekte/format4-alle-variablentypen.codelia.json", schoen(projekt("Alle Variablentypen", alleTypen, { zusatzbereiche: ["listen"] })));
lege("projekte/format4-funktionen.codelia.json", schoen(projekt("Eigene Funktion", lernreihe[10].workspace)));
// Die Werkzeugauswahl reist mit der Datei: Was gewählt, aber noch nicht benutzt ist, bleibt; Unbekanntes fällt weg.
lege("projekte/format4-bereiche-ohne-bloecke.codelia.json", schoen(projekt("Bereiche ohne Blöcke", hallo(), { erweiterungen: ["co2"], zusatzbereiche: ["funk"] })));
lege("projekte/format4-bereiche-unbekannt.codelia.json", schoen(projekt("Unbekannte Bereiche", hallo(), {
  erweiterungen: ["co2", "quatsch", "__proto__"], zusatzbereiche: ["listen", "zeitreise", "constructor"],
})));
lege("projekte/format4-stufe-unbekannt.codelia.json", schoen(projekt("Unbekannte Stufe", hallo(), { stufe: "profi" })));
lege("projekte/format4-zaehlschleife.codelia.json", schoen(projekt("Countdown", lernreihe[6].workspace)));
lege("projekte/format4-liste.codelia.json", schoen(projekt("Orakel", lernreihe[8].workspace, { zusatzbereiche: ["listen"] })));
lege("projekte/format4-mit-aufgabe.codelia.json", schoen(projekt("4. Zähler", lernreihe[3].workspace, {
  stufe: "einsteiger",
  aufgabe: { ...aufgabeAusBeispiel(lernreihe[3]), kategorien: ["Anzeige", "Kontrolle", "Variablen", "Mathematik"], bloecke: ["logic_compare"] },
})));
lege("projekte/format4-mit-erweiterungen.codelia.json", schoen(projekt("Hardware", mitHardware, {
  erweiterungen: ["co2", "servoboard"], zusatzbereiche: ["funk", "ton"], stufe: "alles",
})));
lege("projekte/format4-schuelerexport.codelia.json", (() => {
  const { rev, ...ohne } = erzeugeKlasse({ schueler: 4, seed: 7 }).projekte.find((p) => p.aufgabe);
  void rev;
  return schoen(ohne);
})());

// --- Ältere Formate ---
lege("projekte/format3-einfach.codelia.json", schoen({ id: "fixture-format3", name: "Herz alt", formatVersion: 3, workspace: lernreihe[1].workspace, geaendertAm: "2026-09-20T10:00:00.000Z" }));
lege("projekte/format3-funk-ohne-bereiche.codelia.json", schoen({ id: "fixture-format3-funk", name: "Funk alt", formatVersion: 3, workspace: beispiel("funk-sender"), geaendertAm: "2026-09-20T10:00:00.000Z" }));
lege("projekte/format3-motor-ohne-bereiche.codelia.json", schoen({ id: "fixture-format3-motor", name: "Motor alt", formatVersion: 3, workspace: beispiel("motor-m0-test"), geaendertAm: "2026-09-20T10:00:00.000Z" }));
lege("projekte/format2-einzelprojekt.codelia.json", schoen({ formatVersion: 2, name: "Erstes Programm", workspace: defaultProgram }));

// --- Leer und besonders ---
lege("projekte/leer-arbeitsraum.codelia.json", schoen(projekt("Leer", {})));
lege("projekte/leer-blockliste.codelia.json", schoen(projekt("Ohne Blöcke", { blocks: { languageVersion: 0, blocks: [] } })));
lege("projekte/kein-startblock.codelia.json", schoen(projekt("Ohne Start", { blocks: { languageVersion: 0, blocks: [zeigeText("lose", "Ich hänge nirgends")] } })));
lege("projekte/lose-bloecke-weit-weg.codelia.json", schoen(projekt("Weit weg", { blocks: { languageVersion: 0, blocks: [
  { ...block("codelia_on_start", "start"), x: 40, y: 40 },
  { ...block("codelia_display_clear", "weit1"), x: 100000, y: -100000 },
  { ...block("codelia_display_clear", "weit2"), x: -100000, y: 100000 },
] } })));
lege("projekte/koordinaten-extrem.codelia.json",
  `{"id":"fixture-koordinaten","name":"Koordinaten extrem","formatVersion":4,"geaendertAm":"${ZEIT}","workspace":{"blocks":{"languageVersion":0,"blocks":[` +
  `{"type":"codelia_on_start","id":"start","x":1e999,"y":-1e999},{"type":"codelia_display_clear","id":"weit","x":1e300,"y":-1e300}]}}}\n`);

// --- Namen ---
lege("projekte/name-umlaute.codelia.json", schoen(projekt("Größe-Übung äöüß – Tür & Tor", hallo())));
lege("projekte/name-sehr-lang.codelia.json", schoen(projekt("Sehr langer Projektname ".repeat(100).trim(), hallo())));
lege("projekte/name-nur-leerzeichen.codelia.json", schoen(projekt("   ", hallo(), { id: "fixture-name-leerzeichen" })));
lege("projekte/name-leer.codelia.json", schoen(projekt("", hallo(), { id: "fixture-name-leer" })));
lege("projekte/name-html-skript.codelia.json", schoen(projekt(`<img src=x onerror="alert('xss')"><script>alert(1)</script>`, hallo(), { id: "fixture-name-html" })));
lege("projekte/name-pfad-trick.codelia.json", schoen(projekt("../../etc/passwd: CON? *.exe", hallo(), { id: "fixture-name-pfad" })));
lege("projekte/name-emoji-steuerzeichen.codelia.json", schoen(projekt("Mein\nProgramm 😀 ‮gnp.exe​", hallo(), { id: "fixture-name-emoji" })));

// --- Texte in Blöcken ---
lege("projekte/text-sonderzeichen.codelia.json", schoen(projekt("Sonderzeichen", sonderzeichen)));
lege("projekte/text-wagenruecklauf.codelia.json", schoen(projekt("Wagenrücklauf", start(zeigeText("cr", "A\r\nB")))));
lege("projekte/text-nullzeichen.codelia.json", schoen(projekt("Nullzeichen", start(zeigeText("nul", "A\u0000B")))));

// --- Namen im Programm ---
lege("projekte/reservierte-namen-async-await.codelia.json", schoen(projekt("Reservierte Namen", {
  variables: [{ id: "v-async", name: "async", type: "Zahl" }],
  blocks: { languageVersion: 0, blocks: [
    { ...block("codelia_on_start", "start"), inputs: { DECLARATIONS: eingabe(deklariereZahl("d-async", "v-async", 5)) },
      next: { block: block("procedures_callnoreturn", "ruf", { extraState: { name: "await" }, next: { block: zeigeZahl("zeige", zahlVariable("lies", "v-async")) } }) } },
    block("procedures_defnoreturn", "def", { x: 400, y: 20, fields: { NAME: "await" }, inputs: { STACK: eingabe(zeigeText("def-text", "hi")) } }),
  ] },
})));
lege("projekte/variablen-gleicher-name.codelia.json", schoen(projekt("Gleicher Name", {
  variables: [{ id: "v-zahl", name: "Wert", type: "Zahl" }, { id: "v-text", name: "Wert", type: "Text" }],
  blocks: { languageVersion: 0, blocks: [{ ...block("codelia_on_start", "start"), next: { block: block("codelia_var_number_set", "setze-zahl", {
    fields: { VAR: { id: "v-zahl" } }, inputs: { VALUE: eingabe(zahl("z", 3)) },
    next: { block: block("codelia_var_text_set", "setze-text", { fields: { VAR: { id: "v-text" } }, inputs: { VALUE: eingabe(block("text", "t", { fields: { TEXT: "x" } })) } }) },
  }) } }] },
})));
lege("projekte/variable-unbekannter-typ.codelia.json", schoen(projekt("Unbekannter Typ", {
  variables: [{ id: "v-quatsch", name: "Zeit", type: "Quatsch" }],
  blocks: { languageVersion: 0, blocks: [{ ...block("codelia_on_start", "start"), next: { block: block("codelia_var_number_set", "setze", { fields: { VAR: { id: "v-quatsch" } }, inputs: { VALUE: eingabe(zahl("z", 3)) } }) } }] },
})));
lege("projekte/funktion-ohne-definition.codelia.json", schoen(projekt("Ohne Definition", start(block("procedures_callnoreturn", "ruf", { extraState: { name: "gibtsnicht" } })))));

// --- Unbekannte und beschädigte Blöcke ---
lege("projekte/unbekannte-bloecke.codelia.json", schoen(projekt("Aus der Zukunft", unbekannteBloecke)));
lege("projekte/doppelte-block-ids.codelia.json", schoen(projekt("Doppelte Kennung", { blocks: { languageVersion: 0, blocks: [block("codelia_on_start", "gleich"), block("codelia_display_clear", "gleich")] } })));
lege("projekte/zwei-startbloecke.codelia.json", schoen(projekt("Zwei Starts", { blocks: { languageVersion: 0, blocks: [block("codelia_on_start", "start1"), block("codelia_on_start", "start2")] } })));
lege("projekte/block-ohne-typ.codelia.json", schoen(projekt("Ohne Typ", { blocks: { languageVersion: 0, blocks: [{ id: "x" }] } })));
lege("projekte/block-id-zahl.codelia.json", schoen(projekt("Kennung Zahl", { blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", id: 5 }] } })));
lege("projekte/block-id-mit-code.codelia.json", schoen(projekt("Kennung mit Code", { blocks: { languageVersion: 0, blocks: [{ ...block("codelia_on_start", "start"), next: { block: block("codelia_display_clear", "x');globalThis.gepollt=1;//") } }] } })));
lege("projekte/block-id-zu-lang.codelia.json", schoen(projekt("Kennung zu lang", { blocks: { languageVersion: 0, blocks: [block("codelia_on_start", "k".repeat(101))] } })));
lege("projekte/block-id-leer.codelia.json", schoen(projekt("Kennung leer", { blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", id: "" }] } })));
// Kennungen: erlaubt ist, was Blockly selbst würfelt (1 bis 100 Zeichen); alles andere kommt nur aus Dateien von Hand.
const mitKennungen = (...ids) => start(...ids.map((id) => block("codelia_display_clear", id)));
lege("projekte/block-id-alle-erlaubten-zeichen.codelia.json", schoen(projekt("Alle Zeichen", mitKennungen(
  BLOCKLY_ALPHABET, "${globalThis.gepollt=1}", "`${globalThis.gepollt=1}`", "x);globalThis.gepollt=1;//", "*/globalThis.gepollt=1;/*", "a.b-c_d:e", "0",
))));
lege("projekte/block-id-100-zeichen-ok.codelia.json", schoen(projekt("Kennung 100", mitKennungen("k".repeat(100)))));
lege("projekte/block-id-fehlt.codelia.json", schoen(projekt("Ohne Kennungen", { blocks: { languageVersion: 0, blocks: [{
  type: "codelia_on_start",
  next: { block: { type: "codelia_display_text", inputs: { TEXT: { shadow: { type: "text", fields: { TEXT: "Hallo" } } } }, next: { block: { type: "codelia_display_clear" } } } },
}] } })));
lege("projekte/block-id-mit-leerzeichen.codelia.json", schoen(projekt("Kennung Leerzeichen", mitKennungen("ein block"))));
lege("projekte/block-id-mit-anfuehrungszeichen.codelia.json", schoen(projekt("Kennung Anführungszeichen", mitKennungen('a"b'))));
lege("projekte/block-id-mit-backslash.codelia.json", schoen(projekt("Kennung Backslash", mitKennungen("a\\b"))));
lege("projekte/block-id-mit-zeilenumbruch.codelia.json", schoen(projekt("Kennung Zeilenumbruch", mitKennungen("zeile\nzwei"))));
lege("projekte/block-id-mit-umlaut.codelia.json", schoen(projekt("Kennung Umlaut", mitKennungen("größe"))));
lege("projekte/doppelte-block-id-schatten.codelia.json", schoen(projekt("Kennung doppelt im Schatten", start({
  ...block("codelia_display_text", "anzeige", { inputs: { TEXT: schatten(block("text", "gleich", { fields: { TEXT: "x" } })) } }),
  next: { block: block("codelia_display_clear", "gleich") },
}))));
lege("projekte/felder-kein-objekt.codelia.json", schoen(projekt("Felder kaputt", start({ ...block("codelia_display_image", "bild"), fields: "HEART" }))));
lege("projekte/eingaben-kein-objekt.codelia.json", schoen(projekt("Eingaben kaputt", start({ ...block("codelia_display_image", "bild"), inputs: [] }))));
lege("projekte/folgeblock-ohne-block.codelia.json", schoen(projekt("Folgeblock leer", { blocks: { languageVersion: 0, blocks: [{ ...block("codelia_on_start", "start"), next: {} }] } })));
lege("projekte/feld-wert-ungueltig.codelia.json", schoen(projekt("Ungültiger Wert", start(bild("bild", "KEIN_BILD")))));
lege("projekte/feld-unbekannt.codelia.json", schoen(projekt("Unbekanntes Feld", start({ ...block("codelia_display_image", "bild"), fields: { GIBTS_NICHT: "x" } }))));
lege("projekte/eingabe-unbekannt.codelia.json", schoen(projekt("Unbekannte Eingabe", start(block("codelia_display_number", "anzeige", { inputs: { FALSCH: eingabe(zahl("z", 1)) } })))));
lege("projekte/falsche-verbindung.codelia.json", schoen(projekt("Falsche Verbindung", start(block("codelia_display_number", "anzeige", { inputs: { NUM: eingabe(block("text", "t", { fields: { TEXT: "x" } })) } })))));

// --- Grenzen ---
lege("projekte/bloecke-5000-grenze-ok.codelia.json", kompakt(projekt("5000 Blöcke", loseBloecke(4999))));
lege("projekte/bloecke-5001-zu-viele.codelia.json", kompakt(projekt("5001 Blöcke", loseBloecke(5000))));
lege("projekte/kette-tiefe-200-ok.codelia.json", kompakt(projekt("Kette 201", reihe(200))));
lege("projekte/kette-tiefe-201-ok.codelia.json", kompakt(projekt("Kette 202", reihe(201))));
lege("projekte/kette-5000-zu-lang.codelia.json", reiheAlsText(5000,
  `{"id":"fixture-kette-5000","name":"Kette 5000","formatVersion":4,"geaendertAm":"${ZEIT}","erweiterungen":[],"zusatzbereiche":[],"workspace":{"blocks":{"languageVersion":0,"blocks":[`));
lege("aufgaben/kette-5000-zu-lang.codelia-aufgabe.json", reiheAlsText(5000,
  `{"typ":"codelia-aufgabe","formatVersion":1,"id":"fixture-kette-5000-aufgabe","titel":"Kette 5000","schritte":["Probiere es aus."],"workspace":{"blocks":{"languageVersion":0,"blocks":[`));
lege("projekte/verschachtelt-tiefe-200-ok.codelia.json", kompakt(projekt("Tiefe 200", verschachtelt(200))));
lege("projekte/verschachtelt-tiefe-201-abgelehnt.codelia.json", kompakt(projekt("Tiefe 201", verschachtelt(201))));
lege("projekte/gross-ueber-5mb.codelia.json", (() => {
  const rumpf = JSON.stringify({ ...projekt("Zu groß", hallo(), { id: "fixture-gross" }), fuellung: "" });
  const fehlt = GRENZE_BYTES + 1 - Buffer.byteLength(rumpf);
  return rumpf.replace('"fuellung":""', `"fuellung":"${" ".repeat(fehlt)}"`);
})());

// --- Keine oder falsche Datei ---
const gutText = schoen(projekt("Hallo", hallo(), { id: "fixture-kodierung" }));
lege("projekte/kein-json.codelia.json", "Das ist keine Projektdatei, sondern ein Brief an Frau Müller.\n");
lege("projekte/leer-0-bytes.codelia.json", "");
lege("projekte/abgeschnitten.codelia.json", gutText.slice(0, Math.floor(gutText.length * 0.6)));
lege("projekte/binaer.codelia.json", muell(300));
lege("projekte/bom-utf8.codelia.json", Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(gutText, "utf8")]));
lege("projekte/utf16le.codelia.json", Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(gutText, "utf16le")]));
lege("projekte/kodierung-latin1.codelia.json", Buffer.from(schoen(projekt("Größe äöüß", hallo(), { id: "fixture-latin1" })), "latin1"));
lege("projekte/html-statt-json.codelia.json", '<!DOCTYPE html>\n<html lang="de"><head><meta charset="utf-8"><title>Codelia</title></head><body><div id="root"></div></body></html>\n');
lege("projekte/format4-crlf.codelia.json", schoen(projekt("Windows-Zeilenenden", hallo(), { id: "fixture-crlf" })).replace(/\n/g, "\r\n"));
lege("projekte/json-array.codelia.json", "[]\n");
lege("projekte/json-null.codelia.json", "null\n");
lege("projekte/json-zahl.codelia.json", "42\n");
lege("projekte/json-text.codelia.json", '"hallo"\n');
lege("projekte/json-leeres-objekt.codelia.json", "{}\n");
lege("projekte/json-fremdes-objekt.codelia.json", schoen({ name: "some-package", version: "1.0.0", scripts: { start: "node index.js" } }));
lege("projekte/name-keine-zeichenkette.codelia.json", schoen(projekt("x", hallo(), { name: 5 })));
lege("projekte/workspace-fehlt.codelia.json", schoen((({ workspace, ...rest }) => rest)(projekt("Ohne Arbeitsraum", hallo()))));
lege("projekte/workspace-ist-liste.codelia.json", schoen(projekt("Arbeitsraum Liste", [])));
lege("projekte/workspace-ist-text.codelia.json", schoen(projekt("Arbeitsraum Text", "hallo")));
lege("projekte/blockliste-kein-array.codelia.json", schoen(projekt("Blockliste Objekt", { blocks: { languageVersion: 0, blocks: {} } })));
lege("projekte/sammlung-als-einzelprojekt.codelia.json", schoen(sammlung([projekt("Eins", hallo())])));
lege("projekte/aufgabendatei-mit-falscher-endung.codelia.json", schoen(aufgabe({ id: "fixture-falsche-endung", titel: "Aufgabe als Projektdatei" })));

// --- Formatversionen ---
lege("projekte/format99-zukunft.codelia.json", schoen(projekt("Zukunft", hallo(), { formatVersion: 99 })));
lege("projekte/format1-uralt.codelia.json", schoen(projekt("Uralt", hallo(), { formatVersion: 1 })));
lege("projekte/format5-naechste-version.codelia.json", schoen(projekt("Nächste Version", hallo(), { formatVersion: 5 })));
lege("projekte/format-fehlt.codelia.json", schoen((({ formatVersion, ...rest }) => rest)(projekt("Ohne Format", hallo()))));
lege("projekte/format-als-text.codelia.json", schoen(projekt("Format als Text", hallo(), { formatVersion: "4" })));

// --- Schlüssel, die Objekte verändern könnten ---
lege("projekte/proto-oberste-ebene.codelia.json",
  `{"__proto__":{"gepollt":"ja"},"constructor":{"prototype":{"gepollt":"ja"}},"id":"fixture-proto-oben","name":"Proto oben","formatVersion":4,` +
  `"geaendertAm":"${ZEIT}","workspace":{"blocks":{"languageVersion":0,"blocks":[{"type":"codelia_on_start","id":"start"}]}}}\n`);
lege("projekte/proto-felder.codelia.json",
  `{"id":"fixture-proto-felder","name":"Proto Felder","formatVersion":4,"geaendertAm":"${ZEIT}","workspace":{"blocks":{"languageVersion":0,"blocks":[` +
  `{"type":"codelia_on_start","id":"start","next":{"block":{"type":"codelia_display_text","id":"anzeige","fields":{"__proto__":{"gepollt":"ja"}}}}}]}}}\n`);
lege("projekte/proto-eingabe.codelia.json",
  `{"id":"fixture-proto-eingabe","name":"Proto Eingabe","formatVersion":4,"geaendertAm":"${ZEIT}","workspace":{"blocks":{"languageVersion":0,"blocks":[` +
  `{"type":"codelia_on_start","id":"start","next":{"block":{"type":"codelia_display_text","id":"anzeige","inputs":{"__proto__":{"block":{"type":"text","id":"t"}}}}}}]}}}\n`);
lege("projekte/proto-blocktyp.codelia.json", schoen(projekt("Proto Blocktyp", { blocks: { languageVersion: 0, blocks: [
  block("codelia_on_start", "start"), block("__proto__", "a"), block("constructor", "b"), block("toString", "c"), block("hasOwnProperty", "d"),
] } })));
lege("projekte/proto-variablenname.codelia.json", schoen(projekt("Proto Variablen", {
  variables: [
    { id: "v1", name: "__proto__", type: "Zahl" }, { id: "v2", name: "constructor", type: "Zahl" }, { id: "v3", name: "toString", type: "Zahl" },
  ],
  blocks: { languageVersion: 0, blocks: [{
    ...block("codelia_on_start", "start"),
    inputs: { DECLARATIONS: eingabe(deklariereZahl("d1", "v1", 1)) },
    next: { block: aendereZahl("a1", "v2", 2) },
  }] },
})));
lege("projekte/proto-aufgabe.codelia.json",
  `{"id":"fixture-proto-aufgabe","name":"Proto Aufgabe","formatVersion":4,"geaendertAm":"${ZEIT}","workspace":{"blocks":{"languageVersion":0,"blocks":[{"type":"codelia_on_start","id":"start"}]}},` +
  `"aufgabe":{"__proto__":{"gepollt":"ja"},"id":"fixture-proto-aufgabe-id","titel":"Proto","schritte":["Eins"],"kategorien":["__proto__","constructor","Anzeige"],"erweiterungen":["__proto__"],` +
  `"start":{"blocks":{"languageVersion":0,"blocks":[{"type":"codelia_on_start","id":"start"}]}}}}\n`);

// --- Beschädigtes Aufgabenfeld in einem Projekt ---
const aufgabenStart = { blocks: { languageVersion: 0, blocks: [block("codelia_on_start", "start")] } };
const mitAufgabenfeld = (name, wert) => lege(`projekte/aufgabe-${name}.codelia.json`, schoen(projekt(`Aufgabenfeld ${name}`, hallo(), { aufgabe: wert })));
mitAufgabenfeld("ist-text", "kaputt");
mitAufgabenfeld("ist-liste", []);
mitAufgabenfeld("ohne-titel", { id: "x", schritte: ["a"], start: aufgabenStart });
mitAufgabenfeld("schritte-kein-array", { id: "x", titel: "T", schritte: "a", start: aufgabenStart });
mitAufgabenfeld("zu-viele-schritte", { id: "x", titel: "T", schritte: Array(21).fill("a"), start: aufgabenStart });
mitAufgabenfeld("start-unbekannter-block", { id: "x", titel: "T", schritte: ["a"], start: { blocks: { blocks: [{ type: "gibt_es_nicht", id: "g" }] } } });
mitAufgabenfeld("start-fehlt", { id: "x", titel: "T", schritte: ["a"] });
mitAufgabenfeld("start-block-id-ungueltig", { id: "x", titel: "T", schritte: ["a"], start: { blocks: { blocks: [{ type: "codelia_on_start", id: "ein block" }] } } });
mitAufgabenfeld("nur-unbekannte-bereiche", { id: "x", titel: "T", schritte: ["a"], start: aufgabenStart, kategorien: ["Gibtsnicht", "Neuer Bereich"] });

// ---------- Aufgabendateien ----------

const reihe4 = lernreihe[3];
const eintrag = (ziel, schritte) => ({ titel: reihe4.name, ziel, schritte });
lege("aufgaben/gueltig-minimal.codelia-aufgabe.json", schoen({ typ: "codelia-aufgabe", formatVersion: 1, id: "fixture-minimal", titel: "Minimal", schritte: [], workspace: hallo() }));
lege("aufgaben/gueltig-vollstaendig.codelia-aufgabe.json", aufgabeAlsText(
  { titel: "Tasten", ziel: "Du reagierst mit „wenn“ auf eine Taste.", schritte: ["Probiere A.", "Ergänze B.", "Tausche die Bilder."], zusatz: "Drücke A und B zusammen.", stufe: "einsteiger" },
  lernreihe[2].workspace, { erweiterungen: [], zusatzbereiche: [] }, "fixture-vollstaendig",
) + "\n");
lege("aufgaben/gueltig-lernreihe-4.codelia-aufgabe.json", aufgabeAlsText(
  { ...eintrag(aufgabeAusBeispiel(reihe4).ziel, aufgabeAusBeispiel(reihe4).schritte), zusatz: aufgabeAusBeispiel(reihe4).zusatz, stufe: "einsteiger" },
  reihe4.workspace, { erweiterungen: [], zusatzbereiche: [] }, "fixture-lernreihe-4",
) + "\n");
lege("aufgaben/gueltig-eingeschraenkt-kategorien.codelia-aufgabe.json", aufgabeAlsText(
  { titel: "Nur Anzeige und Variablen", schritte: ["Zeige etwas an."], kategorien: ["Anzeige", "Kontrolle", "Variablen"], bloecke: ["logic_compare"] },
  lernreihe[3].workspace, { erweiterungen: [], zusatzbereiche: [] }, "fixture-eingeschraenkt",
) + "\n");
lege("aufgaben/gueltig-eingeschraenkt-einzelne-bloecke.codelia-aufgabe.json", aufgabeAlsText(
  { titel: "Nur drei Blöcke", schritte: ["Baue mit drei Blöcken."], kategorien: [], bloecke: ["controls_if", "codelia_wait", "codelia_display_text"] },
  hallo(), { erweiterungen: [], zusatzbereiche: [] }, "fixture-einzelne-bloecke",
) + "\n");
lege("aufgaben/gueltig-mit-erweiterungen.codelia-aufgabe.json", aufgabeAlsText(
  { titel: "Mit Sensor und Funk", schritte: ["Miss CO₂ und sende es."], kategorien: ["Anzeige", "Sensoren", "Erweiterungen", "Funk"] },
  mitHardware, { erweiterungen: ["co2"], zusatzbereiche: ["funk", "listen"] }, "fixture-erweiterungen",
) + "\n");
lege("aufgaben/gueltig-ohne-kennung.codelia-aufgabe.json", schoen(aufgabe({ id: undefined, titel: "Ohne Kennung" })));
lege("aufgaben/gueltig-grenzwerte.codelia-aufgabe.json", schoen(aufgabe({
  id: "k".repeat(80), titel: "T".repeat(100), ziel: "z".repeat(600), zusatz: "u".repeat(600),
  schritte: Array.from({ length: 20 }, (_, i) => String(i % 10).repeat(600)),
  kategorien: Array(300).fill("Anzeige"), bloecke: Array(300).fill("controls_if"),
})));
lege("aufgaben/gueltig-text-wird-gekuerzt.codelia-aufgabe.json", schoen(aufgabe({
  id: "fixture-text-gekuerzt", titel: "  Würfel & Co.  ", ziel: "  Ziel mit Rand  ", schritte: ["  Eins  ", "", "   ", null, "Zwei"], zusatz: "  Mehr  ",
})));
lege("aufgaben/gueltig-workspace-leer.codelia-aufgabe.json", schoen(aufgabe({ id: "fixture-workspace-leer", workspace: {} })));
lege("aufgaben/kategorien-unbekannt.codelia-aufgabe.json", schoen(aufgabe({ kategorien: ["Anzeigen", "Gibtsnicht"] })));
lege("aufgaben/kategorien-und-bloecke-leer.codelia-aufgabe.json", schoen(aufgabe({ kategorien: [], bloecke: [] })));
lege("aufgaben/kategorien-leer.codelia-aufgabe.json", schoen(aufgabe({ kategorien: [] })));
lege("aufgaben/bloecke-leer.codelia-aufgabe.json", schoen(aufgabe({ bloecke: [] })));
lege("aufgaben/kategorien-keine-texte.codelia-aufgabe.json", schoen(aufgabe({ kategorien: [5, null, true] })));
lege("aufgaben/bloecke-nur-ungueltige-namen.codelia-aufgabe.json", schoen(aufgabe({ bloecke: ["kein-typ!", "a b", " ", "x".repeat(81)] })));
lege("aufgaben/kategorien-unbekannt-mit-bloecken.codelia-aufgabe.json", schoen(aufgabe({ id: "fixture-kategorien-unbekannt-bloecke", kategorien: ["Gibtsnicht"], bloecke: ["controls_if"] })));
lege("aufgaben/kategorien-teilweise-unbekannt.codelia-aufgabe.json", schoen(aufgabe({ id: "fixture-kategorien-teilweise", kategorien: ["Anzeige", "Gibtsnicht"] })));
lege("aufgaben/gleiche-kennung-a.codelia-aufgabe.json", schoen(aufgabe({ id: "fixture-gleiche-kennung", titel: "Würfel (Fassung 1)", schritte: ["Würfle einmal."] })));
lege("aufgaben/gleiche-kennung-b.codelia-aufgabe.json", schoen(aufgabe({ id: "fixture-gleiche-kennung", titel: "Würfel (Fassung 2)", schritte: ["Würfle zweimal.", "Zeige beide Zahlen."] })));
lege("aufgaben/workspace-block-id-ungueltig.codelia-aufgabe.json", schoen(aufgabe({ workspace: mitKennungen("ein block") })));
lege("aufgaben/bloecke-ungueltige-namen.codelia-aufgabe.json", schoen(aufgabe({ id: "fixture-bloecke-ungueltig", bloecke: ["kein-typ!", "a b", " ", "", 5, null, "x".repeat(81), "controls_if"] })));
lege("aufgaben/bloecke-unbekannter-typ.codelia-aufgabe.json", schoen(aufgabe({ id: "fixture-bloecke-unbekannt", bloecke: ["gibt_es_nicht"] })));
lege("aufgaben/erweiterungen-unbekannt.codelia-aufgabe.json", schoen(aufgabe({ id: "fixture-erweiterungen-unbekannt", erweiterungen: ["quatsch", "co2"], zusatzbereiche: ["listen", "zeitreise"] })));
lege("aufgaben/proto-schluessel.codelia-aufgabe.json",
  `{"__proto__":{"gepollt":"ja"},"typ":"codelia-aufgabe","formatVersion":1,"id":"fixture-proto","titel":"Proto","schritte":["Eins"],` +
  `"kategorien":["__proto__","constructor","Anzeige"],"bloecke":["__proto__","controls_if"],"erweiterungen":["__proto__","constructor"],"zusatzbereiche":["toString"],` +
  `"workspace":{"blocks":{"languageVersion":0,"blocks":[{"type":"codelia_on_start","id":"start"}]}}}\n`);
lege("aufgaben/zu-viele-schritte.codelia-aufgabe.json", schoen(aufgabe({ schritte: Array(21).fill("Ein Schritt") })));
lege("aufgaben/schritte-fehlen.codelia-aufgabe.json", schoen(aufgabe({ schritte: undefined })));
lege("aufgaben/schritte-kein-array.codelia-aufgabe.json", schoen(aufgabe({ schritte: { eins: "a" } })));
lege("aufgaben/schritt-kein-text.codelia-aufgabe.json", schoen(aufgabe({ schritte: ["a", 5] })));
lege("aufgaben/schritt-zu-lang.codelia-aufgabe.json", schoen(aufgabe({ schritte: ["s".repeat(601)] })));
lege("aufgaben/titel-fehlt.codelia-aufgabe.json", schoen(aufgabe({ titel: undefined })));
lege("aufgaben/titel-nur-leerzeichen.codelia-aufgabe.json", schoen(aufgabe({ titel: "   " })));
lege("aufgaben/titel-zu-lang.codelia-aufgabe.json", schoen(aufgabe({ titel: "T".repeat(101) })));
lege("aufgaben/titel-kein-text.codelia-aufgabe.json", schoen(aufgabe({ titel: 5 })));
lege("aufgaben/ziel-zu-lang.codelia-aufgabe.json", schoen(aufgabe({ ziel: "z".repeat(601) })));
lege("aufgaben/zusatz-kein-text.codelia-aufgabe.json", schoen(aufgabe({ zusatz: 5 })));
lege("aufgaben/kennung-kein-text.codelia-aufgabe.json", schoen(aufgabe({ id: 5 })));
lege("aufgaben/kennung-zu-lang.codelia-aufgabe.json", schoen(aufgabe({ id: "k".repeat(81) })));
lege("aufgaben/stufe-unbekannt.codelia-aufgabe.json", schoen(aufgabe({ stufe: "profi" })));
lege("aufgaben/format-2.codelia-aufgabe.json", schoen(aufgabe({ formatVersion: 2 })));
lege("aufgaben/format-fehlt.codelia-aufgabe.json", schoen(aufgabe({ formatVersion: undefined })));
lege("aufgaben/format-als-text.codelia-aufgabe.json", schoen(aufgabe({ formatVersion: "1" })));
lege("aufgaben/typ-falsch.codelia-aufgabe.json", schoen(aufgabe({ typ: "codelia-aufgabe-v2" })));
lege("aufgaben/typ-fehlt.codelia-aufgabe.json", schoen(aufgabe({ typ: undefined })));
lege("aufgaben/kategorien-kein-array.codelia-aufgabe.json", schoen(aufgabe({ kategorien: "Anzeige" })));
lege("aufgaben/kategorien-zu-viele.codelia-aufgabe.json", schoen(aufgabe({ kategorien: Array(301).fill("Anzeige") })));
lege("aufgaben/bloecke-zu-viele.codelia-aufgabe.json", schoen(aufgabe({ bloecke: Array(301).fill("controls_if") })));
lege("aufgaben/workspace-fehlt.codelia-aufgabe.json", schoen(aufgabe({ workspace: undefined })));
lege("aufgaben/workspace-zwei-startbloecke.codelia-aufgabe.json", schoen(aufgabe({ workspace: { blocks: { languageVersion: 0, blocks: [block("codelia_on_start", "a"), block("codelia_on_start", "b")] } } })));
lege("aufgaben/unbekannter-block.codelia-aufgabe.json", schoen(aufgabe({ workspace: unbekannteBloecke })));
lege("aufgaben/kein-json.codelia-aufgabe.json", "{ \"typ\": \"codelia-aufgabe\", \"titel\": \n");
lege("aufgaben/absurde-laengen-titel.codelia-aufgabe.json", kompakt(aufgabe({ titel: "T".repeat(200_000) })));
lege("aufgaben/absurde-laengen-schritte.codelia-aufgabe.json", kompakt(aufgabe({ schritte: Array(50_000).fill("x") })));
lege("aufgaben/absurde-laengen-bloecke.codelia-aufgabe.json", kompakt(aufgabe({ bloecke: Array(50_000).fill("controls_if") })));

// ---------- Sicherungen ----------

const p1 = projekt("Hallo", hallo(), { id: "fixture-s1" });
const p2 = projekt("Herz", lernreihe[1].workspace, { id: "fixture-s2" });
const p3 = projekt("Zähler", lernreihe[3].workspace, { id: "fixture-s3", stufe: "einsteiger", aufgabe: { ...aufgabeAusBeispiel(lernreihe[3]), kategorien: ["Anzeige", "Kontrolle", "Variablen", "Mathematik"] } });
lege("sammlungen/gueltig-gemischte-formate.codelia-sammlung.json", schoen(sammlung([
  p3,
  { id: "fixture-s4", name: "Alt", formatVersion: 3, workspace: lernreihe[0].workspace, geaendertAm: "2026-09-20T10:00:00.000Z" },
  { id: "fixture-s5", name: "Uralt", formatVersion: 2, workspace: lernreihe[0].workspace, geaendertAm: "2026-09-01T10:00:00.000Z" },
])));
lege("sammlungen/gueltig-format-3.codelia-sammlung.json", schoen(sammlung([
  { id: "fixture-f3a", name: "Alt A", formatVersion: 3, workspace: lernreihe[0].workspace, geaendertAm: "2026-09-20T10:00:00.000Z" },
  { id: "fixture-f3b", name: "Alt B", formatVersion: 3, workspace: lernreihe[1].workspace, geaendertAm: "2026-09-21T10:00:00.000Z" },
], { formatVersion: 3 })));
lege("sammlungen/gueltig-doppelte-namen.codelia-sammlung.json", schoen(sammlung([
  { ...p1, id: "fixture-d1", name: "Mein Programm" }, { ...p2, id: "fixture-d2", name: "Mein Programm" }, { ...p1, id: "fixture-d3", name: "Mein Programm" },
])));
lege("sammlungen/gueltig-gleiche-kennungen.codelia-sammlung.json", schoen(sammlung([
  { ...p1, id: "gleich", name: "Eins" }, { ...p2, id: "gleich", name: "Zwei" },
])));
lege("sammlungen/gueltig-mit-unbekannten-schluesseln.codelia-sammlung.json", schoen(sammlung([p1], { _klasse: { hinweis: "unbekannte Schlüssel am Kopf werden ignoriert" }, extra: [1, 2, 3] })));
lege("sammlungen/leer.codelia-sammlung.json", schoen(sammlung([])));
lege("sammlungen/falscher-typ.codelia-sammlung.json", schoen(sammlung([p1], { typ: "codelia-projekt" })));
lege("sammlungen/format-2.codelia-sammlung.json", schoen(sammlung([p1], { formatVersion: 2 })));
lege("sammlungen/format-99.codelia-sammlung.json", schoen(sammlung([p1], { formatVersion: 99 })));
lege("sammlungen/projekte-kein-array.codelia-sammlung.json", schoen(sammlung({ eins: p1 })));
lege("sammlungen/kein-json.codelia-sammlung.json", "{ \"typ\": \"codelia-projektsammlung\", \"projekte\": [\n");
lege("sammlungen/einzelprojekt-statt-sicherung.codelia-sammlung.json", schoen(p1));
lege("sammlungen/ein-kaputtes-projekt.codelia-sammlung.json", schoen(sammlung([p1, { ...p2, id: "fixture-k2", workspace: { blocks: { blocks: {} } } }, p3])));
lege("sammlungen/ein-projekt-ohne-arbeitsraum.codelia-sammlung.json", schoen(sammlung([p1, { id: "fixture-k3", name: "Leer", formatVersion: 4 }])));
lege("sammlungen/null-eintrag.codelia-sammlung.json", schoen(sammlung([p1, null])));
lege("sammlungen/unbekannter-block-in-einem-projekt.codelia-sammlung.json", schoen(sammlung([p1, { ...p2, id: "fixture-k4", workspace: unbekannteBloecke }])));
lege("sammlungen/projekt-mit-langer-reihe.codelia-sammlung.json", kompakt(sammlung([p1, projekt("Lange Reihe", reihe(201), { id: "fixture-k5" })])));
lege("sammlungen/zukunftsformat-in-einem-projekt.codelia-sammlung.json", schoen(sammlung([p1, { ...p2, id: "fixture-k6", formatVersion: 99 }])));
lege("sammlungen/doppelte-block-ids-in-einem-projekt.codelia-sammlung.json", schoen(sammlung([
  p1, { ...p2, id: "fixture-k7", workspace: { blocks: { languageVersion: 0, blocks: [block("codelia_on_start", "gleich"), block("codelia_display_clear", "gleich")] } } }, p3,
])));
// Zwei Projekte mit Aufgabe, die sich nicht lesen lässt (Schritt über 600 Zeichen; Block aus einer neueren Fassung im Startprogramm): Die Programme sind da, die Karten fehlen.
const aufgabeMitStart = (zusatz) => ({ id: "fixture-karte", titel: "Aufgabe", schritte: ["Probiere es aus."], start: aufgabenStart, ...zusatz });
lege("sammlungen/aufgabe-unlesbar-in-zwei-projekten.codelia-sammlung.json", schoen(sammlung([
  p1,
  projekt("Karte zu lang", hallo(), { id: "fixture-u1", aufgabe: aufgabeMitStart({ schritte: ["x".repeat(601)] }) }),
  p2,
  projekt("Karte aus neuerer Fassung", hallo(), { id: "fixture-u2", aufgabe: aufgabeMitStart({ start: { blocks: { languageVersion: 0, blocks: [{ type: "gibt_es_nicht", id: "g" }] } } }) }),
])));
// Eine Klasse, wie die Lehrkraft sie nach dem Einsammeln hätte (25 Kinder, Startwert 7, ohne Aufgaben aus tests/fixtures).
lege("sammlungen/klasse-25.codelia-sammlung.json", schoen(erzeugeKlasse({ schueler: 25, seed: 7 }).sammlung));

// ---------- Schreiben oder prüfen ----------

const wurzel = join(process.cwd(), "tests/fixtures");
const pruefen = process.argv.includes("--pruefen");
if (!existsSync(join(process.cwd(), "package.json"))) throw new Error("Bitte im Projektverzeichnis ausführen.");
let geaendert = 0;
for (const [pfad, inhalt] of [...dateien].sort(([a], [b]) => a.localeCompare(b))) {
  const ziel = join(wurzel, pfad);
  const neu = Buffer.isBuffer(inhalt) ? inhalt : Buffer.from(inhalt, "utf8");
  const alt = existsSync(ziel) ? readFileSync(ziel) : null;
  if (alt && alt.equals(neu)) continue;
  geaendert++;
  if (pruefen) {
    console.log(`${alt ? "weicht ab" : "fehlt"}: ${pfad}`);
  } else {
    mkdirSync(dirname(ziel), { recursive: true });
    writeFileSync(ziel, neu);
    console.log(`${alt ? "aktualisiert" : "neu"}: ${pfad}`);
  }
}
console.log(`${dateien.size} Dateien im Bauskript, ${geaendert} ${pruefen ? "weichen ab oder fehlen" : "geschrieben"}.`);
if (pruefen && geaendert) process.exitCode = 1;
