import { useEffect } from "react";
import { SchliessenIcon } from "../icons";
import { DATENHINWEIS, LIZENZEN, VERSION } from "../release";

interface Props {
  onSchliessen: () => void;
}

/** Die rechtlichen und Release-Informationen bleiben offline mit der PWA verfügbar. */
export function InfoDialog({ onSchliessen }: Props) {
  useEffect(() => {
    const beiTaste = (event: KeyboardEvent) => {
      if (event.key === "Escape") onSchliessen();
    };
    window.addEventListener("keydown", beiTaste);
    return () => window.removeEventListener("keydown", beiTaste);
  }, [onSchliessen]);

  return (
    <div className="dialog-hintergrund" onClick={onSchliessen}>
      <section
        className="dialog info-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="info-dialog-titel"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dialog-kopf">
          <div>
            <h2 id="info-dialog-titel">Über Codelia</h2>
            <p className="info-version">Version {VERSION}</p>
          </div>
          <button className="icon-btn" onClick={onSchliessen} aria-label="Schließen">
            <SchliessenIcon />
          </button>
        </div>

        <section aria-labelledby="datenschutz-titel">
          <h3 id="datenschutz-titel">Datenschutz</h3>
          {DATENHINWEIS.map((absatz) => <p key={absatz}>{absatz}</p>)}
        </section>

        <section aria-labelledby="lizenzen-titel">
          <h3 id="lizenzen-titel">Lizenzen</h3>
          <ul className="lizenzliste">
            {LIZENZEN.map(([name, lizenz]) => (
              <li key={name}><span>{name}</span><strong>{lizenz}</strong></li>
            ))}
          </ul>
          <p>Die vollständigen Lizenztexte der Abhängigkeiten liegen in ihren jeweiligen Paketquellen. Die Herkunft der eingebetteten Firmware steht in <code>firmware/README.md</code>.</p>
        </section>

        <section aria-labelledby="stand-titel">
          <h3 id="stand-titel">Was ist neu in {VERSION}?</h3>
          <p>Erweiterungen als illustrierte Karten, ein aufgeräumter Werkzeugkasten und neue Listenblöcke. Variablen lassen sich direkt am Startblock anlegen; Simulator-Geräusche sind besser unterscheidbar. Projektsicherungen findest du weiterhin im Projektfenster. Details stehen im Changelog der Veröffentlichung.</p>
        </section>
      </section>
    </div>
  );
}
