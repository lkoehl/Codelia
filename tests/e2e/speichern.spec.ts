// Speichern in der Oberfläche: Was ein Kind ändert, muss nach dem Neuladen, dem Wechsel in eine andere App und bei einem
// Streit mit einem zweiten Fenster noch da sein. Die Speicherlogik darunter (storage.ts) prüft `check:regressions`;
// hier geht es um die Verdrahtung in App.tsx: Zeitgeber, Speichern beim Verlassen, die Knöpfe der Konfliktleiste und der
// Rückfrage beim Öffnen einer Datei, Umbenennen, Löschen.
//
// Geändert wird der Text im Block „zeige Text“ des Startprogramms (siehe `setzeAnzeigetext` in helfer.ts); ob er gespeichert
// ist, steht im localStorage (`imSpeicher`), nicht im Arbeitsraum.
import { expect, test, type Page } from "@playwright/test";
import { anzeigetext, beobachteFehler, imSpeicher, neuLaden, projekteOeffnen, projektName, setzeAnzeigetext, startApp, zustand } from "./helfer";

/** Wartet, bis der Text im Speicher steht. Der Autosave braucht 1,2 Sekunden plus bis zu 2 Sekunden Leerlauf. */
const erwarteImSpeicher = (page: Page, id: string, text: string) =>
  expect.poll(async () => (await imSpeicher(page, id))?.text, { timeout: 10_000, message: `„${text}“ steht nicht im Speicher` }).toBe(text);

/** Wartet, bis Blockly die Änderung gemeldet hat: Erst dann gilt das Projekt als ungesichert. */
const erwarteUngesichert = (page: Page) =>
  expect.poll(async () => (await zustand(page)).ungesichert, { message: "die Änderung wurde nicht bemerkt" }).toBe(true);

test("Änderung im Block: Der Autosave schreibt sie, und nach dem Neuladen ist sie noch da", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const { projektId } = await zustand(page);
  expect(await anzeigetext(page)).toBe("Hallo!");
  await setzeAnzeigetext(page, "Servus");
  await erwarteImSpeicher(page, projektId, "Servus");
  const z = await zustand(page);
  expect(z.ungesichert).toBe(false);
  expect(z.gespeichert?.rev, "Die Versionsnummer im Speicher weicht von der des Fensters ab").toBe(z.rev);

  await neuLaden(page);
  expect((await zustand(page)).projektId, "Nach dem Neuladen ist ein anderes Projekt offen").toBe(projektId);
  expect(await anzeigetext(page)).toBe("Servus");
  expect(f.fehler).toEqual([]);
});

test("Umbenennen: Der Name bleibt, auch wenn gleich danach neu geladen wird", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const { projektId } = await zustand(page);
  await projektName(page).fill("Mein Herz");
  await expect.poll(async () => (await imSpeicher(page, projektId))?.name, { timeout: 10_000 }).toBe("Mein Herz");
  await neuLaden(page);
  await expect(projektName(page)).toHaveValue("Mein Herz");
  expect((await zustand(page)).projektId).toBe(projektId);

  // Ohne zu warten: Der Name muss beim Verlassen der Seite mitgeschrieben werden.
  await projektName(page).fill("Mein Herz 2");
  await erwarteUngesichert(page);
  await neuLaden(page);
  await expect(projektName(page)).toHaveValue("Mein Herz 2");
  expect(f.fehler).toEqual([]);
});

test("Das Namensfeld verlassen, ohne den Namen zu ändern, schreibt nichts neu", async ({ page }) => {
  // Sonst bekäme das Projekt beim nächsten Speichern die aktuelle Zeit als Änderungszeit und eine neue Fassung, die ein zweites Fenster als Konflikt sähe.
  const f = beobachteFehler(page);
  await startApp(page);
  // Das Startprojekt wird beim Aufbau des Arbeitsraums einmal gespeichert; erst danach ist Ruhe.
  await expect.poll(async () => { const z = await zustand(page); return z.gespeichert !== null && !z.ungesichert; }, { timeout: 10_000, message: "das Startprojekt wurde nicht gespeichert" }).toBe(true);
  const vorher = await zustand(page);

  await projektName(page).click();
  await page.keyboard.press("Tab");
  await expect(projektName(page)).not.toBeFocused();
  // Ohne Änderung gilt das Projekt sofort weiter als gesichert; ein Zeitgeber würde es hier schon ungesichert melden.
  expect((await zustand(page)).ungesichert).toBe(false);
  // Der Autosave braucht 1,2 Sekunden plus bis zu 2 Sekunden Leerlauf: Wer ihn zu Unrecht auslöst, hat es danach getan.
  await page.waitForTimeout(3600);
  const nachher = await zustand(page);
  expect(nachher.ungesichert).toBe(false);
  expect(nachher.rev, "Eine neue Fassung wurde geschrieben").toBe(vorher.rev);
  expect(nachher.gespeichert, "Die Änderungszeit im Speicher hat sich geändert").toEqual(vorher.gespeichert);
  expect(f.fehler).toEqual([]);
});

test("Änderung und sofort neu laden: Der Stand wird beim Verlassen der Seite gerettet, vor dem Autosave", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const { projektId } = await zustand(page);
  await setzeAnzeigetext(page, "Gerade noch");
  await erwarteUngesichert(page);
  expect((await imSpeicher(page, projektId))?.text, "Der Autosave war schon durch: Der Test prüft dann nichts").toBe("Hallo!");

  await neuLaden(page);
  expect((await zustand(page)).projektId).toBe(projektId);
  expect(await anzeigetext(page)).toBe("Gerade noch");
  expect(f.fehler).toEqual([]);
});

test("Seite verschwindet im Hintergrund (visibilitychange): Der ungesicherte Stand wird sofort gespeichert", async ({ page }) => {
  // Am iPad kann der Wechsel in eine andere App enden, ohne dass pagehide kommt: Dann bliebe nur der Autosave von 1,2 Sekunden.
  const f = beobachteFehler(page);
  await startApp(page);
  const { projektId } = await zustand(page);
  await setzeAnzeigetext(page, "Vor dem Appwechsel");
  await erwarteUngesichert(page);
  expect((await imSpeicher(page, projektId))?.text, "Der Autosave war schon durch: Der Test prüft dann nichts").toBe("Hallo!");

  // Eine sichtbare Seite speichert nicht vorzeitig: Der Zustand wird im selben Atemzug gelesen, damit der Zeitgeber nichts verfälscht.
  const nachSichtbar = await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    return (window as unknown as { __codelia: { zustand(): { ungesichert: boolean } } }).__codelia.zustand().ungesichert;
  });
  expect(nachSichtbar, "Schon das Ereignis allein hat gespeichert, obwohl die Seite sichtbar ist").toBe(true);

  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const z = await zustand(page);
  expect(z.ungesichert).toBe(false);
  expect((await imSpeicher(page, projektId))?.text).toBe("Vor dem Appwechsel");
  expect(z.gespeichert?.rev).toBe(z.rev);
  expect(f.fehler).toEqual([]);
});

test("Ereignis pagehide allein genügt: Der ungesicherte Stand wird gespeichert, ohne dass die Seite verschwindet", async ({ page }) => {
  // Beim Neuladen kommt in Chrome vorher schon visibilitychange; das Ereignis muss darum für sich geprüft werden.
  const f = beobachteFehler(page);
  await startApp(page);
  const { projektId } = await zustand(page);
  await setzeAnzeigetext(page, "Beim Schließen");
  await erwarteUngesichert(page);
  expect((await imSpeicher(page, projektId))?.text, "Der Autosave war schon durch: Der Test prüft dann nichts").toBe("Hallo!");

  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  expect((await zustand(page)).ungesichert).toBe(false);
  expect((await imSpeicher(page, projektId))?.text).toBe("Beim Schließen");
  expect(f.fehler).toEqual([]);
});

// ---------- Zwei Fenster streiten um dasselbe Projekt ----------

/**
 * Ein zweites Fenster ändert das Projekt des ersten im Speicher (name, Text, höhere Versionsnummer), ohne dass es das erste
 * merkt, außer durch das Ereignis des Browsers. So sieht es aus, wenn jemand dasselbe Projekt in zwei Fenstern bearbeitet.
 */
async function fremdAendern(zwei: Page, id: string): Promise<void> {
  await zwei.evaluate((projektId) => {
    const schluessel = `codelia.projekt.${projektId}`;
    const projekt = JSON.parse(localStorage.getItem(schluessel) as string);
    projekt.rev = (projekt.rev ?? 0) + 5;
    projekt.name = "Andere Fassung";
    const setze = (k: unknown): void => {
      if (!k || typeof k !== "object") return;
      const o = k as { type?: string; inputs?: { TEXT?: { shadow?: { fields: { TEXT: string } } } } };
      if (o.type === "codelia_display_text" && o.inputs?.TEXT?.shadow) o.inputs.TEXT.shadow.fields.TEXT = "Fremd";
      Object.values(k).forEach(setze);
    };
    setze(projekt.workspace);
    localStorage.setItem(schluessel, JSON.stringify(projekt));
  }, id);
}

/** Zwei Fenster im selben Browser; im ersten steht eine ungesicherte eigene Änderung, im zweiten wurde fremd geändert. */
async function streit(context: import("@playwright/test").BrowserContext) {
  const eins = await context.newPage();
  const f = beobachteFehler(eins);
  await startApp(eins);
  const { projektId } = await zustand(eins);
  const zwei = await context.newPage();
  await zwei.goto("./");
  await fremdAendern(zwei, projektId);
  const leiste = eins.getByRole("alert").filter({ hasText: "in einem anderen Fenster" });
  await expect(leiste).toContainText("geändert");
  await setzeAnzeigetext(eins, "Meine Fassung");
  return { eins, zwei, projektId, leiste, f };
}

test("Konfliktleiste „Meine Version behalten“: Bis dahin bleibt die fremde Fassung, danach gilt die eigene", async ({ context }) => {
  const { eins, projektId, leiste, f } = await streit(context);
  // Der Autosave darf die fremde Änderung nicht still überschreiben.
  await eins.waitForTimeout(3500);
  expect(await imSpeicher(eins, projektId)).toMatchObject({ name: "Andere Fassung", text: "Fremd" });
  expect((await zustand(eins)).ungesichert).toBe(true);
  // Der Speicherfehler weicht dem Konflikt: Es steht nur die Konfliktleiste da, nicht zusätzlich „noch nicht gesichert“.
  await expect(eins.getByRole("alert").filter({ hasText: "noch nicht gesichert" })).toHaveCount(0);

  await leiste.getByRole("button", { name: "Meine Version behalten" }).click();
  await expect(leiste).toBeHidden();
  expect(await imSpeicher(eins, projektId)).toMatchObject({ name: "Mein Programm", text: "Meine Fassung" });
  const z = await zustand(eins);
  expect(z.ungesichert).toBe(false);
  expect(z.projektId).toBe(projektId);
  expect(z.gespeichert?.rev).toBe(z.rev);
  expect(f.fehler).toEqual([]);
});

test("Konfliktleiste „Als Kopie speichern“: Die eigene Fassung bekommt ein neues Projekt, das fremde bleibt unberührt", async ({ context }) => {
  const { eins, projektId, leiste, f } = await streit(context);
  await leiste.getByRole("button", { name: "Als Kopie speichern" }).click();
  await expect(leiste).toBeHidden();
  const z = await zustand(eins);
  expect(z.projektId, "Es entstand keine Kopie").not.toBe(projektId);
  expect(z.ungesichert).toBe(false);
  await expect(projektName(eins)).toHaveValue(/Kopie/);
  expect(await imSpeicher(eins, z.projektId)).toMatchObject({ name: z.name, text: "Meine Fassung" });
  expect(await imSpeicher(eins, projektId)).toMatchObject({ name: "Andere Fassung", text: "Fremd" });
  expect(f.fehler).toEqual([]);
});

test("Wurde das Projekt in einem anderen Fenster gelöscht, legt „Meine Version behalten“ es wieder an", async ({ context }) => {
  const eins = await context.newPage();
  const f = beobachteFehler(eins);
  await startApp(eins);
  const { projektId } = await zustand(eins);
  const zwei = await context.newPage();
  await zwei.goto("./");
  await zwei.evaluate((id) => localStorage.removeItem(`codelia.projekt.${id}`), projektId);
  const leiste = eins.getByRole("alert").filter({ hasText: "in einem anderen Fenster gelöscht" });
  await expect(leiste).toBeVisible();
  await setzeAnzeigetext(eins, "Noch da");
  await leiste.getByRole("button", { name: "Meine Version behalten" }).click();
  await expect(leiste).toBeHidden();
  expect(await imSpeicher(eins, projektId)).toMatchObject({ text: "Noch da" });
  expect(f.fehler).toEqual([]);
});

// ---------- Eine Datei, die es schon gibt ----------

/** Sichert das offene Projekt als Datei (sichtbarer Knopf) und gibt den Inhalt zurück. */
async function projektAlsDatei(page: Page) {
  const dialog = await projekteOeffnen(page);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Projektdatei sichern" }).click();
  const inhalt = await (await download).createReadStream();
  const teile: Buffer[] = [];
  for await (const teil of inhalt) teile.push(teil as Buffer);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  return { name: "projekt.codelia.json", mimeType: "application/json", buffer: Buffer.concat(teile) };
}

/** „Datei öffnen“ im Fenster „Projekte“ über den sichtbaren Knopf. */
async function dateiOeffnen(page: Page, datei: { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  const dialog = await projekteOeffnen(page);
  const [auswahl] = await Promise.all([page.waitForEvent("filechooser"), dialog.getByRole("button", { name: "Datei öffnen" }).click()]);
  await auswahl.setFiles(datei);
}

test("Datei öffnen, die es schon gibt: „Ersetzen“ holt den Stand der Datei zurück, ohne ein weiteres Projekt anzulegen", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const { projektId, projekte } = await zustand(page);
  const datei = await projektAlsDatei(page);
  await setzeAnzeigetext(page, "Geändert");
  await erwarteImSpeicher(page, projektId, "Geändert");

  await dateiOeffnen(page, datei);
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("gibt es schon");
  await expect(frage.getByRole("button", { name: "Als Kopie öffnen" })).toBeFocused(); // die harmlose Antwort
  await frage.getByRole("button", { name: "Ersetzen", exact: true }).click();
  await expect(frage).toBeHidden();

  expect(await anzeigetext(page)).toBe("Hallo!");
  await erwarteImSpeicher(page, projektId, "Hallo!");
  const z = await zustand(page);
  expect(z.projektId).toBe(projektId);
  expect(z.projekte).toBe(projekte);
  expect(z.ungesichert).toBe(false);
  expect(f.fehler).toEqual([]);
});

test("Datei öffnen, die es schon gibt: „Als Kopie öffnen“ lässt das vorhandene Projekt, wie es ist", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const { projektId, projekte } = await zustand(page);
  const datei = await projektAlsDatei(page);
  await setzeAnzeigetext(page, "Geändert");
  // Ohne abzuwarten: Der Wechsel selbst muss den ungesicherten Stand noch schreiben.
  await erwarteUngesichert(page);

  await dateiOeffnen(page, datei);
  await page.getByRole("alertdialog").getByRole("button", { name: "Als Kopie öffnen" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();

  const z = await zustand(page);
  expect(z.projektId, "Die Kopie hat die Kennung des Originals").not.toBe(projektId);
  expect(z.projekte).toBe(projekte + 1);
  expect(await anzeigetext(page)).toBe("Hallo!");
  expect(await imSpeicher(page, projektId)).toMatchObject({ text: "Geändert" });
  expect(await imSpeicher(page, z.projektId)).toMatchObject({ name: z.name, text: "Hallo!" });
  expect(f.fehler).toEqual([]);
});

// ---------- Löschen ----------

async function loescheOffenes(page: Page): Promise<void> {
  const name = await projektName(page).inputValue();
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: `Projekt „${name}“ löschen` }).click();
  await dialog.getByRole("button", { name: "Ja, löschen" }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

test("Löschen des offenen Projekts: Das Fenster wechselt auf das andere, mit dessen Stand", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const erstes = (await zustand(page)).projektId;
  await setzeAnzeigetext(page, "Erstes");
  await erwarteImSpeicher(page, erstes, "Erstes");
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Neues Projekt" }).click();
  await expect(dialog).toBeHidden();
  const zweites = (await zustand(page)).projektId;
  expect(zweites).not.toBe(erstes);
  expect(await anzeigetext(page)).toBe("Hallo!");

  await loescheOffenes(page);
  // Löschen fragt erst bei den anderen Projekten nach den Sperren: Der Wechsel kommt einen Augenblick nach dem Klick.
  await expect.poll(async () => (await zustand(page)).projektId).toBe(erstes);
  const z = await zustand(page);
  expect(z.projekte).toBe(1);
  expect(await anzeigetext(page)).toBe("Erstes");
  expect(await imSpeicher(page, zweites)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("codelia.aktuell"))).toBe(erstes);
  expect(f.fehler).toEqual([]);
});

test("Löschen des einzigen Projekts: Es entsteht ein frisches, kein leerer Bildschirm", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const altes = (await zustand(page)).projektId;
  await setzeAnzeigetext(page, "Weg damit");
  await erwarteImSpeicher(page, altes, "Weg damit");

  await loescheOffenes(page);
  await expect.poll(async () => (await zustand(page)).projektId).not.toBe(altes);
  const z = await zustand(page);
  expect(z.projekte).toBe(1);
  expect(await anzeigetext(page)).toBe("Hallo!");
  expect(await imSpeicher(page, altes)).toBeNull();
  await neuLaden(page);
  expect((await zustand(page)).projektId).toBe(z.projektId);
  expect(f.fehler).toEqual([]);
});

// ---------- Voller Speicher ----------

test("Voller Browserspeicher: Die App sagt es, bietet die Datei an und speichert nach „Erneut speichern“", async ({ page }) => {
  await startApp(page);
  const { projektId } = await zustand(page);
  // Nur Projekte schlagen fehl; Sperren und „zuletzt geöffnet“ schreibt die App weiter, wie bei einem fast vollen Speicher.
  await page.evaluate(() => {
    const echt = Storage.prototype.setItem;
    (window as unknown as { __speicherVoll: () => void; __speicherFrei: () => void }).__speicherVoll = () => {
      Storage.prototype.setItem = function (schluessel: string, wert: string) {
        if (schluessel.startsWith("codelia.projekt.")) throw new DOMException("voll", "QuotaExceededError");
        return echt.call(this, schluessel, wert);
      };
    };
    (window as unknown as { __speicherFrei: () => void }).__speicherFrei = () => { Storage.prototype.setItem = echt; };
    (window as unknown as { __speicherVoll: () => void }).__speicherVoll();
  });

  await setzeAnzeigetext(page, "Passt nicht mehr");
  const leiste = page.getByRole("alert").filter({ hasText: "noch nicht gesichert" });
  await expect(leiste).toBeVisible();
  await expect(leiste.getByRole("button", { name: "Projektdatei sichern" })).toBeVisible();
  await expect(page.locator(".toast")).toContainText("konnte nicht gespeichert werden");
  expect((await zustand(page)).ungesichert).toBe(true);
  expect((await imSpeicher(page, projektId))?.text).toBe("Hallo!");

  await page.evaluate(() => (window as unknown as { __speicherFrei: () => void }).__speicherFrei());
  await leiste.getByRole("button", { name: "Erneut speichern" }).click();
  await expect(leiste).toBeHidden();
  expect((await imSpeicher(page, projektId))?.text).toBe("Passt nicht mehr");
  expect((await zustand(page)).ungesichert).toBe(false);
});
