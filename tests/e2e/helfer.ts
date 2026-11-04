// Gemeinsame Bausteine für die Browser-Tests.
import { expect, type Locator, type Page } from "@playwright/test";

/** Meldungen, die in jedem Browser vorkommen und nichts über Codelia sagen. */
const HARMLOS = [/Download the React DevTools/];

/**
 * Sammelt Fehler aus Konsole und unbehandelten Ausnahmen. Am Ende eines Tests
 * `expect(f.fehler).toEqual([])`: Ein roter Fehler im Browser ist ein Befund, auch wenn die
 * Oberfläche scheinbar funktioniert.
 */
export function beobachteFehler(page: Page): { fehler: string[] } {
  const fehler: string[] = [];
  page.on("pageerror", (e) => fehler.push(`Ausnahme: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !HARMLOS.some((r) => r.test(m.text()))) fehler.push(`Konsole: ${m.text()}`);
  });
  return { fehler };
}

export interface StartOptionen {
  /** localStorage-Einträge, die vor dem Start im Speicher liegen sollen (nur beim ersten Laden des Tabs). */
  speicher?: Record<string, string>;
  /** Anhang der Adresse, zum Beispiel "?aufgabe=aufgaben/x.json". */
  query?: string;
}

/** Öffnet die App und wartet, bis der Editor bereit ist. */
export async function startApp(page: Page, optionen: StartOptionen = {}): Promise<void> {
  if (optionen.speicher) {
    await page.addInitScript((daten) => {
      // Nur beim allerersten Laden dieses Tabs: Ein Neuladen im Test soll nichts überschreiben.
      if (sessionStorage.getItem("e2e-vorbelegt")) return;
      sessionStorage.setItem("e2e-vorbelegt", "1");
      for (const [schluessel, wert] of Object.entries(daten)) localStorage.setItem(schluessel, wert);
    }, optionen.speicher);
  }
  await page.goto(`./${optionen.query ?? ""}`);
  await page.getByLabel("Projektname").waitFor();
  await page.waitForFunction(() => Boolean((window as unknown as { __codelia?: { workspace?: unknown } }).__codelia?.workspace));
}

export function projektName(page: Page): Locator {
  return page.getByLabel("Projektname");
}

export async function projekteOeffnen(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Projekte", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Projekte" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Öffnet Programm Nummer n (1 bis 11) der Lernreihe über das Projekte-Fenster. */
export async function lernreiheOeffnen(page: Page, nummer: number): Promise<void> {
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("tab", { name: "Beispiele" }).click();
  await dialog.locator(".lernreihe li").nth(nummer - 1).getByRole("button", { name: "Öffnen" }).click();
  await expect(dialog).toBeHidden();
}

export function ausprobieren(page: Page): Locator {
  return page.getByRole("button", { name: /Ausprobieren/ });
}

export function variablenLeiste(page: Page): Locator {
  return page.getByRole("list", { name: "Variablen" });
}

/** Der Zustand der Variablen als Liste von „Name: Wert“. */
export async function variablen(page: Page): Promise<string[]> {
  return page.getByRole("list", { name: "Variablen" }).locator("li").evaluateAll((zeilen) =>
    zeilen.map((z) => {
      const teile = [...z.children].map((k) => (k as HTMLElement).innerText.trim());
      return `${teile[0]}: ${teile[teile.length - 1]}`;
    }),
  );
}

/** Wie viele Blöcke liegen im Arbeitsraum? (Debug-Zugang der App) */
export async function blockAnzahl(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __codelia: { workspace: { getAllBlocks(g: boolean): unknown[] } } }).__codelia.workspace.getAllBlocks(false).length);
}

/**
 * Lässt alle Wartezeiten des Simulators schneller laufen, zum Beispiel den Textlauf über die Matrix
 * (ein Satz braucht sonst eine halbe Minute). Gilt, bis die Seite neu geladen wird.
 */
export async function schnell(page: Page, faktor = 20): Promise<void> {
  await page.evaluate((f) => {
    (window as unknown as { __codelia: { maschine: { zeitfaktor: number } } }).__codelia.maschine.zeitfaktor = f;
  }, faktor);
}

export interface Projektzustand {
  projektId: string;
  name: string;
  stufe: string;
  aufgabeId: string | null;
  /** Gibt es Änderungen, die noch nicht im Speicher stehen? */
  ungesichert: boolean;
  rev: number | null;
  gespeichert: { rev: number | null; name: string; geaendertAm: string } | null;
  projekte: number;
}

/** Der Schnappschuss des Projektzustands aus dem Debug-Zugang der App (`__codelia.zustand()`). */
export function zustand(page: Page): Promise<Projektzustand> {
  return page.evaluate(() => (window as unknown as { __codelia: { zustand(): Projektzustand } }).__codelia.zustand());
}

/**
 * Merkt sich jeden Hinweis (`.toast`), der erscheint. Es steht immer nur einer da, ein neuer löst den alten ab (nur der
 * Hinweis „läuft jetzt auch ohne Internet“ des Service Workers wartet, bis keiner mehr steht): Wer einen Hinweis prüft,
 * fragt darum diese Liste und nicht die Anzeige.
 * Muss vor `startApp` aufgerufen werden.
 */
export async function merkeHinweise(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const gesehen: string[] = [];
    (window as unknown as { __hinweise: string[] }).__hinweise = gesehen;
    const lies = () => document.querySelectorAll(".toast").forEach((t) => {
      const text = t.textContent?.trim();
      if (text && gesehen[gesehen.length - 1] !== text) gesehen.push(text);
    });
    new MutationObserver(lies).observe(document, { subtree: true, childList: true, characterData: true });
  });
  return () => page.evaluate(() => (window as unknown as { __hinweise: string[] }).__hinweise);
}

/** Wartet, bis ein Hinweis mit diesem Text irgendwann erschienen ist. */
export async function erwarteHinweis(hinweise: () => Promise<string[]>, muster: RegExp | string): Promise<void> {
  const passt = (t: string) => (typeof muster === "string" ? t.includes(muster) : muster.test(t));
  await expect.poll(async () => (await hinweise()).some(passt), { message: `kein Hinweis passt zu ${muster}` }).toBe(true);
}

interface Anzeigebloecke {
  workspace: {
    getAllBlocks(sortiert: boolean): {
      type: string;
      getInputTargetBlock(name: string): { getFieldValue(feld: string): string; setFieldValue(wert: string, feld: string): void } | null;
    }[];
  };
}
const anzeigeblock = (w: Anzeigebloecke) =>
  w.workspace.getAllBlocks(false).find((b) => b.type === "codelia_display_text")!.getInputTargetBlock("TEXT")!;

/** Ändert den Text im ersten Block „zeige Text“ (im Startprogramm „Hallo!“) wie eine Eingabe im Block. */
export function setzeAnzeigetext(page: Page, text: string): Promise<void> {
  return page.evaluate(`((t) => (${anzeigeblock.toString()})(window.__codelia).setFieldValue(t, "TEXT"))(${JSON.stringify(text)})`) as Promise<void>;
}

/** Der Text im ersten Block „zeige Text“, wie er gerade im Arbeitsraum steht. */
export function anzeigetext(page: Page): Promise<string> {
  return page.evaluate(`(${anzeigeblock.toString()})(window.__codelia).getFieldValue("TEXT")`) as Promise<string>;
}

/**
 * Das Projekt so, wie es im localStorage steht (nicht wie es im Arbeitsraum aussieht): Name, Versionsnummer und der Text
 * im ersten Block „zeige Text“. `null`, wenn es keinen Eintrag gibt.
 */
export function imSpeicher(page: Page, id: string): Promise<{ name: string; rev: number | null; text: string | null } | null> {
  return page.evaluate((projektId) => {
    const roh = localStorage.getItem(`codelia.projekt.${projektId}`);
    if (roh === null) return null;
    const projekt = JSON.parse(roh) as { name: string; rev?: number; workspace: unknown };
    const suche = (knoten: unknown): string | null => {
      if (!knoten || typeof knoten !== "object") return null;
      const k = knoten as { type?: string; inputs?: { TEXT?: { shadow?: { fields?: { TEXT?: string } }; block?: { fields?: { TEXT?: string } } } } };
      if (k.type === "codelia_display_text") return k.inputs?.TEXT?.shadow?.fields?.TEXT ?? k.inputs?.TEXT?.block?.fields?.TEXT ?? null;
      for (const kind of Object.values(knoten)) {
        const fund = suche(kind);
        if (fund !== null) return fund;
      }
      return null;
    };
    return { name: projekt.name, rev: projekt.rev ?? null, text: suche(projekt.workspace) };
  }, id);
}

/** Lädt die Seite neu und wartet, bis der Editor wieder bereit ist. */
export async function neuLaden(page: Page): Promise<void> {
  await page.reload();
  await page.getByLabel("Projektname").waitFor();
  await page.waitForFunction(() => Boolean((window as unknown as { __codelia?: { workspace?: unknown } }).__codelia?.workspace));
}
