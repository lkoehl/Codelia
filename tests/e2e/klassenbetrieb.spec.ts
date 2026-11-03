// Phase 2 der Roadmap: Daten und Klassenbetrieb. Was beim Wiederherstellen, beim Öffnen von Aufgaben und auf gemeinsam
// benutzten Geräten schiefgehen konnte, ohne dass jemand es merkte. Die Dateien liegen in tests/fixtures (README dort).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beobachteFehler, erwarteHinweis, lernreiheOeffnen, merkeHinweise, projekteOeffnen, projektName, startApp, zustand } from "./helfer";

const FIXTURES = fileURLToPath(new URL("../fixtures/", import.meta.url));
const datei = (pfad: string) => ({ name: pfad.split("/").pop()!, mimeType: "application/json", buffer: readFileSync(FIXTURES + pfad) });

/** Der versteckte Dateiauswahl-Knopf für Sicherungen (der andere nimmt einzelne Projekte und Aufgaben). */
const sicherungsFeld = (dialog: Locator) => dialog.locator('input[type="file"][accept*="sammlung"]');
const dateiFeld = (dialog: Locator) => dialog.locator('input[type="file"]').first();

async function sicherungWiederherstellen(page: Page, pfad: string): Promise<void> {
  const dialog = await projekteOeffnen(page);
  await sicherungsFeld(dialog).setInputFiles(datei(pfad));
}

test("Sicherung mit einem beschädigten Projekt: Rückfrage nennt es, die übrigen lassen sich wiederherstellen", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const vorher = (await zustand(page)).projekte;
  await sicherungWiederherstellen(page, "sammlungen/ein-kaputtes-projekt.codelia-sammlung.json");
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("ist ein Projekt beschädigt");
  await expect(frage).toContainText("Blockliste ist beschädigt");
  await expect(frage.getByRole("button", { name: /^Die übrigen 2 wiederherstellen$/ })).toBeFocused();
  await frage.getByRole("button", { name: /^Die übrigen 2 wiederherstellen$/ }).click();
  await erwarteHinweis(hinweise, "2 Projekte wurden wiederhergestellt");
  await erwarteHinweis(hinweise, "1 beschädigt und übersprungen");
  expect((await zustand(page)).projekte).toBe(vorher + 2);
  expect(f.fehler).toEqual([]);
});

test("Sicherung mit Blöcken aus einer neueren Fassung: ohne diese Blöcke wiederherstellen", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const vorher = (await zustand(page)).projekte;
  await sicherungWiederherstellen(page, "sammlungen/unbekannter-block-in-einem-projekt.codelia-sammlung.json");
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("Blöcke, die diese Fassung von Codelia nicht kennt");
  await frage.getByRole("button", { name: "Ohne diese Blöcke wiederherstellen" }).click();
  await erwarteHinweis(hinweise, "wiederhergestellt");
  expect((await zustand(page)).projekte).toBeGreaterThan(vorher);
});

test("Dieselbe Sicherung zweimal: Beim zweiten Mal ist alles schon da, nichts wird doppelt angelegt", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await sicherungWiederherstellen(page, "sammlungen/klasse-25.codelia-sammlung.json");
  await erwarteHinweis(hinweise, "Projekte wurden wiederhergestellt");
  const nachErstem = (await zustand(page)).projekte;
  expect(nachErstem).toBeGreaterThan(50);
  await page.waitForTimeout(300);
  await sicherungWiederherstellen(page, "sammlungen/klasse-25.codelia-sammlung.json");
  await erwarteHinweis(hinweise, "sind schon da, nichts wurde doppelt angelegt");
  expect((await zustand(page)).projekte).toBe(nachErstem);
});

test("Sicherung als einzelnes Projekt geöffnet: Die Meldung sagt, was zu tun ist", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dateiFeld(dialog).setInputFiles(datei("projekte/sammlung-als-einzelprojekt.codelia.json"));
  await erwarteHinweis(hinweise, "Sicherung wiederherstellen");
});

test("Beschädigte Aufgabe in einem gesicherten Projekt: Das Projekt öffnet, und die App sagt, dass die Aufgabe fehlt", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dateiFeld(dialog).setInputFiles(datei("projekte/aufgabe-start-fehlt.codelia.json"));
  await erwarteHinweis(hinweise, "Aufgabe in diesem Projekt konnte nicht gelesen werden");
  await expect(page.getByRole("region", { name: /^Aufgabe:/ })).toHaveCount(0);
});

test("Zwei Aufgaben mit derselben Kennung: Die App fragt, welche Fassung gemeint ist", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dateiFeld(dialog).setInputFiles(datei("aufgaben/gleiche-kennung-a.codelia-aufgabe.json"));
  await expect(projektName(page)).toHaveValue("Würfel (Fassung 1)");

  // Die zweite Datei: Dasselbe Wiederöffnen der ersten ist still, eine andere Fassung fragt.
  const nochmal = await projekteOeffnen(page);
  await dateiFeld(nochmal).setInputFiles(datei("aufgaben/gleiche-kennung-b.codelia-aufgabe.json"));
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("gibt es schon in einer anderen Fassung");
  await expect(frage.getByRole("button", { name: "Neue Fassung öffnen" })).toBeFocused();
  await frage.getByRole("button", { name: "Mit meinem Stand weitermachen" }).click();
  await erwarteHinweis(hinweise, "Du arbeitest schon an dieser Aufgabe");
  await expect(projektName(page)).toHaveValue("Würfel (Fassung 1)");

  const drittes = await projekteOeffnen(page);
  await dateiFeld(drittes).setInputFiles(datei("aufgaben/gleiche-kennung-b.codelia-aufgabe.json"));
  await page.getByRole("alertdialog").getByRole("button", { name: "Neue Fassung öffnen" }).click();
  await expect(projektName(page)).toHaveValue("Würfel (Fassung 2)");

  // Jetzt hat jede Fassung ihr Projekt: Wiederöffnen fragt nicht mehr.
  const viertes = await projekteOeffnen(page);
  await dateiFeld(viertes).setInputFiles(datei("aufgaben/gleiche-kennung-a.codelia-aufgabe.json"));
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(projektName(page)).toHaveValue("Würfel (Fassung 1)");
});

test("Aufgabe ohne Kennung: Dieselbe Datei zweimal geöffnet ist dieselbe Aufgabe", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const anzahl = async () => (await zustand(page)).projekte;
  const start = await anzahl();
  const dialog = await projekteOeffnen(page);
  await dateiFeld(dialog).setInputFiles(datei("aufgaben/gueltig-ohne-kennung.codelia-aufgabe.json"));
  await expect(page.getByRole("region", { name: /^Aufgabe:/ })).toBeVisible();
  const nachErstem = await anzahl();
  expect(nachErstem).toBe(start + 1);
  const nochmal = await projekteOeffnen(page);
  await dateiFeld(nochmal).setInputFiles(datei("aufgaben/gueltig-ohne-kennung.codelia-aufgabe.json"));
  await erwarteHinweis(hinweise, "Du arbeitest schon an dieser Aufgabe");
  expect(await anzahl()).toBe(nachErstem);
});

test("Gemeinsam benutztes Gerät: Mit anderem Kürzel öffnet sich ein eigenes Projekt, nicht das eines anderen Kindes", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const kuerzel = async (wert: string) => {
    const dialog = await projekteOeffnen(page);
    await dialog.locator(".projekt-kuerzel input").fill(wert);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  };
  await kuerzel("MIA");
  await lernreiheOeffnen(page, 1);
  const mias = (await zustand(page)).projektId;

  await kuerzel("LEO");
  await lernreiheOeffnen(page, 1);
  const leos = (await zustand(page)).projektId;
  expect(leos, "LEO bekam das Projekt von MIA").not.toBe(mias);

  // Und jede findet ihres wieder.
  await kuerzel("MIA");
  await lernreiheOeffnen(page, 1);
  await erwarteHinweis(hinweise, "Du arbeitest schon an dieser Aufgabe");
  expect((await zustand(page)).projektId).toBe(mias);
});

test("Lernreihe nach einem Update: Der Aufgabentext folgt der App, das Programm des Kindes bleibt", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await lernreiheOeffnen(page, 1);
  const id = (await zustand(page)).projektId;
  // Ein „altes“ Projekt: andere Prüfsumme und anderer Text, wie nach dem Update der App.
  await page.evaluate((projektId) => {
    const schluessel = `codelia.projekt.${projektId}`;
    const projekt = JSON.parse(localStorage.getItem(schluessel) as string);
    projekt.aufgabe.fassung = "alt";
    projekt.aufgabe.schritte = ["Ein alter Schritt, den es nicht mehr gibt."];
    localStorage.setItem(schluessel, JSON.stringify(projekt));
  }, id);
  await page.reload();
  await page.getByLabel("Projektname").waitFor();
  // Ein schon bekanntes Projekt öffnet mit eingeklappter Karte.
  await page.getByRole("button", { name: "Aufgabe lesen" }).click();
  await expect(page.getByRole("region", { name: /^Aufgabe:/ })).toContainText("Ein alter Schritt");

  await lernreiheOeffnen(page, 1);
  await erwarteHinweis(hinweise, "Aufgabentext ist auf dem neuesten Stand");
  const karte = page.getByRole("region", { name: /^Aufgabe:/ });
  if (await page.getByRole("button", { name: "Aufgabe lesen" }).isVisible()) await page.getByRole("button", { name: "Aufgabe lesen" }).click();
  await expect(karte).not.toContainText("Ein alter Schritt");
  await expect(karte).toContainText("Klicke auf „Ausprobieren“");
  expect((await zustand(page)).projektId).toBe(id);
});
