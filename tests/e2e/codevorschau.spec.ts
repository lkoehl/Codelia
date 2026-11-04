// Lückentest für die Aktualisierung des Programmstands im Simulator (Codevorschau): Sie wartet, solange ein Block an der Maus
// hängt. Das hielt bisher kein Test fest; die Funktion steckt in App.tsx und zieht beim Umbau in einen eigenen Hook um.
import { expect, test } from "@playwright/test";
import { ausprobieren, beobachteFehler, startApp } from "./helfer";

test("Codevorschau: Während ein Block gezogen wird, bleibt der Simulator beim alten Stand, nach dem Loslassen zieht er nach", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const leerhinweis = page.locator(".empty-hint");
  await expect(ausprobieren(page), "das Startprogramm ist nicht leer").toBeEnabled();
  await expect(leerhinweis).toHaveCount(0);

  // Den einzigen Block unter „Beim Start“ anfassen und wegziehen: Schon beim Abreißen gehört er nicht mehr zum Programm.
  const lage = await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { getAllBlocks(g: boolean): { type: string; getSvgRoot(): SVGElement }[] } } }).__codelia.workspace;
    const block = ws.getAllBlocks(false).find((b) => b.type === "codelia_display_text")!;
    const r = block.getSvgRoot().getBoundingClientRect();
    return { x: r.left, y: r.top };
  });
  const ziehend = () => page.evaluate(() => (window as unknown as { __codelia: { workspace: { isDragging(): boolean } } }).__codelia.workspace.isDragging());
  await page.mouse.move(lage.x + 12, lage.y + 10);
  await page.mouse.down();
  try {
    await page.mouse.move(lage.x + 80, lage.y + 70, { steps: 8 });
    expect(await ziehend(), "der Block wird wirklich gezogen").toBe(true);
    // Länger als die Wartezeit der Vorschau (0,18 s) samt mehrerer Wiederholungen des Aufschubs.
    await page.waitForTimeout(1500);
    expect(await ziehend(), "der Block hängt noch an der Maus").toBe(true);
    await expect(ausprobieren(page), "während des Ziehens bleibt der alte Stand").toBeEnabled();
    await expect(leerhinweis).toHaveCount(0);
  } finally {
    await page.mouse.up();
  }

  await expect(leerhinweis, "nach dem Loslassen kennt die Vorschau das leere Programm").toBeVisible();
  await expect(ausprobieren(page)).toBeDisabled();
  expect(f.fehler).toEqual([]);
});
