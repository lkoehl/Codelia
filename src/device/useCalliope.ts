// React-Anbindung für die WebUSB-Verbindung zum Calliope mini 3.
import { useCallback, useEffect, useRef, useState } from "react";
import { findeBoardFehler, type BoardFehler } from "./boardFehler";
import type { BoardProbe } from "./boardProbe";
import {
  CalliopeVerbindung,
  webUsbUnterstuetzt,
  type CalliopeEinstellungen,
  type Uebertragungsweg,
  type Verbindungsstatus,
} from "./calliope";

/** Obergrenze für die serielle Ausgabe, damit lange Läufe den Speicher nicht volllaufen lassen. */
const MAX_ZEICHEN = 20000;

// Probelauf ohne Gerät: ?fakeboard in der Adresse ersetzt das USB-Gerät durch die
// Nachbildung aus fakeBoard.ts (Szenarien dort). Nur in der Entwicklung und im Testmodus
// — Vite setzt import.meta.env.DEV beim Bauen auf false, der Zweig samt dynamischem Import
// fällt weg, und die Nachbildung gelangt nie in die ausgelieferte Seite.
function fakeboardAngefordert(): boolean {
  if (!(import.meta.env.DEV || import.meta.env.MODE === "test")) return false;
  try {
    return new URLSearchParams(window.location.search).has("fakeboard");
  } catch {
    return false;
  }
}

async function ladeFakeboard(): Promise<CalliopeEinstellungen | undefined> {
  if (import.meta.env.DEV || import.meta.env.MODE === "test") {
    const { fakeboardAusAdresse } = await import("./fakeBoard");
    return fakeboardAusAdresse(window.location.search)?.verbindungsEinstellungen();
  }
  return undefined;
}

function kuerzeAusgabe(text: string): string {
  if (text.length <= MAX_ZEICHEN) return text;
  // An der nächsten Zeilengrenze abschneiden, damit keine halbe Zeile stehen bleibt.
  const rest = text.slice(text.length - MAX_ZEICHEN);
  const umbruch = rest.indexOf("\n");
  return umbruch === -1 ? rest : rest.slice(umbruch + 1);
}

export interface CalliopeSteuerung {
  unterstuetzt: boolean;
  status: Verbindungsstatus;
  /** 0 bis 1, nur während einer Übertragung aussagekräftig. */
  fortschritt: number;
  ausgabe: string;
  /** Verbindung steht, aber dieses Board lässt sich nicht mitlesen. */
  seriellNichtVerfuegbar: boolean;
  fehler: string | null;
  /** Das Programm auf dem Board ist abgestürzt (übersetzt). */
  boardFehler: BoardFehler | null;
  boardFehlerSchliessen: () => void;
  verbinden: () => Promise<void>;
  trennen: () => Promise<void>;
  uebertragen: (hex: string, dateien: Record<string, string>) => Promise<Uebertragungsweg>;
  /** Fragt das Board lesend nach Firmware, Dateien und der Größe von main.py (Gerätecheck). */
  pruefeBoard: () => Promise<BoardProbe>;
  /** Die letzten Zeilen von Verbinden und Übertragen, für den Bericht im Gerätecheck. */
  uebertragungsprotokoll: () => string[];
  ausgabeLeeren: () => void;
  fehlerSchliessen: () => void;
}

export function useCalliope(): CalliopeSteuerung {
  const fakeboard = fakeboardAngefordert();
  const unterstuetzt = fakeboard || webUsbUnterstuetzt();
  const [status, setStatus] = useState<Verbindungsstatus>(
    unterstuetzt ? "getrennt" : "nicht-unterstuetzt",
  );
  const [fortschritt, setFortschritt] = useState(0);
  const [ausgabe, setAusgabe] = useState("");
  const [seriellNichtVerfuegbar, setSeriellNichtVerfuegbar] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [boardFehler, setBoardFehler] = useState<BoardFehler | null>(null);
  // Nur die Ausgabe seit der letzten Übertragung zählt für Abstürze.
  const seitStartRef = useRef("");
  const verbindungRef = useRef<CalliopeVerbindung | null>(null);

  useEffect(() => {
    if (!unterstuetzt) return;
    let beendet = false;
    const starte = (einstellungen?: CalliopeEinstellungen) => {
      if (beendet) return;
      verbindungRef.current = new CalliopeVerbindung({
        onStatus: setStatus,
        onFortschritt: setFortschritt,
        onSeriell: (text) => {
          setAusgabe((vorher) => kuerzeAusgabe(vorher + text));
          seitStartRef.current = kuerzeAusgabe(seitStartRef.current + text);
          const gefunden = findeBoardFehler(seitStartRef.current);
          setBoardFehler((vorher) => gefunden && vorher?.roh !== gefunden.roh ? gefunden : vorher);
        },
        onSeriellNichtVerfuegbar: () => setSeriellNichtVerfuegbar(true),
        onFehler: setFehler,
      }, einstellungen);
    };
    // Das Fakeboard wird nachgeladen; ohne ?fakeboard entsteht die Verbindung sofort wie bisher.
    if (fakeboard) void ladeFakeboard().then(starte);
    else starte();
    return () => {
      beendet = true;
      verbindungRef.current?.aufraeumen();
      verbindungRef.current = null;
    };
  }, [unterstuetzt, fakeboard]);

  const verbinden = useCallback(async () => {
    setFehler(null);
    setBoardFehler(null);
    seitStartRef.current = "";
    setSeriellNichtVerfuegbar(false);
    await verbindungRef.current?.verbinden();
  }, []);

  const trennen = useCallback(async () => {
    await verbindungRef.current?.trennen();
  }, []);

  const uebertragen = useCallback(async (hex: string, dateien: Record<string, string>) => {
    setFehler(null);
    setBoardFehler(null);
    seitStartRef.current = "";
    return (await verbindungRef.current?.uebertragen(hex, dateien)) ?? false;
  }, []);

  const pruefeBoard = useCallback(
    async (): Promise<BoardProbe> =>
      (await verbindungRef.current?.pruefeBoard()) ?? { stand: "nicht-verbunden", messungen: [], erwartet: {} },
    [],
  );

  const uebertragungsprotokoll = useCallback(() => verbindungRef.current?.uebertragungsprotokoll() ?? [], []);

  const ausgabeLeeren = useCallback(() => setAusgabe(""), []);
  const fehlerSchliessen = useCallback(() => setFehler(null), []);
  const boardFehlerSchliessen = useCallback(() => {
    // Auch den Mitschnitt vergessen, sonst käme derselbe Absturz bei der nächsten Zeile zurück.
    seitStartRef.current = "";
    setBoardFehler(null);
  }, []);

  return {
    unterstuetzt,
    status,
    fortschritt,
    ausgabe,
    seriellNichtVerfuegbar,
    fehler,
    boardFehler,
    boardFehlerSchliessen,
    verbinden,
    trennen,
    uebertragen,
    pruefeBoard,
    uebertragungsprotokoll,
    ausgabeLeeren,
    fehlerSchliessen,
  };
}
