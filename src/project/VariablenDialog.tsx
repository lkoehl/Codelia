import type { FormEvent } from "react";
import { InfoIcon } from "../ui/InfoIcon";
import { useDialogFokus } from "../ui/useDialogFokus";

interface Props<T extends string> {
  art: "variable" | "liste";
  /** Die wählbaren Typen einer Variablen (bei einer Liste entfällt die Wahl). */
  typen: readonly T[];
  typ: T;
  name: string;
  fehler: string | null;
  onName: (name: string) => void;
  onTyp: (typ: T) => void;
  onAnlegen: (event: FormEvent<HTMLFormElement>) => void;
  onAbbrechen: () => void;
}

/** Das Fenster zum Anlegen einer Variablen oder Liste. Der Fokus gehört ins Namensfeld, Escape bricht ab. */
export function VariablenDialog<T extends string>({ art, typen, typ, name, fehler, onName, onTyp, onAnlegen, onAbbrechen }: Props<T>) {
  // Kein autoFocus am Feld: Der Hook merkt sich den Fokus von davor, und der wäre sonst schon das Feld selbst.
  const verweis = useDialogFokus<HTMLFormElement>(onAbbrechen);
  return (
    <div className="dialog-hintergrund" role="presentation">
      <form
        ref={verweis}
        className="dialog variablen-dialog"
        onSubmit={onAnlegen}
        role="dialog"
        aria-modal="true"
        aria-labelledby="variablen-dialog-titel"
      >
        <div className="dialog-kopf">
          <h2 id="variablen-dialog-titel">
            {art === "liste" ? "Neue Liste" : "Neue Variable"}
          </h2>
        </div>
        <label className="form-label" htmlFor="variablen-name">
          Name
        </label>
        <input
          id="variablen-name"
          className="form-input"
          value={name}
          onChange={(e) => onName(e.target.value)}
          placeholder={art === "liste" ? "z. B. Messwerte" : "z. B. Punkte"}
        />
        {art === "variable" && (
          <fieldset className="variablen-typwahl">
            <legend className="form-label">
              Typ{" "}
              <InfoIcon thema="Typen von Variablen">
                <p><strong>Zahl</strong> zum Rechnen, <strong>Text</strong> für Wörter, <strong>Wahrheitswert</strong> für wahr oder falsch, <strong>Farbe</strong> für LEDs.</p>
                <p>Den Startwert änderst du später im Variablenbereich von „Beim Start“.</p>
              </InfoIcon>
            </legend>
            {typen.map((eintrag) => (
              <label key={eintrag}>
                <input type="radio" name="variablen-typ" value={eintrag}
                  checked={typ === eintrag}
                  onChange={() => onTyp(eintrag)} />
                {eintrag}
              </label>
            ))}
          </fieldset>
        )}
        {fehler && <p className="form-fehler" role="alert">{fehler}</p>}
        <div className="dialog-aktionen dialog-aktionen-rechts">
          <button className="btn-secondary" type="button" onClick={onAbbrechen}>
            Abbrechen
          </button>
          <button className="btn-primary" type="submit">
            {art === "liste" ? "Liste erstellen" : "Variable erstellen"}
          </button>
        </div>
      </form>
    </div>
  );
}
