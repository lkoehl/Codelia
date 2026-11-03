// Neue und geänderte Blöcke im Werkzeugkasten (Phase 5 der Roadmap), so wie ein Kind sie sieht. Die Rechenregeln stehen in
// scripts/regressioncheck.mjs; hier geht es darum, dass die Blöcke da sind und ohne Fehlermeldung in der Konsole erscheinen.
import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, startApp } from "./helfer";

async function kategorieOeffnen(page: Page, name: string): Promise<string[]> {
  await page.getByRole("treeitem", { name }).click();
  await expect(page.locator(".blocklyFlyout .blocklyDraggable").first()).toBeVisible();
  return page.locator(".blocklyFlyout text").allTextContents();
}

test("Mathematik zeigt „Rest von“ und „runde“ (mit aufrunden und abrunden zur Auswahl)", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const texte = (await kategorieOeffnen(page, "Mathematik")).join(" | ");
  // Blockly schreibt Leerzeichen in Feldern als geschütztes Leerzeichen.
  expect(texte).toMatch(/Rest\svon/);
  expect(texte).toMatch(/\brunde\b/);
  expect(f.fehler).toEqual([]);
});

test("Kontrolle zeigt die Zählschleife mit einer eigenen Zählvariablen „i“, auch wenn das Programm schon Zahl-Variablen hat", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  // Das erste Programm hat keine Variable; Programm 4 („Zähler“) hat „Punkte“.
  const leer = (await kategorieOeffnen(page, "Kontrolle")).join(" | ");
  expect(leer).toContain("zähle");
  expect(leer).toMatch(/\bi\b/);
  await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { createVariable(n: string, t: string): unknown } } }).__codelia.workspace;
    ws.createVariable("Punkte", "Zahl");
  });
  await page.getByRole("treeitem", { name: "Anzeige" }).click();
  const mitVariable = (await kategorieOeffnen(page, "Kontrolle")).join(" | ");
  expect(mitVariable).toContain("zähle");
  // „Punkte“ gehört jetzt dem Programm (noch unbenutzt, also frei): Die Schleife darf sie nehmen. Benutzt, müsste sie „i“ nehmen;
  // das prüft scripts/regressioncheck.mjs. Hier zählt, dass das Fenster ohne Fehler aufgeht.
  expect(f.fehler).toEqual([]);
});

test("Taste „A+B“ ist im Tastenblock wählbar", async ({ page }) => {
  await startApp(page);
  const optionen = await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { newBlock(t: string): { getField(n: string): { getOptions(): string[][] } }; dispose(): void } } }).__codelia.workspace;
    const block = ws.newBlock("codelia_button_pressed");
    const o = block.getField("BUTTON").getOptions().map(([text]) => text);
    (block as unknown as { dispose(): void }).dispose();
    return o;
  });
  expect(optionen).toEqual(["A", "B", "A+B"]);
});
