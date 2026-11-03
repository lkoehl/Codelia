// Programm über die serielle REPL auf das Board legen — ohne Flashen.
//
// MicroPython kann sein eigenes Dateisystem beschreiben. Statt jedes Mal die
// komplette Firmware zu übertragen (rund 1,2 MB, etwa zehn Sekunden), schicken
// wir nur main.py durch die REPL: ein paar hundert Bytes, ein Sekundenbruchteil.
// Dasselbe Verfahren benutzt microfs beim micro:bit.
//
// Voraussetzung ist, dass auf dem Board bereits unsere MicroPython-Firmware
// läuft. Antwortet die REPL nicht, fällt der Aufrufer auf das Vollflashen
// zurück — siehe calliope.ts.

/** Strg-C: laufendes Programm unterbrechen. */
export const UNTERBRECHEN = "\x03";
/** Strg-A: in die rohe REPL wechseln (kein Echo, keine Einrückungshilfen). */
export const ROH_EIN = "\x01";
/** Strg-B: zurück in die normale REPL. */
export const ROH_AUS = "\x02";
/** Strg-D: in der rohen REPL ausführen, in der normalen: Neustart. */
export const AUSFUEHREN = "\x04";

/**
 * Wandelt beliebigen Text in ein Python-Bytes-Literal um.
 *
 * Der Programmtext geht als Quelltext durch die REPL — jedes Anführungszeichen,
 * jeder Backslash und jeder Zeilenumbruch muss also so verpackt sein, dass
 * Python wieder genau das Ursprüngliche daraus macht. Alles außerhalb des
 * druckbaren ASCII-Bereichs wird als \xNN geschrieben; damit sind auch Umlaute
 * in Texten des Kindes sicher aufgehoben (UTF-8, byteweise kodiert).
 */
export function pythonBytesLiteral(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let aus = "";
  for (const b of bytes) {
    if (b === 0x5c) aus += "\\\\"; // Backslash
    else if (b === 0x27) aus += "\\'"; // einfaches Anführungszeichen
    else if (b >= 0x20 && b < 0x7f) aus += String.fromCharCode(b);
    else aus += "\\x" + b.toString(16).padStart(2, "0");
  }
  return `b'${aus}'`;
}

/**
 * Baut das Python-Programm, das die REPL ausführen soll, um eine Datei
 * anzulegen. In Stücke zerlegt, damit auf dem Board keine übergroße Zeile
 * im Speicher landet — der mini 3 hat 128 KB RAM, und davon ist für
 * MicroPython nur ein Teil frei.
 */
export function dateiSchreibProgramm(
  dateiname: string,
  inhalt: string,
  stueckGroesse = 128,
): string {
  const zeilen = [`f=open(${pythonBytesLiteral(dateiname)},'wb')`];
  for (const stueck of inStuecke(inhalt, stueckGroesse)) {
    zeilen.push(`f.write(${pythonBytesLiteral(stueck)})`);
  }
  zeilen.push("f.close()");
  return zeilen.join("\r\n");
}

/**
 * Zerlegt Text in Stücke von höchstens `groesse` UTF-16-Einheiten, ohne ein Zeichen außerhalb der Grundebene
 * (zum Beispiel ein Emoji aus zwei Einheiten) in der Mitte zu trennen: Jede Hälfte allein würde zu U+FFFD.
 */
export function inStuecke(text: string, groesse: number): string[] {
  const stuecke: string[] = [];
  let aktuell = "";
  for (const zeichen of text) {
    if (aktuell && aktuell.length + zeichen.length > groesse) {
      stuecke.push(aktuell);
      aktuell = "";
    }
    aktuell += zeichen;
  }
  if (aktuell) stuecke.push(aktuell);
  return stuecke;
}

/**
 * Zerlegt die Antwort der rohen REPL auf eine Ausführung: „OK“, Standardausgabe, Ende-Zeichen,
 * Fehlerausgabe, Ende-Zeichen, „>“. Leere Fehlerausgabe heißt: gelungen.
 */
export function zerlegeAntwort(antwort: string): { ausgabe: string; fehler: string } {
  const teile = antwort.split(AUSFUEHREN);
  const kopf = teile[0] ?? "";
  const ok = kopf.indexOf("OK");
  return {
    ausgabe: (ok >= 0 ? kopf.slice(ok + 2) : kopf).replace(/\r/g, "").trim(),
    fehler: (teile[1] ?? "").trim(),
  };
}

/** Zerlegt Text in Häppchen, die durch einen seriellen Befehl passen. */
export function inHaeppchen(text: string, groesse = 32): string[] {
  const teile: string[] = [];
  for (let i = 0; i < text.length; i += groesse) {
    teile.push(text.slice(i, i + groesse));
  }
  return teile;
}
