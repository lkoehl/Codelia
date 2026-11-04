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
if (siteUrl && !/^https?:\/\//.test(siteUrl)) {
  throw new Error("CODELIA_SITE_URL muss mit https:// oder http:// beginnen.");
}
const siteAdresse = siteUrl.endsWith("/") ? siteUrl : `${siteUrl}/`;

/** Ersetzt die Adressplatzhalter in index.html oder entfernt die Zeilen, wenn es keine Adresse gibt. */
function siteUrlPlugin(): Plugin {
  return {
    name: "codelia-site-url",
    transformIndexHtml(html) {
      if (!siteUrl) {
        // Ohne Adresse gibt es auch keine Vorschaukarte: Alle Open-Graph- und Twitter-Angaben entfallen
        // mit, nicht nur die mit Adresse (der Schulbau darf nichts davon tragen).
        return html.split("\n")
          .filter((zeile) => !zeile.includes("__SITE_URL__") && !/\bog:|twitter:/.test(zeile))
          .join("\n");
      }
      return html.replaceAll("__SITE_URL__", siteAdresse);
    },
    // robots.txt und sitemap.xml nennen die Adresse und entstehen deshalb erst beim Bauen.
    generateBundle() {
      if (siteUrl) {
        this.emitFile({
          type: "asset",
          fileName: "robots.txt",
          source: `User-agent: *\n# Die Startseite darf indexiert werden; die Sitemap bleibt für Crawler lesbar.\nAllow: /$\nAllow: /sitemap.xml$\nDisallow: /\n\nSitemap: ${siteAdresse}sitemap.xml\n`,
        });
        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${siteAdresse}</loc>\n  </url>\n</urlset>\n`,
        });
      } else {
        this.emitFile({ type: "asset", fileName: "robots.txt", source: "User-agent: *\nDisallow: /\n" });
      }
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
        // cur: die Mauszeiger von Blockly (public/blockly-media), sonst fehlen sie ohne Netz.
        globPatterns: ["**/*.{js,css,html,woff2,png,svg,cur}"],
      },
      manifest: {
        id: "./",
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
