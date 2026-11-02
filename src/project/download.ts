// Eine Datei zum Herunterladen anbieten.
//
// Der Link hängt kurz im Dokument und die Blob-Adresse bleibt eine Minute
// gültig: Safari (auch auf dem iPad) startet den Download sonst teils erst,
// nachdem die Adresse schon wieder freigegeben ist.

export function ladeDateiHerunter(inhalt: BlobPart, dateiname: string, typ = "application/json"): void {
  const url = URL.createObjectURL(new Blob([inhalt], { type: typ }));
  const link = document.createElement("a");
  link.href = url;
  link.download = dateiname;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
