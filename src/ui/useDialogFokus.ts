// Für Fenster, die über der Seite stehen: Der Fokus gehört beim Öffnen ins Fenster, Tab bleibt
// darin, Escape schließt, und beim Schließen kehrt der Fokus dorthin zurück, wo er vorher war.
// Ohne das landet jemand mit der Tastatur hinter dem Fenster auf Blöcken, die er nicht sieht.
// Alle Fenster benutzen ihn, auch „Projekte“; dort bleibt nur der Wechsel der Reiter mit den Pfeiltasten
// und das Escape im Fenster selbst (ohne Schließen-Funktion hier schließt der Hook nichts).

import { useEffect, useRef } from "react";

const FOKUSBAR =
  'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';

/** Offene Fenster, das oberste zuletzt: Nur dieses reagiert auf Tab und Escape. */
const offeneFenster: HTMLElement[] = [];

/**
 * Gibt einen Verweis für das Fenster zurück. Den Anfangsfokus bekommt das Element, das `anfangsfokus`
 * liefert (nur für Fenster, deren erstes Ziel nicht im Markup markiert werden soll), sonst das Element mit
 * `data-anfangsfokus`, sonst das erste bedienbare. Bei Fragen mit einer zerstörerischen
 * Antwort (Ersetzen, Zurücksetzen) gehört der Anfangsfokus auf die harmlose Antwort.
 */
export function useDialogFokus<T extends HTMLElement>(
  onSchliessen?: () => void,
  anfangsfokus?: () => HTMLElement | null | undefined,
) {
  const verweis = useRef<T>(null);
  const schliessen = useRef(onSchliessen);
  schliessen.current = onSchliessen;
  const anfang = useRef(anfangsfokus);
  anfang.current = anfangsfokus;

  useEffect(() => {
    const fenster = verweis.current;
    if (!fenster) return;
    const davor = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    offeneFenster.push(fenster);
    (anfang.current?.() ?? fenster.querySelector<HTMLElement>("[data-anfangsfokus]") ?? fenster.querySelector<HTMLElement>(FOKUSBAR))?.focus();

    const beiTaste = (e: KeyboardEvent) => {
      if (offeneFenster[offeneFenster.length - 1] !== fenster) return;
      if (e.key === "Escape") {
        schliessen.current?.();
        return;
      }
      if (e.key !== "Tab") return;
      const elemente = Array.from(fenster.querySelectorAll<HTMLElement>(FOKUSBAR))
        .filter((element) => element.getClientRects().length > 0);
      const erstes = elemente[0];
      const letztes = elemente[elemente.length - 1];
      if (!erstes || !letztes) return;
      const aktiv = document.activeElement;
      if (!fenster.contains(aktiv)) {
        e.preventDefault();
        (e.shiftKey ? letztes : erstes).focus();
      } else if (e.shiftKey && aktiv === erstes) {
        e.preventDefault();
        letztes.focus();
      } else if (!e.shiftKey && aktiv === letztes) {
        e.preventDefault();
        erstes.focus();
      }
    };
    window.addEventListener("keydown", beiTaste);
    return () => {
      window.removeEventListener("keydown", beiTaste);
      const stelle = offeneFenster.lastIndexOf(fenster);
      if (stelle >= 0) offeneFenster.splice(stelle, 1);
      if (davor?.isConnected) davor.focus();
    };
  }, []);

  return verweis;
}
