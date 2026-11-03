// Die Aufgabe zum offenen Projekt: Titel immer sichtbar, der Text lässt sich
// einklappen, damit er die Blöcke nicht verdeckt.
import { InfoIcon } from "../ui/InfoIcon";
import type { AufgabenInfo } from "./aufgabe";

interface Props {
  aufgabe: AufgabenInfo;
  offen: boolean;
  onUmschalten: () => void;
  onZuruecksetzen: () => void;
}

export function AufgabenKarte({ aufgabe, offen, onUmschalten, onZuruecksetzen }: Props) {
  return (
    <section className="aufgaben-karte" aria-label={`Aufgabe: ${aufgabe.titel}`}>
      <div className="aufgaben-kopf">
        <h2 className="aufgaben-titel">{aufgabe.titel}</h2>
        <button
          type="button"
          className="btn-quiet"
          aria-expanded={offen}
          onClick={onUmschalten}
        >
          {offen ? "Einklappen" : "Aufgabe lesen"}
        </button>
        <button type="button" className="btn-quiet" onClick={onZuruecksetzen}>
          Zurücksetzen
        </button>
        <InfoIcon thema="Zurücksetzen" ausrichtung="rechts">
          <p>„Zurücksetzen“ stellt das Startprogramm der Aufgabe wieder her. Deine eigenen Änderungen an diesem Projekt gehen dabei verloren.</p>
        </InfoIcon>
      </div>
      {offen && (
        <div className="aufgaben-text">
          {aufgabe.ziel && <p className="aufgaben-ziel"><strong>Ziel:</strong> {aufgabe.ziel}</p>}
          {aufgabe.schritte.length > 0 && (
            <ol>
              {aufgabe.schritte.map((schritt, index) => <li key={index}>{schritt}</li>)}
            </ol>
          )}
          {aufgabe.zusatz && <p className="aufgaben-zusatz"><strong>Zusatz:</strong> {aufgabe.zusatz}</p>}
        </div>
      )}
    </section>
  );
}
