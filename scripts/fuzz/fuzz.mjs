// Differenzialtest „Python gegen Simulator“: erzeugt Zufallsprogramme, lässt jedes auf dem (nachgebauten)
// Board und im Simulator laufen, vergleicht die Protokolle, verkleinert Abweichungen und fasst gleiche
// Ursachen zusammen. Aufruf und Lesehilfe: scripts/fuzz/README.md.
//
//   node fuzz.mjs --seed 1-3 --anzahl 200           (über `npm run check:fuzz`, siehe README)
//
// Ergebnis in drei getrennten Abschnitten: NEU (nirgends verzeichnet), OFFEN (echte Abweichung, in
// bekannt.json vermerkt, aber noch nicht entschieden) und HINGENOMMEN (bewusst, mit Begründung).
// Beendet mit 0, wenn nichts Neues dabei ist, mit 1 bei neuen Abweichungen (mit --streng auch bei offenen,
// mit --alle-melden bei jeder) und mit 2, wenn der Test selbst nicht richtig lief.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import * as Blockly from 'blockly';
import { NEUESTE_VERSION } from '../../src/project/migrationen.ts';
import { AUSGABE, EINGANG, STANDARD_OPTIONEN, blockTypen, erzeugeProgramm, zaehleBloecke } from './generator.mjs';
import { STANDARD_GRENZEN, abweichungsArt, fuehreAlleAus, fuehreAus, lesbarerCode, rundungsGrenze, vergleiche, zeiten } from './ausfuehren.mjs';
import { alsText, gleicheKlasse, klassenSchluessel, signatur, verkleinere } from './verkleinern.mjs';

// ---------- Aufruf ----------

const STANDARD_BASELINE = 'scripts/fuzz/bekannt.json';

const HILFE = `Aufruf (vom Projektordner aus): node fuzz.mjs [Optionen]   — oder npm run check:fuzz
  --seed N | A-B | A,B,C     Startzahlen (Standard 1); jedes Programm ergibt sich aus (Seed, Nummer)
  --anzahl N                 Programme je Seed (Standard 200)
  --tiefe N                  Verschachtelungstiefe von Ausdrücken (Standard ${STANDARD_OPTIONEN.tiefe})
  --programm N               nur Programm Nr. N des (ersten) Seeds, mit allen Einzelheiten
  --zeige                    jede Gruppe ausführlich (Code und Protokolle beider Seiten)
  --json                     Ergebnis als JSON auf stdout
  --ausgeben N               Arbeitsraum von Programm Nr. N des ersten Seeds als JSON ausgeben
  --beispiele ORDNER         das kleinste Programm jeder Gruppe als <Kennung>.codelia.json ablegen (im Editor zu öffnen)
  --ohne a,b,c               Blocktypen vom Erzeugen ausnehmen (etwa ein bereits gemeldeter Fehler)
  --gemischt P               Anteil untypisierter Listenelemente an „falschen“ Stellen (Standard ${STANDARD_OPTIONEN.gemischt})
  --wagemut P                Indizes außerhalb, Teilen durch 0 … von 0 bis 1 (Standard ${STANDARD_OPTIONEN.wagemut})
  --grenzfaelle G            Gewicht der Zahlen, die genau auf einer halben vierten Nachkommastelle liegen (Standard ${STANDARD_OPTIONEN.grenzfaelle}; 0 = nie)
  --exotisch                 auch CPython-eigene Schreibweisen, negative Basis mit Bruch-Exponent, Farben in Vergleichen
  --ohne-verkleinern         Abweichungen nicht verkleinern (schnell, aber unübersichtlich)
  --versuche N               je Gruppe höchstens N Kandidaten beim Verkleinern (Standard 1500; reproduzierbar)
  --zeit S                   Notbremse für das gesamte Verkleinern in Sekunden (Standard 900; danach nicht mehr reproduzierbar)
  --stichproben N            je Sorte von Abweichung höchstens N Programme verkleinern (Standard 3)
  --grenze N                 Anzahl Anzeige- und Warteereignisse je Lauf (Standard ${STANDARD_GRENZEN.grenze})
  --baseline PFAD            andere Datei mit bekannten Unterschieden (Standard ${STANDARD_BASELINE})
  --ohne-baseline            bekannt.json nicht lesen: jede Gruppe gilt als neu
  --schreibe-baseline        neue Gruppen als „offen“ mit "TODO" in die Baseline eintragen (danach begründen!)
  --streng                   auch offene Gruppen lassen den Lauf scheitern
  --alle-melden              jede Gruppe lässt den Lauf scheitern, auch hingenommene
  --abdeckung                zeigt, wie oft jeder Blocktyp vorkam
  --selbsttest               prüft Typtabellen, Läufer, Verkleinerer, Baseline und Reproduzierbarkeit des Tests selbst
`;

function liesArgumente(argv) {
  const a = {
    seeds: [1], anzahl: 200, baseline: STANDARD_BASELINE, ohneBaseline: false, schreibeBaseline: false, streng: false, alleMelden: false,
    programm: null, zeige: false, json: false, ausgeben: null, beispiele: null, ohne: new Set(), verkleinern: true, zeit: 900,
    versuche: 1500, stichproben: 3, abdeckung: false, selbsttest: false, grenze: STANDARD_GRENZEN.grenze, generator: {},
    befehl: argv.join(' '),
  };
  const wert = (i) => {
    if (i + 1 >= argv.length) throw new Error(`Zu ${argv[i]} fehlt ein Wert.`);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    switch (k) {
      case '--seed': a.seeds = seedListe(wert(i++)); break;
      case '--anzahl': a.anzahl = Number(wert(i++)); break;
      case '--tiefe': a.generator.tiefe = Number(wert(i++)); break;
      case '--nur-neu': break; // früher nötig; das ist jetzt der Standard
      case '--schreibe-baseline': a.schreibeBaseline = true; break;
      case '--baseline': a.baseline = wert(i++); break;
      case '--ohne-baseline': a.ohneBaseline = true; break;
      case '--streng': a.streng = true; break;
      case '--alle-melden': a.alleMelden = true; break;
      case '--programm': a.programm = Number(wert(i++)); break;
      case '--zeige': a.zeige = true; break;
      case '--json': a.json = true; break;
      case '--ausgeben': a.ausgeben = Number(wert(i++)); break;
      case '--beispiele': a.beispiele = wert(i++); break;
      case '--ohne': wert(i++).split(',').filter(Boolean).forEach((t) => a.ohne.add(t)); break;
      case '--gemischt': a.generator.gemischt = Number(wert(i++)); break;
      case '--wagemut': a.generator.wagemut = Number(wert(i++)); break;
      case '--grenzfaelle': a.generator.grenzfaelle = Number(wert(i++)); break;
      case '--exotisch': a.generator.exotisch = true; break;
      case '--ohne-verkleinern': a.verkleinern = false; break;
      case '--versuche': a.versuche = Number(wert(i++)); break;
      case '--zeit': a.zeit = Number(wert(i++)); break;
      case '--stichproben': a.stichproben = Number(wert(i++)); break;
      case '--grenze': a.grenze = Number(wert(i++)); break;
      case '--abdeckung': a.abdeckung = true; break;
      case '--selbsttest': a.selbsttest = true; break;
      case '--hilfe': case '-h': case '--help': process.stdout.write(HILFE); process.exit(0); break;
      default: throw new Error(`Unbekannte Option ${k}. Mit --hilfe gibt es eine Übersicht.`);
    }
  }
  if (a.ohne.size) a.generator.ohne = a.ohne;
  for (const [name, wertZahl] of Object.entries({ anzahl: a.anzahl, zeit: a.zeit, versuche: a.versuche, stichproben: a.stichproben, grenze: a.grenze })) {
    if (!Number.isFinite(wertZahl) || wertZahl < 0) throw new Error(`Ungültiger Wert für ${name}.`);
  }
  for (const [name, wertZahl] of Object.entries(a.generator)) {
    if (typeof wertZahl === 'number' && !Number.isFinite(wertZahl)) throw new Error(`Ungültiger Wert für ${name}.`);
  }
  return a;
}

function seedListe(text) {
  const liste = [];
  for (const teil of text.split(',')) {
    const bereich = /^(-?\d+)-(\d+)$/.exec(teil);
    if (bereich) { for (let s = Number(bereich[1]); s <= Number(bereich[2]); s++) liste.push(s); } else liste.push(Number(teil));
  }
  if (!liste.length || liste.some((s) => !Number.isInteger(s))) throw new Error(`Ungültiger Seed: ${text}`);
  return liste;
}

// ---------- Baseline ----------

const STATI = ['offen', 'hingenommen'];

/**
 * bekannt.json: { format: 2, eintraege: [...] }. Jeder Eintrag hat id, status ("hingenommen" oder "offen"),
 * warum und eine Regel (siehe passtEintrag) oder eine genaue `signatur`. Fehler im Aufbau sind Fehler des Tests.
 */
export function pruefeBaseline(daten, pfad = 'bekannt.json') {
  if (!daten || typeof daten !== 'object' || !Array.isArray(daten.eintraege)) throw new Error(`${pfad}: "eintraege" fehlt.`);
  const ids = new Set();
  for (const [i, e] of daten.eintraege.entries()) {
    const wo = `${pfad}, Eintrag ${i + 1}${e?.id ? ` (${e.id})` : ''}`;
    if (typeof e?.id !== 'string' || !e.id) throw new Error(`${wo}: "id" fehlt.`);
    if (ids.has(e.id)) throw new Error(`${wo}: die id kommt zweimal vor.`);
    ids.add(e.id);
    if (!STATI.includes(e.status)) throw new Error(`${wo}: "status" muss "hingenommen" oder "offen" sein.`);
    if (typeof e.warum !== 'string' || !e.warum.trim()) throw new Error(`${wo}: "warum" fehlt.`);
    for (const schluessel of ['python', 'sim', 'fehlerPython', 'fehlerSim', 'programm']) {
      if (e[schluessel] !== undefined) {
        try { new RegExp(e[schluessel], 's'); } catch (fehler) { throw new Error(`${wo}: "${schluessel}" ist kein gültiger regulärer Ausdruck (${fehler.message}).`); }
      }
    }
    const regeln = ['art', 'tie', 'python', 'sim', 'fehlerPython', 'fehlerSim', 'enthaelt', 'enthaeltNicht', 'programm', 'gleichNachZahlen'].filter((s) => e[s] !== undefined);
    if (!e.signatur && !regeln.length) throw new Error(`${wo}: weder "signatur" noch eine Regel (art, python, sim, programm …).`);
  }
  return daten;
}

function liesBaseline(pfad) {
  if (!existsSync(pfad)) return { format: 2, eintraege: [] };
  let daten;
  try { daten = JSON.parse(readFileSync(pfad, 'utf8')); } catch (fehler) { throw new Error(`${pfad}: ${fehler.message}`); }
  return pruefeBaseline(daten, pfad);
}

function alsListe(wert) { return wert === undefined ? null : [].concat(wert); }

/** Zahlen in einem Protokolleintrag auf sieben gültige Stellen und ohne „.0“, wie das Board eine Kommazahl in einer Liste schreibt. */
function zahlenGeglaettet(zeile) {
  return zeile.replace(/(?<![\w.])-?\d+(?:\.\d+)?(?:e[+-]?\d+)?(?![\w.])/g, (t) => String(Number(Number(t).toPrecision(7))));
}

/**
 * Passt ein Baseline-Eintrag auf diese Gruppe? Eine Regel besteht aus beliebig vielen Teilen, alle müssen passen:
 *  art              ereignis, rundung, funk-gekuerzt, zusatz-sim, zusatz-python, python-bricht-ab, sim-bricht-ab, zeit, generator (auch eine Liste)
 *  tie              nur bei art rundung: "genau" (ungerades Vielfaches von 1/32, genau halbe Stelle) oder "ungenau" (auch eine Liste)
 *  python, sim      regulärer Ausdruck für den ersten abweichenden Protokolleintrag (null wird zu „“)
 *  fehlerPython, fehlerSim   regulärer Ausdruck für die Fehlermeldung
 *  enthaelt, enthaeltNicht   Blocktypen im kleinsten Programm
 *  programm         regulärer Ausdruck für den Programmtext (alsText)
 *  gleichNachZahlen true: beide Einträge sind gleich, wenn man jede Zahl auf sieben gültige Stellen rundet und ohne „.0“
 *                   schreibt (1.0 gegen 1, 0.3333333333333333 gegen 0.3333333). Jede andere Abweichung in der Zeile passt nicht.
 * Alternativ `signatur`: genau eine Gruppe (so schreibt --schreibe-baseline).
 */
export function passtEintrag(eintrag, gruppe) {
  if (eintrag.signatur) return eintrag.signatur === gruppe.signatur;
  const a = gruppe.abweichung;
  let pruefungen = 0;
  const arten = alsListe(eintrag.art);
  if (arten) { pruefungen++; if (!arten.includes(a.art)) return false; }
  const ties = alsListe(eintrag.tie);
  if (ties) { pruefungen++; if (!ties.includes(a.tie ?? null)) return false; }
  for (const [schluessel, wert] of [['python', a.python], ['sim', a.sim], ['fehlerPython', a.fehlerPython], ['fehlerSim', a.fehlerSim]]) {
    if (eintrag[schluessel] === undefined) continue;
    pruefungen++;
    if (!new RegExp(eintrag[schluessel], 's').test(wert ?? '')) return false;
  }
  const enthaelt = alsListe(eintrag.enthaelt);
  if (enthaelt) { pruefungen++; if (!enthaelt.every((t) => gruppe.typen.has(t))) return false; }
  const nicht = alsListe(eintrag.enthaeltNicht);
  if (nicht) { pruefungen++; if (nicht.some((t) => gruppe.typen.has(t))) return false; }
  const text = eintrag.programm;
  if (text !== undefined) { pruefungen++; if (!new RegExp(text, 's').test(gruppe.programmText)) return false; }
  if (eintrag.gleichNachZahlen) {
    pruefungen++;
    if (typeof a.python !== 'string' || typeof a.sim !== 'string' || zahlenGeglaettet(a.python) !== zahlenGeglaettet(a.sim)) return false;
  }
  return pruefungen > 0;
}

/** Sortiert Gruppen nach der Baseline in neu, offen und hingenommen; der erste passende Eintrag gilt. */
export function ordneNachBaseline(gruppen, baseline) {
  const benutzt = new Set();
  for (const g of gruppen) {
    g.bekannt = baseline.eintraege.find((e) => passtEintrag(e, g)) ?? null;
    if (g.bekannt) benutzt.add(g.bekannt.id);
  }
  return {
    neu: gruppen.filter((g) => !g.bekannt),
    offen: gruppen.filter((g) => g.bekannt?.status === 'offen'),
    hingenommen: gruppen.filter((g) => g.bekannt?.status === 'hingenommen'),
    ungenutzt: baseline.eintraege.filter((e) => !benutzt.has(e.id)),
  };
}

/** Wie viele Funde den Lauf scheitern lassen: Neues immer, Offenes nur mit --streng, alles mit --alle-melden. */
export function meldepflichtigeFunde(args, gruppen, abschnitte, unverkleinert) {
  return args.alleMelden ? gruppen.length + unverkleinert
    : abschnitte.neu.length + unverkleinert + (args.streng ? abschnitte.offen.length : 0);
}

// ---------- Ablauf ----------

/** Eine Gruppe pro Kennung; gleiche Ursache (laut Verkleinerung) landet in derselben Gruppe. */
class Gruppe {
  constructor(sig, minimal, abweichung, ergebnis, info = {}) {
    this.signatur = sig;
    this.id = createHash('sha1').update(sig).digest('hex').slice(0, 8);
    this.minimal = minimal;
    this.abweichung = abweichung;
    this.ergebnis = ergebnis;
    this.typen = blockTypen(minimal);
    this.programmText = alsText(minimal);
    this.beispiele = [];
    this.geschaetzt = 0;
    this.bekannt = null;
    this.vorher = info.vorher ?? zaehleBloecke(minimal);
    this.abgebrochen = info.abgebrochen ?? null;
  }
}

const vorSchluessel = klassenSchluessel;

function jetzt() { return performance.now(); }

/** So viele Verkleinerungen laufen zugleich (jede wartet die meiste Zeit auf einen Python-Prozess). */
const PARALLEL = 4;

/** Wendet `arbeit` auf alle Einträge an, höchstens `n` gleichzeitig. */
async function gleichzeitig(eintraege, n, arbeit) {
  let naechster = 0;
  const arbeiter = Array.from({ length: Math.min(n, eintraege.length) }, async () => {
    while (naechster < eintraege.length) await arbeit(eintraege[naechster++]);
  });
  await Promise.all(arbeiter);
}
function sekunden(ms) { return (ms / 1000).toFixed(1); }

/**
 * Der eigentliche Lauf, ohne Ausgabe: erzeugen, ausführen, verkleinern, gruppieren, mit der Baseline abgleichen.
 * Gibt zurück: { zusammenfassung, gruppen, abschnitte: {neu, offen, hingenommen, ungenutzt}, statistik, unverkleinert }.
 */
export async function fuehreLaufAus(args, fortschritt = () => {}) {
  const baseline = args.ohneBaseline ? { format: 2, eintraege: [] } : liesBaseline(args.baseline);
  const lauf0 = jetzt();
  const gruppeNachSig = new Map();
  const statistik = { programme: 0, gleich: 0, abweichend: 0, verworfen: {}, ungueltig: [], abdeckung: new Map(), arten: {} };
  const abweichende = [];
  const grenzen = { grenze: args.grenze };
  let gesamtBloecke = 0;

  // 1. Erzeugen und ausführen, in Stapeln
  const aufgaben = [];
  for (const seed of args.seeds) {
    if (args.programm !== null) { aufgaben.push({ seed, index: args.programm }); break; }
    for (let index = 0; index < args.anzahl; index++) aufgaben.push({ seed, index });
  }
  const STAPEL = 150;
  for (let i = 0; i < aufgaben.length; i += STAPEL) {
    const teil = aufgaben.slice(i, i + STAPEL);
    const programme = teil.map(({ seed, index }) => erzeugeProgramm(seed, index, args.generator));
    const ergebnisse = await fuehreAlleAus(programme, grenzen);
    for (let k = 0; k < teil.length; k++) {
      const r = ergebnisse[k];
      statistik.programme++;
      gesamtBloecke += zaehleBloecke(programme[k]);
      for (const t of blockTypen(programme[k])) statistik.abdeckung.set(t, (statistik.abdeckung.get(t) ?? 0) + 1);
      if (r.verworfen) {
        statistik.verworfen[r.verworfen] = (statistik.verworfen[r.verworfen] ?? 0) + 1;
        if (r.ungueltig) statistik.ungueltig.push({ ...teil[k], meldung: r.ungueltig });
        continue;
      }
      if (r.gleich) { statistik.gleich++; continue; }
      statistik.abweichend++;
      const art = abweichungsArt(r.abweichung);
      statistik.arten[art] = (statistik.arten[art] ?? 0) + 1;
      abweichende.push({ ...teil[k], programm: programme[k], ergebnis: r, bloecke: zaehleBloecke(programme[k]) });
    }
    fortschritt(`${Math.min(i + STAPEL, aufgaben.length)}/${aufgaben.length} Programme gelaufen`);
  }
  const t1 = jetzt();

  // 2. Verkleinern und zusammenfassen. Die Reihenfolge ist fest (klein zuerst, dann Seed und Nummer), damit
  //    bei gleichem Seed dieselben Programme verkleinert werden.
  const bis = Date.now() + args.zeit * 1000;
  const sorten = new Map();
  const reihenfolge = (x, y) => x.bloecke - y.bloecke || x.seed - y.seed || x.index - y.index;
  for (const a of abweichende.sort(reihenfolge)) {
    const schluessel = vorSchluessel(a.ergebnis.abweichung);
    if (!sorten.has(schluessel)) sorten.set(schluessel, []);
    sorten.get(schluessel).push(a);
  }
  let unverkleinert = 0;
  let zeitAbbruch = false;

  // 2a. Je Sorte die ersten `stichproben` Programme verkleinern, mehrere gleichzeitig. Das Ergebnis hängt nicht von
  //     der Reihenfolge ab, in der die Aufgaben fertig werden: Sie werden unten in fester Reihenfolge ausgewertet.
  const zuVerkleinern = [];
  for (const [, mitglieder] of sorten) {
    for (let i = 0; i < mitglieder.length && args.verkleinern && i < args.stichproben; i++) zuVerkleinern.push(mitglieder[i]);
  }
  const verkleinert = new Map();
  await gleichzeitig(zuVerkleinern, PARALLEL, async (a) => {
    if (Date.now() >= bis) { zeitAbbruch = true; return; }
    const kleiner = await verkleinere(a.programm, a.ergebnis.abweichung, { lauf: grenzen, bis, maxVersuche: args.versuche });
    if (kleiner.abgebrochen === 'zeit') zeitAbbruch = true;
    verkleinert.set(a, { kleiner, ergebnis: await fuehreAus(kleiner.programm, grenzen) });
    fortschritt(`${verkleinert.size}/${zuVerkleinern.length} Abweichungen verkleinert`);
  });

  // 2b. Gruppen bilden, in fester Reihenfolge.
  for (const [, mitglieder] of sorten) {
    const ergebnisseDerSorte = [];
    for (const a of mitglieder) {
      const neueGruppe = (sig, minimal, abw, ergebnis, info) => {
        let gruppe = gruppeNachSig.get(sig);
        if (!gruppe) { gruppe = new Gruppe(sig, minimal, abw, ergebnis, info); gruppeNachSig.set(sig, gruppe); }
        gruppe.beispiele.push({ seed: a.seed, index: a.index });
        return gruppe;
      };
      const fertig = verkleinert.get(a);
      if (fertig) {
        const { kleiner, ergebnis: r } = fertig;
        const gleich = r.abweichung && gleicheKlasse(a.ergebnis.abweichung, r.abweichung);
        const abw = gleich ? r.abweichung : a.ergebnis.abweichung;
        const minimal = gleich ? kleiner.programm : a.programm;
        const ergebnis = gleich ? r : a.ergebnis;
        ergebnisseDerSorte.push(neueGruppe(signatur(abw, minimal), minimal, abw, ergebnis, { vorher: a.bloecke, abgebrochen: kleiner.abgebrochen }));
      } else if (!args.verkleinern) {
        neueGruppe(signatur(a.ergebnis.abweichung, a.programm), a.programm, a.ergebnis.abweichung, a.ergebnis, { vorher: a.bloecke });
      } else {
        // Nicht einzeln verkleinert: zur häufigsten Gruppe derselben Sorte, falls es schon eine gibt.
        const haeufigste = modus(ergebnisseDerSorte);
        if (haeufigste) { haeufigste.geschaetzt++; haeufigste.beispiele.push({ seed: a.seed, index: a.index }); } else unverkleinert++;
      }
    }
  }
  const t2 = jetzt();

  // 3. Mit der Baseline abgleichen
  const gruppen = [...gruppeNachSig.values()].sort((x, y) => y.beispiele.length - x.beispiele.length || (x.id < y.id ? -1 : 1));
  const abschnitte = ordneNachBaseline(gruppen, baseline);

  const zusammenfassung = {
    befehl: args.befehl, seeds: args.seeds, anzahl: args.anzahl, programme: statistik.programme, gleich: statistik.gleich,
    abweichend: statistik.abweichend, verworfen: statistik.verworfen, gruppen: gruppen.length, neu: abschnitte.neu.length,
    offen: abschnitte.offen.length, hingenommen: abschnitte.hingenommen.length, unverkleinert, zeitAbbruch, arten: statistik.arten,
    dauerSekunden: { gesamt: (jetzt() - lauf0) / 1000, ausfuehren: (t1 - lauf0) / 1000, verkleinern: (t2 - t1) / 1000, python: zeiten.python / 1000, simulator: zeiten.sim / 1000, erzeugen: zeiten.erzeugen / 1000 },
    blockTypen: statistik.abdeckung.size, bloeckeJeProgramm: gesamtBloecke / Math.max(1, statistik.programme),
  };
  return { zusammenfassung, gruppen, abschnitte, statistik, baseline };
}

async function lauf(args) {
  const fortschritt = args.json ? () => {} : (text) => process.stderr.write(`\r  ${text}`);
  const ergebnis = await fuehreLaufAus(args, fortschritt);
  if (!args.json) process.stderr.write('\n');
  const { zusammenfassung: z, gruppen, abschnitte, statistik, baseline } = ergebnis;

  if (args.schreibeBaseline) schreibeBaseline(args.baseline, baseline, abschnitte.neu);
  if (args.beispiele) schreibeBeispiele(args.beispiele, gruppen);

  if (args.json) {
    process.stdout.write(JSON.stringify({ zusammenfassung: z, gruppen: gruppen.map((g) => gruppeAlsJson(g)), ungenutzt: abschnitte.ungenutzt.map((e) => e.id) }, null, 2) + '\n');
  } else {
    bericht(args, ergebnis);
  }

  if (statistik.ungueltig.length) {
    process.stderr.write(`\nFEHLER im Test: ${statistik.ungueltig.length} erzeugte Programme ließen sich nicht laden (Erzeuger und Blockdefinitionen passen nicht zusammen). Erstes:\n  ${JSON.stringify(statistik.ungueltig[0])}\n`);
    return 2;
  }
  // Wird fast alles verworfen, taugt der Lauf nichts (kein python3, Vorbau des Generators geändert …): kein stilles Grün.
  const verworfen = Object.values(z.verworfen).reduce((a, b) => a + b, 0);
  if (z.programme >= 10 && verworfen * 2 > z.programme) {
    process.stderr.write(`\nFEHLER im Test: ${verworfen} von ${z.programme} Programmen wurden verworfen (${Object.entries(z.verworfen).map(([k, v]) => `${v}× ${k}`).join(', ')}). Ein solcher Lauf sagt nichts.\n`);
    return 2;
  }
  return meldepflichtigeFunde(args, gruppen, abschnitte, z.unverkleinert) > 0 ? 1 : 0;
}

function modus(gruppen) {
  const zaehler = new Map();
  for (const g of gruppen) zaehler.set(g, (zaehler.get(g) ?? 0) + 1);
  let beste = null;
  for (const [g, n] of zaehler) if (!beste || n > beste[1]) beste = [g, n];
  return beste?.[0] ?? null;
}

function schreibeBaseline(pfad, baseline, neue) {
  if (!neue.length) { process.stderr.write('Nichts Neues: die Baseline bleibt unverändert.\n'); return; }
  for (const g of neue) {
    baseline.eintraege.push({
      id: `auto-${g.id}`,
      status: 'offen',
      warum: 'TODO: Ursache klären. Entweder im Produkt beheben und den Eintrag löschen, oder hinnehmen (status "hingenommen", Begründung und Verweis auf docs/DATENTYPEN.md).',
      signatur: g.signatur,
      beispiel: g.programmText,
      beispielPython: g.abweichung.python, beispielSim: g.abweichung.sim,
    });
  }
  const text = JSON.stringify({ ...baseline, format: 2 }, null, 2) + '\n';
  writeFileSync(pfad, text);
  process.stderr.write(`${neue.length} Gruppen als „offen“ in ${pfad} eingetragen. Bitte die "warum"-Texte ausfüllen.\n`);
}

/** Das kleinste Programm jeder Gruppe als Projektdatei: im Editor über „Öffnen“ zu laden. */
function schreibeBeispiele(ordner, gruppen) {
  mkdirSync(ordner, { recursive: true });
  for (const g of gruppen) {
    const projekt = {
      id: `fuzz-${g.id}`, formatVersion: NEUESTE_VERSION, name: `Fuzz ${g.id}`, stufe: 'alles',
      geaendertAm: '2000-01-01T00:00:00.000Z', workspace: g.minimal,
    };
    writeFileSync(resolve(ordner, `${g.id}.codelia.json`), JSON.stringify(projekt, null, 2) + '\n');
  }
  process.stderr.write(`${gruppen.length} Beispiele in ${ordner} abgelegt.\n`);
}

function gruppeAlsJson(g) {
  const code = lesbarerCode(g.ergebnis.code);
  return {
    id: g.id, signatur: g.signatur, bekannt: g.bekannt?.id ?? null, status: g.bekannt?.status ?? 'neu', anzahl: g.beispiele.length,
    geschaetzt: g.geschaetzt, beispiele: g.beispiele.slice(0, 12), art: g.abweichung.art, abweichung: g.abweichung,
    programm: g.programmText, bloecke: zaehleBloecke(g.minimal), vorher: g.vorher, python: code.python, js: code.js,
    protokollPython: g.ergebnis.python?.log, protokollSim: g.ergebnis.sim?.log, arbeitsraum: g.minimal,
  };
}

// ---------- Bericht ----------

function einruecken(text, tiefe = 4) {
  return text.split('\n').map((z) => ' '.repeat(tiefe) + z).join('\n');
}

function kurz(liste, um, n = 4) {
  if (!liste) return '(kein Lauf)';
  const von = Math.max(0, um - n);
  const teil = liste.slice(von, um + 2).map((e, i) => `${von + i === um ? '>' : ' '}${von + i}: ${JSON.stringify(e)}`);
  return (von > 0 ? ['  …'] : []).concat(teil, liste.length > um + 2 ? ['  …'] : []).join('\n');
}

function gruppenKopf(g, etikett) {
  const a = g.abweichung;
  const zeilen = [];
  zeilen.push(`\n== ${etikett} [${g.id}] ${abweichungsArt(a)} — ${g.beispiele.length} Programme${g.geschaetzt ? ` (davon ${g.geschaetzt} nur zugeordnet)` : ''}`);
  zeilen.push(`   Beispiele (Seed:Nr): ${g.beispiele.slice(0, 8).map((b) => `${b.seed}:${b.index}`).join(' ')}${g.beispiele.length > 8 ? ' …' : ''}`);
  zeilen.push(`   Eintrag ${a.index}: Python ${JSON.stringify(a.python)}  Simulator ${JSON.stringify(a.sim)}`);
  if (a.fehlerPython || a.fehlerSim) zeilen.push(`   Fehler: Python ${a.fehlerPython ?? '–'}  Simulator ${a.fehlerSim ?? '–'}`);
  return zeilen;
}

function bericht(args, ergebnis) {
  const { zusammenfassung: z, gruppen, abschnitte, statistik } = ergebnis;
  const aus = (text) => process.stdout.write(text + '\n');
  aus(`Differenzialtest Python gegen Simulator — Seeds ${args.seeds.join(',')}, ${args.programm !== null ? `Programm ${args.programm}` : `${args.anzahl} Programme je Seed`}`);
  aus(`  Optionen:    ${args.befehl || '(Standard)'}   (derselbe Aufruf wiederholt den Lauf)`);
  aus(`  Programme:   ${z.programme} (Ø ${z.bloeckeJeProgramm.toFixed(0)} Blöcke, ${z.blockTypen} Blocktypen)`);
  aus(`  gleich:      ${z.gleich}`);
  aus(`  abweichend:  ${z.abweichend}  ${Object.entries(z.arten).map(([k, v]) => `${k}=${v}`).join(' ')}`);
  const verworfen = Object.entries(z.verworfen);
  if (verworfen.length) aus(`  verworfen:   ${verworfen.map(([k, v]) => `${v}× ${k}`).join(', ')}`);
  aus(`  Gruppen:     ${z.gruppen}: ${z.neu} neu, ${z.offen} offen, ${z.hingenommen} hingenommen${z.unverkleinert ? `; ${z.unverkleinert} Programme ohne Gruppe (Zeit oder Stichprobe)` : ''}`);
  const d = z.dauerSekunden;
  aus(`  Dauer:       ${sekunden(d.gesamt * 1000)} s (Ausführen ${sekunden(d.ausfuehren * 1000)}, Verkleinern ${sekunden(d.verkleinern * 1000)}; Rechenzeit, beim Verkleinern gleichzeitig: Python ${sekunden(d.python * 1000)}, Simulator ${sekunden(d.simulator * 1000)}, Code erzeugen ${sekunden(d.erzeugen * 1000)})`);
  if (z.zeitAbbruch) aus('  Achtung:     Die Zeitgrenze fürs Verkleinern wurde erreicht; dieser Lauf ist nicht reproduzierbar. Mit --zeit mehr Zeit geben.');
  const unfertig = gruppen.filter((g) => g.abgebrochen === 'versuche').length;
  if (unfertig) aus(`  Hinweis:     ${unfertig} Gruppen sind nach ${args.versuche} Versuchen nicht ganz klein (mit --versuche mehr erlauben).`);

  if (args.abdeckung) {
    aus('\nBlocktypen (Programme, die sie enthalten):');
    const zeilen = [...statistik.abdeckung].sort((a, b) => b[1] - a[1]).map(([t, n]) => `  ${String(n).padStart(5)}  ${t}`);
    aus(zeilen.join('\n'));
    const bekannteTypen = new Set([...Object.keys(AUSGABE), ...Object.keys(EINGANG)]);
    const fehlt = [...bekannteTypen].filter((t) => !statistik.abdeckung.has(t));
    if (fehlt.length) aus(`  nie vorgekommen: ${fehlt.join(', ')}`);
  }

  const mitProgramm = (g, zeilen, ausfuehrlich) => {
    zeilen.push(`   Programm (verkleinert von ${g.vorher} auf ${zaehleBloecke(g.minimal)} Blöcke):`);
    zeilen.push(einruecken(g.programmText, 6));
    if (ausfuehrlich) {
      const code = lesbarerCode(g.ergebnis.code);
      zeilen.push('   Python:', einruecken(code.python, 6), '   JavaScript (Simulator):', einruecken(code.js, 6));
      zeilen.push('   Protokoll Python:', einruecken(kurz(g.ergebnis.python?.log, g.abweichung.index), 6));
      zeilen.push('   Protokoll Simulator:', einruecken(kurz(g.ergebnis.sim?.log, g.abweichung.index), 6));
    }
  };

  aus(`\n────────── NEU: nirgends verzeichnet (${abschnitte.neu.length}) ──────────`);
  if (!abschnitte.neu.length) aus('  keine');
  for (const g of abschnitte.neu) {
    const zeilen = gruppenKopf(g, 'NEU');
    mitProgramm(g, zeilen, true);
    aus(zeilen.join('\n'));
  }
  if (abschnitte.neu.length) aus(`\nNachstellen: npm run check:fuzz -- --seed <Seed> --programm <Nr> --zeige   (Arbeitsraum als JSON: --ausgeben <Nr>; kleinste Fassung zum Öffnen im Editor: --beispiele <Ordner>)`);

  aus(`\n────────── OFFEN: echte Abweichungen, in bekannt.json vermerkt, noch nicht entschieden (${abschnitte.offen.length}) ──────────`);
  if (!abschnitte.offen.length) aus('  keine');
  for (const g of abschnitte.offen) {
    const zeilen = gruppenKopf(g, `OFFEN ${g.bekannt.id}`);
    zeilen.push(`   warum offen: ${g.bekannt.warum}`);
    mitProgramm(g, zeilen, args.zeige);
    aus(zeilen.join('\n'));
  }

  aus(`\n────────── HINGENOMMEN: bewusst, laut docs/DATENTYPEN.md (${abschnitte.hingenommen.length}) ──────────`);
  if (!abschnitte.hingenommen.length) aus('  keine');
  for (const g of abschnitte.hingenommen) {
    const zeilen = gruppenKopf(g, `HINGENOMMEN ${g.bekannt.id}`);
    zeilen.push(`   warum: ${g.bekannt.warum}`);
    if (g.bekannt.quelle) zeilen.push(`   Quelle: ${g.bekannt.quelle}`);
    mitProgramm(g, zeilen, args.zeige);
    aus(zeilen.join('\n'));
  }

  if (abschnitte.ungenutzt.length) {
    aus(`\nEinträge in bekannt.json ohne Treffer in diesem Lauf: ${abschnitte.ungenutzt.map((e) => e.id).join(', ')}`);
    aus('  (Bei kleinen Läufen normal. Bleibt ein Eintrag über viele Läufe ohne Treffer, ist die Abweichung wohl behoben: Eintrag löschen.)');
  }
}

// ---------- Selbsttest ----------

async function selbsttest() {
  let fehler = 0;
  const pruefung = (name, ok, info = '') => {
    process.stdout.write(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ` ${info}`}\n`);
    if (!ok) fehler++;
  };

  // 1. Die Typtabellen des Erzeugers gegen die echten Blockdefinitionen
  const ws = new Blockly.Workspace();
  const check = (c) => (c === null ? null : (c.length === 1 ? c[0] : c));
  const abweichungen = [];
  for (const [typ, ausgabe] of Object.entries(AUSGABE)) {
    const b = ws.newBlock(typ);
    const echt = b.outputConnection?.getCheck() ?? null;
    if (JSON.stringify(check(echt)) !== JSON.stringify(ausgabe)) abweichungen.push(`Ausgabe ${typ}: Tabelle ${JSON.stringify(ausgabe)}, Blockly ${JSON.stringify(check(echt))}`);
  }
  for (const [typ, eingaenge] of Object.entries(EINGANG)) {
    const b = ws.newBlock(typ);
    if (typ === 'text_join' || typ === 'lists_create_with') b.loadExtraState?.({ itemCount: 2 });
    for (const [name, erwartet] of Object.entries(eingaenge)) {
      const echterName = /^(IF|ADD)$/.test(name) ? `${name}0` : name;
      const eingang = b.getInput(echterName);
      if (!eingang) { abweichungen.push(`Eingang ${typ}.${echterName} gibt es nicht`); continue; }
      const echt = eingang.connection?.getCheck() ?? null;
      if (JSON.stringify(check(echt)) !== JSON.stringify(erwartet)) abweichungen.push(`Eingang ${typ}.${echterName}: Tabelle ${JSON.stringify(erwartet)}, Blockly ${JSON.stringify(check(echt))}`);
    }
  }
  ws.dispose();
  pruefung('Typtabellen des Erzeugers stimmen mit den Blockdefinitionen überein', abweichungen.length === 0, `\n    ${abweichungen.join('\n    ')}`);

  // 2. Erzeuger: gleiche Eingabe, gleiches Programm; alle Programme laden
  const eins = JSON.stringify(erzeugeProgramm(7, 3));
  pruefung('Gleicher (Seed, Nummer) ergibt dasselbe Programm', eins === JSON.stringify(erzeugeProgramm(7, 3)) && eins !== JSON.stringify(erzeugeProgramm(7, 4)));
  const proben = Array.from({ length: 150 }, (_, i) => erzeugeProgramm(99, i));
  const geladen = await fuehreAlleAus(proben);
  const ungueltig = geladen.filter((r) => r.ungueltig);
  pruefung('150 Zufallsprogramme laden in Blockly (Typen und Anschlüsse stimmen)', ungueltig.length === 0, ungueltig[0]?.ungueltig);
  const typen = new Set();
  proben.forEach((p) => blockTypen(p).forEach((t) => typen.add(t)));
  const unbenutzt = Object.keys(AUSGABE).filter((t) => !typen.has(t));
  pruefung('Die Proben nutzen alle Ausdrucksblöcke der Tabelle', unbenutzt.length === 0, unbenutzt.join(', '));

  // 3. Läufer: Programme mit bekannter Antwort
  const num = (n) => ({ type: 'math_number', id: `n${n}`, fields: { NUM: n } });
  const programm = (...bloecke) => {
    let kette;
    for (const b of [...bloecke].reverse()) kette = { ...b, ...(kette ? { next: { block: kette } } : {}) };
    return { blocks: { languageVersion: 0, blocks: [{ type: 'codelia_on_start', id: 'start', ...(kette ? { next: { block: kette } } : {}) }] } };
  };
  const zeige = (b, id) => ({ type: 'codelia_display_number', id, inputs: { NUM: { block: b } } });
  const geteilt = { type: 'math_arithmetic', id: 'a', fields: { OP: 'DIVIDE' }, inputs: { A: { block: num(6) }, B: { block: num(2) } } };
  const gleich = await fuehreAus(programm(zeige(geteilt, 'z1')));
  pruefung('Läufer: „6 geteilt durch 2“ zeigt auf beiden Seiten „3“', gleich.gleich && gleich.python.log.join() === 'text:3' && gleich.sim.log.join() === 'text:3', JSON.stringify(gleich.python.log));
  const nullTeiler = { type: 'math_arithmetic', id: 'a', fields: { OP: 'DIVIDE' }, inputs: { A: { block: num(1) }, B: { block: num(0) } } };
  const fehlerLauf = await fuehreAus(programm(zeige(num(5), 'z1'), zeige(nullTeiler, 'z2')));
  pruefung('Läufer: Teilen durch 0 endet auf beiden Seiten mit Fehler, Protokoll bis dahin gleich',
    fehlerLauf.gleich && fehlerLauf.python.error?.startsWith('ZeroDivisionError') && fehlerLauf.sim.error?.startsWith('SimFehler') && fehlerLauf.python.log.join() === 'text:5',
    JSON.stringify([fehlerLauf.python, fehlerLauf.sim]));
  const ledAlle = (id, farbe) => ({ type: 'codelia_rgb_all', id, inputs: { FARBE: { block: { type: 'colour_picker', id: `${id}f`, fields: { COLOUR: farbe } } } } });
  const leds = await fuehreAus(programm(ledAlle('l1', '#ff0000'), { type: 'codelia_rgb_off', id: 'l2' }, ledAlle('l3', '#00ff00')));
  pruefung('Läufer: „LEDs aus“ schreibt wie der Treiber der Firmware selbst (clear ruft write), auf beiden Seiten',
    leds.gleich && leds.python.log.join('|') === 'leds:#ff0000,#ff0000,#ff0000|leds:-,-,-|leds:#00ff00,#00ff00,#00ff00', JSON.stringify([leds.abweichung, leds.python.log]));
  const funktion = {
    type: 'procedures_defnoreturn', id: 'fd', x: 400, y: 20, fields: { NAME: 'tick' },
    inputs: { STACK: { block: zeige(num(9), 'fz') } },
  };
  const mitFunktion = programm({ type: 'procedures_callnoreturn', id: 'fa', extraState: { name: 'tick' } }, zeige(num(1), 'z1'));
  mitFunktion.blocks.blocks.push(funktion);
  const aufruf = await fuehreAus(mitFunktion);
  pruefung('Läufer: eine eigene Funktion läuft auf beiden Seiten (der Simulator ruft sie asynchron auf)', aufruf.gleich && aufruf.python.log.join() === 'text:9,text:1', JSON.stringify([aufruf.abweichung, aufruf.python.log, aufruf.sim.log, aufruf.sim.error]));

  // 4. Ein absichtlich kaputter Simulator muss auffallen, und der Verkleinerer muss das Programm schrumpfen
  const sabotage = { maschine: (m) => { const alt = m.text.bind(m); m.text = (w) => (w === 7 ? 'sieben' : alt(w)); } };
  const mitSieben = programm(zeige(num(1), 'a1'), zeige(num(2), 'a2'), zeige({ type: 'math_arithmetic', id: 'p', fields: { OP: 'ADD' }, inputs: { A: { block: num(3) }, B: { block: num(4) } } }, 'a3'), zeige(num(5), 'a4'));
  const kaputt = await fuehreAus(mitSieben, sabotage);
  pruefung('Selbstkontrolle: ein verfälschter Simulator wird als Abweichung erkannt', !kaputt.gleich && kaputt.abweichung?.art === 'ereignis' && kaputt.abweichung.index === 2, JSON.stringify(kaputt.abweichung));
  const klein = await verkleinere(mitSieben, kaputt.abweichung, { lauf: sabotage });
  const text = alsText(klein.programm);
  pruefung('Selbstkontrolle: der Verkleinerer lässt von vier Anweisungen genau die mit der 7 übrig', klein.bloecke <= 5 && /zeige_zahl\(\(3 \+ 4\)\)|zeige_zahl\(7\)/.test(text) && !/zeige_zahl\([125]\)/.test(text), `\n${text}`);
  const knapp = await verkleinere(mitSieben, kaputt.abweichung, { lauf: sabotage, maxVersuche: 1 });
  pruefung('Selbstkontrolle: der Verkleinerer hält sein Versuchsbudget ein und meldet den Abbruch', knapp.versuche <= 64 && knapp.abgebrochen === 'versuche', JSON.stringify({ versuche: knapp.versuche, abgebrochen: knapp.abgebrochen }));

  // 5. Vergleich: Rundung ist „weich“, alles andere „hart“; Abbrüche und Zusätze werden richtig benannt
  const prot = (log, error = null, grenzen = []) => ({ log, error, zuLang: false, grenzen });
  const nurRunden = vergleiche(prot(['text:0.0312', 'text:5']), prot(['text:0.0313', 'text:5'], null, ['genau', null]));
  const rundenUndMehr = vergleiche(prot(['text:0.0312', 'text:5']), prot(['text:0.0313', 'text:6'], null, ['genau', null]));
  const abbruch = vergleiche(prot(['text:1'], 'TypeError: x'), prot(['text:1', 'text:2', 'text:3'], 'SimFehler: y'));
  const zusatz = vergleiche(prot(['text:1']), prot(['text:1', 'leer']));
  const einfuegung = vergleiche(prot(['a', 'b', 'c']), prot(['a', 'x', 'b', 'c']));
  const gekuerzt = vergleiche(prot(['funk:' + 'a'.repeat(29)]), prot(['funk:' + 'a'.repeat(40)]));
  pruefung('Vergleich: eine Rundungsabweichung allein wird als „rundung“ gemeldet, mit der Art der Grenze',
    nurRunden?.art === 'rundung' && nurRunden.tie === 'genau' && nurRunden.index === 0, JSON.stringify(nurRunden));
  pruefung('Vergleich: eine Rundungsabweichung verdeckt keine spätere echte Abweichung',
    rundenUndMehr?.art === 'ereignis' && rundenUndMehr.index === 1, JSON.stringify(rundenUndMehr));
  pruefung('Vergleich: Abbruch auf einer Seite, Zusatz, Einfügung und gekürzter Funk werden richtig benannt',
    abbruch?.art === 'python-bricht-ab' && abbruch.index === 1 && zusatz?.art === 'zusatz-sim' && einfuegung?.art === 'zusatz-sim' && einfuegung.sim === 'x'
    && gekuerzt?.art === 'funk-gekuerzt', JSON.stringify([abbruch, zusatz, einfuegung, gekuerzt]));
  pruefung('Rundungsgrenze: 1/32 und Vielfache liegen genau auf einer halben Stelle, 2.00005 nur dezimal, 0.5 gar nicht',
    rundungsGrenze([0.03125]) === 'genau' && rundungsGrenze([-0.09375, 3]) === 'genau' && rundungsGrenze([2.00005]) === 'ungenau' && rundungsGrenze([0.5, 7, 0.0625]) === null);

  // 6. Baseline: Regeln, Signaturen und Fehler im Aufbau
  const gruppeBeispiel = { signatur: 's1', typen: new Set(['math_number']), programmText: 'beim Start:\n  ausgabe(0.03125)', abweichung: { art: 'ereignis', python: 'ausgabe:0.0312', sim: 'ausgabe:0.0313', fehlerPython: null, fehlerSim: 'SimFehler: x', index: 0 } };
  pruefung('Baseline: eine Regel passt nur, wenn alle ihre Teile passen',
    passtEintrag({ art: 'ereignis', python: '^ausgabe:0\\.\\d{3}2$' }, gruppeBeispiel)
    && !passtEintrag({ art: 'ereignis', python: '^ausgabe:9' }, gruppeBeispiel)
    && !passtEintrag({ art: 'zusatz-sim' }, gruppeBeispiel)
    && passtEintrag({ art: 'ereignis', enthaelt: 'math_number', programm: '0\\.\\d{4}5' }, gruppeBeispiel)
    && !passtEintrag({ art: 'ereignis', enthaeltNicht: 'math_number' }, gruppeBeispiel)
    && passtEintrag({ signatur: 's1' }, gruppeBeispiel) && !passtEintrag({ signatur: 's2' }, gruppeBeispiel));
  // „offen“ ist ein gültiger Status für künftige Funde, die Datei muss aber keinen enthalten: Nach einer Aufräumrunde
  // stehen dort nur noch bewusst hingenommene Unterschiede. Ohne einen einzigen solchen Eintrag stimmte etwas nicht
  // (Datei leer oder versehentlich geleert, dann wäre jedes Rauschen „neu“).
  const mitgeliefert = liesBaseline(STANDARD_BASELINE);
  pruefung('Baseline: die mitgelieferte bekannt.json ist gültig, hat mindestens einen Eintrag „hingenommen“ und nur bekannte Stati (vom Projektordner aus aufrufen)',
    mitgeliefert.eintraege.some((e) => e.status === 'hingenommen') && mitgeliefert.eintraege.every((e) => STATI.includes(e.status)), STANDARD_BASELINE);
  const offenerEintrag = { id: 'kuenstlich-offen', status: 'offen', warum: 'Nur für den Selbsttest.', art: 'ereignis' };
  let offenGueltig = true;
  try { pruefeBaseline({ eintraege: [offenerEintrag] }); } catch { offenGueltig = false; }
  pruefung('Baseline: ein Eintrag mit dem Status „offen“ ist gültig (der Mechanismus für künftige Funde bleibt)', offenGueltig);
  let abgelehnt = 0;
  for (const kaputtEintrag of [{ id: 'a', status: 'vielleicht', warum: 'x', art: 'x' }, { id: 'a', status: 'offen', art: 'x' }, { id: 'a', status: 'offen', warum: 'x' }, { id: 'a', status: 'offen', warum: 'x', python: '(' }]) {
    try { pruefeBaseline({ eintraege: [kaputtEintrag] }); } catch { abgelehnt++; }
  }
  pruefung('Baseline: Einträge ohne Status, Begründung, Regel oder mit kaputtem Muster werden abgelehnt', abgelehnt === 4, `${abgelehnt} von 4`);

  // Die Einträge dürfen nur die dokumentierte Abweichung schlucken, nicht jede andere in derselben Zeile.
  const abweichungZeile = (python, sim, art = 'ereignis') => ({ signatur: 'x', typen: new Set(), programmText: '', abweichung: { art, python, sim, fehlerPython: null, fehlerSim: null, index: 0 } });
  const listeEintrag = mitgeliefert.eintraege.find((e) => e.id === 'liste-kommazahl-schreibweise');
  pruefung('Baseline: liste-kommazahl-schreibweise nimmt nur Stellenzahl und 1.0 gegen 1 hin, keine andere Abweichung in der Zeile',
    !!listeEintrag
    && passtEintrag(listeEintrag, abweichungZeile('ausgabe:[1.0]', 'ausgabe:[1]'))
    && passtEintrag(listeEintrag, abweichungZeile('ausgabe:[0.3333333333333333, 1.5]', 'ausgabe:[0.3333333, 1.5]'))
    && !passtEintrag(listeEintrag, abweichungZeile("ausgabe:['a', 1.5]", 'ausgabe:["a", 1.5]'))
    && !passtEintrag(listeEintrag, abweichungZeile('ausgabe:[1.5]', 'ausgabe:[1.5, 2]'))
    && !passtEintrag(listeEintrag, abweichungZeile('ausgabe:[1.5, True]', 'ausgabe:[1.5, true]'))
    && !passtEintrag(listeEintrag, abweichungZeile('ausgabe:[1.5, 2]', 'ausgabe:[2, 1.5]')));

  // Hingenommene Abweichungen durch ein Listenelement ohne festen Typ: Jede trifft ihr Beispiel (aus einem echten Lauf) und nur dieses.
  const nr = (n) => ({ type: 'math_number', fields: { NUM: n } });
  const einBlock = (b) => ({ block: b });
  const liste1 = (b) => ({ type: 'lists_create_with', extraState: { itemCount: 1 }, inputs: { ADD0: einBlock(b) } });
  const erstes = (l) => ({ type: 'codelia_list_get', inputs: { LISTE: einBlock(l), INDEX: einBlock(nr(0)) } });
  const rechneMit = (op, a, b) => ({ type: 'math_arithmetic', fields: { OP: op }, inputs: { A: einBlock(a), B: einBlock(b) } });
  const zeigeZahl = (b) => ({ type: 'codelia_display_number', inputs: { NUM: einBlock(b) } });
  const textBlock = (t) => ({ type: 'text', fields: { TEXT: t } });
  const leereListe = erstes(liste1({ type: 'lists_create_empty' }));
  const trefferVon = async (programmJson) => {
    const lauf = await fuehreAus(programmJson);
    const gruppe = { signatur: 'x', typen: blockTypen(programmJson), programmText: alsText(programmJson), abweichung: lauf.abweichung };
    return { lauf, id: lauf.abweichung ? (mitgeliefert.eintraege.find((e) => passtEintrag(e, gruppe))?.id ?? null) : null };
  };
  const bedingung = trefferVon(programm({ type: 'controls_if', inputs: { IF0: einBlock(leereListe), DO0: einBlock(zeigeZahl(nr(1))) } }));
  const verneint = trefferVon(programm({ type: 'controls_if', inputs: { IF0: einBlock({ type: 'logic_negate', inputs: { BOOL: einBlock(leereListe) } }), DO0: einBlock(zeigeZahl(nr(1))) } }));
  const malText = trefferVon(programm(zeigeZahl(rechneMit('MULTIPLY', erstes(liste1(textBlock('ab'))), nr(2)))));
  const plusListen = trefferVon(programm(zeigeZahl(rechneMit('ADD', erstes(liste1(liste1(nr(1)))), erstes(liste1(liste1(nr(2))))))));
  const ganzeKommazahl = trefferVon(programm({ type: 'codelia_display_text', inputs: { TEXT: einBlock(erstes(liste1(rechneMit('DIVIDE', nr(4), nr(2))))) } }));
  const [cBedingung, cVerneint, cMalText, cPlusListen, cKommazahl] = await Promise.all([bedingung, verneint, malText, plusListen, ganzeKommazahl]);
  pruefung('Baseline: eine leere Liste als Bedingung (auch mit „nicht“) ist „liste-als-bedingung“',
    cBedingung.id === 'liste-als-bedingung' && cVerneint.id === 'liste-als-bedingung', JSON.stringify([cBedingung.id, cBedingung.lauf.abweichung, cVerneint.id, cVerneint.lauf.abweichung]));
  pruefung('Baseline: Rechnen mit Text oder Liste aus einem Listenelement ist „rechnen-mit-text-oder-liste“',
    cMalText.id === 'rechnen-mit-text-oder-liste' && cPlusListen.id === 'rechnen-mit-text-oder-liste', JSON.stringify([cMalText.id, cMalText.lauf.abweichung, cPlusListen.id, cPlusListen.lauf.abweichung]));
  pruefung('Baseline: eine ganzzahlige Kommazahl im Texteingang (2.0 gegen 2) ist „ganzzahlige-kommazahl-im-texteingang“',
    cKommazahl.id === 'ganzzahlige-kommazahl-im-texteingang', JSON.stringify([cKommazahl.id, cKommazahl.lauf.abweichung]));
  const synthetisch = (id, programmText, art, python, sim, fehlerSim = null) => passtEintrag(mitgeliefert.eintraege.find((e) => e.id === id),
    { signatur: 'x', typen: new Set(), programmText, abweichung: { art, python, sim, fehlerPython: null, fehlerSim, index: 0 } });
  pruefung('Baseline: die drei Einträge schlucken nichts anderes (andere Meldung, anderer Unterschied, andere Art)',
    !synthetisch('liste-als-bedingung', 'wenn L[0] «als Wahrheitswert»:', 'sim-bricht-ab', 'text:1', null)
    && !synthetisch('liste-als-bedingung', 'zeige_zahl(1)', 'ereignis', 'text:1', 'text:2')
    && !synthetisch('rechnen-mit-text-oder-liste', 'zeige_zahl((L[0] «als Zahl» + 1))', 'sim-bricht-ab', 'text:ab', null, 'SimFehler: Eine Variable hat noch keinen Wert.')
    && !synthetisch('rechnen-mit-text-oder-liste', 'zeige_zahl((1 + 2))', 'sim-bricht-ab', 'text:3', null, 'SimFehler: Zum Rechnen werden zwei Zahlen benötigt.')
    && !synthetisch('ganzzahlige-kommazahl-im-texteingang', 'zeige_text(L[0] «als Text»)', 'ereignis', 'text:2.0', 'text:3')
    && !synthetisch('ganzzahlige-kommazahl-im-texteingang', 'zeige_text(L[0] «als Text»)', 'ereignis', 'text:2.0', 'text:2.5')
    && !synthetisch('ganzzahlige-kommazahl-im-texteingang', 'zeige_text(1)', 'ereignis', 'text:2.0', 'text:2'));

  // Rundung: Eine Abweichung um 0,0001 gilt nur dann als hingenommen, wenn im Lauf eine Zahl nahe einer halben vierten Stelle vorkommt.
  const drittel = { type: 'math_arithmetic', id: 'd', fields: { OP: 'DIVIDE' }, inputs: { A: { block: num(1) }, B: { block: num(3) } } };
  const verschiebung = { maschine: (m) => {
    const alt = m.text.bind(m);
    m.text = (w) => { const t = alt(w); return typeof w === 'number' && w > 0 && w < 1 ? String((Math.round(Number(t) * 1e4) + 1) / 1e4) : t; };
  } };
  const verschoben = await fuehreAus(programm(zeige(drittel, 'z1')), verschiebung);
  const nichtBekannt = (abweichung) => !mitgeliefert.eintraege.some((e) => passtEintrag(e, { signatur: 'x', typen: new Set(), programmText: '', abweichung }));
  pruefung('Rundung: ein Simulator, der Kommazahlen zwischen 0 und 1 um 0,0001 verschiebt, fällt auf und ist nicht „hingenommen“',
    !verschoben.gleich && verschoben.abweichung?.art === 'ereignis' && nichtBekannt(verschoben.abweichung), JSON.stringify(verschoben.abweichung));
  // 0.00005 liegt nur im Dezimalen auf einer halben vierten Stelle: CPython rundet auf 0.0001, der Simulator auf 0 (bekannt.json, rundung-ungenau-binaerdarstellung).
  const halbeStelle = await fuehreAus(programm(zeige({ type: 'math_number', id: 'h', fields: { NUM: 0.00005 } }, 'z1')));
  pruefung('Rundung: 0.00005 (nur dezimal auf einer halben Stelle) bleibt als „ungenau“ hingenommen',
    halbeStelle.abweichung?.art === 'rundung' && halbeStelle.abweichung.tie === 'ungenau' && !nichtBekannt(halbeStelle.abweichung), JSON.stringify(halbeStelle.abweichung));
  pruefung('Rundung: ohne Zahl nahe einer halben Stelle ist ein Unterschied von 0,0001 keine Rundung',
    vergleiche(prot(['text:0.3333']), prot(['text:0.3334'], null, [null]))?.art === 'ereignis'
    && vergleiche(prot(['text:2']), prot(['text:2.0001'], null, ['ungenau']))?.tie === 'ungenau');

  // 7. Reproduzierbarkeit: derselbe Lauf zweimal ergibt dieselben Gruppen und Zahlen. Die Probe muss mehrere Gruppen
  //    finden (mit --exotisch und vielen untypisierten Listenelementen zeigt der Standarderzeuger schon in Seed 1 neun):
  //    Ein Lauf ohne Fund sähe in beiden Fassungen gleich aus, auch wenn Erzeuger oder Verkleinerer würfeln.
  const probe = { seeds: [1], anzahl: 200, programm: null, generator: { exotisch: true, gemischt: 0.3 }, grenze: STANDARD_GRENZEN.grenze, verkleinern: true, versuche: 150, zeit: 600, stichproben: 2, ohneBaseline: true, befehl: '' };
  const lauf1 = await fuehreLaufAus(probe);
  const lauf2 = await fuehreLaufAus(probe);
  const kennung = (l) => JSON.stringify({ g: l.zusammenfassung.gleich, a: l.zusammenfassung.abweichend, arten: l.zusammenfassung.arten, gruppen: l.gruppen.map((g) => [g.signatur, g.beispiele.length]) });
  pruefung(`Reproduzierbar: zwei Läufe mit Seed 1 (200 Programme, --exotisch) ergeben dieselben ${lauf1.gruppen.length} Gruppen`, lauf1.gruppen.length >= 3 && kennung(lauf1) === kennung(lauf2), `\n${kennung(lauf1)}\n${kennung(lauf2)}`);

  // 8. „offen“ im Lauf: Gruppen, auf die ein „offen“-Eintrag passt, gelten als offen und lassen nur --streng scheitern.
  //    Der Eintrag ist künstlich (die Datei enthält keinen), er passt auf genau eine Gruppe der Probe.
  if (!lauf1.gruppen.length) pruefung('Baseline: „offen“-Einträge im Lauf (braucht mindestens eine Gruppe aus der Probe)', false);
  else {
    const ziel = lauf1.gruppen[0];
    const baselineMitOffen = pruefeBaseline({ eintraege: [{ id: 'kuenstlich-offen', status: 'offen', warum: 'Nur für den Selbsttest.', signatur: ziel.signatur }] });
    const abschnitte = ordneNachBaseline(lauf1.gruppen, baselineMitOffen);
    const nurNeu = ordneNachBaseline(lauf1.gruppen, { eintraege: [] });
    pruefung('Baseline: eine Gruppe mit passendem „offen“-Eintrag gilt als offen, die übrigen bleiben neu',
      abschnitte.offen.length === 1 && abschnitte.offen[0] === ziel && abschnitte.neu.length === lauf1.gruppen.length - 1 && abschnitte.hingenommen.length === 0
      && nurNeu.neu.length === lauf1.gruppen.length, `${abschnitte.offen.length} offen, ${abschnitte.neu.length} neu`);
    // Nur die eine offene Gruppe: ohne --streng grün, mit --streng rot.
    const nurOffen = ordneNachBaseline([ziel], baselineMitOffen);
    pruefung('Baseline: ein Fund, der nur „offen“ ist, lässt den Lauf nur mit --streng scheitern',
      meldepflichtigeFunde({ streng: false, alleMelden: false }, [ziel], nurOffen, 0) === 0
      && meldepflichtigeFunde({ streng: true, alleMelden: false }, [ziel], nurOffen, 0) === 1
      && meldepflichtigeFunde({ streng: false, alleMelden: false }, lauf1.gruppen, nurNeu, 0) === lauf1.gruppen.length);
  }

  process.stdout.write(fehler ? `\n${fehler} Prüfungen fehlgeschlagen.\n` : '\nSelbsttest bestanden.\n');
  return fehler ? 1 : 0;
}

// ---------- Start ----------

async function haupt() {
  let args;
  try { args = liesArgumente(process.argv.slice(2)); } catch (fehler) {
    process.stderr.write(`${fehler.message}\n`);
    return 2;
  }
  if (args.selbsttest) return selbsttest();
  if (args.ausgeben !== null) {
    process.stdout.write(JSON.stringify(erzeugeProgramm(args.seeds[0], args.ausgeben, args.generator), null, 2) + '\n');
    return 0;
  }
  return lauf(args);
}

haupt().then((code) => { process.exitCode = code; }, (fehler) => {
  process.stderr.write(`${fehler?.stack ?? fehler}\n`);
  process.exitCode = 2;
});
