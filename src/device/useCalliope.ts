// React-Anbindung für die WebUSB-Verbindung zum Calliope mini 3.
import { useCallback, useEffect, useRef, useState } from "react";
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
  const verbindungRef = useRef<CalliopeVerbindung | null>(null);

  useEffect(() => {
    if (!unterstuetzt) return;
    const verbindung = new CalliopeVerbindung({
      onStatus: setStatus,
      onFortschritt: setFortschritt,
      onSeriell: (text) => setAusgabe((vorher) => kuerzeAusgabe(vorher + text)),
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
    setSeriellNichtVerfuegbar(false);
    await verbindungRef.current?.verbinden();
  }, []);

  const trennen = useCallback(async () => {
    await verbindungRef.current?.trennen();
  }, []);

  const uebertragen = useCallback(async (hex: string, dateien: Record<string, string>) => {
    setFehler(null);
    return (await verbindungRef.current?.uebertragen(hex, dateien)) ?? false;
  }, []);

  const ausgabeLeeren = useCallback(() => setAusgabe(""), []);
  const fehlerSchliessen = useCallback(() => setFehler(null), []);

  return {
    unterstuetzt,
    status,
    fortschritt,
    ausgabe,
    seriellNichtVerfuegbar,
    fehler,
    verbinden,
    trennen,
    uebertragen,
    ausgabeLeeren,
    fehlerSchliessen,
  };
}
