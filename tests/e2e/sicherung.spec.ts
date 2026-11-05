// Das Sichern nach außen: die Projektdatei mit dem Kürzel im Namen, die Fehlerwege der Sicherungsdatei und des
// Ordners „Projekte“, und was im Ordner für das offene Projekt steht. Die Tests halten fest, was beim Umbau von
// App.tsx in einen eigenen Hook (Sicherung) erhalten bleiben muss; ordner.spec.ts und klassenbetrieb.spec.ts prüfen
// die Erfolgswege.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { beobachteFehler, erwarteHinweis, merkeHinweise, projekteOeffnen, startApp, zustand } from "./helfer";

/** Statt des Ordnerdialogs des Betriebssystems der private Speicher der Seite; muss vor `startApp` stehen. */
async function ordnerAttrappe(page: Page, scheitert = false): Promise<void> {
  await page.addInitScript((kaputt) => {
    const fenster = window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> };
    fenster.showDirectoryPicker = kaputt ? () => Promise.reject(new Error("nicht verwendbar")) : () => navigator.storage.getDirectory();
    FileSystemHandle.prototype.queryPermission = async () => "granted";
    FileSystemHandle.prototype.requestPermission = async () => "granted";
  }, scheitert);
}

/** Die Projektdateien im Ordner „Projekte“, mit der Versionsnummer aus der Datei. */
function dateienImOrdner(page: Page): Promise<{ id: string; rev: number | null }[]> {
  return page.evaluate(async () => {
    const wurzel = await navigator.storage.getDirectory();
    let ordner: FileSystemDirectoryHandle;
    try { ordner = await wurzel.getDirectoryHandle("Projekte"); } catch { return []; }
    const dateien: { id: string; rev: number | null }[] = [];
    const eintraege = (ordner as unknown as { entries(): AsyncIterable<[string, FileSystemFileHandle]> }).entries();
    for await (const [, handle] of eintraege) {
      const text = await handle.getFile().then((datei) => datei.text()).catch(() => null);
      if (text === null) continue;
      // Die App schreibt gerade: Eine halbe Datei zählt noch nicht.
      try {
        const projekt = JSON.parse(text) as { id: string; rev?: number };
        dateien.push({ id: projekt.id, rev: projekt.rev ?? null });
      } catch { /* wird beim nächsten Abfragen vollständig sein */ }
    }
    return dateien;
  });
}

test("Projektdatei sichern: Der Dateiname beginnt mit dem Kürzel", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dialog.locator(".projekt-kuerzel input").fill("MIA");
  const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Projektdatei sichern" }).click()]);
  expect(download.suggestedFilename()).toBe("MIA-Mein-Programm.codelia.json");
  expect(f.fehler).toEqual([]);
});

test("Alle Projekte sichern, Sicherung zu groß: Fehlermeldung statt „gesichert“, und es wird nichts heruntergeladen", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  // Eine echte Sicherung über 64 MB passt weder in den Browserspeicher noch in einen schnellen Test: Der Browser meldet die Größe groß.
  await page.evaluate(() => {
    const Echt = window.Blob;
    window.Blob = class extends Echt { get size() { return 70 * 1024 * 1024; } } as typeof Blob;
  });
  let heruntergeladen = false;
  page.on("download", () => { heruntergeladen = true; });
  const dialog = await projekteOeffnen(page);
  const abschnitt = dialog.locator("details.projekt-sicherung", { has: page.locator("summary", { hasText: "Alle Projekte sichern" }) });
  await abschnitt.locator("summary").click();
  await abschnitt.getByRole("button", { name: "Alle Projekte sichern" }).click();

  await erwarteHinweis(hinweise, "ließe sich nicht wieder einlesen");
  await page.waitForTimeout(300);
  expect((await hinweise()).some((t) => t.includes("als Datei gesichert"))).toBe(false);
  expect(heruntergeladen).toBe(false);
  expect(f.fehler).toEqual([]);
});

test("Ordner „Projekte“ lässt sich nicht verwenden: Meldung, und es wird nichts gesichert", async ({ page }) => {
  const f = beobachteFehler(page);
  await ordnerAttrappe(page, true);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: /Ordner „Projekte“ wählen/ }).click();
  await erwarteHinweis(hinweise, "Der Ordner lässt sich nicht verwenden. Wähle einen anderen.");
  await page.waitForTimeout(300);
  // Danach kommt keine zweite Meldung („… im Ordner gesichert“), die die Fehlermeldung ablöste.
  expect((await hinweise()).filter((t) => !t.includes("ohne Internet"))).toEqual(["Der Ordner lässt sich nicht verwenden. Wähle einen anderen."]);
  expect(await dateienImOrdner(page)).toEqual([]);
  expect(f.fehler).toEqual([]);
});

test("Ordner „Projekte“ verbunden: Das offene Projekt liegt mit seiner Versionsnummer im Ordner", async ({ page }) => {
  const f = beobachteFehler(page);
  await ordnerAttrappe(page);
  await startApp(page);
  expect((await zustand(page)).rev, "Das Startprojekt ist gespeichert und hat eine Versionsnummer").not.toBeNull();
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: /Ordner „Projekte“ wählen/ }).click();
  // Die Versionsnummer kann beim Start noch einmal steigen (zweites Speichern): Verglichen wird mit dem Stand zur Abfragezeit.
  await expect.poll(async () => {
    const [dateien, jetzt] = await Promise.all([dateienImOrdner(page), zustand(page)]);
    return dateien.length === 1 && dateien[0].id === jetzt.projektId && dateien[0].rev !== null && dateien[0].rev === jetzt.rev;
  }).toBe(true);
  expect(f.fehler).toEqual([]);
});

test("Projektdatei sichern: Stufe, Erweiterungen, Zusatzbereiche und Aufgabe des offenen Projekts stehen in der Datei", async ({ page }) => {
  const f = beobachteFehler(page);
  const start = { blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", id: "start-x", x: 40, y: 40 }] } };
  const aufgabe = { id: "sicherung-aufgabe", titel: "Meine Aufgabe", schritte: ["Schritt eins"], start };
  const projekt = {
    id: "mit-allem", name: "Mit allem", formatVersion: 4, geaendertAm: "2026-11-01T10:00:00.000Z", rev: 1, workspace: start,
    stufe: "einsteiger", erweiterungen: ["co2"], zusatzbereiche: ["pins"], aufgabe,
  };
  await startApp(page, { speicher: { "codelia.projekt.mit-allem": JSON.stringify(projekt), "codelia.aktuell": "mit-allem" } });
  const dialog = await projekteOeffnen(page);
  const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Projektdatei sichern" }).click()]);
  const datei = JSON.parse(readFileSync((await download.path())!, "utf8")) as Record<string, unknown> & { aufgabe?: { id: string } };
  expect(datei).toMatchObject({ id: "mit-allem", stufe: "einsteiger", erweiterungen: ["co2"], zusatzbereiche: ["pins"] });
  expect(datei.aufgabe?.id).toBe("sicherung-aufgabe");
  expect(f.fehler).toEqual([]);
});
