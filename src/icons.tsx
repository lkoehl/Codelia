// Kleine, einfarbige SVG-Symbole für Knöpfe und Statusanzeigen.
// Sie färben sich über currentColor in der Farbe ihres Umfelds und passen
// sich damit von selbst an helle wie dunkle Untergründe an.

interface IconProps {
  className?: string;
}

function Svg({ className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 5.5v13l10-6.5z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function StoppIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="7.5" y="7.5" width="9" height="9" rx="1.5" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function TonAnIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" stroke="none" />
      <path d="M15 9.3a3.9 3.9 0 0 1 0 5.4" />
      <path d="M17.4 7a6.8 6.8 0 0 1 0 10" />
    </Svg>
  );
}

export function TonAusIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" stroke="none" />
      <path d="m15.5 9.8 5 5" />
      <path d="m20.5 9.8-5 5" />
    </Svg>
  );
}

export function NotenIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9.5 18.2V6.8l9-1.8v11.2" />
      <circle cx="7" cy="18.2" r="2.5" />
      <circle cx="16" cy="16.2" r="2.5" />
    </Svg>
  );
}

export function HakenIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m5.5 12.8 4.2 4.2L18.5 7.8" />
    </Svg>
  );
}

export function WarnIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4.6 21 19.2H3z" />
      <path d="M12 10v4" />
      <circle cx="12" cy="16.6" r="0.6" fill="currentColor" />
    </Svg>
  );
}

export function SchliessenIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m6 6 12 12" />
      <path d="m18 6-12 12" />
    </Svg>
  );
}

export function BluetoothIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 2.5v19l6-5.5-12-8M12 2.5l6 5.5-12 8" />
    </Svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5v11m-4-4 4 4 4-4M4.5 16.5v3h15v-3" />
    </Svg>
  );
}

export function InfoSymbol(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5" />
      <circle cx="12" cy="7.8" r="0.6" fill="currentColor" />
    </Svg>
  );
}

export function UsbIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3v14" />
      <circle cx="12" cy="19" r="2" />
      <path d="M12 9l-4 3v3M12 11l4-2v3" />
      <rect x="6.5" y="15" width="3" height="3" rx="0.5" />
      <path d="M16 12h0.01" />
    </Svg>
  );
}

export function PfeilHochIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </Svg>
  );
}

export function SpeichernIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 4h11l3 3v13H5z" />
      <path d="M8 4v5h7V4M8 20v-6h8v6" />
    </Svg>
  );
}

export function BeamerIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="5" width="18" height="12" rx="1.5" />
      <path d="M8 21h8M12 17v4" />
    </Svg>
  );
}

export function OrdnerIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z" />
    </Svg>
  );
}

/**
 * Der Umriss des Calliope mini 3 für das Simulator-Symbol: dieselbe Kurve wie
 * die Platine im Simulator (Board.tsx), nur mit tieferen Tälern. Im Original-
 * verhältnis sieht der Stern bei 20 Pixeln wie ein Zahnrad aus.
 */
const CALLIOPE_UMRISS = (() => {
  const punkte: string[] = [];
  for (let grad = 0; grad < 360; grad += 3) {
    const zumTal = Math.abs((((grad % 60) + 60) % 60) - 30);
    const anteil = Math.min(1, Math.pow(zumTal / 24, 2.46));
    const radius = 11.2 * (0.68 + 0.32 * anteil);
    const rad = (grad * Math.PI) / 180;
    punkte.push(`${(12 + radius * Math.cos(rad)).toFixed(2)} ${(12 - radius * Math.sin(rad)).toFixed(2)}`);
  }
  return `M${punkte.join("L")}Z`;
})();

const CALLIOPE_PUNKTE = [-1, 0, 1].flatMap((zeile) => [-1, 0, 1].map((spalte) => [12 + spalte * 2.7, 12 + zeile * 2.7]));

export function CalliopeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d={CALLIOPE_UMRISS} strokeWidth="1.8" />
      {CALLIOPE_PUNKTE.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.05" fill="currentColor" stroke="none" />
      ))}
    </Svg>
  );
}
