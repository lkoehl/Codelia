// Führt Blockly-Arbeitsräume in beiden Laufzeiten aus und vergleicht, was sie tun.
//
//  - Board: der erzeugte Python-Text läuft in CPython. Eine Attrappe des Moduls `calliopemini`
//    (wie `reihenRunner` in scripts/regressioncheck.mjs) schreibt jede sichtbare Wirkung als Zeile
//    ins Protokoll. Viele Programme laufen in einem einzigen Python-Prozess (Stapel, JSON hin und zurück).
//  - Simulator: derselbe Arbeitsraum als JavaScript auf der echten `Maschine`, mit denselben Zeilen
//    als Protokoll (wie `simReihenLauf`). Nur die Ein- und Ausgabe ist ersetzt, die Rechenregeln
//    (rechne, text, zaehle, Listen …) sind die echten.
//
// Was als Zeile ins Protokoll kommt, steht in beiden Läufern gleich:
//   text:<Text>            display.scroll / laufschrift          warte:<ms>        sleep / schlafe
//   zeige:bild:<NAME>      display.show(Image.NAME)              zeige:muster:<5x5>  display.show(Image('…'))
//   leer                   display.clear                          anzeige:an|aus    display.on / off
//   pixel:<x>,<y>,<hell>   display.set_pixel                      ausgabe:<Text>    print / m.melde
//   funk:<Text>            radio.send                             funkgruppe:<n>    radio.config(group=)
//   leds:<a>,<b>,<c>       NeoPixel.show / rgb-Aufrufe (#rrggbb, „-“ für aus)
//
// Was bewusst nicht gleich behandelt wird (jede Angleichung steht hier, nirgends sonst):
//   1. Der Vorbau von generatePython (display.on, clear, NeoPixel.clear …) wird nicht protokolliert.
//      Er endet mit `pin_M1_SPEED.write_digital(0)`; der Simulator macht dasselbe beim Zurücksetzen selbst.
//   2. Wartezeiten: Python schneidet per int() ab, der Simulator übergibt die Kommazahl an setTimeout, das
//      ebenfalls auf ganze Millisekunden abschneidet. Das Protokoll des Simulators schneidet daher ab.
//   3. LEDs: auf dem Board ist (0, 0, 0) „aus“, im Simulator null oder '#000000'. Beides heißt hier „-“.
//   4. Fehler werden nur als „Fehler ja/nein“ verglichen, nicht ihr Wortlaut (Python: ZeroDivisionError,
//      Simulator: SimFehler mit deutschem Satz). Der Wortlaut steht im Bericht.
//   5. Die Tick-Grenze (Anzahl Anzeige- und Warteereignisse) beendet beide Seiten ohne Fehler; so enden
//      auch „Wiederhole endlos“-Programme an derselben Stelle.
//
// Die Attrappe des Boards folgt dem Quelltext der Firmware (calliope-edu/micropython-calliope-mini-v3, Zweig oct24-mini3,
// src/codal_port): display.scroll nimmt Text, Ganz- und Kommazahlen, set_pixel nur ganze Zahlen im Bereich, sleep
// Zahlen, radio.send nur Text (und kürzt auf 29 Bytes), neopixel.NeoPixel.clear() schreibt selbst. Nichts davon ist
// am Gerät geprüft. Nicht nachgebildet: 32-Bit-Kommazahlen (CPython rechnet mit 64 Bit) und alles, was Sensoren,
// Tasten, Ton und Motoren betrifft.

import { spawn } from 'node:child_process';
import * as Blockly from 'blockly';
import * as fieldColourNS from '@blockly/field-colour';
import { blockDefinitions } from '../../src/blocks/definitions.ts';
import { generatePython } from '../../src/blocks/generator.ts';
import { generateSimJs } from '../../src/sim/generator.ts';
import { Maschine, SimFehler } from '../../src/sim/machine.ts';
import { funkText, ganzeZahl } from '../../src/sim/values.ts';

(fieldColourNS.default ?? fieldColourNS).registerFieldColour?.();
// Blockly meldet beim Laden „controls_repeat_ext überschreibt …“; das ist gewollt (eigene Definition).
{
  const warnung = console.warn;
  console.warn = () => {};
  try { Blockly.defineBlocksWithJsonArray(blockDefinitions); } finally { console.warn = warnung; }
}

// Blockly legt für jedes geladene Programm Ereignisse in eine Warteschlange, die erst ein Timer leert. Dieser
// Test gibt den Timern nie Gelegenheit dazu; ohne diese Zeile wüchse der Speicher mit jedem Programm.
// Der Code entsteht allein aus dem Blockbaum, kein Zuhörer wird gebraucht.
Blockly.Events.disable();

// Die Maschine fragt den Browser nach Fenster und Bildwiederholung; hier gibt es nur Attrappen.
globalThis.window ??= { clearTimeout, setTimeout };
globalThis.requestAnimationFrame ??= () => 1;
globalThis.cancelAnimationFrame ??= () => {};

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

export const STANDARD_GRENZEN = {
  /** Anzahl Anzeige- und Warteereignisse, danach endet der Lauf ohne Fehler. */
  grenze: 300,
  /** Anweisungen und Schleifendurchläufe im Simulator, bevor ein Programm als „zu lang“ gilt. */
  schrittGrenze: 40000,
  /** Sekunden je Programm in Python (nur ein Endlosprogramm braucht sie ganz). */
  pythonZeit: 2,
};

// ---------- Python ----------

const PYTHON_LAEUFER = String.raw`
import sys, json, types, signal, io, re

class Ende(BaseException): pass
class Zeitlimit(BaseException): pass

def _alarm(signum, frame):
    raise Zeitlimit()
signal.signal(signal.SIGALRM, _alarm)

# Die Bildnamen der Firmware (Image.<NAME>); alles andere ist auf dem Board ein AttributeError.
BILDNAMEN = set("""HEART HEART_SMALL HAPPY SMILE SAD CONFUSED ANGRY ASLEEP SURPRISED SILLY FABULOUS MEH YES NO
ARROW_N ARROW_NE ARROW_E ARROW_SE ARROW_S ARROW_SW ARROW_W ARROW_NW TRIANGLE TRIANGLE_LEFT CHESSBOARD DIAMOND
DIAMOND_SMALL SQUARE SQUARE_SMALL RABBIT COW MUSIC_CROTCHET MUSIC_QUAVER MUSIC_QUAVERS PITCHFORK XMAS PACMAN
TARGET TSHIRT ROLLERSKATE DUCK HOUSE TORTOISE BUTTERFLY STICKFIGURE GHOST SWORD GIRAFFE SKULL UMBRELLA SNAKE""".split())
MUSTER = re.compile(r'([0-9]{5}:){4}[0-9]{5}')

# Der Treiber der Firmware: modules/neopixel.py im Zweig oct24-mini3 von calliope-edu/micropython-calliope-mini-v3
# (MIT-Lizenz, Damien P. George), sinngemäß übernommen und nur aus dem Quelltext gelesen, nicht am Gerät geprüft.
# Wichtig ist clear(): Es nullt den Puffer und ruft selbst write() auf; "LEDs aus" braucht also kein show().
NEOPIXEL_TREIBER = """
from calliopemini import ws2812_write

class NeoPixel:
    ORDER = (1, 0, 2, 3)

    def __init__(self, pin, n, bpp=3):
        self.pin = pin
        self.n = n
        self.bpp = bpp
        self.buf = bytearray(n * bpp)

    def __setitem__(self, index, val):
        offset = index * self.bpp
        for i in range(self.bpp):
            self.buf[offset + self.ORDER[i]] = val[i]

    def __getitem__(self, index):
        offset = index * self.bpp
        return tuple(self.buf[offset + self.ORDER[i]] for i in range(self.bpp))

    def fill(self, color):
        for i in range(self.n):
            self[i] = color

    def write(self):
        ws2812_write(self.pin, self.buf)

    def __len__(self):
        return self.n

    def clear(self):
        for i in range(len(self.buf)):
            self.buf[i] = 0
        self.write()

    show = write
"""

def lauf(job):
    log = []
    zu = {'vorbau': True, 'marke': False, 'ticks': 0}
    grenze = job['grenze']

    def ereignis(text):
        if not zu['vorbau']:
            log.append(text)

    def tick():
        zu['ticks'] += 1
        if zu['ticks'] > grenze:
            raise Ende()

    class _Bild:
        def __init__(self, name): self.name = name
        def __str__(self): return 'bild:' + self.name

    class _Meta(type):
        def __getattr__(cls, name):
            if name.startswith('__') or name not in BILDNAMEN:
                raise AttributeError(name)
            return _Bild(name)

    class Image(metaclass=_Meta):
        def __init__(self, s):
            if not isinstance(s, str) or not MUSTER.fullmatch(s):
                raise ValueError('Bildmuster')
            self.s = s
        def __str__(self): return 'muster:' + self.s

    # display.scroll nimmt Text und Zahlen (bool ist ein int); alles andere ist auf dem Board ein TypeError.
    def scroll(x):
        if not isinstance(x, (str, int, float)):
            raise TypeError('scroll: Text oder Zahl erwartet')
        ereignis('text:' + str(x))
        tick()

    def show(bild):
        if not isinstance(bild, (Image, _Bild)):
            raise TypeError('show: Bild erwartet')
        ereignis('zeige:' + str(bild))

    def set_pixel(x, y, h):
        for v in (x, y, h):
            if not isinstance(v, int):
                raise TypeError('set_pixel: ganze Zahlen erwartet')
        if not (0 <= x <= 4 and 0 <= y <= 4):
            raise ValueError('index out of bounds')
        if not (0 <= h <= 9):
            raise ValueError('brightness out of bounds')
        ereignis('pixel:%d,%d,%d' % (x, y, h))

    # modmicrobit.c: ganze Zahlen (auch bool) und Kommazahlen; Kommazahlen werden abgeschnitten. Alles andere: TypeError.
    # Wer nicht wartet (0 oder weniger), taucht trotzdem im Protokoll auf; der Simulator hält es genauso.
    def sleep(ms):
        if not isinstance(ms, (int, float)):
            raise TypeError('sleep: Zahl erwartet')
        ereignis('warte:' + str(int(ms)))
        tick()

    display = types.SimpleNamespace(
        scroll=scroll, show=show, set_pixel=set_pixel,
        clear=lambda: ereignis('leer'), on=lambda: ereignis('anzeige:an'), off=lambda: ereignis('anzeige:aus'))

    def pin_ende(wert):
        # Letzte Zeile des Vorbaus von generatePython: ab hier zählt das Protokoll.
        zu['vorbau'] = False
        zu['marke'] = True

    pin_leer = types.SimpleNamespace(write_digital=lambda wert: None)
    pin_ende_ns = types.SimpleNamespace(write_digital=pin_ende)

    board = types.ModuleType('calliopemini')
    board.display = display
    board.Image = Image
    board.sleep = sleep
    board.pin_RGB = None
    board.pin_M0_SPEED = pin_leer
    board.pin_M1_SPEED = pin_ende_ns

    def farbe_text(c):
        return '-' if tuple(c) == (0, 0, 0) else '#%02x%02x%02x' % tuple(c)

    # Die Firmware sendet die Bytes in der Reihenfolge Grün, Rot, Blau (ORDER im Treiber); hier wird wieder (r, g, b) daraus.
    def ws2812_write(pin, buf):
        ereignis('leds:' + ','.join(farbe_text((buf[o + 1], buf[o], buf[o + 2])) for o in range(0, len(buf), 3)))
    board.ws2812_write = ws2812_write

    # modradio.c: mp_obj_str_get_data, also nur Text. drv_radio.c: Das Paket fasst 32 Bytes, drei davon sind Kopf,
    # alles darüber wird stillschweigend abgeschnitten (kein Fehler).
    def senden(s):
        if not isinstance(s, (str, bytes)):
            raise TypeError('radio.send: Text erwartet')
        daten = s.encode('utf-8') if isinstance(s, str) else s
        ereignis('funk:' + daten[:29].decode('utf-8', 'replace'))

    def konfig(**k):
        g = k['group']
        if not isinstance(g, int) or not (0 <= g <= 255):
            raise ValueError('radio.config: group 0 bis 255')
        ereignis('funkgruppe:%d' % g)

    funk = types.ModuleType('radio')
    funk.on = lambda: None
    funk.config = konfig
    funk.send = senden
    funk.receive = lambda: None

    sys.modules['calliopemini'] = board
    sys.modules['radio'] = funk
    neo = types.ModuleType('neopixel')
    exec(NEOPIXEL_TREIBER, neo.__dict__)
    sys.modules['neopixel'] = neo

    def ausgabe(*a, **k):
        ereignis('ausgabe:' + ' '.join(str(x) for x in a))

    g = {'__name__': '__main__', 'print': ausgabe}
    fehler = None
    zu_lang = False
    echt = sys.stdout
    sys.stdout = io.StringIO()
    try:
        try:
            signal.setitimer(signal.ITIMER_REAL, job['zeit'])
            exec(compile(job['code'], 'main.py', 'exec'), g)
        finally:
            signal.setitimer(signal.ITIMER_REAL, 0)
    except Ende:
        pass
    except Zeitlimit:
        fehler = 'Zeitlimit'
        zu_lang = True
    except BaseException as e:
        fehler = type(e).__name__ + ': ' + str(e)
    finally:
        sys.stdout = echt
    return {'id': job['id'], 'log': log, 'error': fehler, 'zuLang': zu_lang, 'vorbau': zu['marke']}

def main():
    jobs = json.loads(sys.stdin.buffer.read().decode('utf-8'))
    ergebnisse = [lauf(job) for job in jobs]
    sys.stdout.write(json.dumps(ergebnisse))

main()
`;

/** Höchstens so viele Python-Prozesse gleichzeitig (der Verkleinerer arbeitet an mehreren Abweichungen zugleich). */
const PYTHON_GLEICHZEITIG = 4;
let pythonLaeuft = 0;
const pythonWartende = [];

/** Startet python3 mit dem Läufer, schickt die Aufträge als JSON und gibt die Antwort als Text zurück. */
async function pythonProzess(eingabe, zeitMs) {
  if (pythonLaeuft >= PYTHON_GLEICHZEITIG) await new Promise((weiter) => pythonWartende.push(weiter));
  pythonLaeuft++;
  try {
    return await new Promise((ok, fehler) => {
      const kind = spawn('python3', ['-I', '-c', PYTHON_LAEUFER], { stdio: ['pipe', 'pipe', 'pipe'] });
      let aus = '';
      let err = '';
      const uhr = setTimeout(() => { kind.kill('SIGKILL'); fehler(new Error('Zeitüberschreitung')); }, zeitMs);
      kind.stdout.setEncoding('utf8');
      kind.stdout.on('data', (d) => { aus += d; });
      kind.stderr.setEncoding('utf8');
      kind.stderr.on('data', (d) => { err += d; });
      kind.stdin.on('error', () => {}); // Stürzt Python vorher ab, meldet das der Exitcode
      kind.on('error', (e) => { clearTimeout(uhr); fehler(e); });
      kind.on('close', (code) => {
        clearTimeout(uhr);
        if (code === 0) ok(aus);
        else { const e = new Error(`python3 endete mit ${code}`); e.stderr = err; fehler(e); }
      });
      kind.stdin.end(eingabe);
    });
  } finally {
    pythonLaeuft--;
    pythonWartende.shift()?.();
  }
}

/** Führt viele Python-Programme in einem Prozess aus. Stürzt der Stapel ab, wird er halbiert, bis das schuldige Programm feststeht. */
export async function pythonStapel(jobs, zeitMs = 60000 + jobs.length * 500) {
  if (!jobs.length) return [];
  try {
    const roh = await pythonProzess(JSON.stringify(jobs), zeitMs);
    const antworten = JSON.parse(roh);
    if (!Array.isArray(antworten) || antworten.length !== jobs.length) throw new Error('unvollständige Antwort');
    return antworten;
  } catch (fehler) {
    if (jobs.length === 1) {
      const grund = String(fehler?.stderr ?? fehler?.message ?? fehler).trim().split('\n').slice(-2).join(' | ');
      return [{ id: jobs[0].id, log: [], error: `Python-Lauf gescheitert: ${grund}`, zuLang: false, vorbau: false, abgestuerzt: true }];
    }
    const mitte = jobs.length >> 1;
    const vorn = await pythonStapel(jobs.slice(0, mitte), zeitMs);
    const hinten = await pythonStapel(jobs.slice(mitte), zeitMs);
    return [...vorn, ...hinten];
  }
}

// ---------- Simulator ----------

class SimEnde extends Error {}
/** Das Programm läuft zu lange (grund 'schritte') oder baut riesige Texte (grund 'speicher'). */
class SimZuLang extends Error {
  constructor(grund) { super(grund); this.grund = grund; }
}

/** Längster Text, den ein Lauf bauen darf. Ohne Grenze verdoppelt eine Schleife „setze s auf s + s“ den Speicher bis zum Absturz. */
const TEXT_GRENZE = 100000;

function ledZeile(m) {
  return 'leds:' + m.rgb.map((c) => (c === null || c.toLowerCase() === '#000000' ? '-' : c.toLowerCase())).join(',');
}

/**
 * Liegt unter diesen Zahlen eine, bei der die Rundung auf vier Nachkommastellen kippt?
 *  'genau'   : ungerade Vielfache von 1/32 (0.03125, 0.28125 …). Sie sind in Binärzahlen genau darstellbar und liegen genau
 *              auf einer halben vierten Stelle. Python und das Board runden dort zur geraden Ziffer (0.0312), der Simulator
 *              mit Math.round immer auf (0.0313). Das ist ein fester Unterschied, kein Zufall der Zahlendarstellung.
 *  'ungenau' : Zahlen wie 2.00005, die nur im Dezimalen auf einer halben Stelle liegen. Ob sie auf- oder abgerundet werden,
 *              hängt von der Binärdarstellung ab (CPython rundet den genauen Wert, JavaScript das Produkt mit 10000, das
 *              Board rechnet mit 32 Bit); dafür gibt es keine einfache gemeinsame Regel.
 */
export function rundungsGrenze(zahlen) {
  let art = null;
  for (const x of zahlen) {
    if (!Number.isFinite(x) || Math.abs(x) >= 2 ** 40) continue;
    if (Number.isInteger(x * 32) && !Number.isInteger(x * 16)) return 'genau';
    const y = Math.abs(x) * 1e4;
    if (Math.abs(y - Math.floor(y) - 0.5) < 1e-6) art = 'ungenau';
  }
  return art;
}

async function simLauf(js, grenze, schrittGrenze, maschinePatch) {
  const m = new Maschine();
  const log = [];
  // Zahlen, die seit dem letzten Protokolleintrag in Text umgewandelt wurden, und je Eintrag die Art der
  // Rundungsgrenze unter ihnen (siehe rundungsGrenze). So lässt sich eine Rundungsabweichung von anderen trennen.
  const formatiert = [];
  const grenzen = [];
  // Alle Zahlen dieses Laufs, bei denen die Rundung kippt, mit dem Text, den der Simulator daraus macht (etwa „0.0313“).
  // So lässt sich eine Rundungsabweichung auch dann zuordnen, wenn die Zahl erst in eine Variable und später ausgegeben wurde.
  const grenzTexte = new Map();
  const schreibe = (eintrag) => { log.push(eintrag); grenzen.push(rundungsGrenze(formatiert)); formatiert.length = 0; };
  let ticks = 0;
  let schritte = 0;
  let stumm = false;
  const tick = () => { if (++ticks > grenze) throw new SimEnde(); };
  const schritt = () => { if (++schritte > schrittGrenze) throw new SimZuLang('schritte'); };

  m.laufschrift = async (t) => { schreibe('text:' + t); tick(); };
  m.schlafe = async (ms) => { schreibe('warte:' + ganzeZahl(ms)); tick(); }; // die echte Prüfung wie sleep(int(ms)), nur ohne Warten
  m.atme = async () => { schritt(); };
  const blockOriginal = m.block.bind(m);
  m.block = async (id) => { schritt(); return blockOriginal(id); };

  // Die echten Regeln für Text bleiben; sie bekommen nur eine Obergrenze (siehe TEXT_GRENZE).
  const textOriginal = m.text.bind(m);
  m.text = (wert) => {
    if (typeof wert === 'number') formatiert.push(wert);
    const t = textOriginal(wert);
    if (typeof wert === 'number') {
      const art = rundungsGrenze([wert]);
      if (art && grenzTexte.get(t) !== 'genau') grenzTexte.set(t, art);
    }
    if (t.length > TEXT_GRENZE) throw new SimZuLang('speicher');
    return t;
  };

  m.zeigeBild = (name) => { schreibe('zeige:bild:' + name); };
  m.zeigeMuster = (bild) => { schreibe('zeige:muster:' + bild.map((zeile) => zeile.join('')).join(':')); };
  m.loeschen = () => { schreibe('leer'); };
  m.anzeigeSchalten = (an) => { schreibe(an ? 'anzeige:an' : 'anzeige:aus'); };
  const punktOriginal = m.setzePunkt.bind(m);
  m.setzePunkt = (x, y, hell) => { punktOriginal(x, y, hell); schreibe(`pixel:${Math.trunc(Number(x))},${Math.trunc(Number(y))},${hell}`); };

  for (const name of ['rgbEine', 'rgbAlle', 'rgbAus']) {
    const original = m[name].bind(m);
    m[name] = (...argumente) => { original(...argumente); schreibe(ledZeile(m)); };
  }

  // Die Funkgruppe meldet sich selbst ins Protokoll; hier zählt nur, was „gib aus“ schreibt.
  const gruppeOriginal = m.funkGruppe.bind(m);
  m.funkGruppe = (gruppe) => {
    stumm = true;
    try { gruppeOriginal(gruppe); } finally { stumm = false; }
    schreibe('funkgruppe:' + m.funkGruppeWert);
  };
  m.funkSenden = (nachricht) => { schreibe('funk:' + funkText(nachricht)); }; // Text, auf 29 Bytes gekürzt, wie auf dem Board
  m.melde = (zeile) => { if (!stumm) schreibe('ausgabe:' + zeile); };
  maschinePatch?.(m); // nur für den Selbsttest: einen kaputten Simulator vortäuschen

  let fehler = null;
  let roh = false;
  let zuLang = false;
  let zuLangGrund = null;
  try {
    m.zuruecksetzen(); // wie beim echten Start: erst jetzt gilt das Programm als laufend
    await new AsyncFunction('m', js)(m);
  } catch (e) {
    if (e instanceof SimEnde) { /* Tick-Grenze: normales Ende */ }
    else if (e instanceof SimZuLang) { zuLang = true; zuLangGrund = e.grund; }
    else {
      fehler = `${e?.name ?? 'Error'}: ${e?.message ?? e}`;
      // Alles außer SimFehler hat der Simulator nicht bewusst gemeldet (etwa ein TypeError aus dem erzeugten Code).
      roh = !(e instanceof SimFehler);
    }
  } finally {
    m.ausFunknetzEntfernen();
  }
  return { log, grenzen, grenzTexte, error: fehler, zuLang, zuLangGrund, roh };
}

// ---------- Code erzeugen ----------

/** Lädt einen Arbeitsraum (JSON) in einen Blockly-Arbeitsraum ohne Oberfläche. Wirft bei ungültigem JSON. */
export function ladeArbeitsraum(json) {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(json, ws);
    pruefeVergleiche(ws);
  } catch (fehler) {
    ws.dispose();
    throw fehler;
  }
  return ws;
}

/**
 * Der Editor wirft beim Vergleich zwei Typen heraus, die nicht zusammenpassen (Zahl gegen Text).
 * Beim Laden aus JSON passiert das nicht; hier wird es nachgeholt, damit nur Programme laufen,
 * die man im Editor auch bauen kann.
 */
function pruefeVergleiche(ws) {
  for (const block of ws.getBlocksByType('logic_compare', false)) {
    const a = block.getInputTargetBlock('A');
    const b = block.getInputTargetBlock('B');
    if (a && b && !ws.connectionChecker.doTypeChecks(a.outputConnection, b.outputConnection)) {
      throw new Error(`Vergleich mit unverträglichen Typen: ${a.type} gegen ${b.type}`);
    }
  }
}

/** Beide Texte zu einem Arbeitsraum. Ein Generator darf werfen; das wird als Meldung zurückgegeben. */
export function erzeugeCode(ws) {
  const ergebnis = { python: null, js: null, pythonFehler: null, jsFehler: null };
  try { ergebnis.python = generatePython(ws); } catch (e) { ergebnis.pythonFehler = String(e?.message ?? e); }
  try { ergebnis.js = generateSimJs(ws); } catch (e) { ergebnis.jsFehler = String(e?.message ?? e); }
  return ergebnis;
}

// ---------- Vergleich ----------

/**
 * Sucht die erste Abweichung. Rückgabe null, wenn beide Seiten dasselbe getan haben.
 * art:
 *  - 'ereignis': an derselben Stelle steht auf jeder Seite etwas anderes (Fehler danach spielen keine Rolle).
 *  - 'rundung': wie 'ereignis', aber die Zahlen im Eintrag unterscheiden sich nur um eine Einheit der vierten
 *    Nachkommastelle (0.0312 gegen 0.0313), oder (wenn Ziffern aneinander kleben) eine Zahl nahe einer halben vierten
 *    Stelle ist beteiligt: die Rundung auf vier Stellen kippt. `tie` sagt, ob es eine 'genau' halbe Stelle war.
 *  - 'funk-gekuerzt': das Board schneidet eine Funknachricht nach 29 Bytes ab, der Simulator sendet sie ganz.
 *  - 'zusatz-sim' / 'zusatz-python': eine Seite macht etwas mehr (eine Einfügung im Protokoll) und die andere
 *    endet dort ohne Fehler. Der Eintrag steht bei der Seite, die ihn hat. So lässt sich eine Einfügung von einer
 *    Ersetzung unterscheiden, ohne dass der nächste, gleiche Eintrag als Unterschied erscheint.
 *  - 'python-bricht-ab' / 'sim-bricht-ab': nur eine Seite endet an dieser Stelle mit einem Fehler, die andere
 *    macht weiter (mehr Einträge oder ein ruhiges Ende). Was die weiter laufende Seite danach tut, ist Nebensache.
 *  - 'zeit': nur eine Seite läuft zu lange.
 *  - 'generator': ein Generator wirft.
 */
export function vergleiche(python, sim) {
  const a = python.log;
  const b = sim.log;
  const info = { fehlerPython: python.error ?? null, fehlerSim: sim.error ?? null };
  // Eine Rundungsabweichung ist „weich“: Sie kommt so oft vor, dass sie alles Spätere verdecken würde. Der Vergleich
  // geht deshalb daran vorbei weiter und meldet sie nur, wenn sonst nichts abweicht.
  let weich = null;
  let i = 0;
  while (i < a.length && i < b.length) {
    if (a[i] !== b[i]) {
      const rundung = rundungsUnterschied(a[i], b[i], sim.grenzen?.[i] ?? null, sim.grenzTexte);
      if (!rundung) break;
      weich ??= { art: 'rundung', tie: rundung.tie, index: i, python: a[i], sim: b[i] };
    }
    i++;
  }
  const hart = vergleicheAb(python, sim, i, info);
  if (hart) return hart;
  return weich ? { ...weich, ...info } : null;
}

/** Der Rest des Vergleichs ab Stelle i, wo die Protokolle zum ersten Mal hart voneinander abweichen oder eines endet. */
function vergleicheAb(python, sim, i, info) {
  const a = python.log;
  const b = sim.log;
  const pEnde = i === a.length;
  const sEnde = i === b.length;
  if (!pEnde && !sEnde) {
    // Zwei verschiedene Einträge: eine Einfügung, wenn der Rest danach wieder übereinstimmt.
    if (stimmtNachEinfuegung(a, i, b)) return { art: 'zusatz-sim', index: i, python: null, sim: b[i], ...info };
    if (stimmtNachEinfuegung(b, i, a)) return { art: 'zusatz-python', index: i, python: a[i], sim: null, ...info };
    if (istGekuerzt(a[i], b[i])) return { art: 'funk-gekuerzt', index: i, python: a[i], sim: b[i], ...info };
    return { art: 'ereignis', index: i, python: a[i], sim: b[i], ...info };
  }
  if (python.zuLang !== sim.zuLang) return { art: 'zeit', index: i, python: python.zuLang ? 'Zeitlimit' : null, sim: sim.zuLang ? 'Schrittlimit' : null, ...info };
  if (pEnde && !sEnde) {
    return python.error
      ? { art: 'python-bricht-ab', index: i, python: null, sim: b[i], ...info }
      : { art: 'zusatz-sim', index: i, python: null, sim: b[i], ...info };
  }
  if (sEnde && !pEnde) {
    return sim.error
      ? { art: 'sim-bricht-ab', index: i, python: a[i], sim: null, ...info }
      : { art: 'zusatz-python', index: i, python: a[i], sim: null, ...info };
  }
  if (!!python.error !== !!sim.error) {
    return { art: python.error ? 'python-bricht-ab' : 'sim-bricht-ab', index: i, python: null, sim: null, ...info };
  }
  return null;
}

/**
 * Unterscheiden sich zwei Einträge nur durch die Rundung auf vier Nachkommastellen? Dann { tie }: 'genau' oder 'ungenau'
 * (siehe rundungsGrenze). Entweder sind die Zahlen im Eintrag eine Einheit der vierten Stelle auseinander (0.0312 gegen
 * 0.0313), oder (wenn Ziffern aneinander kleben und sich die Zahlen nicht trennen lassen) im Eintrag des Simulators steht
 * der Text einer Zahl, bei der die Rundung kippt. Listen zählen nicht: Dort schreibt das Board die Zahlen ungerundet.
 * `grenzTexte`: Text im Simulator -> Art der Grenze, für alle Zahlen des Laufs; `grenze`: Art laut Stelle im Protokoll.
 */
function rundungsUnterschied(x, y, grenze, grenzTexte) {
  if (typeof x !== 'string' || typeof y !== 'string') return null;
  const staerkste = (arten) => (arten.includes('genau') ? 'genau' : arten.length ? 'ungenau' : null);
  const verschieden = nurRundung(x, y);
  if (verschieden) {
    // Nur wenn im Lauf wirklich eine Zahl nahe einer halben vierten Stelle vorkam. Sonst wäre jede Verschiebung um 0.0001
    // „Rundung“, auch ein Fehler, der Kommazahlen um genau diesen Betrag verfälscht.
    const tie = staerkste(verschieden.map((t) => grenzTexte?.get(t)).filter(Boolean)) ?? grenze;
    return tie ? { tie } : null;
  }
  if (!/[[\]]/.test(x) && sorteGleich(x, y)) {
    const arten = [...(grenzTexte ?? [])].filter(([text]) => y.includes(text) && !x.includes(text)).map(([, art]) => art);
    const art = staerkste(arten) ?? grenze;
    if (art) return { tie: art };
  }
  return null;
}

function sorteGleich(x, y) {
  return typeof x === 'string' && typeof y === 'string' && x.split(':', 1)[0] === y.split(':', 1)[0];
}

/** Ist der Eintrag des Boards der Anfang von dem des Simulators? Das gilt nur für Funknachrichten (das Board kürzt auf 29 Bytes). */
function istGekuerzt(x, y) {
  if (typeof x !== 'string' || typeof y !== 'string' || !x.startsWith('funk:') || !y.startsWith('funk:')) return false;
  const kurz = x.replace(/\ufffd+$/u, '');
  return y.length > kurz.length && y.startsWith(kurz);
}

/** Passt x ab Stelle i, wenn y an dieser Stelle einen Eintrag mehr hat? Geprüft werden die nächsten drei Einträge. */
function stimmtNachEinfuegung(x, i, y) {
  const rest = x.slice(i, i + 3);
  if (!rest.length) return false;
  return rest.every((eintrag, k) => y[i + 1 + k] === eintrag);
}

/**
 * Sind zwei Protokolleinträge bis auf Zahlen gleich, die sich höchstens um eine Einheit der vierten Nachkommastelle
 * unterscheiden? Die Zahlen werden auf beiden Seiten auf vier Stellen gerundet (text_von gegen machine.text); an der
 * Grenze zwischen zwei Rundungen entscheiden Zweierpotenzen und 32-gegen-64-Bit-Rechnung.
 * Gibt die abweichenden Zahlen des zweiten Eintrags (Simulator) als Texte zurück, sonst null.
 */
export function nurRundung(x, y) {
  if (typeof x !== 'string' || typeof y !== 'string') return null;
  const zahl = /(-?\d+(?:\.\d+)?)/;
  const tx = x.split(zahl);
  const ty = y.split(zahl);
  if (tx.length !== ty.length || tx.length < 3) return null;
  const verschieden = [];
  for (let k = 0; k < tx.length; k++) {
    if (tx[k] === ty[k]) continue;
    if (k % 2 === 0) return null; // Text zwischen den Zahlen
    const stellen = (t) => (t.split('.')[1] ?? '').length;
    if (stellen(tx[k]) > 4 || stellen(ty[k]) > 4) return null;
    if (Math.abs(Math.abs(Number(tx[k]) - Number(ty[k])) - 1e-4) > 1e-9) return null;
    verschieden.push(ty[k]);
  }
  return verschieden.length ? verschieden : null;
}

/** Name der Art einer Abweichung (für Zähler und Berichte). */
export function abweichungsArt(abweichung) {
  return abweichung.art;
}

// ---------- Ausführen ----------

/** Zeit, die in Python, im Simulator und beim Erzeugen des Codes verbraucht wurde (Millisekunden). */
export const zeiten = { python: 0, sim: 0, erzeugen: 0 };

function bereite(json, nummer) {
  const t0 = performance.now();
  let ws;
  try {
    ws = ladeArbeitsraum(json);
  } catch (fehler) {
    zeiten.erzeugen += performance.now() - t0;
    return { nummer, ungueltig: String(fehler?.message ?? fehler) };
  }
  const code = erzeugeCode(ws);
  ws.dispose();
  zeiten.erzeugen += performance.now() - t0;
  return { nummer, code };
}

function zusammen(vorbereitet, py, sim, optionen) {
  const { code } = vorbereitet;
  const ergebnis = { gleich: false, verworfen: null, abweichung: null, python: py, sim, code: { python: code.python, js: code.js } };
  if (code.pythonFehler || code.jsFehler) {
    if (code.pythonFehler && code.jsFehler) { ergebnis.verworfen = 'beide Generatoren werfen'; return ergebnis; }
    ergebnis.abweichung = {
      art: 'generator', index: 0, fehlerPython: code.pythonFehler, fehlerSim: code.jsFehler,
      python: code.pythonFehler ? `Generator: ${code.pythonFehler}` : null, sim: code.jsFehler ? `Generator: ${code.jsFehler}` : null,
    };
    return ergebnis;
  }
  if (py.zuLang && sim.zuLang) { ergebnis.verworfen = 'zu lang'; return ergebnis; }
  if (py.abgestuerzt) { ergebnis.verworfen = 'Python-Lauf gescheitert'; return ergebnis; }
  if (!py.vorbau && !py.error) {
    // Die Marke fehlt: generatePython schreibt den Vorbau nicht mehr so, wie dieser Test es erwartet.
    ergebnis.verworfen = 'Vorbau-Marke fehlt (pin_M1_SPEED.write_digital(0) wurde nie aufgerufen)';
    return ergebnis;
  }
  ergebnis.abweichung = vergleiche(py, sim);
  ergebnis.gleich = ergebnis.abweichung === null;
  void optionen;
  return ergebnis;
}

/**
 * Führt viele Arbeitsräume aus. Der Simulator läuft zuerst und nacheinander (er ist schnell und erkennt
 * Endlosschleifen über die Schrittgrenze), Python danach als ein einziger Stapel.
 * Rückgabe je Eintrag: { gleich, verworfen, abweichung, python: {log, error}, sim: {log, error}, code: {python, js}, ungueltig }.
 *
 * Optionen: grenze, schrittGrenze, pythonZeit (Sekunden je Programm),
 * ueberspringeZuLange (Programme, die im Simulator die Schrittgrenze reißen, gar nicht erst in Python starten;
 * so kostet ein Kandidat des Verkleinerers mit Endlosschleife keine Sekunden), maschine (nur Selbsttest).
 */
export async function fuehreAlleAus(arbeitsraeume, optionen = {}) {
  const opt = { ...STANDARD_GRENZEN, ...optionen };
  const vorbereitet = arbeitsraeume.map((json, nummer) => bereite(json, nummer));

  const simErgebnisse = new Map();
  for (const v of vorbereitet) {
    if (!v.code) continue;
    const t1 = performance.now();
    simErgebnisse.set(v.nummer, v.code.js ? await simLauf(v.code.js, opt.grenze, opt.schrittGrenze, opt.maschine) : { log: [], error: null, zuLang: false, roh: false });
    zeiten.sim += performance.now() - t1;
  }

  // Riesige Texte bläht auch Python auf; dort gibt es keine Obergrenze, also gar nicht erst starten.
  const ueberspringen = (sim) => sim.zuLang && (opt.ueberspringeZuLange || sim.zuLangGrund === 'speicher');
  const jobs = vorbereitet.filter((v) => v.code?.python && !ueberspringen(simErgebnisse.get(v.nummer)))
    .map((v) => ({
      id: v.nummer, code: v.code.python, grenze: opt.grenze,
      // Läuft der Simulator in die Schrittgrenze, bekommt Python nur kurz Zeit: ein Endlosprogramm soll nicht Sekunden kosten.
      zeit: simErgebnisse.get(v.nummer).zuLang ? Math.min(0.5, opt.pythonZeit) : opt.pythonZeit,
    }));
  const t0 = performance.now();
  const pythonErgebnisse = new Map((await pythonStapel(jobs)).map((r) => [r.id, r]));
  zeiten.python += performance.now() - t0;

  return vorbereitet.map((v) => {
    if (v.ungueltig) return { gleich: false, verworfen: 'ungültig', ungueltig: v.ungueltig, abweichung: null };
    const sim = simErgebnisse.get(v.nummer);
    const py = pythonErgebnisse.get(v.nummer) ?? { log: [], error: null, zuLang: false, vorbau: true, uebersprungen: true };
    if (py.uebersprungen && sim.zuLang) return { gleich: false, verworfen: 'zu lang', abweichung: null, python: py, sim, code: { python: v.code.python, js: v.code.js } };
    return zusammen(v, py, sim, opt);
  });
}

/** Ein Arbeitsraum durch beide Läufer: { python: {log, error}, sim: {log, error}, gleich }. */
export async function fuehreAus(arbeitsraum, optionen = {}) {
  return (await fuehreAlleAus([arbeitsraum], optionen))[0];
}

// ---------- Lesbare Ausgabe ----------

/** Kürzt den erzeugten Code für den Bericht: ohne Vorbau, ohne Hilfsfunktionen, ohne Blockkennungen. */
export function lesbarerCode(code) {
  const python = (code.python ?? '')
    .replace(/# Startzustand der eingebauten Ausgaben\n(?:.*\n)*?pin_M1_SPEED\.write_digital\(0\)\n/, '')
    .replace(/def text_von\(x\):\n(?:    .*\n)+/, '# (Hilfsfunktion text_von: Kommazahlen auf vier Stellen, ganze ohne .0)\n')
    .replace(/def zaehle\(von, bis, schritt=1\):\n(?:    .*\n)+/, '# (Hilfsfunktion zaehle: wie range, auch abwärts)\n')
    .replace(/def zahl_aus_text\(t\):\n(?:    .*\n)+/, '# (Hilfsfunktion zahl_aus_text: int, sonst float)\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const js = (code.js ?? '')
    .replace(/^ *await m\.block\([^\n]*\);\n/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { python, js };
}
