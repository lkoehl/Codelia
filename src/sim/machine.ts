// Der nachgebaute Calliope mini 3.
//
// Diese Klasse ist das ganze Gerät: Sie hält den Zustand (Matrix, LEDs,
// Motoren, Sensoren), bietet dem erzeugten Programm eine Schnittstelle in
// derselben Form wie MicroPython auf dem Board — und meldet der Oberfläche,
// wenn sich etwas geändert hat.
//
// Wichtig: Alles, was Zeit kostet, läuft über schlafe(); alles, was
// wiederholt wird, über atme(). Nur dadurch lässt sich ein Programm
// jederzeit anhalten, und nur dadurch bleibt die Seite bedienbar, während
// eine „Wiederhole endlos"-Schleife läuft.

import { BILDER, LEER, textSpalten, type Bild } from "./font";
import {
  GERAEUSCHE,
  Lautsprecher,
  MELODIEN,
  noten,
  TAKT_MS,
} from "./audio";
import { Funknetz, type FunkEmpfaenger } from "./radio";
import { SimFehler } from "./errors";
import { anzeigeText, elementAlsText, funkText, ganzeZahl, listeAnhaengen, listeIstLeer, listeLaenge, listeLesen, listeSetzen, listeEntfernen, rechne, rest, runden, vergleiche, zahlAlsText, zahlAusText, zeigeVariable, zufallszahl, type VariablenAnzeige } from "./values";
export { SimFehler } from "./errors";

/** Wird geworfen, sobald jemand auf „Stopp" drückt. Kein Fehler des Kindes. */
export class SimGestoppt extends Error {
  constructor() {
    super("angehalten");
    this.name = "SimGestoppt";
  }
}


export type Geste =
  | "shake"
  | "up"
  | "down"
  | "left"
  | "right"
  | "face up"
  | "face down"
  | "freefall";

export interface Motor {
  /** 0 bis 100. */
  tempo: number;
  /** 0 = vorwärts, 1 = rückwärts. */
  richtung: number;
}

export interface Servo {
  /** Der letzte Winkel eines 180°-Servos, 0 bis 180. */
  winkel: number;
  /** Ein Rundum-Servo dreht nur bei Tempo über 0. */
  tempo: number;
  /** 1 = vorwärts, -1 = rückwärts. */
  richtung: number;
  /** Welche der beiden Servoarten der letzte Block angesprochen hat. */
  art: "winkel" | "drehen";
}

const SERVO_ANFANG: Servo = { winkel: 90, tempo: 0, richtung: 1, art: "winkel" };
const SERVO_PORTS = [15, 14, 9, 8] as const;

export interface PinZustand {
  /** Zuletzt geschriebener Wert, 0 bis 1023; null heißt „nichts geschrieben". */
  ausgabe: number | null;
  /** Wird der Stecker gerade berührt bzw. gedrückt? */
  beruehrt: boolean;
}

/** Die beiden Grove-Anschlüsse des mini 3 sind absichtlich unterschiedlich. */
export type GroveA0Sensor = "scd40" | null;
export type GroveA1Sensor = "bodenfeuchte" | "ultraschall" | null;

/** Millisekunden je Spalte beim Textlauf — wie display.scroll auf dem Board. */
const SCROLL_MS = 150;

/**
 * Längste Rechenphase einer Simulatorschleife, bevor der Browser drankommt.
 * Vier Millisekunden lassen auch auf langsameren Geräten genug Luft für
 * Pointer-Ereignisse und das Zeichnen des nächsten Bildes.
 */
const MAX_ARBEIT_AM_STUECK_MS = 4;
/** Pause je Block im Tempo „Langsam“. */
const BLOCK_PAUSE_MS = 450;

/**
 * normal: wie auf dem Calliope. schnell: nur die Laufschrift läuft schneller (der Simulator darf das, das Board nicht);
 * Wartezeiten bleiben, und es gibt keine Markierungen. langsam und schritt zeigen den laufenden Block.
 */
export type Tempo = "normal" | "schnell" | "langsam" | "schritt";
/** So viel schneller läuft die Laufschrift im Tempo „schnell“. */
const TEXT_SCHNELL = 5;
/** So tief dürfen Funktionen ineinander aufgerufen werden (auf dem Board gilt die Grenze von MicroPython). */
const MAX_AUFRUFTIEFE = 40;

const LEERSPALTE = [0, 0, 0, 0, 0];

export class Maschine implements FunkEmpfaenger {
  // ---------- Anzeige ----------
  matrix: number[][] = LEER.map((zeile) => [...zeile]);
  anzeigeAn = true;

  // ---------- Bunte LEDs, Motoren, Pins ----------
  rgb: (string | null)[] = [null, null, null];
  motoren: Motor[] = [
    { tempo: 0, richtung: 0 },
    { tempo: 0, richtung: 0 },
  ];
  servos: Servo[] = SERVO_PORTS.map(() => ({ ...SERVO_ANFANG }));
  pins: PinZustand[] = [0, 1, 2, 3].map(() => ({
    ausgabe: null,
    beruehrt: false,
  }));

  // ---------- Was gerade zu hören ist ----------
  klang: string | null = null;
  protokoll: string[] = [];

  // ---------- Eingaben aus der Oberfläche ----------
  taster: Record<"a" | "b", boolean> = { a: false, b: false };
  logoBeruehrt = false;
  /** Licht- und Schallpegel entsprechen direkt den Blöcken: 0 bis 100 %. */
  licht = 50;
  temperaturWert = 24;
  lautstaerke = 16;
  kompassWert = 0;
  /** Was „Lies Pin analog" liefert. */
  pinEingang = 0;
  beschleunigung = { x: 0, y: 0, z: 1020 };

  // ---------- Funk ----------
  /** Funkgruppen entsprechen der MicroPython-Skala 0 bis 255. */
  funkGruppeWert = 0;
  private funkWarteschlange: string[] = [];
  private funkZwischenspeicher: string | null = null;
  private vomFunknetzAbmelden: (() => void) | null = null;

  // ---------- Angesteckte Grove-Sensoren ----------
  // A0 ist I²C; A1 ist ein einzelner analoger/PWM-Anschluss. Daher kann
  // rechts bewusst nur einer der beiden Sensoren zugleich gewählt werden.
  groveA0: GroveA0Sensor = null;
  groveA1: GroveA1Sensor = null;
  scd40Co2 = 520;
  scd40Temperatur = 22;
  scd40Luftfeuchtigkeit = 48;
  bodenfeuchteWert = 460;
  ultraschallAbstandWert = 42;

  // ---------- Laufzustand ----------
  laeuft = false;
  private gestoppt = true;
  /**
   * Zählt die Läufe. Ein Programm, das während einer Pause durch ein neues
   * ersetzt wurde, erkennt daran beim Aufwachen, dass es nicht mehr an der
   * Reihe ist — sonst liefen nach jeder Änderung zwei Programme zugleich
   * auf demselben Gerät.
   */
  private laufNummer = 0;
  private gedruecktSeit: Record<"a" | "b", boolean> = { a: false, b: false };
  private gestenSpeicher = new Set<Geste>();
  private schuetteltBis = 0;
  private wecker: (() => void) | null = null;
  private schlafTimer: number | undefined;
  private letzterAtemzug = 0;

  readonly lautsprecher = new Lautsprecher();

  // ---------- Benachrichtigung der Oberfläche ----------
  private zuhoerer = new Set<() => void>();
  private version = 0;
  private angemeldeteBildrate = 0;

  constructor(private readonly funknetz = new Funknetz()) {
    this.abonniere = this.abonniere.bind(this);
    this.standAbfragen = this.standAbfragen.bind(this);
    this.vomFunknetzAbmelden = this.funknetz.anmelden(this);
  }

  ausFunknetzEntfernen(): void {
    this.vomFunknetzAbmelden?.();
    this.vomFunknetzAbmelden = null;
  }

  abonniere(fn: () => void): () => void {
    this.zuhoerer.add(fn);
    return () => this.zuhoerer.delete(fn);
  }

  standAbfragen(): number {
    return this.version;
  }

  /**
   * Meldet eine Änderung — aber höchstens einmal je Bild. Ohne das
   * Zusammenfassen löst eine Schleife, die 300-mal je Sekunde einen Punkt
   * setzt, auch 300 Neuzeichnungen aus.
   */
  private geaendert(): void {
    if (this.angemeldeteBildrate) return;
    this.angemeldeteBildrate = requestAnimationFrame(() => {
      this.angemeldeteBildrate = 0;
      this.version++;
      for (const fn of this.zuhoerer) fn();
    });
  }

  /** Erzwingt eine sofortige Meldung (für Eingaben aus der Oberfläche). */
  private sofortGeaendert(): void {
    if (this.angemeldeteBildrate) {
      cancelAnimationFrame(this.angemeldeteBildrate);
      this.angemeldeteBildrate = 0;
    }
    this.version++;
    for (const fn of this.zuhoerer) fn();
  }

  // ---------- Ablauf sichtbar machen ----------

  /** „Normal“ läuft mit voller Geschwindigkeit; „Langsam“ und „Schritt“ zeigen jeden Block. */
  tempo: Tempo = "normal";
  /** Der Block, der zuletzt gestartet wurde — bei einem Fehler ist es der Übeltäter. */
  aktiverBlock: string | null = null;
  /** Im Schritt-Tempo: Das Programm wartet auf „Weiter“. */
  wartetAufSchritt = false;
  private blockBeobachter: ((id: string | null) => void) | null = null;
  private schrittTor: (() => void) | null = null;

  /** Die Oberfläche lässt sich melden, welcher Block gerade läuft (nur in „Langsam“ und „Schritt“). */
  beobachteBloecke(fn: ((id: string | null) => void) | null): void {
    this.blockBeobachter = fn;
  }

  setzeTempo(tempo: Tempo): void {
    this.tempo = tempo;
    // Wer das Schritt-Tempo verlässt, während das Programm wartet, soll nicht festhängen.
    if (tempo !== "schritt") this.weiter();
  }

  /** Vor jeder Anweisung aufgerufen: merkt sich den Block und bremst auf Wunsch. */
  async block(id: string): Promise<void> {
    if (this.gestoppt) throw new SimGestoppt();
    this.aktiverBlock = id;
    if (this.tempo === "normal" || this.tempo === "schnell") return;
    this.blockBeobachter?.(id);
    if (this.tempo === "langsam") {
      await this.schlafe(BLOCK_PAUSE_MS);
      return;
    }
    const meinLauf = this.laufNummer;
    this.wartetAufSchritt = true;
    this.sofortGeaendert();
    await new Promise<void>((weiter) => { this.schrittTor = weiter; });
    // Erst prüfen, dann aufräumen: Ist der Lauf inzwischen ersetzt, gehören Tor und Wartezeichen
    // dem neuen Lauf. Räumte der alte vorher auf, bliebe der neue ohne „Weiter“ hängen.
    if (this.gestoppt || this.laufNummer !== meinLauf) throw new SimGestoppt();
    this.schrittTor = null;
    this.wartetAufSchritt = false;
    this.sofortGeaendert();
  }

  /** „Weiter“ im Schritt-Tempo. */
  weiter(): void {
    this.schrittTor?.();
  }

  // ---------- Eigene Funktionen ----------

  private aufrufTiefe = 0;

  /**
   * Beim Betreten einer Funktion: Eine Funktion, die sich endlos selbst ruft, soll nicht die Seite
   * blockieren. Auch ohne Schleife gibt es hier einen Atemzug, damit sich selbst eine sehr lange
   * Rechnung noch anhalten lässt.
   */
  async funktionStart(): Promise<void> {
    if (++this.aufrufTiefe > MAX_AUFRUFTIEFE) {
      throw new SimFehler("Eine Funktion ruft sich immer wieder selbst auf. Prüfe, ob sie irgendwann aufhört.");
    }
    await this.atme();
  }

  funktionEnde(): void {
    this.aufrufTiefe = Math.max(0, this.aufrufTiefe - 1);
  }

  // ---------- Variablen ----------

  private variablen: { name: string; typ: string; lies: () => unknown }[] = [];

  /** Das erzeugte Programm meldet seine Variablen an, damit der Simulator sie anzeigen kann. */
  beobachte(variablen: [string, string, () => unknown][]): void {
    this.variablen = variablen.map(([name, typ, lies]) => ({ name, typ, lies }));
  }

  /** Aktuelle Werte; noch nicht gesetzte Variablen zeigen „–“. */
  variablenStand(): VariablenAnzeige[] {
    return this.variablen.map(({ name, typ, lies }) => {
      let wert: unknown;
      try { wert = lies(); } catch { wert = undefined; }
      return zeigeVariable(name, typ, wert);
    });
  }

  // ---------- Start und Stopp ----------

  /** Setzt das Gerät auf den Einschaltzustand zurück. Sensoren bleiben. */
  zuruecksetzen(): void {
    this.matrix = LEER.map((zeile) => [...zeile]);
    this.anzeigeAn = true;
    this.rgb = [null, null, null];
    this.motoren = [
      { tempo: 0, richtung: 0 },
      { tempo: 0, richtung: 0 },
    ];
    this.servos = SERVO_PORTS.map(() => ({ ...SERVO_ANFANG }));
    for (const pin of this.pins) pin.ausgabe = null;
    this.klang = null;
    this.variablen = [];
    this.aktiverBlock = null;
    this.wartetAufSchritt = false;
    this.aufrufTiefe = 0;
    this.protokoll = [];
    this.gestenSpeicher.clear();
    this.funkWarteschlange = [];
    this.funkZwischenspeicher = null;
    this.gedruecktSeit = { a: this.taster.a, b: this.taster.b };
    this.gestoppt = false;
    this.laeuft = true;
    this.laufNummer++;
    this.letzterAtemzug = performance.now();
    this.sofortGeaendert();
  }

  anhalten(): void {
    this.gestoppt = true;
    this.laeuft = false;
    this.schrittTor?.();
    this.schrittTor = null;
    this.wartetAufSchritt = false;
    this.lautsprecher.aus();
    this.klang = null;
    window.clearTimeout(this.schlafTimer);
    // Ein wartendes schlafe() sofort aufwecken, damit es den Abbruch merkt,
    // statt erst nach seiner vollen Wartezeit.
    this.wecker?.();
    this.wecker = null;
    this.motoren = this.motoren.map(() => ({ tempo: 0, richtung: 0 }));
    // Ein Rundum-Servo stoppt sicher am neutralen Signal; ein Positionsservo
    // hält seinen letzten Winkel wie die echte Hardware.
    this.servos = this.servos.map((servo) =>
      servo.art === "drehen" ? { ...servo, tempo: 0 } : servo,
    );
    this.sofortGeaendert();
  }

  /** Meldet der Oberfläche, dass das Programm von selbst zu Ende ist. */
  fertig(): void {
    this.laeuft = false;
    this.gestoppt = true;
    this.lautsprecher.aus();
    this.klang = null;
    this.sofortGeaendert();
  }

  melde(zeile: string): void {
    this.protokoll = [...this.protokoll.slice(-199), zeile];
    this.geaendert();
  }

  // ---------- Zeit ----------

  /**
   * Nur für Tests: Mit 20 läuft jede Wartezeit (auch der Textlauf über die Matrix) zwanzigmal so schnell.
   * Im Unterricht bleibt es bei 1.
   */
  zeitfaktor = 1;

  /** Wartet — und bricht ab, sobald das Programm angehalten wird. */
  async schlafe(ms: number): Promise<void> {
    if (this.gestoppt) throw new SimGestoppt();
    // Wie sleep(int(ms)) auf dem Board: Ein Text muss eine ganze Zahl sein, „nan“ und fehlende Werte sind ein Fehler.
    const dauer = ganzeZahl(ms) / (this.zeitfaktor > 0 ? this.zeitfaktor : 1);
    if (!Number.isFinite(dauer) || dauer <= 0) {
      return this.atme();
    }
    const meinLauf = this.laufNummer;
    await new Promise<void>((fertig) => {
      this.wecker = fertig;
      this.schlafTimer = window.setTimeout(fertig, dauer);
    });
    this.wecker = null;
    this.letzterAtemzug = performance.now();
    if (this.gestoppt || this.laufNummer !== meinLauf) throw new SimGestoppt();
  }

  /**
   * Der Atemzug in jeder Schleife: Prüft den Abbruch und gibt dem Browser
   * ab und zu die Kontrolle zurück, damit die Seite bedienbar bleibt.
   */
  async atme(): Promise<void> {
    if (this.gestoppt) throw new SimGestoppt();
    const jetzt = performance.now();
    if (jetzt - this.letzterAtemzug < MAX_ARBEIT_AM_STUECK_MS) return;
    this.letzterAtemzug = jetzt;
    const meinLauf = this.laufNummer;
    await new Promise<void>((fertig) => {
      this.wecker = fertig;
      this.schlafTimer = window.setTimeout(fertig, 0);
    });
    this.wecker = null;
    if (this.gestoppt || this.laufNummer !== meinLauf) throw new SimGestoppt();
  }

  // ---------- Anzeige ----------

  private zeichne(bild: Bild): void {
    this.matrix = bild.map((zeile) => [...zeile]);
    this.geaendert();
  }

  zeigeBild(name: string): void {
    this.zeichne(BILDER[name] ?? LEER);
  }

  /** Zeigt ein selbst im 5×5-Block gezeichnetes Muster. */
  zeigeMuster(bild: Bild): void {
    this.zeichne(bild);
  }

  loeschen(): void {
    this.zeichne(LEER);
  }

  anzeigeSchalten(an: boolean): void {
    this.anzeigeAn = an;
    this.geaendert();
  }

  setzePunkt(x: number, y: number, helligkeit: number): void {
    // Wie display.set_pixel(int(x), int(y), …) auf dem Board: Ein Text aus einer Liste muss eine ganze Zahl sein.
    const sx = ganzeZahl(x);
    const sy = ganzeZahl(y);
    if (!(sx >= 0 && sx <= 4 && sy >= 0 && sy <= 4)) {
      throw new SimFehler(
        `Der Punkt ${sx}/${sy} liegt nicht auf der Matrix — X und Y gehen von 0 bis 4.`,
      );
    }
    this.matrix[sy][sx] = Math.max(0, Math.min(9, Math.trunc(helligkeit)));
    this.matrix = this.matrix.map((zeile) => [...zeile]);
    this.geaendert();
  }

  /** Lässt Text einmal von rechts nach links durchlaufen. */
  async laufschrift(text: string): Promise<void> {
    const band = [
      ...Array.from({ length: 5 }, () => [...LEERSPALTE]),
      ...textSpalten(text),
      ...Array.from({ length: 5 }, () => [...LEERSPALTE]),
    ];
    for (let start = 0; start <= band.length - 5; start++) {
      const fenster = band.slice(start, start + 5);
      this.matrix = [0, 1, 2, 3, 4].map((y) =>
        fenster.map((spalte) => spalte[y]),
      );
      this.geaendert();
      await this.schlafe(this.tempo === "schnell" ? SCROLL_MS / TEXT_SCHNELL : SCROLL_MS);
    }
  }

  /** Zahlen so ausgeben, wie Python es täte. */
  text(wert: unknown): string {
    if (typeof wert === "boolean") return wert ? "True" : "False";
    if (wert === null || wert === undefined) return "None";
    if (typeof wert === "number") return zahlAlsText(wert);
    // Listen so, wie Python sie schreibt: [1, 'a'].
    if (Array.isArray(wert)) return elementAlsText(wert);
    return String(wert);
  }

  readonly zahlAusText = zahlAusText;

  /** Die Werte einer Zählschleife, wie die Hilfsfunktion zaehle() auf dem Board. */
  *zaehle(von: unknown, bis: unknown, schritt: unknown = 1): Generator<number> {
    const start = this.ganz(von);
    const ende = this.ganz(bis);
    const weite = Math.abs(this.ganz(schritt)) || 1;
    if (start <= ende) for (let i = start; i <= ende; i += weite) yield i;
    else for (let i = start; i >= ende; i -= weite) yield i;
  }

  /** Woher der Zufall kommt (0 bis unter 1). Nur Tests ersetzen es, damit eine Zufallszahl vorhersagbar ist. */
  zufallsquelle: () => number = Math.random;

  /** „Ganzzahlige Zufallszahl zwischen a und b“ wie zufall() auf dem Board: int() auf beide Grenzen, vertauschte Grenzen sind erlaubt. */
  zufallszahl(von: unknown, bis: unknown): number {
    return zufallszahl(von, bis, this.zufallsquelle);
  }

  /** Ganze Zahl wie int() in Python: Nachkommastellen fallen weg, ein Text muss eine ganze Zahl sein. */
  ganz(wert: unknown): number {
    return ganzeZahl(wert);
  }

  readonly listeLesen = listeLesen;
  readonly listeSetzen = listeSetzen;
  readonly listeEntfernen = listeEntfernen;
  readonly listeLaenge = listeLaenge;
  readonly listeAnhaengen = listeAnhaengen;
  readonly listeIstLeer = listeIstLeer;
  readonly rechne = rechne;
  readonly vergleiche = vergleiche;
  readonly rest = rest;
  readonly runden = runden;

  /** Der Text für „zeige Text“: ein fehlender Wert oder eine Liste ist hier ein Fehler wie auf dem Board. */
  anzeigeText(wert: unknown): string {
    return anzeigeText(wert, (w) => this.text(w));
  }

  textTeile(teile: unknown[]): string {
    return teile.map((teil) => this.text(teil)).join("");
  }

  // ---------- Eingaben ----------

  taste(welche: "a" | "b" | "ab", modus: string): boolean {
    if (welche === "ab") {
      // Beide Tasten abfragen (kein Kurzschluss), damit „wurde gedrückt“ bei beiden verbraucht wird wie auf dem Board.
      const a = this.taste("a", modus);
      const b = this.taste("b", modus);
      return a && b;
    }
    if (modus === "is_pressed") return this.taster[welche];
    // was_pressed: einmal wahr, danach wieder falsch.
    const gedrueckt = this.gedruecktSeit[welche];
    this.gedruecktSeit[welche] = false;
    return gedrueckt;
  }

  pinBeruehrt(nummer: number): boolean {
    return this.pins[nummer]?.beruehrt ?? false;
  }

  logo(): boolean {
    return this.logoBeruehrt;
  }

  // ---------- Sensoren ----------

  achse(welche: "get_x" | "get_y" | "get_z"): number {
    const wert =
      welche === "get_x"
        ? this.beschleunigung.x
        : welche === "get_y"
          ? this.beschleunigung.y
          : this.beschleunigung.z;
    return Math.round(wert);
  }

  /**
   * Die Geste, die sich aus der Lage ergibt — genauso leitet das Board sie
   * aus den Beschleunigungswerten ab.
   */
  aktuelleGeste(): Geste {
    if (performance.now() < this.schuetteltBis) return "shake";
    const { x, y, z } = this.beschleunigung;
    if (Math.hypot(x, y, z) < 200) return "freefall";
    if (x < -700) return "left";
    if (x > 700) return "right";
    if (y < -700) return "up";
    if (y > 700) return "down";
    if (z < -700) return "face down";
    return "face up";
  }

  gesteWar(geste: Geste): boolean {
    const war = this.gestenSpeicher.has(geste);
    this.gestenSpeicher.delete(geste);
    return war;
  }

  kompass(): number {
    return Math.round(this.kompassWert);
  }

  temperatur(): number {
    return Math.round(this.temperaturWert);
  }

  lichtstaerke(): number {
    // Die Matrix ist beim echten Calliope zugleich Lichtsensor. Leuchtende
    // Punkte stören die Messung; ausgeschaltet liefert sie den Umgebungswert.
    const leuchtlast = this.anzeigeAn
      ? this.matrix.flat().reduce((summe, punkt) => summe + punkt, 0) / (25 * 9)
      : 0;
    return Math.round(Math.max(0, this.licht * (1 - leuchtlast * 0.42)));
  }

  schallpegel(): number {
    return Math.round(this.lautstaerke);
  }

  /**
   * Der SCD40 braucht den linken I²C-Anschluss A0. Ist er im Simulator
   * nicht eingesteckt, liefern die Blöcke wie ein nicht antwortender Sensor
   * den Startwert 0 statt erfundener Messwerte.
   */
  scd40(wert: "co2" | "temperatur" | "luftfeuchtigkeit"): number {
    if (this.groveA0 !== "scd40") return 0;
    if (wert === "co2") return Math.round(this.scd40Co2);
    if (wert === "temperatur") return Math.round(this.scd40Temperatur * 10) / 10;
    return Math.round(this.scd40Luftfeuchtigkeit * 10) / 10;
  }

  bodenfeuchte(): number {
    return this.groveA1 === "bodenfeuchte"
      ? Math.round(this.bodenfeuchteWert)
      : 0;
  }

  ultraschallAbstand(): number {
    return this.groveA1 === "ultraschall"
      ? Math.round(this.ultraschallAbstandWert)
      : 0;
  }

  // ---------- Funk ----------

  funkGruppe(gruppe: number): void {
    const neu = Math.max(0, Math.min(255, ganzeZahl(gruppe)));
    this.funkGruppeWert = neu;
    this.melde(`⌁ Funkgruppe ${neu}`);
    this.geaendert();
  }

  funkSenden(nachricht: unknown): void {
    const text = funkText(nachricht);
    const partner = this.funknetz.senden(this, this.funkGruppeWert, text);
    this.melde(`↗ Funk · Gruppe ${this.funkGruppeWert}: ${text}${partner ? "" : " (kein Partner)"}`);
  }

  /** Wird vom Funknetz oder dem sichtbaren Testpartner aufgerufen. */
  funkEmpfangen(gruppe: number, nachricht: string): void {
    if (gruppe !== this.funkGruppeWert) return;
    this.funkWarteschlange = [...this.funkWarteschlange.slice(-19), nachricht];
    this.melde(`↙ Funk · Gruppe ${gruppe}: ${nachricht}`);
  }

  funkNachrichtVorhanden(): boolean {
    if (this.funkZwischenspeicher === null) {
      this.funkZwischenspeicher = this.funkWarteschlange.shift() ?? null;
    }
    return this.funkZwischenspeicher !== null;
  }

  funkNachrichtLesen(): string {
    this.funkNachrichtVorhanden();
    const nachricht = this.funkZwischenspeicher ?? "";
    this.funkZwischenspeicher = null;
    return nachricht;
  }

  // ---------- Ton ----------

  async melodie(name: string): Promise<void> {
    const eintrag = MELODIEN[name];
    if (!eintrag) return;
    this.klang = `Melodie ${name}${eintrag.genau ? "" : " (angedeutet)"}`;
    this.melde(`♪ Melodie: ${name}`);
    this.geaendert();
    try {
      for (const note of noten(eintrag.noten)) {
        if (note.hz > 0) this.lautsprecher.an(note.hz);
        else this.lautsprecher.aus();
        await this.schlafe(note.takte * TAKT_MS);
      }
    } finally {
      this.lautsprecher.aus();
      this.klang = null;
      this.geaendert();
    }
  }

  async ton(hz: number, ms: number): Promise<void> {
    // Wie music.pitch(int(hz), int(ms)): Beide Werte werden geprüft, bevor der Ton beginnt.
    const frequenz = ganzeZahl(hz);
    const dauer = ganzeZahl(ms);
    this.klang = `${frequenz} Hz`;
    this.geaendert();
    try {
      this.lautsprecher.an(frequenz);
      await this.schlafe(dauer);
    } finally {
      this.lautsprecher.aus();
      this.klang = null;
      this.geaendert();
    }
  }

  async geraeusch(name: string): Promise<void> {
    const klang = GERAEUSCHE[name];
    if (!klang) return;
    this.klang = `Geräusch ${name} (angedeutet)`;
    this.melde(`♪ Geräusch: ${name}`);
    this.geaendert();
    try {
      this.lautsprecher.geraeusch(klang);
      await this.schlafe(klang.ms);
    } finally {
      this.lautsprecher.aus();
      this.klang = null;
      this.geaendert();
    }
  }

  async sprich(text: string): Promise<void> {
    const gesagt = this.text(text);
    this.klang = `„${gesagt}"`;
    this.melde(`🗣 ${gesagt}`);
    this.geaendert();
    // Die Stimme des Browsers ist nicht die Roboterstimme des Boards —
    // aber sie sagt dasselbe, und darum geht es beim Ausprobieren.
    let dauer = Math.max(600, gesagt.length * 90);
    try {
      if (!this.lautsprecher.stumm && "speechSynthesis" in window) {
        const spruch = new SpeechSynthesisUtterance(gesagt);
        spruch.lang = "de-DE";
        spruch.rate = 1.05;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(spruch);
        dauer = Math.max(dauer, 400);
      }
      await this.schlafe(dauer);
    } finally {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      this.klang = null;
      this.geaendert();
    }
  }

  // ---------- Bunte LEDs ----------

  /** Eine Farbe: ein Tripel aus drei Zahlen von 0 bis 255 oder #rrggbb aus dem Farbwähler. Alles andere ist auf dem Board ein Fehler. */
  private alsFarbe(wert: unknown): string {
    if (Array.isArray(wert) && wert.length === 3) {
      const rgb = wert.map((teil) => (typeof teil === "number" ? Math.round(teil) : Number.NaN));
      if (rgb.every((teil) => Number.isInteger(teil) && teil >= 0 && teil <= 255)) {
        return `#${rgb.map((teil) => teil.toString(16).padStart(2, "0")).join("")}`;
      }
    }
    if (typeof wert === "string" && /^#[0-9a-f]{6}$/i.test(wert.trim())) return wert.trim().toLowerCase();
    if (wert === undefined || wert === null) throw new SimFehler("Eine Variable hat noch keinen Wert. Gib ihr zuerst einen Wert.");
    throw new SimFehler("Hier wird eine Farbe gebraucht: Wähle sie im Farbfeld oder mische sie aus Rot, Grün und Blau.");
  }

  rgbEine(nummer: number, farbe: unknown): void {
    this.rgb = this.rgb.map((alt, i) =>
      i === Number(nummer) ? this.alsFarbe(farbe) : alt,
    );
    this.geaendert();
  }

  rgbAlle(farbe: unknown): void {
    const wert = this.alsFarbe(farbe);
    this.rgb = [wert, wert, wert];
    this.geaendert();
  }

  rgbAus(): void {
    this.rgb = [null, null, null];
    this.geaendert();
  }

  // ---------- Motoren ----------

  motor(welcher: "M0" | "M1", richtung: number, tempo: number): void {
    const index = welcher === "M0" ? 0 : 1;
    const begrenzt = Math.max(0, Math.min(100, Math.round(Number(tempo))));
    this.motoren = this.motoren.map((alt, i) =>
      i === index ? { tempo: begrenzt, richtung: Number(richtung) } : alt,
    );
    this.geaendert();
  }

  motorStopp(welcher: "M0" | "M1" | "BEIDE"): void {
    this.motoren = this.motoren.map((alt, i) =>
      welcher === "BEIDE" || (welcher === "M0" ? i === 0 : i === 1)
        ? { ...alt, tempo: 0 }
        : alt,
    );
    this.geaendert();
  }

  // ---------- ServoBoard ----------

  private servoIndex(anschluss: number): number {
    const port = Math.trunc(Number(anschluss)) as (typeof SERVO_PORTS)[number];
    const index = SERVO_PORTS.indexOf(port);
    if (index < 0) throw new SimFehler(`C${anschluss} ist kein ServoBoard-Anschluss.`);
    return index;
  }

  servoWinkel(anschluss: number, winkel: number): void {
    const index = this.servoIndex(anschluss);
    const begrenzt = Math.max(0, Math.min(180, ganzeZahl(winkel)));
    this.servos = this.servos.map((servo, i) =>
      i === index ? { ...servo, winkel: begrenzt, tempo: 0, art: "winkel" } : servo,
    );
    this.geaendert();
  }

  servoDrehen(anschluss: number, richtung: number, tempo: number): void {
    const index = this.servoIndex(anschluss);
    const begrenzt = Math.max(0, Math.min(100, Math.round(Number(tempo))));
    this.servos = this.servos.map((servo, i) =>
      i === index
        ? { ...servo, tempo: begrenzt, richtung: Number(richtung) >= 0 ? 1 : -1, art: "drehen" }
        : servo,
    );
    this.geaendert();
  }

  servoStopp(anschluss: number): void {
    const index = this.servoIndex(anschluss);
    this.servos = this.servos.map((servo, i) =>
      i === index ? { ...servo, tempo: 0, art: "drehen" } : servo,
    );
    this.geaendert();
  }

  // ---------- Pins ----------

  pinLiesDigital(nummer: number): number {
    return this.pins[nummer]?.beruehrt ? 1 : 0;
  }

  pinLiesAnalog(): number {
    return Math.round(this.pinEingang);
  }

  pinSchreibeDigital(nummer: number, wert: number): void {
    this.pins[nummer].ausgabe = Number(wert) ? 1023 : 0;
    this.pins = [...this.pins];
    this.geaendert();
  }

  pinSchreibeAnalog(nummer: number, wert: number): void {
    const zahl = ganzeZahl(wert);
    if (!(zahl >= 0 && zahl <= 1023)) {
      throw new SimFehler(
        `${zahl} ist als Pin-Wert nicht erlaubt — er muss zwischen 0 und 1023 liegen.`,
      );
    }
    this.pins[nummer].ausgabe = zahl;
    this.pins = [...this.pins];
    this.geaendert();
  }

  // ---------- Bedienung durch die Oberfläche ----------

  /** Beide Tasten zugleich: der Knopf „A+B“ im Bild. */
  beideTasterDruecken(gedrueckt: boolean): void {
    this.tasterDruecken("a", gedrueckt);
    this.tasterDruecken("b", gedrueckt);
  }

  tasterDruecken(welche: "a" | "b", gedrueckt: boolean): void {
    this.taster[welche] = gedrueckt;
    if (gedrueckt) this.gedruecktSeit[welche] = true;
    this.sofortGeaendert();
  }

  padBeruehren(nummer: number, beruehrt: boolean): void {
    this.pins[nummer].beruehrt = beruehrt;
    this.pins = [...this.pins];
    this.sofortGeaendert();
  }

  logoBeruehren(beruehrt: boolean): void {
    this.logoBeruehrt = beruehrt;
    this.sofortGeaendert();
  }

  schuetteln(): void {
    this.schuetteltBis = performance.now() + 400;
    this.gestenSpeicher.add("shake");
    this.sofortGeaendert();
  }

  /** Neue Lage; die passende Geste wird daraus abgeleitet und gemerkt. */
  lageSetzen(x: number, y: number, z: number): void {
    const vorher = this.aktuelleGeste();
    this.beschleunigung = { x, y, z };
    const nachher = this.aktuelleGeste();
    if (nachher !== vorher) this.gestenSpeicher.add(nachher);
    this.sofortGeaendert();
  }

  reglerSetzen(
    feld:
      | "licht"
      | "temperaturWert"
      | "lautstaerke"
      | "kompassWert"
      | "pinEingang"
      | "scd40Co2"
      | "scd40Temperatur"
      | "scd40Luftfeuchtigkeit"
      | "bodenfeuchteWert"
      | "ultraschallAbstandWert",
    wert: number,
  ): void {
    this[feld] = wert;
    this.sofortGeaendert();
  }

  anschlussSetzen(anschluss: "a0", sensor: GroveA0Sensor): void;
  anschlussSetzen(anschluss: "a1", sensor: GroveA1Sensor): void;
  anschlussSetzen(
    anschluss: "a0" | "a1",
    sensor: GroveA0Sensor | GroveA1Sensor,
  ): void {
    if (anschluss === "a0") this.groveA0 = sensor as GroveA0Sensor;
    else this.groveA1 = sensor as GroveA1Sensor;
    this.sofortGeaendert();
  }
}
