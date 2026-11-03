// Phase 3 der Roadmap (Hardware-Übergabepaket): Der Gerätecheck fragt den angeschlossenen Calliope und
// kopiert einen Bericht, den man in eine Nachricht einfügen kann. Das Board ist hier die Nachbildung
// (?fakeboard, scripts/fakeboard.md); was die echte Firmware antwortet, zeigt erst der Hardwaretest
// (docs/HARDWARETEST.md).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { beobachteFehler, startApp } from "./helfer";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

async function startFakeboard(page: Page, szenario = ""): Promise<void> {
  await startApp(page, { query: `?fakeboard${szenario ? `=${szenario}` : ""}` });
  await page.waitForFunction(() => Boolean((window as unknown as { fakeboard?: unknown }).fakeboard));
}

/** Verbindet, überträgt und öffnet „Über Codelia“. */
async function verbundenImInfo(page: Page, szenario = ""): Promise<Locator> {
  await startFakeboard(page, szenario);
  await page.getByRole("button", { name: /Calliope verbinden/ }).click();
  await page.getByRole("button", { name: /^\s*Übertragen/ }).click();
  await expect(page.locator(".toast")).toContainText("Dein Programm läuft jetzt auf dem Calliope mini");
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  return page.getByRole("dialog", { name: /Über Codelia/ });
}

const calliopeListe = (dialog: Locator) => dialog.getByRole("list", { name: "Ergebnis der Calliope-Prüfung" });
const zeile = (liste: Locator, name: string) => liste.locator("li", { hasText: name });

test("Calliope prüfen: antwortet, main.py ist so lang wie übertragen, das Programm läuft danach wieder", async ({ page }) => {
  const f = beobachteFehler(page);
  const dialog = await verbundenImInfo(page);
  const bytes = await page.evaluate(() => new TextEncoder().encode((window as unknown as { fakeboard: { text(n: string): string } }).fakeboard.text("main.py")).length);

  await expect(calliopeListe(dialog)).toHaveCount(0); // erst nach dem Klick
  await dialog.getByRole("button", { name: "Calliope prüfen" }).click();
  const liste = calliopeListe(dialog);
  await expect(zeile(liste, "Calliope mini")).toContainText("antwortet");
  await expect(zeile(liste, "main.py")).toContainText(`${bytes} Bytes, gleich lang wie übertragen`);
  await expect(zeile(liste, "Dateigröße lesen")).toContainText("geht");
  await expect(zeile(liste, "Freier Speicher")).toContainText("KB");
  await expect(dialog.getByRole("status").filter({ hasText: "Calliope: Alles in Ordnung." })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Calliope noch einmal prüfen" })).toBeEnabled();

  // Nur gelesen, und danach läuft das Programm wieder, wie nach einer Übertragung.
  expect(await page.evaluate(() => (window as unknown as { fakeboard: { zustand: string } }).fakeboard.zustand)).toBe("programm");
  expect(f.fehler).toEqual([]);
});

test("Ohne Calliope gibt es den Knopf „Calliope prüfen“ nicht, und der Bericht sagt, dass nicht geprüft wurde", async ({ page }) => {
  await startFakeboard(page);
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
  await expect(dialog.getByRole("button", { name: "Calliope prüfen" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Bericht kopieren" })).toHaveCount(0); // erst nach einer Prüfung
  await dialog.getByRole("button", { name: "Gerät prüfen" }).click();
  await dialog.getByRole("button", { name: "Bericht kopieren" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Bericht kopiert." })).toBeVisible();
  const bericht = await page.evaluate(() => navigator.clipboard.readText());
  expect(bericht).toContain("Gerätecheck\n✓ Sichere Adresse (HTTPS): ja");
  expect(bericht).toContain("Calliope mini\n(nicht geprüft)");
  expect(bericht).toContain("Übertragungsprotokoll (0 Zeilen)\n(leer)");
});

test("Eine Firmware ohne os.size: Die Prüfung sagt es, vergleicht main.py aber über den Inhalt", async ({ page }) => {
  const dialog = await verbundenImInfo(page, "ohne-groesse");
  await dialog.getByRole("button", { name: "Calliope prüfen" }).click();
  const liste = calliopeListe(dialog);
  await expect(zeile(liste, "Dateigröße lesen")).toContainText("geht nicht");
  await expect(zeile(liste, "main.py")).toContainText("gleich lang wie übertragen");
  await expect(dialog.getByRole("status").filter({ hasText: "Calliope: Ein Punkt verdient einen Blick." })).toBeVisible();
  await zeile(liste, "Dateigröße lesen").getByRole("button").click();
  await expect(page.getByRole("note")).toContainText("os.size");
});

test("Der Calliope antwortet nicht: Die Prüfung sagt es mit einem Hinweis, statt zu hängen", async ({ page }) => {
  // Szenario „stumm“: Das Board verbindet, aber die REPL antwortet nicht (Firmware ohne REPL).
  await startFakeboard(page, "stumm");
  await page.getByRole("button", { name: /Calliope verbinden/ }).click();
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
  await dialog.getByRole("button", { name: "Calliope prüfen" }).click();
  await expect(calliopeListe(dialog).locator("li")).toHaveCount(1, { timeout: 15_000 });
  await expect(zeile(calliopeListe(dialog), "Calliope mini")).toContainText("antwortet nicht");
  await expect(dialog.getByRole("button", { name: "Calliope noch einmal prüfen" })).toBeEnabled();
});

test("Bericht kopieren: Gerätecheck, Probe und Protokoll — ohne Programm, ohne Suchteil der Adresse", async ({ page }) => {
  const dialog = await verbundenImInfo(page);
  await dialog.getByRole("button", { name: "Gerät prüfen" }).click();
  await dialog.getByRole("button", { name: "Calliope prüfen" }).click();
  await expect(calliopeListe(dialog).locator("li")).toHaveCount(4);
  await dialog.getByRole("button", { name: "Bericht kopieren" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Bericht kopiert." })).toBeVisible();

  const bericht = await page.evaluate(() => navigator.clipboard.readText());
  expect(bericht).toMatch(/^Codelia \d+\.\d+\.\d+ – Bericht vom Gerät\nZeit: \d{4}-\d\d-\d\d \d\d:\d\d\n/);
  expect(bericht).toMatch(/\nAdresse: http:\/\/localhost:\d+\/\n/);
  expect(bericht).not.toContain("fakeboard=");
  expect(bericht).toContain("\nBrowser: Mozilla/5.0");
  expect(bericht).toMatch(/\nBildschirm: \d+×\d+, Faktor [\d.]+\n/);
  expect(bericht).toContain("\nGerätecheck\n✓ Sichere Adresse (HTTPS): ja\n");
  expect(bericht).toMatch(/\nCalliope mini\nStand: hat geantwortet\n✓ firmware: .*MicroPython/);
  expect(bericht).toMatch(/\nZuletzt übertragen: main\.py \d+ Bytes\n/);
  expect(bericht).toMatch(/\n✓ main\.py: \d+ Bytes, gleich lang wie übertragen\n/);
  expect(bericht).toMatch(/\nÜbertragungsprotokoll \(\d+ Zeilen\)\n\d\d:\d\d:\d\d\.\d{3} /);
  expect(bericht).toContain("über die REPL übertragen");
  expect(bericht).toContain("Probe fertig");
  // Kein Programm, kein Projektname.
  expect(bericht).not.toContain("display.scroll");
  expect(bericht).not.toContain("calliopemini");
  expect(bericht).not.toMatch(/Mein Programm/);
});

test("Bericht kopieren: Verweigert der Browser das Kopieren, steht der Text zum Markieren da", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("nicht erlaubt")) }, configurable: true });
    document.execCommand = () => false;
  });
  await startApp(page);
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
  await dialog.getByRole("button", { name: "Gerät prüfen" }).click();
  await dialog.getByRole("button", { name: "Bericht kopieren" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Kopieren ging nicht" })).toBeVisible();
  const feld = dialog.getByRole("textbox", { name: "Bericht" });
  await expect(feld).toHaveValue(/Gerätecheck\n✓ Sichere Adresse \(HTTPS\): ja/);
  await expect(feld).toHaveAttribute("readonly", "");
});
