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
  // Die Rückfrage sagt, in welchem Projekt sie fehlen.
  await expect(frage).toContainText("Projekt „Herz“ in der Sicherung");
  await frage.getByRole("button", { name: "Ohne diese Blöcke wiederherstellen" }).click();
  await erwarteHinweis(hinweise, "wiederhergestellt");
  expect((await zustand(page)).projekte).toBeGreaterThan(vorher);
  // Ohne verbundenen Ordner gibt es nichts in den Ordner zu schreiben: Der Hinweis erwähnt ihn nicht und ist keine Fehlermeldung.
  const wiederhergestellt = (await hinweise()).filter((text) => text.includes("wiederhergestellt"));
  expect(wiederhergestellt.join(" ")).not.toContain("Ordner");
  await expect(page.locator(".toast-error")).toHaveCount(0);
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

test("Block aus einer neueren Fassung mit Inhalt: Die Rückfrage nennt auch die bekannten Blöcke, die mit verloren gehen", async ({ page }) => {
  await startApp(page);
  const vorher = (await zustand(page)).projekte;
  const projekt = {
    id: "e2e-fremd", name: "Aus der Zukunft", formatVersion: 4, geaendertAm: "2026-11-02T09:30:00.000Z",
    workspace: { blocks: { languageVersion: 0, blocks: [{
      type: "codelia_on_start", id: "s",
      next: { block: { type: "zukunftsblock", id: "f", inputs: { X: { block: { type: "codelia_display_clear", id: "k" } } } } },
    }] } },
  };
  const dialog = await projekteOeffnen(page);
  await dateiFeld(dialog).setInputFiles({ name: "zukunft.codelia.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(projekt)) });
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("Ein Block fehlt in dieser Version");
  // Ein einzelner mitverlorener Block: „geht“ und „hing“, nicht „gehen“ und „hingen“.
  await expect(frage).toContainText("Mit diesem Block geht auch ein bekannter Block verloren, der daran hing.");
  await frage.getByRole("button", { name: "Ohne diese Blöcke als Kopie öffnen" }).click();
  await expect.poll(async () => (await zustand(page)).projekte).toBe(vorher + 1);
});

test("Block aus einer neueren Fassung mit mehreren Blöcken darin: Die Rückfrage steht in der Mehrzahl", async ({ page }) => {
  await startApp(page);
  const projekt = {
    id: "e2e-fremd-mehrere", name: "Aus der Zukunft", formatVersion: 4, geaendertAm: "2026-11-02T09:30:00.000Z",
    workspace: { blocks: { languageVersion: 0, blocks: [{
      type: "codelia_on_start", id: "s",
      next: { block: {
        type: "zukunftsblock", id: "f",
        inputs: { X: { block: { type: "codelia_display_clear", id: "k1", next: { block: { type: "codelia_display_clear", id: "k2" } } } } },
      } },
    }] } },
  };
  const dialog = await projekteOeffnen(page);
  await dateiFeld(dialog).setInputFiles({ name: "zukunft.codelia.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(projekt)) });
  await expect(page.getByRole("alertdialog")).toContainText("Mit diesem Block gehen auch 2 bekannte Blöcke verloren, die daran hingen.");
});

test("Sicherung mit unbekannten Blöcken in mehreren Projekten: Die Rückfrage nennt alle Projekte und die Summe", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const vorher = (await zustand(page)).projekte;
  const projekt = (id: string, name: string, fremd: object) => ({
    id, name, formatVersion: 4, geaendertAm: "2026-11-02T09:30:00.000Z",
    workspace: { blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", id: `${id}-s`, next: { block: { ...fremd, id: `${id}-f` } } }] } },
  });
  const sicherung = {
    typ: "codelia-projektsammlung", formatVersion: 4,
    projekte: [
      projekt("m-eins", "Eins", { type: "zukunftsblock", inputs: { X: { block: { type: "codelia_display_clear", id: "m-k1" } } } }),
      projekt("m-zwei", "Zwei", { type: "zukunftsblock" }),
      projekt("m-drei", "Drei", { type: "zukunftsblock" }),
    ],
  };
  const dialog = await projekteOeffnen(page);
  await sicherungsFeld(dialog).setInputFiles({ name: "mehrere.codelia-sammlung.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(sicherung)) });
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("Projekt „Eins“ und 2 weitere Projekte in der Sicherung");
  await expect(frage).toContainText("Zusammen enthalten sie 3 Blöcke, die diese Version nicht kennt, dazu ein bekannter Block darin.");
  await frage.getByRole("button", { name: "Ohne diese Blöcke wiederherstellen" }).click();
  await erwarteHinweis(hinweise, "3 Projekte wurden wiederhergestellt");
  expect((await zustand(page)).projekte).toBe(vorher + 3);
});

test("Dieselbe Sicherung zweimal: Der zweite Hinweis erwähnt keine fehlenden Aufgabenkarten, es wurde nichts wiederhergestellt", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await sicherungWiederherstellen(page, "sammlungen/aufgabe-unlesbar-in-zwei-projekten.codelia-sammlung.json");
  await erwarteHinweis(hinweise, "Bei 2 Projekten fehlt die Aufgabenkarte");
  const nachErstem = (await zustand(page)).projekte;
  await page.waitForTimeout(300);
  await sicherungWiederherstellen(page, "sammlungen/aufgabe-unlesbar-in-zwei-projekten.codelia-sammlung.json");
  await erwarteHinweis(hinweise, "Alle 4 Projekte sind schon da, nichts wurde doppelt angelegt.");
  expect((await zustand(page)).projekte).toBe(nachErstem);
  // Der Hinweis zum zweiten Mal steht für sich: Nichts wurde gespeichert, also fehlt auch keine Karte.
  const zweiter = (await hinweise()).filter((text) => text.includes("sind schon da"));
  expect(zweiter).toHaveLength(1);
  expect(zweiter[0]).not.toContain("Aufgabenkarte");
});

test("Sicherung als einzelnes Projekt geöffnet: Die Meldung sagt, was zu tun ist", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dateiFeld(dialog).setInputFiles(datei("projekte/sammlung-als-einzelprojekt.codelia.json"));
  await erwarteHinweis(hinweise, "Sicherung wiederherstellen");
  // Der Knopf liegt im zugeklappten Abschnitt; ohne diesen Hinweis sucht ein Kind ihn vergeblich.
  await erwarteHinweis(hinweise, "Alle Projekte sichern");
});

test("Beschädigte Aufgabe in einem gesicherten Projekt: Das Projekt öffnet, und die App sagt, dass die Aufgabe fehlt", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dateiFeld(dialog).setInputFiles(datei("projekte/aufgabe-start-fehlt.codelia.json"));
  await erwarteHinweis(hinweise, "Aufgabe in diesem Projekt konnte nicht gelesen werden");
  await expect(page.getByRole("region", { name: /^Aufgabe:/ })).toHaveCount(0);
});

test("Sicherung mit unlesbaren Aufgabenkarten: Der Abschlusshinweis nennt, bei wie vielen Projekten die Karte fehlt", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const vorher = (await zustand(page)).projekte;
  await sicherungWiederherstellen(page, "sammlungen/aufgabe-unlesbar-in-zwei-projekten.codelia-sammlung.json");
  await erwarteHinweis(hinweise, "4 Projekte wurden wiederhergestellt");
  await erwarteHinweis(hinweise, "Bei 2 Projekten fehlt die Aufgabenkarte");
  await erwarteHinweis(hinweise, "Das Programm selbst ist da");
  expect((await zustand(page)).projekte).toBe(vorher + 4);
  expect(f.fehler).toEqual([]);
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

  // Auch in anderer Schreibweise, wie die Autokorrektur am iPad sie macht (Leerzeichen am Ende, Kleinschreibung).
  await kuerzel("leo ");
  await lernreiheOeffnen(page, 1);
  expect((await zustand(page)).projektId, "„leo “ bekam nicht das Projekt von LEO").toBe(leos);
});

test("Export eines unveränderten Projekts behält die Zeit der letzten Änderung, ein verändertes bekommt die aktuelle", async ({ page }) => {
  const frueher = "2026-01-02T03:04:05.000Z";
  const projekt = {
    id: "e2e-zeit", name: "Altes Programm", formatVersion: 4, geaendertAm: frueher, rev: 1,
    workspace: { blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", id: "s", x: 40, y: 40 }] } },
  };
  await startApp(page, { speicher: { "codelia.projekt.e2e-zeit": JSON.stringify(projekt), "codelia.aktuell": "e2e-zeit" } });
  const exportiere = async () => {
    const dialog = await projekteOeffnen(page);
    const download = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Projektdatei sichern" }).click();
    const datei = await (await download).path();
    await page.keyboard.press("Escape");
    return JSON.parse(readFileSync(datei, "utf8")) as { geaendertAm: string };
  };
  expect((await exportiere()).geaendertAm, "Der Export hat die Zeit der letzten Änderung überschrieben").toBe(frueher);
  expect((await zustand(page)).gespeichert?.geaendertAm, "Der Export hat das Projekt neu gespeichert").toBe(frueher);

  // Eine Änderung, die noch nicht gespeichert ist, gehört mit der aktuellen Zeit in die Datei.
  await projektName(page).fill("Geändertes Programm");
  const nachAenderung = (await exportiere()).geaendertAm;
  expect(Date.parse(nachAenderung)).toBeGreaterThan(Date.parse(frueher));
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

// ---------- Die sichtbaren Knöpfe ----------
// Die Tests oben schreiben die Dateien direkt in die versteckten Felder. Ob die Knöpfe, die ein Kind sieht, das Feld
// auch öffnen (und der Abschnitt „Alle Projekte sichern“ sich aufklappen lässt), prüfen die folgenden mit der echten Dateiauswahl.

/** Der zugeklappte Abschnitt „Alle Projekte sichern“ im Fenster „Projekte“. */
const sicherungsAbschnitt = (dialog: Locator) =>
  dialog.locator("details.projekt-sicherung", { has: dialog.page().locator("summary", { hasText: "Alle Projekte sichern" }) });

test("Sicherung wiederherstellen über die sichtbaren Knöpfe: aufklappen, Dateiauswahl, Projekte sind da", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const vorher = (await zustand(page)).projekte;
  const dialog = await projekteOeffnen(page);
  const abschnitt = sicherungsAbschnitt(dialog);
  const knopf = abschnitt.getByRole("button", { name: "Sicherung wiederherstellen" });
  await expect(knopf).toBeHidden(); // zugeklappt
  await abschnitt.locator("summary").click();
  await expect(knopf).toBeVisible();

  const [auswahl] = await Promise.all([page.waitForEvent("filechooser"), knopf.click()]);
  expect(auswahl.isMultiple()).toBe(false);
  await auswahl.setFiles(datei("sammlungen/gueltig-format-3.codelia-sammlung.json"));
  // Der Zustand zählt, nicht der Hinweis: Der Service Worker kann ihn mit seinem eigenen überdecken.
  await expect.poll(async () => (await zustand(page)).projekte).toBe(vorher + 2);
  await expect(dialog).toBeHidden();
  expect(f.fehler).toEqual([]);
});

test("Datei öffnen über den sichtbaren Knopf: Dateiauswahl, das Projekt ist offen", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const vorher = (await zustand(page)).projekte;
  const dialog = await projekteOeffnen(page);
  const [auswahl] = await Promise.all([page.waitForEvent("filechooser"), dialog.getByRole("button", { name: "Datei öffnen" }).click()]);
  await auswahl.setFiles(datei("projekte/bom-utf8.codelia.json"));
  await expect(dialog).toBeHidden();
  await expect(projektName(page)).toHaveValue("Hallo");
  expect((await zustand(page)).projekte).toBe(vorher + 1);
  expect(f.fehler).toEqual([]);
});

test("Alle Projekte sichern über den sichtbaren Knopf: Die Datei heißt nach dem Kürzel und enthält alle Projekte", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await lernreiheOeffnen(page, 1);
  const { projekte, projektId, name } = await zustand(page);
  expect(projekte).toBe(2);
  const dialog = await projekteOeffnen(page);
  await dialog.locator(".projekt-kuerzel input").fill("MIA");
  const abschnitt = sicherungsAbschnitt(dialog);
  await abschnitt.locator("summary").click();

  const [download] = await Promise.all([page.waitForEvent("download"), abschnitt.getByRole("button", { name: "Alle Projekte sichern" }).click()]);
  expect(download.suggestedFilename()).toBe("MIA-codelia-sicherung.codelia-sammlung.json");
  const inhalt = JSON.parse(readFileSync((await download.path())!, "utf8")) as { typ: string; projekte: { id: string; name: string }[] };
  expect(inhalt.typ).toBe("codelia-projektsammlung");
  expect(inhalt.projekte).toHaveLength(projekte);
  expect(inhalt.projekte.find((p) => p.id === projektId)?.name).toBe(name);
  await erwarteHinweis(hinweise, "2 Projekte wurden als Datei gesichert");
  expect(f.fehler).toEqual([]);
});
