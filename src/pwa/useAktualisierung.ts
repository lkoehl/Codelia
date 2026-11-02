// Anbindung an den Service Worker: neue Versionen auf Nachfrage statt mitten im
// Unterricht, und der Hinweis, dass Codelia jetzt auch ohne Internet läuft.
import { useRegisterSW } from "virtual:pwa-register/react";

export function useAktualisierung() {
  const {
    needRefresh: [neueVersion, setzeNeueVersion],
    offlineReady: [offlineBereit, setzeOfflineBereit],
    updateServiceWorker,
  } = useRegisterSW();
  return {
    /** Eine neue Version liegt bereit und wartet darauf, übernommen zu werden. */
    neueVersion,
    /** Alles Nötige liegt jetzt auf dem Gerät: Codelia läuft ohne Internet. */
    offlineBereit,
    spaeter: () => setzeNeueVersion(false),
    offlineQuittieren: () => setzeOfflineBereit(false),
    /** Übernimmt die neue Version und lädt die Seite neu. */
    aktualisieren: () => updateServiceWorker(true),
  };
}
