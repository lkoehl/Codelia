import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { beobachteFehler, projekteOeffnen, startApp } from "./helfer";

/** Die Lehrkraft macht aus dem offenen Programm eine Aufgabe und gibt die Datei zurück. */
async function aufgabeErstellen(page: Page, eingabe: { titel: string; schritte: string[]; abwaehlen: string[] }): Promise<string> {
  const dialog = await projekteOeffnen(page);
  await dialog.locator("summary", { hasText: "Für Lehrkräfte" }).click();
  await dialog.getByRole("button", { name: /Als Aufgabe für die Klasse speichern/ }).click();
  const aufgabe = page.getByRole("dialog", { name: /Aufgabe für die Klasse/ });
  await aufgabe.getByLabel("Titel").fill(eingabe.titel);
  await aufgabe.getByLabel(/^Schritte/).fill(eingabe.schritte.join("\n"));
  for (const name of eingabe.abwaehlen) await aufgabe.getByRole("checkbox", { name, exact: true }).uncheck();
  const download = page.waitForEvent("download");
  await aufgabe.getByRole("button", { name: "Aufgabendatei speichern" }).click();
  const datei = await (await download).path();
  return readFileSync(datei, "utf8");
}

test("Lehrkraft erstellt eine Aufgabe, Schüler öffnet sie: Karte, eingeschränkter Werkzeugkasten, Zurücksetzen", async ({ page, browser }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const inhalt = await aufgabeErstellen(page, {
    titel: "Erste Schritte",
    schritte: ["Ändere den Text.", "Zeige ein Bild dazu."],
    abwaehlen: ["Sensoren", "Logik", "Mathematik", "Text", "LEDs", "Listen", "Funk", "Ton", "Pins", "Erweiterungen", "Funktionen"],
  });
  const aufgabe = JSON.parse(inhalt);
  expect(aufgabe).toMatchObject({ typ: "codelia-aufgabe", formatVersion: 1, titel: "Erste Schritte", schritte: ["Ändere den Text.", "Zeige ein Bild dazu."] });
  expect(aufgabe.kategorien).toEqual(["Anzeige", "Kontrolle", "Variablen"]);
  expect(f.fehler).toEqual([]);

  // Ein anderer Schüler-Browser (leerer Speicher) öffnet die Datei.
  const schueler = await browser.newContext();
  const seite = await schueler.newPage();
  const f2 = beobachteFehler(seite);
  await startApp(seite);
  const dialog = await projekteOeffnen(seite);
  await dialog.locator('input[type="file"]').first().setInputFiles({ name: "erste.codelia-aufgabe.json", mimeType: "application/json", buffer: Buffer.from(inhalt) });
  const karte = seite.getByRole("region", { name: "Aufgabe: Erste Schritte" });
  await expect(karte).toContainText("Zeige ein Bild dazu.");
  await expect(seite.locator(".blocklyTreeLabel")).toHaveText(["Anzeige", "Kontrolle", "Variablen"]);
  await expect(seite.getByLabel(/^Stufe/)).toBeDisabled();

  // Eigene Änderung, dann zurücksetzen.
  const vorher = await seite.evaluate(() => (window as unknown as { __codelia: { workspace: { getAllBlocks(g: boolean): unknown[] } } }).__codelia.workspace.getAllBlocks(false).length);
  await seite.evaluate(() => (window as unknown as { __codelia: { workspace: { newBlock(t: string): unknown } } }).__codelia.workspace.newBlock("codelia_display_clear"));
  await karte.getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  const frage = seite.getByRole("alertdialog", { name: /zurücksetzen/ });
  await expect(frage).toBeVisible();
  await frage.getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  await expect.poll(() => seite.evaluate(() => (window as unknown as { __codelia: { workspace: { getAllBlocks(g: boolean): unknown[] } } }).__codelia.workspace.getAllBlocks(false).length)).toBe(vorher);

  // Dieselbe Datei noch einmal: kein zweites Projekt.
  const dialog2 = await projekteOeffnen(seite);
  await dialog2.locator('input[type="file"]').first().setInputFiles({ name: "erste.codelia-aufgabe.json", mimeType: "application/json", buffer: Buffer.from(inhalt) });
  await expect(seite.locator(".toast")).toContainText("Du arbeitest schon an dieser Aufgabe");
  expect(f2.fehler).toEqual([]);
  await schueler.close();
});

test("?aufgabe= lädt eine Aufgabe von derselben Adresse; fremde Adressen werden abgelehnt", async ({ page }) => {
  const aufgabe = {
    typ: "codelia-aufgabe", formatVersion: 1, id: "link-1", titel: "Per Link", schritte: ["Schritt eins"],
    workspace: { blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", x: 20, y: 20 }] } },
  };
  await page.route("**/aufgaben/link.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(aufgabe) }));
  const f = beobachteFehler(page);
  await startApp(page, { query: "?aufgabe=aufgaben/link.json" });
  await expect(page.getByRole("region", { name: "Aufgabe: Per Link" })).toBeVisible();
  expect(page.url()).not.toContain("aufgabe=");
  expect(f.fehler).toEqual([]);

  const fremd = await page.context().newPage();
  await startApp(fremd, { query: "?aufgabe=https://example.org/x.json" });
  await expect(fremd.locator(".toast")).toContainText("nur von dieser Seite");
  await expect(fremd.getByRole("region", { name: /Aufgabe:/ })).toHaveCount(0);
});

/** Eine Aufgabe zum Ausliefern unter ?aufgabe=…; die Bytes bestimmt der Test, damit auch falsch kodierte Dateien ankommen. */
const linkAufgabe = (schritt: string) => ({
  typ: "codelia-aufgabe", formatVersion: 1, id: "link-kodierung", titel: "Per Link", schritte: [schritt],
  workspace: { blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", x: 20, y: 20 }] } },
});

test("?aufgabe=: Das Zeichen U+FFFD in einem Schritt ist gültiges UTF-8 und die Aufgabe öffnet", async ({ page }) => {
  // JSON.stringify schreibt es unmaskiert (Bytes EF BF BD): Die Datei ist in Ordnung und darf nicht als „nicht UTF-8“ gelten.
  const schritt = "Wähle das Zeichen \uFFFD aus.";
  const koerper = Buffer.from(JSON.stringify(linkAufgabe(schritt)), "utf8");
  expect(koerper.includes(Buffer.from([0xef, 0xbf, 0xbd]))).toBe(true);
  await page.route("**/aufgaben/ersatzzeichen.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: koerper }));
  const f = beobachteFehler(page);
  await startApp(page, { query: "?aufgabe=aufgaben/ersatzzeichen.json" });
  await expect(page.getByRole("region", { name: "Aufgabe: Per Link" })).toContainText(schritt);
  expect(f.fehler).toEqual([]);
});

test("?aufgabe=: Eine Aufgabe in Latin-1 („ANSI“) zeigt die UTF-8-Meldung und öffnet nichts", async ({ page }) => {
  // Das „ä“ ist als Byte E4 gespeichert, kein gültiges UTF-8: Ohne die Prüfung öffnete die Aufgabe mit zerstörten Umlauten.
  const koerper = Buffer.from(JSON.stringify(linkAufgabe("Wähle den Zähler.")), "latin1");
  await page.route("**/aufgaben/latin1.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: koerper }));
  const f = beobachteFehler(page);
  await startApp(page, { query: "?aufgabe=aufgaben/latin1.json" });
  await expect(page.locator(".toast")).toContainText("nicht als UTF-8 gespeichert");
  await expect(page.getByRole("region", { name: /Aufgabe:/ })).toHaveCount(0);
  expect(f.fehler).toEqual([]);
});

test("Eine kaputte Aufgabendatei bringt eine verständliche Meldung und ändert nichts", async ({ page }) => {
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dialog.locator('input[type="file"]').first().setInputFiles({ name: "kaputt.codelia-aufgabe.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ typ: "codelia-aufgabe", formatVersion: 1, titel: "", schritte: [] })) });
  await expect(page.locator(".toast")).toContainText("keinen Titel");
  await expect(page.getByRole("region", { name: /Aufgabe:/ })).toHaveCount(0);
});
