// Die Wege rund um Aufgaben, Dateiimport und Sicherungen, die sonst nur nebenbei geprüft sind: was in der Aufgabendatei
// der Lehrkraft steht, was „Ohne diese Blöcke …“ beim Import anlegt, was die Rückfrage bei einer Sicherung bewirkt und
// wie sich eine veränderte Aufgabe oder das Zurücksetzen auf Speicher und Stufe auswirken. Die Tests halten fest, was
// beim Umbau von App.tsx in eigene Hooks (Aufgabenablauf, Import) erhalten bleiben muss.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  beobachteFehler, erwarteHinweis, imSpeicher, lernreiheOeffnen, merkeHinweise, projekteOeffnen, projektName, setzeAnzeigetext,
  startApp, zustand,
} from "./helfer";

const FIXTURES = fileURLToPath(new URL("../fixtures/", import.meta.url));
const fixture = (pfad: string) => ({ name: pfad.split("/").pop()!, mimeType: "application/json", buffer: readFileSync(FIXTURES + pfad) });

const STARTBLOCK = { type: "codelia_on_start", id: "start-x", x: 40, y: 40 };
const arbeitsraum = (...bloecke: object[]) => ({ blocks: { languageVersion: 0, blocks: bloecke } });
const einzelFeld = (dialog: Locator) => dialog.locator('input[type="file"]').first();
const sicherungsFeld = (dialog: Locator) => dialog.locator('input[type="file"][accept*="sammlung"]');

/** Der Block „zeige Text“ mit einem festen Text, damit ein Programm an seinem Text erkennbar ist. */
const zeigeText = (text: string) => ({
  type: "codelia_display_text", id: "zeige-x",
  inputs: { TEXT: { shadow: { type: "text", id: "zeige-x-text", fields: { TEXT: text } } } },
});

/** Die Lehrkraft macht aus dem offenen Programm eine Aufgabe, nur die genannten Bereiche bleiben erlaubt; die Datei kommt zurück. */
async function aufgabeErstellen(page: Page, erlaubt: string[]): Promise<Record<string, unknown>> {
  const alle = ["Anzeige", "Kontrolle", "Variablen", "Sensoren", "Logik", "Mathematik", "Text", "LEDs", "Listen", "Funk", "Ton", "Pins", "Erweiterungen", "Funktionen"];
  const dialog = await projekteOeffnen(page);
  await dialog.locator("summary", { hasText: "Für Lehrkräfte" }).click();
  await dialog.getByRole("button", { name: /Als Aufgabe für die Klasse speichern/ }).click();
  const aufgabe = page.getByRole("dialog", { name: /Aufgabe für die Klasse/ });
  await aufgabe.getByLabel("Titel").fill("Bereiche");
  await aufgabe.getByLabel(/^Schritte/).fill("Ein Schritt.");
  for (const name of alle.filter((n) => !erlaubt.includes(n))) await aufgabe.getByRole("checkbox", { name, exact: true }).uncheck();
  const download = page.waitForEvent("download");
  await aufgabe.getByRole("button", { name: "Aufgabendatei speichern" }).click();
  return JSON.parse(readFileSync(await (await download).path(), "utf8")) as Record<string, unknown>;
}

test("Aufgabendatei der Lehrkraft: freigegebene Bereiche werden für die Klasse eingeschaltet, die schon eingeschalteten und die Erweiterungen bleiben", async ({ page }) => {
  const f = beobachteFehler(page);
  const projekt = {
    id: "lehrkraft", name: "Vorlage", formatVersion: 4, geaendertAm: "2026-11-01T10:00:00.000Z", rev: 1,
    workspace: arbeitsraum(STARTBLOCK), erweiterungen: ["co2"], zusatzbereiche: ["pins"],
  };
  await startApp(page, { speicher: { "codelia.projekt.lehrkraft": JSON.stringify(projekt), "codelia.aktuell": "lehrkraft" } });
  await expect(projektName(page)).toHaveValue("Vorlage");

  // „Funk“ ist freigegeben, aber in diesem Programm nicht eingeschaltet: Ohne die Ergänzung fehlte der Bereich der Klasse.
  const datei = await aufgabeErstellen(page, ["Anzeige", "Kontrolle", "Variablen", "Funk"]);
  expect(datei.kategorien).toEqual(["Anzeige", "Kontrolle", "Variablen", "Funk"]);
  expect([...(datei.zusatzbereiche as string[])].sort()).toEqual(["funk", "pins"]);
  expect(datei.erweiterungen).toEqual(["co2"]);
  expect(f.fehler).toEqual([]);
});

test("Projektdatei mit unbekannten Blöcken: „Ohne diese Blöcke als Kopie öffnen“ legt „(gekürzt)“ mit neuer Kennung an", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const eigene = (await zustand(page)).projektId;
  const projekt = {
    id: "datei-fremd", name: "Fremdes Projekt", formatVersion: 4, geaendertAm: "2026-11-01T10:00:00.000Z",
    workspace: arbeitsraum({ ...STARTBLOCK, next: { block: { type: "codelia_gibt_es_nicht", id: "unbekannt-1" } } }),
  };
  const dialog = await projekteOeffnen(page);
  await einzelFeld(dialog).setInputFiles({ name: "fremd.codelia.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(projekt)) });
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("Ein Block fehlt in dieser Version");
  // Bis zur Antwort ändert sich nichts.
  expect((await zustand(page)).projektId).toBe(eigene);
  await frage.getByRole("button", { name: "Ohne diese Blöcke als Kopie öffnen" }).click();

  await expect(projektName(page)).toHaveValue("Fremdes Projekt (gekürzt)");
  const neu = await zustand(page);
  expect(neu.projektId).not.toBe("datei-fremd");
  expect(neu.projektId).not.toBe(eigene);
  expect(neu.projekte).toBe(2);
  await expect(dialog).toBeHidden();
  const roh = await page.evaluate((id) => localStorage.getItem(`codelia.projekt.${id}`), neu.projektId);
  expect(roh).not.toBeNull();
  expect(roh).not.toContain("codelia_gibt_es_nicht");
  expect(f.fehler).toEqual([]);
});

test("Aufgabendatei mit unbekannten Blöcken: „Ohne diese Blöcke als Kopie öffnen“ öffnet die Aufgabe wie jede andere, mit Karte und ohne „(gekürzt)“", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await einzelFeld(dialog).setInputFiles(fixture("aufgaben/unbekannter-block.codelia-aufgabe.json"));
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("fehlt in dieser Version");
  await frage.getByRole("button", { name: "Ohne diese Blöcke als Kopie öffnen" }).click();
  await expect(page.getByRole("region", { name: "Aufgabe: Eine Aufgabe" })).toBeVisible();
  await expect(dialog).toBeHidden();
  // Eine Aufgabe behält ihren Namen und meldet sich als Aufgabe; „(gekürzt)“ gilt nur für Projektdateien.
  await expect(projektName(page)).toHaveValue("Eine Aufgabe");
  await erwarteHinweis(hinweise, "Aufgabe „Eine Aufgabe“ ist bereit.");
  expect(f.fehler).toEqual([]);
});

test("Sicherung mit einem beschädigten Projekt: Rückfrage mit Zeile, „Die übrigen … wiederherstellen“ legt nur die heilen an", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const vorher = (await zustand(page)).projekte;
  const dialog = await projekteOeffnen(page);
  await sicherungsFeld(dialog).setInputFiles(fixture("sammlungen/ein-kaputtes-projekt.codelia-sammlung.json"));
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("In der Sicherung ist ein Projekt beschädigt");
  await expect(frage.locator(".sammlung-liste li")).toHaveCount(1);
  await expect(frage.locator(".sammlung-liste li")).toContainText("„Herz“");
  // Bis zur Antwort kommt nichts dazu.
  expect((await zustand(page)).projekte).toBe(vorher);
  await frage.getByRole("button", { name: "Die übrigen 2 wiederherstellen" }).click();

  await expect(frage).toBeHidden();
  await expect.poll(async () => (await zustand(page)).projekte).toBe(vorher + 2);
  await erwarteHinweis(hinweise, "2 Projekte wurden wiederhergestellt");
  const liste = await projekteOeffnen(page);
  await expect(liste.locator(".projekt-name").filter({ hasText: /^Hallo$/ })).toHaveCount(1);
  await expect(liste.locator(".projekt-name").filter({ hasText: /^Zähler$/ })).toHaveCount(1);
  await expect(liste.locator(".projekt-name").filter({ hasText: /^Herz$/ })).toHaveCount(0);
  expect(f.fehler).toEqual([]);
});

test("Sicherung mit unbekannten Blöcken: „Ohne diese Blöcke wiederherstellen“ legt alle Projekte an", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const vorher = (await zustand(page)).projekte;
  const dialog = await projekteOeffnen(page);
  await sicherungsFeld(dialog).setInputFiles(fixture("sammlungen/unbekannter-block-in-einem-projekt.codelia-sammlung.json"));
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("Die Sicherung enthält Blöcke, die diese Fassung von Codelia nicht kennt");
  await expect(frage.locator(".sammlung-liste li")).toContainText("Projekt „Herz“");
  expect((await zustand(page)).projekte).toBe(vorher);
  await frage.getByRole("button", { name: "Ohne diese Blöcke wiederherstellen" }).click();

  await expect(frage).toBeHidden();
  await expect.poll(async () => (await zustand(page)).projekte).toBe(vorher + 2);
  const liste = await projekteOeffnen(page);
  await expect(liste.locator(".projekt-name").filter({ hasText: /^Hallo$/ })).toHaveCount(1);
  await expect(liste.locator(".projekt-name").filter({ hasText: /^Herz$/ })).toHaveCount(1);
  expect(f.fehler).toEqual([]);
});

/** Das Projekt einer Lernreihe-Karte wird auf eine „alte“ Fassung gesetzt, wie nach einem Update der App. */
function machAlt(page: Page, id: string): Promise<void> {
  return page.evaluate((projektId) => {
    const schluessel = `codelia.projekt.${projektId}`;
    const projekt = JSON.parse(localStorage.getItem(schluessel) as string);
    projekt.aufgabe.fassung = "alt";
    projekt.aufgabe.schritte = ["Ein alter Schritt, den es nicht mehr gibt."];
    localStorage.setItem(schluessel, JSON.stringify(projekt));
  }, id);
}

const aufgabeImSpeicher = (page: Page, id: string) => page.evaluate((projektId) => {
  const projekt = JSON.parse(localStorage.getItem(`codelia.projekt.${projektId}`) as string);
  return { fassung: projekt.aufgabe.fassung as string, schritte: projekt.aufgabe.schritte as string[] };
}, id);

test("Lernreihe nach einem Update, Projekt nicht offen: Es wird geöffnet, der neue Text gespeichert, nichts bleibt ungesichert", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await lernreiheOeffnen(page, 1);
  const id = (await zustand(page)).projektId;
  const neueFassung = (await aufgabeImSpeicher(page, id)).fassung;
  await machAlt(page, id);
  await page.reload();
  await page.getByLabel("Projektname").waitFor();

  // Ein anderes Projekt offen: Das alte der Lernreihe muss erst geholt werden.
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Neues Projekt" }).click();
  await expect(dialog).toBeHidden();
  expect((await zustand(page)).projektId).not.toBe(id);

  await lernreiheOeffnen(page, 1);
  await erwarteHinweis(hinweise, "Aufgabentext ist auf dem neuesten Stand");
  const jetzt = await zustand(page);
  expect(jetzt.projektId).toBe(id);
  expect(jetzt.ungesichert).toBe(false);
  // Gespeichert ist der neue Text, nicht nur angezeigt.
  const gespeichert = await aufgabeImSpeicher(page, id);
  expect(gespeichert.fassung).toBe(neueFassung);
  expect(gespeichert.schritte).not.toContain("Ein alter Schritt, den es nicht mehr gibt.");
  expect(f.fehler).toEqual([]);
});

const AUFGABE_MIT_STUFE = {
  typ: "codelia-aufgabe", formatVersion: 1, id: "stufe-1", titel: "Mit Stufe", schritte: ["Ändere den Text."], stufe: "einsteiger",
  workspace: arbeitsraum(STARTBLOCK, zeigeText("Anfang")),
};

test("Aufgabe zurücksetzen: Startprogramm und Stufe der Aufgabe gelten wieder und sind gespeichert", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await einzelFeld(dialog).setInputFiles({ name: "stufe.codelia-aufgabe.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(AUFGABE_MIT_STUFE)) });
  const karte = page.getByRole("region", { name: "Aufgabe: Mit Stufe" });
  await expect(karte).toBeVisible();
  const id = (await zustand(page)).projektId;
  expect((await zustand(page)).stufe).toBe("einsteiger");

  // Eigene Änderungen: ein anderer Text und eine andere Stufe.
  await page.getByLabel(/^Stufe/).selectOption("alles");
  await setzeAnzeigetext(page, "Meins");
  expect((await zustand(page)).stufe).toBe("alles");

  await karte.getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Zurücksetzen", exact: true }).click();

  await expect.poll(async () => (await zustand(page)).stufe).toBe("einsteiger");
  const z = await zustand(page);
  expect(z.projektId).toBe(id);
  // Das Zurücksetzen überschreibt den gespeicherten Stand bewusst: Ein Neuladen zeigt den Anfang, nicht „Meins“.
  expect(z.ungesichert).toBe(false);
  expect((await imSpeicher(page, id))?.text).toBe("Anfang");
  await page.reload();
  await page.getByLabel("Projektname").waitFor();
  expect((await zustand(page)).stufe).toBe("einsteiger");
  expect((await imSpeicher(page, id))?.text).toBe("Anfang");
  expect(f.fehler).toEqual([]);
});
