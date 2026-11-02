// Installieren als App: Chrome und Edge bieten es per Ereignis an, Safari auf dem
// iPad nur über „Zum Home-Bildschirm“ im Teilen-Menü — dort gibt es nur einen Hinweis.
import { useCallback, useEffect, useState } from "react";

interface InstallEreignis extends Event {
  prompt(): Promise<void>;
}

function laeuftAlsApp(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true;
}

function istApple(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function useInstallation() {
  const [ereignis, setEreignis] = useState<InstallEreignis | null>(null);
  const [installiert, setInstalliert] = useState(laeuftAlsApp);

  useEffect(() => {
    const beiAngebot = (e: Event) => {
      e.preventDefault();
      setEreignis(e as InstallEreignis);
    };
    const beiInstalliert = () => { setInstalliert(true); setEreignis(null); };
    window.addEventListener("beforeinstallprompt", beiAngebot);
    window.addEventListener("appinstalled", beiInstalliert);
    return () => {
      window.removeEventListener("beforeinstallprompt", beiAngebot);
      window.removeEventListener("appinstalled", beiInstalliert);
    };
  }, []);

  const installieren = useCallback(async () => {
    if (!ereignis) return;
    await ereignis.prompt();
    setEreignis(null);
  }, [ereignis]);

  return {
    installiert,
    /** Der Browser bietet die Installation selbst an. */
    kannInstallieren: !installiert && ereignis !== null,
    installieren,
    /** Auf iPad und iPhone gibt es nur den Weg über das Teilen-Menü. */
    zeigeAppleHinweis: !installiert && istApple(),
  };
}
