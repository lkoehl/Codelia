// Die Wege vom Programm zum Calliope, die kein anderer Test berührt: die .hex-Datei zum Herunterladen, die Warnung bei
// fast vollem Speicher und der Bluetooth-Knopf. Sie schützen den Umbau von App.tsx in useUebertragung und
// Uebertragungsleiste. Das USB-Übertragen selbst prüft fakeboard.spec.ts.
//
// Bluetooth ist noch nicht am Gerät abgenommen: Die Attrappe unten prüft nur die Verdrahtung des Knopfs, nicht die
// Verbindung zu einem echten Calliope mini 3.
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, projektName, setzeAnzeigetext, startApp } from "./helfer";

const hexLaden = (page: Page) => page.getByRole("button", { name: "Programm als .hex-Datei herunterladen" });

/** Merkt jede Meldung, die je erschien: Ein späterer Erfolg überschreibt die Meldung im einzigen Platz, ohne sie zu widerlegen. */
async function merkeMeldungen(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const gesehen: string[] = [];
    (window as unknown as { toastTexte: string[] }).toastTexte = gesehen;
    new MutationObserver(() => {
      const text = document.querySelector(".toast")?.textContent;
      if (text && gesehen.at(-1) !== text) gesehen.push(text);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  return () => page.evaluate(() => (window as unknown as { toastTexte: string[] }).toastTexte);
}

test.describe("Download der .hex-Datei", () => {
  test("Der Klick lädt eine .hex-Datei, die nach dem Projekt heißt, und die Meldung nennt den Namen", async ({ page }) => {
    const f = beobachteFehler(page);
    await startApp(page);
    await projektName(page).fill("Mein Spiel 1");
    const download = page.waitForEvent("download");
    await hexLaden(page).click();
    const datei = await download;
    // Das Leerzeichen wird zu „-“.
    expect(datei.suggestedFilename()).toBe("Mein-Spiel-1.hex");
    const inhalt = await readFile((await datei.path())!, "utf8");
    expect(inhalt.startsWith(":020000")).toBe(true);
    await expect(page.locator(".toast")).toContainText("„Mein-Spiel-1.hex“ wurde geladen");
    expect(f.fehler).toEqual([]);
  });

  test("Sonderzeichen werden zu „-“, Umlaute bleiben, am Rand bleibt kein „-“", async ({ page }) => {
    await startApp(page);
    await projektName(page).fill("  ?Über/uns: ä.ö!  ");
    const download = page.waitForEvent("download");
    await hexLaden(page).click();
    expect((await download).suggestedFilename()).toBe("Über-uns-ä-ö.hex");
  });

  test("Ein Name aus lauter Sonderzeichen heißt „codelia“", async ({ page }) => {
    await startApp(page);
    await projektName(page).fill("???");
    const download = page.waitForEvent("download");
    await hexLaden(page).click();
    expect((await download).suggestedFilename()).toBe("codelia.hex");
    await expect(page.locator(".toast")).toContainText("„codelia.hex“ wurde geladen");
  });
});

test.describe("Speichergrenze", () => {
  /** Freier Platz auf dem Calliope in Byte für ein Programm mit diesem Anzeigetext, gemessen mit dem echten Bau der .hex. */
  const restspeicher = async (page: Page, laenge: number) => {
    await setzeAnzeigetext(page, "x".repeat(laenge));
    return page.evaluate(async () => {
      const z = (window as unknown as { __codelia: { getHex(): Promise<{ storageRemaining: number }> } }).__codelia;
      return (await z.getHex()).storageRemaining;
    });
  };

  /** Stellt den Anzeigetext so lang ein, dass rund 1000 Byte frei bleiben. Messen statt raten: Der Rest hängt von der Hex-Vorlage ab. */
  async function fuelleSpeicher(page: Page): Promise<number> {
    const klein = await restspeicher(page, 500);
    const gross = await restspeicher(page, 1500);
    expect(klein, "ein Programm mit kurzem Text lässt viel Platz").toBeGreaterThan(2048);
    const proZeichen = (klein - gross) / 1000;
    expect(proZeichen).toBeGreaterThan(0);
    const rest = await restspeicher(page, Math.round(500 + (klein - 1000) / proZeichen));
    expect(rest, "das Programm ist so lang, dass der Rest unter der Grenze liegt").toBeLessThan(2048);
    expect(rest, "und doch noch baubar").toBeGreaterThan(0);
    return rest;
  }

  test("Unter 2048 Byte Rest nennt die Meldung den Füllstand und rät zum Kürzen, die Datei entsteht trotzdem", async ({ page }) => {
    const f = beobachteFehler(page);
    await startApp(page);
    await fuelleSpeicher(page);
    const meldungen = await merkeMeldungen(page);
    const download = page.waitForEvent("download");
    await hexLaden(page).click();
    expect((await download).suggestedFilename()).toMatch(/\.hex$/);
    await expect.poll(async () => (await meldungen()).join(" | "))
      .toMatch(/Das Programm füllt \d+ % des Speichers auf dem Calliope\. Kürze es besser etwas\./);
    // Die Übertragung läuft trotz der Warnung weiter (so ist es heute): Danach kommt die Erfolgsmeldung.
    await expect(page.locator(".toast")).toContainText("wurde geladen");
    const gesehen = await meldungen();
    const prozent = Number(/füllt (\d+) %/.exec(gesehen.join(" "))![1]);
    expect(prozent).toBeGreaterThan(90);
    expect(prozent).toBeLessThanOrEqual(100);
    expect(f.fehler).toEqual([]);
  });

  test("Bei viel Platz kommt keine Warnung", async ({ page }) => {
    await startApp(page);
    const meldungen = await merkeMeldungen(page);
    const download = page.waitForEvent("download");
    await hexLaden(page).click();
    await download;
    await expect(page.locator(".toast")).toContainText("wurde geladen");
    expect((await meldungen()).join(" | ")).not.toContain("füllt");
  });
});

/**
 * Eine Bluetooth-Attrappe: requestDevice zählt in window.__bt. Mit „geraet“ liefert sie ein Gerät, dessen erster Befehl
 * (0xee) mit „nicht im Bluetooth-Modus“ beantwortet wird; so läuft die Übertragung bis zur ersten Antwort, ohne das
 * Firmware-Protokoll nachzubilden. Mit „abgelehnt“ schließt die Person das Auswahlfenster, ohne ein Gerät zu wählen.
 */
async function bluetoothAttrappe(page: Page, ausgang: "abgelehnt" | "geraet"): Promise<void> {
  await page.addInitScript((modus) => {
    const bt = { requestDevice: 0, schreibzugriffe: [] as number[][] };
    (window as unknown as { __bt: typeof bt }).__bt = bt;
    const hoerer: ((e: Event) => void)[] = [];
    const merkmal = {
      value: null as DataView | null,
      async startNotifications() { return merkmal; },
      addEventListener(_art: string, h: (e: Event) => void) { hoerer.push(h); },
      removeEventListener() {},
      async writeValueWithoutResponse(wert: Uint8Array) {
        bt.schreibzugriffe.push(Array.from(wert));
        if (wert[0] === 0xee) {
          merkmal.value = new DataView(Uint8Array.of(0xee, 0, 1).buffer);
          queueMicrotask(() => hoerer.forEach((h) => h({ target: merkmal } as unknown as Event)));
        }
      },
    };
    const dienst = { getCharacteristic: async () => merkmal };
    const geraet = {
      name: "Calliope mini 3",
      gatt: {
        connected: false,
        async connect() { geraet.gatt.connected = true; return { getPrimaryService: async () => dienst }; },
        disconnect() { geraet.gatt.connected = false; },
      },
      addEventListener() {},
      removeEventListener() {},
    };
    Object.defineProperty(navigator, "bluetooth", {
      configurable: true,
      value: {
        async requestDevice() {
          bt.requestDevice++;
          if (modus === "abgelehnt") throw new DOMException("Niemand gewählt", "NotFoundError");
          return geraet;
        },
      },
    });
  }, ausgang);
}

const bluetoothAufrufe = (page: Page) => page.evaluate(() => (window as unknown as { __bt: { requestDevice: number } }).__bt.requestDevice);

test.describe("Bluetooth-Knopf", () => {
  test("Mit ?bluetooth ist der Knopf da, der Klick fragt nach dem Gerät; ohne Auswahl bleibt es still", async ({ page }) => {
    const f = beobachteFehler(page);
    await bluetoothAttrappe(page, "abgelehnt");
    await startApp(page, { query: "?bluetooth" });
    const knopf = page.getByRole("button", { name: "Bluetooth verbinden" });
    await expect(knopf).toBeVisible();
    expect(await bluetoothAufrufe(page)).toBe(0);
    await knopf.click();
    await expect.poll(() => bluetoothAufrufe(page)).toBe(1);
    // Wer das Fenster schließt, ohne ein Gerät zu wählen, bekommt keine Fehlermeldung.
    await expect(knopf).toBeVisible();
    await expect(page.locator(".toast")).toHaveCount(0);
    expect(f.fehler).toEqual([]);
  });

  test("Ohne ?bluetooth gibt es den Knopf nicht, auch wenn der Browser Bluetooth kann", async ({ page }) => {
    await bluetoothAttrappe(page, "abgelehnt");
    await startApp(page);
    await expect(page.getByRole("button", { name: "Calliope verbinden" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Bluetooth verbinden" })).toHaveCount(0);
    expect(await bluetoothAufrufe(page)).toBe(0);
  });

  test("Der gespeicherte Schalter „codelia.bluetooth“ zeigt den Knopf auch ohne ?bluetooth", async ({ page }) => {
    await bluetoothAttrappe(page, "abgelehnt");
    await startApp(page, { speicher: { "codelia.bluetooth": "1" } });
    await expect(page.getByRole("button", { name: "Bluetooth verbinden" })).toBeVisible();
  });

  test("Verbunden: „Übertragen“ baut die Datei und schickt sie an das Gerät; eine Ablehnung steht als Meldung da", async ({ page }) => {
    const f = beobachteFehler(page);
    await bluetoothAttrappe(page, "geraet");
    await startApp(page, { query: "?bluetooth" });
    await page.getByRole("button", { name: "Bluetooth verbinden" }).click();
    await expect(page.getByRole("button", { name: "Bluetooth-Verbindung trennen" })).toBeVisible();
    await page.getByRole("button", { name: /^\s*Übertragen/ }).click();
    await expect(page.locator(".toast")).toContainText("Der Calliope ist nicht im Bluetooth-Modus");
    const geschrieben = await page.evaluate(() => (window as unknown as { __bt: { schreibzugriffe: number[][] } }).__bt.schreibzugriffe);
    expect(geschrieben[0]).toEqual([0xee]);
    // Die Erfolgsmeldung gibt es nur nach geglückter Übertragung.
    await expect(page.locator(".toast")).not.toContainText("Per Bluetooth übertragen");
    expect(f.fehler).toEqual([]);
  });

  test("Die Hilfe zum Laden erwähnt Bluetooth nur, wenn der Knopf sichtbar ist", async ({ page }) => {
    await bluetoothAttrappe(page, "abgelehnt");
    await startApp(page, { query: "?bluetooth" });
    await page.getByRole("button", { name: "Mehr Infos: Auf den Calliope laden" }).click();
    await expect(page.getByRole("note")).toContainText("Bluetooth (Test): Am Calliope dreimal Reset drücken");
  });

  test("Ohne den Knopf steht Bluetooth nicht in der Hilfe", async ({ page }) => {
    await bluetoothAttrappe(page, "abgelehnt");
    await startApp(page);
    await page.getByRole("button", { name: "Mehr Infos: Auf den Calliope laden" }).click();
    await expect(page.getByRole("note")).toContainText("Calliope mini 3 per USB anschließen");
    await expect(page.getByRole("note")).not.toContainText("Bluetooth");
  });
});
