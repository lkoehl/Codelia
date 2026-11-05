// Der Schulbau: Codelia als fertiger Ordner (und ZIP-Datei) für eine Schule, ohne Node und ohne npm
// auf dem Server. Der Ordner entsteht mit leerem CODELIA_SITE_URL, trägt also keine Adresse der
// Hauptseite, und wird zum Schluss geprüft. Aufrufe vom Projektordner aus:
//
//   node scripts/schulbau.mjs --bauen [--ausgabe <Ordner>] [--ohne-zip]
//       baut nach <Ausgabe>/Codelia-<Version>-Schule/ (Standard: dist-schule) und packt eine ZIP-Datei;
//       ist die Prüfung rot, heißt der Ordner danach ...-FEHLERHAFT und es gibt keine ZIP-Datei
//   node scripts/schulbau.mjs --pruefen
//       baut in einen Wegwerfordner, prüft ihn, führt den Selbsttest aus und räumt auf (für CI)
//   node scripts/schulbau.mjs --ordner <Ordner>
//       prüft einen schon fertigen Ordner
//   node scripts/schulbau.mjs --selbsttest [--ordner <Ordner>]
//       pflanzt der Prüfung nacheinander Fehler ein und verlangt, dass genau die richtige Regel rot wird;
//       prüft außerdem Versionsabgleich, ZIP-Datei und den Umgang mit einem roten Bau

import { spawnSync } from "node:child_process";
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PROJEKT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const KONTAKT = "Fragen an die Person, die Ihnen den Ordner gegeben hat.";

// ---------------------------------------------------------------------------------------------
// Version und Namen

/** Liest die Versionsnummer aus src/release.ts und gleicht sie mit package.json ab (der Selbsttest gibt ein Scheinprojekt an). */
export function leseVersion(projekt = PROJEKT) {
  const quelle = readFileSync(path.join(projekt, "src/release.ts"), "utf8");
  const treffer = /export const VERSION = "([^"]+)"/.exec(quelle);
  if (!treffer) throw new Error("In src/release.ts steht keine VERSION.");
  const version = treffer[1];
  // Die Nummer wird Teil von Dateinamen: nichts anderes als Ziffern und Punkte.
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Die Versionsnummer „${version}“ in src/release.ts hat nicht die Form 1.2.3.`);
  const paket = JSON.parse(readFileSync(path.join(projekt, "package.json"), "utf8")).version;
  if (paket !== version) {
    throw new Error(`Die Versionsnummern passen nicht zusammen: package.json sagt ${paket}, src/release.ts sagt ${version}. Beide gleich setzen, dann noch einmal bauen.`);
  }
  return version;
}

export function ordnerName(version) {
  return `Codelia-${version}-Schule`;
}

/** Wo ein Bau liegt: der Ordner, der Ordner nach roter Prüfung und die ZIP-Datei. */
function baupfade(ausgabe, version) {
  const ordner = path.resolve(PROJEKT, ausgabe, ordnerName(version));
  return { ordner, fehlerhaft: `${ordner}-FEHLERHAFT`, zip: `${ordner}.zip` };
}

// ---------------------------------------------------------------------------------------------
// Prüfung des fertigen Ordners

/**
 * Adressen, die im Bündel stehen dürfen. Entscheidend ist nur, ob Codelia sie lädt: Namensräume und
 * Verweise in Texten ja, alles, was eine Schrift, ein Skript, ein Bild oder eine Anfrage holen würde, nein.
 * Jede Adresse, die hier nicht vorkommt, macht die Regel g rot. Ein Eintrag mit „praefix“ erlaubt alles,
 * was so beginnt; einer mit „genau“ nur genau diese Adresse (sonst ließe „http://a.de“ auch „http://a.de.example.net“ durch).
 */
export const ERLAUBTE_ADRESSEN = [
  { praefix: "http://www.w3.org/", grund: "Namensräume von SVG, HTML, XML und MathML; sie benennen etwas und werden nie abgerufen." },
  {
    praefix: "https://github.com/google/blockly/wiki/",
    grund: "Hilfe-Verweise (helpUrl) der Blockly-Standardblöcke; der Browser öffnet sie nur nach einem Klick in einem neuen Fenster, die Seite lädt nichts davon.",
  },
  { praefix: "https://developers.google.com/blockly/", grund: "Verweis auf die Blockly-Dokumentation in einem Blockly-Text, nur Text." },
  { praefix: "https://en.wikipedia.org/wiki/", grund: "Hilfe-Verweise der Blockly-Standardblöcke (Wikipedia), nur nach Klick." },
  { praefix: "https://de.wikipedia.org/wiki/", grund: "Hilfe-Verweise der Blockly-Standardblöcke (Wikipedia), nur nach Klick." },
  { praefix: "https://c2.com/cgi/wiki?", grund: "Quellenverweis in einem Blockly-Kommentar (Code-Kommentar im erzeugten Programm), wird nie aufgerufen." },
  { praefix: "http://lua-users.org/wiki/", grund: "Quellenverweis in einem Kommentar des Blockly-Codegenerators, wird nie aufgerufen." },
  { praefix: "https://www.december.com/html/spec/", grund: "Quellenverweis in einem Kommentar des Blockly-Codegenerators, wird nie aufgerufen." },
  { praefix: "https://meyerweb.com/eric/tools/", grund: "Quellenverweis in einem Kommentar des Blockly-Codegenerators, wird nie aufgerufen." },
  { genau: "http://randomcolour.com", grund: "Quellenverweis in einem Kommentar des Blockly-Codegenerators, wird nie aufgerufen." },
  { praefix: "https://bugzilla.mozilla.org/", grund: "Verweis auf einen Browser-Fehler in einem Quelltext-Kommentar." },
  { praefix: "https://reactjs.org/docs/error-decoder.html", grund: "Text einer React-Fehlermeldung; erscheint nur als Text, wird nicht geladen." },
  { praefix: "https://bit.ly/wb-precache", grund: "Text einer Workbox-Meldung (Entwicklerhinweis), wird nicht geladen." },
  { praefix: "http://www.apache.org/licenses/", grund: "Lizenzkopf einer Bibliothek (Apache-2.0), nur Text." },
  {
    praefix: "https://blockly-demo.appspot.com/static/media/",
    grund: "Standardwert von Blockly für den Medienordner. Codelia überschreibt ihn mit einem eigenen Ordner im Bündel (media in src/editor/useArbeitsraum.ts); dass wirklich nichts von dort geladen wird, belegt der Browser-Test (Anfragen an fremde Ursprünge).",
  },
];

const BINAER = new Set([".png", ".woff", ".woff2", ".cur", ".gif", ".jpg", ".jpeg", ".ico", ".webp", ".mp3", ".ogg", ".wav", ".zip"]);
const SCHRIFTFAMILIEN = ["Atkinson Hyperlegible", "Baloo 2", "JetBrains Mono"];

function alleDateien(wurzel, unter = "") {
  const ergebnis = [];
  for (const eintrag of readdirSync(path.join(wurzel, unter), { withFileTypes: true })) {
    const rel = unter ? `${unter}/${eintrag.name}` : eintrag.name;
    if (eintrag.isDirectory()) ergebnis.push(...alleDateien(wurzel, rel));
    else ergebnis.push(rel);
  }
  return ergebnis.sort();
}

function istErlaubt(adresse) {
  return ERLAUBTE_ADRESSEN.some((e) => (e.genau !== undefined ? adresse === e.genau : adresse.startsWith(e.praefix)));
}

/** Ist das eine Adresse, die nicht relativ zur Seite ist (führender Schrägstrich oder Netzadresse)? */
function nichtRelativ(wert) {
  return wert.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(wert);
}

function attributwerte(html) {
  const werte = [];
  for (const m of html.matchAll(/\b(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) werte.push(m[1] ?? m[2]);
  return werte;
}

function manifestAdressen(manifest) {
  const werte = [];
  (function gehe(knoten) {
    if (Array.isArray(knoten)) knoten.forEach(gehe);
    else if (knoten && typeof knoten === "object") {
      for (const [schluessel, wert] of Object.entries(knoten)) {
        if ((schluessel === "src" || schluessel === "href") && typeof wert === "string") werte.push(wert);
        else gehe(wert);
      }
    }
  })(manifest);
  return werte;
}

function ohneAnker(adresse) {
  return adresse.split(/[?#]/)[0];
}

/** Die Regeln: Jede liefert die Liste ihrer Probleme, leer heißt „in Ordnung“. */
function regeln(kontext) {
  const { ordner, version, dateien } = kontext;
  const hat = (rel) => dateien.includes(rel);
  const lies = (rel) => readFileSync(path.join(ordner, rel), "utf8");
  const textdateien = dateien.filter((d) => !BINAER.has(path.extname(d).toLowerCase()));
  const index = hat("index.html") ? lies("index.html") : null;
  let manifest = null;
  let manifestFehler = null;
  if (hat("manifest.webmanifest")) {
    try {
      manifest = JSON.parse(lies("manifest.webmanifest"));
    } catch (e) {
      manifestFehler = `manifest.webmanifest ist kein gültiges JSON (${e.message}).`;
    }
  }

  return [
    {
      id: "a",
      name: "Nichts nennt die Adresse der Hauptseite (lukaskoehl.de)",
      pruefe() {
        return textdateien.filter((d) => /lukaskoehl\.de/i.test(lies(d))).map((d) => `${d} nennt lukaskoehl.de.`);
      },
    },
    {
      id: "b",
      name: "index.html und Manifest: keine Vorschau-Angaben, nur relative Adressen",
      pruefe() {
        const probleme = [];
        if (index !== null) {
          if (/rel\s*=\s*["']?canonical/i.test(index)) probleme.push("index.html enthält eine canonical-Zeile.");
          if (/og:/i.test(index)) probleme.push("index.html enthält Open-Graph-Angaben (og:).");
          if (/twitter:/i.test(index)) probleme.push("index.html enthält Twitter-Angaben (twitter:).");
          for (const wert of attributwerte(index)) {
            if (nichtRelativ(wert)) probleme.push(`index.html: „${wert}“ ist nicht relativ.`);
          }
        }
        if (manifestFehler) probleme.push(manifestFehler);
        if (manifest) {
          for (const wert of manifestAdressen(manifest)) {
            if (nichtRelativ(wert)) probleme.push(`manifest.webmanifest: „${wert}“ ist nicht relativ.`);
          }
        }
        return probleme;
      },
    },
    {
      id: "c",
      name: "robots.txt sperrt alles, es gibt keine sitemap.xml",
      pruefe() {
        const probleme = [];
        if (!hat("robots.txt")) probleme.push("robots.txt fehlt.");
        else if (lies("robots.txt") !== "User-agent: *\nDisallow: /\n") probleme.push("robots.txt ist nicht genau „User-agent: *“ und „Disallow: /“.");
        for (const d of dateien) if (path.basename(d).toLowerCase() === "sitemap.xml") probleme.push(`${d} darf es im Schulbau nicht geben.`);
        return probleme;
      },
    },
    {
      id: "d",
      name: "Manifest: start_url und scope sind „./“",
      pruefe() {
        if (!manifest) return manifestFehler ? [] : ["manifest.webmanifest fehlt."];
        const probleme = [];
        if (manifest.start_url !== "./") probleme.push(`start_url ist ${JSON.stringify(manifest.start_url)}, nötig ist "./".`);
        if (manifest.scope !== "./") probleme.push(`scope ist ${JSON.stringify(manifest.scope)}, nötig ist "./".`);
        return probleme;
      },
    },
    {
      id: "e",
      name: "Alles ist da, was die Seite und der Service Worker brauchen",
      pruefe() {
        const probleme = [];
        for (const pflicht of ["index.html", "sw.js", "manifest.webmanifest"]) {
          if (!hat(pflicht)) probleme.push(`${pflicht} fehlt.`);
        }
        const nachweisen = (von, adresse, wo) => {
          if (nichtRelativ(adresse)) return; // Das meldet Regel b.
          const ziel = path.posix.normalize(path.posix.join(path.posix.dirname(von), ohneAnker(adresse)));
          if (!hat(ziel)) probleme.push(`${wo}: ${ziel} fehlt im Ordner.`);
        };
        if (index !== null) for (const wert of attributwerte(index)) nachweisen("index.html", wert, "index.html");
        if (manifest) for (const wert of manifestAdressen(manifest)) nachweisen("manifest.webmanifest", wert, "Manifest");
        if (hat("sw.js")) {
          const sw = lies("sw.js");
          const vorrat = [...sw.matchAll(/\burl\s*:\s*"([^"]+)"/g)].map((m) => m[1]);
          // Eine leere Liste hieße, dass die Auswertung nichts mehr erkennt: lieber rot als blind grün.
          if (vorrat.length === 0) probleme.push("sw.js: keine Dateien im Vorrat erkannt.");
          for (const adresse of vorrat) nachweisen("sw.js", adresse, "Vorrat des Service Workers");
          // Bilder und Mauszeiger von Blockly sieht der Service Worker nur, wenn sie im Vorrat stehen (Endungen
          // in globPatterns, vite.config.ts); fehlt eine, merkt es sonst niemand, erst ein Gerät ohne Netz ohne Greifhand.
          // HINWEIS.txt ist eine Notiz für Menschen und gehört nicht dazu.
          for (const d of dateien) {
            if (d.startsWith("blockly-media/") && path.extname(d).toLowerCase() !== ".txt" && !vorrat.includes(d)) {
              probleme.push(`Vorrat des Service Workers: ${d} fehlt; ohne Netz fehlt Blockly das Bild oder der Mauszeiger.`);
            }
          }
          for (const m of sw.matchAll(/define\(\["\.\/([^"]+)"\]/g)) {
            if (!hat(`${m[1]}.js`)) probleme.push(`sw.js lädt ${m[1]}.js, das fehlt im Ordner.`);
          }
        }
        return probleme;
      },
    },
    {
      id: "f",
      name: `Die Versionsnummer ${version} steht im Bündel`,
      pruefe() {
        const gesucht = [`"${version}"`, `'${version}'`, `\`${version}\``];
        const gefunden = dateien.some((d) => d.endsWith(".js") && gesucht.some((g) => lies(d).includes(g)));
        return gefunden ? [] : [`In keiner JS-Datei steht ${version}; der Bau passt nicht zu src/release.ts.`];
      },
    },
    {
      id: "g",
      name: "Keine fremde Adresse, die geladen würde",
      pruefe() {
        const unbekannt = new Map();
        for (const d of textdateien) {
          if (!/\.(js|css|html|webmanifest|svg|json)$/i.test(d)) continue;
          for (const m of lies(d).matchAll(/https?:\/\/[^\s"'`<>\\)]+/g)) {
            if (istErlaubt(m[0])) continue;
            if (!unbekannt.has(m[0])) unbekannt.set(m[0], d);
          }
        }
        return [...unbekannt].map(([adresse, datei]) => `${datei}: ${adresse} ist nicht auf der Liste der geprüften Adressen.`);
      },
    },
    {
      id: "h",
      name: "Die Schriften liegen im Ordner",
      pruefe() {
        const probleme = [];
        const gefunden = new Set();
        for (const d of dateien.filter((x) => x.endsWith(".css"))) {
          for (const block of lies(d).matchAll(/@font-face\s*\{([^}]*)\}/g)) {
            const familie = /font-family\s*:\s*["']?([^;"'}]+)["']?/.exec(block[1]);
            if (familie) gefunden.add(familie[1].trim());
            for (const u of block[1].matchAll(/url\(\s*["']?([^)"']+)["']?\s*\)/g)) {
              if (nichtRelativ(u[1])) {
                probleme.push(`${d}: Schrift von ${u[1]} statt aus dem Ordner.`);
                continue;
              }
              const ziel = path.posix.normalize(path.posix.join(path.posix.dirname(d), ohneAnker(u[1])));
              if (!hat(ziel)) probleme.push(`${d}: Schriftdatei ${ziel} fehlt.`);
            }
          }
        }
        for (const familie of SCHRIFTFAMILIEN) {
          if (!gefunden.has(familie)) probleme.push(`Für die Schrift „${familie}“ gibt es keine @font-face-Angabe.`);
        }
        for (const d of textdateien) {
          if (/fonts\.(googleapis|gstatic)\.com/.test(lies(d))) probleme.push(`${d} nennt einen Google-Schriftdienst.`);
        }
        return probleme;
      },
    },
    {
      id: "i",
      name: "LIESMICH.txt ist da, mit eingesetzter Version und ohne offene Platzhalter",
      pruefe() {
        if (!hat("LIESMICH.txt")) return ["LIESMICH.txt fehlt."];
        const text = lies("LIESMICH.txt");
        const probleme = [];
        if (/\{\{[^}]*\}\}/.test(text)) probleme.push("LIESMICH.txt enthält noch einen Platzhalter ({{…}}).");
        if (!text.includes(version)) probleme.push(`LIESMICH.txt nennt die Version ${version} nicht.`);
        return probleme;
      },
    },
  ];
}

/**
 * Prüft einen fertigen Ordner. Gibt je Regel {id, name, probleme} zurück; ok ist, wer keine Probleme hat.
 * Einzeln aufrufbar: `node scripts/schulbau.mjs --ordner <Ordner>`.
 */
export function pruefeOrdner(ordner, { version = leseVersion() } = {}) {
  if (!existsSync(ordner)) throw new Error(`Der Ordner „${ordner}“ ist nicht da.`);
  const kontext = { ordner, version, dateien: alleDateien(ordner) };
  return regeln(kontext).map((regel) => ({ id: regel.id, name: regel.name, probleme: regel.pruefe() }));
}

function zeigeErgebnis(ergebnis) {
  for (const r of ergebnis) {
    console.log(`${r.probleme.length === 0 ? "✓" : "✗"} ${r.id}) ${r.name}`);
    for (const p of r.probleme.slice(0, 8)) console.log(`      ${p}`);
    if (r.probleme.length > 8) console.log(`      … und ${r.probleme.length - 8} weitere`);
  }
  return ergebnis.every((r) => r.probleme.length === 0);
}

// ---------------------------------------------------------------------------------------------
// Selbsttest: Eine Prüfung, die nie rot wird, schützt nichts.

function dateiMit(kopie, muster) {
  const treffer = alleDateien(kopie).filter((d) => muster.test(d));
  if (treffer.length === 0) throw new Error(`Im Beispielordner gibt es keine Datei zu ${muster}.`);
  return treffer[0];
}

/** Ersetzt in einer Datei und besteht darauf, dass sich wirklich etwas geändert hat. */
function aendere(kopie, datei, umformen) {
  const pfad = path.join(kopie, datei);
  const alt = readFileSync(pfad, "utf8");
  const neu = umformen(alt);
  if (neu === alt) throw new Error(`Der eingepflanzte Fehler in ${datei} hat nichts verändert; der Selbsttest ist veraltet.`);
  writeFileSync(pfad, neu);
}

const entferne = (kopie, datei) => rmSync(path.join(kopie, datei));

/** Je Eintrag: ein Fehler, den es in einem kaputten Schulbau geben könnte, und die Regeln, die rot werden müssen (genau diese). */
function geplanteFehler(version) {
  return [
    ["Adresse der Hauptseite in einer JS-Datei", ["a"], (k) => aendere(k, dateiMit(k, /^assets\/index-.*\.js$/), (t) => `${t}\n// lukaskoehl.de\n`)],
    ["canonical-Zeile in index.html", ["b"], (k) => aendere(k, "index.html", (t) => t.replace("</head>", '<link rel="canonical" href="index.html" /></head>'))],
    ["absoluter Pfad in index.html", ["b"], (k) => aendere(k, "index.html", (t) => t.replace('href="./favicon.svg"', 'href="/favicon.svg"'))],
    ["Open-Graph-Zeile in index.html", ["b"], (k) => aendere(k, "index.html", (t) => t.replace("</head>", '<meta property="og:title" content="x" /></head>'))],
    ["Twitter-Zeile in index.html", ["b"], (k) => aendere(k, "index.html", (t) => t.replace("</head>", '<meta name="twitter:card" content="x" /></head>'))],
    ["Bild von einem fremden Server in index.html", ["b", "g"], (k) => aendere(k, "index.html", (t) => t.replace("<body>", '<body><img src="https://example.org/a.png" alt="">'))],
    ["absoluter Pfad im Manifest", ["b"], (k) => aendere(k, "manifest.webmanifest", (t) => t.replace('"src":"icon-192.png"', '"src":"/icon-192.png"'))],
    ["robots.txt erlaubt etwas", ["c"], (k) => aendere(k, "robots.txt", () => "User-agent: *\nAllow: /\n")],
    ["robots.txt ohne Zeilenumbruch am Ende", ["c"], (k) => aendere(k, "robots.txt", (t) => t.trimEnd())],
    ["sitemap.xml im Ordner", ["c"], (k) => writeFileSync(path.join(k, "sitemap.xml"), "<urlset/>\n")],
    ["start_url ist „/“", ["d"], (k) => aendere(k, "manifest.webmanifest", (t) => t.replace('"start_url":"./"', '"start_url":"/"'))],
    ["scope ist „/“", ["d"], (k) => aendere(k, "manifest.webmanifest", (t) => t.replace('"scope":"./"', '"scope":"/"'))],
    ["Symbol fehlt im Ordner", ["e"], (k) => entferne(k, "icon-192.png")],
    // og-image.png steht nur im Vorrat des Service Workers, nirgends sonst: So zeigt sich, dass wirklich der Vorrat geprüft wird.
    ["Datei aus dem Vorrat des Service Workers fehlt", ["e"], (k) => entferne(k, "og-image.png")],
    // Die Mauszeiger kommen nur über die Endung „cur“ in globPatterns in den Vorrat; ohne die Regel fiele das nirgends auf.
    ["Mauszeiger von Blockly fehlt im Vorrat des Service Workers", ["e"], (k) => aendere(k, "sw.js", (t) => t.replace(/\{url:"blockly-media\/handclosed\.cur",revision:"[^"]*"\},?/, ""))],
    ["sw.js fehlt", ["e"], (k) => entferne(k, "sw.js")],
    ["Workbox-Datei des Service Workers fehlt", ["e"], (k) => entferne(k, dateiMit(k, /^workbox-[^/]*\.js$/))],
    ["Hauptbündel fehlt", ["e", "f"], (k) => entferne(k, dateiMit(k, /^assets\/index-.*\.js$/))],
    ["falsche Versionsnummer im Bündel", ["f"], (k) => aendere(k, dateiMit(k, /^assets\/index-.*\.js$/), (t) => t.replaceAll(`"${version}"`, '"0.0.1"'))],
    ["Anfrage an einen fremden Server in einer JS-Datei", ["g"], (k) => aendere(k, dateiMit(k, /^assets\/index-.*\.js$/), (t) => `${t}\n;fetch("https://cdn.example.org/x.js");\n`)],
    // Die Liste kennt „http://randomcolour.com“ nur genau so; eine längere Adresse mit demselben Anfang ist ein anderer Server.
    ["fremder Server, dessen Name mit einer erlaubten Adresse beginnt", ["g"], (k) => aendere(k, dateiMit(k, /^assets\/index-.*\.js$/), (t) => `${t}\n;fetch("http://randomcolour.com.beispiel.net/x.js");\n`)],
    ["Schriftdatei fehlt", ["h"], (k) => aendere(k, dateiMit(k, /^assets\/index-.*\.css$/), (t) => t.replace(/url\(\.\/(baloo-2[^)]*\.woff2)\)/, "url(./fehlt-$1)"))],
    ["Schrift von Google", ["g", "h"], (k) => aendere(k, dateiMit(k, /^assets\/index-.*\.css$/), (t) => `@import url(https://fonts.googleapis.com/css2?family=Baloo+2);${t}`)],
    ["offener Platzhalter in LIESMICH.txt", ["i"], (k) => aendere(k, "LIESMICH.txt", (t) => `${t}\n{{KONTAKT}}\n`)],
    ["LIESMICH.txt fehlt", ["i"], (k) => entferne(k, "LIESMICH.txt")],
  ];
}

/**
 * Die Bausteine um die Regeln herum, die sonst niemand prüft: der Abgleich der Versionsnummern, der Inhalt der
 * ZIP-Datei und der Umgang mit einem roten Bau. Arbeitet in einem Unterordner von „arbeit“.
 */
function pruefeBausteine(vorlage, version, arbeit) {
  console.log("Bausteine rund um den Bau:");
  let ok = true;
  const melde = (gut, text) => {
    if (!gut) ok = false;
    console.log(`  ${gut ? "✓" : "✗"} ${text}`);
  };

  const projekt = path.join(arbeit, "scheinprojekt");
  const lese = (release, paket) => {
    mkdirSync(path.join(projekt, "src"), { recursive: true });
    writeFileSync(path.join(projekt, "src/release.ts"), `export const VERSION = "${release}";\n`);
    writeFileSync(path.join(projekt, "package.json"), JSON.stringify({ version: paket }));
    try {
      return { version: leseVersion(projekt) };
    } catch (fehler) {
      return { fehler: fehler.message };
    }
  };
  melde(lese("1.2.3", "1.2.3").version === "1.2.3", "Versionsnummer: gleich in src/release.ts und package.json, wird gelesen");
  melde(/passen nicht zusammen/.test(lese("1.2.3", "1.2.4").fehler ?? ""), "Versionsnummer: ungleich in src/release.ts und package.json, der Bau bricht ab");
  melde(/nicht die Form/.test(lese("1.2", "1.2").fehler ?? ""), "Versionsnummer: nicht von der Form 1.2.3, der Bau bricht ab");

  const ausgabe = path.join(arbeit, "ausgabe");
  const pfade = baupfade(ausgabe, version);
  const name = ordnerName(version);
  cpSync(vorlage, pfade.ordner, { recursive: true });
  const zip = packeZip(ausgabe, version);
  const hatUnzip = spawnSync("unzip", ["-v"], { stdio: "ignore" }).status === 0;
  if (!zip || !hatUnzip) {
    console.log("  - ZIP-Datei: nicht geprüft, hier fehlt das Programm „zip“ oder „unzip“.");
  } else {
    const eintraege = spawnSync("unzip", ["-Z1", zip], { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
    const dateien = alleDateien(pfade.ordner);
    melde(dateien.every((d) => eintraege.includes(`${name}/${d}`)), `ZIP-Datei: alle ${dateien.length} Dateien des Ordners sind darin (index.html, sw.js, LIESMICH.txt …)`);
    melde(eintraege.every((e) => e.startsWith(`${name}/`)), `ZIP-Datei: alles liegt unter ${name}/, nichts daneben`);
  }

  verwirfeBau(ausgabe, version);
  melde(!existsSync(pfade.ordner) && existsSync(pfade.fehlerhaft), "roter Bau: der Ordner heißt …-FEHLERHAFT und sieht nicht mehr wie ein fertiger aus");
  // Eine ZIP-Datei und ein roter Ordner aus einem früheren Lauf dürfen neben einem neuen Bau nicht liegen bleiben.
  writeFileSync(pfade.zip, "alt");
  mkdirSync(pfade.ordner, { recursive: true });
  loescheAltenBau(ausgabe, version);
  melde(![pfade.ordner, pfade.fehlerhaft, pfade.zip].some((x) => existsSync(x)), "neuer Bau: Ordner, roter Ordner und ZIP-Datei eines früheren Laufs sind weg");
  return ok;
}

/**
 * Pflanzt der Prüfung für jede Regel Fehler in eine Kopie des Beispielordners ein und verlangt, dass
 * genau die erwarteten Regeln rot werden, keine weniger und keine mehr, und prüft danach die Bausteine
 * rund um den Bau (siehe pruefeBausteine). Gibt true zurück, wenn alles stimmt.
 */
export function selbsttest(vorlage, { version = leseVersion() } = {}) {
  console.log("Selbsttest der Prüfung (jede Regel bekommt einen Fehler eingepflanzt):");
  let ok = true;
  const grundstand = pruefeOrdner(vorlage, { version });
  if (grundstand.some((r) => r.probleme.length > 0)) {
    console.log("✗ Der Beispielordner ist selbst nicht in Ordnung; so sagt der Selbsttest nichts aus.");
    zeigeErgebnis(grundstand);
    return false;
  }
  const regelIds = new Set(grundstand.map((r) => r.id));
  const abgedeckt = new Set();
  const arbeit = mkdtempSync(path.join(os.tmpdir(), "codelia-schulbau-selbsttest-"));
  try {
    for (const [beschreibung, erwartet, pflanze] of geplanteFehler(version)) {
      const kopie = path.join(arbeit, "kopie");
      rmSync(kopie, { recursive: true, force: true });
      cpSync(vorlage, kopie, { recursive: true });
      pflanze(kopie);
      const rot = pruefeOrdner(kopie, { version }).filter((r) => r.probleme.length > 0).map((r) => r.id);
      const gleich = rot.length === erwartet.length && erwartet.every((id) => rot.includes(id));
      for (const id of erwartet) abgedeckt.add(id);
      if (gleich) console.log(`  ✓ ${beschreibung}: rot wird ${erwartet.join(", ")}`);
      else {
        ok = false;
        console.log(`  ✗ ${beschreibung}: erwartet rot ${erwartet.join(", ")}, tatsächlich rot ${rot.length ? rot.join(", ") : "keine Regel"}`);
      }
    }
    console.log("");
    if (!pruefeBausteine(vorlage, version, arbeit)) ok = false;
  } finally {
    rmSync(arbeit, { recursive: true, force: true });
  }
  for (const id of regelIds) {
    if (!abgedeckt.has(id)) {
      ok = false;
      console.log(`  ✗ Für Regel ${id} gibt es keinen eingepflanzten Fehler.`);
    }
  }
  return ok;
}

// ---------------------------------------------------------------------------------------------
// Bauen

function fuehreAus(beschreibung, skript, argumente, umgebung = {}) {
  console.log(`→ ${beschreibung}`);
  const lauf = spawnSync(process.execPath, [path.join(PROJEKT, skript), ...argumente], {
    cwd: PROJEKT,
    stdio: "inherit",
    env: { ...process.env, ...umgebung },
  });
  if (lauf.status !== 0) throw new Error(`Schritt „${beschreibung}“ ist fehlgeschlagen.`);
}

function schreibeLiesmich(ordner, version) {
  const quelle = path.join(PROJEKT, "docs/SCHULBAU.md");
  if (!existsSync(quelle)) throw new Error("docs/SCHULBAU.md fehlt; daraus entsteht die LIESMICH.txt.");
  const datum = new Date().toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
  const text = readFileSync(quelle, "utf8")
    .replaceAll("{{VERSION}}", version)
    .replaceAll("{{DATUM}}", datum)
    .replaceAll("{{KONTAKT}}", KONTAKT);
  const offen = /\{\{[^}]*\}\}/.exec(text);
  if (offen) throw new Error(`In docs/SCHULBAU.md steht ein unbekannter Platzhalter: ${offen[0]}`);
  writeFileSync(path.join(ordner, "LIESMICH.txt"), text);
}

/** Räumt weg, was ein früherer Lauf hinterlassen hat, damit neben einem neuen Bau nichts Altes liegt (auch keine alte ZIP-Datei). */
function loescheAltenBau(ausgabe, version) {
  const pfade = baupfade(ausgabe, version);
  rmSync(pfade.ordner, { recursive: true, force: true });
  rmSync(pfade.fehlerhaft, { recursive: true, force: true });
  rmSync(pfade.zip, { force: true });
}

/** Nach roter Prüfung: Der Ordner soll nicht wie ein fertiger Bau aussehen. Gibt den neuen Pfad zurück. */
function verwirfeBau(ausgabe, version) {
  const pfade = baupfade(ausgabe, version);
  rmSync(pfade.fehlerhaft, { recursive: true, force: true });
  renameSync(pfade.ordner, pfade.fehlerhaft);
  return pfade.fehlerhaft;
}

/** Baut den Ordner (ohne Prüfung und ohne ZIP). Gibt den Pfad des fertigen Ordners zurück. */
export function baueOrdner(ausgabe, version = leseVersion()) {
  const ziel = baupfade(ausgabe, version).ordner;
  loescheAltenBau(ausgabe, version);
  mkdirSync(path.dirname(ziel), { recursive: true });
  fuehreAus("Typen prüfen (tsc -b)", "node_modules/typescript/bin/tsc", ["-b"]);
  // Ein leerer Wert (nicht ein fehlender) lässt Adressangaben der Hauptseite ganz weg.
  fuehreAus("Seite bauen (vite build)", "node_modules/vite/bin/vite.js", ["build", "--outDir", ziel, "--emptyOutDir", "--logLevel", "warn"], {
    CODELIA_SITE_URL: "",
  });
  schreibeLiesmich(ziel, version);
  return ziel;
}

function packeZip(ausgabe, version) {
  const zip = baupfade(ausgabe, version).zip;
  rmSync(zip, { force: true });
  if (spawnSync("zip", ["-v"], { stdio: "ignore" }).status !== 0) {
    console.log("Hinweis: Das Programm „zip“ gibt es hier nicht, deshalb entsteht keine ZIP-Datei. Der Ordner ist trotzdem fertig.");
    return null;
  }
  const lauf = spawnSync("zip", ["-X", "-r", "-q", zip, ordnerName(version)], { cwd: path.resolve(PROJEKT, ausgabe), stdio: "inherit" });
  if (lauf.status !== 0) throw new Error("Die ZIP-Datei ließ sich nicht erzeugen.");
  return zip;
}

async function bauen({ ausgabe, zip }) {
  const version = leseVersion();
  const ordner = baueOrdner(ausgabe, version);
  console.log(`\nPrüfung des Ordners ${path.relative(PROJEKT, ordner)}:`);
  if (!zeigeErgebnis(pruefeOrdner(ordner, { version }))) {
    const verworfen = verwirfeBau(ausgabe, version);
    throw new Error(`Die Prüfung des Schulbaus ist rot. Der Ordner heißt jetzt ${path.relative(PROJEKT, verworfen)} und ist nicht zu gebrauchen; eine ZIP-Datei gibt es nicht.`);
  }
  const datei = zip ? packeZip(ausgabe, version) : null;
  console.log(`\nFertig: ${path.relative(PROJEKT, ordner)}/`);
  if (datei) console.log(`        ${path.relative(PROJEKT, datei)}`);
}

async function pruefen() {
  const version = leseVersion();
  const temp = mkdtempSync(path.join(os.tmpdir(), "codelia-schulbau-"));
  try {
    const ordner = baueOrdner(temp, version);
    console.log("\nPrüfung des Wegwerf-Baus:");
    const ok = zeigeErgebnis(pruefeOrdner(ordner, { version }));
    console.log("");
    const selbst = selbsttest(ordner, { version });
    if (!ok || !selbst) throw new Error(!ok ? "Die Prüfung des Schulbaus ist rot." : "Der Selbsttest der Prüfung ist rot.");
    console.log("\nSchulbau in Ordnung.");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------------------------
// Aufruf von der Kommandozeile

function leseArgumente(argumente) {
  const optionen = { modus: "", ausgabe: "dist-schule", zip: true, ordner: "" };
  for (let i = 0; i < argumente.length; i++) {
    const a = argumente[i];
    if (a === "--bauen" || a === "--pruefen" || a === "--selbsttest") optionen.modus = a.slice(2);
    else if (a === "--ausgabe") optionen.ausgabe = argumente[++i] ?? "";
    else if (a === "--ordner") optionen.ordner = argumente[++i] ?? "";
    else if (a === "--ohne-zip") optionen.zip = false;
    else throw new Error(`Unbekannte Angabe „${a}“.`);
  }
  if (!optionen.modus && optionen.ordner) optionen.modus = "ordner";
  if (!optionen.modus) throw new Error("Was soll geschehen? --bauen, --pruefen, --selbsttest oder --ordner <Ordner> (siehe Kopf von scripts/schulbau.mjs).");
  if ((optionen.modus === "bauen" && !optionen.ausgabe) || (argumente.includes("--ordner") && !optionen.ordner)) throw new Error("Nach --ausgabe und --ordner gehört ein Ordnername.");
  return optionen;
}

async function hauptprogramm() {
  const optionen = leseArgumente(process.argv.slice(2));
  if (optionen.modus === "bauen") await bauen(optionen);
  else if (optionen.modus === "pruefen") await pruefen();
  else if (optionen.modus === "ordner") {
    if (!zeigeErgebnis(pruefeOrdner(path.resolve(optionen.ordner)))) throw new Error("Die Prüfung ist rot.");
  } else {
    // Selbsttest allein: mit eigenem Beispielbau, falls kein Ordner angegeben ist.
    if (optionen.ordner) {
      if (!selbsttest(path.resolve(optionen.ordner))) throw new Error("Der Selbsttest ist rot.");
      return;
    }
    const temp = mkdtempSync(path.join(os.tmpdir(), "codelia-schulbau-"));
    try {
      if (!selbsttest(baueOrdner(temp))) throw new Error("Der Selbsttest ist rot.");
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  hauptprogramm().catch((fehler) => {
    console.error(`\n✗ ${fehler.message}`);
    process.exit(1);
  });
}
