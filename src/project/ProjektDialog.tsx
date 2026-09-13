// Auswahlfenster für Projekte: anlegen, öffnen, umbenennen, duplizieren,
// löschen, als Datei sichern und wieder einlesen.
//
// Bewusst ein Fenster und kein Aufklappmenü: Auf dem iPad sind Menüs mit
// vielen kleinen Einträgen mühsam zu treffen.
import { useEffect, useRef, useState } from "react";
import { DATEIENDUNG, SAMMLUNG_DATEIENDUNG } from "./file";
import { beispielprogramme, type Beispielprogramm } from "./examples";
import type { ProjektEintrag } from "./storage";
import { SchliessenIcon } from "../icons";

interface Props {
  eintraege: ProjektEintrag[];
  aktuelleId: string | null;
  onOeffnen: (id: string) => void;
  onNeu: () => void;
  onDuplizieren: () => void;
  onLoeschen: (id: string) => void;
  onExportieren: () => void;
  onImportieren: (datei: File) => void;
  onAlleSichern: () => void;
  onSammlungImportieren: (datei: File) => void;
  onBeispielOeffnen: (beispiel: Beispielprogramm) => void;
  onSchliessen: () => void;
}

function zeitpunkt(iso: string): string {
  const datum = new Date(iso);
  if (Number.isNaN(datum.getTime())) return "";
  return datum.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ProjektDialog(props: Props) {
  const {
    eintraege,
    aktuelleId,
    onOeffnen,
    onNeu,
    onDuplizieren,
    onLoeschen,
    onExportieren,
    onImportieren,
    onAlleSichern,
    onSammlungImportieren,
    onBeispielOeffnen,
    onSchliessen,
  } = props;

  const dateiRef = useRef<HTMLInputElement>(null);
  const sammlungRef = useRef<HTMLInputElement>(null);
  const [loeschKandidat, setLoeschKandidat] = useState<string | null>(null);

  // Escape schließt — erwartetes Verhalten für ein Fenster dieser Art.
  useEffect(() => {
    function beiTaste(e: KeyboardEvent) {
      if (e.key === "Escape") onSchliessen();
    }
    window.addEventListener("keydown", beiTaste);
    return () => window.removeEventListener("keydown", beiTaste);
  }, [onSchliessen]);

  return (
    <div className="dialog-hintergrund" onClick={onSchliessen}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Projekte"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-kopf">
          <h2>Projekte</h2>
          <button
            className="icon-btn"
            onClick={onSchliessen}
            aria-label="Schließen"
            title="Schließen"
          >
            <SchliessenIcon />
          </button>
        </div>

        <div className="dialog-aktionen">
          <button className="btn-secondary" onClick={onNeu}>
            Neues Projekt
          </button>
          <button className="btn-secondary" onClick={onDuplizieren}>
            Kopie anlegen
          </button>
          <button className="btn-secondary" onClick={onExportieren}>
            Als Datei sichern
          </button>
          <button className="btn-primary" onClick={onAlleSichern}>
            Alle Projekte sichern
          </button>
          <button
            className="btn-secondary"
            onClick={() => dateiRef.current?.click()}
          >
            Datei öffnen
          </button>
          <input
            ref={dateiRef}
            type="file"
            accept={`${DATEIENDUNG},application/json`}
            hidden
            onChange={(e) => {
              const datei = e.target.files?.[0];
              // Zurücksetzen, damit dieselbe Datei erneut gewählt werden kann.
              e.target.value = "";
              if (datei) onImportieren(datei);
            }}
          />
          <button
            className="btn-secondary"
            onClick={() => sammlungRef.current?.click()}
          >
            Sicherung wiederherstellen
          </button>
          <input
            ref={sammlungRef}
            type="file"
            accept={`${SAMMLUNG_DATEIENDUNG},application/json`}
            hidden
            onChange={(e) => {
              const datei = e.target.files?.[0];
              e.target.value = "";
              if (datei) onSammlungImportieren(datei);
            }}
          />
        </div>

        <section className="beispiele" aria-labelledby="beispiele-titel">
          <h3 id="beispiele-titel">Beispiele zum Ausprobieren</h3>
          <p>
            Jedes Beispiel wird als neues Projekt angelegt. Dein offenes
            Projekt bleibt unverändert.
          </p>
          <ul className="beispielliste">
            {beispielprogramme.map((beispiel) => (
              <li key={beispiel.id}>
                <div>
                  <strong>{beispiel.name}</strong>
                  <span>{beispiel.beschreibung}</span>
                  {beispiel.hinweis && <em>{beispiel.hinweis}</em>}
                </div>
                <button
                  className="btn-secondary"
                  onClick={() => onBeispielOeffnen(beispiel)}
                >
                  Öffnen
                </button>
              </li>
            ))}
          </ul>
        </section>

        {eintraege.length === 0 ? (
          <p className="dialog-leer">Noch keine gespeicherten Projekte.</p>
        ) : (
          <ul className="projektliste">
            {eintraege.map((eintrag) => (
              <li
                key={eintrag.id}
                className={eintrag.id === aktuelleId ? "ist-offen" : undefined}
              >
                <button
                  className="projekt-oeffnen"
                  onClick={() => onOeffnen(eintrag.id)}
                  disabled={eintrag.id === aktuelleId}
                >
                  <span className="projekt-name">{eintrag.name}</span>
                  <span className="projekt-zeit">
                    {eintrag.id === aktuelleId
                      ? "gerade geöffnet"
                      : zeitpunkt(eintrag.geaendertAm)}
                  </span>
                </button>
                {loeschKandidat === eintrag.id ? (
                  <span className="loesch-frage">
                    Wirklich weg?
                    <button
                      className="text-btn text-btn-warnung"
                      onClick={() => {
                        onLoeschen(eintrag.id);
                        setLoeschKandidat(null);
                      }}
                    >
                      Ja, löschen
                    </button>
                    <button
                      className="text-btn"
                      onClick={() => setLoeschKandidat(null)}
                    >
                      Abbrechen
                    </button>
                  </span>
                ) : (
                  <button
                    className="text-btn"
                    onClick={() => setLoeschKandidat(eintrag.id)}
                    aria-label={`Projekt „${eintrag.name}“ löschen`}
                  >
                    Löschen
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <p className="dialog-fussnote">
          Alle Projekte liegen nur in diesem Browser — kein Konto, keine Cloud.
          „Alle Projekte sichern“ erzeugt eine Datei für Umzug oder Notfall.
        </p>
      </div>
    </div>
  );
}
