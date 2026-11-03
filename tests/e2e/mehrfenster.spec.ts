import { expect, test } from "@playwright/test";
import { beobachteFehler, projektName, startApp } from "./helfer";

test("Ein zweites Fenster öffnet nicht dasselbe Projekt, sondern ein anderes", async ({ context }) => {
  const eins = await context.newPage();
  const f = beobachteFehler(eins);
  await startApp(eins);
  await expect(projektName(eins)).toHaveValue("Mein Programm");

  const zwei = await context.newPage();
  const f2 = beobachteFehler(zwei);
  await startApp(zwei);
  // Das erste Fenster hält die Sperre; das zweite bekommt ein eigenes, neues Projekt.
  await expect(zwei.locator(".toast")).toContainText("in einem anderen Fenster offen");
  await expect(projektName(zwei)).not.toHaveValue("Mein Programm");
  await expect(projektName(eins)).toHaveValue("Mein Programm");
  expect(f.fehler).toEqual([]);
  expect(f2.fehler).toEqual([]);
});

test("Ändert ein anderes Fenster das offene Projekt, warnt Codelia statt still zu überschreiben", async ({ context }) => {
  const eins = await context.newPage();
  await startApp(eins);
  const id = await eins.evaluate(() => localStorage.getItem("codelia.aktuell"));
  expect(id).toBeTruthy();
  // Ein zweites Fenster (hier simuliert: schreibt direkt in den Speicher) erhöht die Versionsnummer.
  const zwei = await context.newPage();
  await zwei.goto("about:blank");
  await zwei.goto("./");
  await zwei.evaluate((projektId) => {
    const schluessel = `codelia.projekt.${projektId}`;
    const projekt = JSON.parse(localStorage.getItem(schluessel) as string);
    projekt.rev = (projekt.rev ?? 0) + 5;
    localStorage.setItem(schluessel, JSON.stringify(projekt));
  }, id);
  await expect(eins.getByText("wurde in einem anderen Fenster geändert")).toBeVisible();
  await expect(eins.getByRole("button", { name: "Als Kopie speichern" })).toBeVisible();
});
