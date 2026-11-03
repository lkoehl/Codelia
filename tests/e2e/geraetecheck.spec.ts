import { expect, test } from "@playwright/test";
import { beobachteFehler, startApp } from "./helfer";

test("Gerätecheck: Ein Klick zeigt, was dieses Gerät kann", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
  await expect(dialog.getByRole("list", { name: "Ergebnis des Gerätechecks" })).toHaveCount(0); // erst nach dem Klick
  await dialog.getByRole("button", { name: "Gerät prüfen" }).click();

  const liste = dialog.getByRole("list", { name: "Ergebnis des Gerätechecks" });
  const zeile = (name: string) => liste.locator("li", { hasText: name });
  await expect(liste.locator("li")).toHaveCount(9);
  // Chrome auf localhost ist ein sicherer Kontext mit USB, Speicher und Sperren.
  await expect(zeile("Sichere Adresse")).toContainText("ja");
  await expect(zeile("USB-Übertragung")).toContainText("geht");
  await expect(zeile("Projekte speichern")).toContainText("geht");
  await expect(zeile("Mehrere Fenster")).toContainText("geschützt");
  await expect(zeile("Freier Speicher")).toContainText("frei");
  // Wer nicht alles hat, bekommt hinter dem i-Zeichen einen Hinweis; der Fazit-Satz zählt sie.
  await expect(dialog.locator(".geraetecheck-fazit")).toHaveText(/Alles in Ordnung|verdient? einen Blick|verdienen einen Blick/);
  await dialog.getByRole("button", { name: "Noch einmal prüfen" }).click();
  await expect(liste.locator("li")).toHaveCount(9);
  expect(f.fehler).toEqual([]);
});

test("Gerätecheck: Ohne USB-Unterstützung (wie in Safari) steht der Weg über die .hex-Datei da", async ({ page }) => {
  // Der Browser meldet kein WebUSB und keinen Ordnerdialog, genau wie Safari oder Firefox.
  await page.addInitScript(() => {
    delete (Navigator.prototype as unknown as Record<string, unknown>).usb;
    delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
  });
  await startApp(page);
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
  await dialog.getByRole("button", { name: "Gerät prüfen" }).click();
  const liste = dialog.getByRole("list", { name: "Ergebnis des Gerätechecks" });
  await expect(liste.locator("li", { hasText: "USB-Übertragung" })).toContainText("nur .hex-Datei");
  await expect(liste.locator("li", { hasText: "Ordner" })).toContainText("nicht möglich");
  await liste.locator("li", { hasText: "USB-Übertragung" }).getByRole("button", { name: /Mehr Infos/ }).click();
  await expect(page.getByRole("note")).toContainText("Laufwerk „MINI“");
});
