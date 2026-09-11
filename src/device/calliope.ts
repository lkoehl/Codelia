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

/** Calliope mini 3 im DAPLink-Modus. */
const USB_FILTER: USBDeviceFilter = { vendorId: 0x0d28, productId: 0x0204 };

/** MicroPython meldet sich auf der seriellen Schnittstelle mit 115200 Baud. */
const BAUDRATE = 115200;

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
  onFehler(meldung: string): void;
}

export class CalliopeVerbindung {
  private geraet: USBDevice | null = null;
  private link: DAPLink | null = null;
  private callbacks: CalliopeCallbacks;

  constructor(callbacks: CalliopeCallbacks) {
    this.callbacks = callbacks;
    if (webUsbUnterstuetzt()) {
      navigator.usb.addEventListener("disconnect", this.beiAbziehen);
    }
  }

  /** Räumt Ereignis-Abonnements ab — beim Verlassen der Seite aufrufen. */
  aufraeumen(): void {
    if (webUsbUnterstuetzt()) {
      navigator.usb.removeEventListener("disconnect", this.beiAbziehen);
    }
    void this.trennen();
  }

  private beiAbziehen = (event: USBConnectionEvent): void => {
    if (event.device !== this.geraet) return;
    this.link = null;
    this.geraet = null;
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
    if (!webUsbUnterstuetzt()) {
      this.callbacks.onStatus("nicht-unterstuetzt");
      return false;
    }
    this.callbacks.onStatus("verbindet");
    try {
      this.geraet = await navigator.usb.requestDevice({ filters: [USB_FILTER] });
    } catch {
      // Abbruch im Auswahldialog oder kein passendes Gerät angeschlossen.
      this.callbacks.onStatus("getrennt");
      return false;
    }

    try {
      this.link = new DAPLink(new WebUSB(this.geraet));
      this.link.on(DAPLink.EVENT_PROGRESS, (anteil: number) => {
        this.callbacks.onFortschritt(anteil);
      });
      this.link.on(DAPLink.EVENT_SERIAL_DATA, (text: string) => {
        this.callbacks.onSeriell(text);
      });
      await this.link.connect();
      await this.link.setSerialBaudrate(BAUDRATE);
      await this.link.startSerialRead(50);
      this.callbacks.onStatus("verbunden");
      return true;
    } catch (fehler) {
      this.link = null;
      this.geraet = null;
      this.callbacks.onStatus("getrennt");
      this.callbacks.onFehler(uebersetzeFehler(fehler));
      return false;
    }
  }

  get istVerbunden(): boolean {
    return this.link !== null;
  }

  /**
   * Überträgt eine fertige .hex auf das Board. Die serielle Mitlesung wird
   * währenddessen angehalten — beides gleichzeitig verträgt die Verbindung nicht.
   */
  async uebertragen(hex: string): Promise<boolean> {
    if (!this.link) return false;
    this.callbacks.onStatus("uebertraegt");
    this.callbacks.onFortschritt(0);
    try {
      this.link.stopSerialRead();
      await this.link.flash(new TextEncoder().encode(hex));
      this.callbacks.onStatus("verbunden");
      await this.link.startSerialRead(50);
      return true;
    } catch (fehler) {
      this.callbacks.onStatus("verbunden");
      this.callbacks.onFehler(uebersetzeFehler(fehler));
      // Mitlesen wieder anwerfen, damit die Konsole nach einem Fehlschlag
      // nicht stumm bleibt.
      try {
        await this.link.startSerialRead(50);
      } catch {
        /* Verbindung ist ohnehin hin — der Status sagt es bereits. */
      }
      return false;
    }
  }

  async trennen(): Promise<void> {
    const link = this.link;
    this.link = null;
    this.geraet = null;
    if (!link) return;
    try {
      link.stopSerialRead();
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
  if (/timeout/i.test(text)) {
    return (
      "Der Calliope mini hat nicht geantwortet. Drücke die Reset-Taste auf der " +
      "Rückseite und verbinde noch einmal."
    );
  }
  return `Es gab ein Problem mit dem Calliope mini: ${text}`;
}
