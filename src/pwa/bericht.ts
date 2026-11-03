// Der Bericht vom Gerät: ein Text zum Einfügen in eine Nachricht, damit sich ein Ergebnis auswerten
// lässt, ohne das Gerät zu haben. Er enthält den Gerätecheck, die Probe am Calliope und das
// Übertragungsprotokoll — keine Projekte und keine Programme. Von den Dateien auf dem Calliope stehen nur
// main.py und die Treiber von Codelia mit Namen da; fremde Dateien erscheinen als „…“ (boardProbe.ts).

import type { BoardProbe } from "../device/boardProbe";
import { bewerteProbe } from "./boardpruefung";
import type { Pruefpunkt, Stand } from "./geraetepruefung";

export interface Berichtsangaben {
  version: string;
  zeit: Date;
  adresse: string;
  browser: string;
  bildschirm: string;
  /** Der Gerätecheck; leer, wenn er nicht gelaufen ist. */
  punkte: Pruefpunkt[];
  /** Die Probe am Calliope; null, wenn sie nicht gelaufen ist. */
  board: BoardProbe | null;
  /** Das Übertragungsprotokoll, älteste Zeile zuerst. */
  protokoll: string[];
}

const ZEICHEN: Record<Stand, string> = { ok: "✓", warnung: "!", fehlt: "✗" };

const BOARD_STAND: Record<BoardProbe["stand"], string> = {
  ok: "hat geantwortet",
  "keine-antwort": "keine Antwort der rohen REPL",
  "nicht-verbunden": "nicht verbunden",
  beschaeftigt: "beschäftigt (eine Übertragung lief)",
};

function datumUhrzeit(zeit: Date): string {
  const zweistellig = (n: number) => String(n).padStart(2, "0");
  return `${zeit.getFullYear()}-${zweistellig(zeit.getMonth() + 1)}-${zweistellig(zeit.getDate())} ${zweistellig(zeit.getHours())}:${zweistellig(zeit.getMinutes())}`;
}

export function baueBericht(a: Berichtsangaben): string {
  const z: string[] = [
    `Codelia ${a.version} – Bericht vom Gerät`,
    `Zeit: ${datumUhrzeit(a.zeit)}`,
    `Adresse: ${a.adresse}`,
    `Browser: ${a.browser}`,
    `Bildschirm: ${a.bildschirm}`,
    "",
    "Gerätecheck",
  ];
  if (a.punkte.length) for (const p of a.punkte) z.push(`${ZEICHEN[p.stand]} ${p.name}: ${p.kurz}`);
  else z.push("(nicht ausgeführt)");

  z.push("", "Calliope mini");
  if (!a.board) {
    z.push("(nicht geprüft)");
  } else {
    z.push(`Stand: ${BOARD_STAND[a.board.stand]}`);
    for (const m of a.board.messungen) z.push(`${m.ok ? "✓" : "✗"} ${m.id}: ${m.wert}`);
    const erwartet = Object.entries(a.board.erwartet);
    z.push(
      erwartet.length
        ? `Zuletzt übertragen: ${erwartet.map(([name, bytes]) => `${name} ${bytes} Bytes`).join(", ")}`
        : "Zuletzt übertragen: (seit dem Verbinden nichts)",
    );
    for (const p of bewerteProbe(a.board)) z.push(`${ZEICHEN[p.stand]} ${p.name}: ${p.kurz}`);
  }

  z.push("", `Übertragungsprotokoll (${a.protokoll.length} ${a.protokoll.length === 1 ? "Zeile" : "Zeilen"})`);
  if (a.protokoll.length) z.push(...a.protokoll);
  else z.push("(leer)");
  return `${z.join("\n")}\n`;
}

/** Was nur der Browser weiß; getrennt von baueBericht, damit der Bericht ohne Browser testbar bleibt. */
export function leseGeraeteangaben(): Pick<Berichtsangaben, "adresse" | "browser" | "bildschirm"> {
  return {
    // Ohne Suchteil: Der kann eine Aufgabendatei nennen.
    adresse: `${window.location.origin}${window.location.pathname}`,
    browser: navigator.userAgent,
    bildschirm: `${window.innerWidth}×${window.innerHeight}, Faktor ${window.devicePixelRatio}`,
  };
}
