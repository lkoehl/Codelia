// Eine Lehrkraft macht aus dem offenen Programm eine Aufgabe für die Klasse:
// Titel und Text eingeben, Bereiche des Werkzeugkastens wählen, Datei speichern.
import { type FormEvent, useState } from "react";
import { bereichsnamen } from "../blocks/toolbox";
import { SchliessenIcon } from "../icons";
import { InfoIcon } from "../ui/InfoIcon";
import { useDialogFokus } from "../ui/useDialogFokus";
import { MAX_SCHRITTE, MAX_TEXT, MAX_TITEL, pruefeEntwurf, type AufgabenEntwurf } from "./aufgabe";

interface Props {
  titelVorschlag: string;
  onSpeichern: (entwurf: AufgabenEntwurf) => void;
  onSchliessen: () => void;
}

export function AufgabeErstellenDialog({ titelVorschlag, onSpeichern, onSchliessen }: Props) {
  const bereiche = bereichsnamen();
  const [titel, setTitel] = useState(titelVorschlag.slice(0, MAX_TITEL));
  const [ziel, setZiel] = useState("");
  const [schritte, setSchritte] = useState("");
  const [zusatz, setZusatz] = useState("");
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set(bereiche));
  const [fehler, setFehler] = useState<string | null>(null);
  // Fokus nur beim Öffnen (nicht bei jedem neuen Zeichnen der Seite), Tab bleibt im Fenster, Escape schließt.
  const fensterRef = useDialogFokus<HTMLFormElement>(onSchliessen);
  const schritteZaehler = schritte.split("\n").map((z) => z.trim()).filter(Boolean).length;

  function umschalten(name: string) {
    setGewaehlt((vorher) => {
      const neu = new Set(vorher);
      if (neu.has(name)) neu.delete(name); else neu.add(name);
      return neu;
    });
  }

  function absenden(event: FormEvent) {
    event.preventDefault();
    const zeilen = schritte.split("\n").map((z) => z.trim()).filter(Boolean);
    const alleErlaubt = gewaehlt.size === bereiche.length;
    const entwurf: AufgabenEntwurf = {
      titel: titel.trim(),
      ziel: ziel.trim() || undefined,
      schritte: zeilen,
      zusatz: zusatz.trim() || undefined,
      // Alles angehakt heißt: keine Einschränkung, es gilt die Stufe.
      kategorien: alleErlaubt ? undefined : bereiche.filter((b) => gewaehlt.has(b)),
    };
    // Dieselben Grenzen wie beim Öffnen: Was hier durchgeht, lässt sich auch wieder lesen.
    const meldung = pruefeEntwurf(entwurf) ?? (gewaehlt.size ? null : "Erlaube mindestens einen Bereich.");
    if (meldung) return setFehler(meldung);
    onSpeichern(entwurf);
  }

  return (
    <div className="dialog-hintergrund" role="presentation">
      <form
        ref={fensterRef}
        className="dialog aufgabe-dialog"
        onSubmit={absenden}
        role="dialog"
        aria-modal="true"
        aria-labelledby="aufgabe-dialog-titel"
      >
        <div className="dialog-kopf">
          <h2 id="aufgabe-dialog-titel">
            Aufgabe für die Klasse{" "}
            <InfoIcon thema="Aufgabe für die Klasse">
              <p>Das offene Programm wird zum Startprogramm. Schülerinnen und Schüler öffnen die Datei in Codelia („Datei öffnen“) und bekommen ein eigenes Projekt mit dieser Aufgabe.</p>
              <p>Die Einschränkung der Bereiche ist eine Hilfe für den Unterricht, kein Schutz.</p>
            </InfoIcon>
          </h2>
          <button type="button" className="icon-btn" onClick={onSchliessen} aria-label="Schließen" title="Schließen">
            <SchliessenIcon />
          </button>
        </div>

        <label className="form-label" htmlFor="aufgabe-titel">Titel</label>
        <input id="aufgabe-titel" data-anfangsfokus className="form-input" value={titel} maxLength={MAX_TITEL} onChange={(e) => { setTitel(e.target.value); setFehler(null); }} />

        <label className="form-label" htmlFor="aufgabe-ziel">Ziel (ein Satz, freiwillig)</label>
        <input id="aufgabe-ziel" className="form-input" value={ziel} maxLength={MAX_TEXT} onChange={(e) => setZiel(e.target.value)} placeholder="Du kannst …" />

        <label className="form-label" htmlFor="aufgabe-schritte">
          Schritte (eine Zeile je Schritt, höchstens {MAX_SCHRITTE})
          {schritteZaehler > MAX_SCHRITTE && <strong className="form-fehler"> · jetzt {schritteZaehler}</strong>}
        </label>
        <textarea id="aufgabe-schritte" className="form-input" rows={5} value={schritte} onChange={(e) => { setSchritte(e.target.value); setFehler(null); }} />

        <label className="form-label" htmlFor="aufgabe-zusatz">Zusatzaufgabe (freiwillig)</label>
        <input id="aufgabe-zusatz" className="form-input" value={zusatz} maxLength={MAX_TEXT} onChange={(e) => setZusatz(e.target.value)} />

        <fieldset className="aufgabe-bereiche">
          <legend className="form-label">
            Erlaubte Bereiche{" "}
            <InfoIcon thema="Erlaubte Bereiche">
              <p>Nur angehakte Bereiche erscheinen im Werkzeugkasten. Alles angehakt bedeutet: keine Einschränkung.</p>
            </InfoIcon>
          </legend>
          <div className="aufgabe-bereiche-liste">
            {bereiche.map((name) => (
              <label key={name}>
                <input type="checkbox" checked={gewaehlt.has(name)} onChange={() => { umschalten(name); setFehler(null); }} />
                {name}
              </label>
            ))}
          </div>
        </fieldset>

        {fehler && <p className="form-fehler" role="alert">{fehler}</p>}
        <div className="dialog-aktionen dialog-aktionen-rechts">
          <button type="button" className="btn-secondary" onClick={onSchliessen}>Abbrechen</button>
          <button type="submit" className="btn-primary">Aufgabendatei speichern</button>
        </div>
      </form>
    </div>
  );
}
