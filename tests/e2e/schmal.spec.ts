// Phase 5 der Roadmap: Schmale und kurze Bildschirme (Handy hochkant und quer). Die Bilder dazu liefert die Galerie
// (galerie.spec.ts); hier steht, was sich messen lässt.
import { expect, test, type Page } from "@playwright/test";
import { ausprobieren, lernreiheOeffnen, startApp } from "./helfer";

/**
 * Wie viel Blockfläche (Breite × Höhe in Pixeln, ohne Werkzeugkasten) auf kleinen Bildschirmen mindestens bleiben muss.
 * Gemessen nach der Korrektur, mit zugeklappter Aufgabe: 375×667 → 311×342, 360×640 → 295×263, 844×390 → 501×212.
 * Vorher waren es bei 844×390 nur 189 Pixel Breite (Werkzeugkasten 264 und Seitenleiste 400 Pixel nahmen fast alles).
 * Die Grenzen liegen deutlich unter den gemessenen Werten, damit eine Verschiebung um ein paar Pixel nicht stört: Quer
 * (844 Pixel) bleiben 400 von 501 Pixeln, die Breite fällt mit der breiten Seitenleiste (25rem) auf 364 und mit dem alten
 * Werkzeugkasten auf 189 und wird so bemerkt. Die Höhe hängt vor allem an der Kopfleiste (bis 180 Pixel) und bleibt knapp.
 */
const MIN_BLOCKFLAECHE = { breite: 250, hoehe: 160 };
const MIN_BREITE_QUER = 400;

/** Die Namen der Hardware-Bereiche, die auch im schmalen Werkzeugkasten nicht in eine Zeile passen. */
const LANGE_NAMEN = ["Bodenfeuchtigkeit", "Ultraschall-Sensor"];

/** Die sichtbare Blockfläche, wie Blockly sie misst. */
const blockflaeche = (page: Page) =>
  page.evaluate(() => {
    const m = (window as unknown as { __codelia: { workspace: { getMetricsManager(): { getViewMetrics(z: boolean): { width: number; height: number } } } } })
      .__codelia.workspace.getMetricsManager().getViewMetrics(true);
    return { breite: Math.round(m.width), hoehe: Math.round(m.height) };
  });

/** Startet das Schritt-Tempo mit Programm 1 und wechselt zurück in den Reiter „Blöcke“, wo der schwebende „Weiter“ steht. */
async function schrittImEditor(page: Page): Promise<void> {
  await startApp(page);
  await lernreiheOeffnen(page, 1);
  await page.getByRole("button", { name: "Simulator", exact: true }).click();
  await page.getByLabel("Tempo des Simulators").selectOption("schritt");
  await ausprobieren(page).click();
  await page.getByRole("button", { name: "Blöcke", exact: true }).click();
  await expect(page.locator(".schritt-schweber")).toBeVisible();
}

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
    // Auch im Dokument: Der schwebende Knopf wird in dieser Ansicht gar nicht erst gebaut (nicht nur verborgen).
    await expect(page.locator(".workspace-pane .schritt-schweber")).toHaveCount(0);
  });

  test("Eine frisch geöffnete Aufgabe ist zugeklappt; „Aufgabe lesen“ klappt sie auf", async ({ page }) => {
    await startApp(page);
    await lernreiheOeffnen(page, 4);
    await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toBeVisible();
    await expect(page.getByText("Ziel:")).toBeHidden();
    await page.getByRole("button", { name: "Aufgabe lesen" }).click();
    await expect(page.getByText("Ziel:")).toBeVisible();
  });

  // „Standard“ hat „Erweiterungen“ (das längste Wort der Standard-Namen); „Alles“ blendet stattdessen die Hardware-Bereiche mit
  // den längsten Namen („Bodenfeuchtigkeit“, „Ultraschall-Sensor“) ein.
  for (const breite of [390, 360]) {
    for (const [stufe, langerName] of [["standard", "Erweiterungen"], ["alles", "Bodenfeuchtigkeit"]]) {
      test(`Kein Name im Werkzeugkasten ist abgeschnitten (Stufe „${stufe}“, ${breite} px breit)`, async ({ page }) => {
        await page.setViewportSize({ width: breite, height: 844 });
        await startApp(page);
        await page.getByLabel("Stufe: wie viele Blöcke der Werkzeugkasten zeigt").selectOption(stufe);
        await expect(page.getByRole("treeitem", { name: langerName })).toBeVisible();
        const mass = await page.locator(".blocklyToolboxDiv").evaluate((kasten) => {
          const rand = kasten.getBoundingClientRect().left + kasten.clientLeft + kasten.clientWidth;
          const zeilen = [...kasten.querySelectorAll(".blocklyTreeLabel")].map((etikett) => {
            // Nur die Schrift messen, nicht den Innenabstand des Etiketts.
            const bereich = document.createRange();
            bereich.selectNodeContents(etikett);
            const zeilenhoehen = new Set([...bereich.getClientRects()].map((r) => Math.round(r.top)));
            return { name: etikett.textContent ?? "", rechts: bereich.getBoundingClientRect().right, zeilen: zeilenhoehen.size };
          });
          return { rand, zeilen, scrollBreite: kasten.scrollWidth, clientBreite: kasten.clientWidth };
        });
        expect(mass.zeilen.length, "Zeilen im Werkzeugkasten").toBeGreaterThanOrEqual(10);
        for (const zeile of mass.zeilen) expect(zeile.rechts, `„${zeile.name}“ reicht nicht über den rechten Rand des Kastens`).toBeLessThanOrEqual(mass.rand);
        // Umbrechen darf nur, was nicht in eine Zeile passt; „Erweiterungen“ mitten im Wort zu trennen wäre ebenso falsch wie es abzuschneiden.
        for (const zeile of mass.zeilen.filter((z) => !LANGE_NAMEN.includes(z.name))) expect(zeile.zeilen, `„${zeile.name}“ steht in einer Zeile`).toBe(1);
        expect(mass.scrollBreite, "Der Kasten scrollt nicht waagerecht").toBeLessThanOrEqual(mass.clientBreite);
      });
    }
  }

  test("„Zurücksetzen“ lässt die Aufgabenkarte zugeklappt, damit die Blöcke Platz behalten", async ({ page }) => {
    await startApp(page);
    await lernreiheOeffnen(page, 4);
    await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toBeVisible();
    await page.getByRole("region", { name: /^Aufgabe:/ }).getByRole("button", { name: "Zurücksetzen", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Zurücksetzen", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toBeVisible();
    await expect(page.getByText("Ziel:")).toBeHidden();
  });

  test("Der schwebende „Weiter“ überdeckt weder Papierkorb noch Zoomknöpfe noch Werkzeugkasten (390 und 375 px)", async ({ page }) => {
    for (const [breite, hoehe] of [[390, 844], [375, 667]]) {
      await page.setViewportSize({ width: breite, height: hoehe });
      await schrittImEditor(page);
      const lagen = await page.evaluate(() => {
        const rechteck = (auswahl: string) => {
          const r = document.querySelector(auswahl)!.getBoundingClientRect();
          return { links: r.left, rechts: r.right, oben: r.top, unten: r.bottom };
        };
        return {
          weiter: rechteck(".schritt-schweber"),
          papierkorb: rechteck(".blocklyTrash"),
          zoom: rechteck(".blocklyZoom"),
          werkzeugkasten: rechteck(".blocklyToolboxDiv"),
        };
      });
      const schneiden = (a: typeof lagen.weiter, b: typeof lagen.weiter) => a.links < b.rechts && a.rechts > b.links && a.oben < b.unten && a.unten > b.oben;
      for (const name of ["papierkorb", "zoom", "werkzeugkasten"] as const) {
        expect(schneiden(lagen.weiter, lagen[name]), `„Weiter“ schneidet ${name} bei ${breite}×${hoehe}: ${JSON.stringify([lagen.weiter, lagen[name]])}`).toBe(false);
      }
    }
  });
});

// Ein Handy hat einen Touchbildschirm: Dort sind die Knöpfe der Kopfleiste größer (44 statt 37 Pixel), und erst dann wird es eng.
test.describe("Handy hochkant mit Touch", () => {
  test.use({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });

  test("Die Kopfleiste braucht bei 375 und 360 Pixeln keine Zeile mehr als bei 390: Der Download-Knopf bleibt neben „Calliope verbinden“", async ({ page }) => {
    let hoeheBei390 = 0;
    for (const breite of [390, 375, 360]) {
      await page.setViewportSize({ width: breite, height: 700 });
      await startApp(page);
      const lage = (name: RegExp) => page.getByRole("button", { name }).first().evaluate((e) => e.getBoundingClientRect().toJSON() as { top: number; bottom: number });
      const download = await lage(/als \.hex-Datei herunterladen/);
      const verbinden = await lage(/Calliope verbinden/);
      // Dieselbe Zeile heißt: Die senkrechten Bereiche überlappen sich (die Knöpfe sind verschieden hoch und stehen mittig).
      expect(download.top, `Der Download-Knopf steht bei ${breite} px in der Zeile von „Calliope verbinden“`).toBeLessThan(verbinden.bottom);
      const hoehe = await page.locator(".topbar").evaluate((e) => e.getBoundingClientRect().height);
      if (breite === 390) hoeheBei390 = hoehe;
      else expect(hoehe, `Höhe der Kopfleiste bei ${breite} px (bei 390: ${hoeheBei390})`).toBeLessThanOrEqual(hoeheBei390 + 1);
    }
  });

  // Mit Touch sind die Rollbalken von Blockly 20 statt 10 Pixel dick; ein Knopf darüber verdeckt die Kante des Griffs,
  // und das Wischen am Griff trifft dann den Knopf. Ohne Touch (Test oben) fiel das nie auf.
  test("Der schwebende „Weiter“ überdeckt keinen Rollbalken (390×844 und 375×667)", async ({ page }) => {
    for (const [breite, hoehe] of [[390, 844], [375, 667]]) {
      await page.setViewportSize({ width: breite, height: hoehe });
      await schrittImEditor(page);
      const messen = () =>
        page.evaluate(() => {
          const rechteck = (e: Element) => {
            const r = e.getBoundingClientRect();
            return { links: r.left, rechts: r.right, oben: r.top, unten: r.bottom };
          };
          // Blockly legt auch Griffe ohne Höhe an (Werkzeugkasten, Flyout); es zählen die sichtbaren.
          const griffe = [...document.querySelectorAll(".blocklyScrollbarHandle")].map(rechteck).filter((r) => r.rechts - r.links > 1 && r.unten - r.oben > 1);
          return { weiter: rechteck(document.querySelector(".schritt-schweber")!), griffe };
        });
      // Blockly zeigt die Rollbalken erst nach dem ersten Messen der Blockfläche.
      await expect.poll(async () => (await messen()).griffe.length, { message: "Anzahl sichtbarer Rollbalken" }).toBeGreaterThan(0);
      const lagen = await messen();
      for (const griff of lagen.griffe) {
        const schneiden = lagen.weiter.links < griff.rechts && lagen.weiter.rechts > griff.links && lagen.weiter.oben < griff.unten && lagen.weiter.unten > griff.oben;
        expect(schneiden, `„Weiter“ schneidet den Rollbalken bei ${breite}×${hoehe}: ${JSON.stringify([lagen.weiter, griff])}`).toBe(false);
      }
    }
  });
});

// Kleine Bildschirme in drei Maßen: Handy hochkant (schmal) und quer (niedrig). Die Blockfläche muss überall brauchbar bleiben.
for (const [breite, hoehe, minBreite] of [[375, 667, MIN_BLOCKFLAECHE.breite], [360, 640, MIN_BLOCKFLAECHE.breite], [844, 390, MIN_BREITE_QUER]]) {
  test.describe(`${breite}×${hoehe}`, () => {
    test.use({ viewport: { width: breite, height: hoehe } });

    test("Die Blockfläche bleibt brauchbar groß, mit und ohne Aufgabe", async ({ page }) => {
      await startApp(page);
      await page.waitForTimeout(300); // Blockly misst nach dem Laden der Schrift noch einmal
      const ohne = await blockflaeche(page);
      expect(ohne.breite, "Breite der Blockfläche").toBeGreaterThanOrEqual(minBreite);
      expect(ohne.hoehe, "Höhe der Blockfläche").toBeGreaterThanOrEqual(MIN_BLOCKFLAECHE.hoehe);
      await lernreiheOeffnen(page, 4);
      await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toBeVisible();
      await page.waitForTimeout(300);
      const mit = await blockflaeche(page);
      expect(mit.breite, "Breite der Blockfläche mit zugeklappter Aufgabe").toBeGreaterThanOrEqual(minBreite);
      expect(mit.hoehe, "Höhe der Blockfläche mit zugeklappter Aufgabe").toBeGreaterThanOrEqual(MIN_BLOCKFLAECHE.hoehe);
    });

    test("„Zurücksetzen“ lässt die Aufgabe zugeklappt", async ({ page }) => {
      await startApp(page);
      await lernreiheOeffnen(page, 4);
      await page.getByRole("region", { name: /^Aufgabe:/ }).getByRole("button", { name: "Zurücksetzen", exact: true }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Zurücksetzen", exact: true }).click();
      await expect(page.getByRole("alertdialog")).toBeHidden();
      await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toBeVisible();
      await expect(page.getByText("Ziel:")).toBeHidden();
    });
  });
}

test.describe("Handy quer", () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test("Eine frisch geöffnete Aufgabe ist zugeklappt, damit Platz für die Blöcke bleibt", async ({ page }) => {
    await startApp(page);
    await lernreiheOeffnen(page, 4);
    await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toBeVisible();
  });
});

test("Wird das Fenster erst später klein (Gerät drehen), misst Blockly den schmalen Werkzeugkasten neu und die Blöcke liegen im Bild", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startApp(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const anzeige = page.getByRole("treeitem", { name: "Anzeige" });
  await expect(anzeige).toBeVisible();
  await expect.poll(() => page.locator(".blocklyToolboxDiv").evaluate((e) => e.getBoundingClientRect().width), { message: "Breite des Werkzeugkastens" }).toBeLessThan(390 * 0.25);
  // Blockly rechnet mit der Breite, die es zuletzt gemessen hat: Sie muss zur sichtbaren passen.
  const breiten = await page.evaluate(() => ({
    sichtbar: document.querySelector(".blocklyToolboxDiv")!.getBoundingClientRect().width,
    gemessen: (window as unknown as { __codelia: { workspace: { getMetricsManager(): { getToolboxMetrics(): { width: number } } } } }).__codelia.workspace.getMetricsManager().getToolboxMetrics().width,
  }));
  expect(Math.abs(breiten.gemessen - breiten.sichtbar), `Blockly kennt ${breiten.gemessen}, sichtbar sind ${breiten.sichtbar}`).toBeLessThan(2);
  await anzeige.click();
  const lage = await page.locator(".blocklyFlyout .blocklyDraggable").first().evaluate((e) => e.getBoundingClientRect().left);
  expect(lage, "Die Blöcke der Kategorie beginnen rechts vom Werkzeugkasten").toBeGreaterThanOrEqual(breiten.sichtbar - 1);
});

test("Am Laptop klappt „Zurücksetzen“ die Aufgabe wieder auf, wenn sie zugeklappt war", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 4);
  await page.getByRole("button", { name: "Einklappen" }).click();
  await expect(page.getByText("Ziel:")).toBeHidden();
  await page.getByRole("region", { name: /^Aufgabe:/ }).getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  await expect(page.getByText("Ziel:")).toBeVisible();
});

test("Am Laptop bleibt der Werkzeugkasten breit und die neue Aufgabe offen", async ({ page }) => {
  await startApp(page);
  const kasten = await page.locator(".blocklyToolboxDiv").evaluate((e) => e.getBoundingClientRect().width);
  expect(kasten).toBeGreaterThan(200);
  await lernreiheOeffnen(page, 4);
  await expect(page.getByText("Ziel:")).toBeVisible();
  await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toHaveCount(0);
});
