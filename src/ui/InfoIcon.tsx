// Ein kleines i-Zeichen, das auf Tippen, Klick oder Enter eine kurze Erklärung
// aufklappt. Gedacht für alles, was nicht dauerhaft auf dem Bildschirm stehen
// soll: Hinweise, Hintergründe, Schritt-für-Schritt-Anleitungen.
//
// Absichtlich kein reines Hover-Tooltip: Auf dem iPad gibt es kein Hover, und
// Tastaturbedienung muss genauso gehen. Escape oder ein Klick daneben schließt.

import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { InfoSymbol } from "../icons";

interface Props {
  /** Worum es geht; wird dem Screenreader als „Mehr Infos: …“ vorgelesen. */
  thema: string;
  children: ReactNode;
  /** Wohin sich die Erklärung öffnet; „rechts“ lässt sie nach links wachsen. */
  ausrichtung?: "links" | "rechts";
  className?: string;
}

/** Es ist immer nur eine Erklärung offen; ein neuer Aufruf schließt die vorige. */
let offeneErklaerung: (() => void) | null = null;

export function InfoIcon({ thema, children, ausrichtung = "links", className }: Props) {
  const [offen, setOffen] = useState(false);
  const id = useId();
  const huelleRef = useRef<HTMLSpanElement>(null);
  const knopfRef = useRef<HTMLButtonElement>(null);
  const blaseRef = useRef<HTMLSpanElement>(null);
  const [lage, setLage] = useState<{ top: number; left: number } | null>(null);

  // Die Erklärung hängt am Seitenende und wird neben dem Knopf platziert. So
  // schneidet sie kein Fenster ab, und Absätze darin sind überall erlaubt.
  useLayoutEffect(() => {
    if (!offen || !knopfRef.current || !blaseRef.current) return;
    const knopf = knopfRef.current.getBoundingClientRect();
    const blase = blaseRef.current.getBoundingClientRect();
    const rand = 8;
    const wunsch = ausrichtung === "rechts" ? knopf.right - blase.width : knopf.left;
    const left = Math.max(rand, Math.min(wunsch, window.innerWidth - blase.width - rand));
    const unten = knopf.bottom + 6;
    const top = unten + blase.height > window.innerHeight - rand ? Math.max(rand, knopf.top - blase.height - 6) : unten;
    setLage({ top, left });
  }, [offen, ausrichtung]);

  useEffect(() => {
    if (!offen) setLage(null);
  }, [offen]);

  useEffect(() => {
    if (!offen) return;
    const beiKlick = (e: PointerEvent) => {
      const ziel = e.target as Node;
      if (!huelleRef.current?.contains(ziel) && !blaseRef.current?.contains(ziel)) setOffen(false);
    };
    const beiTaste = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Ein umgebendes Fenster soll von diesem Escape nichts mitbekommen.
      e.stopPropagation();
      setOffen(false);
      const aktiv = document.activeElement;
      if (!aktiv || aktiv === document.body || aktiv === knopfRef.current || blaseRef.current?.contains(aktiv)) {
        knopfRef.current?.focus();
      }
    };
    // Die Erklärung steht fest an einer Stelle; Scrollen oder Drehen schließt sie.
    const schliessen = () => setOffen(false);
    const beiFokus = (e: FocusEvent) => {
      const ziel = e.target as Node | null;
      if (ziel && !huelleRef.current?.contains(ziel) && !blaseRef.current?.contains(ziel)) setOffen(false);
    };
    document.addEventListener("pointerdown", beiKlick);
    document.addEventListener("keydown", beiTaste);
    document.addEventListener("focusin", beiFokus);
    window.addEventListener("scroll", schliessen, true);
    window.addEventListener("resize", schliessen);
    offeneErklaerung?.();
    offeneErklaerung = schliessen;
    return () => {
      document.removeEventListener("pointerdown", beiKlick);
      document.removeEventListener("keydown", beiTaste);
      document.removeEventListener("focusin", beiFokus);
      window.removeEventListener("scroll", schliessen, true);
      window.removeEventListener("resize", schliessen);
      if (offeneErklaerung === schliessen) offeneErklaerung = null;
    };
  }, [offen]);

  return (
    <span ref={huelleRef} className={`info-icon${className ? ` ${className}` : ""}`}>
      <button
        ref={knopfRef}
        type="button"
        className="info-icon-btn"
        aria-label={`Mehr Infos: ${thema}`}
        aria-expanded={offen}
        aria-describedby={offen ? id : undefined}
        onClick={() => setOffen((o) => !o)}
      >
        <InfoSymbol />
      </button>
      {offen && createPortal(
        <span
          ref={blaseRef}
          id={id}
          role="note"
          className="info-popover"
          style={{ top: lage?.top ?? 0, left: lage?.left ?? 0, visibility: lage ? "visible" : "hidden" }}
        >
          {children}
        </span>,
        // Innerhalb eines Fensters bleibt die Erklärung im Fenster, damit Screenreader sie finden.
        knopfRef.current?.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]') ?? document.body,
      )}
    </span>
  );
}
