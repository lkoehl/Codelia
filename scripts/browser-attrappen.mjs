// Attrappen für Browserteile, die die Prüfungen ohne Browser brauchen: localStorage, IndexedDB, einen Ordner
// der File System Access API (FileSystemDirectoryHandle) und Web Locks (navigator.locks).
//
// Der Ordner kann sich verhalten wie die Dateisysteme der Schulrechner: Auf Windows und macOS sind „Test“ und
// „test“ dieselbe Datei (`ohneGrossKlein`). Mit `lesefehler`, `schreibfehler` und `listenfehler` lässt er sich
// kaputtmachen, wie ein weggezogener USB-Stick oder eine entzogene Erlaubnis.
//
// Gedacht zum Wiederverwenden: scripts/ordnercheck.mjs und scripts/klassencheck.mjs.

export class LokalerSpeicher {
  werte = new Map();
  get length() { return this.werte.size; }
  key(i) { return [...this.werte.keys()][i] ?? null; }
  getItem(schluessel) { return this.werte.get(schluessel) ?? null; }
  setItem(schluessel, wert) { this.werte.set(schluessel, String(wert)); }
  removeItem(schluessel) { this.werte.delete(schluessel); }
}

/** Gerade genug IndexedDB für ordner.ts: ein Objektspeicher „handles“ mit get, put und delete. */
export function neueIndexedDb() {
  const inhalt = new Map();
  return {
    inhalt,
    open() {
      const anfrage = {};
      queueMicrotask(() => {
        anfrage.result = {
          createObjectStore() {},
          transaction() {
            const t = {
              objectStore: () => ({
                get(k) { const a = {}; queueMicrotask(() => { a.result = inhalt.get(k); a.onsuccess?.(); }); return a; },
                put(v, k) { inhalt.set(k, v); queueMicrotask(() => t.oncomplete?.()); },
                delete(k) { inhalt.delete(k); queueMicrotask(() => t.oncomplete?.()); },
              }),
            };
            return t;
          },
        };
        anfrage.onupgradeneeded?.();
        anfrage.onsuccess?.();
      });
      return anfrage;
    },
  };
}

const fehler = (name, text = name) => new DOMException(text, name);

/** Ein Ordner wie FileSystemDirectoryHandle, mit Dateien und Unterordnern. */
export class Verzeichnis {
  kind = "directory";
  erlaubnis = "granted";
  /** Namen von Dateien, die sich nicht lesen lassen (getFile wirft). */
  lesefehler = new Set();
  /** Alle Schreibzugriffe scheitern (Medium voll oder schreibgeschützt). */
  schreibfehler = false;
  /**
   * Die Datei lässt sich anlegen, aber nicht beschreiben (Medium voll, Erlaubnis zwischendurch weg): Danach liegt
   * eine leere Datei im Ordner, wenn der Aufrufer sie nicht wegräumt.
   */
  schreiberfehler = false;
  /** Das Auflisten scheitert (Medium weg). */
  listenfehler = false;
  /** Nachsehen, ob es eine Datei gibt (getFileHandle ohne create), scheitert mit einem anderen Fehler als „nicht da“. */
  suchfehler = false;
  /** Namen der Dateien in der Reihenfolge, in der sie geschrieben wurden. */
  geschrieben = [];

  constructor(name, { ohneGrossKlein = false } = {}) {
    this.name = name;
    this.ohneGrossKlein = ohneGrossKlein;
    this.dateien = new Map();
    this.unterordner = new Map();
  }

  schluessel(name) { return this.ohneGrossKlein ? name.normalize("NFC").toLowerCase() : name; }

  async queryPermission() { return this.erlaubnis; }
  async requestPermission() { return this.erlaubnis; }

  async getDirectoryHandle(name, optionen = {}) {
    const k = this.schluessel(name);
    if (this.dateien.has(k)) throw fehler("TypeMismatchError");
    if (!this.unterordner.has(k)) {
      if (!optionen.create) throw fehler("NotFoundError");
      this.unterordner.set(k, new Verzeichnis(name, { ohneGrossKlein: this.ohneGrossKlein }));
    }
    return this.unterordner.get(k);
  }

  async getFileHandle(name, optionen = {}) {
    const k = this.schluessel(name);
    if (this.suchfehler && !optionen.create) throw fehler("NotAllowedError");
    if (this.unterordner.has(k)) throw fehler("TypeMismatchError");
    if (!this.dateien.has(k)) {
      if (!optionen.create) throw fehler("NotFoundError");
      if (this.schreibfehler) throw fehler("NoModificationAllowedError");
      // Wie auf der Platte: Die Datei behält den Namen, mit dem sie angelegt wurde.
      this.dateien.set(k, { name, inhalt: "", zeit: Date.now() });
    }
    return this.dateiHandle(this.dateien.get(k));
  }

  dateiHandle(eintrag) {
    const ordner = this;
    return {
      kind: "file",
      name: eintrag.name,
      /** Wie im Browser: dieselbe Datei auf der Platte, nicht derselbe Name (auf Windows und macOS gehören „Test“ und „test“ zusammen). */
      async isSameEntry(anderes) { return anderes?.eintrag === eintrag; },
      eintrag,
      async getFile() {
        if (ordner.lesefehler.has(eintrag.name)) throw fehler("NotReadableError");
        return new File([eintrag.inhalt], eintrag.name, { lastModified: eintrag.zeit });
      },
      async createWritable() {
        if (ordner.schreibfehler || ordner.schreiberfehler) throw fehler("NoModificationAllowedError");
        let puffer = "";
        return {
          async write(text) { puffer += text; },
          async abort() { puffer = ""; },
          async close() {
            if (ordner.schreibfehler) throw fehler("NoModificationAllowedError");
            eintrag.inhalt = puffer;
            eintrag.zeit = Date.now();
            ordner.geschrieben.push(eintrag.name);
          },
        };
      },
    };
  }

  async removeEntry(name) {
    if (this.schreibfehler) throw fehler("NoModificationAllowedError");
    if (!this.dateien.delete(this.schluessel(name))) throw fehler("NotFoundError");
  }

  async *entries() {
    if (this.listenfehler) throw fehler("NotFoundError");
    for (const eintrag of [...this.dateien.values()]) yield [eintrag.name, this.dateiHandle(eintrag)];
    for (const ordner of this.unterordner.values()) yield [ordner.name, ordner];
  }

  // --- für die Prüfungen ---

  /** Legt eine Datei so ab, als hätte sie jemand früher dort hingelegt. */
  lege(name, inhalt) {
    this.dateien.set(this.schluessel(name), { name, inhalt, zeit: Date.now() });
  }

  /** Der Text einer Datei, oder null. */
  lies(name) { return this.dateien.get(this.schluessel(name))?.inhalt ?? null; }

  /** Die Projektkennung in einer Datei, oder null (fehlt, leer, kein JSON). */
  idIn(name) {
    try { return JSON.parse(this.lies(name) ?? "").id ?? null; } catch { return null; }
  }

  /** „Dateiname <- id“ je Datei, für aussagekräftige Fehlermeldungen. */
  stand() {
    return [...this.dateien.values()].map((e) => { let id = "?"; try { id = JSON.parse(e.inhalt).id; } catch { /* kein JSON */ } return `${e.name} <- ${id}`; });
  }

  get namen() { return [...this.dateien.values()].map((e) => e.name); }
}

/**
 * navigator.locks wie im Browser, soweit sperre.ts es braucht: Eine Sperre bleibt, bis das Versprechen aus dem
 * Rückruf erfüllt ist; mit `ifAvailable` bekommt der Rückruf null, wenn sie vergeben ist. `fremd` gibt eine
 * Sperre an ein anderes Fenster.
 */
export function neueSperren() {
  const gehalten = new Map();
  return {
    gehalten,
    async request(name, optionen, rueckruf) {
      // Der Browser vergibt eine Sperre erst im Nachhinein, nie schon im Aufruf.
      await null;
      if (gehalten.has(name)) {
        if (optionen?.ifAvailable) return rueckruf(null);
        throw new Error("Die Attrappe kennt nur ifAvailable.");
      }
      gehalten.set(name, true);
      try { return await rueckruf({ name }); } finally { gehalten.delete(name); }
    },
    async query() { return { held: [...gehalten.keys()].map((name) => ({ name })), pending: [] }; },
    /** Ein anderes Fenster hält die Sperre; sie endet mit `gibFremdFrei`. */
    fremd(name) { gehalten.set(name, true); },
    gibFremdFrei(name) { gehalten.delete(name); },
  };
}

/** Setzt ein Feld von globalThis (navigator ist in Node ein Zugriffsfeld) und gibt den Rückweg zurück. */
export function setzeGlobal(name, wert) {
  const vorher = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: wert });
  return () => {
    if (vorher) Object.defineProperty(globalThis, name, vorher);
    else delete globalThis[name];
  };
}
