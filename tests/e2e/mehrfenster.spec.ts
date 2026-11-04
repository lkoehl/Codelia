import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, neuLaden, projekteOeffnen, projektName, startApp, zustand } from "./helfer";

test("Ein zweites Fenster öffnet nicht dasselbe Projekt, sondern ein anderes", async ({ context }) => {
  const eins = await context.newPage();
  const f = beobachteFehler(eins);
  await startApp(eins);
  await expect(projektName(eins)).toHaveValue("Mein Programm");

  const zwei = await context.newPage();
  const f2 = beobachteFehler(zwei);
  await startApp(zwei);
  // Das erste Fenster hält die Sperre; das zweite bekommt ein eigenes, neues Projekt.
  await expect(zwei.locator(".toast")).toContainText("in einem anderen Fenster offen");
  await expect(projektName(zwei)).not.toHaveValue("Mein Programm");
  await expect(projektName(eins)).toHaveValue("Mein Programm");
  expect(f.fehler).toEqual([]);
  expect(f2.fehler).toEqual([]);
});

test("Ändert ein anderes Fenster das offene Projekt, warnt Codelia statt still zu überschreiben", async ({ context }) => {
  const eins = await context.newPage();
  await startApp(eins);
  const id = await eins.evaluate(() => localStorage.getItem("codelia.aktuell"));
  expect(id).toBeTruthy();
  // Ein zweites Fenster (hier simuliert: schreibt direkt in den Speicher) erhöht die Versionsnummer.
  const zwei = await context.newPage();
  await zwei.goto("about:blank");
  await zwei.goto("./");
  await zwei.evaluate((projektId) => {
    const schluessel = `codelia.projekt.${projektId}`;
    const projekt = JSON.parse(localStorage.getItem(schluessel) as string);
    projekt.rev = (projekt.rev ?? 0) + 5;
    localStorage.setItem(schluessel, JSON.stringify(projekt));
  }, id);
  await expect(eins.getByText("wurde in einem anderen Fenster geändert")).toBeVisible();
  await expect(eins.getByRole("button", { name: "Als Kopie speichern" })).toBeVisible();
});

/** Legt über das Fenster „Projekte“ ein weiteres Projekt an; danach ist es das offene. */
async function neuesProjekt(page: Page): Promise<void> {
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Neues Projekt" }).click();
  await expect(dialog).toBeHidden();
}

const gespeicherteProjekte = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("codelia.projekt.")).length);

test("Mit mehreren Projekten öffnet ein zweites Fenster still das nächste freie, ohne ein neues anzulegen", async ({ context }) => {
  const eins = await context.newPage();
  const f = beobachteFehler(eins);
  await startApp(eins);
  await neuesProjekt(eins);
  await neuesProjekt(eins);
  const offenInEins = await projektName(eins).inputValue();
  expect(await gespeicherteProjekte(eins)).toBe(3);

  const zwei = await context.newPage();
  const f2 = beobachteFehler(zwei);
  await startApp(zwei);
  // Das zuletzt benutzte Projekt gehört Fenster 1; Fenster 2 nimmt eines der anderen, ohne Hinweis und ohne Kopie.
  await expect(projektName(zwei)).not.toHaveValue(offenInEins);
  await expect(projektName(zwei)).toHaveValue(/^Mein Programm/);
  await expect(zwei.locator(".toast")).toHaveCount(0);
  await expect(projektName(eins)).toHaveValue(offenInEins);
  expect(await gespeicherteProjekte(zwei)).toBe(3);

  // Ein drittes Fenster bekommt das letzte freie Projekt.
  const drei = await context.newPage();
  await startApp(drei);
  const nameIn = (fenster: Page) => projektName(fenster).inputValue();
  // Das dritte Fenster sucht zuerst das zuletzt benutzte, dann das nächste freie: Es braucht einen Augenblick.
  await expect.poll(async () => new Set([await nameIn(eins), await nameIn(zwei), await nameIn(drei)]).size, {
    message: "drei Fenster, drei verschiedene Projekte",
  }).toBe(3);
  const namen = new Set([await nameIn(eins), await nameIn(zwei), await nameIn(drei)]);
  await expect(drei.locator(".toast")).toHaveCount(0);
  expect(await gespeicherteProjekte(drei)).toBe(3);

  // Ein viertes Fenster findet nichts Freies mehr und beginnt ein neues Projekt, mit Hinweis.
  const vier = await context.newPage();
  await startApp(vier);
  await expect(vier.locator(".toast")).toContainText("Dein letztes Projekt ist in einem anderen Fenster offen");
  expect(namen.has(await projektName(vier).inputValue())).toBe(false);
  expect(await gespeicherteProjekte(vier)).toBe(4);
  expect(f.fehler).toEqual([]);
  expect(f2.fehler).toEqual([]);
});

test("Löscht man das offene Projekt, wechselt das Fenster nicht zu einem, das ein anderes Fenster offen hat", async ({ context }) => {
  const eins = await context.newPage();
  await startApp(eins);
  await neuesProjekt(eins);
  await neuesProjekt(eins);
  const imErsten = await projektName(eins).inputValue();
  const zwei = await context.newPage();
  await startApp(zwei);
  await expect(projektName(zwei)).not.toHaveValue(imErsten);
  const imZweiten = await projektName(zwei).inputValue();

  // Fenster 1 löscht sein offenes Projekt: Ziel ist das dritte, nicht das von Fenster 2.
  const dialog = await projekteOeffnen(eins);
  await dialog.getByRole("button", { name: `Projekt „${imErsten}“ löschen` }).click();
  await dialog.getByRole("button", { name: "Ja, löschen" }).click();
  await expect(projektName(eins)).not.toHaveValue(imErsten);
  await expect(projektName(eins)).not.toHaveValue(imZweiten);
  await expect(projektName(zwei)).toHaveValue(imZweiten);
  expect(await gespeicherteProjekte(eins)).toBe(2);
});

/**
 * Startet und lädt neu: Danach ist das Projekt gespeichert und unberührt. Es gibt dann keinen Autosave, der eine Warnung
 * wegräumt (er speichert und löscht den Konflikt) oder auslöst (er stößt auf die fremde Änderung). Was in den Tests unten
 * an der Leiste zu sehen ist, kommt also allein vom Hören auf den Browserspeicher.
 */
async function unberuehrtNeuLaden(page: Page): Promise<string> {
  await startApp(page);
  await expect.poll(async () => (await zustand(page)).ungesichert).toBe(false);
  await neuLaden(page);
  const { projektId, ungesichert } = await zustand(page);
  expect(ungesichert).toBe(false);
  return projektId;
}

test("Legt ein anderes Fenster ein Projekt an, erscheint es in der offenen Liste, ohne das Fenster zu schließen", async ({ context }) => {
  const eins = await context.newPage();
  const f = beobachteFehler(eins);
  await unberuehrtNeuLaden(eins);
  const dialog = await projekteOeffnen(eins);
  await expect(dialog).not.toContainText("Aus dem anderen Fenster");

  // Das zweite Fenster ist hier simuliert: Es schreibt ein Projekt in den gemeinsamen Browserspeicher.
  const zwei = await context.newPage();
  await zwei.goto("./");
  await zwei.evaluate(() => {
    const vorhandene = Object.keys(localStorage).filter((k) => k.startsWith("codelia.projekt."));
    const kopie = JSON.parse(localStorage.getItem(vorhandene[0]) as string);
    kopie.id = "fremdes-projekt";
    kopie.name = "Aus dem anderen Fenster";
    kopie.rev = (kopie.rev ?? 0) + 5; // andere Versionsnummer als das offene Projekt: Die Warnung darf trotzdem nicht kommen
    localStorage.setItem("codelia.projekt.fremdes-projekt", JSON.stringify(kopie));
  });

  await expect(dialog).toContainText("Aus dem anderen Fenster");
  await expect(dialog).toBeVisible();
  // Ein fremdes Projekt ist keine Warnung für das offene.
  await eins.waitForTimeout(500); // Dass etwas nicht erscheint, lässt sich nur nach einer Wartezeit sagen.
  await expect(eins.locator(".save-recovery")).toHaveCount(0);
  expect(f.fehler).toEqual([]);
});

test("Wird das offene Projekt in einem anderen Fenster gelöscht, warnt die Leiste sofort, auch ohne eigene Änderung", async ({ context }) => {
  const eins = await context.newPage();
  const f = beobachteFehler(eins);
  const projektId = await unberuehrtNeuLaden(eins);
  const zwei = await context.newPage();
  await zwei.goto("./");
  await zwei.evaluate((id) => localStorage.removeItem(`codelia.projekt.${id}`), projektId);
  await expect(eins.getByRole("alert").filter({ hasText: "in einem anderen Fenster gelöscht" })).toBeVisible();
  expect(f.fehler).toEqual([]);
});

test("Erhöht ein anderes Fenster die Versionsnummer des offenen Projekts, warnt die Leiste sofort, auch ohne eigene Änderung", async ({ context }) => {
  const eins = await context.newPage();
  const f = beobachteFehler(eins);
  const projektId = await unberuehrtNeuLaden(eins);
  const zwei = await context.newPage();
  await zwei.goto("./");
  await zwei.evaluate((id) => {
    const schluessel = `codelia.projekt.${id}`;
    const projekt = JSON.parse(localStorage.getItem(schluessel) as string);
    projekt.rev = (projekt.rev ?? 0) + 5;
    localStorage.setItem(schluessel, JSON.stringify(projekt));
  }, projektId);
  await expect(eins.getByRole("alert").filter({ hasText: "in einem anderen Fenster geändert" })).toBeVisible();
  expect(f.fehler).toEqual([]);
});
