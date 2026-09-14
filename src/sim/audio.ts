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

interface GeraeuschTon {
  /** Startfrequenz in Hertz. */
  von: number;
  /** Optionale Zielhöhe für eine Tonrutsche. */
  bis?: number;
  /** Klingende Dauer in Millisekunden. */
  ms: number;
  /** Stille bis zum nächsten Ton in Millisekunden. */
  pause?: number;
  /** Relative Lautstärke des einzelnen Tons. */
  laut?: number;
}

export interface Geraeusch {
  /** Gesamtdauer, damit die Maschine passend warten kann. */
  ms: number;
  welle: OscillatorType;
  toene: GeraeuschTon[];
}

/**
 * Die eingebauten Geräusche als eigenständige Klanggesten.
 *
 * Das Board nutzt dafür Aufnahmen. Im Simulator nähern wir sie bewusst mit
 * unterschiedlichen Rhythmen, Tonhöhen und Wellenformen an, statt alle nur
 * als aufsteigende oder fallende Rutsche wiederzugeben.
 */
export const GERAEUSCHE: Record<string, Geraeusch> = {
  GIGGLE: {
    ms: 555,
    welle: "sawtooth",
    toene: [
      { von: 980, bis: 1320, ms: 95, pause: 45, laut: 0.07 },
      { von: 900, bis: 1260, ms: 100, pause: 45, laut: 0.08 },
      { von: 820, bis: 1160, ms: 105, pause: 45, laut: 0.08 },
      { von: 720, bis: 980, ms: 120, laut: 0.07 },
    ],
  },
  HAPPY: {
    ms: 540,
    welle: "triangle",
    toene: [
      { von: 523, ms: 105, pause: 20 },
      { von: 659, ms: 105, pause: 20 },
      { von: 784, ms: 105, pause: 20 },
      { von: 1047, ms: 165, laut: 0.11 },
    ],
  },
  HELLO: {
    ms: 460,
    welle: "sine",
    toene: [
      { von: 440, ms: 170, pause: 45, laut: 0.1 },
      { von: 660, ms: 245, laut: 0.1 },
    ],
  },
  SAD: {
    ms: 770,
    welle: "sine",
    toene: [
      { von: 523, bis: 392, ms: 270, pause: 30, laut: 0.09 },
      { von: 392, bis: 262, ms: 470, laut: 0.08 },
    ],
  },
  SILLY: {
    ms: 625,
    welle: "square",
    toene: [
      { von: 330, bis: 880, ms: 120, pause: 25, laut: 0.08 },
      { von: 880, bis: 390, ms: 125, pause: 25, laut: 0.08 },
      { von: 390, bis: 1120, ms: 150, pause: 25, laut: 0.08 },
      { von: 1120, bis: 620, ms: 155, laut: 0.07 },
    ],
  },
  TWINKLE: {
    ms: 470,
    welle: "sine",
    toene: [
      { von: 1568, ms: 65, pause: 45, laut: 0.08 },
      { von: 2093, ms: 70, pause: 45, laut: 0.07 },
      { von: 2637, ms: 75, pause: 55, laut: 0.07 },
      { von: 3136, ms: 115, laut: 0.06 },
    ],
  },
  YAWN: {
    ms: 900,
    welle: "sawtooth",
    toene: [{ von: 310, bis: 115, ms: 900, laut: 0.065 }],
  },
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
  private filter: BiquadFilterNode | null = null;
  private effekte = new Map<AudioScheduledSourceNode, GainNode>();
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
      this.filter = filter;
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

  /** Spielt eine aus mehreren kurzen Tönen bestehende Klanggeste. */
  geraeusch(klang: Geraeusch): void {
    if (this.stumm) return;
    this.wecken();
    if (!this.ctx || !this.filter) return;

    this.stoppeEffekte();
    let start = this.ctx.currentTime + 0.01;
    for (const ton of klang.toene) {
      const ende = start + ton.ms / 1000;
      const ausblendenAb = Math.max(start + 0.012, ende - 0.025);
      const oszillator = this.ctx.createOscillator();
      const lautstaerke = this.ctx.createGain();
      const zielLautstaerke = ton.laut ?? 0.1;

      oszillator.type = klang.welle;
      oszillator.frequency.setValueAtTime(ton.von, start);
      if (ton.bis) {
        oszillator.frequency.exponentialRampToValueAtTime(
          Math.max(20, ton.bis),
          ende,
        );
      }
      lautstaerke.gain.setValueAtTime(0.0001, start);
      lautstaerke.gain.exponentialRampToValueAtTime(
        zielLautstaerke,
        start + 0.012,
      );
      lautstaerke.gain.setValueAtTime(zielLautstaerke, ausblendenAb);
      lautstaerke.gain.exponentialRampToValueAtTime(0.0001, ende);

      oszillator.connect(lautstaerke);
      lautstaerke.connect(this.filter);
      this.effekte.set(oszillator, lautstaerke);
      oszillator.onended = () => this.effekte.delete(oszillator);
      oszillator.start(start);
      oszillator.stop(ende + 0.01);
      start = ende + (ton.pause ?? 0) / 1000;
    }
  }

  private stoppeEffekte(): void {
    if (!this.ctx) return;
    const jetzt = this.ctx.currentTime;
    for (const [quelle, lautstaerke] of this.effekte) {
      lautstaerke.gain.cancelScheduledValues(jetzt);
      lautstaerke.gain.setValueAtTime(lautstaerke.gain.value, jetzt);
      lautstaerke.gain.linearRampToValueAtTime(0.0001, jetzt + 0.012);
      try {
        quelle.stop(jetzt + 0.015);
      } catch {
        // Die Quelle ist bereits ausgelaufen.
      }
    }
  }

  aus(): void {
    if (!this.ctx || !this.lautstaerke) return;
    const jetzt = this.ctx.currentTime;
    this.lautstaerke.gain.cancelScheduledValues(jetzt);
    this.lautstaerke.gain.setValueAtTime(this.lautstaerke.gain.value, jetzt);
    this.lautstaerke.gain.linearRampToValueAtTime(0, jetzt + 0.012);
    this.stoppeEffekte();
  }
}
