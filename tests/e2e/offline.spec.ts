import { expect, test } from "@playwright/test";
import { ausprobieren, beobachteFehler, startApp } from "./helfer";

test("Nach dem ersten Besuch läuft Codelia ohne Netz weiter (Service Worker)", async ({ page, context }) => {
  test.setTimeout(90_000);
  const f = beobachteFehler(page);
  await startApp(page);
  // Warten, bis der Service Worker alles vorgehalten hat; Codelia meldet es selbst.
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null || true);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect(page.locator(".toast")).toContainText("läuft jetzt auch ohne Internet", { timeout: 30_000 });

  await context.setOffline(true);
  await page.reload();
  await page.getByLabel("Projektname").waitFor();
  await expect(page.getByLabel("Projektname")).toHaveValue("Mein Programm");
  await ausprobieren(page).click();
  await expect(page.locator(".sim-status")).toContainText("läuft");
  // Auch das Erzeugen der .hex (die Firmware steckt im Vorrat) braucht kein Netz.
  const hex = await page.evaluate(async () => {
    const api = (window as unknown as { __codelia: { getHex(): Promise<{ hex: string }> } }).__codelia;
    return (await api.getHex()).hex.length;
  });
  expect(hex).toBeGreaterThan(1_000_000);
  expect(f.fehler.filter((m) => !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED/.test(m))).toEqual([]);
});
