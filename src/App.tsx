import {
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import * as Blockly from "blockly";
import * as deMessages from "blockly/msg/de";
import { blockDefinitions } from "./blocks/definitions";
import {
  baueWerkzeugkasten,
  ERWEITERUNGS_ALLE_BLOCKTYPEN,
  ERWEITERUNGEN,
  ZUSATZBEREICHE,
  type ErweiterungId,
  type ZusatzbereichId,
} from "./blocks/toolbox";
import { ErweiterungenPanel } from "./blocks/ErweiterungenPanel";
import { codeliaTheme, gitterFarbe } from "./blocks/theme";
import { generatePython } from "./blocks/generator";
import { generateSimJs } from "./sim/generator";
import { Simulator } from "./sim/Simulator";
import { updateOrphanBlocks } from "./blocks/orphans";
import {
  FORMAT_VERSION,
  freierName,
  listeProjekte,
  ladeProjekt,
  loescheProjekt,
  merkeAktuelleId,
  neueId,
  oeffneStartprojekt,
  speichereProjekt,
  type Projekt,
  type ProjektEintrag,
} from "./project/storage";
import {
  exportiereProjekt,
  exportiereProjektsammlung,
  importiereProjekt,
  importiereProjektsammlung,
} from "./project/file";
import { ProjektDialog } from "./project/ProjektDialog";
import { InfoDialog } from "./project/InfoDialog";
import { defaultProgram } from "./project/defaultProgram";
import type { Beispielprogramm } from "./project/examples";
import { useCalliope } from "./device/useCalliope";
import { HakenIcon, WarnIcon } from "./icons";

Blockly.setLocale(deMessages as unknown as { [key: string]: string });
Blockly.defineBlocksWithJsonArray(blockDefinitions as never[]);
// Der einzige Flyout-Knopf ist „Neue Variable anlegen“. Großzügige Maße machen
// ihn zu einem klaren Einstiegspunkt statt zu einem unscheinbaren Textchip.
Blockly.FlyoutButton.TEXT_MARGIN_X = 48;
Blockly.FlyoutButton.TEXT_MARGIN_Y = 16;
Blockly.FlyoutButton.BORDER_RADIUS = 10;

const HEART = [
  [0, 1, 0, 1, 0],
  [1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1],
  [0, 1, 1, 1, 0],
  [0, 0, 1, 0, 0],
];

const START_BLOCK_TYPE = "codelia_on_start";
const CODE_REFRESH_DELAY_MS = 180;
const AUTOSAVE_DELAY_MS = 1200;
const ERWEITERUNGEN_SPEICHER = "codelia-erweiterungen-v1";
const ZUSATZBEREICHE_SPEICHER = "codelia-zusatzbereiche-v1";
const SEITENLEISTE_BREITE_SPEICHER = "codelia-seitenleiste-breite-v1";
const SEITENLEISTE_OFFEN_SPEICHER = "codelia-seitenleiste-offen-v1";
const SEITENLEISTE_MIN_BREITE = 288;
const SEITENLEISTE_MAX_BREITE = 960;
const ARBEITSFLAECHE_MIN_BREITE = 416;

function ladeErweiterungen(): ErweiterungId[] {
  try {
    const gespeichert = JSON.parse(localStorage.getItem(ERWEITERUNGEN_SPEICHER) ?? "[]");
    if (!Array.isArray(gespeichert)) return [];
    return gespeichert.filter((id): id is ErweiterungId => id in ERWEITERUNGEN);
  } catch {
    return [];
  }
}

function ladeZusatzbereiche(): ZusatzbereichId[] {
  try {
    const gespeichert = JSON.parse(localStorage.getItem(ZUSATZBEREICHE_SPEICHER) ?? "[]");
    if (!Array.isArray(gespeichert)) return [];
    return gespeichert.filter((id): id is ZusatzbereichId => id in ZUSATZBEREICHE);
  } catch {
    return [];
  }
}

function ladeSeitenleistenBreite(): number {
  const gespeichert = Number(localStorage.getItem(SEITENLEISTE_BREITE_SPEICHER));
  return Number.isFinite(gespeichert) &&
    gespeichert >= SEITENLEISTE_MIN_BREITE &&
    gespeichert <= SEITENLEISTE_MAX_BREITE
    ? gespeichert
    : 400;
}

function ladeSeitenleisteOffen(): boolean {
  return localStorage.getItem(SEITENLEISTE_OFFEN_SPEICHER) !== "false";
}

// Firmware und Hex-Bibliothek machen fast das gesamte bisherige Start-Bundle
// aus. Erst im Leerlauf laden; bei einem sehr frühen Klick wartet der Handler
// auf dieselbe Promise, statt das Modul doppelt anzufordern.
let hexBuilderPromise: Promise<typeof import("./hex/buildHex")> | null = null;

function ladeHexBuilder() {
  hexBuilderPromise ??= import("./hex/buildHex");
  return hexBuilderPromise;
}

// requestIdleCallback fehlt vor allem in älteren Safari-Versionen. Die DOM-
// Typen führen es als immer vorhanden; für den echten Laufzeit-Fallback
// betrachten wir die beiden Methoden deshalb bewusst als optional.
function leerlaufApi() {
  return window as unknown as {
    requestIdleCallback?: (
      callback: IdleRequestCallback,
      options?: IdleRequestOptions,
    ) => number;
    cancelIdleCallback?: (id: number) => void;
  };
}

/**
 * Jeder Arbeitsraum hat genau einen festen Einstiegspunkt. Der Block wird
 * bewusst nicht im Werkzeugkasten angeboten: Ein neues oder importiertes
 * Programm beginnt immer an derselben, verlässlichen Stelle.
 */
function sichereStartblock(workspace: Blockly.WorkspaceSvg) {
  let start = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
  if (!start) {
    const neuerStart = workspace.newBlock(START_BLOCK_TYPE) as Blockly.BlockSvg;
    neuerStart.initSvg();
    neuerStart.moveBy(40, 40);
    neuerStart.render();
    start = neuerStart;
  }
  start.setDeletable(false);
  start.setMovable(false);
}

/** Legt eine Variable sichtbar am Programmanfang an. */
function legeVariableAn(
  workspace: Blockly.WorkspaceSvg,
  variableId: string,
  startwertTyp: "math_number" | "lists_create_empty",
) {
  const start = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
  if (!start) return;

  const bisherErsterBlock = start.getNextBlock();
  if (start.nextConnection?.isConnected()) start.nextConnection.disconnect();

  const setzer = workspace.newBlock("variables_set") as Blockly.BlockSvg;
  const startwert = workspace.newBlock(startwertTyp) as Blockly.BlockSvg;
  setzer.initSvg();
  startwert.initSvg();
  setzer.setFieldValue(variableId, "VAR");
  if (startwertTyp === "math_number") startwert.setFieldValue("0", "NUM");
  setzer.getInput("VALUE")?.connection?.connect(startwert.outputConnection);
  start.nextConnection?.connect(setzer.previousConnection);
  if (bisherErsterBlock?.previousConnection) {
    setzer.nextConnection?.connect(bisherErsterBlock.previousConnection);
  }
  startwert.render();
  setzer.render();
}

function HeartMatrix() {
  return (
    <svg className="logo" viewBox="0 0 50 50" aria-hidden="true">
      {HEART.map((row, y) =>
        row.map((lit, x) =>
          lit ? (
            <circle key={`${x}-${y}`} cx={x * 10 + 5} cy={y * 10 + 5} r={3.4} />
          ) : (
            <circle key={`${x}-${y}`} cx={x * 10 + 5} cy={y * 10 + 5} r={1.4} className="dim" />
          ),
        ),
      )}
    </svg>
  );
}

interface Toast {
  kind: "ok" | "error";
  text: string;
}

export default function App() {
  const mainRef = useRef<HTMLElement>(null);
  const blocklyDivRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const refreshTimerRef = useRef<number | undefined>(undefined);
  const saveTimerRef = useRef<number | undefined>(undefined);
  const saveIdleRef = useRef<number | undefined>(undefined);
  const orphanFrameRef = useRef<number | undefined>(undefined);
  // Blockly bekommt seinen Änderungs-Zuhörer genau einmal beim Einhängen. Ohne
  // diese Refs würde er für immer den Projektnamen und die id sehen, die beim
  // ersten Rendern galten — ein Umbenennen wäre nach der nächsten
  // Blockänderung wieder überschrieben.
  const aktuellRef = useRef({ id: "", name: "Mein Programm" });
  /** Während eines Projektwechsels darf das Autosave nicht dazwischenfunken. */
  const wechseltRef = useRef(false);

  const [projektId, setProjektId] = useState<string>("");
  const [name, setName] = useState("Mein Programm");
  const [eintraege, setEintraege] = useState<ProjektEintrag[]>([]);
  const [dialogOffen, setDialogOffen] = useState(false);
  const [infoDialogOffen, setInfoDialogOffen] = useState(false);
  const [variablenDialogOffen, setVariablenDialogOffen] = useState(false);
  const [variablenArt, setVariablenArt] = useState<"variable" | "liste">("variable");
  const [variablenName, setVariablenName] = useState("");
  const [variablenFehler, setVariablenFehler] = useState<string | null>(null);
  const [erweiterungen, setErweiterungen] = useState<ErweiterungId[]>(ladeErweiterungen);
  const [zusatzbereiche, setZusatzbereiche] = useState<ZusatzbereichId[]>(ladeZusatzbereiche);
  const [seitenleisteOffen, setSeitenleisteOffen] = useState(ladeSeitenleisteOffen);
  const [seitenleistenBreite, setSeitenleistenBreite] = useState(ladeSeitenleistenBreite);
  const [seitenleistenResizeAktiv, setSeitenleistenResizeAktiv] = useState(false);
  const [erweiterungenOffen, setErweiterungenOffen] = useState(false);

  // Bei jedem Rendern nachziehen, damit der Blockly-Zuhörer immer den
  // aktuellen Stand sieht.
  aktuellRef.current = { id: projektId, name };
  /** Dasselbe Programm als JavaScript für den Simulator; null bei Fehlern. */
  const [simCode, setSimCode] = useState<string | null>(null);

  // Das Plus direkt am Startblock ist der schnellste Weg, eine Variable als
  // sichtbaren Teil des Programms anzulegen.
  useEffect(() => {
    const beiNeuerVariable = () => {
      setVariablenArt("variable");
      setVariablenName("");
      setVariablenFehler(null);
      setVariablenDialogOffen(true);
    };
    window.addEventListener("codelia-neue-variable", beiNeuerVariable);
    return () => window.removeEventListener("codelia-neue-variable", beiNeuerVariable);
  }, []);
  const [isEmpty, setIsEmpty] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const mini = useCalliope();

  const refresh = useCallback(() => {
    const ws = workspaceRef.current;
    if (!ws) return;
    // Der Simulator erhält seinen eigenen, vom unsichtbaren Python-Export
    // unabhängigen Programmstand.
    try {
      setSimCode(generateSimJs(ws));
    } catch {
      setSimCode(null);
    }
    setIsEmpty(ws.getAllBlocks(false).every((block) => block.type === START_BLOCK_TYPE));
  }, []);

  const speichereAktuell = useCallback(() => {
    const ws = workspaceRef.current;
    const { id, name: aktuellerName } = aktuellRef.current;
    if (!ws || !id) return;
    try {
      speichereProjekt({
        id,
        formatVersion: FORMAT_VERSION,
        name: aktuellerName,
        workspace: Blockly.serialization.workspaces.save(ws),
        geaendertAm: new Date().toISOString(),
      });
    } catch {
      setToast({
        kind: "error",
        text:
          "Dein Projekt konnte nicht gespeichert werden — der Speicher des " +
          "Browsers ist voll. Lösche ältere Projekte oder sichere sie als Datei.",
      });
    }
  }, []);

  const scheduleCodeRefresh = useCallback(() => {
    window.clearTimeout(refreshTimerRef.current);
    const aktualisierenWennFrei = () => {
      const ws = workspaceRef.current;
      if (!ws || wechseltRef.current) return;
      // Ein Timer kann genau dann fällig werden, wenn der Nutzer den nächsten
      // Block schon in der Hand hat. Während eines Drags hat Responsiveness
      // Vorrang vor der nur informativen Codevorschau.
      if (ws.isDragging()) {
        refreshTimerRef.current = window.setTimeout(aktualisierenWennFrei, 100);
        return;
      }
      refresh();
    };
    refreshTimerRef.current = window.setTimeout(
      aktualisierenWennFrei,
      CODE_REFRESH_DELAY_MS,
    );
  }, [refresh]);

  const brichGeplantesSpeichernAb = useCallback(() => {
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = undefined;
    const leerlauf = leerlaufApi();
    if (saveIdleRef.current !== undefined && leerlauf.cancelIdleCallback) {
      leerlauf.cancelIdleCallback(saveIdleRef.current);
      saveIdleRef.current = undefined;
    }
  }, []);

  const scheduleAutosave = useCallback(() => {
    brichGeplantesSpeichernAb();
    saveTimerRef.current = window.setTimeout(() => {
      const speichernWennFrei = () => {
        saveIdleRef.current = undefined;
        const ws = workspaceRef.current;
        if (!ws || wechseltRef.current) return;
        if (ws.isDragging()) {
          saveTimerRef.current = window.setTimeout(speichernWennFrei, 250);
          return;
        }
        speichereAktuell();
      };

      const leerlauf = leerlaufApi();
      if (leerlauf.requestIdleCallback) {
        saveIdleRef.current = leerlauf.requestIdleCallback(speichernWennFrei, {
          timeout: 2000,
        });
      } else {
        saveTimerRef.current = window.setTimeout(speichernWennFrei, 0);
      }
    }, AUTOSAVE_DELAY_MS);
  }, [brichGeplantesSpeichernAb, speichereAktuell]);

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
      grid: { spacing: 28, length: 3, colour: gitterFarbe(), snap: true },
    });
    workspaceRef.current = workspace;

    const start = oeffneStartprojekt();
    let geladen = false;
    if (start) {
      try {
        Blockly.serialization.workspaces.load(start.workspace, workspace);
        setProjektId(start.id);
        setName(start.name);
        aktuellRef.current = { id: start.id, name: start.name };
        geladen = true;
      } catch {
        // Gespeicherter Raum passt nicht mehr zum Blockformat — neu anfangen.
      }
    }
    if (!geladen) {
      const id = neueId();
      Blockly.serialization.workspaces.load(defaultProgram, workspace);
      setProjektId(id);
      aktuellRef.current = { id, name: "Mein Programm" };
      merkeAktuelleId(id);
    }

    sichereStartblock(workspace);
    updateOrphanBlocks(workspace);
    refresh();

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
    });

    workspace.registerToolboxCategoryCallback("CODELIA_VARIABLES", () => {
      const variablen = workspace.getAllVariables();
      const normaleVariablen = variablen.filter((variable) => variable.type !== "Liste");
      const ersteVariable = normaleVariablen[0];
      const inhalt: object[] = [
        {
          kind: "button",
          text: "Neue Variable anlegen",
          callbackKey: "CODELIA_CREATE_VARIABLE",
        },
      ];

      if (ersteVariable) {
        const variableId = ersteVariable.getId();
        inhalt.push(
          {
            kind: "block",
            type: "variables_set",
            fields: { VAR: { id: variableId } },
            inputs: { VALUE: { shadow: { type: "math_number", fields: { NUM: 0 } } } },
          },
          {
            kind: "block",
            type: "math_change",
            fields: { VAR: { id: variableId } },
            inputs: { DELTA: { shadow: { type: "math_number", fields: { NUM: 1 } } } },
          },
          { kind: "label", text: "Deine Variablen" },
        );
        for (const variable of normaleVariablen) {
          inhalt.push({
            kind: "block",
            type: "variables_get",
            fields: { VAR: { id: variable.getId() } },
          });
        }
      }

      return inhalt as unknown as Blockly.utils.toolbox.FlyoutDefinition;
    });

    workspace.registerButtonCallback("CODELIA_CREATE_VARIABLE", () => {
      setVariablenArt("variable");
      setVariablenName("");
      setVariablenFehler(null);
      setVariablenDialogOffen(true);
    });

    workspace.registerButtonCallback("CODELIA_CREATE_LIST", () => {
      setVariablenArt("liste");
      setVariablenName("");
      setVariablenFehler(null);
      setVariablenDialogOffen(true);
    });

    workspace.registerToolboxCategoryCallback("CODELIA_LISTS", () => {
      const listen = workspace.getAllVariables().filter(
        (variable) => variable.type === "Liste",
      );
      const inhalt: object[] = [
        { kind: "label", text: "Listen" },
        {
          kind: "button",
          text: "Neue Liste anlegen",
          callbackKey: "CODELIA_CREATE_LIST",
        },
      ];

      if (listen.length) {
        const listenId = listen[0].getId();
        const listeAlsEingabe = {
          block: {
            type: "variables_get",
            fields: { VAR: { id: listenId } },
          },
        };
        inhalt.push(
          { kind: "block", type: "lists_create_empty" },
          { kind: "block", type: "lists_create_with" },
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
            type: "variables_get",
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
      window.clearTimeout(refreshTimerRef.current);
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

  // Aktivierte Bereiche und Hardware-Pakete verändern den Werkzeugkasten
  // sofort und bleiben auf diesem Gerät erhalten.
  useEffect(() => {
    localStorage.setItem(ERWEITERUNGEN_SPEICHER, JSON.stringify(erweiterungen));
    localStorage.setItem(ZUSATZBEREICHE_SPEICHER, JSON.stringify(zusatzbereiche));
    const workspace = workspaceRef.current;
    if (workspace) {
      const toolbox = workspace.getToolbox();
      const auswahlOffen = toolbox?.getSelectedItem()?.getId() === "codelia-extensions";
      workspace.updateToolbox(baueWerkzeugkasten(erweiterungen, zusatzbereiche));
      if (auswahlOffen && toolbox instanceof Blockly.Toolbox) {
        toolbox.setSelectedItem(toolbox.getToolboxItemById("codelia-extensions"));
      }
      // Die gewählte Kategorie bleibt nach dem Hinzufügen aktuell.
      workspace.refreshToolboxSelection();
    }
  }, [erweiterungen, zusatzbereiche]);

  // Die Arbeitsansicht ist eine persönliche Einstellung: Wer viel Platz für
  // Blöcke braucht, soll die Entscheidung nicht bei jedem Besuch neu treffen.
  useEffect(() => {
    localStorage.setItem(SEITENLEISTE_BREITE_SPEICHER, String(seitenleistenBreite));
    localStorage.setItem(SEITENLEISTE_OFFEN_SPEICHER, String(seitenleisteOffen));
  }, [seitenleistenBreite, seitenleisteOffen]);

  // Die schwere Firmware wird erst geladen, wenn der erste Seitenaufbau und
  // die initiale Blockly-Darstellung erledigt sind. So ist der Editor früher
  // interaktiv, ohne dass der spätere Download warten muss.
  useEffect(() => {
    const leerlauf = leerlaufApi();
    if (leerlauf.requestIdleCallback) {
      const id = leerlauf.requestIdleCallback(() => void ladeHexBuilder(), {
        timeout: 5000,
      });
      return () => leerlauf.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => void ladeHexBuilder(), 2000);
    return () => window.clearTimeout(id);
  }, []);

  // Der verzögerte Autosave wird beim Verlassen zuverlässig vorgezogen.
  useEffect(() => {
    const beimVerlassenSpeichern = () => {
      if (!wechseltRef.current) speichereAktuell();
    };
    window.addEventListener("pagehide", beimVerlassenSpeichern);
    return () => window.removeEventListener("pagehide", beimVerlassenSpeichern);
  }, [speichereAktuell]);

  useEffect(() => {
    if (!mini.fehler) return;
    setToast({ kind: "error", text: mini.fehler });
    mini.fehlerSchliessen();
  }, [mini.fehler, mini.fehlerSchliessen]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(t);
  }, [toast]);

  /**
   * Wechselt den Arbeitsraum auf ein anderes Projekt.
   *
   * Vorher wird das laufende gesichert, und während des Ladens ist das
   * Autosave stillgelegt — sonst schriebe der Änderungs-Zuhörer den geleerten
   * Arbeitsraum in das Projekt, das gerade verlassen wird.
   */
  function wechsleZu(projekt: Projekt | { id: string; name: string; workspace: object }) {
    const ws = workspaceRef.current;
    if (!ws) return;
    window.clearTimeout(refreshTimerRef.current);
    brichGeplantesSpeichernAb();
    speichereAktuell();

    wechseltRef.current = true;
    Blockly.Events.disable();
    try {
      ws.clear();
      Blockly.serialization.workspaces.load(projekt.workspace, ws);
      sichereStartblock(ws);
    } finally {
      Blockly.Events.enable();
      wechseltRef.current = false;
    }

    setProjektId(projekt.id);
    setName(projekt.name);
    aktuellRef.current = { id: projekt.id, name: projekt.name };
    merkeAktuelleId(projekt.id);
    updateOrphanBlocks(ws);
    refresh();
    speichereAktuell();
    setEintraege(listeProjekte());
  }

  function handleNeu() {
    wechsleZu({
      id: neueId(),
      name: freierName("Mein Programm"),
      workspace: defaultProgram,
    });
    setDialogOffen(false);
  }

  function handleDuplizieren() {
    const ws = workspaceRef.current;
    if (!ws) return;
    wechsleZu({
      id: neueId(),
      name: freierName(`${name} Kopie`),
      workspace: Blockly.serialization.workspaces.save(ws),
    });
    setDialogOffen(false);
  }

  function handleBeispielOeffnen(beispiel: Beispielprogramm) {
    const beispielName = freierName(`Beispiel — ${beispiel.name}`);
    if (beispiel.erweiterungen) {
      setErweiterungen((vorher) => [
        ...new Set([...vorher, ...beispiel.erweiterungen!]),
      ]);
    }
    wechsleZu({
      id: neueId(),
      name: beispielName,
      workspace: beispiel.workspace,
    });
    setDialogOffen(false);
    setToast({
      kind: "ok",
      text: `„${beispielName}“ ist bereit. Du kannst es direkt übertragen oder verändern.`,
    });
  }

  function handleOeffnen(id: string) {
    const projekt = ladeProjekt(id);
    if (!projekt) {
      setToast({ kind: "error", text: "Dieses Projekt lässt sich nicht öffnen." });
      setEintraege(listeProjekte());
      return;
    }
    wechsleZu(projekt);
    setDialogOffen(false);
  }

  function handleLoeschen(id: string) {
    loescheProjekt(id);
    const rest = listeProjekte();
    setEintraege(rest);
    if (id !== projektId) return;
    // Das offene Projekt wurde gelöscht — das nächstbeste öffnen, sonst neu.
    const naechstes = rest[0] ? ladeProjekt(rest[0].id) : null;
    if (naechstes) wechsleZu(naechstes);
    else handleNeu();
  }

  function handleExportieren() {
    const ws = workspaceRef.current;
    if (!ws) return;
    exportiereProjekt({
      id: projektId,
      formatVersion: FORMAT_VERSION,
      name,
      workspace: Blockly.serialization.workspaces.save(ws),
      geaendertAm: new Date().toISOString(),
    });
  }

  function handleAlleSichern() {
    speichereAktuell();
    const projekte = listeProjekte()
      .map((eintrag) => ladeProjekt(eintrag.id))
      .filter((projekt): projekt is Projekt => projekt !== null);
    if (projekte.length === 0) {
      setToast({ kind: "error", text: "Es gibt noch kein Projekt zum Sichern." });
      return;
    }
    exportiereProjektsammlung(projekte);
    setToast({
      kind: "ok",
      text: `${projekte.length} ${projekte.length === 1 ? "Projekt wurde" : "Projekte wurden"} als Sicherung geladen.`,
    });
  }

  async function handleImportieren(datei: File) {
    try {
      const projekt = await importiereProjekt(datei);
      projekt.name = freierName(projekt.name);
      wechsleZu(projekt);
      setDialogOffen(false);
      setToast({ kind: "ok", text: `„${projekt.name}“ wurde geöffnet.` });
    } catch (fehler) {
      setToast({
        kind: "error",
        text: fehler instanceof Error ? fehler.message : "Datei nicht lesbar.",
      });
    }
  }

  async function handleSammlungImportieren(datei: File) {
    try {
      const projekte = await importiereProjektsammlung(datei);
      for (const projekt of projekte) {
        projekt.name = freierName(projekt.name);
        speichereProjekt(projekt);
      }
      setEintraege(listeProjekte());
      setDialogOffen(false);
      setToast({
        kind: "ok",
        text: `${projekte.length} ${projekte.length === 1 ? "Projekt wurde" : "Projekte wurden"} wiederhergestellt.`,
      });
    } catch (fehler) {
      setToast({
        kind: "error",
        text: fehler instanceof Error ? fehler.message : "Sicherung nicht lesbar.",
      });
    }
  }

  function handleVariableErstellen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const workspace = workspaceRef.current;
    const neuerName = variablenName.trim();
    if (!workspace || !neuerName) {
      setVariablenFehler("Gib deiner Variable einen Namen.");
      return;
    }
    if (workspace.getVariable(neuerName)) {
      setVariablenFehler(`Die Variable „${neuerName}“ gibt es bereits.`);
      return;
    }

    const variable = workspace.createVariable(
      neuerName,
      variablenArt === "liste" ? "Liste" : "",
    );
    legeVariableAn(
      workspace,
      variable.getId(),
      variablenArt === "liste" ? "lists_create_empty" : "math_number",
    );
    workspace.refreshToolboxSelection();
    setVariablenDialogOffen(false);
  }

  function handleErweiterungenSchliessen() {
    setErweiterungenOffen(false);
    const toolbox = workspaceRef.current?.getToolbox();
    toolbox?.clearSelection();
    blocklyDivRef.current?.querySelector<HTMLElement>('[role="tree"]')?.focus({ preventScroll: true });
  }

  function handleErweiterungHinzufuegen(id: ErweiterungId) {
    setErweiterungen((vorher) =>
      vorher.includes(id) ? vorher : [...vorher, id],
    );
  }

  function handleZusatzbereichHinzufuegen(id: ZusatzbereichId) {
    setZusatzbereiche((vorher) =>
      vorher.includes(id) ? vorher : [...vorher, id],
    );
  }

  function handleErweiterungEntfernen(id: ErweiterungId) {
    const workspace = workspaceRef.current;
    if (workspace && ERWEITERUNGS_ALLE_BLOCKTYPEN[id].some(
      (typ) => workspace.getBlocksByType(typ, false).length > 0,
    )) {
      setToast({
        kind: "error",
        text: `Entferne zuerst die ${ERWEITERUNGEN[id].name}-Blöcke aus deinem Programm.`,
      });
      return;
    }
    setErweiterungen((vorher) => vorher.filter((erweiterung) => erweiterung !== id));
    setToast({ kind: "ok", text: `${ERWEITERUNGEN[id].name} wurde entfernt.` });
  }

  // Erzeugt die .hex und warnt, wenn das Programm den Speicher des Boards
  // fast füllt. Gibt null zurück, wenn etwas schiefging — die Meldung steht
  // dann schon als Hinweis auf dem Bildschirm.
  async function erzeugeHex(): Promise<{ hex: string; python: string } | null> {
    const ws = workspaceRef.current;
    if (!ws) return null;
    try {
      const python = generatePython(ws);
      const { buildHex } = await ladeHexBuilder();
      const { hex, storageRemaining } = buildHex(python);
      if (storageRemaining < 1024) {
        setToast({
          kind: "error",
          text: `Das Programm ist fast zu groß für das Board — es bleiben nur ${storageRemaining} Bytes frei. Kürze es besser etwas.`,
        });
      }
      return { hex, python };
    } catch (error) {
      setToast({
        kind: "error",
        text:
          error instanceof Error
            ? `Die Datei konnte nicht erzeugt werden: ${error.message}`
            : "Die Datei konnte nicht erzeugt werden.",
      });
      return null;
    }
  }

  async function handleUebertragen() {
    const ergebnis = await erzeugeHex();
    if (!ergebnis) return;
    const weg = await mini.uebertragen(ergebnis.hex, ergebnis.python);
    if (weg === "schnell") {
      setToast({
        kind: "ok",
        text: "Übertragen. Dein Programm läuft jetzt auf dem Calliope mini.",
      });
    } else if (weg === "vollstaendig") {
      setToast({
        kind: "ok",
        text: "Übertragen. Beim ersten Mal wird die Firmware mit geschrieben — ab jetzt geht es schnell.",
      });
    }
  }

  async function handleDownload() {
    const ergebnis = await erzeugeHex();
    if (ergebnis === null) return;
    {
      const hex = ergebnis.hex;
      const safeName =
        name.trim().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "") ||
        "codelia";
      const blob = new Blob([hex], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${safeName}.hex`;
      link.click();
      URL.revokeObjectURL(url);
      setToast({
        kind: "ok",
        text: `„${safeName}.hex“ wurde geladen. Kopiere die Datei auf das Laufwerk „MINI“ — das Programm startet dann automatisch.`,
      });
    }
  }

  function begrenzeSeitenleistenBreite(breite: number) {
    const verfuegbar = mainRef.current?.clientWidth;
    const obereGrenze = verfuegbar
      ? Math.min(SEITENLEISTE_MAX_BREITE, verfuegbar - ARBEITSFLAECHE_MIN_BREITE)
      : SEITENLEISTE_MAX_BREITE;
    return Math.round(Math.min(Math.max(breite, SEITENLEISTE_MIN_BREITE), obereGrenze));
  }

  function starteSeitenleistenResize(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startBreite = seitenleistenBreite;
    setSeitenleistenResizeAktiv(true);
    event.currentTarget.setPointerCapture(event.pointerId);

    const beimBewegen = (bewegung: globalThis.PointerEvent) => {
      // Die Leiste liegt rechts: Ziehen nach links vergrößert sie.
      setSeitenleistenBreite(
        begrenzeSeitenleistenBreite(startBreite + startX - bewegung.clientX),
      );
    };
    const beimLoslassen = () => {
      setSeitenleistenResizeAktiv(false);
      window.removeEventListener("pointermove", beimBewegen);
      window.removeEventListener("pointerup", beimLoslassen);
    };

    window.addEventListener("pointermove", beimBewegen);
    window.addEventListener("pointerup", beimLoslassen, { once: true });
  }

  function passeSeitenleistenBreitePerTastaturAn(event: KeyboardEvent<HTMLDivElement>) {
    const schritt = event.shiftKey ? 64 : 24;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setSeitenleistenBreite((breite) => begrenzeSeitenleistenBreite(breite + schritt));
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setSeitenleistenBreite((breite) => begrenzeSeitenleistenBreite(breite - schritt));
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <HeartMatrix />
          <span className="brand-name">Codelia</span>
        </div>
        <input
          className="project-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={scheduleAutosave}
          placeholder="Projektname"
          aria-label="Projektname"
        />
        <button
          className="btn-secondary"
          onClick={() => {
            setEintraege(listeProjekte());
            setDialogOffen(true);
          }}
          title="Projekte verwalten"
        >
          Projekte
        </button>
        <div className="topbar-actions">
          <div className="topbar-history" role="group" aria-label="Bearbeitung">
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
          </div>
          <button
            className="icon-btn sidebar-toggle"
            title={seitenleisteOffen ? "Seitenleiste ausblenden" : "Seitenleiste einblenden"}
            aria-label={seitenleisteOffen ? "Seitenleiste ausblenden" : "Seitenleiste einblenden"}
            aria-controls="arbeits-seitenleiste"
            aria-expanded={seitenleisteOffen}
            onClick={() => setSeitenleisteOffen((offen) => !offen)}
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
          {mini.unterstuetzt && mini.status === "getrennt" && (
            <button className="btn-secondary" onClick={mini.verbinden}>
              Calliope verbinden
            </button>
          )}
          {mini.status === "verbindet" && (
            <span className="verbindung-status">Verbinde …</span>
          )}
          {(mini.status === "verbunden" || mini.status === "uebertraegt") && (
            <>
              <button
                className="btn-secondary"
                onClick={mini.trennen}
                title="Verbindung zum Calliope mini trennen"
              >
                Verbunden
              </button>
              <button
                className="btn-primary"
                onClick={handleUebertragen}
                disabled={mini.status === "uebertraegt"}
              >
                {mini.status !== "uebertraegt"
                  ? "Auf den Calliope übertragen"
                  : mini.fortschritt > 0
                    ? `Überträgt … ${Math.round(mini.fortschritt * 100)} %`
                    : "Überträgt …"}
              </button>
            </>
          )}
          <button
            className={
              mini.status === "verbunden" || mini.status === "uebertraegt"
                ? "btn-secondary"
                : "btn-primary"
            }
            onClick={handleDownload}
            title="Programm als .hex-Datei für den Calliope mini herunterladen"
          >
            Programm herunterladen <span className="download-format">.hex</span>
          </button>
          <button
            className="icon-btn"
            title="Datenschutz, Lizenzen und Versionsstand"
            aria-label="Datenschutz, Lizenzen und Versionsstand"
            onClick={() => setInfoDialogOffen(true)}
          >
            i
          </button>
        </div>
      </header>

      <main
        ref={mainRef}
        className={`main${seitenleistenResizeAktiv ? " ist-am-resizen" : ""}`}
        style={{ "--seitenleisten-breite": `${seitenleistenBreite}px` } as CSSProperties}
      >
        <div className="workspace-pane">
          <div ref={blocklyDivRef} className="blockly-div" />
          {erweiterungenOffen && (
            <ErweiterungenPanel
              erweiterungen={erweiterungen}
              zusatzbereiche={zusatzbereiche}
              onErweiterungToggle={(id) => {
                if (erweiterungen.includes(id)) handleErweiterungEntfernen(id);
                else handleErweiterungHinzufuegen(id);
              }}
              onZusatzbereichHinzufuegen={handleZusatzbereichHinzufuegen}
              onSchliessen={handleErweiterungenSchliessen}
            />
          )}
          {isEmpty && !erweiterungenOffen && (
            <div className="empty-hint">
              <p>
                Ziehe Blöcke aus dem Werkzeugkasten hierher, um dein Programm zu
                bauen.
              </p>
              <p className="empty-hint-sub">
                Baue dein Programm mit Blöcken und lade es anschließend auf den
                Calliope mini.
              </p>
            </div>
          )}
        </div>

        {seitenleisteOffen && (
          <div
            className="seitenleisten-griff"
            role="separator"
            aria-label="Breite der Seitenleiste ändern"
            aria-orientation="vertical"
            aria-valuemin={SEITENLEISTE_MIN_BREITE}
            aria-valuemax={SEITENLEISTE_MAX_BREITE}
            aria-valuenow={seitenleistenBreite}
            tabIndex={0}
            onPointerDown={starteSeitenleistenResize}
            onKeyDown={passeSeitenleistenBreitePerTastaturAn}
          />
        )}

        <aside id="arbeits-seitenleiste" className="side" hidden={!seitenleisteOffen}>
          <Simulator
            code={simCode}
            leer={isEmpty}
            servoBoardAktiv={erweiterungen.includes("servoboard")}
          />

          <section className="panel help-panel">
            <h2>Auf den Calliope mini laden</h2>
            {mini.unterstuetzt ? (
              <>
                <ol>
                  <li>
                    Calliope mini 3 per USB anschließen und oben auf{" "}
                    <strong>„Calliope verbinden“</strong> klicken.
                  </li>
                  <li>
                    Im Fenster des Browsers den Calliope auswählen und
                    bestätigen.
                  </li>
                  <li>
                    <strong>„Auf den Calliope übertragen“</strong> — fertig.
                    Danach genügt für jede Änderung ein Klick.
                  </li>
                </ol>
                <p className="help-alt">
                  Geht auch ohne Verbinden: <strong>„Programm herunterladen“</strong>{" "}
                  und die Datei auf das Laufwerk <strong>„MINI“</strong>{" "}
                  kopieren.
                </p>
              </>
            ) : (
              <>
                <ol>
                  <li>
                    Auf <strong>„Programm herunterladen“</strong> tippen — die Datei
                    wird gespeichert.
                  </li>
                  <li>
                    Calliope mini 3 per USB anschließen. In der Dateien-App
                    erscheint das Laufwerk <strong>„MINI“</strong>.
                  </li>
                  <li>
                    Die Datei dorthin kopieren. Die gelbe LED blinkt kurz,
                    danach startet dein Programm von selbst.
                  </li>
                </ol>
                <p className="help-alt">
                  Direktes Übertragen kann dieser Browser nicht — das geht nur
                  in Chrome oder Edge am Computer. Auf dem iPad ist der Weg über
                  die Dateien-App der richtige.
                </p>
              </>
            )}
          </section>
        </aside>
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
          onSchliessen={() => setDialogOffen(false)}
        />
      )}

      {infoDialogOffen && <InfoDialog onSchliessen={() => setInfoDialogOffen(false)} />}

      {variablenDialogOffen && (
        <div className="dialog-hintergrund" role="presentation">
          <form
            className="dialog variablen-dialog"
            onSubmit={handleVariableErstellen}
            role="dialog"
            aria-modal="true"
            aria-labelledby="variablen-dialog-titel"
          >
            <div className="dialog-kopf">
              <h2 id="variablen-dialog-titel">
                {variablenArt === "liste" ? "Neue Liste" : "Neue Variable"}
              </h2>
            </div>
            <p className="dialog-einleitung">
              Gib deiner {variablenArt === "liste" ? "Liste" : "Variable"} einen kurzen, eindeutigen Namen.
            </p>
            <label className="form-label" htmlFor="variablen-name">
              Name der {variablenArt === "liste" ? "Liste" : "Variable"}
            </label>
            <input
              id="variablen-name"
              className="form-input"
              value={variablenName}
              onChange={(e) => {
                setVariablenName(e.target.value);
                setVariablenFehler(null);
              }}
              placeholder={variablenArt === "liste" ? "z. B. Messwerte" : "z. B. Punkte"}
              autoFocus
            />
            {variablenFehler && <p className="form-fehler" role="alert">{variablenFehler}</p>}
            <div className="dialog-aktionen dialog-aktionen-rechts">
              <button
                className="btn-secondary"
                type="button"
                onClick={() => setVariablenDialogOffen(false)}
              >
                Abbrechen
              </button>
              <button className="btn-primary" type="submit">
                {variablenArt === "liste" ? "Liste erstellen" : "Variable erstellen"}
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          {toast.kind === "ok" ? (
            <HakenIcon className="toast-icon" />
          ) : (
            <WarnIcon className="toast-icon" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
