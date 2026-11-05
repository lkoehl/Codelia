// Die Übertragung an den Calliope ohne Calliope: `?fakeboard` ersetzt das USB-Gerät durch die Nachbildung aus
// src/device/fakeBoard.ts (nur im Testbau und in der Entwicklung; der normale Bau enthält sie nicht).
// Szenarien und was sie nachbilden: scripts/fakeboard.md. Die Prüfung der Übertragung selbst steht in
// scripts/boardcheck.mjs; hier geht es um die Oberfläche darüber.
import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, setzeAnzeigetext, startApp } from "./helfer";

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

test("Hängt der USB-Zugriff, nennt die Meldung ein Symbol, das es auf dem Bildschirm gibt", async ({ page }) => {
  await startFakeboard(page, "haengt=3");
  await verbinden(page).click();
  await uebertragen(page).click();
  const toast = page.locator(".toast");
  await expect(toast).toContainText("Der Calliope mini hat nicht geantwortet", { timeout: 15_000 });
  // Der Name steht in der Meldung in „…“; wer ihn liest, muss ein Symbol mit genau diesem Namen finden.
  const name = (await toast.innerText()).match(/klicke auf „([^“]+)“/)?.[1];
  expect(name, "die Meldung nennt ein Symbol").toBeTruthy();
  await expect(page.getByRole("button", { name: name!, exact: true })).toBeVisible();
});

test("Doppelklick auf „Übertragen“: eine Übertragung, und zu keiner Zeit eine Meldung „beschäftigt“", async ({ page }) => {
  const f = beobachteFehler(page);
  await startFakeboard(page);
  // Jede Meldung merken, die je erschien: Ein späterer Erfolg überschreibt die Meldung im einzigen Platz, ohne sie zu widerlegen.
  await page.evaluate(() => {
    const gesehen: string[] = [];
    (window as unknown as { toastTexte: string[] }).toastTexte = gesehen;
    new MutationObserver(() => {
      const text = document.querySelector(".toast")?.textContent;
      if (text && gesehen.at(-1) !== text) gesehen.push(text);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await verbinden(page).click();
  // Beide Klicks im selben Augenblick, noch bevor die Oberfläche den Knopf sperren kann (ein Doppelklick mit der Maus ist langsamer).
  await uebertragen(page).evaluate((knopf: HTMLElement) => { knopf.click(); knopf.click(); });
  await expect(page.locator(".toast")).toContainText("Dein Programm läuft jetzt auf dem Calliope mini");
  await page.waitForTimeout(300);
  const gesehen = await page.evaluate(() => (window as unknown as { toastTexte: string[] }).toastTexte);
  expect(gesehen.join(" | ")).not.toContain("beschäftigt");
  expect(await board(page, (b) => b.flashAufrufe)).toBe(0);
  expect(f.fehler).toEqual([]);
});

test("Nach einer Übertragung geht die nächste: Die Sperre gegen den Doppelklick löst sich wieder", async ({ page }) => {
  const f = beobachteFehler(page);
  await startFakeboard(page);
  await verbinden(page).click();
  await uebertragen(page).click();
  await expect(page.locator(".toast")).toContainText("Dein Programm läuft jetzt auf dem Calliope mini");
  expect(await board(page, (b) => b.text("main.py"))).toContain("Hallo!");
  // Einen anderen Text einsetzen: Nur eine zweite, wirkliche Übertragung bringt ihn auf das Board.
  await setzeAnzeigetext(page, "Zweites Mal");
  await expect(uebertragen(page)).toBeEnabled();
  await uebertragen(page).click();
  await expect.poll(() => board(page, (b) => b.text("main.py"))).toContain("Zweites Mal");
  expect(f.fehler).toEqual([]);
});
