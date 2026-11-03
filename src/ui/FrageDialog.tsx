// Eine kurze Rückfrage mit zwei oder drei Antworten („Zurücksetzen?“, „Ersetzen oder Kopie?“).
// Escape bedeutet immer: abbrechen. Welche Antwort den Fokus bekommt, bestimmt der Aufrufer
// mit `data-anfangsfokus` an der Schaltfläche.

import type { ReactNode } from "react";
import { useDialogFokus } from "./useDialogFokus";

interface Props {
  titelId: string;
  titel: ReactNode;
  onAbbrechen: () => void;
  children: ReactNode;
}

export function FrageDialog({ titelId, titel, onAbbrechen, children }: Props) {
  const verweis = useDialogFokus<HTMLDivElement>(onAbbrechen);
  return (
    <div className="dialog-hintergrund" role="presentation">
      <div ref={verweis} className="dialog" role="alertdialog" aria-modal="true" aria-labelledby={titelId}>
        <h2 id={titelId}>{titel}</h2>
        {children}
      </div>
    </div>
  );
}
