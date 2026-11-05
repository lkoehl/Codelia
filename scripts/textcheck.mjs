// Prüft, dass jeder Name in den Texten der Lernreihe auf dem Bildschirm zu finden ist.
//
// Der Anlass: Die Aufgabenkarten und die Lösungen für Lehrkräfte nannten Blöcke, die es so nicht gab
// („dauerhaft“, „Anzeige löschen“, „Alle LEDs aus“, den Regler „Licht“ ...). Wer das liest, sucht
// vergeblich. Darum gilt für alle Texte der Reihe: Was in „…“ steht, ist etwas, das man sieht.
//
// Gesammelt werden alle Namen in „…“ aus
//   - src/project/lernreihe.ts       Name, Beschreibung, Ziel, Schritte und Zusatzaufgabe jeder Karte
//   - scripts/lernreihe-hinweise.mjs  alle Hinweise für Lehrkräfte (Lösungen, Stolpersteine ...)
//   - scripts/lernreihe-doku.mjs      Einleitung und Hinweise für alle Programme in LERNREIHE.md
// Ein Name gilt, wenn er
//   1. ein Bereich der Werkzeugkiste ist („Anzeige“, „Logik“, „Erweiterungen“ ...),
//   2. in OBERFLAECHE steht (Schaltflächen, Regler ...; die Datei, in der der Text vorkommt, wird mitgeprüft),
//   3. in den Reihenprogrammen vorkommt (Variable, Funktion, Text eines Textblocks, Name des Programms)
//      oder in EIGENE_EINGABEN steht (was Schülerinnen und Schüler selbst eintippen oder benennen),
//   4. im Text eines Blocks steht: als Beschriftung („Zeige Bild“), als Eintrag eines Auswahlfelds
//      („wurde gedrückt“, „Herz“) oder in der Zusammensetzung, wie der Block aussieht („Taste A wurde gedrückt“).
// Groß- und Kleinschreibung zählen; ein Name muss als ganzes Wort vorkommen („Zahl“ steht in „setze Zahl“,
// aber „ein“ nicht in „einstellen“). Die Blocktexte entstehen wie in der Oberfläche: mit den deutschen Texten
// aus src/blocks/meldungen.ts, in einem Blockly-Arbeitsbereich ohne Anzeige (wie scripts/blockcheck.mjs).
//
// Zusätzlich muss jede Aufgabenkarte der Reihe die Längengrenzen für Aufgaben einhalten. Sonst verliert ein
// gesichertes Projekt beim Öffnen still seine Karte (src/project/file.ts, aufgabeAusProjekt).
//
// Aufruf (als npm-Skript „check:texte“ vorgeschlagen):
//   esbuild scripts/textcheck.mjs --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.cache/textcheck.mjs --log-level=warning && node node_modules/.cache/textcheck.mjs
// Ende mit Exit-Code 1 und einer Liste der unbekannten Namen, wenn etwas nicht stimmt.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as Blockly from 'blockly';
import * as fieldColourNS from '@blockly/field-colour';
import { setzeDeutscheMeldungen } from '../src/blocks/meldungen.ts';
import { blockDefinitions } from '../src/blocks/definitions.ts';
import { baueWerkzeugkasten, bereichsnamen } from '../src/blocks/toolbox.ts';
import { AUFGABE_TYP, liesAufgabeDatei } from '../src/project/aufgabe.ts';
import { aufgabeAusBeispiel } from '../src/project/examples.ts';
import { lernreihe } from '../src/project/lernreihe.ts';
import { ALLGEMEINE_HINWEISE, EINLEITUNG } from './lernreihe-doku.mjs';
import { HINWEISE } from './lernreihe-hinweise.mjs';

// ---------- Die gepflegten Listen ----------

/**
 * Schaltflächen, Regler und Beschriftungen der Oberfläche, die die Texte nennen. Zu jedem Eintrag gehört die
 * Datei, in der der Text vorkommen muss: Benennt jemand eine Schaltfläche um, schlägt diese Prüfung an. Neue
 * Namen nur eintragen, wenn die Oberfläche sie wirklich zeigt (die Blöcke und Bereiche stehen nicht hier).
 */
const OBERFLAECHE = {
  'Ausprobieren': 'src/sim/Simulator.tsx',
  'Tempo': 'src/sim/Simulator.tsx',
  'Schritt für Schritt': 'src/sim/Simulator.tsx',
  'Weiter': 'src/sim/Simulator.tsx',
  'Schütteln': 'src/sim/Simulator.tsx',
  'Umgebungslicht (%)': 'src/sim/Simulator.tsx',
  'Funk-Testpartner': 'src/sim/Simulator.tsx',
  'Gruppe': 'src/sim/Simulator.tsx',
  'Zurücksetzen': 'src/project/AufgabenKarte.tsx',
  'mit Lücke': 'src/project/ProjektDialog.tsx',
  // Das Laufwerk, das der Calliope am Computer anlegt (kein Teil von Codelia, aber auf dem Bildschirm).
  'MINI': 'src/device/Uebertragungsleiste.tsx',
};

/** Was Schülerinnen und Schüler laut Aufgabe selbst eintippen oder benennen: Es steht nirgends fertig da. */
const EIGENE_EINGABEN = ['abc', 'Gewonnen!', 'Aus'];

/** Blöcke, die erst zur Laufzeit in den Werkzeugkasten kommen (gleiche Liste wie in scripts/blockcheck.mjs). */
const BLOECKE_DYNAMISCHER_KATEGORIEN = {
  CODELIA_VARIABLES: [
    'codelia_var_number_set', 'codelia_var_number_get', 'codelia_var_number_change',
    'codelia_var_text_set', 'codelia_var_text_get',
    'codelia_var_bool_set', 'codelia_var_bool_get', 'codelia_var_colour_set', 'codelia_var_colour_get',
    'variables_set', 'variables_get', 'math_change',
  ],
  CODELIA_FUNCTIONS: ['procedures_defnoreturn', 'procedures_callnoreturn'],
  CODELIA_LISTS: [
    'lists_create_empty', 'lists_create_with', 'codelia_var_list_get',
    'codelia_list_append', 'codelia_list_length', 'codelia_list_is_empty',
    'codelia_list_get', 'codelia_list_set', 'codelia_list_remove',
  ],
  CODELIA_EXTENSIONS: [],
};
/** Der Startblock und die „Erstelle Variable …“-Blöcke gehören nicht zu einem Bereich, sind aber immer da. */
const IMMER_DA = [
  'codelia_on_start',
  'codelia_var_number_declare', 'codelia_var_text_declare', 'codelia_list_declare',
  'codelia_var_bool_declare', 'codelia_var_colour_declare',
];

// ---------- Aufbau ----------

if (!existsSync(join(process.cwd(), 'src', 'sim', 'Simulator.tsx'))) {
  console.error('textcheck: Bitte im Projektordner starten (npm run check:texte).');
  process.exit(1);
}

(fieldColourNS.default ?? fieldColourNS).registerFieldColour?.();
setzeDeutscheMeldungen();
// Codelia ersetzt Blocklys „wiederhole n-mal“ absichtlich; die Warnung dazu gehört nicht in diese Ausgabe.
const alteWarnung = console.warn;
console.warn = (...teile) => { if (!String(teile[0]).includes('overwrites previous definition')) alteWarnung(...teile); };
Blockly.defineBlocksWithJsonArray(blockDefinitions);
console.warn = alteWarnung;

const ALLE_ZUSATZBEREICHE = ['listen', 'funk', 'ton', 'pins'];
const ALLE_ERWEITERUNGEN = ['bodenfeuchte', 'ultraschall', 'co2', 'servoboard'];
const werkzeugkasten = baueWerkzeugkasten(ALLE_ERWEITERUNGEN, ALLE_ZUSATZBEREICHE, 'standard');

/** Bereiche des Werkzeugkastens (1) und alle Blocktypen darin. */
const bereiche = new Set(bereichsnamen());
const werkzeugTypen = [];
(function lauf(knoten) {
  for (const eintrag of knoten.contents ?? []) {
    if (eintrag.kind === 'category') {
      if (eintrag.name) bereiche.add(eintrag.name);
      if (eintrag.custom) {
        const bekannt = BLOECKE_DYNAMISCHER_KATEGORIEN[eintrag.custom];
        if (!bekannt) {
          throw new Error(`Der Bereich „${eintrag.name}“ baut seinen Inhalt zur Laufzeit auf (${eintrag.custom}). Trage seine Blöcke in BLOECKE_DYNAMISCHER_KATEGORIEN ein, sonst prüft sie niemand.`);
        }
        werkzeugTypen.push(...bekannt);
      }
      lauf(eintrag);
    } else if (eintrag.type) werkzeugTypen.push(eintrag.type);
  }
})(werkzeugkasten);

/** Aus den Reihenprogrammen (3): Namen von Variablen und Funktionen, Texte der Textblöcke, Namen der Programme. */
const programmNamen = new Set();
const programmTypen = new Set();
for (const b of lernreihe) {
  programmNamen.add(b.name);
  for (const v of b.workspace.variables ?? []) programmNamen.add(v.name);
  (function lauf(w) {
    if (!w || typeof w !== 'object') return;
    if (typeof w.type === 'string') programmTypen.add(w.type);
    if (w.type === 'text' && typeof w.fields?.TEXT === 'string') programmNamen.add(w.fields.TEXT.trim());
    if (w.type === 'procedures_defnoreturn' && typeof w.fields?.NAME === 'string') programmNamen.add(w.fields.NAME);
    if (w.type === 'procedures_callnoreturn' && typeof w.extraState?.name === 'string') programmNamen.add(w.extraState.name);
    Object.values(w).forEach(lauf);
  })(b.workspace.blocks);
}

/**
 * Die Texte der Blöcke (4). Jeder Block entsteht in einem Arbeitsbereich ohne Anzeige. Gesammelt werden seine
 * Beschriftungen, alle Einträge seiner Auswahlfelder und, wie der Block mit jeder Auswahl aussieht (toString).
 * Felder für Variablen, Zahlen und Texte fehlen mit Absicht: Ihr Inhalt gehört dem Programm, nicht dem Block.
 */
const blockAtome = new Set();
const blockAnsichten = new Set();
const typen = [...new Set([...IMMER_DA, ...werkzeugTypen, ...programmTypen])];
for (const typ of typen) {
  const ws = new Blockly.Workspace();
  try {
    const block = ws.newBlock(typ);
    const auswahlfelder = [];
    for (const feld of block.inputList.flatMap((eingang) => eingang.fieldRow)) {
      if (feld instanceof Blockly.FieldVariable) continue;
      if (feld.constructor === Blockly.FieldDropdown) {
        auswahlfelder.push(feld);
        for (const [anzeige] of feld.getOptions(false)) if (typeof anzeige === 'string') blockAtome.add(anzeige);
      } else if (feld instanceof Blockly.FieldLabel) {
        blockAtome.add(feld.getText());
      }
    }
    let auswahlen = [[]];
    for (const feld of auswahlfelder) {
      const werte = feld.getOptions(false).map(([, wert]) => wert);
      auswahlen = auswahlen.flatMap((bisher) => werte.map((wert) => [...bisher, wert]));
    }
    for (const auswahl of auswahlen.slice(0, 500)) {
      auswahl.forEach((wert, i) => auswahlfelder[i].setValue(wert));
      blockAnsichten.add(block.toString());
    }
  } catch (fehler) {
    console.error(`textcheck: Der Block „${typ}“ lässt sich nicht erzeugen: ${fehler?.message ?? fehler}`);
    process.exit(1);
  } finally {
    ws.dispose();
  }
}
for (const atom of blockAtome) blockAnsichten.add(atom);
const blockTexte = [...blockAnsichten];

// ---------- Die Prüfung der Namen ----------

const wortgrenzen = (name) => new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u');

/** Ist der Name auf dem Bildschirm zu finden? Gibt zurück, wo (für die Zählung und für Fehlersuche), sonst null. */
function herkunft(name) {
  if (bereiche.has(name)) return 'Bereich';
  if (Object.hasOwn(OBERFLAECHE, name)) return 'Oberfläche';
  if (programmNamen.has(name) || EIGENE_EINGABEN.includes(name)) return 'Programm';
  const muster = wortgrenzen(name);
  return blockTexte.some((text) => muster.test(text)) ? 'Block' : null;
}

/** Jeder Eintrag in OBERFLAECHE muss in seiner Datei stehen. */
const oberflaechenProbleme = [];
for (const [name, datei] of Object.entries(OBERFLAECHE)) {
  const pfad = join(process.cwd(), datei);
  if (!existsSync(pfad) || !readFileSync(pfad, 'utf8').includes(name)) {
    oberflaechenProbleme.push(`„${name}“ steht nicht mehr in ${datei}. Wurde die Schaltfläche umbenannt? Dann die Texte der Reihe und OBERFLAECHE anpassen.`);
  }
}

/** Alle Texte der Reihe mit ihrem Ort. */
const quellen = [];
for (const b of lernreihe) {
  const ort = (was) => `Programm ${b.reihe.nummer} · ${was}`;
  quellen.push({ ort: `${ort('Name')} (src/project/lernreihe.ts)`, text: b.name });
  quellen.push({ ort: `${ort('Beschreibung')} (src/project/lernreihe.ts)`, text: b.beschreibung });
  quellen.push({ ort: `${ort('Karte, Ziel')} (src/project/lernreihe.ts)`, text: b.reihe.ziel });
  b.reihe.schritte.forEach((schritt, i) => quellen.push({ ort: `${ort(`Karte, Schritt ${i + 1}`)} (src/project/lernreihe.ts)`, text: schritt }));
  if (b.reihe.zusatz) quellen.push({ ort: `${ort('Karte, Zusatzaufgabe')} (src/project/lernreihe.ts)`, text: b.reihe.zusatz });
  for (const [feld, wert] of Object.entries(HINWEISE[b.id] ?? {})) {
    (Array.isArray(wert) ? wert : [wert]).forEach((text, i) => {
      if (typeof text === 'string') quellen.push({ ort: `${ort(`Hinweis ${feld}${Array.isArray(wert) ? ` ${i + 1}` : ''}`)} (scripts/lernreihe-hinweise.mjs)`, text });
    });
  }
}
EINLEITUNG.forEach((text, i) => quellen.push({ ort: `Einleitung, Absatz ${i + 1} (scripts/lernreihe-doku.mjs)`, text }));
ALLGEMEINE_HINWEISE.forEach((text, i) => quellen.push({ ort: `Hinweise für alle Programme, Punkt ${i + 1} (scripts/lernreihe-doku.mjs)`, text }));

const geprueft = new Set();
const unbekannt = new Map();
const schiefeAnfuehrungszeichen = [];
for (const { ort, text } of quellen) {
  const auf = (text.match(/„/g) ?? []).length;
  const zu = (text.match(/“/g) ?? []).length;
  if (auf !== zu) schiefeAnfuehrungszeichen.push(`${ort}: ${auf}-mal „ und ${zu}-mal “ (die Namen werden nicht erkannt)`);
  for (const treffer of text.matchAll(/„([^“]*)“/g)) {
    const name = treffer[1].trim();
    geprueft.add(name);
    if (!name || !herkunft(name)) unbekannt.set(name, [...(unbekannt.get(name) ?? []), ort]);
  }
}

/** Was der Block-, Bereichs- und Oberflächenvorrat dem unbekannten Namen am nächsten kommt (gleiche Wörter). */
const vorrat = [...new Set([...bereiche, ...Object.keys(OBERFLAECHE), ...programmNamen, ...blockAtome])].filter((s) => s.trim());
const woerter = (s) => (s.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
// Gleiche Wörter zählen doppelt, ein Wort im anderen („Licht“ in „Umgebungslicht“) einfach.
const gewicht = (a, b) => (a === b ? 2 : a.includes(b) || b.includes(a) ? 1 : 0);
function aehnliche(name) {
  const meine = woerter(name);
  return vorrat
    .map((kandidat) => ({ kandidat, treffer: woerter(kandidat).reduce((summe, w) => summe + Math.max(0, ...meine.map((m) => gewicht(m, w))), 0) }))
    .filter(({ treffer }) => treffer > 0)
    .sort((a, b) => b.treffer - a.treffer || a.kandidat.length - b.kandidat.length)
    .slice(0, 4)
    .map(({ kandidat }) => `„${kandidat}“`);
}

/** Karten, die später nicht mehr als Aufgabe lesbar wären (zu lang, zu viele Schritte). */
const kartenProbleme = [];
for (const b of lernreihe) {
  const aufgabe = aufgabeAusBeispiel(b);
  try {
    liesAufgabeDatei({ ...aufgabe, typ: AUFGABE_TYP, formatVersion: 1, workspace: aufgabe.start });
  } catch (fehler) {
    kartenProbleme.push(`Programm ${b.reihe.nummer}: ${fehler?.message ?? fehler}`);
  }
}

// ---------- Ergebnis ----------

const meldungen = [];
if (geprueft.size < 10) meldungen.push(`Es wurden nur ${geprueft.size} Namen gefunden. Stehen die Namen noch in „…“ (Anführungszeichen unten/oben)?`);
if (unbekannt.size) {
  meldungen.push(`${unbekannt.size} ${unbekannt.size === 1 ? 'Name steht' : 'Namen stehen'} in den Texten der Lernreihe, aber nicht in der Oberfläche:`);
  for (const [name, orte] of unbekannt) {
    meldungen.push(`  „${name}“`, ...orte.map((ort) => `      ${ort}`));
    const nahe = aehnliche(name);
    if (nahe.length) meldungen.push(`      Ähnlich in der Oberfläche: ${nahe.join(', ')}`);
  }
  meldungen.push(
    '  Gültig sind: Bereiche der Werkzeugkiste, Beschriftungen und Auswahlfelder der Blöcke, die Einträge in OBERFLAECHE,',
    '  Namen und Texte aus den Reihenprogrammen und EIGENE_EINGABEN (alles in scripts/textcheck.mjs).',
  );
}
if (schiefeAnfuehrungszeichen.length) meldungen.push('Anführungszeichen passen nicht zusammen:', ...schiefeAnfuehrungszeichen.map((z) => `  ${z}`));
if (oberflaechenProbleme.length) meldungen.push('Die Liste OBERFLAECHE stimmt nicht mehr mit dem Quelltext überein:', ...oberflaechenProbleme.map((z) => `  ${z}`));
if (kartenProbleme.length) meldungen.push('Aufgabenkarten, die als Aufgabe nicht lesbar wären:', ...kartenProbleme.map((z) => `  ${z}`));

if (meldungen.length) {
  console.error(['textcheck: Die Texte der Lernreihe passen nicht zur Oberfläche.', ...meldungen].join('\n'));
  process.exit(1);
}
console.log(`textcheck: ${geprueft.size} Namen geprüft, alle bekannt`);
