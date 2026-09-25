import { useCallback, useEffect, useRef, useState } from "react";
import { CalliopeBluetooth, webBluetoothUnterstuetzt } from "./bluetooth";

type Status = "getrennt" | "verbindet" | "verbunden" | "uebertraegt";

export function useCalliopeBluetooth() {
  const unterstuetzt = webBluetoothUnterstuetzt();
  const [status, setStatus] = useState<Status>("getrennt");
  const [fortschritt, setFortschritt] = useState(0);
  const [fehler, setFehler] = useState<string | null>(null);
  const verbindung = useRef<CalliopeBluetooth | null>(null);

  useEffect(() => {
    if (!unterstuetzt) return;
    const ble = new CalliopeBluetooth({ onStatus: setStatus, onProgress: setFortschritt, onError: setFehler });
    verbindung.current = ble;
    return () => { ble.trennen(); verbindung.current = null; };
  }, [unterstuetzt]);

  const verbinden = useCallback(async () => {
    setFehler(null);
    await verbindung.current?.verbinden();
  }, []);
  const trennen = useCallback(() => verbindung.current?.trennen(), []);
  const uebertragen = useCallback(async (hex: string) => {
    setFehler(null);
    return (await verbindung.current?.uebertragen(hex)) ?? false;
  }, []);
  const fehlerSchliessen = useCallback(() => setFehler(null), []);

  return { unterstuetzt, status, fortschritt, fehler, verbinden, trennen, uebertragen, fehlerSchliessen };
}
