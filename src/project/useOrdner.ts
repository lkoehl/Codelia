import { useCallback, useEffect, useRef, useState } from "react";
import {
  KEIN_ORDNER,
  erneuereErlaubnis,
  ladeOrdnerZustand,
  schreibeProjektInOrdner,
  trenneOrdner,
  waehleOrdner,
  type OrdnerZustand,
} from "./ordner";
import { leseKuerzel } from "./sicherung";
import type { Projekt } from "./storage";

/** Verzögerung, damit eine Folge schneller Änderungen nur einmal in den Ordner geschrieben wird. */
const SCHREIB_VERZOEGERUNG_MS = 2500;

export function useOrdner() {
  const [zustand, setZustand] = useState<OrdnerZustand>(KEIN_ORDNER);
  const zustandRef = useRef(zustand);
  zustandRef.current = zustand;
  const timerRef = useRef<number | undefined>(undefined);
  /** Je Projekt der jüngste Stand, der noch in den Ordner muss. */
  const wartendRef = useRef(new Map<string, Projekt>());

  const schreibe = useCallback(async () => {
    const projekte = [...wartendRef.current.values()];
    wartendRef.current.clear();
    for (const projekt of projekte) {
      try {
        const geschrieben = await schreibeProjektInOrdner(projekt, leseKuerzel());
        if (geschrieben) setZustand((z) => z.fehler ? { ...z, fehler: false } : z);
        else setZustand((z) => ({ ...z, bereit: false }));
      } catch {
        setZustand((z) => ({ ...z, fehler: true }));
      }
    }
  }, []);

  useEffect(() => {
    void ladeOrdnerZustand().then(setZustand);
    // Beim Verlassen oder Wegwechseln sofort schreiben, statt die Pause abzuwarten.
    const leere = () => { if (wartendRef.current.size) { window.clearTimeout(timerRef.current); void schreibe(); } };
    const beiSichtbarkeit = () => { if (document.visibilityState === "hidden") leere(); };
    window.addEventListener("pagehide", leere);
    document.addEventListener("visibilitychange", beiSichtbarkeit);
    return () => {
      window.clearTimeout(timerRef.current);
      window.removeEventListener("pagehide", leere);
      document.removeEventListener("visibilitychange", beiSichtbarkeit);
    };
  }, [schreibe]);

  /** Merkt das Projekt vor; geschrieben wird nach einer kurzen Ruhepause. */
  const spiegle = useCallback((projekt: Projekt, sofort = false) => {
    if (!sofort && !zustandRef.current.bereit) return;
    wartendRef.current.set(projekt.id, projekt);
    window.clearTimeout(timerRef.current);
    if (sofort) void schreibe();
    else timerRef.current = window.setTimeout(() => void schreibe(), SCHREIB_VERZOEGERUNG_MS);
  }, [schreibe]);

  /** Antwort: Fehlertext oder null. Muss aus einem Klick kommen. */
  const verbinden = useCallback(async (): Promise<string | null> => {
    try {
      setZustand(await waehleOrdner());
      return null;
    } catch (fehler) {
      if (fehler instanceof DOMException && fehler.name === "AbortError") return null;
      return "Der Ordner lässt sich nicht verwenden. Wähle einen anderen.";
    }
  }, []);

  const erlaubnisErneuern = useCallback(async () => setZustand(await erneuereErlaubnis()), []);
  const trennen = useCallback(async () => setZustand(await trenneOrdner()), []);

  return { zustand, spiegle, verbinden, erlaubnisErneuern, trennen };
}
