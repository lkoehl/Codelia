// Der Gerätecheck im „Über“-Fenster: ein Knopf, eine Liste. Wenig Text; was ein Befund bedeutet, steht
// hinter dem i-Zeichen. Mit angeschlossenem Calliope fragt ein zweiter Knopf das Board (nur lesend), und
// „Bericht kopieren“ legt alles als Text in die Zwischenablage.

import { useState } from "react";
import type { BoardProbe } from "../device/boardProbe";
import { VERSION } from "../release";
import { InfoIcon } from "../ui/InfoIcon";
import { kopiereText } from "../ui/zwischenablage";
import { baueBericht, leseGeraeteangaben } from "./bericht";
import { bewerteProbe } from "./boardpruefung";
import { bewerte, leseUmgebung, type Pruefpunkt, type Stand } from "./geraetepruefung";

const ZEICHEN: Record<Stand, string> = { ok: "✓", warnung: "!", fehlt: "✗" };
const LESBAR: Record<Stand, string> = { ok: "in Ordnung", warnung: "Achtung", fehlt: "fehlt" };

/** Was der Gerätecheck vom Calliope mini wissen darf (kommt aus useCalliope). */
export interface BoardZugriff {
  verbunden: boolean;
  pruefen: () => Promise<BoardProbe>;
  protokoll: () => string[];
}

function fazit(punkte: Pruefpunkt[], vorsatz = ""): string {
  const probleme = punkte.filter((p) => p.stand !== "ok").length;
  if (probleme === 0) return `${vorsatz}Alles in Ordnung.`;
  return `${vorsatz}${probleme === 1 ? "Ein Punkt verdient einen Blick." : `${probleme} Punkte verdienen einen Blick.`}`;
}

function Zeilen({ punkte, beschriftung }: { punkte: Pruefpunkt[]; beschriftung: string }) {
  return (
    <ul className="geraetecheck" aria-label={beschriftung}>
      {punkte.map((p) => (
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
  );
}

export function GeraeteCheck({ board }: { board?: BoardZugriff }) {
  const [ergebnis, setErgebnis] = useState<Pruefpunkt[] | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [probe, setProbe] = useState<BoardProbe | null>(null);
  const [probeLaeuft, setProbeLaeuft] = useState(false);
  const [kopie, setKopie] = useState<{ text: string; geklappt: boolean } | null>(null);

  async function pruefen() {
    setLaeuft(true);
    setKopie(null);
    try {
      setErgebnis(bewerte(await leseUmgebung()));
    } finally {
      setLaeuft(false);
    }
  }

  async function calliopePruefen() {
    if (!board) return;
    setProbeLaeuft(true);
    setKopie(null);
    try {
      setProbe(await board.pruefen());
    } finally {
      setProbeLaeuft(false);
    }
  }

  async function berichtKopieren() {
    const text = baueBericht({
      version: VERSION,
      zeit: new Date(),
      ...leseGeraeteangaben(),
      punkte: ergebnis ?? [],
      board: probe,
      protokoll: board?.protokoll() ?? [],
    });
    setKopie({ text, geklappt: await kopiereText(text) });
  }

  const boardPunkte = probe ? bewerteProbe(probe) : null;
  return (
    <section aria-labelledby="geraetecheck-titel">
      <h3 id="geraetecheck-titel">
        Gerätecheck{" "}
        <InfoIcon thema="Gerätecheck">
          <p>Prüft, ob dieses Gerät alles kann, was Codelia im Unterricht braucht: USB-Übertragung, Offline-Betrieb und sicheres Speichern.</p>
          <p>Am besten einmal vor der ersten Stunde auf jedem Gerätetyp der Schule.</p>
          <p>„Calliope prüfen“ fragt den angeschlossenen Calliope, was er kann, und ob main.py gleich lang ist wie das, was gesendet wurde. Den Inhalt selbst vergleicht die Prüfung nicht, und die Treiberdateien prüft sie nicht. Das Programm darauf startet danach neu.</p>
          <p>„Bericht kopieren“ legt das Ergebnis als Text in die Zwischenablage, zum Einfügen in eine Nachricht. Es steht kein Projekt und kein Programm darin; Namen fremder Dateien auf dem Calliope werden weggelassen.</p>
        </InfoIcon>
      </h3>
      <p className="geraetecheck-aktionen">
        <button className="btn-secondary" onClick={() => void pruefen()} disabled={laeuft}>
          {ergebnis ? "Noch einmal prüfen" : "Gerät prüfen"}
        </button>
        {board?.verbunden && (
          <button className="btn-secondary" onClick={() => void calliopePruefen()} disabled={probeLaeuft}>
            {probe ? "Calliope noch einmal prüfen" : "Calliope prüfen"}
          </button>
        )}
        {(ergebnis || probe) && (
          <button className="btn-secondary" onClick={() => void berichtKopieren()}>Bericht kopieren</button>
        )}
      </p>
      {ergebnis && (
        <>
          <p role="status" className="geraetecheck-fazit">{fazit(ergebnis)}</p>
          <Zeilen punkte={ergebnis} beschriftung="Ergebnis des Gerätechecks" />
        </>
      )}
      {boardPunkte && (
        <>
          <p role="status" className="geraetecheck-fazit">{fazit(boardPunkte, "Calliope: ")}</p>
          <Zeilen punkte={boardPunkte} beschriftung="Ergebnis der Calliope-Prüfung" />
        </>
      )}
      {kopie && (
        <>
          <p role="status" className="geraetecheck-fazit">
            {kopie.geklappt ? "Bericht kopiert." : "Kopieren ging nicht. Markiere den Text und kopiere ihn selbst."}
          </p>
          {!kopie.geklappt && (
            <textarea
              className="geraetecheck-bericht"
              readOnly
              rows={8}
              aria-label="Bericht"
              value={kopie.text}
              onFocus={(event) => event.currentTarget.select()}
            />
          )}
        </>
      )}
    </section>
  );
}
