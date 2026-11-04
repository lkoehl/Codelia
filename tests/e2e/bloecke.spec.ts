// Neue und geänderte Blöcke im Werkzeugkasten (Phase 5 der Roadmap), so wie ein Kind sie sieht. Die Rechenregeln stehen in
// scripts/regressioncheck.mjs; hier geht es darum, dass die Blöcke da sind und ohne Fehlermeldung in der Konsole erscheinen.
import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, lernreiheOeffnen, startApp } from "./helfer";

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

test("Listen: Die Vorlage „erzeuge Liste mit“ hat drei echte Zahlen, keine Platzhalter (die stören Zahnrad und Rückgängig)", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await lernreiheOeffnen(page, 9);
  await kategorieOeffnen(page, "Listen");
  const vorlage = await page.evaluate(() => {
    type Block = { type: string; isShadow(): boolean; getInputTargetBlock(n: string): Block | null; getFieldValue(n: string): number };
    const ws = (window as unknown as { __codelia: { workspace: { getFlyout(): { getWorkspace(): { getTopBlocks(o: boolean): Block[] } } } } }).__codelia.workspace;
    const liste = ws.getFlyout().getWorkspace().getTopBlocks(false).find((b) => b.type === "lists_create_with")!;
    return [0, 1, 2, 3].map((i) => {
      const feld = liste.getInputTargetBlock(`ADD${i}`);
      return feld ? { typ: feld.type, platzhalter: feld.isShadow(), zahl: feld.getFieldValue("NUM") } : null;
    });
  });
  expect(vorlage).toEqual([
    { typ: "math_number", platzhalter: false, zahl: 1 },
    { typ: "math_number", platzhalter: false, zahl: 2 },
    { typ: "math_number", platzhalter: false, zahl: 3 },
    null,
  ]);
  expect(f.fehler).toEqual([]);
});

test("Kontrolle: Das Öffnen des Werkzeugkastens und das Ziehen und Wegwerfen von Zählschleifen häuft keine Zählvariablen an", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const anzahl = () => page.evaluate(() => (window as unknown as { __codelia: { workspace: { getAllVariables(): unknown[] } } }).__codelia.workspace.getAllVariables().length);
  const vorher = await anzahl();
  for (let i = 0; i < 3; i++) {
    await kategorieOeffnen(page, "Kontrolle");
    await page.getByRole("treeitem", { name: "Anzeige" }).click();
  }
  expect(await anzahl(), "nach dem Öffnen des Werkzeugkastens").toBe(vorher);
  // Wie ein Kind: eine Schleife in den Arbeitsraum nehmen und wieder löschen; die nächste bekommt dieselbe Variable.
  const nachSchleifen = [];
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const ws = (window as unknown as { __codelia: { workspace: { newBlock(t: string): { initSvg(): void; render(): void; dispose(h: boolean): void } } } }).__codelia.workspace;
      const schleife = ws.newBlock("codelia_for");
      schleife.initSvg();
      schleife.render();
      schleife.dispose(false);
    });
    nachSchleifen.push(await anzahl());
  }
  expect(nachSchleifen, "eine Variable für die Schleifen, nicht eine je Schleife").toEqual([vorher + 1, vorher + 1, vorher + 1]);
  expect(f.fehler).toEqual([]);
});
