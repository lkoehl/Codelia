// Browser-Tests für Codelia. Sie laufen gegen einen Testbau der App (vite build --mode test),
// der in dist-test/ liegt und mit „vite preview“ ausgeliefert wird. Nur so verhält sich der
// Service Worker wie in der echten Auslieferung (Offline-Betrieb, Updates).
//
// Browser: standardmäßig das installierte Google Chrome (kein Download nötig). Auf einem
// Rechner ohne Chrome: E2E_KANAL=chromium und einmal „npx playwright install chromium“.
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT) || 4173;
const kanal = process.env.E2E_KANAL ?? "chrome";

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts/,
  // Der Schulbau hat seine eigene Konfiguration (playwright.schulbau.config.ts): Er ist ein
  // Produktionsbau unter einem Unterordner, kein Testbau, und diese Datei scheitert gegen dist-test.
  testIgnore: /schulbau\.spec\.ts/,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  outputDir: "test-results",
  use: {
    ...devices["Desktop Chrome"],
    ...(kanal === "chromium" ? {} : { channel: kanal }),
    baseURL: `http://localhost:${PORT}/`,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npx vite build --mode test --outDir dist-test --logLevel warn && npx vite preview --mode test --outDir dist-test --port ${PORT} --strictPort`,
    cwd: "../..",
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
