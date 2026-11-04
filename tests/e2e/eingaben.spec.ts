// Eingaben am Simulator: der Knopf „A+B“ im Bild (Phase 5 der Roadmap). Ob der Block „Taste A+B“ richtig rechnet, steht
// in scripts/regressioncheck.mjs.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { lernreiheOeffnen, startApp } from "./helfer";

const taster = (page: Page) =>
  page.evaluate(() => (window as unknown as { __codelia: { maschine: { taster: { a: boolean; b: boolean } } } }).__codelia.maschine.taster);

/**
 * Drückt wie eine Hand: Maus in die Mitte der Fläche, nach unten, (Prüfung), nach oben. Trifft die Maus etwas anderes, das über
 * dem Knopf liegt, kommt beim Knopf nichts an und die Prüfung scheitert. Ein künstliches Ereignis (`dispatchEvent`) würde das nicht merken.
 */
async function druecken(page: Page, knopf: Locator, waehrendGedrueckt: () => Promise<void>): Promise<void> {
  await knopf.scrollIntoViewIfNeeded();
  const kasten = await knopf.boundingBox();
  if (!kasten) throw new Error("Der Knopf hat keine Fläche");
  await page.mouse.move(kasten.x + kasten.width / 2, kasten.y + kasten.height / 2);
  await page.mouse.down();
  try {
    await waehrendGedrueckt();
  } finally {
    await page.mouse.up();
  }
}

test("Der Knopf „A+B“ im Bild drückt beide Tasten zugleich und lässt beide wieder los", async ({ page }) => {
  await startApp(page);
  const knopf = page.getByRole("button", { name: "Tasten A+B zusammen" });
  await expect(knopf).toBeVisible();
  await druecken(page, knopf, async () => {
    expect(await taster(page)).toEqual({ a: true, b: true });
  });
  expect(await taster(page)).toEqual({ a: false, b: false });
  // Mit der Tastatur: Leertaste hält beide, Loslassen gibt sie frei.
  await knopf.focus();
  await page.keyboard.down(" ");
  expect(await taster(page)).toEqual({ a: true, b: true });
  await page.keyboard.up(" ");
  expect(await taster(page)).toEqual({ a: false, b: false });
  // Die einzelnen Tasten bleiben einzeln.
  await druecken(page, page.getByRole("button", { name: "Taste A", exact: true }), async () => {
    expect(await taster(page)).toEqual({ a: true, b: false });
  });
  expect(await taster(page)).toEqual({ a: false, b: false });
});

// Auf dem Handy trifft ein Finger, keine Maus: Jede Fläche im Simulator muss groß genug sein (WCAG 2.2: Zielgröße mindestens 24 × 24).
test.describe("Handy: Bedienflächen im Simulator", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  const MINDESTMASS = 24;
  const EMPFOHLEN = 44;

  // Programm 3 hat Tasten, 6 den Lichtsensor mit Regler, 10 den Funk mit Eingabefeldern: Zusammen zeigen sie die meisten Bedienflächen.
  for (const programm of [3, 6, 10]) {
    test(`Alle Bedienflächen sind mindestens 24 × 24 Pixel groß, „A+B“ so hoch wie A und B (Lernreihe ${programm})`, async ({ page }) => {
      await startApp(page);
      await lernreiheOeffnen(page, programm);
      await page.getByRole("button", { name: "Simulator", exact: true }).click();
      await expect(page.getByRole("button", { name: "Tasten A+B zusammen" })).toBeVisible();
      const flaechen = await page.locator(".sim-panel").evaluate((panel) => {
        const kandidaten = panel.querySelectorAll<HTMLElement>('button, select, input:not([type="hidden"]), [role="button"], a[href], summary');
        return [...kandidaten]
          .map((e) => ({ name: e.getAttribute("aria-label") || e.innerText?.trim().slice(0, 30) || e.className || e.tagName, ...e.getBoundingClientRect().toJSON() }))
          .filter((r) => r.width > 0 && r.height > 0)
          .map((r) => ({ name: String(r.name), breite: Math.round(r.width), hoehe: Math.round(r.height) }));
      });
      expect(flaechen.length, "gefundene Bedienflächen").toBeGreaterThan(8);
      expect(flaechen.filter((f) => f.breite < MINDESTMASS || f.hoehe < MINDESTMASS), `Flächen unter ${MINDESTMASS} × ${MINDESTMASS} Pixeln`).toEqual([]);
      const mass = (name: string) => flaechen.find((f) => f.name === name)!;
      const ab = mass("Tasten A+B zusammen");
      expect(ab.hoehe, "Höhe von A+B gegen Taste A").toBeGreaterThanOrEqual(mass("Taste A").hoehe);
      expect(ab.hoehe, "Höhe von A+B gegen Taste B").toBeGreaterThanOrEqual(mass("Taste B").hoehe);
      // Unter 44 Pixeln bleibt ein Bericht, wie in der Galerie (galerie.spec.ts): kein Fehler, aber gut zu wissen.
      mkdirSync("galerie", { recursive: true });
      writeFileSync(
        `galerie/handy-simulator-bedienflaechen-reihe${programm}.json`,
        JSON.stringify(flaechen.filter((f) => f.breite < EMPFOHLEN || f.hoehe < EMPFOHLEN).map((f) => `${f.name} ${f.breite}×${f.hoehe}`), null, 2),
      );
    });
  }
});
