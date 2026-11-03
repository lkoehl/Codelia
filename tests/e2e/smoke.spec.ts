import { expect, test } from "@playwright/test";
import { ausprobieren, beobachteFehler, projekteOeffnen, projektName, startApp } from "./helfer";

test("Start: das erste Programm läuft im Simulator, die Konsole bleibt sauber", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);

  await expect(projektName(page)).toHaveValue("Mein Programm");
  await expect(page.locator(".save-status")).toContainText("Gespeichert");

  await ausprobieren(page).click();
  await expect(page.locator(".sim-status")).toContainText("läuft");
  await page.getByRole("button", { name: /Stopp/ }).click();
  await expect(page.locator(".sim-status")).toContainText(/bereit|gestoppt/);

  expect(f.fehler).toEqual([]);
});

test("Projekte-Fenster: öffnen, Tabs, schließen mit Escape", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await expect(dialog.getByRole("tab", { name: "Meine Projekte" })).toHaveAttribute("aria-selected", "true");
  await dialog.getByRole("tab", { name: "Beispiele" }).click();
  await expect(dialog.locator(".lernreihe li")).toHaveCount(11);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(f.fehler).toEqual([]);
});
