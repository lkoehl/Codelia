// Phase 5 der Roadmap: Schmale und kurze Bildschirme (Handy hochkant und quer). Die Bilder dazu liefert die Galerie
// (galerie.spec.ts); hier steht, was sich messen lässt.
import { expect, test } from "@playwright/test";
import { ausprobieren, lernreiheOeffnen, startApp } from "./helfer";

test.describe("Handy hochkant", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Der Werkzeugkasten zeigt Symbole mit kleinem Namen und lässt den Blöcken mehr als drei Viertel der Breite", async ({ page }) => {
    await startApp(page);
    const kasten = await page.locator(".blocklyToolboxDiv").evaluate((e) => e.getBoundingClientRect().width);
    expect(kasten, "Breite des Werkzeugkastens").toBeLessThan(390 * 0.25);
    // Die Namen bleiben für Screenreader und Tests erhalten, und jede Zeile ist groß genug zum Tippen.
    const anzeige = page.getByRole("treeitem", { name: "Anzeige" });
    await expect(anzeige).toBeVisible();
    for (const zeile of await page.getByRole("treeitem").all()) {
      const hoehe = await zeile.evaluate((e) => e.getBoundingClientRect().height);
      expect(hoehe, "Höhe einer Kategorie").toBeGreaterThanOrEqual(44);
    }
    // Ein Klick öffnet die Blöcke daneben, und sie liegen im Bild.
    await anzeige.click();
    const erster = page.locator(".blocklyFlyout .blocklyDraggable").first();
    await expect(erster).toBeVisible();
    const lage = await erster.evaluate((e) => e.getBoundingClientRect());
    expect(lage.left).toBeGreaterThanOrEqual(kasten - 1);
    expect(lage.left).toBeLessThan(390);
  });

  test("Schritt für Schritt: „Weiter“ steht auch im Reiter „Blöcke“, damit man dem markierten Block folgen kann", async ({ page }) => {
    await startApp(page);
    await lernreiheOeffnen(page, 1);
    const aktiverBlock = () => page.evaluate(() => (window as unknown as { __codelia: { maschine: { aktiverBlock: string | null } } }).__codelia.maschine.aktiverBlock);
    // Im Reiter „Simulator“ das Tempo wählen und starten, dann zurück zu den Blöcken.
    await page.getByRole("button", { name: "Simulator", exact: true }).click();
    await page.getByLabel("Tempo des Simulators").selectOption("schritt");
    await ausprobieren(page).click();
    await page.getByRole("button", { name: "Blöcke", exact: true }).click();
    const weiter = page.getByRole("button", { name: "Weiter", exact: true });
    await expect(weiter).toBeVisible();
    await expect(weiter).toHaveAttribute("aria-disabled", "false");
    const vorher = await aktiverBlock();
    await weiter.click();
    await expect.poll(aktiverBlock).not.toBe(vorher);
    // Wieder in den Simulator: Dort gibt es „Weiter“ wie bisher, im Editor ist der Knopf dann weg.
    await page.getByRole("button", { name: "Simulator", exact: true }).click();
    await expect(page.locator(".sim-tempo").getByRole("button", { name: "Weiter" })).toBeVisible();
    await expect(page.locator(".workspace-pane").getByRole("button", { name: "Weiter" })).toHaveCount(0);
  });

  test("Eine frisch geöffnete Aufgabe ist zugeklappt; „Aufgabe lesen“ klappt sie auf", async ({ page }) => {
    await startApp(page);
    await lernreiheOeffnen(page, 4);
    await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toBeVisible();
    await expect(page.getByText("Ziel:")).toBeHidden();
    await page.getByRole("button", { name: "Aufgabe lesen" }).click();
    await expect(page.getByText("Ziel:")).toBeVisible();
  });
});

test.describe("Handy quer", () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test("Eine frisch geöffnete Aufgabe ist zugeklappt, damit Platz für die Blöcke bleibt", async ({ page }) => {
    await startApp(page);
    await lernreiheOeffnen(page, 4);
    await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toBeVisible();
  });
});

test("Am Laptop bleibt der Werkzeugkasten breit und die neue Aufgabe offen", async ({ page }) => {
  await startApp(page);
  const kasten = await page.locator(".blocklyToolboxDiv").evaluate((e) => e.getBoundingClientRect().width);
  expect(kasten).toBeGreaterThan(200);
  await lernreiheOeffnen(page, 4);
  await expect(page.getByText("Ziel:")).toBeVisible();
  await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toHaveCount(0);
});
