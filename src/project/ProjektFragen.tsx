import { FrageDialog } from "../ui/FrageDialog";
import { verlustSatz } from "./workspace";
import type { useAufgabenAblauf } from "./useAufgabenAblauf";
import type { useProjektImport } from "./useProjektImport";
import type { useProjektSitzung } from "./useProjektSitzung";

interface Props {
  sitzung: ReturnType<typeof useProjektSitzung>;
  dateien: ReturnType<typeof useProjektImport>;
  aufgabenAblauf: ReturnType<typeof useAufgabenAblauf>;
}

/**
 * Die Rückfragen beim Öffnen von Dateien, in der Reihenfolge, in der sie im Fenster stehen: Blöcke, die diese Version
 * nicht kennt (aus der Sitzung), „gibt es schon“, zwei Fassungen derselben Aufgabe (aus dem Aufgabenablauf) und die
 * Rückfrage bei einer Sicherung.
 */
export function ProjektFragen({ sitzung, dateien, aufgabenAblauf }: Props) {
  const { unbekanntFrage, setUnbekanntFrage } = sitzung;
  const { importFrage, setImportFrage, importErsetzen, importAlsKopie, sammlungFrage, setSammlungFrage } = dateien;
  const { fassungFrage, setFassungFrage, fassungNeuOeffnen, oeffneBisherigesAufgabenProjekt } = aufgabenAblauf;
  return (
    <>
      {unbekanntFrage && (
        <FrageDialog
          titelId="unbekannt-frage-titel"
          titel={`${unbekanntFrage.anzahl === 1 ? "Ein Block" : `${unbekanntFrage.anzahl} Blöcke`} fehlt in dieser Version`}
          onAbbrechen={() => setUnbekanntFrage(null)}
        >
          {unbekanntFrage.mitverloren > 0 && <p>{verlustSatz(unbekanntFrage.anzahl, unbekanntFrage.mitverloren)}</p>}
          <div className="dialog-aktionen">
            <button
              className="btn-primary"
              data-anfangsfokus
              onClick={() => { const { weiter } = unbekanntFrage; setUnbekanntFrage(null); weiter(); }}
            >
              Ohne diese Blöcke als Kopie öffnen
            </button>
            <button className="text-btn" onClick={() => setUnbekanntFrage(null)}>Abbrechen</button>
          </div>
        </FrageDialog>
      )}

      {importFrage && (
        <FrageDialog titelId="import-frage-titel" titel={`„${importFrage.name}“ gibt es schon`} onAbbrechen={() => setImportFrage(null)}>
          <div className="dialog-aktionen">
            <button className="btn-primary" onClick={() => importErsetzen(importFrage)}>Ersetzen</button>
            {/* „Ersetzen“ überschreibt das vorhandene Projekt: Der Fokus liegt auf der harmlosen Antwort. */}
            <button className="btn-secondary" data-anfangsfokus onClick={() => importAlsKopie(importFrage)}>Als Kopie öffnen</button>
            <button className="text-btn" onClick={() => setImportFrage(null)}>Abbrechen</button>
          </div>
        </FrageDialog>
      )}

      {fassungFrage && fassungFrage.neu.aufgabe && (
        <FrageDialog
          titelId="fassung-frage-titel"
          titel={`„${fassungFrage.neu.aufgabe.titel}“ gibt es schon in einer anderen Fassung`}
          onAbbrechen={() => setFassungFrage(null)}
        >
          <p>Die Datei ist anders als die Aufgabe, an der du schon arbeitest (die Lehrkraft hat sie vielleicht geändert). Dein bisheriger Stand geht in keinem Fall verloren.</p>
          <div className="dialog-aktionen">
            <button className="btn-primary" data-anfangsfokus onClick={() => fassungNeuOeffnen(fassungFrage.neu)}>Neue Fassung öffnen</button>
            <button
              className="btn-secondary"
              onClick={() => { const { bisheriges } = fassungFrage; setFassungFrage(null); oeffneBisherigesAufgabenProjekt(bisheriges); }}
            >
              Mit meinem Stand weitermachen
            </button>
            <button className="text-btn" onClick={() => setFassungFrage(null)}>Abbrechen</button>
          </div>
        </FrageDialog>
      )}

      {sammlungFrage && (
        <FrageDialog titelId="sammlung-frage-titel" titel={sammlungFrage.titel} onAbbrechen={() => setSammlungFrage(null)}>
          {sammlungFrage.zeilen.length > 0 && (
            <ul className="sammlung-liste">
              {sammlungFrage.zeilen.map((zeile, i) => <li key={i}>{zeile}</li>)}
            </ul>
          )}
          <div className="dialog-aktionen">
            <button
              className="btn-primary"
              data-anfangsfokus
              onClick={() => { const { weiter } = sammlungFrage; setSammlungFrage(null); weiter(); }}
            >
              {sammlungFrage.knopf}
            </button>
            <button className="text-btn" onClick={() => setSammlungFrage(null)}>Abbrechen</button>
          </div>
        </FrageDialog>
      )}
    </>
  );
}
