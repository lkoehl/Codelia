import {
  type CSSProperties,
  useCallback,
  useRef,
  useState,
} from "react";
import * as Blockly from "blockly";
import { Simulator } from "./sim/Simulator";
import { useOrdner } from "./project/useOrdner";
import { ProjektDialog } from "./project/ProjektDialog";
import { InfoDialog } from "./project/InfoDialog";
import { VariablenDialog } from "./project/VariablenDialog";
import { useCalliope } from "./device/useCalliope";
import { useCalliopeBluetooth } from "./device/useCalliopeBluetooth";
import { Hinweisleisten } from "./ui/Hinweisleisten";
import { AufgabenKarte } from "./project/AufgabenKarte";
import { SerialMonitor } from "./device/SerialMonitor";
import { useUebertragung } from "./device/useUebertragung";
import { useAktualisierung } from "./pwa/useAktualisierung";
import { useInstallation } from "./pwa/useInstallation";
import { initialisiereBlockly } from "./editor/blocklyInit";
import { useHexVorladen } from "./hex/ladeHex";
import { Kopfleiste } from "./ui/Kopfleiste";
import { Seitenleiste } from "./ui/Seitenleiste";
import { useSeitenleiste } from "./ui/useSeitenleiste";
import { AnsichtUmschalter } from "./ui/AnsichtUmschalter";
import { useAnsicht, useBeamer, useSchmalerBildschirm } from "./ui/useAnsicht";
import { useGeraeteFehler, useMeldung, useMeldungsFrist, useOfflineHinweis } from "./ui/hinweise";
import { Meldung } from "./ui/Meldung";
import { useProjektStand } from "./project/useProjektStand";
import { useCodeVorschau } from "./editor/useCodeVorschau";
import { VARIABLEN_ABSCHNITTE } from "./editor/kategorien";
import { useArbeitsraum } from "./editor/useArbeitsraum";
import { useVariablenDialog } from "./editor/useVariablenDialog";
import { useErweiterungsPanel } from "./editor/useErweiterungsPanel";
import { Arbeitsflaeche } from "./editor/Arbeitsflaeche";
import { useWerkzeugkasten } from "./editor/useWerkzeugkasten";
import { useBlockMarkierung } from "./editor/useBlockMarkierung";
import { useAutospeichern } from "./project/useAutospeichern";
import { useProjektSitzung } from "./project/useProjektSitzung";
import { useAufgabenAblauf } from "./project/useAufgabenAblauf";
import { AufgabeDialoge } from "./project/AufgabeDialoge";
import { useProjektImport } from "./project/useProjektImport";
import { ProjektFragen } from "./project/ProjektFragen";
import { useProjektSicherung } from "./project/useProjektSicherung";
import { useFremdaenderungen, useSicherungsTipp, useSpeichernBeimVerlassen } from "./project/speicherWirkungen";

initialisiereBlockly();

export default function App() {
  const blocklyDivRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);

  const stand = useProjektStand();
  const {
    projektId, name, eintraege,
    erweiterungen, zusatzbereiche,
    stufe, aufgabe, aufgabeOffen, setAufgabeOffen,
    wechseltRef, dirtyRef, bearbeitetRef,
  } = stand;
  const [infoDialogOffen, setInfoDialogOffen] = useState(false);
  const {
    variablenDialogOffen, setVariablenDialogOffen, variablenArt, variablenTyp, setVariablenTyp,
    variablenName, setVariablenName, variablenFehler, setVariablenFehler,
    oeffneVariablenFenster, oeffneListenFenster, handleVariableErstellen,
  } = useVariablenDialog(workspaceRef);
  const schmal = useSchmalerBildschirm();

  const { toast, setToast } = useMeldung();
  const ordner = useOrdner({ beiProblem: (text) => setToast({ kind: "error", text }) });
  const aktualisierung = useAktualisierung();
  const installation = useInstallation();
  const mini = useCalliope();
  const bluetooth = useCalliopeBluetooth();

  const vorschau = useCodeVorschau(workspaceRef, wechseltRef);
  const { simCode, eingaben, isEmpty, scheduleCodeRefresh, bricheVorschauAb } = vorschau;
  const autosave = useAutospeichern({ workspaceRef, stand, ordnerSpiegle: ordner.spiegle, setToast });
  const {
    setKonflikt, speichereAktuell, brichGeplantesSpeichernAb, scheduleAutosave,
  } = autosave;
  const sitzung = useProjektSitzung({ workspaceRef, stand, autosave, vorschau, setToast });
  const {
    dialogOffen, setDialogOffen,
    belegeOderKopiere, alsKopieWeiterarbeiten, ladeStartprojekt,
    handleNeu, handleDuplizieren, handleOeffnen, handleLoeschen,
  } = sitzung;
  const ablauf = useAufgabenAblauf({ workspaceRef, stand, autosave, sitzung, setToast });
  const {
    setZuruecksetzenFrage, setAufgabeDialogOffen, handleBeispielOeffnen, oeffneAufgabeAusAdresse,
  } = ablauf;
  const dateien = useProjektImport({ stand, autosave, sitzung, aufgabenAblauf: ablauf, ordner, setToast });
  const { handleImportieren, handleSammlungImportieren } = dateien;
  const { handleExportieren, handleOrdnerVerbinden, handleOrdnerErlaubnis, handleAlleSichern } =
    useProjektSicherung({ workspaceRef, stand, ordner, setToast });

  const panel = useErweiterungsPanel({ workspaceRef, blocklyDivRef, stand, scheduleAutosave, setToast });

  const scheduleWorkspaceUpdate = useCallback(() => {
    scheduleCodeRefresh();
    scheduleAutosave();
  }, [scheduleAutosave, scheduleCodeRefresh]);

  // Die Reihenfolge der Hook-Aufrufe ist die Reihenfolge der Wirkungen, und an drei Stellen hängt das Verhalten daran:
  //  - useArbeitsraum füllt workspaceRef; useBeamer, useAnsicht und useWerkzeugkasten lesen ihn beim ersten Lauf und
  //    müssen darunter stehen.
  //  - useOfflineHinweis steht vor useGeraeteFehler: Bei gleichzeitigen Meldungen gewinnt die jüngere, und der Hinweis
  //    „läuft jetzt auch ohne Internet“ darf keinen Fehler überdecken.
  //  - useOrdner meldet seinen pagehide-Zuhörer vor useSpeichernBeimVerlassen an: Beim Verlassen leert er den Ordner,
  //    bevor der Autosave den jüngsten Stand zur Spiegelung vormerkt.
  // Der Arbeitsraum (Blockly) entsteht hier, nach useCalliopeBluetooth und vor allen Wirkungen darunter, die ihn voraussetzen.
  useArbeitsraum({
    workspaceRef,
    blocklyDivRef,
    beimAufbau: (workspace) => {
      ladeStartprojekt(workspace);
      // Erst das Startprojekt belegen (oder ein freies suchen), dann die Aufgabe aus der Adresse:
      // Beide gleichzeitig würden um dieselbe Sperre streiten, und der Start landete in einem fremden Projekt.
      void belegeOderKopiere(true).then(oeffneAufgabeAusAdresse);
    },
    debugZusatz: () => ({ zustand: stand.schnappschuss }),
    kategorien: { beiNeueVariable: oeffneVariablenFenster, beiNeueListe: oeffneListenFenster },
    beiAenderung: scheduleWorkspaceUpdate,
    beiErweiterungenAuswahl: panel.setErweiterungenOffen,
    beimAbbau: () => {
      bricheVorschauAb();
      brichGeplantesSpeichernAb();
    },
  });

  useOfflineHinweis(aktualisierung, toast, setToast);

  const [beamer, setBeamer] = useBeamer(workspaceRef);
  const { ansicht, setAnsicht, schritt, setSchritt } = useAnsicht(workspaceRef);

  useWerkzeugkasten(workspaceRef, { erweiterungen, zusatzbereiche, stufe, aufgabe });

  const seitenleiste = useSeitenleiste();

  useHexVorladen();

  useSicherungsTipp(bearbeitetRef, setToast);

  useFremdaenderungen(stand, setKonflikt);

  useSpeichernBeimVerlassen(wechseltRef, dirtyRef, speichereAktuell);

  useGeraeteFehler(mini, bluetooth, setToast);

  useMeldungsFrist(toast, setToast);

  const { beiSimulatorBlockStabil } = useBlockMarkierung(workspaceRef);

  const uebertragung = useUebertragung({ workspaceRef, name, mini, bluetooth, setToast });

  return (
    <div className="app">
      <Kopfleiste
        workspaceRef={workspaceRef}
        stand={stand}
        autosave={autosave}
        sitzung={sitzung}
        seitenleiste={seitenleiste}
        beamer={beamer}
        setBeamer={setBeamer}
        mini={mini}
        bluetooth={bluetooth}
        uebertragung={uebertragung}
        setInfoDialogOffen={setInfoDialogOffen}
      />

      {aufgabe && (
        <AufgabenKarte
          aufgabe={aufgabe}
          offen={aufgabeOffen}
          onUmschalten={() => setAufgabeOffen((offen) => !offen)}
          onZuruecksetzen={() => setZuruecksetzenFrage(true)}
        />
      )}

      <Hinweisleisten
        aktualisierung={aktualisierung}
        mini={mini}
        bluetooth={bluetooth}
        autosave={autosave}
        alsKopieWeiterarbeiten={alsKopieWeiterarbeiten}
        handleExportieren={handleExportieren}
        setToast={setToast}
      />

      <AnsichtUmschalter ansicht={ansicht} setAnsicht={setAnsicht} />

      <main
        ref={seitenleiste.mainRef}
        data-ansicht={ansicht}
        className={`main${seitenleiste.resizeAktiv ? " ist-am-resizen" : ""}`}
        style={{ "--seitenleisten-breite": `${seitenleiste.breite}px` } as CSSProperties}
      >
        <Arbeitsflaeche blocklyDivRef={blocklyDivRef} stand={stand} panel={panel} isEmpty={isEmpty} schmal={schmal} ansicht={ansicht} schritt={schritt} />

        <Seitenleiste steuerung={seitenleiste}>
          {eingaben && <Simulator key={projektId} code={simCode} leer={isEmpty} eingaben={eingaben} pausiert={schmal && ansicht === "editor"} onBlock={beiSimulatorBlockStabil} onSchritt={setSchritt} />}

          {mini.unterstuetzt && (mini.status === "verbunden" || mini.status === "uebertraegt") && (
            <SerialMonitor
              ausgabe={mini.ausgabe}
              verbunden
              nichtVerfuegbar={mini.seriellNichtVerfuegbar}
              onLeeren={mini.ausgabeLeeren}
            />
          )}

        </Seitenleiste>
      </main>

      {dialogOffen && (
        <ProjektDialog
          eintraege={eintraege}
          aktuelleId={projektId}
          onOeffnen={handleOeffnen}
          onNeu={handleNeu}
          onDuplizieren={handleDuplizieren}
          onLoeschen={handleLoeschen}
          onExportieren={handleExportieren}
          onImportieren={handleImportieren}
          onAlleSichern={handleAlleSichern}
          onSammlungImportieren={handleSammlungImportieren}
          onBeispielOeffnen={handleBeispielOeffnen}
          onAufgabeErstellen={() => { setDialogOffen(false); setAufgabeDialogOffen(true); }}
          ordner={ordner.zustand}
          onOrdnerVerbinden={handleOrdnerVerbinden}
          onOrdnerErlaubnis={handleOrdnerErlaubnis}
          onOrdnerTrennen={ordner.trennen}
          onSchliessen={() => setDialogOffen(false)}
        />
      )}

      {infoDialogOffen && (
        <InfoDialog
          onSchliessen={() => setInfoDialogOffen(false)}
          installieren={installation.kannInstallieren ? () => void installation.installieren() : undefined}
          zeigeAppleHinweis={installation.zeigeAppleHinweis}
          board={{ verbunden: mini.status === "verbunden", pruefen: mini.pruefeBoard, protokoll: mini.uebertragungsprotokoll }}
        />
      )}

      <AufgabeDialoge aufgabe={aufgabe} name={name} ablauf={ablauf} />

      <ProjektFragen sitzung={sitzung} dateien={dateien} aufgabenAblauf={ablauf} />

      {variablenDialogOffen && (
        <VariablenDialog
          art={variablenArt}
          typen={VARIABLEN_ABSCHNITTE.map((abschnitt) => abschnitt.typ)}
          typ={variablenTyp}
          name={variablenName}
          fehler={variablenFehler}
          onName={(neu) => { setVariablenName(neu); setVariablenFehler(null); }}
          onTyp={setVariablenTyp}
          onAnlegen={handleVariableErstellen}
          onAbbrechen={() => setVariablenDialogOffen(false)}
        />
      )}

      {toast && <Meldung toast={toast} />}
    </div>
  );
}
