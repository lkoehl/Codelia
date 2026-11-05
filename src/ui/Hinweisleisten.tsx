import { InfoIcon } from "./InfoIcon";
import type { CalliopeSteuerung } from "../device/useCalliope";
import type { useCalliopeBluetooth } from "../device/useCalliopeBluetooth";
import type { useAutospeichern } from "../project/useAutospeichern";
import type { useAktualisierung } from "../pwa/useAktualisierung";
import type { useMeldung } from "./hinweise";

interface Props {
  aktualisierung: ReturnType<typeof useAktualisierung>;
  mini: CalliopeSteuerung;
  bluetooth: ReturnType<typeof useCalliopeBluetooth>;
  autosave: ReturnType<typeof useAutospeichern>;
  alsKopieWeiterarbeiten: () => void;
  handleExportieren: () => void;
  setToast: ReturnType<typeof useMeldung>["setToast"];
}

/**
 * Die Leisten zwischen Kopfleiste und Editor, in dieser Reihenfolge: neue Version, Fehler vom Calliope, Konflikt mit
 * einem anderen Fenster, Speicherfehler. Die Bedingungen stehen im JSX, weil sie sich gegenseitig ausschließen oder
 * überlagern (der Speicherfehler weicht dem Konflikt); die Reihenfolge ist die Reihenfolge auf dem Bildschirm.
 */
export function Hinweisleisten({
  aktualisierung, mini, bluetooth, autosave, alsKopieWeiterarbeiten, handleExportieren, setToast,
}: Props) {
  const { konflikt, speicherstatus, speichereAktuell } = autosave;
  return (
    <>
      {aktualisierung.neueVersion && (
        <div className="update-banner" role="status">
          <span>Eine neue Version von Codelia ist bereit.</span>
          <button
            className="text-btn"
            // Mitten in einer Übertragung würde das Neuladen den Calliope aus dem Takt bringen.
            disabled={mini.status === "uebertraegt" || bluetooth.status === "uebertraegt"}
            onClick={() => {
              // Erst sichern, dann neu laden: Nichts geht verloren.
              if (speichereAktuell()) void aktualisierung.aktualisieren();
              else setToast({ kind: "error", text: "Erst muss dein Projekt gesichert sein. Schau auf die Meldung oben." });
            }}
          >
            Jetzt aktualisieren
          </button>
          <button className="text-btn" onClick={aktualisierung.spaeter}>Später</button>
        </div>
      )}

      {mini.boardFehler && (
        <div className="save-recovery" role="alert">
          <span>Fehler auf dem Calliope: {mini.boardFehler.text}</span>
          <InfoIcon thema="Fehlermeldung des Calliope">
            <p>Originalmeldung (für die Lehrkraft):</p>
            <pre className="fehler-roh">{mini.boardFehler.roh}</pre>
            {mini.boardFehler.zeile !== null && <p>Zeile {mini.boardFehler.zeile} im erzeugten Python-Programm.</p>}
          </InfoIcon>
          <button className="text-btn" onClick={mini.boardFehlerSchliessen}>Schließen</button>
        </div>
      )}

      {konflikt && <div className="save-recovery" role="alert">
        <span>{konflikt === "geloescht"
          ? "Dieses Projekt wurde in einem anderen Fenster gelöscht."
          : "Dieses Projekt wurde in einem anderen Fenster geändert."}</span>
        <button className="text-btn" onClick={() => speichereAktuell({ ueberschreiben: true })}>Meine Version behalten</button>
        <button className="text-btn" onClick={alsKopieWeiterarbeiten}>Als Kopie speichern</button>
      </div>}

      {speicherstatus === "fehler" && !konflikt && <div className="save-recovery" role="alert">
        <span>Deine letzten Änderungen sind noch nicht gesichert.</span>
        <button className="text-btn" onClick={handleExportieren}>Projektdatei sichern</button>
        <button className="text-btn" onClick={() => speichereAktuell()}>Erneut speichern</button>
      </div>}
    </>
  );
}
