import { useState, type MutableRefObject } from "react";
import * as Blockly from "blockly";
import { ZUSATZBEREICHE, type ZusatzbereichId } from "../blocks/toolbox";
import { freierName, ladeProjekt, neueId, sucheAufgabenProjekt, type Projekt } from "./storage";
import { pruefeKodierung } from "./file";
import { leseKuerzel } from "./sicherung";
import { aufgabeAusBeispiel, type Beispielprogramm } from "./examples";
import {
  liesAufgabeDatei,
  projektAusAufgabe,
  speichereAufgabeAlsDatei,
  type AufgabenEntwurf,
  type AufgabenInfo,
} from "./aufgabe";
import { kleinerBildschirm } from "../ui/bildschirm";
import type { Toast } from "../ui/hinweise";
import type { useAutospeichern } from "./useAutospeichern";
import type { useProjektSitzung } from "./useProjektSitzung";
import type { useProjektStand } from "./useProjektStand";

interface Optionen {
  workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>;
  stand: ReturnType<typeof useProjektStand>;
  autosave: ReturnType<typeof useAutospeichern>;
  sitzung: ReturnType<typeof useProjektSitzung>;
  setToast: (meldung: Toast) => void;
}

/**
 * Der Ablauf rund um Aufgaben: eine Aufgabe öffnen (aus der Lernreihe, aus einer Datei, aus `?aufgabe=` in der Adresse),
 * ein schon vorhandenes Projekt zur Aufgabe wiederfinden oder auffrischen, die Aufgabe auf ihr Startprogramm
 * zurücksetzen und als Aufgabendatei für die Klasse speichern. Dazu gehört der Zustand der drei Fenster, die dabei
 * aufgehen: die Rückfrage vor dem Zurücksetzen (`zuruecksetzenFrage`), das Fenster „Aufgabe für die Klasse“
 * (`aufgabeDialogOffen`) und die Rückfrage bei zwei Fassungen derselben Aufgabe (`fassungFrage`).
 *
 * Besitzt `aufgabe`, `aufgabeOffen` und `stufe` nicht; die liegen in useProjektStand, dieser Hook ändert sie nur über die
 * dortigen Setter und Referenzen. Das Projekt wechselt er über useProjektSitzung (`wechsleZu`), gespeichert wird über
 * useAutospeichern.
 *
 * Wie in useProjektSitzung sind die Funktionen Funktionsdeklarationen und werden bei jedem Rendern neu erzeugt: Sie rufen
 * einander auf. Der Arbeitsraum-Effekt meldet `oeffneAufgabeAusAdresse` einmal aus dem ersten Rendern an, und die
 * Rückfrage `fassungFrage` hält ihre Daten bis zur Antwort; beide sehen deshalb nur Referenzen, Setter und eigene
 * Argumente, nie einen Zustandswert aus dem Rendern. Darum steht keines der Ergebnisobjekte (`stand`, `autosave`,
 * `sitzung`) in einer Abhängigkeitsliste.
 */
export function useAufgabenAblauf({ workspaceRef, stand, autosave, sitzung, setToast }: Optionen) {
  const {
    setAufgabe, setAufgabeOffen,
    aktuellRef, dirtyRef, stufeRef, aufgabeRef, bereicheRef,
  } = stand;
  const { speichereAktuell } = autosave;
  const { setDialogOffen, wechsleZu } = sitzung;
  const [zuruecksetzenFrage, setZuruecksetzenFrage] = useState(false);
  const [aufgabeDialogOffen, setAufgabeDialogOffen] = useState(false);
  /** Die Aufgabendatei hat eine Kennung, die es schon gibt, aber einen anderen Inhalt. */
  const [fassungFrage, setFassungFrage] = useState<{ neu: Projekt; bisheriges: string } | null>(null);

  function handleBeispielOeffnen(beispiel: Beispielprogramm) {
    // Programme der Lernreihe öffnen als Aufgabe (mit Aufgabenkarte); ein schon begonnenes wird fortgesetzt.
    const reihenAufgabe = aufgabeAusBeispiel(beispiel);
    if (reihenAufgabe) {
      oeffneAufgabe(projektAusAufgabe(reihenAufgabe));
      return;
    }
    const beispielName = freierName(`Beispiel — ${beispiel.name}`);
    if (wechsleZu({
      id: neueId(), name: beispielName, workspace: beispiel.workspace,
      erweiterungen: [...(beispiel.erweiterungen ?? [])], stufe: stufeRef.current,
    })) {
      setDialogOffen(false);
      setToast({ kind: "ok", text: `„${beispielName}“ ist bereit.` });
    }
  }

  /**
   * Öffnet ein Projekt aus einer Aufgabe; gibt es schon eines zu dieser Aufgabe (desselben Kürzels), wird das wieder
   * geöffnet. Hat die Aufgabe seitdem einen anderen Inhalt: Bei der Lernreihe folgt die Karte der App und der Stand
   * des Kindes bleibt; bei einer Datei der Lehrkraft fragt eine Rückfrage, welche Fassung gemeint ist.
   */
  function oeffneAufgabe(roh: Projekt) {
    const fuer = leseKuerzel();
    // Wer sein Kürzel eingetragen hat, findet seine Aufgabe später wieder, auch auf einem gemeinsam benutzten Gerät.
    const projekt: Projekt = roh.aufgabe && fuer && !roh.aufgabe.fuer ? { ...roh, aufgabe: { ...roh.aufgabe, fuer } } : roh;
    const treffer = projekt.aufgabe ? sucheAufgabenProjekt(projekt.aufgabe.id, fuer, projekt.aufgabe.fassung) : null;
    if (treffer && !treffer.gleicheFassung && projekt.aufgabe) {
      if (!projekt.aufgabe.eingebaut) {
        setFassungFrage({ neu: projekt, bisheriges: treffer.id });
        return;
      }
      aktualisiereEingebauteAufgabe(treffer.id, projekt.aufgabe);
      return;
    }
    if (treffer) {
      oeffneBisherigesAufgabenProjekt(treffer.id);
      return;
    }
    projekt.name = freierName(projekt.name);
    if (wechsleZu(projekt)) {
      setDialogOffen(false);
      setToast({ kind: "ok", text: `Aufgabe „${projekt.name}“ ist bereit.` });
    }
  }

  /** Das Projekt zu dieser Aufgabe ist schon da: öffnen, ohne etwas zu verändern. */
  function oeffneBisherigesAufgabenProjekt(id: string) {
    if (id === aktuellRef.current.id) {
      // Es ist das offene Projekt: Der gespeicherte Stand kann älter sein als der auf dem Bildschirm.
      setDialogOffen(false);
      setToast({ kind: "ok", text: "Du arbeitest schon an dieser Aufgabe. Hier ist dein Stand." });
      return;
    }
    const bisheriges = ladeProjekt(id);
    if (bisheriges && wechsleZu(bisheriges)) {
      setDialogOffen(false);
      setToast({ kind: "ok", text: "Du arbeitest schon an dieser Aufgabe. Hier ist dein Stand." });
    }
  }

  /** Eine Karte der Lernreihe hat sich mit der App geändert: Text und Startprogramm folgen, das Programm des Kindes nicht. */
  function aktualisiereEingebauteAufgabe(id: string, neu: AufgabenInfo) {
    if (id !== aktuellRef.current.id) {
      const bisheriges = ladeProjekt(id);
      if (!bisheriges || !wechsleZu(bisheriges)) return;
    }
    const aufgabeNeu: AufgabenInfo = { ...neu, ...(aufgabeRef.current?.fuer ? { fuer: aufgabeRef.current.fuer } : {}) };
    aufgabeRef.current = aufgabeNeu;
    setAufgabe(aufgabeNeu);
    dirtyRef.current = true;
    speichereAktuell();
    setDialogOffen(false);
    setToast({ kind: "ok", text: "Du arbeitest schon an dieser Aufgabe. Hier ist dein Stand; der Aufgabentext ist auf dem neuesten Stand." });
  }

  function fassungNeuOeffnen(neu: Projekt) {
    setFassungFrage(null);
    neu.name = freierName(neu.name);
    if (wechsleZu(neu)) {
      setDialogOffen(false);
      setToast({ kind: "ok", text: `Aufgabe „${neu.name}“ ist bereit (neue Fassung, dein bisheriger Stand bleibt als eigenes Projekt).` });
    }
  }

  /** Öffnet die Aufgabe aus ?aufgabe=… in der Adresse (nur Dateien von derselben Seite). */
  async function oeffneAufgabeAusAdresse() {
    const parameter = new URLSearchParams(window.location.search).get("aufgabe");
    if (!parameter) return;
    try {
      let url: URL;
      try { url = new URL(parameter, window.location.href); } catch { throw new Error("Der Aufgabenlink ist nicht gültig."); }
      if (url.origin !== window.location.origin) throw new Error("Aufgaben lassen sich nur von dieser Seite laden.");
      const antwort = await fetch(url, { cache: "no-cache" }).catch(() => {
        throw new Error("Die Aufgabe lässt sich nicht laden. Bist du online?");
      });
      if (!antwort.ok) throw new Error("Die Aufgabe wurde nicht gefunden.");
      const bytes = new Uint8Array(await antwort.arrayBuffer());
      const text = new TextDecoder("utf-8").decode(bytes);
      if (text.length > 5 * 1024 * 1024) throw new Error("Die Aufgabe ist zu groß.");
      pruefeKodierung(text, bytes);
      let wert: unknown;
      try { wert = JSON.parse(text); } catch { throw new Error("Die Datei ist keine gültige Aufgabe."); }
      const projekt = projektAusAufgabe(liesAufgabeDatei(wert));
      // Erst jetzt aus der Adresse nehmen: Scheitert das Laden (zum Beispiel ohne Netz), startet ein
      // Neuladen den zweiten Versuch, statt dass die Schülerin den Link noch einmal braucht.
      const bereinigt = new URL(window.location.href);
      bereinigt.searchParams.delete("aufgabe");
      window.history.replaceState(null, "", bereinigt);
      oeffneAufgabe(projekt);
    } catch (fehler) {
      // Eigene Meldungen sind Deutsch; was der Browser selbst wirft (TypeError …) ist Englisch.
      const eigene = fehler instanceof Error && !(fehler instanceof TypeError) && !(fehler instanceof DOMException);
      setToast({ kind: "error", text: eigene ? fehler.message : "Die Aufgabe lässt sich nicht öffnen." });
    }
  }

  /** Stellt das Startprogramm der Aufgabe wieder her. */
  function handleAufgabeZuruecksetzen() {
    setZuruecksetzenFrage(false);
    const a = aufgabeRef.current;
    if (!a) return;
    const bisherigeStufe = stufeRef.current;
    if (wechsleZu({
      id: aktuellRef.current.id,
      name: aktuellRef.current.name,
      workspace: a.start,
      erweiterungen: a.erweiterungen,
      zusatzbereiche: a.zusatzbereiche,
      stufe: a.stufe ?? bisherigeStufe,
      aufgabe: a,
      rev: undefined,
    })) {
      // Der Stand wird bewusst überschrieben: Das Zurücksetzen hat die Schülerin bestätigt.
      dirtyRef.current = true;
      speichereAktuell({ ueberschreiben: true });
      // Wie beim Öffnen einer neuen Aufgabe: Die Karte zeigt den Text, wo Platz ist, und bleibt am Handy zu.
      setAufgabeOffen(!kleinerBildschirm());
    }
  }

  function handleAufgabeSpeichern(entwurf: AufgabenEntwurf) {
    const ws = workspaceRef.current;
    if (!ws) return;
    // Freigegebene optionale Bereiche (Funk, Ton …) müssen für die Klasse auch eingeschaltet sein.
    const zusatz = new Set(bereicheRef.current.zusatzbereiche);
    for (const [id, bereich] of Object.entries(ZUSATZBEREICHE)) {
      if (entwurf.kategorien?.includes(bereich.name)) zusatz.add(id as ZusatzbereichId);
    }
    try {
      speichereAufgabeAlsDatei(
        { ...entwurf, stufe: stufeRef.current },
        Blockly.serialization.workspaces.save(ws),
        { erweiterungen: bereicheRef.current.erweiterungen, zusatzbereiche: [...zusatz] },
      );
    } catch (fehler) {
      // Das Fenster bleibt offen, damit die Lehrkraft den Text anpassen kann.
      setToast({ kind: "error", text: fehler instanceof Error ? fehler.message : "Die Aufgabe lässt sich nicht speichern." });
      return;
    }
    setAufgabeDialogOffen(false);
    setToast({ kind: "ok", text: "Die Aufgabendatei wurde gespeichert. Gib sie an die Klasse weiter." });
  }

  return {
    zuruecksetzenFrage, setZuruecksetzenFrage, aufgabeDialogOffen, setAufgabeDialogOffen, fassungFrage, setFassungFrage,
    handleBeispielOeffnen, oeffneAufgabe, oeffneBisherigesAufgabenProjekt, fassungNeuOeffnen, oeffneAufgabeAusAdresse,
    handleAufgabeZuruecksetzen, handleAufgabeSpeichern,
  };
}
