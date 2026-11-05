import { useMemo } from "react";
import { HEX_KNOPF, HEX_SYMBOL } from "./bezeichnungen";
import type { CalliopeSteuerung } from "./useCalliope";
import type { useCalliopeBluetooth } from "./useCalliopeBluetooth";
import type { useUebertragung } from "./useUebertragung";
import { BluetoothIcon, DownloadIcon, PfeilHochIcon, UsbIcon } from "../icons";
import { InfoIcon } from "../ui/InfoIcon";

interface Props {
  mini: CalliopeSteuerung;
  bluetooth: ReturnType<typeof useCalliopeBluetooth>;
  uebertragung: ReturnType<typeof useUebertragung>;
}

/**
 * Die Knöpfe oben rechts, mit denen das Programm auf den Calliope kommt, samt der Hilfe dazu. Die Namen der Knöpfe
 * stehen in bezeichnungen.ts, weil Meldungen sie nennen; scripts/boardcheck.mjs und scripts/textcheck.mjs lesen diese Datei.
 */
export function Uebertragungsleiste({ mini, bluetooth, uebertragung }: Props) {
  const { handleUebertragen, handleBluetoothUebertragen, handleDownload } = uebertragung;
  // Bluetooth ist noch nicht am Gerät abgenommen: nur mit ?bluetooth in der Adresse
  // oder dem gespeicherten Schalter „codelia.bluetooth“ sichtbar.
  const bluetoothSichtbar = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).has("bluetooth") || localStorage.getItem("codelia.bluetooth") === "1";
    } catch { return false; }
  }, []);

  return (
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
  );
}
