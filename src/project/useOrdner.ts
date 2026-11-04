import { useCallback, useEffect, useRef, useState } from "react";
import {
  KEIN_ORDNER,
  ORDNERNAME,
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

export interface OrdnerOptionen {
  /**
   * Der Ordner lässt sich nicht (mehr) beschreiben. Wird einmal gemeldet, nicht bei jedem weiteren Versuch:
   * Das Fenster „Projekte“ zeigt es nur, wenn es offen ist, und die Kinder arbeiten im Editor.
   */
  beiProblem?: (text: string) => void;
}

/** Wie viele Projekte in den Ordner kamen und wie viele nicht. */
export interface Schreibergebnis {
  geschrieben: number;
  fehlgeschlagen: number;
}

export function useOrdner({ beiProblem }: OrdnerOptionen = {}) {
  const [zustand, setZustand] = useState<OrdnerZustand>(KEIN_ORDNER);
  const zustandRef = useRef(zustand);
  zustandRef.current = zustand;
  const timerRef = useRef<number | undefined>(undefined);
  /** Je Projekt der jüngste Stand, der noch in den Ordner muss. */
  const wartendRef = useRef(new Map<string, Projekt>());
  const beiProblemRef = useRef(beiProblem);
  beiProblemRef.current = beiProblem;
  /** Ein Problem ist gemeldet und seither ging noch nichts wieder durch. */
  const problemGemeldetRef = useRef(false);

  /** Schreibt die Projekte nacheinander in den Ordner und zählt mit. */
  const schreibeListe = useCallback(async (projekte: Projekt[]): Promise<Schreibergebnis & { ohneErlaubnis: boolean; fehler: boolean }> => {
    const ergebnis = { geschrieben: 0, fehlgeschlagen: 0, ohneErlaubnis: false, fehler: false };
    for (const projekt of projekte) {
      try {
        if (await schreibeProjektInOrdner(projekt, leseKuerzel())) {
          ergebnis.geschrieben++;
          setZustand((z) => z.fehler ? { ...z, fehler: false } : z);
        } else {
          ergebnis.fehlgeschlagen++;
          ergebnis.ohneErlaubnis = true;
          setZustand((z) => ({ ...z, bereit: false }));
        }
      } catch {
        ergebnis.fehlgeschlagen++;
        ergebnis.fehler = true;
        setZustand((z) => ({ ...z, fehler: true }));
      }
    }
    if (ergebnis.geschrieben > 0) problemGemeldetRef.current = false;
    return ergebnis;
  }, []);

  /** Der Hintergrundweg: schreibt, was wartet, und sagt es einmal, wenn es nicht klappt. */
  const schreibe = useCallback(async () => {
    const projekte = [...wartendRef.current.values()];
    wartendRef.current.clear();
    const ergebnis = await schreibeListe(projekte);
    if (!ergebnis.fehlgeschlagen || problemGemeldetRef.current) return;
    problemGemeldetRef.current = true;
    beiProblemRef.current?.(ergebnis.ohneErlaubnis
      ? `Der Ordner „${ORDNERNAME}“ ist nicht mehr freigegeben. Gib ihn im Fenster „Projekte“ wieder frei, sonst wird dort nichts gesichert.`
      : `Dein Projekt konnte nicht in den Ordner „${ORDNERNAME}“ geschrieben werden. Ist er noch da und freigegeben?`);
  }, [schreibeListe]);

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

  /**
   * Schreibt alle diese Projekte in einem Durchlauf nacheinander (nie mehrere Läufe zugleich) und sagt, wie viele
   * ankamen. Zum Verbinden und Erneuern der Erlaubnis: Dann soll der Ordner alle Projekte enthalten, nicht nur
   * die, die das Kind noch ändert.
   */
  const spiegleAlle = useCallback(async (projekte: Projekt[]): Promise<Schreibergebnis> => {
    for (const projekt of projekte) wartendRef.current.delete(projekt.id);
    const { geschrieben, fehlgeschlagen } = await schreibeListe(projekte);
    return { geschrieben, fehlgeschlagen };
  }, [schreibeListe]);

  /**
   * Wie `spiegleAlle`, aber nur bei bereitem Ordner (sonst `null`, es wird nichts versucht). Für Projekte, die entstehen,
   * während der Ordner schon verbunden ist und nicht aus dem Editor kommen, etwa aus einer wiederhergestellten Sicherung:
   * Sonst lägen sie im Browser und nicht im Ordner, bis jedes einzelne geöffnet und geändert wäre. Der Zustand wird erst
   * jetzt gelesen, nicht beim Aufruf einer Rückfrage davor.
   */
  const spiegleNeue = useCallback(async (projekte: Projekt[]): Promise<Schreibergebnis | null> => {
    if (!zustandRef.current.bereit || !projekte.length) return null;
    return spiegleAlle(projekte);
  }, [spiegleAlle]);

  /**
   * Antwort: Fehlertext oder null; `abgebrochen`, wenn das Kind den Ordnerdialog des Browsers geschlossen hat
   * (dann ist nichts verbunden, aber auch nichts schiefgegangen). Muss aus einem Klick kommen.
   */
  const verbinden = useCallback(async (): Promise<{ fehler: string | null; abgebrochen: boolean }> => {
    try {
      setZustand(await waehleOrdner());
      return { fehler: null, abgebrochen: false };
    } catch (fehler) {
      if (fehler instanceof DOMException && fehler.name === "AbortError") return { fehler: null, abgebrochen: true };
      return { fehler: "Der Ordner lässt sich nicht verwenden. Wähle einen anderen.", abgebrochen: false };
    }
  }, []);

  /** Gibt den neuen Zustand zurück: Hat das Kind die Rückfrage des Browsers abgelehnt, ist er nicht `bereit`. */
  const erlaubnisErneuern = useCallback(async (): Promise<OrdnerZustand> => {
    const neu = await erneuereErlaubnis();
    setZustand(neu);
    return neu;
  }, []);

  const trennen = useCallback(async () => {
    // Wer den Ordner selbst trennt, will keine Meldung über Änderungen, die nicht mehr hineingehen.
    window.clearTimeout(timerRef.current);
    wartendRef.current.clear();
    setZustand(await trenneOrdner());
  }, []);

  return { zustand, spiegle, spiegleAlle, spiegleNeue, verbinden, erlaubnisErneuern, trennen };
}
