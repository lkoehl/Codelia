import { useRef, useState, type MutableRefObject } from "react";
import * as Blockly from "blockly";
import { projektBereiche, type ProjektBereiche } from "./areas";
import { entferneUnbekannteBloecke, ladeArbeitsraumSicher, pruefeArbeitsraum, UnbekannteBloeckeFehler } from "./workspace";
import { loescheMitWechsel } from "./actions";
import { updateOrphanBlocks } from "../blocks/orphans";
import { freierName, ladeProjekt, listeProjekte, merkeAktuelleId, neueId, oeffneStartprojekt, type Projekt } from "./storage";
import { leseStandardStufe } from "./sicherung";
import { belegeProjekt, gibAlleFreiAusser, istAnderswoOffen } from "./sperre";
import { defaultProgram } from "./defaultProgram";
import { istStufe } from "../blocks/toolbox";
import { sichereStartblock, zeigeProgrammAnfang } from "../editor/startblock";
import { kleinerBildschirm } from "../ui/bildschirm";
import type { Toast } from "../ui/hinweise";
import type { useCodeVorschau } from "../editor/useCodeVorschau";
import type { useAutospeichern } from "./useAutospeichern";
import type { useProjektStand } from "./useProjektStand";

interface Optionen {
  workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>;
  stand: ReturnType<typeof useProjektStand>;
  autosave: ReturnType<typeof useAutospeichern>;
  vorschau: ReturnType<typeof useCodeVorschau>;
  setToast: (meldung: Toast) => void;
}

/**
 * Die Sitzung mit den Projekten: ein anderes Projekt in den Arbeitsraum laden (`wechsleZu`), neu anlegen, kopieren,
 * aus der Liste öffnen, löschen, und das offene Projekt für dieses Fenster belegen oder, wenn ein anderes Fenster es
 * schon hat, als Kopie weiterführen. Dazu gehört das Startprojekt beim ersten Aufbau (`ladeStartprojekt`) und der
 * Zustand der zwei Fenster, die dabei aufgehen: die Projektliste (`dialogOffen`) und die Rückfrage bei Blöcken, die
 * diese Version nicht kennt (`unbekanntFrage`).
 *
 * Besitzt Name, Kennung, Stufe, Aufgabe und Erweiterungen nicht; die liegen in useProjektStand, dieser Hook ändert sie
 * nur über die dortigen Setter und Referenzen (`aufgabe` und `aufgabeOffen` setzt er nur beim Wechsel). Gespeichert wird
 * über useAutospeichern, die Vorschau über useCodeVorschau.
 *
 * Die Funktionen sind bewusst keine useCallback und werden bei jedem Rendern neu erzeugt: Sie rufen einander auf (`wechsleZu`
 * ruft `belegeOderKopiere`, das wieder `wechsleZu` und `alsKopieWeiterarbeiten`) und brauchen darum Funktionsdeklarationen.
 * Wer sie einmal anmeldet (der Arbeitsraum-Effekt ruft `ladeStartprojekt` und `belegeOderKopiere` aus dem ersten Rendern,
 * eine Rückfrage hält `weiter` bis zur Antwort), sieht deshalb nur Referenzen, Setter und eigene Argumente, nie einen
 * Zustandswert aus dem Rendern. Nur `handleDuplizieren` liest `name` aus dem Rendern und wird nur im JSX benutzt.
 * Darum steht keines der Ergebnisobjekte (`stand`, `autosave`, `vorschau`) in einer Abhängigkeitsliste.
 */
export function useProjektSitzung({ workspaceRef, stand, autosave, vorschau, setToast }: Optionen) {
  const {
    name, setProjektId, setName, setEintraege, setErweiterungen, setZusatzbereiche,
    setStufe, setAufgabe, setAufgabeOffen,
    aktuellRef, wechseltRef, dirtyRef, revRef, stufeRef, aufgabeRef, bereicheRef,
  } = stand;
  const { setKonflikt, speichereAktuell, speichereWennNeu, brichGeplantesSpeichernAb } = autosave;
  const { refresh, bricheVorschauAb } = vorschau;
  const startFallbackLaeuftRef = useRef(false);
  const [dialogOffen, setDialogOffen] = useState(false);
  const [unbekanntFrage, setUnbekanntFrage] = useState<{ anzahl: number; mitverloren: number; weiter: () => void } | null>(null);

  /**
   * Lädt beim ersten Aufbau des Arbeitsraums das zuletzt offene Projekt oder, wenn es keines gibt oder es sich nicht
   * laden lässt, das Startprogramm. Eigene Funktion und nicht `wechsleZu`: Es gibt noch kein Projekt, das vorher
   * gesichert werden müsste, und ein Fehler beim Laden soll das Startprogramm zeigen statt eine Rückfrage.
   */
  function ladeStartprojekt(workspace: Blockly.WorkspaceSvg) {
    const start = oeffneStartprojekt();
    let geladen = false;
    if (start) {
      try {
        ladeArbeitsraumSicher(workspace, pruefeArbeitsraum(start.workspace));
        const bereiche = projektBereiche(start.workspace, start);
        bereicheRef.current = bereiche;
        setErweiterungen(bereiche.erweiterungen);
        setZusatzbereiche(bereiche.zusatzbereiche);
        setProjektId(start.id);
        setName(start.name);
        aktuellRef.current = { id: start.id, name: start.name };
        revRef.current = start.rev;
        stufeRef.current = istStufe(start.stufe) ? start.stufe : "standard";
        setStufe(stufeRef.current);
        aufgabeRef.current = start.aufgabe ?? null;
        setAufgabe(aufgabeRef.current);
        geladen = true;
      } catch {
        setToast({ kind: "error", text: "Das letzte Projekt lässt sich nicht öffnen. Sein gespeichertes Original bleibt erhalten." });
      }
    }
    if (!geladen) {
      const id = neueId();
      Blockly.serialization.workspaces.load(defaultProgram, workspace);
      stufeRef.current = leseStandardStufe();
      setStufe(stufeRef.current);
      setProjektId(id);
      aktuellRef.current = { id, name: "Mein Programm" };
      merkeAktuelleId(id);
    }

    sichereStartblock(workspace);
    updateOrphanBlocks(workspace);
    refresh();
    window.requestAnimationFrame(() => zeigeProgrammAnfang(workspace));
    speichereWennNeu();
  }

  /**
   * Wechselt den Arbeitsraum auf ein anderes Projekt.
   *
   * Vorher wird das laufende gesichert, und während des Ladens ist das
   * Autosave stillgelegt — sonst schriebe der Änderungs-Zuhörer den geleerten
   * Arbeitsraum in das Projekt, das gerade verlassen wird.
   */
  function wechsleZu(projekt: Pick<Projekt, "id" | "name" | "workspace"> & Partial<ProjektBereiche> & Pick<Partial<Projekt>, "rev" | "stufe" | "aufgabe">): boolean {
    const ws = workspaceRef.current;
    if (!ws) return false;
    try {
      const vorbereitet = pruefeArbeitsraum(projekt.workspace);
      // Ein fehlgeschlagenes Speichern darf keine ungesicherten Änderungen verlassen.
      if (dirtyRef.current && !speichereAktuell()) {
        setToast({ kind: "error", text: "Deine letzten Änderungen sind noch nicht gesichert. Schau auf die Meldung oben." });
        return false;
      }
      bricheVorschauAb();
      brichGeplantesSpeichernAb();
      wechseltRef.current = true;
      try {
        ladeArbeitsraumSicher(ws, vorbereitet);
        sichereStartblock(ws);
      } finally {
        wechseltRef.current = false;
      }
      const bereiche = projektBereiche(vorbereitet, projekt);
      bereicheRef.current = bereiche;
      setErweiterungen(bereiche.erweiterungen);
      setZusatzbereiche(bereiche.zusatzbereiche);
      setProjektId(projekt.id);
      setName(projekt.name);
      aktuellRef.current = { id: projekt.id, name: projekt.name };
      revRef.current = projekt.rev;
      stufeRef.current = istStufe(projekt.stufe) ? projekt.stufe : "standard";
      setStufe(stufeRef.current);
      // Eine frisch geöffnete Aufgabe zeigt ihren Text; ein schon bekanntes Projekt klappt zu. Auf kleinen Bildschirmen
      // (Handy hochkant oder quer) bliebe neben dem Text kaum Platz für die Blöcke: Dort klappt auch die neue Aufgabe zu.
      setAufgabeOffen(!!projekt.aufgabe && !ladeProjekt(projekt.id) && !kleinerBildschirm());
      aufgabeRef.current = projekt.aufgabe ?? null;
      setAufgabe(aufgabeRef.current);
      dirtyRef.current = false;
      setKonflikt(null);
      merkeAktuelleId(projekt.id);
      updateOrphanBlocks(ws);
      refresh();
      window.requestAnimationFrame(() => zeigeProgrammAnfang(ws));
      speichereWennNeu();
      setEintraege(listeProjekte());
      // „Rückgängig“ darf nicht in ein anderes Projekt (oder hinter ein Zurücksetzen) zurückführen:
      // Es würde Blöcke des alten Stands in das neue Programm einfügen und mitspeichern.
      ws.clearUndo();
      void belegeOderKopiere();
      return true;
    } catch (error) {
      if (error instanceof UnbekannteBloeckeFehler) {
        // Das Original bleibt unberührt; geöffnet wird nur eine gekürzte Kopie.
        setUnbekanntFrage({
          anzahl: error.anzahl,
          mitverloren: error.mitverloren,
          weiter: () => {
            if (wechsleZu({
              ...projekt,
              id: neueId(),
              name: freierName(`${projekt.name} (gekürzt)`),
              workspace: entferneUnbekannteBloecke(projekt.workspace).workspace,
              rev: undefined,
            })) setDialogOffen(false);
          },
        });
        return false;
      }
      setToast({ kind: "error", text: error instanceof Error ? error.message : "Dieses Projekt lässt sich nicht öffnen." });
      return false;
    }
  }

  /**
   * Belegt das offene Projekt für dieses Fenster. Ist es schon in einem
   * anderen Fenster offen, geht die Arbeit hier an einer Kopie weiter.
   */
  async function belegeOderKopiere(beimStart = false) {
    const id = aktuellRef.current.id;
    if (await belegeProjekt(id)) {
      // Auch wenn das Fenster inzwischen woanders ist: nur das aktuelle Projekt bleibt belegt.
      gibAlleFreiAusser(aktuellRef.current.id);
      return;
    }
    if (aktuellRef.current.id !== id) return;
    if (beimStart) {
      if (startFallbackLaeuftRef.current) return;
      startFallbackLaeuftRef.current = true;
      // Ein zweites Fenster soll nicht dasselbe Projekt öffnen: das nächste
      // freie nehmen, sonst ein neues anlegen.
      for (const eintrag of listeProjekte()) {
        if (eintrag.id === id || await istAnderswoOffen(eintrag.id)) continue;
        // Während des Wartens kann jemand schon woandershin gewechselt sein: Dann bleibt es dabei.
        if (aktuellRef.current.id !== id) return;
        const frei = ladeProjekt(eintrag.id);
        if (frei && wechsleZu(frei)) return;
      }
      if (aktuellRef.current.id !== id) return;
      wechsleZu({ id: neueId(), name: freierName("Mein Programm"), workspace: defaultProgram, stufe: leseStandardStufe() });
      setToast({ kind: "ok", text: "Dein letztes Projekt ist in einem anderen Fenster offen. Hier ist ein neues." });
      return;
    }
    alsKopieWeiterarbeiten();
    setToast({ kind: "ok", text: "Dieses Projekt ist in einem anderen Fenster offen. Hier arbeitest du an einer Kopie." });
  }

  /** Gibt dem offenen Stand eine neue Identität, ohne den Arbeitsraum neu zu laden. */
  function alsKopieWeiterarbeiten() {
    const neueProjektId = neueId();
    const neuerName = freierName(`${aktuellRef.current.name} Kopie`);
    aktuellRef.current = { id: neueProjektId, name: neuerName };
    revRef.current = undefined;
    setProjektId(neueProjektId);
    setName(neuerName);
    merkeAktuelleId(neueProjektId);
    dirtyRef.current = true;
    setKonflikt(null);
    if (speichereAktuell()) void belegeOderKopiere();
  }

  function handleNeu() {
    if (wechsleZu({ id: neueId(), name: freierName("Mein Programm"), workspace: defaultProgram, stufe: leseStandardStufe() })) setDialogOffen(false);
  }

  function handleDuplizieren() {
    const ws = workspaceRef.current;
    if (!ws) return;
    if (wechsleZu({
      id: neueId(), name: freierName(`${name} Kopie`),
      workspace: Blockly.serialization.workspaces.save(ws), ...bereicheRef.current, stufe: stufeRef.current,
      aufgabe: aufgabeRef.current ?? undefined,
    })) setDialogOffen(false);
  }

  async function handleOeffnen(id: string) {
    if (await istAnderswoOffen(id)) {
      setToast({ kind: "error", text: "Dieses Projekt ist in einem anderen Fenster offen." });
      return;
    }
    const projekt = ladeProjekt(id);
    if (!projekt) {
      setToast({ kind: "error", text: "Dieses Projekt lässt sich nicht öffnen." });
      setEintraege(listeProjekte());
      return;
    }
    if (wechsleZu(projekt)) setDialogOffen(false);
  }

  async function handleLoeschen(id: string) {
    if (id !== aktuellRef.current.id && await istAnderswoOffen(id)) {
      setToast({ kind: "error", text: "Dieses Projekt ist in einem anderen Fenster offen. Schließe es dort zuerst." });
      return;
    }
    try {
      const belegt = new Set<string>();
      for (const eintrag of listeProjekte()) {
        if (eintrag.id !== id && eintrag.id !== aktuellRef.current.id && await istAnderswoOffen(eintrag.id)) belegt.add(eintrag.id);
      }
      loescheMitWechsel(id, aktuellRef.current.id, wechsleZu, belegt);
      setEintraege(listeProjekte());
    } catch {
      setToast({ kind: "error", text: "Das Projekt konnte nicht gelöscht werden. Der Browserspeicher ist nicht verfügbar." });
    }
  }

  return {
    dialogOffen, setDialogOffen, unbekanntFrage, setUnbekanntFrage,
    wechsleZu, belegeOderKopiere, alsKopieWeiterarbeiten, ladeStartprojekt,
    handleNeu, handleDuplizieren, handleOeffnen, handleLoeschen,
  };
}
