// Browsertests mit den Dateien aus tests/fixtures: Jede Datei aus erwartung.json wird im echten Chrome geöffnet,
// jede abgelehnte zeigt die erwartete Meldung. Dazu der vorbelegte Browserspeicher einer Klasse und die Sicherung.
//
// Die Dateien liegen in tests/fixtures (README dort). Der Lauf dauert rund eine Minute (je Datei ein Start der App).
// Der Ordner der Dateien lässt sich mit der Umgebungsvariablen FIXTURES angeben.
//
// Zuletzt gelaufen mit Chrome 156: alle Prüfungen grün (siehe die Abweichungen unter „chrome“ in erwartung.json).
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beobachteFehler, projekteOeffnen, startApp, zustand } from "./helfer";

const FIXTURES = process.env.FIXTURES ?? fileURLToPath(new URL("../fixtures/", import.meta.url));
const leseJson = (pfad: string) => JSON.parse(readFileSync(pfad, "utf8"));

interface Eintrag {
  datei: string;
  importierbar: boolean;
  meldungMuster?: string;
  erwartet?: { name?: string; anzahl?: number };
  weglassen?: { importierbar: boolean };
  chrome?: { importierbar: boolean; erwartet?: { name?: string; anzahl?: number } };
}
// Chrome liest manches anders als Node (UTF-16 mit Kennung am Anfang): „chrome“ in erwartung.json überschreibt die Erwartung.
const erwartung: Eintrag[] = (leseJson(join(FIXTURES, "erwartung.json")) as Eintrag[]).map((e) => (e.chrome ? { ...e, ...e.chrome } : e));

/**
 * Meldungen der Konsole, die als Befund in erwartung.json stehen: Bei dieser Datei sind sie erlaubt, andere nicht,
 * und sie müssen auftreten (verschwinden sie, ist der Befund behoben und die Zeile hier zu streichen).
 */
const ERLAUBTE_KONSOLE: Record<string, RegExp> = {
  "projekte/koordinaten-extrem.codelia.json": /<g> attribute transform: Expected number/,
};

/** Merkt sich jeden Hinweis (.toast): Der Hinweis „läuft jetzt auch ohne Internet“ kann einen anderen überdecken. */
async function merkeHinweise(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const gesehen: string[] = [];
    (window as unknown as { __hinweise: string[] }).__hinweise = gesehen;
    const lies = () => document.querySelectorAll(".toast").forEach((t) => {
      const text = t.textContent?.trim();
      if (text && gesehen[gesehen.length - 1] !== text) gesehen.push(text);
    });
    new MutationObserver(lies).observe(document, { subtree: true, childList: true, characterData: true });
  });
  return () => page.evaluate(() => (window as unknown as { __hinweise: string[] }).__hinweise);
}

// ---------- Der Browserspeicher einer Klasse, aus tests/fixtures/sammlungen/klasse-25 ----------

interface Sicherung {
  projekte: { id: string }[];
  _klasse: { schueler: { name: string; kuerzel: string; projekte: { id: string }[] }[] };
}
const klasse = leseJson(join(FIXTURES, "sammlungen/klasse-25.codelia-sammlung.json")) as Sicherung;

/**
 * Die localStorage-Einträge, die ein Browser nach der Arbeit hätte: ein Eintrag je Projekt, das jüngste als „aktuell“
 * (die Sicherung ist nach Änderungszeit sortiert). Mit Kürzel nur die Projekte dieses Kindes, sonst alle Kinder in einem Browser.
 * Dasselbe liefert `npm run klasse:erzeugen -- --speicher datei.json [--nur MIA]`.
 */
function speicherVon(kuerzel?: string): Record<string, string> {
  const ids = kuerzel ? new Set(klasse._klasse.schueler.find((s) => s.kuerzel === kuerzel)!.projekte.map((p) => p.id)) : null;
  const eintraege: Record<string, string> = {};
  let juengstes: string | undefined;
  for (const projekt of klasse.projekte) {
    if (ids && !ids.has(projekt.id)) continue;
    eintraege[`codelia.projekt.${projekt.id}`] = JSON.stringify(projekt);
    juengstes ??= projekt.id;
  }
  if (juengstes) eintraege["codelia.aktuell"] = juengstes;
  if (kuerzel) eintraege["codelia.kuerzel"] = kuerzel;
  return eintraege;
}

test("Speicher eines Kindes: Die App startet mit dessen Projekten, dem jüngsten offen und dem Kürzel", async ({ page }) => {
  const f = beobachteFehler(page);
  const speicher = speicherVon("MIA");
  const anzahl = klasse._klasse.schueler.find((s) => s.kuerzel === "MIA")!.projekte.length;
  await startApp(page, { speicher });
  const z = await zustand(page);
  expect(z.projekte).toBe(anzahl);
  expect(z.projektId).toBe(speicher["codelia.aktuell"]);
  const dialog = await projekteOeffnen(page);
  await expect(dialog.locator(".projekt-kuerzel input")).toHaveValue("MIA");
  expect(f.fehler).toEqual([]);
  // Ein Neuladen überschreibt nichts: Der Helfer belegt nur beim ersten Laden des Tabs vor.
  await page.reload();
  await page.getByLabel("Projektname").waitFor();
  expect((await zustand(page)).projekte).toBe(anzahl);
});

test("Alle Kinder in einem Browser (gemeinsam benutztes Gerät): Die App startet ohne Fehler mit allen Projekten", async ({ page }) => {
  const f = beobachteFehler(page);
  const speicher = speicherVon();
  await startApp(page, { speicher });
  const z = await zustand(page);
  expect(z.projekte).toBe(klasse.projekte.length);
  expect(z.projektId).toBe(speicher["codelia.aktuell"]);
  expect(f.fehler).toEqual([]);
});

test("Sicherung wiederherstellen (zweites Dateifeld): Alle Projekte der Klasse kommen dazu", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const vorher = (await zustand(page)).projekte;
  const dialog = await projekteOeffnen(page);
  await dialog.locator('input[type="file"]').nth(1).setInputFiles(join(FIXTURES, "sammlungen/klasse-25.codelia-sammlung.json"));
  // Der Zustand zählt, nicht der Hinweis „59 Projekte wurden wiederhergestellt.“: Der Service Worker kann ihn mit seinem eigenen überdecken.
  await expect.poll(async () => (await zustand(page)).projekte).toBe(vorher + klasse.projekte.length);
  expect(f.fehler).toEqual([]);
});

// ---------- Jede Datei aus erwartung.json ----------

for (const e of erwartung.filter((x) => !x.importierbar)) {
  test(`abgelehnt: ${e.datei}`, async ({ page }) => {
    const f = beobachteFehler(page);
    const hinweise = await merkeHinweise(page);
    await startApp(page);
    const vorher = (await zustand(page)).projekte;
    const dialog = await projekteOeffnen(page);
    const sammlung = e.datei.startsWith("sammlungen/");
    await dialog.locator('input[type="file"]').nth(sammlung ? 1 : 0).setInputFiles(join(FIXTURES, e.datei));
    const unbekannt = /Blöcke?, die diese Version nicht kennt/.test(e.meldungMuster!);
    if (unbekannt && !sammlung) {
      // Einzeldateien mit Blöcken aus einer anderen Version: Rückfrage statt Hinweis.
      const frage = page.getByRole("alertdialog");
      await expect(frage).toContainText(/fehlt in dieser Version/);
      if (e.weglassen?.importierbar) {
        await frage.getByRole("button", { name: "Ohne diese Blöcke als Kopie öffnen" }).click();
        await expect.poll(async () => (await zustand(page)).projekte).toBe(vorher + 1);
      } else {
        await frage.getByRole("button", { name: "Abbrechen" }).click();
        expect((await zustand(page)).projekte).toBe(vorher);
      }
    } else {
      const muster = new RegExp(e.meldungMuster!, "u");
      await expect.poll(async () => (await hinweise()).some((t) => muster.test(t)), { message: `kein Hinweis passt zu /${e.meldungMuster}/` }).toBe(true);
      expect((await zustand(page)).projekte).toBe(vorher); // nichts wurde angelegt
    }
    // Beim Prüfen kaputter Blöcke meldet Blockly selbst etwas in die Konsole (englisch); davon abgesehen bleibt sie leer.
    expect(f.fehler.filter((t) => !/blockly|The block|missing/i.test(t))).toEqual([]);
  });
}

for (const e of erwartung.filter((x) => x.importierbar)) {
  test(`öffnet: ${e.datei}`, async ({ page }) => {
    test.setTimeout(90_000);
    const f = beobachteFehler(page);
    await startApp(page);
    const vorher = (await zustand(page)).projekte;
    const dialog = await projekteOeffnen(page);
    const sammlung = e.datei.startsWith("sammlungen/");
    await dialog.locator('input[type="file"]').nth(sammlung ? 1 : 0).setInputFiles(join(FIXTURES, e.datei));
    if (sammlung) {
      // Der Hinweis „wiederhergestellt“ kann vom Hinweis des Service Workers überdeckt werden; darum zählt der Zustand.
      await expect.poll(async () => (await zustand(page)).projekte).toBe(vorher + (e.erwartet?.anzahl ?? 1));
    } else if (e.datei.startsWith("aufgaben/")) {
      await expect(page.getByRole("region", { name: /^Aufgabe:/ })).toBeVisible();
    } else {
      // Die Datei mit 5000 Blöcken braucht beim Zeichnen mehrere Sekunden, auf einem belasteten Rechner länger.
      await expect(dialog).toBeHidden({ timeout: 40_000 });
      const name = e.erwartet?.name;
      if (name !== undefined) {
        // Heißt schon ein Projekt so (zum Beispiel das Startprojekt „Mein Programm“), hängt die App „ (2)“ an.
        const maske = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( \\(\\d+\\))?$`);
        await expect(page.getByLabel("Projektname")).toHaveValue(maske);
      }
    }
    const erlaubt = ERLAUBTE_KONSOLE[e.datei];
    expect(f.fehler.filter((t) => !erlaubt?.test(t))).toEqual([]);
    if (erlaubt) expect(f.fehler.length, "Die bekannte Meldung ist nicht mehr da: Befund und ERLAUBTE_KONSOLE anpassen").toBeGreaterThan(0);
  });
}
