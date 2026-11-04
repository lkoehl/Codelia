import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Nur der lateinische Zeichensatz: Er enthält Umlaute und ß. Die anderen
// Schriftschnitte (Devanagari, Kyrillisch …) blähten den Offline-Speicher nur auf.
import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "@fontsource/baloo-2/latin-600.css";
import "@fontsource/baloo-2/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
// Das Farbfeld ist in Blockly 11 kein Bestandteil mehr, sondern ein Plugin.
// Bewusst nur registerFieldColour und nicht installAllBlocks: Letzteres bringt
// zusätzlich einen eigenen Block namens „colour_picker“ mit, den unsere
// Definition in src/blocks/definitions.ts dann überschreiben müsste. Das ginge
// nur solange gut, wie die Ladereihenfolge stimmt.
import * as fieldColourNS from "@blockly/field-colour";
// Das Paket ist CommonJS: je nach Interop steckt die API direkt oder unter .default.
const fieldColour: { registerFieldColour?: () => void } =
  ((fieldColourNS as { default?: unknown }).default ??
    fieldColourNS) as { registerFieldColour?: () => void };
fieldColour.registerFieldColour?.();
import "./styles.css";
import App from "./App";
import { beobachteBildschirm } from "./ui/bildschirm";

// Vor dem ersten Zeichnen: Das CSS richtet sich nach dem Attribut am Wurzelelement.
beobachteBildschirm();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
