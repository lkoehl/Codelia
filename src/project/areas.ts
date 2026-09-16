import { ERWEITERUNGEN, ERWEITERUNGS_ALLE_BLOCKTYPEN, ZUSATZBEREICHE, type ErweiterungId, type ZusatzbereichId } from "../blocks/toolbox";

export interface ProjektBereiche {
  erweiterungen: ErweiterungId[];
  zusatzbereiche: ZusatzbereichId[];
}

/** Auch lose Blöcke gehören zur Datei und brauchen ihren Werkzeugkasten. */
export function projektBereiche(workspace: object, auswahl?: Partial<ProjektBereiche>): ProjektBereiche {
  const typen = new Set<string>();
  function sammeln(wert: unknown): void {
    if (!wert || typeof wert !== "object") return;
    if ("type" in wert && typeof wert.type === "string") typen.add(wert.type);
    for (const kind of Object.values(wert)) sammeln(kind);
  }
  sammeln(workspace);
  const gewaehlteErweiterungen = Array.isArray(auswahl?.erweiterungen) ? auswahl.erweiterungen : [];
  const gewaehlteZusatzbereiche = Array.isArray(auswahl?.zusatzbereiche) ? auswahl.zusatzbereiche : [];
  const erweiterungen = (Object.keys(ERWEITERUNGEN) as ErweiterungId[]).filter((id) =>
    gewaehlteErweiterungen.includes(id) || ERWEITERUNGS_ALLE_BLOCKTYPEN[id].some((typ) => typen.has(typ)),
  );
  const zusatzbereiche = (Object.keys(ZUSATZBEREICHE) as ZusatzbereichId[]).filter((id) => {
    if (gewaehlteZusatzbereiche.includes(id)) return true;
    return [...typen].some((typ) => {
      switch (id) {
        case "listen": return typ.startsWith("lists_") || typ.startsWith("codelia_list_");
        case "funk": return typ.startsWith("codelia_radio_");
        case "pins": return typ.startsWith("codelia_pin_read_") || typ.startsWith("codelia_pin_write_");
        case "ton": return ["codelia_play_melody", "codelia_tone", "codelia_sound", "codelia_say"].includes(typ);
      }
    });
  });
  return { erweiterungen, zusatzbereiche };
}
