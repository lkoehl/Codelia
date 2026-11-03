// Fehlermeldungen von MicroPython auf dem Board in Sätze übersetzen, die ein Kind
// versteht. Die Meldung kommt über die serielle Verbindung als „Traceback“.

export interface BoardFehler {
  /** Der Satz für das Kind. */
  text: string;
  /** Zeile im erzeugten Python-Programm, falls genannt. */
  zeile: number | null;
  /** Die Originalmeldung des Boards für Lehrkräfte. */
  roh: string;
}

const UEBERSETZUNGEN: [RegExp, (meldung: string) => string][] = [
  [/^NameError/, (m) => {
    const name = /name '(.+?)' (?:isn't|is not) defined/.exec(m)?.[1];
    return name
      ? `Der Name „${name}“ ist dem Calliope unbekannt. Hast du die Variable oder Funktion angelegt, bevor du sie benutzt?`
      : "Ein Name ist dem Calliope unbekannt. Hast du die Variable oder Funktion angelegt, bevor du sie benutzt?";
  }],
  [/^ZeroDivisionError/, () => "Durch 0 kannst du nicht teilen. Ändere die Zahl im Rechenblock."],
  [/^IndexError/, () => "Diese Position gibt es in der Liste nicht. Die Positionen beginnen bei 0."],
  [/^MemoryError/, () => "Der Speicher des Calliope ist voll. Vereinfache das Programm."],
  [/^(ImportError|ModuleNotFoundError)/, () => "Ein Zusatzprogramm fehlt auf dem Calliope. Verbinde ihn neu und übertrage noch einmal."],
  [/^RuntimeError/, (m) => /recursion/i.test(m)
    ? "Eine Funktion ruft sich immer wieder selbst auf. Prüfe, ob sie irgendwann aufhört."
    : "Das Programm ist auf dem Calliope stehen geblieben."],
  [/^TypeError/, () => "Hier passen die Werte nicht zusammen, zum Beispiel Text und Zahl. Prüfe die Blöcke an dieser Stelle."],
  [/^ValueError/, () => "Ein Wert ist hier nicht erlaubt, etwa ein Text, der keine Zahl ist, oder eine Zahl außerhalb des erlaubten Bereichs."],
  [/^OSError/, () => "Ein angeschlossenes Gerät antwortet nicht. Prüfe Kabel und Stecker des Sensors."],
  [/^AttributeError/, () => "Diese Funktion kennt der Calliope nicht. Vielleicht fehlt eine Erweiterung."],
  [/^(SyntaxError|IndentationError)/, () => "Mit dem Aufbau des Programms stimmt etwas nicht. Prüfe, ob alle Blöcke richtig verbunden sind."],
];

/**
 * Sucht in der seriellen Ausgabe den letzten Absturz. Unterbrechungen, die
 * Codelia selbst beim Übertragen auslöst (KeyboardInterrupt), zählen nicht.
 */
export function findeBoardFehler(ausgabe: string): BoardFehler | null {
  const text = ausgabe.replace(/\r/g, "");
  const start = text.lastIndexOf("Traceback (most recent call last):");
  if (start < 0) return null;
  const rest = text.slice(start);
  const zeilen = rest.split("\n").slice(1);
  // Die Fehlerzeile ist die erste, die nicht eingerückt ist und mit einem Fehlernamen beginnt.
  const fehlerIndex = zeilen.findIndex((z) => /^[A-Za-z]\w*(Error|Exception|Interrupt)\b/.test(z));
  if (fehlerIndex < 0) return null;
  const fehlerzeile = zeilen[fehlerIndex].trim();
  if (/^KeyboardInterrupt/.test(fehlerzeile)) return null;
  // Die Zeile ist erst vollständig, wenn danach ein Zeilenumbruch kam.
  if (fehlerIndex === zeilen.length - 1 && !rest.endsWith("\n")) return null;

  const zeilennummern = [...zeilen.slice(0, fehlerIndex).join("\n").matchAll(/File "main\.py", line (\d+)/g)];
  const zeile = zeilennummern.length ? Number(zeilennummern[zeilennummern.length - 1][1]) : null;
  const uebersetzt = UEBERSETZUNGEN.find(([muster]) => muster.test(fehlerzeile));
  return {
    text: uebersetzt ? uebersetzt[1](fehlerzeile) : `Der Calliope meldet einen Fehler: ${fehlerzeile}`,
    zeile,
    roh: `Traceback (most recent call last):\n${zeilen.slice(0, fehlerIndex + 1).join("\n")}`,
  };
}
