import { useEffect, useState } from "react";
import type { useAktualisierung } from "../pwa/useAktualisierung";
import type { CalliopeSteuerung } from "../device/useCalliope";
import type { useCalliopeBluetooth } from "../device/useCalliopeBluetooth";

export interface Toast {
  kind: "ok" | "error";
  text: string;
}

type Aktualisierung = ReturnType<typeof useAktualisierung>;
type Bluetooth = ReturnType<typeof useCalliopeBluetooth>;
type MeldungSetzen = (meldung: Toast | null | ((bisher: Toast | null) => Toast | null)) => void;

/**
 * Die eine Meldung, die oben im Bild steht.
 *
 * Gibt den rohen Setter weiter, nicht eine eigene Funktion: Der Offline-Hinweis
 * braucht die Updater-Form, damit eine Meldung, die im selben Zug eintrifft, gewinnt.
 * Der Hook besitzt nur die Meldung; die Wirkungen unten hängen sie ein und aus.
 */
export function useMeldung() {
  const [toast, setToast] = useState<Toast | null>(null);
  return { toast, setToast };
}

/** Meldet einmal, dass Codelia jetzt auch ohne Internet läuft. */
export function useOfflineHinweis(aktualisierung: Aktualisierung, toast: Toast | null, setToast: MeldungSetzen) {
  useEffect(() => {
    // Der Hinweis ist nie wichtiger als eine Meldung, die gerade steht (Fehler, aber auch das Ergebnis einer Wiederherstellung):
    // Er wartet, bis keine mehr da ist. Früher löste er jede „ok“-Meldung ab, und ein Ergebnis, das im selben Zug fertig wurde,
    // kam nie auf den Bildschirm.
    if (!aktualisierung.offlineBereit || toast) return;
    // Hat sich im selben Zug doch eine Meldung eingereiht, gewinnt sie.
    setToast((bisher) => bisher ?? { kind: "ok", text: "Codelia läuft jetzt auch ohne Internet." });
    aktualisierung.offlineQuittieren();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aktualisierung.offlineBereit, toast]);
}

/** Zeigt Fehler des USB- und des Bluetooth-Geräts als Meldung und schließt sie dort. */
export function useGeraeteFehler(mini: CalliopeSteuerung, bluetooth: Bluetooth, setToast: MeldungSetzen) {
  useEffect(() => {
    if (!mini.fehler) return;
    setToast({ kind: "error", text: mini.fehler });
    mini.fehlerSchliessen();
  }, [mini.fehler, mini.fehlerSchliessen]);

  useEffect(() => {
    if (!bluetooth.fehler) return;
    setToast({ kind: "error", text: bluetooth.fehler });
    bluetooth.fehlerSchliessen();
  }, [bluetooth.fehler, bluetooth.fehlerSchliessen]);
}

/** Nimmt jede Meldung nach acht Sekunden wieder weg. */
export function useMeldungsFrist(toast: Toast | null, setToast: MeldungSetzen) {
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(t);
  }, [toast]);
}
