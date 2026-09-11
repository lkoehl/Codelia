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

export class CalliopeVerbindung {
  private geraet: USBDevice | null = null;
  private link: DAPLink | null = null;
  private seriellLaeuft = false;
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

    protokoll("Gerät gewählt:", this.geraet.productName ?? "(ohne Namen)");
    beschreibeSchnittstellen(this.geraet);

    const link = new DAPLink(new WebUSB(this.geraet));
    link.on(DAPLink.EVENT_PROGRESS, (anteil: number) => {
      this.callbacks.onFortschritt(anteil);
    });
    link.on(DAPLink.EVENT_SERIAL_DATA, (text: string) => {
      this.callbacks.onSeriell(text);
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
      await mitZeitlimit(link.startSerialRead(50), 3000, "Mitlesen starten");
      this.seriellLaeuft = true;
      protokoll("serielle Konsole läuft");
    } catch (fehler) {
      this.seriellLaeuft = false;
      protokoll("serielle Konsole nicht verfügbar:", fehler);
      this.callbacks.onSeriellNichtVerfuegbar();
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
    if (this.seriellLaeuft) this.link.stopSerialRead();
    try {
      protokoll("übertrage", hex.length, "Zeichen …");
      await mitZeitlimit(
        this.link.flash(new TextEncoder().encode(hex)),
        120000,
        "Übertragen",
      );
      protokoll("Übertragung fertig");
      this.callbacks.onStatus("verbunden");
      return true;
    } catch (fehler) {
      protokoll("Übertragung fehlgeschlagen:", fehler);
      this.callbacks.onStatus("verbunden");
      this.callbacks.onFehler(uebersetzeFehler(fehler));
      return false;
    } finally {
      // Mitlesen wieder anwerfen, damit die Konsole auch nach einem
      // Fehlschlag nicht stumm bleibt.
      if (this.seriellLaeuft) {
        try {
          await this.link.startSerialRead(50);
        } catch {
          this.seriellLaeuft = false;
        }
      }
    }
  }

  async trennen(): Promise<void> {
    const link = this.link;
    const liefSeriell = this.seriellLaeuft;
    this.link = null;
    this.geraet = null;
    this.seriellLaeuft = false;
    if (!link) return;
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
