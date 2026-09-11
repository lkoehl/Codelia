import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource/baloo-2/600.css";
import "@fontsource/baloo-2/700.css";
import "@fontsource/jetbrains-mono/400.css";
// Farbfeld und Farbblöcke sind in Blockly 11 keine Bestandteile mehr,
// sondern Plugins. installAllBlocks registriert das Farbfeld „field_colour“.
import * as fieldColourNS from "@blockly/field-colour";
// Das Paket ist CommonJS: je nach Interop steckt die API direkt oder unter .default.
const fieldColour: { installAllBlocks?: () => void } =
  ((fieldColourNS as { default?: unknown }).default ??
    fieldColourNS) as { installAllBlocks?: () => void };
fieldColour.installAllBlocks?.();
import "./styles.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
