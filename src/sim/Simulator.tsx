// Die Simulator-Tafel: Board, Start/Stopp und die Regler für alles, was
// am echten Gerät die Wirklichkeit liefert.

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Board } from "./Board";
import {
  NotenIcon,
  PlayIcon,
  StoppIcon,
  TonAnIcon,
  TonAusIcon,
} from "../icons";
import {
  Maschine,
  SimGestoppt,
  type Tempo,
  type GroveA0Sensor,
  type GroveA1Sensor,
} from "./machine";
import { Funknetz, type FunkEmpfaenger } from "./radio";
import { fehlertext, fuehreAus } from "./runner";
import type { SimulatorEingaben } from "./inputs";
import type { VariablenAnzeige } from "./values";
import { InfoIcon } from "../ui/InfoIcon";

interface Props {
  /** Das erzeugte JavaScript; null, wenn der Generator gerade scheitert. */
  code: string | null;
  /** Hat das Programm überhaupt Blöcke am Startblock? */
  leer: boolean;
  eingaben: SimulatorEingaben;
  /** Ist der Simulator gerade nicht zu sehen, hält er an (kein Ton im Hintergrund). */
  pausiert?: boolean;
  /** Der Block, der gerade läuft (in „Langsam“ und „Schritt“), oder der, an dem es einen Fehler gab. */
  onBlock?: (id: string | null, fehler?: boolean) => void;
  /**
   * Im Tempo „Schritt für Schritt“, solange das Programm läuft: wartet es auf „Weiter“, und wie geht es weiter?
   * Sonst null. Auf schmalen Bildschirmen steht der Knopf auch im Editor-Reiter, wo man dem markierten Block folgt.
   */
  onSchritt?: (schritt: { wartet: boolean; weiter: () => void } | null) => void;
}

type Lage = { x: number; y: number };

export const Simulator = memo(function Simulator({ code, leer, eingaben, pausiert = false, onBlock, onSchritt }: Props) {
  const funknetz = useMemo(() => new Funknetz(), []);
  const maschine = useMemo(() => new Maschine(funknetz), [funknetz]);
  const maschinenVersion = useSyncExternalStore(
    maschine.abonniere,
    maschine.standAbfragen,
  );

  // Nicht „läuft ja/nein", sondern eine Laufnummer: Ein erneutes Start
  // ergibt immer einen neuen Wert und damit sicher einen neuen Lauf.
  const [lauf, setLauf] = useState(0);
  const [fehler, setFehler] = useState<string | null>(null);
  const [durchgelaufen, setDurchgelaufen] = useState(false);
  const [stumm, setStumm] = useState(false);
  const [lage, setLage] = useState<Lage>({ x: 0, y: 0 });
  const protokollRef = useRef<HTMLPreElement>(null);

  // Tempo und Hervorhebung des laufenden Blocks
  const [tempo, setTempo] = useState<Tempo>("normal");
  useEffect(() => { maschine.setzeTempo(tempo); }, [tempo, maschine]);

  // Ist der Simulator nicht zu sehen, ruht er: Der Lauf ist beendet, und eine Änderung der Blöcke
  // startet ihn nicht heimlich neu. Ausnahme „Langsam“ und „Schritt“: Dort schaut man im Editor
  // auf den markierten Block und erwartet, dass es dort weitergeht.
  const ruht = pausiert && (tempo === "normal" || tempo === "schnell");
  useEffect(() => {
    if (!ruht) return;
    maschine.anhalten();
    setLauf(0);
  }, [ruht, maschine]);
  const onBlockRef = useRef(onBlock);
  onBlockRef.current = onBlock;
  const onSchrittRef = useRef(onSchritt);
  onSchrittRef.current = onSchritt;
  const schrittAktiv = tempo === "schritt" && maschine.laeuft;
  const schrittWartet = schrittAktiv && maschine.wartetAufSchritt;
  useEffect(() => {
    onSchrittRef.current?.(schrittAktiv ? { wartet: schrittWartet, weiter: () => maschine.weiter() } : null);
  }, [schrittAktiv, schrittWartet, maschine]);
  useEffect(() => () => onSchrittRef.current?.(null), []);
  useEffect(() => {
    maschine.beobachteBloecke((id) => onBlockRef.current?.(id));
    return () => maschine.beobachteBloecke(null);
  }, [maschine]);
  const [variablen, setVariablen] = useState<VariablenAnzeige[]>([]);
  // Die Werte ändern sich im laufenden Programm ohne Ereignis; ein kurzer Takt reicht zum Mitlesen.
  useEffect(() => {
    const lies = () => setVariablen((alt) => {
      const neu = maschine.variablenStand();
      return JSON.stringify(neu) === JSON.stringify(alt) ? alt : neu;
    });
    lies();
    const takt = window.setInterval(lies, 250);
    return () => window.clearInterval(takt);
  }, [maschine]);
  const protokoll = maschine.protokoll;

  // Starten, neu starten und anhalten. Ändert sich das Programm, während es
  // läuft, startet der Simulator es von vorn — wie ein frisch
  // aufgespieltes Programm auf dem Board.
  useEffect(() => {
    if (lauf === 0) return;
    if (code === null) {
      setFehler("Aus diesen Blöcken lässt sich gerade kein Programm bauen.");
      setLauf(0);
      return;
    }
    let lebt = true;
    // Nach einem Fehler läuft nichts mehr (lauf wird 0, dieser Effekt räumt auf): Der Fehlerblock soll dabei markiert bleiben.
    let fehlerGezeigt = false;
    setFehler(null);
    setDurchgelaufen(false);
    maschine.zuruecksetzen();
    onBlockRef.current?.(null);
    fuehreAus(maschine, code)
      .then(() => {
        if (!lebt) return;
        maschine.fertig();
        onBlockRef.current?.(null);
        setDurchgelaufen(true);
        setLauf(0);
      })
      .catch((ausnahme) => {
        if (!lebt || ausnahme instanceof SimGestoppt) return;
        maschine.fertig();
        // Der Block, an dem es schiefging, bleibt markiert.
        fehlerGezeigt = true;
        onBlockRef.current?.(maschine.aktiverBlock, true);
        setFehler(fehlertext(ausnahme));
        setLauf(0);
      });
    return () => {
      lebt = false;
      maschine.anhalten();
      if (!fehlerGezeigt) onBlockRef.current?.(null);
    };
  }, [lauf, code, maschine]);

  // Beim Verlassen der Seite nichts weiterlaufen lassen.
  useEffect(() => () => {
    maschine.anhalten();
    maschine.ausFunknetzEntfernen();
  }, [maschine]);

  // Debug-Zugriff wie beim Generator: So lässt sich der Simulator aus der
  // Browser-Konsole beobachten und automatisiert prüfen.
  useEffect(() => {
    const fenster = window as unknown as { __codelia?: Record<string, unknown> };
    fenster.__codelia = Object.assign(fenster.__codelia ?? {}, { maschine });
  }, [maschine]);

  useEffect(() => {
    maschine.lautsprecher.stumm = stumm;
    if (stumm) maschine.lautsprecher.aus();
  }, [stumm, maschine]);

  useEffect(() => {
    const feld = protokollRef.current;
    if (feld) feld.scrollTop = feld.scrollHeight;
  }, [protokoll]);

  // Entfernte Sensoren dürfen keine unsichtbare Anschlussauswahl hinterlassen.
  const hatScd40 = eingaben.co2 || eingaben.scdTemperatur || eingaben.luftfeuchte;
  useEffect(() => {
    if (!hatScd40 && maschine.groveA0) maschine.anschlussSetzen("a0", null);
    if ((maschine.groveA1 === "bodenfeuchte" && !eingaben.bodenfeuchte) ||
        (maschine.groveA1 === "ultraschall" && !eingaben.ultraschall)) {
      maschine.anschlussSetzen("a1", null);
    }
  }, [hatScd40, eingaben.bodenfeuchte, eingaben.ultraschall, maschine]);

  function lageTesten(z: number) {
    setLage({ x: 0, y: 0 });
    maschine.lageSetzen(0, 0, z);
  }

  function starten() {
    // Muss aus dem Klick heraus geschehen: Browser lassen Ton erst nach
    // einer Nutzeraktion zu.
    if (!stumm) maschine.lautsprecher.wecken();
    setLauf((nummer) => nummer + 1);
  }

  function lageAendern(achse: "x" | "y", wert: number) {
    const neu = { ...lage, [achse]: wert };
    setLage(neu);
    // Die Z-Achse ergibt sich aus den beiden anderen: Die Erdanziehung
    // verteilt sich auf drei Achsen, in Summe gut 1000.
    const rest = Math.max(0, 1024 * 1024 - neu.x * neu.x - neu.y * neu.y);
    maschine.lageSetzen(neu.x, neu.y, Math.round(Math.sqrt(rest)));
  }

  const hatSensoren = eingaben.neigungX || eingaben.neigungY || eingaben.licht ||
    eingaben.temperatur || eingaben.lautstaerke || eingaben.kompass || eingaben.pin ||
    hatScd40 || eingaben.bodenfeuchte || eingaben.ultraschall;

  const status = maschine.laeuft
    ? maschine.wartetAufSchritt ? "wartet auf „Weiter“" : "läuft"
    : fehler
      ? "gestoppt"
      : durchgelaufen
        ? "Programm zu Ende"
        : "bereit";

  return (
    <section className="panel sim-panel">
      <div className="panel-head">
        <h2>Simulator</h2>
        <div className="sim-kopf-knoepfe">
          {eingaben.ton && <button
            className="icon-btn icon-btn-klein"
            onClick={() => setStumm((s) => !s)}
            title={stumm ? "Ton einschalten" : "Ton ausschalten"}
            aria-label={stumm ? "Ton einschalten" : "Ton ausschalten"}
          >
            {stumm ? <TonAusIcon /> : <TonAnIcon />}
          </button>}
          {maschine.laeuft ? (
            <button className="btn-secondary btn-klein" onClick={() => setLauf(0)}>
              <StoppIcon className="btn-icon" /> Stopp
            </button>
          ) : (
            <button className="btn-primary btn-klein" onClick={starten} disabled={leer}>
              <PlayIcon className="btn-icon" /> Ausprobieren
            </button>
          )}
        </div>
      </div>

      <div className="sim-tempo">
        <div className="sim-tempo-kopf">
          <span className="sim-tempo-name">Tempo</span>
          <InfoIcon thema="Tempo">
            <p><strong>Text schnell</strong> lässt nur die Laufschrift schneller laufen; der Calliope selbst schafft das nicht.</p>
            <p><strong>Langsam</strong> zeigt jeden Block, während er läuft. <strong>Schritt für Schritt</strong> hält nach jedem Block an: Mit „Weiter“ geht es einen Block weiter.</p>
            <p>Bei einem Fehler bleibt der Block markiert, an dem es passiert ist.</p>
          </InfoIcon>
        </div>
        <div className="sim-tempo-wahl">
          <select
            value={tempo}
            onChange={(e) => {
              const neu = e.target.value as Tempo;
              setTempo(neu);
              // Im normalen Tempo gibt es keine Markierung mehr; die letzte soll nicht stehen bleiben.
              if (neu === "normal" || neu === "schnell") onBlockRef.current?.(null);
            }}
            aria-label="Tempo des Simulators"
          >
            <option value="normal">Normal</option>
            <option value="schnell">Text schnell</option>
            <option value="langsam">Langsam</option>
            <option value="schritt">Schritt für Schritt</option>
          </select>
          {tempo === "schritt" && maschine.laeuft && (
            // Der Knopf bleibt während des Laufs stehen und ist nur ausgegraut, solange ein Block arbeitet:
            // Würde er verschwinden, verlöre die Tastatur nach jedem Schritt den Fokus.
            <button
              className="btn-primary btn-klein"
              aria-disabled={!maschine.wartetAufSchritt}
              onClick={() => { if (maschine.wartetAufSchritt) maschine.weiter(); }}
            >
              Weiter
            </button>
          )}
        </div>
      </div>

      <Board m={maschine} version={maschinenVersion} servoBoardAktiv={eingaben.servoBoard} />

      {variablen.length > 0 && (
        <ul className="sim-variablen" aria-label="Variablen" title="Die aktuellen Werte deiner Variablen. „–“ heißt: noch nicht gesetzt.">
          {variablen.map((v) => (
            <li key={v.name}>
              <span className="sim-variable-name">{v.name}</span>
              <span className="sim-variable-typ">{v.typ}</span>
              <span className="sim-variable-wert">
                {v.farbe && <span className="sim-variable-farbe" style={{ background: v.farbe }} aria-hidden="true" />}
                {v.text}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="sim-status-zeile">
      <p className={`sim-status${fehler ? " sim-status-fehler" : ""}`} role="status">
        {fehler ??
          (leer
            ? "Häng ein paar Blöcke an „Beim Start“ — dann kannst du sie hier ausprobieren."
            : maschine.klang
              ? // Steht hier und nicht bei den Reglern: Dass eine Melodie im
                // Simulator nur angedeutet ist, muss man in dem Moment lesen
                // können, in dem sie spielt.
                <>
                  <NotenIcon className="sim-klang-icon" /> {maschine.klang}
                </>
              : status)}
      </p>
      <InfoIcon thema="Simulator" ausrichtung="rechts">
        <p>Tasten A und B (und A+B zusammen), die Ringpads und der Schriftzug auf dem Bild sind anklickbar.</p>
        <p>Ändern sich die Blöcke, startet das Programm von selbst neu.</p>
      </InfoIcon>
      </div>

      {(eingaben.schuetteln || eingaben.umdrehen || eingaben.freierFall) && (
        <div className="sim-knopfreihe">
          {eingaben.schuetteln && <button className="btn-secondary btn-klein" onClick={() => maschine.schuetteln()}>Schütteln</button>}
          {eingaben.umdrehen && <button className="btn-secondary btn-klein" onClick={() => lageTesten(maschine.beschleunigung.z < 0 ? 1024 : -1024)}>Umdrehen</button>}
          {eingaben.freierFall && <button className="btn-secondary btn-klein" onClick={() => lageTesten(0)}>Freien Fall testen</button>}
        </div>
      )}

      {hatSensoren && <div className="sim-regler">
        <h3 className="sim-regler-ueberschrift">Sensoren einstellen</h3>
        {eingaben.neigungX && <Regler
          name="Neigen links ↔ rechts"
          wert={lage.x}
          min={-1024}
          max={1024}
          anzeige={`${lage.x}`}
          onChange={(w) => lageAendern("x", w)}
        />}
        {eingaben.neigungY && <Regler
          name="Neigen vor ↔ zurück"
          wert={lage.y}
          min={-1024}
          max={1024}
          anzeige={`${lage.y}`}
          onChange={(w) => lageAendern("y", w)}
        />}
        {eingaben.licht && <>
          <Regler
          name="Umgebungslicht (%)"
          wert={maschine.licht}
          min={0}
          max={100}
          anzeige={`${Math.round(maschine.licht)} %`}
          onChange={(w) => maschine.reglerSetzen("licht", w)}
        />
          <p className="sim-licht-hinweis">Leuchtende Matrixpunkte dämpfen die gemessene Lichtstärke – wie beim echten Board.</p>
        </>}
        {eingaben.temperatur && <Regler
          name="Temperatur am Chip"
          wert={maschine.temperaturWert}
          min={-10}
          max={60}
          anzeige={`${Math.round(maschine.temperaturWert)} °C`}
          onChange={(w) => maschine.reglerSetzen("temperaturWert", w)}
        />}
        {eingaben.lautstaerke && <Regler
          name="Lautstärke (%)"
          wert={maschine.lautstaerke}
          min={0}
          max={100}
          anzeige={`${Math.round(maschine.lautstaerke)} %`}
          onChange={(w) => maschine.reglerSetzen("lautstaerke", w)}
        />}
        {eingaben.kompass && <Regler
          name="Kompassrichtung"
          wert={maschine.kompassWert}
          min={0}
          max={359}
          anzeige={`${Math.round(maschine.kompassWert)}°`}
          onChange={(w) => maschine.reglerSetzen("kompassWert", w)}
        />}
        {eingaben.pin && <Regler
          name="Pin-Eingang (analog)"
          wert={maschine.pinEingang}
          min={0}
          max={1023}
          anzeige={`${Math.round(maschine.pinEingang)}`}
          onChange={(w) => maschine.reglerSetzen("pinEingang", w)}
        />}
        {(hatScd40 || eingaben.bodenfeuchte || eingaben.ultraschall) && <fieldset className="sim-grove">
          <legend>Angesteckte Grove-Sensoren</legend>
          {hatScd40 && <SensorAnschluss
          name="A0"
          value={maschine.groveA0 ?? ""}
          onChange={(wert) => maschine.anschlussSetzen("a0", (wert || null) as GroveA0Sensor)}
          optionen={[["SCD40 (CO₂, Temperatur, Luftfeuchte)", "scd40"]]}
        />}
          {(eingaben.bodenfeuchte || eingaben.ultraschall) && <SensorAnschluss name="A1" value={maschine.groveA1 ?? ""} onChange={(wert) => maschine.anschlussSetzen("a1", (wert || null) as GroveA1Sensor)} optionen={[
            ...(eingaben.bodenfeuchte ? [["Bodenfeuchtesensor", "bodenfeuchte"] as [string, string]] : []),
            ...(eingaben.ultraschall ? [["Ultraschallsensor", "ultraschall"] as [string, string]] : []),
          ]} />}
        </fieldset>}
        {maschine.groveA0 === "scd40" && <>
          {eingaben.co2 && <Regler
          name="SCD40 · CO₂"
          wert={maschine.scd40Co2}
          min={400}
          max={3000}
          anzeige={`${Math.round(maschine.scd40Co2)} ppm`}
          onChange={(w) => maschine.reglerSetzen("scd40Co2", w)}
        />}
          {eingaben.scdTemperatur && <Regler
          name="SCD40 · Temperatur"
          wert={maschine.scd40Temperatur}
          min={-10}
          max={60}
          anzeige={`${maschine.scd40Temperatur.toFixed(1)} °C`}
          onChange={(w) => maschine.reglerSetzen("scd40Temperatur", w)}
        />}
          {eingaben.luftfeuchte && <Regler
          name="SCD40 · Luftfeuchtigkeit"
          wert={maschine.scd40Luftfeuchtigkeit}
          min={0}
          max={100}
          anzeige={`${Math.round(maschine.scd40Luftfeuchtigkeit)} %`}
          onChange={(w) => maschine.reglerSetzen("scd40Luftfeuchtigkeit", w)}
        />}
        </>}
        {eingaben.bodenfeuchte && maschine.groveA1 === "bodenfeuchte" && <Regler
          name="Bodenfeuchte · analog"
          wert={maschine.bodenfeuchteWert}
          min={0}
          max={1023}
          anzeige={`${Math.round(maschine.bodenfeuchteWert)}`}
          onChange={(w) => maschine.reglerSetzen("bodenfeuchteWert", w)}
        />}
        {eingaben.ultraschall && maschine.groveA1 === "ultraschall" && <Regler
          name="Ultraschall · Abstand"
          wert={maschine.ultraschallAbstandWert}
          min={2}
          max={350}
          anzeige={`${Math.round(maschine.ultraschallAbstandWert)} cm`}
          onChange={(w) => maschine.reglerSetzen("ultraschallAbstandWert", w)}
        />}
      </div>}
      {eingaben.funk && <FunkTestpartner funknetz={funknetz} />}

      {protokoll.length > 0 && (
        <pre className="serial-out sim-protokoll" ref={protokollRef}>
          {protokoll.join("\n")}
        </pre>
      )}
    </section>
  );
});

interface SensorAnschlussProps {
  name: string;
  value: string;
  optionen: [string, string][];
  onChange: (wert: string) => void;
}

function FunkTestpartner({ funknetz }: { funknetz: Funknetz }) {
  const [gruppe, setGruppe] = useState(0);
  const [nachricht, setNachricht] = useState("Hallo vom zweiten Calliope!");
  const [letzteAntwort, setLetzteAntwort] = useState<string | null>(null);
  const gruppeRef = useRef(0);
  const partnerRef = useRef<FunkEmpfaenger | null>(null);
  if (!partnerRef.current) {
    partnerRef.current = {
      funkEmpfangen: (empfangeneGruppe, empfangeneNachricht) => {
        if (empfangeneGruppe === gruppeRef.current) {
          setLetzteAntwort(`Gruppe ${empfangeneGruppe}: ${empfangeneNachricht}`);
        }
      },
    };
  }
  useEffect(() => funknetz.anmelden(partnerRef.current!), [funknetz]);
  const gruppeGueltig = Math.max(0, Math.min(255, Math.round(gruppe) || 0));
  gruppeRef.current = gruppeGueltig;

  return (
    <fieldset className="sim-funk">
      <legend>Funk-Testpartner</legend>
      <p>Dieser zweite, simulierte Calliope sendet an dein Programm. Stelle in beiden Programmen dieselbe Gruppe ein.</p>
      <label>
        Gruppe
        <input
          type="number"
          min="0"
          max="255"
          value={gruppe}
          onChange={(event) => setGruppe(Number(event.target.value))}
        />
      </label>
      <label>
        Nachricht
        <input
          value={nachricht}
          onChange={(event) => setNachricht(event.target.value)}
          maxLength={120}
        />
      </label>
      <button
        type="button"
        className="btn-secondary btn-klein"
        onClick={() => funknetz.senden(partnerRef.current!, gruppeGueltig, nachricht)}
      >
        Nachricht senden
      </button>
      {letzteAntwort && <output className="sim-funk-antwort">Empfangen: {letzteAntwort}</output>}
    </fieldset>
  );
}

function SensorAnschluss({ name, value, optionen, onChange }: SensorAnschlussProps) {
  return (
    <label className="sim-anschluss-zeile">
      <span>{name}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">nichts angeschlossen</option>
        {optionen.map(([text, wert]) => (
          <option key={wert} value={wert}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

interface ReglerProps {
  name: string;
  wert: number;
  min: number;
  max: number;
  anzeige: string;
  onChange: (wert: number) => void;
}

function Regler({ name, wert, min, max, anzeige, onChange }: ReglerProps) {
  return (
    <label className="sim-regler-zeile">
      <span className="sim-regler-name">{name}</span>
      <input
        type="range"
        min={min}
        max={max}
        value={wert}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="sim-regler-wert">{anzeige}</span>
    </label>
  );
}
