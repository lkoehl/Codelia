// Lückentests für die Ansicht (Seitenleiste, Beamer, Meldungsfrist, Debug-Zugang). Sie halten fest, was bisher nur
// von Hand zu sehen war, damit App.tsx umgebaut werden kann, ohne dass es unbemerkt kippt: die Grenzen und Schrittweiten
// der Seitenleiste samt ihrer Speicherschlüssel, die Reihenfolge von Arbeitsraum und Beamer-Wirkung, die Frist der
// Meldung und die Schlüssel von window.__codelia.
import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, neuLaden, projekteOeffnen, startApp } from "./helfer";

// Ohne Service Worker erscheint nie der Hinweis „Codelia läuft jetzt auch ohne Internet.“: Er käme zu zufälligen Zeiten
// und nähme der Meldungsfrist-Prüfung die Meldung weg oder schöbe eine neue nach.
test.use({ serviceWorkers: "block" });

const BREITE_SPEICHER = "codelia-seitenleiste-breite-v1";
const OFFEN_SPEICHER = "codelia-seitenleiste-offen-v1";
const MIN_BREITE = 288;
const MAX_BREITE = 960;
const ARBEITSFLAECHE_MIN = 416;

const griff = (page: Page) => page.getByRole("separator", { name: "Breite der Seitenleiste ändern" });
const speicher = (page: Page, schluessel: string) => page.evaluate((s) => localStorage.getItem(s), schluessel);

/** Die Breite, die der Griff meldet (aria-valuenow), als Zahl. */
async function breite(page: Page): Promise<number> {
  return Number(await griff(page).getAttribute("aria-valuenow"));
}

/** Erlaubte obere Grenze: höchstens 960, und neben der Seitenleiste müssen 416 px für die Arbeitsfläche bleiben. */
async function obereGrenze(page: Page): Promise<number> {
  const haupt = await page.locator(".main").evaluate((el) => el.clientWidth);
  return Math.min(MAX_BREITE, haupt - ARBEITSFLAECHE_MIN);
}

test("Seitenleiste: Maus, Pfeiltasten, Grenzen und Merken über das Neuladen", async ({ page }) => {
  const f = beobachteFehler(page);
  await page.setViewportSize({ width: 1366, height: 900 });
  await startApp(page);
  await expect(griff(page)).toBeVisible();
  expect(await breite(page), "Ausgangsbreite").toBe(400);

  // Ziehen mit der Maus: Die Leiste liegt rechts, Ziehen nach links macht sie breiter.
  const kasten = (await griff(page).boundingBox())!;
  const x = kasten.x + kasten.width / 2;
  const y = kasten.y + kasten.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 50, y, { steps: 5 });
  await page.mouse.move(x - 100, y, { steps: 5 });
  await page.mouse.up();
  expect(await breite(page), "nach dem Ziehen um 100 px nach links").toBe(500);
  await expect(page.locator(".main")).not.toHaveClass(/ist-am-resizen/);

  // Pfeiltasten: 24 px, mit Umschalt 64 px; nach links breiter, nach rechts schmaler.
  await griff(page).focus();
  await page.keyboard.press("ArrowLeft");
  expect(await breite(page), "Pfeil links").toBe(524);
  await page.keyboard.press("Shift+ArrowLeft");
  expect(await breite(page), "Umschalt + Pfeil links").toBe(588);
  await page.keyboard.press("ArrowRight");
  expect(await breite(page), "Pfeil rechts").toBe(564);
  await page.keyboard.press("Shift+ArrowRight");
  expect(await breite(page), "Umschalt + Pfeil rechts").toBe(500);

  // Untere Grenze: nie schmaler als 288.
  for (let i = 0; i < 8; i++) await page.keyboard.press("Shift+ArrowRight");
  expect(await breite(page), "untere Grenze").toBe(MIN_BREITE);

  // Obere Grenze bei diesem Fenster: Hauptbreite minus 416 (kleiner als 960).
  for (let i = 0; i < 20; i++) await page.keyboard.press("Shift+ArrowLeft");
  const oben = await obereGrenze(page);
  expect(oben, "dieses Fenster ist schmaler als der feste Höchstwert").toBeLessThan(MAX_BREITE);
  expect(await breite(page), "obere Grenze: Hauptbreite minus 416").toBe(oben);

  // Gespeichert wird bei jeder Änderung; nach dem Neuladen ist alles wieder da.
  await page.keyboard.press("ArrowRight");
  const gemerkt = await breite(page);
  expect(gemerkt).toBe(oben - 24);
  expect(await speicher(page, BREITE_SPEICHER)).toBe(String(gemerkt));
  expect(await speicher(page, OFFEN_SPEICHER)).toBe("true");
  await neuLaden(page);
  expect(await breite(page), "Breite nach dem Neuladen").toBe(gemerkt);

  // Ausblenden: Der Zustand „zu“ wird ebenfalls gemerkt, die Breite bleibt für das Wiedereinblenden erhalten.
  await page.getByRole("button", { name: "Seitenleiste ausblenden" }).click();
  await expect(griff(page)).toHaveCount(0);
  expect(await speicher(page, OFFEN_SPEICHER)).toBe("false");
  await neuLaden(page);
  const einblenden = page.getByRole("button", { name: "Seitenleiste einblenden" });
  await expect(einblenden).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#arbeits-seitenleiste")).toBeHidden();
  await einblenden.click();
  expect(await breite(page), "Breite nach Aus- und Einblenden").toBe(gemerkt);
  expect(await speicher(page, OFFEN_SPEICHER)).toBe("true");

  expect(f.fehler).toEqual([]);
});

test("Seitenleiste: Höchstwert 960 in einem breiten Fenster", async ({ page }) => {
  await page.setViewportSize({ width: 1800, height: 900 });
  await startApp(page);
  await griff(page).focus();
  for (let i = 0; i < 20; i++) await page.keyboard.press("Shift+ArrowLeft");
  expect(await obereGrenze(page)).toBe(MAX_BREITE);
  expect(await breite(page)).toBe(MAX_BREITE);
});

test("Seitenleiste: Gespeicherte Breite außerhalb von 288 bis 960 wird ignoriert", async ({ page }) => {
  await startApp(page, { speicher: { [BREITE_SPEICHER]: "100" } });
  expect(await breite(page)).toBe(400);
});

test("Beamer: Klasse, Speicher und Maßstab; nach dem Neuladen gilt alles wieder (Arbeitsraum vor Beamer-Wirkung)", async ({ page }) => {
  const f = beobachteFehler(page);
  const massstab = () => page.evaluate(() => (window as unknown as { __codelia: { workspace: { scale: number } } }).__codelia.workspace.scale);
  const klasseAn = () => page.evaluate(() => document.documentElement.classList.contains("beamer"));
  const gemerkt = () => page.evaluate(() => localStorage.getItem("codelia.beamer"));

  await startApp(page);
  expect(await klasseAn(), "Klasse zu Beginn").toBe(false);
  expect(await gemerkt(), "Speicher zu Beginn").toBe("0");
  expect(await massstab(), "Maßstab zu Beginn").toBeCloseTo(0.95, 5);

  const knopf = page.getByRole("button", { name: "Beamer-Ansicht" });
  await knopf.click();
  await expect(knopf).toHaveAttribute("aria-pressed", "true");
  expect(await klasseAn()).toBe(true);
  expect(await gemerkt()).toBe("1");
  expect(await massstab()).toBeCloseTo(1.35, 5);

  // Beim Neuladen steht der Zustand schon im Speicher; der Maßstab muss trotzdem erst nach dem Aufbau des Arbeitsraums
  // gesetzt werden, sonst bliebe er auf dem Standardwert, obwohl Klasse und Knopf „an“ sagen.
  await neuLaden(page);
  await expect(page.getByRole("button", { name: "Beamer-Ansicht" })).toHaveAttribute("aria-pressed", "true");
  expect(await klasseAn(), "Klasse nach dem Neuladen").toBe(true);
  expect(await gemerkt(), "Speicher nach dem Neuladen").toBe("1");
  expect(await massstab(), "Maßstab nach dem Neuladen").toBeCloseTo(1.35, 5);

  await page.getByRole("button", { name: "Beamer-Ansicht" }).click();
  await expect(page.getByRole("button", { name: "Beamer-Ansicht" })).toHaveAttribute("aria-pressed", "false");
  expect(await klasseAn()).toBe(false);
  expect(await gemerkt()).toBe("0");
  expect(await massstab(), "Maßstab nach dem Ausschalten").toBeCloseTo(0.95, 5);

  expect(f.fehler).toEqual([]);
});

test("Meldung: verschwindet nach acht Sekunden, nicht früher", async ({ page }) => {
  // Die Uhr der Seite anhalten, bevor die Meldung erscheint: Dann beginnt die Frist bei genau 0 und die Prüfung hängt
  // nicht von der Geschwindigkeit des Rechners ab.
  await page.clock.install({ time: new Date("2026-11-04T10:00:00") });
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await page.clock.pauseAt(new Date("2026-11-04T10:00:30"));
  await dialog.locator('input[type="file"]').first().setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("das ist kein json") });
  const meldung = page.locator(".toast");
  await expect(meldung).toBeVisible();
  // Der Zeitgeber der Frist wird erst in einer Wirkung nach dem Zeichnen angemeldet. Zwei Nachrichten durch einen
  // MessageChannel (React arbeitet darüber, die angehaltene Uhr betrifft ihn nicht) laufen erst nach ihr; ohne das
  // könnte die Uhr vorlaufen, bevor die Frist beginnt.
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++) {
      await new Promise<void>((fertig) => {
        const kanal = new MessageChannel();
        kanal.port1.onmessage = () => fertig();
        kanal.port2.postMessage(0);
      });
    }
  });

  await page.clock.runFor(7900);
  await expect(meldung, "nach 7,9 s steht die Meldung noch").toBeVisible();
  await page.clock.runFor(200);
  await expect(meldung, "nach 8,1 s ist sie weg").toHaveCount(0);
});

test("Debug-Zugang: ein schon vorhandenes window.__codelia wird ergänzt, nicht ersetzt", async ({ page }) => {
  // Der Simulator kann sich vor der App eintragen (etwa nach einem Projektwechsel); die App muss das Objekt dann
  // weiterverwenden, sonst ginge „maschine“ verloren.
  await page.addInitScript(() => { (window as unknown as { __codelia: object }).__codelia = { vorher: true }; });
  await startApp(page);
  const schluessel = await page.evaluate(() => Object.keys((window as unknown as { __codelia: object }).__codelia).sort());
  expect(schluessel).toContain("vorher");
  expect(schluessel).toContain("workspace");
});

test("Debug-Zugang: window.__codelia hat alle Schlüssel und läuft hin und zurück", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  // „maschine“ trägt der Simulator ein, sobald er steht; die App darf das beim Zusammensetzen nicht überschreiben.
  await expect.poll(() => page.evaluate(() => Object.keys((window as unknown as { __codelia: object }).__codelia).sort())).toEqual(
    ["getHex", "getProgram", "getPython", "getSimJs", "loadProgram", "maschine", "workspace", "zustand"],
  );

  const ergebnis = await page.evaluate(async () => {
    const z = (window as unknown as {
      __codelia: {
        getProgram(): object; loadProgram(p: object): void; getPython(): string; getSimJs(): string;
        getHex(): Promise<{ hex: string }>; zustand(): { name: string };
      };
    }).__codelia;
    const vorher = JSON.stringify(z.getProgram());
    z.loadProgram(z.getProgram());
    const nachher = JSON.stringify(z.getProgram());
    return {
      gleich: vorher === nachher,
      python: typeof z.getPython(),
      simJs: typeof z.getSimJs(),
      hex: (await z.getHex()).hex.slice(0, 7),
      zustandName: typeof z.zustand().name,
    };
  });
  expect(ergebnis.gleich, "loadProgram(getProgram()) lässt das Programm unverändert").toBe(true);
  expect(ergebnis.python).toBe("string");
  expect(ergebnis.simJs).toBe("string");
  expect(ergebnis.hex, "Intel-Hex beginnt mit der Adresserweiterung").toBe(":020000");
  expect(ergebnis.zustandName).toBe("string");
  expect(f.fehler).toEqual([]);
});
