import { expect, test } from "@playwright/test";
import { ausprobieren, beobachteFehler, lernreiheOeffnen, schnell, startApp } from "./helfer";

test("Schritt für Schritt: Weiter geht Block für Block, der laufende Block ist markiert", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await lernreiheOeffnen(page, 1);
  await page.getByLabel("Tempo des Simulators").selectOption("schritt");
  await ausprobieren(page).click();

  const weiter = page.getByRole("button", { name: "Weiter" });
  await expect(weiter).toBeVisible();
  const zustand = () => page.evaluate(() => {
    const m = (window as unknown as { __codelia: { maschine: { aktiverBlock: string | null; wartetAufSchritt: boolean } } }).__codelia.maschine;
    return { block: m.aktiverBlock, wartet: m.wartetAufSchritt };
  });
  await expect.poll(zustand).toEqual({ block: "hallo-text", wartet: true });
  // Der Block ist im Editor hervorgehoben.
  await expect(page.locator('.blocklyBlockCanvas [filter^="url"]')).toHaveCount(1);
  await weiter.click();
  await expect.poll(zustand, { timeout: 15_000 }).toEqual({ block: "hallo-bild", wartet: true });
  await weiter.click();
  await expect(page.locator(".sim-status")).toContainText("Programm zu Ende", { timeout: 15_000 });
  await expect(weiter).toBeHidden();
  await expect(page.locator('.blocklyBlockCanvas [filter^="url"]')).toHaveCount(0);
  expect(f.fehler).toEqual([]);
});

test("Fehler im Simulator: Der Block, an dem es schiefging, bleibt markiert", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 8);
  await schnell(page); // die beiden Texte vor dem Fehler brauchen sonst eine halbe Minute über die Matrix
  // „41“ durch „abc“ ersetzen: Die Umwandlung in eine Zahl scheitert.
  await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { getBlocksByType(t: string, o: boolean): { getShadowDom?: unknown; getField(n: string): { setValue(v: string): void } | null }[] } } }).__codelia.workspace;
    const deklaration = ws.getBlocksByType("codelia_var_text_declare", false).find((b) => (b as unknown as { id: string }).id === "tz-decl-eingabe") as unknown as { getInputTargetBlock(n: string): { setFieldValue(v: string, n: string): void } };
    deklaration.getInputTargetBlock("VALUE").setFieldValue("abc", "TEXT");
  });
  await ausprobieren(page).click();
  await expect(page.locator(".sim-status-fehler")).toContainText("keine Zahl", { timeout: 15_000 });
  const aktiv = await page.evaluate(() => (window as unknown as { __codelia: { maschine: { aktiverBlock: string | null } } }).__codelia.maschine.aktiverBlock);
  expect(aktiv).toBe("tz-zeige-summe");
  // Der Fehlerblock hat seine eigene, rote Markierung (nicht die gelbe des laufenden Blocks) und verliert sie mit dem nächsten Lauf.
  await expect(page.locator(".codelia-fehlerblock")).toHaveCount(1);
  expect(await page.evaluate(() => document.querySelector(".codelia-fehlerblock")?.getAttribute("data-id"))).toBe("tz-zeige-summe");
  // „41“ statt „abc“ und noch einmal ausprobieren: Der Fehler ist weg, und mit ihm die rote Markierung.
  await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { getBlocksByType(t: string, o: boolean): unknown[] } } }).__codelia.workspace;
    const deklaration = ws.getBlocksByType("codelia_var_text_declare", false).find((b) => (b as { id: string }).id === "tz-decl-eingabe") as unknown as { getInputTargetBlock(n: string): { setFieldValue(v: string, n: string): void } };
    deklaration.getInputTargetBlock("VALUE").setFieldValue("41", "TEXT");
  });
  await ausprobieren(page).click();
  await expect(page.locator(".codelia-fehlerblock")).toHaveCount(0);
  await expect(page.locator(".sim-status-fehler")).toHaveCount(0);
});

test("Tempo „Text schnell“: Der Text läuft schneller über die Matrix, ohne dass Blöcke markiert werden", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 1);
  const tempo = page.getByLabel("Tempo des Simulators");
  await expect(tempo.locator("option")).toHaveText(["Normal", "Text schnell", "Langsam", "Schritt für Schritt"]);
  await tempo.selectOption("schnell");
  await ausprobieren(page).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __codelia: { maschine: { tempo: string } } }).__codelia.maschine.tempo)).toBe("schnell");
  await expect(page.locator(".blocklyHighlighted")).toHaveCount(0);
  await expect(page.locator(".codelia-fehlerblock")).toHaveCount(0);
});
