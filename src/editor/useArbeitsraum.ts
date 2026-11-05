import { useEffect, useRef, type MutableRefObject, type RefObject } from "react";
import * as Blockly from "blockly";
import { baueWerkzeugkasten } from "../blocks/toolbox";
import { codeliaTheme, gitterFarbe } from "../blocks/theme";
import { updateOrphanBlocks } from "../blocks/orphans";
import { aktualisiereVariablenbereich } from "../blocks/declarations";
import { installiereDebugZugang } from "./debugZugang";
import { registriereKategorien } from "./kategorien";
import { START_BLOCK_TYPE } from "./startblock";

interface Optionen {
  workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>;
  blocklyDivRef: RefObject<HTMLDivElement>;
  /** Läuft gleich nach dem Erzeugen: das Startprojekt laden und das Startprojekt belegen. */
  beimAufbau: (workspace: Blockly.WorkspaceSvg) => void;
  /** Was der Debug-Zugang von der App braucht (der Schnappschuss des Projektzustands). */
  debugZusatz: () => { zustand: () => unknown };
  /** Die beiden Fenster zum Anlegen einer Variablen und einer Liste, die die Knöpfe der Kategorien öffnen. */
  kategorien: Parameters<typeof registriereKategorien>[1];
  /** Jede Änderung am Programm (keine reine Ansichtsänderung). */
  beiAenderung: () => void;
  /** Ist „Erweiterungen“ im Werkzeugkasten gewählt? */
  beiErweiterungenAuswahl: (offen: boolean) => void;
  /** Läuft beim Abbau vor dem Aufräumen des Arbeitsraums: geplante Vorschau und geplantes Speichern verwerfen. */
  beimAbbau: () => void;
}

/**
 * Baut den Blockly-Arbeitsraum einmal auf und räumt ihn beim Abbau wieder weg. Die Wirkung hat leere Abhängigkeiten und
 * liest ihre Optionen nur aus dem ersten Rendern; darum dürfen die Rückrufe nur Referenzen, Setter und eigene Argumente
 * anfassen, nie Zustandswerte aus dem Rendern (sie wären veraltet).
 *
 * Besitzt `workspaceRef` nicht: Die App legt die Referenz an, der Hook füllt und leert sie, alle anderen Hooks lesen sie erst
 * beim Aufruf. Besitzt nur den Rahmen für das Markieren loser Blöcke (`orphanFrameRef`).
 */
export function useArbeitsraum({
  workspaceRef, blocklyDivRef, beimAufbau, debugZusatz, kategorien, beiAenderung, beiErweiterungenAuswahl, beimAbbau,
}: Optionen) {
  const orphanFrameRef = useRef<number | undefined>(undefined);

  // Blockly einmalig aufbauen — bewusst außerhalb von React verwaltet.
  useEffect(() => {
    const div = blocklyDivRef.current;
    if (!div) return;

    const workspace = Blockly.inject(div, {
      // Das sind die Ausgangswerte des ersten Renderns (useProjektStand beginnt mit leeren Listen). Die Wirkung für den
      // Werkzeugkasten passt ihn danach an das geladene Projekt an; die Werte selbst gehören nicht in die Optionen dieses Hooks.
      toolbox: baueWerkzeugkasten([], []),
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

    beimAufbau(workspace);

    installiereDebugZugang(workspace, debugZusatz());

    registriereKategorien(workspace, kategorien);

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
        beiErweiterungenAuswahl(ausgewaehlt?.getId() === "codelia-extensions");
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
      beiAenderung();
    });

    const resizeObserver = new ResizeObserver(() => {
      Blockly.svgResize(workspace);
    });
    resizeObserver.observe(div);

    return () => {
      resizeObserver.disconnect();
      beimAbbau();
      if (orphanFrameRef.current !== undefined) {
        window.cancelAnimationFrame(orphanFrameRef.current);
      }
      workspace.dispose();
      workspaceRef.current = null;
    };
    // Absichtlich nur beim Mounten/Unmounten — Blockly lebt eigenständig.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
