// Text in die Zwischenablage legen. Chrome und Safari erlauben es nach einem Klick; wo der Browser es
// verweigert (ältere Fassungen, eingebettete Fenster), bleibt der Umweg über ein verstecktes Feld.

/** true, wenn der Text kopiert ist; sonst muss die Nutzerin ihn selbst markieren und kopieren. */
export async function kopiereText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* Erlaubnis verweigert: weiter mit dem Umweg. */
  }
  try {
    const feld = document.createElement("textarea");
    feld.value = text;
    feld.setAttribute("readonly", "");
    feld.style.position = "fixed";
    feld.style.top = "0";
    feld.style.opacity = "0";
    document.body.appendChild(feld);
    feld.select();
    const geklappt = document.execCommand("copy");
    feld.remove();
    return geklappt;
  } catch {
    return false;
  }
}
