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

/** Name der Zählvariablen, die die Zählschleife im Werkzeugkasten (der Vorschau) gerade zeigt. */
async function zaehlvariableDerVorschau(page: Page): Promise<string> {
  // Die Zählschleife zeigt der Werkzeugkasten nur in der Stufe „Erweitert“ (Kennung „alles“).
  await page.getByLabel("Stufe: wie viele Blöcke der Werkzeugkasten zeigt").selectOption("alles");
  await kategorieOeffnen(page, "Kontrolle");
  return page.evaluate(() => {
    type Block = { type: string; getField(n: string): { getText(): string } };
    const ws = (window as unknown as { __codelia: { workspace: { getFlyout(): { getWorkspace(): { getTopBlocks(o: boolean): Block[] } } } } }).__codelia.workspace;
    return ws.getFlyout().getWorkspace().getTopBlocks(false).find((b) => b.type === "codelia_for")!.getField("VAR").getText();
  });
}

test("Kontrolle: Die Zählschleife zählt mit „i“, wenn die Variablen des Programms schon benutzt werden", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  // Ein leeres Programm hat keine Variable: Die Schleife bringt ihre eigene mit.
  expect(await zaehlvariableDerVorschau(page)).toBe("i");
  // Lernreihe 4 („Zähler“) benutzt „Punkte“: Die Schleife darf sie nicht überschreiben. Die Reihe ist auf „Einsteiger“ gestellt
  // und zeigt die Zählschleife darum nicht im Werkzeugkasten; mit „Erweitert“ ist sie da.
  await lernreiheOeffnen(page, 4);
  await page.getByLabel("Stufe: wie viele Blöcke der Werkzeugkasten zeigt").selectOption("alles");
  const variablen = await page.evaluate(() => (window as unknown as { __codelia: { workspace: { getVariablesOfType(t: string): { name: string }[] } } }).__codelia.workspace.getVariablesOfType("Zahl").map((v) => v.name));
  expect(variablen, "Lernreihe 4 hat die benutzte Zahl-Variable „Punkte“").toContain("Punkte");
  expect(await zaehlvariableDerVorschau(page)).toBe("i");
  expect(f.fehler).toEqual([]);
});

test("Kontrolle: Eine vorhandene, aber unbenutzte Zahl-Variable nimmt die Zählschleife, statt eine neue anzulegen", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { createVariable(n: string, t: string): unknown } } }).__codelia.workspace;
    ws.createVariable("Rest", "Zahl");
  });
  expect(await zaehlvariableDerVorschau(page)).toBe("Rest");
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
