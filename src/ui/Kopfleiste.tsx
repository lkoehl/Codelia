import type { RefObject } from "react";
import type * as Blockly from "blockly";
import { STUFEN, istStufe, type Stufe } from "../blocks/toolbox";
import type { CalliopeSteuerung } from "../device/useCalliope";
import type { useCalliopeBluetooth } from "../device/useCalliopeBluetooth";
import { Uebertragungsleiste } from "../device/Uebertragungsleiste";
import type { useUebertragung } from "../device/useUebertragung";
import { BeamerIcon, HakenIcon, OrdnerIcon, WarnIcon } from "../icons";
import { schraenktEin } from "../project/aufgabe";
import { listeProjekte } from "../project/storage";
import { letzteSicherung, speichereStandardStufe, vorZeit } from "../project/sicherung";
import type { useAutospeichern } from "../project/useAutospeichern";
import type { useProjektSitzung } from "../project/useProjektSitzung";
import type { useProjektStand } from "../project/useProjektStand";
import { HerzMatrix } from "./HerzMatrix";
import type { Seitenleistensteuerung } from "./useSeitenleiste";

interface Props {
  workspaceRef: RefObject<Blockly.WorkspaceSvg | null>;
  stand: ReturnType<typeof useProjektStand>;
  autosave: ReturnType<typeof useAutospeichern>;
  sitzung: ReturnType<typeof useProjektSitzung>;
  seitenleiste: Seitenleistensteuerung;
  beamer: boolean;
  setBeamer: (aendere: (an: boolean) => boolean) => void;
  mini: CalliopeSteuerung;
  bluetooth: ReturnType<typeof useCalliopeBluetooth>;
  uebertragung: ReturnType<typeof useUebertragung>;
  setInfoDialogOffen: (offen: boolean) => void;
}

/**
 * Die Kopfzeile: Logo (öffnet „Über Codelia“), Projektname mit Speicherstand, Projekte-Knopf, Rückgängig/Wiederholen,
 * Beamer, Seitenleisten-Knopf, Stufenwahl und die Übertragungsleiste. Der Titel des Speicherstands liest bei jedem
 * Rendern aus dem Browserspeicher, wann zuletzt als Datei gesichert wurde; das Fenster „Über Codelia“ gehört App
 * (infoDialogOffen). Einen eigenen „Über“-Knopf gibt es nicht mehr: Das Logo öffnet das Fenster.
 */
export function Kopfleiste({
  workspaceRef, stand, autosave, sitzung, seitenleiste, beamer, setBeamer, mini, bluetooth, uebertragung, setInfoDialogOffen,
}: Props) {
  const { name, setEintraege, stufe, setStufe, aufgabe } = stand;
  const { speicherstatus, scheduleAutosave } = autosave;
  const { setDialogOffen } = sitzung;
  const sicherungZeit = letzteSicherung();
  const speicherTitel = speicherstatus === "fehler"
    ? "Nicht gespeichert · bitte als Datei sichern"
    : `Auf diesem Gerät gespeichert. ${sicherungZeit ? `Zuletzt als Datei gesichert: ${vorZeit(sicherungZeit)}.` : "Noch nicht als Datei gesichert."}`;

  return (
    <header className="topbar">
      <div className="topbar-project">
        <button
          type="button"
          className="brand"
          title="Über Codelia: Datenschutz, Lizenzen und Versionsstand"
          aria-label="Über Codelia: Datenschutz, Lizenzen und Versionsstand"
          onClick={() => setInfoDialogOffen(true)}
        >
          <HerzMatrix />
          <span className="brand-name" aria-hidden="true">Codelia</span>
        </button>
        <div className="project-heading">
          <input
            className="project-name"
            value={name}
            onChange={(e) => {
              const neuerName = e.target.value;
              stand.setzeName(neuerName);
              scheduleAutosave();
            }}
            placeholder="Projektname"
            aria-label="Projektname"
          />
          <span
            className={`save-status save-status-${speicherstatus}`}
            role="status"
            title={speicherTitel}
          >
            {speicherstatus === "gespeichert" ? (
              <><HakenIcon className="save-status-icon" /><span className="save-status-text">Gespeichert</span></>
            ) : speicherstatus === "fehler" ? (
              <><WarnIcon className="save-status-icon" /> <span>Nicht gespeichert</span></>
            ) : (
              <><span className="save-status-punkte" aria-hidden="true">…</span><span className="save-status-text">Speichert …</span></>
            )}
          </span>
        </div>
        <button
          className="btn-secondary project-open"
          onClick={() => {
            setEintraege(listeProjekte());
            setDialogOffen(true);
          }}
          title="Projekte verwalten: öffnen, neu anlegen, sichern"
        >
          <OrdnerIcon className="btn-icon" /> Projekte
        </button>
      </div>
      <div className="topbar-actions">
        <div className="topbar-tools" role="group" aria-label="Bearbeitung und Ansicht">
          <div className="knopf-paar">
          <button
            className="icon-btn"
            title="Rückgängig"
            aria-label="Rückgängig"
            onClick={() => workspaceRef.current?.undo(false)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M9 7 4 12l5 5M4 12h9a6 6 0 0 1 0 12h-3"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                transform="translate(0 -2)"
              />
            </svg>
          </button>
          <button
            className="icon-btn"
            title="Wiederholen"
            aria-label="Wiederholen"
            onClick={() => workspaceRef.current?.undo(true)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M15 7l5 5-5 5M20 12h-9a6 6 0 0 0 0 12h3"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                transform="translate(0 -2)"
              />
            </svg>
          </button>
          </div>
          <select
            className="stufe-wahl"
            value={schraenktEin(aufgabe) ? "aufgabe" : stufe}
            disabled={schraenktEin(aufgabe)}
            aria-label="Stufe: wie viele Blöcke der Werkzeugkasten zeigt"
            title={schraenktEin(aufgabe) ? "Die Aufgabe legt die Blöcke fest" : "Stufe: wie viele Blöcke der Werkzeugkasten zeigt"}
            onChange={(e) => {
              const neu = e.target.value;
              if (!istStufe(neu)) return;
              setStufe(neu);
              speichereStandardStufe(neu);
              scheduleAutosave();
            }}
          >
            {schraenktEin(aufgabe)
              // Die Aufgabe bestimmt die Blöcke; eine Stufe, die nicht gilt, soll nicht angezeigt werden.
              ? <option value="aufgabe">Aufgabe</option>
              : (Object.keys(STUFEN) as Stufe[]).map((id) => (
                <option key={id} value={id} title={STUFEN[id].beschreibung}>{STUFEN[id].name}</option>
              ))}
          </select>
          <button
            className={`icon-btn${beamer ? " ist-aktiv" : ""}`}
            title={beamer ? "Beamer-Ansicht ausschalten" : "Beamer-Ansicht: alles größer"}
            aria-label="Beamer-Ansicht"
            aria-pressed={beamer}
            onClick={() => setBeamer((an) => !an)}
          >
            <BeamerIcon />
          </button>
          <button
            className="icon-btn sidebar-toggle"
            title={seitenleiste.offen ? "Seitenleiste ausblenden" : "Seitenleiste einblenden"}
            aria-label={seitenleiste.offen ? "Seitenleiste ausblenden" : "Seitenleiste einblenden"}
            aria-controls="arbeits-seitenleiste"
            aria-expanded={seitenleiste.offen}
            onClick={() => seitenleiste.setOffen((offen) => !offen)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M4 5.5h16v13H4zM14 5.5v13M16.5 10l2 2-2 2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
        <Uebertragungsleiste mini={mini} bluetooth={bluetooth} uebertragung={uebertragung} />
      </div>
    </header>
  );
}
