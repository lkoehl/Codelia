// Verbindung zum Calliope mini 3 über WebUSB.
//
// Der mini 3 meldet sich als DAPLink-Gerät (VID 0x0D28, PID 0x0204 — dieselbe
// Kennung wie der micro:bit v2, geprüft gegen calliope-edu/CalliopeWebUSBFlasher).
// Über dieselbe Verbindung laufen beide Richtungen: die .hex zum Board und die
// serielle Ausgabe zurück. Deshalb ist nur eine einzige Geräteerlaubnis nötig.
//
// Wichtig: WebUSB gibt es nur in Chrome und Edge. Safari — und damit jeder
// Browser auf dem iPad — kann das nicht und wird es absehbar nicht können.
// Dort bleibt der Download-Weg, siehe docs/PLAN.md.
import { DAPLink, WebUSB } from "dapjs";
import { TREIBER_MODULE } from "../hex/treiber";
import { HEX_SYMBOL } from "./bezeichnungen";
// Nur der Typ: zur Laufzeit zieht calliope.ts die Nachbildung nicht mit.
import type { DapLinkTeil } from "./fakeBoard";
import { MESSUNGEN, leseMessung, type BoardProbe, type Messung } from "./boardProbe";
import { Protokoll } from "./protokoll";
import {
  AUSFUEHREN,
  dateiSchreibProgramm,
  inHaeppchen,
  ROH_AUS,
  ROH_EIN,
  UNTERBRECHEN,
  zerlegeAntwort,
} from "./repl";

/** Calliope mini 3 im DAPLink-Modus. */
const USB_FILTER: USBDeviceFilter = { vendorId: 0x0d28, productId: 0x0204 };

/** MicroPython meldet sich auf der seriellen Schnittstelle mit 115200 Baud. */
const BAUDRATE = 115200;

/**
 * Frist für jeden Schreibzugriff auf das Board. Ein Zugriff dauert Millisekunden; hängt er, steht die
 * USB-Verbindung — dann hilft nur Abziehen. Ohne Frist bliebe „Überträgt …“ bis zum Neuladen stehen.
 */
const SCHREIBFRIST_MS = 5000;
/** Frist für das Trennen: dapjs' disconnect() wartet sonst bei einem hängenden Gerät ewig. */
const TRENNFRIST_MS = 3000;
/** So lange wartet die App nach Strg-B auf die Eingabeaufforderung, bevor sie ohne weitermacht. */
const EINGABEAUFFORDERUNG_FRIST_MS = 1500;
/** Die Eingabeaufforderung der normalen REPL — das letzte, was MicroPython nach Strg-B schreibt. */
const EINGABEAUFFORDERUNG = ">>> ";
/** Meldung, mit der ein Lauf endet, dessen Verbindung inzwischen beendet oder durch eine neue ersetzt wurde. */
const VERBINDUNG_GETRENNT = "Die Verbindung wurde getrennt";
/** Antwort auf „Übertragen“, solange eine Übertragung oder die Probe läuft. */
const BESCHAEFTIGT = "Der Calliope mini ist gerade beschäftigt. Versuche es gleich noch einmal.";

/**
 * dapjs setzt auf seine USB-Lesezugriffe kein Zeitlimit. Antwortet das Board
 * auf einen Befehl nicht — etwa weil diese DAPLink-Fassung ihn nicht kennt —,
 * wartet der Aufruf unbegrenzt: kein Fehler, kein Abbruch, die Oberfläche
 * hängt für immer an „Verbinde …". Deshalb bekommt jeder Schritt hier eine
 * eigene Frist.
 */
function mitZeitlimit<T>(
  aufgabe: Promise<T>,
  ms: number,
  schritt: string,
): Promise<T> {
  return new Promise<T>((erfuellen, ablehnen) => {
    const uhr = setTimeout(
      () => ablehnen(new Zeitueberschreitung(schritt)),
      ms,
    );
    aufgabe.then(
      (wert) => {
        clearTimeout(uhr);
        erfuellen(wert);
      },
      (fehler) => {
        clearTimeout(uhr);
        ablehnen(fehler);
      },
    );
  });
}

/**
 * Ein Zugriff auf das Board ist nicht zurückgekehrt. Anders als eine REPL, die nur schweigt, heißt das:
 * Die USB-Verbindung selbst hängt. Ein Rückfall aufs Flashen hätte dann nichts verändert, nur noch länger gewartet.
 */
class Zeitueberschreitung extends Error {
  constructor(schritt: string) {
    super(`Zeitüberschreitung bei: ${schritt}`);
  }
}

function warte(ms: number): Promise<void> {
  return new Promise((fertig) => setTimeout(fertig, ms));
}

/** Protokoll für die Fehlersuche — in der Browser-Konsole sichtbar. Die Verbindung führt außerdem Buch (Protokoll). */
function protokoll(...teile: unknown[]): void {
  console.info("[codelia]", ...teile);
}

/** Wie viele Bytes der Text auf dem Board belegt (UTF-8). */
function groessenVon(dateien: Record<string, string>): Record<string, number> {
  const kodierer = new TextEncoder();
  return Object.fromEntries(Object.entries(dateien).map(([name, inhalt]) => [name, kodierer.encode(inhalt).length]));
}

/**
 * Listet die USB-Schnittstellen des Boards auf.
 *
 * dapjs sucht sich die erste Schnittstelle der Klasse 0xFF und spricht darüber.
 * DAPLink bietet aber je nach Fassung mehrere davon an; erwischt dapjs die
 * falsche, gehen alle Befehle ins Leere und der Aufruf wartet ewig. Diese
 * Ausgabe zeigt, welche zur Auswahl standen.
 */
function beschreibeSchnittstellen(geraet: USBDevice, protokoll: (...teile: unknown[]) => void): void {
  try {
    for (const konfiguration of geraet.configurations) {
      for (const schnittstelle of konfiguration.interfaces) {
        for (const variante of schnittstelle.alternates) {
          protokoll(
            `Schnittstelle ${schnittstelle.interfaceNumber}:`,
            `Klasse 0x${variante.interfaceClass.toString(16).padStart(2, "0")}`,
            `Unterklasse 0x${variante.interfaceSubclass.toString(16).padStart(2, "0")}`,
            `Protokoll 0x${variante.interfaceProtocol.toString(16).padStart(2, "0")}`,
            `Endpunkte: ${variante.endpoints.length}`,
            variante.interfaceName ? `(${variante.interfaceName})` : "",
          );
        }
      }
    }
  } catch (fehler) {
    protokoll("Schnittstellen nicht lesbar:", fehler);
  }
}

/**
 * Eine Übertragung oder Probe: das Board, mit dem sie begann, und die Sitzung, in der das war. Endet die Sitzung
 * (Abziehen, Trennen, neues Verbinden), gilt der Lauf nicht mehr und rührt nichts mehr an — weder das Board
 * noch die Felder der Verbindung (siehe CalliopeVerbindung.sitzung).
 */
interface Lauf {
  link: DapLinkTeil;
  sitzung: number;
}

/** Welcher Weg für die Übertragung genutzt wurde — false heißt: gescheitert. */
export type Uebertragungsweg = "schnell" | "vollstaendig" | false;

export type Verbindungsstatus =
  | "nicht-unterstuetzt"
  | "getrennt"
  | "verbindet"
  | "verbunden"
  | "uebertraegt";

export function webUsbUnterstuetzt(): boolean {
  // Bewusst der Wert und nicht nur "usb" in navigator: manche Umgebungen
  // legen die Eigenschaft an, ohne sie zu füllen.
  return typeof navigator !== "undefined" && Boolean(navigator.usb);
}

export interface CalliopeCallbacks {
  onStatus(status: Verbindungsstatus): void;
  /** Fortschritt der Übertragung zwischen 0 und 1. */
  onFortschritt(anteil: number): void;
  /** Neue Zeichen von der seriellen Schnittstelle des Boards. */
  onSeriell(text: string): void;
  /** Die Verbindung steht, aber das Mitlesen klappt mit diesem Board nicht. */
  onSeriellNichtVerfuegbar(): void;
  onFehler(meldung: string): void;
}

/**
 * Austauschbare Teile, damit sich die Übertragung ohne Gerät prüfen lässt
 * (scripts/boardcheck.mjs, ?fakeboard in der Adresse — beides über src/device/fakeBoard.ts).
 * Ohne Angabe spricht CalliopeVerbindung wie bisher über navigator.usb und dapjs mit dem Board.
 */
export interface CalliopeEinstellungen {
  /** Ersetzt navigator.usb.requestDevice(): fragt nach dem Gerät. */
  fordereGeraet?: (optionen: USBDeviceRequestOptions) => Promise<USBDevice>;
  /** Ersetzt new DAPLink(new WebUSB(geraet)): baut die Verbindung zum gewählten Gerät. */
  erzeugeLink?: (geraet: USBDevice) => DapLinkTeil;
  /**
   * Ersetzt das „disconnect“-Ereignis von navigator.usb: meldet den Beobachter an und
   * gibt eine Funktion zurück, die ihn wieder abmeldet.
   */
  beobachteAbziehen?: (beobachter: (geraet: USBDevice) => void) => () => void;
  /** Frist je Schreibzugriff auf das Board in Millisekunden (Vorgabe 5000); die Prüfungen kürzen sie. */
  schreibfristMs?: number;
  /** Frist für das Trennen in Millisekunden (Vorgabe 3000). */
  trennfristMs?: number;
}

export class CalliopeVerbindung {
  private geraet: USBDevice | null = null;
  private link: DapLinkTeil | null = null;
  private seriellLaeuft = false;
  /**
   * Während einer REPL-Sitzung wandert die serielle Ausgabe hierher statt ins
   * Konsolenfenster — der Nutzer soll das Protokollgeplapper nicht sehen.
   */
  private replPuffer: string | null = null;
  /**
   * Hat der schnelle Weg nicht funktioniert (die REPL schweigt, das Board meldet einen Fehler), wird er nicht
   * erneut versucht — sonst kostet jede Übertragung erst wieder die Wartezeit auf eine REPL, die nicht antwortet.
   * Das gilt bis zum nächsten gelungenen Vollflash: Danach läuft sicher unsere Firmware, und der schnelle Weg
   * darf wieder zeigen, was er kann — aber nur, solange das nicht schon zweimal in Folge schiefging (replFehlschlaege).
   * Neues Verbinden löscht den Merker ebenfalls.
   */
  private replUnbrauchbar = false;
  /**
   * Wie oft der schnelle Weg in Folge gescheitert ist, ohne dass dazwischen einer gelang — gleich aus welchem Grund: Zwei
   * verschiedene einmalige Fehler hintereinander (erst fremde Firmware, dann ein volles Dateisystem) zählen zusammen.
   * Ein hängender USB-Zugriff zählt nicht, er hat mit der REPL nichts zu tun. Schweigt die REPL auch auf
   * unserer eigenen Firmware (etwa weil die Baudrate das Flashen nicht überlebt), löschte jeder Vollflash den Merker,
   * und jede Übertragung kostete die Wartezeit auf die REPL zusätzlich zum Flashen. Ab dem zweiten Fehlschlag in Folge
   * bleibt der Merker deshalb nach dem Vollflash stehen. Ein gelungener Weg über die REPL und neues Verbinden setzen
   * den Zähler zurück; ein einzelner Fehler (volles Dateisystem) sperrt also weiterhin nichts auf Dauer.
   */
  private replFehlschlaege = 0;
  /** Läuft gerade eine Übertragung (oder die Probe)? Dann wird jede weitere abgewiesen. */
  private uebertragungLaeuft = false;
  /**
   * Zählt die Sitzungen: Sie steigt bei jedem Verbinden, Abziehen und Trennen. Eine Übertragung oder Probe merkt
   * sich ihre Nummer. Ohne das lebt ein Lauf, dessen Kabel gezogen wurde, bis zu acht Sekunden weiter — und
   * setzte nach dem Neuverbinden den Merker der NEUEN Verbindung oder flashte das alte Programm auf das neue Board.
   */
  private sitzung = 0;
  /** Die letzten Zeilen von Verbinden, Übertragen und Probe — für den Bericht im Gerätecheck. */
  private readonly zeilen = new Protokoll();
  /** Was die letzte gelungene Übertragung auf das Board gelegt hat (Dateiname → Bytes); die Probe vergleicht damit. */
  private letzteDateien: Record<string, number> = {};
  private callbacks: CalliopeCallbacks;
  private einstellungen: CalliopeEinstellungen;
  /** Meldet den Beobachter für „abgezogen“ ab — nur gesetzt, wenn er eingesetzt wurde. */
  private abmelden: (() => void) | null = null;

  constructor(callbacks: CalliopeCallbacks, einstellungen: CalliopeEinstellungen = {}) {
    this.callbacks = callbacks;
    this.einstellungen = einstellungen;
    if (einstellungen.beobachteAbziehen) {
      this.abmelden = einstellungen.beobachteAbziehen((geraet) => this.beiAbziehen({ device: geraet }));
    } else if (webUsbUnterstuetzt()) {
      navigator.usb.addEventListener("disconnect", this.beiAbziehen);
    }
  }

  /** Schreibt in die Konsole und ins Gedächtnis dieser Verbindung. */
  private log(...teile: unknown[]): void {
    protokoll(...teile);
    this.zeilen.schreibe(...teile);
  }

  /** Die letzten Zeilen des Protokolls, älteste zuerst. */
  uebertragungsprotokoll(): string[] {
    return this.zeilen.zeilen();
  }

  /** Läuft dieser Lauf noch in der Sitzung, in der er begann? */
  private gilt(lauf: Lauf): boolean {
    return this.sitzung === lauf.sitzung;
  }

  /**
   * Beendet die Sitzung: Läufe der alten Sitzung hören auf (gilt() wird falsch), die Sperre gehört niemandem mehr —
   * sonst würde der Klick nach dem Neuverbinden stumm abgewiesen — und der Mitschnitt endet.
   */
  private beendeSitzung(): void {
    this.sitzung++;
    this.uebertragungLaeuft = false;
    this.replPuffer = null;
  }

  /** Beginnt einen frischen Mitschnitt (oder beendet ihn mit null) — aber nur, solange der Lauf noch gilt. */
  private setzePuffer(lauf: Lauf, wert: string | null): void {
    if (this.gilt(lauf)) this.replPuffer = wert;
  }

  /** WebUSB gilt auch als vorhanden, wenn jemand den Auswahldialog ersetzt hat. */
  private usbVorhanden(): boolean {
    return this.einstellungen.fordereGeraet !== undefined || webUsbUnterstuetzt();
  }

  /** Räumt Ereignis-Abonnements ab — beim Verlassen der Seite aufrufen. */
  aufraeumen(): void {
    if (this.abmelden) {
      this.abmelden();
      this.abmelden = null;
    } else if (webUsbUnterstuetzt()) {
      navigator.usb.removeEventListener("disconnect", this.beiAbziehen);
    }
    void this.trennen();
  }

  private beiAbziehen = (event: { device: USBDevice }): void => {
    if (event.device !== this.geraet) return;
    this.link = null;
    this.geraet = null;
    this.seriellLaeuft = false;
    this.beendeSitzung();
    this.callbacks.onStatus("getrennt");
    this.callbacks.onFehler(
      "Der Calliope mini wurde abgezogen. Steck ihn wieder an und verbinde neu.",
    );
  };

  /**
   * Fragt den Nutzer nach einem Gerät und baut die Verbindung auf.
   * Bricht der Nutzer den Auswahldialog ab, passiert bewusst nichts —
   * das ist kein Fehler, sondern eine Entscheidung. Jede andere Ablehnung wird gemeldet.
   */
  async verbinden(): Promise<boolean> {
    if (!this.usbVorhanden()) {
      this.callbacks.onStatus("nicht-unterstuetzt");
      return false;
    }
    this.callbacks.onStatus("verbindet");
    try {
      const anfrage = { filters: [USB_FILTER] };
      this.geraet = this.einstellungen.fordereGeraet
        ? await this.einstellungen.fordereGeraet(anfrage)
        : await navigator.usb.requestDevice(anfrage);
    } catch (fehler) {
      this.callbacks.onStatus("getrennt");
      // Abbruch im Auswahldialog oder kein passendes Gerät angeschlossen: eine Entscheidung, kein Fehler.
      // Alles andere (etwa eine Sperre durch die Verwaltung) muss man erfahren, sonst tut der Klick scheinbar nichts.
      if (fehlerName(fehler) === "NotFoundError") {
        this.log("Auswahl abgebrochen oder kein Gerät gefunden");
      } else {
        this.log("Gerät wählen fehlgeschlagen:", fehler);
        this.callbacks.onFehler(uebersetzeFehler(fehler));
      }
      return false;
    }

    this.log("Gerät gewählt:", this.geraet.productName ?? "(ohne Namen)");
    beschreibeSchnittstellen(this.geraet, (...teile) => this.log(...teile));

    const link: DapLinkTeil = this.einstellungen.erzeugeLink
      ? this.einstellungen.erzeugeLink(this.geraet)
      : new DAPLink(new WebUSB(this.geraet));
    link.on(DAPLink.EVENT_PROGRESS, (anteil: number) => {
      this.callbacks.onFortschritt(anteil);
    });
    link.on(DAPLink.EVENT_SERIAL_DATA, (text: string) => {
      if (this.replPuffer !== null) this.replPuffer += text;
      else this.callbacks.onSeriell(text);
    });

    // Schritt 1: die eigentliche Verbindung. Ohne sie geht gar nichts.
    try {
      this.log("verbinde …");
      await mitZeitlimit(link.connect(), 10000, "Verbinden mit dem Board");
      this.log("verbunden");
    } catch (fehler) {
      this.log("Verbinden fehlgeschlagen:", fehler);
      // Das Gerät aufräumen, sonst hängt es halb geöffnet und der nächste
      // Versuch scheitert schon am Öffnen. Nach einer Zeitüberschreitung läuft
      // der ursprüngliche Aufruf im Hintergrund weiter — mehr als der Versuch
      // ist hier nicht möglich.
      try {
        await this.geraet.close();
      } catch {
        /* Schon zu, oder nie richtig offen gewesen. */
      }
      this.geraet = null;
      this.callbacks.onStatus("getrennt");
      this.callbacks.onFehler(uebersetzeFehler(fehler));
      return false;
    }

    this.beendeSitzung();
    this.link = link;
    this.replUnbrauchbar = false;
    this.replFehlschlaege = 0;
    // Neue Sitzung: Was auf dem Board liegt, weiß niemand, bis wieder übertragen wurde.
    this.letzteDateien = {};
    this.callbacks.onStatus("verbunden");

    // Schritt 2: die serielle Konsole. Bewusst NACH dem Statuswechsel und
    // bewusst folgenlos, wenn sie scheitert — Übertragen ist die Hauptsache,
    // das Mitlesen die Zugabe. Nicht jede DAPLink-Fassung beherrscht die
    // seriellen Befehle; früher hat genau das den ganzen Verbindungsaufbau
    // aufgehängt.
    void this.serielleKonsoleStarten();
    return true;
  }

  private async serielleKonsoleStarten(): Promise<void> {
    const link = this.link;
    if (!link) return;
    try {
      await mitZeitlimit(
        link.setSerialBaudrate(BAUDRATE),
        3000,
        "Baudrate setzen",
      );
      this.starteMitlesen(link);
      this.seriellLaeuft = true;
      this.log("serielle Konsole läuft");
    } catch (fehler) {
      this.seriellLaeuft = false;
      this.log("serielle Konsole nicht verfügbar:", fehler);
      this.callbacks.onSeriellNichtVerfuegbar();
    }
  }

  /**
   * Startet die Abfrageschleife für die serielle Ausgabe.
   *
   * Bewusst ohne await: startSerialRead() ist in dapjs eine Endlosschleife, die
   * pollt, schläft und weiterpollt — sie kehrt erst zurück, wenn
   * stopSerialRead() gerufen wird. Ein await darauf wird also nie erfüllt.
   * Genau daran hing hier lange alles: Der Verbindungsaufbau blieb stehen, und
   * nachdem er ein Zeitlimit bekam, galt die Konsole fälschlich als nicht
   * verfügbar — womit auch der schnelle Weg über die REPL nie versucht wurde.
   */
  private starteMitlesen(link: DapLinkTeil): void {
    void link.startSerialRead(50).catch((fehler: unknown) => {
      // Die Schleife ist abgebrochen — ab jetzt kommt nichts mehr.
      if (this.link !== link) return;
      this.seriellLaeuft = false;
      this.log("Mitlesen abgebrochen:", fehler);
      this.callbacks.onSeriellNichtVerfuegbar();
    });
  }

  get istVerbunden(): boolean {
    return this.link !== null;
  }

  /**
   * Überträgt eine fertige .hex auf das Board. Die serielle Mitlesung wird
   * währenddessen angehalten — beides gleichzeitig verträgt die Verbindung nicht.
   */
  /**
   * Bringt das Programm auf das Board.
   *
   * Zwei Wege, in dieser Reihenfolge:
   *
   *  1. Über die serielle REPL nur main.py schreiben. Ein paar hundert Bytes,
   *     ein Sekundenbruchteil. Setzt voraus, dass auf dem Board schon unsere
   *     MicroPython-Firmware läuft und das Mitlesen funktioniert.
   *  2. Die komplette .hex flashen. Rund 1,2 MB, etwa zehn Sekunden. Nötig
   *     beim ersten Mal und immer dann, wenn Weg 1 nicht antwortet.
   *
   * Zwischen zwei Programmen ändern sich gemessen rund 260 Bytes von 1,2 MB.
   * Deshalb lohnt der Umweg über die REPL so deutlich.
   */
  async uebertragen(hex: string, dateien: Record<string, string>): Promise<Uebertragungsweg> {
    // Zwei Übertragungen zugleich teilen sich Mitschnitt und rohe REPL und stören sich: Die zweite wartet nicht, sie entfällt.
    // Der Doppelklick auf „Übertragen“ erreicht diese Stelle nicht (useUebertragung.ts fängt ihn vorher ab); hier landet, wer
    // während der Probe oder einer fremden Übertragung klickt, und der soll nicht vor einer stummen Oberfläche sitzen.
    const link = this.link;
    if (!link) return false;
    if (this.uebertragungLaeuft) {
      this.log("Übertragung abgewiesen: Es läuft schon eine Übertragung oder die Probe");
      this.callbacks.onFehler(BESCHAEFTIGT);
      return false;
    }
    const lauf: Lauf = { link, sitzung: this.sitzung };
    this.uebertragungLaeuft = true;
    try {
      return await this.uebertragenOhneSperre(lauf, hex, dateien);
    } finally {
      // Nur die eigene Sperre lösen: Gehört sie inzwischen einer neuen Sitzung, bleibt sie dort.
      if (this.gilt(lauf)) this.uebertragungLaeuft = false;
    }
  }

  private async uebertragenOhneSperre(lauf: Lauf, hex: string, dateien: Record<string, string>): Promise<Uebertragungsweg> {
    this.callbacks.onStatus("uebertraegt");
    this.callbacks.onFortschritt(0);
    // Bis zum Ende ist unklar, was auf dem Board liegt; nur eine gelungene Übertragung setzt es wieder.
    this.letzteDateien = {};
    const start = Date.now();
    const groessen = groessenVon(dateien);
    this.log(
      "Übertragung beginnt:",
      Object.entries(groessen).map(([name, bytes]) => `${name} ${bytes} Bytes`).join(", ") || "(keine Dateien)",
      `· .hex ${hex.length} Zeichen`,
    );

    if (this.seriellLaeuft && !this.replUnbrauchbar) {
      try {
        await this.ueberRepl(lauf, dateien);
        // Das Kabel kann gerade nach dem letzten Zugriff gezogen worden sein.
        if (!this.gilt(lauf)) return false;
        this.log("über die REPL übertragen");
        this.log("Dauer:", Date.now() - start, "ms");
        this.replFehlschlaege = 0;
        this.letzteDateien = groessen;
        this.callbacks.onFortschritt(1);
        this.callbacks.onStatus("verbunden");
        return "schnell";
      } catch (fehler) {
        // Abgezogen oder getrennt: Es gibt nichts mehr zu flashen, und was jetzt noch gesetzt würde, träfe die neue Sitzung.
        if (!this.gilt(lauf)) {
          this.log("Übertragung abgebrochen:", fehler);
          return false;
        }
        if (fehler instanceof Zeitueberschreitung) {
          // Die USB-Verbindung hängt. Flashen ginge über dieselbe Leitung und hinge ebenso; also melden und freigeben.
          this.log("USB-Zugriff hängt, kein Rückfall aufs Flashen:", fehler);
          this.callbacks.onStatus("verbunden");
          this.callbacks.onFehler(uebersetzeFehler(fehler));
          return false;
        }
        this.replUnbrauchbar = true;
        this.replFehlschlaege++;
        this.log("REPL-Weg nicht möglich, flashe vollständig:", fehler);
      }
    } else {
      this.log("schneller Weg übersprungen:", this.seriellLaeuft ? "in dieser Verbindung schon gescheitert" : "keine serielle Konsole");
    }

    const gelungen = await this.vollFlashen(lauf, hex);
    if (!gelungen || !this.gilt(lauf)) return false;
    this.letzteDateien = groessen;
    this.callbacks.onStatus("verbunden");
    // Jetzt läuft sicher unsere Firmware: Was den schnellen Weg gesperrt hat (fremde Firmware, ein einmaliger Fehler
    // wie ein volles Dateisystem), ist beseitigt. Schweigt die REPL trotzdem, kostet jeder Versuch die 2,5 Sekunden
    // Wartezeit zusätzlich zum Flashen: Nach dem zweiten Fehlschlag in Folge bleibt der Merker darum stehen.
    if (this.replFehlschlaege < 2) this.replUnbrauchbar = false;
    this.log("Dauer:", Date.now() - start, "ms");
    return "vollstaendig";
  }

  /**
   * Legt main.py über die rohe REPL auf dem Board ab und startet es neu.
   * Wirft, wenn das Board nicht wie erwartet antwortet — der Aufrufer flasht dann.
   */
  private async ueberRepl(lauf: Lauf, dateien: Record<string, string>): Promise<void> {
    let gelungen = false;
    let usbHaengt = false;
    this.setzePuffer(lauf, "");
    try {
      // Laufendes Programm anhalten. Zweimal, weil das erste Strg-C oft nur
      // aus einem sleep() aufweckt.
      await this.sende(lauf, UNTERBRECHEN + UNTERBRECHEN);
      await warte(120);

      // In die rohe REPL. Dort gibt es kein Echo und keine automatische
      // Einrückung — nur so kommt mehrzeiliger Code unverändert an.
      this.setzePuffer(lauf, "");
      await this.sende(lauf, ROH_EIN);
      await this.warteAufAntwort(lauf, "raw REPL", 2500);

      // Jede Datei bekommt ihren eigenen Durchlauf: Ein einzelnes großes Skript
      // müsste das Board im knappen RAM auf einmal übersetzen. Treiber kommen vor
      // main.py, damit ein Abbruch das alte Programm nicht halb ersetzt; nicht
      // mehr gebrauchte Treiber werden gelöscht, sonst füllen sie den Speicher.
      const reihenfolge = Object.entries(dateien).sort(([a], [b]) => Number(a === "main.py") - Number(b === "main.py"));
      const veraltet = TREIBER_MODULE.map((modul) => `${modul}.py`).filter((name) => !(name in dateien));
      const durchlaeufe = [
        ...(veraltet.length
          ? [`import os\r\n${veraltet.map((name) => `try:\r\n os.remove('${name}')\r\nexcept OSError:\r\n pass`).join("\r\n")}`]
          : []),
        ...reihenfolge.map(([name, inhalt]) => dateiSchreibProgramm(name, inhalt)),
      ];
      for (const programm of durchlaeufe) {
        const { fehler } = await this.fuehreAus(lauf, programm, 8000);
        if (fehler) {
          throw new Error(`Board meldet: ${fehler.split("\n").pop()}`);
        }
      }

      // Zurück in die normale REPL, dann Neustart — dabei läuft main.py an.
      await this.zurueckInDieNormaleRepl(lauf);
      this.setzePuffer(lauf, null);
      await this.sende(lauf, AUSFUEHREN);
      gelungen = true;
    } catch (fehler) {
      usbHaengt = fehler instanceof Zeitueberschreitung;
      throw fehler;
    } finally {
      this.setzePuffer(lauf, null);
      // Bei hängendem USB bliebe auch das Aufräumen hängen und kostete nur eine weitere Frist.
      if (!gelungen && !usbHaengt) {
        // Auf halbem Weg steckengeblieben: das Board säße sonst weiter in der
        // rohen REPL. Zurückholen, damit der Rückfall aufs Flashen und ein
        // späterer Versuch auf einem sauberen Zustand aufsetzen.
        try {
          await this.sende(lauf, ROH_AUS);
        } catch (aufraeumFehler) {
          // Hängt schon das Aufräumen, steht die USB-Verbindung: Das darf der Aufrufer nicht als gewöhnlichen Fehler der
          // REPL lesen und über dieselbe Leitung flashen. Der Wurf ersetzt den ursprünglichen Fehler.
          if (aufraeumFehler instanceof Zeitueberschreitung) throw aufraeumFehler;
          /* Sonst ist die Verbindung ohnehin hin. */
        }
      }
    }
  }

  /**
   * Schreibt an die serielle Schnittstelle des Boards — mit Frist. dapjs kehrt bei einer hängenden
   * USB-Verbindung nie zurück; ohne Frist bliebe die Übertragung (und mit ihr die Sperre) bis zum Neuladen stehen.
   * Ein Lauf, dessen Sitzung vorbei ist, schreibt nichts mehr: Das Board könnte inzwischen ein anderes sein.
   */
  private async sende(lauf: Lauf, text: string): Promise<void> {
    if (!this.gilt(lauf)) throw new Error(VERBINDUNG_GETRENNT);
    await mitZeitlimit(
      lauf.link.serialWrite(text),
      this.einstellungen.schreibfristMs ?? SCHREIBFRIST_MS,
      "Schreiben an das Board",
    );
  }

  /**
   * Strg-B: zurück in die normale REPL. Deren Meldung (Banner und „>>> “, rund 130 Bytes in zwei bis drei Rahmen)
   * gehört nicht in „Ausgabe vom Calliope“; der Mitschnitt läuft deshalb, bis die Eingabeaufforderung da ist. Eine
   * feste Pause genügt nicht: Die App fragt das Board nur alle 50 Millisekunden ab, und jeder Rahmen fasst höchstens 62 Bytes.
   * Bleibt die Aufforderung aus, geht es nach 1,5 Sekunden trotzdem weiter — dann mit einem Rest in der Konsole.
   */
  private async zurueckInDieNormaleRepl(lauf: Lauf): Promise<void> {
    await this.sende(lauf, ROH_AUS);
    const antwort = await this.liesBis(lauf, EINGABEAUFFORDERUNG, EINGABEAUFFORDERUNG_FRIST_MS);
    if (antwort === null) this.log("nach Strg-B keine Eingabeaufforderung, mache trotzdem weiter");
  }

  /**
   * Schickt ein Skript an die rohe REPL und wartet auf ihre Antwort: was es ausgab und was es als
   * Fehler meldete (leer heißt gelungen). Wirft, wenn die REPL nicht innerhalb der Frist antwortet.
   */
  private async fuehreAus(lauf: Lauf, programm: string, fristMs: number): Promise<{ ausgabe: string; fehler: string }> {
    this.setzePuffer(lauf, "");
    for (const haeppchen of inHaeppchen(programm)) {
      await this.sende(lauf, haeppchen);
      // Kurze Atempause: DAPLink reicht die Zeichen an die UART des Boards
      // weiter und puffert dabei nur wenig. Ohne Pause besteht die Gefahr,
      // dass Zeichen unbemerkt verloren gehen — und ein halb angekommenes
      // Programm fiele erst auf dem Board auf.
      await warte(5);
    }
    await this.sende(lauf, AUSFUEHREN);

    // Die rohe REPL schließt eine Ausführung mit \x04> ab. Was zwischen den
    // beiden \x04 steht, ist die Fehlerausgabe.
    return zerlegeAntwort(await this.warteAufAntwort(lauf, "\x04>", fristMs));
  }

  /**
   * Fragt das Board über die rohe REPL, was es ist und was auf ihm liegt (siehe boardProbe.ts).
   * Liest nur, schreibt nichts; danach startet main.py neu, wie nach einer Übertragung. Wirft nie:
   * Was nicht geht, steht im Ergebnis. Gedacht für „Calliope prüfen“ im Gerätecheck und für den
   * Hardwaretest (docs/HARDWARETEST.md).
   */
  async pruefeBoard(): Promise<BoardProbe> {
    const erwartet = { ...this.letzteDateien };
    const link = this.link;
    if (!link) return { stand: "nicht-verbunden", messungen: [], erwartet };
    if (this.uebertragungLaeuft) return { stand: "beschaeftigt", messungen: [], erwartet };
    if (!this.seriellLaeuft) {
      this.log("Probe nicht möglich: keine serielle Konsole");
      return { stand: "keine-antwort", messungen: [], erwartet };
    }

    const lauf: Lauf = { link, sitzung: this.sitzung };
    this.uebertragungLaeuft = true;
    const messungen: Messung[] = [];
    let gelungen = false;
    let usbHaengt = false;
    this.log("Probe beginnt");
    this.replPuffer = "";
    try {
      await this.sende(lauf, UNTERBRECHEN + UNTERBRECHEN);
      await warte(120);
      this.setzePuffer(lauf, "");
      await this.sende(lauf, ROH_EIN);
      await this.warteAufAntwort(lauf, "raw REPL", 2500);
      for (const { id, skript } of MESSUNGEN) {
        const { ausgabe, fehler } = await this.fuehreAus(lauf, skript, 5000);
        const messung = leseMessung(id, ausgabe, fehler);
        messungen.push(messung);
        this.log("Probe", id, messung.ok ? "→" : "Fehler:", messung.wert);
      }
      gelungen = true;
    } catch (fehler) {
      usbHaengt = fehler instanceof Zeitueberschreitung;
      this.log("Probe abgebrochen:", fehler);
    } finally {
      try {
        // Wie nach einer Übertragung: zurück in die normale REPL, bei Erfolg Neustart (main.py läuft an).
        // Bei hängendem USB wäre jeder weitere Zugriff nur eine weitere Frist.
        if (!usbHaengt) {
          if (gelungen) {
            await this.zurueckInDieNormaleRepl(lauf);
            this.setzePuffer(lauf, null);
            await this.sende(lauf, AUSFUEHREN);
          } else {
            await this.sende(lauf, ROH_AUS);
          }
        }
      } catch {
        /* Verbindung ist ohnehin hin. */
      }
      this.setzePuffer(lauf, null);
      if (this.gilt(lauf)) this.uebertragungLaeuft = false;
    }
    this.log("Probe", gelungen ? "fertig" : "ohne Antwort");
    return { stand: gelungen ? "ok" : "keine-antwort", messungen, erwartet };
  }

  /**
   * Wartet, bis der Mitschnitt das Muster enthält, und gibt ihn zurück; null, wenn die Frist abläuft.
   * Wirft, sobald die Sitzung des Laufs endet: Es kommt nichts mehr, und der Lauf soll sofort aufhören.
   */
  private async liesBis(lauf: Lauf, muster: string, ms: number): Promise<string | null> {
    const ende = Date.now() + ms;
    for (;;) {
      if (!this.gilt(lauf)) throw new Error(VERBINDUNG_GETRENNT);
      const puffer = this.replPuffer ?? "";
      if (puffer.includes(muster)) return puffer;
      if (Date.now() >= ende) return null;
      await warte(40);
    }
  }

  /** Wie liesBis, wirft aber, wenn die Antwort ausbleibt. */
  private async warteAufAntwort(lauf: Lauf, muster: string, ms: number): Promise<string> {
    const antwort = await this.liesBis(lauf, muster, ms);
    if (antwort === null) throw new Error(`Die REPL hat nicht geantwortet (erwartet: ${muster})`);
    return antwort;
  }

  private async vollFlashen(lauf: Lauf, hex: string): Promise<boolean> {
    const { link } = lauf;
    if (this.seriellLaeuft) link.stopSerialRead();
    try {
      this.log("flashe vollständig:", hex.length, "Zeichen …");
      await mitZeitlimit(
        link.flash(new TextEncoder().encode(hex)),
        120000,
        "Übertragen",
      );
      this.log("Übertragung fertig");
      return true;
    } catch (fehler) {
      this.log("Übertragung fehlgeschlagen:", fehler);
      // Wurde das Kabel mitten im Flashen gezogen, hat beiAbziehen schon „getrennt“ gemeldet und die Sitzung beendet:
      // Dabei bleibt es, der Status und die Meldung gehören dann nicht mehr diesem Lauf.
      if (this.gilt(lauf)) {
        this.callbacks.onStatus("verbunden");
        this.callbacks.onFehler(uebersetzeFehler(fehler));
      }
      return false;
    } finally {
      // Mitlesen wieder anwerfen, damit die Konsole auch nach einem
      // Fehlschlag nicht stumm bleibt — aber nur auf dem Board dieses Laufs.
      if (this.gilt(lauf) && this.seriellLaeuft) this.starteMitlesen(link);
    }
  }

  async trennen(): Promise<void> {
    const link = this.link;
    const liefSeriell = this.seriellLaeuft;
    this.link = null;
    this.geraet = null;
    this.seriellLaeuft = false;
    this.beendeSitzung();
    if (!link) {
      // Schon getrennt (zum Beispiel abgezogen): Die Oberfläche soll das auch erfahren, statt auf „verbunden“ zu stehen.
      if (this.usbVorhanden()) this.callbacks.onStatus("getrennt");
      return;
    }
    try {
      if (liefSeriell) link.stopSerialRead();
      await mitZeitlimit(link.disconnect(), this.einstellungen.trennfristMs ?? TRENNFRIST_MS, "Trennen");
    } catch {
      // Gerät schon weg oder antwortet nicht mehr — für den Nutzer ist das Ergebnis dasselbe.
    }
    this.callbacks.onStatus("getrennt");
  }
}

/** Der Name eines Fehlers (bei einer DOMException steht er nicht in der Meldung), sonst leer. */
function fehlerName(fehler: unknown): string {
  return fehler instanceof Error ? fehler.name : "";
}

/**
 * Übersetzt die technischen WebUSB-Meldungen in Sätze, mit denen ein Kind
 * etwas anfangen kann. Regel 5 aus docs/PLAN.md.
 *
 * Gesucht wird in Name und Meldung zusammen: Chrome meldet „NetworkError“ oder „InvalidStateError“ als Name der
 * DOMException, die Meldung trägt nur den englischen Satz („A transfer error has occurred.“). Die Reihenfolge
 * zählt: „claim“ (ein anderes Programm hält das Gerät) vor „abgerissen“, weil auch das ein NetworkError ist,
 * und „must be opened first“ vor dem allgemeinen InvalidStateError, der sonst ein fremdes Programm vermuten ließe.
 */
export function uebersetzeFehler(fehler: unknown): string {
  const text = fehler instanceof Error ? fehler.message : String(fehler);
  const suche = `${fehlerName(fehler)} ${text}`;

  if (/must be opened first/i.test(suche)) {
    return "Der Calliope mini ist nicht mehr verbunden. Zieh ihn einmal ab, steck ihn wieder an und verbinde neu.";
  }
  if (/claim|busy|access denied|InvalidStateError|state is in progress/i.test(suche)) {
    return (
      "Ein anderes Programm benutzt den Calliope mini gerade. Schließe andere " +
      "Editor-Fenster (auch MakeCode) und versuche es noch einmal."
    );
  }
  if (/NetworkError|AbortError|disconnected|transfer error|transfer was cancelled|No device selected/i.test(suche)) {
    return "Die Verbindung zum Calliope mini ist abgerissen. Steck ihn neu an.";
  }
  if (/SecurityError|NotAllowedError|permission/i.test(suche)) {
    return (
      "Der Browser darf nicht auf den Calliope mini zugreifen (oft sperrt die Verwaltung von Schule oder Gerät " +
      `den USB-Zugriff). Übertragen geht trotzdem: Klicke auf „${HEX_SYMBOL}“ ` +
      "und kopiere die Datei auf das Laufwerk „MINI“."
    );
  }
  if (/Zeitüberschreitung|timeout/i.test(suche)) {
    return (
      "Der Calliope mini hat nicht geantwortet. Zieh ihn einmal ab, steck ihn " +
      `wieder an und verbinde neu. Hilft das nicht, klicke auf „${HEX_SYMBOL}“ — ` +
      `der Weg über das Laufwerk „MINI“ funktioniert immer. (${text})`
    );
  }
  return `Es gab ein Problem mit dem Calliope mini: ${text}`;
}
