// Der Ordner „Projekte“ (File System Access API) im echten Chrome.
//
// Den Ordnerdialog des Betriebssystems kann kein Test bedienen. Statt seiner liefert `showDirectoryPicker` hier
// den privaten Speicher der Seite (OPFS): ein echter FileSystemDirectoryHandle, der sich auch in IndexedDB ablegen
// lässt, nur ohne Dialog und ohne Rückfrage nach der Erlaubnis. Die Dateien darin liest der Test über dieselbe API.
// Was ohne Browser prüfbar ist (Namenswahl, Schutz fremder Dateien), steht in scripts/ordnercheck.mjs.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beobachteFehler, erwarteHinweis, merkeHinweise, projekteOeffnen, projektName, startApp, zustand } from "./helfer";

const ORDNER_WAEHLEN = /Ordner „Projekte“ wählen/;

interface OrdnerDatei {
  name: string;
  id: string | null;
  projektname: string | null;
  text: string;
}

/**
 * `showDirectoryPicker` gibt den privaten Speicher der Seite zurück; muss vor `startApp` stehen. Die Erlaubnis ist
 * erteilt, bis ein Test `erlaubnisEntziehen` aufruft: Dann fragt der „Browser“ wie nach einem Neustart erneut
 * (queryPermission gibt „prompt“, requestPermission erteilt sie wieder).
 */
async function ordnerAttrappe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const fenster = window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> };
    fenster.showDirectoryPicker = () => navigator.storage.getDirectory();
    FileSystemHandle.prototype.queryPermission = async () => (sessionStorage.getItem("e2e-ohne-erlaubnis") ? "prompt" : "granted");
    FileSystemHandle.prototype.requestPermission = async () => {
      // Das Kind kann die Rückfrage des Browsers auch ablehnen („Nicht erlauben“).
      if (sessionStorage.getItem("e2e-erlaubnis-ablehnen")) return "denied";
      sessionStorage.removeItem("e2e-ohne-erlaubnis");
      return "granted";
    };
  });
}

const erlaubnisAblehnen = (page: Page) => page.evaluate(() => sessionStorage.setItem("e2e-erlaubnis-ablehnen", "1"));
const erlaubnisEntziehen = (page: Page) => page.evaluate(() => sessionStorage.setItem("e2e-ohne-erlaubnis", "1"));

/** Was im Ordner „Projekte“ liegt, mit Kennung und Namen aus der Datei. */
async function dateienImOrdner(page: Page): Promise<OrdnerDatei[]> {
  return page.evaluate(async () => {
    const wurzel = await navigator.storage.getDirectory();
    let ordner: FileSystemDirectoryHandle;
    try { ordner = await wurzel.getDirectoryHandle("Projekte"); } catch { return []; }
    const dateien: OrdnerDatei[] = [];
    const eintraege = (ordner as unknown as { entries(): AsyncIterable<[string, FileSystemFileHandle]> }).entries();
    for await (const [name, handle] of eintraege) {
      // Die App räumt beim Umbenennen im selben Augenblick auf: Eine Datei, die schon wieder weg ist, zählt nicht.
      const text = await handle.getFile().then((datei) => datei.text()).catch(() => null);
      if (text === null) continue;
      let projekt: { id?: string; name?: string } | null = null;
      try { projekt = JSON.parse(text); } catch { /* keine Projektdatei */ }
      dateien.push({ name, id: projekt?.id ?? null, projektname: projekt?.name ?? null, text });
    }
    return dateien;
  });
}

/** Legt eine Datei in den Ordner „Projekte“, wie sie von gestern oder von einem anderen Gerät da sein könnte. */
async function legeDateiInOrdner(page: Page, name: string, inhalt: string): Promise<void> {
  await page.evaluate(async ([dateiname, text]) => {
    const wurzel = await navigator.storage.getDirectory();
    const ordner = await wurzel.getDirectoryHandle("Projekte", { create: true });
    const schreiber = await (await ordner.getFileHandle(dateiname, { create: true })).createWritable();
    await schreiber.write(text);
    await schreiber.close();
  }, [name, inhalt]);
}

async function neuesProjekt(page: Page): Promise<void> {
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Neues Projekt" }).click();
  await expect(dialog).toBeHidden();
}

async function ordnerWaehlen(page: Page): Promise<void> {
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: ORDNER_WAEHLEN }).click();
  await expect(dialog.getByText("Ordner „Projekte“ ✓")).toBeVisible();
}

/** Die Kennungen aller Projekte im Browserspeicher. */
function gespeicherteIds(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k.startsWith("codelia.projekt.")).map((k) => k.slice("codelia.projekt.".length)));
}

test("Ordner wählen sichert alle Projekte und nicht nur das offene", async ({ page }) => {
  const f = beobachteFehler(page);
  await ordnerAttrappe(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await neuesProjekt(page);
  await neuesProjekt(page);
  const ids = await gespeicherteIds(page);
  expect(ids).toHaveLength(3);

  await ordnerWaehlen(page);
  await erwarteHinweis(hinweise, "3 Projekte sind jetzt auch im Ordner „Projekte“ gesichert.");
  const dateien = await dateienImOrdner(page);
  expect(dateien.map((d) => d.id).sort()).toEqual([...ids].sort());
  expect(new Set(dateien.map((d) => d.name)).size).toBe(3);
  expect(f.fehler).toEqual([]);
});

test("Eine wiederhergestellte Sicherung landet auch im schon verbundenen Ordner", async ({ page }) => {
  const f = beobachteFehler(page);
  await ordnerAttrappe(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await ordnerWaehlen(page);
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(1);

  // Vier Projekte aus einer Sicherung kommen dazu: Danach liegt zu jedem eine Datei im Ordner, nicht erst nach der nächsten Änderung.
  const dialog = page.getByRole("dialog", { name: "Projekte" });
  const sicherung = readFileSync(fileURLToPath(new URL("../fixtures/sammlungen/aufgabe-unlesbar-in-zwei-projekten.codelia-sammlung.json", import.meta.url)));
  await dialog.locator('input[type="file"][accept*="sammlung"]').setInputFiles({ name: "sicherung.codelia-sammlung.json", mimeType: "application/json", buffer: sicherung });
  await erwarteHinweis(hinweise, "4 Projekte wurden wiederhergestellt");
  const ids = await gespeicherteIds(page);
  expect(ids).toHaveLength(5);
  await expect.poll(async () => (await dateienImOrdner(page)).map((d) => d.id).sort()).toEqual([...ids].sort());
  // Die Meldung sagt, dass die vier neuen auch im Ordner liegen.
  await erwarteHinweis(hinweise, "4 Projekte sind jetzt auch im Ordner „Projekte“ gesichert");
  expect(f.fehler).toEqual([]);
});

test("Lässt sich der Ordner beim Wiederherstellen einer Sicherung nicht beschreiben, sagt die Meldung es, und die Projekte sind trotzdem da", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await ordnerAttrappe(page);
  await startApp(page);
  await ordnerWaehlen(page);
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(1);
  await page.evaluate(() => {
    FileSystemFileHandle.prototype.createWritable = () => Promise.reject(new DOMException("weg", "NoModificationAllowedError"));
  });

  const dialog = page.getByRole("dialog", { name: "Projekte" });
  const sicherung = readFileSync(fileURLToPath(new URL("../fixtures/sammlungen/gueltig-doppelte-namen.codelia-sammlung.json", import.meta.url)));
  await dialog.locator('input[type="file"][accept*="sammlung"]').setInputFiles({ name: "sicherung.codelia-sammlung.json", mimeType: "application/json", buffer: sicherung });
  await erwarteHinweis(hinweise, "3 Projekte wurden wiederhergestellt");
  await erwarteHinweis(hinweise, "Die Projekte ließen sich nicht in den Ordner „Projekte“ schreiben");
  // Die Sicherung selbst ist heil: Dass die Meldung rot ist, kommt allein vom Ordner.
  await expect(page.locator(".toast", { hasText: "3 Projekte wurden wiederhergestellt" })).toHaveClass(/toast-error/);
  expect((await zustand(page)).projekte).toBe(4);
  expect(await dateienImOrdner(page)).toHaveLength(1);
});

test("Bricht das Kind die Ordnerwahl ab, bleibt es still und es ist kein Ordner verbunden", async ({ page }) => {
  const f = beobachteFehler(page);
  await ordnerAttrappe(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  // Der Ordnerdialog des Browsers wird geschlossen, ohne zu wählen.
  await page.evaluate(() => {
    const fenster = window as unknown as { showDirectoryPicker: () => Promise<never>; __ordnerDialogOffen: boolean };
    fenster.showDirectoryPicker = () => {
      fenster.__ordnerDialogOffen = true;
      return Promise.reject(new DOMException("abgebrochen", "AbortError"));
    };
  });
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: ORDNER_WAEHLEN }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __ordnerDialogOffen?: boolean }).__ordnerDialogOffen)).toBe(true);
  // Eine Meldung käme im selben Augenblick; ein kurzes Abwarten genügt, abgewartet wird nichts Zufälliges.
  await page.waitForTimeout(700);
  expect((await hinweise()).filter((text) => text.includes("Ordner"))).toEqual([]);
  await expect(dialog.getByRole("button", { name: ORDNER_WAEHLEN })).toBeVisible();
  await expect(dialog.getByText("Ordner „Projekte“ ✓")).toHaveCount(0);
  expect(f.fehler).toEqual([]);
});

test("Nach einem Neustart gibt „Ordner freigeben“ wieder alle Projekte in den Ordner", async ({ page }) => {
  const f = beobachteFehler(page);
  await ordnerAttrappe(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await neuesProjekt(page);
  await neuesProjekt(page);
  await ordnerWaehlen(page);
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(3);

  // Neustart des Browsers: Die Erlaubnis ist weg, und im Ordner fehlt inzwischen etwas (zum Beispiel ein anderes Gerät hat aufgeräumt).
  await erlaubnisEntziehen(page);
  await page.evaluate(async () => {
    const ordner = await (await navigator.storage.getDirectory()).getDirectoryHandle("Projekte");
    for await (const [name] of (ordner as unknown as { entries(): AsyncIterable<[string]> }).entries()) await ordner.removeEntry(name);
  });
  await page.reload();
  await projektName(page).waitFor();
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Ordner „Projekte“ freigeben" }).click();
  await expect(dialog.getByText("Ordner „Projekte“ ✓")).toBeVisible();
  await erwarteHinweis(hinweise, "3 Projekte sind jetzt auch im Ordner „Projekte“ gesichert.");
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(3);
  expect(f.fehler).toEqual([]);
});

test("Wird die Erlaubnis während der Arbeit entzogen, meldet die App es und bietet das Freigeben an", async ({ page }) => {
  await ordnerAttrappe(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await ordnerWaehlen(page);
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(1);
  await erlaubnisEntziehen(page);
  await projektName(page).fill("Ohne Erlaubnis");
  await erwarteHinweis(hinweise, "ist nicht mehr freigegeben");
  const dialog = page.getByRole("dialog", { name: "Projekte" });
  await expect(dialog.getByRole("button", { name: "Ordner „Projekte“ freigeben" })).toBeVisible();
});

test("Lehnt das Kind die Rückfrage des Browsers bei „Ordner freigeben“ ab, kommt keine Fehlermeldung", async ({ page }) => {
  await ordnerAttrappe(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await ordnerWaehlen(page);
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(1);
  await erlaubnisEntziehen(page);
  await erlaubnisAblehnen(page);
  await page.reload();
  await projektName(page).waitFor();
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Ordner „Projekte“ freigeben" }).click();
  // Die Meldung käme im selben Augenblick wie das Ergebnis der Rückfrage; ein kurzes Abwarten genügt.
  await page.waitForTimeout(700);
  expect((await hinweise()).filter((text) => text.includes("Ordner"))).toEqual([]);
  await expect(dialog.getByRole("button", { name: "Ordner „Projekte“ freigeben" })).toBeVisible();
});

test("Trennt das Kind den Ordner kurz nach einer Änderung, kommt keine Meldung über den Ordner", async ({ page }) => {
  await ordnerAttrappe(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  await ordnerWaehlen(page);
  await erwarteHinweis(hinweise, "ist jetzt auch im Ordner „Projekte“ gesichert");
  const davor = (await hinweise()).length;
  await page.keyboard.press("Escape");
  await projektName(page).fill("Kurz vor dem Trennen");
  // Sobald das Projekt im Browser liegt, wartet der Ordner noch auf seine Ruhepause.
  await expect.poll(async () => (await zustand(page)).gespeichert?.name).toBe("Kurz vor dem Trennen");
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Trennen", exact: true }).click();
  await expect(dialog.getByRole("button", { name: ORDNER_WAEHLEN })).toBeVisible();
  // Länger als die Ruhepause (2,5 s): Käme die Meldung, dann jetzt.
  await page.waitForTimeout(3500);
  expect((await hinweise()).slice(davor).filter((text) => text.includes("Ordner"))).toEqual([]);
});

test("Eine fremde Datei gleichen Namens im Ordner bleibt unberührt", async ({ page }) => {
  const f = beobachteFehler(page);
  await ordnerAttrappe(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const fremd = JSON.stringify({ id: "von-gestern", name: "Mein Programm", workspace: { notiz: "ZEHN STUNDEN ARBEIT" } });
  await legeDateiInOrdner(page, "Mein-Programm.codelia.json", fremd);

  await ordnerWaehlen(page);
  await erwarteHinweis(hinweise, "ist jetzt auch im Ordner „Projekte“ gesichert");
  const dateien = await dateienImOrdner(page);
  expect(dateien).toHaveLength(2);
  expect(dateien.find((d) => d.name === "Mein-Programm.codelia.json")?.text).toBe(fremd);
  const eigene = dateien.find((d) => d.name !== "Mein-Programm.codelia.json");
  expect(eigene?.id).toBe((await zustand(page)).projektId);
  expect(f.fehler).toEqual([]);
});

test("Ist der Browserspeicher voll, wird die Änderung trotzdem in den Ordner geschrieben", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await ordnerAttrappe(page);
  await startApp(page);
  await ordnerWaehlen(page);
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(1);

  // Von jetzt an lehnt der Browser das Speichern von Projekten ab, wie bei vollem Speicher.
  await page.evaluate(() => {
    const echt = Storage.prototype.setItem;
    Storage.prototype.setItem = function (schluessel: string, wert: string) {
      if (String(schluessel).startsWith("codelia.projekt.")) throw new DOMException("voll", "QuotaExceededError");
      return echt.call(this, schluessel, wert);
    };
  });
  await projektName(page).fill("Voller Speicher");
  await erwarteHinweis(hinweise, "konnte nicht gespeichert werden");
  await expect.poll(async () => (await dateienImOrdner(page)).map((d) => d.projektname), { timeout: 15_000 }).toEqual(["Voller Speicher"]);
});

test("Lässt sich der Ordner nicht beschreiben, sagt die App es einmal und nicht bei jeder Änderung", async ({ page }) => {
  test.setTimeout(90_000);
  await ordnerAttrappe(page);
  await startApp(page);
  await ordnerWaehlen(page);
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(1);

  // Der Ordner ist weg oder schreibgeschützt: Anlegen und Schreiben scheitern.
  await page.evaluate(() => {
    FileSystemFileHandle.prototype.createWritable = () => Promise.reject(new DOMException("weg", "NoModificationAllowedError"));
  });
  const meldung = page.locator(".toast-error");
  await projektName(page).fill("Erste Änderung");
  await expect(meldung).toContainText("nicht in den Ordner „Projekte“ geschrieben");
  // Die Meldung verschwindet nach einigen Sekunden von selbst.
  await expect(meldung).toHaveCount(0, { timeout: 15_000 });

  await projektName(page).fill("Zweite Änderung");
  // Genug Zeit für Speichern und Ordner (zusammen gut drei Sekunden): Es kommt keine zweite Meldung.
  await page.waitForTimeout(6000);
  // Kein wiederholender Test: Eine späte Meldung darf nicht einfach abgewartet werden.
  expect(await meldung.count()).toBe(0);
});

test("Ein Lesefehler im Ordner wird als solcher gemeldet und leert die Liste nicht", async ({ page }) => {
  await ordnerAttrappe(page);
  await startApp(page);
  await ordnerWaehlen(page);
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(1);
  // Eine zweite Datei, damit die Liste mehr als einen Eintrag hat.
  await legeDateiInOrdner(page, "Zweite.codelia.json", JSON.stringify({ id: "zweite", name: "Zweite", workspace: {} }));
  const dialog = page.getByRole("dialog", { name: "Projekte" });

  // Eine Datei lässt sich nicht lesen: Sie steht trotzdem in der Liste, die Meldung sagt, welche Datei es ist.
  await page.evaluate(() => {
    const echt = FileSystemFileHandle.prototype.getFile;
    (window as unknown as { __lesefehler: boolean }).__lesefehler = true;
    FileSystemFileHandle.prototype.getFile = function () {
      if ((window as unknown as { __lesefehler: boolean }).__lesefehler) return Promise.reject(new DOMException("gesperrt", "NotReadableError"));
      return echt.call(this);
    };
  });
  await dialog.getByRole("button", { name: "Aus Ordner öffnen" }).click();
  const liste = dialog.locator(".projekt-ordner .projektliste li");
  await expect(liste).toHaveCount(2);
  await liste.first().getByRole("button").click();
  await expect(dialog.getByRole("alert")).toHaveText("Diese Datei lässt sich im Ordner gerade nicht lesen.");
  await expect(dialog.getByText("Keine Projektdateien im Ordner.")).toHaveCount(0);
  await expect(liste).toHaveCount(2);

  // Der ganze Ordner lässt sich nicht lesen (Laufwerk weg): eigene Meldung, nicht „Keine Projektdateien“.
  await page.evaluate(() => {
    (window as unknown as { __lesefehler: boolean }).__lesefehler = false;
    (FileSystemDirectoryHandle.prototype as unknown as { entries: () => never }).entries = () => {
      throw new DOMException("weg", "NotFoundError");
    };
  });
  await dialog.getByRole("button", { name: "Aus Ordner öffnen" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Der Ordner „Projekte“ lässt sich gerade nicht lesen. Ist er noch verbunden und freigegeben?");
  await expect(dialog.getByText("Keine Projektdateien im Ordner.")).toHaveCount(0);
});

test("Nach „Trennen“ bleiben weder die Lesewarnung noch die alte Dateiliste im Fenster", async ({ page }) => {
  await ordnerAttrappe(page);
  await startApp(page);
  await ordnerWaehlen(page);
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(1);
  await page.evaluate(() => {
    FileSystemFileHandle.prototype.getFile = () => Promise.reject(new DOMException("gesperrt", "NotReadableError"));
  });
  const dialog = page.getByRole("dialog", { name: "Projekte" });
  await dialog.getByRole("button", { name: "Aus Ordner öffnen" }).click();
  const liste = dialog.locator(".projekt-ordner .projektliste li");
  await expect(liste).toHaveCount(1);
  await liste.first().getByRole("button").click();
  await expect(dialog.getByRole("alert")).toHaveText("Diese Datei lässt sich im Ordner gerade nicht lesen.");

  await dialog.getByRole("button", { name: "Trennen" }).click();
  await expect(dialog.getByRole("button", { name: ORDNER_WAEHLEN })).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(liste).toHaveCount(0);
});

test("Ein leerer Ordner heißt weiter „Keine Projektdateien im Ordner.“", async ({ page }) => {
  await ordnerAttrappe(page);
  await startApp(page);
  await ordnerWaehlen(page);
  await expect.poll(async () => (await dateienImOrdner(page)).length).toBe(1);
  // Die Datei des Projekts wegräumen: Jetzt ist der Ordner wirklich leer.
  await page.evaluate(async () => {
    const wurzel = await navigator.storage.getDirectory();
    const ordner = await wurzel.getDirectoryHandle("Projekte");
    for await (const [name] of (ordner as unknown as { entries(): AsyncIterable<[string]> }).entries()) await ordner.removeEntry(name);
  });
  const dialog = page.getByRole("dialog", { name: "Projekte" });
  await dialog.getByRole("button", { name: "Aus Ordner öffnen" }).click();
  await expect(dialog.getByText("Keine Projektdateien im Ordner.")).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
});
