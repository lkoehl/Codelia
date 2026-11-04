import { HakenIcon, WarnIcon } from "../icons";
import type { Toast } from "./hinweise";

/** Die Meldung oben im Bild: Fehler als Alarm, alles andere als Status. */
export function Meldung({ toast }: { toast: Toast }) {
  return (
    <div className={`toast toast-${toast.kind}`} role={toast.kind === "error" ? "alert" : "status"}>
      {toast.kind === "ok" ? (
        <HakenIcon className="toast-icon" />
      ) : (
        <WarnIcon className="toast-icon" />
      )}
      <span>{toast.text}</span>
    </div>
  );
}
