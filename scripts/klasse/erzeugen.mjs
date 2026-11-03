// Erzeugt eine Testklasse als Dateien: eine Sicherung für alle, optional je Projekt eine Datei
// mit Kürzel im Namen und die localStorage-Einträge für Browsertests.
//
//   npm run klasse:erzeugen -- --schueler 25 --seed 7 --ausgabe /tmp/klasse.codelia-sammlung.json
//
// Die Logik steht in klasse.mjs, damit scripts/klassencheck.mjs sie ohne Umweg über Dateien nutzen kann.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { einzeldateien, erzeugeKlasse, liesFixtureAufgaben, speicherEintraege } from "./klasse.mjs";

const HILFE = `Testklasse erzeugen

  --schueler <n>          Anzahl der Kinder (Standard 25; mehr als 30 bekommen Kürzel mit Zahl)
  --seed <n>              Startwert; gleicher Startwert ergibt dieselbe Klasse (Standard 7)
  --projekte <n>          höchstens so viele Projekte insgesamt (zum Beispiel 150)
  --aufgaben              Aufgaben aus tests/fixtures/aufgaben mit einbeziehen
  --ausgabe <datei>       Sicherung (.codelia-sammlung.json) für alle Kinder schreiben
  --einzeldateien <ordner>  je Projekt eine .codelia.json mit Kürzel im Namen schreiben
  --speicher <datei>      localStorage-Einträge als JSON schreiben (für page.addInitScript)
  --nur <kuerzel>         bei --speicher: nur die Projekte dieses Kürzels
  --hilfe                 diese Hilfe

Ohne --ausgabe, --einzeldateien und --speicher wird nur die Übersicht gezeigt.`;

function liesArgumente(argumente) {
  const werte = { schueler: 25, seed: 7 };
  const mitWert = new Set(["schueler", "seed", "projekte", "ausgabe", "einzeldateien", "speicher", "nur"]);
  const ohneWert = new Set(["aufgaben", "hilfe"]);
  for (let i = 0; i < argumente.length; i++) {
    const name = argumente[i].replace(/^--/, "");
    if (!argumente[i].startsWith("--") || !(mitWert.has(name) || ohneWert.has(name))) throw new Error(`Unbekannte Angabe „${argumente[i]}“. --hilfe zeigt die Möglichkeiten.`);
    if (ohneWert.has(name)) { werte[name] = true; continue; }
    const wert = argumente[++i];
    if (wert === undefined || wert.startsWith("--")) throw new Error(`Zu --${name} fehlt ein Wert.`);
    werte[name] = ["schueler", "seed", "projekte"].includes(name) ? Number(wert) : wert;
    if (typeof werte[name] === "number" && !Number.isInteger(werte[name])) throw new Error(`--${name} erwartet eine ganze Zahl, nicht „${wert}“.`);
  }
  return werte;
}

function schreibe(pfad, inhalt) {
  mkdirSync(dirname(pfad), { recursive: true });
  writeFileSync(pfad, inhalt);
}

try {
  const a = liesArgumente(process.argv.slice(2));
  if (a.hilfe) {
    console.log(HILFE);
  } else {
    const klasse = erzeugeKlasse({
      schueler: a.schueler,
      seed: a.seed,
      projekteGesamt: a.projekte ?? Infinity,
      aufgaben: a.aufgaben ? liesFixtureAufgaben() : [],
    });
    const arten = {};
    for (const kind of klasse.schueler) for (const p of kind.projekte) arten[p.art] = (arten[p.art] ?? 0) + 1;
    console.log(`${klasse.schueler.length} Kinder, ${klasse.projekte.length} Projekte (${Object.entries(arten).map(([n, z]) => `${n} ${z}`).join(", ")}), Startwert ${klasse.seed}`);

    if (a.ausgabe) {
      const text = JSON.stringify(klasse.sammlung, null, 2) + "\n";
      schreibe(a.ausgabe, text);
      console.log(`Sicherung: ${a.ausgabe} (${(text.length / 1024).toFixed(0)} KB)`);
    }
    if (a.einzeldateien) {
      const dateien = einzeldateien(klasse);
      for (const datei of dateien) schreibe(join(a.einzeldateien, datei.dateiname), datei.inhalt + "\n");
      // Beginnt mit „_“, damit keine Dateiauswahl nach *.codelia.json sie mitnimmt.
      schreibe(join(a.einzeldateien, "_klasse.json"), JSON.stringify({
        seed: klasse.seed,
        dateien: dateien.map(({ dateiname, kuerzel, projektId }) => ({ dateiname, kuerzel, projektId })),
        schueler: klasse.schueler,
      }, null, 2) + "\n");
      console.log(`Einzeldateien: ${dateien.length} in ${a.einzeldateien} (dazu _klasse.json)`);
    }
    if (a.speicher) {
      const eintraege = speicherEintraege(klasse, { kuerzel: a.nur });
      if (a.nur && !Object.keys(eintraege).some((s) => s.startsWith("codelia.projekt."))) throw new Error(`Kein Kind mit dem Kürzel „${a.nur}“.`);
      schreibe(a.speicher, JSON.stringify(eintraege, null, 2) + "\n");
      console.log(`localStorage-Einträge: ${a.speicher} (${Object.keys(eintraege).length} Schlüssel)`);
    }
  }
} catch (fehler) {
  console.error(fehler instanceof Error ? fehler.message : fehler);
  process.exitCode = 2;
}
