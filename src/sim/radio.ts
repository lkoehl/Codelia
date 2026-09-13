/**
 * Kleines lokales Funknetz für Simulatorgeräte. Es benutzt bewusst keinen
 * BroadcastChannel: Ein Simulatorprojekt soll vollständig offline und ohne
 * Verbindung zu anderen Browser-Tabs nachvollziehbar bleiben.
 */
export interface FunkEmpfaenger {
  funkEmpfangen(gruppe: number, nachricht: string): void;
}

export class Funknetz {
  private geraete = new Set<FunkEmpfaenger>();

  anmelden(geraet: FunkEmpfaenger): () => void {
    this.geraete.add(geraet);
    return () => this.geraete.delete(geraet);
  }

  senden(absender: FunkEmpfaenger, gruppe: number, nachricht: string): number {
    let anzahl = 0;
    for (const geraet of this.geraete) {
      if (geraet === absender) continue;
      geraet.funkEmpfangen(gruppe, nachricht);
      anzahl++;
    }
    return anzahl;
  }
}
