// Prüft die USB-Übertragung (src/device/calliope.ts) gegen ein gespieltes Calliope
// (src/device/fakeBoard.ts) — ohne Hardware. Der schnelle Weg über die rohe REPL, der
// Rückfall aufs Flashen und die Reaktion auf Fehler laufen hier durch denselben Code
// wie am echten Gerät; nur dapjs' DAPLink ist ausgetauscht. Anleitung: scripts/fakeboard.md.
//
// Aufruf:  npm run check:board
//   NUR="Fremde|Abziehen" npm run check:board   nur Prüfungen, deren Name passt (Suchmuster, wie bei check:regressions)
//   npm run check:board -- --streng             bekannte Fehler zählen als Fehlschlag (auch BOARDCHECK_STRENG=1)
//   BOARDCHECK_PARALLEL=1 npm run check:board   nacheinander statt vier zugleich (Vorgabe 4)
//
// Bekannte Fehler (BEKANNT unten) sind Prüfungen, die das gewünschte Verhalten verlangen,
// aber heute scheitern, weil calliope.ts es nicht tut. Sie zählen als Warnung, nicht als
// Fehlschlag, damit CI nicht an Dingen hängt, die noch niemand behoben hat. Ist einer
// behoben, sagt die Prüfung es, und die Markierung kann weg.
//
// Gebündelt wird als CJS, weil Node die UMD-Datei von dapjs nur so mit benannten Importen lädt.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as Blockly from 'blockly';
import * as fieldColourNS from '@blockly/field-colour';
import { build as esbuild } from 'esbuild';
import { DAPLink } from 'dapjs';
import { MicropythonFsHex } from '@microbit/microbit-fs';
import firmwareHex from '../firmware/calliope-v3.hex';
import { blockDefinitions } from '../src/blocks/definitions.ts';
import { generatePython } from '../src/blocks/generator.ts';
import { lernreihe } from '../src/project/lernreihe.ts';
import { buildHex, benoetigteDateien } from '../src/hex/buildHex.ts';
import { TREIBER_MODULE } from '../src/hex/treiber.ts';
import { findeBoardFehler } from '../src/device/boardFehler.ts';
import { CalliopeVerbindung, uebersetzeFehler } from '../src/device/calliope.ts';
import { dateiSchreibProgramm } from '../src/device/repl.ts';
import { HEX_SYMBOL } from '../src/device/bezeichnungen.ts';
import { bewerteProbe } from '../src/pwa/boardpruefung.ts';
import { baueBericht } from '../src/pwa/bericht.ts';
import {
  EVENT_PROGRESS,
  EVENT_SERIAL_DATA,
  FakerCalliope,
  STANDARD_PLATZ,
  chunksFuerDatei,
  fakeboardAusAdresse,
} from '../src/device/fakeBoard.ts';

if (!existsSync(join(process.cwd(), 'src/device/calliope.ts'))) {
  console.error('boardcheck muss im Projektordner laufen (npm run check:board).');
  process.exit(1);
}

(fieldColourNS.default ?? fieldColourNS).registerFieldColour?.();
// Blockly meldet beim Registrieren, dass der Wiederholen-Block überschrieben wird; das ist hier
// ohne Belang und würde die erste Zeile der Ausgabe belegen. Alles andere bleibt sichtbar.
const warnung = console.warn;
console.warn = (...teile) => {
  if (!/overwrites previous definition/.test(String(teile[0]))) warnung(...teile);
};
Blockly.defineBlocksWithJsonArray(blockDefinitions);
console.warn = warnung;

const streng = process.argv.includes('--streng') || process.env.BOARDCHECK_STRENG === '1';
const nurMuster = process.env.NUR ? new RegExp(process.env.NUR, 'i') : null;
const parallel = Math.max(1, Number(process.env.BOARDCHECK_PARALLEL ?? 4));
/** Eine Prüfung, die länger als das braucht, hängt; sie wird als fehlgeschlagen gezählt. */
const FRIST_MS = Number(process.env.BOARDCHECK_FRIST ?? 60000);

// Jede Prüfung bekommt ihr eigenes Protokoll: Die App schreibt es mit console.info, und weil
// mehrere Prüfungen zugleich laufen, ordnet AsyncLocalStorage jede Zeile der richtigen zu.
const kontext = new AsyncLocalStorage();
console.info = (...teile) => kontext.getStore()?.infos.push(teile.map(String).join(' '));
const infos = { get liste() { return kontext.getStore().infos; } };

// ---------------------------------------------------------------------------
// Bekannte Fehler: gewünschtes Verhalten, das heute nicht stimmt
// ---------------------------------------------------------------------------
const BEKANNT = {
  zeichenverlust: {
    id: 'zeichenverlust',
    wo: 'src/device/calliope.ts ueberRepl — nach dem Schreiben wird nichts zurückgelesen oder geprüft',
  },
};

// ---------------------------------------------------------------------------
// Läufer
// ---------------------------------------------------------------------------
const aufgaben = [];
/** Meldet eine Prüfung an; ausgeführt wird erst, wenn alle angemeldet sind. */
function pruefung(name, fn, optionen = {}) {
  if (nurMuster && !nurMuster.test(name)) return;
  aufgaben.push({ name, fn, ...optionen });
}

let bestanden = 0;
let warnungen = 0;
const fehlgeschlagen = [];
const unbehandelt = [];
// Eine Ausnahme, die niemand abfängt, würde sonst den ganzen Lauf beenden und keiner Prüfung zugeordnet.
process.on('unhandledRejection', (grund) => unbehandelt.push(grund));

function melde({ name, bekannt, fehler, dauer, ctx }) {
  const zeit = dauer > 1500 ? ` (${(dauer / 1000).toFixed(1)} s)` : '';
  if (!fehler) {
    bestanden++;
    console.log(bekannt
      ? `✓ ${name}${zeit}\n    bekannter Fehler „${bekannt.id}“ scheint behoben: Markierung in boardcheck.mjs entfernen`
      : `✓ ${name}${zeit}`);
    return;
  }
  if (bekannt && !streng) {
    warnungen++;
    const grund = String(fehler?.message ?? fehler).split('\n')[0];
    console.log(`⚠ ${name}${zeit}\n    bekannter Fehler „${bekannt.id}“: ${grund}\n    ${bekannt.wo}`);
    return;
  }
  fehlgeschlagen.push(name);
  console.log(`✗ ${name}${zeit}`);
  console.log(String(fehler?.stack ?? fehler).split('\n').slice(0, 14).map((zeile) => `    ${zeile}`).join('\n'));
  ctx.boards.forEach((b, i) => console.log(`    Protokoll des Boards ${i + 1}: ${b.protokoll.slice(-25).join(' | ')}`));
  if (ctx.infos.length) console.log(`    Protokoll der App: ${ctx.infos.slice(-8).join(' | ')}`);
}

async function fuehreAus(aufgabe) {
  const ctx = { infos: [], boards: [] };
  const start = Date.now();
  let fehler = null;
  let uhr;
  const frist = new Promise((_, ablehnen) => {
    uhr = setTimeout(() => ablehnen(new Error(`Die Prüfung hängt: nach ${FRIST_MS / 1000} s nicht fertig`)), FRIST_MS);
  });
  await kontext.run(ctx, async () => {
    try {
      await Promise.race([aufgabe.fn(), frist]);
    } catch (f) {
      fehler = f ?? new Error('Prüfung ohne Fehlerwert abgebrochen');
    }
  });
  clearTimeout(uhr);
  return { ...aufgabe, ctx, fehler, dauer: Date.now() - start };
}

async function alleAusfuehren() {
  // Lange Prüfungen zuerst, damit sie nicht am Ende allein laufen; ausgegeben wird in der Reihenfolge der Anmeldung.
  const reihenfolge = aufgaben.map((_, i) => i).sort((a, b) => Number(!!aufgaben[b].lang) - Number(!!aufgaben[a].lang));
  const ergebnisse = new Array(aufgaben.length);
  let naechster = 0;
  let ausgegeben = 0;
  async function arbeiter() {
    for (;;) {
      const i = reihenfolge[naechster++];
      if (i === undefined) return;
      ergebnisse[i] = await fuehreAus(aufgaben[i]);
      while (ergebnisse[ausgegeben]) melde(ergebnisse[ausgegeben++]);
    }
  }
  await Promise.all(Array.from({ length: parallel }, arbeiter));
}

// ---------------------------------------------------------------------------
// Werkzeug
// ---------------------------------------------------------------------------
const warte = (ms) => new Promise((fertig) => setTimeout(fertig, ms));

async function warteBis(bedingung, ms = 5000, was = 'Bedingung') {
  const ende = Date.now() + ms;
  while (!bedingung()) {
    if (Date.now() > ende) throw new Error(`Zeitüberschreitung beim Warten auf: ${was}`);
    await warte(5);
  }
}

/** Eine CalliopeVerbindung, die alles aufschreibt, was sie meldet. */
function verdrahte(einstellungen) {
  const log = { status: [], fortschritt: [], seriell: '', stuecke: [], fehler: [], seriellNichtVerfuegbar: 0, boardFehler: [] };
  // Dieselbe Verdrahtung wie in useCalliope.ts: alles, was seit dem Start kam, geht durch findeBoardFehler.
  let seitStart = '';
  const v = new CalliopeVerbindung({
    onStatus: (s) => log.status.push(s),
    onFortschritt: (p) => log.fortschritt.push(p),
    onSeriell: (text) => {
      log.seriell += text;
      log.stuecke.push(text);
      seitStart += text;
      const gefunden = findeBoardFehler(seitStart);
      if (gefunden && log.boardFehler.at(-1)?.roh !== gefunden.roh) log.boardFehler.push(gefunden);
    },
    onSeriellNichtVerfuegbar: () => log.seriellNichtVerfuegbar++,
    onFehler: (m) => log.fehler.push(m),
  }, einstellungen);
  return { v, log };
}

/** Ein Board mit einer CalliopeVerbindung; `einstellungen` ergänzt oder überschreibt die Verdrahtung zum Board (zum Beispiel kürzere Fristen). */
function aufbau(optionen = {}, einstellungen = {}) {
  const board = new FakerCalliope(optionen);
  kontext.getStore().boards.push(board);
  return { board, ...verdrahte({ ...board.verbindungsEinstellungen(), ...einstellungen }) };
}

/** Verbunden und bereit: die serielle Konsole startet nach dem Statuswechsel im Hintergrund. */
async function verbunden(optionen = {}, einstellungen = {}) {
  const k = aufbau(optionen, einstellungen);
  assert.equal(await k.v.verbinden(), true, 'verbinden() liefert true');
  await warteBis(() => k.board.liest || k.log.seriellNichtVerfuegbar > 0, 3000, 'serielle Konsole');
  return k;
}

async function ende(k) {
  await k.v.trennen();
  await warte(10);
}

const kodiere = (text) => new TextEncoder().encode(text);
const hexVon = (bytes) => Buffer.from(bytes).toString('hex');

function gleicheBytes(ist, soll, was) {
  assert.ok(ist, `${was}: Datei fehlt`);
  if (Buffer.from(ist).equals(Buffer.from(soll))) return;
  const i = [...ist].findIndex((b, n) => b !== soll[n]);
  const von = Math.max(0, (i < 0 ? Math.min(ist.length, soll.length) : i) - 4);
  assert.fail(`${was}: ${ist.length} statt ${soll.length} Bytes; erster Unterschied bei ${i}: ` +
    `ist …${hexVon(ist.slice(von, von + 10))} soll …${hexVon(soll.slice(von, von + 10))}`);
}

/** Die Dateien eines Boards als { name: hex }, damit deepEqual lesbar scheitert. */
function dateienAlsHex(board) {
  return Object.fromEntries(board.dateiNamen().map((name) => [name, hexVon(board.bytes(name))]));
}

/** Was ein Flashen der .hex hinterlässt, ohne Umweg über ein Board: die Dateien aus buildHex. */
function hexDerDateien(dateien) {
  return Object.fromEntries(Object.keys(dateien).sort().map((n) => [n, hexVon(kodiere(dateien[n]))]));
}

const PROGRAMME = {
  schlicht: 'from calliopemini import *\ndisplay.scroll("Hallo")\n',
  servoboard: 'from calliopemini import *\nimport servoboard\nservoboard.angle(15, 90)\n',
  scd40: 'from calliopemini import *\nimport scd40\nx = scd40.get_co2()\n',
  ultraschall: 'from calliopemini import *\nimport ultraschallsensor\nx = ultraschallsensor.measure_in_cm(pin_A1_RX)\n',
  alle: 'from calliopemini import *\nimport servoboard\nimport scd40\nimport ultraschallsensor\ndisplay.scroll("Alles")\n',
};
const gebaut = new Map();
/** buildHex kostet rund 300 ms; jedes Programm wird einmal gebaut (synchron, also ohne Doppelarbeit). */
function hexFuer(name) {
  if (!gebaut.has(name)) gebaut.set(name, buildHex(PROGRAMME[name]));
  return gebaut.get(name);
}

/** Schickt ein Skript so an die rohe REPL, wie calliope.ts es täte, aber ohne Wartezeiten. */
async function rohAusfuehren(board, skript) {
  if (!board.verbunden) {
    await board.connect();
    await board.setSerialBaudrate(115200);
  }
  await board.serialWrite('\x01');
  for (let i = 0; i < skript.length; i += 32) await board.serialWrite(skript.slice(i, i + 32));
  const vorher = board.gesendet.length;
  await board.serialWrite('\x04');
  const antwort = board.gesendet.slice(vorher);
  await board.serialWrite('\x02');
  return { antwort, lauf: board.skripte.at(-1) };
}

/** Ein Emoji, das über die 128-Zeichen-Grenze der Skriptstücke ragt, trifft einen bekannten Fehler (eigene Prüfung unten). */
function ohneGrenzfall(text) {
  let aus = '';
  for (const zeichen of text) {
    if (zeichen.length === 2 && aus.length % 128 === 127) aus += ' ';
    aus += zeichen;
  }
  return aus;
}
const KNIFFLIG = [
  '# Umlaute: ÄÖÜ äöü ß — Ü\n',
  "print('Größe: 5')\nname = \"Zoë\"\n",
  "x = 'It\\'s \"quoted\"'\n",
  '# Backslashes: \\ \\\\ \\x41 \\n \\u00e4 \\\n',
  '# Emoji: 😀 👍🏽 🧑‍💻\n',
  '\ttab\r\nCRLF\rCR\n',
  '# NUL \u0000 und DEL \u007f und ESC \u001b\n',
  '日本語 κόσμε\n',
].join('');

// ---------------------------------------------------------------------------
// Prüfungen
// ---------------------------------------------------------------------------

// ---------- Die Nachbildung selbst ----------
pruefung('Nachbildung: Ereignisnamen, Methoden und Dateisystemgröße stimmen mit dapjs und der Firmware überein', () => {
  assert.equal(EVENT_PROGRESS, DAPLink.EVENT_PROGRESS);
  assert.equal(EVENT_SERIAL_DATA, DAPLink.EVENT_SERIAL_DATA);
  assert.equal(FakerCalliope.EVENT_PROGRESS, DAPLink.EVENT_PROGRESS);
  assert.equal(FakerCalliope.EVENT_SERIAL_DATA, DAPLink.EVENT_SERIAL_DATA);
  // Genau die Methoden von DapLinkTeil (siehe fakeBoard.ts): beide Seiten müssen sie haben.
  for (const methode of ['on', 'connect', 'disconnect', 'setSerialBaudrate', 'startSerialRead', 'stopSerialRead', 'serialWrite', 'flash']) {
    assert.equal(typeof DAPLink.prototype[methode], 'function', `dapjs hat kein ${methode} mehr`);
    assert.equal(typeof FakerCalliope.prototype[methode], 'function', `die Nachbildung hat kein ${methode}`);
  }
  const fs = new MicropythonFsHex([{ hex: firmwareHex, boardId: 0x9903 }]);
  assert.equal(fs.getStorageSize(), STANDARD_PLATZ, 'Dateisystem der Firmware');
});

pruefung('Nachbildung: Platzrechnung stimmt mit microbit-fs überein', () => {
  const fs = new MicropythonFsHex([{ hex: firmwareHex, boardId: 0x9903 }]);
  for (const name of ['a', 'main.py', 'ultraschallsensor.py']) {
    for (const laenge of [1, 60, 119, 120, 121, 122, 123, 124, 125, 126, 127, 250, 251, 252, 253, 1000, 5000]) {
      fs.write(name, 'x'.repeat(laenge));
      assert.equal(chunksFuerDatei(name, laenge) * 128, fs.size(name), `${name} mit ${laenge} Bytes`);
    }
  }
});

pruefung('Nachbildung: die rohe REPL spricht wie MicroPython (Kopfzeile, OK, zwei Ende-Zeichen, Eingabezeichen)', async () => {
  const board = new FakerCalliope();
  kontext.getStore().boards.push(board);
  await board.connect();
  await board.setSerialBaudrate(115200);
  assert.equal(board.zustand, 'repl');
  await board.serialWrite('\x01');
  assert.match(board.gesendet, /raw REPL; CTRL-B to exit\r\n>$/);
  assert.equal(board.zustand, 'roh');
  const { antwort } = await rohAusfuehren(board, "f=open(b'a.py','wb')\r\nf.write(b'x')\r\nf.close()");
  assert.equal(antwort, 'OK\x04\x04>', 'Erfolg: OK, kein Fehlertext');
  assert.equal(board.text('a.py'), 'x');
  assert.equal(board.zustand, 'repl', 'Strg-B führt zurück in die normale REPL');
  await board.serialWrite('\x04');
  assert.match(board.gesendet, /MPY: soft reboot\r\n/);
});

pruefung('Nachbildung: Skripte in unbekannter Form werden laut abgelehnt, nicht still geschluckt', async () => {
  const faelle = [
    ["print('hallo')", 'SyntaxError', 1],
    ['x = 1', 'SyntaxError', 1],
    ['import sys', 'SyntaxError', 1],
    ["f=open(b'a','rb')", 'SyntaxError', 1],
    ["f=open(b'a','wb')\r\nf.write('text')", 'SyntaxError', 2],
    ["f=open(b'a','wb')\r\nf.write(b'\\x4')", 'SyntaxError', 2],
    ["f=open(b'a','wb')\r\nf.write(b'é')", 'SyntaxError', 2],
    ["f=open(b'a','wb')\r\nf.write(b'abc)", 'SyntaxError', 2],
    ["f=open(b'a','wb')\r\n  f.close()", 'IndentationError', 2],
    ["try:\r\n os.remove('x')\r\nexcept ValueError:\r\n pass", 'SyntaxError', 3],
    ["try:\r\nos.remove('x')\r\nexcept OSError:\r\n pass", 'IndentationError', 2],
  ];
  for (const [skript, fehlerart, zeile] of faelle) {
    const board = new FakerCalliope({ dateien: { 'unberuehrt.py': 'u' } });
    kontext.getStore().boards.push(board);
    const { antwort, lauf } = await rohAusfuehren(board, skript);
    assert.equal(lauf.ergebnis, 'fehler', `${JSON.stringify(skript)} muss scheitern`);
    assert.match(antwort, new RegExp(fehlerart), `${JSON.stringify(skript)}: ${antwort}`);
    assert.match(antwort, new RegExp(`File "<stdin>", line ${zeile}`), `${JSON.stringify(skript)}: Zeile`);
    // Wie in Python wird vor dem Ausführen alles gelesen: ein Fehler verhindert auch die Zeilen davor.
    assert.deepEqual(board.dateiNamen(), ['unberuehrt.py'], `${JSON.stringify(skript)} darf nichts schreiben`);
  }
  // Laufzeitfehler: sie treten erst beim Ausführen auf.
  const laufzeit = [
    ["f=open(b'a','wb')\r\nf.close()\r\nf.write(b'x')", 'ValueError: I/O operation on closed file'],
    ["g.write(b'x')", "NameError: name 'g' isn't defined"],
    ["try:\r\n os.remove('x')\r\nexcept OSError:\r\n pass", "NameError: name 'os' isn't defined"],
  ];
  for (const [skript, erwartet] of laufzeit) {
    const board = new FakerCalliope();
    kontext.getStore().boards.push(board);
    const { antwort } = await rohAusfuehren(board, skript);
    assert.ok(antwort.includes(erwartet), `${JSON.stringify(skript)}: ${antwort}`);
  }
});

pruefung('Nachbildung: liest die Skripte aus repl.ts und calliope.ts wie CPython (Gegenprobe mit python3)', async () => {
  // Zufällige Dateiinhalte mit allem, was Ärger machen kann, plus von Hand gebaute Randfälle.
  let zufall = 123456789;
  const naechster = () => (zufall = (Math.imul(zufall, 1103515245) + 12345) >>> 0) / 2 ** 32;
  const bausteine = ['a', 'Z', ' ', '\n', '\r', '\t', '\\', "'", '"', '\x00', '\x1b', '\x7f', 'ä', 'ß', '€', '😀', '👍🏽', '日', '\ud83d', '\ude00', '#', '\\x41', '\\n', "b'", "')", '\\\\'];
  const faelle = [];
  for (let n = 0; n < 60; n++) {
    let inhalt = '';
    for (let i = Math.floor(naechster() * 400); i > 0; i--) inhalt += bausteine[Math.floor(naechster() * bausteine.length)];
    faelle.push({ skript: dateiSchreibProgramm(n % 3 === 0 ? 'servoboard.py' : 'main.py', inhalt, n % 4 === 0 ? 7 : 128) });
  }
  const roh = String.raw;
  faelle.push(
    { skript: roh`f=open(b'a.py','wb')` + '\r\n' + roh`f.write(b'\101\x42\q\'\"\a\b\f\n\r\t\v\0\x7f\xff')` + '\r\nf.close()' },
    { skript: roh`f=open('a.py','wb')` + '\r\n' + roh`f.write(b'text')` },
    { skript: roh`f=open(b'a.py', 'wb')` + '\r\n' + roh`f.write( b'mit Leerzeichen' )` + '\r\nf.close( )' },
    { skript: roh`f=open(b'a','wb')` + '\r\n' + roh`f.write(b'\x4')` },
    { skript: roh`f=open(b'a','wb')` + '\r\n' + roh`f.write(b'é')` },
    { skript: roh`f=open(b'a','wb')` + '\r\n' + roh`f.write(b'abc)` },
    { skript: roh`f=open(b'a','wb')` + '\r\nf.close()\r\n' + roh`f.write(b'x')` },
    { skript: roh`g.write(b'x')` },
    { skript: "f=open(b'a','wb')\r\n  f.close()" },
    { skript: "try:\r\n os.remove('x')\r\nexcept OSError:\r\n pass" },
    { skript: "import os\r\ntry:\r\n os.remove('x.py')\r\nexcept OSError:\r\n pass", vorher: { 'x.py': '61' } },
    { skript: "import os\r\ntry:\r\n os.remove('scd40.py')\r\nexcept OSError:\r\n pass\r\ntry:\r\n os.remove('ultraschallsensor.py')\r\nexcept OSError:\r\n pass\r\ntry:\r\n os.remove('servoboard.py')\r\nexcept OSError:\r\n pass", vorher: { 'scd40.py': '61', 'servoboard.py': '62', 'main.py': '63' } },
  );

  const harness = `
import sys, json, types
faelle = json.load(sys.stdin)
ergebnisse = []
for fall in faelle:
    dateien = {k: bytes.fromhex(v) for k, v in fall.get('vorher', {}).items()}
    class Datei:
        def __init__(self, name):
            self.name = name; dateien[name] = b''; self.zu = False
        def write(self, daten):
            if self.zu: raise ValueError('I/O operation on closed file')
            dateien[self.name] += daten
        def close(self): self.zu = True
    def oeffne(name, modus):
        assert modus == 'wb'
        return Datei(name.decode() if isinstance(name, bytes) else name)
    attrappe = types.ModuleType('os')
    def entferne(name):
        if name not in dateien: raise OSError(2, 'ENOENT')
        del dateien[name]
    attrappe.remove = entferne
    altes_os = sys.modules.get('os')
    sys.modules['os'] = attrappe
    try:
        exec(compile(fall['skript'], '<stdin>', 'exec'), {'open': oeffne})
        art = 'ok'
    except Exception as e:
        art = type(e).__name__
    finally:
        if altes_os is not None: sys.modules['os'] = altes_os
        else: del sys.modules['os']
    ergebnisse.append({'art': art, 'dateien': {k: v.hex() for k, v in dateien.items()}})
print(json.dumps(ergebnisse))
`;
  // In einem leeren Verzeichnis und mit -I, damit nichts Fremdes geladen wird; os ist ohnehin eine Attrappe.
  const leer = mkdtempSync(join(tmpdir(), 'boardcheck-'));
  let erwartet;
  try {
    erwartet = JSON.parse(execFileSync('python3', ['-I', '-W', 'ignore', '-c', harness], {
      input: JSON.stringify(faelle), encoding: 'utf8', cwd: leer, timeout: 20000,
    }));
  } finally {
    rmSync(leer, { recursive: true, force: true });
  }
  assert.equal(erwartet.length, faelle.length);
  let ok = 0;
  for (const [i, fall] of faelle.entries()) {
    const vorher = Object.fromEntries(Object.entries(fall.vorher ?? {}).map(([n, h]) => [n, Buffer.from(h, 'hex')]));
    const board = new FakerCalliope({ dateien: vorher, laeuft: false });
    kontext.getStore().boards.push(board);
    const { lauf } = await rohAusfuehren(board, fall.skript);
    const art = lauf.ergebnis === 'ok' ? 'ok' : /\r\n(\w+):[^\r\n]*\r\n$/.exec(lauf.fehlerausgabe)?.[1];
    assert.equal(art, erwartet[i].art, `Fall ${i}: ${JSON.stringify(fall.skript).slice(0, 120)}`);
    assert.deepEqual(dateienAlsHex(board), erwartet[i].dateien, `Fall ${i}: Dateien nach dem Skript`);
    if (art === 'ok') ok++;
  }
  assert.ok(ok > 40, `genug gelungene Fälle für eine aussagekräftige Gegenprobe (${ok})`);
});

// ---------- Der Standardweg und die Naht ----------
pruefung('Ohne Einstellungen spricht CalliopeVerbindung unverändert über navigator.usb und dapjs', async () => {
  const angefragt = [];
  const abonniert = [];
  let geschlossen = 0;
  const geraet = {
    productName: 'Attrappe', configurations: [],
    open: async () => { throw new Error('open-aufgerufen'); }, // dapjs' WebUSB öffnet das Gerät als Erstes
    close: async () => { geschlossen++; },
  };
  const usb = {
    requestDevice: async (optionen) => { angefragt.push(optionen); return geraet; },
    addEventListener: (art, beobachter) => abonniert.push(['+', art, beobachter]),
    removeEventListener: (art, beobachter) => abonniert.push(['-', art, beobachter]),
  };
  // Alles andere am echten navigator (userAgent …) bleibt erreichbar, falls eine andere Prüfung zugleich darauf schaut.
  const vorher = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const attrappe = Object.create(globalThis.navigator ?? null, { usb: { value: usb } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: attrappe });
  try {
    const status = [];
    const fehler = [];
    const v = new CalliopeVerbindung({
      onStatus: (s) => status.push(s), onFortschritt: () => {}, onSeriell: () => {},
      onSeriellNichtVerfuegbar: () => {}, onFehler: (m) => fehler.push(m),
    });
    assert.deepEqual(abonniert.map(([w, art]) => w + art), ['+disconnect']);
    assert.equal(await v.verbinden(), false);
    assert.deepEqual(angefragt, [{ filters: [{ vendorId: 0x0d28, productId: 0x0204 }] }]);
    assert.deepEqual(status, ['verbindet', 'getrennt']);
    assert.deepEqual(fehler, ['Es gab ein Problem mit dem Calliope mini: open-aufgerufen'], 'dapjs hat versucht, das Gerät zu öffnen');
    assert.equal(geschlossen, 1);
    v.aufraeumen();
    assert.deepEqual(abonniert.map(([w, art]) => w + art), ['+disconnect', '-disconnect']);
    assert.equal(abonniert[0][2], abonniert[1][2], 'dasselbe Abonnement wird wieder abgemeldet');
  } finally {
    if (vorher) Object.defineProperty(globalThis, 'navigator', vorher);
    else delete globalThis.navigator;
  }
});

pruefung('Produktionscode zieht die Nachbildung nicht mit: weder calliope.ts noch useCalliope.ts im Produktionsbau', async () => {
  const bauen = async (eintrag, define) => (await esbuild({
    entryPoints: [join(process.cwd(), eintrag)], bundle: true, write: false, format: 'esm', platform: 'browser',
    splitting: true, outdir: 'ausgabe', minifySyntax: true, logLevel: 'silent', define,
    loader: { '.hex': 'text' }, external: ['react', 'dapjs', '@microbit/microbit-fs'],
  })).outputFiles.map((d) => d.text).join('\n');
  const MARKE = 'MPY: soft reboot'; // steht nur in der Nachbildung
  const produktion = { 'import.meta.env.DEV': 'false', 'import.meta.env.MODE': '"production"' };
  const testbau = { 'import.meta.env.DEV': 'false', 'import.meta.env.MODE': '"test"' }; // vite build --mode test
  const entwicklung = { 'import.meta.env.DEV': 'true', 'import.meta.env.MODE': '"development"' };
  assert.ok(!(await bauen('src/device/calliope.ts', produktion)).includes(MARKE), 'calliope.ts');
  assert.ok(!(await bauen('src/device/useCalliope.ts', produktion)).includes(MARKE), 'useCalliope.ts im Produktionsbau');
  assert.ok((await bauen('src/device/useCalliope.ts', testbau)).includes(MARKE), 'im Testbau ist sie nachladbar');
  assert.ok((await bauen('src/device/useCalliope.ts', entwicklung)).includes(MARKE), 'in der Entwicklung ist sie nachladbar');
});

pruefung('Ohne Verbindung tut uebertragen() nichts: Ergebnis false, keine Statusmeldung, keine Fehlermeldung', async () => {
  const k = aufbau();
  assert.equal(await k.v.uebertragen('', { 'main.py': 'x = 1\n' }), false);
  assert.deepEqual(k.log.status, []);
  assert.deepEqual(k.log.fehler, []);
  assert.deepEqual(k.board.schreibAufrufe, []);
});

// ---------- Der schnelle Weg ----------
pruefung('Schneller Weg: schreibt main.py und genau die Treiber des Programms — und ergibt dasselbe Dateisystem wie das Flashen der .hex', async () => {
  for (const name of Object.keys(PROGRAMME)) {
    const { hex, dateien } = hexFuer(name);
    // Ausgangslage mit Altlasten, wie nach einem früheren Programm.
    const alt = Object.fromEntries(['main.py', ...TREIBER_MODULE.map((m) => `${m}.py`)].map((n) => [n, `# alt: ${n}\n`]));
    const k = await verbunden({ dateien: alt });
    assert.equal(await k.v.uebertragen('', dateien), 'schnell', `${name}: Weg`); // die .hex bleibt unbenutzt, wenn der schnelle Weg klappt
    assert.deepEqual(k.board.dateiNamen(), Object.keys(benoetigteDateien(PROGRAMME[name])).sort(), `${name}: Dateien`);
    for (const [datei, inhalt] of Object.entries(dateien)) assert.equal(k.board.text(datei), inhalt, `${name}: ${datei}`);
    assert.equal(k.board.flashAufrufe, 0, `${name}: nicht geflasht`);
    assert.deepEqual(k.log.fehler, []);

    const flash = aufbau();
    await flash.board.connect();
    await flash.board.flash(kodiere(hex));
    assert.deepEqual(dateienAlsHex(k.board), dateienAlsHex(flash.board), `${name}: schneller Weg gegen Flashen`);
    assert.deepEqual(dateienAlsHex(flash.board), hexDerDateien(dateien), `${name}: Flashen gegen buildHex`);
    await ende(k);
  }
}, { lang: true });

pruefung('Schneller Weg: räumt Treiber ab, die das Programm nicht mehr braucht', async () => {
  const alt = Object.fromEntries(['main.py', ...TREIBER_MODULE.map((m) => `${m}.py`)].map((n) => [n, `# alt: ${n}\n`]));
  // Nur scd40 bleibt nötig.
  const k = await verbunden({ dateien: alt });
  const { dateien } = hexFuer('scd40');
  assert.equal(await k.v.uebertragen('', dateien), 'schnell');
  assert.deepEqual(k.board.dateiNamen(), ['main.py', 'scd40.py']);
  assert.equal(k.board.text('scd40.py'), dateien['scd40.py'], 'der Treiber wird auch aufgefrischt');
  assert.deepEqual(k.board.skripte[0].entfernt, ['ultraschallsensor.py', 'servoboard.py'], 'Aufräumen in der Reihenfolge von TREIBER_MODULE');
  assert.deepEqual(k.board.skripte[0].geoeffnet, [], 'das Aufräumskript schreibt nichts');
  await ende(k);
  // Braucht das Programm alle Treiber, gibt es nichts aufzuräumen — und kein Aufräumskript.
  const k2 = await verbunden({ dateien: alt });
  assert.equal(await k2.v.uebertragen('', hexFuer('alle').dateien), 'schnell');
  assert.ok(k2.board.skripte.every((s) => !s.quelltext.startsWith('import os')), 'kein Aufräumskript');
  // Treiber vor main.py, damit ein Abbruch das alte Programm nicht halb ersetzt.
  assert.deepEqual(k2.board.skripte.flatMap((s) => s.geoeffnet), ['scd40.py', 'ultraschallsensor.py', 'servoboard.py', 'main.py']);
  await ende(k2);
});

pruefung('Status und Fortschritt: der schnelle Weg meldet uebertraegt, 0, 1, verbunden — ohne Fehler', async () => {
  const k = await verbunden();
  assert.deepEqual(k.log.status, ['verbindet', 'verbunden']);
  assert.equal(await k.v.uebertragen('', hexFuer('schlicht').dateien), 'schnell');
  assert.deepEqual(k.log.status, ['verbindet', 'verbunden', 'uebertraegt', 'verbunden']);
  assert.deepEqual(k.log.fortschritt, [0, 1]);
  assert.deepEqual(k.log.fehler, []);
  // Nach dem Neustart meldet sich das Board — und das gehört in die Konsole, nicht in den Mitschnitt der REPL.
  await warteBis(() => k.log.seriell.includes('MPY: soft reboot'), 3000, 'Neustartmeldung in der Konsole');
  assert.ok(!k.log.seriell.includes('raw REPL'), 'die Protokolltexte der REPL bleiben aus der Konsole');
  assert.ok(!k.log.seriell.includes('OK'), 'auch die Bestätigungen');
  await ende(k);
});

pruefung('Nach dem Verbinden gilt 115200 Baud und der Auswahldialog fragt nach dem Calliope-Filter', async () => {
  const k = await verbunden();
  assert.equal(k.board.baud, 115200);
  assert.deepEqual(k.board.angefragteFilter, [{ vendorId: 0x0d28, productId: 0x0204 }]);
  await ende(k);
});

pruefung('Gerätewahl abgebrochen oder Board nicht da: kein Fehler, Status zurück auf „getrennt“', async () => {
  const k = aufbau();
  k.board.abziehen(); // der Auswahldialog findet nichts
  assert.equal(await k.v.verbinden(), false);
  assert.deepEqual(k.log.status, ['verbindet', 'getrennt']);
  assert.deepEqual(k.log.fehler, []);
  assert.equal(k.v.istVerbunden, false);
});

pruefung('Verbinden scheitert: übersetzte Meldung, das Gerät wird freigegeben', async () => {
  const k = aufbau({ verbindenSchlaegtFehl: true });
  assert.equal(await k.v.verbinden(), false);
  assert.deepEqual(k.log.status, ['verbindet', 'getrennt']);
  assert.equal(k.log.fehler.length, 1);
  assert.match(k.log.fehler[0], /Ein anderes Programm benutzt den Calliope mini/);
  assert.equal(k.board.geraetGeschlossen, true, 'das halb geöffnete Gerät wird geschlossen');
  assert.equal(k.v.istVerbunden, false);
});

// ---------- Daten kommen unverändert an ----------
pruefung('Mehrere Dateien mit Umlauten, Anführungszeichen, Backslashes und Emoji kommen byte-genau an', async () => {
  const dateien = {
    'main.py': ohneGrenzfall(KNIFFLIG.repeat(3)),
    'scd40.py': ohneGrenzfall('# Treiber\n' + KNIFFLIG),
    'servoboard.py': "'''" + 'q'.repeat(300) + "'''\n",
  };
  const k = await verbunden();
  // Die Dateien sind hier frei erfunden; die .hex bleibt leer, ein Rückfall würde in der Nachbildung scheitern und auffallen.
  assert.equal(await k.v.uebertragen('', dateien), 'schnell');
  for (const [name, inhalt] of Object.entries(dateien)) gleicheBytes(k.board.bytes(name), kodiere(inhalt), name);
  await ende(k);
});

pruefung('Dateien um die Grenzen der Skriptstücke (0 bis 1000 Zeichen) kommen unverändert an', async () => {
  const muster = ['a', 'b', 'c', 'ä', 'ö', '\n', '\\', "'"];
  const dateien = {};
  for (const laenge of [0, 1, 32, 33, 127, 128, 129, 256, 1000]) {
    dateien[`l${laenge}.py`] = Array.from({ length: laenge }, (_, i) => muster[i % muster.length]).join('');
  }
  dateien['main.py'] = '# Hauptprogramm\n';
  const k = await verbunden();
  assert.equal(await k.v.uebertragen('', dateien), 'schnell');
  for (const [name, inhalt] of Object.entries(dateien)) gleicheBytes(k.board.bytes(name), kodiere(inhalt), name);
  await ende(k);
});

pruefung('Jeder Schreibzugriff ist höchstens 32 Zeichen lang (das Paket von DAPLink fasst 62)', async () => {
  const k = await verbunden();
  await k.v.uebertragen('', hexFuer('alle').dateien);
  assert.deepEqual(k.board.schreibAufrufe.filter((s) => s.length > 32), []);
  assert.deepEqual(k.board.schreibAufrufe.slice(0, 2), ['\x03\x03', '\x01'], 'erst unterbrechen, dann in die rohe REPL');
  assert.equal(k.board.schreibAufrufe.at(-1), '\x04', 'zuletzt der Neustart');
  await assert.rejects(k.board.serialWrite('x'.repeat(63)), RangeError, 'wie dapjs: mehr als 62 Zeichen passen nicht in ein Paket');
  await ende(k);
});

pruefung('Ein Emoji über der 128-Zeichen-Grenze eines Skriptstücks bleibt heil', async () => {
  const k = await verbunden();
  const inhalt = '#' + 'a'.repeat(126) + '😀' + 'b'.repeat(10) + '\n';
  assert.equal(await k.v.uebertragen('', { 'main.py': inhalt }), 'schnell');
  gleicheBytes(k.board.bytes('main.py'), kodiere(inhalt), 'main.py');
  await ende(k);
});

// ---------- Rückfall und Fehler ----------
pruefung('Fremde Firmware: die REPL schweigt, es wird vollständig geflasht, danach geht es schnell', async () => {
  const k = await verbunden({ fremdeFirmware: true, dateien: { 'main.py': '# fremd\n' } });
  const eins = hexFuer('servoboard');
  const t0 = Date.now();
  assert.equal(await k.v.uebertragen(eins.hex, eins.dateien), 'vollstaendig');
  assert.ok(Date.now() - t0 >= 2400, 'der schnelle Weg wartet erst auf die REPL');
  assert.deepEqual(k.board.schreibAufrufe.slice(0, 2), ['\x03\x03', '\x01'], 'die REPL wurde versucht');
  assert.equal(k.board.flashAufrufe, 1);
  assert.deepEqual(dateienAlsHex(k.board), hexDerDateien(eins.dateien));
  assert.deepEqual(k.log.status, ['verbindet', 'verbunden', 'uebertraegt', 'verbunden']);
  assert.equal(k.log.fortschritt[0], 0);
  assert.equal(k.log.fortschritt.at(-1), 1);
  assert.ok(k.log.fortschritt.every((p, i, alle) => i === 0 || p >= alle[i - 1]), 'Fortschritt wächst nur');
  assert.ok(new Set(k.log.fortschritt).size >= 5, 'mehrere Zwischenstände');
  assert.deepEqual(k.log.fehler, []);
  assert.ok(infos.liste.some((i) => /REPL-Weg nicht möglich.*nicht geantwortet/.test(i)), 'der Grund steht im Protokoll');
  const buch = k.v.uebertragungsprotokoll();
  assert.ok(buch.some((z) => /REPL-Weg nicht möglich, flashe vollständig: Error: Die REPL hat nicht geantwortet/.test(z)), `der Grund steht im Gedächtnis der Verbindung: ${buch.join(' | ')}`);
  assert.ok(buch.some((z) => /Übertragung fertig/.test(z)) && buch.some((z) => /Dauer: \d+ ms/.test(z)));

  // Zweite Übertragung auf derselben Verbindung: Das Board hat jetzt unsere Firmware, also geht es über die REPL —
  // sonst flasht jeder weitere Klick wieder ganz, und die Meldung „ab jetzt geht es schnell“ wäre falsch.
  const schreibzugriffe = k.board.schreibAufrufe.length;
  const zwei = hexFuer('scd40');
  assert.equal(await k.v.uebertragen(zwei.hex, zwei.dateien), 'schnell');
  assert.ok(k.board.schreibAufrufe.length > schreibzugriffe, 'die REPL wurde wieder benutzt');
  assert.equal(k.board.flashAufrufe, 1, 'kein zweiter Vollflash');
  assert.ok(!k.v.uebertragungsprotokoll().some((z) => /schon gescheitert/.test(z)), 'der schnelle Weg wurde nicht übersprungen');
  assert.deepEqual(dateienAlsHex(k.board), hexDerDateien(zwei.dateien));

  // Auch nach neuem Verbinden bleibt es der schnelle Weg.
  await k.v.trennen();
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => k.board.liest, 2000, 'serielle Konsole');
  assert.equal(await k.v.uebertragen('', hexFuer('schlicht').dateien), 'schnell');
  assert.equal(k.board.flashAufrufe, 1, 'kein weiteres Flashen');
  assert.deepEqual(k.board.dateiNamen(), ['main.py']);
  await ende(k);
}, { lang: true });

pruefung('Nach dem Flashen läuft die serielle Konsole weiter: ein Absturz des neuen Programms wird gemeldet', async () => {
  const traceback = "Traceback (most recent call last):\r\n  File \"main.py\", line 4, in <module>\r\nZeroDivisionError: divide by zero\r\n";
  const k = await verbunden({ fremdeFirmware: true, fuehreProgrammAus: () => traceback });
  const { hex, dateien } = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(hex, dateien), 'vollstaendig');
  await warteBis(() => k.log.boardFehler.length > 0, 3000, 'Absturzmeldung nach dem Flashen');
  assert.match(k.log.boardFehler[0].text, /Durch 0 kannst du nicht teilen/);
  assert.ok(k.log.seriell.includes('MPY: soft reboot'), 'die Neustartmeldung steht in der Konsole');
  await ende(k);
}, { lang: true });

pruefung('Keine serielle Konsole: die App meldet es einmal und flasht ohne REPL-Versuch', async () => {
  const k = await verbunden({ seriellFehlt: true });
  assert.equal(k.log.seriellNichtVerfuegbar, 1);
  const { hex, dateien } = hexFuer('ultraschall');
  assert.equal(await k.v.uebertragen(hex, dateien), 'vollstaendig');
  assert.deepEqual(k.board.schreibAufrufe, [], 'nichts an die serielle Schnittstelle geschickt');
  assert.deepEqual(k.board.dateiNamen(), ['main.py', 'ultraschallsensor.py']);
  await ende(k);
});

pruefung('Flashen scheitert: eine verständliche Meldung, Status zurück auf „verbunden“, Ergebnis false', async () => {
  const k = await verbunden({ seriellFehlt: true, flashSchlaegtFehl: true });
  const { hex, dateien } = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  assert.deepEqual(k.log.fehler, ['Es gab ein Problem mit dem Calliope mini: Flash error']);
  assert.equal(k.log.status.at(-1), 'verbunden');
  await ende(k);
});

pruefung('Dateisystem voll: die REPL meldet ENOSPC, die App flasht vollständig und das Ergebnis stimmt', async () => {
  const { hex, dateien } = hexFuer('servoboard');
  // 20 Chunks; das alte main.py belegt 13, der Treiber braucht 9 — die REPL stößt an, das Flashen (10 Chunks) passt.
  const alt = '# alt\n' + 'x = 1\n'.repeat(250);
  assert.equal(chunksFuerDatei('main.py', alt.length), 13);
  assert.equal(chunksFuerDatei('servoboard.py', dateien['servoboard.py'].length), 9);
  const k = await verbunden({ platz: 20 * 128, dateien: { 'main.py': alt }, laeuft: false });
  assert.equal(await k.v.uebertragen(hex, dateien), 'vollstaendig');
  assert.ok(k.board.skripte.some((s) => /OSError: \[Errno 28\] ENOSPC/.test(s.fehlerausgabe)), 'die REPL hat ENOSPC gemeldet');
  assert.ok(infos.liste.some((i) => /Board meldet: OSError: \[Errno 28\] ENOSPC/.test(i)), 'die App kennt den Grund des Rückfalls');
  assert.equal(k.board.flashAufrufe, 1);
  assert.deepEqual(dateienAlsHex(k.board), hexDerDateien(dateien));
  assert.deepEqual(k.log.fehler, [], 'ein gelungener Rückfall ist kein Fehler');
  await ende(k);
});

pruefung('Ein einmaliger Fehler der REPL (Dateisystem voll) sperrt den schnellen Weg nur bis zum gelungenen Vollflash', async () => {
  const { hex, dateien } = hexFuer('servoboard');
  const alt = '# alt\n' + 'x = 1\n'.repeat(250);
  const k = await verbunden({ platz: 20 * 128, dateien: { 'main.py': alt }, laeuft: false });
  assert.equal(await k.v.uebertragen(hex, dateien), 'vollstaendig', 'erst stößt die REPL an den Platz, dann wird geflasht');
  assert.equal(k.board.flashAufrufe, 1);
  // Der Fehler war einmalig (das alte main.py war zu groß); das Flashen hat aufgeräumt. Jetzt geht es wieder über die REPL.
  const zugriffe = k.board.schreibAufrufe.length;
  const klein = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(klein.hex, klein.dateien), 'schnell');
  assert.ok(k.board.schreibAufrufe.length > zugriffe, 'die REPL wurde wieder benutzt');
  assert.equal(k.board.flashAufrufe, 1, 'kein zweiter Vollflash');
  assert.ok(!k.v.uebertragungsprotokoll().some((z) => /schon gescheitert/.test(z)), 'nicht übersprungen');
  assert.deepEqual(k.board.dateiNamen(), ['main.py']);
  await ende(k);
});

pruefung('Scheitert die REPL auf halbem Weg und das Flashen auch, bleibt das Board nicht in der rohen REPL stecken', async () => {
  const { hex, dateien } = hexFuer('servoboard');
  const alt = '# alt\n' + 'x = 1\n'.repeat(250);
  const k = await verbunden({ platz: 20 * 128, dateien: { 'main.py': alt }, laeuft: false, flashSchlaegtFehl: true });
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  assert.ok(k.board.skripte.some((s) => /ENOSPC/.test(s.fehlerausgabe)), 'die REPL ist auf halbem Weg gescheitert');
  assert.equal(k.board.zustand, 'repl', 'zurück in der normalen REPL, damit das nächste Programm wieder ankommt');
  assert.deepEqual(k.log.fehler, ['Es gab ein Problem mit dem Calliope mini: Flash error']);
  assert.equal(k.log.status.at(-1), 'verbunden');
  await ende(k);
});

pruefung('Schweigt die REPL auch nach dem Vollflash, wartet die App sie nur zweimal ab: ab der dritten Übertragung kostet sie nichts mehr', async () => {
  // Die Firmware ist unsere, die REPL antwortet trotzdem nie (etwa weil die Baudrate das Flashen nicht überlebt hat).
  // Ohne Zähler löschte jeder Vollflash den Merker, und jede Übertragung kostete die 2,5 Sekunden Wartezeit zusätzlich.
  const k = await verbunden({ replAntwortet: false });
  const dauern = [];
  for (let i = 0; i < 4; i++) {
    const t0 = Date.now();
    const programm = hexFuer('schlicht');
    assert.equal(await k.v.uebertragen(programm.hex, { 'main.py': `${programm.dateien['main.py']}# ${i}\n` }), 'vollstaendig', `Übertragung ${i + 1}`);
    dauern.push(Date.now() - t0);
  }
  assert.ok(dauern[0] >= 2400 && dauern[1] >= 2400, `die ersten beiden warten auf die REPL: ${dauern} ms`);
  assert.ok(dauern[2] < 1500 && dauern[3] < 1500, `ab der dritten wird die REPL nicht mehr abgewartet: ${dauern} ms`);
  assert.equal(k.board.flashAufrufe, 4, 'jede Übertragung flasht');
  const buch = k.v.uebertragungsprotokoll();
  assert.equal(buch.filter((z) => /schneller Weg übersprungen: in dieser Verbindung schon gescheitert/.test(z)).length, 2, buch.join(' | '));
  assert.equal(buch.filter((z) => /REPL-Weg nicht möglich/.test(z)).length, 2, 'die REPL wurde genau zweimal versucht');
  assert.deepEqual(k.log.fehler, []);
  // Neues Verbinden löscht Sperre und Zähler: Die REPL wird wieder versucht, und zwar wieder zweimal.
  await k.v.trennen();
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => k.board.liest, 2000, 'serielle Konsole');
  const schlicht = hexFuer('schlicht');
  for (const nr of [1, 2]) {
    const vorher = k.board.schreibAufrufe.length;
    await k.v.uebertragen(schlicht.hex, schlicht.dateien);
    assert.ok(k.board.schreibAufrufe.length > vorher, `nach dem Verbinden wird die REPL versucht (Übertragung ${nr})`);
  }
  await ende(k);
}, { lang: true });

pruefung('Ein gelungener Weg über die REPL setzt den Zähler zurück: ein zweiter einmaliger Fehler sperrt den schnellen Weg ebenfalls nicht', async () => {
  // Das Board verliert das Strg-A (Eintritt in die rohe REPL), solange `verliere` gilt: Die REPL antwortet dann nicht, das Flashen geht.
  let verliere = true;
  const k = await verbunden({ verliertZeichen: (_, byte) => verliere && byte === 0x01 });
  const wege = [];
  for (const [i, wirdVerloren] of [true, false, true, false].entries()) {
    verliere = wirdVerloren;
    wege.push(await k.v.uebertragen(hexFuer('schlicht').hex, { 'main.py': `from calliopemini import *\ndisplay.scroll("${i}")\n` }));
  }
  // Ohne Zurücksetzen stünde der Zähler nach dem dritten Mal auf 2, und die vierte Übertragung übersprang die REPL.
  assert.deepEqual(wege, ['vollstaendig', 'schnell', 'vollstaendig', 'schnell']);
  assert.ok(!k.v.uebertragungsprotokoll().some((z) => /schon gescheitert/.test(z)), 'nichts übersprungen');
  await ende(k);
}, { lang: true });

pruefung('Scheitert nach der REPL auch das Flashen, bleibt der schnelle Weg gesperrt: der nächste Klick versucht die REPL nicht noch einmal', async () => {
  const { hex, dateien } = hexFuer('servoboard');
  const alt = '# alt\n' + 'x = 1\n'.repeat(250);
  const k = await verbunden({ platz: 20 * 128, dateien: { 'main.py': alt }, laeuft: false, flashSchlaegtFehl: true });
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  assert.equal(k.board.flashAufrufe, 1);
  const zugriffe = k.board.schreibAufrufe.length;
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  assert.equal(k.board.schreibAufrufe.length, zugriffe, 'die REPL wird nicht noch einmal versucht');
  assert.equal(k.board.flashAufrufe, 2, 'das Flashen schon');
  assert.ok(k.v.uebertragungsprotokoll().some((z) => /schneller Weg übersprungen: in dieser Verbindung schon gescheitert/.test(z)));
  await ende(k);
});

pruefung('Dateisystem zu klein auch fürs Flashen: Ergebnis false und eine Meldung', async () => {
  const { hex, dateien } = hexFuer('servoboard');
  const k = await verbunden({ platz: 5 * 128 });
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  assert.deepEqual(k.log.fehler, ['Es gab ein Problem mit dem Calliope mini: Flash error']);
  assert.equal(k.log.status.at(-1), 'verbunden');
  await ende(k);
});

pruefung('Absturz des Programms: aus dem Traceback wird die deutsche Meldung (Verdrahtung Board → Konsole → findeBoardFehler)', async () => {
  const traceback = "Traceback (most recent call last):\r\n  File \"main.py\", line 7, in <module>\r\nNameError: name 'punkte' isn't defined\r\n";
  const k = await verbunden({ fuehreProgrammAus: () => traceback });
  assert.equal(await k.v.uebertragen('', hexFuer('schlicht').dateien), 'schnell');
  await warteBis(() => k.log.seriell.includes("isn't defined\r\n"), 3000, 'die ganze Absturzmeldung');
  await warte(25); // die Verdrahtung hat Zeit, auch das Ende zu verarbeiten
  assert.equal(k.log.boardFehler.length, 1, 'genau eine Meldung, keine Vorstufen');
  assert.match(k.log.boardFehler[0].text, /Der Name „punkte“ ist dem Calliope unbekannt/);
  assert.equal(k.log.boardFehler[0].zeile, 7);
  assert.match(k.log.boardFehler[0].roh, /isn't defined$/, 'die Originalmeldung für Lehrkräfte ist vollständig');
  assert.deepEqual(k.log.fehler, [], 'ein Absturz des Programms ist kein Übertragungsfehler');
  await ende(k);
});

pruefung('Absturzmeldung in kleinen Häppchen: nie eine halbe Zeile als Fehler, am Ende die richtige Meldung', async () => {
  const traceback = "Traceback (most recent call last):\r\n  File \"main.py\", line 3, in <module>\r\nZeroDivisionError: divide by zero\r\n";
  const k = await verbunden({ rahmenGroesse: 7, fuehreProgrammAus: () => traceback });
  await k.v.uebertragen('', hexFuer('schlicht').dateien);
  await warteBis(() => k.log.seriell.includes('divide by zero\r\n'), 3000, 'die ganze Absturzmeldung');
  await warte(25); // die Verdrahtung hat Zeit, auch das Ende zu verarbeiten
  assert.ok(k.log.stuecke.length > 5, `die Ausgabe kam in ${k.log.stuecke.length} Stücken`);
  assert.equal(k.log.boardFehler.length, 1, 'genau eine Meldung, keine Vorstufen');
  assert.match(k.log.boardFehler[0].text, /Durch 0 kannst du nicht teilen/);
  assert.match(k.log.boardFehler[0].roh, /divide by zero$/, 'die Originalmeldung ist vollständig, nicht in der Mitte abgeschnitten');
  await ende(k);
});

pruefung('Das eigene Strg-C ist kein Absturz: Übertragen über ein laufendes Programm meldet nichts', async () => {
  const k = await verbunden({ dateien: { 'main.py': 'while True:\n    pass\n' } });
  assert.equal(k.board.zustand, 'programm', 'beim Einschalten läuft das alte Programm');
  assert.equal(await k.v.uebertragen('', hexFuer('schlicht').dateien), 'schnell');
  assert.ok(k.board.protokoll.includes('Strg-C: KeyboardInterrupt'), 'das Board hat den Abbruch wirklich gemeldet');
  assert.match(k.board.letzteUnterbrechung, /Traceback[\s\S]*KeyboardInterrupt/);
  await warteBis(() => k.log.seriell.includes('MPY: soft reboot'), 3000, 'Neustartmeldung');
  assert.ok(!k.log.seriell.includes('KeyboardInterrupt'), 'der Abbruch landet im Mitschnitt der REPL, nicht in der Konsole');
  assert.deepEqual(k.log.boardFehler, []);
  assert.deepEqual(k.log.fehler, []);
  // Und selbst wenn er in die Konsole geriete, ist er keine Absturzmeldung.
  assert.equal(findeBoardFehler(k.board.letzteUnterbrechung), null);
  await ende(k);
});

pruefung('Fehlermeldungen: Unterbrechungen der USB-Verbindung werden übersetzt', () => {
  const chrome = new DOMException("Failed to execute 'transferOut' on 'USBDevice': The device was disconnected.", 'NetworkError');
  assert.match(uebersetzeFehler(chrome), /Verbindung zum Calliope mini ist abgerissen/);
  assert.match(uebersetzeFehler(new Error('Zeitüberschreitung bei: Verbinden mit dem Board')), /nicht geantwortet/);
});

pruefung('Fehlermeldungen: der Wortlaut von Chrome wird übersetzt — der Name der DOMException steht nicht in der Meldung', () => {
  // So melden Chrome und Edge die Fehler wirklich: Name (NetworkError …) und Text sind getrennte Felder.
  const faelle = [
    ['NetworkError', "Failed to execute 'transferOut' on 'USBDevice': A transfer error has occurred.", /abgerissen/],
    ['NetworkError', "Failed to execute 'transferIn' on 'USBDevice': A transfer error has occurred.", /abgerissen/],
    ['AbortError', 'The transfer was cancelled.', /abgerissen/],
    ['NetworkError', "Failed to execute 'claimInterface' on 'USBDevice': Unable to claim interface.", /anderes Programm/],
    ['InvalidStateError', "Failed to execute 'selectConfiguration' on 'USBDevice': An operation that changes the device state is in progress.", /anderes Programm/],
    ['InvalidStateError', "Failed to execute 'transferOut' on 'USBDevice': The device must be opened first.", /verbinde neu/],
    // Chrome meldet beides auch dann, wenn requestDevice ohne Klick aufgerufen wird: Das ist keine Sperre der Verwaltung,
    // also darf die Meldung die Sperre nur als häufige Ursache nennen und muss in beiden Fällen den Weg über die .hex-Datei zeigen.
    ['SecurityError', "Failed to execute 'requestDevice' on 'USB': Access to the specified device is blocked by policy.", /darf nicht auf den Calliope mini zugreifen \(oft sperrt die Verwaltung/],
    ['NotAllowedError', "Failed to execute 'requestDevice' on 'USB': Must be handling a user gesture to show a permission request.", /darf nicht auf den Calliope mini zugreifen \(oft sperrt die Verwaltung/],
  ];
  for (const [name, text, erwartet] of faelle) {
    const meldung = uebersetzeFehler(new DOMException(text, name));
    assert.match(meldung, erwartet, `${name}: ${text}`);
    assert.doesNotMatch(meldung, /Failed|execute|The |transfer|device|Es gab ein Problem/, `${name}: englischer Rest in „${meldung}“`);
  }
  for (const name of ['SecurityError', 'NotAllowedError']) {
    const meldung = uebersetzeFehler(new DOMException('Irgendein Grund.', name));
    assert.ok(meldung.includes(`„${HEX_SYMBOL}“`) && meldung.includes('„MINI“'), `${name}: der Weg über die .hex-Datei fehlt in „${meldung}“`);
    assert.doesNotMatch(meldung, /Vermutlich|sperrt die Verwaltung \(/, `${name}: die Ursache wird nicht als sicher hingestellt: „${meldung}“`);
  }
  // „must be opened first“ ist auch ein InvalidStateError, aber kein fremdes Programm: Neu verbinden hilft, Fenster schließen nicht.
  assert.doesNotMatch(uebersetzeFehler(new DOMException('The device must be opened first.', 'InvalidStateError')), /anderes Programm/);
  // Was wir nicht kennen, bleibt als Rohtext sichtbar, damit die Lehrkraft etwas hat, das sie weitergeben kann.
  assert.match(uebersetzeFehler(new DOMException('Etwas Neues.', 'DataError')), /Es gab ein Problem mit dem Calliope mini: .*Etwas Neues/);
});

pruefung('Fehlermeldungen: die Zeitüberschreitung nennt das Symbol so, wie es auf dem Bildschirm heißt', () => {
  const meldung = uebersetzeFehler(new Error('Zeitüberschreitung bei: Schreiben an das Board'));
  assert.ok(meldung.includes(`„${HEX_SYMBOL}“`), meldung);
  assert.doesNotMatch(meldung, /Als \.hex laden/);
});

pruefung('Meldungen nennen nur Schaltflächen, die es auf dem Bildschirm gibt (Namen in „…“ aus calliope.ts und boardpruefung.ts)', () => {
  // Was in „…“ steht, soll jemand auf dem Bildschirm finden. Zu jedem Namen gehört die Datei, die ihn zeigt.
  const SCHALTFLAECHEN = { 'Calliope verbinden': 'src/device/Uebertragungsleiste.tsx', 'Übertragen': 'src/device/Uebertragungsleiste.tsx', [HEX_SYMBOL]: 'src/device/Uebertragungsleiste.tsx' };
  const KEINE_SCHALTFLAECHE = new Set(['MINI']); // das Laufwerk des Calliope am Computer
  for (const datei of ['src/device/calliope.ts', 'src/pwa/boardpruefung.ts']) {
    // Nur der Text, den Kinder lesen: Kommentare nennen auch Zustände („Überträgt …“), die keine Schaltflächen sind.
    const quelltext = readFileSync(join(process.cwd(), datei), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replaceAll('${HEX_SYMBOL}', HEX_SYMBOL);
    const namen = [...quelltext.matchAll(/„([^“]+)“/g)].map((treffer) => treffer[1]);
    assert.ok(namen.length > 0, `${datei}: keine Namen gefunden, die Prüfung sucht ins Leere`);
    for (const name of namen) {
      if (KEINE_SCHALTFLAECHE.has(name)) continue;
      const wo = SCHALTFLAECHEN[name];
      assert.ok(wo, `${datei} nennt „${name}“, aber das ist keine bekannte Schaltfläche (sagt die Oberfläche anders?)`);
      const app = readFileSync(join(process.cwd(), wo), 'utf8');
      // Das Symbol hat seinen Namen aus der gemeinsamen Konstante; die anderen stehen als Beschriftung in der Datei.
      assert.ok(name === HEX_SYMBOL ? app.includes('aria-label={HEX_SYMBOL}') : app.includes(name), `„${name}“ steht nicht in ${wo}`);
    }
  }
});

// ---------- Abziehen und Trennen ----------
pruefung('Abziehen während des schnellen Wegs: false, „getrennt“, höchstens zwei Meldungen — in beiden Reihenfolgen der Browser-Ereignisse', async () => {
  for (const reihenfolge of ['ereignis-zuerst', 'ereignis-danach']) {
    const k = await verbunden({ trenntNachSchreiben: 8, abziehReihenfolge: reihenfolge });
    const { hex, dateien } = hexFuer('alle');
    assert.equal(await k.v.uebertragen(hex, dateien), false, reihenfolge);
    // Das späte Ereignis kommt aus einem eigenen Zeitgeber; wann der feuert, hängt von der Last ab. Darauf warten statt eine Zeit zu raten.
    await warteBis(() => k.log.status.at(-1) === 'getrennt', 5000, `${reihenfolge}: Endstatus „getrennt“`);
    assert.equal(k.log.status.at(-1), 'getrennt', `${reihenfolge}: Endstatus`);
    assert.equal(k.v.istVerbunden, false, `${reihenfolge}: keine Verbindung mehr`);
    assert.ok(k.log.fehler.some((m) => /wurde abgezogen/.test(m)), `${reihenfolge}: ${k.log.fehler}`);
    assert.ok(k.log.fehler.length <= 2 && k.log.fehler.every((m) => /abgezogen|abgerissen/.test(m)), `${reihenfolge}: ${k.log.fehler}`);
    assert.equal(k.board.schreibAufrufe.length, 8, `${reihenfolge}: nach dem Abziehen nimmt das Board nichts mehr an`);
    await ende(k);
  }
});

pruefung('Abziehen während des Flashens, Ereignis nach dem Fehlschlag: Endstatus „getrennt“', async () => {
  const k = await verbunden({ seriellFehlt: true, flashDauerMs: 100, trenntWaehrendFlash: 0.5, abziehReihenfolge: 'ereignis-danach' });
  const { hex, dateien } = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  // Das Ereignis kommt erst nach dem Fehlschlag aus einem eigenen Zeitgeber: darauf warten statt eine Zeit zu raten.
  await warteBis(() => k.log.status.at(-1) === 'getrennt', 5000, 'Endstatus „getrennt“');
  assert.equal(k.log.status.at(-1), 'getrennt');
  assert.equal(k.v.istVerbunden, false);
  await ende(k);
});

pruefung('Abziehen während des Flashens, Ereignis vor dem Fehlschlag: Endstatus „getrennt“ statt „verbunden“', async () => {
  const k = await verbunden({ seriellFehlt: true, flashDauerMs: 100, trenntWaehrendFlash: 0.5, abziehReihenfolge: 'ereignis-zuerst' });
  const { hex, dateien } = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  await warte(30);
  assert.equal(k.v.istVerbunden, false, 'keine Verbindung mehr');
  const endstatus = k.log.status.at(-1);
  if (endstatus !== 'getrennt') {
    // „Übertragen“ und „Trennen“ sind alles, was die Oberfläche bei „verbunden“ anbietet.
    assert.equal(await k.v.uebertragen(hex, dateien), false);
    await k.v.trennen();
    assert.fail(`Statusfolge: ${k.log.status.join(', ')}. Ohne Verbindung steht die Oberfläche auf „${endstatus}“, ` +
      `und weder Übertragen noch Trennen ändern etwas (danach: „${k.log.status.at(-1)}“) — nur Neuladen hilft`);
  }
  await ende(k);
});

pruefung('Wieder anstecken: neu verbinden und übertragen klappt, der Rückfall-Merker ist zurückgesetzt', async () => {
  const k = await verbunden({ trenntNachSchreiben: 4, abziehReihenfolge: 'ereignis-zuerst' });
  assert.equal(await k.v.uebertragen('', hexFuer('schlicht').dateien), false);
  assert.equal(k.log.status.at(-1), 'getrennt');
  k.board.anstecken();
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => k.board.liest, 2000, 'serielle Konsole');
  k.log.fehler.length = 0;
  assert.equal(await k.v.uebertragen('', hexFuer('schlicht').dateien), 'schnell');
  assert.equal(k.board.text('main.py'), PROGRAMME.schlicht);
  assert.deepEqual(k.log.fehler, []);
  await ende(k);
});

pruefung('Trennen mitten in der Übertragung: Ergebnis false, Endstatus „getrennt“, kein weiterer Versuch zu flashen', async () => {
  const k = await verbunden();
  const { hex, dateien } = hexFuer('alle');
  const lauf = k.v.uebertragen(hex, dateien);
  await warteBis(() => k.board.schreibAufrufe.length >= 10, 3000, 'die Übertragung läuft');
  await k.v.trennen();
  assert.equal(await lauf, false);
  await warte(30);
  assert.equal(k.log.status.at(-1), 'getrennt');
  assert.equal(k.v.istVerbunden, false);
  assert.equal(k.board.flashAufrufe, 0, 'ohne Verbindung wird nicht geflasht');
  assert.deepEqual(k.log.fehler, [], 'wer selbst trennt, bekommt keine Fehlermeldung');
  // Danach geht alles wieder.
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => k.board.liest, 2000, 'serielle Konsole');
  assert.equal(await k.v.uebertragen('', hexFuer('schlicht').dateien), 'schnell');
  assert.deepEqual(k.board.dateiNamen(), ['main.py']);
  await ende(k);
});

// Chrome meldet beim Abziehen mitten im Zugriff „A transfer error has occurred.“ (NetworkError); die Nachbildung sagt „The device was disconnected.“.
// Diese Hülle gibt der Verbindung den Wortlaut von Chrome, damit die Übersetzung am echten Text geprüft wird.
function mitChromeWortlaut(board) {
  const einstellungen = board.verbindungsEinstellungen();
  const chromeFehler = () => new DOMException("Failed to execute 'transferOut' on 'USBDevice': A transfer error has occurred.", 'NetworkError');
  return {
    ...einstellungen,
    erzeugeLink: (geraet) => new Proxy(einstellungen.erzeugeLink(geraet), {
      get(ziel, name) {
        const wert = Reflect.get(ziel, name, ziel);
        if (typeof wert !== 'function') return wert;
        if (name !== 'flash' && name !== 'serialWrite') return wert.bind(ziel);
        return async (...argumente) => {
          try {
            return await wert.apply(ziel, argumente);
          } catch (fehler) {
            throw /disconnected/.test(fehler?.message ?? '') ? chromeFehler() : fehler;
          }
        };
      },
    }),
  };
}

/**
 * Gibt der Verbindung eine Hülle um den Link des Boards, an der eine Prüfung einhaken kann: `nachSchreiben(daten)` läuft,
 * nachdem das Board einen Schreibzugriff angenommen hat und bevor er zurückkehrt; `nachFlash()` läuft, nachdem das Flashen
 * gelungen ist und bevor es zurückkehrt. So lässt sich eine Sitzung genau an einer Stelle beenden, die am Fakeboard
 * sonst nicht zu treffen ist. `zaehler` zählt die Aufrufe je Methode.
 */
function mitHaken(board, { nachSchreiben, nachFlash } = {}) {
  const einstellungen = board.verbindungsEinstellungen();
  const zaehler = {};
  return {
    zaehler,
    einstellungen: {
      ...einstellungen,
      erzeugeLink: (geraet) => new Proxy(einstellungen.erzeugeLink(geraet), {
        get(ziel, name) {
          const wert = Reflect.get(ziel, name, ziel);
          if (typeof wert !== 'function') return wert;
          return (...argumente) => {
            zaehler[String(name)] = (zaehler[String(name)] ?? 0) + 1;
            const antwort = wert.apply(ziel, argumente);
            if (name === 'serialWrite' && nachSchreiben) return antwort.then(() => nachSchreiben(...argumente));
            if (name === 'flash' && nachFlash) return antwort.then(() => nachFlash());
            return antwort;
          };
        },
      }),
    },
  };
}

/** Eine Verbindung, die erst das eine, beim zweiten Verbinden das andere Board wählt (Abziehen und Neuverbinden mit einem anderen Gerät). */
function verdrahteZweiBoards(eins, zwei, e1 = eins.verbindungsEinstellungen(), e2 = zwei.verbindungsEinstellungen(), weitere = {}) {
  kontext.getStore().boards.push(eins, zwei);
  let gewaehlt = 0;
  return verdrahte({
    fordereGeraet: (optionen) => (gewaehlt++ === 0 ? e1 : e2).fordereGeraet(optionen),
    erzeugeLink: (geraet) => (geraet === eins.geraet ? e1 : e2).erzeugeLink(geraet),
    beobachteAbziehen: (beobachter) => {
      const ab1 = e1.beobachteAbziehen(beobachter);
      const ab2 = e2.beobachteAbziehen(beobachter);
      return () => {
        ab1();
        ab2();
      };
    },
    ...weitere,
  });
}

pruefung('Abziehen mit dem Wortlaut von Chrome: alle Meldungen deutsch, „wurde abgezogen“ kommt zuletzt — in beiden Reihenfolgen, im schnellen Weg und beim Flashen', async () => {
  const faelle = [
    { name: 'schneller Weg', optionen: { trenntNachSchreiben: 8 }, programm: 'alle' },
    { name: 'Flashen', optionen: { seriellFehlt: true, flashDauerMs: 100, trenntWaehrendFlash: 0.5 }, programm: 'schlicht' },
  ];
  for (const fall of faelle) {
    for (const reihenfolge of ['ereignis-zuerst', 'ereignis-danach']) {
      const board = new FakerCalliope({ ...fall.optionen, abziehReihenfolge: reihenfolge });
      kontext.getStore().boards.push(board);
      const { v, log } = verdrahte(mitChromeWortlaut(board));
      assert.equal(await v.verbinden(), true);
      await warteBis(() => board.liest || log.seriellNichtVerfuegbar > 0, 3000, 'serielle Konsole');
      const { hex, dateien } = hexFuer(fall.programm);
      assert.equal(await v.uebertragen(hex, dateien), false, `${fall.name}, ${reihenfolge}`);
      // Das späte Ereignis kommt aus einem eigenen Zeitgeber: darauf warten statt eine Zeit zu raten.
      await warteBis(() => log.status.at(-1) === 'getrennt', 5000, `${fall.name}, ${reihenfolge}: Endstatus „getrennt“`);
      const was = `${fall.name}, ${reihenfolge}: ${JSON.stringify(log.fehler)}`;
      assert.ok(log.fehler.length >= 1 && log.fehler.length <= 2, was);
      // Im einzigen Platz für Meldungen gewinnt die letzte: Das muss die sein, die sagt, was geschehen ist.
      assert.match(log.fehler.at(-1), /wurde abgezogen/, was);
      for (const meldung of log.fehler) assert.match(meldung, /^(Der Calliope mini wurde abgezogen|Die Verbindung zum Calliope mini ist abgerissen)/, was);
      assert.equal(log.status.at(-1), 'getrennt', was);
      await ende({ v });
    }
  }
}, { lang: true });

pruefung('Gerät wählen scheitert aus einem anderen Grund als dem Abbruch (Verwaltung sperrt USB): eine deutsche Meldung, kein stilles Nichts', async () => {
  const sperre = () => { throw new DOMException("Failed to execute 'requestDevice' on 'USB': Access to the specified device is blocked by policy.", 'SecurityError'); };
  const k = verdrahte({ fordereGeraet: async () => sperre() });
  assert.equal(await k.v.verbinden(), false);
  assert.deepEqual(k.log.status, ['verbindet', 'getrennt']);
  assert.equal(k.log.fehler.length, 1);
  assert.match(k.log.fehler[0], /Verwaltung/);
  assert.match(k.log.fehler[0], new RegExp(HEX_SYMBOL), 'der Weg über die .hex-Datei wird genannt');
  assert.ok(k.v.uebertragungsprotokoll().some((z) => /SecurityError/.test(z)), 'der Grund steht im Protokoll');
  // Auch ein unerwarteter Fehler beim Fragen wird gemeldet, statt zu verschwinden.
  const k2 = verdrahte({ fordereGeraet: async () => { throw new TypeError('kaputt'); } });
  assert.equal(await k2.v.verbinden(), false);
  assert.equal(k2.log.fehler.length, 1);
  // Nur der abgebrochene Dialog bleibt still.
  const k3 = verdrahte({ fordereGeraet: async () => { throw new DOMException('No device selected.', 'NotFoundError'); } });
  assert.equal(await k3.v.verbinden(), false);
  assert.deepEqual(k3.log.fehler, []);
  assert.equal(k3.log.status.at(-1), 'getrennt');
});

pruefung('Übertragen, während schon etwas läuft: false mit einer Meldung statt Stille — bei einer Übertragung und bei der Probe, nur einmal je Klick', async () => {
  const k = await verbunden();
  const eins = hexFuer('alle');
  const lauf = k.v.uebertragen(eins.hex, eins.dateien);
  await warteBis(() => k.board.schreibAufrufe.length >= 5, 3000, 'Übertragung läuft');
  assert.equal(await k.v.uebertragen(eins.hex, eins.dateien), false);
  assert.equal(k.log.fehler.length, 1, JSON.stringify(k.log.fehler));
  assert.match(k.log.fehler[0], /gerade beschäftigt/);
  assert.equal(await lauf, 'schnell', 'die laufende Übertragung bleibt davon unberührt');
  assert.equal(k.log.fehler.length, 1, 'die laufende Übertragung meldet nichts dazu');

  // Die Probe belegt dieselbe Sperre.
  const probe = k.v.pruefeBoard();
  assert.equal(await k.v.uebertragen(eins.hex, eins.dateien), false);
  assert.equal(k.log.fehler.length, 2, JSON.stringify(k.log.fehler));
  assert.equal((await probe).stand, 'ok');
  // Danach geht es wieder, ohne Meldung.
  assert.equal(await k.v.uebertragen(eins.hex, eins.dateien), 'schnell');
  assert.equal(k.log.fehler.length, 2);
  await ende(k);
}, { lang: true });

// ---------- Zeitverhalten ----------
pruefung('Langsame Abfrage wie am echten Gerät (50 ms je Antwort): der schnelle Weg klappt trotzdem', async () => {
  const k = await verbunden({ abfrageMs: 50, dateien: { 'main.py': 'while True: pass\n' } });
  const { dateien } = hexFuer('servoboard');
  assert.equal(await k.v.uebertragen('', dateien), 'schnell');
  for (const [name, inhalt] of Object.entries(dateien)) assert.equal(k.board.text(name), inhalt, name);
  assert.deepEqual(k.log.boardFehler, []);
  assert.deepEqual(k.log.fehler, []);
  await ende(k);
});

pruefung('Nach Strg-B wartet die App auf die Eingabeaufforderung: bei langsamer Abfrage landet keine REPL-Meldung in der Konsole', async () => {
  // Das Banner nach Strg-B ist rund 135 Bytes lang und kommt in Rahmen zu 62 Bytes (oder weniger) im Takt der Abfrage.
  // Eine feste Pause von 60 ms reicht beim echten Takt von 50 ms nicht; der Rest läge sonst in „Ausgabe vom Calliope“.
  for (const takt of [{ abfrageMs: 50 }, { abfrageMs: 20, rahmenGroesse: 7 }]) {
    const k = await verbunden({ dateien: { 'main.py': 'while True: pass\n' }, ...takt });
    const wie = JSON.stringify(takt);
    assert.equal(await k.v.uebertragen('', hexFuer('schlicht').dateien), 'schnell', wie);
    await warte(500); // der Rest, falls er käme
    const probe = await k.v.pruefeBoard();
    assert.equal(probe.stand, 'ok', wie);
    await warte(500);
    // „MPY: soft reboot“ gehört zum Neustart und bleibt erlaubt.
    assert.ok(k.log.seriell.includes('MPY: soft reboot'), `${wie}: Neustart gemeldet`);
    assert.ok(!k.log.seriell.includes('Type "help()"'), `${wie}: Banner in der Konsole: ${JSON.stringify(k.log.seriell)}`);
    assert.ok(!k.log.seriell.includes('>>>'), `${wie}: Eingabeaufforderung in der Konsole: ${JSON.stringify(k.log.seriell)}`);
    assert.deepEqual(k.log.fehler, [], wie);
    await ende(k);
  }
}, { lang: true });

pruefung('Die Pausen beim Schreiben bleiben: 120 ms nach dem doppelten Strg-C, 5 ms zwischen den Häppchen eines Skripts', async () => {
  // Das Fakeboard verliert bei zu schnellem Schreiben nichts: Ob 120 und 5 ms am echten Gerät genügen, zeigt erst der
  // Hardwaretest (Schritte 1.5 und 1.6). Diese Prüfung hält nur fest, dass die Pausen nicht still verschwinden. Die
  // Schwellen liegen knapp darunter, weil Zeitgeber ein, zwei Millisekunden früh feuern können.
  const k = await verbunden();
  assert.equal(await k.v.uebertragen('', hexFuer('servoboard').dateien), 'schnell');
  const { schreibAufrufe: aufrufe, schreibZeiten: zeiten } = k.board;
  assert.deepEqual(aufrufe.slice(0, 2), ['\x03\x03', '\x01']);
  assert.ok(zeiten[1] - zeiten[0] >= 100, `nach Strg-C nur ${(zeiten[1] - zeiten[0]).toFixed(0)} ms`);
  // Vom ersten Häppchen des ersten Skripts bis zu seinem Strg-D (inklusive Strg-D) liegt jeweils eine Pause dazwischen.
  const ersteAusfuehrung = aufrufe.indexOf('\x04');
  assert.ok(ersteAusfuehrung > 4, 'das erste Skript besteht aus mehreren Häppchen');
  for (let i = 2; i < ersteAusfuehrung; i++) {
    assert.ok(zeiten[i + 1] - zeiten[i] >= 3, `zwischen Zugriff ${i} und ${i + 1} nur ${(zeiten[i + 1] - zeiten[i]).toFixed(1)} ms`);
  }
  await ende(k);
});

pruefung('Kommt nach Strg-B keine Eingabeaufforderung, wartet die App höchstens 1,5 Sekunden und überträgt trotzdem', async () => {
  // Das Board verliert jedes Strg-B und bleibt in der rohen REPL: Die Aufforderung „>>> “ kommt nie.
  const k = await verbunden({ verliertZeichen: (_, byte) => byte === 0x02 });
  const t0 = Date.now();
  assert.equal(await k.v.uebertragen('', hexFuer('schlicht').dateien), 'schnell', 'kein Rückfall aufs Flashen');
  const dauer = Date.now() - t0;
  assert.ok(dauer >= 1400 && dauer < 4000, `wartete ${dauer} ms`);
  assert.equal(k.board.flashAufrufe, 0);
  assert.equal(k.board.text('main.py'), PROGRAMME.schlicht);
  assert.deepEqual(k.log.fehler, []);
  await ende(k);
}, { lang: true });

// ---------- Hängender USB-Zugriff und beendete Sitzungen ----------
pruefung('Hängt ein USB-Zugriff, endet die Übertragung nach der Frist mit einer Meldung — ohne Rückfall aufs Flashen, die Sperre ist frei, nach neuem Verbinden geht es wieder', async () => {
  const k = await verbunden({ schreibenHaengtNach: 10 }, { schreibfristMs: 200 });
  const { hex, dateien } = hexFuer('alle');
  const t0 = Date.now();
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  const dauer = Date.now() - t0;
  assert.ok(dauer >= 150 && dauer < 5000, `nach ${dauer} ms`);
  assert.equal(k.board.haengendeAufrufe, 1, 'genau ein hängender Zugriff: kein Aufräumen, kein Flashen auf der toten Leitung');
  assert.equal(k.board.flashAufrufe, 0, 'bei hängendem USB wird nicht geflasht');
  assert.equal(k.log.fehler.length, 1);
  assert.match(k.log.fehler[0], /nicht geantwortet/);
  assert.equal(k.log.status.at(-1), 'verbunden');
  assert.ok(k.v.uebertragungsprotokoll().some((z) => /Zeitüberschreitung bei: Schreiben/.test(z)), 'der Grund steht im Protokoll');

  // Die Sperre ist frei: Der nächste Klick wird versucht (und hängt wieder), statt stumm abgewiesen zu werden.
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  assert.equal(k.board.haengendeAufrufe, 2, 'der zweite Klick wurde wirklich versucht');
  assert.equal(k.log.fehler.length, 2);

  // Wie es die Meldung verlangt: abziehen, anstecken, neu verbinden.
  await k.v.trennen();
  k.board.anstecken();
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => k.board.liest, 2000, 'serielle Konsole');
  assert.equal(await k.v.uebertragen(hex, dateien), 'schnell');
  gleicheBytes(k.board.bytes('main.py'), kodiere(dateien['main.py']), 'main.py');
  assert.equal(k.board.flashAufrufe, 0);
  await ende(k);
});

pruefung('Scheitert die REPL gewöhnlich und hängt dann schon das Aufräumen, ist der USB-Zugriff schuld: die Meldung dazu statt eines Flashens über die tote Leitung', async () => {
  // Die REPL schweigt (gewöhnlicher Fehler „hat nicht geantwortet“); der dritte Schreibzugriff, das Strg-B zum Aufräumen, hängt.
  const k = await verbunden({ replAntwortet: false, schreibenHaengtNach: 2 }, { schreibfristMs: 200 });
  const { hex, dateien } = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  assert.equal(k.board.haengendeAufrufe, 1, 'das Aufräumen hat gehangen');
  assert.equal(k.board.flashAufrufe, 0, 'bei hängendem USB wird nicht geflasht');
  assert.equal(k.log.fehler.length, 1, JSON.stringify(k.log.fehler));
  assert.match(k.log.fehler[0], /nicht geantwortet/);
  assert.equal(k.log.status.at(-1), 'verbunden');
  const buch = k.v.uebertragungsprotokoll();
  assert.ok(buch.some((z) => /USB-Zugriff hängt, kein Rückfall aufs Flashen/.test(z)), buch.join(' | '));
  assert.ok(!buch.some((z) => /flashe vollständig/.test(z)), 'nicht geflasht');
  // Die Sperre ist frei, und nichts ist als „REPL unbrauchbar“ vermerkt: Der nächste Klick wird wieder versucht.
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  assert.equal(k.board.haengendeAufrufe, 2, 'der zweite Klick wurde wirklich versucht');
  await ende(k);
});

pruefung('Scheitert die REPL gewöhnlich und scheitert dann auch das Aufräumen gewöhnlich (kein Hängen), bleibt der Grund der REPL erhalten und es wird geflasht', async () => {
  // Hier ist die USB-Verbindung nicht tot, nur das Strg-B schlägt einmal fehl (etwa weil das Kabel gerade abgerissen ist).
  // Der Fehler des Aufräumens darf den Grund des Rückfalls nicht ersetzen; nur eine Zeitüberschreitung tut das.
  const board = new FakerCalliope({ replAntwortet: false });
  kontext.getStore().boards.push(board);
  let geworfen = false;
  const haken = mitHaken(board, {
    nachSchreiben: async (daten) => {
      if (daten === '\x02' && !geworfen) {
        geworfen = true;
        throw new Error('Kabel wackelt');
      }
    },
  });
  const k = verdrahte(haken.einstellungen);
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => board.liest, 2000, 'serielle Konsole');
  const { hex, dateien } = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(hex, dateien), 'vollstaendig');
  assert.ok(geworfen, 'das Aufräumen ist wirklich gescheitert');
  assert.equal(board.flashAufrufe, 1, 'ein gewöhnlicher Fehler führt zum Flashen');
  const buch = k.v.uebertragungsprotokoll();
  assert.ok(buch.some((z) => /REPL-Weg nicht möglich, flashe vollständig: Error: Die REPL hat nicht geantwortet/.test(z)), buch.join(' | '));
  assert.ok(!buch.some((z) => /Kabel wackelt|USB-Zugriff hängt/.test(z)), `der Fehler des Aufräumens ersetzt den Grund nicht: ${buch.join(' | ')}`);
  assert.deepEqual(k.log.fehler, []);
  await ende(k);
}, { lang: true });

pruefung('Ein hängender USB-Zugriff zählt nicht als Fehlschlag der REPL: nach ihm wird die REPL noch zweimal abgewartet', async () => {
  // Der erste Schreibzugriff hängt einmalig; danach ist die Leitung wieder in Ordnung, aber die REPL schweigt.
  // Zählte das Hängen mit, stünde der Zähler nach der zweiten Übertragung auf 2, und die dritte übersprünge die REPL.
  const board = new FakerCalliope({ replAntwortet: false });
  kontext.getStore().boards.push(board);
  let haengt = true;
  const haken = mitHaken(board, {
    nachSchreiben: () => {
      if (!haengt) return undefined;
      haengt = false;
      return new Promise(() => {});
    },
  });
  const k = verdrahte({ ...haken.einstellungen, schreibfristMs: 200 });
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => board.liest, 2000, 'serielle Konsole');
  const { hex, dateien } = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(hex, dateien), false, 'die erste Übertragung hängt');
  assert.equal(k.log.fehler.length, 1);
  assert.equal(await k.v.uebertragen(hex, dateien), 'vollstaendig', 'zweite Übertragung: REPL schweigt, es wird geflasht');
  assert.equal(await k.v.uebertragen(hex, dateien), 'vollstaendig', 'dritte Übertragung');
  const buch = k.v.uebertragungsprotokoll();
  assert.equal(buch.filter((z) => /REPL-Weg nicht möglich/.test(z)).length, 2, `die REPL wurde zweimal versucht: ${buch.join(' | ')}`);
  assert.ok(!buch.some((z) => /schon gescheitert/.test(z)), 'nichts übersprungen');
  await ende(k);
}, { lang: true });

pruefung('Hängt ein USB-Zugriff während der Probe, endet sie nach der Frist ohne Antwort und gibt die Sperre frei', async () => {
  const k = await verbunden({ schreibenHaengtNach: 5 }, { schreibfristMs: 200 });
  const probe = await k.v.pruefeBoard();
  assert.equal(probe.stand, 'keine-antwort');
  assert.equal(k.board.haengendeAufrufe, 1, 'danach wird nichts mehr geschrieben');
  assert.ok(k.v.uebertragungsprotokoll().some((z) => /Probe abgebrochen:.*Zeitüberschreitung/.test(z)));
  // Frei: eine zweite Probe wird versucht, statt „beschäftigt“ zu melden.
  assert.equal((await k.v.pruefeBoard()).stand, 'keine-antwort');
  assert.equal(k.board.haengendeAufrufe, 2);
  await ende(k);
});

pruefung('Hängt das Trennen, kehrt trennen() nach der Frist zurück: Status „getrennt“, keine Verbindung mehr', async () => {
  const board = new FakerCalliope();
  kontext.getStore().boards.push(board);
  const grundlage = board.verbindungsEinstellungen();
  const k = verdrahte({
    ...grundlage,
    trennfristMs: 200,
    erzeugeLink: (geraet) => {
      const link = grundlage.erzeugeLink(geraet);
      link.disconnect = () => new Promise(() => {}); // DAPLink.disconnect() antwortet nie
      return link;
    },
  });
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => board.liest, 2000, 'serielle Konsole');
  const t0 = Date.now();
  await k.v.trennen();
  assert.ok(Date.now() - t0 < 5000, 'trennen() kehrt zurück');
  assert.equal(k.log.status.at(-1), 'getrennt');
  assert.equal(k.v.istVerbunden, false);
  assert.deepEqual(k.log.fehler, []);
});

pruefung('Eine abgebrochene Übertragung überlebt das Neuverbinden nicht: kein Flash des alten Programms auf das neue Board, der nächste Klick wird nicht abgewiesen', async () => {
  for (const art of ['abziehen', 'trennen']) {
    // Das erste Board verliert jedes Strg-D: Die Übertragung wartet auf eine Antwort, die nie kommt (Frist 8 s).
    const eins = new FakerCalliope({ verliertZeichen: (_, byte) => byte === 0x04 });
    const zwei = new FakerCalliope();
    kontext.getStore().boards.push(eins, zwei);
    const e1 = eins.verbindungsEinstellungen();
    const e2 = zwei.verbindungsEinstellungen();
    let gewaehlt = 0;
    const k = verdrahte({
      fordereGeraet: (optionen) => (gewaehlt++ === 0 ? e1 : e2).fordereGeraet(optionen),
      erzeugeLink: (geraet) => (geraet === eins.geraet ? e1 : e2).erzeugeLink(geraet),
      beobachteAbziehen: (beobachter) => {
        const ab1 = e1.beobachteAbziehen(beobachter);
        const ab2 = e2.beobachteAbziehen(beobachter);
        return () => {
          ab1();
          ab2();
        };
      },
    });
    assert.equal(await k.v.verbinden(), true, art);
    await warteBis(() => eins.liest, 2000, 'serielle Konsole des ersten Boards');
    const altes = hexFuer('servoboard');
    const lauf = k.v.uebertragen(altes.hex, altes.dateien);
    await warteBis(() => eins.schreibAufrufe.includes('\x04'), 3000, 'das erste Strg-D ist abgeschickt');
    let altBeendet = false;
    lauf.then(() => { altBeendet = true; });
    if (art === 'abziehen') eins.abziehen();
    else await k.v.trennen();
    assert.equal(k.v.istVerbunden, false, art);
    // Der alte Lauf wartet nicht, bis seine Frist (8 s) abläuft, sondern endet sofort.
    await warteBis(() => altBeendet, 1000, `${art}: der alte Lauf endet`);

    // Das Kind verbindet nach einer Sekunde neu (hier sofort: die Frist des alten Laufs läuft noch).
    assert.equal(await k.v.verbinden(), true, art);
    await warteBis(() => zwei.liest, 2000, 'serielle Konsole des zweiten Boards');
    const neues = hexFuer('schlicht');
    const t0 = Date.now();
    assert.equal(await k.v.uebertragen(neues.hex, neues.dateien), 'schnell', `${art}: der Klick wird nicht stumm abgewiesen`);
    assert.ok(Date.now() - t0 < 4000, `${art}: ohne Umweg`);
    assert.equal(await lauf, false, `${art}: der alte Lauf endet ohne Ergebnis`);

    assert.equal(zwei.flashAufrufe, 0, `${art}: das alte Programm wird nicht auf das neue Board geflasht`);
    assert.deepEqual(dateienAlsHex(zwei), hexDerDateien(neues.dateien), `${art}: auf dem neuen Board liegt Programm B`);
    // Der alte Lauf hat den Merker der neuen Sitzung nicht gesetzt: der nächste Klick geht ebenfalls schnell.
    const dritte = hexFuer('scd40');
    assert.equal(await k.v.uebertragen(dritte.hex, dritte.dateien), 'schnell', `${art}: nächste Übertragung`);
    assert.equal(zwei.flashAufrufe, 0, art);
    assert.ok(!k.v.uebertragungsprotokoll().some((z) => /schon gescheitert/.test(z)), `${art}: nichts übersprungen`);
    assert.equal(k.log.status.at(-1), 'verbunden', art);
    // Wer abgezogen hat, bekommt genau diese eine Meldung; der alte Lauf meldet nichts dazu, wer selbst trennt, gar nichts.
    assert.equal(k.log.fehler.length, art === 'abziehen' ? 1 : 0, `${art}: ${k.log.fehler}`);
    await ende(k);
  }
}, { lang: true });

pruefung('Ein Lauf, der in einem hängenden USB-Zugriff steckt, meldet nach dem Neuverbinden nichts und stört die neue Übertragung nicht', async () => {
  // Das erste Board hängt mitten im Skript; das Kind zieht ab und verbindet neu, während die Frist des alten Zugriffs noch läuft.
  const eins = new FakerCalliope({ schreibenHaengtNach: 6 });
  const zwei = new FakerCalliope({ abfrageMs: 50 });
  kontext.getStore().boards.push(eins, zwei);
  const e1 = eins.verbindungsEinstellungen();
  const e2 = zwei.verbindungsEinstellungen();
  let gewaehlt = 0;
  const k = verdrahte({
    fordereGeraet: (optionen) => (gewaehlt++ === 0 ? e1 : e2).fordereGeraet(optionen),
    erzeugeLink: (geraet) => (geraet === eins.geraet ? e1 : e2).erzeugeLink(geraet),
    beobachteAbziehen: (beobachter) => {
      const ab1 = e1.beobachteAbziehen(beobachter);
      const ab2 = e2.beobachteAbziehen(beobachter);
      return () => {
        ab1();
        ab2();
      };
    },
    schreibfristMs: 700,
  });
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => eins.liest, 2000, 'serielle Konsole des ersten Boards');
  const altes = hexFuer('servoboard');
  let altBeendet = false;
  const lauf = k.v.uebertragen(altes.hex, altes.dateien).then((weg) => {
    altBeendet = true;
    return weg;
  });
  await warteBis(() => eins.haengendeAufrufe === 1, 3000, 'der erste Zugriff hängt');
  eins.abziehen();
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => zwei.liest, 2000, 'serielle Konsole des zweiten Boards');

  // Die neue Übertragung läuft noch (4 Dateien bei 50 ms Abfrage), wenn die Frist des alten Zugriffs abläuft.
  const neues = hexFuer('alle');
  let neuBeendet = false;
  const neu = k.v.uebertragen(neues.hex, neues.dateien).then((weg) => {
    neuBeendet = true;
    return weg;
  });
  await warteBis(() => altBeendet, 3000, 'die Frist des alten Zugriffs läuft ab');
  assert.equal(await lauf, false);
  assert.ok(!neuBeendet, 'Voraussetzung: die neue Übertragung läuft noch');
  // Die Sperre gehört der neuen Übertragung; der Abschluss des alten Laufs hat sie nicht gelöst.
  assert.equal(await k.v.uebertragen(neues.hex, neues.dateien), false, 'eine zweite Übertragung wird abgewiesen');
  assert.equal(await neu, 'schnell');
  gleicheBytes(zwei.bytes('main.py'), kodiere(neues.dateien['main.py']), 'main.py');
  assert.equal(zwei.flashAufrufe, 0);
  // Der alte Lauf meldet nichts mehr (kein „hat nicht geantwortet“ auf der neuen Verbindung); es bleiben die Meldung
  // vom Abziehen und die Abweisung der zweiten Übertragung.
  assert.equal(k.log.fehler.length, 2, k.log.fehler.join(' | '));
  assert.match(k.log.fehler[0], /wurde abgezogen/);
  assert.match(k.log.fehler[1], /gerade beschäftigt/);
  assert.equal(k.log.status.at(-1), 'verbunden');
  await ende(k);
}, { lang: true });

pruefung('Ein beendeter Lauf schreibt nichts mehr — auch dann nicht, wenn dasselbe Board inzwischen neu verbunden ist', async () => {
  const k = await verbunden();
  const { hex, dateien } = hexFuer('schlicht');
  const lauf = k.v.uebertragen(hex, dateien);
  // Der Lauf steckt in seiner Pause nach dem doppelten Strg-C, als das Kind trennt und sofort neu verbindet.
  await warteBis(() => k.board.schreibAufrufe.length === 1, 3000, 'Strg-C geschickt');
  await k.v.trennen();
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => k.board.liest, 2000, 'serielle Konsole');
  assert.equal(await lauf, false);
  await warte(100);
  assert.deepEqual(k.board.schreibAufrufe, ['\x03\x03'], 'nach dem Neuverbinden kam nichts mehr vom alten Lauf');
  assert.equal(k.board.zustand, 'repl');
  await ende(k);
});

pruefung('Endet die Sitzung genau während des letzten Strg-D, meldet der Lauf nichts Gelungenes: false, „getrennt“, nichts „erwartet“ — bei Abziehen und bei Trennen', async () => {
  for (const art of ['abziehen', 'trennen']) {
    const board = new FakerCalliope();
    kontext.getStore().boards.push(board);
    let k;
    let rohAusGesehen = false;
    let ausgeloest = false;
    // Das letzte Strg-D einer Übertragung ist das erste nach dem Strg-B, das aus der rohen REPL führt.
    const haken = mitHaken(board, {
      nachSchreiben: async (daten) => {
        if (daten === '\x02') rohAusGesehen = true;
        else if (daten === '\x04' && rohAusGesehen && !ausgeloest) {
          ausgeloest = true;
          if (art === 'abziehen') board.abziehen();
          else await k.v.trennen();
        }
      },
    });
    k = verdrahte(haken.einstellungen);
    assert.equal(await k.v.verbinden(), true, art);
    await warteBis(() => board.liest, 2000, 'serielle Konsole');
    const programm = hexFuer('schlicht');
    assert.equal(await k.v.uebertragen(programm.hex, programm.dateien), false, `${art}: der Lauf meldet keinen Erfolg`);
    assert.ok(ausgeloest, `${art}: die Sitzung endete wirklich am letzten Strg-D`);
    assert.equal(k.log.status.at(-1), 'getrennt', `${art}: Endstatus (${k.log.status})`);
    assert.notEqual(k.log.fortschritt.at(-1), 1, `${art}: kein Fortschritt „fertig“`);
    assert.equal(k.v.istVerbunden, false, art);
    assert.deepEqual((await k.v.pruefeBoard()).erwartet, {}, `${art}: der abgebrochene Lauf hat nichts als „übertragen“ vermerkt`);
    assert.equal(k.log.fehler.length, art === 'abziehen' ? 1 : 0, `${art}: ${k.log.fehler}`);
    await ende(k);
  }
});

pruefung('Ein Flashen, das erst nach Trennen und Neuverbinden zurückkehrt, ändert die neue Sitzung nicht: false, kein Mitlesen am alten Board, nichts „erwartet“, der Merker der neuen Sitzung bleibt', async () => {
  // Das Flashen ist auf dem alten Board durch, kehrt aber erst zurück, wenn die Prüfung das Tor öffnet (wie ein Flashen, dessen
  // letzter Zugriff nach dem Trennen noch gelingt). Dazwischen verbindet die App neu, mit einem anderen Board.
  const alt = '# alt\n' + 'x = 1\n'.repeat(250);
  let imFlash = false;
  let oeffneTor;
  const tor = new Promise((auf) => { oeffneTor = auf; });
  const eins = new FakerCalliope({ platz: 20 * 128, dateien: { 'main.py': alt }, laeuft: false });
  // Das zweite Board: Die REPL stößt an den Platz, und das Flashen scheitert — der Merker der neuen Sitzung ist gesetzt.
  const zwei = new FakerCalliope({ platz: 20 * 128, dateien: { 'main.py': alt }, laeuft: false, flashSchlaegtFehl: true });
  const haken1 = mitHaken(eins, { nachFlash: async () => { imFlash = true; await tor; } });
  const k = verdrahteZweiBoards(eins, zwei, haken1.einstellungen);
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => eins.liest, 2000, 'serielle Konsole des ersten Boards');
  const { hex, dateien } = hexFuer('servoboard');
  const lauf = k.v.uebertragen(hex, dateien);
  await warteBis(() => imFlash, 3000, 'das Flashen ist durch, kehrt aber nicht zurück');
  await k.v.trennen();
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => zwei.liest, 2000, 'serielle Konsole des zweiten Boards');
  assert.equal(await k.v.uebertragen(hex, dateien), false, 'in der neuen Sitzung scheitern REPL und Flashen');
  assert.equal(zwei.flashAufrufe, 1);

  oeffneTor();
  assert.equal(await lauf, false, 'der alte Lauf endet ohne Ergebnis');
  assert.equal(haken1.zaehler.startSerialRead, 1, 'das Mitlesen am alten Board wird nicht neu gestartet');
  assert.equal(eins.liest, false, 'am alten Board liest niemand mehr');
  assert.equal(k.log.status.at(-1), 'verbunden');
  const probe = await k.v.pruefeBoard();
  assert.deepEqual(probe.erwartet, {}, 'was das alte Flashen geschrieben hat, gilt nicht für das neue Board');
  // Der Merker der neuen Sitzung steht noch: Der alte Lauf hat ihn nicht gelöscht.
  const zugriffe = zwei.schreibAufrufe.length;
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  assert.equal(zwei.schreibAufrufe.length, zugriffe, 'die REPL wird nicht noch einmal versucht');
  assert.ok(k.v.uebertragungsprotokoll().some((z) => /schneller Weg übersprungen: in dieser Verbindung schon gescheitert/.test(z)));
  assert.deepEqual(k.log.fehler.filter((m) => !/Flash error/.test(m)), [], 'keine fremde Meldung');
  await ende(k);
});

pruefung('Eine alte Probe, die in einem hängenden USB-Zugriff steckt, löst die Sperre der neuen Übertragung nicht', async () => {
  // Gegenstück zum Test mit der Übertragung: Das erste Board hängt mitten in der Probe; das Kind zieht ab und verbindet neu,
  // während die Frist des alten Zugriffs noch läuft. Die neue Übertragung läuft länger als diese Frist.
  const eins = new FakerCalliope({ schreibenHaengtNach: 6 });
  const zwei = new FakerCalliope({ abfrageMs: 50 });
  const k = verdrahteZweiBoards(eins, zwei, undefined, undefined, { schreibfristMs: 700 });
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => eins.liest, 2000, 'serielle Konsole des ersten Boards');
  let probeBeendet = false;
  const alteProbe = k.v.pruefeBoard().then((probe) => {
    probeBeendet = true;
    return probe;
  });
  await warteBis(() => eins.haengendeAufrufe === 1, 3000, 'der erste Zugriff hängt');
  eins.abziehen();
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => zwei.liest, 2000, 'serielle Konsole des zweiten Boards');

  const neues = hexFuer('alle');
  let neuBeendet = false;
  const neu = k.v.uebertragen(neues.hex, neues.dateien).then((weg) => {
    neuBeendet = true;
    return weg;
  });
  await warteBis(() => probeBeendet, 3000, 'die Frist der alten Probe läuft ab');
  assert.equal((await alteProbe).stand, 'keine-antwort');
  assert.ok(!neuBeendet, 'Voraussetzung: die neue Übertragung läuft noch');
  // Die Sperre gehört der neuen Übertragung; der Abschluss der alten Probe hat sie nicht gelöst.
  assert.equal(await k.v.uebertragen(neues.hex, neues.dateien), false, 'eine zweite Übertragung wird abgewiesen');
  assert.equal((await k.v.pruefeBoard()).stand, 'beschaeftigt', 'auch die Probe wird abgewiesen');
  assert.equal(await neu, 'schnell');
  gleicheBytes(zwei.bytes('main.py'), kodiere(neues.dateien['main.py']), 'main.py');
  assert.equal(zwei.flashAufrufe, 0);
  assert.equal(k.log.fehler.length, 2, k.log.fehler.join(' | '));
  assert.match(k.log.fehler[0], /wurde abgezogen/);
  assert.match(k.log.fehler[1], /gerade beschäftigt/);
  await ende(k);
}, { lang: true });

pruefung('Ohne eigene Frist gilt für einen hängenden Schreibzugriff die Vorgabe von 5 Sekunden', async () => {
  const k = await verbunden({ schreibenHaengtNach: 3 });
  const { hex, dateien } = hexFuer('schlicht');
  const t0 = Date.now();
  assert.equal(await k.v.uebertragen(hex, dateien), false);
  const dauer = Date.now() - t0;
  // Nach unten gilt die Frist (ein Zeitgeber feuert höchstens ein, zwei Millisekunden früh); nach oben genügt es,
  // sie von einer vergessenen Null oder einem Faktor 100 zu trennen.
  assert.ok(dauer >= 4900 && dauer < 20000, `nach ${dauer} ms`);
  assert.match(k.log.fehler[0], /nicht geantwortet/);
  await ende(k);
}, { lang: true });

pruefung('Ohne eigene Frist wartet trennen() bei einem hängenden disconnect() die Vorgabe von 3 Sekunden', async () => {
  const board = new FakerCalliope();
  kontext.getStore().boards.push(board);
  const grundlage = board.verbindungsEinstellungen();
  const k = verdrahte({
    ...grundlage,
    erzeugeLink: (geraet) => {
      const link = grundlage.erzeugeLink(geraet);
      link.disconnect = () => new Promise(() => {}); // DAPLink.disconnect() antwortet nie
      return link;
    },
  });
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => board.liest, 2000, 'serielle Konsole');
  const t0 = Date.now();
  await k.v.trennen();
  const dauer = Date.now() - t0;
  assert.ok(dauer >= 2900 && dauer < 20000, `nach ${dauer} ms`);
  assert.equal(k.log.status.at(-1), 'getrennt');
}, { lang: true });

// ---------- Bekannte Fehler ----------
pruefung('Zwei Übertragungen kurz hintereinander (Doppelklick) verfälschen nichts: kein Rückfall aufs Flashen, am Ende liegt ein vollständiges Programm auf dem Board', async () => {
  const k = await verbunden({ dateien: { 'main.py': '# alt\n' } });
  const erstes = hexFuer('alle');
  const zweites = hexFuer('schlicht');
  const lauf1 = k.v.uebertragen(erstes.hex, erstes.dateien);
  // Der zweite Klick fällt mitten in das Skript des ersten Treibers; sein Strg-C in der rohen REPL verwirft das Halbgesendete.
  await warteBis(() => k.board.schreibAufrufe.length >= 15, 3000, 'erste Übertragung mitten im Skript');
  const lauf2 = k.v.uebertragen(zweites.hex, zweites.dateien);
  const ergebnisse = await Promise.allSettled([lauf1, lauf2]);
  await warte(50);
  assert.ok(ergebnisse.every((e) => e.status === 'fulfilled'), 'keine Ausnahme');
  assert.equal(k.board.flashAufrufe, 0, `${k.board.flashAufrufe}× vollständig geflasht, obwohl beide Programme gut waren (Ergebnisse: ${ergebnisse.map((e) => e.value)})`);
  const ist = dateienAlsHex(k.board);
  assert.ok(JSON.stringify(ist) === JSON.stringify(hexDerDateien(erstes.dateien)) || JSON.stringify(ist) === JSON.stringify(hexDerDateien(zweites.dateien)),
    'auf dem Board liegt eines der beiden Programme vollständig');
  await ende(k);
}, { lang: true });

pruefung('Ein verlorenes Zeichen auf dem Weg zum Board bleibt nicht unbemerkt', async () => {
  // Das einzige „Q“ steckt mitten im Text von main.py; es geht auf der UART verloren.
  const k = await verbunden({ verliertZeichen: (_, byte) => byte === 0x51 });
  const dateien = { 'main.py': 'from calliopemini import *\ndisplay.scroll("QRZ")\n' };
  const weg = await k.v.uebertragen(hexFuer('schlicht').hex, dateien);
  const inhalt = k.board.text('main.py');
  assert.ok(inhalt === dateien['main.py'] || weg !== 'schnell',
    `übertragen als „${weg}“, auf dem Board steht aber: ${JSON.stringify(inhalt)}`);
  await ende(k);
}, { bekannt: BEKANNT.zeichenverlust });

// ---------- Kette von den Blöcken bis aufs Board ----------
pruefung('Kette für alle Programme der Lernreihe: Blöcke → Python → .hex → schneller Weg → main.py gleich dem Python', async () => {
  assert.ok(lernreihe.length >= 10, 'die Lernreihe ist da');
  const k = await verbunden();
  const flash = aufbau();
  await flash.board.connect();
  for (const beispiel of lernreihe) {
    const ws = new Blockly.Workspace();
    try {
      Blockly.serialization.workspaces.load(beispiel.workspace, ws);
      const python = generatePython(ws);
      const { hex, dateien } = buildHex(python);
      assert.equal(await k.v.uebertragen(hex, dateien), 'schnell', `${beispiel.id}: Weg`);
      gleicheBytes(k.board.bytes('main.py'), kodiere(python), `${beispiel.id}: main.py auf dem Board`);
      // Dasselbe Programm per Flashen: gleiches Dateisystem.
      await flash.board.flash(kodiere(hex));
      assert.deepEqual(dateienAlsHex(k.board), dateienAlsHex(flash.board), `${beispiel.id}: schneller Weg gegen Flashen`);
      await warteBis(() => k.board.zustand === 'programm', 3000, `${beispiel.id}: Programm läuft an`);
    } finally {
      ws.dispose();
    }
  }
  assert.deepEqual(k.log.fehler, []);
  assert.deepEqual(k.log.boardFehler, []);
  assert.equal(k.board.flashAufrufe, 0);
  await ende(k);
}, { lang: true });

// ---------- Für den Browser ----------
pruefung('?fakeboard: Szenarien aus der Adresse, dasselbe Board bei gleicher Adresse, kein Board ohne den Schalter', async () => {
  assert.equal(fakeboardAusAdresse('?projekt=1'), null);
  assert.equal(fakeboardAusAdresse(''), null);
  const gewarnt = [];
  const alt = console.warn;
  const altDebug = console.debug; // das Fakeboard aus der Adresse protokolliert in die Konsole
  console.warn = (...t) => gewarnt.push(t.join(' '));
  console.debug = () => {};
  try {
    const board = fakeboardAusAdresse('?fakeboard=stumm,platz=2048,abziehen=3,unsinn');
    assert.ok(board instanceof FakerCalliope);
    assert.equal(board.zustand, 'stumm');
    assert.equal(fakeboardAusAdresse('?fakeboard=stumm,platz=2048,abziehen=3,unsinn'), board);
    assert.equal(globalThis.fakeboard, board, 'steht als window.fakeboard bereit');
    assert.equal(gewarnt.length, 1);
    assert.match(gewarnt[0], /unbekanntes Szenario „unsinn“/);
    assert.equal(typeof fakeboardAusAdresse('?fakeboard').verbindungsEinstellungen().erzeugeLink, 'function');
    // haengt=N: Nach N Schreibzugriffen kehrt keiner mehr zurück.
    const haengt = fakeboardAusAdresse('?fakeboard=haengt=1');
    await haengt.connect();
    await haengt.serialWrite('a');
    const zweiter = await Promise.race([haengt.serialWrite('b').then(() => 'fertig'), warte(40).then(() => 'haengt')]);
    assert.equal(zweiter, 'haengt');
    assert.equal(haengt.haengendeAufrufe, 1);
  } finally {
    console.warn = alt;
    console.debug = altDebug;
    delete globalThis.fakeboard;
  }
});

// ---------- Die Probe am Board und das Protokoll (Phase 3 der Roadmap) ----------
const messung = (probe, id) => probe.messungen.find((m) => m.id === id);
const punktVon = (probe, id) => bewerteProbe(probe).find((p) => p.id === id);

pruefung('Probe am Board: sechs Antworten, main.py gleich lang wie übertragen, nur lesend, danach läuft das Programm wieder', async () => {
  const k = await verbunden();
  const eins = hexFuer('servoboard');
  assert.equal(await k.v.uebertragen(eins.hex, eins.dateien), 'schnell');
  await warteBis(() => k.board.zustand === 'programm', 3000, 'Programm läuft an');
  const vorher = dateienAlsHex(k.board);
  const skripteVorher = k.board.skripte.length;

  const probe = await k.v.pruefeBoard();
  assert.equal(probe.stand, 'ok');
  assert.deepEqual(probe.messungen.map((m) => m.id), ['firmware', 'speicher', 'dateien', 'groesse', 'status', 'inhalt']);
  assert.ok(probe.messungen.every((m) => m.ok), JSON.stringify(probe.messungen));
  const bytes = kodiere(eins.dateien['main.py']).length;
  assert.equal(messung(probe, 'groesse').wert, String(bytes));
  assert.equal(messung(probe, 'inhalt').wert, String(bytes));
  assert.match(messung(probe, 'status').wert, new RegExp(`^\\(\\d+, 0, 0, 0, 0, 0, ${bytes}, `));
  assert.match(messung(probe, 'dateien').wert, /^\['main\.py', .*'servoboard\.py'|^\['servoboard\.py', .*'main\.py'/);
  assert.match(messung(probe, 'firmware').wert, /MicroPython/);
  assert.equal(probe.erwartet['main.py'], bytes);
  assert.deepEqual(bewerteProbe(probe).map((p) => `${p.id}:${p.stand}`), ['board:ok', 'board-main:ok', 'board-groesse:ok', 'board-speicher:ok']);
  assert.equal(punktVon(probe, 'board-main').kurz, `${bytes} Bytes, gleich lang wie übertragen`);

  // Nur gelesen: kein Skript hat eine Datei geöffnet oder gelöscht, der Inhalt ist derselbe, und es waren genau sechs Fragen.
  assert.equal(k.board.skripte.length - skripteVorher, 6);
  assert.ok(k.board.skripte.slice(skripteVorher).every((l) => l.ergebnis === 'ok' && l.geoeffnet.length === 0 && l.entfernt.length === 0));
  assert.deepEqual(dateienAlsHex(k.board), vorher);
  // Wie nach einer Übertragung: Neustart, main.py läuft wieder, und die Verbindung ist frei.
  await warteBis(() => k.board.zustand === 'programm', 3000, 'Programm läuft nach der Probe wieder');
  assert.equal(await k.v.uebertragen(eins.hex, eins.dateien), 'schnell');
  assert.deepEqual(k.log.fehler, []);
  await ende(k);
});

pruefung('Probe am Board nach dem Vollflashen: auch dann ist bekannt, was übertragen wurde', async () => {
  const k = await verbunden({ fremdeFirmware: true });
  const eins = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(eins.hex, eins.dateien), 'vollstaendig');
  const probe = await k.v.pruefeBoard();
  assert.equal(probe.stand, 'ok');
  assert.equal(probe.erwartet['main.py'], kodiere(eins.dateien['main.py']).length);
  assert.equal(punktVon(probe, 'board-main').stand, 'ok');
  assert.match(punktVon(probe, 'board-main').kurz, /gleich lang wie übertragen$/);
  await ende(k);
}, { lang: true });

pruefung('Probe am Board: nach einem frischen Verbinden ist nichts „erwartet“, und ohne main.py sagt es das', async () => {
  const k = await verbunden();
  const probe = await k.v.pruefeBoard();
  assert.equal(probe.stand, 'ok');
  assert.deepEqual(probe.erwartet, {});
  assert.equal(messung(probe, 'groesse').ok, false);
  assert.match(messung(probe, 'groesse').wert, /ENOENT/);
  const main = punktVon(probe, 'board-main');
  assert.equal(main.stand, 'warnung');
  assert.equal(main.kurz, 'fehlt');
  // Die Funktion gibt es, nur die Datei nicht: das ist kein Mangel der Firmware.
  assert.equal(punktVon(probe, 'board-groesse').stand, 'ok');
  await ende(k);
});

pruefung('Probe am Board: nach neuem Verbinden und nach einer gescheiterten Übertragung ist nichts mehr „erwartet“', async () => {
  const k = await verbunden();
  const eins = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(eins.hex, eins.dateien), 'schnell');
  assert.ok((await k.v.pruefeBoard()).erwartet['main.py'] > 0, 'nach der Übertragung ist die Größe bekannt');
  await k.v.trennen();
  assert.equal(await k.v.verbinden(), true);
  await warteBis(() => k.board.liest, 3000, 'serielle Konsole');
  const neu = await k.v.pruefeBoard();
  assert.deepEqual(neu.erwartet, {}, 'eine neue Sitzung weiß nicht, was auf dem Board liegt');
  assert.match(punktVon(neu, 'board-main').kurz, /^\d+ Bytes$/, 'ohne Erwartung steht nur die Größe da');
  await ende(k);

  // Auf halbem Weg gescheitert (die REPL stößt an den Platz, das Flashen schlägt fehl): Was liegt nun auf dem Board? Unbekannt.
  const { hex, dateien } = hexFuer('servoboard');
  const alt = '# alt\n' + 'x = 1\n'.repeat(250);
  const m = await verbunden({ platz: 20 * 128, laeuft: false, flashSchlaegtFehl: true });
  assert.equal(await m.v.uebertragen('', { 'main.py': alt }), 'schnell');
  assert.equal(await m.v.uebertragen(hex, dateien), false);
  assert.ok(m.board.skripte.some((l) => /ENOSPC/.test(l.fehlerausgabe)), 'die zweite Übertragung ist gescheitert');
  const danach = await m.v.pruefeBoard();
  assert.equal(danach.stand, 'ok');
  assert.deepEqual(danach.erwartet, {});
  await ende(m);
});

pruefung('Probe am Board: nicht verbunden, beschäftigt oder ohne serielle Konsole — sie sagt es und fragt nichts', async () => {
  const a = aufbau();
  assert.deepEqual(await a.v.pruefeBoard(), { stand: 'nicht-verbunden', messungen: [], erwartet: {} });
  assert.equal(bewerteProbe(await a.v.pruefeBoard())[0].stand, 'warnung');

  const b = await verbunden();
  const eins = hexFuer('alle');
  const lauf = b.v.uebertragen(eins.hex, eins.dateien);
  await warteBis(() => b.board.schreibAufrufe.length >= 5, 3000, 'Übertragung läuft');
  const mitten = await b.v.pruefeBoard();
  assert.equal(mitten.stand, 'beschaeftigt');
  assert.deepEqual(mitten.messungen, []);
  assert.equal(await lauf, 'schnell', 'die Übertragung bleibt davon unberührt');
  gleicheBytes(b.board.bytes('main.py'), kodiere(eins.dateien['main.py']), 'main.py');
  await ende(b);

  const c = await verbunden({ seriellFehlt: true });
  const ohne = await c.v.pruefeBoard();
  assert.equal(ohne.stand, 'keine-antwort');
  assert.equal(c.board.skripte.length, 0);
  assert.equal(bewerteProbe(ohne)[0].stand, 'fehlt');
  await ende(c);
});

pruefung('Probe am Board: schweigt die REPL, bricht sie nach der Frist ab und gibt die Verbindung frei', async () => {
  const k = await verbunden({ replAntwortet: false });
  const probe = await k.v.pruefeBoard();
  assert.equal(probe.stand, 'keine-antwort');
  assert.deepEqual(probe.messungen, []);
  assert.ok(k.v.uebertragungsprotokoll().some((z) => /Probe abgebrochen: Error: Die REPL hat nicht geantwortet/.test(z)));
  assert.equal(k.v.istVerbunden, true);
  // Frei: Eine zweite Probe wird versucht (nicht „beschäftigt“) und scheitert auf dieselbe Weise.
  assert.equal((await k.v.pruefeBoard()).stand, 'keine-antwort');
  await ende(k);
}, { lang: true });

pruefung('Scheitert die Probe auf halbem Weg, holt sie das Board aus der rohen REPL zurück', async () => {
  // Das Board verliert jedes Strg-D: Es sitzt in der rohen REPL, und die erste Frage bleibt unbeantwortet (Frist 5 s).
  const k = await verbunden({ verliertZeichen: (_, byte) => byte === 0x04 });
  const probe = await k.v.pruefeBoard();
  assert.equal(probe.stand, 'keine-antwort');
  assert.deepEqual(probe.messungen, []);
  assert.equal(k.board.schreibAufrufe.at(-1), '\x02', 'zuletzt kam Strg-B');
  assert.equal(k.board.zustand, 'repl', 'zurück in der normalen REPL, damit das nächste Programm wieder ankommt');
  await ende(k);
}, { lang: true });

pruefung('Probe am Board: eine Firmware ohne os.size meldet den Fehler, der Rest geht, und main.py wird über die Länge des Inhalts verglichen', async () => {
  const k = await verbunden({ fehlendeFunktionen: ['os.size'] });
  const eins = hexFuer('schlicht');
  assert.equal(await k.v.uebertragen(eins.hex, eins.dateien), 'schnell');
  const probe = await k.v.pruefeBoard();
  assert.equal(probe.stand, 'ok');
  assert.equal(messung(probe, 'groesse').ok, false);
  assert.match(messung(probe, 'groesse').wert, /^AttributeError: 'module' object has no attribute 'size'$/);
  for (const id of ['firmware', 'speicher', 'dateien', 'status', 'inhalt']) assert.equal(messung(probe, id).ok, true, id);
  assert.equal(punktVon(probe, 'board-groesse').stand, 'warnung');
  assert.equal(punktVon(probe, 'board-groesse').kurz, 'geht nicht');
  assert.equal(punktVon(probe, 'board-main').stand, 'ok');
  assert.match(punktVon(probe, 'board-main').kurz, /gleich lang wie übertragen$/);
  await ende(k);
});

pruefung('Probe am Board: ein auf der Leitung verlorenes Zeichen macht main.py kürzer — die Probe zeigt die Abweichung', async () => {
  // Dasselbe Szenario wie beim bekannten Fehler „zeichenverlust“ unten: Die Übertragung selbst merkt nichts, die Probe schon.
  const k = await verbunden({ verliertZeichen: (_, byte) => byte === 0x51 });
  const dateien = { 'main.py': 'from calliopemini import *\ndisplay.scroll("QRZ")\n' };
  assert.equal(await k.v.uebertragen(hexFuer('schlicht').hex, dateien), 'schnell');
  const soll = kodiere(dateien['main.py']).length;
  const probe = await k.v.pruefeBoard();
  assert.equal(probe.erwartet['main.py'], soll);
  assert.equal(messung(probe, 'groesse').wert, String(soll - 1));
  const main = punktVon(probe, 'board-main');
  assert.equal(main.stand, 'fehlt');
  assert.equal(main.kurz, `${soll - 1} statt ${soll} Bytes`);
  assert.ok(main.hinweis.length > 40);
  await ende(k);
});

pruefung('Protokoll der Verbindung: Uhrzeit, Dateien mit Größe, Probe — und kein Programmtext', async () => {
  const k = await verbunden();
  const dateien = { 'main.py': 'from calliopemini import *\ndisplay.scroll("GEHEIMER-TEXT")\n' };
  await k.v.uebertragen(hexFuer('schlicht').hex, dateien);
  await k.v.pruefeBoard();
  const buch = k.v.uebertragungsprotokoll();
  assert.ok(buch.length >= 8, buch.join(' | '));
  assert.ok(buch.every((z) => /^\d\d:\d\d:\d\d\.\d{3} \S/.test(z)), 'jede Zeile beginnt mit der Uhrzeit');
  const alles = buch.join('\n');
  assert.match(alles, /verbunden/);
  assert.match(alles, new RegExp(`Übertragung beginnt: main\\.py ${kodiere(dateien['main.py']).length} Bytes`));
  assert.match(alles, /über die REPL übertragen/);
  assert.match(alles, /Probe beginnt/);
  assert.match(alles, /Probe groesse → \d+/);
  assert.match(alles, /Probe fertig/);
  assert.doesNotMatch(alles, /GEHEIMER/);
  // Eine Kopie: Wer das Ergebnis ändert, ändert nicht das Gedächtnis.
  buch.length = 0;
  assert.ok(k.v.uebertragungsprotokoll().length >= 8);
  await ende(k);
});

/** Ein Bericht, wie ihn die App aus Probe und Protokoll dieser Verbindung baut. */
function berichtVon(k, board) {
  return baueBericht({
    version: '0.0.0', zeit: new Date(2026, 10, 3, 9, 0), adresse: 'http://localhost/', browser: 'Test', bildschirm: '1×1',
    punkte: [], board, protokoll: k.v.uebertragungsprotokoll(),
  });
}

pruefung('Bericht und Protokoll nennen keine Namen fremder Dateien auf dem Calliope — die eigenen (main.py, Treiber) schon', async () => {
  const fremd = 'Max_Mustermann_Klasse9b.py';
  const k = await verbunden({ dateien: { [fremd]: '# fremd\n', 'Notizen Lara.txt': 'x' } });
  const eins = hexFuer('servoboard');
  assert.equal(await k.v.uebertragen(eins.hex, eins.dateien), 'schnell');
  assert.ok(k.board.dateiNamen().includes(fremd), 'das Board hat die fremde Datei wirklich noch');
  const probe = await k.v.pruefeBoard();
  assert.equal(probe.stand, 'ok');
  const namen = messung(probe, 'dateien').wert;
  assert.match(namen, /'main\.py'/);
  assert.match(namen, /'servoboard\.py'/);
  assert.match(namen, /'…'/);
  const bericht = berichtVon(k, probe);
  for (const geheim of ['Mustermann', 'Klasse9b', 'Notizen', 'Lara']) {
    assert.ok(!bericht.includes(geheim), `„${geheim}“ steht im Bericht:\n${bericht}`);
    assert.ok(!k.v.uebertragungsprotokoll().join('\n').includes(geheim), `„${geheim}“ steht im Protokoll`);
  }
  assert.match(bericht, /Probe dateien → \[.*'main\.py'.*\]/);
  await ende(k);
});

pruefung('Bericht ohne Steuerzeichen, auch nach einem Fristablauf der rohen REPL (kein rohes Ende-Zeichen in „erwartet: …“)', async () => {
  // Das Ende-Zeichen (0x04), mit dem das Board ein Skript abschließt, geht verloren: Die Antwort bleibt aus, die Frist läuft ab.
  const k = await verbunden({ verliertZeichen: (_, byte) => byte === 0x04 });
  const probe = await k.v.pruefeBoard();
  assert.equal(probe.stand, 'keine-antwort');
  const buch = k.v.uebertragungsprotokoll().join('\n');
  assert.match(buch, /Probe abgebrochen: Error: Die REPL hat nicht geantwortet \(erwartet: \\x04>\)/, 'der Grund steht lesbar im Protokoll');
  const bericht = berichtVon(k, probe);
  const zeichen = [...bericht].filter((z) => z.charCodeAt(0) < 0x20 && z !== '\n' && z !== '\t');
  assert.deepEqual(zeichen, [], `Steuerzeichen im Bericht: ${zeichen.map((z) => z.charCodeAt(0).toString(16))}`);
  await ende(k);
}, { lang: true });

// ---------------------------------------------------------------------------
let abgeschlossen = false;
process.on('exit', (code) => {
  // Ein stilles Ende mitten im Lauf (etwa ein hängender Zeitgeber) darf nicht wie Erfolg aussehen.
  if (!abgeschlossen && code === 0) {
    console.error('✗ boardcheck wurde vorzeitig beendet');
    process.exitCode = 1;
  }
});

alleAusfuehren().then(
  () => {
    abgeschlossen = true;
    if (!aufgaben.length) {
      console.error(`Keine Prüfung passt zu NUR=${process.env.NUR}`);
      process.exit(1);
    }
    if (unbehandelt.length) {
      console.log(`\n✗ ${unbehandelt.length} Ausnahme(n), die niemand abgefangen hat:`);
      for (const grund of unbehandelt) console.log(String(grund?.stack ?? grund).split('\n').slice(0, 6).map((z) => `    ${z}`).join('\n'));
    }
    console.log(`\n${bestanden} Prüfungen bestanden${warnungen ? `, ${warnungen} bekannte Fehler (Warnung)` : ''}${fehlgeschlagen.length ? `, ${fehlgeschlagen.length} fehlgeschlagen` : ''}.`);
    if (fehlgeschlagen.length) console.log(`Fehlgeschlagen:\n${fehlgeschlagen.map((n) => `  - ${n}`).join('\n')}`);
    process.exit(fehlgeschlagen.length || unbehandelt.length ? 1 : 0);
  },
  (fehler) => {
    console.error(fehler);
    process.exit(1);
  },
);
