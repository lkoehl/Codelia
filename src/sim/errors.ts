/** Verständlicher Laufzeitfehler, der das Programm wie auf dem Board anhält. */
export class SimFehler extends Error {
  constructor(meldung: string) {
    super(meldung);
    this.name = "SimFehler";
  }
}
