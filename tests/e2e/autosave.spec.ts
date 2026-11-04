// Lückentests für das Speichern im Hintergrund: Autosave ohne requestIdleCallback, Aufschub beim Ziehen, der Tipp zum
// Sichern als Datei und die Weigerung, bei einem Speicherfehler das Projekt zu verlassen. Sie halten fest, was bisher
// nur von Hand zu sehen war, damit App.tsx umgebaut werden kann, ohne dass es unbemerkt kippt.
import { expect, test, type Page } from "@playwright/test";
import {
  anzeigetext, beobachteFehler, erwarteHinweis, imSpeicher, merkeHinweise, neuLaden, projektName, projekteOeffnen, setzeAnzeigetext,
  startApp, zustand,
} from "./helfer";

// Ohne Service Worker erscheint nie der Hinweis „Codelia läuft jetzt auch ohne Internet.“: Er käme zu zufälligen Zeiten
// und mischte sich in die Hinweise, die diese Tests zählen.
test.use({ serviceWorkers: "block" });

const TIPP = "Tipp: Sichere dein Projekt auch als Datei";
const SICHERUNG_SCHLUESSEL = "codelia.sicherung";

/**
 * Lässt React zeichnen und seine Wirkungen laufen. Die Uhr der Seite steht dann still, aber React arbeitet über einen
 * MessageChannel: Zwei Nachrichten laufen erst nach dem, was bis dahin eingereiht war.
 */
async function reactZeichnenLassen(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++) {
      await new Promise<void>((fertig) => {
        const kanal = new MessageChannel();
        kanal.port1.onmessage = () => fertig();
        kanal.port2.postMessage(0);
      });
    }
  });
}

/**
 * Wie oft ist der Tipp bisher erschienen? Die Liste aus `merkeHinweise` reicht dafür nicht: Sie schreibt einen Text, der
 * gleich noch einmal erscheint, nur einmal auf. Darum zählt ein eigener Beobachter jedes neue Auftauchen der Meldung.
 */
async function tippAnzahl(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __tippZaehler: number }).__tippZaehler);
}

/**
 * Startet mit angehaltener Uhr (10:00:30). Danach läuft die Zeit nur, wenn der Test sie mit `page.clock.runFor`
 * vorwärts schiebt. Der Zeitgeber des Tipps beginnt beim Start der Seite, also wenige Sekunden nach 10:00:00.
 *
 * Die Seite wird einmal neu geladen: Beim allerersten Start gilt das neu angelegte Projekt schon als bearbeitet (die
 * Ladeereignisse des Startprogramms kommen, nachdem der Zuhörer angemeldet ist), und der Tipp käme auch ohne Eingabe.
 * Nach dem Neuladen ist das Projekt gespeichert und unberührt; erst eine Eingabe zählt als Bearbeitung.
 */
async function startMitUhr(page: Page): Promise<() => Promise<string[]>> {
  const hinweise = await merkeHinweise(page);
  await page.addInitScript((tipp) => {
    (window as unknown as { __tippZaehler: number }).__tippZaehler = 0;
    new MutationObserver((aenderungen) => {
      for (const a of aenderungen) {
        a.addedNodes.forEach((knoten) => {
          const element = knoten instanceof Element ? knoten : null;
          const meldung = element?.matches(".toast") ? element : element?.querySelector(".toast");
          if (meldung?.textContent?.includes(tipp)) (window as unknown as { __tippZaehler: number }).__tippZaehler++;
        });
      }
    }).observe(document, { subtree: true, childList: true });
  }, TIPP);
  await page.clock.install({ time: new Date("2026-11-04T10:00:00") });
  await startApp(page);
  await expect.poll(async () => (await zustand(page)).ungesichert, { message: "das neue Projekt ist gespeichert" }).toBe(false);
  await neuLaden(page);
  await page.clock.pauseAt(new Date("2026-11-04T10:00:30"));
  return hinweise;
}

// ---------- Autosave ----------

test("Autosave ohne requestIdleCallback: Die Änderung wird trotzdem gespeichert", async ({ page }) => {
  const f = beobachteFehler(page);
  // Ältere Safari-Versionen kennen requestIdleCallback nicht; die App fällt dann auf einen Zeitgeber zurück.
  await page.addInitScript(() => {
    Object.defineProperty(window, "requestIdleCallback", { value: undefined, configurable: true });
    Object.defineProperty(window, "cancelIdleCallback", { value: undefined, configurable: true });
  });
  await startApp(page);
  expect(await page.evaluate(() => typeof (window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback)).toBe("undefined");
  const { projektId } = await zustand(page);

  await setzeAnzeigetext(page, "Ohne Leerlauf");
  await expect.poll(async () => (await imSpeicher(page, projektId))?.text, { message: "die Änderung steht im Speicher" }).toBe("Ohne Leerlauf");
  expect((await zustand(page)).ungesichert).toBe(false);
  expect(f.fehler).toEqual([]);
});

test("Autosave: Während ein Block gezogen wird, wird nicht geschrieben, nach dem Loslassen schon", async ({ page }) => {
  const f = beobachteFehler(page);
  await startApp(page);
  const { projektId } = await zustand(page);
  const ziehend = () => page.evaluate(() => (window as unknown as { __codelia: { workspace: { isDragging(): boolean } } }).__codelia.workspace.isDragging());

  // Einen Block mit der Maus anfassen und wegziehen, ohne loszulassen.
  const lage = await page.evaluate(() => {
    const ws = (window as unknown as { __codelia: { workspace: { getAllBlocks(g: boolean): { type: string; getSvgRoot(): SVGElement }[] } } }).__codelia.workspace;
    const block = ws.getAllBlocks(false).find((b) => b.type === "codelia_display_text")!;
    const r = block.getSvgRoot().getBoundingClientRect();
    return { x: r.left, y: r.top };
  });
  await page.mouse.move(lage.x + 12, lage.y + 10);
  await page.mouse.down();
  try {
    await page.mouse.move(lage.x + 80, lage.y + 70, { steps: 8 });
    expect(await ziehend(), "der Block wird wirklich gezogen").toBe(true);

    // Eine Änderung mitten im Ziehen plant den Autosave; er darf erst nach dem Loslassen schreiben.
    await setzeAnzeigetext(page, "Gezogen");
    expect((await zustand(page)).ungesichert, "die Änderung ist vorgemerkt").toBe(true);
    // Länger als die Wartezeit des Autosaves (1,2 s) samt einer Nachfrist des Leerlaufs.
    await page.waitForTimeout(3000);
    expect(await ziehend(), "der Block hängt noch an der Maus").toBe(true);
    expect((await imSpeicher(page, projektId))?.text, "während des Ziehens wurde nichts geschrieben").toBe("Hallo!");
  } finally {
    await page.mouse.up();
  }

  await expect.poll(async () => (await imSpeicher(page, projektId))?.text, { message: "nach dem Loslassen wird gespeichert" }).toBe("Gezogen");
  expect(f.fehler).toEqual([]);
});

// ---------- Tipp zum Sichern als Datei ----------

test("Tipp zum Sichern: kommt nach einer Bearbeitung erst nach fünf Minuten und nur einmal", async ({ page }) => {
  const hinweise = await startMitUhr(page);
  await setzeAnzeigetext(page, "Bearbeitet");

  // Die erste Prüfung liegt nach dem Start der Seite plus fünf Minuten, also zwischen 4:33 und 5:00 nach dem Anhalten.
  await page.clock.runFor(4 * 60_000);
  await reactZeichnenLassen(page);
  expect(await tippAnzahl(page), "nach vier Minuten noch kein Tipp").toBe(0);

  await page.clock.runFor(90_000);
  await erwarteHinweis(hinweise, TIPP);

  // Danach nie wieder in dieser Sitzung, auch wenn die Meldung längst weg ist und die Zeit weiterläuft.
  await page.clock.runFor(10_000);
  await page.clock.runFor(10 * 60_000);
  await reactZeichnenLassen(page);
  expect(await tippAnzahl(page), "der Tipp erscheint nur einmal").toBe(1);
});

test("Tipp zum Sichern: bleibt ohne Bearbeitung aus", async ({ page }) => {
  const hinweise = await startMitUhr(page);
  await page.clock.runFor(11 * 60_000);
  await reactZeichnenLassen(page);
  expect(await tippAnzahl(page)).toBe(0);
  // Gegenprobe im selben Test: Dasselbe Projekt, nach einer Bearbeitung kommt er beim nächsten Takt.
  await setzeAnzeigetext(page, "Jetzt bearbeitet");
  await page.clock.runFor(5 * 60_000);
  await erwarteHinweis(hinweise, TIPP);
});

test("Tipp zum Sichern: kommt nicht, solange die letzte Sicherung keine 30 Minuten her ist", async ({ page }) => {
  const hinweise = await startMitUhr(page);
  await setzeAnzeigetext(page, "Bearbeitet");
  // Die letzte Sicherung als Datei war um 9:50 Uhr, also vor 10 Minuten (Uhrzeit der Seite 10:00:30).
  await page.evaluate(([schluessel, zeit]) => localStorage.setItem(schluessel, zeit), [SICHERUNG_SCHLUESSEL, new Date("2026-11-04T09:50:00").toISOString()]);

  // Die Prüfungen liegen kurz nach 10:05, 10:10 und 10:15: Die Sicherung ist dann 15, 20 und 25 Minuten her.
  await page.clock.runFor(15 * 60_000);
  await reactZeichnenLassen(page);
  expect(await tippAnzahl(page), "bis 10:15 Uhr ist die Sicherung jünger als 30 Minuten").toBe(0);

  // Die Prüfung kurz nach 10:20 Uhr sieht eine Sicherung, die älter als 30 Minuten ist.
  await page.clock.runFor(6 * 60_000);
  await erwarteHinweis(hinweise, TIPP);
});

// ---------- Speicherfehler ----------

test("Speicherfehler: „Neues Projekt“ wird verweigert, das offene Projekt bleibt unverändert", async ({ page }) => {
  const hinweise = await merkeHinweise(page);
  await startApp(page);
  const vorher = await zustand(page);
  const name = await projektName(page).inputValue();

  // Projekte lassen sich nicht mehr schreiben (voller Speicher); alles andere geht weiter.
  await page.evaluate(() => {
    const echt = Storage.prototype.setItem;
    Storage.prototype.setItem = function (schluessel: string, wert: string) {
      if (schluessel.startsWith("codelia.projekt.")) throw new DOMException("voll", "QuotaExceededError");
      return echt.call(this, schluessel, wert);
    };
  });
  await setzeAnzeigetext(page, "Nicht verlieren");
  expect((await zustand(page)).ungesichert).toBe(true);

  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Neues Projekt" }).click();

  await erwarteHinweis(hinweise, "Deine letzten Änderungen sind noch nicht gesichert. Schau auf die Meldung oben.");
  // Nichts hat gewechselt: gleiche Kennung, gleicher Name, die Änderung steht noch im Arbeitsraum, das Fenster bleibt offen.
  const nachher = await zustand(page);
  expect(nachher.projektId).toBe(vorher.projektId);
  expect(nachher.projekte).toBe(vorher.projekte);
  expect(nachher.ungesichert).toBe(true);
  expect(await anzeigetext(page)).toBe("Nicht verlieren");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await expect(projektName(page)).toHaveValue(name);
});

test("Speicherfehler: Die Warnung bleibt stehen, wenn man weiterarbeitet, bis das Speichern wieder klappt", async ({ page }) => {
  await startApp(page);
  const { projektId } = await zustand(page);
  await page.evaluate(() => {
    const echt = Storage.prototype.setItem;
    (window as unknown as { __speicherFrei: () => void }).__speicherFrei = () => { Storage.prototype.setItem = echt; };
    Storage.prototype.setItem = function (schluessel: string, wert: string) {
      if (schluessel.startsWith("codelia.projekt.")) throw new DOMException("voll", "QuotaExceededError");
      return echt.call(this, schluessel, wert);
    };
  });
  await setzeAnzeigetext(page, "Erster Versuch");
  const leiste = page.getByRole("alert").filter({ hasText: "noch nicht gesichert" });
  await expect(leiste).toBeVisible();

  // Die nächste Eingabe plant den Autosave neu. Bis er läuft (1,2 s), darf die Warnung nicht verschwinden, sonst hielte
  // sich das Kind für gesichert, obwohl der letzte Versuch scheiterte.
  await setzeAnzeigetext(page, "Zweiter Versuch");
  await page.waitForTimeout(600);
  // Bewusst ohne Wiederholung: `expect(...).toBeVisible()` wartete bis zum nächsten gescheiterten Versuch und fiele nicht auf.
  expect(await leiste.isVisible(), "die Warnung steht noch, bevor der nächste Versuch läuft").toBe(true);
  expect((await zustand(page)).ungesichert).toBe(true);
  expect((await imSpeicher(page, projektId))?.text).toBe("Hallo!");

  // Läuft der Speicher wieder, schreibt der Autosave ohne weiteres Zutun und die Warnung geht.
  await page.evaluate(() => (window as unknown as { __speicherFrei: () => void }).__speicherFrei());
  await setzeAnzeigetext(page, "Dritter Versuch");
  await expect.poll(async () => (await imSpeicher(page, projektId))?.text, { message: "der Autosave schreibt wieder" }).toBe("Dritter Versuch");
  await expect(leiste).toBeHidden();
});
