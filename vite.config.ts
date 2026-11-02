import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Der Port darf von außen über die Umgebungsvariable PORT gesetzt werden.
// Ohne das greift Vite immer nach 5173 und überdeckt dort andere Projekte,
// die auf demselben Rechner laufen.
const port = Number(process.env.PORT) || 5173;

// Öffentliche Adresse für Vorschau-Angaben (canonical, Open Graph). Wer Codelia
// unter einer anderen Adresse betreibt, setzt CODELIA_SITE_URL beim Bauen; ein
// leerer Wert lässt diese Angaben ganz weg (etwa für die Schulinstanz).
const siteUrl = (process.env.CODELIA_SITE_URL ?? "https://codelia.lukaskoehl.de/").trim();

/** Ersetzt die Adressplatzhalter in index.html oder entfernt die Zeilen, wenn es keine Adresse gibt. */
function siteUrlPlugin(): Plugin {
  return {
    name: "codelia-site-url",
    transformIndexHtml(html) {
      if (!siteUrl) {
        return html.split("\n").filter((zeile) => !zeile.includes("__SITE_URL__")).join("\n");
      }
      const mitSchrägstrich = siteUrl.endsWith("/") ? siteUrl : `${siteUrl}/`;
      return html.replaceAll("__SITE_URL__", mitSchrägstrich);
    },
  };
}

export default defineConfig({
  // Relative Adressen: Codelia läuft unter der Hauptadresse einer Domain genauso wie in
  // einem Unterordner (Schulserver), ohne dass jemand etwas einstellen muss.
  base: "./",
  plugins: [
    react(),
    siteUrlPlugin(),
    VitePWA({
      // „prompt“: Eine neue Version wartet, bis jemand sie übernimmt (siehe
      // src/pwa/useAktualisierung.ts) — nie mitten in einer Stunde.
      registerType: "prompt",
      includeAssets: [
        "favicon.svg",
        "apple-touch-icon.png",
        "icon-192.png",
        "icon-512.png",
        "icon-maskable-512.png",
        "og-image.png",
      ],
      workbox: {
        // Die MicroPython-Firmware steckt als Text im Haupt-Bundle, das damit
        // über 2 MB groß ist — Workbox überginge es sonst stillschweigend, und
        // ausgerechnet der Offline-Betrieb wäre kaputt. Siehe docs/PLAN.md.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        // woff2 genügt: Jeder Browser, der WebUSB oder Service Worker kann, versteht es.
        globPatterns: ["**/*.{js,css,html,woff2,png,svg}"],
      },
      manifest: {
        id: "codelia",
        categories: ["education"],
        name: "Codelia — Calliope mini 3 programmieren",
        short_name: "Codelia",
        description:
          "Programmiere den Calliope mini 3 mit Blöcken — im Browser, ohne Anmeldung.",
        lang: "de",
        start_url: "./",
        scope: "./",
        display: "standalone",
        orientation: "any",
        background_color: "#fdf8f5",
        theme_color: "#fdf8f5",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ],
  server: { port },
});
