// Die Projektsitzung: ein Projekt anlegen, kopieren, aus der Liste oder den Beispielen öffnen, und was dabei mit dem
// bisherigen Projekt, mit anderen Fenstern und mit Blöcken passiert, die diese Version nicht kennt. Die Tests halten
// fest, was beim Umbau von App.tsx in einen eigenen Hook (wechsleZu und Verwandte) erhalten bleiben muss.
import { expect, test, type Page } from "@playwright/test";
import {
  anzeigetext, beobachteFehler, blockAnzahl, erwarteHinweis, imSpeicher, merkeHinweise, projekteOeffnen, projektName,
  setzeAnzeigetext, startApp, zustand,
} from "./helfer";

const STARTBLOCK = { type: "codelia_on_start", id: "start-x", x: 40, y: 40 };
const arbeitsraum = (...bloecke: object[]) => ({ blocks: { languageVersion: 0, blocks: bloecke } });

/** Ein Projekt, wie es im Browserspeicher steht. Ältere Zeit als jedes frisch angelegte, damit die Liste eindeutig sortiert ist. */
function gespeichert(id: string, name: string, zusatz: object = {}) {
  return {
    id, name, formatVersion: 4, geaendertAm: "2026-11-01T10:00:00.000Z", rev: 1,
    workspace: arbeitsraum(STARTBLOCK),
    ...zusatz,
  };
}

/** Legt ein Projekt in den Browserspeicher der laufenden Seite, ohne dass die App davon erfährt (kein Speicherereignis in dieser Seite). */
function legeAb(page: Page, projekt: { id: string }): Promise<void> {
  return page.evaluate((p) => localStorage.setItem(`codelia.projekt.${p.id}`, JSON.stringify(p)), projekt);
}

const rohImSpeicher = (page: Page, id: string) => page.evaluate((i) => localStorage.getItem(`codelia.projekt.${i}`), id);

/** Öffnet im Fenster „Projekte“ das Projekt mit genau diesem Namen. */
async function ausListeOeffnen(page: Page, name: string): Promise<void> {
  const dialog = page.getByRole("dialog", { name: "Projekte" });
  await dialog.locator(".projekt-oeffnen").filter({ has: page.locator(".projekt-name", { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }) }).click();
}

async function neuesProjekt(page: Page): Promise<void> {
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Neues Projekt" }).click();
  await expect(dialog).toBeHidden();
}

test("Neues Projekt: eigener Name, das Startprogramm, und das bisherige bleibt mit seinen Änderungen in der Liste", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await expect(projektName(page)).toHaveValue("Mein Programm");
  const altId = (await zustand(page)).projektId;
  await setzeAnzeigetext(page, "Altes Projekt");

  // Gleich danach wechseln: Der Wechsel muss die Änderung sichern, auch wenn das Autosave noch nicht dran war.
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Neues Projekt" }).click();
  await expect(dialog).toBeHidden();

  await expect(projektName(page)).toHaveValue("Mein Programm (2)");
  expect(await anzeigetext(page)).toBe("Hallo!");
  const neu = await zustand(page);
  expect(neu.projektId).not.toBe(altId);
  expect(neu.projekte).toBe(2);
  expect((await imSpeicher(page, altId))?.text).toBe("Altes Projekt");

  const liste = await projekteOeffnen(page);
  await expect(liste.locator(".projekt-name")).toHaveText(["Mein Programm (2)", "Mein Programm"]);
  await expect(liste.locator("li.ist-offen .projekt-name")).toHaveText("Mein Programm (2)");
  // Zurück zum ersten: Es hat noch seinen Text.
  await ausListeOeffnen(page, "Mein Programm");
  await expect(projektName(page)).toHaveValue("Mein Programm");
  expect(await anzeigetext(page)).toBe("Altes Projekt");
  expect(f.fehler).toEqual([]);
});

test("Kopie anlegen: Name mit „Kopie“, Blöcke, Erweiterungen, Zusatzbereiche, Stufe und Aufgabe kommen mit, das Original bleibt", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const aufgabe = {
    id: "sitzung-aufgabe", titel: "Meine Aufgabe", schritte: ["Schritt eins"], start: arbeitsraum(STARTBLOCK),
  };
  await legeAb(page, gespeichert("vorlage", "Vorlage", {
    erweiterungen: ["co2"], zusatzbereiche: ["funk", "ton"], stufe: "einsteiger", aufgabe,
  }));
  const dialog = await projekteOeffnen(page);
  await ausListeOeffnen(page, "Vorlage");
  await expect(dialog).toBeHidden();
  await expect(projektName(page)).toHaveValue("Vorlage");
  expect(await zustand(page)).toMatchObject({ projektId: "vorlage", stufe: "einsteiger", aufgabeId: "sitzung-aufgabe" });
  const vorher = JSON.parse((await rohImSpeicher(page, "vorlage"))!);

  const werkzeuge = await projekteOeffnen(page);
  await werkzeuge.getByRole("button", { name: "Kopie anlegen" }).click();
  await expect(werkzeuge).toBeHidden();

  await expect(projektName(page)).toHaveValue("Vorlage Kopie");
  const kopie = await zustand(page);
  expect(kopie.projektId).not.toBe("vorlage");
  expect(kopie).toMatchObject({ stufe: "einsteiger", aufgabeId: "sitzung-aufgabe", projekte: 3 });
  const kopieGespeichert = JSON.parse((await rohImSpeicher(page, kopie.projektId))!);
  expect(kopieGespeichert).toMatchObject({
    name: "Vorlage Kopie", erweiterungen: ["co2"], zusatzbereiche: ["funk", "ton"], stufe: "einsteiger",
    aufgabe: { id: "sitzung-aufgabe", titel: "Meine Aufgabe" },
  });
  // Das Original ist nicht angefasst.
  expect(JSON.parse((await rohImSpeicher(page, "vorlage"))!)).toEqual(vorher);
  const liste = await projekteOeffnen(page);
  await expect(liste.locator(".projekt-name")).toContainText(["Vorlage Kopie", "Vorlage"]);
  expect(f.fehler).toEqual([]);
});

test("Beispiel öffnen: eigenes Projekt „Beispiel — …“ mit den Blöcken des Beispiels und der Meldung „ist bereit“", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const altId = (await zustand(page)).projektId;
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("tab", { name: "Beispiele" }).click();
  const beispiel = dialog.locator(".beispielliste:not(.lernreihe) li").filter({ hasText: "Funk: Sender" });
  await beispiel.getByRole("button", { name: "Öffnen" }).click();
  await expect(dialog).toBeHidden();

  await expect(projektName(page)).toHaveValue("Beispiel — Funk: Sender");
  await erwarteHinweis(hinweise, "„Beispiel — Funk: Sender“ ist bereit.");
  const programm = await page.evaluate(() => JSON.stringify((window as unknown as { __codelia: { getProgram(): unknown } }).__codelia.getProgram()));
  expect(programm).toContain("A sendet");
  expect(programm).not.toContain("HEART"); // das Herz des Startprogramms
  expect(await blockAnzahl(page)).toBeGreaterThan(5);
  expect((await zustand(page)).projektId).not.toBe(altId);
  // Das bisherige Projekt bleibt, und das Beispiel ist ein Projekt wie jedes andere.
  expect(await imSpeicher(page, altId)).not.toBeNull();
  expect((await zustand(page)).projekte).toBe(2);
  expect(f.fehler).toEqual([]);
});

test("Ein Projekt, das ein anderes Fenster offen hat, lässt sich nicht öffnen: Meldung, und das eigene bleibt, wie es war", async ({ context }) => {
  const eins = await context.newPage();
  const f = beobachteFehler(eins);
  const hinweise = await merkeHinweise(eins);
  await startApp(eins);
  await neuesProjekt(eins);
  await expect(projektName(eins)).toHaveValue("Mein Programm (2)");
  const idEins = (await zustand(eins)).projektId;

  // Das zweite Fenster findet das zuletzt benutzte belegt und nimmt das andere.
  const zwei = await context.newPage();
  await startApp(zwei);
  await expect(projektName(zwei)).toHaveValue("Mein Programm");
  await expect(zwei.locator(".toast")).toHaveCount(0);

  const dialog = await projekteOeffnen(eins);
  await ausListeOeffnen(eins, "Mein Programm");
  await erwarteHinweis(hinweise, /^Dieses Projekt ist in einem anderen Fenster offen\.$/);
  await expect(projektName(eins)).toHaveValue("Mein Programm (2)");
  expect((await zustand(eins)).projektId).toBe(idEins);
  await expect(dialog).toBeVisible();
  await expect(projektName(zwei)).toHaveValue("Mein Programm");
  expect(f.fehler).toEqual([]);
});

test("Ein Projekt, das es nicht mehr gibt, lässt sich nicht öffnen: Meldung, die Liste räumt sich auf, das eigene bleibt", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const eigene = (await zustand(page)).projektId;
  await legeAb(page, gespeichert("weg", "Gleich weg"));
  const dialog = await projekteOeffnen(page);
  await expect(dialog.locator(".projekt-name", { hasText: "Gleich weg" })).toBeVisible();
  // Ohne Speicherereignis in dieser Seite: Die Liste im Fenster kennt das Projekt noch.
  await page.evaluate(() => localStorage.removeItem("codelia.projekt.weg"));
  await ausListeOeffnen(page, "Gleich weg");

  await erwarteHinweis(hinweise, "Dieses Projekt lässt sich nicht öffnen.");
  await expect(dialog.locator(".projekt-name", { hasText: "Gleich weg" })).toHaveCount(0);
  await expect(dialog).toBeVisible();
  expect((await zustand(page)).projektId).toBe(eigene);
  expect(f.fehler).toEqual([]);
});

/** Ein Projekt mit einem Block, den es in dieser Version nicht gibt. */
const fremdesProjekt = () => gespeichert("fremd", "Fremdes Projekt", {
  workspace: arbeitsraum({ ...STARTBLOCK, next: { block: { type: "codelia_gibt_es_nicht", id: "unbekannt-1" } } }),
});

test("Unbekannte Blöcke: „Ohne diese Blöcke als Kopie öffnen“ legt eine gekürzte Kopie an, das Original bleibt unberührt", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const eigene = (await zustand(page)).projektId;
  await legeAb(page, fremdesProjekt());
  const original = await rohImSpeicher(page, "fremd");

  const dialog = await projekteOeffnen(page);
  await ausListeOeffnen(page, "Fremdes Projekt");
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("Ein Block fehlt in dieser Version");
  // Bis zur Antwort ändert sich nichts.
  expect((await zustand(page)).projektId).toBe(eigene);
  await frage.getByRole("button", { name: "Ohne diese Blöcke als Kopie öffnen" }).click();

  await expect(frage).toBeHidden();
  await expect(dialog).toBeHidden();
  await expect(projektName(page)).toHaveValue("Fremdes Projekt (gekürzt)");
  const kopie = await zustand(page);
  expect(kopie.projektId).not.toBe("fremd");
  expect(kopie.projektId).not.toBe(eigene);
  const kopieText = await rohImSpeicher(page, kopie.projektId);
  expect(kopieText).not.toBeNull();
  expect(kopieText).not.toContain("codelia_gibt_es_nicht");
  expect(await rohImSpeicher(page, "fremd")).toBe(original);
  expect(kopie.projekte).toBe(3);
  expect(f.fehler).toEqual([]);
});

test("Unbekannte Blöcke: „Abbrechen“ ändert nichts", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const vorher = await zustand(page);
  await legeAb(page, fremdesProjekt());
  const original = await rohImSpeicher(page, "fremd");

  const dialog = await projekteOeffnen(page);
  await ausListeOeffnen(page, "Fremdes Projekt");
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("Ein Block fehlt in dieser Version");
  await frage.getByRole("button", { name: "Abbrechen" }).click();

  await expect(frage).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(projektName(page)).toHaveValue("Mein Programm");
  expect((await zustand(page)).projektId).toBe(vorher.projektId);
  expect(await rohImSpeicher(page, "fremd")).toBe(original);
  expect((await zustand(page)).projekte).toBe(2); // das eigene und das fremde, keine Kopie
  expect(f.fehler).toEqual([]);
});

const LOSER_GRUND = "codelia_nicht_angestoepselt";

/** Für jeden Block „Anzeige löschen“ im Arbeitsraum: Ist er als lose markiert (ausgegraut mit Warnung)? */
function markierungen(page: Page): Promise<{ lose: boolean; warnung: boolean; grau: boolean }[]> {
  return page.evaluate((grund) => {
    const ws = (window as unknown as { __codelia: { workspace: { getBlocksByType(typ: string, sortiert: boolean): {
      getDisabledReasons(): Set<string>; getIcon(typ: string): unknown; getSvgRoot(): SVGElement;
    }[] } } }).__codelia.workspace;
    return ws.getBlocksByType("codelia_display_clear", false).map((b) => ({
      lose: b.getDisabledReasons().has(grund),
      warnung: b.getIcon("warning") !== undefined,
      grau: b.getSvgRoot().classList.contains("blocklyDisabled"),
    }));
  }, LOSER_GRUND);
}

const MIT_LOSEM_BLOCK = () => gespeichert("lose", "Mit losem Block", {
  workspace: arbeitsraum(STARTBLOCK, { type: "codelia_display_clear", id: "lose-1", x: 320, y: 200 }),
});

test("Lose Blöcke: Ein Block neben dem Startblock ist gleich nach dem Start markiert", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page, { speicher: { "codelia.projekt.lose": JSON.stringify(MIT_LOSEM_BLOCK()), "codelia.aktuell": "lose" } });
  await expect(projektName(page)).toHaveValue("Mit losem Block");
  // Gleich nach dem Laden, ohne dass jemand etwas angefasst hat: Das Markieren geschieht beim Laden selbst.
  expect(await markierungen(page)).toEqual([{ lose: true, warnung: true, grau: true }]);
  expect(f.fehler).toEqual([]);
});

test("Lose Blöcke: Auch ein aus der Liste geöffnetes Projekt ist gleich markiert, und am Startblock verliert der Block die Markierung", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await legeAb(page, MIT_LOSEM_BLOCK());
  const dialog = await projekteOeffnen(page);
  await ausListeOeffnen(page, "Mit losem Block");
  await expect(dialog).toBeHidden();
  await expect(projektName(page)).toHaveValue("Mit losem Block");
  expect(await markierungen(page)).toEqual([{ lose: true, warnung: true, grau: true }]);

  // Ein Strukturereignis (hier: der Block wird an den Startblock gehängt) räumt die Markierung wieder weg.
  await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { getBlocksByType(typ: string, sortiert: boolean): {
      nextConnection: { connect(c: unknown): void }; previousConnection: unknown;
    }[] } } }).__codelia.workspace;
    const start = ws.getBlocksByType("codelia_on_start", false)[0];
    const lose = ws.getBlocksByType("codelia_display_clear", false)[0];
    start.nextConnection.connect(lose.previousConnection);
  });
  await expect.poll(() => markierungen(page)).toEqual([{ lose: false, warnung: false, grau: false }]);
  expect(f.fehler).toEqual([]);
});

test("Neues Projekt beginnt mit der Stufe, die zuletzt gewählt wurde", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await expect(page.getByLabel(/^Stufe/)).toHaveValue("standard");
  await page.getByLabel(/^Stufe/).selectOption("alles");
  await neuesProjekt(page);
  await expect(projektName(page)).toHaveValue("Mein Programm (2)");
  await expect(page.getByLabel(/^Stufe/)).toHaveValue("alles");
  expect(f.fehler).toEqual([]);
});
