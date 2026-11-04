// Fehler, die eine unabhängige Prüfung von Phase 5 gefunden hat. Jeder Test hat die Stelle gefunden,
// bevor sie repariert war; sie stehen hier, damit sie nicht wiederkommen.
import { expect, test, type Page } from "@playwright/test";
import { ausprobieren, beobachteFehler, blockAnzahl, erwarteHinweis, lernreiheOeffnen, merkeHinweise, projekteOeffnen, projektName, startApp } from "./helfer";

interface Debug {
  workspace: {
    getAllBlocks(sortiert: boolean): { type: string; dispose(heilen: boolean): void; moveBy(x: number, y: number): void }[];
    getBlockById(id: string): { getInputTargetBlock(name: string): { setFieldValue(wert: string, feld: string): void } } | null;
  };
  maschine: { laeuft: boolean; wartetAufSchritt: boolean; aktiverBlock: string | null };
}
const debug = <T,>(page: Page, f: (d: Debug) => T) =>
  page.evaluate(`(${f.toString()})(window.__codelia)`) as Promise<T>;

const AUFGABE = (zusatz: object = {}) => ({
  typ: "codelia-aufgabe", formatVersion: 1, id: "befund-1", titel: "Per Link", schritte: ["Schritt eins"],
  workspace: { blocks: { languageVersion: 0, blocks: [{ type: "codelia_on_start", x: 20, y: 20 }] } },
  ...zusatz,
});

test("Rückgängig führt nach „Zurücksetzen“ nicht in den alten Stand zurück", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  await lernreiheOeffnen(page, 2);
  const anfang = await blockAnzahl(page);
  await debug(page, (d) => d.workspace.getAllBlocks(false).find((b) => b.type === "codelia_wait")!.dispose(true));
  expect(await blockAnzahl(page)).toBeLessThan(anfang); // der Warte-Block samt seiner Zahl ist weg
  await page.waitForTimeout(300); // Blockly meldet Änderungen mit einem Atemzug Verzögerung

  await page.getByRole("region", { name: /^Aufgabe:/ }).getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  await expect.poll(() => blockAnzahl(page)).toBe(anfang);

  await page.getByRole("button", { name: "Rückgängig" }).click();
  await page.waitForTimeout(300);
  expect(await blockAnzahl(page), "Rückgängig darf den gelöschten Block nicht wieder einfügen").toBe(anfang);
  expect(f.fehler).toEqual([]);
});

// Blockly lässt bei einem Fehler beim Laden die Aufzeichnung für „Rückgängig“ ausgeschaltet. Eine abgelehnte Datei machte
// „Rückgängig“ und „Wiederholen“ bis zum Neuladen der Seite wirkungslos.
test("Nach einer abgelehnten Projektdatei geht „Rückgängig“ noch", async ({ page }) => {
  const f = beobachteFehler(page);
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  // Besteht die einfachen Vorprüfungen (bekannte Blöcke, gültige Kennungen) und scheitert erst beim Laden in Blockly:
  // ein Textblock im Zahleneingang von „zeige Zahl“.
  const kaputt = {
    id: "e2e-kaputt", name: "Kaputt", formatVersion: 4, geaendertAm: "2026-11-02T09:30:00.000Z",
    workspace: { blocks: { languageVersion: 0, blocks: [{
      type: "codelia_on_start", id: "s",
      next: { block: { type: "codelia_display_number", id: "z", inputs: { NUM: { block: { type: "text", id: "t", fields: { TEXT: "a" } } } } } },
    }] } },
  };
  const dialog = await projekteOeffnen(page);
  const [auswahl] = await Promise.all([page.waitForEvent("filechooser"), dialog.getByRole("button", { name: "Datei öffnen" }).click()]);
  await auswahl.setFiles({ name: "kaputt.codelia.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(kaputt)) });
  await erwarteHinweis(hinweise, "Dieses Projekt lässt sich nicht öffnen");
  await page.keyboard.press("Escape"); // das Fenster „Projekte“ bleibt nach der Ablehnung offen
  await expect(dialog).toBeHidden();

  // Danach arbeiten wie sonst: einen Block löschen und die Änderung zurücknehmen.
  const anfang = await blockAnzahl(page);
  await debug(page, (d) => d.workspace.getAllBlocks(false).find((b) => b.type === "codelia_display_text")!.dispose(true));
  expect(await blockAnzahl(page)).toBeLessThan(anfang);
  await page.waitForTimeout(300); // Blockly meldet Änderungen mit einem Atemzug Verzögerung
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect.poll(() => blockAnzahl(page), { message: "Rückgängig muss den gelöschten Block zurückbringen" }).toBe(anfang);
  expect(f.fehler).toEqual([]);
});

test("Rückfrage „Zurücksetzen“: Fokus auf der harmlosen Antwort, Tab bleibt im Fenster, Escape bricht ab", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 2);
  const karte = page.getByRole("region", { name: /^Aufgabe:/ });
  const aufKarte = karte.getByRole("button", { name: "Zurücksetzen", exact: true });
  await aufKarte.click();
  const frage = page.getByRole("alertdialog");
  await expect(frage.getByRole("button", { name: "Abbrechen" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(frage.getByRole("button", { name: "Zurücksetzen", exact: true })).toBeFocused(); // von „Abbrechen“ im Kreis
  await page.keyboard.press("Escape");
  await expect(frage).toBeHidden();
  await expect(aufKarte).toBeFocused(); // der Fokus kehrt dorthin zurück, wo er war
});

test("Aufgabendialog: Der Fokus bleibt im Feld, auch wenn im Hintergrund gespeichert wird", async ({ page }) => {
  await startApp(page);
  // Eine Änderung, die gleich automatisch gesichert wird und die Seite neu zeichnet.
  await debug(page, (d) => d.workspace.getAllBlocks(false)[0].moveBy(30, 30));
  const dialog = await projekteOeffnen(page);
  await dialog.locator("summary", { hasText: "Für Lehrkräfte" }).click();
  await dialog.getByRole("button", { name: /Als Aufgabe für die Klasse speichern/ }).click();
  const aufgabe = page.getByRole("dialog", { name: /Aufgabe für die Klasse/ });
  await expect(aufgabe.getByLabel("Titel")).toBeFocused();
  const schritte = aufgabe.getByLabel(/^Schritte/);
  await schritte.click();
  await page.waitForTimeout(3500); // länger als die Wartezeit des Speicherns
  await expect(schritte).toBeFocused();
  await page.keyboard.type("Erster Schritt");
  await expect(schritte).toHaveValue("Erster Schritt");
});

test("Aufgabendialog: Zu viele Schritte werden gemeldet, und es entsteht keine Datei", async ({ page }) => {
  let heruntergeladen = false;
  page.on("download", () => { heruntergeladen = true; });
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dialog.locator("summary", { hasText: "Für Lehrkräfte" }).click();
  await dialog.getByRole("button", { name: /Als Aufgabe für die Klasse speichern/ }).click();
  const aufgabe = page.getByRole("dialog", { name: /Aufgabe für die Klasse/ });
  await aufgabe.getByLabel(/^Schritte/).fill(Array.from({ length: 21 }, (_, i) => `Schritt ${i + 1}`).join("\n"));
  await aufgabe.getByRole("button", { name: "Aufgabendatei speichern" }).click();
  await expect(aufgabe.getByRole("alert")).toContainText("höchstens 20 Schritte");
  await page.waitForTimeout(500);
  expect(heruntergeladen).toBe(false);
  await expect(aufgabe).toBeVisible(); // das Fenster bleibt offen, der Text geht nicht verloren
});

test("Meldungen stehen über offenen Fenstern", async ({ page }) => {
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dialog.locator('input[type="file"]').first().setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("das ist kein json") });
  const meldung = page.locator(".toast");
  await expect(meldung).toBeVisible();
  const obenAuf = await meldung.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const oben = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!oben && el.contains(oben);
  });
  expect(obenAuf, "Die Meldung liegt unter dem Fenster").toBe(true);
});

test("Lernreihe: Die Nummern vor den Programmen sind weiß auf Akzentfarbe lesbar", async ({ page }) => {
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("tab", { name: "Beispiele" }).click();
  const nummer = dialog.locator(".lernreihe .reihe-nummer").first();
  await expect(nummer).toBeVisible();
  const stil = await nummer.evaluate((el) => {
    const s = getComputedStyle(el);
    return { farbe: s.color, anzeige: s.display, schrift: s.fontSize };
  });
  // „grid“ statt „inline-grid“: Als Kind eines Gitters macht der Browser das Element zum Blockelement.
  expect(stil).toEqual({ farbe: "rgb(255, 255, 255)", anzeige: "grid", schrift: "15.2px" });
});

test("Schritt für Schritt: „Weiter“ behält den Tastaturfokus", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 1);
  await page.getByLabel("Tempo des Simulators").selectOption("schritt");
  await ausprobieren(page).click();
  const weiter = page.getByRole("button", { name: "Weiter" });
  await expect.poll(() => debug(page, (d) => d.maschine.wartetAufSchritt)).toBe(true);
  await weiter.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => debug(page, (d) => d.maschine.aktiverBlock), { timeout: 15_000 }).toBe("hallo-bild");
  await expect.poll(() => debug(page, (d) => d.maschine.wartetAufSchritt)).toBe(true);
  await expect(weiter).toBeFocused();
  await expect(page.locator(".sim-status")).toContainText("Weiter");
});

test("Beim Wechsel auf „Normal“ verschwindet die Markierung des Blocks sofort", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 1);
  const markiert = page.locator('.blocklyBlockCanvas [filter^="url"]');
  await page.getByLabel("Tempo des Simulators").selectOption("schritt");
  await ausprobieren(page).click();
  await expect(markiert).toHaveCount(1);
  await page.getByLabel("Tempo des Simulators").selectOption("normal");
  // Der Text läuft noch mehrere Sekunden über die Matrix: Die Markierung darf nicht bis dahin stehen bleiben.
  await expect(markiert).toHaveCount(0, { timeout: 1500 });
});

test("Klassenlink in einem zweiten Fenster: Die Aufgabe kommt an, als Kopie, und kein fremdes Projekt", async ({ context }) => {
  const route = (seite: Page) => seite.route("**/aufgaben/klasse.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(AUFGABE()) }));
  const eins = await context.newPage();
  await route(eins);
  await startApp(eins, { query: "?aufgabe=aufgaben/klasse.json" });
  await expect(eins.getByRole("region", { name: "Aufgabe: Per Link" })).toBeVisible();

  const zwei = await context.newPage();
  const f = beobachteFehler(zwei);
  await route(zwei);
  await startApp(zwei, { query: "?aufgabe=aufgaben/klasse.json" });
  await expect(zwei.getByRole("region", { name: "Aufgabe: Per Link" })).toBeVisible({ timeout: 15_000 });
  await expect(projektName(zwei)).toHaveValue(/Kopie/);
  await expect(zwei.locator(".toast")).toContainText("in einem anderen Fenster offen");
  expect(f.fehler).toEqual([]);
});

test("Aufgabe, deren Einschränkung nichts übrig lässt, wird mit klarer Meldung abgelehnt", async ({ page }) => {
  await page.route("**/aufgaben/leer.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(AUFGABE({ kategorien: ["anzeige"] })) }));
  await startApp(page, { query: "?aufgabe=aufgaben/leer.json" });
  await expect(page.locator(".toast")).toContainText("Bereiche, die diese Fassung von Codelia nicht kennt");
  await expect(page.getByRole("region", { name: /^Aufgabe:/ })).toHaveCount(0);
  await expect(page.getByLabel(/^Stufe/)).toBeEnabled();
});

test("Eingeschränkte Aufgabe: Bereiche, die sie nicht erlaubt, sind in den Erweiterungen gesperrt statt wirkungslos", async ({ page }) => {
  await page.route("**/aufgaben/eng.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(AUFGABE({ kategorien: ["Anzeige", "Funk", "Erweiterungen"] })) }));
  await startApp(page, { query: "?aufgabe=aufgaben/eng.json" });
  await expect(page.getByRole("region", { name: /^Aufgabe:/ })).toBeVisible();
  await page.getByRole("treeitem", { name: "Erweiterungen" }).click();
  const panel = page.getByRole("region", { name: "Erweiterungen" });
  await expect(panel.getByRole("button", { name: /^Ton:/ })).toBeDisabled();
  await expect(panel.getByRole("button", { name: /^Pins:/ })).toBeDisabled();
  await expect(panel.getByRole("button", { name: /^Funk/ })).toBeEnabled(); // erlaubt
  await expect(panel.getByRole("button", { name: /CO₂/ })).toBeEnabled(); // Hardware hängt an „Erweiterungen“
});

test("Eine Fehlermeldung zur Aufgabe wird nicht von „läuft jetzt auch ohne Internet“ überschrieben", async ({ page }) => {
  await page.route("**/aufgaben/weg.json", (r) => r.fulfill({ status: 404, body: "" }));
  await startApp(page, { query: "?aufgabe=aufgaben/weg.json" });
  await expect(page.locator(".toast")).toContainText("nicht gefunden");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForTimeout(1500);
  await expect(page.locator(".toast")).toContainText("nicht gefunden");
  expect(page.url()).toContain("aufgabe="); // erst nach einem erfolgreichen Laden wird die Adresse aufgeräumt
});

test("Auch eine Meldung mit gutem Ausgang wird nicht von „läuft jetzt auch ohne Internet“ überschrieben, der Hinweis kommt danach", async ({ page, context }) => {
  // Der Service Worker wird zurückgehalten, bis die andere Meldung steht: So kommt sein Hinweis sicher danach (im Betrieb
  // kam er manchmal im selben Zug wie das Ergebnis einer Wiederherstellung, und das Ergebnis war nie zu sehen).
  // Den Abruf des Skripts sieht nur der Kontext, nicht die Seite.
  let freigeben = () => {};
  const frei = new Promise<void>((weiter) => { freigeben = weiter; });
  await context.route("**/sw.js", async (route) => { await frei; await route.continue(); });
  await startApp(page);
  await lernreiheOeffnen(page, 4);
  await expect(page.locator(".toast")).toContainText("ist bereit");
  freigeben();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForTimeout(1500); // der Hinweis käme sofort, sobald der Service Worker bereit ist
  await expect(page.locator(".toast")).toContainText("ist bereit");
  // Die Meldung verschwindet nach acht Sekunden; erst dann ist Platz für den Hinweis, und er geht nicht verloren.
  await expect(page.locator(".toast")).toContainText("läuft jetzt auch ohne Internet", { timeout: 15_000 });
});

test.describe("Schmale Ansicht (iPad hochkant)", () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test("Langsam und Schritt laufen weiter, wenn man zum Editor wechselt", async ({ page }) => {
    await startApp(page);
    await lernreiheOeffnen(page, 1);
    await page.getByRole("button", { name: "Simulator", exact: true }).click();
    await page.getByLabel("Tempo des Simulators").selectOption("schritt");
    await ausprobieren(page).click();
    await expect.poll(() => debug(page, (d) => d.maschine.wartetAufSchritt)).toBe(true);
    await page.getByRole("button", { name: "Blöcke", exact: true }).click();
    await page.waitForTimeout(500);
    expect(await debug(page, (d) => d.maschine.laeuft), "Der Lauf darf beim Wechsel nicht enden").toBe(true);
    expect(await debug(page, (d) => d.maschine.aktiverBlock)).toBe("hallo-text");
  });

  test("Im normalen Tempo ruht der Simulator im Hintergrund und startet bei Änderungen nicht von selbst", async ({ page }) => {
    await startApp(page);
    await lernreiheOeffnen(page, 7);
    await page.getByRole("button", { name: "Simulator", exact: true }).click();
    await ausprobieren(page).click();
    await expect.poll(() => debug(page, (d) => d.maschine.laeuft)).toBe(true);
    await page.getByRole("button", { name: "Blöcke", exact: true }).click();
    await expect.poll(() => debug(page, (d) => d.maschine.laeuft)).toBe(false);
    // Eine Änderung im Editor lässt den versteckten Simulator ruhen.
    await page.evaluate(() => {
      const d = (window as unknown as { __codelia: Debug }).__codelia;
      const block = d.workspace.getAllBlocks(false).find((b) => b.type === "codelia_wait") as unknown as { getInputTargetBlock(n: string): { setFieldValue(v: number, f: string): void } };
      block.getInputTargetBlock("TIME").setFieldValue(123, "NUM");
    });
    await page.waitForTimeout(800);
    expect(await debug(page, (d) => d.maschine.laeuft)).toBe(false);
  });
});
