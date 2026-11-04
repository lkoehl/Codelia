// Die Bildschirmgrößen, ab denen die Oberfläche umbaut. Die Grenzen stehen nur hier: Das CSS fragt nicht selbst nach
// 34rem oder 52rem, sondern nach dem Attribut `data-bildschirm` am Wurzelelement (Wörter, durch Leerzeichen getrennt),
// und der Code fragt `kleinerBildschirm()` und `schmalerBildschirm()`. So können beide nicht auseinanderlaufen.
//
//   schmal   Blöcke und Simulator liegen hinter Reitern (iPad hochkant, Handy)        höchstens 52rem breit
//   eng      Handy hochkant: der Werkzeugkasten zeigt Symbole, die Kopfleiste rückt zusammen   höchstens 34rem breit
//   niedrig  Handy quer: wenig Höhe, darum schmale Seitenleiste                       höchstens 40rem hoch
//            (gilt für jedes so niedrige Fenster, auch am Laptop; ebenso, wenn die Bildschirmtastatur die Höhe drückt)
//   klein    eng oder niedrig: Der Werkzeugkasten zeigt Symbole, eine neue Aufgabe klappt zu

const ABFRAGEN = {
  schmal: "(max-width: 52rem)",
  eng: "(max-width: 34rem)",
  niedrig: "(max-height: 40rem)",
} as const;

type Wort = keyof typeof ABFRAGEN | "klein";

const abonnenten = new Set<() => void>();
let beobachtet = false;

function trifftZu(abfrage: keyof typeof ABFRAGEN): boolean {
  return typeof window !== "undefined" && window.matchMedia(ABFRAGEN[abfrage]).matches;
}

/** Sind Blöcke und Simulator auf Reiter verteilt? */
export function schmalerBildschirm(): boolean {
  return trifftZu("schmal");
}

/** Handy hochkant oder quer: Dort bleibt neben dem Aufgabentext kaum Platz für die Blöcke. */
export function kleinerBildschirm(): boolean {
  return trifftZu("eng") || trifftZu("niedrig");
}

function aktuelleWoerter(): Wort[] {
  const woerter = (Object.keys(ABFRAGEN) as (keyof typeof ABFRAGEN)[]).filter(trifftZu);
  return kleinerBildschirm() ? [...woerter, "klein"] : woerter;
}

/**
 * Schreibt die Größen als Attribut an das Wurzelelement und hält es bei jeder Änderung des Fensters aktuell. Einmal
 * vor dem ersten Zeichnen aufrufen (main.tsx), damit das CSS von Anfang an die richtige Fassung zeigt.
 */
export function beobachteBildschirm(): void {
  if (beobachtet || typeof window === "undefined") return;
  beobachtet = true;
  const uebernehmen = () => {
    document.documentElement.setAttribute("data-bildschirm", aktuelleWoerter().join(" "));
    abonnenten.forEach((melden) => melden());
  };
  for (const abfrage of Object.values(ABFRAGEN)) window.matchMedia(abfrage).addEventListener("change", uebernehmen);
  uebernehmen();
}

/** Meldet sich, wenn sich eine der Größen ändert (Drehen des Geräts, Ziehen am Fenster). Gibt die Abmeldung zurück. */
export function beiBildschirmwechsel(melden: () => void): () => void {
  abonnenten.add(melden);
  return () => {
    abonnenten.delete(melden);
  };
}
