// Das Bild des Calliope mini 3.
//
// Selbst gezeichnet, aber nach den Maßen des echten Boards: sechszackiger
// Stern, dunkle Platine, sechs goldene Ringpads (−, +, 0, 1, 2, 3), die
// 5x5-Matrix in der Mitte, links und rechts davon die Taster A und B,
// darunter die drei bunten LEDs, dazu Lautsprecher, Mikrofon, USB-C, die
// Stiftleiste und die beiden Motorklemmen.
//
// Anklickbar sind: Taster A und B, die vier Ringpads 0 bis 3 und der
// Schriftzug — er steht hier für den Logo-Taster, der beim mini 3 auf der
// Rückseite sitzt.

import { memo, type KeyboardEvent, type PointerEvent } from "react";

import type { Maschine } from "./machine";

/** Punkt auf dem Board: Winkel in Grad wie in der Mathematik, y zeigt nach oben. */
function punkt(winkel: number, radius: number): [number, number] {
  const rad = (winkel * Math.PI) / 180;
  return [radius * Math.cos(rad), -radius * Math.sin(rad)];
}

/** Wie weit die Spitzen der Platine reichen. */
const R_SPITZE = 121;
/** Wie weit die Platine in den Tälern zwischen zwei Spitzen zurückweicht. */
const R_TAL = 94;
/** Abstand der sechs Ringpads von der Mitte; sie ragen etwas über den Rand. */
const R_PAD = 116;
const PAD_RUND = 14;

/**
 * Der Umriss der Platine.
 *
 * Die Kurve ist am offiziellen Bild des mini 3 ausgemessen: Von der Spitze
 * bis zum Tal sind es 30 Grad, und der Radius fällt dabei nicht gleichmäßig,
 * sondern erst steil und dann flach — daraus werden die runden Zacken mit
 * den weiten Tälern dazwischen. Die Potenz 2,46 bildet genau diesen Verlauf
 * nach (Abweichung unter zwei Prozent).
 */
const UMRISS = (() => {
  const punkte: string[] = [];
  for (let grad = 0; grad < 360; grad++) {
    // Winkelabstand zum nächsten Tal; Zacken sitzen alle 60 Grad, die
    // Täler genau dazwischen. Die letzten sechs Grad vor der Spitze ist
    // die Zacke rund — dort bleibt der Radius stehen.
    const zumTal = Math.abs((((grad % 60) + 60) % 60) - 30);
    const anteil = Math.min(1, Math.pow(zumTal / 24, 2.46));
    const [x, y] = punkt(grad, R_TAL + (R_SPITZE - R_TAL) * anteil);
    punkte.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return `M${punkte.join("L")}Z`;
})();

/** Die sechs Ecken: Winkel, Beschriftung und — bei 0 bis 3 — die Pinnummer. */
const PADS: { winkel: number; text: string; pin?: number }[] = [
  { winkel: 0, text: "3", pin: 3 },
  { winkel: 60, text: "+" },
  { winkel: 120, text: "−" },
  { winkel: 180, text: "0", pin: 0 },
  { winkel: 240, text: "1", pin: 1 },
  { winkel: 300, text: "2", pin: 2 },
];

// Am offiziellen Bild ausgemessen: Die Matrix sitzt etwas oberhalb der
// Mitte, die Leuchtpunkte stehen enger nebeneinander als untereinander.
const MATRIX_X = 11.5;
const MATRIX_Y = 13.5;
const MATRIX_MITTE_Y = -16;

interface Props {
  m: Maschine;
  /** Ändert sich nur, wenn die Maschine einen neuen sichtbaren Stand meldet. */
  version: number;
  servoBoardAktiv: boolean;
}

/** Ein Steckverbinder am Rand — Grove links und rechts, Batterie unten rechts. */
function Buchse({
  x,
  y,
  drehung,
  beschriftung,
  belegt = false,
}: {
  x: number;
  y: number;
  drehung: number;
  beschriftung?: string;
  belegt?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${drehung})`}>
      {beschriftung && <title>{beschriftung}</title>}
      {belegt && <rect x="-13" y="-8" width="26" height="16" rx="4" fill="#78b98a" opacity="0.35" />}
      <rect x="-11" y="-6" width="22" height="12" rx="2" fill="#e6ddc5" />
      <rect x="-8" y="-3.5" width="16" height="7" rx="1" fill="#b3a883" />
    </g>
  );
}

function BoardAnsicht({ m, servoBoardAktiv }: Props) {
  // Beim Loslassen außerhalb des Elements darf der Taster nicht hängen
  // bleiben — darum reagiert auch onPointerLeave.
  function halten(
    an: (gedrueckt: boolean) => void,
    beschriftung: string,
  ): Record<string, unknown> {
    return {
      onPointerDown: (e: PointerEvent) => {
        e.preventDefault();
        an(true);
      },
      onPointerUp: () => an(false),
      onPointerLeave: () => an(false),
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key !== " " && e.key !== "Enter") return;
        // Ohne das scrollt die Leertaste die Seite weg, während man drückt.
        e.preventDefault();
        an(true);
      },
      onKeyUp: () => an(false),
      tabIndex: 0,
      role: "button",
      "aria-label": beschriftung,
      className: "board-taste",
    };
  }

  return (
    <svg
      className="board"
      viewBox="-134 -134 268 268"
      // „img“ würde die Tasten darin für Screenreader verstecken (Kinder einer Grafik sind
      // nicht bedienbar); eine Gruppe lässt sie als Schaltflächen sichtbar.
      role="group"
      aria-label="Calliope mini 3"
    >
      <defs>
        <radialGradient id="platine" cx="36%" cy="26%" r="88%">
          <stop offset="0%" stopColor="#34373e" />
          <stop offset="100%" stopColor="#181a1e" />
        </radialGradient>
        <filter id="leuchten" x="-150%" y="-150%" width="400%" height="400%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <filter id="leuchten-gross" x="-160%" y="-160%" width="420%" height="420%">
          <feGaussianBlur stdDeviation="5.5" />
        </filter>
      </defs>

      <path d={UMRISS} fill="url(#platine)" stroke="#0d0e11" strokeWidth="1.5" />

      {/* Die sechs Ringpads */}
      {PADS.map(({ winkel, text, pin }) => {
        const [px, py] = punkt(winkel, R_PAD);
        const beruehrt = pin !== undefined && m.pins[pin].beruehrt;
        const handler =
          pin !== undefined
            ? halten((an) => m.padBeruehren(pin, an), `Pin ${pin} berühren`)
            : {};
        return (
          <g key={text} {...handler}>
            {beruehrt && (
              <circle
                cx={px}
                cy={py}
                r={PAD_RUND + 5}
                fill="#ffe27a"
                opacity="0.45"
                filter="url(#leuchten)"
              />
            )}
            <circle
              cx={px}
              cy={py}
              r={PAD_RUND}
              fill={beruehrt ? "#ffdc63" : "#e8bb31"}
              stroke="#b5891a"
              strokeWidth="1"
            />
            <circle cx={px} cy={py} r="6.5" fill="#16181c" />
            {pin === undefined ? (
              // Plus und Minus als Striche statt als Schriftzeichen: Beide
              // liegen in der Schrift auf der Mathematik-Achse und säßen als
              // Text sichtbar zu hoch im Pad. Als Form sitzen sie mittig.
              <g fill="#cfcabb">
                <rect x={px - 4} y={py - 0.9} width="8" height="1.8" rx="0.9" />
                {text === "+" && (
                  <rect x={px - 0.9} y={py - 4} width="1.8" height="8" rx="0.9" />
                )}
              </g>
            ) : (
              <text
                x={px}
                y={py + 0.5}
                className="board-pad-text"
                textAnchor="middle"
                dominantBaseline="central"
              >
                {text}
              </text>
            )}
          </g>
        );
      })}

      {/* USB-C im oberen Tal */}
      <rect x="-15.5" y="-93" width="31" height="11" rx="5" fill="#b9bec7" />
      <rect x="-12" y="-90.5" width="24" height="6" rx="3" fill="#70767f" />

      {/* Grove A0 und A1 sind nicht austauschbar. */}
      <Buchse
        x={-66}
        y={-52}
        drehung={-58}
        beschriftung="Grove A0, links: I²C (SCD40)"
        belegt={m.groveA0 !== null}
      />
      <Buchse
        x={66}
        y={-52}
        drehung={58}
        beschriftung="Grove A1, rechts: analog/PWM (Bodenfeuchte oder Ultraschall)"
        belegt={m.groveA1 !== null}
      />
      <Buchse x={72} y={30} drehung={-62} />
      <text x="-48" y="-64" className="board-buchse-text" textAnchor="middle">
        A0
      </text>
      <text x="48" y="-64" className="board-buchse-text" textAnchor="middle">
        A1
      </text>

      {/* Die 5x5-Matrix */}
      {m.matrix.map((zeile, y) =>
        zeile.map((helligkeit, x) => {
          const cx = (x - 2) * MATRIX_X;
          const cy = MATRIX_MITTE_Y + (y - 2) * MATRIX_Y;
          const an = m.anzeigeAn && helligkeit > 0;
          const staerke = 0.35 + 0.65 * (helligkeit / 9);
          return (
            <g key={`${x}-${y}`}>
              {an && (
                <rect
                  x={cx - 3.6}
                  y={cy - 5.8}
                  width="7.2"
                  height="11.6"
                  rx="3"
                  fill="#ffa62b"
                  opacity={0.6 * staerke}
                  filter="url(#leuchten)"
                />
              )}
              <rect
                x={cx - 2.2}
                y={cy - 4.4}
                width="4.4"
                height="8.8"
                rx="2"
                fill={an ? "#ffc768" : "#7d6238"}
                opacity={an ? staerke : 1}
              />
            </g>
          );
        }),
      )}

      {/* Tasten A und B — außen die Taste, innen das weiße Plättchen mit
          dem Buchstaben; beides zusammen ist eine Schaltfläche. */}
      {(["a", "b"] as const).map((welche) => {
        const seite = welche === "a" ? -1 : 1;
        const cx = 83 * seite;
        const cy = -17;
        const px = 61 * seite;
        const gedrueckt = m.taster[welche];
        return (
          <g
            key={welche}
            {...halten(
              (an) => m.tasterDruecken(welche, an),
              `Taste ${welche.toUpperCase()}`,
            )}
          >
            <rect
              x={cx - 12}
              y={cy - 12}
              width="24"
              height="24"
              rx="5"
              fill="#2b2e35"
              stroke="#101216"
            />
            <circle
              cx={cx}
              cy={cy}
              r={gedrueckt ? 8 : 9}
              fill={welche === "a" ? "#4a9fd8" : "#d75248"}
              stroke={gedrueckt ? "#fff2cf" : "#191b20"}
              strokeWidth={gedrueckt ? 2.5 : 1.2}
            />
            <circle
              cx={px}
              cy={-16}
              r="11"
              fill={gedrueckt ? "#ffe9b8" : "#f4f1e6"}
              stroke="#c9c3b0"
              strokeWidth="0.8"
            />
            <text
              x={px}
              y={-16}
              className="board-taster-text"
              textAnchor="middle"
              dominantBaseline="central"
            >
              {welche.toUpperCase()}
            </text>
          </g>
        );
      })}

      {/* A+B: Der Calliope hat dafür keinen eigenen Knopf, man drückt beide zugleich. Im Bild liegt er als kleine
          Schaltfläche über der Matrix. Das durchsichtige Rechteck macht die Trefferfläche so groß wie die der Tasten A und B
          (WCAG 2.2: mindestens 24 Pixel), ohne die Matrix darunter oder den USB-Anschluss darüber zu berühren. */}
      <g {...halten((an) => m.beideTasterDruecken(an), "Tasten A+B zusammen")}>
        <rect x="-24" y="-79" width="48" height="27" rx="7.5" fill="transparent" />
        <rect
          x="-19"
          y="-71"
          width="38"
          height="15"
          rx="7.5"
          fill={m.taster.a && m.taster.b ? "#ffe9b8" : "#f4f1e6"}
          stroke="#c9c3b0"
          strokeWidth="0.8"
        />
        <text x="0" y="-63.5" className="board-taster-text" textAnchor="middle" dominantBaseline="central">
          A+B
        </text>
      </g>

      {/* Die drei bunten LEDs */}
      {[0, 1, 2].map((i) => {
        const cx = (i - 1) * 14;
        const farbe = m.rgb[i];
        return (
          <g key={i}>
            {farbe && (
              <circle
                cx={cx}
                cy="30"
                r="13"
                fill={farbe}
                opacity="0.7"
                filter="url(#leuchten-gross)"
              />
            )}
            <rect
              x={cx - 4.5}
              y="25.5"
              width="9"
              height="9"
              rx="2.5"
              fill={farbe ?? "#e9e5d9"}
              stroke="#a9a496"
              strokeWidth="0.8"
            />
          </g>
        );
      })}

      {/* Stiftleiste */}
      <rect x="-57" y="47" width="117" height="18" rx="2" fill="#0c0d10" />
      {[50, 58].map((y) =>
        Array.from({ length: 20 }, (_, i) => (
          <rect
            key={`${y}-${i}`}
            x={-53 + i * 5.7}
            y={y}
            width="2.6"
            height="5"
            rx="0.6"
            fill="#d8b23f"
          />
        )),
      )}

      {/* Die beiden Motorklemmen, am unteren Rand */}
      {[0, 1].map((i) => {
        const cx = i === 0 ? -25 : 25;
        const motor = m.motoren[i];
        const laeuft = motor.tempo > 0;
        return (
          <g key={i}>
            <rect x={cx - 9} y="78" width="18" height="17" rx="2.5" fill="#15171b" />
            <rect x={cx - 6.5} y="81" width="4.5" height="11" rx="1" fill="#e7b93a" />
            <rect x={cx + 2} y="81" width="4.5" height="11" rx="1" fill="#e7b93a" />
            {laeuft && (
              <>
                <g
                  className="motor-dreht"
                  style={{
                    transformOrigin: `${cx}px 86.5px`,
                    animationDirection: motor.richtung ? "reverse" : "normal",
                    animationDuration: `${Math.max(0.25, 1.6 - motor.tempo / 80)}s`,
                  }}
                >
                  <circle
                    cx={cx}
                    cy="86.5"
                    r="13"
                    fill="none"
                    stroke="#7ee0a1"
                    strokeWidth="2.5"
                    strokeDasharray="11 9"
                  />
                </g>
                <text
                  x={cx}
                  y="104"
                  className="board-mini-text"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {motor.tempo}
                </text>
              </>
            )}
          </g>
        );
      })}

      {servoBoardAktiv && (
        <g aria-label="Angestecktes ServoBoard mit vier Servo-Anschlüssen">
          {/* Das Zusatzboard sitzt hinter der Pinleiste; im Simulator ragt es
              unten heraus, damit seine vier Anschlüsse gut ablesbar bleiben. */}
          <rect x="-69" y="62" width="138" height="70" rx="7" fill="#dd5b31" stroke="#a63d21" strokeWidth="1.5" />
          <text x="0" y="72" className="board-servo-title" textAnchor="middle">SERVOBOARD</text>
          {[15, 14, 9, 8].map((port, i) => {
            const servo = m.servos[i];
            const x = -48 + i * 32;
            const dreht = servo.art === "drehen" && servo.tempo > 0;
            return (
              <g key={port}>
                <rect x={x - 12} y="78" width="24" height="35" rx="3" fill="#25272b" />
                <circle cx={x} cy="91" r="8" fill="#ece7d8" stroke="#a8a18e" strokeWidth="1" />
                {servo.art === "winkel" ? (
                  <g transform={`translate(${x} 91) rotate(${servo.winkel - 90})`}>
                    <path d="M0 5 L0 -6 L3 -2 L0 -9 L-3 -2 L0 -6" fill="#4b6472" />
                  </g>
                ) : (
                  <g
                    className={dreht ? "servo-dreht" : undefined}
                    style={{
                      transformOrigin: `${x}px 91px`,
                      animationDirection: servo.richtung < 0 ? "reverse" : "normal",
                      animationDuration: `${Math.max(0.25, 1.6 - servo.tempo / 80)}s`,
                    }}
                  >
                    <path d="M-5 1 A6 6 0 0 1 4 -4" fill="none" stroke="#4b6472" strokeWidth="1.8" />
                    <path d="M3 -6 L6 -4 L2 -2" fill="none" stroke="#4b6472" strokeWidth="1.8" />
                  </g>
                )}
                <text x={x} y="106" className="board-servo-port" textAnchor="middle">C{port}</text>
              </g>
            );
          })}
          <text x="0" y="124" className="board-servo-note" textAnchor="middle">M0 · M1</text>
        </g>
      )}

      {/* Schriftzug, zweizeilig wie auf der Platine — hier zugleich der
          Logo-Taste. Beim mini 3 sitzt sie auf der Rückseite. */}
      <g
        transform="translate(-66 24) rotate(-58)"
        // Der Name enthält den sichtbaren Schriftzug („Beschriftung im Namen“, WCAG 2.5.3).
        {...halten((an) => m.logoBeruehren(an), "Calliope mini Logo berühren")}
      >
        <rect
          x="-17"
          y="-12"
          width="34"
          height="24"
          rx="4"
          fill={m.logoBeruehrt ? "#4c515b" : "transparent"}
        />
        {/* Ein Text mit zwei Zeilen statt zwei Texten: Nur so liest man den Schriftzug als
            „CALLIOPE mini“ mit Leerzeichen, wie ihn der Name der Schaltfläche enthält. */}
        <text className="board-logo-klein" textAnchor="middle" dominantBaseline="central">
          <tspan x="0" y="-5" dominantBaseline="central">
            CALLIOPE
          </tspan>{" "}
          <tspan x="0" y="5" className="board-logo-text" dominantBaseline="central">
            mini
          </tspan>
        </text>
      </g>
    </svg>
  );
}

// Programmtext, Dialoge oder Projektname können den Simulator neu rendern,
// ohne dass sich am Board etwas geändert hat. Das große SVG bleibt dann
// unangetastet; bei einer neuen Maschinen-Version wird es normal aktualisiert.
export const Board = memo(BoardAnsicht);
