import type { Ansicht } from "./useAnsicht";

/** Umschalter „Blöcke“ / „Simulator“; sichtbar wird er nur auf schmalen Bildschirmen (per Stylesheet). */
export function AnsichtUmschalter({ ansicht, setAnsicht }: { ansicht: Ansicht; setAnsicht: (neu: Ansicht) => void }) {
  return (
    <div className="ansicht-umschalter" role="group" aria-label="Ansicht">
      <button
        aria-pressed={ansicht === "editor"}
        className={ansicht === "editor" ? "ist-aktiv" : undefined}
        onClick={() => setAnsicht("editor")}
      >
        Blöcke
      </button>
      <button
        aria-pressed={ansicht === "simulator"}
        className={ansicht === "simulator" ? "ist-aktiv" : undefined}
        onClick={() => setAnsicht("simulator")}
      >
        Simulator
      </button>
    </div>
  );
}
