// Der Gerätecheck im „Über“-Fenster: ein Knopf, eine Liste. Wenig Text; was ein Befund bedeutet, steht
// hinter dem i-Zeichen.

import { useState } from "react";
import { InfoIcon } from "../ui/InfoIcon";
import { bewerte, leseUmgebung, type Pruefpunkt, type Stand } from "./geraetepruefung";

const ZEICHEN: Record<Stand, string> = { ok: "✓", warnung: "!", fehlt: "✗" };
const LESBAR: Record<Stand, string> = { ok: "in Ordnung", warnung: "Achtung", fehlt: "fehlt" };

export function GeraeteCheck() {
  const [ergebnis, setErgebnis] = useState<Pruefpunkt[] | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  async function pruefen() {
    setLaeuft(true);
    try {
      setErgebnis(bewerte(await leseUmgebung()));
    } finally {
      setLaeuft(false);
    }
  }

  const probleme = ergebnis?.filter((p) => p.stand !== "ok").length ?? 0;
  return (
    <section aria-labelledby="geraetecheck-titel">
      <h3 id="geraetecheck-titel">
        Gerätecheck{" "}
        <InfoIcon thema="Gerätecheck">
          <p>Prüft, ob dieses Gerät alles kann, was Codelia im Unterricht braucht: USB-Übertragung, Offline-Betrieb und sicheres Speichern.</p>
          <p>Am besten einmal vor der ersten Stunde auf jedem Gerätetyp der Schule.</p>
        </InfoIcon>
      </h3>
      <p>
        <button className="btn-secondary" onClick={() => void pruefen()} disabled={laeuft}>
          {ergebnis ? "Noch einmal prüfen" : "Gerät prüfen"}
        </button>
      </p>
      {ergebnis && (
        <>
          <p role="status" className="geraetecheck-fazit">
            {probleme === 0 ? "Alles in Ordnung." : probleme === 1 ? "Ein Punkt verdient einen Blick." : `${probleme} Punkte verdienen einen Blick.`}
          </p>
          <ul className="geraetecheck" aria-label="Ergebnis des Gerätechecks">
            {ergebnis.map((p) => (
              <li key={p.id} className={`geraetecheck-${p.stand}`}>
                <span className="geraetecheck-zeichen" aria-hidden="true">{ZEICHEN[p.stand]}</span>
                <span className="sr-only">{LESBAR[p.stand]}: </span>
                <span className="geraetecheck-name">{p.name}</span>
                <span className="geraetecheck-kurz">{p.kurz}</span>
                {p.stand !== "ok" && p.hinweis && (
                  <InfoIcon thema={p.name} ausrichtung="rechts"><p>{p.hinweis}</p></InfoIcon>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
