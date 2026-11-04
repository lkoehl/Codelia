import { useCallback, useRef, useState, type MutableRefObject } from "react";
import * as Blockly from "blockly";
import { FORMAT_VERSION, ladeProjekt, speichereProjekt, SpeicherKonflikt, type Projekt } from "./storage";
import { bittePersistenz } from "./speicher";
import { leerlaufApi } from "../ui/leerlauf";
import type { Toast } from "../ui/hinweise";
import type { useProjektStand } from "./useProjektStand";

const AUTOSAVE_DELAY_MS = 1200;

interface Optionen {
  workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>;
  stand: ReturnType<typeof useProjektStand>;
  /** Meldet das Projekt dem Ordner „Projekte“ zum Mitschreiben (useOrdner). */
  ordnerSpiegle: (projekt: Projekt, sofort?: boolean) => void;
  setToast: (meldung: Toast) => void;
}

/**
 * Speichert das offene Projekt: sofort (`speichereAktuell`) oder nach einer Ruhepause (`scheduleAutosave`), und kennt
 * den Zustand dazu: ob ein anderes Fenster das Projekt geändert hat (`konflikt`) und ob das Speichern gelang
 * (`speicherstatus`).
 *
 * Besitzt weder Name, Kennung, Version noch die Merker „ungesichert“ und „bearbeitet“; die liegen in useProjektStand,
 * dieser Hook verändert sie nur über die Referenzen. Alle Funktionen sind useCallback und lesen nur Referenzen und
 * Setter: Zuhörer, Zeitgeber und der Effekt, der beim Verlassen speichert, melden sich nur einmal an und sähen sonst
 * einen veralteten Stand. Darum steht `stand` (ein neues Objekt je Rendern) in keiner Abhängigkeitsliste, und die
 * Referenzen werden hier aus ihm gelöst.
 */
export function useAutospeichern({ workspaceRef, stand, ordnerSpiegle, setToast }: Optionen) {
  const { aktuellRef, wechseltRef, dirtyRef, bearbeitetRef, revRef, stufeRef, aufgabeRef, bereicheRef } = stand;
  const saveTimerRef = useRef<number | undefined>(undefined);
  const saveIdleRef = useRef<number | undefined>(undefined);
  const [konflikt, setKonflikt] = useState<"geaendert" | "geloescht" | null>(null);
  const [speicherstatus, setSpeicherstatus] = useState<"offen" | "gespeichert" | "fehler">("offen");
  // Bei jedem Rendern nachziehen: Die stabilen Funktionen unten sollen immer die aktuelle Fassung des Ordners aufrufen,
  // auch wenn dessen Funktion eine neue Identität bekommt.
  const ordnerSpiegelRef = useRef(ordnerSpiegle);
  ordnerSpiegelRef.current = ordnerSpiegle;

  const speichereAktuell = useCallback((optionen: { ueberschreiben?: boolean } = {}) => {
    const ws = workspaceRef.current;
    const { id, name: aktuellerName } = aktuellRef.current;
    if (!ws || !id) return false;
    let projekt: Projekt | undefined;
    try {
      projekt = {
        id,
        formatVersion: FORMAT_VERSION,
        name: aktuellerName,
        workspace: Blockly.serialization.workspaces.save(ws),
        geaendertAm: new Date().toISOString(),
        rev: revRef.current,
        stufe: stufeRef.current,
        ...(aufgabeRef.current ? { aufgabe: aufgabeRef.current } : {}),
        ...bereicheRef.current,
      };
      revRef.current = speichereProjekt(projekt, optionen);
      ordnerSpiegelRef.current({ ...projekt, rev: revRef.current });
      dirtyRef.current = false;
      setKonflikt(null);
      setSpeicherstatus("gespeichert");
      void bittePersistenz();
      return true;
    } catch (fehler) {
      setSpeicherstatus("fehler");
      if (fehler instanceof SpeicherKonflikt) {
        setKonflikt(fehler.grund);
        return false;
      }
      // Ist der Browserspeicher voll, ist der Ordner „Projekte“ genau die Sicherung für diesen Fall.
      if (projekt) ordnerSpiegelRef.current({ ...projekt, rev: revRef.current });
      setToast({
        kind: "error",
        text:
          "Dein Projekt konnte nicht gespeichert werden. Der Browserspeicher ist voll oder nicht verfügbar. Sichere dein Projekt als Datei.",
      });
      return false;
    }
  }, []);

  /** Beim bloßen Öffnen eines vorhandenen Projekts wird nichts neu geschrieben. */
  const speichereWennNeu = useCallback(() => {
    if (ladeProjekt(aktuellRef.current.id)) setSpeicherstatus("gespeichert");
    else speichereAktuell();
  }, [speichereAktuell]);

  const brichGeplantesSpeichernAb = useCallback(() => {
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = undefined;
    const leerlauf = leerlaufApi();
    if (saveIdleRef.current !== undefined && leerlauf.cancelIdleCallback) {
      leerlauf.cancelIdleCallback(saveIdleRef.current);
      saveIdleRef.current = undefined;
    }
  }, []);

  const scheduleAutosave = useCallback(() => {
    dirtyRef.current = true;
    bearbeitetRef.current = true;
    setSpeicherstatus((vorher) => vorher === "fehler" ? vorher : "offen");
    brichGeplantesSpeichernAb();
    saveTimerRef.current = window.setTimeout(() => {
      const speichernWennFrei = () => {
        saveIdleRef.current = undefined;
        const ws = workspaceRef.current;
        if (!ws || wechseltRef.current) return;
        if (ws.isDragging()) {
          saveTimerRef.current = window.setTimeout(speichernWennFrei, 250);
          return;
        }
        speichereAktuell();
      };

      const leerlauf = leerlaufApi();
      if (leerlauf.requestIdleCallback) {
        saveIdleRef.current = leerlauf.requestIdleCallback(speichernWennFrei, {
          timeout: 2000,
        });
      } else {
        saveTimerRef.current = window.setTimeout(speichernWennFrei, 0);
      }
    }, AUTOSAVE_DELAY_MS);
  }, [brichGeplantesSpeichernAb, speichereAktuell]);

  return { konflikt, setKonflikt, speicherstatus, speichereAktuell, speichereWennNeu, brichGeplantesSpeichernAb, scheduleAutosave };
}
