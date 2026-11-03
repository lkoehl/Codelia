// Auswahlfenster für Projekte: anlegen, öffnen, umbenennen, duplizieren,
// löschen, als Datei sichern und wieder einlesen.
//
// Bewusst ein Fenster und kein Aufklappmenü: Auf dem iPad sind Menüs mit
// vielen kleinen Einträgen mühsam zu treffen.
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from "react";
import { DATEIENDUNG, SAMMLUNG_DATEIENDUNG } from "./file";
import { AUFGABE_DATEIENDUNG } from "./aufgabe";
import { ausprobierProgramme, type Beispielprogramm } from "./examples";
import { lernreihe } from "./lernreihe";
import type { ProjektEintrag } from "./storage";
import { liesOrdnerDatei, listeOrdnerDateien, ORDNERNAME, type OrdnerDatei, type OrdnerZustand } from "./ordner";
import { leseKuerzel, letzteSicherung, speichereKuerzel, vorZeit } from "./sicherung";
import { SchliessenIcon } from "../icons";
import { InfoIcon } from "../ui/InfoIcon";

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
  /** Aus dem offenen Programm eine Aufgabendatei für die Klasse machen. */
  onAufgabeErstellen: () => void;
  ordner: OrdnerZustand;
  onOrdnerVerbinden: () => void;
  onOrdnerErlaubnis: () => void;
  onOrdnerTrennen: () => void;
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
    onAufgabeErstellen,
    ordner,
    onOrdnerVerbinden,
    onOrdnerErlaubnis,
    onOrdnerTrennen,
    onSchliessen,
  } = props;

  const dialogRef = useRef<HTMLDivElement>(null);
  const reiterRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [reiter, setReiter] = useState(0);
  const aktuellesProjekt = eintraege.find((eintrag) => eintrag.id === aktuelleId);
  const dateiRef = useRef<HTMLInputElement>(null);
  const sammlungRef = useRef<HTMLInputElement>(null);
  const [loeschKandidat, setLoeschKandidat] = useState<string | null>(null);
  const [ordnerDateien, setOrdnerDateien] = useState<OrdnerDatei[] | null>(null);
  /** Der Ordner oder eine Datei darin ließ sich nicht lesen. Das ist nicht dasselbe wie ein leerer Ordner. */
  const [ordnerMeldung, setOrdnerMeldung] = useState<string | null>(null);
  const [kuerzel, setKuerzel] = useState(leseKuerzel);
  const sicherung = letzteSicherung();

  async function zeigeOrdnerDateien() {
    setOrdnerMeldung(null);
    try {
      setOrdnerDateien(await listeOrdnerDateien());
    } catch {
      setOrdnerDateien(null);
      setOrdnerMeldung(`Der Ordner „${ORDNERNAME}“ lässt sich gerade nicht lesen. Ist er noch verbunden und freigegeben?`);
    }
  }

  async function oeffneOrdnerDatei(name: string) {
    let datei: File;
    try {
      datei = await liesOrdnerDatei(name);
    } catch {
      // Die übrigen Dateien bleiben in der Liste; vielleicht lässt sich eine andere öffnen.
      setOrdnerMeldung("Diese Datei lässt sich im Ordner gerade nicht lesen.");
      return;
    }
    setOrdnerMeldung(null);
    onImportieren(datei);
  }

  // Wird der Ordner getrennt oder die Erlaubnis entzogen, gelten Liste und Lesewarnung nicht mehr.
  useEffect(() => {
    if (ordner.verbunden && ordner.bereit) return;
    setOrdnerDateien(null);
    setOrdnerMeldung(null);
  }, [ordner.verbunden, ordner.bereit]);

  useEffect(() => {
    const vorherigerFokus = document.activeElement;
    reiterRefs.current[0]?.focus();
    return () => {
      if (vorherigerFokus instanceof HTMLElement) vorherigerFokus.focus();
    };
  }, []);

  function wechsleReiter(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    let naechster: number;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowLeft":
        naechster = 1 - index;
        break;
      case "Home":
        naechster = 0;
        break;
      case "End":
        naechster = 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setLoeschKandidat(null);
    setReiter(naechster);
    reiterRefs.current[naechster]?.focus();
  }

  function halteFokusImDialog(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const elemente = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), summary, [tabindex="0"]',
    ) ?? []).filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0);
    const erstes = elemente[0];
    const letztes = elemente[elemente.length - 1];
    if (event.shiftKey && document.activeElement === erstes) {
      event.preventDefault();
      letztes?.focus();
    } else if (!event.shiftKey && document.activeElement === letztes) {
      event.preventDefault();
      erstes?.focus();
    }
  }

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
        ref={dialogRef}
        className="dialog projekt-dialog"
        onKeyDown={halteFokusImDialog}
        role="dialog"
        aria-modal="true"
        aria-label="Projekte"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-kopf">
          <h2>
            Projekte{" "}
            <InfoIcon thema="Wo deine Projekte liegen">
              <p>Alle Projekte liegen nur in diesem Browser. Es gibt kein Konto und keine Cloud.</p>
              <p>Sichere wichtige Projekte zusätzlich als Datei oder im Ordner „Projekte“.</p>
              <p>{sicherung ? `Zuletzt als Datei gesichert: ${vorZeit(sicherung)}.` : "Noch nicht als Datei gesichert."}</p>
            </InfoIcon>
          </h2>
          <button
            className="icon-btn"
            onClick={onSchliessen}
            aria-label="Schließen"
            title="Schließen"
          >
            <SchliessenIcon />
          </button>
        </div>

        <div className="projekt-reiter" role="tablist" aria-label="Projektansicht">
          {["Meine Projekte", "Beispiele"].map((titel, index) => (
            <button
              key={titel}
              ref={(element) => { reiterRefs.current[index] = element; }}
              id={`projekte-reiter-${index}`}
              role="tab"
              aria-selected={reiter === index}
              aria-controls={`projekte-inhalt-${index}`}
              tabIndex={reiter === index ? 0 : -1}
              onClick={() => { setReiter(index); setLoeschKandidat(null); }}
              onKeyDown={(event) => wechsleReiter(event, index)}
            >
              {titel}
            </button>
          ))}
        </div>

        <section id="projekte-inhalt-0" role="tabpanel" aria-labelledby="projekte-reiter-0" hidden={reiter !== 0}>
          <div className="dialog-aktionen">
            <button className="btn-primary" onClick={onNeu}>Neues Projekt</button>
            <button className="btn-secondary" onClick={() => dateiRef.current?.click()}>Datei öffnen</button>
          </div>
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

          {ordner.unterstuetzt && (
            <section className="projekt-ordner" aria-label={`Ordner „${ORDNERNAME}“`}>
              <div className="dialog-aktionen">
                {!ordner.verbunden && (
                  <button
                    className="btn-secondary"
                    onClick={onOrdnerVerbinden}
                    title={`Legt alle deine Projekte zusätzlich als Dateien in einem Ordner „${ORDNERNAME}“ ab.`}
                  >
                    Ordner „{ORDNERNAME}“ wählen
                  </button>
                )}
                {ordner.verbunden && !ordner.bereit && (
                  <button className="btn-secondary" onClick={onOrdnerErlaubnis} title="Der Browser fragt nach jedem Neustart erneut.">
                    Ordner „{ORDNERNAME}“ freigeben
                  </button>
                )}
                {ordner.verbunden && ordner.bereit && (
                  <>
                    <span className="ordner-status" role="status">Ordner „{ORDNERNAME}“ ✓</span>
                    <button className="btn-secondary" onClick={zeigeOrdnerDateien}>Aus Ordner öffnen</button>
                    <button className="text-btn" onClick={onOrdnerTrennen}>Trennen</button>
                  </>
                )}
              </div>
              {ordner.fehler && <p className="dialog-leer" role="alert">Der Ordner lässt sich gerade nicht beschreiben.</p>}
              {ordnerMeldung && <p className="dialog-leer" role="alert">{ordnerMeldung}</p>}
              {ordnerDateien && (ordnerDateien.length === 0 ? (
                <p className="dialog-leer">Keine Projektdateien im Ordner.</p>
              ) : (
                <ul className="projektliste">
                  {ordnerDateien.map((datei) => (
                    <li key={datei.name}>
                      <button className="projekt-oeffnen" onClick={() => oeffneOrdnerDatei(datei.name)}>
                        <span className="projekt-name">{datei.name.replace(DATEIENDUNG, "")}</span>
                        <span className="projekt-zeit">{datei.geaendert ? zeitpunkt(new Date(datei.geaendert).toISOString()) : ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
            </section>
          )}

          {aktuellesProjekt && (
            <section className="projekt-werkzeuge" aria-labelledby="aktuelles-projekt-titel">
              <h3 id="aktuelles-projekt-titel">Geöffnetes Projekt: {aktuellesProjekt.name}</h3>
              <div className="dialog-aktionen">
                <button className="btn-secondary" onClick={onDuplizieren}>Kopie anlegen</button>
                <button className="btn-secondary" onClick={onExportieren}>Projektdatei sichern</button>
              </div>
            </section>
          )}

          {aktuellesProjekt && (
            <details className="projekt-sicherung">
              <summary>Für Lehrkräfte</summary>
              <div className="dialog-aktionen">
                <button className="btn-secondary" onClick={onAufgabeErstellen}>Als Aufgabe für die Klasse speichern …</button>
              </div>
            </details>
          )}

          <details className="projekt-sicherung">
            <summary>Alle Projekte sichern</summary>
            <div className="dialog-aktionen">
              <button className="btn-secondary" onClick={onAlleSichern} disabled={eintraege.length === 0}>Alle Projekte sichern</button>
              <button className="btn-secondary" onClick={() => sammlungRef.current?.click()}>Sicherung wiederherstellen</button>
            </div>
          </details>
        </section>

        <section className="beispiele" id="projekte-inhalt-1" role="tabpanel" aria-labelledby="projekte-reiter-1" hidden={reiter !== 1}>
          <p className="beispiele-kopf">
            Lernreihe
            <InfoIcon thema="Lernreihe">
              <p>Elf Programme, die aufeinander aufbauen. Ein schon begonnenes Programm öffnet sich mit deinem Stand, sonst entsteht ein neues Projekt mit Aufgabe. Dein offenes Projekt bleibt unverändert.</p>
              <p>Bei Programmen „mit Lücke“ fehlt absichtlich etwas, das du ergänzen sollst.</p>
            </InfoIcon>
          </p>
          <ol className="beispielliste lernreihe">
            {lernreihe.map((beispiel) => (
              <li key={beispiel.id}>
                <span className="reihe-nummer" aria-hidden="true">{beispiel.reihe?.nummer}</span>
                <div>
                  <strong>
                    <span className="sr-only">{beispiel.reihe?.nummer}. </span>
                    {beispiel.name}
                    {beispiel.reihe?.luecke && <small className="reihe-luecke">mit Lücke</small>}
                  </strong>
                  <span>{beispiel.beschreibung}</span>
                </div>
                <button
                  className="btn-secondary"
                  aria-label={`Programm ${beispiel.reihe?.nummer}: ${beispiel.name} öffnen`}
                  onClick={() => onBeispielOeffnen(beispiel)}
                >
                  Öffnen
                </button>
              </li>
            ))}
          </ol>

          <p className="beispiele-kopf">
            Zum Ausprobieren am Calliope
            <InfoIcon thema="Ausprobier-Programme">
              <p>Kleine Programme, mit denen du Sensoren, Funk oder Motoren am Calliope prüfen kannst.</p>
            </InfoIcon>
          </p>
          <ul className="beispielliste">
            {ausprobierProgramme.map((beispiel) => (
              <li key={beispiel.id}>
                <div>
                  <strong>{beispiel.name}</strong>
                  <span>{beispiel.beschreibung}</span>
                  {beispiel.hinweis && <em>{beispiel.hinweis}</em>}
                </div>
                <button
                  className="btn-secondary"
                  aria-label={`${beispiel.name} öffnen`}
                  onClick={() => onBeispielOeffnen(beispiel)}
                >
                  Öffnen
                </button>
              </li>
            ))}
          </ul>
        </section>

        <input
          ref={dateiRef}
          type="file"
          accept={`${DATEIENDUNG},${AUFGABE_DATEIENDUNG},application/json`}
          hidden
          onChange={(e) => {
            const datei = e.target.files?.[0];
            e.target.value = "";
            if (datei) onImportieren(datei);
          }}
        />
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

        <div className="projekt-kuerzel-zeile">
          <label className="projekt-kuerzel" title="Wird vor den Dateinamen gesetzt, damit auf gemeinsamen Geräten nichts verwechselt wird.">
            Dein Kürzel{" "}
            <input
              value={kuerzel}
              maxLength={12}
              onChange={(e) => { setKuerzel(e.target.value); speichereKuerzel(e.target.value); }}
              placeholder="z. B. AB"
            />
          </label>
          <InfoIcon thema="Dein Kürzel" ausrichtung="rechts">
            <p>Nimm ein Kürzel, das nur du in deiner Klasse hast. Wer dasselbe Kürzel einträgt, teilt sich die Aufgaben mit dir.</p>
            <p>Trage es ein, bevor du eine Aufgabe zum ersten Mal öffnest. Sonst findet Codelia deine frühere Arbeit nicht in der Aufgabe. Sie steht aber weiter in der Liste.</p>
          </InfoIcon>
        </div>


      </div>
    </div>
  );
}
