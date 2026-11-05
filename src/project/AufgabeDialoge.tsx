import { FrageDialog } from "../ui/FrageDialog";
import { AufgabeErstellenDialog } from "./AufgabeErstellenDialog";
import type { AufgabenInfo } from "./aufgabe";
import type { useAufgabenAblauf } from "./useAufgabenAblauf";

interface Props {
  aufgabe: AufgabenInfo | null;
  /** Der Name des offenen Projekts: Vorschlag für den Titel, wenn es noch keine Aufgabe ist. */
  name: string;
  ablauf: ReturnType<typeof useAufgabenAblauf>;
}

/** Die zwei Fenster des Aufgabenablaufs: die Rückfrage vor dem Zurücksetzen und „Aufgabe für die Klasse speichern“. */
export function AufgabeDialoge({ aufgabe, name, ablauf }: Props) {
  const {
    zuruecksetzenFrage, setZuruecksetzenFrage, aufgabeDialogOffen, setAufgabeDialogOffen,
    handleAufgabeZuruecksetzen, handleAufgabeSpeichern,
  } = ablauf;
  return (
    <>
      {zuruecksetzenFrage && aufgabe && (
        <FrageDialog titelId="zuruecksetzen-titel" titel="Auf den Anfang zurücksetzen?" onAbbrechen={() => setZuruecksetzenFrage(false)}>
          <p>Deine Änderungen an „{aufgabe.titel}“ gehen verloren.</p>
          <div className="dialog-aktionen">
            <button className="btn-primary" onClick={handleAufgabeZuruecksetzen}>Zurücksetzen</button>
            {/* Enter gleich nach dem Öffnen soll nichts zerstören: Der Fokus liegt auf „Abbrechen“. */}
            <button className="btn-secondary" data-anfangsfokus onClick={() => setZuruecksetzenFrage(false)}>Abbrechen</button>
          </div>
        </FrageDialog>
      )}

      {aufgabeDialogOffen && (
        <AufgabeErstellenDialog
          titelVorschlag={aufgabe?.titel ?? name}
          onSpeichern={handleAufgabeSpeichern}
          onSchliessen={() => setAufgabeDialogOffen(false)}
        />
      )}
    </>
  );
}
