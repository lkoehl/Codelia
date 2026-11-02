import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Der Port darf von außen über die Umgebungsvariable PORT gesetzt werden.
// Ohne das greift Vite immer nach 5173 und überdeckt dort andere Projekte,
// die auf demselben Rechner laufen.
const port = Number(process.env.PORT) || 5173;

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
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
        name: "Codelia — Calliope mini 3 programmieren",
        short_name: "Codelia",
        description:
          "Programmiere den Calliope mini 3 mit Blöcken — im Browser, ohne Anmeldung.",
        lang: "de",
        start_url: "./",
        scope: "./",
        display: "standalone",
        orientation: "any",
        background_color: "#faf7ef",
        theme_color: "#faf7ef",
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
