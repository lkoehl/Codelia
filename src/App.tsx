import {
  type CSSProperties,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import * as Blockly from "blockly";
import {
  baueWerkzeugkasten,
  STUFEN,
  istStufe,
  type Stufe,
  ZUSATZBEREICHE,
  type ZusatzbereichId,
} from "./blocks/toolbox";
import { ErweiterungenPanel } from "./blocks/ErweiterungenPanel";
import { codeliaTheme, gitterFarbe } from "./blocks/theme";
import { generatePython } from "./blocks/generator";
import { generateSimJs } from "./sim/generator";
import { Simulator } from "./sim/Simulator";
import { aktualisiereVariablenbereich } from "./blocks/declarations";
import { updateOrphanBlocks } from "./blocks/orphans";
import { listeProjekte } from "./project/storage";
import { useOrdner } from "./project/useOrdner";
import { letzteSicherung, speichereStandardStufe, vorZeit } from "./project/sicherung";
import { ProjektDialog } from "./project/ProjektDialog";
import { InfoDialog } from "./project/InfoDialog";
import { VariablenDialog } from "./project/VariablenDialog";
import { useCalliope } from "./device/useCalliope";
import { useCalliopeBluetooth } from "./device/useCalliopeBluetooth";
import { BeamerIcon, HakenIcon, WarnIcon } from "./icons";
import { InfoIcon } from "./ui/InfoIcon";
import { funktionenFlyout } from "./blocks/funktionen";
import { AufgabenKarte } from "./project/AufgabenKarte";
import { schraenktEin } from "./project/aufgabe";
import { SerialMonitor } from "./device/SerialMonitor";
import { useUebertragung } from "./device/useUebertragung";
import { Uebertragungsleiste } from "./device/Uebertragungsleiste";
import { useAktualisierung } from "./pwa/useAktualisierung";
import { useInstallation } from "./pwa/useInstallation";
import { initialisiereBlockly } from "./editor/blocklyInit";
import { START_BLOCK_TYPE, sichereStartblock } from "./editor/startblock";
import { ladeHexBuilder, useHexVorladen } from "./hex/ladeHex";
import { HerzMatrix } from "./ui/HerzMatrix";
import { Seitenleiste } from "./ui/Seitenleiste";
import { useSeitenleiste } from "./ui/useSeitenleiste";
import { AnsichtUmschalter } from "./ui/AnsichtUmschalter";
import { useAnsicht, useBeamer, useSchmalerBildschirm } from "./ui/useAnsicht";
import { useGeraeteFehler, useMeldung, useMeldungsFrist, useOfflineHinweis } from "./ui/hinweise";
import { Meldung } from "./ui/Meldung";
import { useProjektStand } from "./project/useProjektStand";
import { useCodeVorschau } from "./editor/useCodeVorschau";
import { VARIABLEN_ABSCHNITTE } from "./editor/kategorien";
import { useVariablenDialog } from "./editor/useVariablenDialog";
import { useErweiterungsPanel } from "./editor/useErweiterungsPanel";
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
  const orphanFrameRef = useRef<number | undefined>(undefined);

  const stand = useProjektStand();
  const {
    projektId, name, eintraege, setEintraege,
    erweiterungen, zusatzbereiche,
    stufe, setStufe, aufgabe, aufgabeOffen, setAufgabeOffen,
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
    konflikt, setKonflikt, speicherstatus, speichereAktuell, brichGeplantesSpeichernAb, scheduleAutosave,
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
  const sicherungZeit = letzteSicherung();
  const speicherTitel = speicherstatus === "fehler"
    ? "Nicht gespeichert · bitte als Datei sichern"
    : `Auf diesem Gerät gespeichert. ${sicherungZeit ? `Zuletzt als Datei gesichert: ${vorZeit(sicherungZeit)}.` : "Noch nicht als Datei gesichert."}`;

  const {
    erweiterungenOffen, setErweiterungenOffen, handleErweiterungenSchliessen, handleErweiterungHinzufuegen,
    handleZusatzbereichToggle, handleErweiterungEntfernen,
  } = useErweiterungsPanel({ workspaceRef, blocklyDivRef, stand, scheduleAutosave, setToast });

  const scheduleWorkspaceUpdate = useCallback(() => {
    scheduleCodeRefresh();
    scheduleAutosave();
  }, [scheduleAutosave, scheduleCodeRefresh]);

  // Blockly einmalig aufbauen — bewusst außerhalb von React verwaltet.
  useEffect(() => {
    const div = blocklyDivRef.current;
    if (!div) return;

    const workspace = Blockly.inject(div, {
      toolbox: baueWerkzeugkasten(erweiterungen, zusatzbereiche),
      renderer: "zelos",
      theme: codeliaTheme(),
      zoom: {
        controls: true,
        wheel: true,
        pinch: true,
        startScale: 0.95,
        minScale: 0.4,
        maxScale: 2.2,
      },
      trashcan: true,
      sounds: false,
      // Eigener Medienordner (public/blockly-media): Blockly holt Papierkorb, Löschsymbol und Mauszeiger
      // sonst von blockly-demo.appspot.com, einem fremden Server. Relativ zur Seite, damit es auch im
      // Unterordner einer Schule gilt.
      media: "./blockly-media/",
      grid: { spacing: 28, length: 3, colour: gitterFarbe(), snap: true },
    });
    workspaceRef.current = workspace;

    ladeStartprojekt(workspace);
    // Erst das Startprojekt belegen (oder ein freies suchen), dann die Aufgabe aus der Adresse:
    // Beide gleichzeitig würden um dieselbe Sperre streiten, und der Start landete in einem fremden Projekt.
    void belegeOderKopiere(true).then(oeffneAufgabeAusAdresse);

    // Test- und Debug-Zugriff, u. a. für automatisierte Prüfungen des
    // Python-Generators über die Browser-Konsole. Zusammengesetzt statt
    // zugewiesen: Der Simulator trägt sich hier ebenfalls ein, und seine
    // Effekte laufen vor denen dieser Komponente.
    const debugZugang = (window as unknown as { __codelia?: object }).__codelia ?? {};
    (window as unknown as { __codelia: object }).__codelia = Object.assign(debugZugang, {
      workspace,
      loadProgram: (json: object) => {
        Blockly.serialization.workspaces.load(json, workspace);
        sichereStartblock(workspace);
      },
      getProgram: () => Blockly.serialization.workspaces.save(workspace),
      getPython: () => generatePython(workspace),
      getSimJs: () => generateSimJs(workspace),
      getHex: async () => {
        const { buildHex } = await ladeHexBuilder();
        return buildHex(generatePython(workspace));
      },
      // Ein Schnappschuss des Projektzustands für Tests und die Konsole: Was gilt gerade, und was steht im Speicher?
      zustand: stand.schnappschuss,
    });

    workspace.registerToolboxCategoryCallback("CODELIA_VARIABLES", () => {
      const variablen = workspace.getAllVariables();
      // Ältere Projekte verwendeten noch Variablen ohne festgelegten Typ.
      const alteVariablen = variablen.filter((variable) => variable.type === "");
      const inhalt: object[] = [
        {
          kind: "button",
          text: "＋ Neue Variable anlegen",
          callbackKey: "CODELIA_CREATE_VARIABLE",
        },
      ];

      for (const abschnitt of VARIABLEN_ABSCHNITTE) {
        const dieser = variablen.filter((variable) => variable.type === abschnitt.typ);
        if (!dieser.length) continue;
        const variableId = dieser[0].getId();
        inhalt.push({ kind: "label", text: abschnitt.titel },
          {
            kind: "block", type: abschnitt.setzen,
            fields: { VAR: { id: variableId } },
            inputs: { VALUE: { shadow: abschnitt.vorgabe } },
          },
        );
        if (abschnitt.aendern) inhalt.push({
          kind: "block", type: abschnitt.aendern,
          fields: { VAR: { id: variableId } },
          inputs: { DELTA: { shadow: { type: "math_number", fields: { NUM: 1 } } } },
        });
        for (const variable of dieser) inhalt.push({
          kind: "block", type: abschnitt.lesen, fields: { VAR: { id: variable.getId() } },
        });
      }
      if (alteVariablen.length) {
        const variableId = alteVariablen[0].getId();
        inhalt.push({ kind: "label", text: "Ältere Variablen ohne Typ" },
          {
            kind: "block", type: "variables_set",
            fields: { VAR: { id: variableId } },
            inputs: { VALUE: { shadow: { type: "math_number", fields: { NUM: 0 } } } },
          },
          {
            kind: "block", type: "math_change",
            fields: { VAR: { id: variableId } },
            inputs: { DELTA: { shadow: { type: "math_number", fields: { NUM: 1 } } } },
          },
        );
        for (const variable of alteVariablen) inhalt.push({
          kind: "block", type: "variables_get", fields: { VAR: { id: variable.getId() } },
        });
      }

      return inhalt as unknown as Blockly.utils.toolbox.FlyoutDefinition;
    });

    workspace.registerButtonCallback("CODELIA_CREATE_VARIABLE", oeffneVariablenFenster);

    workspace.registerButtonCallback("CODELIA_CREATE_LIST", oeffneListenFenster);

    workspace.registerToolboxCategoryCallback(
      "CODELIA_FUNCTIONS",
      (ws) => funktionenFlyout(ws as Blockly.WorkspaceSvg) as unknown as Blockly.utils.toolbox.FlyoutDefinition,
    );

    workspace.registerToolboxCategoryCallback("CODELIA_LISTS", () => {
      const listen = workspace.getAllVariables().filter(
        (variable) => variable.type === "Liste",
      );
      const inhalt: object[] = [
        {
          kind: "button",
          text: "＋ Neue Liste anlegen",
          callbackKey: "CODELIA_CREATE_LIST",
        },
      ];

      if (listen.length) {
        const listenId = listen[0].getId();
        const listeAlsEingabe = {
          block: {
            type: "codelia_var_list_get",
            fields: { VAR: { id: listenId } },
          },
        };
        inhalt.push(
          { kind: "block", type: "lists_create_empty" },
          {
            kind: "block",
            type: "lists_create_with",
            // Drei echte Zahlen als Vorlage: Platzhalterblöcke (shadow) stören das Zahnrad von Blockly beim Entfernen von
            // Feldern und bei Rückgängig und Wiederholen. Leere Felder füllen die Generatoren mit 0 oder einem leeren Text.
            inputs: Object.fromEntries([1, 2, 3].map((zahl, i) => [`ADD${i}`, { block: { type: "math_number", fields: { NUM: zahl } } }])),
          },
          { kind: "block", type: "codelia_list_append", inputs: { LISTE: listeAlsEingabe } },
          { kind: "block", type: "codelia_list_length", inputs: { LISTE: listeAlsEingabe } },
          { kind: "block", type: "codelia_list_is_empty", inputs: { LISTE: listeAlsEingabe } },
          { kind: "block", type: "codelia_list_get", inputs: { LISTE: listeAlsEingabe } },
          { kind: "block", type: "codelia_list_set", inputs: { LISTE: listeAlsEingabe } },
          { kind: "block", type: "codelia_list_remove", inputs: { LISTE: listeAlsEingabe } },
          { kind: "label", text: "Deine Listen" },
        );
        for (const liste of listen) {
          inhalt.push({
            kind: "block",
            type: "codelia_var_list_get",
            fields: { VAR: { id: liste.getId() } },
          });
        }
      }

      return inhalt as unknown as Blockly.utils.toolbox.FlyoutDefinition;
    });

    // Die Kategorie öffnet eine HTML-Kartenauswahl neben dem Werkzeugkasten.
    // Der leere Blockly-Flyout hält die normale Kategorieauswahl intakt.
    workspace.registerToolboxCategoryCallback("CODELIA_EXTENSIONS", () => []);

    const strukturelleEreignisse = new Set<string>([
      Blockly.Events.BLOCK_CREATE,
      Blockly.Events.BLOCK_DELETE,
      Blockly.Events.BLOCK_MOVE,
    ]);

    const markiereLoseBloeckeWennFrei = () => {
      if (workspace.isDragging()) {
        orphanFrameRef.current = window.requestAnimationFrame(
          markiereLoseBloeckeWennFrei,
        );
        return;
      }
      orphanFrameRef.current = undefined;
      updateOrphanBlocks(workspace);
    };

    workspace.addChangeListener((event) => {
      if (event.type === Blockly.Events.TOOLBOX_ITEM_SELECT) {
        // Aktuelle Auswahl lesen: updateToolbox kann mehrere Auswahlereignisse
        // hintereinander auslösen, deren Zwischenstände bereits veraltet sind.
        const ausgewaehlt = workspace.getToolbox()?.getSelectedItem();
        setErweiterungenOffen(ausgewaehlt?.getId() === "codelia-extensions");
      }
      // Blockly 11 hat mehrere eigene UI-Ereignistypen (Auswahl, Klick,
      // Werkzeugkasten, Drag ...). isUiEvent deckt sie alle ab; der frühere
      // Vergleich mit Events.UI ließ fast jedes Herumklicken durch.
      if (event.isUiEvent) return;

      if (event.type === Blockly.Events.VAR_CREATE || event.type === Blockly.Events.VAR_DELETE) {
        const start = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
        if (start) aktualisiereVariablenbereich(workspace, start);
      }

      if (
        strukturelleEreignisse.has(event.type) &&
        orphanFrameRef.current === undefined
      ) {
        orphanFrameRef.current = window.requestAnimationFrame(
          markiereLoseBloeckeWennFrei,
        );
      }
      scheduleWorkspaceUpdate();
    });

    const resizeObserver = new ResizeObserver(() => {
      Blockly.svgResize(workspace);
    });
    resizeObserver.observe(div);

    return () => {
      resizeObserver.disconnect();
      bricheVorschauAb();
      brichGeplantesSpeichernAb();
      if (orphanFrameRef.current !== undefined) {
        window.cancelAnimationFrame(orphanFrameRef.current);
      }
      workspace.dispose();
      workspaceRef.current = null;
    };
    // Absichtlich nur beim Mounten/Unmounten — Blockly lebt eigenständig.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      <header className="topbar">
        <div className="topbar-project">
          <div className="brand">
            <HerzMatrix />
            <span className="brand-name">Codelia</span>
          </div>
          <div className="project-heading">
            <input
              className="project-name"
              value={name}
              onChange={(e) => {
                const neuerName = e.target.value;
                stand.setzeName(neuerName);
                scheduleAutosave();
              }}
              placeholder="Projektname"
              aria-label="Projektname"
            />
            <span
              className={`save-status save-status-${speicherstatus}`}
              role="status"
              title={speicherTitel}
            >
              {speicherstatus === "gespeichert" ? (
                <><HakenIcon className="save-status-icon" /><span className="sr-only">Gespeichert</span></>
              ) : speicherstatus === "fehler" ? (
                <><WarnIcon className="save-status-icon" /> Nicht gespeichert</>
              ) : (
                <><span className="save-status-punkte" aria-hidden="true">…</span><span className="sr-only">Wird gespeichert</span></>
              )}
            </span>
          </div>
          <button
            className="btn-quiet project-open"
            onClick={() => {
              setEintraege(listeProjekte());
              setDialogOffen(true);
            }}
            title="Projekte verwalten"
          >
            Projekte
          </button>
        </div>
        <div className="topbar-actions">
          <div className="topbar-tools" role="group" aria-label="Bearbeitung und Ansicht">
            <button
              className="icon-btn"
              title="Rückgängig"
              aria-label="Rückgängig"
              onClick={() => workspaceRef.current?.undo(false)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M9 7 4 12l5 5M4 12h9a6 6 0 0 1 0 12h-3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  transform="translate(0 -2)"
                />
              </svg>
            </button>
            <button
              className="icon-btn"
              title="Wiederholen"
              aria-label="Wiederholen"
              onClick={() => workspaceRef.current?.undo(true)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M15 7l5 5-5 5M20 12h-9a6 6 0 0 0 0 12h3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  transform="translate(0 -2)"
                />
              </svg>
            </button>
            <button
              className={`icon-btn${beamer ? " ist-aktiv" : ""}`}
              title={beamer ? "Beamer-Ansicht ausschalten" : "Beamer-Ansicht: alles größer"}
              aria-label="Beamer-Ansicht"
              aria-pressed={beamer}
              onClick={() => setBeamer((an) => !an)}
            >
              <BeamerIcon />
            </button>
            <select
              className="stufe-wahl"
              value={schraenktEin(aufgabe) ? "aufgabe" : stufe}
              disabled={schraenktEin(aufgabe)}
              aria-label="Stufe: wie viele Blöcke der Werkzeugkasten zeigt"
              title={schraenktEin(aufgabe) ? "Die Aufgabe legt die Blöcke fest" : "Stufe: wie viele Blöcke der Werkzeugkasten zeigt"}
              onChange={(e) => {
                const neu = e.target.value;
                if (!istStufe(neu)) return;
                setStufe(neu);
                speichereStandardStufe(neu);
                scheduleAutosave();
              }}
            >
              {schraenktEin(aufgabe)
                // Die Aufgabe bestimmt die Blöcke; eine Stufe, die nicht gilt, soll nicht angezeigt werden.
                ? <option value="aufgabe">Aufgabe</option>
                : (Object.keys(STUFEN) as Stufe[]).map((id) => (
                  <option key={id} value={id} title={STUFEN[id].beschreibung}>{STUFEN[id].name}</option>
                ))}
            </select>
            <button
              className="icon-btn sidebar-toggle"
              title={seitenleiste.offen ? "Seitenleiste ausblenden" : "Seitenleiste einblenden"}
              aria-label={seitenleiste.offen ? "Seitenleiste ausblenden" : "Seitenleiste einblenden"}
              aria-controls="arbeits-seitenleiste"
              aria-expanded={seitenleiste.offen}
              onClick={() => seitenleiste.setOffen((offen) => !offen)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M4 5.5h16v13H4zM14 5.5v13M16.5 10l2 2-2 2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
          <Uebertragungsleiste mini={mini} bluetooth={bluetooth} uebertragung={uebertragung} />
          <button
            className="btn-quiet"
            title="Datenschutz, Lizenzen und Versionsstand"
            aria-label="Über Codelia: Datenschutz, Lizenzen und Versionsstand"
            onClick={() => setInfoDialogOffen(true)}
          >
            Über
          </button>
        </div>
      </header>

      {aufgabe && (
        <AufgabenKarte
          aufgabe={aufgabe}
          offen={aufgabeOffen}
          onUmschalten={() => setAufgabeOffen((offen) => !offen)}
          onZuruecksetzen={() => setZuruecksetzenFrage(true)}
        />
      )}

      {aktualisierung.neueVersion && (
        <div className="update-banner" role="status">
          <span>Eine neue Version von Codelia ist bereit.</span>
          <button
            className="text-btn"
            // Mitten in einer Übertragung würde das Neuladen den Calliope aus dem Takt bringen.
            disabled={mini.status === "uebertraegt" || bluetooth.status === "uebertraegt"}
            onClick={() => {
              // Erst sichern, dann neu laden: Nichts geht verloren.
              if (speichereAktuell()) void aktualisierung.aktualisieren();
              else setToast({ kind: "error", text: "Erst muss dein Projekt gesichert sein. Schau auf die Meldung oben." });
            }}
          >
            Jetzt aktualisieren
          </button>
          <button className="text-btn" onClick={aktualisierung.spaeter}>Später</button>
        </div>
      )}

      {mini.boardFehler && (
        <div className="save-recovery" role="alert">
          <span>Fehler auf dem Calliope: {mini.boardFehler.text}</span>
          <InfoIcon thema="Fehlermeldung des Calliope">
            <p>Originalmeldung (für die Lehrkraft):</p>
            <pre className="fehler-roh">{mini.boardFehler.roh}</pre>
            {mini.boardFehler.zeile !== null && <p>Zeile {mini.boardFehler.zeile} im erzeugten Python-Programm.</p>}
          </InfoIcon>
          <button className="text-btn" onClick={mini.boardFehlerSchliessen}>Schließen</button>
        </div>
      )}

      {konflikt && <div className="save-recovery" role="alert">
        <span>{konflikt === "geloescht"
          ? "Dieses Projekt wurde in einem anderen Fenster gelöscht."
          : "Dieses Projekt wurde in einem anderen Fenster geändert."}</span>
        <button className="text-btn" onClick={() => speichereAktuell({ ueberschreiben: true })}>Meine Version behalten</button>
        <button className="text-btn" onClick={alsKopieWeiterarbeiten}>Als Kopie speichern</button>
      </div>}

      {speicherstatus === "fehler" && !konflikt && <div className="save-recovery" role="alert">
        <span>Deine letzten Änderungen sind noch nicht gesichert.</span>
        <button className="text-btn" onClick={handleExportieren}>Projektdatei sichern</button>
        <button className="text-btn" onClick={() => speichereAktuell()}>Erneut speichern</button>
      </div>}

      <AnsichtUmschalter ansicht={ansicht} setAnsicht={setAnsicht} />

      <main
        ref={seitenleiste.mainRef}
        data-ansicht={ansicht}
        className={`main${seitenleiste.resizeAktiv ? " ist-am-resizen" : ""}`}
        style={{ "--seitenleisten-breite": `${seitenleiste.breite}px` } as CSSProperties}
      >
        <div className="workspace-pane">
          <div ref={blocklyDivRef} className="blockly-div" />
          {erweiterungenOffen && (
            <ErweiterungenPanel
              erweiterungen={erweiterungen}
              zusatzbereiche={zusatzbereiche}
              gesperrteZusatzbereiche={schraenktEin(aufgabe) && !aufgabe?.bloecke?.length
                ? (Object.keys(ZUSATZBEREICHE) as ZusatzbereichId[]).filter((id) => !aufgabe?.kategorien?.includes(ZUSATZBEREICHE[id].name))
                : []}
              onErweiterungToggle={(id) => {
                if (erweiterungen.includes(id)) handleErweiterungEntfernen(id);
                else handleErweiterungHinzufuegen(id);
              }}
              onZusatzbereichToggle={handleZusatzbereichToggle}
              onSchliessen={handleErweiterungenSchliessen}
            />
          )}
          {isEmpty && !erweiterungenOffen && (
            <div className="empty-hint">
              <p>Ziehe Blöcke hierher.</p>
            </div>
          )}
          {schmal && ansicht === "editor" && schritt && (
            // Bleibt während des Laufs stehen und ist nur ausgegraut, solange ein Block arbeitet (wie im Simulator).
            <button
              className="btn-primary schritt-schweber"
              aria-disabled={!schritt.wartet}
              onClick={() => { if (schritt.wartet) schritt.weiter(); }}
            >
              Weiter
            </button>
          )}
        </div>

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
