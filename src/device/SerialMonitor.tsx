// Serielle Ausgabe des Boards. Hier landen print()-Ausgaben und — wichtiger —
// die Fehlermeldungen von MicroPython. Ohne dieses Fenster sieht ein Kind
// einen Absturz nur als unlesbares Gekrissel über die LED-Matrix laufen.
import { useEffect, useRef } from "react";

interface Props {
  ausgabe: string;
  verbunden: boolean;
  nichtVerfuegbar: boolean;
  onLeeren: () => void;
}

export function SerialMonitor({
  ausgabe,
  verbunden,
  nichtVerfuegbar,
  onLeeren,
}: Props) {
  const boxRef = useRef<HTMLPreElement>(null);
  const amEndeRef = useRef(true);

  // Mitlaufen, solange der Nutzer unten steht. Hat er hochgescrollt, um etwas
  // zu lesen, soll ihm die Ansicht nicht unter den Augen wegspringen.
  useEffect(() => {
    const box = boxRef.current;
    if (box && amEndeRef.current) box.scrollTop = box.scrollHeight;
  }, [ausgabe]);

  function beiScroll() {
    const box = boxRef.current;
    if (!box) return;
    amEndeRef.current =
      box.scrollHeight - box.scrollTop - box.clientHeight < 24;
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Ausgabe vom Board</h2>
        <button className="text-btn" onClick={onLeeren} disabled={!ausgabe}>
          Leeren
        </button>
      </div>
      <pre className="serial-out" ref={boxRef} onScroll={beiScroll}>
        {ausgabe ||
          (nichtVerfuegbar
            ? "Dieses Board lässt sich nicht mitlesen — die Übertragung funktioniert trotzdem."
            : verbunden
              ? "Verbunden. Hier erscheint, was dein Programm mit print() ausgibt — und Fehlermeldungen."
              : "Noch nicht verbunden.")}
      </pre>
    </section>
  );
}
