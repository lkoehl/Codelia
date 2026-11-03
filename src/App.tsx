import {
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as Blockly from "blockly";
import { setzeDeutscheMeldungen } from "./blocks/meldungen";
import { blockDefinitions } from "./blocks/definitions";
import {
  baueWerkzeugkasten,
  STUFEN,
  istStufe,
  type Stufe,
  ERWEITERUNGS_ALLE_BLOCKTYPEN,
  ERWEITERUNGEN,
  gehoertZuZusatzbereich,
  ZUSATZBEREICHE,
  type ErweiterungId,
  type ZusatzbereichId,
} from "./blocks/toolbox";
import { ErweiterungenPanel } from "./blocks/ErweiterungenPanel";
import { codeliaTheme, gitterFarbe } from "./blocks/theme";
import { generatePython } from "./blocks/generator";
import { generateSimJs } from "./sim/generator";
import { Simulator } from "./sim/Simulator";
import { simulatorEingaben, type SimulatorEingaben } from "./sim/inputs";
import { aktiveBloecke } from "./blocks/program";
import { aktualisiereVariablenbereich, fuegeDeklarationHinzu, sichereDeklarationen } from "./blocks/declarations";
import { projektBereiche, type ProjektBereiche } from "./project/areas";
import { entferneUnbekannteBloecke, ladeArbeitsraumSicher, pruefeArbeitsraum, UnbekannteBloeckeFehler } from "./project/workspace";
import { loescheMitWechsel } from "./project/actions";
import { updateOrphanBlocks } from "./blocks/orphans";
import {
  FORMAT_VERSION,
  aenderungszeitFuerAbzug,
  sucheAufgabenProjekt,
  freierName,
  listeProjekte,
  ladeProjekt,
  merkeAktuelleId,
  neueId,
  oeffneStartprojekt,
  speichereProjekt,
  speichereNeueProjekte,
  SpeicherKonflikt,
  type Projekt,
  type ProjektEintrag,
} from "./project/storage";
import {
  SammlungBeschaedigtFehler,
  exportiereProjekt,
  exportiereProjektsammlung,
  importiereDatei,
  importiereProjektsammlung,
  pruefeKodierung,
  trenneSchonVorhandene,
  type SammlungsOptionen,
  type UebersprungenesProjekt,
} from "./project/file";
import { bittePersistenz, PROJEKT_PRAEFIX } from "./project/speicher";
import { useOrdner } from "./project/useOrdner";
import { ordnerSicherungMeldung } from "./project/ordner";
import { leseKuerzel, leseStandardStufe, letzteSicherung, speichereStandardStufe, vorZeit } from "./project/sicherung";
import { belegeProjekt, gibAlleFreiAusser, istAnderswoOffen } from "./project/sperre";
import { ProjektDialog } from "./project/ProjektDialog";
import { InfoDialog } from "./project/InfoDialog";
import { defaultProgram } from "./project/defaultProgram";
import { aufgabeAusBeispiel, type Beispielprogramm } from "./project/examples";
import { HEX_KNOPF, HEX_SYMBOL } from "./device/bezeichnungen";
import { useCalliope } from "./device/useCalliope";
import { useCalliopeBluetooth } from "./device/useCalliopeBluetooth";
import { BeamerIcon, BluetoothIcon, DownloadIcon, HakenIcon, PfeilHochIcon, UsbIcon, WarnIcon } from "./icons";
import { InfoIcon } from "./ui/InfoIcon";
import { FrageDialog } from "./ui/FrageDialog";
import { funktionenFlyout } from "./blocks/funktionen";
import { AufgabenKarte } from "./project/AufgabenKarte";
import { AufgabeErstellenDialog } from "./project/AufgabeErstellenDialog";
import {
  liesAufgabeDatei,
  projektAusAufgabe,
  schraenktEin,
  speichereAufgabeAlsDatei,
  type AufgabenEntwurf,
  type AufgabenInfo,
} from "./project/aufgabe";
import { SerialMonitor } from "./device/SerialMonitor";
import { useAktualisierung } from "./pwa/useAktualisierung";
import { useInstallation } from "./pwa/useInstallation";

setzeDeutscheMeldungen();
Blockly.defineBlocksWithJsonArray(blockDefinitions as never[]);
// Die Erstellen-Knöpfe in Variablen und Listen sind kompakt und gut zu treffen.
Blockly.FlyoutButton.TEXT_MARGIN_X = 7;
Blockly.FlyoutButton.TEXT_MARGIN_Y = 17;
Blockly.FlyoutButton.BORDER_RADIUS = 12;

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
const SEITENLEISTE_BREITE_SPEICHER = "codelia-seitenleiste-breite-v1";
const SEITENLEISTE_OFFEN_SPEICHER = "codelia-seitenleiste-offen-v1";
const SEITENLEISTE_MIN_BREITE = 288;
const SEITENLEISTE_MAX_BREITE = 960;
const ARBEITSFLAECHE_MIN_BREITE = 416;

function leseEinstellung(schluessel: string): string | null {
  try { return localStorage.getItem(schluessel); } catch { return null; }
}

function ladeSeitenleistenBreite(): number {
  const gespeichert = Number(leseEinstellung(SEITENLEISTE_BREITE_SPEICHER));
  return Number.isFinite(gespeichert) && gespeichert >= SEITENLEISTE_MIN_BREITE &&
    gespeichert <= SEITENLEISTE_MAX_BREITE ? gespeichert : 400;
}

function ladeSeitenleisteOffen(): boolean {
  return leseEinstellung(SEITENLEISTE_OFFEN_SPEICHER) !== "false";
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
  sichereDeklarationen(workspace, start);
  aktualisiereVariablenbereich(workspace, start);
}

/**
 * Schiebt ein frisch geladenes Programm nach rechts, wenn es teilweise hinter dem
 * Werkzeugkasten beginnt. Blockly lässt die Ansicht nicht weit genug scrollen, deshalb
 * bewegt sich das ganze Programm (alle Blöcke gemeinsam, ohne eine Änderung zu melden).
 */
function zeigeProgrammAnfang(workspace: Blockly.WorkspaceSvg) {
  const werkzeugkasten = document.querySelector(".blocklyToolboxDiv");
  const oben = workspace.getTopBlocks(false) as Blockly.BlockSvg[];
  if (!werkzeugkasten || !oben.length) return;
  const rechterRand = werkzeugkasten.getBoundingClientRect().right;
  const linkeKante = Math.min(...oben.map((block) => block.getSvgRoot().getBoundingClientRect().left));
  if (!Number.isFinite(linkeKante) || linkeKante >= rechterRand) return;
  const verschiebung = (rechterRand + 24 - linkeKante) / workspace.scale;
  Blockly.Events.disable();
  try {
    for (const block of oben) block.moveBy(verschiebung, 0);
  } finally {
    Blockly.Events.enable();
  }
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

/** Die Variablentypen im Werkzeugkasten und im Anlegen-Fenster, in dieser Reihenfolge. */
const VARIABLEN_ABSCHNITTE = [
  { typ: "Zahl", titel: "Zahlen", hinweis: "Startwert 0", setzen: "codelia_var_number_set", lesen: "codelia_var_number_get", aendern: "codelia_var_number_change", vorgabe: { type: "math_number", fields: { NUM: 0 } } },
  { typ: "Text", titel: "Texte", hinweis: "Startwert leer", setzen: "codelia_var_text_set", lesen: "codelia_var_text_get", aendern: null, vorgabe: { type: "text", fields: { TEXT: "" } } },
  { typ: "Wahrheitswert", titel: "Wahrheitswerte", hinweis: "Startwert falsch", setzen: "codelia_var_bool_set", lesen: "codelia_var_bool_get", aendern: null, vorgabe: { type: "logic_boolean", fields: { BOOL: "FALSE" } } },
  { typ: "Farbe", titel: "Farben", hinweis: "Startwert rot", setzen: "codelia_var_colour_set", lesen: "codelia_var_colour_get", aendern: null, vorgabe: { type: "colour_picker", fields: { COLOUR: "#ff0000" } } },
] as const;

type EinfacherTyp = (typeof VARIABLEN_ABSCHNITTE)[number]["typ"];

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
  /** Es gibt Änderungen, die noch nicht gespeichert sind. */
  const dirtyRef = useRef(false);
  /** In dieser Sitzung wurde etwas geändert. */
  const bearbeitetRef = useRef(false);
  const sicherungsTippGezeigtRef = useRef(false);
  const startFallbackLaeuftRef = useRef(false);
  /** Versionsnummer des Projekts, wie dieses Fenster sie zuletzt gesehen hat. */
  const revRef = useRef<number | undefined>(undefined);

  const [projektId, setProjektId] = useState<string>("");
  const [name, setName] = useState("Mein Programm");
  const [eintraege, setEintraege] = useState<ProjektEintrag[]>([]);
  const [dialogOffen, setDialogOffen] = useState(false);
  const [infoDialogOffen, setInfoDialogOffen] = useState(false);
  const [variablenDialogOffen, setVariablenDialogOffen] = useState(false);
  const [variablenArt, setVariablenArt] = useState<"variable" | "liste">("variable");
  const [variablenTyp, setVariablenTyp] = useState<EinfacherTyp>("Zahl");
  const [variablenName, setVariablenName] = useState("");
  const [variablenFehler, setVariablenFehler] = useState<string | null>(null);
  const [erweiterungen, setErweiterungen] = useState<ErweiterungId[]>([]);
  const [zusatzbereiche, setZusatzbereiche] = useState<ZusatzbereichId[]>([]);
  // Auf schmalen Bildschirmen zeigt die Seite entweder die Blöcke oder den Simulator.
  const [ansicht, setAnsicht] = useState<"editor" | "simulator">("editor");
  // Der Simulator im Schritt-Tempo: Auf schmalen Bildschirmen steht „Weiter“ auch im Reiter „Blöcke“.
  const [schritt, setSchritt] = useState<{ wartet: boolean; weiter: () => void } | null>(null);
  // Beamer-Ansicht: größere Oberfläche und Blöcke für die Projektion im Klassenraum.
  const [beamer, setBeamer] = useState(() => {
    try { return localStorage.getItem("codelia.beamer") === "1"; } catch { return false; }
  });
  // Auf schmalen Bildschirmen ist der Simulator im Editor-Reiter unsichtbar und soll dann ruhen.
  const [schmal, setSchmal] = useState(() => window.matchMedia("(max-width: 52rem)").matches);
  useEffect(() => {
    const abfrage = window.matchMedia("(max-width: 52rem)");
    const aendern = () => setSchmal(abfrage.matches);
    abfrage.addEventListener("change", aendern);
    return () => abfrage.removeEventListener("change", aendern);
  }, []);
  const [stufe, setStufe] = useState<Stufe>("standard");
  const stufeRef = useRef<Stufe>("standard");
  stufeRef.current = stufe;
  // Gehört das Projekt zu einer Aufgabe (Lernreihe oder Datei der Lehrkraft)?
  const [aufgabe, setAufgabe] = useState<AufgabenInfo | null>(null);
  const aufgabeRef = useRef<AufgabenInfo | null>(null);
  aufgabeRef.current = aufgabe;
  const [aufgabeOffen, setAufgabeOffen] = useState(false);
  const [zuruecksetzenFrage, setZuruecksetzenFrage] = useState(false);
  const [aufgabeDialogOffen, setAufgabeDialogOffen] = useState(false);
  const [seitenleisteOffen, setSeitenleisteOffen] = useState(ladeSeitenleisteOffen);
  const [seitenleistenBreite, setSeitenleistenBreite] = useState(ladeSeitenleistenBreite);
  const [seitenleistenResizeAktiv, setSeitenleistenResizeAktiv] = useState(false);
  const [erweiterungenOffen, setErweiterungenOffen] = useState(false);

  // Bei jedem Rendern nachziehen, damit der Blockly-Zuhörer immer den
  // aktuellen Stand sieht.
  aktuellRef.current = { id: projektId, name };
  /** Dasselbe Programm als JavaScript für den Simulator; null bei Fehlern. */
  const [simCode, setSimCode] = useState<string | null>(null);
  const [eingaben, setEingaben] = useState<SimulatorEingaben | null>(null);
  const [importFrage, setImportFrage] = useState<Projekt | null>(null);
  const [unbekanntFrage, setUnbekanntFrage] = useState<{ anzahl: number; mitverloren: number; weiter: () => void } | null>(null);
  /** Die Aufgabendatei hat eine Kennung, die es schon gibt, aber einen anderen Inhalt. */
  const [fassungFrage, setFassungFrage] = useState<{ neu: Projekt; bisheriges: string } | null>(null);
  /** Frage bei der Wiederherstellung einer Sicherung (beschädigte Projekte, unbekannte Blöcke). */
  const [sammlungFrage, setSammlungFrage] = useState<{ titel: string; zeilen: string[]; knopf: string; weiter: () => void } | null>(null);
  const [konflikt, setKonflikt] = useState<"geaendert" | "geloescht" | null>(null);
  const [speicherstatus, setSpeicherstatus] = useState<"offen" | "gespeichert" | "fehler">("offen");
  const bereicheRef = useRef<ProjektBereiche>({ erweiterungen, zusatzbereiche });
  bereicheRef.current = { erweiterungen, zusatzbereiche };

  const [isEmpty, setIsEmpty] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const ordner = useOrdner({ beiProblem: (text) => setToast({ kind: "error", text }) });
  const aktualisierung = useAktualisierung();
  const installation = useInstallation();
  // Bluetooth ist noch nicht am Gerät abgenommen: nur mit ?bluetooth in der Adresse
  // oder dem gespeicherten Schalter „codelia.bluetooth“ sichtbar.
  const bluetoothSichtbar = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).has("bluetooth") || localStorage.getItem("codelia.bluetooth") === "1";
    } catch { return false; }
  }, []);
  const ordnerSpiegelRef = useRef(ordner.spiegle);
  ordnerSpiegelRef.current = ordner.spiegle;
  const mini = useCalliope();
  const sicherungZeit = letzteSicherung();
  const speicherTitel = speicherstatus === "fehler"
    ? "Nicht gespeichert · bitte als Datei sichern"
    : `Auf diesem Gerät gespeichert. ${sicherungZeit ? `Zuletzt als Datei gesichert: ${vorZeit(sicherungZeit)}.` : "Noch nicht als Datei gesichert."}`;
  const bluetooth = useCalliopeBluetooth();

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
    setIsEmpty(aktiveBloecke(ws).length === 0);
    const neueEingaben = simulatorEingaben(ws);
    setEingaben((vorher) => JSON.stringify(vorher) === JSON.stringify(neueEingaben) ? vorher : neueEingaben);
  }, []);

  const speichereAktuell = useCallback((optionen: { ueberschreiben?: boolean } = {}) => {
    const ws = workspaceRef.current;
    const { id, name: aktuellerName } = aktuellRef.current;
    if (!ws || !id) return false;
    let projekt: Projekt | undefined;
    try {
      projekt = {
        id,
        formatVersion: FORMAT_VERSION,
        name: aktuellerName,
        workspace: Blockly.serialization.workspaces.save(ws),
        geaendertAm: new Date().toISOString(),
        rev: revRef.current,
        stufe: stufeRef.current,
        ...(aufgabeRef.current ? { aufgabe: aufgabeRef.current } : {}),
        ...bereicheRef.current,
      };
      revRef.current = speichereProjekt(projekt, optionen);
      ordnerSpiegelRef.current({ ...projekt, rev: revRef.current });
      dirtyRef.current = false;
      setKonflikt(null);
      setSpeicherstatus("gespeichert");
      void bittePersistenz();
      return true;
    } catch (fehler) {
      setSpeicherstatus("fehler");
      if (fehler instanceof SpeicherKonflikt) {
        setKonflikt(fehler.grund);
        return false;
      }
      // Ist der Browserspeicher voll, ist der Ordner „Projekte“ genau die Sicherung für diesen Fall.
      if (projekt) ordnerSpiegelRef.current({ ...projekt, rev: revRef.current });
      setToast({
        kind: "error",
        text:
          "Dein Projekt konnte nicht gespeichert werden. Der Browserspeicher ist voll oder nicht verfügbar. Sichere dein Projekt als Datei.",
      });
      return false;
    }
  }, []);

  /** Beim bloßen Öffnen eines vorhandenen Projekts wird nichts neu geschrieben. */
  const speichereWennNeu = useCallback(() => {
    if (ladeProjekt(aktuellRef.current.id)) setSpeicherstatus("gespeichert");
    else speichereAktuell();
  }, [speichereAktuell]);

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
    dirtyRef.current = true;
    bearbeitetRef.current = true;
    setSpeicherstatus((vorher) => vorher === "fehler" ? vorher : "offen");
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
      zustand: () => {
        const { id, name } = aktuellRef.current;
        const gespeichert = ladeProjekt(id);
        return {
          projektId: id,
          name,
          stufe: stufeRef.current,
          aufgabeId: aufgabeRef.current?.id ?? null,
          ungesichert: dirtyRef.current,
          rev: revRef.current ?? null,
          gespeichert: gespeichert ? { rev: gespeichert.rev ?? null, name: gespeichert.name, geaendertAm: gespeichert.geaendertAm } : null,
          projekte: listeProjekte().length,
        };
      },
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

    workspace.registerButtonCallback("CODELIA_CREATE_VARIABLE", () => {
      setVariablenArt("variable");
      setVariablenTyp("Zahl");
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
            // Drei Platzhalter statt dreier leerer Felder: Aus leeren Feldern würde None in der Liste.
            inputs: Object.fromEntries([1, 2, 3].map((zahl, i) => [`ADD${i}`, { shadow: { type: "math_number", fields: { NUM: zahl } } }])),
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

  useEffect(() => {
    if (!aktualisierung.offlineBereit) return;
    // Eine Fehlermeldung (zum Beispiel „Aufgabe nicht gefunden“) bleibt stehen: Sie ist wichtiger als das Lob.
    setToast((bisher) => (bisher?.kind === "error" ? bisher : { kind: "ok", text: "Codelia läuft jetzt auch ohne Internet." }));
    aktualisierung.offlineQuittieren();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aktualisierung.offlineBereit]);

  useEffect(() => {
    document.documentElement.classList.toggle("beamer", beamer);
    try { localStorage.setItem("codelia.beamer", beamer ? "1" : "0"); } catch { /* nur Komfort */ }
    const workspace = workspaceRef.current;
    if (workspace) {
      workspace.setScale(beamer ? 1.35 : 0.95);
      Blockly.svgResize(workspace);
    }
  }, [beamer]);

  // Nach dem Umschalten der schmalen Ansicht braucht Blockly die neue Größe.
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (workspace) window.requestAnimationFrame(() => Blockly.svgResize(workspace));
  }, [ansicht]);

  // Die Werkzeugauswahl gehört zum Projekt, auch beim Import auf einem anderen Gerät.
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (workspace) {
      const toolbox = workspace.getToolbox();
      const auswahlOffen = toolbox?.getSelectedItem()?.getId() === "codelia-extensions";
      workspace.updateToolbox(baueWerkzeugkasten(
        erweiterungen, zusatzbereiche, stufe,
        aufgabe && schraenktEin(aufgabe) ? { kategorien: aufgabe.kategorien, bloecke: aufgabe.bloecke } : undefined,
      ));
      if (auswahlOffen && toolbox instanceof Blockly.Toolbox) {
        toolbox.setSelectedItem(toolbox.getToolboxItemById("codelia-extensions"));
      }
      // Die gewählte Kategorie bleibt nach dem Hinzufügen aktuell.
      workspace.refreshToolboxSelection();
    }
    // Kein Autosave hier: Dieser Effekt läuft auch beim bloßen Öffnen eines
    // Projekts. Geändert wird die Auswahl nur in den Handlern unten.
  }, [erweiterungen, zusatzbereiche, stufe, aufgabe]);

  // Die Arbeitsansicht ist eine persönliche Einstellung: Wer viel Platz für
  // Blöcke braucht, soll die Entscheidung nicht bei jedem Besuch neu treffen.
  useEffect(() => {
    try {
      localStorage.setItem(SEITENLEISTE_BREITE_SPEICHER, String(seitenleistenBreite));
      localStorage.setItem(SEITENLEISTE_OFFEN_SPEICHER, String(seitenleisteOffen));
    } catch { /* Die aktuelle Ansicht funktioniert auch ohne gespeicherte Präferenzen. */ }
  }, [seitenleistenBreite, seitenleisteOffen]);

  // Die schwere Firmware wird erst geladen, wenn der erste Seitenaufbau und
  // die initiale Blockly-Darstellung erledigt sind. So ist der Editor früher
  // interaktiv, ohne dass der spätere Download warten muss.
  useEffect(() => {
    const leerlauf = leerlaufApi();
    if (leerlauf.requestIdleCallback) {
      const id = leerlauf.requestIdleCallback(() => { void ladeHexBuilder().catch(() => { hexBuilderPromise = null; }); }, {
        timeout: 5000,
      });
      return () => leerlauf.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => { void ladeHexBuilder().catch(() => { hexBuilderPromise = null; }); }, 2000);
    return () => window.clearTimeout(id);
  }, []);

  // Einmal pro Sitzung ein leiser Tipp, wenn lange nichts als Datei gesichert wurde.
  useEffect(() => {
    const pruefe = window.setInterval(() => {
      if (sicherungsTippGezeigtRef.current || !bearbeitetRef.current) return;
      const zuletzt = letzteSicherung();
      if (zuletzt && Date.now() - zuletzt.getTime() < 30 * 60_000) return;
      sicherungsTippGezeigtRef.current = true;
      setToast({ kind: "ok", text: "Tipp: Sichere dein Projekt auch als Datei (Projekte → Projektdatei sichern)." });
    }, 5 * 60_000);
    return () => window.clearInterval(pruefe);
  }, []);

  // Andere Fenster schreiben in denselben Browserspeicher: Liste auffrischen
  // und merken, wenn das offene Projekt dort geändert oder gelöscht wurde.
  useEffect(() => {
    const beiAenderung = (event: StorageEvent) => {
      if (!event.key?.startsWith(PROJEKT_PRAEFIX)) return;
      setEintraege(listeProjekte());
      if (event.key !== PROJEKT_PRAEFIX + aktuellRef.current.id) return;
      if (event.newValue === null) {
        setKonflikt("geloescht");
        return;
      }
      try {
        const rev = (JSON.parse(event.newValue) as { rev?: unknown }).rev;
        if (rev !== revRef.current) setKonflikt("geaendert");
      } catch { /* beschädigter Eintrag: der nächste Speicherversuch meldet es */ }
    };
    window.addEventListener("storage", beiAenderung);
    return () => window.removeEventListener("storage", beiAenderung);
  }, []);

  // Der verzögerte Autosave wird beim Verlassen zuverlässig vorgezogen.
  useEffect(() => {
    const beimVerlassenSpeichern = () => {
      if (!wechseltRef.current && dirtyRef.current) speichereAktuell();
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
    if (!bluetooth.fehler) return;
    setToast({ kind: "error", text: bluetooth.fehler });
    bluetooth.fehlerSchliessen();
  }, [bluetooth.fehler, bluetooth.fehlerSchliessen]);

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
      window.clearTimeout(refreshTimerRef.current);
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
      setAufgabeOffen(!!projekt.aufgabe && !ladeProjekt(projekt.id) && !window.matchMedia("(max-width: 34rem), (max-height: 40rem)").matches);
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

  function aktuellesProjekt(): Projekt | null {
    const ws = workspaceRef.current;
    if (!ws) return null;
    return {
      ...aktuellRef.current, formatVersion: FORMAT_VERSION,
      workspace: Blockly.serialization.workspaces.save(ws),
      geaendertAm: aenderungszeitFuerAbzug(dirtyRef.current, ladeProjekt(aktuellRef.current.id)?.geaendertAm),
      ...bereicheRef.current, stufe: stufeRef.current,
      ...(aufgabeRef.current ? { aufgabe: aufgabeRef.current } : {}),
    };
  }

  function handleExportieren() {
    const projekt = aktuellesProjekt();
    if (projekt) exportiereProjekt(projekt, leseKuerzel());
  }

  async function handleOrdnerVerbinden() {
    const { fehler, abgebrochen } = await ordner.verbinden();
    if (abgebrochen) return;
    if (fehler) {
      setToast({ kind: "error", text: fehler });
      return;
    }
    await sichereAlleInOrdner();
  }

  async function handleOrdnerErlaubnis() {
    // Lehnt das Kind die Rückfrage des Browsers ab, ist nichts schiefgegangen, das es nicht selbst so gewollt hat.
    if ((await ordner.erlaubnisErneuern()).bereit) await sichereAlleInOrdner();
  }

  /** Alle gespeicherten Projekte, das offene mit seinem aktuellen Stand (auch wenn der Browserspeicher voll ist). */
  function alleProjekte(): Projekt[] {
    const aktuell = aktuellesProjekt();
    const projekte = listeProjekte()
      .filter((p) => p.id !== aktuell?.id)
      .map((eintrag) => ladeProjekt(eintrag.id))
      .filter((projekt): projekt is Projekt => projekt !== null);
    if (aktuell) projekte.unshift(aktuell);
    return projekte;
  }

  /** Nach dem Verbinden gehören alle Projekte in den Ordner, nicht nur das offene. */
  async function sichereAlleInOrdner() {
    const projekte = alleProjekte().map((p) => (p.id === aktuellRef.current.id ? { ...p, rev: revRef.current } : p));
    if (!projekte.length) return;
    const { geschrieben } = await ordner.spiegleAlle(projekte);
    setToast(ordnerSicherungMeldung(geschrieben, projekte.length));
  }

  function handleAlleSichern() {
    // Auch bei vollem Browserspeicher enthält der Download die letzten Änderungen.
    const projekte = alleProjekte();
    if (!projekte.length) return;
    try {
      exportiereProjektsammlung(projekte, leseKuerzel());
    } catch (fehler) {
      // Zu groß zum Wiederherstellen: Es wurde nichts heruntergeladen und nichts als „gesichert“ vermerkt.
      setToast({ kind: "error", text: fehler instanceof Error ? fehler.message : "Die Sicherung konnte nicht erstellt werden." });
      return;
    }
    setToast({ kind: "ok", text: `${projekte.length} ${projekte.length === 1 ? "Projekt wurde" : "Projekte wurden"} als Datei gesichert.` });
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
      setAufgabeOffen(true);
    }
  }

  /** Markiert im Editor den Block, den der Simulator gerade ausführt (oder bei einem Fehler den Übeltäter). */
  function beiSimulatorBlock(id: string | null, fehler = false) {
    const ws = workspaceRef.current;
    if (!ws) return;
    // Der Fehlerblock hat eine eigene, rote Markierung; sie gilt nur bis zum nächsten Lauf.
    try { fehlerBlockRef.current?.getSvgRoot()?.classList.remove("codelia-fehlerblock"); } catch { /* der Block ist schon weg */ }
    fehlerBlockRef.current = null;
    ws.highlightBlock(id);
    if (!id) return;
    const block = ws.getBlockById(id) as Blockly.BlockSvg | null;
    // Der Umriss des Blocks selbst: Die Gruppe um ihn enthält auch alle Folgeblöcke und wäre bei langen
    // Programmen fast immer „irgendwo sichtbar“, der Block selbst aber längst aus dem Bild.
    const huelle = (block?.pathObject?.svgPath ?? block?.getSvgRoot())?.getBoundingClientRect();
    const sicht = ws.getParentSvg().getBoundingClientRect();
    // Liegt der Block außerhalb des sichtbaren Bereichs, wird er ins Bild geholt.
    if (block && huelle && (huelle.bottom < sicht.top || huelle.top > sicht.bottom || huelle.right < sicht.left || huelle.left > sicht.right)) {
      ws.centerOnBlock(id, true);
    }
    if (fehler && block) {
      block.select();
      block.getSvgRoot().classList.add("codelia-fehlerblock");
      fehlerBlockRef.current = block;
    }
  }
  const fehlerBlockRef = useRef<Blockly.BlockSvg | null>(null);

  // Stabile Identität: Sonst zeichnet sich der ganze Simulator (memo) bei jedem Zeichnen der App neu,
  // auch bei Ausgaben vom Calliope oder Meldungen.
  const beiSimulatorBlockRef = useRef(beiSimulatorBlock);
  beiSimulatorBlockRef.current = beiSimulatorBlock;
  const beiSimulatorBlockStabil = useCallback(
    (id: string | null, fehler?: boolean) => beiSimulatorBlockRef.current(id, fehler),
    [],
  );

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
      const hinweise: string[] = [];
      const gelesen = await importiereProjektsammlung(datei, { ...optionen, uebersprungen, hinweise });
      // Zweimal wiederherstellen soll nicht alles verdoppeln: Was es mit gleichem Inhalt schon gibt, bleibt, wie es ist.
      const vorhandene = listeProjekte().map((eintrag) => ladeProjekt(eintrag.id)).filter((p): p is Projekt => p !== null);
      const { neu, doppelt } = trenneSchonVorhandene(gelesen, vorhandene);
      if (neu.length) speichereNeueProjekte(neu);
      setEintraege(listeProjekte());
      setDialogOffen(false);
      const teile = [
        neu.length === 0 && doppelt.length > 0
          ? `Alle ${doppelt.length} Projekte sind schon da, nichts wurde doppelt angelegt.`
          : `${neu.length} ${neu.length === 1 ? "Projekt wurde" : "Projekte wurden"} wiederhergestellt${doppelt.length ? `, ${doppelt.length} waren schon da` : ""}.`,
      ];
      if (uebersprungen.length) {
        const namen = uebersprungen.slice(0, 3).map((u) => (u.name ? `„${u.name}“` : `Nr. ${u.nummer}`)).join(", ");
        teile.push(`${uebersprungen.length} beschädigt und übersprungen: ${namen}${uebersprungen.length > 3 ? " …" : ""}.`);
      }
      // Jeder Hinweis steht für ein Projekt, dessen Aufgabenkarte sich nicht lesen ließ (wie bei einer Einzeldatei).
      if (hinweise.length) {
        teile.push(`Bei ${hinweise.length} ${hinweise.length === 1 ? "Projekt fehlt" : "Projekten fehlt"} die Aufgabenkarte, weil sie sich nicht lesen ließ (vielleicht stammt sie aus einer neueren Fassung von Codelia). Das Programm selbst ist da.`);
      }
      setToast({ kind: uebersprungen.length || hinweise.length ? "error" : "ok", text: teile.join(" ") });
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

  function handleVariableErstellen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const workspace = workspaceRef.current;
    const neuerName = variablenName.trim();
    if (!workspace || !neuerName) {
      setVariablenFehler("Gib deiner Variable einen Namen.");
      return;
    }
    if (workspace.getAllVariables().some((variable) =>
      variable.name.toLocaleLowerCase("de") === neuerName.toLocaleLowerCase("de")
    )) {
      setVariablenFehler(`Die Variable „${neuerName}“ gibt es bereits.`);
      return;
    }

    const typ = variablenArt === "liste" ? "Liste" : variablenTyp;
    const variable = workspace.createVariable(neuerName, typ);
    const start = workspace.getBlocksByType(START_BLOCK_TYPE, false)[0];
    if (start) fuegeDeklarationHinzu(workspace, start, variable.getId(), typ);
    workspace.refreshToolboxSelection();
    workspace.getToolbox()?.clearSelection();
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
    scheduleAutosave();
  }

  function handleZusatzbereichToggle(id: ZusatzbereichId) {
    if (!zusatzbereiche.includes(id)) {
      setZusatzbereiche((vorher) => [...vorher, id]);
      scheduleAutosave();
      return;
    }

    const workspace = workspaceRef.current;
    if (workspace?.getAllBlocks(false).some((block) => gehoertZuZusatzbereich(id, block.type))) {
      setToast({
        kind: "error",
        text: `Entferne zuerst die ${ZUSATZBEREICHE[id].name}-Blöcke aus deinem Programm.`,
      });
      return;
    }
    setZusatzbereiche((vorher) => vorher.filter((bereich) => bereich !== id));
    scheduleAutosave();
    setToast({ kind: "ok", text: `${ZUSATZBEREICHE[id].name} wurde entfernt.` });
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
    scheduleAutosave();
    setToast({ kind: "ok", text: `${ERWEITERUNGEN[id].name} wurde entfernt.` });
  }

  // Erzeugt die .hex und warnt, wenn das Programm den Speicher des Boards
  // fast füllt. Gibt null zurück, wenn etwas schiefging — die Meldung steht
  // dann schon als Hinweis auf dem Bildschirm.
  async function erzeugeHex(): Promise<{ hex: string; python: string; dateien: Record<string, string> } | null> {
    const ws = workspaceRef.current;
    if (!ws) return null;
    try {
      const python = generatePython(ws);
      const { buildHex } = await ladeHexBuilder();
      const { hex, dateien, storageRemaining, storageSize } = buildHex(python);
      const belegt = Math.round(100 * (1 - storageRemaining / storageSize));
      if (storageRemaining < 2048) {
        setToast({
          kind: "error",
          text: `Das Programm füllt ${belegt} % des Speichers auf dem Calliope. Kürze es besser etwas.`,
        });
      }
      return { hex, python, dateien };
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

  const uebertragungStartetRef = useRef(false);
  async function handleUebertragen() {
    // Schon der Weg bis zum Beginn (Hex bauen, nachladen) dauert Sekunden: Ein zweiter Klick darin startet keine zweite Übertragung.
    if (uebertragungStartetRef.current) return;
    uebertragungStartetRef.current = true;
    try {
      const ergebnis = await erzeugeHex();
      if (!ergebnis) return;
      const weg = await mini.uebertragen(ergebnis.hex, ergebnis.dateien);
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
    } finally {
      uebertragungStartetRef.current = false;
    }
  }

  async function handleBluetoothUebertragen() {
    const ergebnis = await erzeugeHex();
    if (!ergebnis) return;
    if (await bluetooth.uebertragen(ergebnis.hex)) {
      setToast({ kind: "ok", text: "Per Bluetooth übertragen. Das Programm startet auf dem Calliope mini." });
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
      document.body.append(link);
      link.click();
      link.remove();
      // Safari/WebKit übernimmt Blob-Downloads verzögert. Die URL erst nach
      // der Übergabe an den Download-Manager freigeben.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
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
        <div className="topbar-project">
          <div className="brand">
            <HeartMatrix />
            <span className="brand-name">Codelia</span>
          </div>
          <div className="project-heading">
            <input
              className="project-name"
              value={name}
              onChange={(e) => {
                const neuerName = e.target.value;
                aktuellRef.current.name = neuerName;
                setName(neuerName);
                scheduleAutosave();
              }}
              onBlur={scheduleAutosave}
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
          </div>
          <div className="topbar-device" role="group" aria-label="Auf den Calliope mini laden">
            {mini.unterstuetzt && mini.status === "getrennt" && bluetooth.status === "getrennt" && (
              <button className="btn-primary topbar-transfer" onClick={mini.verbinden} title="Calliope mini per USB-Kabel verbinden">
                <UsbIcon className="btn-icon" /> Calliope verbinden
              </button>
            )}
            {mini.status === "verbindet" && (
              <button className="btn-primary topbar-transfer" disabled>Verbinde …</button>
            )}
            {(mini.status === "verbunden" || mini.status === "uebertraegt") && (
              <>
                <button
                  className="btn-primary topbar-transfer"
                  onClick={handleUebertragen}
                  disabled={mini.status === "uebertraegt"}
                  title="Programm auf den Calliope mini übertragen"
                >
                  <PfeilHochIcon className="btn-icon" />
                  {mini.status !== "uebertraegt"
                    ? " Übertragen"
                    : mini.fortschritt > 0
                      ? ` Überträgt … ${Math.round(mini.fortschritt * 100)} %`
                      : " Überträgt …"}
                </button>
                <button
                  className="icon-btn connection-connected"
                  onClick={mini.trennen}
                  title="USB verbunden · Verbindung trennen"
                  aria-label="USB-Verbindung trennen"
                >
                  <UsbIcon />
                </button>
              </>
            )}
            {!mini.unterstuetzt && (
              <button className="btn-primary topbar-transfer" onClick={handleDownload} title={HEX_SYMBOL}>
                <DownloadIcon className="btn-icon" /> {HEX_KNOPF}
              </button>
            )}
            {mini.unterstuetzt && (
              <button
                className="icon-btn topbar-download"
                onClick={handleDownload}
                title={HEX_SYMBOL}
                aria-label={HEX_SYMBOL}
              >
                <DownloadIcon />
              </button>
            )}
            {bluetoothSichtbar && bluetooth.unterstuetzt && bluetooth.status === "getrennt" &&
            (mini.status === "getrennt" || mini.status === "nicht-unterstuetzt") && (
              <button className="icon-btn bluetooth-btn" onClick={bluetooth.verbinden} title="Calliope mini 3 per Bluetooth verbinden (Test)" aria-label="Bluetooth verbinden">
                <BluetoothIcon />
              </button>
            )}
            {bluetooth.status === "verbindet" && <span className="verbindung-status">Bluetooth verbindet …</span>}
            {(bluetooth.status === "verbunden" || bluetooth.status === "uebertraegt") && (
              <>
                <button className="icon-btn bluetooth-btn connection-connected" onClick={bluetooth.trennen} title="Bluetooth verbunden · Verbindung trennen" aria-label="Bluetooth-Verbindung trennen">
                  <BluetoothIcon />
                </button>
                <button className="btn-primary topbar-transfer" onClick={handleBluetoothUebertragen} disabled={bluetooth.status === "uebertraegt"} title="Programm per Bluetooth auf den Calliope mini übertragen">
                  {bluetooth.status === "uebertraegt"
                    ? `Bluetooth … ${Math.round(bluetooth.fortschritt * 100)} %`
                    : "Übertragen"}
                </button>
              </>
            )}
            <InfoIcon thema="Auf den Calliope laden" ausrichtung="rechts">
              {mini.unterstuetzt ? (
                <>
                  <ol>
                    <li>Calliope mini 3 per USB anschließen und auf „Calliope verbinden“ klicken.</li>
                    <li>Im Browserfenster den Calliope auswählen.</li>
                    <li>„Übertragen“ klicken. Danach genügt für jede Änderung ein Klick.</li>
                  </ol>
                  <p>Codelia ist für den Calliope mini 3 gemacht (nicht für mini 1 oder 2).</p>
                  <p>Ohne Verbinden: den Pfeil nach unten klicken und die .hex-Datei auf das Laufwerk „MINI“ kopieren.</p>
                </>
              ) : (
                <>
                  <ol>
                    <li>„{HEX_KNOPF}“ antippen.</li>
                    <li>Calliope mini 3 per USB anschließen. Das Laufwerk „MINI“ erscheint (am iPad in der Dateien-App).</li>
                    <li>Die Datei dorthin kopieren. Die gelbe LED blinkt kurz, dann startet dein Programm.</li>
                  </ol>
                  <p>Direkt übertragen geht nur in Chrome oder Edge am Computer. Codelia ist für den Calliope mini 3 gemacht.</p>
                  <p>Am iPad geht auch: .hex in Safari laden und über „Teilen“ in der Calliope-App öffnen.</p>
                </>
              )}
              {bluetoothSichtbar && bluetooth.unterstuetzt && (
                <p>Bluetooth (Test): Am Calliope dreimal Reset drücken, dann auf das Bluetooth-Symbol klicken. Nach jeder Übertragung muss Bluetooth mit dreimal Reset neu eingeschaltet werden.</p>
              )}
            </InfoIcon>
          </div>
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

      <div className="ansicht-umschalter" role="group" aria-label="Ansicht">
        <button
          aria-pressed={ansicht === "editor"}
          className={ansicht === "editor" ? "ist-aktiv" : undefined}
          onClick={() => setAnsicht("editor")}
        >
          Blöcke
        </button>
        <button
          aria-pressed={ansicht === "simulator"}
          className={ansicht === "simulator" ? "ist-aktiv" : undefined}
          onClick={() => setAnsicht("simulator")}
        >
          Simulator
        </button>
      </div>

      <main
        ref={mainRef}
        data-ansicht={ansicht}
        className={`main${seitenleistenResizeAktiv ? " ist-am-resizen" : ""}`}
        style={{ "--seitenleisten-breite": `${seitenleistenBreite}px` } as CSSProperties}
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
          {eingaben && <Simulator key={projektId} code={simCode} leer={isEmpty} eingaben={eingaben} pausiert={schmal && ansicht === "editor"} onBlock={beiSimulatorBlockStabil} onSchritt={setSchritt} />}

          {mini.unterstuetzt && (mini.status === "verbunden" || mini.status === "uebertraegt") && (
            <SerialMonitor
              ausgabe={mini.ausgabe}
              verbunden
              nichtVerfuegbar={mini.seriellNichtVerfuegbar}
              onLeeren={mini.ausgabeLeeren}
            />
          )}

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

      {zuruecksetzenFrage && aufgabe && (
        <FrageDialog titelId="zuruecksetzen-titel" titel="Auf den Anfang zurücksetzen?" onAbbrechen={() => setZuruecksetzenFrage(false)}>
          <p>Deine Änderungen an „{aufgabe.titel}“ gehen verloren.</p>
          <div className="dialog-aktionen">
            <button className="btn-primary" onClick={handleAufgabeZuruecksetzen}>Zurücksetzen</button>
            {/* Enter gleich nach dem Öffnen soll nichts zerstören: Der Fokus liegt auf „Abbrechen“. */}
            <button className="btn-secondary" data-anfangsfokus onClick={() => setZuruecksetzenFrage(false)}>Abbrechen</button>
          </div>
        </FrageDialog>
      )}

      {aufgabeDialogOffen && (
        <AufgabeErstellenDialog
          titelVorschlag={aufgabe?.titel ?? name}
          onSpeichern={handleAufgabeSpeichern}
          onSchliessen={() => setAufgabeDialogOffen(false)}
        />
      )}

      {unbekanntFrage && (
        <FrageDialog
          titelId="unbekannt-frage-titel"
          titel={`${unbekanntFrage.anzahl === 1 ? "Ein Block" : `${unbekanntFrage.anzahl} Blöcke`} fehlt in dieser Version`}
          onAbbrechen={() => setUnbekanntFrage(null)}
        >
          {unbekanntFrage.mitverloren > 0 && (
            <p>
              Mit {unbekanntFrage.anzahl === 1 ? "diesem Block" : "diesen Blöcken"} gehen auch{" "}
              {unbekanntFrage.mitverloren === 1 ? "ein bekannter Block" : `${unbekanntFrage.mitverloren} bekannte Blöcke`} verloren, die daran hingen.
            </p>
          )}
          <div className="dialog-aktionen">
            <button
              className="btn-primary"
              data-anfangsfokus
              onClick={() => { const { weiter } = unbekanntFrage; setUnbekanntFrage(null); weiter(); }}
            >
              Ohne diese Blöcke als Kopie öffnen
            </button>
            <button className="text-btn" onClick={() => setUnbekanntFrage(null)}>Abbrechen</button>
          </div>
        </FrageDialog>
      )}

      {importFrage && (
        <FrageDialog titelId="import-frage-titel" titel={`„${importFrage.name}“ gibt es schon`} onAbbrechen={() => setImportFrage(null)}>
          <div className="dialog-aktionen">
            <button className="btn-primary" onClick={() => importErsetzen(importFrage)}>Ersetzen</button>
            {/* „Ersetzen“ überschreibt das vorhandene Projekt: Der Fokus liegt auf der harmlosen Antwort. */}
            <button className="btn-secondary" data-anfangsfokus onClick={() => importAlsKopie(importFrage)}>Als Kopie öffnen</button>
            <button className="text-btn" onClick={() => setImportFrage(null)}>Abbrechen</button>
          </div>
        </FrageDialog>
      )}

      {fassungFrage && fassungFrage.neu.aufgabe && (
        <FrageDialog
          titelId="fassung-frage-titel"
          titel={`„${fassungFrage.neu.aufgabe.titel}“ gibt es schon in einer anderen Fassung`}
          onAbbrechen={() => setFassungFrage(null)}
        >
          <p>Die Datei ist anders als die Aufgabe, an der du schon arbeitest (die Lehrkraft hat sie vielleicht geändert). Dein bisheriger Stand geht in keinem Fall verloren.</p>
          <div className="dialog-aktionen">
            <button className="btn-primary" data-anfangsfokus onClick={() => fassungNeuOeffnen(fassungFrage.neu)}>Neue Fassung öffnen</button>
            <button
              className="btn-secondary"
              onClick={() => { const { bisheriges } = fassungFrage; setFassungFrage(null); oeffneBisherigesAufgabenProjekt(bisheriges); }}
            >
              Mit meinem Stand weitermachen
            </button>
            <button className="text-btn" onClick={() => setFassungFrage(null)}>Abbrechen</button>
          </div>
        </FrageDialog>
      )}

      {sammlungFrage && (
        <FrageDialog titelId="sammlung-frage-titel" titel={sammlungFrage.titel} onAbbrechen={() => setSammlungFrage(null)}>
          {sammlungFrage.zeilen.length > 0 && (
            <ul className="sammlung-liste">
              {sammlungFrage.zeilen.map((zeile, i) => <li key={i}>{zeile}</li>)}
            </ul>
          )}
          <div className="dialog-aktionen">
            <button
              className="btn-primary"
              data-anfangsfokus
              onClick={() => { const { weiter } = sammlungFrage; setSammlungFrage(null); weiter(); }}
            >
              {sammlungFrage.knopf}
            </button>
            <button className="text-btn" onClick={() => setSammlungFrage(null)}>Abbrechen</button>
          </div>
        </FrageDialog>
      )}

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
            <label className="form-label" htmlFor="variablen-name">
              Name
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
            {variablenArt === "variable" && (
              <fieldset className="variablen-typwahl">
                <legend className="form-label">
                  Typ{" "}
                  <InfoIcon thema="Typen von Variablen">
                    <p><strong>Zahl</strong> zum Rechnen, <strong>Text</strong> für Wörter, <strong>Wahrheitswert</strong> für wahr oder falsch, <strong>Farbe</strong> für LEDs.</p>
                    <p>Den Startwert änderst du später im Variablenbereich von „Beim Start“.</p>
                  </InfoIcon>
                </legend>
                {VARIABLEN_ABSCHNITTE.map((abschnitt) => (
                  <label key={abschnitt.typ}>
                    <input type="radio" name="variablen-typ" value={abschnitt.typ}
                      checked={variablenTyp === abschnitt.typ}
                      onChange={() => setVariablenTyp(abschnitt.typ)} />
                    {abschnitt.typ}
                  </label>
                ))}
              </fieldset>
            )}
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
        <div className={`toast toast-${toast.kind}`} role={toast.kind === "error" ? "alert" : "status"}>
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
