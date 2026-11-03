// Verkleinert ein abweichendes Programm auf das, was für die Abweichung nötig ist.
//
// Vorgehen wie beim „Delta Debugging“, aber über den Blockbaum statt über Textzeilen:
//   1. Anweisungen weglassen (einzeln und in Hälften), Bedingungen und Schleifen durch ihren Inhalt
//      ersetzen, Funktionen und ungenutzte Variablen streichen,
//   2. Ausdrücke durch ein Literal oder durch einen ihrer Teile ersetzen,
//   3. Literale vereinfachen (0, 1, ganze Zahl, kurzer Text) und Listen- oder Verbindungs-Einträge kürzen.
// Ein Kandidat zählt, wenn er noch dieselbe Art von Abweichung zeigt (gleiche Art, gleiche Fehlerlage,
// gleiche Sorte des ersten abweichenden Eintrags). Alle Kandidaten einer Runde laufen als ein Python-Stapel.
//
// Dazu kommen die lesbare Darstellung eines Programms (`alsText`) und die Kennung, unter der gleiche
// Abweichungen zusammengefasst werden (`signatur`).

import { AUSGABE, VARIABLEN_ARTEN, eingangsTyp, einfacherWert, zaehleBloecke } from './generator.mjs';
import { fuehreAlleAus } from './ausfuehren.mjs';

const ANWEISUNGS_EINGANG = /^(DO\d*|ELSE|STACK)$/;
const ENDBLOECKE = new Set(['controls_repeat_ext', 'codelia_forever']);
const AUFRUF = 'procedures_callnoreturn';
const DEFINITION = 'procedures_defnoreturn';

// ---------- Darstellung als Text ----------

const OPERATOREN = { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/', POWER: '**', EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' };
const PRAEFIX = { Zahl: 'z', Text: 't', Wahrheitswert: 'w', Liste: 'l', Farbe: 'f' };

function zahlText(n, abstrakt) {
  if (!abstrakt) return String(n);
  const betrag = Math.abs(n);
  const form = !Number.isFinite(betrag) ? 'inf'
    : betrag >= 2 ** 53 ? 'H' : /e/i.test(String(betrag)) ? 'E' : Number.isInteger(betrag) ? 'N' : 'D';
  return (n < 0 ? '-' : '') + form;
}

/**
 * Das Programm als lesbarer Text. Mit `abstrakt` sind Namen und Zahlen vereinheitlicht (z1, t1, N, D …),
 * sodass gleich gebaute Programme gleich aussehen; daraus entsteht die Kennung einer Abweichung.
 */
export function alsText(arbeitsraum, { abstrakt = false } = {}) {
  const vars = new Map((arbeitsraum.variables ?? []).map((v) => [v.id, v]));
  const namen = new Map();
  const zaehler = {};
  const varName = (id) => {
    const v = vars.get(id);
    if (!v) return `?${id}`;
    if (!abstrakt) return v.name;
    if (!namen.has(id)) { zaehler[v.type] = (zaehler[v.type] ?? 0) + 1; namen.set(id, `${PRAEFIX[v.type] ?? 'v'}${zaehler[v.type]}`); }
    return namen.get(id);
  };
  /** Während der Startwerte: die Variablen, die schon einen Wert haben (sonst null). */
  let deklariert = null;
  const funktionen = new Map();
  const funktionsName = (name) => {
    if (!abstrakt) return name;
    if (!funktionen.has(name)) funktionen.set(name, `F${funktionen.size + 1}`);
    return funktionen.get(name);
  };

  const TYPNAMEN = { Number: 'Zahl', String: 'Text', Boolean: 'Wahrheitswert', Array: 'Liste', Colour: 'Farbe' };
  // Ein Listenelement hat keinen festen Typ; steckt es in einem Eingang mit Typ, steht das dahinter („«als Zahl»“).
  // Der Editor lässt das zu, auf dem Board und im Simulator geht es aber nicht immer gleich aus.
  const ein = (b, name) => {
    const e = b.inputs?.[name]?.block;
    if (!e) return '_';
    let erwartet = eingangsTyp(b.type, name);
    // Ein Vergleich hat keinen festen Typ, wohl aber der andere Eingang: Dort zählt der Typ des Nachbarn.
    if (b.type === 'logic_compare') {
      const nachbar = b.inputs?.[name === 'A' ? 'B' : 'A']?.block;
      const nachbarTyp = nachbar ? AUSGABE[nachbar.type] : undefined;
      if (nachbarTyp) erwartet = nachbarTyp;
    }
    const text = ausdruck(e);
    if (e.type === 'codelia_list_get' && erwartet !== undefined && erwartet !== null) {
      return `${text} «als ${[].concat(erwartet).map((t) => TYPNAMEN[t] ?? t).join(' oder ')}»`;
    }
    return text;
  };
  const ausdruck = (b) => {
    switch (b.type) {
      case 'math_number': return zahlText(b.fields.NUM, abstrakt);
      case 'text': return abstrakt ? (b.fields.TEXT === '' ? "''" : "'T'") : JSON.stringify(b.fields.TEXT);
      case 'logic_boolean': return b.fields.BOOL === 'TRUE' ? 'wahr' : 'falsch';
      case 'math_arithmetic': return `(${ein(b, 'A')} ${OPERATOREN[b.fields.OP]} ${ein(b, 'B')})`;
      case 'logic_compare': {
        // Listen vergleicht Python Element für Element, JavaScript über den Verweis oder als Text (siehe bekannt.json).
        // Farben vergleicht das Board als Tripel, der Simulator als Hex-Text oder Liste (docs/DATENTYPEN.md).
        const art = (x) => AUSGABE[x?.type];
        const markierung = art(b.inputs?.A?.block) === 'Array' || art(b.inputs?.B?.block) === 'Array' ? '«Liste»'
          : art(b.inputs?.A?.block) === 'Colour' || art(b.inputs?.B?.block) === 'Colour' ? '«Farbe»' : '';
        return `(${ein(b, 'A')} ${OPERATOREN[b.fields.OP]}${markierung} ${ein(b, 'B')})`;
      }
      case 'logic_operation': return `(${ein(b, 'A')} ${b.fields.OP === 'AND' ? 'und' : 'oder'} ${ein(b, 'B')})`;
      case 'logic_negate': return `nicht ${ein(b, 'BOOL')}`;
      case 'text_join': return `verbinde(${Object.keys(b.inputs ?? {}).sort().map((n) => ein(b, n)).join(', ')})`;
      case 'codelia_to_text': return `text(${ein(b, 'VALUE')})`;
      case 'codelia_to_number': return `zahl(${ein(b, 'VALUE')})`;
      case 'codelia_list_length': return `laenge(${ein(b, 'LISTE')})`;
      case 'codelia_list_is_empty': return `leer(${ein(b, 'LISTE')})`;
      case 'codelia_list_get': return `${ein(b, 'LISTE')}[${ein(b, 'INDEX')}]`;
      case 'lists_create_empty': return '[]';
      case 'lists_create_with': return `[${Array.from({ length: b.extraState?.itemCount ?? 0 }, (_, i) => ein(b, `ADD${i}`)).join(', ')}]`;
      case 'colour_picker': return abstrakt ? 'farbe' : `farbe(${b.fields.COLOUR})`;
      case 'codelia_colour_rgb': return abstrakt ? 'rgb' : `rgb(${b.fields.ROT}, ${b.fields.GRUEN}, ${b.fields.BLAU})`;
      default:
        if (b.fields?.VAR && /_get$/.test(b.type)) {
          // In einem Startwert ist eine noch nicht angelegte Variable auf dem Board None und im Simulator undefined.
          const ohneWert = deklariert && !deklariert.has(b.fields.VAR.id);
          return varName(b.fields.VAR.id) + (ohneWert ? '«noch ohne Wert»' : '');
        }
        return `${b.type}(${Object.keys(b.inputs ?? {}).map((n) => ein(b, n)).join(', ')})`;
    }
  };

  const zeilen = [];
  const schreibe = (tiefe, text) => zeilen.push(`${'  '.repeat(tiefe)}${text}`);
  const kette = (erster, tiefe) => {
    for (let b = erster; b; b = b.next?.block) anweisung(b, tiefe);
  };
  const rumpf = (b, name, tiefe) => {
    const e = b.inputs?.[name]?.block;
    if (e) kette(e, tiefe + 1);
  };
  const anweisung = (b, tiefe) => {
    const t = b.type;
    switch (t) {
      case 'codelia_display_number': return schreibe(tiefe, `zeige_zahl(${ein(b, 'NUM')})`);
      case 'codelia_display_text': return schreibe(tiefe, `zeige_text(${ein(b, 'TEXT')})`);
      case 'codelia_print': return schreibe(tiefe, `ausgabe(${ein(b, 'VALUE')})`);
      case 'codelia_var_number_set': case 'codelia_var_text_set': case 'codelia_var_bool_set': case 'codelia_var_colour_set':
        return schreibe(tiefe, `${varName(b.fields.VAR.id)} = ${ein(b, 'VALUE')}`);
      case 'codelia_var_number_change': return schreibe(tiefe, `${varName(b.fields.VAR.id)} += ${ein(b, 'DELTA')}`);
      case 'controls_if': case 'controls_ifelse': {
        const mehr = (b.extraState?.elseIfCount ?? 0);
        for (let i = 0; i <= mehr; i++) {
          schreibe(tiefe, `${i === 0 ? 'wenn' : 'sonst wenn'} ${ein(b, `IF${i}`)}:`);
          rumpf(b, `DO${i}`, tiefe);
        }
        if (b.inputs?.ELSE || t === 'controls_ifelse' || b.extraState?.hasElse) { schreibe(tiefe, 'sonst:'); rumpf(b, 'ELSE', tiefe); }
        return undefined;
      }
      case 'controls_repeat_ext': schreibe(tiefe, `wiederhole ${ein(b, 'TIMES')} mal:`); return rumpf(b, 'DO', tiefe);
      case 'codelia_for':
        schreibe(tiefe, `zähle ${varName(b.fields.VAR.id)} von ${ein(b, 'VON')} bis ${ein(b, 'BIS')} schritt ${ein(b, 'SCHRITT')}:`);
        return rumpf(b, 'DO', tiefe);
      case 'controls_whileUntil':
        schreibe(tiefe, `${b.fields.MODE === 'UNTIL' ? 'bis' : 'solange'} ${ein(b, 'BOOL')}:`);
        return rumpf(b, 'DO', tiefe);
      case 'codelia_forever': schreibe(tiefe, 'endlos:'); return rumpf(b, 'DO', tiefe);
      case 'codelia_list_append': return schreibe(tiefe, `${ein(b, 'LISTE')}.anhängen(${ein(b, 'WERT')})`);
      case 'codelia_list_set': return schreibe(tiefe, `${ein(b, 'LISTE')}[${ein(b, 'INDEX')}] = ${ein(b, 'WERT')}`);
      case 'codelia_list_remove': return schreibe(tiefe, `${ein(b, 'LISTE')}.entferne(${ein(b, 'INDEX')})`);
      case AUFRUF: return schreibe(tiefe, `${funktionsName(b.extraState.name)}()`);
      case 'codelia_wait': return schreibe(tiefe, `warte(${ein(b, 'TIME')})`);
      case 'codelia_display_image': return schreibe(tiefe, `bild(${b.fields.IMAGE})`);
      case 'codelia_display_pattern': return schreibe(tiefe, abstrakt ? 'muster' : `muster(${b.fields.MUSTER})`);
      case 'codelia_display_clear': return schreibe(tiefe, 'löschen()');
      case 'codelia_display_on_off': return schreibe(tiefe, `anzeige(${b.fields.STATUS === 'AN' ? 'an' : 'aus'})`);
      case 'codelia_set_pixel': return schreibe(tiefe, `punkt(${ein(b, 'X')}, ${ein(b, 'Y')}, ${b.fields.STATUS === 'AN' ? 'an' : 'aus'})`);
      case 'codelia_rgb_all': return schreibe(tiefe, `leds_alle(${ein(b, 'FARBE')})`);
      case 'codelia_rgb_one': return schreibe(tiefe, `led(${b.fields.LED}, ${ein(b, 'FARBE')})`);
      case 'codelia_rgb_off': return schreibe(tiefe, 'leds_aus()');
      case 'codelia_radio_group': return schreibe(tiefe, `funk_gruppe(${ein(b, 'GRUPPE')})`);
      case 'codelia_radio_send': return schreibe(tiefe, `funk_senden(${ein(b, 'NACHRICHT')})`);
      default: return schreibe(tiefe, `${t}(${Object.keys(b.inputs ?? {}).map((n) => ein(b, n)).join(', ')})`);
    }
  };

  for (const wurzel of arbeitsraum.blocks?.blocks ?? []) {
    if (wurzel.type === 'codelia_on_start') {
      deklariert = new Set();
      for (let d = wurzel.inputs?.DECLARATIONS?.block; d; d = d.next?.block) {
        const v = vars.get(d.fields.VAR.id);
        schreibe(0, `var ${v?.type ?? '?'} ${varName(d.fields.VAR.id)} = ${ein(d, 'VALUE')}`);
        deklariert.add(d.fields.VAR.id);
      }
      deklariert = null;
      schreibe(0, 'beim Start:');
      kette(wurzel.next?.block, 1);
    }
  }
  for (const wurzel of arbeitsraum.blocks?.blocks ?? []) {
    if (wurzel.type === DEFINITION) {
      schreibe(0, `funktion ${funktionsName(wurzel.fields.NAME)}():`);
      kette(wurzel.inputs?.STACK?.block, 1);
    }
  }
  return zeilen.join('\n');
}

/** Die Sorte eines Protokolleintrags: alles vor dem ersten Doppelpunkt („text“, „leds“ …). */
function sorte(eintrag) {
  if (eintrag === null || eintrag === undefined) return '-';
  const i = String(eintrag).indexOf(':');
  return i < 0 ? String(eintrag) : String(eintrag).slice(0, i);
}

function fehlerKlasse(fehler) {
  return fehler ? String(fehler).split(':')[0] : '-';
}

/**
 * Die Art eines Fehlers: sein Name und die ersten drei Wörter der Meldung (ohne Zahlen und Zeichen), etwa
 * „ValueError invalid literal for“ oder „SimFehler ist keine Zahl“. So bleiben verschiedene Ursachen hinter
 * demselben Namen getrennt und der Verkleinerer wechselt nicht von einer zur anderen.
 */
export function fehlerForm(fehler) {
  if (!fehler) return '-';
  const klasse = fehlerKlasse(fehler);
  const worte = String(fehler).slice(klasse.length + 1).toLowerCase().replace(/[^\p{L} ]+/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 3);
  return `${klasse} ${worte.join(' ')}`.trim();
}

/**
 * Grobe Form eines Protokolleintrags: Ziffernfolgen werden 9, Buchstabenfolgen a, Wiederholungen („9, 9, 9“)
 * einmal geschrieben. So bleibt „0.0312 gegen 0.0313“ von „[0.28125] gegen [0.2813]“ unterscheidbar,
 * ohne dass jede Zahl und jedes Wort zählt.
 */
export function form(eintrag) {
  if (eintrag === null || eintrag === undefined) return '-';
  const text = String(eintrag);
  const i = text.indexOf(':');
  const kopf = i < 0 ? '' : text.slice(0, i + 1);
  const rest = (i < 0 ? text : text.slice(i + 1)).replace(/\d+/g, '9').replace(/[^\W\d_]+/gu, 'a').replace(/(.+?)(, \1)+/g, '$1');
  return (kopf + rest).slice(0, 32);
}

/**
 * Was eine Abweichung zur „selben“ macht: die Art und das, worin sie sich zeigt. Beim Abbruch ist es die Art des
 * Fehlers (was die andere Seite danach noch tut, zählt nicht), bei einem Zusatz die Form des Eintrags, bei einer
 * Ersetzung die Form beider Einträge. Der Verkleinerer behält ein Programm nur, solange der Schlüssel gleich bleibt.
 */
export function klassenSchluessel(a) {
  switch (a.art) {
    case 'python-bricht-ab': return `${a.art}|${fehlerForm(a.fehlerPython)}`;
    case 'sim-bricht-ab': return `${a.art}|${fehlerForm(a.fehlerSim)}`;
    case 'zusatz-sim': return `${a.art}|${form(a.sim)}`;
    case 'zusatz-python': return `${a.art}|${form(a.python)}`;
    case 'ereignis': return `${a.art}|${form(a.python)}~${form(a.sim)}`;
    case 'rundung': return `${a.art}|${a.tie ?? '-'}|${form(a.python)}~${form(a.sim)}`;
    case 'funk-gekuerzt': return a.art;
    default: return a.art;
  }
}

/** Gilt eine neue Abweichung noch als „dieselbe“ wie die ursprüngliche? */
export function gleicheKlasse(a, b) {
  if (!a || !b) return false;
  return klassenSchluessel(a) === klassenSchluessel(b);
}

/**
 * Die Kennung einer Abweichung: ihre Klasse und das verkleinerte Programm in der vereinheitlichten
 * Darstellung. Gleiche Ursache ergibt (meist) gleiche Kennung.
 */
export function signatur(abweichung, arbeitsraum) {
  const programm = alsText(arbeitsraum, { abstrakt: true }).replace(/\s*\n\s*/g, ' ; ');
  return `${klassenSchluessel(abweichung)}|${programm}`;
}

// ---------- Stellen im Blockbaum ----------

const halterNaechster = (block) => ({
  get: () => block.next?.block,
  set: (b) => { if (b) block.next = { block: b }; else delete block.next; },
});
const halterEingang = (block, name) => ({
  get: () => block.inputs?.[name]?.block,
  set: (b) => {
    if (b) { block.inputs ??= {}; block.inputs[name] = { block: b }; }
    else if (block.inputs) { delete block.inputs[name]; if (!Object.keys(block.inputs).length) delete block.inputs; }
  },
});

/** Größe eines Blocks samt Eingaben (ohne den nächsten in der Kette). */
function groesse(block) {
  let n = 1;
  for (const e of Object.values(block.inputs ?? {})) {
    if (e.block) n += groesse(e.block) + (e.block.next ? kettenGroesse(e.block.next.block) : 0);
  }
  return n;
}
function kettenGroesse(erster) {
  let n = 0;
  for (let b = erster; b; b = b.next?.block) n += groesse(b);
  return n;
}

function istEinfach(b) {
  switch (b.type) {
    case 'math_number': return b.fields.NUM === 0 || b.fields.NUM === 1;
    case 'text': return b.fields.TEXT === '' || b.fields.TEXT === 'a';
    case 'logic_boolean': return true;
    case 'lists_create_empty': return true;
    case 'colour_picker': return b.fields.COLOUR === '#ff0000';
    default: return false;
  }
}

function zaehleVerwendungen(arbeitsraum, id) {
  let n = 0;
  const lauf = (b) => {
    if (!b) return;
    if (b.fields?.VAR?.id === id) n++;
    for (const e of Object.values(b.inputs ?? {})) lauf(e.block);
    lauf(b.next?.block);
  };
  for (const b of arbeitsraum.blocks.blocks) lauf(b);
  return n;
}

function entferneAufrufe(arbeitsraum, name) {
  const kette = (halter) => {
    let h = halter;
    while (h.get()) {
      const b = h.get();
      if (b.type === AUFRUF && b.extraState?.name === name) { h.set(b.next?.block); continue; }
      for (const n of Object.keys(b.inputs ?? {})) if (ANWEISUNGS_EINGANG.test(n)) kette(halterEingang(b, n));
      h = halterNaechster(b);
    }
  };
  for (const w of arbeitsraum.blocks.blocks) {
    if (w.type === 'codelia_on_start') kette(halterNaechster(w));
    else if (w.type === DEFINITION) kette(halterEingang(w, 'STACK'));
  }
}

/**
 * Alle möglichen Verkleinerungsschritte als Beschreibungen mit einer Funktion `anwenden`, die den
 * (geklonten) Arbeitsraum an dieser Stelle ändert. Die Reihenfolge ist fest: Index i bedeutet auf
 * jedem Klon dieselbe Stelle.
 */
function* stellen(arbeitsraum) {
  // Anweisungsketten
  function* kettenStellen(halter) {
    const glieder = [];
    for (let b = halter.get(); b; b = b.next?.block) glieder.push(b);
    if (glieder.length >= 4) {
      const k = glieder.length >> 1;
      yield { art: 'haelfte-vorn', gewinn: kettenGroesse(glieder[0]) - kettenGroesse(glieder[k]), anwenden: () => halter.set(glieder[k]) };
      yield { art: 'haelfte-hinten', gewinn: kettenGroesse(glieder[k]), anwenden: () => halterNaechster(glieder[k - 1]).set(undefined) };
    }
    let h = halter;
    for (const b of glieder) {
      const vorher = h;
      const folge = b.next?.block;
      yield { art: 'weglassen', gewinn: groesse(b), anwenden: () => vorher.set(folge) };
      const koerper = Object.keys(b.inputs ?? {}).filter((n) => ANWEISUNGS_EINGANG.test(n));
      if (koerper.length) {
        yield {
          art: 'entpacken',
          gewinn: 1,
          anwenden: () => {
            // Der Inhalt ersetzt den Block: erst alle Körper hintereinander, dann der Rest der Kette.
            const teile = koerper.map((n) => b.inputs[n]?.block).filter(Boolean);
            let erster = null;
            let letzter = null;
            for (const teil of teile) {
              if (!erster) erster = teil; else letzter.next = { block: teil };
              letzter = teil;
              while (letzter.next) letzter = letzter.next.block;
            }
            if (letzter && ENDBLOECKE.has(letzter.type) && folge) { vorher.set(erster); return; }
            if (letzter && folge) letzter.next = { block: folge };
            vorher.set(erster ?? folge);
          },
        };
      }
      yield* kuerzeBlock(b);
      for (const n of Object.keys(b.inputs ?? {})) {
        if (ANWEISUNGS_EINGANG.test(n)) yield* kettenStellen(halterEingang(b, n));
        else yield* wertStellen(b, n);
      }
      h = halterNaechster(b);
    }
  }

  // Zweige und Einträge verkürzen
  function* kuerzeBlock(b) {
    if (b.type === 'controls_if' || b.type === 'controls_ifelse') {
      if (b.inputs?.ELSE || b.extraState?.hasElse) {
        yield {
          art: 'ohne-sonst', gewinn: b.inputs?.ELSE ? groesse(b.inputs.ELSE.block) : 1,
          anwenden: () => {
            delete b.inputs?.ELSE;
            if (b.type === 'controls_ifelse') { b.type = 'controls_if'; }
            if (b.extraState) { delete b.extraState.hasElse; if (!Object.keys(b.extraState).length) delete b.extraState; }
          },
        };
      }
      const mehr = b.extraState?.elseIfCount ?? 0;
      for (let i = mehr; i >= 1; i--) {
        yield {
          art: 'ohne-sonst-wenn', gewinn: 1,
          anwenden: () => {
            // Zweig i fällt weg, die höheren rücken nach.
            for (let k = i; k < mehr; k++) {
              for (const stamm of ['IF', 'DO']) {
                const quelle = b.inputs?.[`${stamm}${k + 1}`];
                if (quelle) { b.inputs ??= {}; b.inputs[`${stamm}${k}`] = quelle; } else delete b.inputs?.[`${stamm}${k}`];
              }
            }
            delete b.inputs?.[`IF${mehr}`]; delete b.inputs?.[`DO${mehr}`];
            if (mehr === 1) delete b.extraState.elseIfCount; else b.extraState.elseIfCount = mehr - 1;
            if (!Object.keys(b.extraState).length) delete b.extraState;
          },
        };
      }
    }
  }

  // Wertausdrücke
  function* wertStellen(eltern, name) {
    const wrapper = eltern.inputs?.[name];
    const e = wrapper?.block;
    if (!e) return;
    const erwartet = eingangsTyp(eltern.type, name);
    if (erwartet !== undefined) {
      const ziele = [];
      if (erwartet === null) {
        const geschwister = eltern.type === 'logic_compare' ? eltern.inputs[name === 'A' ? 'B' : 'A']?.block : null;
        const eigener = AUSGABE[e.type];
        const art = geschwister ? AUSGABE[geschwister.type] : eigener;
        if (art) ziele.push(art); else ziele.push('Number', 'String', 'Boolean');
      } else {
        ziele.push(Array.isArray(erwartet) ? erwartet[0] : erwartet);
      }
      if (!istEinfach(e)) {
        for (const ziel of ziele) {
          for (const variante of [0, 1]) {
            yield { art: 'ersetzen', gewinn: groesse(e) - 1, anwenden: () => { wrapper.block = { ...einfacherWert(ziel, variante), id: `s${e.id}${ziel}${variante}` }; } };
          }
        }
      }
      // Ein Teil des Ausdrucks anstelle des ganzen
      for (const unter of Object.keys(e.inputs ?? {})) {
        const kind = e.inputs[unter]?.block;
        if (!kind || ANWEISUNGS_EINGANG.test(unter)) continue;
        if (!passtZu(kind, erwartet, eltern, name)) continue;
        yield { art: 'teil', gewinn: groesse(e) - groesse(kind), anwenden: () => { wrapper.block = kind; } };
      }
    }
    // Literale vereinfachen
    if (e.type === 'math_number') {
      const n = e.fields.NUM;
      const varianten = [...new Set([0, 1, Math.trunc(n), Math.sign(n) * Math.min(Math.abs(n), 3)])].filter((x) => x !== n && Number.isFinite(x));
      for (const v of varianten) yield { art: 'literal', gewinn: 0, anwenden: () => { e.fields.NUM = v; } };
    } else if (e.type === 'text' && e.fields.TEXT.length > 1) {
      for (const v of ['', e.fields.TEXT[0]]) yield { art: 'literal', gewinn: 0, anwenden: () => { e.fields.TEXT = v; } };
    }
    // Listen- und Verbindungseinträge kürzen
    if ((e.type === 'lists_create_with' || e.type === 'text_join') && (e.extraState?.itemCount ?? 0) > (e.type === 'text_join' ? 1 : 0)) {
      const n = e.extraState.itemCount;
      for (let i = n - 1; i >= 0; i--) {
        yield {
          art: 'eintrag-weg', gewinn: 1 + (e.inputs?.[`ADD${i}`] ? groesse(e.inputs[`ADD${i}`].block) : 0),
          anwenden: () => {
            for (let k = i; k < n - 1; k++) {
              const naechster = e.inputs?.[`ADD${k + 1}`];
              if (naechster) { e.inputs ??= {}; e.inputs[`ADD${k}`] = naechster; } else delete e.inputs?.[`ADD${k}`];
            }
            delete e.inputs?.[`ADD${n - 1}`];
            if (e.inputs && !Object.keys(e.inputs).length) delete e.inputs;
            e.extraState.itemCount = n - 1;
          },
        };
      }
    }
    for (const unter of Object.keys(e.inputs ?? {})) {
      if (!ANWEISUNGS_EINGANG.test(unter)) yield* wertStellen(e, unter);
    }
  }

  function passtZu(kind, erwartet, eltern, name) {
    if (erwartet === null) {
      // Bei „beliebig“ (etwa gib aus) passt alles; im Vergleich muss der Typ zum Nachbarn passen.
      if (eltern.type === 'logic_compare') {
        const nachbar = eltern.inputs[name === 'A' ? 'B' : 'A']?.block;
        const a = AUSGABE[kind.type];
        const b = nachbar ? AUSGABE[nachbar.type] : null;
        return a === null || a === undefined || b === null || b === undefined || a === b;
      }
      return true;
    }
    const a = AUSGABE[kind.type];
    return a === null || a === undefined || (Array.isArray(erwartet) ? erwartet.includes(a) : a === erwartet);
  }

  const wurzeln = arbeitsraum.blocks.blocks;
  for (const w of wurzeln) {
    if (w.type === 'codelia_on_start') {
      yield* kettenStellen(halterNaechster(w));
      // Deklarationen: Startwerte vereinfachen; ungenutzte Variablen streichen
      for (let d = w.inputs?.DECLARATIONS?.block, halter = halterEingang(w, 'DECLARATIONS'); d; halter = halterNaechster(d), d = d.next?.block) {
        const dieser = d;
        const folge = d.next?.block;
        const vor = halter;
        const id = d.fields.VAR.id;
        if (zaehleVerwendungen(arbeitsraum, id) === 1) {
          yield {
            art: 'variable-weg', gewinn: groesse(d),
            anwenden: () => { vor.set(folge); arbeitsraum.variables = arbeitsraum.variables.filter((v) => v.id !== id); },
          };
        }
        yield* wertStellen(dieser, 'VALUE');
      }
    } else if (w.type === DEFINITION) {
      yield* kettenStellen(halterEingang(w, 'STACK'));
      const name = w.fields.NAME;
      yield {
        art: 'funktion-weg', gewinn: groesse(w) + 2,
        anwenden: () => {
          arbeitsraum.blocks.blocks = arbeitsraum.blocks.blocks.filter((x) => x !== w);
          entferneAufrufe(arbeitsraum, name);
        },
      };
    }
  }
}

// ---------- Verkleinern ----------

/** Alle Schritte zu einem Programm, größter Gewinn zuerst (Reihenfolge sonst wie gefunden). */
function schritte(arbeitsraum) {
  return [...stellen(arbeitsraum)].map((s, index) => ({ index, art: s.art, gewinn: s.gewinn }))
    .sort((a, b) => b.gewinn - a.gewinn || a.index - b.index);
}

function wendeAn(arbeitsraum, index) {
  const klon = structuredClone(arbeitsraum);
  const stelle = [...stellen(klon)][index];
  stelle.anwenden();
  return klon;
}

/**
 * Verkleinert `programm`, solange noch dieselbe Abweichung (im Sinne von `gleicheKlasse`) auftritt.
 * `optionen.lauf` sind die Grenzen für `fuehreAlleAus`. Aufgehört wird, wenn nichts Kleineres mehr dieselbe
 * Abweichung zeigt, nach `optionen.maxVersuche` ausprobierten Kandidaten (zählt Programme, nicht Sekunden, und
 * ist deshalb bei gleichem Seed reproduzierbar) oder, nur als Notbremse, bei `optionen.bis` (Zeitpunkt in ms).
 * Rückgabe: { programm, runden, versuche, bloecke, abgebrochen } mit abgebrochen = null, 'versuche' oder 'zeit'.
 */
export async function verkleinere(programm, abweichung, optionen = {}) {
  // Die ersten Kandidaten sind die mit dem größten Gewinn und treffen oft schon: erst kleine, dann größere Stapel.
  const ersterStapel = optionen.stapel ?? 8;
  let aktuell = programm;
  const maxVersuche = optionen.maxVersuche ?? 1500;
  let versuche = 0;
  let runden = 0;
  let abgebrochen = null;
  const gesehen = new Set();
  const zuSpaet = () => {
    if (versuche >= maxVersuche) abgebrochen = 'versuche';
    else if (optionen.bis && Date.now() > optionen.bis) abgebrochen = 'zeit';
    return abgebrochen !== null;
  };
  for (;;) {
    if (zuSpaet()) break;
    const liste = schritte(aktuell);
    let treffer = null;
    let stapel = ersterStapel;
    for (let i = 0; i < liste.length && !treffer; i += stapel, stapel = Math.min(stapel * 2, 64)) {
      if (zuSpaet()) break;
      const kandidaten = [];
      for (const s of liste.slice(i, i + stapel)) {
        let k;
        try { k = wendeAn(aktuell, s.index); } catch { continue; }
        const schluessel = JSON.stringify(k);
        if (schluessel === JSON.stringify(aktuell) || gesehen.has(schluessel)) continue;
        gesehen.add(schluessel);
        kandidaten.push(k);
      }
      if (!kandidaten.length) continue;
      versuche += kandidaten.length;
      // Kandidaten mit Endlosschleife (etwa ohne den Zähler einer „solange“-Schleife) sollen nichts kosten.
      const lauf = { ...optionen.lauf, pythonZeit: 1, ueberspringeZuLange: abweichung.art !== 'zeit' };
      const ergebnisse = await fuehreAlleAus(kandidaten, lauf);
      const gut = ergebnisse.findIndex((r) => !r.verworfen && gleicheKlasse(abweichung, r.abweichung));
      if (gut >= 0) treffer = kandidaten[gut];
    }
    if (!treffer) break;
    aktuell = treffer;
    runden++;
  }
  return { programm: aktuell, runden, versuche, bloecke: zaehleBloecke(aktuell), abgebrochen };
}

export { VARIABLEN_ARTEN };
