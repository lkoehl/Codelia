import { expect, test } from "@playwright/test";
import { ausprobieren, beobachteFehler, blockAnzahl, lernreiheOeffnen, projektName, startApp, variablen } from "./helfer";

const TITEL = [
  "Hallo Calliope", "Das Herz blinkt", "Tasten A und B", "Zähler", "Würfel", "Nachtlicht",
  "Countdown", "Text und Zahl", "Orakel", "Funk-Nachrichten", "Eigene Funktion",
];

test.describe("Lernreihe: jedes Programm öffnet, zeigt seine Aufgabe und läuft ohne Fehler", () => {
  for (const [index, titel] of TITEL.entries()) {
    const nummer = index + 1;
    test(`${nummer}. ${titel}`, async ({ page }) => {
      const f = beobachteFehler(page);
      await startApp(page);
      await lernreiheOeffnen(page, nummer);

      await expect(projektName(page)).toHaveValue(`${nummer}. ${titel}`);
      const karte = page.getByRole("region", { name: `Aufgabe: ${nummer}. ${titel}` });
      await expect(karte).toBeVisible();
      await expect(karte).toContainText("Ziel:");
      expect(await blockAnzahl(page)).toBeGreaterThan(1);

      await ausprobieren(page).click();
      await expect(page.locator(".sim-status")).toContainText(/läuft|Programm zu Ende/);
      // Kein Programm der Reihe darf im Simulator mit einem Fehler stehen bleiben.
      await page.waitForTimeout(1500);
      await expect(page.locator(".sim-status-fehler")).toHaveCount(0);
      expect(f.fehler).toEqual([]);
    });
  }
});

test("4. Zähler: Taste A zählt, die Variablenleiste folgt", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 4);
  await ausprobieren(page).click();
  await expect.poll(() => variablen(page)).toEqual(["Punkte: 0"]);
  const tasteA = page.getByRole("button", { name: /Taste A/ });
  // Das Programm fragt die Taste alle 30 ms ab; „wurde gedrückt“ zählt wie am Board nur einmal je Abfrage.
  for (let i = 1; i <= 3; i++) {
    await tasteA.click();
    await expect.poll(() => variablen(page), { timeout: 15_000 }).toEqual([`Punkte: ${i}`]);
  }
});

test("8. Text und Zahl: drei Variablen mit Typ und Wert", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 8);
  await ausprobieren(page).click();
  await expect.poll(async () => (await variablen(page)).sort()).toEqual(["Alter: 14", "Eingabe: „41“", "Name: „Mia“"]);
});

test("11. Eigene Funktion: Definition und drei Aufrufe liegen im Arbeitsraum", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 11);
  const zaehlung = await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { getBlocksByType(t: string, o: boolean): unknown[] } } }).__codelia.workspace;
    return { def: ws.getBlocksByType("procedures_defnoreturn", false).length, aufrufe: ws.getBlocksByType("procedures_callnoreturn", false).length };
  });
  expect(zaehlung).toEqual({ def: 1, aufrufe: 3 });
});

test("Ein begonnenes Programm wird beim erneuten Öffnen fortgesetzt, nicht doppelt angelegt", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 2);
  await lernreiheOeffnen(page, 2);
  await expect(page.locator(".toast")).toContainText("Du arbeitest schon an dieser Aufgabe");
  const projekte = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("codelia.projekt.")).length);
  expect(projekte).toBe(2); // das Standardprogramm und „2. Das Herz blinkt“
});
