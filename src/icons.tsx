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
