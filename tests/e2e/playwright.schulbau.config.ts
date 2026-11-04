// Browser-Test des Schulbaus. Anders als die übrigen Tests läuft er nicht gegen einen Testbau, sondern gegen
// den fertigen Schulordner (scripts/schulbau.mjs), ausgeliefert unter einem Unterordner (/codelia/) von einem
// kleinen Dateiserver (scripts/statisch.mjs), also so, wie ihn eine Schule bekommt. Der Produktionsbau hat
// kein window.__codelia und kein ?fakeboard: Der Test arbeitet nur über die Oberfläche.
//
// Aufruf: npm run test:schulbau (hier oder im Projektordner). Browser wie bei playwright.config.ts:
// standardmäßig Google Chrome, sonst E2E_KANAL=chromium.
import { defineConfig, devices } from "@playwright/test";
import { leseVersion, ordnerName } from "../../scripts/schulbau.mjs";

const PORT = Number(process.env.E2E_PORT_SCHULE) || 4180;
const kanal = process.env.E2E_KANAL ?? "chrome";
const PRAEFIX = "/codelia/";
// Unter dist-schule/ (ist ignoriert), damit der Testbau keinen Ordner im Projekt hinzufügt und den
// fertigen Ordner eines echten Baus (dist-schule/Codelia-…) nicht überschreibt.
const AUSGABE = "dist-schule/e2e";
const ordner = `${AUSGABE}/${ordnerName(leseVersion())}`;

export default defineConfig({
  testDir: ".",
  testMatch: /schulbau\.spec\.ts/,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  // Unterordner der ohnehin ignorierten (und im Workflow hochgeladenen) Ordner der Hauptsuite, aber ein
  // eigener Ordner: Dieser Lauf löscht nichts von der Hauptsuite.
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report/schulbau" }]],
  outputDir: "test-results/schulbau",
  use: {
    ...devices["Desktop Chrome"],
    ...(kanal === "chromium" ? {} : { channel: kanal }),
    // Mit „/“ am Ende: Relative Adressen der Tests (page.goto("./")) bleiben im Unterordner.
    baseURL: `http://localhost:${PORT}${PRAEFIX}`,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `node scripts/schulbau.mjs --bauen --ohne-zip --ausgabe ${AUSGABE} && node scripts/statisch.mjs ${ordner} --prefix ${PRAEFIX} --port ${PORT}`,
    cwd: "../..",
    url: `http://localhost:${PORT}${PRAEFIX}`,
    // Ein belegter Port ist ein Fehler: Ein fremder Server dort würde sonst unbemerkt geprüft.
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
