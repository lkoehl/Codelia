// Eine Lehrkraft macht aus dem offenen Programm eine Aufgabe für die Klasse:
// Titel und Text eingeben, Bereiche des Werkzeugkastens wählen, Datei speichern.
import { type FormEvent, useEffect, useRef, useState } from "react";
import { bereichsnamen } from "../blocks/toolbox";
import { SchliessenIcon } from "../icons";
import { InfoIcon } from "../ui/InfoIcon";
import type { AufgabenEntwurf } from "./aufgabe";

interface Props {
  titelVorschlag: string;
  onSpeichern: (entwurf: AufgabenEntwurf) => void;
  onSchliessen: () => void;
}

export function AufgabeErstellenDialog({ titelVorschlag, onSpeichern, onSchliessen }: Props) {
  const bereiche = bereichsnamen();
  const [titel, setTitel] = useState(titelVorschlag);
  const [ziel, setZiel] = useState("");
  const [schritte, setSchritte] = useState("");
  const [zusatz, setZusatz] = useState("");
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set(bereiche));
  const [fehler, setFehler] = useState<string | null>(null);
  const titelRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titelRef.current?.focus();
    const beiTaste = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSchliessen();
    };
    window.addEventListener("keydown", beiTaste);
    return () => window.removeEventListener("keydown", beiTaste);
  }, [onSchliessen]);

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
    if (!titel.trim()) return setFehler("Gib der Aufgabe einen Titel.");
    if (!zeilen.length) return setFehler("Schreibe mindestens einen Schritt, eine pro Zeile.");
    if (!gewaehlt.size) return setFehler("Erlaube mindestens einen Bereich.");
    const alleErlaubt = gewaehlt.size === bereiche.length;
    onSpeichern({
      titel: titel.trim(),
      ziel: ziel.trim() || undefined,
      schritte: zeilen,
      zusatz: zusatz.trim() || undefined,
      // Alles angehakt heißt: keine Einschränkung, es gilt die Stufe.
      kategorien: alleErlaubt ? undefined : bereiche.filter((b) => gewaehlt.has(b)),
    });
  }

  return (
    <div className="dialog-hintergrund" role="presentation">
      <form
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
        <input id="aufgabe-titel" ref={titelRef} className="form-input" value={titel} maxLength={100} onChange={(e) => { setTitel(e.target.value); setFehler(null); }} />

        <label className="form-label" htmlFor="aufgabe-ziel">Ziel (ein Satz, freiwillig)</label>
        <input id="aufgabe-ziel" className="form-input" value={ziel} maxLength={600} onChange={(e) => setZiel(e.target.value)} placeholder="Du kannst …" />

        <label className="form-label" htmlFor="aufgabe-schritte">Schritte (eine Zeile je Schritt)</label>
        <textarea id="aufgabe-schritte" className="form-input" rows={5} value={schritte} onChange={(e) => { setSchritte(e.target.value); setFehler(null); }} />

        <label className="form-label" htmlFor="aufgabe-zusatz">Zusatzaufgabe (freiwillig)</label>
        <input id="aufgabe-zusatz" className="form-input" value={zusatz} maxLength={600} onChange={(e) => setZusatz(e.target.value)} />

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
