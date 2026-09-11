// Tonausgabe des Simulators über die Web Audio API.
//
// Die Taktung übernimmt bewusst nicht dieses Modul, sondern die Maschine:
// Sie schaltet Töne an und aus und wartet dazwischen mit ihrem eigenen,
// abbrechbaren sleep(). Nur so hört der Ton sofort auf, wenn jemand auf
// „Stopp" drückt.

const NOTEN: Record<string, number> = {
  c: 0, "c#": 1, db: 1, d: 2, "d#": 3, eb: 3, e: 4, fb: 4,
  f: 5, "f#": 6, gb: 6, g: 7, "g#": 8, ab: 8, a: 9, "a#": 10,
  bb: 10, b: 11,
};

/** Frequenz einer Note wie „c4" oder „d#5" in Hertz. */
export function frequenz(note: string, oktave: number): number {
  const halbton = NOTEN[note.toLowerCase()];
  if (halbton === undefined) return 0;
  // a4 = 440 Hz. MIDI-Nummer: c4 ist 60, a4 ist 69.
  const midi = (oktave + 1) * 12 + halbton;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface Note {
  /** Frequenz in Hertz; 0 ist eine Pause. */
  hz: number;
  /** Länge in Vierteln des Grundschlags (wie bei MicroPython). */
  takte: number;
}

/**
 * Liest die Notenschreibweise von MicroPython: „c4:4 e g:2 r:1".
 * Oktave und Länge gelten weiter, bis eine neue angegeben wird.
 */
export function noten(text: string): Note[] {
  let oktave = 4;
  let takte = 4;
  const liste: Note[] = [];
  for (const stueck of text.trim().split(/\s+/)) {
    const treffer = stueck.match(/^([a-gr][#b]?)(\d*)(?::(\d+))?$/i);
    if (!treffer) continue;
    const [, name, oktaveText, takteText] = treffer;
    if (oktaveText) oktave = Number(oktaveText);
    if (takteText) takte = Number(takteText);
    liste.push({
      hz: name.toLowerCase() === "r" ? 0 : frequenz(name, oktave),
      takte,
    });
  }
  return liste;
}

/** Ein Takt in Millisekunden — MicroPython startet mit 120 bpm, 4 Takten je Schlag. */
export const TAKT_MS = 125;

/**
 * Die eingebauten Melodien.
 *
 * `genau: true` heißt: die Noten sind die des echten Boards. Bei den
 * übrigen ist die Melodie hier nur angedeutet, damit im Simulator
 * überhaupt etwas Passendes erklingt — auf dem Calliope klingen sie
 * anders. Der Simulator sagt das auch an der Oberfläche.
 */
export const MELODIEN: Record<string, { noten: string; genau: boolean }> = {
  DADADADUM: { noten: "r4:2 g g g eb:8 r:2 f f f d:8", genau: true },
  ODE: { noten: "e4:4 e f g g f e d c c d e e:6 d:2 d:8", genau: true },
  BIRTHDAY: {
    noten: "c4:3 c:1 d:4 c:4 f e:8 c:3 c:1 d:4 c:4 g f:8",
    genau: true,
  },
  FUNERAL: {
    noten: "c3:4 c:3 c:1 c:4 d#:3 d:1 d:3 c:1 c:3 b2:1 c3:4",
    genau: true,
  },
  POWER_UP: { noten: "g4:1 c5:1 e:1 g:2 e:1 g:3", genau: true },
  POWER_DOWN: { noten: "g5:1 d#:1 c:1 g4:2 b:1 c5:3", genau: true },
  JUMP_UP: { noten: "c5:1 d:1 e:1 f:1 g:1", genau: true },
  JUMP_DOWN: { noten: "g5:1 f:1 e:1 d:1 c:1", genau: true },
  BA_DING: { noten: "b5:1 e6:3", genau: true },
  WAWAWAWAA: { noten: "e3:3 r:1 d#:3 r:1 d:4 r:1 c#:8", genau: true },
  PRELUDE: { noten: "c4:1 e g c5 e4 g c5 e", genau: false },
  ENTERTAINER: { noten: "d4:1 d# e c5:2 e4:1 c5:2 e4:1 c5:3", genau: false },
  WEDDING: { noten: "c4:2 f:4 f:1 f:6", genau: false },
  RINGTONE: { noten: "d5:1 d d:2 r:1 d:1 d d:2", genau: false },
  FUNK: { noten: "c2:2 c:1 d#:1 c:1 f:1 c:1 d#:1", genau: false },
  BLUES: { noten: "c2:2 e:1 g a a# a g e", genau: false },
  NYAN: { noten: "f#5:2 g# c#:1 d#:2 b4:1 d5 c# b4:2 b c# d", genau: false },
  PUNCHLINE: { noten: "c4:3 g3:1 f# g g#:3 g r b c4", genau: false },
  BADDY: { noten: "c3:3 r d:2 d# r c r f#:8", genau: false },
  CHASE: { noten: "a4:1 b c5 b4 a:2 r a:1 b c5 b4 a:2", genau: false },
};

/**
 * Die eingebauten Geräusche als Tonrutsche von … nach …
 * Alle sind nachempfunden: Auf dem Board sind es aufgenommene Klänge,
 * die sich mit einem einzelnen Oszillator nicht nachbauen lassen.
 */
export const GERAEUSCHE: Record<string, { von: number; bis: number; ms: number }> = {
  GIGGLE: { von: 600, bis: 1100, ms: 700 },
  HAPPY: { von: 500, bis: 900, ms: 600 },
  HELLO: { von: 400, bis: 600, ms: 500 },
  SAD: { von: 500, bis: 220, ms: 900 },
  SILLY: { von: 300, bis: 1200, ms: 600 },
  TWINKLE: { von: 900, bis: 1800, ms: 500 },
  YAWN: { von: 250, bis: 400, ms: 1100 },
};

/**
 * Der Lautsprecher des Simulators. Ein einzelner Oszillator, der an- und
 * abgeschaltet wird — wie der Piezo auf dem Board kann er immer nur einen
 * Ton auf einmal.
 */
export class Lautsprecher {
  private ctx: AudioContext | null = null;
  private oszillator: OscillatorNode | null = null;
  private lautstaerke: GainNode | null = null;
  stumm = false;

  /**
   * Muss aus einem Klick heraus aufgerufen werden — Browser erlauben Ton
   * erst nach einer Nutzeraktion.
   */
  wecken(): void {
    if (this.stumm) return;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 2600;
      this.lautstaerke = this.ctx.createGain();
      this.lautstaerke.gain.value = 0;
      this.oszillator = this.ctx.createOscillator();
      this.oszillator.type = "square";
      this.oszillator.frequency.value = 440;
      this.oszillator.connect(this.lautstaerke);
      this.lautstaerke.connect(filter);
      filter.connect(this.ctx.destination);
      this.oszillator.start();
    }
    void this.ctx.resume();
  }

  /** Lässt einen Ton erklingen, bis aus() oder der nächste an() kommt. */
  an(hz: number): void {
    if (this.stumm || hz <= 0) {
      this.aus();
      return;
    }
    this.wecken();
    if (!this.ctx || !this.oszillator || !this.lautstaerke) return;
    const jetzt = this.ctx.currentTime;
    this.oszillator.frequency.setValueAtTime(hz, jetzt);
    // Kurze Rampen statt harter Kanten, sonst knackt es bei jedem Ton.
    this.lautstaerke.gain.cancelScheduledValues(jetzt);
    this.lautstaerke.gain.setValueAtTime(this.lautstaerke.gain.value, jetzt);
    this.lautstaerke.gain.linearRampToValueAtTime(0.13, jetzt + 0.008);
  }

  /** Eine Tonrutsche von einer Frequenz zur anderen. */
  rutsche(von: number, bis: number, ms: number): void {
    if (this.stumm) return;
    this.an(von);
    if (!this.ctx || !this.oszillator) return;
    this.oszillator.frequency.exponentialRampToValueAtTime(
      Math.max(20, bis),
      this.ctx.currentTime + ms / 1000,
    );
  }

  aus(): void {
    if (!this.ctx || !this.lautstaerke) return;
    const jetzt = this.ctx.currentTime;
    this.lautstaerke.gain.cancelScheduledValues(jetzt);
    this.lautstaerke.gain.setValueAtTime(this.lautstaerke.gain.value, jetzt);
    this.lautstaerke.gain.linearRampToValueAtTime(0, jetzt + 0.012);
  }
}
