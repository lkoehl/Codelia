// Barrierefreiheit mit axe-core: Findet automatisch fehlende Namen, schwache Kontraste, falsche
// ARIA-Rollen. Axe findet nur einen Teil der Probleme (grob ein Drittel), ersetzt also keine Prüfung
// mit Tastatur und Screenreader. Blockly selbst (Arbeitsfläche, Werkzeugkasten) ist Fremdcode und wird
// hier nicht bewertet.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { ausprobieren, lernreiheOeffnen, projekteOeffnen, startApp } from "./helfer";

const BEKANNT_PFAD = "a11y-bekannt.json";
/** Bekannte, bewusst noch offene Verstöße: Regel + Zustand. Neue Verstöße lassen den Test scheitern. */
const bekannt: string[] = existsSync(BEKANNT_PFAD) ? JSON.parse(readFileSync(BEKANNT_PFAD, "utf8")) : [];
mkdirSync("galerie", { recursive: true });

/**
 * Wartet, bis alle Animationen und Übergänge mit Ende vorbei sind. Mitten im Einblenden (Meldung, Fenster) ist ein Text
 * halb durchsichtig, und axe misst einen Kontrast, den niemand sieht. Endlose Animationen (etwa ein Dreher) und
 * angehaltene werden nicht abgewartet, sonst hinge der Test; verborgen wird dadurch nichts.
 */
async function ruheAbwarten(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => {
      const ende = a.effect?.getComputedTiming().endTime;
      if (typeof ende !== "number" || !Number.isFinite(ende)) return true;
      return a.playState !== "running" && a.playState !== "pending";
    }),
  );
}

async function pruefe(page: Page, zustand: string): Promise<void> {
  await ruheAbwarten(page);
  const ergebnis = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude(".blocklySvg")
    .exclude(".blocklyToolboxDiv")
    .exclude(".blocklyFlyout")
    .analyze();
  const verstoesse = ergebnis.violations.map((v) => ({
    schluessel: `${zustand}: ${v.id}`,
    regel: v.id,
    wirkung: v.impact,
    hilfe: v.help,
    stellen: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
  }));
  writeFileSync(`galerie/a11y-${zustand}.json`, JSON.stringify(verstoesse, null, 2));
  const neu = verstoesse.filter((v) => !bekannt.includes(v.schluessel));
  expect(neu.map((v) => `${v.schluessel} (${v.wirkung}) @ ${v.stellen.join(" | ")}`), `neue Verstöße im Zustand „${zustand}“`).toEqual([]);
}

test("Start", async ({ page }) => {
  await startApp(page);
  await pruefe(page, "start");
});

// Die Meldung blendet in 0,35 s ein (toast-in, opacity von 0 bis 1). Misst axe mittendrin, ist der Text halb durchsichtig
// und der Kontrast zu gering (gemessen: zwischen etwa 0,75 und 0,93 Deckkraft unter 4,5:1): ein Fehler der Messung, nicht der
// Seite. Damit der Test nicht vom Zufall abhängt, läuft das Einblenden hier linear über zehn Sekunden und beginnt bei 78 Prozent;
// `pruefe` muss bis zum Ende der Animation warten (rund zwei Sekunden), statt sofort zu messen.
test("Eine einblendende Meldung wird erst nach dem Einblenden gemessen", async ({ page }) => {
  await startApp(page);
  // Mit dem Fenster „Aufgabe für die Klasse“ im Hintergrund, wie im Test darunter (dort tauchte der Fehler auf): Nur über
  // dessen Hintergrund kann axe die Farbe unter der Meldung bestimmen, über den Blöcken oder der Projektliste nicht.
  const dialog = await projekteOeffnen(page);
  await dialog.locator("summary", { hasText: "Für Lehrkräfte" }).click();
  await dialog.getByRole("button", { name: /Als Aufgabe für die Klasse speichern/ }).click();
  await expect(page.getByRole("dialog", { name: /Aufgabe für die Klasse/ })).toBeVisible();
  await page.addStyleTag({
    content: ".toast { animation-duration: 10s !important; animation-delay: -7.8s !important; animation-timing-function: linear !important; }",
  });
  await page.evaluate(() => {
    const meldung = document.createElement("div");
    meldung.className = "toast toast-ok";
    meldung.setAttribute("role", "status");
    meldung.innerHTML = "<span>Gespeichert.</span>";
    document.body.append(meldung);
  });
  await pruefe(page, "meldung-einblenden");
});

test("Projekte-Fenster, beide Reiter", async ({ page }) => {
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await pruefe(page, "projekte-meine");
  await dialog.getByRole("tab", { name: "Beispiele" }).click();
  await pruefe(page, "projekte-beispiele");
});

test("Aufgabenkarte und laufender Simulator mit Variablenleiste", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 4);
  await ausprobieren(page).click();
  await expect(page.getByRole("list", { name: "Variablen" })).toBeVisible();
  await pruefe(page, "aufgabe-simulator");
});

test("Schritt für Schritt mit „Weiter“", async ({ page }) => {
  await startApp(page);
  await lernreiheOeffnen(page, 1);
  await page.getByLabel("Tempo des Simulators").selectOption("schritt");
  await ausprobieren(page).click();
  await expect(page.getByRole("button", { name: "Weiter" })).toBeVisible();
  await pruefe(page, "schritt");
});

// Handy hochkant: andere Anordnung (Reiter, schmaler Werkzeugkasten, schwebender „Weiter“, zugeklappte Aufgabe) und damit
// andere Kontraste und Namen als am Laptop. Jeder Zustand schreibt seinen eigenen Bericht (galerie/a11y-handy-….json).
test.describe("Handy hochkant", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("Schritt-Tempo mit dem schwebenden „Weiter“ im Reiter „Blöcke“", async ({ page }) => {
    await startApp(page);
    await lernreiheOeffnen(page, 1);
    await page.getByRole("button", { name: "Simulator", exact: true }).click();
    await page.getByLabel("Tempo des Simulators").selectOption("schritt");
    await ausprobieren(page).click();
    await page.getByRole("button", { name: "Blöcke", exact: true }).click();
    await expect(page.locator(".schritt-schweber")).toBeVisible();
    await pruefe(page, "handy-schritt");
  });

  test("Zugeklappte Aufgabe", async ({ page }) => {
    await startApp(page);
    await lernreiheOeffnen(page, 4);
    await expect(page.getByRole("button", { name: "Aufgabe lesen" })).toBeVisible();
    await pruefe(page, "handy-aufgabe-zu");
  });
});

test("Dialog „Aufgabe für die Klasse“", async ({ page }) => {
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  await dialog.locator("summary", { hasText: "Für Lehrkräfte" }).click();
  await dialog.getByRole("button", { name: /Als Aufgabe für die Klasse speichern/ }).click();
  await expect(page.getByRole("dialog", { name: /Aufgabe für die Klasse/ })).toBeVisible();
  await pruefe(page, "aufgabe-erstellen");
});

test("Dialog „Über Codelia“", async ({ page }) => {
  await startApp(page);
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Gerät prüfen" }).click();
  await expect(dialog.getByRole("list", { name: "Ergebnis des Gerätechecks" })).toBeVisible();
  await pruefe(page, "ueber");
});

test("Dialog „Über Codelia“ mit Calliope-Prüfung (Fakeboard)", async ({ page }) => {
  await startApp(page, { query: "?fakeboard" });
  await page.waitForFunction(() => Boolean((window as unknown as { fakeboard?: unknown }).fakeboard));
  await page.getByRole("button", { name: /Calliope verbinden/ }).click();
  await page.getByRole("button", { name: /^\s*Übertragen/ }).click();
  await expect(page.locator(".toast")).toContainText("Dein Programm läuft jetzt auf dem Calliope mini");
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
  await dialog.getByRole("button", { name: "Gerät prüfen" }).click();
  await dialog.getByRole("button", { name: "Calliope prüfen" }).click();
  await expect(dialog.getByRole("list", { name: "Ergebnis der Calliope-Prüfung" })).toBeVisible();
  await pruefe(page, "ueber-calliope");
});

test("Dialog „Über Codelia“: Bericht zum Markieren, wenn das Kopieren verweigert wird", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("nicht erlaubt")) }, configurable: true });
    document.execCommand = () => false;
  });
  await startApp(page);
  await page.getByRole("button", { name: /Über Codelia/ }).click();
  const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
  await dialog.getByRole("button", { name: "Gerät prüfen" }).click();
  await dialog.getByRole("button", { name: "Bericht kopieren" }).click();
  await expect(dialog.getByRole("textbox", { name: "Bericht" })).toBeVisible();
  await pruefe(page, "ueber-bericht");
});

// ---------- Tastatur: Fokusführung der Fenster ----------

/** Liegt der Fokus gerade im Fenster? (Tab darf nie hinter das Fenster auf Blöcke und Knöpfe fallen, die man nicht sieht.) */
const fokusImFenster = (fenster: Locator) => fenster.evaluate((d) => d.contains(document.activeElement));

test("Fenster „Über Codelia“ mit der Tastatur: Fokus im Fenster, Tab bleibt darin, Escape gibt den Fokus an „Über“ zurück", async ({ page }) => {
  await startApp(page);
  const ausloeser = page.getByRole("button", { name: /Über Codelia/ });
  await ausloeser.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: /Über Codelia/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Schließen" })).toBeFocused();

  // Weiter als die Zahl der bedienbaren Elemente: Der Fokus muss im Kreis laufen und nie hinter das Fenster fallen.
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    expect(await fokusImFenster(dialog), `Tab Nr. ${i + 1} landete hinter dem Fenster`).toBe(true);
  }
  await dialog.getByRole("button", { name: "Schließen" }).focus();
  await page.keyboard.press("Shift+Tab");
  expect(await fokusImFenster(dialog), "Umschalt+Tab vom ersten Element landete hinter dem Fenster").toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(ausloeser).toBeFocused();
});

/** Die Elemente, auf die Tab im Fenster wirklich trifft: sichtbar und nicht per tabindex="-1" ausgenommen (Reiter, die gerade nicht gewählt sind). */
const tabfolge = (fenster: Locator) =>
  fenster.evaluate((d) =>
    Array.from(d.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), summary, [tabindex]"))
      .filter((e) => e.tabIndex >= 0 && e.getClientRects().length > 0)
      .map((e) => e.getAttribute("aria-label") ?? e.textContent?.trim() ?? e.tagName),
  );
const aktivesElement = (fenster: Locator) =>
  fenster.evaluate((d) => {
    const e = document.activeElement;
    return d.contains(e) ? (e?.getAttribute("aria-label") ?? e?.textContent?.trim() ?? e?.tagName ?? null) : "außerhalb";
  });

test("Fenster „Projekte“ mit der Tastatur: Anfangsfokus auf dem ersten Reiter, Tab und Umschalt+Tab im Kreis, Escape gibt den Fokus zurück", async ({ page }) => {
  await startApp(page);
  const ausloeser = page.getByRole("button", { name: "Projekte", exact: true });
  await ausloeser.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Projekte" });
  await expect(dialog).toBeVisible();
  // Nicht das „i“ und nicht „Schließen“ (beide stehen davor), sondern der Reiter: Dort geht es weiter.
  await expect(dialog.getByRole("tab", { name: "Meine Projekte" })).toBeFocused();

  for (const reiter of ["Meine Projekte", "Beispiele"]) {
    await dialog.getByRole("tab", { name: reiter }).click();
    const folge = await tabfolge(dialog);
    const erstes = folge[0];
    const letztes = folge[folge.length - 1];
    expect(folge.length, `Reiter ${reiter}: zu wenige bedienbare Elemente`).toBeGreaterThan(3);

    // Vom letzten Element springt Tab zum ersten, vom ersten Umschalt+Tab zum letzten.
    await dialog.evaluate((d) => {
      const alle = Array.from(d.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), summary, [tabindex]"))
        .filter((e) => e.tabIndex >= 0 && e.getClientRects().length > 0);
      alle[alle.length - 1].focus();
    });
    expect(await aktivesElement(dialog)).toBe(letztes);
    await page.keyboard.press("Tab");
    expect(await aktivesElement(dialog), `Reiter ${reiter}: Tab vom letzten Element`).toBe(erstes);
    await page.keyboard.press("Shift+Tab");
    expect(await aktivesElement(dialog), `Reiter ${reiter}: Umschalt+Tab vom ersten Element`).toBe(letztes);

    // Weiter als die Zahl der Elemente: Der Fokus darf nie hinter das Fenster fallen.
    for (let i = 0; i < folge.length + 6; i++) {
      await page.keyboard.press("Tab");
      expect(await fokusImFenster(dialog), `Reiter ${reiter}: Tab Nr. ${i + 1} landete hinter dem Fenster`).toBe(true);
    }
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(ausloeser).toBeFocused();
});

test("Escape in einer Rückfrage über dem Fenster „Projekte“ schließt beide", async ({ page }) => {
  // Eigenheit von heute, die der Umbau auf den gemeinsamen Fokus-Hook nicht verschieben darf.
  await startApp(page);
  const dialog = await projekteOeffnen(page);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Projektdatei sichern" }).click();
  const teile: Buffer[] = [];
  for await (const teil of await (await download).createReadStream()) teile.push(teil as Buffer);
  const [auswahl] = await Promise.all([page.waitForEvent("filechooser"), dialog.getByRole("button", { name: "Datei öffnen" }).click()]);
  await auswahl.setFiles({ name: "projekt.codelia.json", mimeType: "application/json", buffer: Buffer.concat(teile) });
  const frage = page.getByRole("alertdialog");
  await expect(frage).toContainText("gibt es schon");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(frage).toBeHidden();
  await expect(dialog).toBeHidden();
});

test("Fenster „Neue Variable“ mit der Tastatur: Tab bleibt im Fenster, Escape schließt es", async ({ page }) => {
  await startApp(page);
  await page.locator(".blocklyTreeRow", { hasText: "Variablen" }).first().click();
  await page.locator(".blocklyFlyoutButton", { hasText: "Neue Variable anlegen" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Neue Variable" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Name")).toBeFocused();

  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await fokusImFenster(dialog), `Tab Nr. ${i + 1} landete hinter dem Fenster`).toBe(true);
  }
  await dialog.getByLabel("Name").focus();
  await page.keyboard.press("Shift+Tab");
  expect(await fokusImFenster(dialog), "Umschalt+Tab vom ersten Element landete hinter dem Fenster").toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
