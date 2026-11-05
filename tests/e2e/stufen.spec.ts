// Was der Werkzeugkasten je Stufe zeigt, und die Bildauswahl im Block „Zeige Bild“.
// Einsteiger: kleine Auswahl (ohne „gib aus“ und Zählschleife, mit Lichtstärke und LED-Wahl); Standard: alles außer der
// Zählschleife; Erweitert (Kennung „alles“): auch die Zählschleife.
import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, startApp } from "./helfer";

const STUFENWAHL = "Stufe: wie viele Blöcke der Werkzeugkasten zeigt";

/** Die Blocktypen, die der Bereich im Werkzeugkasten zeigt (die Vorschau links neben der Arbeitsfläche). */
async function bloeckeImBereich(page: Page, bereich: string): Promise<string[]> {
  await page.getByRole("treeitem", { name: bereich, exact: true }).click();
  await expect(page.locator(".blocklyFlyout .blocklyDraggable").first()).toBeVisible();
  return page.evaluate(() => {
    type Block = { type: string };
    const ws = (window as unknown as { __codelia: { workspace: { getFlyout(): { getWorkspace(): { getTopBlocks(o: boolean): Block[] } } } } }).__codelia.workspace;
    return ws.getFlyout().getWorkspace().getTopBlocks(false).map((b) => b.type);
  });
}

test("Einsteiger: kein „gib aus“, dafür Lichtstärke, Bildauswahl und die LEDs einzeln", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await page.getByLabel(STUFENWAHL).selectOption("einsteiger");
  // Jeder Bereich nur einmal öffnen: Ein zweiter Klick auf den offenen Bereich schließt ihn wieder.
  const anzeige = await bloeckeImBereich(page, "Anzeige");
  expect(anzeige).not.toContain("codelia_print");
  expect(anzeige).toContain("codelia_display_image");
  expect(await bloeckeImBereich(page, "Sensoren")).toContain("codelia_light");
  const leds = await bloeckeImBereich(page, "LEDs");
  expect(leds).toEqual(expect.arrayContaining(["codelia_rgb_one", "codelia_rgb_all", "codelia_rgb_off"]));
  expect(await bloeckeImBereich(page, "Kontrolle")).not.toContain("codelia_for");
  expect(f.fehler).toEqual([]);
});

test("Die Zählschleife steht nur in der Stufe „Erweitert“, „gib aus“ ab „Standard“", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  // Der Auswahlfeld-Eintrag heißt „Erweitert“, die Kennung bleibt „alles“ (gespeicherte Projekte und Aufgaben).
  await expect(page.getByLabel(STUFENWAHL).locator("option")).toHaveText(["Einsteiger", "Standard", "Erweitert"]);
  for (const [stufe, schleife] of [["standard", false], ["alles", true]] as const) {
    await page.getByLabel(STUFENWAHL).selectOption(stufe);
    expect((await bloeckeImBereich(page, "Kontrolle")).includes("codelia_for"), `Zählschleife in Stufe ${stufe}`).toBe(schleife);
    expect(await bloeckeImBereich(page, "Anzeige"), `gib aus in Stufe ${stufe}`).toContain("codelia_print");
  }
  expect(f.fehler).toEqual([]);
});

test("Zeige Bild: Die Auswahl zeigt die Bilder selbst (17 kleine Matrizen) und wählt den richtigen Wert", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await page.getByLabel(STUFENWAHL).selectOption("einsteiger");
  // Das Standardprogramm enthält „Zeige Bild Herz“; sein Feld ist ein Bild und kein Text.
  // (Das zweite Bild im Feld ist der Pfeil des Auswahlfelds.)
  const feld = page.locator(".blocklyBlockCanvas .blocklyEditableText image").first();
  await expect(feld).toBeVisible();
  await feld.click();
  const eintraege = page.locator(".blocklyMenu.codelia-bildmenue .blocklyMenuItem");
  await expect(eintraege).toHaveCount(17);
  await expect(eintraege.first().locator("img")).toBeVisible();
  // Der Alternativtext nennt das Bild, so findet es auch ein Screenreader.
  await expect(eintraege.nth(2).locator("img")).toHaveAttribute("alt", "Lächeln");
  await eintraege.nth(2).click();
  const wert = await page.evaluate(() => {
    type Block = { type: string; getFieldValue(n: string): string };
    const ws = (window as unknown as { __codelia: { workspace: { getAllBlocks(o: boolean): Block[] } } }).__codelia.workspace;
    return ws.getAllBlocks(false).find((b) => b.type === "codelia_display_image")!.getFieldValue("IMAGE");
  });
  expect(wert).toBe("HAPPY");
  expect(f.fehler).toEqual([]);
});

test("LEDs: Der Block „Setze LED“ bietet „links“, „mitte“ und „rechts“ an (Werte 0, 1, 2)", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await page.getByLabel(STUFENWAHL).selectOption("einsteiger");
  const optionen = await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { newBlock(t: string): { getField(n: string): { getOptions(b: boolean): string[][] }; dispose(): void } } } }).__codelia.workspace;
    const block = ws.newBlock("codelia_rgb_one");
    const werte = block.getField("LED").getOptions(false);
    block.dispose();
    return werte;
  });
  expect(optionen).toEqual([["links", "0"], ["mitte", "1"], ["rechts", "2"]]);
  expect(f.fehler).toEqual([]);
});
