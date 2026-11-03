// Die Übertragung an den Calliope ohne Calliope: `?fakeboard` ersetzt das USB-Gerät durch die Nachbildung aus
// src/device/fakeBoard.ts (nur im Testbau und in der Entwicklung; der normale Bau enthält sie nicht).
// Szenarien und was sie nachbilden: scripts/fakeboard.md. Die Prüfung der Übertragung selbst steht in
// scripts/boardcheck.mjs; hier geht es um die Oberfläche darüber.
import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, startApp } from "./helfer";

interface Fakeboard {
  text(datei: string): string;
  dateiNamen(): string[];
  flashAufrufe: number;
}
const board = <T,>(page: Page, f: (b: Fakeboard) => T) =>
  page.evaluate(`(${f.toString()})(window.fakeboard)`) as Promise<T>;

/** Öffnet die App mit dem Fakeboard. Die Nachbildung wird nachgeladen: Erst wenn sie da ist, tut „Calliope verbinden“ etwas. */
async function startFakeboard(page: Page, szenario = ""): Promise<void> {
  await startApp(page, { query: `?fakeboard${szenario ? `=${szenario}` : ""}` });
  await page.waitForFunction(() => Boolean((window as unknown as { fakeboard?: unknown }).fakeboard));
}

const verbinden = (page: Page) => page.getByRole("button", { name: /Calliope verbinden/ });
const uebertragen = (page: Page) => page.getByRole("button", { name: /^\s*Übertragen/ });

test("Verbinden und Übertragen: Das Programm liegt danach als main.py auf dem Board", async ({ page }) => {
  const f = beobachteFehler(page);
  await startFakeboard(page);
  await verbinden(page).click();
  await uebertragen(page).click();
  await expect(page.locator(".toast")).toContainText("Dein Programm läuft jetzt auf dem Calliope mini");
  const main = await board(page, (b) => b.text("main.py"));
  expect(main).toContain("from calliopemini import *");
  expect(main).toContain("display.scroll");
  expect(f.fehler).toEqual([]);
});

test("Fremde Firmware: Die erste Übertragung schreibt die ganze Firmware und sagt es", async ({ page }) => {
  await startFakeboard(page, "fremd");
  await verbinden(page).click();
  await uebertragen(page).click();
  await expect(page.locator(".toast")).toContainText("Beim ersten Mal wird die Firmware mit geschrieben", { timeout: 30_000 });
  expect(await board(page, (b) => b.flashAufrufe)).toBe(1);
  expect(await board(page, (b) => b.dateiNamen())).toContain("main.py");
});

test("Stürzt das Programm auf dem Calliope ab, steht die Meldung auf Deutsch da, die Originalmeldung hinter dem i", async ({ page }) => {
  await startFakeboard(page, "absturz");
  await verbinden(page).click();
  await uebertragen(page).click();
  const banner = page.locator(".save-recovery", { hasText: "Fehler auf dem Calliope" });
  await expect(banner).toBeVisible({ timeout: 30_000 });
  await expect(banner).toContainText("ist dem Calliope unbekannt");
  await banner.getByRole("button", { name: /Mehr Infos/ }).click();
  await expect(page.getByRole("note")).toContainText("NameError");
  await banner.getByRole("button", { name: "Schließen" }).click();
  await expect(banner).toBeHidden();
});

test("Kein USB-Zugriff: Verbinden scheitert mit einem verständlichen Hinweis", async ({ page }) => {
  await startFakeboard(page, "kein-usb");
  await verbinden(page).click();
  await expect(page.locator(".toast")).toContainText("Ein anderes Programm benutzt den Calliope mini");
  await expect(uebertragen(page)).toHaveCount(0);
});
