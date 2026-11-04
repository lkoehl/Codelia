import { useCallback, useRef, useState, type MutableRefObject } from "react";
import type * as Blockly from "blockly";
import { generateSimJs } from "../sim/generator";
import { simulatorEingaben, type SimulatorEingaben } from "../sim/inputs";
import { aktiveBloecke } from "../blocks/program";

const CODE_REFRESH_DELAY_MS = 180;

/**
 * Hält fest, was der Simulator vom Programm sieht: den Programmtext, die Eingaben, die er anbieten muss, und ob der
 * Arbeitsraum leer ist. Nach einer Änderung wird das erst nach einer kurzen Pause neu berechnet.
 *
 * Der Hook hat keine Wirkung. Er besitzt weder den Arbeitsraum noch die Sperre während eines Projektwechsels (beides
 * kommt als Referenz herein) und speichert nichts: Das Autosave ist eine eigene Ablaufsteuerung. `refresh` und
 * `scheduleCodeRefresh` bleiben über alle Renderings dieselben Funktionen, weil der Änderungs-Zuhörer des Arbeitsraums
 * sie nur ein einziges Mal beim Aufbau mitbekommt.
 */
export function useCodeVorschau(
  workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>,
  wechseltRef: MutableRefObject<boolean>,
) {
  const refreshTimerRef = useRef<number | undefined>(undefined);

  /** Dasselbe Programm als JavaScript für den Simulator; null bei Fehlern. */
  const [simCode, setSimCode] = useState<string | null>(null);
  const [eingaben, setEingaben] = useState<SimulatorEingaben | null>(null);
  const [isEmpty, setIsEmpty] = useState(false);

  const refresh = useCallback(() => {
    const ws = workspaceRef.current;
    if (!ws) return;
    // Der Simulator erhält seinen eigenen, vom unsichtbaren Python-Export
    // unabhängigen Programmstand.
    try {
      setSimCode(generateSimJs(ws));
    } catch {
      setSimCode(null);
    }
    setIsEmpty(aktiveBloecke(ws).length === 0);
    const neueEingaben = simulatorEingaben(ws);
    setEingaben((vorher) => JSON.stringify(vorher) === JSON.stringify(neueEingaben) ? vorher : neueEingaben);
  }, []);

  const scheduleCodeRefresh = useCallback(() => {
    window.clearTimeout(refreshTimerRef.current);
    const aktualisierenWennFrei = () => {
      const ws = workspaceRef.current;
      if (!ws || wechseltRef.current) return;
      // Ein Timer kann genau dann fällig werden, wenn der Nutzer den nächsten
      // Block schon in der Hand hat. Während eines Drags hat Responsiveness
      // Vorrang vor der nur informativen Codevorschau.
      if (ws.isDragging()) {
        refreshTimerRef.current = window.setTimeout(aktualisierenWennFrei, 100);
        return;
      }
      refresh();
    };
    refreshTimerRef.current = window.setTimeout(
      aktualisierenWennFrei,
      CODE_REFRESH_DELAY_MS,
    );
  }, [refresh]);

  /** Verwirft die geplante Aktualisierung: beim Abbau des Arbeitsraums und vor einem Projektwechsel, der selbst neu berechnet. */
  const bricheVorschauAb = useCallback(() => {
    window.clearTimeout(refreshTimerRef.current);
  }, []);

  return { simCode, eingaben, isEmpty, refresh, scheduleCodeRefresh, bricheVorschauAb };
}
