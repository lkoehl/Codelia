import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource/baloo-2/600.css";
import "@fontsource/baloo-2/700.css";
import "@fontsource/jetbrains-mono/400.css";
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
