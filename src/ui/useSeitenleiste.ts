import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";

const SEITENLEISTE_BREITE_SPEICHER = "codelia-seitenleiste-breite-v1";
const SEITENLEISTE_OFFEN_SPEICHER = "codelia-seitenleiste-offen-v1";
export const SEITENLEISTE_MIN_BREITE = 288;
export const SEITENLEISTE_MAX_BREITE = 960;
const ARBEITSFLAECHE_MIN_BREITE = 416;

function leseEinstellung(schluessel: string): string | null {
  try { return localStorage.getItem(schluessel); } catch { return null; }
}

function ladeSeitenleistenBreite(): number {
  const gespeichert = Number(leseEinstellung(SEITENLEISTE_BREITE_SPEICHER));
  return Number.isFinite(gespeichert) && gespeichert >= SEITENLEISTE_MIN_BREITE &&
    gespeichert <= SEITENLEISTE_MAX_BREITE ? gespeichert : 400;
}

function ladeSeitenleisteOffen(): boolean {
  return leseEinstellung(SEITENLEISTE_OFFEN_SPEICHER) !== "false";
}

/**
 * Breite und Sichtbarkeit der Seitenleiste mit dem Simulator, samt Ziehen am Griff.
 * Der Hook besitzt nur diese Ansichtseinstellung; Projekt, Simulator und Aufgabe
 * liegen woanders. Die Werte werden im Browser gemerkt (persönliche Einstellung).
 */
export function useSeitenleiste() {
  const mainRef = useRef<HTMLElement>(null);
  const [seitenleisteOffen, setSeitenleisteOffen] = useState(ladeSeitenleisteOffen);
  const [seitenleistenBreite, setSeitenleistenBreite] = useState(ladeSeitenleistenBreite);
  const [seitenleistenResizeAktiv, setSeitenleistenResizeAktiv] = useState(false);

  // Die Arbeitsansicht ist eine persönliche Einstellung: Wer viel Platz für
  // Blöcke braucht, soll die Entscheidung nicht bei jedem Besuch neu treffen.
  useEffect(() => {
    try {
      localStorage.setItem(SEITENLEISTE_BREITE_SPEICHER, String(seitenleistenBreite));
      localStorage.setItem(SEITENLEISTE_OFFEN_SPEICHER, String(seitenleisteOffen));
    } catch { /* Die aktuelle Ansicht funktioniert auch ohne gespeicherte Präferenzen. */ }
  }, [seitenleistenBreite, seitenleisteOffen]);

  function begrenzeSeitenleistenBreite(breite: number) {
    const verfuegbar = mainRef.current?.clientWidth;
    const obereGrenze = verfuegbar
      ? Math.min(SEITENLEISTE_MAX_BREITE, verfuegbar - ARBEITSFLAECHE_MIN_BREITE)
      : SEITENLEISTE_MAX_BREITE;
    return Math.round(Math.min(Math.max(breite, SEITENLEISTE_MIN_BREITE), obereGrenze));
  }

  function starteSeitenleistenResize(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startBreite = seitenleistenBreite;
    setSeitenleistenResizeAktiv(true);
    event.currentTarget.setPointerCapture(event.pointerId);

    const beimBewegen = (bewegung: globalThis.PointerEvent) => {
      // Die Leiste liegt rechts: Ziehen nach links vergrößert sie.
      setSeitenleistenBreite(
        begrenzeSeitenleistenBreite(startBreite + startX - bewegung.clientX),
      );
    };
    const beimLoslassen = () => {
      setSeitenleistenResizeAktiv(false);
      window.removeEventListener("pointermove", beimBewegen);
      window.removeEventListener("pointerup", beimLoslassen);
    };

    window.addEventListener("pointermove", beimBewegen);
    window.addEventListener("pointerup", beimLoslassen, { once: true });
  }

  function passeSeitenleistenBreitePerTastaturAn(event: KeyboardEvent<HTMLDivElement>) {
    const schritt = event.shiftKey ? 64 : 24;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setSeitenleistenBreite((breite) => begrenzeSeitenleistenBreite(breite + schritt));
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setSeitenleistenBreite((breite) => begrenzeSeitenleistenBreite(breite - schritt));
    }
  }

  return {
    offen: seitenleisteOffen,
    setOffen: setSeitenleisteOffen,
    breite: seitenleistenBreite,
    resizeAktiv: seitenleistenResizeAktiv,
    mainRef,
    starteResize: starteSeitenleistenResize,
    passeBreiteAn: passeSeitenleistenBreitePerTastaturAn,
  };
}

export type Seitenleistensteuerung = ReturnType<typeof useSeitenleiste>;
