// Lückentests für den Aufbau des Blockly-Arbeitsraums (die Wirkung in App.tsx, die Blockly einmal einrichtet): Was beim Start
// geschieht, in welcher Reihenfolge, und was beim Neuladen mit allem passiert, das Blockly angelegt hat. Sie halten fest,
// was bisher nur von Hand zu sehen war, damit der Aufbau in eigene Dateien umziehen kann, ohne dass es unbemerkt kippt: das
// Programm im Blick (hinter dem Werkzeugkasten), der Leerhinweis, der Werkzeugkasten nach dem Laden, die berechneten
// Kategorien (Variablen, Listen), die Anpassung an die Größe des Fensters und der Aufbau genau einmal je Start.
import { expect, test, type Page } from "@playwright/test";
import { beobachteFehler, neuLaden, projekteOeffnen, projektName, startApp } from "./helfer";

const arbeitsraum = (...bloecke: object[]) => ({ blocks: { languageVersion: 0, blocks: bloecke } });

/** Ein Projekt, wie es im Browserspeicher steht. */
function gespeichert(id: string, name: string, zusatz: object = {}) {
  return {
    id, name, formatVersion: 4, geaendertAm: "2026-11-01T10:00:00.000Z", rev: 1,
    workspace: arbeitsraum({ type: "codelia_on_start", id: "start-x", x: 40, y: 40 }),
    ...zusatz,
  };
}

const alsStartspeicher = (projekt: { id: string }) => ({
  [`codelia.projekt.${projekt.id}`]: JSON.stringify(projekt), "codelia.aktuell": projekt.id,
});

const arbeitsflaeche = "(window.__codelia.workspace)";

/** Abstand des Startblocks zum rechten Rand des Werkzeugkastens in Pixeln; negativ heißt: Er liegt dahinter. */
function abstandZumWerkzeugkasten(page: Page): Promise<number> {
  return page.evaluate(`(() => {
    const block = ${arbeitsflaeche}.getBlocksByType("codelia_on_start", false)[0];
    return block.getSvgRoot().getBoundingClientRect().left - document.querySelector(".blocklyToolboxDiv").getBoundingClientRect().right;
  })()`) as Promise<number>;
}

/** Wo der Startblock im Arbeitsraum liegt (Arbeitsraum-Einheiten, nicht Bildschirmpixel). */
function startblockX(page: Page): Promise<number> {
  return page.evaluate(`${arbeitsflaeche}.getBlocksByType("codelia_on_start", false)[0].getRelativeToSurfaceXY().x`) as Promise<number>;
}

const VIEWPORT = { width: 1280, height: 800 };
// Ein breites Programm: Startblock weit links, ein loser Block weit rechts. Blockly scrollt dann so, dass die linke Kante hinter
// dem Werkzeugkasten liegt (bei einem schmalen Programm zeigt es die linke Kante von selbst genau am Rand).
const VERSTECKT = gespeichert("hinten", "Programm hinter dem Werkzeugkasten", {
  workspace: arbeitsraum(
    { type: "codelia_on_start", id: "start-x", x: -300, y: 40 },
    { type: "codelia_display_clear", id: "weit-rechts", x: 3000, y: 40 },
  ),
});

test("Programmanfang: Beim Start schiebt sich ein Programm hinter dem Werkzeugkasten in den Blick, ein sichtbares bleibt stehen", async ({ page }) => {
  const f = beobachteFehler(page);
  await page.setViewportSize(VIEWPORT);
  await startApp(page, { speicher: alsStartspeicher(VERSTECKT) });
  await expect(projektName(page)).toHaveValue("Programm hinter dem Werkzeugkasten");
  // Das Verschieben geschieht im nächsten Bild nach dem Laden, nicht im selben Schritt.
  await expect.poll(() => abstandZumWerkzeugkasten(page), { message: "der Startblock steht rechts vom Werkzeugkasten" }).toBeGreaterThan(0);
  expect(await abstandZumWerkzeugkasten(page), "mit 24 px Luft zum Werkzeugkasten").toBeCloseTo(24, 0);
  expect(await startblockX(page), "er hat sich nach rechts bewegt").toBeGreaterThan(-300);

  expect(f.fehler).toEqual([]);
});

test("Programmanfang: Ein Programm, das schon im Blick liegt, bleibt, wo es ist", async ({ page }) => {
  const f = beobachteFehler(page);
  await page.setViewportSize(VIEWPORT);
  await startApp(page, { speicher: alsStartspeicher(gespeichert("vorne", "Programm im Blick")) });
  await expect(projektName(page)).toHaveValue("Programm im Blick");
  // Zwei Bilder abwarten, damit ein (zu Unrecht) geplantes Verschieben Zeit hatte.
  await page.evaluate(() => new Promise((fertig) => requestAnimationFrame(() => requestAnimationFrame(fertig))));
  expect(await startblockX(page)).toBe(40);
  expect(await abstandZumWerkzeugkasten(page)).toBeGreaterThanOrEqual(0);
  expect(f.fehler).toEqual([]);
});

test("Programmanfang: Auch ein aus der Liste geöffnetes Programm hinter dem Werkzeugkasten rückt in den Blick", async ({ page }) => {
  const f = beobachteFehler(page);
  await page.setViewportSize(VIEWPORT);
  await startApp(page);
  await page.evaluate((p) => localStorage.setItem(`codelia.projekt.${p.id}`, JSON.stringify(p)), VERSTECKT);
  const dialog = await projekteOeffnen(page);
  await dialog.locator(".projekt-oeffnen").filter({ hasText: "Programm hinter dem Werkzeugkasten" }).click();
  await expect(dialog).toBeHidden();
  await expect(projektName(page)).toHaveValue("Programm hinter dem Werkzeugkasten");
  await expect.poll(() => abstandZumWerkzeugkasten(page)).toBeGreaterThan(0);
  expect(await abstandZumWerkzeugkasten(page)).toBeCloseTo(24, 0);
  expect(f.fehler).toEqual([]);
});

test("Leerhinweis: im leeren Arbeitsraum zu sehen, beim Öffnen der Erweiterungen weg, nach dem ersten Block weg", async ({ page }) => {
  const f = beobachteFehler(page);
  await page.setViewportSize(VIEWPORT);
  await startApp(page, { speicher: alsStartspeicher(gespeichert("leer", "Leeres Programm")) });
  await expect(projektName(page)).toHaveValue("Leeres Programm");
  const hinweis = page.locator(".empty-hint");
  await expect(hinweis, "gleich nach dem Start steht der Hinweis da").toBeVisible();
  await expect(hinweis).toHaveText("Ziehe Blöcke hierher.");

  // Die Erweiterungen zeigen ihre Karten im Arbeitsraum: Der Hinweis würde sie überdecken. Er kommt mit jeder anderen Auswahl zurück.
  await page.getByRole("treeitem", { name: "Erweiterungen", exact: true }).click();
  await expect(hinweis).toHaveCount(0);
  await page.getByRole("treeitem", { name: "Anzeige", exact: true }).click();
  await expect(hinweis).toBeVisible();

  // Der erste Block unter „Beim Start“ nimmt den Hinweis weg.
  await page.evaluate(`(() => {
    const ws = ${arbeitsflaeche};
    const start = ws.getBlocksByType("codelia_on_start", false)[0];
    const block = ws.newBlock("codelia_display_clear");
    block.initSvg(); block.render();
    start.nextConnection.connect(block.previousConnection);
  })()`);
  await expect(hinweis, "mit einem Block im Programm ist der Hinweis weg").toHaveCount(0);
  expect(f.fehler).toEqual([]);
});

test("Werkzeugkasten nach dem Start: Eine Aufgabe mit Auswahl schränkt ihn nach dem Laden ein", async ({ page }) => {
  const f = beobachteFehler(page);
  await page.setViewportSize(VIEWPORT);
  const mitAufgabe = gespeichert("eng", "Eingeschränkte Aufgabe", {
    aufgabe: { id: "eng-aufgabe", titel: "Nur Anzeige", schritte: ["Zeige etwas."], start: arbeitsraum(), kategorien: ["Anzeige", "Variablen"] },
  });
  // Der Arbeitsraum entsteht mit dem vollen Werkzeugkasten, das gespeicherte Projekt wird danach geladen: Erst die Wirkung
  // für den Werkzeugkasten gleicht beides ab. Fiele sie weg, stünden alle zehn Bereiche da.
  await startApp(page, { speicher: alsStartspeicher(mitAufgabe) });
  await expect(projektName(page)).toHaveValue("Eingeschränkte Aufgabe");
  const namen = () => page.evaluate(`${arbeitsflaeche}.getToolbox().getToolboxItems().map((i) => i.getName()).filter((n) => n)`) as Promise<string[]>;
  await expect.poll(namen, { message: "nur die erlaubten Bereiche stehen im Werkzeugkasten" }).toEqual(["Anzeige", "Variablen"]);
  expect(f.fehler).toEqual([]);
});

/** Die Kategorien, die Blockly beim Öffnen berechnen lässt, als Folge von „Art“ und „Art:Typ/Text“ (Knopf, Beschriftung, Block). */
function berechneteKategorie(page: Page, schluessel: string): Promise<string[]> {
  return page.evaluate(`((schluessel) => {
    const ws = ${arbeitsflaeche};
    const inhalt = ws.getToolboxCategoryCallback(schluessel)(ws);
    return inhalt.map((e) => e.kind === "block" ? "block:" + e.type : e.kind === "label" ? "label:" + e.text : e.kind === "button" ? "button:" + e.callbackKey : e.kind);
  })(${JSON.stringify(schluessel)})`) as Promise<string[]>;
}

test("Kategorien: Variablen, Listen, Funktionen und Erweiterungen liefern ihre Blöcke in fester Reihenfolge", async ({ page }) => {
  const f = beobachteFehler(page);
  await page.setViewportSize(VIEWPORT);
  await startApp(page);
  // Ohne Variablen: nur der Knopf zum Anlegen; die Erweiterungen bringen ihre Karten selbst mit (eigenes Panel).
  expect(await berechneteKategorie(page, "CODELIA_VARIABLES")).toEqual(["button:CODELIA_CREATE_VARIABLE"]);
  expect(await berechneteKategorie(page, "CODELIA_LISTS")).toEqual(["button:CODELIA_CREATE_LIST"]);
  expect(await berechneteKategorie(page, "CODELIA_EXTENSIONS")).toEqual([]);

  await page.evaluate(`(() => {
    const ws = ${arbeitsflaeche};
    ws.createVariable("a", "Zahl"); ws.createVariable("b", "Zahl");
    ws.createVariable("t", "Text"); ws.createVariable("w", "Wahrheitswert"); ws.createVariable("f", "Farbe");
    ws.createVariable("alt"); ws.createVariable("l", "Liste");
  })()`);
  expect(await berechneteKategorie(page, "CODELIA_VARIABLES")).toEqual([
    "button:CODELIA_CREATE_VARIABLE",
    "label:Zahlen", "block:codelia_var_number_set", "block:codelia_var_number_change", "block:codelia_var_number_get", "block:codelia_var_number_get",
    "label:Texte", "block:codelia_var_text_set", "block:codelia_var_text_get",
    "label:Wahrheitswerte", "block:codelia_var_bool_set", "block:codelia_var_bool_get",
    "label:Farben", "block:codelia_var_colour_set", "block:codelia_var_colour_get",
    "label:Ältere Variablen ohne Typ", "block:variables_set", "block:math_change", "block:variables_get",
  ]);
  expect(await berechneteKategorie(page, "CODELIA_LISTS")).toEqual([
    "button:CODELIA_CREATE_LIST",
    "block:lists_create_empty", "block:lists_create_with",
    "block:codelia_list_append", "block:codelia_list_length", "block:codelia_list_is_empty",
    "block:codelia_list_get", "block:codelia_list_set", "block:codelia_list_remove",
    "label:Deine Listen", "block:codelia_var_list_get",
  ]);
  // Die Vorlage „Liste mit drei Werten“ besteht aus echten Zahlen (Platzhalterblöcke stören das Zahnrad von Blockly).
  const vorlage = await page.evaluate(`(() => {
    const ws = ${arbeitsflaeche};
    const eintrag = ws.getToolboxCategoryCallback("CODELIA_LISTS")(ws).find((e) => e.type === "lists_create_with");
    return Object.entries(eintrag.inputs).map(([name, eingabe]) => name + "=" + (eingabe.shadow ? "shadow:" : "block:") + eingabe.block.type + ":" + eingabe.block.fields.NUM);
  })()`);
  expect(vorlage).toEqual(["ADD0=block:math_number:1", "ADD1=block:math_number:2", "ADD2=block:math_number:3"]);
  // Die Funktionen kommen aus ihrem eigenen Modul; hier zählt nur, dass die Kategorie angemeldet ist und eine Liste liefert.
  expect((await berechneteKategorie(page, "CODELIA_FUNCTIONS")).length).toBeGreaterThan(0);
  expect(f.fehler).toEqual([]);
});

test("Größe: Ändert sich die Breite des Arbeitsraums, ohne dass sich das Fenster ändert, passt Blockly seine Fläche an", async ({ page }) => {
  const f = beobachteFehler(page);
  await page.setViewportSize({ width: 1366, height: 900 });
  await startApp(page);
  const breite = () => page.evaluate(`${arbeitsflaeche}.getMetrics().viewWidth`) as Promise<number>;
  const vorher = await breite();
  // Die Seitenleiste ist breiter, der Arbeitsraum schmaler; das Fenster bleibt, wie es ist.
  const griff = page.getByRole("separator", { name: "Breite der Seitenleiste ändern" });
  await griff.focus();
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  await expect.poll(breite, { message: "die sichtbare Fläche in Blockly folgt dem schmaleren Arbeitsraum" }).toBeLessThan(vorher - 100);
  expect(f.fehler).toEqual([]);
});

test("Aufbau: Der Arbeitsraum entsteht genau einmal je Start, auch nach Änderung, Umbenennen und neuem Projekt, und das Neuladen bleibt still", async ({ page }) => {
  const f = beobachteFehler(page);
  await page.setViewportSize(VIEWPORT);
  // Der Aufbau trägt den Arbeitsraum in window.__codelia ein; jedes Eintragen zählt. Läuft die Wirkung ein zweites Mal
  // (etwa weil jemand eine Abhängigkeit einträgt), steht ein zweiter Arbeitsraum da und das Projekt wird nochmals geladen.
  await page.addInitScript(() => {
    const w = window as unknown as { __codelia: object; __aufbauten: number };
    let arbeitsraum: unknown;
    w.__aufbauten = 0;
    w.__codelia = Object.defineProperty({}, "workspace", {
      configurable: true, enumerable: true, get: () => arbeitsraum, set: (wert) => { arbeitsraum = wert; w.__aufbauten++; },
    });
  });
  const aufbauten = () => page.evaluate(() => (window as unknown as { __aufbauten: number }).__aufbauten);
  await startApp(page);
  expect(await aufbauten(), "ein Aufbau beim Start").toBe(1);

  // Alles, was Zustand der App ändert: ein loser Block (Vorschau, Speichern und Markierung im nächsten Bild), ein neuer Name, ein neues Projekt.
  await page.evaluate(`(() => {
    const block = ${arbeitsflaeche}.newBlock("codelia_display_clear");
    block.initSvg(); block.render();
  })()`);
  await projektName(page).fill("Umbenannt");
  const dialog = await projekteOeffnen(page);
  await dialog.getByRole("button", { name: "Neues Projekt" }).click();
  await expect(dialog).toBeHidden();
  await expect(projektName(page)).toHaveValue("Mein Programm (2)");
  await page.evaluate(() => new Promise((fertig) => setTimeout(fertig, 500)));
  expect(await aufbauten(), "kein zweiter Aufbau").toBe(1);
  await expect(page.locator(".blocklyMainBackground")).toHaveCount(1);

  // Neuladen mit einer Änderung unterwegs: Der Browser räumt den alten Arbeitsraum weg, der neue kommt genau einmal.
  await neuLaden(page);
  await expect(page.locator(".blocklyMainBackground")).toHaveCount(1);
  expect(await aufbauten(), "ein Aufbau nach dem Neuladen").toBe(1);
  expect(f.fehler).toEqual([]);
});
