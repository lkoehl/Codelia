import type { MutableRefObject } from "react";
import * as Blockly from "blockly";
import { FORMAT_VERSION, aenderungszeitFuerAbzug, ladeProjekt, listeProjekte, type Projekt } from "./storage";
import { exportiereProjekt, exportiereProjektsammlung } from "./file";
import { ordnerSicherungMeldung } from "./ordner";
import { leseKuerzel } from "./sicherung";
import type { Toast } from "../ui/hinweise";
import type { useOrdner } from "./useOrdner";
import type { useProjektStand } from "./useProjektStand";

interface Optionen {
  workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>;
  stand: ReturnType<typeof useProjektStand>;
  ordner: ReturnType<typeof useOrdner>;
  setToast: (meldung: Toast) => void;
}

/**
 * Das Sichern nach außen: das offene Projekt als Datei (`handleExportieren`), alle Projekte als eine Sicherungsdatei
 * (`handleAlleSichern`) und alle Projekte in den Ordner „Projekte“ (`handleOrdnerVerbinden`, `handleOrdnerErlaubnis`).
 * Das offene Projekt kommt dabei immer mit dem Stand des Bildschirms, auch wenn der Browserspeicher voll ist.
 *
 * Hat keinen eigenen Zustand und besitzt auch keinen der Projektzustände: Namen, Stufe, Aufgabe, Bereiche und den
 * Ungesichert-Merker liest er nur über die Referenzen aus useProjektStand, die Verbindung zum Ordner kommt aus useOrdner.
 *
 * Die Funktionen laufen nach einem Klick und sind Funktionsdeklarationen, die bei jedem Rendern neu erzeugt werden.
 * `sichereAlleInOrdner` folgt aber auch dem Verbinden und dem Erneuern der Erlaubnis, nachdem der Browser gefragt hat; es
 * liest deshalb die Referenzen und nie einen Zustandswert aus dem Rendern. Das Ergebnisobjekt `stand` steht in keiner
 * Abhängigkeitsliste.
 */
export function useProjektSicherung({ workspaceRef, stand, ordner, setToast }: Optionen) {
  const { aktuellRef, dirtyRef, revRef, stufeRef, aufgabeRef, bereicheRef } = stand;

  function aktuellesProjekt(): Projekt | null {
    const ws = workspaceRef.current;
    if (!ws) return null;
    return {
      ...aktuellRef.current, formatVersion: FORMAT_VERSION,
      workspace: Blockly.serialization.workspaces.save(ws),
      geaendertAm: aenderungszeitFuerAbzug(dirtyRef.current, ladeProjekt(aktuellRef.current.id)?.geaendertAm),
      ...bereicheRef.current, stufe: stufeRef.current,
      ...(aufgabeRef.current ? { aufgabe: aufgabeRef.current } : {}),
    };
  }

  function handleExportieren() {
    const projekt = aktuellesProjekt();
    if (projekt) exportiereProjekt(projekt, leseKuerzel());
  }

  async function handleOrdnerVerbinden() {
    const { fehler, abgebrochen } = await ordner.verbinden();
    if (abgebrochen) return;
    if (fehler) {
      setToast({ kind: "error", text: fehler });
      return;
    }
    await sichereAlleInOrdner();
  }

  async function handleOrdnerErlaubnis() {
    // Lehnt das Kind die Rückfrage des Browsers ab, ist nichts schiefgegangen, das es nicht selbst so gewollt hat.
    if ((await ordner.erlaubnisErneuern()).bereit) await sichereAlleInOrdner();
  }

  /** Alle gespeicherten Projekte, das offene mit seinem aktuellen Stand (auch wenn der Browserspeicher voll ist). */
  function alleProjekte(): Projekt[] {
    const aktuell = aktuellesProjekt();
    const projekte = listeProjekte()
      .filter((p) => p.id !== aktuell?.id)
      .map((eintrag) => ladeProjekt(eintrag.id))
      .filter((projekt): projekt is Projekt => projekt !== null);
    if (aktuell) projekte.unshift(aktuell);
    return projekte;
  }

  /** Nach dem Verbinden gehören alle Projekte in den Ordner, nicht nur das offene. */
  async function sichereAlleInOrdner() {
    const projekte = alleProjekte().map((p) => (p.id === aktuellRef.current.id ? { ...p, rev: revRef.current } : p));
    if (!projekte.length) return;
    const { geschrieben } = await ordner.spiegleAlle(projekte);
    setToast(ordnerSicherungMeldung(geschrieben, projekte.length));
  }

  function handleAlleSichern() {
    // Auch bei vollem Browserspeicher enthält der Download die letzten Änderungen.
    const projekte = alleProjekte();
    if (!projekte.length) return;
    try {
      exportiereProjektsammlung(projekte, leseKuerzel());
    } catch (fehler) {
      // Zu groß zum Wiederherstellen: Es wurde nichts heruntergeladen und nichts als „gesichert“ vermerkt.
      setToast({ kind: "error", text: fehler instanceof Error ? fehler.message : "Die Sicherung konnte nicht erstellt werden." });
      return;
    }
    setToast({ kind: "ok", text: `${projekte.length} ${projekte.length === 1 ? "Projekt wurde" : "Projekte wurden"} als Datei gesichert.` });
  }

  return { handleExportieren, handleOrdnerVerbinden, handleOrdnerErlaubnis, handleAlleSichern };
}
