import { useRef, useState } from "react";
import type { ErweiterungId, Stufe, ZusatzbereichId } from "../blocks/toolbox";
import type { AufgabenInfo } from "./aufgabe";
import type { ProjektBereiche } from "./areas";
import { ladeProjekt, listeProjekte, type ProjektEintrag } from "./storage";

/**
 * Das, was zum offenen Projekt gehört: Kennung, Name, Liste der Projekte, Erweiterungen, Stufe, Aufgabe, und die
 * Referenzen, mit denen die Zuhörer außerhalb von React denselben Stand sehen.
 *
 * Der Hook hat keine Wirkung und besitzt nichts, was nur zu einem Fenster oder einer Ablaufsteuerung gehört (Meldung,
 * Zeitgeber des Autosaves, Fragen): Wer Projektzustand ändert, tut es über die hier herausgegebenen Setter und Referenzen.
 * Das Ergebnis ist bei jedem Rendern ein neues Objekt und gehört darum in keine Abhängigkeitsliste.
 */
export function useProjektStand() {
  // Blockly bekommt seinen Änderungs-Zuhörer genau einmal beim Einhängen. Ohne
  // diese Refs würde er für immer den Projektnamen und die id sehen, die beim
  // ersten Rendern galten — ein Umbenennen wäre nach der nächsten
  // Blockänderung wieder überschrieben.
  const aktuellRef = useRef({ id: "", name: "Mein Programm" });
  /** Während eines Projektwechsels darf das Autosave nicht dazwischenfunken. */
  const wechseltRef = useRef(false);
  /** Es gibt Änderungen, die noch nicht gespeichert sind. */
  const dirtyRef = useRef(false);
  /** In dieser Sitzung wurde etwas geändert. */
  const bearbeitetRef = useRef(false);
  /** Versionsnummer des Projekts, wie dieses Fenster sie zuletzt gesehen hat. */
  const revRef = useRef<number | undefined>(undefined);

  const [projektId, setProjektId] = useState<string>("");
  const [name, setName] = useState("Mein Programm");
  const [eintraege, setEintraege] = useState<ProjektEintrag[]>([]);
  const [erweiterungen, setErweiterungen] = useState<ErweiterungId[]>([]);
  const [zusatzbereiche, setZusatzbereiche] = useState<ZusatzbereichId[]>([]);
  const [stufe, setStufe] = useState<Stufe>("standard");
  const stufeRef = useRef<Stufe>("standard");
  stufeRef.current = stufe;
  // Gehört das Projekt zu einer Aufgabe (Lernreihe oder Datei der Lehrkraft)?
  const [aufgabe, setAufgabe] = useState<AufgabenInfo | null>(null);
  const aufgabeRef = useRef<AufgabenInfo | null>(null);
  aufgabeRef.current = aufgabe;
  const [aufgabeOffen, setAufgabeOffen] = useState(false);

  // Bei jedem Rendern nachziehen, damit der Blockly-Zuhörer immer den
  // aktuellen Stand sieht.
  aktuellRef.current = { id: projektId, name };
  const bereicheRef = useRef<ProjektBereiche>({ erweiterungen, zusatzbereiche });
  bereicheRef.current = { erweiterungen, zusatzbereiche };

  /**
   * Ändert den Namen sofort auch in der Referenz: Ein Autosave, der vor dem nächsten Rendern läuft, soll den neuen
   * Namen schreiben. Das alte Objekt wird verändert, nicht ersetzt; das nächste Rendern setzt ein neues ein.
   */
  function setzeName(neu: string) {
    aktuellRef.current.name = neu;
    setName(neu);
  }

  /** Ein Schnappschuss des Projektzustands für Tests und die Konsole: Was gilt gerade, und was steht im Speicher? */
  function schnappschuss() {
    const { id, name: aktuellerName } = aktuellRef.current;
    const gespeichert = ladeProjekt(id);
    return {
      projektId: id,
      name: aktuellerName,
      stufe: stufeRef.current,
      aufgabeId: aufgabeRef.current?.id ?? null,
      ungesichert: dirtyRef.current,
      rev: revRef.current ?? null,
      gespeichert: gespeichert ? { rev: gespeichert.rev ?? null, name: gespeichert.name, geaendertAm: gespeichert.geaendertAm } : null,
      projekte: listeProjekte().length,
    };
  }

  return {
    projektId, setProjektId, name, setName, eintraege, setEintraege,
    erweiterungen, setErweiterungen, zusatzbereiche, setZusatzbereiche,
    stufe, setStufe, aufgabe, setAufgabe, aufgabeOffen, setAufgabeOffen,
    aktuellRef, wechseltRef, dirtyRef, bearbeitetRef, revRef, stufeRef, aufgabeRef, bereicheRef,
    setzeName, schnappschuss,
  };
}
