import { useEffect, useRef, type MutableRefObject } from "react";
import { letzteSicherung } from "./sicherung";
import { PROJEKT_PRAEFIX } from "./speicher";
import { listeProjekte } from "./storage";
import type { Toast } from "../ui/hinweise";
import type { useProjektStand } from "./useProjektStand";

// Drei Wirkungen rund ums Speichern. Sie hängen sich nur einmal an (Abhängigkeiten [] oder die stabile Speicherfunktion)
// und lesen den Projektstand darum ausschließlich über Referenzen und Setter, nie über Werte aus dem Rendern.

/**
 * Einmal pro Sitzung ein leiser Tipp, wenn lange nichts als Datei gesichert wurde.
 * Besitzt nur den Merker „Tipp schon gezeigt“; ob bearbeitet wurde, sagt `bearbeitetRef` aus useProjektStand.
 */
export function useSicherungsTipp(bearbeitetRef: MutableRefObject<boolean>, setToast: (meldung: Toast) => void) {
  const sicherungsTippGezeigtRef = useRef(false);

  // Einmal pro Sitzung ein leiser Tipp, wenn lange nichts als Datei gesichert wurde.
  useEffect(() => {
    const pruefe = window.setInterval(() => {
      if (sicherungsTippGezeigtRef.current || !bearbeitetRef.current) return;
      const zuletzt = letzteSicherung();
      if (zuletzt && Date.now() - zuletzt.getTime() < 30 * 60_000) return;
      sicherungsTippGezeigtRef.current = true;
      setToast({ kind: "ok", text: "Tipp: Sichere dein Projekt auch als Datei (Projekte → Projektdatei sichern)." });
    }, 5 * 60_000);
    return () => window.clearInterval(pruefe);
  }, []);
}

/**
 * Hält die Liste der Projekte und den Konflikt-Hinweis auf dem Stand des Browserspeichers, wenn ein anderes Fenster
 * schreibt. Liest von `stand` nur Referenzen und den Setter der Liste; das Ergebnisobjekt selbst ist bei jedem
 * Rendern neu und gehört nicht in die Abhängigkeiten.
 */
export function useFremdaenderungen(stand: ReturnType<typeof useProjektStand>, setKonflikt: (grund: "geaendert" | "geloescht") => void) {
  const { aktuellRef, revRef, setEintraege } = stand;

  // Andere Fenster schreiben in denselben Browserspeicher: Liste auffrischen
  // und merken, wenn das offene Projekt dort geändert oder gelöscht wurde.
  useEffect(() => {
    const beiAenderung = (event: StorageEvent) => {
      if (!event.key?.startsWith(PROJEKT_PRAEFIX)) return;
      setEintraege(listeProjekte());
      if (event.key !== PROJEKT_PRAEFIX + aktuellRef.current.id) return;
      if (event.newValue === null) {
        setKonflikt("geloescht");
        return;
      }
      try {
        const rev = (JSON.parse(event.newValue) as { rev?: unknown }).rev;
        if (rev !== revRef.current) setKonflikt("geaendert");
      } catch { /* beschädigter Eintrag: der nächste Speicherversuch meldet es */ }
    };
    window.addEventListener("storage", beiAenderung);
    return () => window.removeEventListener("storage", beiAenderung);
  }, []);
}

/**
 * Speichert beim Verlassen der Seite, was noch nicht gespeichert ist. Die Speicherfunktion kommt aus useAutospeichern
 * und behält ihre Identität; sonst meldete sich der Zuhörer bei jedem Rendern neu an.
 */
export function useSpeichernBeimVerlassen(
  wechseltRef: MutableRefObject<boolean>,
  dirtyRef: MutableRefObject<boolean>,
  speichereAktuell: () => boolean,
) {
  // Der verzögerte Autosave wird beim Verlassen zuverlässig vorgezogen. Am iPad kann der Wechsel in eine andere App enden,
  // ohne dass pagehide kommt; dort ist das Verstecken der Seite das einzige Zeichen, und es kommt rechtzeitig.
  useEffect(() => {
    const beimVerlassenSpeichern = () => {
      if (!wechseltRef.current && dirtyRef.current) speichereAktuell();
    };
    const beiSichtbarkeit = () => {
      if (document.visibilityState === "hidden") beimVerlassenSpeichern();
    };
    window.addEventListener("pagehide", beimVerlassenSpeichern);
    document.addEventListener("visibilitychange", beiSichtbarkeit);
    return () => {
      window.removeEventListener("pagehide", beimVerlassenSpeichern);
      document.removeEventListener("visibilitychange", beiSichtbarkeit);
    };
  }, [speichereAktuell]);
}
