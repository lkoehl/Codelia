import { useCallback, useEffect, useRef, useState } from "react";
import * as Blockly from "blockly";
import * as deMessages from "blockly/msg/de";
import { blockDefinitions } from "./blocks/definitions";
import { toolbox } from "./blocks/toolbox";
import { codeliaTheme } from "./blocks/theme";
import { generatePython } from "./blocks/generator";
import { updateOrphanBlocks } from "./blocks/orphans";
import { buildHex } from "./hex/buildHex";
import { loadProject, saveProject } from "./project/storage";
import { defaultProgram } from "./project/defaultProgram";
import { highlightPython } from "./python/highlight";

Blockly.setLocale(deMessages as unknown as { [key: string]: string });
Blockly.defineBlocksWithJsonArray(blockDefinitions as never[]);

const HEART = [
  [0, 1, 0, 1, 0],
  [1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1],
  [0, 1, 1, 1, 0],
  [0, 0, 1, 0, 0],
];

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
  const blocklyDivRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  const [name, setName] = useState("Mein Programm");
  const [pythonCode, setPythonCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [isEmpty, setIsEmpty] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const refresh = useCallback(() => {
    const ws = workspaceRef.current;
    if (!ws) return;
    // Ein Fehler im Generator darf nicht das ganze Feld einfrieren: sonst
    // zeigt die Python-Spalte stillschweigend weiter das vorige Programm an,
    // und niemand merkt, dass die Anzeige nicht mehr zum Bauklotz-Raum passt.
    try {
      setPythonCode(generatePython(ws));
      setCodeError(null);
    } catch (error) {
      setCodeError(error instanceof Error ? error.message : String(error));
    }
    setIsEmpty(ws.getTopBlocks(true).length === 0);
  }, []);

  const scheduleRefresh = useCallback(() => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      const ws = workspaceRef.current;
      if (!ws) return;
      // Reihenfolge ist Absicht: erst sichern, dann Code erzeugen. Sonst
      // kostet ein Fehler im Generator die Arbeit seit dem letzten Speichern.
      saveProject(name, Blockly.serialization.workspaces.save(ws));
      refresh();
    }, 300);
  }, [name, refresh]);

  // Blockly einmalig aufbauen — bewusst außerhalb von React verwaltet.
  useEffect(() => {
    const div = blocklyDivRef.current;
    if (!div) return;

    const workspace = Blockly.inject(div, {
      toolbox,
      renderer: "zelos",
      theme: codeliaTheme,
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
      grid: { spacing: 28, length: 3, colour: "#e6dfc9", snap: true },
    });
    workspaceRef.current = workspace;

    const saved = loadProject();
    let loaded = false;
    if (saved) {
      try {
        Blockly.serialization.workspaces.load(saved.workspace, workspace);
        setName(saved.name);
        loaded = true;
      } catch {
        // Gespeicherter Raum passt nicht mehr zum Blockformat — Beispiel laden.
      }
    }
    if (!loaded) {
      Blockly.serialization.workspaces.load(defaultProgram, workspace);
    }

    updateOrphanBlocks(workspace);
    refresh();

    // Test- und Debug-Zugriff, u. a. für automatisierte Prüfungen des
    // Python-Generators über die Browser-Konsole.
    (window as unknown as { __codelia: object }).__codelia = {
      workspace,
      loadProgram: (json: object) =>
        Blockly.serialization.workspaces.load(json, workspace),
      getProgram: () => Blockly.serialization.workspaces.save(workspace),
      getPython: () => generatePython(workspace),
      getHex: () => buildHex(generatePython(workspace)),
    };

    workspace.addChangeListener((event) => {
      // Ansichts-Ereignisse (Scrollen, Zoomen) ändern das Programm nicht.
      if (event.type === Blockly.Events.UI) return;
      updateOrphanBlocks(workspace);
      scheduleRefresh();
    });

    const resizeObserver = new ResizeObserver(() => {
      Blockly.svgResize(workspace);
    });
    resizeObserver.observe(div);

    return () => {
      resizeObserver.disconnect();
      window.clearTimeout(timerRef.current);
      workspace.dispose();
      workspaceRef.current = null;
    };
    // Absichtlich nur beim Mounten/Unmounten — Blockly lebt eigenständig.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(t);
  }, [toast]);

  function handleDownload() {
    const ws = workspaceRef.current;
    if (!ws) return;
    try {
      const { hex, storageRemaining } = buildHex(generatePython(ws));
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
      if (storageRemaining < 1024) {
        setToast({
          kind: "error",
          text: `Das Programm ist fast zu groß für das Board — es bleiben nur ${storageRemaining} Bytes frei. Es wurde trotzdem geladen, kürze es besser etwas.`,
        });
      }
    } catch (error) {
      setToast({
        kind: "error",
        text:
          error instanceof Error
            ? `Die Datei konnte nicht erzeugt werden: ${error.message}`
            : "Die Datei konnte nicht erzeugt werden.",
      });
    }
  }

  function handleCopy() {
    navigator.clipboard
      .writeText(pythonCode)
      .then(() => setToast({ kind: "ok", text: "Python-Code kopiert." }))
      .catch(() => setToast({ kind: "error", text: "Kopieren nicht möglich." }));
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
          onBlur={() => scheduleRefresh()}
          placeholder="Projektname"
          aria-label="Projektname"
        />
        <div className="topbar-actions">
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
          <button className="btn-primary" onClick={handleDownload}>
            Als .hex laden
          </button>
        </div>
      </header>

      <main className="main">
        <div className="workspace-pane">
          <div ref={blocklyDivRef} className="blockly-div" />
          {isEmpty && (
            <div className="empty-hint">
              <p>
                Ziehe Blöcke aus dem Werkzeugkasten hierher, um dein Programm zu
                bauen.
              </p>
              <p className="empty-hint-sub">
                Alles, was du baust, siehst du rechts als Python-Code.
              </p>
            </div>
          )}
        </div>

        <aside className="side">
          <section className="panel">
            <div className="panel-head">
              <h2>Python</h2>
              <button
                className="text-btn"
                onClick={handleCopy}
                disabled={!!codeError}
              >
                Kopieren
              </button>
            </div>
            {codeError ? (
              <p className="code-error" role="alert">
                Der Python-Code konnte gerade nicht erzeugt werden. Nimm den
                zuletzt hinzugefügten Block noch einmal heraus — dein Programm
                ist gespeichert.
                <span className="code-error-detail">{codeError}</span>
              </p>
            ) : (
              <pre className="python-code">
                <code
                  dangerouslySetInnerHTML={{
                    __html: highlightPython(pythonCode),
                  }}
                />
              </pre>
            )}
          </section>

          <section className="panel help-panel">
            <h2>Auf den Calliope mini laden</h2>
            <ol>
              <li>
                Klicke oben auf <strong>„Als .hex laden“</strong> — die Datei
                landet im Downloads-Ordner.
              </li>
              <li>
                Verbinde den Calliope mini 3 per USB und kopiere die Datei auf
                das Laufwerk <strong>„MINI“</strong>.
              </li>
              <li>
                Die gelbe LED am Board blinkt kurz — danach startet dein
                Programm von selbst.
              </li>
            </ol>
          </section>
        </aside>
      </main>

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}
