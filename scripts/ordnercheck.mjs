// Prüft den Ordner „Projekte“ (src/project/ordner.ts) und die Sperren für mehrere Fenster (src/project/sperre.ts)
// gegen Attrappen aus scripts/browser-attrappen.mjs: einen nachgebildeten Ordner (auch einen, der „Test“ und
// „test“ für dieselbe Datei hält wie Windows und macOS) und navigator.locks.
//
// Geprüft wird vor allem, was nie passieren darf: Eine Datei, die nicht zu diesem Projekt gehört, wird weder
// überschrieben noch gelöscht. Ob der Dialog und die App den Ordner richtig bedienen, prüft
// tests/e2e/ordner.spec.ts im echten Chrome.
//
// Läuft ohne Browser. Aufruf aus dem Projektverzeichnis: npm run check:ordner
// Wie die anderen Prüfungen: Eine rote Prüfung bricht die übrigen nicht ab; mit NUR=Muster läuft nur ein Teil.
import assert from "node:assert/strict";
import * as ordnerModul from "../src/project/ordner.ts";
import * as sperre from "../src/project/sperre.ts";
import { PROJEKT_PRAEFIX } from "../src/project/speicher.ts";
import { LokalerSpeicher, Verzeichnis, neueIndexedDb, neueSperren, setzeGlobal } from "./browser-attrappen.mjs";

const { waehleOrdner, schreibeProjektInOrdner, listeOrdnerDateien, liesOrdnerDatei, trenneOrdner, ordnerSicherungMeldung } = ordnerModul;

let bestanden = 0;
const fehlschlaege = [];
const nurMuster = process.env.NUR ? new RegExp(process.env.NUR, "i") : null;
async function pruefung(name, fn) {
  if (nurMuster && !nurMuster.test(name)) return;
  const t0 = performance.now();
  try {
    await fn();
    bestanden++;
    console.log(`✓ ${name} (${(performance.now() - t0).toFixed(0)} ms)`);
  } catch (fehler) {
    fehlschlaege.push({ name, fehler });
    console.log(`✗ ${name}`);
    console.log(String(fehler?.message ?? fehler).split("\n").slice(0, 14).map((zeile) => `    ${zeile}`).join("\n"));
  }
}

const projekt = (id, name, marke = "") => ({
  id, name, formatVersion: 4, geaendertAm: "2026-11-03T08:00:00Z", rev: 1, workspace: { marke },
});
const text = (p) => JSON.stringify(p, null, 2);

/**
 * Führt fn mit einem frischen Browserprofil und einem verbundenen Ordner „Projekte“ aus. `vorher` legt Dateien
 * hinein, die schon da waren (zum Beispiel vom Vortag). Das Profil ist leer: keine Namenstabelle in localStorage.
 */
async function mitOrdner(optionen, vorher, fn) {
  const zurueck = [
    setzeGlobal("localStorage", new LokalerSpeicher()),
    setzeGlobal("indexedDB", neueIndexedDb()),
  ];
  const ordner = new Verzeichnis("Projekte", optionen);
  vorher?.(ordner);
  zurueck.push(setzeGlobal("window", { showDirectoryPicker: async () => ordner, setTimeout, clearTimeout }));
  try {
    await waehleOrdner();
    await fn(ordner);
  } finally {
    await trenneOrdner();
    for (const z of zurueck.reverse()) z();
  }
}
const GROSS_KLEIN_EGAL = { ohneGrossKlein: true };

// ---------- Namenswahl (rein) ----------

await pruefung("Namenswahl: ohne Beleger der Name aus dem Projektnamen, sonst ein Suffix aus der Kennung, notfalls länger", () => {
  const waehle = ordnerModul.waehleDateiname;
  const p = { id: "a1b2c3d4-0000-4000", name: "Spiel" };
  assert.equal(waehle(p, "", []), "Spiel.codelia.json");
  assert.equal(waehle(p, "MIA", []), "MIA-Spiel.codelia.json");
  assert.equal(waehle(p, "", ["Spiel.codelia.json"]), "Spiel-a1b2.codelia.json");
  assert.equal(waehle(p, "", ["Spiel.codelia.json", "Spiel-a1b2.codelia.json"]), "Spiel-a1b2c3d4.codelia.json");
  assert.equal(
    waehle(p, "", ["Spiel.codelia.json", "Spiel-a1b2.codelia.json", "Spiel-a1b2c3d4.codelia.json"]),
    "Spiel-a1b2c3d40000.codelia.json",
  );
});

await pruefung("Namenswahl: Groß- und Kleinschreibung und Schreibweise der Umlaute zählen nicht", () => {
  const waehle = ordnerModul.waehleDateiname;
  const p = { id: "b2c3d4e5", name: "test" };
  assert.equal(waehle(p, "", ["Test.codelia.json"]), "test-b2c3.codelia.json");
  assert.equal(waehle(p, "", ["TEST.CODELIA.JSON"]), "test-b2c3.codelia.json");
  // Auf dem Mac liegt „Ä“ zerlegt (A + Punkte) im Dateinamen, im Programm zusammengesetzt.
  const aerger = { id: "c3d4e5f6", name: "Ärger" };
  assert.equal(waehle(aerger, "", ["Ärger.codelia.json"]), "Ärger-c3d4.codelia.json");
});

await pruefung("Namenswahl: findet immer einen freien Namen, auch wenn fast alles belegt ist", () => {
  const waehle = ordnerModul.waehleDateiname;
  for (const id of ["x", "", "../../etc", "ä-ö-ü", "a1b2c3d4-e5f6-4789-8abc-def012345678"]) {
    const belegt = [];
    const gesehen = new Set();
    for (let i = 0; i < 60; i++) {
      const name = waehle({ id, name: "Spiel" }, "", belegt);
      assert.ok(!gesehen.has(name.toLowerCase()), `${JSON.stringify(id)}: ${name} doppelt`);
      assert.ok(/^[\p{L}\p{N}_.-]+$/u.test(name), `${JSON.stringify(id)}: ${name} enthält Zeichen, die nicht in einen Dateinamen gehören`);
      assert.ok(name.length < 120, `${name} ist zu lang`);
      gesehen.add(name.toLowerCase());
      belegt.push(name);
    }
  }
});

// ---------- Schreiben: nichts Fremdes anfassen ----------

await pruefung("Ordner: eine Datei eines anderen Projekts mit gleichem Namen bleibt, das neue Projekt bekommt einen eigenen Namen", async () => {
  const gestern = text(projekt("alt-1", "Mein Programm", "ZEHN STUNDEN ARBEIT"));
  await mitOrdner({}, (o) => o.lege("Mein-Programm.codelia.json", gestern), async (ordner) => {
    // Wie handleOrdnerVerbinden: das offene, noch leere Standardprojekt wird sofort gespiegelt.
    assert.equal(await schreibeProjektInOrdner(projekt("a1b2c3d4-neu", "Mein Programm"), ""), true);
    assert.equal(ordner.lies("Mein-Programm.codelia.json"), gestern, `die Datei von gestern wurde verändert: ${ordner.stand()}`);
    assert.equal(ordner.namen.length, 2, `erwartet: die alte und eine neue Datei: ${ordner.stand()}`);
    const neu = ordner.namen.find((n) => n !== "Mein-Programm.codelia.json");
    assert.equal(ordner.idIn(neu), "a1b2c3d4-neu");
    assert.ok(/^Mein-Programm-.+\.codelia\.json$/.test(neu), neu);
  });
});

await pruefung("Ordner: eine Lernreihen-Datei von gestern mit Kürzel bleibt (alle Kinder nennen das Projekt gleich)", async () => {
  const gestern = text(projekt("alt-3", "3. Tasten A und B", "gestern gelöst"));
  await mitOrdner({}, (o) => o.lege("MIA-3-Tasten-A-und-B.codelia.json", gestern), async (ordner) => {
    await schreibeProjektInOrdner(projekt("c3d4e5f6-neu", "3. Tasten A und B"), "MIA");
    assert.equal(ordner.lies("MIA-3-Tasten-A-und-B.codelia.json"), gestern, ordner.stand().join("; "));
    assert.equal(ordner.namen.length, 2, ordner.stand().join("; "));
  });
});

await pruefung("Ordner: dasselbe Projekt ersetzt seine eigene Datei, ohne zweite Datei und ohne Suffix", async () => {
  await mitOrdner({}, null, async (ordner) => {
    await schreibeProjektInOrdner(projekt("eins-1111", "Ampel", "Stand 1"), "");
    await schreibeProjektInOrdner(projekt("eins-1111", "Ampel", "Stand 2"), "");
    assert.deepEqual(ordner.namen, ["Ampel.codelia.json"]);
    assert.equal(JSON.parse(ordner.lies("Ampel.codelia.json")).workspace.marke, "Stand 2");
  });
});

await pruefung("Ordner: eine Datei desselben Projekts, die ohne Namenstabelle da liegt (Profil zurückgesetzt), wird ersetzt", async () => {
  const vorher = text(projekt("eins-1111", "Ampel", "Stand von gestern"));
  await mitOrdner({}, (o) => o.lege("Ampel.codelia.json", vorher), async (ordner) => {
    await schreibeProjektInOrdner(projekt("eins-1111", "Ampel", "Stand von heute"), "");
    assert.deepEqual(ordner.namen, ["Ampel.codelia.json"]);
    assert.equal(JSON.parse(ordner.lies("Ampel.codelia.json")).workspace.marke, "Stand von heute");
  });
});

await pruefung("Ordner: „Test“ und „test“ teilen sich auf Windows und macOS keine Datei", async () => {
  await mitOrdner(GROSS_KLEIN_EGAL, null, async (ordner) => {
    await schreibeProjektInOrdner(projekt("a-1111", "Test", "PROJEKT A"), "");
    await schreibeProjektInOrdner(projekt("b-2222", "test", "PROJEKT B"), "");
    assert.equal(ordner.namen.length, 2, ordner.stand().join("; "));
    const vonA = ordner.namen.find((n) => ordner.idIn(n) === "a-1111");
    const vonB = ordner.namen.find((n) => ordner.idIn(n) === "b-2222");
    assert.ok(vonA && vonB, ordner.stand().join("; "));
    assert.equal(JSON.parse(ordner.lies(vonA)).workspace.marke, "PROJEKT A");
    assert.equal(JSON.parse(ordner.lies(vonB)).workspace.marke, "PROJEKT B");
    // Weiterschreiben ändert daran nichts: Jedes Projekt findet seine Datei wieder.
    await schreibeProjektInOrdner(projekt("a-1111", "Test", "PROJEKT A, später"), "");
    await schreibeProjektInOrdner(projekt("b-2222", "test", "PROJEKT B, später"), "");
    assert.equal(ordner.namen.length, 2, ordner.stand().join("; "));
  });
});

await pruefung("Ordner: Umbenennen löscht nur die eigene alte Datei, nie die eines anderen Projekts", async () => {
  await mitOrdner(GROSS_KLEIN_EGAL, null, async (ordner) => {
    await schreibeProjektInOrdner(projekt("a-1111", "Test", "PROJEKT A"), "");
    await schreibeProjektInOrdner(projekt("b-2222", "test", "PROJEKT B"), "");
    await schreibeProjektInOrdner(projekt("a-1111", "Ampel", "PROJEKT A"), "");
    assert.equal(ordner.namen.length, 2, ordner.stand().join("; "));
    assert.ok(ordner.namen.some((n) => ordner.idIn(n) === "b-2222"), `die Datei von B fehlt: ${ordner.stand().join("; ")}`);
    assert.equal(ordner.idIn("Ampel.codelia.json"), "a-1111");
  });
});

await pruefung("Ordner: eine veraltete Namenstabelle lässt beim Umbenennen die Datei eines anderen Projekts stehen", async () => {
  const fremd = text(projekt("fremd-9", "Test", "FREMD"));
  await mitOrdner({}, (o) => o.lege("Test.codelia.json", fremd), async (ordner) => {
    // Die Tabelle behauptet, „Test.codelia.json“ gehöre dem Projekt a-1111 (zum Beispiel nach einem Ordnerwechsel).
    localStorage.setItem("codelia.ordner.dateien", JSON.stringify({ "a-1111": "Test.codelia.json" }));
    await schreibeProjektInOrdner(projekt("a-1111", "Ampel", "PROJEKT A"), "");
    assert.equal(ordner.lies("Test.codelia.json"), fremd, ordner.stand().join("; "));
    assert.equal(ordner.idIn("Ampel.codelia.json"), "a-1111");
  });
});

await pruefung("Ordner: Umbenennen nur in der Schreibweise („Test“ zu „test“) lässt die Datei stehen", async () => {
  await mitOrdner(GROSS_KLEIN_EGAL, null, async (ordner) => {
    await schreibeProjektInOrdner(projekt("a-1111", "Test", "PROJEKT A"), "");
    await schreibeProjektInOrdner(projekt("a-1111", "test", "PROJEKT A, klein"), "");
    assert.equal(ordner.namen.length, 1, `die Datei ist weg oder doppelt: ${ordner.stand().join("; ")}`);
    assert.equal(JSON.parse(ordner.lies("test.codelia.json")).workspace.marke, "PROJEKT A, klein");
  });
});

await pruefung("Ordner: Umbenennen nur in der Schreibweise räumt auf, wo „Test“ und „test“ zwei Dateien sind (Linux)", async () => {
  await mitOrdner({}, null, async (ordner) => {
    await schreibeProjektInOrdner(projekt("a-1111", "Test", "PROJEKT A"), "");
    await schreibeProjektInOrdner(projekt("a-1111", "test", "PROJEKT A, klein"), "");
    assert.deepEqual(ordner.namen, ["test.codelia.json"], `die alte Datei steht noch da: ${ordner.stand().join("; ")}`);
  });
});

await pruefung("Ordner: Umbenennen nimmt die alte Datei weg, wenn sie diesem Projekt gehört", async () => {
  await mitOrdner({}, null, async (ordner) => {
    await schreibeProjektInOrdner(projekt("a-1111", "Ampel", "x"), "");
    await schreibeProjektInOrdner(projekt("a-1111", "Zebrastreifen", "x"), "");
    assert.deepEqual(ordner.namen, ["Zebrastreifen.codelia.json"]);
  });
});

await pruefung("Ordner: eine Datei, die kein Codelia-Projekt ist oder sich nicht lesen lässt, bleibt unberührt", async () => {
  const faelle = [
    ["kein JSON (Notizen)", "Das sind meine Notizen, nicht löschen!"],
    ["JSON ohne Kennung", "[1, 2, 3]"],
    ["JSON null", "null"],
    ["Projekt ohne Kennung", JSON.stringify({ name: "Ampel", workspace: {} })],
  ];
  for (const [beschreibung, inhalt] of faelle) {
    await mitOrdner({}, (o) => o.lege("Ampel.codelia.json", inhalt), async (ordner) => {
      await schreibeProjektInOrdner(projekt("a-1111", "Ampel", "neu"), "");
      assert.equal(ordner.lies("Ampel.codelia.json"), inhalt, `${beschreibung}: die Datei wurde überschrieben`);
      assert.equal(ordner.namen.length, 2, `${beschreibung}: ${ordner.stand().join("; ")}`);
    });
  }
  // Nicht lesbar (zum Beispiel von einem anderen Programm gesperrt): nichts anfassen.
  await mitOrdner({}, (o) => { o.lege("Ampel.codelia.json", text(projekt("fremd", "Ampel"))); o.lesefehler.add("Ampel.codelia.json"); }, async (ordner) => {
    await schreibeProjektInOrdner(projekt("a-1111", "Ampel", "neu"), "");
    assert.equal(ordner.idIn("Ampel.codelia.json"), "fremd", "die unlesbare Datei wurde überschrieben");
    assert.equal(ordner.namen.length, 2, ordner.stand().join("; "));
  });
});

await pruefung("Ordner: eine leere Datei gleichen Namens (Rest eines abgebrochenen Schreibens) wird ersetzt, ohne zweite Datei", async () => {
  for (const inhalt of ["", "  \n"]) {
    await mitOrdner({}, (o) => o.lege("Ampel.codelia.json", inhalt), async (ordner) => {
      await schreibeProjektInOrdner(projekt("a-1111", "Ampel", "neu"), "");
      assert.deepEqual(ordner.namen, ["Ampel.codelia.json"], ordner.stand().join("; "));
      assert.equal(ordner.idIn("Ampel.codelia.json"), "a-1111");
    });
  }
});

await pruefung("Ordner: Ein Ordner gleichen Namens zählt als belegt, das Projekt bekommt einen anderen Namen", async () => {
  await mitOrdner({}, (o) => { o.unterordner.set("Ampel.codelia.json", new Verzeichnis("Ampel.codelia.json")); }, async (ordner) => {
    assert.equal(await schreibeProjektInOrdner(projekt("a1b2c3d4", "Ampel", "neu"), ""), true);
    assert.deepEqual(ordner.namen, ["Ampel-a1b2.codelia.json"], ordner.stand().join("; "));
    assert.equal(ordner.unterordner.size, 1, "der Ordner gleichen Namens muss bleiben");
  });
});

await pruefung("Ordner: Ist die Datei angelegt, aber nicht beschreibbar, bleibt keine leere Datei zurück und der nächste Versuch nimmt wieder denselben Namen", async () => {
  await mitOrdner({}, null, async (ordner) => {
    ordner.schreiberfehler = true;
    // Die App versucht es nach jeder Änderung neu: Auch viele Fehlversuche dürfen keine Dateien ansammeln.
    for (let i = 0; i < 60; i++) {
      await assert.rejects(schreibeProjektInOrdner(projekt("a1b2c3d4", "Spiel", "neu"), ""));
      assert.deepEqual(ordner.namen, [], `nach Versuch ${i + 1} liegt etwas im Ordner: ${ordner.stand().join("; ")}`);
    }
    ordner.schreiberfehler = false;
    assert.equal(await schreibeProjektInOrdner(projekt("a1b2c3d4", "Spiel", "geklappt"), ""), true);
    assert.deepEqual(ordner.namen, ["Spiel.codelia.json"], ordner.stand().join("; "));
  });
});

await pruefung("Ordner: Scheitert das Schreiben in eine schon vorhandene eigene Datei, bleibt sie mit ihrem alten Stand liegen", async () => {
  const alt = text(projekt("a1b2c3d4", "Spiel", "alter Stand"));
  await mitOrdner({}, (o) => o.lege("Spiel.codelia.json", alt), async (ordner) => {
    ordner.schreiberfehler = true;
    await assert.rejects(schreibeProjektInOrdner(projekt("a1b2c3d4", "Spiel", "neu"), ""));
    assert.equal(ordner.lies("Spiel.codelia.json"), alt, "die eigene Datei darf nicht weggeräumt werden");
  });
});

await pruefung("Ordner: ist ein Namensvorschlag mit Suffix auch schon vergeben, wird er verlängert; das Projekt findet danach seine Datei wieder", async () => {
  await mitOrdner({}, (o) => o.lege("Spiel.codelia.json", text(projekt("zzzz", "Spiel", "FREMD"))), async (ordner) => {
    await schreibeProjektInOrdner(projekt("abcd1111", "Spiel", "P1"), "");
    await schreibeProjektInOrdner(projekt("abcd2222", "Spiel", "P2"), "");
    assert.equal(ordner.namen.length, 3, ordner.stand().join("; "));
    assert.equal(ordner.idIn("Spiel.codelia.json"), "zzzz");
    // Weiterschreiben legt keine neuen Dateien an.
    await schreibeProjektInOrdner(projekt("abcd1111", "Spiel", "P1 neu"), "");
    await schreibeProjektInOrdner(projekt("abcd2222", "Spiel", "P2 neu"), "");
    assert.equal(ordner.namen.length, 3, ordner.stand().join("; "));
    const marken = ordner.namen.map((n) => JSON.parse(ordner.lies(n)).workspace.marke).sort();
    assert.deepEqual(marken, ["FREMD", "P1 neu", "P2 neu"]);
  });
});

await pruefung("Ordner: Wird die fremde Datei später weggeräumt, wandert das Projekt unter seinen eigenen Namen zurück", async () => {
  await mitOrdner({}, (o) => o.lege("Spiel.codelia.json", text(projekt("zzzz", "Spiel", "FREMD"))), async (ordner) => {
    await schreibeProjektInOrdner(projekt("abcd1111", "Spiel", "P1"), "");
    await ordner.removeEntry("Spiel.codelia.json");
    await schreibeProjektInOrdner(projekt("abcd1111", "Spiel", "P1 später"), "");
    assert.deepEqual(ordner.namen, ["Spiel.codelia.json"], ordner.stand().join("; "));
    assert.equal(JSON.parse(ordner.lies("Spiel.codelia.json")).workspace.marke, "P1 später");
  });
});

await pruefung("Ordner: Mehrere Schreibvorgänge gleichzeitig, auch unter gleichem Namen, geben jedem Projekt seine Datei", async () => {
  await mitOrdner({}, null, async (ordner) => {
    // Zwei Projekte heißen gleich: Würden beide zugleich nachsehen, fänden beide den Namen frei.
    const projekte = [...["Eins", "Zwei", "Drei"].map((n, i) => projekt(`id-${i}`, n, n)), projekt("gleich-1", "Spiel", "A"), projekt("gleich-2", "Spiel", "B"), projekt("gleich-3", "spiel", "C")];
    await Promise.all(projekte.map((p) => schreibeProjektInOrdner(p, "")));
    assert.equal(ordner.namen.length, 6, ordner.stand().join("; "));
    for (const p of projekte) assert.equal(JSON.parse(ordner.lies(ordner.namen.find((n) => ordner.idIn(n) === p.id))).workspace.marke, p.workspace.marke);
    const tabelle = JSON.parse(localStorage.getItem("codelia.ordner.dateien"));
    assert.deepEqual(Object.keys(tabelle).sort(), projekte.map((p) => p.id).sort(), "die Tabelle kennt nicht alle Projekte");
  });
});

await pruefung("Ordner: Lässt sich nicht nachsehen, ob die Datei schon da ist (Erlaubnis weg), wird nichts geschrieben", async () => {
  const fremd = text(projekt("fremd", "Ampel", "FREMD"));
  await mitOrdner({}, (o) => o.lege("Ampel.codelia.json", fremd), async (ordner) => {
    ordner.suchfehler = true;
    await assert.rejects(schreibeProjektInOrdner(projekt("a-1111", "Ampel", "neu"), ""));
    assert.equal(ordner.lies("Ampel.codelia.json"), fremd, "ohne nachzusehen wurde geschrieben");
    assert.equal(ordner.namen.length, 1);
  });
});

await pruefung("Ordner: Scheitert das Schreiben, bleiben fremde Dateien heil und der Fehler kommt beim Aufrufer an", async () => {
  const fremd = text(projekt("fremd", "Ampel", "FREMD"));
  await mitOrdner({}, (o) => o.lege("Ampel.codelia.json", fremd), async (ordner) => {
    ordner.schreibfehler = true;
    await assert.rejects(schreibeProjektInOrdner(projekt("a-1111", "Ampel", "neu"), ""));
    assert.equal(ordner.lies("Ampel.codelia.json"), fremd);
    assert.equal(JSON.parse(localStorage.getItem("codelia.ordner.dateien") ?? "{}")["a-1111"], undefined, "die Tabelle merkt sich eine nie geschriebene Datei");
  });
});

await pruefung("Ordner: Fehlt die Erlaubnis, wird nichts geschrieben und nichts gelesen", async () => {
  await mitOrdner({}, null, async (ordner) => {
    ordner.erlaubnis = "prompt";
    assert.equal(await schreibeProjektInOrdner(projekt("a-1111", "Ampel"), ""), false);
    assert.equal(ordner.namen.length, 0);
  });
});

// ---------- Lesen ----------

await pruefung("Ordner lesen: Eine Datei, die sich nicht lesen lässt, steht trotzdem in der Liste, die übrigen auch", async () => {
  await mitOrdner({}, (o) => {
    o.lege("Ampel.codelia.json", text(projekt("a", "Ampel")));
    o.lege("Kaputt.codelia.json", text(projekt("k", "Kaputt")));
    o.lege("Notizen.txt", "kein Projekt");
    o.lesefehler.add("Kaputt.codelia.json");
  }, async () => {
    const liste = await listeOrdnerDateien();
    assert.deepEqual(liste.map((d) => d.name).sort(), ["Ampel.codelia.json", "Kaputt.codelia.json"]);
  });
});

await pruefung("Ordner lesen: Eine Datei zu öffnen, die sich nicht lesen lässt, wirft (und lässt die Liste unberührt)", async () => {
  await mitOrdner({}, (o) => {
    o.lege("Ampel.codelia.json", text(projekt("a", "Ampel")));
    o.lege("Kaputt.codelia.json", text(projekt("k", "Kaputt")));
    o.lesefehler.add("Kaputt.codelia.json");
  }, async () => {
    await assert.rejects(liesOrdnerDatei("Kaputt.codelia.json"));
    assert.equal(JSON.parse(await (await liesOrdnerDatei("Ampel.codelia.json")).text()).id, "a");
    assert.equal((await listeOrdnerDateien()).length, 2);
  });
});

await pruefung("Ordner lesen: Ist der Ordner weg oder nicht mehr freigegeben, ist das ein Fehler und keine leere Liste", async () => {
  await mitOrdner({}, (o) => o.lege("Ampel.codelia.json", text(projekt("a", "Ampel"))), async (ordner) => {
    ordner.listenfehler = true;
    await assert.rejects(listeOrdnerDateien(), "ein Ordner, der sich nicht auflisten lässt, ist nicht leer");
    ordner.listenfehler = false;
    ordner.erlaubnis = "prompt";
    await assert.rejects(listeOrdnerDateien(), "ohne Erlaubnis ist der Ordner nicht leer");
    ordner.erlaubnis = "granted";
    assert.equal((await listeOrdnerDateien()).length, 1);
  });
});

await pruefung("Ordner lesen: Ein wirklich leerer Ordner ist eine leere Liste", async () => {
  await mitOrdner({}, null, async () => {
    assert.deepEqual(await listeOrdnerDateien(), []);
  });
});

await pruefung("Ordner lesen: Ohne verbundenen Ordner wirft die Liste, statt eine leere Liste zu geben", async () => {
  await mitOrdner({}, null, async () => {
    await trenneOrdner();
    await assert.rejects(listeOrdnerDateien(), /Kein Ordner verbunden/);
    await assert.rejects(liesOrdnerDatei("Ampel.codelia.json"), /Kein Ordner verbunden/);
  });
});

// ---------- Meldung nach dem Verbinden ----------

await pruefung("Meldung nach dem Sichern in den Ordner: nennt die Zahl ehrlich, auch bei Fehlern, in richtigem Deutsch", () => {
  const meldung = ordnerSicherungMeldung;
  assert.deepEqual(meldung(6, 6), { kind: "ok", text: "6 Projekte sind jetzt auch im Ordner „Projekte“ gesichert." });
  assert.deepEqual(meldung(1, 1), { kind: "ok", text: "1 Projekt ist jetzt auch im Ordner „Projekte“ gesichert." });
  assert.deepEqual(meldung(4, 6), { kind: "error", text: "4 von 6 Projekten sind im Ordner „Projekte“ gesichert. 2 ließen sich nicht schreiben." });
  assert.deepEqual(meldung(5, 6), { kind: "error", text: "5 von 6 Projekten sind im Ordner „Projekte“ gesichert. 1 ließ sich nicht schreiben." });
  assert.deepEqual(meldung(1, 6), { kind: "error", text: "1 von 6 Projekten ist im Ordner „Projekte“ gesichert. 5 ließen sich nicht schreiben." });
  assert.deepEqual(meldung(0, 3), {
    kind: "error",
    text: "Die Projekte ließen sich nicht in den Ordner „Projekte“ schreiben. Ist er noch verbunden und freigegeben?",
  });
  assert.deepEqual(meldung(0, 1), {
    kind: "error",
    text: "Das Projekt ließ sich nicht in den Ordner „Projekte“ schreiben. Ist er noch verbunden und freigegeben?",
  });
});

// ---------- Sperren (mehrere Fenster) ----------

/** Führt fn mit navigator.locks aus; `locks` ist null für einen Browser ohne Web Locks. */
async function mitSperren(locks, fn) {
  const zurueck = [
    setzeGlobal("navigator", locks ? { locks } : {}),
    setzeGlobal("window", { setTimeout, clearTimeout }),
  ];
  try { await fn(); } finally {
    sperre.gibAlleFreiAusser(null);
    await new Promise((weiter) => setTimeout(weiter, 0));
    for (const z of zurueck.reverse()) z();
  }
}
const warte = (ms) => new Promise((weiter) => setTimeout(weiter, ms));
const sperrenName = (id) => PROJEKT_PRAEFIX + id;

await pruefung("Sperren: Das eigene Projekt gilt nicht als anderswo offen, ein von einem anderen Fenster gehaltenes schon", async () => {
  const locks = neueSperren();
  await mitSperren(locks, async () => {
    assert.equal(await sperre.belegeProjekt("eigenes"), true);
    assert.equal(await sperre.istAnderswoOffen("eigenes"), false, "die eigene Sperre zählt nicht");
    locks.fremd(sperrenName("fremdes"));
    assert.equal(await sperre.istAnderswoOffen("fremdes"), true);
    assert.equal(await sperre.istAnderswoOffen("niemandes"), false);
    assert.equal(await sperre.belegeProjekt("fremdes"), false, "ein anderes Fenster hat es belegt");
    assert.equal(locks.gehalten.has(sperrenName("eigenes")), true);
  });
});

await pruefung("Sperren: Nach einem Neuladen gibt der Browser die alte Sperre kurz später frei, der zweite Versuch klappt", async () => {
  const locks = neueSperren();
  await mitSperren(locks, async () => {
    locks.fremd(sperrenName("neugeladen"));
    setTimeout(() => locks.gibFremdFrei(sperrenName("neugeladen")), 100);
    assert.equal(await sperre.belegeProjekt("neugeladen"), true);
  });
});

await pruefung("Sperren: Zwei Aufrufe für dasselbe Projekt gleichzeitig teilen sich eine Sperre", async () => {
  const locks = neueSperren();
  let anfragen = 0;
  const zaehlend = { ...locks, gehalten: locks.gehalten, request: (...argumente) => { anfragen++; return locks.request(...argumente); }, query: locks.query };
  await mitSperren(zaehlend, async () => {
    const [eins, zwei] = await Promise.all([sperre.belegeProjekt("doppelt"), sperre.belegeProjekt("doppelt")]);
    assert.deepEqual([eins, zwei], [true, true], "der zweite Aufruf scheitert an der Sperre des ersten");
    assert.equal(anfragen, 1);
  });
});

await pruefung("Sperren: gibAlleFreiAusser behält nur das angegebene Projekt", async () => {
  const locks = neueSperren();
  await mitSperren(locks, async () => {
    await sperre.belegeProjekt("a");
    await sperre.belegeProjekt("b");
    await sperre.belegeProjekt("c");
    sperre.gibAlleFreiAusser("b");
    await warte(0);
    assert.deepEqual([...locks.gehalten.keys()], [sperrenName("b")]);
    // Wer ein freigegebenes Projekt wieder belegen will, bekommt es.
    assert.equal(await sperre.belegeProjekt("a"), true);
  });
});

await pruefung("Sperren: Ohne Web Locks (sehr alter Browser) gilt alles als frei", async () => {
  await mitSperren(null, async () => {
    assert.equal(await sperre.belegeProjekt("irgendeins"), true);
    assert.equal(await sperre.istAnderswoOffen("irgendeins"), false);
  });
});

await pruefung("Sperren: Scheitert die Abfrage der Sperren, gilt das Projekt als frei statt als belegt", async () => {
  const locks = neueSperren();
  locks.query = async () => { throw new Error("nicht verfügbar"); };
  await mitSperren(locks, async () => {
    locks.fremd(sperrenName("x"));
    assert.equal(await sperre.istAnderswoOffen("x"), false);
  });
});

if (fehlschlaege.length) {
  console.log(`\n${fehlschlaege.length} von ${bestanden + fehlschlaege.length} Prüfungen sind fehlgeschlagen:`);
  for (const { name } of fehlschlaege) console.log(`  ✗ ${name}`);
  process.exitCode = 1;
} else {
  console.log(`\n${bestanden} Prüfungen zum Ordner und zu den Sperren bestanden.`);
}
