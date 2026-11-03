// Ein gespieltes Calliope mini 3 samt DAPLink — damit sich die USB-Übertragung ohne
// Gerät testen lässt, in Node (scripts/boardcheck.mjs) und im Browser (?fakeboard).
//
// calliope.ts bringt ein Programm auf zwei Wegen aufs Board: über die serielle rohe
// REPL (main.py und Treiber einzeln schreiben) oder, wenn das nicht klappt, durch
// Flashen der ganzen .hex. Beides lief bisher nur am echten Gerät; ein Fehler im
// Escaping, in der Reihenfolge der Dateien oder im Rückfall fiel erst im Klassenraum
// auf. Diese Datei ersetzt dapjs' DAPLink durch eine Nachbildung, die nur kann, was
// Codelia braucht — und alles andere laut ablehnt, statt es still zu schlucken.
//
// Bewusst nicht nachgebildet (siehe scripts/fakeboard.md): Zeitverhalten der USB-
// Verbindung, Verschleiß des Flash-Speichers und echte MicroPython-Semantik. Das
// Skript-Verständnis reicht genau für die Formen aus repl.ts.
//
// Diese Datei darf keine Node-Importe enthalten: Sie läuft auch im Browser.
import { MicropythonFsHex } from "@microbit/microbit-fs";
import firmwareHex from "../../firmware/calliope-v3.hex?raw";
import type { CalliopeEinstellungen } from "./calliope";

const BOARD_ID = 0x9903; // Calliope mini 3, wie in buildHex.ts
const USB_HERSTELLER = 0x0d28;
const USB_PRODUKT = 0x0204;

/** Größe des Dateisystems der mitgelieferten Firmware (firmware/README.md). */
export const STANDARD_PLATZ = 20480;
const CHUNK = 128;
/** Je Chunk gehört ein Byte der Markierung und eins dem Verweis auf den nächsten. */
const CHUNK_NUTZLAST = 126;

/** DAPLink liefert je Abfrage höchstens 62 Bytes: 64 minus Befehl und Längenbyte. */
const SERIELL_RAHMEN = 62;
/** Mehr nimmt ein Schreibbefehl nicht an; dapjs scheitert darüber mit einem RangeError. */
const SERIELL_SCHREIBEN_MAX = 62;
const BAUDRATE_BOARD = 115200;
const BAUDRATE_VORGABE = 9600;

/** Die Meldung, die die Firmware aus firmware/calliope-v3.hex nach dem Start schreibt. */
const BANNER =
  "MicroPython b7ce7a8 on 2024-11-05; Calliope mini v2.1.2b with nRF52833\r\n" +
  'Type "help()" for more information.\r\n';
const EINGABEAUFFORDERUNG = ">>> ";
const KOPF_TRACEBACK = "Traceback (most recent call last):\r\n";

export const EVENT_PROGRESS = "progress";
export const EVENT_SERIAL_DATA = "serial";

// ---------------------------------------------------------------------------
// Die Schnittstelle, die calliope.ts von dapjs' DAPLink verwendet
// ---------------------------------------------------------------------------

/**
 * Genau die Teile von dapjs' DAPLink, die CalliopeVerbindung benutzt. Wer mehr
 * braucht, muss ihn hier eintragen — dann merkt der Typprüfer, dass auch die
 * Nachbildung mitziehen muss.
 */
export interface DapLinkTeil {
  /** Ereignisse: EVENT_PROGRESS (Anteil 0 bis 1) und EVENT_SERIAL_DATA (Text vom Board). */
  on(ereignis: string, beobachter: (...argumente: any[]) => void): unknown;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  setSerialBaudrate(baudrate?: number): Promise<void>;
  /** Endlosschleife: erfüllt sich erst, wenn stopSerialRead() gerufen wurde. */
  startSerialRead(serialDelay?: number, autoConnect?: boolean): Promise<void>;
  stopSerialRead(): void;
  serialWrite(data: string): Promise<void>;
  flash(buffer: BufferSource, pageSize?: number): Promise<void>;
}

// ---------------------------------------------------------------------------
// Optionen
// ---------------------------------------------------------------------------

export interface ProgrammErgebnis {
  /** Text, den das Programm über die serielle Schnittstelle ausgibt. */
  ausgabe?: string;
  /** true: das Programm läuft weiter (Strg-C löst dann KeyboardInterrupt aus). */
  laeuft?: boolean;
}

/**
 * Ersetzt „main.py läuft“: bekommt den Text von main.py und alle Dateien und liefert,
 * was das Programm ausgibt. Eine reine Zeichenkette heißt: das Programm gibt diesen
 * Text aus und endet (etwa mit einem Traceback) — das Board fällt in die REPL zurück.
 */
export type ProgrammAusfuehrer = (
  main: string,
  dateien: Record<string, string>,
) => string | ProgrammErgebnis;

export interface FakeBoardOptionen {
  /** Dateien, die beim Einschalten schon auf dem Board liegen. */
  dateien?: Record<string, string | Uint8Array>;
  /** Größe des Dateisystems in Bytes. Vorgabe: wie die echte Firmware. */
  platz?: number;
  /** Läuft beim Einschalten ein Programm? Vorgabe: ja, wenn es eine main.py gibt. */
  laeuft?: boolean;
  /** Was main.py nach einem Neustart tut. Vorgabe: läuft endlos und schweigt. */
  fuehreProgrammAus?: ProgrammAusfuehrer;

  // --- Fehler einbauen ------------------------------------------------------
  /** false: die serielle Schnittstelle bleibt stumm (Firmware ohne REPL). */
  replAntwortet?: boolean;
  /** true: fremde Firmware — stumm, bis ein flash() gelungen ist. */
  fremdeFirmware?: boolean;
  /** true: setSerialBaudrate() scheitert (DAPLink-Fassung ohne serielle Befehle). */
  seriellFehlt?: boolean;
  /** true oder eine Meldung: connect() scheitert. */
  verbindenSchlaegtFehl?: boolean | string;
  /** Nach so vielen Schreibzugriffen verschwindet das Board (Kabel gezogen). */
  trenntNachSchreiben?: number;
  /**
   * Nach so vielen Schreibzugriffen hängt der USB-Zugriff: Jeder weitere serialWrite() kehrt nie zurück
   * (kein Fehler, keine Antwort, die Zeichen kommen nicht an) — bis anstecken() das Kabel „neu steckt“.
   * So hängt am echten Gerät ein Transfer, wenn die USB-Verbindung stehen bleibt, ohne dass Chrome „abgezogen“ meldet.
   */
  schreibenHaengtNach?: number;
  /** Beim Flashen verschwindet das Board, sobald dieser Anteil (0 bis 1) erreicht ist. */
  trenntWaehrendFlash?: number;
  /** Ob der Browser „disconnect“ vor oder nach dem Scheitern des laufenden Zugriffs meldet. */
  abziehReihenfolge?: "ereignis-zuerst" | "ereignis-danach";
  /** true oder eine Meldung: flash() scheitert. */
  flashSchlaegtFehl?: boolean | string;
  /** Funktionen, die diese Firmware nicht kennt, zum Beispiel ["os.size", "os.stat"]: Der Aufruf meldet einen AttributeError. */
  fehlendeFunktionen?: string[];
  /**
   * Verschluckt einzelne empfangene Bytes — wie eine überlaufende UART. Bekommt die laufende
   * Nummer des Bytes (ab 0) und seinen Wert; true heißt: dieses Byte geht verloren.
   */
  verliertZeichen?: (nummer: number, byte: number) => boolean;

  // --- Zeitverhalten --------------------------------------------------------
  /**
   * Wie oft Ausgabe beim Browser ankommt, in Millisekunden. Vorgabe 5; die App fragt
   * mit 50 ab — 50 stellt das echte Verhalten nach, macht Tests aber langsamer.
   */
  abfrageMs?: number;
  /** Bytes je serieller Antwort. Vorgabe 62 wie DAPLink; kleiner zerhackt die Ausgabe stärker. */
  rahmenGroesse?: number;
  /** Dauer des Flashens in Millisekunden (Vorgabe 0). */
  flashDauerMs?: number;
  /** Anzahl der Fortschrittsmeldungen beim Flashen (Vorgabe 10). */
  flashSchritte?: number;

  /** Jede Zeile des Protokolls zusätzlich ausgeben, etwa auf die Konsole. */
  log?: (zeile: string) => void;
}

/** Was die rohe REPL an Skripten ausgeführt hat — zum Nachsehen in Tests. */
export interface SkriptLauf {
  /** So, wie das Board es empfing (jedes Zeichen ein Byte). */
  quelltext: string;
  /** Dateien, die zum Schreiben geöffnet wurden, in dieser Reihenfolge. */
  geoeffnet: string[];
  /** Dateien, die os.remove tatsächlich gelöscht hat. */
  entfernt: string[];
  ergebnis: "ok" | "fehler";
  /** Was das Skript mit print() ausgab (Standardausgabe der rohen REPL). */
  ausgabe: string;
  /** Text zwischen den beiden Ende-Zeichen der rohen REPL; leer bei Erfolg. */
  fehlerausgabe: string;
}

export type Modus = "repl" | "roh" | "programm" | "stumm";

// ---------------------------------------------------------------------------
// Kleine Helfer
// ---------------------------------------------------------------------------

function schlafe(ms: number, ohneHalten = false): Promise<void> {
  return new Promise((fertig) => {
    const uhr = setTimeout(fertig, ms) as unknown as { unref?: () => void };
    // Die Abfrageschleife darf einen Node-Prozess nicht am Leben halten, wenn ein
    // Test vergisst, die Verbindung zu trennen.
    if (ohneHalten) uhr.unref?.();
  });
}

function textZuBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function bytesZuText(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

/** Jedes Byte als ein Zeichen — so liest das Board die Skripte, die es empfängt. */
function bytesZuLatin1(bytes: number[]): string {
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return text;
}

function fehlerMitName(meldung: string, name: string): Error {
  // DOMException ist in Browsern und in Node ab 17 vorhanden; ohne sie genügt ein Error mit Namen.
  if (typeof DOMException === "function") return new DOMException(meldung, name);
  const fehler = new Error(meldung);
  fehler.name = name;
  return fehler;
}

/** So meldet Chrome einen Zugriff auf ein Gerät, das nicht mehr da ist. */
function geraetWeg(): Error {
  return fehlerMitName(
    "Failed to execute 'transferOut' on 'USBDevice': The device was disconnected.",
    "NetworkError",
  );
}

/**
 * Wie viele Chunks eine Datei im Dateisystem belegt — dieselbe Rechnung wie in
 * microbit-fs: zwei Kopfbytes, der Name, die Daten und ein Byte Reserve, geteilt durch
 * die Nutzlast eines Chunks. Mit der Reserve belegt eine Datei, die einen Chunk genau
 * füllt, trotzdem den nächsten.
 */
export function chunksFuerDatei(name: string, laenge: number): number {
  return Math.ceil((2 + textZuBytes(name).length + laenge + 1) / CHUNK_NUTZLAST);
}

// ---------------------------------------------------------------------------
// Dateisystem des Boards
// ---------------------------------------------------------------------------

/** Ein Fehler, den MicroPython als Ausnahme meldet. */
class PythonFehler extends Error {
  constructor(
    readonly typ: string,
    readonly text: string,
  ) {
    super(`${typ}: ${text}`);
  }
}

const ENOSPC = () => new PythonFehler("OSError", "[Errno 28] ENOSPC");
const ENOENT = () => new PythonFehler("OSError", "[Errno 2] ENOENT");

class BoardDateisystem {
  private readonly dateien = new Map<string, Uint8Array>();

  constructor(readonly chunksGesamt: number) {}

  namen(): string[] {
    return [...this.dateien.keys()];
  }

  hat(name: string): boolean {
    return this.dateien.has(name);
  }

  lies(name: string): Uint8Array | undefined {
    return this.dateien.get(name);
  }

  chunksBelegt(ausser?: string): number {
    let summe = 0;
    for (const [name, inhalt] of this.dateien) {
      if (name !== ausser) summe += chunksFuerDatei(name, inhalt.length);
    }
    return summe;
  }

  /** Setzt den ganzen Inhalt auf einmal — für den Start und für flash(). */
  ersetze(neu: Map<string, Uint8Array>): void {
    let noetig = 0;
    for (const [name, inhalt] of neu) noetig += chunksFuerDatei(name, inhalt.length);
    if (noetig > this.chunksGesamt) throw ENOSPC();
    this.dateien.clear();
    for (const [name, inhalt] of neu) this.dateien.set(name, inhalt);
  }

  /** open(name, 'wb'): MicroPython wirft die alte Datei weg und legt eine leere an. */
  oeffneZumSchreiben(name: string): void {
    this.dateien.delete(name);
    if (this.chunksBelegt() + chunksFuerDatei(name, 0) > this.chunksGesamt) throw ENOSPC();
    this.dateien.set(name, new Uint8Array(0));
  }

  /** Hängt Bytes an. Passt nicht alles, bleibt der Teil, der noch passt — dann ENOSPC. */
  haengeAn(name: string, daten: Uint8Array): void {
    const alt = this.dateien.get(name);
    if (!alt) throw new PythonFehler("OSError", "[Errno 9] EBADF");
    const verfuegbar = this.chunksGesamt - this.chunksBelegt(name);
    const hoechstens = verfuegbar * CHUNK_NUTZLAST - 1 - (2 + textZuBytes(name).length);
    const passt = Math.max(0, Math.min(daten.length, hoechstens - alt.length));
    const neu = new Uint8Array(alt.length + passt);
    neu.set(alt, 0);
    neu.set(daten.subarray(0, passt), alt.length);
    this.dateien.set(name, neu);
    if (passt < daten.length) throw ENOSPC();
  }

  entferne(name: string): void {
    if (!this.dateien.delete(name)) throw ENOENT();
  }
}

// ---------------------------------------------------------------------------
// Der kleine Python-Leser für die Skripte aus repl.ts und calliope.ts
// ---------------------------------------------------------------------------

/** Das Skript hat eine Form, die dieser Leser nicht kennt — oder echtes Python nicht verstünde. */
class SkriptSyntaxFehler extends Error {
  constructor(
    readonly zeile: number,
    readonly typ: "SyntaxError" | "IndentationError",
    readonly grund: string,
  ) {
    super(grund);
  }
}

/** Was print() in den Skripten der Probe (boardProbe.ts) ausgeben darf. */
type Ausdruck =
  | { art: "uname" }
  | { art: "mem-free" }
  | { art: "listdir" }
  | { art: "size" | "stat" | "laenge-inhalt"; name: string };

type Anweisung =
  | { art: "import"; zeile: number; modul: "os" | "gc" }
  | { art: "drucke"; zeile: number; ausdruck: Ausdruck }
  | { art: "oeffne"; zeile: number; variable: string; name: string }
  | { art: "schreibe"; zeile: number; variable: string; daten: Uint8Array }
  | { art: "schliesse"; zeile: number; variable: string }
  | { art: "entferne-versuch"; zeile: number; name: string };

const ESCAPES: Record<string, number> = {
  "\\": 0x5c,
  "'": 0x27,
  '"': 0x22,
  a: 7,
  b: 8,
  f: 12,
  n: 10,
  r: 13,
  t: 9,
  v: 11,
};

class Zeilenleser {
  private pos = 0;

  constructor(
    private readonly text: string,
    private readonly zeile: number,
  ) {}

  fehler(grund: string): SkriptSyntaxFehler {
    return new SkriptSyntaxFehler(this.zeile, "SyntaxError", grund);
  }

  leerzeichen(): void {
    while (this.text[this.pos] === " " || this.text[this.pos] === "\t") this.pos++;
  }

  /** Steht als Nächstes dieses Muster da (nach Leerzeichen)? Liest nichts. */
  folgt(muster: string): boolean {
    this.leerzeichen();
    return this.text.startsWith(muster, this.pos);
  }

  erwarte(muster: string): void {
    this.leerzeichen();
    if (!this.text.startsWith(muster, this.pos)) {
      throw this.fehler(`erwartet "${muster}" in: ${this.text}`);
    }
    this.pos += muster.length;
  }

  bezeichner(): string {
    this.leerzeichen();
    const treffer = /^[A-Za-z_][A-Za-z0-9_]*/.exec(this.text.slice(this.pos));
    if (!treffer) throw this.fehler(`Name erwartet in: ${this.text}`);
    this.pos += treffer[0].length;
    return treffer[0];
  }

  ende(): void {
    this.leerzeichen();
    if (this.pos < this.text.length) {
      throw this.fehler(`unerwartetes Ende der Anweisung: ${this.text.slice(this.pos)}`);
    }
  }

  /**
   * Liest ein Zeichenketten- oder Bytes-Literal so wie Python: Escapes werden aufgelöst,
   * ein unbekanntes bleibt samt Backslash stehen, und Zeichen über 0x7f sind in Bytes-
   * Literalen verboten (ein Calliope-Programm mit rohem UTF-8 ginge hier schief).
   */
  literal(): { art: "bytes" | "text"; bytes: number[] } {
    this.leerzeichen();
    let art: "bytes" | "text" = "text";
    if (this.text[this.pos] === "b") {
      art = "bytes";
      this.pos++;
    }
    const anfuehrung = this.text[this.pos];
    if (anfuehrung !== "'" && anfuehrung !== '"') {
      throw this.fehler(`Literal erwartet in: ${this.text}`);
    }
    this.pos++;
    const bytes: number[] = [];
    for (;;) {
      if (this.pos >= this.text.length) throw this.fehler("EOL while scanning string literal");
      const zeichen = this.text[this.pos];
      const code = this.text.charCodeAt(this.pos);
      if (zeichen === anfuehrung) {
        this.pos++;
        break;
      }
      if (code > 0x7f) throw this.fehler("bytes can only contain ASCII literal characters");
      if (zeichen !== "\\") {
        bytes.push(code);
        this.pos++;
        continue;
      }
      const naechstes = this.text[this.pos + 1];
      if (naechstes === undefined) throw this.fehler("EOL while scanning string literal");
      if (naechstes in ESCAPES) {
        bytes.push(ESCAPES[naechstes]);
        this.pos += 2;
      } else if (naechstes === "x") {
        const hex = this.text.slice(this.pos + 2, this.pos + 4);
        if (!/^[0-9a-fA-F]{2}$/.test(hex)) throw this.fehler("invalid \\x escape");
        bytes.push(parseInt(hex, 16));
        this.pos += 4;
      } else if (/[0-7]/.test(naechstes)) {
        const oktal = /^[0-7]{1,3}/.exec(this.text.slice(this.pos + 1))![0];
        bytes.push(parseInt(oktal, 8) & 0xff);
        this.pos += 1 + oktal.length;
      } else {
        // Unbekannter Escape: Python behält den Backslash.
        bytes.push(0x5c, naechstes.charCodeAt(0));
        this.pos += 2;
      }
    }
    return { art, bytes };
  }
}

/** Liest das, was in print(…) steht — nur die Ausdrücke der Probe, alles andere ist nicht nachgebildet. */
function leseAusdruck(leser: Zeilenleser): Ausdruck {
  for (const art of ["uname", "mem-free", "listdir"] as const) {
    const aufruf = { uname: "os.uname()", "mem-free": "gc.mem_free()", listdir: "os.listdir()" }[art];
    if (leser.folgt(aufruf)) {
      leser.erwarte(aufruf);
      return { art };
    }
  }
  for (const art of ["size", "stat"] as const) {
    if (leser.folgt(`os.${art}(`)) {
      leser.erwarte(`os.${art}(`);
      const datei = leser.literal();
      leser.erwarte(")");
      return { art, name: bytesZuText(Uint8Array.from(datei.bytes)) };
    }
  }
  if (leser.folgt("len(open(")) {
    leser.erwarte("len(open(");
    const datei = leser.literal();
    leser.erwarte(",");
    const modus = leser.literal();
    leser.erwarte(")");
    leser.erwarte(".read()");
    leser.erwarte(")");
    if (bytesZuText(Uint8Array.from(modus.bytes)) !== "rb") throw leser.fehler("nur der Modus 'rb' ist nachgebildet");
    return { art: "laenge-inhalt", name: bytesZuText(Uint8Array.from(datei.bytes)) };
  }
  throw leser.fehler("print() kennt hier nur die Ausdrücke der Probe (boardProbe.ts)");
}

const UNAME =
  "(sysname='microbit', nodename='microbit', release='2.0.0', version='fakeboard v2.0.0 on 2026-01-01; MicroPython v1.9.2 on 2017-09-01', machine='Calliope mini V3 (fakeboard)')";
const SPEICHER_FREI = 58112;

/** Was print(<Ausdruck>) auf einem echten Board anzeigen würde. */
function werteAus(ausdruck: Ausdruck, dateisystem: BoardDateisystem, fehlend: readonly string[]): string {
  const brauche = (modul: string, funktion: string) => {
    if (fehlend.includes(`${modul}.${funktion}`)) {
      throw new PythonFehler("AttributeError", `'module' object has no attribute '${funktion}'`);
    }
  };
  const groesse = (name: string) => {
    const inhalt = dateisystem.lies(name);
    if (!inhalt) throw ENOENT();
    return inhalt.length;
  };
  switch (ausdruck.art) {
    case "uname":
      brauche("os", "uname");
      return UNAME;
    case "mem-free":
      brauche("gc", "mem_free");
      return String(SPEICHER_FREI);
    case "listdir":
      brauche("os", "listdir");
      return `[${dateisystem.namen().map((name) => `'${name}'`).join(", ")}]`;
    case "size":
      brauche("os", "size");
      return String(groesse(ausdruck.name));
    case "stat":
      brauche("os", "stat");
      return `(32768, 0, 0, 0, 0, 0, ${groesse(ausdruck.name)}, 0, 0, 0)`;
    case "laenge-inhalt":
      return String(groesse(ausdruck.name));
  }
}

/**
 * Zerlegt das Skript. Wie Python (und MicroPython) liest sie alles, bevor irgendetwas
 * ausgeführt wird: ein Fehler in der letzten Zeile verhindert auch die erste.
 */
function leseSkript(quelltext: string): Anweisung[] {
  const zeilen = quelltext
    .split(/\r\n|\r|\n/)
    .map((text, index) => ({ text, nummer: index + 1 }))
    .filter((z) => z.text.trim() !== "");
  const anweisungen: Anweisung[] = [];

  for (let i = 0; i < zeilen.length; i++) {
    const { text, nummer } = zeilen[i];
    if (/^\s/.test(text)) {
      throw new SkriptSyntaxFehler(nummer, "IndentationError", "unexpected indent");
    }
    const leser = new Zeilenleser(text, nummer);

    if (text === "try:") {
      // Die einzige Form mit Einrückung: try / os.remove / except OSError / pass.
      const [rumpf, ausnahme, bleibt] = [zeilen[i + 1], zeilen[i + 2], zeilen[i + 3]];
      if (!rumpf || !/^[ \t]+/.test(rumpf.text)) {
        throw new SkriptSyntaxFehler(rumpf?.nummer ?? nummer + 1, "IndentationError", "expected an indented block");
      }
      const innen = new Zeilenleser(rumpf.text.trim(), rumpf.nummer);
      innen.erwarte("os.remove(");
      const name = innen.literal();
      innen.erwarte(")");
      innen.ende();
      if (name.art !== "text") throw innen.fehler("os.remove erwartet einen Text");
      if (!ausnahme || ausnahme.text !== "except OSError:") {
        throw new SkriptSyntaxFehler(
          ausnahme?.nummer ?? rumpf.nummer + 1,
          "SyntaxError",
          'erwartet "except OSError:" nach dem try-Block',
        );
      }
      if (!bleibt || bleibt.text.trim() !== "pass" || !/^[ \t]+/.test(bleibt.text)) {
        throw new SkriptSyntaxFehler(
          bleibt?.nummer ?? ausnahme.nummer + 1,
          "IndentationError",
          'erwartet eingerücktes "pass"',
        );
      }
      anweisungen.push({
        art: "entferne-versuch",
        zeile: rumpf.nummer,
        name: bytesZuText(Uint8Array.from(name.bytes)),
      });
      i += 3;
      continue;
    }

    const einfuehr = /^import (os|gc)\s*$/.exec(text);
    if (einfuehr) {
      anweisungen.push({ art: "import", zeile: nummer, modul: einfuehr[1] as "os" | "gc" });
      continue;
    }

    if (text.startsWith("print(")) {
      leser.erwarte("print(");
      const ausdruck = leseAusdruck(leser);
      leser.erwarte(")");
      leser.ende();
      anweisungen.push({ art: "drucke", zeile: nummer, ausdruck });
      continue;
    }

    const name = leser.bezeichner();
    if (leser.folgt("=")) {
      // f=open(b'name','wb')
      leser.erwarte("=");
      leser.erwarte("open(");
      const datei = leser.literal();
      leser.erwarte(",");
      const modus = leser.literal();
      leser.erwarte(")");
      leser.ende();
      if (bytesZuText(Uint8Array.from(modus.bytes)) !== "wb") {
        throw leser.fehler(`nur der Modus 'wb' ist nachgebildet, nicht ${bytesZuText(Uint8Array.from(modus.bytes))}`);
      }
      anweisungen.push({
        art: "oeffne",
        zeile: nummer,
        variable: name,
        name: bytesZuText(Uint8Array.from(datei.bytes)),
      });
      continue;
    }
    leser.erwarte(".");
    const aufruf = leser.bezeichner();
    if (aufruf === "write") {
      leser.erwarte("(");
      const daten = leser.literal();
      leser.erwarte(")");
      leser.ende();
      if (daten.art !== "bytes") throw leser.fehler("write erwartet ein Bytes-Literal (b'…')");
      anweisungen.push({ art: "schreibe", zeile: nummer, variable: name, daten: Uint8Array.from(daten.bytes) });
    } else if (aufruf === "close") {
      leser.erwarte("(");
      leser.erwarte(")");
      leser.ende();
      anweisungen.push({ art: "schliesse", zeile: nummer, variable: name });
    } else {
      throw leser.fehler(`unbekannter Aufruf .${aufruf}()`);
    }
  }
  return anweisungen;
}

interface SkriptErgebnis {
  ausgabe: string;
  fehlerausgabe: string;
  geoeffnet: string[];
  entfernt: string[];
}

function fuehreSkriptAus(quelltext: string, dateisystem: BoardDateisystem, fehlend: readonly string[] = []): SkriptErgebnis {
  const ergebnis: SkriptErgebnis = { ausgabe: "", fehlerausgabe: "", geoeffnet: [], entfernt: [] };

  let anweisungen: Anweisung[];
  try {
    anweisungen = leseSkript(quelltext);
  } catch (fehler) {
    if (!(fehler instanceof SkriptSyntaxFehler)) throw fehler;
    const hinweis =
      fehler.typ === "SyntaxError" ? `invalid syntax (fakeboard: ${fehler.grund})` : fehler.grund;
    ergebnis.fehlerausgabe =
      `${KOPF_TRACEBACK}  File "<stdin>", line ${fehler.zeile}\r\n${fehler.typ}: ${hinweis}\r\n`;
    return ergebnis;
  }

  const dateien = new Map<string, { name: string; offen: boolean }>();
  const geladen = new Set<string>();
  let aktuelleZeile = 1;
  try {
    for (const anweisung of anweisungen) {
      aktuelleZeile = anweisung.zeile;
      switch (anweisung.art) {
        case "import":
          geladen.add(anweisung.modul);
          break;
        case "drucke": {
          const modul = anweisung.ausdruck.art === "mem-free" ? "gc" : anweisung.ausdruck.art === "laenge-inhalt" ? null : "os";
          if (modul && !geladen.has(modul)) throw new PythonFehler("NameError", `name '${modul}' isn't defined`);
          ergebnis.ausgabe += `${werteAus(anweisung.ausdruck, dateisystem, fehlend)}\r\n`;
          break;
        }
        case "oeffne":
          dateisystem.oeffneZumSchreiben(anweisung.name);
          ergebnis.geoeffnet.push(anweisung.name);
          dateien.set(anweisung.variable, { name: anweisung.name, offen: true });
          break;
        case "schreibe":
        case "schliesse": {
          const datei = dateien.get(anweisung.variable);
          if (!datei) throw new PythonFehler("NameError", `name '${anweisung.variable}' isn't defined`);
          if (!datei.offen) throw new PythonFehler("ValueError", "I/O operation on closed file");
          if (anweisung.art === "schreibe") dateisystem.haengeAn(datei.name, anweisung.daten);
          else datei.offen = false;
          break;
        }
        case "entferne-versuch":
          if (!geladen.has("os")) throw new PythonFehler("NameError", "name 'os' isn't defined");
          try {
            dateisystem.entferne(anweisung.name);
            ergebnis.entfernt.push(anweisung.name);
          } catch (fehler) {
            // „except OSError: pass“ — jeder andere Fehler ginge weiter nach oben.
            if (!(fehler instanceof PythonFehler) || fehler.typ !== "OSError") throw fehler;
          }
          break;
      }
    }
  } catch (fehler) {
    if (!(fehler instanceof PythonFehler)) throw fehler;
    ergebnis.fehlerausgabe =
      `${KOPF_TRACEBACK}  File "<stdin>", line ${aktuelleZeile}, in <module>\r\n${fehler.typ}: ${fehler.text}\r\n`;
  }
  return ergebnis;
}

// ---------------------------------------------------------------------------
// .hex lesen
// ---------------------------------------------------------------------------

let hexLeser: MicropythonFsHex | null = null;

/**
 * Holt die Dateien aus einer fertigen .hex — mit derselben Bibliothek, mit der
 * buildHex sie hineingeschrieben hat (so prüft auch scripts/hexcheck.mjs). Der Leser
 * wird wiederverwendet, weil das Einlesen der 1,2-MB-Firmware die meiste Zeit kostet.
 */
function dateienAusHex(hex: string): Map<string, Uint8Array> {
  hexLeser ??= new MicropythonFsHex([{ hex: firmwareHex, boardId: BOARD_ID }]);
  let namen: string[];
  try {
    namen = hexLeser.importFilesFromIntelHex(hex, { overwrite: true, formatFirst: true });
  } catch (fehler) {
    // Reine Firmware ohne Dateien: das Dateisystem ist danach leer.
    if (fehler instanceof Error && /does not have any files/i.test(fehler.message)) return new Map();
    throw fehler;
  }
  const dateien = new Map<string, Uint8Array>();
  for (const name of namen) dateien.set(name, hexLeser.readBytes(name).slice());
  return dateien;
}

// ---------------------------------------------------------------------------
// Das Board
// ---------------------------------------------------------------------------

/**
 * Ein Calliope mini 3 mit DAPLink. Als DapLinkTeil kann es in CalliopeVerbindung
 * anstelle von dapjs' DAPLink eingesetzt werden — am einfachsten über
 * verbindungsEinstellungen().
 */
export class FakerCalliope implements DapLinkTeil {
  static EVENT_PROGRESS = EVENT_PROGRESS;
  static EVENT_SERIAL_DATA = EVENT_SERIAL_DATA;

  /** Das Gerät, das der Auswahldialog „anbietet“. */
  readonly geraet: USBDevice;
  /** Alles, was die App an die serielle Schnittstelle geschickt hat, in Aufrufen. */
  readonly schreibAufrufe: string[] = [];
  /** Wann jeder Schreibzugriff ankam (performance.now(), Millisekunden) — für die Pausen zwischen den Zugriffen. */
  readonly schreibZeiten: number[] = [];
  /** Die Skripte, die die rohe REPL ausgeführt hat. */
  readonly skripte: SkriptLauf[] = [];
  /** Kurze Zeilen darüber, was passiert ist — zum Ausgeben, wenn ein Test scheitert. */
  readonly protokoll: string[] = [];
  /** Alles, was das Board seit dem Start gesendet hat (auch das noch nicht abgeholte). */
  gesendet = "";
  flashAufrufe = 0;
  /** Wie viele Schreibzugriffe hängen geblieben sind (siehe schreibenHaengtNach). */
  haengendeAufrufe = 0;
  geraetGeschlossen = false;
  angefragteFilter: USBDeviceFilter[] | null = null;
  /** Der Text, den das Board auf ein Strg-C hin ausgab — zuletzt. */
  letzteUnterbrechung = "";

  private readonly opt: FakeBoardOptionen;
  private readonly dateisystem: BoardDateisystem;
  private readonly beobachter = new Map<string, ((...argumente: any[]) => void)[]>();
  private readonly abziehBeobachter = new Set<(geraet: USBDevice) => void>();
  private modus: Modus;
  private fremd: boolean;
  private rohPuffer: number[] = [];
  private zeilenPuffer = "";
  private fifo: number[] = [];
  private dekoder = new TextDecoder();
  private baudrate = BAUDRATE_VORGABE;
  private verbundenFlag = false;
  private abgezogenFlag = false;
  private serialPolling = false;
  private seriellBeobachter = 0;
  private schreibzaehler = 0;
  private empfangeneBytes = 0;
  /** Die eingebauten Abzieh-Fehler lösen einmal aus; nach dem Wiederanstecken ist das Kabel in Ordnung. */
  private abzieheFehlerBenutzt = false;
  /** Hängt der USB-Zugriff gerade? Wie beim Abziehen löst es nur einmal aus; anstecken() behebt es. */
  private haengtGerade = false;
  private haengtBenutzt = false;

  constructor(optionen: FakeBoardOptionen = {}) {
    this.opt = optionen;
    const platz = optionen.platz ?? STANDARD_PLATZ;
    this.dateisystem = new BoardDateisystem(Math.floor(platz / CHUNK));
    this.fremd = optionen.fremdeFirmware === true;

    const anfang = new Map<string, Uint8Array>();
    for (const [name, inhalt] of Object.entries(optionen.dateien ?? {})) {
      anfang.set(name, typeof inhalt === "string" ? textZuBytes(inhalt) : inhalt);
    }
    try {
      this.dateisystem.ersetze(anfang);
    } catch {
      throw new RangeError("Die Anfangsdateien passen nicht in das Dateisystem des Fakeboards.");
    }

    this.modus = this.startModus();

    this.geraet = {
      vendorId: USB_HERSTELLER,
      productId: USB_PRODUKT,
      productName: "Calliope mini 3 (Fakeboard)",
      manufacturerName: "Codelia",
      serialNumber: "FAKEBOARD",
      configurations: [],
      close: async () => {
        this.geraetGeschlossen = true;
      },
    } as unknown as USBDevice;
  }

  // --- Verdrahtung ----------------------------------------------------------

  /**
   * Die Einstellungen für CalliopeVerbindung: Auswahldialog, Verbindung und „abgezogen“-
   * Meldung, alle auf dieses Board gerichtet. Wie bei einem neuen DAPLink beginnt jede
   * Verbindung ohne Beobachter und ohne laufende Abfrage.
   */
  verbindungsEinstellungen(): CalliopeEinstellungen {
    return {
      fordereGeraet: async (optionen) => {
        this.angefragteFilter = optionen.filters ?? null;
        const passt = (optionen.filters ?? [{}]).some(
          (f) =>
            (f.vendorId === undefined || f.vendorId === USB_HERSTELLER) &&
            (f.productId === undefined || f.productId === USB_PRODUKT),
        );
        // So antwortet Chrome, wenn niemand etwas auswählt oder nichts Passendes angeschlossen ist.
        if (this.abgezogenFlag || !passt) throw fehlerMitName("No device selected.", "NotFoundError");
        return this.geraet;
      },
      erzeugeLink: () => {
        this.beobachter.clear();
        this.seriellBeobachter = 0;
        this.serialPolling = false;
        this.verbundenFlag = false;
        this.baudrate = BAUDRATE_VORGABE;
        return this;
      },
      beobachteAbziehen: (beobachter) => {
        this.abziehBeobachter.add(beobachter);
        return () => {
          this.abziehBeobachter.delete(beobachter);
        };
      },
    };
  }

  // --- DapLinkTeil ----------------------------------------------------------

  on(ereignis: string, beobachter: (...argumente: any[]) => void): this {
    const liste = this.beobachter.get(ereignis) ?? [];
    liste.push(beobachter);
    this.beobachter.set(ereignis, liste);
    if (ereignis === EVENT_SERIAL_DATA) this.seriellBeobachter++;
    return this;
  }

  async connect(): Promise<void> {
    if (this.verbundenFlag) return;
    if (this.abgezogenFlag) throw geraetWeg();
    if (this.opt.verbindenSchlaegtFehl) {
      throw fehlerMitName(
        typeof this.opt.verbindenSchlaegtFehl === "string"
          ? this.opt.verbindenSchlaegtFehl
          : "Failed to execute 'claimInterface' on 'USBDevice': Unable to claim interface.",
        "NetworkError",
      );
    }
    this.verbundenFlag = true;
    this.schreibe("connect");
  }

  async disconnect(): Promise<void> {
    if (!this.verbundenFlag) return;
    if (this.abgezogenFlag) throw geraetWeg();
    this.verbundenFlag = false;
    this.schreibe("disconnect");
  }

  async setSerialBaudrate(baudrate: number = BAUDRATE_VORGABE): Promise<void> {
    this.pruefeErreichbar();
    if (this.opt.seriellFehlt) {
      // Eine DAPLink-Fassung ohne die serielle Erweiterung antwortet mit „ungültiger Befehl“.
      throw new Error("Bad response for 130 -> 255");
    }
    this.baudrate = baudrate;
    this.schreibe(`Baudrate ${baudrate}`);
  }

  /**
   * Wie in dapjs: eine Schleife, die abfragt, schläft und weiter abfragt, bis
   * stopSerialRead() sie beendet — und die nur liest, solange jemand zuhört. Das
   * Flag ist, wie dort, für alle Läufe gemeinsam: wer stoppt und sofort neu startet,
   * hat kurz zwei Schleifen.
   */
  async startSerialRead(serialDelay = 100, _autoConnect = true): Promise<void> {
    this.serialPolling = true;
    while (this.serialPolling) {
      if (this.seriellBeobachter > 0) {
        this.pruefeErreichbar();
        const rahmen = this.holeRahmen();
        if (rahmen) this.melde(EVENT_SERIAL_DATA, this.dekoder.decode(rahmen, { stream: true }));
      }
      await schlafe(this.opt.abfrageMs ?? Math.min(serialDelay, 5), true);
    }
  }

  stopSerialRead(): void {
    this.serialPolling = false;
  }

  async serialWrite(daten: string): Promise<void> {
    this.pruefeErreichbar();
    const haengtNach = this.opt.schreibenHaengtNach;
    if (haengtNach !== undefined && !this.haengtBenutzt && this.schreibzaehler >= haengtNach) {
      this.haengtBenutzt = true;
      this.haengtGerade = true;
      this.schreibe("USB-Zugriff hängt");
    }
    if (this.haengtGerade) {
      this.haengendeAufrufe++;
      // Ein Versprechen, das nie erfüllt wird — hält in Node nichts am Leben.
      return new Promise<void>(() => {});
    }
    const grenze = this.opt.trenntNachSchreiben;
    if (grenze !== undefined && !this.abzieheFehlerBenutzt && this.schreibzaehler >= grenze) {
      this.abzieheFehlerBenutzt = true;
      this.abziehen();
      throw geraetWeg();
    }
    this.schreibzaehler++;
    this.schreibAufrufe.push(daten);
    this.schreibZeiten.push(performance.now());
    // dapjs packt Befehl, Länge und Zeichen in ein 64-Byte-Paket und scheitert daran,
    // wenn mehr als 62 Zeichen kommen.
    if (daten.length > SERIELL_SCHREIBEN_MAX) {
      throw new RangeError("offset is out of bounds");
    }
    // Jedes Zeichen wird zu einem Byte; was darüber liegt, verliert die oberen Bits.
    const bytes: number[] = [];
    for (let i = 0; i < daten.length; i++) bytes.push(daten.charCodeAt(i) & 0xff);
    if (this.opt.verliertZeichen) {
      const verlust = this.opt.verliertZeichen;
      const uebrig = bytes.filter((byte) => !verlust(this.empfangeneBytes++, byte));
      bytes.length = 0;
      bytes.push(...uebrig);
    }
    if (this.baudrate !== BAUDRATE_BOARD) {
      this.schreibe(`${bytes.length} Zeichen bei ${this.baudrate} Baud — das Board versteht nichts`);
      return;
    }
    for (const b of bytes) this.verarbeiteByte(b);
  }

  async flash(puffer: BufferSource, _seitenGroesse?: number): Promise<void> {
    this.pruefeErreichbar();
    this.flashAufrufe++;
    if (this.opt.flashSchlaegtFehl) {
      // DAPLink lehnt das Abbild gleich beim Öffnen ab.
      throw new Error(typeof this.opt.flashSchlaegtFehl === "string" ? this.opt.flashSchlaegtFehl : "Flash error");
    }

    // dapjs liest bei einer Ansicht den ganzen darunterliegenden Puffer und übergeht
    // byteOffset — eine Teilansicht würde auch dort Unfug flashen.
    const bytes = ArrayBuffer.isView(puffer) ? new Uint8Array(puffer.buffer) : new Uint8Array(puffer);

    // Ob das Abbild taugt, merkt DAPLink erst beim Schließen, nachdem alles übertragen
    // ist; die Fortschrittsmeldungen laufen also auch für ein kaputtes Abbild bis 1.
    let neu: Map<string, Uint8Array> | null = null;
    let abgelehnt: Error | null = null;
    try {
      neu = dateienAusHex(bytesZuText(bytes));
      let noetig = 0;
      for (const [name, inhalt] of neu) noetig += chunksFuerDatei(name, inhalt.length);
      if (noetig > this.dateisystem.chunksGesamt) {
        this.schreibe(`flash: ${noetig} Chunks passen nicht in ${this.dateisystem.chunksGesamt}`);
        abgelehnt = new Error("Flash error");
      }
    } catch (fehler) {
      this.schreibe(`flash: .hex nicht lesbar (${fehler instanceof Error ? fehler.message : fehler})`);
      abgelehnt = new Error("Flash error", { cause: fehler });
    }

    // Wie dapjs: Nach jeder Seite der Anteil der Seite davor, am Ende 1.
    const schritte = Math.max(1, this.opt.flashSchritte ?? 10);
    const pause = (this.opt.flashDauerMs ?? 0) / schritte;
    for (let schritt = 0; schritt < schritte; schritt++) {
      await schlafe(pause);
      this.pruefeErreichbar();
      const anteil = schritt / schritte;
      this.melde(EVENT_PROGRESS, anteil);
      const grenze = this.opt.trenntWaehrendFlash;
      if (grenze !== undefined && !this.abzieheFehlerBenutzt && anteil >= grenze) {
        this.abzieheFehlerBenutzt = true;
        this.abziehen();
        throw geraetWeg();
      }
    }
    this.melde(EVENT_PROGRESS, 1);
    if (abgelehnt || !neu) throw abgelehnt ?? new Error("Flash error");

    this.dateisystem.ersetze(neu);
    this.fremd = false;
    this.schreibe(`flash: ${neu.size} Dateien (${[...neu.keys()].join(", ")})`);
    this.weicherNeustart();
  }

  // --- Zum Beobachten -------------------------------------------------------

  get verbunden(): boolean {
    return this.verbundenFlag;
  }

  get abgezogen(): boolean {
    return this.abgezogenFlag;
  }

  /** Die Baudrate, die die App zuletzt eingestellt hat. */
  get baud(): number {
    return this.baudrate;
  }

  /** Läuft die Abfrage der seriellen Ausgabe (gestartet, nicht gestoppt, mit Zuhörer)? */
  get liest(): boolean {
    return this.serialPolling && this.seriellBeobachter > 0;
  }

  /** Wo sich das Board gerade befindet: normale REPL, rohe REPL, laufendes Programm oder stumm. */
  get zustand(): Modus {
    return this.modus;
  }

  /** Noch nicht abgeholte Bytes der seriellen Ausgabe. */
  get ungeleseneBytes(): number {
    return this.fifo.length;
  }

  /** Namen aller Dateien, alphabetisch. */
  dateiNamen(): string[] {
    return this.dateisystem.namen().sort();
  }

  hatDatei(name: string): boolean {
    return this.dateisystem.hat(name);
  }

  bytes(name: string): Uint8Array | undefined {
    return this.dateisystem.lies(name)?.slice();
  }

  text(name: string): string | undefined {
    const bytes = this.dateisystem.lies(name);
    return bytes ? bytesZuText(bytes) : undefined;
  }

  /** Alle Dateien als Text, alphabetisch — bequem zum Vergleichen. */
  dateien(): Record<string, string> {
    const aus: Record<string, string> = {};
    for (const name of this.dateiNamen()) aus[name] = this.text(name)!;
    return aus;
  }

  chunksBelegt(): number {
    return this.dateisystem.chunksBelegt();
  }

  chunksFrei(): number {
    return this.dateisystem.chunksGesamt - this.dateisystem.chunksBelegt();
  }

  // --- Zum Steuern ----------------------------------------------------------

  /**
   * Zieht das Kabel. Der Browser meldet das auf zwei Wegen: der laufende Zugriff
   * scheitert, und navigator.usb sendet „disconnect“. Welcher zuerst kommt, ist nicht
   * festgelegt — beide Reihenfolgen lassen sich nachstellen.
   */
  abziehen(reihenfolge: "ereignis-zuerst" | "ereignis-danach" = this.opt.abziehReihenfolge ?? "ereignis-zuerst"): void {
    if (this.abgezogenFlag) return;
    this.abgezogenFlag = true;
    this.schreibe("abgezogen");
    const melden = () => {
      for (const beobachter of [...this.abziehBeobachter]) beobachter(this.geraet);
    };
    if (reihenfolge === "ereignis-zuerst") melden();
    else setTimeout(melden, 5);
  }

  /** Steckt das Board wieder an: ein Neustart ohne Verbindung, das Dateisystem bleibt. */
  anstecken(): void {
    this.abgezogenFlag = false;
    this.haengtGerade = false;
    this.verbundenFlag = false;
    this.serialPolling = false;
    this.fifo = [];
    this.baudrate = BAUDRATE_VORGABE;
    this.schreibzaehler = 0;
    this.modus = this.startModus();
    this.schreibe("angesteckt");
  }

  /** Lässt das Board etwas schreiben, als käme es von einem laufenden Programm. */
  sende(text: string): void {
    this.ausgabe(text);
  }

  // --- Inneres --------------------------------------------------------------

  private startModus(): Modus {
    if (this.opt.replAntwortet === false || this.fremd) return "stumm";
    const laeuft = this.opt.laeuft ?? this.dateisystem.hat("main.py");
    return laeuft ? "programm" : "repl";
  }

  private schreibe(zeile: string): void {
    this.protokoll.push(zeile);
    if (this.protokoll.length > 500) this.protokoll.shift();
    this.opt.log?.(zeile);
  }

  private pruefeErreichbar(): void {
    if (this.abgezogenFlag) throw geraetWeg();
    if (!this.verbundenFlag) {
      throw fehlerMitName("Failed to execute 'transferOut' on 'USBDevice': The device must be opened first.", "InvalidStateError");
    }
  }

  private melde(ereignis: string, ...argumente: unknown[]): void {
    for (const beobachter of [...(this.beobachter.get(ereignis) ?? [])]) beobachter(...argumente);
  }

  /** Was das Board schreibt, landet erst im Puffer von DAPLink und wird bei der nächsten Abfrage abgeholt. */
  private ausgabe(text: string): void {
    this.gesendet += text;
    for (const b of textZuBytes(text)) this.fifo.push(b);
  }

  private holeRahmen(): Uint8Array | null {
    if (this.fifo.length === 0) return null;
    const rahmen = Math.max(1, this.opt.rahmenGroesse ?? SERIELL_RAHMEN);
    return Uint8Array.from(this.fifo.splice(0, rahmen));
  }

  private verarbeiteByte(b: number): void {
    switch (this.modus) {
      case "stumm":
        return;
      case "programm":
        if (b === 0x03) this.unterbrichProgramm();
        return;
      case "repl":
        this.replByte(b);
        return;
      case "roh":
        this.rohByte(b);
        return;
    }
  }

  /** Strg-C bei laufendem Programm: Traceback, dann meldet sich die REPL wieder. */
  private unterbrichProgramm(): void {
    const main = this.text("main.py") ?? "";
    const zeilen = main.split(/\r\n|\r|\n/).filter((z) => z.trim() !== "").length;
    const text = `${KOPF_TRACEBACK}  File "main.py", line ${Math.max(1, zeilen)}, in <module>\r\nKeyboardInterrupt: \r\n`;
    this.letzteUnterbrechung = text;
    this.schreibe("Strg-C: KeyboardInterrupt");
    this.ausgabe(text);
    this.modus = "repl";
    this.ausgabe(BANNER + EINGABEAUFFORDERUNG);
  }

  private replByte(b: number): void {
    switch (b) {
      case 0x01: // Strg-A: rohe REPL
        this.modus = "roh";
        this.rohPuffer = [];
        this.ausgabe("\r\nraw REPL; CTRL-B to exit\r\n>");
        return;
      case 0x02: // Strg-B: Meldung und Eingabeaufforderung
        this.ausgabe(`\r\n${BANNER}${EINGABEAUFFORDERUNG}`);
        return;
      case 0x03: // Strg-C: Eingabe verwerfen
        this.zeilenPuffer = "";
        this.ausgabe(`\r\n${EINGABEAUFFORDERUNG}`);
        return;
      case 0x04: // Strg-D: Neustart
        this.weicherNeustart();
        return;
      case 0x0d:
      case 0x0a: {
        const zeile = this.zeilenPuffer;
        this.zeilenPuffer = "";
        this.ausgabe("\r\n");
        if (zeile.trim() !== "") {
          // Eingaben von Hand sind nicht nachgebildet; Codelia tippt nie etwas ein.
          this.ausgabe(
            `${KOPF_TRACEBACK}  File "<stdin>", line 1\r\nSyntaxError: invalid syntax (fakeboard: Eingaben in der normalen REPL sind nicht nachgebildet)\r\n`,
          );
        }
        this.ausgabe(EINGABEAUFFORDERUNG);
        return;
      }
      default:
        if (b >= 0x20 && b < 0x7f) {
          this.zeilenPuffer += String.fromCharCode(b);
          this.ausgabe(String.fromCharCode(b)); // die normale REPL spiegelt Eingaben
        }
    }
  }

  private rohByte(b: number): void {
    switch (b) {
      case 0x01: // Strg-A: rohe REPL neu beginnen
        this.rohPuffer = [];
        this.ausgabe("raw REPL; CTRL-B to exit\r\n>");
        return;
      case 0x02: // Strg-B: zurück in die normale REPL
        this.modus = "repl";
        this.rohPuffer = [];
        this.ausgabe(`\r\n${BANNER}${EINGABEAUFFORDERUNG}`);
        return;
      case 0x03: // Strg-C: bisher Eingegebenes verwerfen
        this.rohPuffer = [];
        return;
      case 0x04:
        this.fuehreRohAus();
        return;
      default:
        this.rohPuffer.push(b);
    }
  }

  /**
   * Strg-D in der rohen REPL: „OK“, ausführen, Standardausgabe, Ende-Zeichen, Fehlerausgabe,
   * Ende-Zeichen, neue Eingabeaufforderung. calliope.ts liest die Fehlerausgabe zwischen den
   * beiden Ende-Zeichen.
   */
  private fuehreRohAus(): void {
    const quelltext = bytesZuLatin1(this.rohPuffer);
    this.rohPuffer = [];
    this.ausgabe("OK");
    if (quelltext === "") {
      // Ein leeres Skript ist in der rohen REPL ein Neustart.
      this.ausgabe("\r\n");
      this.weicherNeustart();
      return;
    }
    const ergebnis = fuehreSkriptAus(quelltext, this.dateisystem, this.opt.fehlendeFunktionen);
    this.skripte.push({
      quelltext,
      geoeffnet: ergebnis.geoeffnet,
      entfernt: ergebnis.entfernt,
      ergebnis: ergebnis.fehlerausgabe ? "fehler" : "ok",
      ausgabe: ergebnis.ausgabe,
      fehlerausgabe: ergebnis.fehlerausgabe,
    });
    this.schreibe(
      `Skript: ${ergebnis.geoeffnet.length} geöffnet, ${ergebnis.entfernt.length} entfernt, ${ergebnis.fehlerausgabe ? "Fehler" : "ok"}`,
    );
    this.ausgabe(`${ergebnis.ausgabe}\x04${ergebnis.fehlerausgabe}\x04>`);
  }

  /** Strg-D an der normalen REPL (und nach dem Flashen): neu starten, main.py läuft an. */
  private weicherNeustart(): void {
    this.schreibe("Neustart");
    this.rohPuffer = [];
    this.zeilenPuffer = "";
    this.ausgabe("MPY: soft reboot\r\n");
    if (this.opt.replAntwortet === false || this.fremd) {
      this.modus = "stumm";
      return;
    }
    const main = this.text("main.py");
    if (main === undefined) {
      this.modus = "repl";
      this.ausgabe(BANNER + EINGABEAUFFORDERUNG);
      return;
    }
    const roh = this.opt.fuehreProgrammAus?.(main, this.dateien()) ?? { ausgabe: "", laeuft: true };
    const ergebnis: ProgrammErgebnis = typeof roh === "string" ? { ausgabe: roh, laeuft: false } : roh;
    if (ergebnis.ausgabe) this.ausgabe(ergebnis.ausgabe);
    if (ergebnis.laeuft) {
      this.modus = "programm";
    } else {
      this.modus = "repl";
      this.ausgabe(BANNER + EINGABEAUFFORDERUNG);
    }
  }
}

// ---------------------------------------------------------------------------
// Für den Browser: ?fakeboard in der Adresse
// ---------------------------------------------------------------------------

const BEISPIEL_ABSTURZ =
  `${KOPF_TRACEBACK}  File "main.py", line 7, in <module>\r\nNameError: name 'punkte' isn't defined\r\n`;

/**
 * Liest die Szenarien aus dem Wert von ?fakeboard=… — kommagetrennt, Zahlen mit „=“:
 *   stumm            die REPL antwortet nicht
 *   fremd            fremde Firmware: stumm, bis geflasht wurde
 *   ohne-seriell     keine serielle Konsole
 *   kein-usb         Verbinden scheitert
 *   absturz          main.py stürzt mit einem NameError ab
 *   laeuft           beim Einschalten läuft schon ein Programm
 *   flashfehler      Flashen scheitert
 *   ohne-groesse     os.size und os.stat gibt es auf dieser Firmware nicht (Probe: „Dateigröße lesen“)
 *   langsam          Abfrage wie am echten Gerät (50 ms) und ein langsames Flashen
 *   platz=BYTES      kleines Dateisystem
 *   abziehen=N       nach N Schreibzugriffen wird das Board abgezogen
 *   haengt=N         nach N Schreibzugriffen hängt der USB-Zugriff (kein Fehler, keine Antwort)
 *   rahmen=N         höchstens N Bytes je serieller Antwort
 */
function optionenAusText(text: string): FakeBoardOptionen {
  // Im Browser soll man das Flashen sehen können; in Tests ist 0 richtig.
  const optionen: FakeBoardOptionen = {
    flashDauerMs: 1500,
    abfrageMs: 20,
    log: (zeile) => console.debug("[fakeboard]", zeile),
  };
  for (const teil of text.split(",").map((t) => t.trim()).filter(Boolean)) {
    const [schluessel, wert] = teil.split("=");
    const zahl = Number(wert);
    switch (schluessel) {
      case "stumm": optionen.replAntwortet = false; break;
      case "fremd": optionen.fremdeFirmware = true; break;
      case "ohne-seriell": optionen.seriellFehlt = true; break;
      case "kein-usb": optionen.verbindenSchlaegtFehl = true; break;
      case "absturz": optionen.fuehreProgrammAus = () => BEISPIEL_ABSTURZ; break;
      case "laeuft": optionen.laeuft = true; break;
      case "flashfehler": optionen.flashSchlaegtFehl = true; break;
      case "ohne-groesse": optionen.fehlendeFunktionen = ["os.size", "os.stat"]; break;
      case "langsam": optionen.abfrageMs = 50; optionen.flashDauerMs = 6000; break;
      case "platz": optionen.platz = zahl; break;
      case "abziehen": optionen.trenntNachSchreiben = zahl; break;
      case "haengt": optionen.schreibenHaengtNach = zahl; break;
      case "rahmen": optionen.rahmenGroesse = zahl; break;
      default: console.warn(`[fakeboard] unbekanntes Szenario „${teil}“ — ignoriert`);
    }
  }
  return optionen;
}

let ausAdresse: { suche: string; board: FakerCalliope } | null = null;

/**
 * Das Fakeboard zur Adresse, oder null, wenn sie kein ?fakeboard enthält. Dasselbe Board
 * wird wiederverwendet, damit React's doppeltes Einhängen in der Entwicklung die Dateien
 * nicht verliert. Es steht danach als window.fakeboard in der Konsole bereit, etwa für
 * fakeboard.dateien(), fakeboard.sende("…") oder fakeboard.abziehen().
 */
export function fakeboardAusAdresse(suche: string): FakerCalliope | null {
  const wert = new URLSearchParams(suche).get("fakeboard");
  if (wert === null) return null;
  if (ausAdresse?.suche === suche) return ausAdresse.board;
  const board = new FakerCalliope(optionenAusText(wert));
  Object.assign(globalThis, { fakeboard: board });
  ausAdresse = { suche, board };
  return board;
}
