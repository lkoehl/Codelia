import { useEffect } from "react";
import { SchliessenIcon } from "../icons";
import { GeraeteCheck, type BoardZugriff } from "../pwa/GeraeteCheck";
import { DATENHINWEIS, LIZENZEN, VERSION } from "../release";

interface Props {
  onSchliessen: () => void;
  /** Installation, falls der Browser sie anbietet. */
  installieren?: () => void;
  /** Auf iPad und iPhone: Hinweis auf „Zum Home-Bildschirm“. */
  zeigeAppleHinweis?: boolean;
  /** Der angeschlossene Calliope für den Gerätecheck. */
  board?: BoardZugriff;
}

/** Die rechtlichen und Release-Informationen bleiben offline mit der PWA verfügbar. */
export function InfoDialog({ onSchliessen, installieren, zeigeAppleHinweis, board }: Props) {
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

        {(installieren || zeigeAppleHinweis) && (
          <section aria-labelledby="installieren-titel">
            <h3 id="installieren-titel">Als App installieren</h3>
            {installieren && (
              <p>
                <button className="btn-secondary" onClick={installieren}>Codelia installieren</button>
                {" "}Dann startet es wie eine App und funktioniert auch ohne Internet.
              </p>
            )}
            {zeigeAppleHinweis && (
              <p>Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“.</p>
            )}
          </section>
        )}

        <GeraeteCheck board={board} />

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
