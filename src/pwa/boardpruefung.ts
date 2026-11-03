// Auswertung der Probe am Board (src/device/boardProbe.ts) in Zeilen für den Gerätecheck. Rein, ohne
// Browser: Die Zeilen haben dieselbe Form wie die des Gerätechecks und sind ohne Gerät testbar.

import type { BoardProbe, Messung, MessungsId } from "../device/boardProbe";
import type { Pruefpunkt, Stand } from "./geraetepruefung";

const alsZahl = (messung: Messung | undefined): number | null =>
  messung?.ok && /^\d+$/.test(messung.wert) ? Number(messung.wert) : null;

export function bewerteProbe(probe: BoardProbe): Pruefpunkt[] {
  const punkte: Pruefpunkt[] = [];
  const punkt = (id: string, name: string, stand: Stand, kurz: string, hinweis = "") =>
    punkte.push({ id, name, stand, kurz, hinweis });

  if (probe.stand !== "ok") {
    const [kurz, hinweis] = {
      "nicht-verbunden": ["nicht verbunden", "Verbinde den Calliope mini zuerst mit „Calliope verbinden“."],
      beschaeftigt: ["beschäftigt", "Es läuft gerade eine Übertragung. Warte, bis sie fertig ist."],
      "keine-antwort": [
        "antwortet nicht",
        "Der Calliope mini antwortet nicht auf der seriellen Leitung. Zieh ihn ab, steck ihn wieder an und verbinde neu. Läuft darauf fremde Firmware, ersetzt Codelia sie beim ersten Übertragen.",
      ],
    }[probe.stand];
    punkt("board", "Calliope mini", probe.stand === "keine-antwort" ? "fehlt" : "warnung", kurz, hinweis);
    return punkte;
  }
  punkt("board", "Calliope mini", "ok", "antwortet");

  const hole = (id: MessungsId) => probe.messungen.find((m) => m.id === id);

  // main.py: da? und, wenn Codelia es übertragen hat, gleich lang? Mehr weiß die Probe nicht: Sie liest die Länge,
  // nicht den Inhalt, und die Treiberdateien prüft sie gar nicht.
  const dateien = hole("dateien");
  // Eine gekürzte Liste (endet auf „…“ statt „]“) sagt nichts darüber, ob main.py fehlt.
  const namen = dateien?.ok && dateien.wert.endsWith("]") ? [...dateien.wert.matchAll(/'([^']*)'/g)].map((treffer) => treffer[1]) : null;
  const ist = alsZahl(hole("groesse")) ?? alsZahl(hole("inhalt"));
  const soll = probe.erwartet["main.py"];
  if (namen && !namen.includes("main.py")) {
    if (soll !== undefined) {
      punkt("board-main", "main.py", "fehlt", "fehlt",
        "Codelia hat ein Programm übertragen, aber auf dem Calliope liegt keine main.py: Die Übertragung ist nicht angekommen. Übertrage noch einmal. Passiert es wieder, nimm die .hex-Datei und sag deiner Lehrkraft Bescheid.");
    } else {
      punkt("board-main", "main.py", "warnung", "fehlt",
        "Auf dem Calliope liegt noch kein Programm von Codelia. Übertrage eines mit „Übertragen“.");
    }
  } else if (ist === null) {
    punkt("board-main", "main.py", "warnung", "Größe unbekannt",
      "Dieser Calliope sagt nicht, wie groß main.py ist. Ob beim Übertragen alles angekommen ist, lässt sich so nicht prüfen.");
  } else if (soll === undefined) {
    punkt("board-main", "main.py", "ok", `${ist} Bytes`);
  } else if (ist === soll) {
    punkt("board-main", "main.py", "ok", `${ist} Bytes, gleich lang wie übertragen`);
  } else {
    punkt("board-main", "main.py", "fehlt", `${ist} statt ${soll} Bytes`,
      "Beim Übertragen ist etwas verloren gegangen. Übertrage noch einmal. Passiert es wieder, nimm die .hex-Datei und sag deiner Lehrkraft Bescheid.");
  }

  // Kann dieses Board die Größe einer Datei nennen? Ohne das kann Codelia nach dem Übertragen nicht zurücklesen.
  // Ein „No such file“ heißt: Die Funktion gibt es, nur die Datei fehlt.
  const groesse = hole("groesse");
  const groesseGeht = groesse?.ok === true || /ENOENT/.test(groesse?.wert ?? "");
  punkt("board-groesse", "Dateigröße lesen", groesseGeht ? "ok" : "warnung", groesseGeht ? "geht" : "geht nicht",
    "Diese Firmware kennt os.size nicht oder meldet einen Fehler. Codelia kann deshalb nach dem Übertragen nicht zurücklesen, ob alles angekommen ist.");

  const speicher = alsZahl(hole("speicher"));
  punkt("board-speicher", "Freier Speicher", speicher === null ? "warnung" : "ok",
    speicher === null ? "unbekannt" : `${Math.round(speicher / 1024)} KB`,
    "Die Firmware nennt den freien Speicher nicht.");
  return punkte;
}
