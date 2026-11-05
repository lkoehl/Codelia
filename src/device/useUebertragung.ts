import { useRef, type MutableRefObject } from "react";
import type * as Blockly from "blockly";
import { generatePython } from "../blocks/generator";
import { ladeHexBuilder } from "../hex/ladeHex";
import type { Toast } from "../ui/hinweise";
import type { CalliopeSteuerung } from "./useCalliope";
import type { useCalliopeBluetooth } from "./useCalliopeBluetooth";

interface Optionen {
  workspaceRef: MutableRefObject<Blockly.WorkspaceSvg | null>;
  /** Der Projektname beim Rendern des Klicks: Er gibt dem Download seinen Dateinamen. */
  name: string;
  mini: CalliopeSteuerung;
  bluetooth: ReturnType<typeof useCalliopeBluetooth>;
  setToast: (meldung: Toast) => void;
}

/**
 * Die Wege vom Programm zum Calliope: per USB übertragen, per Bluetooth übertragen oder als .hex-Datei herunterladen.
 * Alle drei bauen die Datei zuerst mit `erzeugeHex`.
 *
 * Der Hook hat keine Wirkung. Er besitzt weder die Verbindung (die liegt in useCalliope und useCalliopeBluetooth) noch
 * den Arbeitsraum oder den Projektnamen; er liest sie nur. Die drei Funktionen entstehen wie bisher bei jedem Rendern
 * neu und werden nur im JSX benutzt: `handleDownload` liest den Namen so, wie er beim Rendern des Klicks war.
 */
export function useUebertragung({ workspaceRef, name, mini, bluetooth, setToast }: Optionen) {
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

  return { handleUebertragen, handleBluetoothUebertragen, handleDownload };
}
