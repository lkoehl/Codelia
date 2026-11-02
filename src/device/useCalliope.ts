// React-Anbindung für die WebUSB-Verbindung zum Calliope mini 3.
import { useCallback, useEffect, useRef, useState } from "react";
import { findeBoardFehler, type BoardFehler } from "./boardFehler";
import {
  CalliopeVerbindung,
  webUsbUnterstuetzt,
  type Uebertragungsweg,
  type Verbindungsstatus,
} from "./calliope";

/** Obergrenze für die serielle Ausgabe, damit lange Läufe den Speicher nicht volllaufen lassen. */
const MAX_ZEICHEN = 20000;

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
  ausgabeLeeren: () => void;
  fehlerSchliessen: () => void;
}

export function useCalliope(): CalliopeSteuerung {
  const unterstuetzt = webUsbUnterstuetzt();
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
    const verbindung = new CalliopeVerbindung({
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
    });
    verbindungRef.current = verbindung;
    return () => {
      verbindung.aufraeumen();
      verbindungRef.current = null;
    };
  }, [unterstuetzt]);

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
    ausgabeLeeren,
    fehlerSchliessen,
  };
}
