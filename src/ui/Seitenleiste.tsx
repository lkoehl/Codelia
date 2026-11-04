import type { ReactNode } from "react";
import { SEITENLEISTE_MAX_BREITE, SEITENLEISTE_MIN_BREITE, type Seitenleistensteuerung } from "./useSeitenleiste";

/**
 * Der Griff zum Ziehen und die Seitenleiste selbst. Beide sind Geschwister von
 * `.workspace-pane` im `main`; deshalb gibt es bewusst keinen Wrapper, sonst
 * stimmt das Grid-Layout nicht mehr.
 */
export function Seitenleiste({ steuerung, children }: { steuerung: Seitenleistensteuerung; children: ReactNode }) {
  return (
    <>
      {steuerung.offen && (
        <div
          className="seitenleisten-griff"
          role="separator"
          aria-label="Breite der Seitenleiste ändern"
          aria-orientation="vertical"
          aria-valuemin={SEITENLEISTE_MIN_BREITE}
          aria-valuemax={SEITENLEISTE_MAX_BREITE}
          aria-valuenow={steuerung.breite}
          tabIndex={0}
          onPointerDown={steuerung.starteResize}
          onKeyDown={steuerung.passeBreiteAn}
        />
      )}

      <aside id="arbeits-seitenleiste" className="side" hidden={!steuerung.offen}>
        {children}
      </aside>
    </>
  );
}
