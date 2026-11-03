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
// Nur der Typ: zur Laufzeit zieht calliope.ts die Nachbildung nicht mit.
import type { DapLinkTeil } from "./fakeBoard";
import {
  AUSFUEHREN,
  dateiSchreibProgramm,
  inHaeppchen,
  ROH_AUS,
  ROH_EIN,
  UNTERBRECHEN,
} from "./repl";

/** Calliope mini 3 im DAPLink-Modus. */
const USB_FILTER: USBDeviceFilter = { vendorId: 0x0d28, productId: 0x0204 };

/** MicroPython meldet sich auf der seriellen Schnittstelle mit 115200 Baud. */
const BAUDRATE = 115200;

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
      () => ablehnen(new Error(`Zeitüberschreitung bei: ${schritt}`)),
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

function warte(ms: number): Promise<void> {
  return new Promise((fertig) => setTimeout(fertig, ms));
}

/** Protokoll für die Fehlersuche — in der Browser-Konsole sichtbar. */
function protokoll(...teile: unknown[]): void {
  console.info("[codelia]", ...teile);
}

/**
 * Listet die USB-Schnittstellen des Boards auf.
 *
 * dapjs sucht sich die erste Schnittstelle der Klasse 0xFF und spricht darüber.
 * DAPLink bietet aber je nach Fassung mehrere davon an; erwischt dapjs die
 * falsche, gehen alle Befehle ins Leere und der Aufruf wartet ewig. Diese
 * Ausgabe zeigt, welche zur Auswahl standen.
 */
function beschreibeSchnittstellen(geraet: USBDevice): void {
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
   * Hat der schnelle Weg einmal nicht funktioniert, wird er für diese
   * Verbindung nicht erneut versucht — sonst kostet jede Übertragung erst
   * wieder die Wartezeit auf eine REPL, die nicht antwortet.
   */
  private replUnbrauchbar = false;
  /** Läuft gerade eine Übertragung? Dann wird jede weitere abgewiesen. */
  private uebertragungLaeuft = false;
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
    this.callbacks.onStatus("getrennt");
    this.callbacks.onFehler(
      "Der Calliope mini wurde abgezogen. Steck ihn wieder an und verbinde neu.",
    );
  };

  /**
   * Fragt den Nutzer nach einem Gerät und baut die Verbindung auf.
   * Bricht der Nutzer den Auswahldialog ab, passiert bewusst nichts —
   * das ist kein Fehler, sondern eine Entscheidung.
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
    } catch {
      // Abbruch im Auswahldialog oder kein passendes Gerät angeschlossen.
      this.callbacks.onStatus("getrennt");
      return false;
    }

    protokoll("Gerät gewählt:", this.geraet.productName ?? "(ohne Namen)");
    beschreibeSchnittstellen(this.geraet);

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
      protokoll("verbinde …");
      await mitZeitlimit(link.connect(), 10000, "Verbinden mit dem Board");
      protokoll("verbunden");
    } catch (fehler) {
      protokoll("Verbinden fehlgeschlagen:", fehler);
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

    this.link = link;
    this.replUnbrauchbar = false;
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
      protokoll("serielle Konsole läuft");
    } catch (fehler) {
      this.seriellLaeuft = false;
      protokoll("serielle Konsole nicht verfügbar:", fehler);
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
      protokoll("Mitlesen abgebrochen:", fehler);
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
    if (!this.link || this.uebertragungLaeuft) return false;
    this.uebertragungLaeuft = true;
    try {
      return await this.uebertragenOhneSperre(hex, dateien);
    } finally {
      this.uebertragungLaeuft = false;
    }
  }

  private async uebertragenOhneSperre(hex: string, dateien: Record<string, string>): Promise<Uebertragungsweg> {
    if (!this.link) return false;
    this.callbacks.onStatus("uebertraegt");
    this.callbacks.onFortschritt(0);

    if (this.seriellLaeuft && !this.replUnbrauchbar) {
      try {
        await this.ueberRepl(dateien);
        protokoll("über die REPL übertragen");
        this.callbacks.onFortschritt(1);
        this.callbacks.onStatus("verbunden");
        return "schnell";
      } catch (fehler) {
        this.replUnbrauchbar = true;
        protokoll("REPL-Weg nicht möglich, flashe vollständig:", fehler);
      }
    }

    return (await this.vollFlashen(hex)) ? "vollstaendig" : false;
  }

  /**
   * Legt main.py über die rohe REPL auf dem Board ab und startet es neu.
   * Wirft, wenn das Board nicht wie erwartet antwortet — der Aufrufer flasht dann.
   */
  private async ueberRepl(dateien: Record<string, string>): Promise<void> {
    const link = this.link;
    if (!link) throw new Error("Nicht verbunden");

    let gelungen = false;
    this.replPuffer = "";
    try {
      // Laufendes Programm anhalten. Zweimal, weil das erste Strg-C oft nur
      // aus einem sleep() aufweckt.
      await link.serialWrite(UNTERBRECHEN + UNTERBRECHEN);
      await warte(120);

      // In die rohe REPL. Dort gibt es kein Echo und keine automatische
      // Einrückung — nur so kommt mehrzeiliger Code unverändert an.
      this.replPuffer = "";
      await link.serialWrite(ROH_EIN);
      await this.warteAufAntwort("raw REPL", 2500);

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
        this.replPuffer = "";
        for (const haeppchen of inHaeppchen(programm)) {
          await link.serialWrite(haeppchen);
          // Kurze Atempause: DAPLink reicht die Zeichen an die UART des Boards
          // weiter und puffert dabei nur wenig. Ohne Pause besteht die Gefahr,
          // dass Zeichen unbemerkt verloren gehen — und ein halb angekommenes
          // Programm fiele erst auf dem Board auf.
          await warte(5);
        }
        await link.serialWrite(AUSFUEHREN);

        // Die rohe REPL schließt eine Ausführung mit \x04> ab. Was zwischen den
        // beiden \x04 steht, ist die Fehlerausgabe.
        const antwort = await this.warteAufAntwort("\x04>", 8000);
        const teile = antwort.split("\x04");
        const fehlerausgabe = (teile[1] ?? "").trim();
        if (fehlerausgabe) {
          throw new Error(`Board meldet: ${fehlerausgabe.split("\n").pop()}`);
        }
      }

      // Zurück in die normale REPL, dann Neustart — dabei läuft main.py an.
      await link.serialWrite(ROH_AUS);
      await warte(60);
      this.replPuffer = null;
      await link.serialWrite(AUSFUEHREN);
      gelungen = true;
    } finally {
      this.replPuffer = null;
      if (!gelungen) {
        // Auf halbem Weg steckengeblieben: das Board säße sonst weiter in der
        // rohen REPL. Zurückholen, damit der Rückfall aufs Flashen und ein
        // späterer Versuch auf einem sauberen Zustand aufsetzen.
        try {
          await link.serialWrite(ROH_AUS);
        } catch {
          /* Verbindung ist ohnehin hin. */
        }
      }
    }
  }

  /** Wartet, bis der Mitschnitt das Muster enthält, und gibt ihn zurück. */
  private async warteAufAntwort(muster: string, ms: number): Promise<string> {
    const ende = Date.now() + ms;
    while (Date.now() < ende) {
      const puffer = this.replPuffer ?? "";
      if (puffer.includes(muster)) return puffer;
      await warte(40);
    }
    throw new Error(`Die REPL hat nicht geantwortet (erwartet: ${muster})`);
  }

  private async vollFlashen(hex: string): Promise<boolean> {
    if (!this.link) return false;
    if (this.seriellLaeuft) this.link.stopSerialRead();
    try {
      protokoll("flashe vollständig:", hex.length, "Zeichen …");
      await mitZeitlimit(
        this.link.flash(new TextEncoder().encode(hex)),
        120000,
        "Übertragen",
      );
      protokoll("Übertragung fertig");
      this.callbacks.onStatus(this.link ? "verbunden" : "getrennt");
      return true;
    } catch (fehler) {
      protokoll("Übertragung fehlgeschlagen:", fehler);
      // Wurde das Kabel mitten im Flashen gezogen, hat beiAbziehen schon „getrennt“ gemeldet: Dabei bleibt es.
      this.callbacks.onStatus(this.link ? "verbunden" : "getrennt");
      this.callbacks.onFehler(uebersetzeFehler(fehler));
      return false;
    } finally {
      // Mitlesen wieder anwerfen, damit die Konsole auch nach einem
      // Fehlschlag nicht stumm bleibt.
      if (this.seriellLaeuft && this.link) this.starteMitlesen(this.link);
    }
  }

  async trennen(): Promise<void> {
    const link = this.link;
    const liefSeriell = this.seriellLaeuft;
    this.link = null;
    this.geraet = null;
    this.seriellLaeuft = false;
    if (!link) {
      // Schon getrennt (zum Beispiel abgezogen): Die Oberfläche soll das auch erfahren, statt auf „verbunden“ zu stehen.
      if (this.usbVorhanden()) this.callbacks.onStatus("getrennt");
      return;
    }
    try {
      if (liefSeriell) link.stopSerialRead();
      await link.disconnect();
    } catch {
      // Gerät schon weg — für den Nutzer ist das Ergebnis dasselbe.
    }
    this.callbacks.onStatus("getrennt");
  }
}

/**
 * Übersetzt die technischen WebUSB-Meldungen in Sätze, mit denen ein Kind
 * etwas anfangen kann. Regel 5 aus docs/PLAN.md.
 */
export function uebersetzeFehler(fehler: unknown): string {
  const text = fehler instanceof Error ? fehler.message : String(fehler);

  if (/claim|busy|access denied|InvalidStateError/i.test(text)) {
    return (
      "Ein anderes Programm benutzt den Calliope mini gerade. Schließe andere " +
      "Editor-Fenster (auch MakeCode) und versuche es noch einmal."
    );
  }
  if (/NetworkError|disconnected|No device selected/i.test(text)) {
    return "Die Verbindung zum Calliope mini ist abgerissen. Steck ihn neu an.";
  }
  if (/SecurityError|permission/i.test(text)) {
    return "Der Browser hat den Zugriff auf den Calliope mini nicht erlaubt.";
  }
  if (/Zeitüberschreitung|timeout/i.test(text)) {
    return (
      "Der Calliope mini hat nicht geantwortet. Zieh ihn einmal ab, steck ihn " +
      "wieder an und verbinde neu. Hilft das nicht, benutze „Als .hex laden“ — " +
      `der Weg über das Laufwerk „MINI“ funktioniert immer. (${text})`
    );
  }
  return `Es gab ein Problem mit dem Calliope mini: ${text}`;
}
