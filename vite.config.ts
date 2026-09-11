import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Der Port darf von außen über die Umgebungsvariable PORT gesetzt werden.
// Ohne das greift Vite immer nach 5173 und überdeckt dort andere Projekte,
// die auf demselben Rechner laufen.
const port = Number(process.env.PORT) || 5173;

export default defineConfig({
  plugins: [react()],
  server: { port },
});
