// Lückentests für das Fenster „Neue Variable“ und „Neue Liste“: leerer und doppelter Name, Typwahl, der Deklarationsblock
// im Startblock und was beim erneuten Öffnen zurückgesetzt ist. Sie halten fest, was beim Umbau von App.tsx in einen
// eigenen Hook (useVariablenDialog) erhalten bleiben muss. Die Tastaturführung des Fensters prüft a11y.spec.ts.
import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, blockAnzahl, startApp } from "./helfer";

// Ohne Service Worker kommt nie der Hinweis „Codelia läuft jetzt auch ohne Internet.“ dazwischen.
test.use({ serviceWorkers: "block" });

interface Arbeitsraum {
  getAllVariables(): { name: string; type: string; getId(): string }[];
  getBlocksByType(typ: string, sortiert: boolean): { getFieldValue(feld: string): string; getRootBlock(): { type: string } }[];
}
const arbeitsraum = (w: unknown) => (w as { __codelia: { workspace: Arbeitsraum } }).__codelia.workspace;

/** Alle Variablen des Arbeitsraums als „Name:Typ“, in der Reihenfolge des Anlegens. */
function variablenImArbeitsraum(page: Page): Promise<string[]> {
  return page.evaluate(`(${arbeitsraum.toString()})(window).getAllVariables().map((v) => v.name + ":" + v.type)`) as Promise<string[]>;
}

/** Wie viele Deklarationsblöcke dieses Typs hängen in der Kette unter dem Startblock? */
function deklarationen(page: Page, blockTyp: string): Promise<number> {
  return page.evaluate(
    `((typ) => (${arbeitsraum.toString()})(window).getBlocksByType(typ, false).filter((b) => b.getRootBlock().type === "codelia_on_start").length)(${JSON.stringify(blockTyp)})`,
  ) as Promise<number>;
}

async function reiterOeffnen(page: Page, name: string): Promise<void> {
  await page.locator(".blocklyTreeRow", { hasText: name }).first().click();
}

async function variableDialogOeffnen(page: Page) {
  const knopf = page.locator(".blocklyFlyoutButton", { hasText: "Neue Variable anlegen" }).first();
  // Nach „Abbrechen“ steht der Reiter noch offen; ein zweiter Klick darauf würde ihn schließen.
  if (!(await knopf.isVisible())) await reiterOeffnen(page, "Variablen");
  await knopf.click();
  const dialog = page.getByRole("dialog", { name: "Neue Variable" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("Neue Variable: Ein leerer Name zeigt einen Fehler, das Fenster bleibt offen und es entsteht nichts", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const vorher = await blockAnzahl(page);
  const dialog = await variableDialogOeffnen(page);
  await dialog.getByRole("button", { name: "Variable erstellen" }).click();
  await expect(dialog).toContainText("Gib deiner Variable einen Namen.");
  await expect(dialog).toBeVisible();
  // Nur Leerzeichen zählen wie ein leerer Name.
  await dialog.getByLabel("Name").fill("   ");
  await dialog.getByRole("button", { name: "Variable erstellen" }).click();
  await expect(dialog).toContainText("Gib deiner Variable einen Namen.");
  expect(await variablenImArbeitsraum(page)).toEqual([]);
  expect(await blockAnzahl(page)).toBe(vorher);
  expect(f.fehler).toEqual([]);
});

test("Neue Variable: Ein Name, den es schon gibt, wird abgelehnt, auch in anderer Groß- und Kleinschreibung (Umlaute nach deutschen Regeln)", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  let dialog = await variableDialogOeffnen(page);
  await dialog.getByLabel("Name").fill("Ärger");
  await dialog.getByRole("button", { name: "Variable erstellen" }).click();
  await expect(dialog).toBeHidden();

  dialog = await variableDialogOeffnen(page);
  await dialog.getByLabel("Name").fill("ÄRGER");
  await dialog.getByRole("button", { name: "Variable erstellen" }).click();
  await expect(dialog).toContainText("Die Variable „ÄRGER“ gibt es bereits.");
  await expect(dialog).toBeVisible();
  expect(await variablenImArbeitsraum(page)).toEqual(["Ärger:Zahl"]);

  // Tippen räumt die Fehlermeldung weg; ein anderer Name geht durch.
  await dialog.getByLabel("Name").fill("Ärger2");
  await expect(dialog).not.toContainText("gibt es bereits");
  await dialog.getByRole("button", { name: "Variable erstellen" }).click();
  await expect(dialog).toBeHidden();
  expect(await variablenImArbeitsraum(page)).toEqual(["Ärger:Zahl", "Ärger2:Zahl"]);
  expect(f.fehler).toEqual([]);
});

test("Neue Variable: Der gewählte Typ wird übernommen und der Deklarationsblock hängt im Startblock", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  expect(await deklarationen(page, "codelia_var_number_declare")).toBe(0);

  let dialog = await variableDialogOeffnen(page);
  await expect(dialog.getByRole("radio", { name: "Zahl" })).toBeChecked();
  await dialog.getByLabel("Name").fill("Punkte");
  await dialog.getByRole("button", { name: "Variable erstellen" }).click();
  await expect(dialog).toBeHidden();

  dialog = await variableDialogOeffnen(page);
  await dialog.getByRole("radio", { name: "Text" }).check();
  await dialog.getByLabel("Name").fill("Gruss");
  await dialog.getByRole("button", { name: "Variable erstellen" }).click();
  await expect(dialog).toBeHidden();

  expect(await variablenImArbeitsraum(page)).toEqual(["Punkte:Zahl", "Gruss:Text"]);
  expect(await deklarationen(page, "codelia_var_number_declare")).toBe(1);
  expect(await deklarationen(page, "codelia_var_text_declare")).toBe(1);
  // Nach dem Anlegen ist der Reiter abgewählt (die Auswahl wird gelöscht), der Werkzeugkasten zeigt keinen Flyout mehr.
  await expect(page.locator(".blocklyFlyout .blocklyFlyoutButton:visible")).toHaveCount(0);
  expect(f.fehler).toEqual([]);
});

test("Neue Variable: Beim erneuten Öffnen sind Name, Fehler und Typ zurückgesetzt, auch nach Abbrechen", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  let dialog = await variableDialogOeffnen(page);
  await dialog.getByRole("radio", { name: "Farbe" }).check();
  await dialog.getByRole("button", { name: "Variable erstellen" }).click(); // leerer Name: Fehler
  await dialog.getByLabel("Name").fill("Halbfertig");
  await expect(dialog).not.toContainText("Gib deiner Variable einen Namen.");
  await dialog.getByRole("button", { name: "Variable erstellen" }).click(); // diesmal klappt es
  await expect(dialog).toBeHidden();

  dialog = await variableDialogOeffnen(page);
  await expect(dialog.getByLabel("Name")).toHaveValue("");
  await expect(dialog.getByRole("radio", { name: "Zahl" })).toBeChecked();
  await dialog.getByRole("radio", { name: "Wahrheitswert" }).check();
  await dialog.getByLabel("Name").fill("Entwurf");
  await dialog.getByRole("button", { name: "Variable erstellen" }).click();
  await expect(dialog).toBeHidden();

  // Abbrechen löscht nichts, aber das nächste Öffnen beginnt wieder leer.
  dialog = await variableDialogOeffnen(page);
  await dialog.getByLabel("Name").fill("Nie angelegt");
  await dialog.getByRole("radio", { name: "Text" }).check();
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await expect(dialog).toBeHidden();
  dialog = await variableDialogOeffnen(page);
  await expect(dialog.getByLabel("Name")).toHaveValue("");
  await expect(dialog.getByRole("radio", { name: "Zahl" })).toBeChecked();
  expect(await variablenImArbeitsraum(page)).toEqual(["Halbfertig:Farbe", "Entwurf:Wahrheitswert"]);
  expect(f.fehler).toEqual([]);
});

test("Neue Liste: Das Fenster hat keine Typwahl, der Name wird geprüft, die Liste bekommt den Typ „Liste“ und eine Deklaration", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  // Ein Fehler im Variablenfenster darf nicht ins Listenfenster hinübergehen.
  const variablenFenster = await variableDialogOeffnen(page);
  await variablenFenster.getByRole("button", { name: "Variable erstellen" }).click();
  await expect(variablenFenster).toContainText("Gib deiner Variable einen Namen.");
  await variablenFenster.getByRole("button", { name: "Abbrechen" }).click();
  await expect(variablenFenster).toBeHidden();
  // Der Reiter „Listen“ ist ein Zusatzbereich und muss erst hinzugefügt werden.
  await reiterOeffnen(page, "Erweiterungen");
  await page.getByRole("button", { name: "Listen hinzufügen" }).click();
  await reiterOeffnen(page, "Listen");
  await page.locator(".blocklyFlyoutButton", { hasText: "Neue Liste anlegen" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Neue Liste" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(dialog.getByLabel("Name")).toHaveValue("");

  await dialog.getByRole("button", { name: "Liste erstellen" }).click();
  await expect(dialog).toContainText("Gib deiner Variable einen Namen.");
  await dialog.getByLabel("Name").fill("Messwerte");
  await dialog.getByRole("button", { name: "Liste erstellen" }).click();
  await expect(dialog).toBeHidden();
  expect(await variablenImArbeitsraum(page)).toEqual(["Messwerte:Liste"]);
  expect(await deklarationen(page, "codelia_list_declare")).toBe(1);
  expect(f.fehler).toEqual([]);
});
