// Geräteprüfung: Kann dieses Gerät alles, was Codelia im Unterricht braucht? Der Check liest die
// Fähigkeiten des Browsers (leseUmgebung) und bewertet sie (bewerte). Beides ist getrennt, damit
// die Bewertung ohne Browser getestet werden kann.

export type Stand = "ok" | "warnung" | "fehlt";

export interface Pruefpunkt {
  id: string;
  name: string;
  stand: Stand;
  /** Das Ergebnis in zwei, drei Worten. */
  kurz: string;
  /** Was es bedeutet und was zu tun ist; wird nur gezeigt, wenn nicht alles in Ordnung ist. */
  hinweis: string;
}

/** Was der Browser über sich verrät. */
export interface Umgebung {
  sichererKontext: boolean;
  webUsb: boolean;
  serviceWorker: boolean;
  /**
   * Ist ein Service Worker installiert und aktiv? Dann liegt alles Nötige auf dem Gerät, und schon
   * das nächste Öffnen (oder Neuladen) klappt ohne Netz, auch wenn er diese Seite noch nicht steuert.
   */
  serviceWorkerAktiv: boolean;
  speichernMoeglich: boolean;
  /** `null`: Der Browser sagt es nicht. */
  dauerhafterSpeicher: boolean | null;
  ordnerWahl: boolean;
  webLocks: boolean;
  /** Belegter und möglicher Platz in Byte; `null`, wenn der Browser es nicht sagt. */
  platz: { benutzt: number; moeglich: number } | null;
  installiert: boolean;
}

export function formatiereGroesse(byte: number): string {
  if (byte >= 1024 ** 3) return `${(byte / 1024 ** 3).toFixed(1).replace(".", ",")} GB`;
  return `${Math.round(byte / 1024 ** 2)} MB`;
}

const MINDEST_PLATZ = 50 * 1024 * 1024;

export function bewerte(u: Umgebung): Pruefpunkt[] {
  const punkte: Pruefpunkt[] = [];
  const punkt = (id: string, name: string, stand: Stand, kurz: string, hinweis = "") =>
    punkte.push({ id, name, stand, kurz, hinweis });

  punkt("https", "Sichere Adresse (HTTPS)", u.sichererKontext ? "ok" : "fehlt",
    u.sichererKontext ? "ja" : "nein",
    "Ohne HTTPS gehen weder die USB-Übertragung noch der Offline-Betrieb. Rufe Codelia mit https:// auf (nur localhost ist ausgenommen).");

  punkt("usb", "USB-Übertragung", u.webUsb && u.sichererKontext ? "ok" : "warnung",
    u.webUsb && u.sichererKontext ? "geht" : "nur .hex-Datei",
    "Hier geht nur der Weg über die .hex-Datei: herunterladen und auf das Laufwerk „MINI“ kopieren. Für die direkte Übertragung brauchst du Chrome oder Edge am Computer und eine sichere Adresse.");

  punkt("offline", "Offline-Betrieb", !u.serviceWorker ? "fehlt" : u.serviceWorkerAktiv ? "ok" : "warnung",
    !u.serviceWorker ? "nicht möglich" : u.serviceWorkerAktiv ? "bereit" : "noch nicht bereit",
    !u.serviceWorker
      ? "Dieser Browser oder dieses Fenster kann Codelia nicht für den Betrieb ohne Internet merken (privates Fenster?). Mit Internet läuft alles."
      : "Codelia ist noch nicht ganz auf dem Gerät. Lass die Seite einmal vollständig laden, bis „läuft jetzt auch ohne Internet“ erscheint, und öffne sie danach neu.");

  punkt("speichern", "Projekte speichern", u.speichernMoeglich ? "ok" : "fehlt",
    u.speichernMoeglich ? "geht" : "nicht möglich",
    "Der Browser lässt kein Speichern zu (privates Fenster?). Projekte gehen beim Schließen verloren. Sichere sie mit „Projektdatei sichern“.");

  punkt("dauerhaft", "Dauerhafter Speicher", u.dauerhafterSpeicher === true ? "ok" : "warnung",
    u.dauerhafterSpeicher === true ? "ja" : u.dauerhafterSpeicher === false ? "nein" : "unbekannt",
    "Der Browser darf Projekte bei Platzmangel von selbst löschen. Sichere sie zusätzlich im Ordner „Projekte“ oder als Datei.");

  punkt("ordner", "Ordner „Projekte“", u.ordnerWahl ? "ok" : "warnung",
    u.ordnerWahl ? "geht" : "nicht möglich",
    "Dieser Browser (Safari, Firefox, iPad) lässt keinen Ordner wählen. Nutze „Projektdatei sichern“; die Datei landet in „Downloads“ oder im Teilen-Menü.");

  punkt("fenster", "Mehrere Fenster", u.webLocks ? "ok" : "warnung",
    u.webLocks ? "geschützt" : "nicht geschützt",
    "Dieser Browser kann nicht verhindern, dass zwei Fenster dasselbe Projekt überschreiben. Arbeite nur in einem Fenster.");

  if (u.platz) {
    const frei = u.platz.moeglich - u.platz.benutzt;
    punkt("platz", "Freier Speicher", frei >= MINDEST_PLATZ ? "ok" : "warnung",
      `${formatiereGroesse(Math.max(0, frei))} frei`,
      "Der Speicher für Codelia ist fast voll. Lösche Projekte, die du nicht mehr brauchst, oder sichere sie als Datei.");
  }

  punkt("app", "Als App installiert", "ok",
    u.installiert ? "ja" : "nein, läuft im Browser",
    "");
  return punkte;
}

/** Liest die Fähigkeiten dieses Browsers. */
export async function leseUmgebung(): Promise<Umgebung> {
  const nav = navigator as Navigator & { standalone?: boolean; usb?: unknown; locks?: unknown };
  let speichernMoeglich = false;
  try {
    const schluessel = "codelia.check";
    localStorage.setItem(schluessel, "1");
    localStorage.removeItem(schluessel);
    speichernMoeglich = true;
  } catch { /* gesperrt oder voll */ }
  let dauerhafterSpeicher: boolean | null = null;
  let platz: Umgebung["platz"] = null;
  try {
    if (nav.storage?.persisted) dauerhafterSpeicher = await nav.storage.persisted();
    if (nav.storage?.estimate) {
      const schaetzung = await nav.storage.estimate();
      if (schaetzung.quota !== undefined) platz = { benutzt: schaetzung.usage ?? 0, moeglich: schaetzung.quota };
    }
  } catch { /* der Browser sagt es nicht */ }
  let serviceWorkerAktiv = false;
  try {
    if ("serviceWorker" in nav) serviceWorkerAktiv = (await nav.serviceWorker.getRegistration())?.active != null;
  } catch { /* nicht lesbar */ }
  return {
    sichererKontext: window.isSecureContext,
    webUsb: "usb" in nav,
    serviceWorker: "serviceWorker" in nav,
    serviceWorkerAktiv,
    speichernMoeglich,
    dauerhafterSpeicher,
    ordnerWahl: "showDirectoryPicker" in window,
    webLocks: "locks" in nav,
    platz,
    installiert: window.matchMedia?.("(display-mode: standalone)").matches === true || nav.standalone === true,
  };
}
