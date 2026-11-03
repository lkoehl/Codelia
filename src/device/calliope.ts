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
  /** Läuft gerade eine Übertragung (oder die Probe)? Dann wird jede weitere abgewiesen. */
  private uebertragungLaeuft = false;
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

    this.link = link;
    this.replUnbrauchbar = false;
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
        await this.ueberRepl(dateien);
        this.log("über die REPL übertragen");
        this.log("Dauer:", Date.now() - start, "ms");
        this.letzteDateien = groessen;
        this.callbacks.onFortschritt(1);
        this.callbacks.onStatus("verbunden");
        return "schnell";
      } catch (fehler) {
        this.replUnbrauchbar = true;
        this.log("REPL-Weg nicht möglich, flashe vollständig:", fehler);
      }
    } else {
      this.log("schneller Weg übersprungen:", this.seriellLaeuft ? "in dieser Verbindung schon gescheitert" : "keine serielle Konsole");
    }

    const gelungen = await this.vollFlashen(hex);
    if (gelungen) {
      this.letzteDateien = groessen;
      this.log("Dauer:", Date.now() - start, "ms");
    }
    return gelungen ? "vollstaendig" : false;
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
        const { fehler } = await this.fuehreAus(link, programm, 8000);
        if (fehler) {
          throw new Error(`Board meldet: ${fehler.split("\n").pop()}`);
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

  /**
   * Schickt ein Skript an die rohe REPL und wartet auf ihre Antwort: was es ausgab und was es als
   * Fehler meldete (leer heißt gelungen). Wirft, wenn die REPL nicht innerhalb der Frist antwortet.
   */
  private async fuehreAus(link: DapLinkTeil, programm: string, fristMs: number): Promise<{ ausgabe: string; fehler: string }> {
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
    return zerlegeAntwort(await this.warteAufAntwort("\x04>", fristMs));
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

    this.uebertragungLaeuft = true;
    const messungen: Messung[] = [];
    let gelungen = false;
    this.log("Probe beginnt");
    this.replPuffer = "";
    try {
      await link.serialWrite(UNTERBRECHEN + UNTERBRECHEN);
      await warte(120);
      this.replPuffer = "";
      await link.serialWrite(ROH_EIN);
      await this.warteAufAntwort("raw REPL", 2500);
      for (const { id, skript } of MESSUNGEN) {
        const { ausgabe, fehler } = await this.fuehreAus(link, skript, 5000);
        const messung = leseMessung(id, ausgabe, fehler);
        messungen.push(messung);
        this.log("Probe", id, messung.ok ? "→" : "Fehler:", messung.wert);
      }
      gelungen = true;
    } catch (fehler) {
      this.log("Probe abgebrochen:", fehler);
    } finally {
      try {
        // Wie nach einer Übertragung: zurück in die normale REPL, bei Erfolg Neustart (main.py läuft an).
        await link.serialWrite(ROH_AUS);
        if (gelungen) {
          await warte(60);
          this.replPuffer = null;
          await link.serialWrite(AUSFUEHREN);
        }
      } catch {
        /* Verbindung ist ohnehin hin. */
      }
      this.replPuffer = null;
      this.uebertragungLaeuft = false;
    }
    this.log("Probe", gelungen ? "fertig" : "ohne Antwort");
    return { stand: gelungen ? "ok" : "keine-antwort", messungen, erwartet };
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
      this.log("flashe vollständig:", hex.length, "Zeichen …");
      await mitZeitlimit(
        this.link.flash(new TextEncoder().encode(hex)),
        120000,
        "Übertragen",
      );
      this.log("Übertragung fertig");
      this.callbacks.onStatus(this.link ? "verbunden" : "getrennt");
      return true;
    } catch (fehler) {
      this.log("Übertragung fehlgeschlagen:", fehler);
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
