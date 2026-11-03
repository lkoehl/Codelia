// Galerie: dieselben Zustände der App bei vier Bildschirmgrößen als Bilder (galerie/*.png) und
// ein Bericht über Layoutprobleme: waagerechtes Scrollen, zu kleine Tippflächen auf Touchgeräten.
// Gedacht zum Anschauen, nicht als Pixelvergleich: Bilder liest man mit dem Auge (oder dem Leser-Werkzeug).
//   npx playwright test galerie
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { ausprobieren, lernreiheOeffnen, projekteOeffnen, startApp } from "./helfer";

const GROESSEN = [
  { name: "handy", viewport: { width: 390, height: 844 }, touch: true, beamer: false },
  { name: "tablet", viewport: { width: 820, height: 1180 }, touch: true, beamer: false },
  { name: "laptop", viewport: { width: 1366, height: 768 }, touch: false, beamer: false },
  { name: "beamer", viewport: { width: 1920, height: 1080 }, touch: false, beamer: true },
];

const ORDNER = "galerie";
mkdirSync(ORDNER, { recursive: true });

interface Zustand {
  name: string;
  vorbereiten: (page: Page) => Promise<void>;
}

const ZUSTAENDE: Zustand[] = [
  { name: "start", vorbereiten: async () => {} },
  { name: "reihe4-zaehler", vorbereiten: async (page) => { await lernreiheOeffnen(page, 4); } },
  { name: "reihe11-funktion", vorbereiten: async (page) => { await lernreiheOeffnen(page, 11); } },
  {
    name: "projekte-beispiele",
    vorbereiten: async (page) => {
      const dialog = await projekteOeffnen(page);
      await dialog.getByRole("tab", { name: "Beispiele" }).click();
    },
  },
  {
    name: "lehrkraft-aufgabe",
    vorbereiten: async (page) => {
      const dialog = await projekteOeffnen(page);
      await dialog.locator("summary", { hasText: "Für Lehrkräfte" }).click();
      await dialog.getByRole("button", { name: /Als Aufgabe für die Klasse speichern/ }).click();
      await expect(page.getByRole("dialog", { name: /Aufgabe für die Klasse/ })).toBeVisible();
    },
  },
  {
    name: "schritt-fuer-schritt",
    vorbereiten: async (page) => {
      await lernreiheOeffnen(page, 7);
      // Auf schmalen Geräten liegt der Simulator hinter dem Reiter „Simulator“.
      const reiter = page.getByRole("button", { name: "Simulator", exact: true });
      if (await reiter.isVisible()) await reiter.click();
      await page.getByLabel("Tempo des Simulators").selectOption("schritt");
      await ausprobieren(page).click();
      await expect(page.getByRole("button", { name: "Weiter" })).toBeVisible();
      await page.getByRole("button", { name: "Weiter" }).click();
      await page.getByRole("button", { name: "Weiter" }).click();
    },
  },
  {
    name: "simulator-reiter",
    vorbereiten: async (page) => {
      const reiter = page.getByRole("button", { name: "Simulator", exact: true });
      if (await reiter.isVisible()) await reiter.click();
    },
  },
  {
    name: "ueber",
    vorbereiten: async (page) => {
      await page.getByRole("button", { name: /Über Codelia/ }).click();
      const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "Gerät prüfen" }).click();
      await expect(dialog.getByRole("list", { name: "Ergebnis des Gerätechecks" })).toBeVisible();
    },
  },
];

for (const groesse of GROESSEN) {
  test.describe(`Galerie ${groesse.name}`, () => {
    test.use({ viewport: groesse.viewport, hasTouch: groesse.touch, isMobile: groesse.touch, deviceScaleFactor: 1 });

    for (const zustand of ZUSTAENDE) {
      test(zustand.name, async ({ page }) => {
        await startApp(page);
        if (groesse.beamer) await page.getByRole("button", { name: "Beamer-Ansicht" }).click();
        await zustand.vorbereiten(page);
        await page.waitForTimeout(400); // Animationen und Blockly-Layout setzen lassen
        await page.screenshot({ path: `${ORDNER}/${groesse.name}-${zustand.name}.png` });

        // Layoutprüfung 1: Die Seite darf nicht waagerecht scrollen.
        const breiten = await page.evaluate(() => ({ inhalt: document.documentElement.scrollWidth, fenster: window.innerWidth }));
        expect.soft(breiten.inhalt, `waagerechtes Scrollen bei ${groesse.name}/${zustand.name}`).toBeLessThanOrEqual(breiten.fenster);

        // Layoutprüfung 2 (nur Touchgeräte): Tippflächen mindestens 44 × 44 Pixel. Das Ergebnis ist ein Bericht.
        if (groesse.touch) {
          const zuKlein = await page.evaluate(() => {
            const treffer: string[] = [];
            const kandidaten = document.querySelectorAll<HTMLElement>('button, select, input:not([type="hidden"]), [role="button"], a[href], summary');
            for (const e of kandidaten) {
              // Blockly zeichnet die Arbeitsfläche selbst; geprüft wird nur die eigene Oberfläche.
              if (e.closest(".blocklySvg, .blocklyWidgetDiv, .blocklyDropDownDiv, .blocklyToolboxDiv, .blocklyFlyout")) continue;
              const r = e.getBoundingClientRect();
              if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
              if (r.width < 44 || r.height < 44) {
                const name = e.getAttribute("aria-label") || e.getAttribute("title") || e.innerText?.trim().slice(0, 30) || e.className;
                treffer.push(`${e.tagName.toLowerCase()} „${name}“ ${Math.round(r.width)}×${Math.round(r.height)}`);
              }
            }
            return treffer;
          });
          writeFileSync(`${ORDNER}/${groesse.name}-${zustand.name}.zielgroessen.json`, JSON.stringify(zuKlein, null, 2));
        }
      });
    }
  });
}
