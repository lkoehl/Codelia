// Lückentests für die Erweiterungen: das Panel öffnen und schließen, Hardware und Zusatzbereiche hinzufügen und entfernen
// (mit Sperre, solange Blöcke dazu im Programm liegen), das Speichern danach und die Auswahl im Werkzeugkasten, die den
// Neubau überlebt. Sie halten fest, was beim Umbau von App.tsx in useErweiterungsPanel und useWerkzeugkasten erhalten
// bleiben muss. Die Sperre bei einer eingeschränkten Aufgabe prüft befunde.spec.ts.
import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, erwarteHinweis, merkeHinweise, neuLaden, startApp, zustand } from "./helfer";

// Ohne Service Worker kommt nie der Hinweis „Codelia läuft jetzt auch ohne Internet.“ dazwischen.
test.use({ serviceWorkers: "block" });

/**
 * Startet die App und wartet, bis das Startprojekt gespeichert ist. Sonst steht beim Start noch ein Autosave aus, der ein
 * Hinzufügen kurz danach ohnehin mitschreibt, und der Test sähe nicht, ob das Hinzufügen selbst speichert.
 */
async function startGespeichert(page: Page): Promise<void> {
  await startApp(page);
  await expect.poll(async () => (await zustand(page)).ungesichert, { message: "das Startprojekt ist gespeichert" }).toBe(false);
}

const panel = (page: Page) => page.getByRole("region", { name: "Erweiterungen" });
const reiter = (page: Page, name: string) => page.getByRole("treeitem", { name, exact: true });

async function panelOeffnen(page: Page) {
  await reiter(page, "Erweiterungen").click();
  await expect(panel(page)).toBeVisible();
  return panel(page);
}

/** Was im Browserspeicher beim Projekt steht (nicht, wie es im Arbeitsraum aussieht). */
async function gespeicherteAuswahl(page: Page): Promise<{ erweiterungen: string[]; zusatzbereiche: string[] } | null> {
  const id = (await zustand(page)).projektId;
  return page.evaluate((projektId) => {
    const roh = localStorage.getItem(`codelia.projekt.${projektId}`);
    if (roh === null) return null;
    const projekt = JSON.parse(roh) as { erweiterungen?: string[]; zusatzbereiche?: string[] };
    return { erweiterungen: projekt.erweiterungen ?? [], zusatzbereiche: projekt.zusatzbereiche ?? [] };
  }, id);
}

interface Block { dispose(heilen: boolean): void; moveBy(x: number, y: number): void; initSvg(): void; render(): void }
interface Raum { newBlock(typ: string): Block; getBlocksByType(typ: string, sortiert: boolean): Block[] }
const raum = (w: unknown) => (w as { __codelia: { workspace: Raum } }).__codelia.workspace;

/** Legt einen Block dieses Typs lose in den Arbeitsraum. */
function legeBlockAb(page: Page, typ: string): Promise<void> {
  return page.evaluate(
    `((typ) => { const b = (${raum.toString()})(window).newBlock(typ); b.initSvg(); b.render(); b.moveBy(300, 200); })(${JSON.stringify(typ)})`,
  ) as Promise<void>;
}

/**
 * Entfernt alle Blöcke dieses Typs aus dem Arbeitsraum und wartet, bis das Projekt danach gespeichert ist: Ein noch
 * ausstehender Autosave der Blockänderung schriebe sonst das Entfernen der Erweiterung mit, und der Test sähe nicht, ob das
 * Entfernen selbst speichert.
 */
async function nimmBlockWeg(page: Page, typ: string): Promise<void> {
  await page.evaluate(
    `((typ) => (${raum.toString()})(window).getBlocksByType(typ, false).forEach((b) => b.dispose(false)))(${JSON.stringify(typ)})`,
  );
  await expect.poll(async () => (await zustand(page)).ungesichert, { message: "die Blockänderung ist gespeichert" }).toBe(false);
}

test("Panel: Der Reiter „Erweiterungen“ öffnet es, Schließen und Escape schließen es wieder, der Fokus geht in den Werkzeugkasten zurück", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await expect(panel(page)).toHaveCount(0);

  await panelOeffnen(page);
  await expect(page.getByRole("button", { name: "Erweiterungen schließen" })).toBeFocused();
  await page.getByRole("button", { name: "Erweiterungen schließen" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(reiter(page, "Erweiterungen")).not.toHaveAttribute("aria-selected", "true");
  await expect(page.locator('[role="tree"]').first()).toBeFocused();

  await panelOeffnen(page);
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  // Wer einen anderen Reiter wählt, schließt das Panel ebenfalls.
  await panelOeffnen(page);
  await reiter(page, "Variablen").click();
  await expect(panel(page)).toHaveCount(0);
  expect(f.fehler).toEqual([]);
});

test("Hardware hinzufügen: Der Reiter erscheint im Werkzeugkasten, das Projekt wird gespeichert und überlebt das Neuladen", async ({ page }) => {
  const f = beobachteFehler(page);
  await startGespeichert(page);
  await expect(reiter(page, "CO₂-Sensor")).toHaveCount(0);
  const karten = await panelOeffnen(page);
  const karte = karten.getByRole("button", { name: "CO₂-Sensor hinzufügen" });
  await expect(karte).toHaveAttribute("aria-pressed", "false");
  await karte.click();

  await expect(reiter(page, "CO₂-Sensor")).toBeVisible();
  await expect(karten.getByRole("button", { name: "CO₂-Sensor entfernen" })).toHaveAttribute("aria-pressed", "true");
  // Ohne weitere Eingabe: Das Hinzufügen selbst plant das Speichern.
  await expect.poll(async () => (await gespeicherteAuswahl(page))?.erweiterungen, { message: "die Erweiterung steht im Speicher" }).toEqual(["co2"]);
  expect((await zustand(page)).ungesichert).toBe(false);

  await neuLaden(page);
  await expect(reiter(page, "CO₂-Sensor")).toBeVisible();
  expect(f.fehler).toEqual([]);
});

test("Hardware entfernen: Solange ein Block der Erweiterung im Programm liegt, bleibt sie mit einer Meldung; danach geht es und die Meldung bestätigt es", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startGespeichert(page);
  await panelOeffnen(page);
  await panel(page).getByRole("button", { name: "CO₂-Sensor hinzufügen" }).click();
  await expect(reiter(page, "CO₂-Sensor")).toBeVisible();
  await expect.poll(async () => (await gespeicherteAuswahl(page))?.erweiterungen, { message: "die Erweiterung steht im Speicher" }).toEqual(["co2"]);
  await legeBlockAb(page, "codelia_scd40");

  await panel(page).getByRole("button", { name: "CO₂-Sensor entfernen" }).click();
  await erwarteHinweis(hinweise, "Entferne zuerst die CO₂-Sensor-Blöcke aus deinem Programm.");
  await expect(reiter(page, "CO₂-Sensor")).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "CO₂-Sensor entfernen" })).toHaveAttribute("aria-pressed", "true");
  expect((await gespeicherteAuswahl(page))?.erweiterungen).toEqual(["co2"]);

  await nimmBlockWeg(page, "codelia_scd40");
  await panel(page).getByRole("button", { name: "CO₂-Sensor entfernen" }).click();
  await erwarteHinweis(hinweise, "CO₂-Sensor wurde entfernt.");
  await expect(reiter(page, "CO₂-Sensor")).toHaveCount(0);
  await expect.poll(async () => (await gespeicherteAuswahl(page))?.erweiterungen, { message: "das Entfernen steht im Speicher" }).toEqual([]);
  expect(f.fehler).toEqual([]);
});

test("Zusatzbereich ein- und ausschalten: Reiter und Speicher folgen, mit Sperre bei vorhandenen Blöcken", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startGespeichert(page);
  await expect(reiter(page, "Funk")).toHaveCount(0);
  await panelOeffnen(page);

  await panel(page).getByRole("button", { name: "Funk hinzufügen" }).click();
  await expect(reiter(page, "Funk")).toBeVisible();
  await expect.poll(async () => (await gespeicherteAuswahl(page))?.zusatzbereiche, { message: "der Bereich steht im Speicher" }).toEqual(["funk"]);

  await legeBlockAb(page, "codelia_radio_send");
  await panel(page).getByRole("button", { name: "Funk entfernen" }).click();
  await erwarteHinweis(hinweise, "Entferne zuerst die Funk-Blöcke aus deinem Programm.");
  await expect(reiter(page, "Funk")).toBeVisible();
  expect((await gespeicherteAuswahl(page))?.zusatzbereiche).toEqual(["funk"]);

  await nimmBlockWeg(page, "codelia_radio_send");
  await panel(page).getByRole("button", { name: "Funk entfernen" }).click();
  await erwarteHinweis(hinweise, "Funk wurde entfernt.");
  await expect(reiter(page, "Funk")).toHaveCount(0);
  await expect.poll(async () => (await gespeicherteAuswahl(page))?.zusatzbereiche, { message: "das Ausschalten steht im Speicher" }).toEqual([]);
  expect(f.fehler).toEqual([]);
});

test("Werkzeugkasten-Neubau: Der offene Reiter „Erweiterungen“ bleibt ausgewählt, das Panel bleibt offen", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await panelOeffnen(page);
  await expect(reiter(page, "Erweiterungen")).toHaveAttribute("aria-selected", "true");

  // Jedes Hinzufügen baut den Werkzeugkasten neu auf; die Auswahl darf dabei nicht verloren gehen.
  for (const name of ["Ultraschall-Sensor", "ServoBoard"]) {
    await panel(page).getByRole("button", { name: `${name} hinzufügen` }).click();
    await expect(reiter(page, name)).toBeVisible();
    await expect(panel(page)).toBeVisible();
    await expect(reiter(page, "Erweiterungen")).toHaveAttribute("aria-selected", "true");
  }
  expect(f.fehler).toEqual([]);
});
