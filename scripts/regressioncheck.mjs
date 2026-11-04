import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as Blockly from 'blockly';
import * as fieldColourNS from '@blockly/field-colour';
import { blockDefinitions } from '../src/blocks/definitions.ts';
import { defaultProgram } from '../src/project/defaultProgram.ts';
import { beispielprogramme } from '../src/project/examples.ts';
import { lernreihe } from '../src/project/lernreihe.ts';
import { baueDoku } from './lernreihe-doku.mjs';
import { HINWEISE } from './lernreihe-hinweise.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { aufgabeAusBeispiel } from '../src/project/examples.ts';
import { importiereProjekt, importiereDatei, importiereProjektsammlung, dateinameFuer, sammlungsDateiname, trenneSchonVorhandene, zaehleOhneAufgabenkarte, sammlungsMeldung } from '../src/project/file.ts';
import { zahlAlsText } from '../src/sim/values.ts';
import { pruefsumme } from '../src/project/aufgabe.ts';
import { aufgabeAlsText, liesAufgabeDatei, projektAusAufgabe, pruefeEntwurf, schraenktEin, speichereAufgabeAlsDatei } from '../src/project/aufgabe.ts';
import { FORMAT_VERSION, aenderungszeitFuerAbzug, findeAufgabenProjekt, SpeicherKonflikt, loescheProjekt, setzeProjektSpeicher, ladeProjekt, listeProjekte, speichereProjekt, speichereNeueProjekte, oeffneStartprojekt } from '../src/project/storage.ts';
import { loescheMitWechsel } from '../src/project/actions.ts';
import { baueWerkzeugkasten } from '../src/blocks/toolbox.ts';
import { findeBoardFehler } from '../src/device/boardFehler.ts';
import { pruefeArbeitsraum, ladeArbeitsraumSicher, entferneUnbekannteBloecke, macheVariablenNamenEindeutig, UnbekannteBloeckeFehler, verlustSatz } from '../src/project/workspace.ts';
import { HILFSNAMEN, RESERVIERT_PYTHON, sichererName } from '../src/blocks/namen.ts';
import { MIGRATIONEN, NEUESTE_VERSION, migriereAufNeueste } from '../src/project/migrationen.ts';
import { simulatorEingaben } from '../src/sim/inputs.ts';
import { updateOrphanBlocks } from '../src/blocks/orphans.ts';
import { aktualisiereVariablenbereich, fuegeDeklarationHinzu, sichereDeklarationen } from '../src/blocks/declarations.ts';
import { generatePython, ZAHLEN_HILFEN } from '../src/blocks/generator.ts';
import { generateSimJs } from '../src/sim/generator.ts';
import { Maschine, SimFehler, SimGestoppt } from '../src/sim/machine.ts';
import { Funknetz } from '../src/sim/radio.ts';
import { elementAlsText, ganzeZahl, rechne, textInListe, vergleiche, zahlAusText, zahlInListe } from '../src/sim/values.ts';
import { BLOCK_FARBEN } from '../src/blocks/palette.ts';
import { bewerte, formatiereGroesse } from '../src/pwa/geraetepruefung.ts';
import { bewerteProbe } from '../src/pwa/boardpruefung.ts';
import { baueBericht } from '../src/pwa/bericht.ts';
import { Protokoll, zeigeTeil } from '../src/device/protokoll.ts';
import { leseMessung } from '../src/device/boardProbe.ts';
import { zerlegeAntwort } from '../src/device/repl.ts';

(fieldColourNS.default ?? fieldColourNS).registerFieldColour?.();
Blockly.defineBlocksWithJsonArray(blockDefinitions);
// Ablauf der Prüfungen: Eine rote Prüfung bricht die übrigen nicht ab; am Ende steht die Liste aller
// Fehlschläge, und der Exit-Code ist 1. Mit NUR=Muster (ein Suchmuster für den Namen) läuft nur ein Teil,
// etwa:  NUR="Schritt für Schritt" npm run check:regressions
let bestanden = 0;
const fehlschlaege = [];
const nurMuster = process.env.NUR ? new RegExp(process.env.NUR, 'i') : null;
async function pruefung(name, fn) {
  if (nurMuster && !nurMuster.test(name)) return;
  const start = performance.now();
  try {
    await fn();
    bestanden++;
    const dauer = performance.now() - start;
    console.log(`✓ ${name}${dauer > 1000 ? ` (${(dauer / 1000).toFixed(1)} s)` : ''}`);
  } catch (fehler) {
    fehlschlaege.push({ name, fehler });
    console.log(`✗ ${name}`);
    console.log(String(fehler?.message ?? fehler).split('\n').slice(0, 12).map((zeile) => `    ${zeile}`).join('\n'));
  }
}
function arbeitsraum(programm = defaultProgram) {
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(programm, ws);
  return ws;
}
function projekt(id, workspace = defaultProgram, extra = {}) {
  return { id, name: id, formatVersion: FORMAT_VERSION, workspace, geaendertAm: '2026-09-15T12:00:00Z', ...extra };
}
function datei(wert) { return new File([JSON.stringify(wert)], 'test.codelia.json', {type:'application/json'}); }
class Speicher {
  werte = new Map();
  limit = Infinity;
  blockiert = false;
  get length() { return this.werte.size; }
  key(i) { return [...this.werte.keys()][i] ?? null; }
  getItem(key) { if (this.blockiert) throw new Error('blocked'); return this.werte.get(key) ?? null; }
  setItem(key, value) {
    if (this.blockiert || (!this.werte.has(key) && this.werte.size >= this.limit)) throw new Error('quota');
    this.werte.set(key, value);
  }
  removeItem(key) { this.werte.delete(key); }
}
let speicher;
function neuerSpeicher() { speicher = new Speicher(); globalThis.localStorage = speicher; }

await pruefung('Alle bestehenden Vorlagen lassen sich vorab validieren', () => {
  for (const p of [defaultProgram, ...beispielprogramme.map(b => b.workspace)]) assert.ok(pruefeArbeitsraum(p));
});
await pruefung('Unbekannte Blöcke und kaputte Dateien lassen das offene Programm unberührt', async () => {
  const ws = arbeitsraum();
  const vorher = Blockly.serialization.workspaces.save(ws);
  for (const workspace of [null, [], {blocks:{blocks:[{type:'unbekannt'}]}}, {blocks:[]}, {blocks:{blocks:[{type:'codelia_on_start'}, {type:'codelia_on_start'}]}}]) {
    await assert.rejects(importiereProjekt(datei(projekt('kaputt', workspace))));
    assert.deepEqual(Blockly.serialization.workspaces.save(ws), vorher);
  }
  ws.dispose();
});
await pruefung('Fehler beim Laden stellen den vorherigen Workspace wieder her', () => {
  const ws = arbeitsraum();
  const vorher = Blockly.serialization.workspaces.save(ws);
  assert.throws(() => ladeArbeitsraumSicher(ws, {blocks:{languageVersion:0,blocks:[{type:'unknown'}]}}));
  assert.deepEqual(Blockly.serialization.workspaces.save(ws), vorher);
  ws.dispose();
});
// Blockly lässt bei einem Fehler in serialization.workspaces.load die Aufzeichnung für Rückgängig aus und eine Ereignisgruppe
// offen (load stellt beides nur im Erfolgsfall zurück). Nach einer abgelehnten Datei wären Rückgängig und Wiederholen sonst
// bis zum Neuladen wirkungslos, und alle weiteren Änderungen landeten in einer einzigen Gruppe.
const LADEFEHLER_DATEIEN = {
  'Text im Zahleneingang': { type: 'codelia_display_number', inputs: { NUM: { block: { type: 'text', fields: { TEXT: 'a' } } } } },
  'Wertblock als Folgeblock': { type: 'codelia_on_start', next: { block: { type: 'math_number', fields: { NUM: 4 } } } },
  'Anweisung im Werteingang': { type: 'codelia_display_number', inputs: { NUM: { block: { type: 'codelia_rgb_off' } } } },
  'Eingang, den es nicht gibt': { type: 'codelia_display_number', inputs: { FALSCH: { block: { type: 'math_number', fields: { NUM: 4 } } } } },
  'Schattenblock der falschen Art': { type: 'codelia_display_number', inputs: { NUM: { shadow: { type: 'text', fields: { TEXT: 'a' } } } } },
  'zweiter Startblock als Folgeblock': { type: 'codelia_on_start', next: { block: { type: 'codelia_on_start' } } },
};
/** Die Zustände, die ein Ladefehler nicht verändern darf. */
function ladezustand() { return { aufzeichnung: Blockly.Events.getRecordUndo(), gruppe: Blockly.Events.getGroup(), ereignisse: Blockly.Events.isEnabled() }; }
/** Ausgangslagen: im Normalbetrieb, und mitten in einer Gruppe, die der Aufrufer geöffnet hat (sie muss offen bleiben, nicht geschlossen werden). */
const AUSGANGSLAGEN = { 'ohne Gruppe': false, 'in einer fremden Gruppe': 'fremde-gruppe' };
/** Führt `lade` für jede kaputte Datei aus jeder Ausgangslage aus und sammelt, was danach nicht wie vorher ist. */
function ladefehlerHinterlassenSpuren(lade) {
  const spuren = [];
  for (const [name, block] of Object.entries(LADEFEHLER_DATEIEN)) {
    for (const [lage, gruppe] of Object.entries(AUSGANGSLAGEN)) {
      Blockly.Events.setRecordUndo(true);
      Blockly.Events.setGroup(gruppe);
      const vorher = ladezustand();
      try { lade({ blocks: { languageVersion: 0, blocks: [block] } }); spuren.push(`${name} (${lage}): wurde nicht abgelehnt`); } catch { /* erwartet */ }
      if (JSON.stringify(ladezustand()) !== JSON.stringify(vorher)) spuren.push(`${name} (${lage}): vorher ${JSON.stringify(vorher)}, nachher ${JSON.stringify(ladezustand())}`);
    }
  }
  Blockly.Events.setGroup(false);
  return spuren;
}
await pruefung('Abgelehnte Projektdatei: Aufzeichnung für Rückgängig und Ereignisgruppe bleiben, wie sie waren', () => {
  assert.deepEqual(ladefehlerHinterlassenSpuren((datei) => pruefeArbeitsraum(datei)), []);
});
await pruefung('Fehler beim Laden in den sichtbaren Arbeitsraum: vorheriger Stand zurück, Aufzeichnung für Rückgängig und Gruppe bleiben, wie sie waren', () => {
  const ws = arbeitsraum();
  const vorher = Blockly.serialization.workspaces.save(ws);
  try {
    assert.deepEqual(ladefehlerHinterlassenSpuren((datei) => ladeArbeitsraumSicher(ws, datei)), []);
    assert.deepEqual(Blockly.serialization.workspaces.save(ws), vorher, 'der vorherige Stand ist zurück');
  } finally { ws.dispose(); }
});
await pruefung('Ungültige Eingaben und Dropdownwerte werden nicht still verworfen', async () => {
  const fehlerhafteBloecke = [
    {type:'codelia_display_number',inputs:{FALSCH:{block:{type:'math_number',fields:{NUM:4}}}}},
    {type:'codelia_display_image',fields:{IMAGE:'KEIN_BILD'}},
    {type:'codelia_display_number',fields:{NICHT_VORHANDEN:'Wert'}},
    {type:'codelia_on_start',next:{block:{type:'math_number',fields:{NUM:4}}}},
  ];
  for (const block of fehlerhafteBloecke) {
    await assert.rejects(importiereProjekt(datei(projekt('kaputt', {blocks:{blocks:[block]}}))));
  }
});
await pruefung('Variable, Liste und überdeckter Schatten überstehen den Datei-Rundweg', async () => {
  const ws = arbeitsraum();
  const variable = ws.createVariable('Messwerte', 'Liste');
  const setzer = ws.newBlock('variables_set');
  setzer.setFieldValue(variable.getId(), 'VAR');
  const liste = ws.newBlock('lists_create_with');
  setzer.getInput('VALUE').connection.connect(liste.outputConnection);
  const anzeige = ws.newBlock('codelia_display_number');
  anzeige.getInput('NUM').connection.setShadowState({type:'math_number',fields:{NUM:0}});
  const sensor = ws.newBlock('codelia_temperature');
  anzeige.getInput('NUM').connection.connect(sensor.outputConnection);
  const snapshot = Blockly.serialization.workspaces.save(ws);
  const importiert = await importiereProjekt(datei(projekt('rundweg',snapshot)));
  const zurueck = arbeitsraum(importiert.workspace);
  assert.equal(zurueck.getAllBlocks(false).length, ws.getAllBlocks(false).length);
  assert.equal(zurueck.getAllVariables()[0].name, 'Messwerte');
  assert.equal(zurueck.getAllVariables()[0].type, 'Liste');
  assert.ok(zurueck.getBlockById(anzeige.id).getInput('NUM').connection.getShadowState());
  assert.deepEqual(Blockly.serialization.workspaces.save(ws),snapshot);
  zurueck.dispose(); ws.dispose();
});
await pruefung('Zahl und Text behalten Typ und Startwert beim Speichern', () => {
  const ws = arbeitsraum();
  const start = ws.getBlocksByType('codelia_on_start', false)[0];
  const zahl = ws.createVariable('Punkte', 'Zahl');
  const text = ws.createVariable('Gruss', 'Text');
  const zahlStart = ws.newBlock('codelia_var_number_set');
  zahlStart.setFieldValue(zahl.getId(), 'VAR');
  const nullwert = ws.newBlock('math_number');
  nullwert.setFieldValue('7', 'NUM');
  zahlStart.getInput('VALUE').connection.connect(nullwert.outputConnection);
  start.nextConnection.connect(zahlStart.previousConnection);
  const textStart = ws.newBlock('codelia_var_text_set');
  textStart.setFieldValue(text.getId(), 'VAR');
  const leerwert = ws.newBlock('text');
  leerwert.setFieldValue('Moin', 'TEXT');
  textStart.getInput('VALUE').connection.connect(leerwert.outputConnection);
  zahlStart.nextConnection.connect(textStart.previousConnection);
  assert.deepEqual(ws.getAllVariables().map(v => v.name).sort(), ['Gruss', 'Punkte']);
  assert.equal(zahlStart.getField('VAR').getVariable().type, 'Zahl');
  assert.equal(textStart.getField('VAR').getVariable().type, 'Text');
  const checker = new Blockly.ConnectionChecker();
  assert.equal(checker.doTypeChecks(zahlStart.getInput('VALUE').connection, leerwert.outputConnection), false);
  assert.equal(checker.doTypeChecks(textStart.getInput('VALUE').connection, nullwert.outputConnection), false);
  assert.match(generatePython(ws), /Punkte = 7[\s\S]*Gruss = 'Moin'/);
  assert.match(generateSimJs(ws), /Punkte = 7;[\s\S]*Gruss = 'Moin';/);
  const zurueck = arbeitsraum(Blockly.serialization.workspaces.save(ws));
  assert.equal(zurueck.getVariableById(zahl.getId()).type, 'Zahl');
  assert.equal(zurueck.getVariableById(text.getId()).type, 'Text');
  assert.equal(zurueck.getBlockById(textStart.id).getInputTargetBlock('VALUE').getFieldValue('TEXT'), 'Moin');
  const neuerStart = zurueck.getBlocksByType('codelia_on_start', false)[0];
  sichereDeklarationen(zurueck, neuerStart);
  const ersteDeklaration = neuerStart.getInputTargetBlock('DECLARATIONS');
  assert.equal(ersteDeklaration.type, 'codelia_var_number_declare');
  assert.equal(ersteDeklaration.getNextBlock().type, 'codelia_var_text_declare');
  assert.equal(ersteDeklaration.getInputTargetBlock('VALUE').getFieldValue('NUM'), 7);
  assert.equal(ersteDeklaration.getNextBlock().getInputTargetBlock('VALUE').getFieldValue('TEXT'), 'Moin');
  assert.ok(ersteDeklaration.getInput('VALUE').connection.getShadowState());
  assert.equal(neuerStart.getNextBlock()?.type, 'codelia_display_text');
  assert.equal(ersteDeklaration.isMovable(), false);
  assert.equal(ersteDeklaration.isDeletable(), false);
  assert.match(generatePython(zurueck), /Punkte = 7[\s\S]*Gruss = 'Moin'/);
  zurueck.dispose(); ws.dispose();
});
await pruefung('Leere Variablenbereiche verschwinden und kehren bei Bedarf zurück', () => {
  const ws = arbeitsraum();
  const start = ws.getBlocksByType('codelia_on_start', false)[0];
  const ersterProgrammschritt = start.getNextBlock();
  aktualisiereVariablenbereich(ws, start);
  assert.equal(start.getInput('DECLARATIONS'), null);
  assert.equal(start.getNextBlock(), ersterProgrammschritt);

  const variable = ws.createVariable('Punkte', 'Zahl');
  const deklaration = fuegeDeklarationHinzu(ws, start, variable.getId(), 'Zahl');
  assert.equal(start.getInputTargetBlock('DECLARATIONS'), deklaration);
  const zurueck = arbeitsraum(Blockly.serialization.workspaces.save(ws));
  assert.equal(zurueck.getBlocksByType('codelia_on_start', false)[0]
    .getInputTargetBlock('DECLARATIONS')?.type, 'codelia_var_number_declare');
  zurueck.dispose();

  Blockly.dialog.setConfirm((_message, antwort) => antwort(true));
  ws.deleteVariableById(variable.getId());
  aktualisiereVariablenbereich(ws, start);
  assert.equal(start.getInput('DECLARATIONS'), null);
  assert.equal(start.getNextBlock(), ersterProgrammschritt);
  ws.dispose();
});
await pruefung('Deklarationen bleiben vor dem Programm und überstehen den Datei-Rundweg', () => {
  const ws = arbeitsraum();
  const start = ws.getBlocksByType('codelia_on_start', false)[0];
  const ersterProgrammschritt = start.getNextBlock();
  const zahl = ws.createVariable('Punkte', 'Zahl');
  const text = ws.createVariable('Gruss', 'Text');
  const liste = ws.createVariable('Messwerte', 'Liste');
  fuegeDeklarationHinzu(ws, start, zahl.getId(), 'Zahl');
  fuegeDeklarationHinzu(ws, start, text.getId(), 'Text');
  fuegeDeklarationHinzu(ws, start, liste.getId(), 'Liste');
  assert.equal(start.getNextBlock(), ersterProgrammschritt);
  assert.deepEqual(ws.getAllVariables().map(v => v.name).sort(), ['Gruss', 'Messwerte', 'Punkte']);
  assert.deepEqual([start.getInputTargetBlock('DECLARATIONS'),
    start.getInputTargetBlock('DECLARATIONS').getNextBlock(),
    start.getInputTargetBlock('DECLARATIONS').getNextBlock().getNextBlock()].map(b => b.type),
    ['codelia_var_number_declare', 'codelia_var_text_declare', 'codelia_list_declare']);
  assert.equal(start.getInputTargetBlock('DECLARATIONS').getInputTargetBlock('VALUE').isShadow(), true);
  assert.equal(start.getInputTargetBlock('DECLARATIONS').getNextBlock().getInputTargetBlock('VALUE').isShadow(), true);
  assert.match(generatePython(ws), /Punkte = 0[\s\S]*Gruss = ''[\s\S]*Messwerte = \[\][\s\S]*display/);
  assert.match(generateSimJs(ws), /Punkte = 0;[\s\S]*Gruss = '';[\s\S]*Messwerte = \[\];/);
  const zurueck = arbeitsraum(Blockly.serialization.workspaces.save(ws));
  const neuerStart = zurueck.getBlocksByType('codelia_on_start', false)[0];
  sichereDeklarationen(zurueck, neuerStart);
  assert.equal(neuerStart.getInputTargetBlock('DECLARATIONS').getNextBlock().getInputTargetBlock('VALUE').getFieldValue('TEXT'), '');
  assert.equal(neuerStart.getNextBlock().type, ersterProgrammschritt.type);
  zurueck.dispose(); ws.dispose();
});
await pruefung('Rechtsklick auf eine Deklaration löscht ihre Variable und Verwendungen', () => {
  const ws = arbeitsraum();
  const start = ws.getBlocksByType('codelia_on_start', false)[0];
  const zahl = ws.createVariable('Punkte', 'Zahl');
  const text = ws.createVariable('Gruss', 'Text');
  const deklaration = fuegeDeklarationHinzu(ws, start, zahl.getId(), 'Zahl');
  const andereDeklaration = fuegeDeklarationHinzu(ws, start, text.getId(), 'Text');
  const verwendung = ws.newBlock('codelia_var_number_get');
  verwendung.setFieldValue(zahl.getId(), 'VAR');
  const optionen = [];
  deklaration.customContextMenu(optionen);
  const loeschen = optionen.find(option => option.text === 'Variable „Punkte“ löschen');
  assert.equal(typeof loeschen?.callback, 'function');
  Blockly.dialog.setConfirm((message, antwort) => {
    assert.match(message, /Punkte/);
    antwort(true);
  });
  loeschen.callback();
  assert.equal(ws.getVariableById(zahl.getId()) === null, true);
  assert.equal(ws.getBlockById(deklaration.id) === null, true);
  assert.equal(ws.getBlockById(verwendung.id) === null, true);
  assert.equal(ws.getVariableById(text.getId()) !== null, true);
  assert.equal(start.getInputTargetBlock('DECLARATIONS')?.id, andereDeklaration.id);
  ws.dispose();
});
await pruefung('Ein bisheriger Listen-Startwert wird als Deklaration übernommen', () => {
  const ws = arbeitsraum();
  const start = ws.getBlocksByType('codelia_on_start', false)[0];
  const variable = ws.createVariable('Messwerte', 'Liste');
  const setzer = ws.newBlock('variables_set');
  setzer.setFieldValue(variable.getId(), 'VAR');
  const leer = ws.newBlock('lists_create_empty');
  setzer.getInput('VALUE').connection.connect(leer.outputConnection);
  start.nextConnection.connect(setzer.previousConnection);
  sichereDeklarationen(ws, start);
  assert.equal(start.getInputTargetBlock('DECLARATIONS')?.type, 'codelia_list_declare');
  assert.equal(start.getInputTargetBlock('DECLARATIONS')?.getInputTargetBlock('VALUE')?.type, 'lists_create_empty');
  assert.equal(start.getNextBlock()?.type, 'codelia_display_text');
  assert.match(generatePython(ws), /Messwerte = \[\][\s\S]*display/);
  ws.dispose();
});
await pruefung('Projektformate 2 und 3 werden importiert; Version 4 behält Erweiterungen', async () => {
  for (const version of [2,3,4]) {
    const p = await importiereProjekt(datei(projekt('alt', defaultProgram, {formatVersion:version, erweiterungen:['co2'], zusatzbereiche:['funk']})));
    assert.equal(p.formatVersion, 4);
    assert.equal(p.id, 'alt'); // Einzeldateien behalten ihre id (Ersetzen oder Kopie entscheidet die Oberfläche)
    assert.deepEqual(p.erweiterungen, ['co2']);
    assert.deepEqual(p.zusatzbereiche, ['funk']);
  }
  await assert.rejects(importiereProjekt(datei(projekt('zukunft', defaultProgram, {formatVersion:99}))));
});
await pruefung('Alte Projekte rekonstruieren Funk- und Motor-Werkzeugkästen', async () => {
  for (const [id, erwartung] of [['funk-sender','funk'], ['motor-m0-test','servoboard']]) {
    const ws = beispielprogramme.find(b => b.id === id).workspace;
    const p = await importiereProjekt(datei(projekt(id, ws, {formatVersion:3})));
    assert.ok([...p.erweiterungen, ...p.zusatzbereiche].includes(erwartung));
  }
});
await pruefung('Lokale Version-3-Projekte bleiben lesbar', () => {
  neuerSpeicher();
  speicher.setItem('codelia.projekt.alt', JSON.stringify(projekt('alt', defaultProgram, {formatVersion:3})));
  assert.equal(ladeProjekt('alt').formatVersion, 4);
  assert.equal(listeProjekte().length, 1);
});
await pruefung('Gescheiterte Altdatenmigration bewahrt das Original', () => {
  neuerSpeicher();
  const original = JSON.stringify(projekt('alt', defaultProgram, {formatVersion:2}));
  speicher.setItem('codelia.project.current', original);
  speicher.limit = 1;
  oeffneStartprojekt();
  assert.equal(speicher.getItem('codelia.project.current'), original);
  speicher.limit = Infinity;
  assert.ok(oeffneStartprojekt());
  assert.equal(speicher.getItem('codelia.project.current'), null);
});
await pruefung('Löschen des geöffneten Projekts überlebt das Speichern beim Wechsel', () => {
  neuerSpeicher();
  speichereProjekt(projekt('offen'));
  speichereProjekt(projekt('anderes'));
  assert.equal(loescheMitWechsel('offen', 'offen', ziel => {
    speichereProjekt(projekt('offen'));
    assert.equal(ziel.id, 'anderes');
    return true;
  }), true);
  assert.equal(ladeProjekt('offen'), null);
  assert.equal(listeProjekte().length, 1);
});
await pruefung('Abgebrochener Projektwechsel verhindert die Löschung', () => {
  neuerSpeicher(); speichereProjekt(projekt('offen'));
  assert.equal(loescheMitWechsel('offen', 'offen', () => false), false);
  assert.ok(ladeProjekt('offen'));
});
await pruefung('Letztes Projekt wird erst nach erfolgreichem Ersatz gelöscht', () => {
  neuerSpeicher(); speichereProjekt(projekt('letztes'));
  loescheMitWechsel('letztes', 'letztes', ziel => { speichereProjekt(projekt(ziel.id, ziel.workspace)); return true; });
  assert.equal(ladeProjekt('letztes'), null);
  assert.equal(listeProjekte().length, 1);
});
await pruefung('Löschen des geöffneten Projekts wechselt nicht zu einem Projekt, das in einem anderen Fenster offen ist', () => {
  neuerSpeicher();
  speichereProjekt(projekt('offen', defaultProgram, { geaendertAm: '2026-09-15T12:00:00Z' }), { behalteZeit: true });
  speichereProjekt(projekt('woanders', defaultProgram, { geaendertAm: '2026-09-15T12:03:00Z' }), { behalteZeit: true });
  speichereProjekt(projekt('frei', defaultProgram, { geaendertAm: '2026-09-15T12:01:00Z' }), { behalteZeit: true });
  const ziele = [];
  assert.equal(loescheMitWechsel('offen', 'offen', ziel => { ziele.push(ziel.id); return true; }, new Set(['woanders'])), true);
  assert.deepEqual(ziele, ['frei'], 'das jüngste Projekt ist woanders offen: das nächste freie ist das Ziel');
  assert.equal(ladeProjekt('offen'), null);
});
await pruefung('Löschen des geöffneten Projekts legt ein neues an, wenn alle anderen in einem anderen Fenster offen sind', () => {
  neuerSpeicher();
  speichereProjekt(projekt('offen'));
  speichereProjekt(projekt('woanders'));
  const ziele = [];
  loescheMitWechsel('offen', 'offen', ziel => { ziele.push(ziel); return true; }, new Set(['woanders']));
  assert.equal(ziele.length, 1);
  assert.notEqual(ziele[0].id, 'woanders');
  assert.notEqual(ziele[0].id, 'offen');
  assert.ok(ladeProjekt('woanders'), 'das Projekt im anderen Fenster bleibt');
});
await pruefung('Löschen eines anderen Projekts wechselt nichts', () => {
  neuerSpeicher();
  speichereProjekt(projekt('offen'));
  speichereProjekt(projekt('weg'));
  let gewechselt = false;
  loescheMitWechsel('weg', 'offen', () => { gewechselt = true; return true; }, new Set(['offen']));
  assert.equal(gewechselt, false);
  assert.equal(ladeProjekt('weg'), null);
  assert.ok(ladeProjekt('offen'));
});
await pruefung('Sammlungsimport ist bei Speicherknappheit vollständig rücknehmbar', () => {
  neuerSpeicher(); speichereProjekt(projekt('bestand')); speicher.limit = 2;
  assert.throws(() => speichereNeueProjekte([projekt('neu1'),projekt('neu2')]));
  assert.deepEqual(listeProjekte().map(p => p.id), ['bestand']);
});
await pruefung('Sammlungen bekommen frische ids, Einzeldateien behalten ihre', async () => {
  const sammlung = { typ: 'codelia-projektsammlung', formatVersion: FORMAT_VERSION, projekte: [projekt('eins'), projekt('zwei')] };
  const f = new File([JSON.stringify(sammlung)], 'x.codelia-sammlung.json', {type:'application/json'});
  const projekte = await importiereProjektsammlung(f);
  assert.equal(projekte.length, 2);
  assert.ok(projekte.every(p => p.id !== 'eins' && p.id !== 'zwei'));
});
await pruefung('Eine beschädigte Sammlung wird vor dem Speichern abgelehnt', async () => {
  neuerSpeicher();
  await assert.rejects(importiereProjektsammlung(datei({typ:'codelia-projektsammlung',formatVersion:3,projekte:[projekt('gut'),projekt('kaputt',{blocks:{blocks:[{type:'unknown'}]}})]})));
  assert.equal(listeProjekte().length, 0);
});
await pruefung('Eine Sicherung ohne Formatangabe (null) meldet nichts von „Format null“', async () => {
  for (const formatVersion of [null, 99, 'x']) {
    await assert.rejects(importiereProjektsammlung(datei({typ:'codelia-projektsammlung',formatVersion,projekte:[]})), (fehler) => {
      assert.match(fehler.message, /anderen Fassung von Codelia/);
      assert.doesNotMatch(fehler.message, /Format null|Format undefined/);
      return true;
    });
  }
  await assert.rejects(importiereProjektsammlung(datei({typ:'codelia-projektsammlung',formatVersion:null,projekte:[]})), /Format unbekannt/);
});
await pruefung('Eine Sicherung mit Objekt, Liste oder true als Formatangabe meldet „Format unbekannt“ statt „[object Object]“', async () => {
  // Von Hand bearbeitete Dateien: Nur eine Zahl oder ein Text ist eine Formatangabe, die man dem Kind nennen kann.
  for (const formatVersion of [{ a: 1 }, [], [1, 2], true]) {
    await assert.rejects(importiereProjektsammlung(datei({typ:'codelia-projektsammlung',formatVersion,projekte:[]})), (fehler) => {
      assert.match(fehler.message, /anderen Fassung von Codelia \(Format unbekannt\)/, JSON.stringify(formatVersion));
      return true;
    });
  }
});
await pruefung('Blockierter Browser-Speicher liefert kein falsches Speicherergebnis', () => {
  neuerSpeicher(); speicher.blockiert = true;
  assert.throws(() => speichereProjekt(projekt('neu')));
  assert.equal(oeffneStartprojekt(), null);
});
await pruefung('Herzprogramm benötigt keine Simulator-Einstellungen', () => {
  const ws = arbeitsraum();
  assert.ok(Object.values(simulatorEingaben(ws)).every(v => v === false));
  ws.dispose();
});
await pruefung('Sensoren reagieren auf Andocken, Ausschalten, Feldänderung und Entfernen', () => {
  const ws = arbeitsraum({blocks:{blocks:[{type:'codelia_on_start',id:'start'}]}});
  const start = ws.getBlockById('start');
  const anzeige = ws.newBlock('codelia_display_number');
  const sensor = ws.newBlock('codelia_temperature');
  anzeige.getInput('NUM').connection.connect(sensor.outputConnection);
  updateOrphanBlocks(ws);
  assert.equal(simulatorEingaben(ws).temperatur, false);
  start.nextConnection.connect(anzeige.previousConnection);
  updateOrphanBlocks(ws);
  assert.equal(simulatorEingaben(ws).temperatur, true);
  anzeige.setDisabledReason(true, 'test');
  assert.equal(simulatorEingaben(ws).temperatur, false);
  anzeige.setDisabledReason(false, 'test');
  sensor.dispose();
  assert.equal(simulatorEingaben(ws).temperatur, false);
  const scd = ws.newBlock('codelia_scd40');
  anzeige.getInput('NUM').connection.connect(scd.outputConnection);
  scd.setFieldValue('temperatur', 'WERT');
  assert.equal(simulatorEingaben(ws).scdTemperatur, true);
  assert.equal(simulatorEingaben(ws).co2, false);
  scd.setFieldValue('co2','WERT');
  assert.equal(simulatorEingaben(ws).scdTemperatur, false);
  assert.equal(simulatorEingaben(ws).co2, true);
  ws.dispose();
});
await pruefung('Schütteln und Beschleunigungsachsen blenden nur passende Eingaben ein', () => {
  const ws = arbeitsraum(beispielprogramme.find(b => b.id === 'schuettel-test').workspace);
  const e = simulatorEingaben(ws);
  assert.equal(e.schuetteln, true); assert.equal(e.neigungX, false); assert.equal(e.neigungY, false); assert.equal(e.ton,true);
  ws.dispose();
});
await pruefung('Alle Blockgrundfarben erreichen mindestens 4,5:1', () => {
  for (const [name,farbe] of Object.entries(BLOCK_FARBEN)) {
    const rgb = farbe.slice(1).match(/../g).map(h => parseInt(h,16)/255).map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
    const l = rgb.reduce((s,v,i) => s + v*[.2126,.7152,.0722][i],0);
    assert.ok(1.05/(l+.05) >= 4.5, `${name}: ${1.05/(l+.05)}`);
  }
});

// Die Programme werden wirklich ausgeführt: CPython mit einer kleinen
// Calliope-Ausgabeattrappe und derselbe Simulatorcode mit seiner echten Maschine.
// Das prüft Sprachverhalten, ersetzt aber keine MicroPython-/Hardware-Abnahme.
const pythonRunner = `
import json, os, sys, types
# Pixel, Ton, ServoBoard und analoge Pins: Die Attrappen tun nichts und nehmen nur ganze Zahlen (ein Fehler sonst; am Gerät nicht geprüft).
def ganz(wert):
    if type(wert) is not int: raise TypeError('ganze Zahl erwartet')
result=[]
board=types.ModuleType('calliopemini')
# display.scroll nimmt Text und Zahlen; eine Liste ist auf dem Board ein TypeError (wie in scripts/fuzz/ausfuehren.mjs).
def scroll(value):
    if not isinstance(value, (str, int, float)): raise TypeError('scroll: Text oder Zahl erwartet')
    result.append(str(value))
board.display=types.SimpleNamespace(scroll=scroll, on=lambda:None, clear=lambda:None, set_pixel=lambda x, y, hell: (ganz(x), ganz(y)))
board.pin_RGB=None
board.pin_M0_SPEED=board.pin_M1_SPEED=types.SimpleNamespace(write_digital=lambda value:None)
neopixel=types.ModuleType('neopixel')
neopixel.NeoPixel=lambda *args: types.SimpleNamespace(clear=lambda:None, show=lambda:None, fill=lambda c:None)
sys.modules['neopixel']=neopixel
sys.modules['music']=types.SimpleNamespace(pitch=lambda hz, ms: (ganz(hz), ganz(ms)))
sys.modules['servoboard']=types.SimpleNamespace(angle=lambda port, winkel: (ganz(port), ganz(winkel)))
board.pin0=types.SimpleNamespace(write_analog=lambda wert: ganz(wert))
board.sleep=lambda value: None
board.temperature=lambda: 24
# Welche Tasten gedrückt sind, steht in CODELIA_TASTEN ("a", "b", "ab" oder leer). was_pressed gilt einmal und wird beim Abfragen verbraucht.
class Taste:
    def __init__(self, gedrueckt): self.an = gedrueckt; self.seit = gedrueckt
    def is_pressed(self): return self.an
    def was_pressed(self):
        gedrueckt = self.seit
        self.seit = False
        return gedrueckt
tasten=os.environ.get('CODELIA_TASTEN', 'a')
board.button_a=Taste('a' in tasten)
board.button_b=Taste('b' in tasten)
sys.modules['calliopemini']=board
error=None
try: exec(sys.stdin.read(), {})
except Exception as e: error=type(e).__name__
print(json.dumps({'result':result,'error':error}))
`;
const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
const num = n => ({type:'math_number',fields:{NUM:n}});
const inp = b => ({block:b});
const list = (...values) => ({type:'lists_create_with', extraState:{itemCount:values.length},inputs:Object.fromEntries(values.map((v,i)=>['ADD'+i,inp(num(v))]))});
const show = block => ({type:'codelia_display_number',inputs:{NUM:inp(block)}});
function program(...blocks) {
  let chain;
  for (const b of [...blocks].reverse()) chain = {...b,...(chain?{next:{block:chain}}:{})};
  return {blocks:{blocks:[{type:'codelia_on_start',next:{block:chain}}]}};
}
const div = (a, b) => ({type:'math_arithmetic',fields:{OP:'DIVIDE'},inputs:{A:inp(num(a)),B:inp(num(b))}});
const textBlock = t => ({type:'text',fields:{TEXT:t}});
const zeigeText = block => ({type:'codelia_display_text',inputs:{TEXT:inp(block)}});
const zuZahl = t => ({type:'codelia_to_number',inputs:{VALUE:inp(textBlock(t))}});
const listeGet = (liste, index) => ({type:'codelia_list_get',inputs:{LISTE:inp(liste),INDEX:inp(index)}});
function mitVariable(variable, deklaration, ...blocks) {
  let chain;
  for (const b of [...blocks].reverse()) chain = {...b,...(chain?{next:{block:chain}}:{})};
  return {variables:[variable], blocks:{blocks:[{type:'codelia_on_start',
    inputs:{DECLARATIONS:inp(deklaration)}, ...(chain?{next:{block:chain}}:{})}]}};
}
const zaehlProgramm = (von, bis, schritt) => {
  const z = { type: 'codelia_var_number_get', fields: { VAR: { id: 'z1' } } };
  return mitVariable({ name: 'Zahl', id: 'z1', type: 'Zahl' },
    { type: 'codelia_var_number_declare', fields: { VAR: { id: 'z1' } }, inputs: { VALUE: inp(num(0)) } },
    { type: 'codelia_for', fields: { VAR: { id: 'z1' } }, inputs: { VON: inp(num(von)), BIS: inp(num(bis)), SCHRITT: inp(num(schritt)), DO: inp(show(z)) } },
    show(z));
};
// Eigene Funktionen: Definition und Aufrufe stehen im Arbeitsraum nebeneinander.
const aufruf = name => ({ type: 'procedures_callnoreturn', extraState: { name } });
const funktionDef = (name, ...rumpf) => {
  let kette = null;
  for (const b of [...rumpf].reverse()) kette = { ...b, ...(kette ? { next: { block: kette } } : {}) };
  return { type: 'procedures_defnoreturn', x: 400, y: 20, fields: { NAME: name }, inputs: kette ? { STACK: { block: kette } } : {} };
};
const mitFunktionen = (programmJson, ...definitionen) => ({ ...programmJson, blocks: { blocks: [...programmJson.blocks.blocks, ...definitionen] } });
const zaehlerFunktion = mitFunktionen(
  mitVariable({ name: 'Punkte', id: 'pf', type: 'Zahl' },
    { type: 'codelia_var_number_declare', fields: { VAR: { id: 'pf' } }, inputs: { VALUE: inp(num(0)) } },
    aufruf('plus eins'), aufruf('plus eins'), aufruf('plus eins')),
  funktionDef('plus eins',
    { type: 'codelia_var_number_change', fields: { VAR: { id: 'pf' } }, inputs: { DELTA: inp(num(1)) } },
    show({ type: 'codelia_var_number_get', fields: { VAR: { id: 'pf' } } })));
const funktionRuftFunktion = mitFunktionen(
  program(aufruf('Größe zeigen'), aufruf('Größe zeigen')),
  funktionDef('Größe zeigen', show(num(7)), aufruf('Zwei mal')),
  funktionDef('Zwei mal', show(num(8))));
const endlosRekursion = mitFunktionen(program(aufruf('Immer wieder')), funktionDef('Immer wieder', aufruf('Immer wieder')));
// Phase 4 der Roadmap (Simulator gleich Board): Bausteine für Listen aus Text, Vergleiche, Warten und Variablen ohne Wert.
const listText = (...texte) => ({ type: 'lists_create_with', extraState: { itemCount: texte.length }, inputs: Object.fromEntries(texte.map((t, i) => ['ADD' + i, inp(textBlock(t))])) });
const listeLeer = () => ({ type: 'lists_create_empty' });
// Eine Liste als Text: „Text verbinden“ ruft text_von() auf, auf dem Board also str(liste).
const listeAlsText = liste => zeigeText({ type: 'text_join', extraState: { itemCount: 2 }, inputs: { ADD0: inp(liste), ADD1: inp(textBlock('')) } });
const vergleich = (op, a, b) => ({ type: 'logic_compare', fields: { OP: op }, inputs: { A: inp(a), B: inp(b) } });
const wennZeige = (bedingung, zahl = 1) => ({ type: 'controls_if', inputs: { IF0: inp(bedingung), DO0: inp(show(num(zahl))) } });
const warteMit = block => ({ type: 'codelia_wait', inputs: { TIME: inp(block) } });
const restVon = (a, b) => ({ type: 'math_modulo', inputs: { DIVIDEND: inp(num(a)), DIVISOR: inp(num(b)) } });
const runde = (art, x) => ({ type: 'math_round', fields: { OP: art }, inputs: { NUM: inp(num(x)) } });
const tasteBlock = (taste, modus = 'is_pressed') => ({ type: 'codelia_button_pressed', fields: { BUTTON: taste, MODE: modus } });
// Ein Listenelement hat keinen festen Typ und passt deshalb auch in Eingänge für Zahlen, Text und Bedingungen.
const ersterVon = block => listeGet({ type: 'lists_create_with', extraState: { itemCount: 1 }, inputs: { ADD0: inp(block) } }, num(0));
const wahrBlock = () => ({ type: 'logic_boolean', fields: { BOOL: 'TRUE' } });
const ohneWert = () => ({ type: 'codelia_var_number_get', fields: { VAR: { id: 'va' } } });
const mitLeererVariable = (...blocks) => mitVariable({ name: 'a', id: 'va', type: 'Zahl' },
  { type: 'codelia_var_number_declare', fields: { VAR: { id: 'va' } }, inputs: { VALUE: inp(ohneWert()) } }, ...blocks);
// Eine Listenvariable ohne Wert: Ihr Startwert liest sich selbst, bevor sie belegt ist (das Board hat dort None).
const listeOhneWert = () => ({ type: 'codelia_var_list_get', fields: { VAR: { id: 'vl' } } });
const mitLeererListe = (...blocks) => mitVariable({ name: 'L', id: 'vl', type: 'Liste' },
  { type: 'codelia_list_declare', fields: { VAR: { id: 'vl' } }, inputs: { VALUE: inp(listeOhneWert()) } }, ...blocks);
const zufallBlock = (von, bis) => ({ type: 'math_random_int', inputs: { FROM: inp(von), TO: inp(bis) } });
const ersterText = t => listeGet(listText(t), num(0));
const pixelBlock = (x, y) => ({ type: 'codelia_set_pixel', fields: { STATUS: 'AN' }, inputs: { X: inp(x), Y: inp(y) } });
const tonBlock = (hz, ms) => ({ type: 'codelia_tone', inputs: { FREQUENZ: inp(hz), DAUER: inp(ms) } });
const servoBlock = winkel => ({ type: 'codelia_servoboard_winkel', fields: { PORT: '15' }, inputs: { WINKEL: inp(winkel) } });
const pinAnalogBlock = wert => ({ type: 'codelia_pin_write_analog', fields: { PIN: '0' }, inputs: { WERT: inp(wert) } });
// Feste Erwartungen: Beide Seiten müssen nicht nur übereinstimmen, sondern das Richtige zeigen.
const ERWARTET = {
  'Rundung genau auf halber Stelle: 1/32': ['0.0312'], 'Rundung genau auf halber Stelle: 3/32': ['0.0938'],
  'Rundung genau auf halber Stelle: 5/32': ['0.1562'], 'Rundung genau auf halber Stelle, negativ': ['-0.0312'], 'Rundung genau auf halber Stelle, negativ: 3/32': ['-0.0938'],
  'Zahl aus Text mit Unterstrich': ['1000'],
  'Text aus Liste mit Apostroph': [String.raw`["it's", 'a\\b', 'x']`], 'Text aus Liste mit beiden Anführungszeichen': [String.raw`['it\'s "q"']`],
  'Listen vergleichen: leer gleich leer': ['1'], 'Listen vergleichen: gleicher Inhalt': ['1'], 'Listen vergleichen: verschieden': ['1'],
  'Listen ordnen nach Zahlen, nicht nach Text': [], 'Listen ordnen: Zahl für Zahl': ['1'],
  'Zahl gleich Text ist falsch': [], 'Wahrheitswert gleich Zahl': ['1'],
  'Wartezeit aus Zahltext einer Liste': ['5'], 'Wiederholung mit Zahltext': ['7', '7', '7'],
  'Variable ohne Wert anzeigen': ['None'],
  'Taste A+B: nur A gedrückt': [], 'Taste B allein': [], 'Taste A allein': ['1'],
  'Rest: 7 durch 2': ['1'], 'Rest: negative Zahl wie in Python': ['2'], 'Rest: Kommazahl': ['1.5'], 'Rest: ohne Rest': ['0'],
  'Runden: halbe Zahlen aufwärts': ['3'], 'Runden: 3.5': ['4'], 'Runden: 2.4': ['2'], 'Runden: negative halbe Zahl vom Nullpunkt weg': ['-3'],
  'Runden: negativ 2.4': ['-2'], 'Aufrunden: 2.1': ['3'], 'Aufrunden: negativ': ['-2'], 'Abrunden: 2.9': ['2'], 'Abrunden: negativ': ['-3'],
  'Runden: ganze Zahl bleibt': ['5'],
  'Zahl aus Text mit einer Zahl aus der Liste': ['7'], 'Zahl aus Text mit einer Kommazahl aus der Liste': ['2'],
  'Division ohne .0': ['3'], 'Division mit Rest': ['3.5'], 'Drittel auf vier Stellen': ['0.3333'],
  'Text mit Kommazahl': ['Wert: 3'], 'Text aus Zahl': ['2.5'], 'Zahl aus Text': ['42'], 'Kommazahl aus Text': ['7'],
  'Zählschleife aufwärts': ['1', '2', '3', '4', '4'], 'Zählschleife abwärts mit Schritt': ['10', '7', '4', '1', '1'],
  'Zählschleife mit Kommazahlen': ['1', '2', '3', '4', '4'], 'Zählschleife mit Start gleich Ende': ['5', '5'],
  'Funktion ändert eine Variable': ['1', '2', '3'], 'Funktion ruft Funktion auf': ['7', '8', '7', '8'],
  'Listenindex mit Kommazahl': ['8'], 'Wiederholung mit Kommazahl': ['7', '7'], 'Wahrheitswert-Variable': ['9'],
  'Zufall: beide Grenzen nach int() gleich': ['4'], 'Zufall: Grenzen aus Divisionen': ['4'], 'Zufall: Grenzen als Zahltext': ['3'],
  'Zufall: vertauschte Grenzen liegen dazwischen': ['1', '1'], 'Zufall: vertauschte Kommazahlen liegen dazwischen': ['1', '1'],
  'Pixel: Zahltext aus einer Liste': ['1'], 'Pixel: Kommazahl wird abgeschnitten': ['1'],
  'Ton: Zahltext aus einer Liste': ['1'], 'Servo: Zahltext aus einer Liste': ['1'], 'Servo: Kommazahl wird abgeschnitten': ['1'],
  'Pin analog: Zahltext aus einer Liste': ['1'], 'Pin analog: Kommazahl wird abgeschnitten': ['1'],
  'Listenposition: Zahltext aus einer Liste': ['8'],
  'Liste ohne Wert: „ist leer“ läuft weiter': ['1'],
  'Liste mit leerem Feld: Zahlen': ['[0, 7, 0]'], 'Liste mit leerem Feld: Text': ["['ja', '', '']"], 'Liste mit leerem Feld: Zahl und Text': ["[1, 'a', '']"],
  'Liste mit leerem Feld: Element ohne bekannten Typ': ["['x', 0]"],
  'Rest: Wahrheitswert zählt als 1': ['1'], 'Runden: Wahrheitswert zählt als 1': ['1'],
  'Aufrunden: Wahrheitswert zählt als 1': ['1'], 'Abrunden: Wahrheitswert zählt als 1': ['1'],
  'Taste A+B: beide gedrückt': ['1'], 'Taste A+B: nur B gedrückt': [], 'Taste A+B: weder A noch B gedrückt': [],
  'Taste A+B: wurde gedrückt, beide': ['1'], 'Taste A+B: wurde gedrückt, nur B': [], 'Taste A+B: wurde gedrückt, als Text': ['Wert: True'],
  'Taste A+B: wurde gedrückt verbraucht auch B, wenn A fehlt': [], 'Taste A+B: wurde gedrückt verbraucht auch A, wenn B fehlt': [],
};
// Die Art jedes Fehlerfalls: Klasse des Fehlers in CPython (MicroPython kann abweichen, am Gerät nicht geprüft) und ein Kernsatz der
// deutschen Meldung im Simulator. Beide Seiten brechen nicht nur ab, sie brechen aus demselben Grund ab. Fehlt ein Fall hier, scheitert er.
const KEINE_ZAHL = ['ValueError', /ist keine Zahl/];
const KEINE_GANZE_ZAHL = ['ValueError', /ist keine ganze Zahl/];
const DURCH_NULL = ['ZeroDivisionError', /Durch 0/];
const AUSSERHALB = ['IndexError', /außerhalb der Liste/];
const OHNE_WERT = ['TypeError', /noch keinen Wert/];
const NAN_UNENDLICH = /„nan“ und „unendlich“ gehen nicht/;
const FEHLERARTEN = {
  'Funktion ruft sich endlos selbst auf': ['RecursionError', /immer wieder selbst auf/],
  'Ungültiger Text als Zahl': KEINE_ZAHL,
  'Division durch null': DURCH_NULL, 'Rest durch null ist ein Fehler': DURCH_NULL,
  'Listenende überschritten': AUSSERHALB, 'Ungültigen Listenplatz setzen': AUSSERHALB, 'Ungültigen Listenplatz löschen': AUSSERHALB,
  'Leere Liste lesen': ['IndexError', /Die Liste ist leer/],
  'Zahl mit Text ordnen ist ein Fehler': ['TypeError', /der Größe nach vergleichen/],
  'Wartezeit „nan“ ist ein Fehler': ['ValueError', NAN_UNENDLICH],
  'Wartezeit „inf“ ist ein Fehler': ['OverflowError', NAN_UNENDLICH],
  'Wartezeit aus leerem Text einer Liste ist ein Fehler': KEINE_GANZE_ZAHL,
  'Variable ohne Wert beim Warten': OHNE_WERT, 'Variable ohne Wert in einer Rechnung': OHNE_WERT, 'Variable ohne Wert im Vergleich': OHNE_WERT,
  'Zufall: „abc“ als untere Grenze ist ein Fehler': KEINE_GANZE_ZAHL, 'Zufall: „1.5“ als obere Grenze ist ein Fehler': KEINE_GANZE_ZAHL,
  'Zufall: Variable ohne Wert als Grenze ist ein Fehler': OHNE_WERT,
  'Pixel: „1.5“ aus einer Liste ist ein Fehler': KEINE_GANZE_ZAHL, 'Pixel: „0x1“ aus einer Liste ist ein Fehler': KEINE_GANZE_ZAHL,
  'Pixel: leerer Text aus einer Liste ist ein Fehler': KEINE_GANZE_ZAHL, 'Pixel: „1e0“ aus einer Liste ist ein Fehler': KEINE_GANZE_ZAHL,
  'Pixel: Variable ohne Wert ist ein Fehler': OHNE_WERT,
  'Ton: „1.5“ aus einer Liste als Tonhöhe ist ein Fehler': KEINE_GANZE_ZAHL, 'Ton: leerer Text aus einer Liste als Tonhöhe ist ein Fehler': KEINE_GANZE_ZAHL,
  'Ton: „1.5“ aus einer Liste als Dauer ist ein Fehler': KEINE_GANZE_ZAHL,
  'Servo: „1.5“ aus einer Liste ist ein Fehler': KEINE_GANZE_ZAHL, 'Servo: „0x1“ aus einer Liste ist ein Fehler': KEINE_GANZE_ZAHL,
  'Pin analog: „1.5“ aus einer Liste ist ein Fehler': KEINE_GANZE_ZAHL, 'Pin analog: „1e0“ aus einer Liste ist ein Fehler': KEINE_GANZE_ZAHL,
  'Listenposition: „1.5“ aus einer Liste ist ein Fehler': KEINE_GANZE_ZAHL, 'Listenposition: leerer Text aus einer Liste ist ein Fehler': KEINE_GANZE_ZAHL,
  'Liste ohne Wert: Länge ist ein Fehler': OHNE_WERT, 'Liste ohne Wert: anhängen ist ein Fehler': ['AttributeError', /noch keinen Wert/],
  'Liste ohne Wert: eine Position lesen ist ein Fehler': OHNE_WERT, 'Liste ohne Wert: eine Position setzen ist ein Fehler': OHNE_WERT,
  'Liste ohne Wert: eine Position entfernen ist ein Fehler': ['AttributeError', /noch keinen Wert/],
  'Zeige Text mit einer Liste ist ein Fehler': ['TypeError', /lässt sich nicht als Text anzeigen/],
  'Länge einer Zahl aus einer Liste ist ein Fehler': ['TypeError', /braucht eine Liste/],
  'Wartezeit aus einer Liste ist ein Fehler': ['TypeError', /Hier wird eine Zahl gebraucht\.$/],
  'Rest: Variable ohne Wert ist ein Fehler': OHNE_WERT, 'Runden: Variable ohne Wert ist ein Fehler': OHNE_WERT,
  'Rest: Text aus einer Liste ist ein Fehler': ['TypeError', /Für den Rest wird eine Zahl benötigt/],
  'Runden: Text aus einer Liste ist ein Fehler': ['TypeError', /Zum Runden wird eine Zahl benötigt/],
  'Runden: „inf“ ist ein Fehler': ['OverflowError', /lassen sich nicht runden/], 'Runden: „nan“ ist ein Fehler': ['ValueError', /lassen sich nicht runden/],
  'Wiederholung mit Text „1.5“ ist ein Fehler': KEINE_GANZE_ZAHL, 'Zählschleife mit Text „1.5“ ist ein Fehler': KEINE_GANZE_ZAHL,
};
const runtimeCases = [
  ['Funktion ändert eine Variable', zaehlerFunktion],
  ['Funktion ruft Funktion auf', funktionRuftFunktion],
  ['Funktion ruft sich endlos selbst auf', endlosRekursion],
  ['Zählschleife aufwärts', zaehlProgramm(1, 4, 1)],
  ['Zählschleife abwärts mit Schritt', zaehlProgramm(10, 1, 3)],
  ['Zählschleife mit Kommazahlen', zaehlProgramm(1.9, 4.2, 1)],
  ['Zählschleife mit Start gleich Ende', zaehlProgramm(5, 5, 1)],
  ['Division ohne .0', program(show(div(6,2)))],
  ['Division mit Rest', program(show(div(7,2)))],
  ['Drittel auf vier Stellen', program(show(div(1,3)))],
  ['Text mit Kommazahl', program(zeigeText({type:'text_join',extraState:{itemCount:2},inputs:{ADD0:inp(textBlock('Wert: ')),ADD1:inp(div(6,2))}}))],
  ['Text aus Zahl', program(zeigeText({type:'codelia_to_text',inputs:{VALUE:inp(div(5,2))}}))],
  ['Zahl aus Text', program(show({type:'math_arithmetic',fields:{OP:'ADD'},inputs:{A:inp(zuZahl('41')),B:inp(num(1))}}))],
  ['Kommazahl aus Text', program(show({type:'math_arithmetic',fields:{OP:'MULTIPLY'},inputs:{A:inp(zuZahl('3.5')),B:inp(num(2))}}))],
  ['Ungültiger Text als Zahl', program(show(zuZahl('abc')))],
  ['Listenindex mit Kommazahl', program(show(listeGet(list(3,8), div(3,2))))],
  ['Wiederholung mit Kommazahl', program({type:'controls_repeat_ext',inputs:{TIMES:inp(div(5,2)),DO:inp(show(num(7)))}})],
  ['Wahrheitswert-Variable', mitVariable({name:'Fertig',id:'b1',type:'Wahrheitswert'},
    {type:'codelia_var_bool_declare',fields:{VAR:{id:'b1'}},inputs:{VALUE:inp({type:'logic_boolean',fields:{BOOL:'TRUE'}})}},
    {type:'controls_if',inputs:{IF0:inp({type:'codelia_var_bool_get',fields:{VAR:{id:'b1'}}}),DO0:inp(show(num(9)))}})],
  ['Farb-Variable', mitVariable({name:'Farbe',id:'f1',type:'Farbe'},
    {type:'codelia_var_colour_declare',fields:{VAR:{id:'f1'}},inputs:{VALUE:inp({type:'colour_picker',fields:{COLOUR:'#00ff00'}})}},
    {type:'codelia_rgb_all',inputs:{FARBE:inp({type:'codelia_var_colour_get',fields:{VAR:{id:'f1'}}})}}, show(num(1)))],
  ['Rechnen', program(show({type:'math_arithmetic',fields:{OP:'MULTIPLY'},inputs:{A:inp(num(6)),B:inp(num(7))}}))],
  ['Division durch null', program(show({type:'math_arithmetic',fields:{OP:'DIVIDE'},inputs:{A:inp(num(3)),B:inp(num(0))}}))],
  ['Listenwert', program(show({type:'codelia_list_get',inputs:{LISTE:inp(list(3,8)),INDEX:inp(num(1))}}))],
  ['Negativer Listenindex', program(show({type:'codelia_list_get',inputs:{LISTE:inp(list(3,8)),INDEX:inp(num(-1))}}))],
  ['Listenende überschritten', program(show({type:'codelia_list_get',inputs:{LISTE:inp(list(3,8)),INDEX:inp(num(2))}}))],
  ['Leere Liste lesen', program(show({type:'codelia_list_get',inputs:{LISTE:inp({type:'lists_create_empty'}),INDEX:inp(num(0))}}))],
  ['Ungültigen Listenplatz setzen', program({type:'codelia_list_set',inputs:{LISTE:inp(list(3)),INDEX:inp(num(3)),WERT:inp(num(8))}})],
  ['Ungültigen Listenplatz löschen', program({type:'codelia_list_remove',inputs:{LISTE:inp(list(3)),INDEX:inp(num(3))}})],
  ['Wiederholung', program({type:'controls_repeat_ext',inputs:{TIMES:inp(num(3)),DO:inp(show(num(7)))}})],
  ['Temperatur lesen', program(show({type:'codelia_temperature'}))],
  ['Bedingung und Taste', program({type:'controls_if',inputs:{IF0:inp({type:'codelia_button_pressed',fields:{BUTTON:'a',MODE:'is_pressed'}}),DO0:inp(show(num(9)))}})],
  ['Text aus Wahrheitswert', program({type:'codelia_display_text',inputs:{TEXT:inp({type:'text_join',extraState:{itemCount:2},inputs:{ADD0:inp({type:'text',fields:{TEXT:'Wert: '}}),ADD1:inp({type:'logic_boolean',fields:{BOOL:'TRUE'}})}})}})],
  // Phase 4: Rundung, Zahl aus Text, Listen als Text, Vergleiche, Warten und Variablen ohne Wert.
  ['Rundung genau auf halber Stelle: 1/32', program(show(div(1, 32)))],
  ['Rundung genau auf halber Stelle: 3/32', program(show(div(3, 32)))],
  ['Rundung genau auf halber Stelle: 5/32', program(show(div(5, 32)))],
  ['Rundung genau auf halber Stelle, negativ', program(show(div(-1, 32)))],
  ['Rundung genau auf halber Stelle, negativ: 3/32', program(show(div(-3, 32)))],
  ['Zahl aus Text mit Unterstrich', program(show(zuZahl('1_000')))],
  ['Text aus Liste mit Apostroph', program(listeAlsText(listText("it's", 'a\\b', 'x')))],
  ['Text aus Liste mit beiden Anführungszeichen', program(listeAlsText(listText('it\'s "q"')))],
  ['Listen vergleichen: leer gleich leer', program(wennZeige(vergleich('EQ', listeLeer(), listeLeer())))],
  ['Listen vergleichen: gleicher Inhalt', program(wennZeige(vergleich('EQ', list(1, 2), list(1, 2))))],
  ['Listen vergleichen: verschieden', program(wennZeige(vergleich('NEQ', list(1, 2), list(1, 3))))],
  ['Listen ordnen nach Zahlen, nicht nach Text', program(wennZeige(vergleich('LT', list(10), list(9))))],
  ['Listen ordnen: Zahl für Zahl', program(wennZeige(vergleich('LT', list(1, 2), list(1, 3))))],
  ['Zahl mit Text ordnen ist ein Fehler', program(wennZeige(vergleich('LT', num(1), textBlock('a'))))],
  ['Zahl gleich Text ist falsch', program(wennZeige(vergleich('EQ', num(1), textBlock('1'))))],
  ['Wahrheitswert gleich Zahl', program(wennZeige(vergleich('EQ', { type: 'logic_boolean', fields: { BOOL: 'TRUE' } }, num(1))))],
  ['Wartezeit „nan“ ist ein Fehler', program(warteMit(zuZahl('nan')), show(num(1)))],
  ['Wartezeit „inf“ ist ein Fehler', program(warteMit(zuZahl('inf')), show(num(1)))],
  ['Wartezeit aus leerem Text einer Liste ist ein Fehler', program(warteMit(listeGet(listText(''), num(0))), show(num(1)))],
  ['Wartezeit aus Zahltext einer Liste', program(warteMit(listeGet(listText('12'), num(0))), show(num(5)))],
  ['Wiederholung mit Zahltext', program({ type: 'controls_repeat_ext', inputs: { TIMES: inp(listeGet(listText('3'), num(0))), DO: inp(show(num(7))) } })],
  ['Variable ohne Wert beim Warten', mitLeererVariable(warteMit(ohneWert()), show(num(1)))],
  ['Variable ohne Wert in einer Rechnung', mitLeererVariable(show({ type: 'math_arithmetic', fields: { OP: 'ADD' }, inputs: { A: inp(ohneWert()), B: inp(num(1)) } }))],
  ['Variable ohne Wert im Vergleich', mitLeererVariable(wennZeige(vergleich('LT', ohneWert(), num(1))))],
  ['Variable ohne Wert anzeigen', mitLeererVariable(show(ohneWert()))],
  // Phase 5: Taste A+B (beide zugleich) — in diesen Läufen ist nur A gedrückt, B nicht.
  ['Taste A allein', program(wennZeige(tasteBlock('a')))],
  ['Taste B allein', program(wennZeige(tasteBlock('b')))],
  ['Taste A+B: nur A gedrückt', program(wennZeige(tasteBlock('ab')))],
  ['Taste A+B: wurde gedrückt, nur A', program(wennZeige(tasteBlock('ab', 'was_pressed')))],
  // Taste A+B mit allen Zuständen beider Tasten (drittes Element: welche Tasten gedrückt sind, im Python-Lauf wie im Simulator).
  ['Taste A+B: beide gedrückt', program(wennZeige(tasteBlock('ab'))), 'ab'],
  ['Taste A+B: nur B gedrückt', program(wennZeige(tasteBlock('ab'))), 'b'],
  ['Taste A+B: weder A noch B gedrückt', program(wennZeige(tasteBlock('ab'))), ''],
  ['Taste A+B: wurde gedrückt, beide', program(wennZeige(tasteBlock('ab', 'was_pressed'))), 'ab'],
  ['Taste A+B: wurde gedrückt, nur B', program(wennZeige(tasteBlock('ab', 'was_pressed'))), 'b'],
  ['Taste A+B: wurde gedrückt, als Text', program(zeigeText({ type: 'text_join', extraState: { itemCount: 2 }, inputs: { ADD0: inp(textBlock('Wert: ')), ADD1: inp(tasteBlock('ab', 'was_pressed')) } })), 'ab'],
  // Ein Kurzschluss (and statt &) ließe die zweite Taste ungefragt: Ihr „wurde gedrückt“ bliebe für das nächste „wenn“ stehen.
  ['Taste A+B: wurde gedrückt verbraucht auch B, wenn A fehlt', program(wennZeige(tasteBlock('ab', 'was_pressed'), 1), wennZeige(tasteBlock('b', 'was_pressed'), 2)), 'b'],
  ['Taste A+B: wurde gedrückt verbraucht auch A, wenn B fehlt', program(wennZeige(tasteBlock('ab', 'was_pressed'), 1), wennZeige(tasteBlock('a', 'was_pressed'), 2)), 'a'],
  // Rest, Runden, „zeige Text“ und Schleifen bekommen über ein Listenelement Werte, die der Zahleneingang nicht vorsieht.
  ['Rest: Wahrheitswert zählt als 1', program(show({ type: 'math_modulo', inputs: { DIVIDEND: inp(ersterVon(wahrBlock())), DIVISOR: inp(num(2)) } }))],
  ['Runden: Wahrheitswert zählt als 1', program(show({ type: 'math_round', fields: { OP: 'ROUND' }, inputs: { NUM: inp(ersterVon(wahrBlock())) } }))],
  ['Aufrunden: Wahrheitswert zählt als 1', program(show({ type: 'math_round', fields: { OP: 'ROUNDUP' }, inputs: { NUM: inp(ersterVon(wahrBlock())) } }))],
  ['Abrunden: Wahrheitswert zählt als 1', program(show({ type: 'math_round', fields: { OP: 'ROUNDDOWN' }, inputs: { NUM: inp(ersterVon(wahrBlock())) } }))],
  ['Zeige Text mit einer Liste ist ein Fehler', program(zeigeText(ersterVon(list(1, 2))), show(num(1)))],
  ['Länge einer Zahl aus einer Liste ist ein Fehler', program(show({ type: 'codelia_list_length', inputs: { LISTE: inp(ersterVon(num(5))) } }))],
  ['Wartezeit aus einer Liste ist ein Fehler', program(warteMit(ersterVon(list(1))), show(num(1)))],
  ['Rest: Variable ohne Wert ist ein Fehler', mitLeererVariable(show({ type: 'math_modulo', inputs: { DIVIDEND: inp(ohneWert()), DIVISOR: inp(num(2)) } }))],
  ['Rest: Text aus einer Liste ist ein Fehler', program(show({ type: 'math_modulo', inputs: { DIVIDEND: inp(ersterText('a')), DIVISOR: inp(num(2)) } }))],
  ['Runden: Variable ohne Wert ist ein Fehler', mitLeererVariable(show({ type: 'math_round', fields: { OP: 'ROUND' }, inputs: { NUM: inp(ohneWert()) } }))],
  ['Runden: Text aus einer Liste ist ein Fehler', program(show({ type: 'math_round', fields: { OP: 'ROUND' }, inputs: { NUM: inp(ersterText('a')) } }))],
  ['Runden: „inf“ ist ein Fehler', program(show({ type: 'math_round', fields: { OP: 'ROUND' }, inputs: { NUM: inp(zuZahl('inf')) } }))],
  ['Runden: „nan“ ist ein Fehler', program(show({ type: 'math_round', fields: { OP: 'ROUND' }, inputs: { NUM: inp(zuZahl('nan')) } }))],
  ['Wiederholung mit Text „1.5“ ist ein Fehler', program({ type: 'controls_repeat_ext', inputs: { TIMES: inp(ersterText('1.5')), DO: inp(show(num(7))) } })],
  ['Zählschleife mit Text „1.5“ ist ein Fehler', mitVariable({ name: 'Zahl', id: 'z1', type: 'Zahl' },
    { type: 'codelia_var_number_declare', fields: { VAR: { id: 'z1' } }, inputs: { VALUE: inp(num(0)) } },
    { type: 'codelia_for', fields: { VAR: { id: 'z1' } }, inputs: { VON: inp(ersterText('1.5')), BIS: inp(num(3)), SCHRITT: inp(num(1)), DO: inp(show(num(7))) } })],
  // Phase 5: „Rest“ und „runden“ (kaufmännisch: 2,5 wird 3, nicht wie Pythons round() 2).
  ['Rest: 7 durch 2', program(show(restVon(7, 2)))],
  ['Rest: negative Zahl wie in Python', program(show(restVon(-7, 3)))],
  ['Rest: Kommazahl', program(show(restVon(5.5, 2)))],
  ['Rest: ohne Rest', program(show(restVon(6, 3)))],
  ['Rest durch null ist ein Fehler', program(show(restVon(5, 0)))],
  ['Runden: halbe Zahlen aufwärts', program(show(runde('ROUND', 2.5)))],
  ['Runden: 3.5', program(show(runde('ROUND', 3.5)))],
  ['Runden: 2.4', program(show(runde('ROUND', 2.4)))],
  ['Runden: negative halbe Zahl vom Nullpunkt weg', program(show(runde('ROUND', -2.5)))],
  ['Runden: negativ 2.4', program(show(runde('ROUND', -2.4)))],
  ['Aufrunden: 2.1', program(show(runde('ROUNDUP', 2.1)))],
  ['Aufrunden: negativ', program(show(runde('ROUNDUP', -2.1)))],
  ['Abrunden: 2.9', program(show(runde('ROUNDDOWN', 2.9)))],
  ['Abrunden: negativ', program(show(runde('ROUNDDOWN', -2.1)))],
  ['Runden: ganze Zahl bleibt', program(show(runde('ROUND', 5)))],
  ['Zahl aus Text mit einer Zahl aus der Liste', program(show({ type: 'codelia_to_number', inputs: { VALUE: inp(listeGet(list(7), num(0))) } }))],
  ['Zahl aus Text mit einer Kommazahl aus der Liste', program(show({ type: 'codelia_to_number', inputs: { VALUE: inp(listeGet(list(2.9), num(0))) } }))],
  // Zufallszahl: Das Ergebnis hängt nur dann nicht vom Zufall ab, wenn beide Grenzen nach int() gleich sind;
  // sonst gilt die Eigenschaft „liegt zwischen den Grenzen“ (zwei Abfragen, jede mit eigenem Wurf).
  ['Zufall: beide Grenzen nach int() gleich', program(show(zufallBlock(num(4), num(4.9))))],
  ['Zufall: Grenzen aus Divisionen', program(show(zufallBlock(div(8, 2), num(4))))],
  ['Zufall: Grenzen als Zahltext', program(show(zufallBlock(ersterText('3'), ersterText('3'))))],
  ['Zufall: vertauschte Grenzen liegen dazwischen', program(
    wennZeige(vergleich('GTE', zufallBlock(num(5), num(3)), num(3))), wennZeige(vergleich('LTE', zufallBlock(num(5), num(3)), num(5))))],
  ['Zufall: vertauschte Kommazahlen liegen dazwischen', program(
    wennZeige(vergleich('GTE', zufallBlock(div(11, 2), num(3.5)), num(3))), wennZeige(vergleich('LTE', zufallBlock(div(11, 2), num(3.5)), num(5))))],
  ['Zufall: „abc“ als untere Grenze ist ein Fehler', program(show(zufallBlock(ersterText('abc'), num(3))))],
  ['Zufall: „1.5“ als obere Grenze ist ein Fehler', program(show(zufallBlock(num(1), ersterText('1.5'))))],
  ['Zufall: Variable ohne Wert als Grenze ist ein Fehler', mitLeererVariable(show(zufallBlock(ohneWert(), num(3))))],
  // Ganze Zahlen in Eingängen: Das Board setzt int() um den Wert; ein Text aus einer Liste muss eine ganze Zahl sein.
  ['Pixel: „1.5“ aus einer Liste ist ein Fehler', program(pixelBlock(ersterText('1.5'), num(0)), show(num(1)))],
  ['Pixel: „0x1“ aus einer Liste ist ein Fehler', program(pixelBlock(num(0), ersterText('0x1')), show(num(1)))],
  ['Pixel: leerer Text aus einer Liste ist ein Fehler', program(pixelBlock(ersterText(''), num(0)), show(num(1)))],
  ['Pixel: „1e0“ aus einer Liste ist ein Fehler', program(pixelBlock(ersterText('1e0'), num(0)), show(num(1)))],
  ['Pixel: Zahltext aus einer Liste', program(pixelBlock(ersterText('2'), ersterText('3')), show(num(1)))],
  ['Pixel: Kommazahl wird abgeschnitten', program(pixelBlock(div(3, 2), num(0)), show(num(1)))],
  ['Pixel: Variable ohne Wert ist ein Fehler', mitLeererVariable(pixelBlock(ohneWert(), num(0)), show(num(1)))],
  ['Ton: „1.5“ aus einer Liste als Tonhöhe ist ein Fehler', program(tonBlock(ersterText('1.5'), num(1)), show(num(1)))],
  ['Ton: leerer Text aus einer Liste als Tonhöhe ist ein Fehler', program(tonBlock(ersterText(''), num(1)), show(num(1)))],
  ['Ton: „1.5“ aus einer Liste als Dauer ist ein Fehler', program(tonBlock(num(440), ersterText('1.5')), show(num(1)))],
  ['Ton: Zahltext aus einer Liste', program(tonBlock(ersterText('440'), ersterText('1')), show(num(1)))],
  ['Servo: „1.5“ aus einer Liste ist ein Fehler', program(servoBlock(ersterText('1.5')), show(num(1)))],
  ['Servo: „0x1“ aus einer Liste ist ein Fehler', program(servoBlock(ersterText('0x1')), show(num(1)))],
  ['Servo: Zahltext aus einer Liste', program(servoBlock(ersterText('90')), show(num(1)))],
  ['Servo: Kommazahl wird abgeschnitten', program(servoBlock(div(181, 2)), show(num(1)))],
  ['Pin analog: „1.5“ aus einer Liste ist ein Fehler', program(pinAnalogBlock(ersterText('1.5')), show(num(1)))],
  ['Pin analog: „1e0“ aus einer Liste ist ein Fehler', program(pinAnalogBlock(ersterText('1e0')), show(num(1)))],
  ['Pin analog: Zahltext aus einer Liste', program(pinAnalogBlock(ersterText('5')), show(num(1)))],
  ['Pin analog: Kommazahl wird abgeschnitten', program(pinAnalogBlock(div(11, 2)), show(num(1)))],
  ['Listenposition: Zahltext aus einer Liste', program(show(listeGet(list(3, 8), ersterText('1'))))],
  ['Listenposition: „1.5“ aus einer Liste ist ein Fehler', program(show(listeGet(list(3, 8), ersterText('1.5'))))],
  ['Listenposition: leerer Text aus einer Liste ist ein Fehler', program(show(listeGet(list(3, 8), ersterText(''))))],
  // Listenvariable ohne Wert: Länge und anhängen brechen auch auf dem Board ab (nur der Simulator sagt es auf Deutsch);
  // „ist leer“ ist dort `not None`, also wahr, und läuft weiter.
  ['Liste ohne Wert: Länge ist ein Fehler', mitLeererListe(show({ type: 'codelia_list_length', inputs: { LISTE: inp(listeOhneWert()) } }))],
  ['Liste ohne Wert: anhängen ist ein Fehler', mitLeererListe({ type: 'codelia_list_append', inputs: { LISTE: inp(listeOhneWert()), WERT: inp(num(1)) } }, show(num(1)))],
  // Lesen, setzen und entfernen laufen über dieselbe Prüfung der Listenposition: Ohne Wert gibt es deutsch einen SimFehler, nie einen TypeError.
  ['Liste ohne Wert: eine Position lesen ist ein Fehler', mitLeererListe(show(listeGet(listeOhneWert(), num(0))))],
  ['Liste ohne Wert: eine Position setzen ist ein Fehler', mitLeererListe({ type: 'codelia_list_set', inputs: { LISTE: inp(listeOhneWert()), INDEX: inp(num(0)), WERT: inp(num(1)) } }, show(num(1)))],
  ['Liste ohne Wert: eine Position entfernen ist ein Fehler', mitLeererListe({ type: 'codelia_list_remove', inputs: { LISTE: inp(listeOhneWert()), INDEX: inp(num(0)) } }, show(num(1)))],
  ['Liste ohne Wert: „ist leer“ läuft weiter', mitLeererListe(wennZeige({ type: 'codelia_list_is_empty', inputs: { LISTE: inp(listeOhneWert()) } }))],
  // Leere Felder in „erzeuge Liste mit“: 0, bei einem Text unter den Nachbarn ein leerer Text (statt None und null).
  ['Liste mit leerem Feld: Zahlen', program(listeAlsText({ type: 'lists_create_with', extraState: { itemCount: 3 }, inputs: { ADD1: inp(num(7)) } }))],
  ['Liste mit leerem Feld: Text', program(listeAlsText({ type: 'lists_create_with', extraState: { itemCount: 3 }, inputs: { ADD0: inp(textBlock('ja')) } }))],
  // Ein Listenelement hat keinen festen Typ: Das leere Feld daneben bleibt bei 0, auch wenn das Element ein Text ist.
  ['Liste mit leerem Feld: Element ohne bekannten Typ', program(listeAlsText({ type: 'lists_create_with', extraState: { itemCount: 2 }, inputs: { ADD0: inp(ersterText('x')) } }))],
  ['Liste mit leerem Feld: Zahl und Text', program(listeAlsText({ type: 'lists_create_with', extraState: { itemCount: 3 }, inputs: { ADD0: inp(num(1)), ADD1: inp(textBlock('a')) } }))],
];
// ---------- Listenfelder ----------
// Diese Prüfungen stehen bewusst vor der Zeile, die requestAnimationFrame für die Maschine stilllegt: Blockly stellt seine
// Ereignisse darüber zu und merkt sich ab dann nie mehr einen Zeitpunkt zum Zustellen; Rückgängig und Wiederholen brauchen sie.
// Ein leeres Feld in „erzeuge Liste mit“ bekommt keinen Platzhalterblock: Die Generatoren setzen 0 oder einen leeren Text ein
// (Text, sobald ein anderes Feld erkennbar Text ist). Das Zahnrad, Rückgängig und Wiederholen laufen dabei über Blocklys
// eigenen Weg, weil im Feld nur echte Blöcke hängen.
const listeLuecken = (anzahl, felder = {}) => ({ type: 'lists_create_with', extraState: { itemCount: anzahl },
  ...(Object.keys(felder).length ? { inputs: Object.fromEntries(Object.entries(felder).map(([i, b]) => ['ADD' + i, inp(b)])) } : {}) });
const textVariable = (wert, ...blocks) => mitVariable({ name: 'Wort', id: 'wt', type: 'Text' },
  { type: 'codelia_var_text_declare', fields: { VAR: { id: 'wt' } }, inputs: { VALUE: inp(textBlock(wert)) } }, ...blocks);
const wortLesen = () => ({ type: 'codelia_var_text_get', fields: { VAR: { id: 'wt' } } });
const ereignisse = () => new Promise((weiter) => setTimeout(weiter, 20));
/** Ein Programm, das die Liste als Text anzeigt: Python und Simulatorcode lassen sich dann am Listentext vergleichen. */
const listenProgramm = (liste) => program(listeAlsText(liste));
/**
 * Das Zahnrad nachgebaut, wie Blocklys MutatorIcon.recomposeSourceBlock es tut (ohne Zeichenfläche): ein Behälter mit einem
 * Eintrag je Feld, jeder Eintrag merkt sich, was an seinem Feld hing ('neu' für ein frisches Feld), dann compose und ein
 * Änderungsereignis „mutation“ in einer Gruppe. Nur mit diesem Ereignis weiß Rückgängig vom Schritt.
 */
async function zahnrad(liste, ordnung) {
  const mini = new Blockly.Workspace();
  try {
    const behaelter = mini.newBlock('lists_create_with_container');
    let letzter = behaelter.getInput('STACK').connection;
    for (const alt of ordnung) {
      const eintrag = mini.newBlock('lists_create_with_item');
      eintrag.valueConnection_ = alt === 'neu' ? undefined : (liste.getInput('ADD' + alt)?.connection.targetConnection ?? null);
      letzter.connect(eintrag.previousConnection);
      letzter = eintrag.nextConnection;
    }
    const vorher = JSON.stringify(liste.saveExtraState());
    Blockly.Events.setGroup(true);
    liste.compose(behaelter);
    Blockly.Events.fire(new Blockly.Events.BlockChange(liste, 'mutation', null, vorher, JSON.stringify(liste.saveExtraState())));
    Blockly.Events.setGroup(false);
  } finally { mini.dispose(); }
  await ereignisse();
}
const listenInhalt = (ws) => {
  const python = generatePython(ws), sim = generateSimJs(ws);
  // Die innerste Liste: Außen stehen noch „Text verbinden“ und seine Klammern.
  // Im Simulatorcode stehen die Kennungen der Blöcke, und die dürfen Klammern enthalten: erst die Zeilen „await m.block(…)“ weg.
  // Die Liste steht als Letztes im Code (davor kann noch die Liste der Variablen für die Anzeige stehen).
  const hole = (code) => code.replace(/await m\.block\("(?:[^"\\]|\\.)*"\);/g, '').match(/\[[^\[\]]*\]/g)?.at(-1);
  const liste = hole(python);
  assert.equal(hole(sim), liste, 'dieselbe Liste in beiden Programmen');
  assert.doesNotMatch(liste, /None|null/, 'weder None noch null in der Liste');
  return liste;
};
const textFeld = (t) => ({ type: 'text', fields: { TEXT: t } });
const drei = (a, b, c) => listenProgramm(listeLuecken(3, { 0: textFeld(a), 1: textFeld(b), 2: textFeld(c) }));

await pruefung('Leeres Feld in „erzeuge Liste mit“: 0 oder leerer Text nach den Nachbarfeldern, in Python und im Simulator ohne None und null', () => {
  const faelle = [
    ['alle Felder leer', listenProgramm(listeLuecken(3)), '[0, 0, 0]'],
    ['nur Zahlen', listenProgramm(listeLuecken(3, { 1: num(7) })), '[0, 7, 0]'],
    ['ein Text unter den Nachbarn', listenProgramm(listeLuecken(3, { 1: textFeld('ja') })), "['', 'ja', '']"],
    ['Zahl und Text gemischt: Text gewinnt', listenProgramm(listeLuecken(3, { 0: num(1), 1: textFeld('a') })), "[1, 'a', '']"],
    ['Text vor dem leeren Feld und danach', listenProgramm(listeLuecken(3, { 0: textFeld('a'), 2: textFeld('b') })), "['a', '', 'b']"],
    ['Textvariable zählt als Text', textVariable('hi', listeAlsText(listeLuecken(2, { 0: wortLesen() }))), "[Wort, '']"],
  ];
  for (const [name, p, soll] of faelle) {
    const ws = arbeitsraum(p);
    try { assert.equal(listenInhalt(ws), soll, name); } finally { ws.dispose(); }
  }
});

await pruefung('Zahnrad: Ein Feld entfernen behält die Werte der übrigen; der entfernte Block bleibt ein echter, loser Block', async () => {
  const faelle = [['das mittlere', [0, 2], "['a', 'c']", 'b'], ['das erste', [1, 2], "['b', 'c']", 'a'], ['das letzte', [0, 1], "['a', 'b']", 'c']];
  for (const [name, ordnung, soll, weg] of faelle) {
    const ws = arbeitsraum(drei('a', 'b', 'c'));
    try {
      const liste = ws.getBlocksByType('lists_create_with')[0];
      await zahnrad(liste, ordnung);
      assert.equal(liste.itemCount_, 2, name);
      assert.equal(listenInhalt(ws), soll, name);
      assert.ok(!ws.getAllBlocks(false).some((b) => b.isShadow()), `${name}: kein Platzhalterblock`);
      const lose = ws.getTopBlocks().filter((b) => b.type === 'text');
      assert.deepEqual(lose.map((b) => b.getFieldValue('TEXT')), [weg], `${name}: der entfernte Text liegt lose im Arbeitsraum`);
    } finally { ws.dispose(); }
  }
});

await pruefung('Zahnrad: Ein neues Feld bleibt leer und ergibt 0 oder einen leeren Text; Rückgängig und Wiederholen bringen Feld und Text zurück', async () => {
  const ws = arbeitsraum(drei('a', 'b', 'c'));
  try {
    const liste = ws.getBlocksByType('lists_create_with')[0];
    const textbloecke = () => ws.getAllBlocks(false).filter((b) => b.type === 'text').length;
    const anfang = textbloecke();
    await ereignisse(); ws.clearUndo();
    await zahnrad(liste, [0, 1, 2, 'neu']);
    assert.equal(liste.itemCount_, 4);
    // Kein assert.equal mit einem Block: Bei einem Fehlschlag würde Node versuchen, den ganzen Arbeitsraum auszugeben.
    assert.ok(!liste.getInputTargetBlock('ADD3'), 'das neue Feld ist leer, es hängt kein Platzhalter darin');
    assert.equal(listenInhalt(ws), "['a', 'b', 'c', '']");
    // Wie ein Kind: einen Textblock in das neue Feld ziehen und beschriften.
    const antwort = ws.newBlock('text');
    liste.getInput('ADD3').connection.connect(antwort.outputConnection);
    antwort.setFieldValue('Bestimmt', 'TEXT');
    await ereignisse();
    assert.equal(listenInhalt(ws), "['a', 'b', 'c', 'Bestimmt']");
    for (let schritt = 0; schritt < 6; schritt++) { ws.undo(false); await ereignisse(); }
    assert.equal(liste.itemCount_, 3, 'zurück bei drei Feldern');
    assert.equal(listenInhalt(ws), "['a', 'b', 'c']");
    assert.equal(textbloecke(), anfang, 'der Textblock des neuen Feldes ist weg');
    for (let schritt = 0; schritt < 6; schritt++) { ws.undo(true); await ereignisse(); }
    assert.equal(liste.itemCount_, 4);
    assert.equal(liste.getInputTargetBlock('ADD3')?.getFieldValue('TEXT'), 'Bestimmt');
    assert.equal(listenInhalt(ws), "['a', 'b', 'c', 'Bestimmt']");
  } finally { ws.dispose(); }
});

await pruefung('Zahnrad: Feld hinzufügen, Rückgängig, Wiederholen ohne Text — das leere Feld wirft nichts und ergibt 0 oder einen leeren Text', async () => {
  for (const [name, p, soll] of [['Zahlen', listenProgramm(listeLuecken(2, { 0: num(4), 1: num(5) })), '[4, 5, 0]'], ['Text', drei('a', 'b', 'c'), "['a', 'b', 'c', '']"]]) {
    const ws = arbeitsraum(p);
    try {
      const liste = ws.getBlocksByType('lists_create_with')[0];
      await ereignisse(); ws.clearUndo();
      await zahnrad(liste, [...Array(liste.itemCount_).keys(), 'neu']);
      assert.equal(listenInhalt(ws), soll, name);
      ws.undo(false); await ereignisse();
      assert.equal(liste.itemCount_, soll === '[4, 5, 0]' ? 2 : 3, `${name}: Rückgängig nimmt das Feld weg`);
      ws.undo(true); await ereignisse();
      assert.equal(listenInhalt(ws), soll, `${name}: Wiederholen legt das Feld leer wieder an`);
    } finally { ws.dispose(); }
  }
});

await pruefung('Listenfelder: loadExtraState (der Weg von Rückgängig, Wiederholen, Laden und Einfügen) lässt das neue Feld leer, ohne Platzhalter und ohne None', () => {
  const ws = arbeitsraum(listenProgramm(listeLuecken(2, { 0: textFeld('ja'), 1: textFeld('nein') })));
  try {
    const liste = ws.getBlocksByType('lists_create_with')[0];
    liste.loadExtraState({ itemCount: 3 });
    assert.ok(!liste.getInputTargetBlock('ADD2'), 'das neue Feld ist leer');
    assert.ok(!ws.getAllBlocks(false).some((b) => b.isShadow()), 'es entsteht kein Platzhalterblock');
    assert.equal(listenInhalt(ws), "['ja', 'nein', '']");
    liste.loadExtraState({ itemCount: 1 });
    assert.equal(listenInhalt(ws), "['ja']");
  } finally { ws.dispose(); }
});

await pruefung('Listenfelder: Das Öffnen des Zahnrads ändert einen Block mit leerem Feld in der Mitte nicht', async () => {
  const ws = arbeitsraum(listenProgramm(listeLuecken(3, { 0: textFeld('a'), 2: textFeld('c') })));
  try {
    const liste = ws.getBlocksByType('lists_create_with')[0];
    const vorher = JSON.stringify(Blockly.serialization.workspaces.save(ws));
    await zahnrad(liste, [0, 1, 2]);
    assert.equal(JSON.stringify(Blockly.serialization.workspaces.save(ws)), vorher);
    assert.ok(!liste.getInputTargetBlock('ADD1'), 'das leere Feld bleibt leer');
  } finally { ws.dispose(); }
});

await pruefung('Gespeicherte Projekte mit Platzhaltern in Listenfeldern laden weiter und ergeben dieselbe Liste', () => {
  const alt = { type: 'lists_create_with', extraState: { itemCount: 3 }, inputs: {
    ADD0: { shadow: textFeld('x') }, ADD1: { block: textFeld('y') }, ADD2: { shadow: textFeld('') } } };
  const ws = arbeitsraum(listenProgramm(alt));
  try {
    assert.equal(listenInhalt(ws), "['x', 'y', '']");
    assert.ok(ws.getBlocksByType('lists_create_with')[0].getInputTargetBlock('ADD0').isShadow());
  } finally { ws.dispose(); }
});

await pruefung('Lernreihe: Die Liste in Programm 9 („Orakel“) besteht aus echten Blöcken, nicht aus Platzhaltern', () => {
  const orakel = lernreihe.find((p) => p.name === 'Orakel');
  assert.ok(orakel, 'Programm „Orakel“');
  const ws = arbeitsraum(orakel.workspace);
  try {
    const listen = ws.getBlocksByType('lists_create_with');
    assert.ok(listen.length >= 1);
    assert.ok(listen.every((l) => l.getChildren(false).length === l.itemCount_ && l.getChildren(false).every((k) => !k.isShadow())), 'jedes Feld belegt, nichts davon ein Platzhalter');
  } finally { ws.dispose(); }
});
globalThis.window = {clearTimeout, setTimeout};
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
for (const [name, p, tasten = 'a'] of runtimeCases) {
  await pruefung(`Python und Simulator: ${name}`, async () => {
    const ws = arbeitsraum(p);
    const python = JSON.parse(execFileSync('python3',['-c',pythonRunner],{input:generatePython(ws),encoding:'utf8',timeout:5000,env:{...process.env,CODELIA_TASTEN:tasten}}));
    const m = new Maschine();
    const result = [];
    m.laufschrift = async value => {result.push(String(value));};
    m.atme = async () => {};
    m.taster.a = tasten.includes('a');
    m.taster.b = tasten.includes('b');
    let error = null;
    m.zuruecksetzen(); // wie beim echten Start: erst jetzt gilt das Programm als laufend
    try { await new AsyncFunction('m',generateSimJs(ws))(m); } catch(e) { error=e; }
    assert.deepEqual(result, python.result);
    if (ERWARTET[name]) assert.deepEqual(python.result, ERWARTET[name]);
    assert.equal(!!error, !!python.error);
    if (error) {
      assert.ok(error instanceof SimFehler, String(error));
      const art = FEHLERARTEN[name];
      assert.ok(art, 'Fehlerfall ohne Eintrag in FEHLERARTEN');
      assert.equal(python.error, art[0], 'Fehlerklasse in Python');
      assert.match(error.message, art[1], 'Meldung im Simulator');
    }
    m.ausFunknetzEntfernen(); ws.dispose();
  });
}
await pruefung('Projektablage ist austauschbar und verhält sich wie die lokale', () => {
  const daten = new Map(); let aktuell = null;
  setzeProjektSpeicher({
    ids: () => [...daten.keys()], lies: id => daten.get(id) ?? null, schreibe: (id, roh) => daten.set(id, roh),
    entferne: id => daten.delete(id), leseAktuell: () => aktuell, schreibeAktuell: id => { aktuell = id; },
    leseAltbestand: () => null, entferneAltbestand: () => {},
  });
  try {
    speichereProjekt(projekt('ablage-1'));
    assert.deepEqual(listeProjekte().map(p => p.id), ['ablage-1']);
    assert.equal(ladeProjekt('ablage-1')?.name, 'ablage-1');
    assert.equal(oeffneStartprojekt()?.id, 'ablage-1');
  } finally { setzeProjektSpeicher(); }
});
await pruefung('Zwei Fenster überschreiben sich nicht still (Versionsnummer)', () => {
  const daten = new Map(); let aktuell = null;
  setzeProjektSpeicher({
    ids: () => [...daten.keys()], lies: id => daten.get(id) ?? null, schreibe: (id, roh) => daten.set(id, roh),
    entferne: id => daten.delete(id), leseAktuell: () => aktuell, schreibeAktuell: id => { aktuell = id; },
    leseAltbestand: () => null, entferneAltbestand: () => {},
  });
  try {
    const erste = speichereProjekt(projekt('rev-1'));
    assert.equal(erste, 1);
    const zweite = speichereProjekt(projekt('rev-1', defaultProgram, { rev: erste }));
    assert.equal(zweite, 2);
    // Fenster B hat zwischendurch gespeichert; Fenster A kennt nur Stand 2.
    const von_b = speichereProjekt(projekt('rev-1', defaultProgram, { rev: zweite }));
    assert.throws(() => speichereProjekt(projekt('rev-1', defaultProgram, { rev: zweite })), e => e instanceof SpeicherKonflikt && e.grund === 'geaendert');
    assert.equal(speichereProjekt(projekt('rev-1', defaultProgram, { rev: zweite }), { ueberschreiben: true }), von_b + 1);
    // In einem anderen Fenster gelöscht: das Speichern darf es nicht wieder anlegen.
    loescheProjekt('rev-1');
    assert.throws(() => speichereProjekt(projekt('rev-1', defaultProgram, { rev: 4 })), e => e instanceof SpeicherKonflikt && e.grund === 'geloescht');
    assert.equal(listeProjekte().length, 0);
    // Neue und importierte Projekte haben noch keine Nummer und werden nie abgelehnt.
    assert.equal(speichereProjekt(projekt('rev-neu')), 1);
  } finally { setzeProjektSpeicher(); }
});
await pruefung('Migrationen bilden eine lückenlose Kette bis zum aktuellen Format', () => {
  assert.equal(NEUESTE_VERSION, FORMAT_VERSION);
  for (let v = Math.min(...MIGRATIONEN.map(m => m.von)); v < NEUESTE_VERSION; v++) {
    assert.ok(MIGRATIONEN.some(m => m.von === v && m.nach === v + 1), `Migration von ${v} fehlt`);
  }
  assert.equal(migriereAufNeueste({ formatVersion: 3 }).formatVersion, FORMAT_VERSION);
  assert.equal(migriereAufNeueste({ formatVersion: FORMAT_VERSION + 1 }), null);
  assert.equal(migriereAufNeueste({ formatVersion: 1 }), null);
});
await pruefung('Unbekannte Blöcke: Ablehnen mit Zahl, oder gekürzte Kopie ohne Lücke in der Reihe', () => {
  const mitFremden = { blocks: { blocks: [{ type: 'codelia_on_start', next: { block: {
    type: 'zukunftsblock_a', next: { block: { type: 'codelia_display_number', inputs: { NUM: { block: { type: 'zukunftsblock_b' }, shadow: num(5) } } } } } } }] } };
  assert.throws(() => pruefeArbeitsraum(mitFremden), e => e instanceof UnbekannteBloeckeFehler && e.anzahl === 2);
  const gekuerzt = pruefeArbeitsraum(mitFremden, { unbekannteWeglassen: true });
  const ws = arbeitsraum(gekuerzt);
  assert.deepEqual(ws.getAllBlocks(true).map(b => b.type).filter(t => !t.startsWith('math_')), ['codelia_on_start', 'codelia_display_number']);
  assert.equal(entferneUnbekannteBloecke(defaultProgram).anzahl, 0);
  ws.dispose();
});
await pruefung('Unbekannte Blöcke: Bekannte Blöcke in einem unbekannten Block gehen mit verloren und werden gezählt (keine Platzhalter, keine Folgeblöcke)', () => {
  const rechnung = { type: 'math_arithmetic', fields: { OP: 'ADD' }, inputs: { A: { block: num(1) }, B: { shadow: num(2) } } };
  const mitFremdem = (fremd) => ({ blocks: { blocks: [{ type: 'codelia_on_start', next: { block: {
    ...fremd, next: { block: { type: 'codelia_display_clear' } } } } }] } });
  // Drei bekannte Blöcke hängen im Eingang (Anzeige, Rechnung, Zahl); der Platzhalter „2“ und der Folgeblock zählen nicht.
  const fremd = { type: 'zukunftsblock_a', inputs: {
    X: { block: { type: 'codelia_display_number', inputs: { NUM: { block: rechnung } } }, shadow: num(9) },
    Y: { shadow: num(7) },
  } };
  const ergebnis = entferneUnbekannteBloecke(mitFremdem(fremd));
  assert.equal(ergebnis.anzahl, 1, 'anzahl zählt weiter nur die unbekannten Blöcke');
  assert.equal(ergebnis.mitverloren, 3);
  // Der Folgeblock bleibt erhalten und rückt nach.
  const start = ergebnis.workspace.blocks.blocks[0];
  assert.equal(start.next.block.type, 'codelia_display_clear');
  assert.throws(() => pruefeArbeitsraum(mitFremdem(fremd)), e =>
    e instanceof UnbekannteBloeckeFehler && e.anzahl === 1 && e.mitverloren === 3 && /einen Block, den diese Version nicht kennt, dazu 3 bekannte Blöcke darin\./.test(e.message));
  // Ein verschachtelter unbekannter Block: Seine bekannten Kinder zählen mit, er selbst nicht als bekannter Block.
  const tief = { type: 'zukunftsblock_a', inputs: { X: { block: { type: 'zukunftsblock_b', inputs: { Y: { block: { type: 'codelia_display_clear' } } } } } } };
  assert.equal(entferneUnbekannteBloecke(mitFremdem(tief)).mitverloren, 1);
  // Eine Reihe in einem Eingang (zum Beispiel in einem C-Block): Auch die Folgeblöcke darin gehen mit, jeder zählt einmal.
  const reihe = { type: 'zukunftsblock_a', inputs: { DO: { block: {
    type: 'codelia_display_clear', next: { block: { type: 'codelia_display_clear', next: { block: { type: 'codelia_display_clear' } } } } } } } };
  assert.equal(entferneUnbekannteBloecke(mitFremdem(reihe)).mitverloren, 3, 'drei bekannte Blöcke hintereinander in einem Eingang');
  assert.throws(() => pruefeArbeitsraum(mitFremdem(reihe)), e => e.mitverloren === 3 && /dazu 3 bekannte Blöcke darin\./.test(e.message));
  // Ein einzelner mitverlorener Block steht in der Einzahl; ohne Mitverlorene bleibt die Meldung wie bisher.
  const eins = { type: 'zukunftsblock_a', inputs: { X: { block: { type: 'codelia_display_clear' } } } };
  assert.throws(() => pruefeArbeitsraum(mitFremdem(eins)), e => /dazu ein bekannter Block darin\./.test(e.message));
  assert.throws(() => pruefeArbeitsraum(mitFremdem({ type: 'zukunftsblock_a' })), e => e.mitverloren === 0 && e.message === 'Dieses Projekt enthält einen Block, den diese Version nicht kennt.');
});
await pruefung('Unbekannte Blöcke: Der Satz in der Rückfrage trennt Einzahl und Mehrzahl ganz', () => {
  assert.equal(verlustSatz(1, 0), '');
  assert.equal(verlustSatz(1, 1), 'Mit diesem Block geht auch ein bekannter Block verloren, der daran hing.');
  assert.equal(verlustSatz(1, 3), 'Mit diesem Block gehen auch 3 bekannte Blöcke verloren, die daran hingen.');
  assert.equal(verlustSatz(2, 1), 'Mit diesen Blöcken geht auch ein bekannter Block verloren, der daran hing.');
  assert.equal(verlustSatz(2, 4), 'Mit diesen Blöcken gehen auch 4 bekannte Blöcke verloren, die daran hingen.');
});
await pruefung('Sicherung mit unbekannten Blöcken in mehreren Projekten: Die Meldung zählt alle Projekte und alle Blöcke', async () => {
  // Eine Reihe aus n bekannten Blöcken (jeder hängt am vorigen), oder nichts.
  const reihe = (n) => (n === 0 ? undefined : { type: 'codelia_display_clear', ...(n > 1 ? { next: { block: reihe(n - 1) } } : {}) });
  const fremd = (typ, inhalt = 0) => ({ type: typ, ...(inhalt ? { inputs: { X: { block: reihe(inhalt) } } } : {}) });
  const mitFremdem = (id, ...fremde) => projekt(id, { blocks: { blocks: [{ type: 'codelia_on_start', next: { block: fremde.reduceRight((rest, f) => ({ ...f, ...(rest ? { next: { block: rest } } : {}) }), undefined) } }] } });
  const sammlung = (...projekte) => datei({ typ: 'codelia-projektsammlung', formatVersion: FORMAT_VERSION, projekte });
  const heil = projekt('heil');
  // Drei Projekte: B hat einen unbekannten Block mit einem bekannten darin, C zwei ohne Inhalt, D einen mit zwei bekannten darin.
  const b = mitFremdem('b', fremd('zukunft_a', 1));
  const c = mitFremdem('c', fremd('zukunft_b'), fremd('zukunft_c'));
  const d = mitFremdem('d', fremd('zukunft_d', 2));
  await assert.rejects(importiereProjektsammlung(sammlung(heil, b, c, d)), (fehler) => {
    assert.ok(fehler instanceof UnbekannteBloeckeFehler);
    assert.equal(fehler.anzahl, 4, 'alle unbekannten Blöcke aller Projekte');
    assert.equal(fehler.mitverloren, 3, 'alle mitverlorenen Blöcke aller Projekte');
    assert.equal(fehler.message, 'Projekt „b“ und 2 weitere Projekte in der Sicherung: Zusammen enthalten sie 4 Blöcke, die diese Version nicht kennt, dazu 3 bekannte Blöcke darin.');
    return true;
  });
  // Zwei Projekte: „ein weiteres Projekt“, und ohne Mitverlorene fehlt der Zusatz.
  await assert.rejects(importiereProjektsammlung(sammlung(heil, mitFremdem('e', fremd('zukunft_e')), mitFremdem('f', fremd('zukunft_f')))), (fehler) => {
    assert.equal(fehler.message, 'Projekt „e“ und ein weiteres Projekt in der Sicherung: Zusammen enthalten sie 2 Blöcke, die diese Version nicht kennt.');
    return true;
  });
  // Ein Projekt: wie bisher, mit Namen.
  await assert.rejects(importiereProjektsammlung(sammlung(heil, b)), (fehler) =>
    fehler.message === 'Projekt „b“ in der Sicherung: Dieses Projekt enthält einen Block, den diese Version nicht kennt, dazu ein bekannter Block darin.');
  // Mit „ohne diese Blöcke“ kommen alle vier Projekte zurück.
  assert.equal((await importiereProjektsammlung(sammlung(heil, b, c, d), { unbekannteWeglassen: true })).length, 4);
});
await pruefung('Sicherung wiederherstellen: Der Hinweis zur Aufgabenkarte zählt nur Projekte, die neu gespeichert werden', async () => {
  const inhalt = readFileSync(join('tests', 'fixtures', 'sammlungen', 'aufgabe-unlesbar-in-zwei-projekten.codelia-sammlung.json'), 'utf8');
  const lies = async (vorhandene) => {
    const ohneAufgabenkarte = [];
    const gelesen = await importiereProjektsammlung(new File([inhalt], 'x.codelia-sammlung.json'), { hinweise: [], ohneAufgabenkarte });
    const { neu, doppelt } = trenneSchonVorhandene(gelesen, vorhandene);
    return { gelesen, neu, doppelt, ohneKarte: zaehleOhneAufgabenkarte(neu, ohneAufgabenkarte) };
  };
  const erstes = await lies([]);
  assert.equal(erstes.neu.length, 4);
  assert.equal(erstes.ohneKarte, 2);
  // Dieselbe Sicherung noch einmal: nichts wird gespeichert, also fehlt auch keine Karte.
  const zweites = await lies(erstes.neu);
  assert.equal(zweites.neu.length, 0);
  assert.equal(zweites.doppelt.length, 4);
  assert.equal(zweites.ohneKarte, 0);
  // Halb neu: Nur die neuen Projekte zählen (Reihenfolge der Sicherung: Hallo, Karte zu lang, Herz, Karte aus neuerer Fassung).
  const nurOhneKarteDa = await lies([erstes.neu[1], erstes.neu[3]]);
  assert.equal(nurOhneKarteDa.neu.length, 2);
  assert.equal(nurOhneKarteDa.ohneKarte, 0);
  const eineOhneKarteNeu = await lies([erstes.neu[0], erstes.neu[1]]);
  assert.equal(eineOhneKarteNeu.neu.length, 2);
  assert.equal(eineOhneKarteNeu.ohneKarte, 1);
});
await pruefung('Sicherung wiederherstellen: Meldung mit Einzahl und Mehrzahl, ohne Aufgabenkartenhinweis bei null neuen Projekten', () => {
  const m = (neu, doppelt, ohneKarte = 0, uebersprungen = []) => sammlungsMeldung({ neu, doppelt, ohneKarte, uebersprungen });
  assert.deepEqual(m(3, 0), { kind: 'ok', text: '3 Projekte wurden wiederhergestellt.' });
  assert.equal(m(1, 0).text, '1 Projekt wurde wiederhergestellt.');
  assert.equal(m(2, 1).text, '2 Projekte wurden wiederhergestellt, 1 war schon da.');
  assert.equal(m(2, 3).text, '2 Projekte wurden wiederhergestellt, 3 waren schon da.');
  assert.equal(m(0, 4).text, 'Alle 4 Projekte sind schon da, nichts wurde doppelt angelegt.');
  assert.equal(m(0, 1).text, 'Das Projekt ist schon da, nichts wurde doppelt angelegt.');
  assert.equal(m(0, 4).kind, 'ok');
  const karte = m(4, 0, 2);
  assert.equal(karte.kind, 'error');
  assert.match(karte.text, /^4 Projekte wurden wiederhergestellt\. Bei 2 Projekten fehlt die Aufgabenkarte/);
  assert.match(m(2, 0, 1).text, /Bei 1 Projekt fehlt die Aufgabenkarte/);
  const kaputt = m(1, 0, 0, [{ nummer: 2, name: 'Kaputt', grund: 'x' }, { nummer: 3, name: '', grund: 'y' }]);
  assert.equal(kaputt.kind, 'error');
  assert.equal(kaputt.text, '1 Projekt wurde wiederhergestellt. 2 beschädigt und übersprungen: „Kaputt“, Nr. 3.');
});
await pruefung('Stufen: Einsteiger zeigt wenig, Alles zeigt jede Erweiterung, Standard folgt dem Projekt', () => {
  const typen = kasten => { const t = []; (function lauf(w){ if (!w || typeof w !== 'object') return; if (typeof w.type === 'string') t.push(w.type); Object.values(w).forEach(lauf); })(kasten); return t; };
  const standard = typen(baueWerkzeugkasten([], []));
  const einsteiger = typen(baueWerkzeugkasten(['co2'], ['funk'], 'einsteiger'));
  const alles = typen(baueWerkzeugkasten([], [], 'alles'));
  assert.ok(einsteiger.length < 40 && einsteiger.length < standard.length * 0.75, `Einsteiger ${einsteiger.length} gegen Standard ${standard.length}`);
  assert.ok(!einsteiger.includes('codelia_scd40') && !einsteiger.includes('codelia_radio_send'));
  assert.ok(einsteiger.includes('codelia_display_text') && einsteiger.includes('controls_if'));
  for (const typ of ['codelia_scd40', 'codelia_radio_send', 'codelia_servoboard_winkel', 'codelia_pin_read_digital']) assert.ok(alles.includes(typ), typ);
  assert.ok(!standard.includes('codelia_scd40'));
  // „Rest“ und „runden“ gehören in Standard und Alles, nicht in Einsteiger.
  for (const typ of ['math_modulo', 'math_round']) assert.ok(standard.includes(typ) && alles.includes(typ) && !einsteiger.includes(typ), typ);
  const kasten = baueWerkzeugkasten([], [], 'einsteiger');
  assert.ok(kasten.contents.some(k => k.custom === 'CODELIA_VARIABLES'), 'Variablen bleiben in der Stufe Einsteiger');
});
await pruefung('Abstürze des Boards werden auf Deutsch erklärt; unser eigenes Strg-C zählt nicht', () => {
  const trace = (zeilen, fehler) => `Traceback (most recent call last):\r\n${zeilen.map(z => `  File "main.py", line ${z}, in <module>\r\n`).join('')}${fehler}\r\n`;
  const name = findeBoardFehler(trace([12], "NameError: name 'Punkte' isn't defined"));
  assert.match(name.text, /„Punkte“/); assert.equal(name.zeile, 12);
  assert.match(findeBoardFehler(trace([3, 7], 'ZeroDivisionError: divide by zero')).text, /Durch 0/);
  assert.equal(findeBoardFehler(trace([3, 7], 'ZeroDivisionError: divide by zero')).zeile, 7);
  assert.match(findeBoardFehler(trace([1], 'IndexError: list index out of range')).text, /bei 0/);
  assert.match(findeBoardFehler(trace([1], 'MemoryError: memory allocation failed')).text, /Speicher/);
  assert.match(findeBoardFehler(trace([1], 'OSError: [Errno 19] ENODEV')).text, /Sensor/);
  assert.match(findeBoardFehler(trace([1], 'FooBarError: etwas')).text, /FooBarError/);
  assert.equal(findeBoardFehler(trace([], 'KeyboardInterrupt:')), null);
  assert.equal(findeBoardFehler('Hallo\r\n42\r\n'), null);
  // Die Fehlerzeile ist noch unterwegs: erst melden, wenn sie vollständig ist.
  assert.equal(findeBoardFehler('Traceback (most recent call last):\r\n  File "main.py", line 2, in <module>\r\nNameErr'), null);
});
await pruefung('Gib aus: Board schreibt mit print(), Simulator ins Protokoll', async () => {
  const p = program({type:'codelia_print',inputs:{VALUE:inp(div(7,2))}});
  const ws = arbeitsraum(p);
  const python = generatePython(ws);
  assert.match(python, /print\(text_von\(7 \/ 2\)\)/);
  assert.match(python, /def text_von/);
  const m = new Maschine();
  m.zuruecksetzen();
  await new AsyncFunction('m', generateSimJs(ws))(m);
  assert.deepEqual(m.protokoll, ['3.5']);
  m.ausFunknetzEntfernen(); ws.dispose();
});
const aufgabeJson = (zusatz = {}) => ({ typ: 'codelia-aufgabe', formatVersion: 1, id: 'aufg-1', titel: 'Zähler bauen', ziel: 'Du kannst eine Variable ändern.',
  schritte: ['Probiere es aus.', 'Zähle in 5er-Schritten.'], zusatz: 'Zeige bei 10 ein Herz.', workspace: defaultProgram, ...zusatz });
await pruefung('Aufgabendatei: lesen, prüfen und als Projekt mit Aufgabenkarte öffnen', async () => {
  const info = liesAufgabeDatei(aufgabeJson({ stufe: 'einsteiger', kategorien: ['Anzeige', 'Gibtsnicht'], bloecke: ['controls_if', 'kein-typ!'] }));
  assert.equal(info.titel, 'Zähler bauen'); assert.equal(info.schritte.length, 2); assert.equal(info.stufe, 'einsteiger');
  assert.deepEqual(info.kategorien, ['Anzeige']); assert.deepEqual(info.bloecke, ['controls_if']);
  assert.ok(schraenktEin(info) && !schraenktEin(liesAufgabeDatei(aufgabeJson())));
  const projekt = projektAusAufgabe(info);
  assert.equal(projekt.aufgabe.id, 'aufg-1'); assert.equal(projekt.name, 'Zähler bauen'); assert.notEqual(projekt.id, 'aufg-1');
  // Aus einer Aufgabendatei entsteht ein neues Projekt; ein gesichertes Schülerprojekt behält Kennung und Aufgabe.
  const ausDatei = await importiereDatei(datei(aufgabeJson()));
  assert.ok(ausDatei.ausAufgabendatei && ausDatei.projekt.aufgabe);
  const gesichert = await importiereDatei(datei({ ...projekt, id: 'schueler-1' }));
  assert.ok(!gesichert.ausAufgabendatei); assert.equal(gesichert.projekt.id, 'schueler-1');
  assert.equal(gesichert.projekt.aufgabe.titel, 'Zähler bauen'); assert.deepEqual(gesichert.projekt.aufgabe.kategorien, ['Anzeige']);
  // Kaputte Angaben werden verständlich abgelehnt.
  for (const kaputt of [{ titel: '' }, { schritte: 'nein' }, { stufe: 'profi' }, { formatVersion: 2 }, { schritte: Array(21).fill('x') }]) {
    assert.throws(() => liesAufgabeDatei(aufgabeJson(kaputt)), Error);
  }
  assert.throws(() => liesAufgabeDatei({ typ: 'etwas-anderes' }), /keine Codelia-Aufgabe/);
  assert.throws(() => liesAufgabeDatei(aufgabeJson({ workspace: { blocks: { blocks: [{ type: 'gibt_es_nicht' }] } } })), UnbekannteBloeckeFehler);
});
await pruefung('Aufgabendatei: Speichern und wieder Lesen ergibt dieselbe Aufgabe', () => {
  neuerSpeicher();
  const text = aufgabeAlsText({ titel: ' Würfel ', schritte: ['Eins', ' ', 'Zwei'], zusatz: ' Mehr ', kategorien: ['Anzeige', 'Variablen'] }, defaultProgram, { erweiterungen: [], zusatzbereiche: ['funk'] }, 'fest-1');
  const info = liesAufgabeDatei(JSON.parse(text));
  assert.equal(info.id, 'fest-1'); assert.equal(info.titel, 'Würfel'); assert.deepEqual(info.schritte, ['Eins', 'Zwei']); assert.equal(info.zusatz, 'Mehr');
  assert.deepEqual(info.zusatzbereiche, ['funk']);
  const projekt = projektAusAufgabe(info);
  speichereProjekt(projekt);
  assert.equal(findeAufgabenProjekt('fest-1'), projekt.id);
  assert.equal(findeAufgabenProjekt('andere'), null);
  assert.equal(ladeProjekt(projekt.id).aufgabe.titel, 'Würfel');
});
await pruefung('Aufgabendatei: Eine Einschränkung ohne brauchbaren Inhalt wird abgelehnt', () => {
  for (const kaputt of [{ kategorien: ['anzeige'] }, { kategorien: [] }, { kategorien: [], bloecke: [] }, { bloecke: ['kein-typ!'] }]) {
    assert.throws(() => liesAufgabeDatei(aufgabeJson(kaputt)), /Bereiche|Blöcke|keinen einzigen/, JSON.stringify(kaputt));
  }
  // Nur Einzelblöcke ohne ganze Bereiche ist in Ordnung.
  assert.deepEqual(liesAufgabeDatei(aufgabeJson({ kategorien: [], bloecke: ['controls_if'] })).bloecke, ['controls_if']);
});
await pruefung('Aufgabendatei: Der Entwurf wird vor dem Speichern geprüft, damit die Datei lesbar bleibt', () => {
  const ok = { titel: 'T', schritte: ['a'] };
  assert.equal(pruefeEntwurf(ok), null);
  for (const [entwurf, muster] of [
    [{ ...ok, titel: 'x'.repeat(101) }, /Titel ist zu lang/],
    [{ ...ok, schritte: Array(21).fill('s') }, /höchstens 20 Schritte/],
    [{ ...ok, schritte: ['x'.repeat(601)] }, /Schritt 1 ist zu lang/],
    [{ ...ok, zusatz: 'x'.repeat(601) }, /Zusatzaufgabe/],
    [{ ...ok, schritte: [' '] }, /mindestens einen Schritt/],
  ]) assert.match(pruefeEntwurf(entwurf), muster);
  // Das Speichern bricht ab, bevor eine Datei entsteht (hier gäbe es mangels Browser auch keinen Download).
  assert.throws(() => speichereAufgabeAlsDatei({ ...ok, schritte: Array(21).fill('s') }, defaultProgram, { erweiterungen: [], zusatzbereiche: [] }), /höchstens 20/);
});
await pruefung('Aufgabe schränkt den Werkzeugkasten ein: Bereiche, Einzelblöcke, Variablen', () => {
  const namen = k => k.contents.map(c => c.name ?? c.custom);
  const nurAnzeige = baueWerkzeugkasten([], [], 'standard', { kategorien: ['Anzeige', 'Variablen'] });
  assert.deepEqual(namen(nurAnzeige), ['Anzeige', 'Variablen']);
  const einzeln = baueWerkzeugkasten([], [], 'standard', { kategorien: [], bloecke: ['controls_if', 'codelia_wait'] });
  assert.deepEqual(namen(einzeln), ['Kontrolle']);
  assert.deepEqual(einzeln.contents[0].contents.map(b => b.type).sort(), ['codelia_wait', 'controls_if']);
  // Mit Einschränkung gilt die Stufe „Einsteiger“ nicht zusätzlich; Hardware-Reiter hängen an „Erweiterungen“.
  const mitHardware = baueWerkzeugkasten(['co2'], [], 'einsteiger', { kategorien: ['Erweiterungen'] });
  assert.ok(namen(mitHardware).includes('CO₂-Sensor') && namen(mitHardware).includes('Erweiterungen'));
  assert.ok(!namen(baueWerkzeugkasten(['co2'], [], 'standard', { kategorien: ['Anzeige'] })).includes('CO₂-Sensor'));
  assert.ok(namen(baueWerkzeugkasten([], [])).length > 5, 'ohne Einschränkung bleibt alles');
});
// ---------- Die Lernreihe wird wirklich ausgeführt ----------
// Jedes Programm läuft in CPython (mit Attrappe für den Calliope) und im Simulator, mit
// denselben festen Eingaben und derselben Zahl an Schritten. Beide Seiten schreiben ein
// Protokoll aus Anzeige, Warten, Funk und LEDs; die Protokolle müssen übereinstimmen.
const reihenRunner = `
import json, sys, types
class Ende(Exception): pass
cfg = json.loads(sys.stdin.readline())
code = sys.stdin.read()
log = []
ticks = [0]
def tick():
    ticks[0] += 1
    if ticks[0] > cfg['grenze']: raise Ende()
class _Meta(type):
    def __getattr__(cls, n): return 'bild:' + n
class Image(metaclass=_Meta):
    def __init__(self, s): self.s = s
    def __str__(self): return 'muster:' + self.s
def scroll(t): log.append('text:' + str(t)); tick()
def show(b): log.append('zeige:' + str(b))
def clear(): log.append('leer')
def sleep(ms): log.append('warte:' + str(ms)); tick()
display = types.SimpleNamespace(scroll=scroll, show=show, clear=clear, on=lambda: None, off=lambda: None, set_pixel=lambda *a: None, read_light_level=lambda: cfg.get('licht', 10))
class Taste:
    def __init__(self, an): self.an = an
    def is_pressed(self): return self.an
    def was_pressed(self): return self.an
board = types.ModuleType('calliopemini')
board.display = display; board.Image = Image; board.sleep = sleep
board.button_a = Taste(cfg.get('a', False)); board.button_b = Taste(cfg.get('b', False))
board.accelerometer = types.SimpleNamespace(was_gesture=lambda g: True, current_gesture=lambda: 'shake')
board.pin_RGB = None
board.pin_M0_SPEED = board.pin_M1_SPEED = types.SimpleNamespace(write_digital=lambda v: None)
sys.modules['calliopemini'] = board
neo = types.ModuleType('neopixel')
class NeoPixel:
    def __init__(self, *a): pass
    def clear(self): pass
    def show(self): pass
    def fill(self, c): log.append('leds')
    def __setitem__(self, i, c): log.append('leds')
neo.NeoPixel = NeoPixel
sys.modules['neopixel'] = neo
radio = types.ModuleType('radio')
radio.on = lambda: None
radio.config = lambda **k: None
radio.send = lambda s: log.append('funk:' + s)
radio.receive = lambda: None
sys.modules['radio'] = radio
error = None
try: exec(code, {})
except Ende: pass
except Exception as e: error = type(e).__name__ + ': ' + str(e)
print(json.dumps({'log': log, 'error': error}))
`;
class SimEnde extends Error {}
async function simReihenLauf(ws, cfg) {
  const m = new Maschine(); const log = []; let ticks = 0;
  const tick = () => { if (++ticks > cfg.grenze) throw new SimEnde(); };
  m.laufschrift = async t => { log.push('text:' + t); tick(); };
  m.schlafe = async ms => { log.push('warte:' + ms); tick(); };
  m.atme = async () => {};
  m.zeigeBild = n => { log.push('zeige:bild:' + n); };
  m.loeschen = () => { log.push('leer'); };
  m.taste = w => !!cfg[w];
  m.gesteWar = () => true;
  m.lichtstaerke = () => 4;
  m.funkSenden = n => { log.push('funk:' + m.text(n)); };
  m.funkNachrichtVorhanden = () => false;
  m.rgbAlle = () => { log.push('leds'); };
  let fehler = null;
  m.zuruecksetzen();
  try { await new AsyncFunction('m', generateSimJs(ws))(m); } catch (e) { if (!(e instanceof SimEnde)) fehler = e; }
  const stand = m.variablenStand();
  m.ausFunknetzEntfernen();
  return { log, fehler, stand };
}
const REIHEN_LAUF = {
  'reihe-01-hallo': { grenze: 5, erwartet: ['text:Hallo!', 'zeige:bild:HEART'] },
  'reihe-02-herz-blinkt': { grenze: 4, anfang: ['zeige:bild:HEART', 'warte:500', 'leer', 'warte:500', 'zeige:bild:HEART'] },
  'reihe-03-tasten': { grenze: 3, a: true, b: true, anfang: ['zeige:bild:YES', 'warte:30', 'zeige:bild:YES'] },
  'reihe-04-zaehler': { grenze: 6, a: true, anfang: ['text:1', 'warte:30', 'text:2', 'warte:30', 'text:3'] },
  'reihe-05-wuerfel': { grenze: 7, zufall: /^text:[1-6]$/, anfang: ['text:Schuettle mich'] },
  'reihe-06-nachtlicht': { grenze: 3, anfang: ['leds', 'warte:100', 'leds'] },
  'reihe-07-countdown': { grenze: 30, erwartet: ['text:5', 'warte:500', 'text:4', 'warte:500', 'text:3', 'warte:500', 'text:2', 'warte:500', 'text:1', 'warte:500', 'text:Los!'], variable: ['Sekunde', '1'] },
  'reihe-08-text-zahl': { grenze: 10, erwartet: ['text:Ich bin Mia', 'text:Ich bin 14 Jahre alt', 'text:42'] },
  'reihe-09-orakel': { grenze: 7, a: true, zufall: /^text:(Ja|Nein|Vielleicht|Frag spaeter)$/, anfang: ['text:Frag mich'] },
  'reihe-10-funk': { grenze: 5, a: true, anfang: ['text:Funk', 'funk:Hallo!', 'zeige:bild:YES', 'warte:30'] },
  'reihe-11-funktion': { grenze: 12, erwartet: ['text:Los', ...Array(3).fill(['zeige:bild:HEART_SMALL', 'warte:200', 'zeige:bild:HEART', 'warte:200']).flat()] },
};
await pruefung('Die Lernreihe ist vollständig im Laufbuch erfasst', () => {
  assert.deepEqual(lernreihe.map(b => b.id).sort(), Object.keys(REIHEN_LAUF).sort());
  assert.deepEqual(lernreihe.map(b => b.reihe.nummer), lernreihe.map((_, i) => i + 1), 'Nummern lückenlos und in Reihenfolge');
  assert.ok(lernreihe.every(b => b.reihe.schritte.length >= 2 && b.reihe.ziel && b.stufe));
  assert.ok(lernreihe.every(b => !/[äöüÄÖÜß]/.test(JSON.stringify(b.workspace.blocks)) || b.id === 'reihe-00'), 'Texte auf der Matrix ohne Umlaute');
});
for (const beispiel of lernreihe) {
  const cfg = REIHEN_LAUF[beispiel.id];
  await pruefung(`Lernreihe ${beispiel.reihe.nummer} „${beispiel.name}“ läuft in Python und Simulator gleich`, async () => {
    const ws = arbeitsraum(beispiel.workspace);
    const python = JSON.parse(execFileSync('python3', ['-c', reihenRunner], { input: JSON.stringify(cfg) + '\n' + generatePython(ws), encoding: 'utf8', timeout: 10000 }));
    const sim = await simReihenLauf(ws, cfg);
    assert.equal(python.error, null, `Python: ${python.error}`);
    assert.equal(sim.fehler, null, `Simulator: ${sim.fehler}`);
    // Der Vorbau jedes Programms räumt die Anzeige auf (display.clear); der Simulator tut das beim Start selbst.
    if (python.log[0] === 'leer') python.log.shift();
    const normal = log => cfg.zufall ? log.map(e => cfg.zufall.test(e) ? 'text:#' : e) : log;
    assert.deepEqual(normal(sim.log), normal(python.log), 'Protokolle von Board und Simulator unterscheiden sich');
    if (cfg.zufall) assert.ok(python.log.some(e => cfg.zufall.test(e)), 'es wurde etwas gewürfelt');
    if (cfg.erwartet) assert.deepEqual(python.log, cfg.erwartet);
    if (cfg.anfang) assert.deepEqual(python.log.slice(0, cfg.anfang.length), cfg.anfang);
    if (cfg.variable) assert.equal(sim.stand.find(v => v.name === cfg.variable[0])?.text, cfg.variable[1]);
    ws.dispose();
  });
}
await pruefung('Begleitblatt der Lernreihe: Hinweise für jedes Programm, und docs/LERNREIHE.md ist aktuell', () => {
  assert.deepEqual(Object.keys(HINWEISE).sort(), lernreihe.map(b => b.id).sort());
  for (const h of Object.values(HINWEISE)) {
    assert.ok(h.voraussetzung && h.erwartet && h.loesung && h.differenzierung && h.begriffe.length && h.stolpersteine.length);
  }
  const vorhanden = readFileSync(join(process.cwd(), 'docs', 'LERNREIHE.md'), 'utf8');
  assert.equal(vorhanden, baueDoku(), 'docs/LERNREIHE.md ist veraltet: npm run docs:lernreihe');
});
await pruefung('Jedes Programm der Stufe „Einsteiger“ besteht nur aus Blöcken, die der Einsteiger-Werkzeugkasten anbietet', () => {
  const typenImWerkzeugkasten = new Set();
  (function lauf(w) { if (!w || typeof w !== 'object') return; if (typeof w.type === 'string') typenImWerkzeugkasten.add(w.type); Object.values(w).forEach(lauf); })(baueWerkzeugkasten([], [], 'einsteiger'));
  // Variablenblöcke bietet der dynamische Bereich „Variablen“ an; den Startblock gibt es immer.
  const immerDa = typ => typ === 'codelia_on_start' || /^codelia_var_(number|text)_(get|set|change|declare)$/.test(typ);
  for (const b of lernreihe.filter(b => b.stufe === 'einsteiger')) {
    const benutzt = new Set();
    (function lauf(w) { if (!w || typeof w !== 'object') return; if (typeof w.type === 'string') benutzt.add(w.type); Object.values(w).forEach(lauf); })(b.workspace.blocks);
    for (const typ of benutzt) assert.ok(typenImWerkzeugkasten.has(typ) || immerDa(typ), `${b.id}: „${typ}“ fehlt im Einsteiger-Werkzeugkasten`);
  }
  // Auch die Zusatzaufgabe von Programm 3 braucht „und“.
  assert.ok(typenImWerkzeugkasten.has('logic_operation'));
});
await pruefung('Aufgabenkarte der Lernreihe: Ziel, Schritte, Stufe und Startprogramm', () => {
  for (const b of lernreihe) {
    const a = aufgabeAusBeispiel(b);
    assert.equal(a.id, b.id); assert.match(a.titel, new RegExp(`^${b.reihe.nummer}\\. `));
    assert.equal(a.start, b.workspace); assert.ok(['einsteiger', 'standard', 'alles'].includes(a.stufe));
  }
  assert.equal(aufgabeAusBeispiel(beispielprogramme.find(b => b.id === 'motor-m0-test')), undefined);
});
// ---------- Ablauf sichtbar machen: Tempo, Schritt für Schritt, Fehlerblock ----------
const zweiAnzeigen = () => arbeitsraum({ blocks: { blocks: [{ type: 'codelia_on_start', id: 's1', next: { block: {
  type: 'codelia_display_text', id: 'b1', inputs: { TEXT: { shadow: { type: 'text', id: 't1', fields: { TEXT: 'A' } } } },
  next: { block: { type: 'codelia_display_text', id: 'b2', inputs: { TEXT: { shadow: { type: 'text', id: 't2', fields: { TEXT: 'B' } } } } } } } } }] } });
const kurzWarten = () => new Promise(weiter => setTimeout(weiter, 5));
await pruefung('Schritt für Schritt: Das Programm hält nach jedem Block an und meldet ihn', async () => {
  const ws = zweiAnzeigen();
  const m = new Maschine(); const gesehen = []; const ausgabe = [];
  m.laufschrift = async t => { ausgabe.push(t); }; m.atme = async () => {};
  m.beobachteBloecke(id => gesehen.push(id));
  m.setzeTempo('schritt'); m.zuruecksetzen();
  const lauf = new AsyncFunction('m', generateSimJs(ws))(m);
  await kurzWarten();
  assert.ok(m.wartetAufSchritt); assert.equal(m.aktiverBlock, 'b1'); assert.deepEqual(ausgabe, []);
  m.weiter(); await kurzWarten();
  assert.deepEqual(ausgabe, ['A']); assert.equal(m.aktiverBlock, 'b2'); assert.ok(m.wartetAufSchritt);
  m.weiter(); await lauf;
  assert.deepEqual(ausgabe, ['A', 'B']); assert.deepEqual(gesehen, ['b1', 'b2']); assert.ok(!m.wartetAufSchritt);
  m.ausFunknetzEntfernen(); ws.dispose();
});
await pruefung('Schritt für Schritt: Anhalten und Tempowechsel lösen das Warten', async () => {
  const ws = zweiAnzeigen();
  const m = new Maschine(); const ausgabe = [];
  m.laufschrift = async t => { ausgabe.push(t); }; m.atme = async () => {};
  m.setzeTempo('schritt'); m.zuruecksetzen();
  const gestoppt = new AsyncFunction('m', generateSimJs(ws))(m);
  await kurzWarten();
  m.anhalten();
  await assert.rejects(gestoppt, e => e instanceof SimGestoppt);
  assert.deepEqual(ausgabe, []); assert.ok(!m.wartetAufSchritt);
  m.zuruecksetzen(); m.setzeTempo('schritt');
  const frei = new AsyncFunction('m', generateSimJs(ws))(m);
  await kurzWarten();
  m.setzeTempo('normal');
  await frei;
  assert.deepEqual(ausgabe, ['A', 'B']);
  m.ausFunknetzEntfernen(); ws.dispose();
});
await pruefung('Langsam: Vor jedem Block eine Pause; normal meldet keine Blöcke', async () => {
  const ws = zweiAnzeigen();
  const m = new Maschine(); const pausen = []; const gesehen = [];
  m.laufschrift = async () => {}; m.atme = async () => {}; m.schlafe = async ms => { pausen.push(ms); };
  m.beobachteBloecke(id => gesehen.push(id));
  m.setzeTempo('langsam'); m.zuruecksetzen();
  await new AsyncFunction('m', generateSimJs(ws))(m);
  assert.deepEqual(pausen, [450, 450]); assert.deepEqual(gesehen, ['b1', 'b2']);
  gesehen.length = 0; pausen.length = 0; m.setzeTempo('normal'); m.zuruecksetzen();
  await new AsyncFunction('m', generateSimJs(ws))(m);
  assert.deepEqual(pausen, []); assert.deepEqual(gesehen, []); assert.equal(m.aktiverBlock, 'b2');
  m.ausFunknetzEntfernen(); ws.dispose();
});
await pruefung('Fehler: Der Block, an dem es schiefging, ist bekannt', async () => {
  const ws = arbeitsraum({ blocks: { blocks: [{ type: 'codelia_on_start', id: 's1', next: { block: {
    type: 'codelia_display_text', id: 'ok1', inputs: { TEXT: { shadow: { type: 'text', id: 'tx', fields: { TEXT: 'x' } } } },
    next: { block: { type: 'codelia_display_number', id: 'kaputt', inputs: { NUM: { block: { type: 'math_arithmetic', id: 'rechnung', fields: { OP: 'DIVIDE' },
      inputs: { A: { block: { type: 'math_number', id: 'za', fields: { NUM: 3 } } }, B: { block: { type: 'math_number', id: 'zb', fields: { NUM: 0 } } } } } } } } } } } }] } });
  const m = new Maschine(); m.laufschrift = async () => {}; m.atme = async () => {};
  m.zuruecksetzen();
  await assert.rejects(new AsyncFunction('m', generateSimJs(ws))(m), e => e instanceof SimFehler);
  assert.equal(m.aktiverBlock, 'kaputt');
  m.ausFunknetzEntfernen(); ws.dispose();
});
await pruefung('Funktionen zählen zum Programm: Eingaben im Simulator, Verwaisen und Prüfung', () => {
  const programm = mitFunktionen(program(aufruf('messen')), funktionDef('messen', show({ type: 'codelia_light' })));
  const ws = arbeitsraum(programm);
  assert.equal(simulatorEingaben(ws).licht, true, 'Der Lichtregler gehört zum Block in der Funktion');
  updateOrphanBlocks(ws);
  const def = ws.getBlocksByType('procedures_defnoreturn', false)[0];
  assert.ok(def.isEnabled() && def.getDisabledReasons().size === 0, 'Eine Funktion ist kein loser Block');
  assert.ok(ws.getBlocksByType('codelia_display_number', false)[0].getDisabledReasons().size === 0);
  const lose = arbeitsraum({ blocks: { blocks: [{ type: 'codelia_on_start' }, { type: 'codelia_display_clear' }] } });
  updateOrphanBlocks(lose);
  assert.ok(lose.getBlocksByType('codelia_display_clear', false)[0].getDisabledReasons().size > 0, 'lose Blöcke bleiben markiert');
  assert.ok(pruefeArbeitsraum(programm));
  assert.match(generatePython(ws), /def messen\(\):\n\s+display\.scroll\(text_von\(\(display\.read_light_level/);
  ws.dispose(); lose.dispose();
});
await pruefung('Funktionen: Name mit Umlaut wird lesbar, Typen der Parameter gibt es nicht', () => {
  const ws = arbeitsraum(funktionRuftFunktion);
  const python = generatePython(ws);
  assert.match(python, /def Groesse_zeigen\(\):/); assert.match(python, /Groesse_zeigen\(\)\nGroesse_zeigen\(\)/);
  assert.equal(Object.hasOwn(ws.getBlocksByType('procedures_defnoreturn', false)[0], 'arguments_') ? ws.getBlocksByType('procedures_defnoreturn', false)[0].arguments_.length : 0, 0);
  ws.dispose();
});
// Variablennamen: reservierte Namen und Umlaute müssen in Python und Simulator laufen.
const variablenProgramm = (name, wert) => ({
  variables: [{ name, id: 'v1', type: 'Zahl' }],
  blocks: {blocks:[{type:'codelia_on_start',
    inputs:{DECLARATIONS:inp({type:'codelia_var_number_declare',fields:{VAR:{id:'v1'}},inputs:{VALUE:inp(num(wert))}})},
    next:{block:show({type:'codelia_var_number_get',fields:{VAR:{id:'v1'}}})}}]},
});
for (const name of ['m', 'display', 'sleep', 'funk_nachricht', 'servoboard', 'Größe', 'Zähler', 'Punkte 2', '2Spieler', 'window']) {
  await pruefung(`Variablenname „${name}“ läuft in Python und Simulator`, async () => {
    const ws = arbeitsraum(variablenProgramm(name, 5));
    const python = JSON.parse(execFileSync('python3',['-c',pythonRunner],{input:generatePython(ws),encoding:'utf8',timeout:5000}));
    const m = new Maschine();
    const result = [];
    m.laufschrift = async value => {result.push(String(value));};
    m.atme = async () => {};
    m.zuruecksetzen();
    await new AsyncFunction('m',generateSimJs(ws))(m);
    const erwartetPy = { 'Größe': 'Groesse', 'Zähler': 'Zaehler', 'Punkte 2': 'Punkte_2', '2Spieler': 'v_2Spieler', display: 'display2', sleep: 'sleep2', funk_nachricht: 'funk_nachricht2', servoboard: 'servoboard2' }[name];
    if (erwartetPy) assert.match(generatePython(ws), new RegExp(`\\b${erwartetPy} = 5`), `Python-Name für „${name}“`);
    if (name === 'm') assert.match(generateSimJs(ws), /\bm2 = 5/, 'Simulatorname für „m“');
    assert.equal(python.error, null);
    assert.deepEqual(python.result, ['5']);
    assert.deepEqual(result, ['5']);
    m.ausFunknetzEntfernen(); ws.dispose();
  });
}
// Hilfsfunktionen im Python-Programm (text_von, zaehle, zufall, runde, …): Heißt eine Variable oder eine eigene Funktion genauso, würde sie
// die Hilfe überdecken und das Programm bräche am Board ab (im Simulator gibt es diese Namen nicht). Je Hilfe: ein Block, der sie braucht,
// und was er zeigt.
const HILFSBLOECKE = {
  text_von: [[zeigeText({ type: 'text_join', extraState: { itemCount: 2 }, inputs: { ADD0: inp(num(5)), ADD1: inp(textBlock('')) } })], ['5']],
  zaehle: [[{ type: 'codelia_for', fields: { VAR: { id: 'vz' } }, inputs: { VON: inp(num(1)), BIS: inp(num(3)), SCHRITT: inp(num(1)), DO: inp(show({ type: 'codelia_var_number_get', fields: { VAR: { id: 'vz' } } })) } }], ['1', '2', '3']],
  zufall: [[show(zufallBlock(num(4), num(4)))], ['4']],
  runde: [[show(runde('ROUND', 2.5))], ['3']],
  aufrunden: [[show(runde('ROUNDUP', 2.1))], ['3']],
  abrunden: [[show(runde('ROUNDDOWN', 2.9))], ['2']],
  zahl_aus_text: [[show(zuZahl('7'))], ['7']],
};
async function laufePythonUndSimulator(ws) {
  const python = JSON.parse(execFileSync('python3', ['-c', pythonRunner], { input: generatePython(ws), encoding: 'utf8', timeout: 5000 }));
  const m = new Maschine();
  const result = [];
  m.laufschrift = async value => { result.push(String(value)); };
  m.atme = async () => {};
  m.zuruecksetzen();
  let fehler = null;
  try { await new AsyncFunction('m', generateSimJs(ws))(m); } catch (e) { fehler = e; }
  m.ausFunknetzEntfernen();
  return { python, simulator: result, fehler };
}
for (const [name, [bloecke, soll]] of Object.entries(HILFSBLOECKE)) {
  const zaehlvariable = { name: 'zz', id: 'vz', type: 'Zahl' };
  await pruefung(`Hilfsname „${name}“: Eine Zahl-Variable mit diesem Namen läuft in Python und Simulator gleich`, async () => {
    const wert = { type: 'codelia_var_number_get', fields: { VAR: { id: 'v1' } } };
    const p = mitVariable({ name, id: 'v1', type: 'Zahl' },
      { type: 'codelia_var_number_declare', fields: { VAR: { id: 'v1' } }, inputs: { VALUE: inp(num(5)) } }, ...bloecke, show(wert));
    p.variables.push(zaehlvariable);
    const ws = arbeitsraum(p);
    try {
      const l = await laufePythonUndSimulator(ws);
      assert.equal(l.python.error, null, 'keine Abbruchmeldung auf dem Board');
      assert.equal(l.fehler, null);
      assert.deepEqual(l.python.result, [...soll, '5']);
      assert.deepEqual(l.simulator, l.python.result);
    } finally { ws.dispose(); }
  });
  await pruefung(`Hilfsname „${name}“: Eine eigene Funktion mit diesem Namen läuft in Python und Simulator gleich`, async () => {
    const p = mitFunktionen(program(aufruf(name), aufruf(name)), funktionDef(name, ...bloecke));
    p.variables = [zaehlvariable];
    const ws = arbeitsraum(p);
    try {
      const l = await laufePythonUndSimulator(ws);
      assert.equal(l.python.error, null, 'keine Abbruchmeldung auf dem Board');
      assert.equal(l.fehler, null);
      assert.deepEqual(l.python.result, [...soll, ...soll]);
      assert.deepEqual(l.simulator, l.python.result);
    } finally { ws.dispose(); }
  });
}
await pruefung('Hilfsnamen: Jede Hilfsfunktion des Python-Generators ist als Name reserviert (neue Hilfen können nicht vergessen werden)', () => {
  const reserviert = new Set(RESERVIERT_PYTHON);
  // Die Hilfen mit ihren Namen aus ZAHLEN_HILFEN …
  for (const [hilfsname, text] of Object.entries(ZAHLEN_HILFEN)) {
    assert.match(text, new RegExp(`^def ${hilfsname}\\(`), `der Text der Hilfe „${hilfsname}“ definiert sie unter diesem Namen`);
    assert.ok(reserviert.has(hilfsname), `„${hilfsname}“ ist reserviert`);
  }
  assert.deepEqual(Object.keys(ZAHLEN_HILFEN), [...HILFSNAMEN]);
  // … und alles, was der Generator sonst als Funktion ins Programm schreibt (Motor, Funk): jede Zeile „def name(“ im Quelltext.
  const quelltext = readFileSync(join('src', 'blocks', 'generator.ts'), 'utf8');
  const definiert = [...quelltext.matchAll(/"def (\w+)\(/g)].map(t => t[1]);
  assert.ok(definiert.length >= 9, `gefundene Definitionen: ${definiert.join(', ')}`);
  for (const name of definiert) assert.ok(reserviert.has(name), `„${name}“ steht im Generator, ist aber nicht reserviert`);
});
// Befunde der unabhängigen Prüfung von Phase 5.
await pruefung('Schritt für Schritt: Ein Neustart mitten im Warten lässt den neuen Lauf nicht hängen', async () => {
  const ws = zweiAnzeigen();
  const m = new Maschine(); const ausgabe = [];
  m.laufschrift = async t => { ausgabe.push(t); }; m.atme = async () => {};
  m.setzeTempo('schritt'); m.zuruecksetzen();
  const erster = new AsyncFunction('m', generateSimJs(ws))(m);
  await kurzWarten();
  assert.ok(m.wartetAufSchritt);
  // Genau die Reihenfolge der Oberfläche: aufräumen und neu starten im selben Atemzug.
  m.anhalten(); m.zuruecksetzen();
  const zweiter = new AsyncFunction('m', generateSimJs(ws))(m);
  await assert.rejects(erster, e => e instanceof SimGestoppt);
  await kurzWarten();
  assert.ok(m.wartetAufSchritt, 'Der neue Lauf wartet auf „Weiter“');
  m.weiter(); await kurzWarten();
  assert.deepEqual(ausgabe, ['A']);
  m.weiter(); await zweiter;
  assert.deepEqual(ausgabe, ['A', 'B']);
  m.ausFunknetzEntfernen(); ws.dispose();
});
for (const boeseId of ["x');globalThis.__eingedrungen=1;('", 'a"b', 'a\\b', 'zeile\nzwei', "${globalThis.__eingedrungen=1}"]) {
  // „${…}“ besteht nur aus Zeichen des Blockly-Alphabets und ist darum eine zulässige Id; im Code steht sie
  // in doppelten Anführungszeichen und wird nie ausgewertet.
  const zulaessig = boeseId.startsWith('${');
  await pruefung(`Block-Id ${JSON.stringify(boeseId)} führt keinen fremden Code aus`, async () => {
    delete globalThis.__eingedrungen;
    const programm = { blocks: { blocks: [{ type: 'codelia_on_start', id: 'start',
      next: { block: { ...zeigeText(textBlock('A')), id: boeseId } } }] } };
    // Der Import lehnt die Id ab …
    if (!zulaessig) assert.throws(() => pruefeArbeitsraum(programm), /Block-IDs/);
    // … und selbst im Arbeitsraum (ohne Prüfung geladen) bleibt die Id im erzeugten Code eine Zeichenkette.
    const ws = arbeitsraum(programm);
    const m = new Maschine(); const ausgabe = []; const gesehen = [];
    m.laufschrift = async t => { ausgabe.push(t); }; m.atme = async () => {};
    m.beobachteBloecke(id => gesehen.push(id));
    m.setzeTempo('langsam'); m.schlafe = async () => {}; m.zuruecksetzen();
    await new AsyncFunction('m', generateSimJs(ws))(m);
    assert.equal(globalThis.__eingedrungen, undefined, 'fremder Code wurde ausgeführt');
    assert.deepEqual(ausgabe, ['A']);
    assert.deepEqual(gesehen, [boeseId]);
    m.ausFunknetzEntfernen(); ws.dispose();
  });
}
await pruefung('Alle mitgelieferten Programme haben Block-Ids aus dem Blockly-Alphabet', () => {
  for (const p of [defaultProgram, ...beispielprogramme.map(b => b.workspace), ...lernreihe.map(l => l.workspace)]) {
    assert.ok(pruefeArbeitsraum(p));
  }
});

await pruefung('Variable löschen: Der Zähler einer Zählschleife lässt sich löschen, ohne dass Blockly abbricht', () => {
  Blockly.dialog.setConfirm((_text, rueckruf) => rueckruf(true));
  const ws = arbeitsraum({
    variables: [{ name: 'i', id: 'vi', type: 'Zahl' }],
    blocks: { blocks: [{ type: 'codelia_on_start', id: 'start',
      inputs: { DECLARATIONS: inp({ type: 'codelia_var_number_declare', id: 'deklaration', fields: { VAR: { id: 'vi' } }, inputs: { VALUE: inp(num(0)) } }) },
      next: { block: { type: 'codelia_for', id: 'schleife', fields: { VAR: { id: 'vi' } },
        inputs: { VON: inp(num(1)), BIS: inp(num(3)), SCHRITT: inp(num(1)),
          DO: inp({ type: 'codelia_display_number', id: 'zeige', inputs: { NUM: inp({ type: 'codelia_var_number_get', id: 'lesen', fields: { VAR: { id: 'vi' } } }) } }) } } } }] },
  });
  assert.equal(ws.getVariableUsesById('vi').length, 3);
  ws.deleteVariableById('vi');
  assert.equal(ws.getVariableById('vi'), null, 'die Variable ist gelöscht');
  assert.equal(ws.getBlockById('schleife'), null, 'die Schleife mit der Variable ist mitgelöscht');
  assert.equal(ws.getBlockById('lesen'), null);
  assert.ok(ws.getBlockById('start'), 'der Startblock bleibt');
  ws.dispose();
});

await pruefung('Dateinamen: Sicherungen tragen das Kürzel, sehr lange Projektnamen werden gekürzt', () => {
  assert.equal(sammlungsDateiname('MIA'), 'MIA-codelia-sicherung.codelia-sammlung.json');
  assert.equal(sammlungsDateiname(''), 'codelia-sicherung.codelia-sammlung.json');
  assert.ok(Buffer.byteLength(dateinameFuer('ä'.repeat(2400), 'MIA')) <= 255, 'Dateiname über 255 Byte');
  assert.ok(dateinameFuer('   ').startsWith('projekt'));
});
await pruefung('Zahl als Text: Ganze Zahlen bleiben unverändert, Kommazahlen werden auf vier Stellen gerundet', () => {
  assert.equal(zahlAlsText(123456789012345), '123456789012345');
  assert.equal(zahlAlsText(-5), '-5');
  assert.equal(zahlAlsText(0.1 + 0.2), '0.3');
  assert.equal(zahlAlsText(2 / 3), '0.6667');
  assert.equal(zahlAlsText(-0), '0');
});

await pruefung('Import: gleichnamige Variablen, absurde Koordinaten und Steuerzeichen in Texten werden bereinigt', () => {
  const programm = {
    variables: [{ name: 'Wert', id: 'v1', type: 'Zahl' }, { name: 'Wert', id: 'v2', type: 'Text' }, { name: 'Größe', id: 'v3', type: 'Zahl' }, { name: 'Groesse', id: 'v4', type: 'Zahl' }],
    blocks: { blocks: [{ type: 'codelia_on_start', id: 's1', x: 1e300, y: Number.POSITIVE_INFINITY,
      next: { block: { type: 'codelia_display_text', id: 't1', inputs: { TEXT: { shadow: { type: 'text', id: 't2', fields: { TEXT: 'a\r\nb\u0000c\rd' } } } } } } }] },
  };
  const ergebnis = pruefeArbeitsraum(programm);
  // Blockly ordnet die Variablen nach Typ; die Reihenfolge zählt hier nicht, nur dass jede einen eigenen Namen hat.
  assert.deepEqual(ergebnis.variables.map((v) => v.name).sort(), ['Groesse 2', 'Größe', 'Wert', 'Wert 2'], 'Namen, die im Python gleich hießen');
  assert.equal(ergebnis.variables.find((v) => v.id === 'v2').name, 'Wert 2', 'die später genannte bekommt die Zahl');
  assert.equal(ergebnis.blocks.blocks[0].x, 100000);
  assert.equal(ergebnis.blocks.blocks[0].y, 0);
  assert.equal(ergebnis.blocks.blocks[0].next.block.inputs.TEXT.shadow.fields.TEXT, 'a\nbc\nd');
  // Der Aufrufer behält sein Objekt unverändert.
  assert.equal(programm.variables[1].name, 'Wert');
});
await pruefung('Zeit der letzten Änderung beim Export: nur ungesicherte Änderungen sind „jetzt“', () => {
  const jetzt = new Date('2026-11-03T10:00:00.000Z');
  const frueher = '2026-01-02T03:04:05.000Z';
  assert.equal(aenderungszeitFuerAbzug(false, frueher, jetzt), frueher, 'unverändert: gespeicherte Zeit');
  assert.equal(aenderungszeitFuerAbzug(true, frueher, jetzt), jetzt.toISOString(), 'ungesichert: jetzt');
  assert.equal(aenderungszeitFuerAbzug(false, undefined, jetzt), jetzt.toISOString(), 'noch nie gespeichert: jetzt');
  assert.equal(aenderungszeitFuerAbzug(false, 'kein Datum', jetzt), jetzt.toISOString(), 'unbrauchbare gespeicherte Zeit: jetzt');
  assert.equal(aenderungszeitFuerAbzug(true, undefined, jetzt), jetzt.toISOString());
});
await pruefung('Gleichnamige Variablen: dieselben Namen wie mit der einfachen Suche, und auch 8000 davon brauchen keine Sekunden', () => {
  // Die einfache Fassung (jede Variable sucht ab „ 2“), als Maßstab: Das Ergebnis muss Bit für Bit gleich bleiben.
  const einfach = (variablen) => {
    const belegt = new Set();
    for (const variable of variablen) {
      if (!variable || typeof variable !== 'object' || typeof variable.name !== 'string') continue;
      let name = variable.name;
      for (let n = 2; belegt.has(sichererName(name).toLowerCase()); n++) name = `${variable.name} ${n}`;
      variable.name = name;
      belegt.add(sichererName(name).toLowerCase());
    }
  };
  const namen = (variablen) => variablen.map((v) => v.name);
  const feste = () => ['x', 'x 2', 'X', 'x', 'Größe', 'Groesse', 'Größe', 'x', 'x 3', 'X 2', 'x'].map((name, i) => ({ name, id: `v${i}` }));
  const a = feste(); macheVariablenNamenEindeutig(a);
  const b = feste(); einfach(b);
  assert.deepEqual(namen(a), namen(b));
  // „X“ ist im Python dasselbe wie „x“ (und „x 3“ dasselbe wie „X 3“); jeder Name ist am Ende einzeln.
  assert.deepEqual(namen(a), ['x', 'x 2', 'X 3', 'x 4', 'Größe', 'Groesse 2', 'Größe 3', 'x 5', 'x 3 2', 'X 2 2', 'x 6']);
  // Zufallsdaten: ähnliche, sich überlappende Namen, dazu Einträge, die keine Variable sind.
  let zustand = 12345;
  const zufall = (bis) => { zustand = (Math.imul(zustand, 1103515245) + 12345) >>> 0; return zustand % bis; };
  const vorrat = ['x', 'x 2', 'x 3', 'X', 'X 2', 'Größe', 'Groesse', 'GROESSE 2', 'Größe 2', '', ' ', 'a b', 'a_b', 'a  b', '2x', 'v_2x', 'Zähler', 'Zaehler'];
  for (let lauf = 0; lauf < 300; lauf++) {
    const liste = Array.from({ length: zufall(60) }, (_, i) => (zufall(12) === 0 ? [null, 5, 'text', { name: 7 }][zufall(4)] : { name: vorrat[zufall(vorrat.length)], id: `z${i}` }));
    const links = structuredClone(liste); macheVariablenNamenEindeutig(links);
    const rechts = structuredClone(liste); einfach(rechts);
    assert.deepEqual(links, rechts, `Lauf ${lauf}`);
  }
  macheVariablenNamenEindeutig(undefined); macheVariablenNamenEindeutig({});
  // Die einfache Suche brauchte bei 8000 gleichnamigen Variablen gut 9 Sekunden (quadratisch); die Grenze ist großzügig.
  const viele = Array.from({ length: 8000 }, (_, i) => ({ name: 'x', id: `v${i}` }));
  const t0 = performance.now();
  macheVariablenNamenEindeutig(viele);
  const dauer = performance.now() - t0;
  assert.ok(dauer < 2000, `8000 gleichnamige Variablen brauchen ${dauer.toFixed(0)} ms`);
  assert.equal(new Set(viele.map((v) => v.name.toLowerCase())).size, 8000);
  assert.deepEqual(namen(viele).slice(0, 3), ['x', 'x 2', 'x 3']);
  assert.equal(viele[7999].name, 'x 8000');
});
await pruefung('Eine Aufgabe mit sehr langer Blockreihe meldet sich auf Deutsch, nicht mit „Maximum call stack size exceeded“', () => {
  const reihe = (n) => { let folge; for (let i = n; i >= 1; i--) folge = { type: 'codelia_display_clear', id: `k${i}`, ...(folge ? { next: { block: folge } } : {}) }; return { blocks: { languageVersion: 0, blocks: [{ type: 'codelia_on_start', id: 'start', next: { block: folge } }] } }; };
  // JSON.stringify sprengt den Stapel schon bei der Prüfsumme; geprüft wird deshalb zuerst der Arbeitsraum.
  assert.throws(
    () => liesAufgabeDatei({ typ: 'codelia-aufgabe', formatVersion: 1, id: 'kette', titel: 'Kette', schritte: ['a'], workspace: reihe(5000) }),
    (fehler) => /zu groß oder zu tief verschachtelt/.test(fehler.message) && !/call stack/i.test(fehler.message),
  );
  // Eine kurze Reihe bleibt in Ordnung.
  assert.equal(liesAufgabeDatei({ typ: 'codelia-aufgabe', formatVersion: 1, id: 'kurz', titel: 'Kurz', schritte: ['a'], workspace: reihe(300) }).id, 'kurz');
});
await pruefung('Import: Funktionen ohne Definition, mit Eingaben oder Rückgabewert werden mit deutscher Meldung abgelehnt', () => {
  const def = { type: 'procedures_defnoreturn', id: 'd1', fields: { NAME: 'Herz' } };
  const aufruf = (name) => ({ type: 'procedures_callnoreturn', id: 'c1', extraState: { name } });
  const mit = (...bloecke) => ({ blocks: { blocks: bloecke } });
  assert.ok(pruefeArbeitsraum(mit(def, aufruf('Herz'))));
  assert.throws(() => pruefeArbeitsraum(mit(aufruf('Gibtsnicht'))), /„Gibtsnicht“ wird aufgerufen, ist aber nicht definiert/);
  assert.throws(() => pruefeArbeitsraum(mit({ type: 'procedures_defreturn', id: 'r1', fields: { NAME: 'x' } })), /Rückgabewert/);
  assert.throws(() => pruefeArbeitsraum(mit({ ...def, extraState: { params: [{ name: 'x', id: 'p' }] } })), /Eingaben/);
});
await pruefung('Aufgabe: Die Prüfsumme ist stabil, die Kennung ohne Angabe daraus abgeleitet', () => {
  assert.equal(pruefsumme('abc'), pruefsumme('abc'));
  assert.notEqual(pruefsumme('abc'), pruefsumme('abd'));
  const ohneKennung = aufgabeJson({ id: undefined });
  const a1 = liesAufgabeDatei(ohneKennung);
  const a2 = liesAufgabeDatei(JSON.parse(JSON.stringify(ohneKennung)));
  assert.match(a1.id, /^h-[0-9a-z]+$/);
  assert.equal(a1.id, a2.id);
  assert.equal(a1.fassung, a2.fassung);
  assert.notEqual(liesAufgabeDatei(aufgabeJson({ id: undefined, titel: 'Anderer Titel' })).fassung, a1.fassung);
});

// ---------- Gerätecheck ----------
const gutesGeraet = { sichererKontext: true, webUsb: true, serviceWorker: true, serviceWorkerAktiv: true, speichernMoeglich: true,
  dauerhafterSpeicher: true, ordnerWahl: true, webLocks: true, platz: { benutzt: 5e6, moeglich: 5e10 }, installiert: false };
const standVon = (umgebung) => Object.fromEntries(bewerte(umgebung).map((p) => [p.id, p.stand]));
await pruefung('Gerätecheck: Ein Computer mit Chrome über HTTPS besteht alles', () => {
  const stand = standVon(gutesGeraet);
  assert.ok(Object.values(stand).every((s) => s === 'ok'), JSON.stringify(stand));
  assert.equal(bewerte(gutesGeraet).find((p) => p.id === 'platz').kurz, '46,6 GB frei');
});
await pruefung('Gerätecheck: iPad mit Safari (kein USB, kein Ordner, keine Sperren) bekommt Hinweise, aber nichts fehlt', () => {
  const stand = standVon({ ...gutesGeraet, webUsb: false, ordnerWahl: false, webLocks: false, dauerhafterSpeicher: false });
  assert.deepEqual(stand, { https: 'ok', usb: 'warnung', offline: 'ok', speichern: 'ok', dauerhaft: 'warnung', ordner: 'warnung', fenster: 'warnung', platz: 'ok', app: 'ok' });
  for (const p of bewerte({ ...gutesGeraet, webUsb: false }).filter((x) => x.stand !== 'ok')) assert.ok(p.hinweis.length > 20, `Hinweis zu ${p.id}`);
});
await pruefung('Gerätecheck: Ohne HTTPS fehlen Offline-Betrieb und sicherer Zugriff, USB geht nicht', () => {
  const stand = standVon({ ...gutesGeraet, sichererKontext: false, serviceWorker: false, serviceWorkerAktiv: false });
  assert.equal(stand.https, 'fehlt'); assert.equal(stand.offline, 'fehlt'); assert.equal(stand.usb, 'warnung');
});
await pruefung('Gerätecheck: Erster Besuch (Service Worker noch nicht aktiv) und fast voller Speicher', () => {
  const stand = standVon({ ...gutesGeraet, serviceWorkerAktiv: false, platz: { benutzt: 4.99e9, moeglich: 5e9 }, speichernMoeglich: false });
  assert.equal(stand.offline, 'warnung'); assert.equal(stand.platz, 'warnung'); assert.equal(stand.speichern, 'fehlt');
  assert.equal(formatiereGroesse(120 * 1024 * 1024), '120 MB');
});

// ---------- Übertragungsprotokoll, Probe am Board, Bericht (Phase 3 der Roadmap) ----------
await pruefung('Protokoll: Uhrzeit vorn, eine Zeile je Eintrag, Fehler mit Namen, Zeilenumbrüche gefaltet', () => {
  const p = new Protokoll(() => new Date(2026, 10, 3, 9, 8, 7, 6));
  p.schreibe('verbunden');
  p.schreibe('REPL-Weg nicht möglich:', new TypeError('kaputt'), 42, { a: 1 });
  p.schreibe('Traceback:\r\n  File "main.py"\nNameError');
  assert.deepEqual(p.zeilen(), [
    '09:08:07.006 verbunden',
    '09:08:07.006 REPL-Weg nicht möglich: TypeError: kaputt 42 {"a":1}',
    '09:08:07.006 Traceback: / File "main.py" / NameError',
  ]);
  const kopie = p.zeilen(); kopie.length = 0;
  assert.equal(p.zeilen().length, 3, 'zeilen() liefert eine Kopie');
});
await pruefung('Protokoll: Es behält nur die letzten Zeilen, kürzt lange und wirft nie', () => {
  const p = new Protokoll(() => new Date(2026, 0, 1, 0, 0, 0, 0), 5);
  for (let i = 1; i <= 12; i++) p.schreibe(`Zeile ${i}`);
  assert.deepEqual(p.zeilen().map((z) => z.slice(13)), ['Zeile 8', 'Zeile 9', 'Zeile 10', 'Zeile 11', 'Zeile 12']);
  const lang = new Protokoll(); lang.schreibe('x'.repeat(5000));
  assert.ok(lang.zeilen()[0].length < 330 && lang.zeilen()[0].endsWith('…'));
  const zirkel = {}; zirkel.selbst = zirkel;
  const boese = { toString() { throw new Error('nein'); }, toJSON() { throw new Error('nein'); } };
  const sicher = new Protokoll();
  assert.doesNotThrow(() => { sicher.schreibe(zirkel, boese, Symbol('s'), 10n, undefined, null); sicher.schreibe('danach'); });
  assert.match(sicher.zeilen()[0], /\(nicht darstellbar\)/);
  assert.match(sicher.zeilen()[0], /Symbol\(s\) 10 undefined null/);
  assert.equal(sicher.zeilen().length, 2, 'ein schwieriger Wert kostet keine Zeile');
  assert.equal(zeigeTeil(new Error('x')), 'Error: x');
  const kaputteUhr = new Protokoll(() => { throw new Error('keine Uhr'); });
  assert.doesNotThrow(() => kaputteUhr.schreibe('a'));
  assert.deepEqual(kaputteUhr.zeilen(), []);
});
await pruefung('Protokoll: Steuerzeichen werden lesbar ersetzt (Tabulator bleibt), auch aus einem Fehlerwert und in jeder Zeile', () => {
  const p = new Protokoll(() => new Date(2026, 0, 1, 0, 0, 0, 0));
  p.schreibe('Die REPL hat nicht geantwortet (erwartet: \x04>)', new Error('rot\x1b[31m'), 'Tab\there', 'DEL\x7f');
  const [zeile] = p.zeilen();
  assert.ok(zeile.includes('erwartet: \\x04>)'), zeile);
  assert.ok(zeile.includes('Error: rot\\x1b[31m'), zeile);
  assert.ok(zeile.includes('Tab\there'), 'der Tabulator bleibt');
  assert.ok(zeile.includes('DEL\\x7f'), zeile);
  assert.deepEqual([...zeile].filter((z) => z.charCodeAt(0) < 0x20 && z !== '\t'), [], 'kein Steuerzeichen mehr');
  assert.equal(zeigeTeil('a\r\nb\u0000c'), 'a / b\\x00c');
});
await pruefung('Probe lesen: Namen fremder Dateien werden zu „…“, main.py und die Treiber von Codelia bleiben — auch bei Python-Anführungszeichen', () => {
  const liste = (text) => leseMessung('dateien', text, '').wert;
  assert.equal(liste("['main.py', 'Max_Mustermann_Klasse9b.py', 'scd40.py', 'servoboard.py', 'ultraschallsensor.py']"),
    "['main.py', '…', 'scd40.py', 'servoboard.py', 'ultraschallsensor.py']");
  // Python schreibt Namen mit Apostroph in doppelte Anführungszeichen; Treiber heißen genau so, nicht ähnlich.
  assert.equal(liste(`["Lara's Spiel.py", 'main.py', 'main.py.bak', 'scd40.txt', 'Scd40.py']`), "['…', 'main.py', '…', '…', '…']");
  assert.equal(liste('[]'), '[]');
  // Andere Messungen und Fehlermeldungen bleiben unberührt.
  assert.equal(leseMessung('firmware', "(sysname='microbit', release='2.0.0')", '').wert, "(sysname='microbit', release='2.0.0')");
  // Was eine Firmware sonst noch ausgibt, trägt kein Steuerzeichen in den Bericht.
  assert.equal(leseMessung('firmware', 'a\rb\x1bc', '').wert, 'a\\x0db\\x1bc');
});
await pruefung('Antwort der rohen REPL: Ausgabe und Fehlerausgabe getrennt, auch bei Fehler nach Ausgabe', () => {
  assert.deepEqual(zerlegeAntwort('OK1234\r\n\x04\x04>'), { ausgabe: '1234', fehler: '' });
  assert.deepEqual(zerlegeAntwort('OK\x04\x04>'), { ausgabe: '', fehler: '' });
  assert.deepEqual(zerlegeAntwort("OK\x04Traceback (most recent call last):\r\n  File \"<stdin>\", line 2\r\nOSError: [Errno 2] ENOENT\r\n\x04>"),
    { ausgabe: '', fehler: 'Traceback (most recent call last):\r\n  File "<stdin>", line 2\r\nOSError: [Errno 2] ENOENT' });
  assert.deepEqual(zerlegeAntwort('OK[1, 2]\r\n\x04AttributeError: x\x04>'), { ausgabe: '[1, 2]', fehler: 'AttributeError: x' });
  // Eine Ausgabe, die selbst „OK“ enthält, bleibt heil: Nur das erste zählt.
  assert.equal(zerlegeAntwort('OKOK gut\r\n\x04\x04>').ausgabe, 'OK gut');
  assert.deepEqual(leseMessung('groesse', '1234', ''), { id: 'groesse', ok: true, wert: '1234' });
  assert.deepEqual(leseMessung('groesse', '', 'Traceback (most recent call last):\n  File "<stdin>", line 2\nOSError: [Errno 2] ENOENT'),
    { id: 'groesse', ok: false, wert: 'OSError: [Errno 2] ENOENT' });
  assert.equal(leseMessung('dateien', "['main.py',\n 'scd40.py']", '').wert, "['main.py', 'scd40.py']");
  assert.ok(leseMessung('dateien', 'x'.repeat(2000), '').wert.length <= 401);
});

const probeOk = (ueberschreibe = {}) => ({
  stand: 'ok',
  erwartet: { 'main.py': 120 },
  messungen: [
    { id: 'firmware', ok: true, wert: "(sysname='microbit', release='2.0.0')" },
    { id: 'speicher', ok: true, wert: '58112' },
    { id: 'dateien', ok: true, wert: "['main.py']" },
    { id: 'groesse', ok: true, wert: '120' },
    { id: 'status', ok: true, wert: '(32768, 0, 0, 0, 0, 0, 120, 0, 0, 0)' },
    { id: 'inhalt', ok: true, wert: '120' },
  ],
  ...ueberschreibe,
});
const mitMessung = (probe, id, aenderung) => ({ ...probe, messungen: probe.messungen.map((m) => (m.id === id ? { ...m, ...aenderung } : m)) });
const zeilen = (probe) => Object.fromEntries(bewerteProbe(probe).map((p) => [p.id, `${p.stand}: ${p.kurz}`]));

await pruefung('Probe bewerten: alles in Ordnung, wenn main.py so lang ist wie übertragen', () => {
  assert.deepEqual(zeilen(probeOk()), {
    board: 'ok: antwortet', 'board-main': 'ok: 120 Bytes, gleich lang wie übertragen', 'board-groesse': 'ok: geht', 'board-speicher': 'ok: 57 KB',
  });
});
await pruefung('Probe bewerten: weicht die Größe ab, steht „… statt … Bytes“ da — mit Hinweis', () => {
  const abweichung = mitMessung(mitMessung(probeOk(), 'groesse', { wert: '119' }), 'inhalt', { wert: '119' });
  assert.equal(zeilen(abweichung)['board-main'], 'fehlt: 119 statt 120 Bytes');
  assert.ok(bewerteProbe(abweichung).find((p) => p.id === 'board-main').hinweis.length > 40);
  // Die Größe kommt aus os.size; fehlt die Funktion, zählt die Länge des Inhalts.
  const ohneSize = mitMessung(probeOk(), 'groesse', { ok: false, wert: "AttributeError: 'module' object has no attribute 'size'" });
  assert.equal(zeilen(ohneSize)['board-main'], 'ok: 120 Bytes, gleich lang wie übertragen');
  assert.equal(zeilen(ohneSize)['board-groesse'], 'warnung: geht nicht');
  const keineGroesse = mitMessung(ohneSize, 'inhalt', { ok: false, wert: 'MemoryError' });
  assert.equal(zeilen(keineGroesse)['board-main'], 'warnung: Größe unbekannt');
});
await pruefung('Probe bewerten: ohne Erwartung steht nur die Größe, ohne main.py ein Hinweis, und ENOENT ist kein Mangel der Firmware', () => {
  assert.equal(zeilen(probeOk({ erwartet: {} }))['board-main'], 'ok: 120 Bytes');
  const leer = mitMessung(mitMessung(mitMessung(probeOk({ erwartet: {} }), 'dateien', { wert: '[]' }),
    'groesse', { ok: false, wert: 'OSError: [Errno 2] ENOENT' }), 'inhalt', { ok: false, wert: 'OSError: [Errno 2] ENOENT' });
  assert.equal(zeilen(leer)['board-main'], 'warnung: fehlt');
  assert.equal(zeilen(leer)['board-groesse'], 'ok: geht');
});
await pruefung('Probe bewerten: wurde main.py übertragen und fehlt auf dem Calliope, steht ✗ mit dem Hinweis, dass nichts angekommen ist', () => {
  const ohneMain = (ueberschreibe = {}) => mitMessung(mitMessung(mitMessung(probeOk(ueberschreibe), 'dateien', { wert: "['boot.py']" }),
    'groesse', { ok: false, wert: 'OSError: [Errno 2] ENOENT' }), 'inhalt', { ok: false, wert: 'OSError: [Errno 2] ENOENT' });
  const fehlt = bewerteProbe(ohneMain()).find((p) => p.id === 'board-main');
  assert.equal(fehlt.stand, 'fehlt');
  assert.equal(fehlt.kurz, 'fehlt');
  assert.match(fehlt.hinweis, /nicht angekommen/);
  assert.match(fehlt.hinweis, /Übertrage noch einmal/);
  // Ohne Erwartung (frisch verbunden, nichts übertragen) bleibt es bei der Warnung: Es gibt noch nichts, was fehlen könnte.
  assert.equal(zeilen(ohneMain({ erwartet: {} }))['board-main'], 'warnung: fehlt');
  // Wurde nur ein Treiber, aber kein main.py übertragen, fehlt nichts Erwartetes.
  assert.equal(zeilen(ohneMain({ erwartet: { 'scd40.py': 300 } }))['board-main'], 'warnung: fehlt');
});
await pruefung('Probe bewerten: eine abgeschnittene Dateiliste sagt nichts über main.py — kein „fehlt“, wo es nur nicht mehr zu lesen ist', () => {
  const lang = leseMessung('dateien', `[${Array.from({ length: 200 }, (_, i) => `'datei${i}.py'`).join(', ')}, 'main.py']`, '');
  assert.ok(lang.wert.endsWith('…'), 'die Liste ist gekürzt');
  const punkt = bewerteProbe(mitMessung(probeOk(), 'dateien', lang)).find((p) => p.id === 'board-main');
  assert.equal(punkt.stand, 'ok');
  assert.equal(punkt.kurz, '120 Bytes, gleich lang wie übertragen');
});
await pruefung('Probe bewerten: ohne Antwort, nicht verbunden oder beschäftigt gibt es eine einzige Zeile mit Hinweis', () => {
  for (const [stand, erwartet] of [['keine-antwort', 'fehlt'], ['nicht-verbunden', 'warnung'], ['beschaeftigt', 'warnung']]) {
    const punkte = bewerteProbe({ stand, messungen: [], erwartet: {} });
    assert.equal(punkte.length, 1, stand);
    assert.equal(punkte[0].stand, erwartet, stand);
    assert.ok(punkte[0].hinweis.length > 30, stand);
  }
  assert.equal(zeilen(mitMessung(probeOk(), 'speicher', { ok: false, wert: 'AttributeError' }))['board-speicher'], 'warnung: unbekannt');
});

const berichtAngaben = (ueberschreibe = {}) => ({
  version: '0.3.0', zeit: new Date(2026, 10, 3, 14, 5), adresse: 'https://schule.example/codelia/', browser: 'Mozilla/5.0 (X11; CrOS) Chrome/130',
  bildschirm: '1366×768, Faktor 1', punkte: bewerte(gutesGeraet), board: probeOk(),
  protokoll: ['14:00:01.000 verbunden', '14:00:09.250 über die REPL übertragen'], ...ueberschreibe,
});
await pruefung('Bericht: Gerätecheck, Probe und Protokoll stehen darin, Abschnitt für Abschnitt', () => {
  const text = baueBericht(berichtAngaben());
  assert.match(text, /^Codelia 0\.3\.0 – Bericht vom Gerät\nZeit: 2026-11-03 14:05\nAdresse: https:\/\/schule\.example\/codelia\/\nBrowser: Mozilla\/5\.0 \(X11; CrOS\) Chrome\/130\nBildschirm: 1366×768, Faktor 1\n/);
  assert.match(text, /\nGerätecheck\n✓ Sichere Adresse \(HTTPS\): ja\n/);
  assert.match(text, /\nCalliope mini\nStand: hat geantwortet\n✓ firmware: \(sysname='microbit', release='2\.0\.0'\)\n/);
  assert.match(text, /\n✓ groesse: 120\n/);
  assert.match(text, /\nZuletzt übertragen: main\.py 120 Bytes\n✓ Calliope mini: antwortet\n✓ main\.py: 120 Bytes, gleich lang wie übertragen\n/);
  assert.match(text, /\nÜbertragungsprotokoll \(2 Zeilen\)\n14:00:01\.000 verbunden\n14:00:09\.250 über die REPL übertragen\n$/);
});
await pruefung('Bericht: Was nicht lief, sagt der Bericht; eine Abweichung steht im Klartext; es steht nichts Fremdes darin', () => {
  const leer = baueBericht(berichtAngaben({ punkte: [], board: null, protokoll: [] }));
  assert.match(leer, /\nGerätecheck\n\(nicht ausgeführt\)\n/);
  assert.match(leer, /\nCalliope mini\n\(nicht geprüft\)\n/);
  assert.match(leer, /\nÜbertragungsprotokoll \(0 Zeilen\)\n\(leer\)\n$/);
  const abweichung = baueBericht(berichtAngaben({ board: mitMessung(mitMessung(probeOk(), 'groesse', { wert: '119' }), 'inhalt', { wert: '119' }) }));
  assert.match(abweichung, /\n✗ main\.py: 119 statt 120 Bytes\n/);
  assert.match(baueBericht(berichtAngaben({ board: { stand: 'keine-antwort', messungen: [], erwartet: {} } })), /\nStand: keine Antwort der rohen REPL\nZuletzt übertragen: \(seit dem Verbinden nichts\)\n✗ Calliope mini: antwortet nicht\n/);
  assert.match(baueBericht(berichtAngaben({ protokoll: ['eine'] })), /\(1 Zeile\)\n/);
});

await pruefung('Bericht: Eine übertragene, aber fehlende main.py steht als ✗ im Bericht, eine nie übertragene als !', () => {
  const ohneMain = (erwartet) => ({ ...probeOk({ erwartet }), messungen: probeOk().messungen.map((m) => (m.id === 'dateien' ? { ...m, wert: "['boot.py']" } : m)) });
  assert.match(baueBericht(berichtAngaben({ board: ohneMain({ 'main.py': 120 }) })), /\n✗ main\.py: fehlt\n/);
  assert.match(baueBericht(berichtAngaben({ board: ohneMain({}) })), /\n! main\.py: fehlt\n/);
});
await pruefung('Bericht: Steuerzeichen und Namen fremder Dateien aus Antworten des Boards landen nicht im Text', () => {
  const dateien = leseMessung('dateien', "['main.py', 'Klassenliste_9b.py']", '');
  const firmware = leseMessung('firmware', "fremd\x04>\x1b", '');
  const text = baueBericht(berichtAngaben({ board: { ...probeOk(), messungen: [dateien, firmware] } }));
  assert.ok(!text.includes('Klassenliste'), text);
  assert.match(text, /\n✓ dateien: \['main\.py', '…'\]\n/);
  assert.deepEqual([...text].filter((z) => z.charCodeAt(0) < 0x20 && z !== '\n' && z !== '\t'), []);
});

// ---------- Phase 4: Simulator gleich Board, die Teile ohne Programmlauf ----------
await pruefung('Listen als Text: Anführungszeichen, Steuerzeichen und Kommazahlen wie auf dem Board', () => {
  assert.equal(textInListe("it's"), `"it's"`);
  assert.equal(textInListe(`it's "q"`), String.raw`'it\'s "q"'`);
  assert.equal(textInListe('a\nb\t\r\\'), String.raw`'a\nb\t\r\\'`);
  assert.equal(textInListe('\x01\x7f'), String.raw`'\x01\x7f'`);
  assert.equal(textInListe('Größe ✓'), `'Größe ✓'`);
  assert.equal(zahlInListe(1 / 3), '0.3333333');
  assert.equal(zahlInListe(0.15625), '0.15625');
  assert.equal(zahlInListe(5e-5), '5e-05');
  assert.equal(zahlInListe(1e-10), '1e-10');
  assert.equal(zahlInListe(0.0001), '0.0001');
  assert.equal(zahlInListe(-2.5), '-2.5');
  assert.equal(zahlInListe(100000.5), '100000.5');
  assert.equal(zahlInListe(2), '2');
  assert.equal(zahlInListe(Number.NaN), 'nan');
  assert.equal(zahlInListe(-Infinity), '-inf');
  assert.equal(elementAlsText([1, [true, null], 'x', 0.5]), "[1, [True, None], 'x', 0.5]");
});
await pruefung('Rundung auf vier Stellen: genau halbe Stellen gehen zur geraden Ziffer, alles andere wie bisher', () => {
  for (const [zahl, erwartet] of [[1 / 32, '0.0312'], [3 / 32, '0.0938'], [5 / 32, '0.1562'], [7 / 32, '0.2188'], [-1 / 32, '-0.0312'],
    [-3 / 32, '-0.0938'], [0.28125, '0.2812'], [1 / 3, '0.3333'], [2 / 3, '0.6667'], [2.5, '2.5'], [1e-5, '0'], [123456789012345, '123456789012345']]) {
    assert.equal(zahlAlsText(zahl), erwartet, String(zahl));
  }
});
await pruefung('int() und Zahl aus Text: Unterstriche nur zwischen Ziffern, ganze Zahlen aus Text, klare Fehler', () => {
  assert.equal(zahlAusText('1_000'), 1000);
  assert.equal(zahlAusText(' 1_0.5_5 '), 10.55);
  assert.equal(zahlAusText('2_0e1_0'), 2e11);
  for (const schlecht of ['_1', '1_', '1__0', '1_.5', '1._5', '_', '1e_5']) assert.throws(() => zahlAusText(schlecht), SimFehler, schlecht);
  assert.equal(ganzeZahl(' 12 '), 12);
  assert.equal(ganzeZahl('-1_0'), -10);
  assert.equal(ganzeZahl(2.9), 2);
  assert.equal(ganzeZahl(-2.9), -2);
  assert.equal(ganzeZahl(true), 1);
  for (const schlecht of ['', 'abc', '1.5', '1e3', Number.NaN, Infinity, undefined, null, [1]]) {
    assert.throws(() => ganzeZahl(schlecht), SimFehler, String(schlecht));
  }
  assert.throws(() => ganzeZahl(undefined), /noch keinen Wert/);
});
await pruefung('Vergleiche wie in Python: Inhalt statt Verweis, Zahl und Text nie gleich, nur Gleichartiges lässt sich ordnen', () => {
  assert.equal(vergleiche('EQ', [], []), true);
  assert.equal(vergleiche('EQ', [1, [2, 'a']], [1, [2, 'a']]), true);
  assert.equal(vergleiche('EQ', [1], [1, 2]), false);
  assert.equal(vergleiche('NEQ', [1], [2]), true);
  assert.equal(vergleiche('EQ', 1, '1'), false);
  assert.equal(vergleiche('EQ', true, 1), true);
  assert.equal(vergleiche('EQ', 'a', 'a'), true);
  assert.equal(vergleiche('EQ', undefined, null), true);
  assert.equal(vergleiche('EQ', undefined, 0), false);
  assert.equal(vergleiche('EQ', Number.NaN, Number.NaN), false);
  assert.equal(vergleiche('LT', [10], [9]), false);
  assert.equal(vergleiche('LT', [1, 2], [1, 3]), true);
  assert.equal(vergleiche('LTE', [1, 2], [1, 2]), true);
  assert.equal(vergleiche('GT', [1, 2, 0], [1, 2]), true);
  assert.equal(vergleiche('LT', 'apfel', 'birne'), true);
  assert.equal(vergleiche('GTE', 2, 2), true);
  assert.equal(vergleiche('LT', Number.NaN, 1), false);
  assert.throws(() => vergleiche('LT', 1, 'a'), /Eine Zahl und ein Text lassen sich nicht der Größe nach vergleichen/);
  assert.throws(() => vergleiche('GT', [1], 'a'), /Eine Liste und ein Text/);
  assert.throws(() => vergleiche('LT', undefined, 1), /noch keinen Wert/);
  assert.throws(() => vergleiche('LT', [1], ['a']), SimFehler);
  assert.throws(() => rechne('ADD', undefined, 1), /noch keinen Wert/);
  assert.throws(() => rechne('ADD', 'a', 1), /zwei Zahlen/);
  assert.equal(rechne('ADD', true, 1), 2);
});
await pruefung('Funk: Nachrichten über 29 Bytes werden wie auf dem Board abgeschnitten, Umlaute zählen doppelt, Zahlen sind kein Text', () => {
  const netz = new Funknetz();
  const a = new Maschine(netz);
  const b = new Maschine(netz);
  try {
    a.funkGruppe(3); b.funkGruppe(3);
    a.funkSenden('x'.repeat(40));
    assert.equal(b.funkNachrichtLesen(), 'x'.repeat(29));
    a.funkSenden('x'.repeat(29));
    assert.equal(b.funkNachrichtLesen(), 'x'.repeat(29));
    a.funkSenden('ä'.repeat(20)); // 40 Bytes: 14 ganze Zeichen und ein halbes
    assert.equal(b.funkNachrichtLesen(), `${'ä'.repeat(14)}�`);
    a.funkSenden('Hallo');
    assert.equal(b.funkNachrichtLesen(), 'Hallo');
    assert.throws(() => a.funkSenden(5), (e) => e instanceof SimFehler && /nur Text/.test(e.message));
    assert.throws(() => a.funkGruppe('abc'), SimFehler);
    assert.throws(() => a.funkGruppe(undefined), /noch keinen Wert/);
    a.funkGruppe('7'); assert.equal(a.funkGruppeWert, 7);
    a.funkGruppe(300); assert.equal(a.funkGruppeWert, 255);
  } finally { a.ausFunknetzEntfernen(); b.ausFunknetzEntfernen(); }
});

// Was nur der Simulator prüft: Die Attrappe der Prüfung oben nimmt auch None und Zahlen als Farbe oder Text; das echte Board
// lehnt sie ab (der Zufallsprüfer, scripts/fuzz, hat die strengere Attrappe). Hier läuft deshalb nur der Simulator.
async function simLauf(programm) {
  const ws = arbeitsraum(programm);
  const m = new Maschine();
  const angezeigt = [];
  m.laufschrift = async (wert) => { angezeigt.push(String(wert)); };
  m.atme = async () => {};
  m.zuruecksetzen();
  let fehler = null;
  try { await new AsyncFunction('m', generateSimJs(ws))(m); } catch (e) { fehler = e; }
  const rgb = [...m.rgb];
  m.ausFunknetzEntfernen(); ws.dispose();
  return { angezeigt, fehler, rgb };
}
const farbVariable = (...blocks) => mitVariable({ name: 'Signal', id: 'fv', type: 'Farbe' },
  { type: 'codelia_var_colour_declare', fields: { VAR: { id: 'fv' } }, inputs: { VALUE: inp({ type: 'codelia_var_colour_get', fields: { VAR: { id: 'fv' } } }) } }, ...blocks);
const ledAlle = farbe => ({ type: 'codelia_rgb_all', inputs: { FARBE: inp(farbe) } });
const rgbBlock = (r, g, b) => ({ type: 'codelia_colour_rgb', fields: { ROT: r, GRUEN: g, BLAU: b } });
await pruefung('Simulator: Eine Farbe muss eine Farbe sein — Variable ohne Wert und Zahl aus einer Liste sind Fehler, Tripel und #rrggbb gehen', async () => {
  const ohne = await simLauf(farbVariable(ledAlle({ type: 'codelia_var_colour_get', fields: { VAR: { id: 'fv' } } })));
  assert.ok(ohne.fehler instanceof SimFehler && /noch keinen Wert/.test(ohne.fehler.message), String(ohne.fehler));
  const zahl = await simLauf(program(ledAlle(listeGet(list(0), num(0)))));
  assert.ok(zahl.fehler instanceof SimFehler && /eine Farbe gebraucht/.test(zahl.fehler.message), String(zahl.fehler));
  const text = await simLauf(program(ledAlle(listeGet(listText('rot'), num(0)))));
  assert.ok(text.fehler instanceof SimFehler, 'ein Text, der keine Farbe ist');
  const tripel = await simLauf(program(ledAlle(rgbBlock(1, 2, 255))));
  assert.equal(tripel.fehler, null);
  assert.deepEqual(tripel.rgb, ['#0102ff', '#0102ff', '#0102ff']);
  const hex = await simLauf(program(ledAlle({ type: 'colour_picker', fields: { COLOUR: '#00FF00' } })));
  assert.equal(hex.fehler, null);
  assert.deepEqual(hex.rgb, ['#00ff00', '#00ff00', '#00ff00']);
});
await pruefung('Simulator: „zeige Text“ mit einer Variablen ohne Wert und „ändere um“ mit einem Text sind Fehler wie auf dem Board', async () => {
  const textVar = { type: 'codelia_var_text_get', fields: { VAR: { id: 'vt' } } };
  const leer = await simLauf(mitVariable({ name: 'Wort', id: 'vt', type: 'Text' },
    { type: 'codelia_var_text_declare', fields: { VAR: { id: 'vt' } }, inputs: { VALUE: inp(textVar) } }, zeigeText(textVar)));
  assert.ok(leer.fehler instanceof SimFehler && /noch keinen Wert/.test(leer.fehler.message), String(leer.fehler));
  assert.deepEqual(leer.angezeigt, []);
  const zaehler = { name: 'Rest', id: 'rv', type: 'Zahl' };
  const rest = { type: 'codelia_var_number_get', fields: { VAR: { id: 'rv' } } };
  const deklaration = { type: 'codelia_var_number_declare', fields: { VAR: { id: 'rv' } }, inputs: { VALUE: inp(num(5)) } };
  const aendere = delta => ({ type: 'codelia_var_number_change', fields: { VAR: { id: 'rv' } }, inputs: { DELTA: inp(delta) } });
  const mitText = await simLauf(mitVariable(zaehler, deklaration, aendere(listeGet(listText('x'), num(0))), show(rest)));
  assert.ok(mitText.fehler instanceof SimFehler, String(mitText.fehler));
  const mitZahl = await simLauf(mitVariable(zaehler, deklaration, aendere(num(2)), aendere(div(1, 2)), show(rest)));
  assert.equal(mitZahl.fehler, null);
  assert.deepEqual(mitZahl.angezeigt, ['7.5']);
  const text = await simLauf(program(zeigeText(textBlock('Hallo'))));
  assert.deepEqual(text.angezeigt, ['Hallo']);
});

// ---------- Phase 5: Zählvariable ----------
await pruefung('Zählschleife: Die Zählvariable ist neu oder unbenutzt, nie eine Variable des Programms', () => {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load({
      variables: [{ name: 'Punkte', id: 'p1', type: 'Zahl' }],
      blocks: { blocks: [{ type: 'codelia_on_start', inputs: { DECLARATIONS: { block: { type: 'codelia_var_number_declare', fields: { VAR: { id: 'p1' } }, inputs: { VALUE: { block: { type: 'math_number', fields: { NUM: 0 } } } } } } } }] },
    }, ws);
    const schleife1 = Blockly.serialization.blocks.append({ type: 'codelia_for' }, ws);
    const var1 = ws.getVariableById(schleife1.getFieldValue('VAR'));
    assert.notEqual(var1.getId(), 'p1', 'die Variable „Punkte“ wird nicht überschrieben');
    assert.equal(var1.type, 'Zahl');
    assert.equal(var1.name, 'i');
    // Die erste Schleife benutzt „i“ jetzt: eine zweite, etwa darin, bekommt eine andere.
    const schleife2 = Blockly.serialization.blocks.append({ type: 'codelia_for' }, ws);
    assert.notEqual(schleife2.getFieldValue('VAR'), schleife1.getFieldValue('VAR'));
    assert.notEqual(schleife2.getFieldValue('VAR'), 'p1');
    // Eine vorhandene, aber noch nirgends benutzte Zahl-Variable wird genommen, statt eine neue anzulegen.
    const rest = ws.createVariable('Rest', 'Zahl');
    const schleife3 = Blockly.serialization.blocks.append({ type: 'codelia_for' }, ws);
    assert.equal(schleife3.getFieldValue('VAR'), rest.getId());
    // Gespeicherte Programme behalten ihre Variable.
    const gespeichert = Blockly.serialization.blocks.append({ type: 'codelia_for', fields: { VAR: { id: 'p1' } } }, ws);
    assert.equal(gespeichert.getFieldValue('VAR'), 'p1');
  } finally { ws.dispose(); }
});

await pruefung('Zählschleife: Jede Schleife braucht eine eigene Zählvariable, aber gelöschte Schleifen lassen keine Variablen liegen', () => {
  const ws = new Blockly.Workspace();
  try {
    const schleifen = [];
    // Drei Schleifen hintereinander: i, j, k — je eine Variable, weil jede ihre benutzt.
    for (let n = 1; n <= 3; n++) {
      schleifen.push(Blockly.serialization.blocks.append({ type: 'codelia_for' }, ws));
      assert.equal(ws.getAllVariables().length, n, `nach ${n} Schleifen`);
    }
    assert.deepEqual(ws.getAllVariables().map((v) => v.name).sort(), ['i', 'j', 'k']);
    // Wer eine Schleife wegwirft und eine neue zieht (der Werkzeugkasten tut das bei jedem Ziehen), bekommt die frei gewordene Variable zurück.
    for (let runde = 0; runde < 5; runde++) {
      schleifen.pop().dispose();
      schleifen.push(Blockly.serialization.blocks.append({ type: 'codelia_for' }, ws));
      assert.equal(ws.getAllVariables().length, 3, `nach Wegwerfen und Neuziehen, Runde ${runde + 1}`);
    }
    // Schleifen ohne Schleifenblock im Arbeitsraum (alle gelöscht) sammeln nichts an: die drei Variablen bleiben, werden aber wieder benutzt.
    for (const s of schleifen.splice(0)) s.dispose();
    for (let n = 0; n < 3; n++) schleifen.push(Blockly.serialization.blocks.append({ type: 'codelia_for' }, ws));
    assert.equal(ws.getAllVariables().length, 3);
  } finally { ws.dispose(); }
});

await pruefung('Taste A+B: gilt nur, wenn beide zugleich gedrückt sind (gerade gedrückt und „wurde gedrückt“, jedes Mal beide Zeiger weiter)', () => {
  const m = new Maschine();
  try {
    m.zuruecksetzen();
    assert.equal(m.taste('ab', 'is_pressed'), false);
    m.tasterDruecken('a', true);
    assert.equal(m.taste('ab', 'is_pressed'), false, 'nur A');
    m.tasterDruecken('b', true);
    assert.equal(m.taste('ab', 'is_pressed'), true, 'beide');
    m.tasterDruecken('a', false); m.tasterDruecken('b', false);
    assert.equal(m.taste('ab', 'is_pressed'), false);
    // „wurde gedrückt“: beide wurden seit dem letzten Mal gedrückt; danach ist es wieder falsch. Auch A allein wird dabei verbraucht.
    assert.equal(m.taste('ab', 'was_pressed'), true);
    assert.equal(m.taste('ab', 'was_pressed'), false);
    m.tasterDruecken('a', true); m.tasterDruecken('a', false);
    assert.equal(m.taste('ab', 'was_pressed'), false, 'nur A wurde gedrückt');
    assert.equal(m.taste('b', 'was_pressed'), false);
    // Auch B allein wird verbraucht, wenn A nicht gedrückt wurde (kein Kurzschluss wie bei „and“): sonst bliebe es für später stehen.
    m.tasterDruecken('b', true); m.tasterDruecken('b', false);
    assert.equal(m.taste('ab', 'was_pressed'), false, 'nur B wurde gedrückt');
    assert.equal(m.taste('b', 'was_pressed'), false, 'B ist verbraucht');
    m.beideTasterDruecken(true);
    assert.deepEqual([m.taster.a, m.taster.b], [true, true]);
    m.beideTasterDruecken(false);
    assert.deepEqual([m.taster.a, m.taster.b], [false, false]);
  } finally { m.ausFunknetzEntfernen(); }
});
await pruefung('Taste A+B: Der Block bietet A+B an, und der Python-Text braucht beide Tasten', () => {
  const ws = arbeitsraum(program(wennZeige(tasteBlock('ab')), wennZeige(tasteBlock('ab', 'was_pressed'))));
  try {
    const python = generatePython(ws);
    assert.match(python, /\(button_a\.is_pressed\(\) and button_b\.is_pressed\(\)\)/);
    assert.match(python, /bool\(button_a\.was_pressed\(\) & button_b\.was_pressed\(\)\)/, 'beide Zeiger werden verbraucht, auch wenn A allein gedrückt wurde');
    const block = ws.getBlocksByType('codelia_button_pressed')[0];
    const optionen = block.getField('BUTTON').getOptions().map(([text, wert]) => `${text}=${wert}`);
    assert.deepEqual(optionen, ['A=a', 'B=b', 'A+B=ab']);
  } finally { ws.dispose(); }
});

await pruefung('Zufallszahl: Das Board schneidet die Grenzen mit int() ab und tauscht sie; der Simulator tut dasselbe mit dem festgelegten Zufall', () => {
  const ws = arbeitsraum(program(show(zufallBlock(num(1), num(6)))));
  const ohne = arbeitsraum(program(show(num(1))));
  try {
    const python = generatePython(ws);
    assert.match(python, /display\.scroll\(text_von\(zufall\(1, 6\)\)\)/);
    assert.match(python, /def zufall\(von, bis\):\n    von = int\(von\)\n    bis = int\(bis\)\n    if von > bis:\n        von, bis = bis, von\n    return random\.randint\(von, bis\)\n/);
    assert.match(python, /^import random$/m, 'random.randint braucht den Import');
    assert.doesNotMatch(python, /randint\(1, 6\)/);
    assert.doesNotMatch(generatePython(ohne), /zufall|random/, 'ohne Zufallsblock keine Hilfsfunktion und kein Import');
  } finally { ws.dispose(); ohne.dispose(); }
  const m = new Maschine();
  try {
    m.zufallsquelle = () => 0;
    assert.equal(m.zufallszahl(2, 5), 2);
    assert.equal(m.zufallszahl(5, 2), 2, 'vertauschte Grenzen');
    assert.equal(m.zufallszahl(5.9, 2.1), 2, 'Nachkommastellen fallen weg');
    m.zufallsquelle = () => 0.999999;
    assert.equal(m.zufallszahl(2, 5), 5);
    assert.equal(m.zufallszahl(5, 2), 5);
    assert.equal(m.zufallszahl(-3, -3), -3);
    assert.throws(() => m.zufallszahl('abc', 3), e => e instanceof SimFehler && /keine ganze Zahl/.test(e.message));
  } finally { m.ausFunknetzEntfernen(); }
});
await pruefung('Zufallszahl: Eine Variable namens „zufall“ überdeckt die Hilfsfunktion nicht', () => {
  const programm = mitVariable({ name: 'zufall', id: 'vz', type: 'Zahl' },
    { type: 'codelia_var_number_declare', fields: { VAR: { id: 'vz' } }, inputs: { VALUE: inp(zufallBlock(num(7), num(7))) } },
    show({ type: 'codelia_var_number_get', fields: { VAR: { id: 'vz' } } }));
  const ws = arbeitsraum(programm);
  try {
    const python = generatePython(ws);
    assert.match(python, /\bzufall2 = zufall\(7, 7\)/);
    const ergebnis = JSON.parse(execFileSync('python3', ['-c', pythonRunner], { input: python, encoding: 'utf8', timeout: 5000 }));
    assert.deepEqual(ergebnis, { result: ['7'], error: null });
  } finally { ws.dispose(); }
});

await pruefung('Tempo „Text schnell“: Die Laufschrift läuft fünfmal so schnell, Wartezeiten und Markierungen bleiben wie im normalen Tempo', async () => {
  const m = new Maschine();
  try {
    m.zuruecksetzen();
    m.zeitfaktor = 1;
    const wartezeiten = [];
    m.schlafe = async (ms) => { wartezeiten.push(ms); };
    await m.laufschrift('A');
    const normal = wartezeiten.length;
    assert.ok(normal > 5 && wartezeiten.every((ms) => ms === 150), `normal: ${[...new Set(wartezeiten)]}`);
    wartezeiten.length = 0;
    m.setzeTempo('schnell');
    await m.laufschrift('A');
    assert.equal(wartezeiten.length, normal, 'dieselben Schritte');
    assert.ok(wartezeiten.every((ms) => ms === 30), `schnell: ${[...new Set(wartezeiten)]}`);
    // Markierungen gibt es nur in „langsam“ und „schritt“.
    const gemeldet = [];
    m.beobachteBloecke((id) => gemeldet.push(id));
    await m.block('b1');
    assert.deepEqual(gemeldet, [], 'schnell meldet keine Blöcke');
    assert.equal(m.aktiverBlock, 'b1');
    m.setzeTempo('normal');
    wartezeiten.length = 0;
    await m.laufschrift('A');
    assert.ok(wartezeiten.every((ms) => ms === 150), 'zurück im normalen Tempo');
  } finally { m.ausFunknetzEntfernen(); }
});

if (fehlschlaege.length) {
  console.log(`\n${fehlschlaege.length} von ${bestanden + fehlschlaege.length} Prüfungen sind fehlgeschlagen:`);
  for (const { name } of fehlschlaege) console.log(`  ✗ ${name}`);
  process.exitCode = 1;
} else {
  console.log(`${bestanden} Regressionen erfolgreich geprüft.`);
}
