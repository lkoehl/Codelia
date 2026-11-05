import { useState } from "react";
import { UnbekannteBloeckeFehler } from "./workspace";
import { freierName, ladeProjekt, listeProjekte, neueId, speichereNeueProjekte, type Projekt } from "./storage";
import {
  SammlungBeschaedigtFehler,
  importiereDatei,
  importiereProjektsammlung,
  sammlungsMeldung,
  trenneSchonVorhandene,
  zaehleOhneAufgabenkarte,
  type SammlungsOptionen,
  type UebersprungenesProjekt,
} from "./file";
import { ordnerSicherungMeldung } from "./ordner";
import { istAnderswoOffen } from "./sperre";
import type { Toast } from "../ui/hinweise";
import type { useAufgabenAblauf } from "./useAufgabenAblauf";
import type { useAutospeichern } from "./useAutospeichern";
import type { useOrdner } from "./useOrdner";
import type { useProjektSitzung } from "./useProjektSitzung";
import type { useProjektStand } from "./useProjektStand";

interface Optionen {
  stand: ReturnType<typeof useProjektStand>;
  autosave: ReturnType<typeof useAutospeichern>;
  sitzung: ReturnType<typeof useProjektSitzung>;
  aufgabenAblauf: ReturnType<typeof useAufgabenAblauf>;
  ordner: ReturnType<typeof useOrdner>;
  setToast: (meldung: Toast) => void;
}

/**
 * Das Öffnen von Dateien: ein einzelnes Projekt oder eine Aufgabe aus einer Datei (`handleImportieren`, mit den
 * Rückfragen „gibt es schon“ und „Blöcke, die diese Version nicht kennt“) und eine ganze Sicherung (`handleSammlungImportieren`,
 * mit der Rückfrage bei beschädigten Projekten oder unbekannten Blöcken). Zustand dieses Hooks sind die beiden Fenster
 * `importFrage` und `sammlungFrage`.
 *
 * Besitzt `unbekanntFrage` und `dialogOffen` nicht (sie liegen in useProjektSitzung, dieser Hook setzt sie nur), und
 * auch nicht `eintraege` (useProjektStand). Aufgabendateien öffnet useAufgabenAblauf (`oeffneAufgabe`), Projekte wechselt
 * useProjektSitzung (`wechsleZu`), gespeichert wird über useAutospeichern.
 *
 * Wie in useProjektSitzung sind die Funktionen Funktionsdeklarationen und werden bei jedem Rendern neu erzeugt: Eine
 * Rückfrage hält ihr `weiter` (und damit die Funktionen des Renderns, in dem sie entstand) bis zur Antwort. Sie sehen
 * deshalb nur Referenzen, Setter und eigene Argumente, nie einen Zustandswert aus dem Rendern. Darum steht keines der
 * Ergebnisobjekte in einer Abhängigkeitsliste.
 */
export function useProjektImport({ stand, autosave, sitzung, aufgabenAblauf, ordner, setToast }: Optionen) {
  const { setEintraege, aktuellRef, dirtyRef } = stand;
  const { speichereAktuell } = autosave;
  const { setDialogOffen, setUnbekanntFrage, wechsleZu } = sitzung;
  const { oeffneAufgabe } = aufgabenAblauf;
  const [importFrage, setImportFrage] = useState<Projekt | null>(null);
  /** Frage bei der Wiederherstellung einer Sicherung (beschädigte Projekte, unbekannte Blöcke). */
  const [sammlungFrage, setSammlungFrage] = useState<{ titel: string; zeilen: string[]; knopf: string; weiter: () => void } | null>(null);

  async function handleImportieren(datei: File) {
    try {
      const { projekt, ausAufgabendatei, hinweise } = await importiereDatei(datei);
      if (ausAufgabendatei) {
        oeffneAufgabe(projekt);
        return;
      }
      if (ladeProjekt(projekt.id)) {
        // Dieselbe Datei wurde schon einmal geöffnet: nachfragen statt raten.
        setImportFrage(projekt);
        return;
      }
      projekt.name = freierName(projekt.name);
      if (wechsleZu(projekt)) {
        setDialogOffen(false);
        // Was beim Lesen verloren ging (zum Beispiel eine beschädigte Aufgabe), soll nicht still verschwinden.
        if (hinweise.length) setToast({ kind: "error", text: hinweise[0] });
      }
    } catch (fehler) {
      if (fehler instanceof UnbekannteBloeckeFehler) {
        setUnbekanntFrage({
          anzahl: fehler.anzahl,
          mitverloren: fehler.mitverloren,
          weiter: () => {
            void importiereDatei(datei, { unbekannteWeglassen: true }).then(({ projekt: gekuerzt, ausAufgabendatei }) => {
              if (ausAufgabendatei) {
                oeffneAufgabe(gekuerzt);
                return;
              }
              gekuerzt.id = neueId();
              gekuerzt.name = freierName(`${gekuerzt.name} (gekürzt)`);
              if (wechsleZu(gekuerzt)) setDialogOffen(false);
            }).catch((e) => setToast({ kind: "error", text: e instanceof Error ? e.message : "Datei nicht lesbar." }));
          },
        });
        return;
      }
      setToast({ kind: "error", text: fehler instanceof Error ? fehler.message : "Datei nicht lesbar." });
    }
  }

  async function importErsetzen(projekt: Projekt) {
    setImportFrage(null);
    if (projekt.id !== aktuellRef.current.id && await istAnderswoOffen(projekt.id)) {
      setToast({ kind: "error", text: "Dieses Projekt ist in einem anderen Fenster offen. Schließe es dort zuerst." });
      return;
    }
    if (wechsleZu({ ...projekt, rev: undefined })) {
      dirtyRef.current = true;
      speichereAktuell({ ueberschreiben: true });
      setDialogOffen(false);
    }
  }

  function importAlsKopie(projekt: Projekt) {
    setImportFrage(null);
    if (wechsleZu({ ...projekt, id: neueId(), name: freierName(projekt.name), rev: undefined })) setDialogOffen(false);
  }

  async function handleSammlungImportieren(datei: File, optionen: SammlungsOptionen = {}) {
    try {
      const uebersprungen: UebersprungenesProjekt[] = [];
      const ohneAufgabenkarte: Projekt[] = [];
      const gelesen = await importiereProjektsammlung(datei, { ...optionen, uebersprungen, ohneAufgabenkarte });
      // Zweimal wiederherstellen soll nicht alles verdoppeln: Was es mit gleichem Inhalt schon gibt, bleibt, wie es ist.
      const vorhandene = listeProjekte().map((eintrag) => ladeProjekt(eintrag.id)).filter((p): p is Projekt => p !== null);
      const { neu, doppelt } = trenneSchonVorhandene(gelesen, vorhandene);
      if (neu.length) speichereNeueProjekte(neu);
      setEintraege(listeProjekte());
      setDialogOffen(false);
      const meldung = sammlungsMeldung({ neu: neu.length, doppelt: doppelt.length, uebersprungen, ohneKarte: zaehleOhneAufgabenkarte(neu, ohneAufgabenkarte) });
      // Ist der Ordner „Projekte“ verbunden, gehören die neuen Projekte auch dorthin; sonst steht „Ordner ✓“ da, und die Dateien fehlen.
      const imOrdner = await ordner.spiegleNeue(neu);
      if (imOrdner) {
        const ordnerMeldung = ordnerSicherungMeldung(imOrdner.geschrieben, neu.length);
        meldung.text += ` ${ordnerMeldung.text}`;
        if (ordnerMeldung.kind === "error") meldung.kind = "error";
      }
      setToast({ kind: meldung.kind, text: meldung.text });
    } catch (fehler) {
      if (fehler instanceof UnbekannteBloeckeFehler && !optionen.unbekannteWeglassen) {
        setSammlungFrage({
          titel: "Die Sicherung enthält Blöcke, die diese Fassung von Codelia nicht kennt",
          zeilen: [fehler.message],
          knopf: "Ohne diese Blöcke wiederherstellen",
          weiter: () => void handleSammlungImportieren(datei, { ...optionen, unbekannteWeglassen: true }),
        });
        return;
      }
      if (fehler instanceof SammlungBeschaedigtFehler && !optionen.beschaedigteUeberspringen && fehler.beschaedigt.length < fehler.gesamt) {
        const zeilen = fehler.beschaedigt.slice(0, 5).map((u) => `${u.name ? `„${u.name}“` : `Nr. ${u.nummer}`}: ${u.grund}`);
        if (fehler.beschaedigt.length > 5) zeilen.push(`… und ${fehler.beschaedigt.length - 5} weitere`);
        setSammlungFrage({
          titel: `In der Sicherung ${fehler.beschaedigt.length === 1 ? "ist ein Projekt" : `sind ${fehler.beschaedigt.length} Projekte`} beschädigt`,
          zeilen,
          knopf: `Die übrigen ${fehler.gesamt - fehler.beschaedigt.length} wiederherstellen`,
          weiter: () => void handleSammlungImportieren(datei, { ...optionen, beschaedigteUeberspringen: true }),
        });
        return;
      }
      setToast({ kind: "error", text: fehler instanceof Error ? fehler.message : "Sicherung nicht lesbar." });
    }
  }

  return { importFrage, setImportFrage, sammlungFrage, setSammlungFrage, handleImportieren, importErsetzen, importAlsKopie, handleSammlungImportieren };
}
