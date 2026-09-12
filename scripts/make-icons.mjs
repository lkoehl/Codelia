// Erzeugt die PWA-Icons aus demselben 5x5-Herz, das auch im Kopf der Seite
// steht. Bewusst ohne Bildbibliothek: Das Motiv ist ein Raster, also lassen
// sich die Pixel direkt setzen und als PNG schreiben.
//
// Aufruf: node scripts/make-icons.mjs
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const HERZ = [
  [0, 1, 0, 1, 0],
  [1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1],
  [0, 1, 1, 1, 0],
  [0, 0, 1, 0, 0],
];

// Farben wie in styles.css: Papier als Grund, Bernstein für die Punkte.
const GRUND = [250, 247, 239, 255];
const AN = [180, 83, 9, 255];
const AUS = [230, 223, 201, 255];

function crc32(daten) {
  let c = ~0;
  for (const b of daten) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(typ, inhalt) {
  const laenge = Buffer.alloc(4);
  laenge.writeUInt32BE(inhalt.length);
  const koerper = Buffer.concat([Buffer.from(typ, "ascii"), inhalt]);
  const pruef = Buffer.alloc(4);
  pruef.writeUInt32BE(crc32(koerper));
  return Buffer.concat([laenge, koerper, pruef]);
}

function png(breite, hoehe, pixel) {
  const kopf = Buffer.alloc(13);
  kopf.writeUInt32BE(breite, 0);
  kopf.writeUInt32BE(hoehe, 4);
  kopf[8] = 8; // Bittiefe
  kopf[9] = 6; // RGBA
  // Zeilen brauchen je ein führendes Filterbyte (0 = ohne Filter).
  const roh = Buffer.alloc(hoehe * (1 + breite * 4));
  for (let y = 0; y < hoehe; y++) {
    const start = y * (1 + breite * 4);
    roh[start] = 0;
    pixel.copy(roh, start + 1, y * breite * 4, (y + 1) * breite * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", kopf),
    chunk("IDAT", deflateSync(roh, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * @param groesse Kantenlänge in Pixeln
 * @param rand    Anteil des Rands, damit maskierbare Icons nicht beschnitten
 *                werden (Android schneidet bis zu 10 % je Seite weg)
 */
function zeichneHerz(groesse, rand) {
  const pixel = Buffer.alloc(groesse * groesse * 4);
  for (let i = 0; i < groesse * groesse; i++) {
    pixel.set(GRUND, i * 4);
  }
  const innen = groesse * (1 - 2 * rand);
  const zelle = innen / 5;
  const versatz = groesse * rand;

  for (let y = 0; y < groesse; y++) {
    for (let x = 0; x < groesse; x++) {
      const sx = (x - versatz) / zelle;
      const sy = (y - versatz) / zelle;
      if (sx < 0 || sy < 0 || sx >= 5 || sy >= 5) continue;
      const spalte = Math.floor(sx);
      const zeile = Math.floor(sy);
      const an = HERZ[zeile][spalte] === 1;
      // Abstand zur Zellmitte in Zelleinheiten — daraus werden runde Punkte.
      const dx = sx - spalte - 0.5;
      const dy = sy - zeile - 0.5;
      const abstand = Math.sqrt(dx * dx + dy * dy);
      const radius = an ? 0.34 : 0.14;
      if (abstand <= radius) pixel.set(an ? AN : AUS, (y * groesse + x) * 4);
    }
  }
  return png(groesse, groesse, pixel);
}

// Breites Vorschaubild für Links in Messengern und sozialen Netzwerken.
// Es nutzt dasselbe 5x5-Herz wie App- und PWA-Icons, damit der Auftritt
// auch außerhalb der Website sofort wiedererkennbar bleibt.
function zeichneVorschau() {
  const breite = 1200;
  const hoehe = 630;
  const pixel = Buffer.alloc(breite * hoehe * 4);
  for (let i = 0; i < breite * hoehe; i++) {
    pixel.set(GRUND, i * 4);
  }

  const raster = 420;
  const zelle = raster / 5;
  const links = 120;
  const oben = (hoehe - raster) / 2;
  for (let y = 0; y < raster; y++) {
    for (let x = 0; x < raster; x++) {
      const sx = x / zelle;
      const sy = y / zelle;
      const spalte = Math.floor(sx);
      const zeile = Math.floor(sy);
      const an = HERZ[zeile][spalte] === 1;
      const dx = sx - spalte - 0.5;
      const dy = sy - zeile - 0.5;
      const abstand = Math.sqrt(dx * dx + dy * dy);
      const radius = an ? 0.34 : 0.14;
      if (abstand <= radius) {
        pixel.set(an ? AN : AUS, (Math.floor(oben + y) * breite + links + x) * 4);
      }
    }
  }
  return png(breite, hoehe, pixel);
}

mkdirSync("public", { recursive: true });
for (const [datei, groesse, rand] of [
  ["public/icon-192.png", 192, 0.1],
  ["public/icon-512.png", 512, 0.1],
  ["public/icon-maskable-512.png", 512, 0.2],
  ["public/apple-touch-icon.png", 180, 0.1],
]) {
  writeFileSync(datei, zeichneHerz(groesse, rand));
  console.log("geschrieben:", datei);
}

writeFileSync("public/og-image.png", zeichneVorschau());
console.log("geschrieben: public/og-image.png");
