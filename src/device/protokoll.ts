// Ein kurzes Gedächtnis für die Übertragung: die letzten Zeilen dessen, was zwischen App und Board geschah.
// Die Browser-Konsole kennt das auch, aber im Klassenraum öffnet sie niemand. Der Gerätecheck kopiert diese
// Zeilen in den Bericht, damit sich ein Fehler am Gerät auswerten lässt, ohne das Gerät zu haben.
//
// Hier steht nie ein Programm oder Projektname: nur Dateinamen, Größen, Zeiten und Fehlermeldungen.

const MAX_ZEILEN = 200;
const MAX_ZEICHEN = 300;

/** Macht aus einem beliebigen Wert ein Stück einer einzelnen Zeile; ein Fehler wird zu „Name: Meldung“. */
export function zeigeTeil(teil: unknown): string {
  let text: string;
  if (teil instanceof Error) {
    text = `${teil.name}: ${teil.message}`;
  } else if (typeof teil === "string") {
    text = teil;
  } else {
    try {
      text = JSON.stringify(teil) ?? String(teil);
    } catch {
      try {
        text = String(teil);
      } catch {
        text = "(nicht darstellbar)";
      }
    }
  }
  return text.replace(/\s*[\r\n]+\s*/g, " / ");
}

function uhrzeit(zeit: Date): string {
  const zweistellig = (n: number) => String(n).padStart(2, "0");
  return `${zweistellig(zeit.getHours())}:${zweistellig(zeit.getMinutes())}:${zweistellig(zeit.getSeconds())}.${String(zeit.getMilliseconds()).padStart(3, "0")}`;
}

export class Protokoll {
  private readonly eintraege: string[] = [];

  constructor(
    private readonly uhr: () => Date = () => new Date(),
    private readonly grenze = MAX_ZEILEN,
  ) {}

  /** Hängt eine Zeile an, mit Uhrzeit. Wirft nie: Das Protokoll darf die Übertragung nicht stören. */
  schreibe(...teile: unknown[]): void {
    try {
      let zeile = teile.map(zeigeTeil).join(" ");
      if (zeile.length > MAX_ZEICHEN) zeile = `${zeile.slice(0, MAX_ZEICHEN)}…`;
      this.eintraege.push(`${uhrzeit(this.uhr())} ${zeile}`);
      if (this.eintraege.length > this.grenze) this.eintraege.splice(0, this.eintraege.length - this.grenze);
    } catch {
      /* Eine Zeile weniger ist besser als eine gescheiterte Übertragung. */
    }
  }

  /** Eine Kopie der Zeilen, älteste zuerst. */
  zeilen(): string[] {
    return [...this.eintraege];
  }
}
