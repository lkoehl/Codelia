// Ein kleiner Dateiserver ohne Abhängigkeiten: liefert einen Ordner unter einem Pfadpräfix aus
// (zum Beispiel /codelia/), so wie es ein Schulserver mit einem Unterordner tut. Er dient dem
// Browser-Test des Schulbaus (tests/e2e/schulbau.spec.ts) und lässt sich zum Ausprobieren benutzen:
//
//   node scripts/statisch.mjs <Ordner> --prefix /codelia/ --port 4180
//
// Absichtlich streng: Alles außerhalb des Präfixes ist 404. Ein Test, der einen Unterordner prüfen
// soll, merkt sonst nicht, wenn die Seite nur deshalb läuft, weil sie an der Wurzel liegt.

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream";
import { pathToFileURL } from "node:url";

const INHALTSTYPEN = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".cur": "image/x-icon",
};

// Diese drei dürfen kein Browser und kein Zwischenspeicher behalten: Sonst bemerkt ein Gerät eine
// neue Version nicht (siehe Anleitung für den Schulbau).
const OHNE_ZWISCHENSPEICHER = new Set(["sw.js", "index.html", "manifest.webmanifest"]);

function antworte(res, status, text, kopf = {}) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", ...kopf });
  res.end(text);
}

/**
 * Startet den Server und gibt ihn zurück, sobald er lauscht. Ein belegter Port ist ein Fehler
 * (die Zusage schlägt fehl), kein stilles Ausweichen auf einen anderen Port.
 */
export function starteStatischenServer({ ordner, prefix = "/", port }) {
  if (!prefix.startsWith("/") || !prefix.endsWith("/")) {
    throw new Error(`Das Präfix muss mit „/“ beginnen und enden, ist aber „${prefix}“.`);
  }
  const wurzel = path.resolve(ordner);
  const ohneSchraegstrich = prefix.slice(0, -1);

  const server = createServer(async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      antworte(res, 405, "Nur GET und HEAD.", { Allow: "GET, HEAD" });
      return;
    }
    let pfad;
    try {
      pfad = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
    } catch {
      antworte(res, 400, "Ungültige Adresse.");
      return;
    }
    // Ohne den abschließenden Schrägstrich lösen sich relative Adressen der Seite falsch auf.
    // Deshalb leitet ein echter Server hier um; der Test soll genau das erleben.
    if (ohneSchraegstrich && pfad === ohneSchraegstrich) {
      antworte(res, 301, "", { Location: `${prefix}${new URL(req.url, "http://localhost").search}` });
      return;
    }
    if (!pfad.startsWith(prefix) || pfad.includes("\0") || pfad.split(/[\\/]/).includes("..")) {
      antworte(res, 404, "Nicht gefunden.");
      return;
    }
    let datei = path.join(wurzel, pfad.slice(prefix.length));
    // Zur Sicherheit noch einmal gegen den fertigen Pfad prüfen, nicht nur gegen den Text.
    if (datei !== wurzel && !datei.startsWith(wurzel + path.sep)) {
      antworte(res, 404, "Nicht gefunden.");
      return;
    }
    try {
      let info = await stat(datei);
      if (info.isDirectory()) {
        datei = path.join(datei, "index.html");
        info = await stat(datei);
      }
      const name = path.basename(datei);
      const kopf = {
        "Content-Type": INHALTSTYPEN[path.extname(datei).toLowerCase()] ?? "application/octet-stream",
        "Content-Length": info.size,
      };
      if (OHNE_ZWISCHENSPEICHER.has(name)) kopf["Cache-Control"] = "no-cache";
      if (req.method === "HEAD") {
        res.writeHead(200, kopf);
        res.end();
        return;
      }
      // Erst öffnen, dann antworten: Eine Datei, die sich nicht lesen lässt (oder zwischen „stat“ und „öffnen“
      // verschwindet), soll eine Fehlerantwort geben und nicht den ganzen Server beenden.
      const strom = createReadStream(datei);
      const nichtLesbar = () => antworte(res, 500, "Die Datei ließ sich nicht lesen.");
      strom.once("error", nichtLesbar);
      strom.once("open", () => {
        strom.off("error", nichtLesbar);
        res.writeHead(200, kopf);
        // pipeline räumt beide Seiten auf, auch wenn der Browser mittendrin abbricht.
        pipeline(strom, res, () => {});
      });
    } catch {
      antworte(res, 404, "Nicht gefunden.");
    }
  });

  return new Promise((erfuellt, abgelehnt) => {
    server.once("error", abgelehnt);
    server.listen(port, () => {
      server.off("error", abgelehnt);
      erfuellt(server);
    });
  });
}

function leseArgumente(argumente) {
  const optionen = { ordner: "", prefix: "/", port: 4180 };
  for (let i = 0; i < argumente.length; i++) {
    const a = argumente[i];
    if (a === "--prefix") optionen.prefix = argumente[++i] ?? "";
    else if (a === "--port") optionen.port = Number(argumente[++i]);
    else if (a.startsWith("--")) throw new Error(`Unbekannte Angabe „${a}“.`);
    else optionen.ordner = a;
  }
  if (!optionen.ordner) throw new Error("Welcher Ordner soll ausgeliefert werden? Aufruf: node scripts/statisch.mjs <Ordner> --prefix /codelia/ --port 4180");
  if (!Number.isInteger(optionen.port) || optionen.port < 1 || optionen.port > 65535) throw new Error("Der Port muss eine Zahl von 1 bis 65535 sein.");
  return optionen;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const optionen = leseArgumente(process.argv.slice(2));
    await starteStatischenServer(optionen);
    console.log(`Codelia-Ordner „${optionen.ordner}“ unter http://localhost:${optionen.port}${optionen.prefix}`);
  } catch (fehler) {
    console.error(fehler.code === "EADDRINUSE" ? "Der Port ist schon belegt. Ein anderer Lauf oder Server blockiert ihn." : fehler.message);
    process.exit(1);
  }
}
