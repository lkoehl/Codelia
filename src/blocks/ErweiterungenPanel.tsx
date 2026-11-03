import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { HakenIcon, SchliessenIcon } from "../icons";
import { ERWEITERUNGEN, ZUSATZBEREICHE, type ErweiterungId, type ZusatzbereichId } from "./toolbox";

const BESCHREIBUNGEN: Record<ZusatzbereichId, string> = {
  listen: "Werte sammeln und sortieren.",
  funk: "Nachrichten von Mini zu Mini senden.",
  ton: "Töne, Melodien und Klänge spielen.",
  pins: "Bauteile anschließen und steuern.",
};

// Kleine Vektorillustrationen bleiben auch offline und auf Retina scharf.
const MOTIVE: Record<ErweiterungId | ZusatzbereichId, ReactNode> = {
  listen: <>
    <g transform="rotate(-8 120 65)">
      <rect x="62" y="22" width="116" height="86" rx="9" fill="currentColor" opacity=".15" stroke="none" />
      <path d="M91 42h59M91 65h43M91 88h53" />
      <circle cx="76" cy="42" r="2" /><circle cx="76" cy="65" r="2" /><circle cx="76" cy="88" r="2" />
    </g>
    <path d="m181 77 10 10-10 10M191 87h-24" />
  </>,
  funk: <>
    <rect x="34" y="49" width="48" height="49" rx="9" />
    <rect x="158" y="49" width="48" height="49" rx="9" />
    <path d="M57 64h2m10 0h1M57 76h2m10 0h1M173 64h2m10 0h1M173 76h2m10 0h1" />
    <path d="M98 55q22-23 44 0M106 65q14-15 28 0M114 75q6-7 12 0" />
    <path d="m74 29 7 7m87-7-7 7" opacity=".55" />
  </>,
  ton: <>
    <path d="M102 87V38l55-11v48M102 51l55-11" />
    <ellipse cx="89" cy="89" rx="13" ry="9" fill="currentColor" stroke="none" transform="rotate(-18 89 89)" />
    <ellipse cx="144" cy="77" rx="13" ry="9" fill="currentColor" stroke="none" transform="rotate(-18 144 77)" />
    <path d="M55 60v12m12-21v30m114-25v21m12-14v7" opacity=".55" />
  </>,
  pins: <>
    <path d="M59 43v24q0 21 24 21t24-21V42M133 88V65q0-23 24-23t24 23v22" />
    <path d="M51 30h16v17H51zM99 29h16v17H99zM125 85h16v17h-16zM173 83h16v17h-16z" fill="currentColor" stroke="none" />
    <path d="M59 22v8m48-9v8m26 73v8m48-10v8" />
  </>,
  bodenfeuchte: <>
    <path d="M51 76h91l-9 35H60z" fill="currentColor" opacity=".15" stroke="none" />
    <path d="M51 76h91M62 85l6 21h58l6-21M98 75V47" />
    <path d="M98 57C70 59 72 34 72 34s27-1 26 23ZM99 49c-1-25 25-27 25-27s3 25-25 27Z" fill="currentColor" opacity=".8" stroke="none" />
    <path d="M153 43v53m9-53v53M148 31h19v16h-19z" />
    <path d="M185 62s-10 12-10 18a10 10 0 0 0 20 0c0-6-10-18-10-18Z" fill="currentColor" stroke="none" opacity=".45" />
  </>,
  ultraschall: <>
    <rect x="42" y="43" width="109" height="55" rx="9" fill="currentColor" opacity=".15" stroke="none" />
    <circle cx="69" cy="69" r="17" /><circle cx="124" cy="69" r="17" />
    <circle cx="69" cy="69" r="8" opacity=".45" /><circle cx="124" cy="69" r="8" opacity=".45" />
    <path d="M74 103v7m15-7v7m15-7v7m15-7v7M170 53q13 16 0 32m15-43q22 27 0 54" />
  </>,
  co2: <>
    <path d="M76 91H60a19 19 0 0 1-1-38 28 28 0 0 1 53-12 22 22 0 0 1 29 19" opacity=".6" />
    <rect x="93" y="55" width="85" height="57" rx="9" fill="currentColor" opacity=".15" stroke="none" />
    <text x="135" y="90" textAnchor="middle" fill="currentColor" stroke="none" fontSize="27" fontWeight="700">CO₂</text>
    <path d="M181 33h17m-9-10h19M55 107h17" opacity=".6" />
  </>,
  servoboard: <>
    <rect x="56" y="55" width="79" height="52" rx="8" fill="currentColor" opacity=".15" stroke="none" />
    <path d="M64 62h62v37H64zM135 81h17q22 0 22-22V45" />
    <circle cx="95" cy="53" r="12" />
    <path d="M95 40V23m-7 0h14M83 53H64m0-7v14M107 53h18m0-7v14" />
    <path d="m157 33 17-9 17 9m-17-9v12" opacity=".65" />
  </>,
};

function Karte({ id, name, beschreibung, farbe, aktiv, gesperrt = false, onClick }: {
  id: ErweiterungId | ZusatzbereichId;
  name: string;
  beschreibung: string;
  farbe: string;
  aktiv: boolean;
  /** Die Aufgabe erlaubt diesen Bereich nicht: Ein Schalter, der nichts bewirkt, wäre irreführend. */
  gesperrt?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="erweiterung-karte"
      style={{ "--karten-farbe": farbe } as CSSProperties}
      aria-label={gesperrt ? `${name}: in dieser Aufgabe nicht erlaubt` : `${name} ${aktiv ? "entfernen" : "hinzufügen"}`}
      aria-describedby={`erweiterung-${id}-beschreibung`}
      aria-pressed={aktiv}
      data-aktiv={aktiv}
      disabled={gesperrt}
      title={gesperrt ? "In dieser Aufgabe nicht erlaubt" : aktiv ? `${name} entfernen` : `${name} hinzufügen`}
      onClick={onClick}
    >
      <span className="erweiterung-bild">
        <svg viewBox="0 0 240 130" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {MOTIVE[id]}
        </svg>
        <span className="erweiterung-status" aria-hidden="true">
          {aktiv ? <HakenIcon /> : <span>+</span>}
        </span>
      </span>
      <span className="erweiterung-text">
        <strong>{name}</strong>
        <span id={`erweiterung-${id}-beschreibung`}>{beschreibung}</span>
      </span>
    </button>
  );
}

export function ErweiterungenPanel({ erweiterungen, zusatzbereiche, gesperrteZusatzbereiche = [], onErweiterungToggle, onZusatzbereichToggle, onSchliessen }: {
  erweiterungen: readonly ErweiterungId[];
  zusatzbereiche: readonly ZusatzbereichId[];
  /** Bereiche, die eine eingeschränkte Aufgabe nicht erlaubt. */
  gesperrteZusatzbereiche?: readonly ZusatzbereichId[];
  onErweiterungToggle: (id: ErweiterungId) => void;
  onZusatzbereichToggle: (id: ZusatzbereichId) => void;
  onSchliessen: () => void;
}) {
  const schliessenRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { schliessenRef.current?.focus({ preventScroll: true }); }, []);

  return (
    <section className="erweiterungen-panel" aria-labelledby="erweiterungen-titel" onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onSchliessen();
      }
    }}>
      <header className="erweiterungen-kopf">
        <div>
          <h2 id="erweiterungen-titel">Erweiterungen</h2>
          <p>Neue Möglichkeiten für deinen Mini.</p>
        </div>
        <button ref={schliessenRef} type="button" className="erweiterungen-schliessen" onClick={onSchliessen} aria-label="Erweiterungen schließen">
          <SchliessenIcon />
        </button>
      </header>
      <div className="erweiterungen-scroll">
        <h3>Weitere Blöcke</h3>
        <div className="erweiterungen-raster">
          {(Object.keys(ZUSATZBEREICHE) as ZusatzbereichId[]).map((id) => (
            <Karte key={id} id={id} {...ZUSATZBEREICHE[id]} beschreibung={BESCHREIBUNGEN[id]} aktiv={zusatzbereiche.includes(id)} gesperrt={gesperrteZusatzbereiche.includes(id)} onClick={() => onZusatzbereichToggle(id)} />
          ))}
        </div>
        <h3>Sensoren & Motoren</h3>
        <div className="erweiterungen-raster">
          {(Object.keys(ERWEITERUNGEN) as ErweiterungId[]).map((id) => (
            <Karte key={id} id={id} {...ERWEITERUNGEN[id]} aktiv={erweiterungen.includes(id)} onClick={() => onErweiterungToggle(id)} />
          ))}
        </div>
      </div>
    </section>
  );
}
