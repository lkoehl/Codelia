import { expect, test } from "@playwright/test";
import { ausprobieren, beobachteFehler, blockAnzahl, lernreiheOeffnen, projektName, startApp, variablen } from "./helfer";

const TITEL = [
  "Hallo Calliope", "Das Herz blinkt", "Tasten A und B", "Zähler", "Würfel", "Nachtlicht",
  "Countdown", "Text und Zahl", "Orakel", "Funk-Nachrichten", "Eigene Funktion",
];

test.describe("Lernreihe: jedes Programm öffnet, zeigt seine Aufgabe und läuft ohne Fehler", () => {
  for (const [index, titel] of TITEL.entries()) {
    const nummer = index + 1;
    test(`${nummer}. ${titel}`, async ({ page }) => {
      const f = beobachteFehler(page);
      await startApp(page);
      await lernreiheOeffnen(page, nummer);

      await expect(projektName(page)).toHaveValue(`${nummer}. ${titel}`);
      const karte = page.getByRole("region", { name: `Aufgabe: ${nummer}. ${titel}` });
      await expect(karte).toBeVisible();
      await expect(karte).toContainText("Ziel:");
      expect(await blockAnzahl(page)).toBeGreaterThan(1);

      await ausprobieren(page).click();
      await expect(page.locator(".sim-status")).toContainText(/läuft|Programm zu Ende/);
      // Kein Programm der Reihe darf im Simulator mit einem Fehler stehen bleiben.
      await page.waitForTimeout(1500);
      await expect(page.locator(".sim-status-fehler")).toHaveCount(0);
      expect(f.fehler).toEqual([]);
    });
  }
});

test("4. Zähler: Taste A zählt, die Variablenleiste folgt", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 4);
  await ausprobieren(page).click();
  await expect.poll(() => variablen(page)).toEqual(["Punkte: 0"]);
  const tasteA = page.getByRole("button", { name: /Taste A/ });
  // Das Programm fragt die Taste alle 30 ms ab; „wurde gedrückt“ zählt wie am Board nur einmal je Abfrage.
  for (let i = 1; i <= 3; i++) {
    await tasteA.click();
    await expect.poll(() => variablen(page), { timeout: 15_000 }).toEqual([`Punkte: ${i}`]);
  }
});

test("8. Text und Zahl: drei Variablen mit Typ und Wert", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 8);
  await ausprobieren(page).click();
  await expect.poll(async () => (await variablen(page)).sort()).toEqual(["Alter: 14", "Eingabe: „41“", "Name: „Mia“"]);
});

test("11. Eigene Funktion: Definition und drei Aufrufe liegen im Arbeitsraum", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 11);
  const zaehlung = await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { getBlocksByType(t: string, o: boolean): unknown[] } } }).__codelia.workspace;
    return { def: ws.getBlocksByType("procedures_defnoreturn", false).length, aufrufe: ws.getBlocksByType("procedures_callnoreturn", false).length };
  });
  expect(zaehlung).toEqual({ def: 1, aufrufe: 3 });
});

test("Ein begonnenes Programm wird beim erneuten Öffnen fortgesetzt, nicht doppelt angelegt", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 2);
  await lernreiheOeffnen(page, 2);
  await expect(page.locator(".toast")).toContainText("Du arbeitest schon an dieser Aufgabe");
  const projekte = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("codelia.projekt.")).length);
  expect(projekte).toBe(2); // das Standardprogramm und „2. Das Herz blinkt“
});

test.describe("9. Orakel: das Zahnrad an „erzeuge Liste mit“", () => {
  type Zugang = { __codelia: { workspace: { getBlockById(id: string): { itemCount_: number; getInputTargetBlock(n: string): { isShadow(): boolean; type: string } | null } | null }; getPython(): string } };
  const liste = (page: import("@playwright/test").Page) => page.evaluate(() => {
    const z = (window as unknown as Zugang).__codelia;
    const b = z.workspace.getBlockById("orakel-liste")!;
    return {
      felder: b.itemCount_,
      leer: Array.from({ length: b.itemCount_ }, (_, i) => !b.getInputTargetBlock(`ADD${i}`)),
      platzhalter: Array.from({ length: b.itemCount_ }, (_, i) => b.getInputTargetBlock(`ADD${i}`)?.isShadow() ?? false).some(Boolean),
      python: z.getPython(),
    };
  });

  test("Feld hinzufügen, Rückgängig und Wiederholen über die Knöpfe: kein Fehler, kein None, die Liste hat echte Blöcke", async ({ page }) => {
    const f = beobachteFehler(page);
    await startApp(page);
    await lernreiheOeffnen(page, 9);
    const anfang = await liste(page);
    expect(anfang.felder).toBe(4);
    expect(anfang.platzhalter, "Die Antworten der Lernreihe sind echte Blöcke").toBe(false);

    // Das Zahnrad öffnet sich mit einem echten Klick. Das Ziehen eines „Element“ aus dem kleinen Werkzeugkasten im Fenster
    // geht hier nicht verlässlich: Das Fenster öffnet sich am linken Rand unter dem Werkzeugkasten der Seite. Deshalb steckt der
    // Test das Element selbst im Fenster an (der Rest, Fenster und Neuberechnung des Blocks, ist Blocklys eigener Weg).
    await page.locator('g[data-id="orakel-liste"] > .blocklyIconGroup').click();
    await expect.poll(() => page.evaluate(() => {
      const ws = (window as unknown as Zugang).__codelia.workspace as unknown as { getBlockById(id: string): { getIcon(t: string): { bubbleIsVisible(): boolean } } };
      return ws.getBlockById("orakel-liste").getIcon("mutator").bubbleIsVisible();
    })).toBe(true);
    await page.evaluate(() => {
      type Klein = { newBlock(t: string): { initSvg(): void; render(): void; previousConnection: { connect(c: unknown): void } }; getTopBlocks(o: boolean): { getInputTargetBlock(n: string): unknown }[] };
      type Kette = { getNextBlock(): Kette | null; nextConnection: unknown };
      const ws = (window as unknown as Zugang).__codelia.workspace as unknown as { getBlockById(id: string): { getIcon(t: string): { getWorkspace(): Klein } } };
      const klein = ws.getBlockById("orakel-liste").getIcon("mutator").getWorkspace();
      let letztes = klein.getTopBlocks(true)[0].getInputTargetBlock("STACK") as Kette;
      while (letztes.getNextBlock()) letztes = letztes.getNextBlock()!;
      const eintrag = klein.newBlock("lists_create_with_item");
      eintrag.initSvg();
      eintrag.render();
      eintrag.previousConnection.connect(letztes.nextConnection);
    });
    await expect.poll(async () => (await liste(page)).felder).toBe(5);

    // Das neue Feld ist leer; im Python-Text steht ein leerer Text, kein None.
    const mitFeld = await liste(page);
    expect(mitFeld.leer).toEqual([false, false, false, false, true]);
    // Die Antworten der Liste: „None“ steht sonst nur bei den Variablen vor ihrem Startwert.
    expect(mitFeld.python).toContain("['Ja', 'Nein', 'Vielleicht', 'Frag spaeter', '']");

    await page.getByRole("button", { name: "Rückgängig" }).click();
    await expect.poll(async () => (await liste(page)).felder).toBe(4);
    await page.getByRole("button", { name: "Wiederholen" }).click();
    await expect.poll(async () => (await liste(page)).felder).toBe(5);
    const wieder = await liste(page);
    expect(wieder.leer).toEqual([false, false, false, false, true]);
    expect(wieder.platzhalter).toBe(false);
    expect(wieder.python).toContain("['Ja', 'Nein', 'Vielleicht', 'Frag spaeter', '']");
    expect(f.fehler).toEqual([]);
  });
});
