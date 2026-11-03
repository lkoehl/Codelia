// Eingaben am Simulator: der Knopf „A+B“ im Bild (Phase 5 der Roadmap). Ob der Block „Taste A+B“ richtig rechnet, steht
// in scripts/regressioncheck.mjs.
import { expect, test, type Page } from "@playwright/test";
import { startApp } from "./helfer";

const taster = (page: Page) =>
  page.evaluate(() => (window as unknown as { __codelia: { maschine: { taster: { a: boolean; b: boolean } } } }).__codelia.maschine.taster);

test("Der Knopf „A+B“ im Bild drückt beide Tasten zugleich und lässt beide wieder los", async ({ page }) => {
  await startApp(page);
  const knopf = page.getByRole("button", { name: "Tasten A+B zusammen" });
  await expect(knopf).toBeVisible();
  await knopf.dispatchEvent("pointerdown");
  expect(await taster(page)).toEqual({ a: true, b: true });
  await knopf.dispatchEvent("pointerup");
  expect(await taster(page)).toEqual({ a: false, b: false });
  // Mit der Tastatur: Leertaste hält beide, Loslassen gibt sie frei.
  await knopf.focus();
  await page.keyboard.down(" ");
  expect(await taster(page)).toEqual({ a: true, b: true });
  await page.keyboard.up(" ");
  expect(await taster(page)).toEqual({ a: false, b: false });
  // Die einzelnen Tasten bleiben einzeln.
  await page.getByRole("button", { name: "Taste A", exact: true }).dispatchEvent("pointerdown");
  expect(await taster(page)).toEqual({ a: true, b: false });
});
