// Der fertige Schulbau unter einem Unterordner (/codelia/), ausgeliefert von scripts/statisch.mjs.
// Konfiguration: playwright.schulbau.config.ts (npm run test:schulbau). Der Schulbau ist ein
// Produktionsbau ohne window.__codelia und ohne ?fakeboard: Alles läuft über die Oberfläche.
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { leseVersion } from "../../scripts/schulbau.mjs";
import { starteStatischenServer } from "../../scripts/statisch.mjs";
import { ausprobieren, beobachteFehler } from "./helfer";

const PORT = Number(process.env.E2E_PORT_SCHULE) || 4180;
const URSPRUNG = `http://localhost:${PORT}`;
const VERSION = leseVersion();

/** Öffnet die Seite im Unterordner und wartet, bis der Editor da ist (ohne das Debug-Objekt der Testbauten). */
async function startSchule(page: Page): Promise<void> {
  await page.goto("./");
  await page.getByLabel("Projektname").waitFor();
}

/** Merkt sich jede Anfrage an einen anderen Ursprung als den Schulserver (http, https, ws, wss). */
function merkeFremdeAnfragen(context: BrowserContext, page: Page): string[] {
  const fremd: string[] = [];
  context.on("request", (anfrage) => {
    const adresse = new URL(anfrage.url());
    if (/^(https?|wss?):$/.test(adresse.protocol) && adresse.origin !== URSPRUNG) fremd.push(anfrage.url());
  });
  page.on("websocket", (verbindung) => {
    if (new URL(verbindung.url()).origin.replace(/^ws/, "http") !== URSPRUNG) fremd.push(verbindung.url());
  });
  return fremd;
}

test("Die Seite lädt unter /codelia/ und meldet keinen Fehler", async ({ page }) => {
  const f = beobachteFehler(page);
  await startSchule(page);
  await expect(page).toHaveTitle("Codelia — Calliope mini 3 programmieren");
  await expect(page.getByLabel("Projektname")).toHaveValue("Mein Programm");
  expect(new URL(page.url()).pathname).toBe("/codelia/");
  expect(f.fehler).toEqual([]);
});

test("Die Nachbildung des Calliope steckt nicht im Bau", async ({ page }) => {
  // In Testbauten verbindet ?fakeboard sofort mit einem Calliope aus Software; im Schulbau darf das
  // nicht gehen (dort würde Chrome die Geräteauswahl öffnen, in der nichts steht).
  await page.goto("./?fakeboard");
  await page.getByLabel("Projektname").waitFor();
  await page.getByRole("button", { name: "Calliope verbinden" }).click();
  await page.waitForTimeout(1500);
  await expect(page.getByRole("button", { name: /Übertragen/ })).toHaveCount(0);
});

test("Eine ganze Sitzung fragt keinen fremden Server an", async ({ page, context }) => {
  test.setTimeout(90_000);
  const fremd = merkeFremdeAnfragen(context, page);
  await startSchule(page);

  // Projekte-Fenster mit der Lernreihe.
  await page.getByRole("button", { name: "Projekte", exact: true }).click();
  const projekte = page.getByRole("dialog", { name: "Projekte" });
  await expect(projekte).toBeVisible();
  await projekte.getByRole("tab", { name: "Beispiele" }).click();
  await expect(projekte.locator(".lernreihe li").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(projekte).toBeHidden();

  // Über-Fenster mit dem Gerätecheck.
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  const ueber = page.getByRole("dialog", { name: /Über Codelia/ });
  await ueber.getByRole("button", { name: "Gerät prüfen" }).click();
  await expect(ueber.getByRole("list", { name: "Ergebnis des Gerätechecks" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ueber).toBeHidden();

  // Ein Programm im Simulator ausprobieren.
  await ausprobieren(page).click();
  await expect(page.locator(".sim-status")).toContainText("läuft");

  // Einen Block anfassen und in den Papierkorb ziehen: Mauszeiger und Papierkorb laden Bilder, die Blockly
  // sonst von seinem eigenen Server holt (blockly-demo.appspot.com).
  const block = page.locator(".blocklyBlockCanvas .blocklyDraggable").first();
  const papierkorb = page.locator(".blocklyTrash");
  await expect(papierkorb).toBeVisible();
  const von = await block.boundingBox();
  const nach = await papierkorb.boundingBox();
  expect(von && nach).toBeTruthy();
  await page.mouse.move(von!.x + 12, von!.y + 12);
  await page.mouse.down();
  await page.mouse.move(von!.x + 60, von!.y + 60, { steps: 5 });
  await page.mouse.move(nach!.x + nach!.width / 2, nach!.y + nach!.height / 2, { steps: 15 });
  await page.mouse.up();
  // Dem Browser Zeit lassen, noch nicht geholte Bilder anzufragen.
  await page.waitForTimeout(500);

  expect(fremd).toEqual([]);
});

test("Der Service Worker gilt für /codelia/, und die Seite läuft ohne Internet", async ({ page, context }) => {
  test.setTimeout(90_000);
  const f = beobachteFehler(page);
  await startSchule(page);
  await expect(page.locator(".toast")).toContainText("läuft jetzt auch ohne Internet", { timeout: 30_000 });

  const registrierung = await page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    return { scope: r?.scope, skript: (r?.active ?? r?.waiting ?? r?.installing)?.scriptURL };
  });
  expect(registrierung.scope).toBe(`${URSPRUNG}/codelia/`);
  expect(registrierung.skript).toBe(`${URSPRUNG}/codelia/sw.js`);

  await context.setOffline(true);
  await page.reload();
  await page.getByLabel("Projektname").waitFor();
  await expect(page.getByLabel("Projektname")).toHaveValue("Mein Programm");
  await ausprobieren(page).click();
  await expect(page.locator(".sim-status")).toContainText("läuft");
  // Die Mauszeiger von Blockly stehen nur im Vorrat, wenn „cur“ zu globPatterns in vite.config.ts gehört. Ohne Netz
  // fehlte sonst die Greifhand, und das fiele nirgends sonst auf (der Block wird hier nicht angefasst).
  for (const name of ["handopen", "handclosed", "handdelete"]) {
    const status = await page.evaluate(async (adresse) => (await fetch(adresse)).status, `blockly-media/${name}.cur`);
    expect(status, `${name}.cur ohne Netz`).toBe(200);
  }
  expect(f.fehler.filter((m) => !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED/.test(m))).toEqual([]);
});

test("„Über Codelia“ nennt die Version, und der Gerätecheck findet die Adresse sicher", async ({ page }) => {
  await startSchule(page);
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
  await expect(dialog.locator(".info-version")).toHaveText(`Version ${VERSION}`);
  await dialog.getByRole("button", { name: "Gerät prüfen" }).click();
  const zeile = dialog.getByRole("list", { name: "Ergebnis des Gerätechecks" }).locator("li", { hasText: "Sichere Adresse" });
  // localhost zählt als sicher: kein roter Punkt (geraetecheck-fehlt) und keine Warnung.
  await expect(zeile).toContainText("ja");
  await expect(zeile).toHaveClass(/geraetecheck-ok/);
});

test("robots.txt sperrt alles, es gibt keine sitemap.xml und keine Vorschau-Angaben", async ({ page }) => {
  await startSchule(page);
  const robots = await page.request.get("robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toBe("User-agent: *\nDisallow: /\n");
  expect((await page.request.get("sitemap.xml")).status()).toBe(404);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('meta[property^="og:"], meta[name^="twitter:"]')).toHaveCount(0);
});

test("Außerhalb des Unterordners gibt es nichts: Die Wurzel ist 404", async ({ page }) => {
  // Belegt, dass wirklich ein Unterordner geprüft wird und nicht eine Seite an der Wurzel.
  expect((await page.request.get(`${URSPRUNG}/`)).status()).toBe(404);
  expect((await page.request.get(`${URSPRUNG}/index.html`)).status()).toBe(404);
  expect((await page.request.get(`${URSPRUNG}/sw.js`)).status()).toBe(404);
  // Ohne „/“ am Ende leitet der Server auf die Adresse mit „/“ um, wie ein echter Server.
  const umleitung = await page.request.get(`${URSPRUNG}/codelia`, { maxRedirects: 0 });
  expect(umleitung.status()).toBe(301);
  expect(umleitung.headers()["location"]).toBe("/codelia/");
});

test("Der kleine Dateiserver liefert die richtigen Typen und lässt nichts aus dem Ordner heraus", async ({ page }) => {
  const typ = async (pfad: string) => (await page.request.get(pfad)).headers()["content-type"];
  expect(await typ("index.html")).toMatch(/^text\/html/);
  expect(await typ("sw.js")).toMatch(/^text\/javascript/);
  expect(await typ("manifest.webmanifest")).toMatch(/^application\/manifest\+json/);
  expect(await typ("robots.txt")).toMatch(/^text\/plain/);
  expect(await typ("favicon.svg")).toBe("image/svg+xml");
  expect(await typ("icon-192.png")).toBe("image/png");
  // Diese drei dürfen Geräte nicht behalten, sonst bemerken sie eine neue Fassung nicht.
  for (const datei of ["sw.js", "index.html", "manifest.webmanifest"]) {
    expect((await page.request.get(datei)).headers()["cache-control"]).toBe("no-cache");
  }
  // „..“ bleibt auch verschlüsselt ein 404 (sonst schreibt der Browser „../“ selbst um). Je nach Tiefe liegt
  // dort die package.json des Projekts (der Schulordner steckt in dist-schule/e2e/); keine Tiefe darf sie liefern.
  for (let tiefe = 1; tiefe <= 5; tiefe++) {
    const pfad = `${URSPRUNG}/codelia/${"..%2f".repeat(tiefe)}package.json`;
    expect((await page.request.get(pfad)).status(), pfad).toBe(404);
  }
  expect((await page.request.get("gibt-es-nicht.js")).status()).toBe(404);
});

test("Der kleine Dateiserver übersteht eine Datei, die sich nicht lesen lässt", async () => {
  // Früher warf der Lesestrom hier einen unbehandelten Fehler und beendete den ganzen Server (und mit ihm
  // alle übrigen Tests). Eine Datei, die zwischen „stat“ und „öffnen“ verschwindet, verhält sich ebenso;
  // eine ohne Leserecht lässt sich dagegen zuverlässig herstellen.
  const ordner = mkdtempSync(path.join(os.tmpdir(), "codelia-statisch-"));
  const unlesbar = path.join(ordner, "unlesbar.txt");
  writeFileSync(unlesbar, "nicht zu lesen");
  writeFileSync(path.join(ordner, "da.txt"), "da");
  chmodSync(unlesbar, 0o000);
  const server = await starteStatischenServer({ ordner, prefix: "/", port: 0 });
  try {
    // Wer als Administrator läuft, darf die Datei trotzdem lesen: Dann lässt sich der Fehler so nicht herbeiführen.
    let lesbar = true;
    try {
      readFileSync(unlesbar);
    } catch {
      lesbar = false;
    }
    test.skip(lesbar, "Die Datei ohne Leserecht ist hier doch lesbar (Administrator).");

    const adresse = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    expect((await fetch(`${adresse}/unlesbar.txt`)).status).toBe(500);
    const danach = await fetch(`${adresse}/da.txt`);
    expect(danach.status).toBe(200);
    expect(await danach.text()).toBe("da");
  } finally {
    server.closeAllConnections();
    await new Promise((fertig) => server.close(fertig));
    rmSync(ordner, { recursive: true, force: true });
  }
});
