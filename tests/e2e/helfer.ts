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
