// Zufallsprogramme für den Differenzialtest „Python gegen Simulator“.
//
// Der Generator baut Blockly-Arbeitsräume als JSON (dasselbe Format wie die Beispielprogramme in
// src/project/bausteine.ts) und achtet darauf, dass ein Ausdruck nur dort steckt, wo das `check`
// des Eingangs ihn zulässt (Tabellen AUSGABE und EINGANG unten; `fuzz.mjs --selbsttest`
// vergleicht sie mit den echten Blockdefinitionen). Er kennt nur Blöcke mit festem Verhalten:
// Zufall, Sensoren und Zeit fehlen absichtlich, damit beide Seiten dieselbe Eingabe sehen.
//
// Alles hier ist reines JSON ohne Blockly. Dieselben Tabellen benutzt der Verkleinerer.

// ---------- Zufall ----------

/** Kleiner, schneller Zufallsgenerator; gleicher Startwert, gleiche Folge. */
export function mulberry32(start) {
  let a = start >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Macht aus (Seed, Nummer) einen eigenen Startwert, damit jedes Programm einzeln nachstellbar ist. */
export function mische(seed, index) {
  let h = (Math.imul(seed | 0, 0x9E3779B1) ^ Math.imul((index | 0) + 0x7F4A7C15, 0x85EBCA6B)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7FEB352D);
  h ^= h >>> 15; h = Math.imul(h, 0x846CA68B);
  h ^= h >>> 16;
  return h >>> 0;
}

export class Zufall {
  constructor(start) { this.f = mulberry32(start); }
  /** 0 bis n-1 */
  ganz(n) { return Math.floor(this.f() * n); }
  /** von a bis b, beide eingeschlossen */
  zwischen(a, b) { return a + this.ganz(b - a + 1); }
  wahr(p = 0.5) { return this.f() < p; }
  wahl(liste) { return liste[this.ganz(liste.length)]; }
  /** Wählt einen Wert aus [Gewicht, Wert]-Paaren. */
  gewichtet(paare) {
    const summe = paare.reduce((s, [g]) => s + g, 0);
    let r = this.f() * summe;
    for (const [g, w] of paare) { r -= g; if (r < 0) return w; }
    return paare[paare.length - 1][1];
  }
  mische(liste) {
    const kopie = [...liste];
    for (let i = kopie.length - 1; i > 0; i--) {
      const j = this.ganz(i + 1);
      [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
    }
    return kopie;
  }
}

// ---------- Typtabellen ----------

/** Ausgabetyp (Blockly-`check`) je Ausdrucksblock. null heißt: Blockly prüft nichts, der Block passt überall. */
export const AUSGABE = {
  math_number: 'Number', codelia_var_number_get: 'Number', math_arithmetic: 'Number', math_modulo: 'Number', math_round: 'Number',
  codelia_to_number: 'Number', codelia_list_length: 'Number',
  text: 'String', codelia_var_text_get: 'String', text_join: 'String', codelia_to_text: 'String',
  logic_boolean: 'Boolean', codelia_var_bool_get: 'Boolean', logic_compare: 'Boolean',
  logic_operation: 'Boolean', logic_negate: 'Boolean', codelia_list_is_empty: 'Boolean',
  lists_create_with: 'Array', lists_create_empty: 'Array', codelia_var_list_get: 'Array',
  colour_picker: 'Colour', codelia_colour_rgb: 'Colour', codelia_var_colour_get: 'Colour',
  codelia_list_get: null,
};

/**
 * Erwarteter Typ je Werteingang (null = beliebig). Eingänge mit Zähler stehen ohne Zahl:
 * IF steht für IF0, IF1 …, ADD für ADD0, ADD1 …
 */
export const EINGANG = {
  math_arithmetic: { A: 'Number', B: 'Number' },
  math_modulo: { DIVIDEND: 'Number', DIVISOR: 'Number' },
  math_round: { NUM: 'Number' },
  logic_compare: { A: null, B: null },
  logic_operation: { A: 'Boolean', B: 'Boolean' },
  logic_negate: { BOOL: 'Boolean' },
  controls_if: { IF: 'Boolean' },
  controls_ifelse: { IF: 'Boolean' },
  controls_whileUntil: { BOOL: 'Boolean' },
  controls_repeat_ext: { TIMES: 'Number' },
  codelia_for: { VON: 'Number', BIS: 'Number', SCHRITT: 'Number' },
  codelia_wait: { TIME: 'Number' },
  codelia_display_text: { TEXT: 'String' },
  codelia_display_number: { NUM: 'Number' },
  codelia_print: { VALUE: null },
  codelia_set_pixel: { X: 'Number', Y: 'Number' },
  text_join: { ADD: null },
  lists_create_with: { ADD: null },
  codelia_to_text: { VALUE: ['Number', 'Boolean', 'String'] },
  codelia_to_number: { VALUE: 'String' },
  codelia_list_append: { WERT: null, LISTE: 'Array' },
  codelia_list_length: { LISTE: 'Array' },
  codelia_list_is_empty: { LISTE: 'Array' },
  codelia_list_get: { INDEX: 'Number', LISTE: 'Array' },
  codelia_list_set: { INDEX: 'Number', LISTE: 'Array', WERT: null },
  codelia_list_remove: { INDEX: 'Number', LISTE: 'Array' },
  codelia_var_number_set: { VALUE: 'Number' },
  codelia_var_number_change: { DELTA: 'Number' },
  codelia_var_text_set: { VALUE: 'String' },
  codelia_var_bool_set: { VALUE: 'Boolean' },
  codelia_var_colour_set: { VALUE: 'Colour' },
  codelia_var_number_declare: { VALUE: 'Number' },
  codelia_var_text_declare: { VALUE: 'String' },
  codelia_var_bool_declare: { VALUE: 'Boolean' },
  codelia_var_colour_declare: { VALUE: 'Colour' },
  codelia_list_declare: { VALUE: 'Array' },
  codelia_rgb_one: { FARBE: 'Colour' },
  codelia_rgb_all: { FARBE: 'Colour' },
  codelia_radio_group: { GRUPPE: 'Number' },
  codelia_radio_send: { NACHRICHT: 'String' },
};

/** Erwarteter Typ eines Eingangs; undefined, wenn der Eingang unbekannt ist. */
export function eingangsTyp(blockTyp, name) {
  const tabelle = EINGANG[blockTyp];
  if (!tabelle) return undefined;
  if (Object.hasOwn(tabelle, name)) return tabelle[name];
  const stamm = name.replace(/\d+$/, '');
  if (stamm !== name && Object.hasOwn(tabelle, stamm)) return tabelle[stamm];
  return undefined;
}

/** Passt ein Ausdruck mit diesem Ausgabetyp in einen Eingang mit diesem Typ? Wie Blockly: null passt überall. */
export function passt(ausgabe, eingang) {
  if (ausgabe === null || ausgabe === undefined || eingang === null || eingang === undefined) return true;
  return Array.isArray(eingang) ? eingang.includes(ausgabe) : ausgabe === eingang;
}

const VARIABLEN_ARTEN = {
  Zahl: { check: 'Number', lesen: 'codelia_var_number_get', setzen: 'codelia_var_number_set', deklarieren: 'codelia_var_number_declare' },
  Text: { check: 'String', lesen: 'codelia_var_text_get', setzen: 'codelia_var_text_set', deklarieren: 'codelia_var_text_declare' },
  Wahrheitswert: { check: 'Boolean', lesen: 'codelia_var_bool_get', setzen: 'codelia_var_bool_set', deklarieren: 'codelia_var_bool_declare' },
  Farbe: { check: 'Colour', lesen: 'codelia_var_colour_get', setzen: 'codelia_var_colour_set', deklarieren: 'codelia_var_colour_declare' },
  Liste: { check: 'Array', lesen: 'codelia_var_list_get', setzen: null, deklarieren: 'codelia_list_declare' },
};
export { VARIABLEN_ARTEN };

/** Einfachster Wert je Typ: der Ersatz, wenn der Verkleinerer einen Ausdruck wegwirft. */
export function einfacherWert(check, variante = 0) {
  switch (Array.isArray(check) ? check[0] : check) {
    case 'Number': return { type: 'math_number', fields: { NUM: [0, 1][variante % 2] } };
    case 'String': return { type: 'text', fields: { TEXT: ['', 'a'][variante % 2] } };
    case 'Boolean': return { type: 'logic_boolean', fields: { BOOL: ['FALSE', 'TRUE'][variante % 2] } };
    case 'Array': return { type: 'lists_create_empty' };
    case 'Colour': return { type: 'colour_picker', fields: { COLOUR: '#ff0000' } };
    default: return { type: 'math_number', fields: { NUM: [0, 1][variante % 2] } };
  }
}

// ---------- Werte, die oft Ärger machen ----------

const KLEIN = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DEZIMAL = [0.5, 1.5, 2.5, 0.25, 0.75, 0.1, 0.2, 0.3, 3.14, 1.1, 2.2, 7.7, 0.01, 0.001, 12.5, 99.99, 1.234, 5.678, 0.333, 2.718];
// Genau halbe Stellen bei der Rundung auf vier Nachkommastellen (zahlAlsText gegen round(x, 4)).
const GRENZFAELLE = [0.03125, 0.09375, 0.15625, 0.00005, 0.00015, 1.00005, 2.00005, 0.125, 0.0625, 0.28125];
const GROSS = [100, 255, 256, 1000, 1024, 4096, 65535, 65536, 99999, 1000000, 16777216, 123456789, 2147483647, 4294967296];
const EXTREM = [1e-7, 1e-5, 1e15, 1e16, 9007199254740992, 1e21, 1e22, 1e100];
const TEILER = [1, 2, 3, 4, 5, 7, 8, 10, 16, 32, 64, 0.5, 0.25, -1, -2, -4, 100, 128, 1000];

const TEXTE = ['', ' ', 'a', 'Hi', 'Hallo', 'Hallo Welt', 'abc', 'ABC', 'Ja', 'Nein', 'x y', 'ä ö ü ß', '(1, 2)', '[1, 2]', 'True', 'None'];
const ZAHLTEXTE = ['0', '1', '2', '3', '7', '10', '42', '100', '-1', '-7', '3.5', '0.25', '2.5', '1e3', '1e-2', '.5', '5.', ' 12 ', '+3', '007', '12', '-0', '1e2'];
const KEINE_ZAHL = ['', 'abc', '3 4', '1,5', '0x10', 'e5', '--1', '1e', ' ', '12abc', '.', '+', '-'];
// Zeichen, die das Anführen im erzeugten Code auf die Probe stellen.
const TEXTE_ANFUEHRUNG = ["it's", 'say "hi"', 'a\\b', "it's \"q\"", '\\', "'", '"'];
const SONDERZAHLEN = ['inf', 'nan', '-inf', 'Infinity', 'NaN', '1e400'];
// Schreibweisen mit Unterstrich: int() und float() der Firmware nehmen sie an (parsenum.c), der Simulator seit values.ts ebenfalls. Nur im Modus „exotisch“.
// Ziffern anderer Schriften (volle Breite, arabisch) nimmt CPython an, MicroPython nicht: Die Attrappe läge dort falsch, sie fehlen.
const EXOTISCHE_ZAHLTEXTE = ['1_000', '1_0.5', '0b11'];
const FARBEN = ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000', '#123456', '#ffcc00', '#FF00FF', '#7f7f7f'];
const BILDER = ['HEART', 'HEART_SMALL', 'HAPPY', 'SMILE', 'SAD', 'ANGRY', 'SURPRISED', 'ASLEEP', 'YES', 'NO', 'ARROW_N', 'ARROW_E', 'ARROW_S', 'ARROW_W', 'DUCK', 'GHOST', 'STICKFIGURE'];

const NAMEN = {
  Zahl: ['Punkte', 'Zaehler', 'Summe', 'Wert', 'a', 'b', 'x', 'Anzahl', 'Rest', 'Mittel', 'Ergebnis', 'n', 'i', 'Runde', 'Tempo'],
  Text: ['Gruss', 'Name', 'Wort', 'Satz', 'Antwort', 'Titel', 's', 'Meldung'],
  Wahrheitswert: ['Fertig', 'Gewonnen', 'Pause', 'Flagge', 'Aktiv', 'Ok'],
  Liste: ['Messwerte', 'Namen', 'Zahlen', 'Stapel', 'Reihe', 'Daten'],
  Farbe: ['Farbe', 'Licht', 'Signal'],
};
// Namen, die in Python oder JavaScript etwas bedeuten: sie müssen umgeschrieben werden.
const NAMEN_RISKANT = {
  Zahl: ['Größe', 'Zähler', 'Zahl 2', '2Spieler', 'int', 'len', 'max', 'sum', 'Math', 'm', 'window', 'name', 'display', 'sleep', 'text_von', 'round', 'str', 'zaehle', 'abs'],
  Text: ['text', 'str', 'list', 'None', 'Größe', 'print', 'Text!', 'Number'],
  Wahrheitswert: ['True', 'not', 'is', 'in', 'wahr?', 'async', 'await', 'undefined'],
  Liste: ['list', 'Wörter', 'Liste 1', 'len', 'Array', 'Object'],
  Farbe: ['rgb_leds', 'neopixel', 'Rot', 'Farbe 1'],
};
const FUNKTIONSNAMEN = ['plus eins', 'Größe zeigen', 'tick', 'mach was', 'f', 'rechne neu', 'zeige alles', 'Hallo Welt', 'ende', 'start', 'print', 'sleep', 'zaehle', 'text_von', 'm', 'window'];

export const STANDARD_OPTIONEN = {
  /** Wie tief Ausdrücke verschachtelt sein dürfen. */
  tiefe: 3,
  /** Anzahl der Anweisungen im Hauptprogramm (kleinste, größte). */
  anweisungen: [3, 12],
  /** Anzahl eigener Funktionen (kleinste, größte). */
  funktionen: [0, 3],
  /** Wahrscheinlichkeit, dass ein untypisiertes Listenelement in einen Eingang des „falschen“ Typs gesteckt wird. */
  gemischt: 0.05,
  /** Wahrscheinlichkeit für einen leeren Eingang (beide Generatoren setzen dann ihre Standardwerte ein). */
  leer: 0.02,
  /** Wahrscheinlichkeit für Variablennamen, die in Python oder JavaScript etwas bedeuten. */
  riskanteNamen: 0.15,
  /** Wagemut: wie oft Indizes daneben liegen und durch 0 geteilt wird (0 bis 1). */
  wagemut: 0.5,
  /** Am Ende jede Variable ausgeben, damit der Endstand mitverglichen wird. */
  abschluss: true,
  /**
   * Gewicht der Zahlen, die genau auf einer halben vierten Nachkommastelle liegen (0.03125, 2.00005 …), neben 60 für
   * kleine ganze Zahlen und 14 für Dezimalzahlen. Dort kippt die Rundung auf vier Stellen: Python und das Board
   * runden eine genaue Hälfte zur geraden Ziffer, der Simulator immer auf (siehe bekannt.json).
   */
  grenzfaelle: 3,
  /** Wahrscheinlichkeit für „Wiederhole endlos“ am Ende (die Tick-Grenze stoppt es). */
  endlos: 0.04,
  /** Schreibweisen, die nur CPython kennt, negative Basis mit Bruch-Exponent, Farben in Vergleichen und Texten. */
  exotisch: false,
  /** Blocktypen, die nicht erzeugt werden sollen (Set); nützlich, wenn ein gemeldeter Fehler alles andere überdeckt. */
  ohne: null,
};

// ---------- Kontext ----------

class Kontext {
  constructor(start, optionen) {
    this.z = new Zufall(start);
    this.opt = { ...STANDARD_OPTIONEN, ...optionen };
    this.zaehler = 0;
    this.vars = [];
    this.funktionen = [];
    /** Geschätzte Zahl der ausgeführten Anweisungen; hält Programme kurz. */
    this.kosten = 0;
    this.namen = new Set();
    /** Während der Startwerte: die Variablen, die schon deklariert sind. Sonst null (alle sichtbar). */
    this.sichtbar = null;
  }
  id() { return 'b' + (++this.zaehler); }
}

const KOSTENGRENZE = 1200;

/** Wird geworfen, wenn ein per `ohne` ausgeschlossener Blocktyp gebaut werden soll; `waehle` nimmt dann eine andere Möglichkeit. */
class Ausgeschlossen extends Error {}

function neu(K, type, extra = {}) {
  if (K.opt.ohne?.has(type)) throw new Ausgeschlossen(type);
  return { type, id: K.id(), ...extra };
}
const wert = (block) => ({ block });

/** Setzt die Eingänge; fehlende (undefined) bleiben leer. */
function mitEingaengen(block, eingaenge) {
  const inputs = {};
  for (const [name, b] of Object.entries(eingaenge)) if (b) inputs[name] = wert(b);
  if (Object.keys(inputs).length) block.inputs = { ...(block.inputs ?? {}), ...inputs };
  return block;
}

/** Blöcke ohne unteren Anschluss: „Wiederhole … mal“ und „Wiederhole endlos“ beenden jede Kette. */
export const ENDBLOECKE = new Set(['controls_repeat_ext', 'codelia_forever']);

/**
 * Hängt Anweisungen hintereinander. Ein Eintrag darf selbst schon eine Kette sein. Nach einem Endblock
 * bricht die Kette ab (der Editor lässt dort nichts mehr andocken). Gibt den ersten Block zurück.
 */
function kette(bloecke) {
  const echte = bloecke.filter(Boolean);
  for (let i = 0; i < echte.length - 1; i++) {
    let ende = echte[i];
    while (ende.next) ende = ende.next.block;
    if (ENDBLOECKE.has(ende.type)) { echte.length = i + 1; break; }
    ende.next = { block: echte[i + 1] };
  }
  return echte[0];
}

/** Wählt unter [Gewicht, Funktion]-Paaren; eine Funktion darf null liefern („hier nicht anwendbar“). */
function waehle(K, optionen) {
  const rest = optionen.filter(([g]) => g > 0);
  while (rest.length) {
    const summe = rest.reduce((s, [g]) => s + g, 0);
    let r = K.z.f() * summe;
    let i = 0;
    for (; i < rest.length - 1; i++) { r -= rest[i][0]; if (r < 0) break; }
    let ergebnis = null;
    try { ergebnis = rest[i][1](); } catch (fehler) { if (!(fehler instanceof Ausgeschlossen)) throw fehler; }
    if (ergebnis !== null && ergebnis !== undefined) return ergebnis;
    rest.splice(i, 1);
  }
  return null;
}

// ---------- Variablen ----------

function neueVariable(K, art, zusatz = {}) {
  const riskant = K.z.wahr(K.opt.riskanteNamen);
  const reihenfolge = K.z.mische(riskant ? NAMEN_RISKANT[art] : NAMEN[art]).concat(K.z.mische(NAMEN[art]), K.z.mische(NAMEN_RISKANT[art]));
  const name = reihenfolge.find((kandidat) => !K.namen.has(kandidat.toLowerCase())) ?? `${art}${K.vars.length + 1}`;
  K.namen.add(name.toLowerCase());
  const v = {
    id: `v${K.vars.length + 1}`, name, typ: art, klein: false, reserviert: false,
    elem: art === 'Liste' ? K.z.gewichtet([[5, 'Number'], [3, 'String'], [1, 'Boolean'], [2, 'Gemischt']]) : null,
    ...zusatz,
  };
  K.vars.push(v);
  return v;
}

/** Eine zufällige Variable der Art, die an dieser Stelle schon gelesen werden darf (oder null). */
function einVar(K, art, filter = () => true) {
  const kandidaten = K.vars.filter((v) => v.typ === art && !v.reserviert && (!K.sichtbar || K.sichtbar.has(v.id)) && filter(v));
  return kandidaten.length ? K.z.wahl(kandidaten) : null;
}

/** Eine Variable, die gesetzt werden darf: alle außer den reservierten Schleifenzählern. */
function einZiel(K, art) {
  const kandidaten = K.vars.filter((v) => v.typ === art && !v.reserviert);
  return kandidaten.length ? K.z.wahl(kandidaten) : null;
}

function lesen(K, v) {
  return neu(K, VARIABLEN_ARTEN[v.typ].lesen, { fields: { VAR: { id: v.id } } });
}

// ---------- Literale ----------

function zahlWert(K) {
  const z = K.z;
  const pool = z.gewichtet([
    [60, KLEIN], [14, DEZIMAL], [K.opt.grenzfaelle, GRENZFAELLE], [4, GROSS], [K.opt.exotisch ? 1 : 0, EXTREM],
  ]);
  const w = z.wahl(pool);
  return w !== 0 && z.wahr(0.1) ? -w : w;
}

const zahlBlock = (K, n) => neu(K, 'math_number', { fields: { NUM: n } });
const textBlock = (K, s) => neu(K, 'text', { fields: { TEXT: s } });
const boolBlock = (K, b) => neu(K, 'logic_boolean', { fields: { BOOL: b ? 'TRUE' : 'FALSE' } });

function textWert(K) {
  const z = K.z;
  switch (z.gewichtet([[70, 'normal'], [15, 'zahl'], [8, 'anfuehrung'], [7, 'keineZahl']])) {
    case 'zahl': return z.wahl(ZAHLTEXTE);
    case 'anfuehrung': return z.wahl(TEXTE_ANFUEHRUNG);
    case 'keineZahl': return z.wahl(KEINE_ZAHL);
    default: return z.wahl(TEXTE);
  }
}

function farbBlock(K) {
  if (K.z.wahr(0.7)) return neu(K, 'colour_picker', { fields: { COLOUR: K.z.wahl(FARBEN) } });
  return neu(K, 'codelia_colour_rgb', { fields: { ROT: K.z.wahl([0, 255, 128, 7, 200]), GRUEN: K.z.wahl([0, 255, 64, 99]), BLAU: K.z.wahl([0, 255, 33, 250]) } });
}

// ---------- Ausdrücke ----------

/** Ein Ausdruck vom Typ `check`. Mit kleiner Wahrscheinlichkeit bleibt der Eingang leer (undefined). */
function eingang(K, check, tiefe) {
  if (K.z.wahr(K.opt.leer)) return undefined;
  return ausdruck(K, check, tiefe);
}

function ausdruck(K, check, tiefe) {
  // Ein untypisiertes Listenelement passt in jeden Eingang; Blockly verhindert das nicht.
  if (check && check !== 'Array' && K.z.wahr(K.opt.gemischt)) {
    const falsch = listenElement(K, tiefe, (v) => v.elem !== check);
    if (falsch) return falsch;
  }
  switch (check) {
    case 'Number': return zahlAusdruck(K, tiefe);
    case 'String': return textAusdruck(K, tiefe);
    case 'Boolean': return wahrAusdruck(K, tiefe);
    case 'Array': return listenAusdruck(K, tiefe);
    case 'Colour': return farbAusdruck(K);
    default: return alleAusdruck(K, tiefe);
  }
}

/** Beliebiger Typ (Eingang ohne `check`, etwa bei „gib aus“). */
function alleAusdruck(K, tiefe) {
  if (K.z.wahr(0.05)) {
    const e = listenElement(K, tiefe, () => true);
    if (e) return e;
  }
  const check = K.z.gewichtet([[36, 'Number'], [26, 'String'], [16, 'Boolean'], [10, 'Array'], [K.opt.exotisch ? 2 : 0, 'Colour']]);
  return ausdruck(K, check, tiefe);
}

function zahlBlatt(K) {
  return waehle(K, [
    [55, () => zahlBlock(K, zahlWert(K))],
    [40, () => { const v = einVar(K, 'Zahl'); return v ? lesen(K, v) : null; }],
  ]);
}

function zahlAusdruck(K, tiefe) {
  if (tiefe <= 0 || K.z.wahr(0.22)) return zahlBlatt(K);
  return waehle(K, [
    [14, () => arithmetik(K, tiefe)],
    [3, () => restBlock(K, tiefe)],
    [3, () => rundenBlock(K, tiefe)],
    [2, () => umwandlungZahl(K, tiefe)],
    [2, () => { const l = einVar(K, 'Liste'); return l ? mitEingaengen(neu(K, 'codelia_list_length'), { LISTE: lesen(K, l) }) : null; }],
    [4, () => listenElement(K, tiefe, (v) => v.elem === 'Number')],
    [6, () => zahlBlatt(K)],
  ]);
}

/** „Rest von a ÷ b“: meist ein fester Teiler (auch negativ und mit Komma, weil Python und JavaScript dort verschieden rechnen), selten ein Ausdruck, der null werden kann. */
function restBlock(K, tiefe) {
  return mitEingaengen(neu(K, 'math_modulo'), {
    DIVIDEND: zahlAusdruck(K, tiefe - 1),
    DIVISOR: K.z.wahr(0.85) ? zahlBlock(K, K.z.wahl([1, 2, 3, 4, 5, 7, -2, -3, 2.5])) : zahlAusdruck(K, tiefe - 1),
  });
}

/** „runden“, „aufrunden“, „abrunden“. */
function rundenBlock(K, tiefe) {
  return mitEingaengen(neu(K, 'math_round', { fields: { OP: K.z.wahl(['ROUND', 'ROUNDUP', 'ROUNDDOWN']) } }), { NUM: zahlAusdruck(K, tiefe - 1) });
}

function arithmetik(K, tiefe) {
  const op = K.z.gewichtet([[3, 'ADD'], [3, 'MINUS'], [3, 'MULTIPLY'], [3, 'DIVIDE'], [1.3, 'POWER']]);
  let a;
  let b;
  if (op === 'DIVIDE') {
    a = zahlAusdruck(K, tiefe - 1);
    // Meist ein Teiler, der nicht null ist; Zweierpotenzen sind beliebt, weil dort die Rundung kippt.
    b = K.z.wahr(0.3 * K.opt.wagemut) ? zahlAusdruck(K, tiefe - 1)
      : K.z.wahr(0.75) ? zahlBlock(K, K.z.wahl(TEILER)) : zahlBlock(K, zahlWert(K) || 3);
  } else if (op === 'POWER') {
    // Negative Basis mit Bruch-Exponent ist in CPython eine komplexe Zahl, in MicroPython ein Fehler und
    // in JavaScript NaN. Das ist ein echter Unterschied, aber mit CPython als Gegenstelle nicht zu prüfen.
    // Deshalb: positives Literal als Basis, oder ganzzahliger Exponent (siehe README, Modus „exotisch“).
    if (K.z.wahr(0.35)) {
      a = zahlBlock(K, K.z.wahl([0.5, 1, 1.5, 2, 3, 4, 5, 9, 10]));
      b = zahlBlock(K, K.z.wahl([-2, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3]));
    } else {
      a = zahlAusdruck(K, Math.min(tiefe - 1, 1));
      b = zahlBlock(K, K.opt.exotisch && K.z.wahr(0.4) ? K.z.wahl([0.5, 1.5, -0.5]) : K.z.wahl([-2, -1, 0, 1, 2, 2, 3, 4]));
    }
  } else {
    a = zahlAusdruck(K, tiefe - 1);
    b = zahlAusdruck(K, tiefe - 1);
  }
  return mitEingaengen(neu(K, 'math_arithmetic', { fields: { OP: op } }), { A: a, B: b });
}

function umwandlungZahl(K, tiefe) {
  // „Zahl aus Text“: meist ein Text, der eine Zahl ist; manchmal keiner, dann brechen beide Seiten ab.
  let quelle;
  if (K.z.wahr(0.7)) {
    quelle = textBlock(K, K.z.wahl([...ZAHLTEXTE, ...(K.opt.exotisch ? EXOTISCHE_ZAHLTEXTE : []), ...(K.z.wahr(0.2) ? SONDERZAHLEN : [])]));
  } else if (K.z.wahr(0.3 + 0.7 * K.opt.wagemut)) {
    quelle = K.z.wahr(0.5) ? textBlock(K, K.z.wahl(KEINE_ZAHL)) : textAusdruck(K, tiefe - 1);
  } else {
    quelle = textAusdruck(K, tiefe - 1);
  }
  return mitEingaengen(neu(K, 'codelia_to_number'), { VALUE: quelle });
}

function textBlatt(K) {
  return waehle(K, [
    [60, () => textBlock(K, textWert(K))],
    [40, () => { const v = einVar(K, 'Text'); return v ? lesen(K, v) : null; }],
  ]);
}

function textAusdruck(K, tiefe) {
  if (tiefe <= 0 || K.z.wahr(0.25)) return textBlatt(K);
  return waehle(K, [
    [12, () => textVerbinden(K, tiefe)],
    [4, () => {
      const check = K.z.gewichtet([[5, 'Number'], [2, 'Boolean'], [2, 'String']]);
      return mitEingaengen(neu(K, 'codelia_to_text'), { VALUE: ausdruck(K, check, tiefe - 1) });
    }],
    [3, () => listenElement(K, tiefe, (v) => v.elem === 'String')],
    [5, () => textBlatt(K)],
  ]);
}

function textVerbinden(K, tiefe) {
  const n = K.z.gewichtet([[1, 1], [6, 2], [3, 3], [1, 4]]);
  const teile = {};
  for (let i = 0; i < n; i++) {
    teile[`ADD${i}`] = waehle(K, [
      [40, () => textBlock(K, textWert(K))],
      [26, () => zahlAusdruck(K, tiefe - 1)],
      [12, () => { const v = einVar(K, K.z.wahl(['Text', 'Zahl', 'Wahrheitswert'])); return v ? lesen(K, v) : null; }],
      [8, () => wahrAusdruck(K, tiefe - 1)],
      [3, () => { const l = einVar(K, 'Liste'); return l ? lesen(K, l) : null; }],
      [4, () => textAusdruck(K, tiefe - 1)],
      [K.opt.exotisch ? 2 : 0, () => farbAusdruck(K)],
    ]);
  }
  return mitEingaengen(neu(K, 'text_join', { extraState: { itemCount: n } }), teile);
}

function wahrBlatt(K) {
  return waehle(K, [
    [55, () => boolBlock(K, K.z.wahr())],
    [45, () => { const v = einVar(K, 'Wahrheitswert'); return v ? lesen(K, v) : null; }],
  ]);
}

function wahrAusdruck(K, tiefe) {
  if (tiefe <= 0 || K.z.wahr(0.15)) return wahrBlatt(K);
  return waehle(K, [
    [16, () => vergleich(K, tiefe)],
    [6, () => mitEingaengen(neu(K, 'logic_operation', { fields: { OP: K.z.wahl(['AND', 'OR']) } }), { A: wahrAusdruck(K, tiefe - 1), B: wahrAusdruck(K, tiefe - 1) })],
    [4, () => mitEingaengen(neu(K, 'logic_negate'), { BOOL: wahrAusdruck(K, tiefe - 1) })],
    [3, () => { const l = einVar(K, 'Liste'); return l ? mitEingaengen(neu(K, 'codelia_list_is_empty'), { LISTE: lesen(K, l) }) : null; }],
    [3, () => listenElement(K, tiefe, (v) => v.elem === 'Boolean')],
    [4, () => wahrBlatt(K)],
  ]);
}

/** Ein Vergleich. Der Editor lässt nur gleiche Typen zu (der Block wirft sonst den neuen Stecker wieder heraus). */
function vergleich(K, tiefe) {
  const check = K.z.gewichtet([[60, 'Number'], [18, 'String'], [8, 'Boolean'], [4, 'Array'], [K.opt.exotisch ? 3 : 0, 'Colour']]);
  const op = check === 'Number' || check === 'String'
    ? K.z.gewichtet([[4, 'EQ'], [3, 'NEQ'], [3, 'LT'], [3, 'LTE'], [3, 'GT'], [3, 'GTE']])
    : K.z.gewichtet([[3, 'EQ'], [2, 'NEQ'], [1, 'LT']]);
  const seite = () => (check === 'Array' ? listenAusdruck(K, tiefe - 1) : ausdruck(K, check, tiefe - 1));
  return mitEingaengen(neu(K, 'logic_compare', { fields: { OP: op } }), { A: seite(), B: seite() });
}

function listenAusdruck(K, tiefe) {
  return waehle(K, [
    [50, () => { const l = einVar(K, 'Liste'); return l ? lesen(K, l) : null; }],
    [14, () => neu(K, 'lists_create_empty')],
    [26, () => listeMit(K, K.z.wahl(['Number', 'String', 'Boolean', 'Gemischt']), tiefe)],
  ]);
}

/** `lists_create_with` mit Einträgen der gewünschten Art. */
function listeMit(K, elem, tiefe) {
  const n = K.z.gewichtet([[1, 0], [3, 1], [5, 2], [5, 3], [3, 4], [1, 5]]);
  if (n === 0) return neu(K, 'lists_create_empty');
  const teile = {};
  for (let i = 0; i < n; i++) teile[`ADD${i}`] = listenEintrag(K, elem, Math.min(tiefe - 1, 1));
  // Ein leeres Feld (wie nach dem Zahnrad) bekommt auf beiden Seiten 0 oder bei einem Text unter den Nachbarn einen leeren Text.
  // Nur in Zahl- und Textlisten, und in Textlisten bleibt ein Textfeld stehen: Der Plan für die Elemente bleibt richtig
  // (bei Wahrheitswerten und Listen wäre 0 ein anderer Typ).
  if ((elem === 'Number' || elem === 'String') && n > 1 && K.z.wahr(0.08)) {
    const leer = `ADD${K.z.ganz(n)}`;
    const uebrige = Object.entries(teile).filter(([name, b]) => name !== leer && b);
    // In Textlisten muss ein Nachbar sicher als Text erkennbar bleiben (ein Listenelement hat keinen Typ).
    if (elem === 'Number' || uebrige.some(([, b]) => AUSGABE[b.type] === 'String')) delete teile[leer];
  }
  return mitEingaengen(neu(K, 'lists_create_with', { extraState: { itemCount: n } }), teile);
}

function listenEintrag(K, elem, tiefe) {
  const art = elem === 'Gemischt' ? K.z.gewichtet([[5, 'Number'], [4, 'String'], [2, 'Boolean'], [0.3, 'Array']]) : elem;
  // Meist ein Literal: Ausdrücke in Listen machen die Fehlersuche nur schwerer.
  if (tiefe <= 0 || K.z.wahr(0.7)) {
    if (art === 'Number') return zahlBlock(K, zahlWert(K));
    if (art === 'String') return textBlock(K, textWert(K));
    if (art === 'Boolean') return boolBlock(K, K.z.wahr());
    if (art === 'Array') return neu(K, 'lists_create_empty');
  }
  return ausdruck(K, art, tiefe);
}

/**
 * `codelia_list_get`: Element aus einer Liste. `passend` wählt die Listen, deren Einträge laut Plan in
 * Frage kommen; ohne Treffer gibt es null und der Aufrufer nimmt etwas anderes.
 */
function listenElement(K, tiefe, passend) {
  const l = einVar(K, 'Liste', passend);
  if (!l) return null;
  return mitEingaengen(neu(K, 'codelia_list_get'), { LISTE: lesen(K, l), INDEX: indexAusdruck(K, tiefe) });
}

function indexAusdruck(K, tiefe) {
  const w = K.opt.wagemut * 2;
  return waehle(K, [
    [40, () => zahlBlock(K, K.z.wahl([0, 0, 1, 1, 2, 3]))],
    [12 * w, () => zahlBlock(K, K.z.wahl([-1, -2, -3, 4, 5, 9]))],
    [6 * w, () => zahlBlock(K, K.z.wahl([1.5, 0.9, -0.5, 2.7, 1.0, -1.5]))],
    [14, () => { const v = einVar(K, 'Zahl', (x) => x.klein); return v ? lesen(K, v) : null; }],
    [8, () => {
      const l = einVar(K, 'Liste');
      if (!l) return null;
      const laenge = mitEingaengen(neu(K, 'codelia_list_length'), { LISTE: lesen(K, l) });
      return mitEingaengen(neu(K, 'math_arithmetic', { fields: { OP: 'MINUS' } }), { A: laenge, B: zahlBlock(K, K.z.wahl([0, 1, 1, 2])) });
    }],
    [tiefe > 1 ? 6 : 0, () => mitEingaengen(neu(K, 'math_arithmetic', { fields: { OP: K.z.wahl(['ADD', 'MINUS']) } }), { A: zahlBlock(K, K.z.wahl([0, 1, 2])), B: zahlBlock(K, K.z.wahl([1, 2])) })],
  ]);
}

function farbAusdruck(K) {
  return waehle(K, [
    [60, () => farbBlock(K)],
    [40, () => { const v = einVar(K, 'Farbe'); return v ? lesen(K, v) : null; }],
  ]);
}

// ---------- Anweisungen ----------

/** Eine kleine, sichere Anzahl für Wiederholungen. Große Werte würden den Lauf nur verlangsamen. */
function sichereAnzahl(K) {
  return waehle(K, [
    [50, () => zahlBlock(K, K.z.wahl([0, 1, 1, 2, 2, 3, 3, 4, -1, 1.5, 2.5, 3.9, 0.5, 2.2]))],
    [14, () => { const v = einVar(K, 'Zahl', (x) => x.klein); return v ? lesen(K, v) : null; }],
    [8, () => { const l = einVar(K, 'Liste'); return l ? mitEingaengen(neu(K, 'codelia_list_length'), { LISTE: lesen(K, l) }) : null; }],
    [10, () => mitEingaengen(neu(K, 'math_arithmetic', { fields: { OP: K.z.wahl(['ADD', 'MULTIPLY', 'MINUS']) } }), { A: zahlBlock(K, K.z.zwischen(0, 3)), B: zahlBlock(K, K.z.zwischen(0, 3)) })],
    [6, () => mitEingaengen(neu(K, 'math_arithmetic', { fields: { OP: 'DIVIDE' } }), { A: zahlBlock(K, K.z.zwischen(1, 9)), B: zahlBlock(K, K.z.wahl([2, 3, 4])) })],
    [6, () => mitEingaengen(neu(K, 'codelia_to_number'), { VALUE: textBlock(K, K.z.wahl(['2', '3', '2.5', '1', '0', '4.7'])) })],
  ]);
}

function geschaetzteAnzahl(block) {
  if (block?.type === 'math_number') return Math.max(1, Math.min(6, Math.ceil(Math.abs(block.fields.NUM))));
  return 4;
}

/**
 * Eine Anweisung. `tiefe` zählt die Verschachtelung von Anweisungen, ctx.mult ist das Produkt der
 * umgebenden Schleifenzahlen, ctx.aufrufbar sind die Funktionen, die hier aufgerufen werden dürfen.
 */
function anweisung(K, tiefe, ctx) {
  if (K.kosten > KOSTENGRENZE) return null;
  const z = K.z;
  const zuTeuer = (n) => K.kosten + ctx.mult * n > KOSTENGRENZE;
  const block = waehle(K, [
    [10, () => mitEingaengen(neu(K, 'codelia_display_number'), { NUM: eingang(K, 'Number', K.opt.tiefe) })],
    [9, () => mitEingaengen(neu(K, 'codelia_display_text'), { TEXT: eingang(K, 'String', K.opt.tiefe) })],
    [11, () => mitEingaengen(neu(K, 'codelia_print'), { VALUE: eingang(K, null, K.opt.tiefe) })],
    [10, () => setzen(K)],
    [6, () => aendern(K)],
    [8, () => (tiefe > 0 ? bedingung(K, tiefe, ctx) : null)],
    [4, () => (tiefe > 0 && !zuTeuer(20) ? wiederholen(K, tiefe, ctx) : null)],
    [4, () => (tiefe > 0 && !zuTeuer(20) ? zaehlschleife(K, tiefe, ctx) : null)],
    [2, () => (tiefe > 0 && !zuTeuer(20) ? solange(K, tiefe, ctx) : null)],
    [5, () => listeAnhaengen(K)],
    [3, () => listeSetzen(K)],
    [3, () => listeEntfernen(K)],
    [5, () => aufruf(K, ctx)],
    [3, () => mitEingaengen(neu(K, 'codelia_wait'), { TIME: eingang(K, 'Number', 1) })],
    [2, () => neu(K, 'codelia_display_image', { fields: { IMAGE: z.wahl(BILDER) } })],
    [1, () => neu(K, 'codelia_display_pattern', { fields: { MUSTER: Array.from({ length: 25 }, () => (z.wahr() ? '1' : '0')).join('') } })],
    [1, () => neu(K, 'codelia_display_clear')],
    [1, () => neu(K, 'codelia_display_on_off', { fields: { STATUS: z.wahl(['AN', 'AUS']) } })],
    [2, () => mitEingaengen(neu(K, 'codelia_set_pixel', { fields: { STATUS: z.wahl(['AN', 'AUS']) } }), { X: pixelWert(K), Y: pixelWert(K) })],
    [2, () => mitEingaengen(neu(K, 'codelia_rgb_all'), { FARBE: eingang(K, 'Colour', 1) })],
    [1, () => mitEingaengen(neu(K, 'codelia_rgb_one', { fields: { LED: z.wahl(['0', '1', '2']) } }), { FARBE: eingang(K, 'Colour', 1) })],
    [1, () => neu(K, 'codelia_rgb_off')],
    [1, () => mitEingaengen(neu(K, 'codelia_radio_group'), { GRUPPE: eingang(K, 'Number', 1) })],
    [2, () => mitEingaengen(neu(K, 'codelia_radio_send'), { NACHRICHT: eingang(K, 'String', K.opt.tiefe) })],
  ]);
  if (block) K.kosten += ctx.mult;
  return block;
}

/** X und Y der Matrix: meist gültig (0 bis 4), manchmal daneben oder mit Nachkommastellen. */
function pixelWert(K) {
  return waehle(K, [
    [60, () => zahlBlock(K, K.z.zwischen(0, 4))],
    [10 * K.opt.wagemut * 2, () => zahlBlock(K, K.z.wahl([5, -1, 9, 4.9, 0.9, -0.5, 2.5]))],
    [10, () => zahlAusdruck(K, 1)],
  ]);
}

/** „setze … auf …“ für Zahl, Text, Wahrheitswert oder Farbe. */
function setzen(K) {
  const art = K.z.wahl(['Zahl', 'Text', 'Wahrheitswert', 'Farbe'].filter((a) => einZiel(K, a)));
  if (!art) return null;
  const v = einZiel(K, art);
  const check = VARIABLEN_ARTEN[art].check;
  // Kleine Variablen bleiben klein, damit sie als Schleifengrenze taugen.
  const neuerWert = v.klein ? zahlBlock(K, K.z.wahl([0, 1, 2, 3, 4, 5, -1, 2.5])) : eingang(K, check, K.opt.tiefe);
  return mitEingaengen(neu(K, VARIABLEN_ARTEN[art].setzen, { fields: { VAR: { id: v.id } } }), { VALUE: neuerWert });
}

function aendern(K) {
  const v = einZiel(K, 'Zahl');
  if (!v) return null;
  const delta = v.klein ? zahlBlock(K, K.z.wahl([1, 1, 1, -1, 2, 0.5])) : eingang(K, 'Number', Math.min(K.opt.tiefe, 2));
  return mitEingaengen(neu(K, 'codelia_var_number_change', { fields: { VAR: { id: v.id } } }), { DELTA: delta });
}

/** `controls_if` mit sonst-wenn-Zweigen und „sonst“, oder `controls_ifelse`. */
function bedingung(K, tiefe, ctx) {
  const z = K.z;
  const sonstWenn = z.gewichtet([[8, 0], [2, 1], [1, 2]]);
  const sonst = z.wahr(0.45);
  const rumpf = () => (z.wahr(0.08) ? undefined : koerper(K, tiefe - 1, ctx));
  if (sonstWenn === 0 && sonst && z.wahr(0.5)) {
    return mitEingaengen(neu(K, 'controls_ifelse'), { IF0: eingang(K, 'Boolean', K.opt.tiefe), DO0: rumpf(), ELSE: rumpf() });
  }
  const eingaenge = { IF0: eingang(K, 'Boolean', K.opt.tiefe), DO0: rumpf() };
  for (let i = 1; i <= sonstWenn; i++) { eingaenge[`IF${i}`] = eingang(K, 'Boolean', K.opt.tiefe); eingaenge[`DO${i}`] = rumpf(); }
  if (sonst) eingaenge.ELSE = rumpf();
  const extra = sonstWenn || sonst ? { extraState: { ...(sonstWenn ? { elseIfCount: sonstWenn } : {}), ...(sonst ? { hasElse: true } : {}) } } : {};
  return mitEingaengen(neu(K, 'controls_if', extra), eingaenge);
}

function wiederholen(K, tiefe, ctx) {
  const anzahl = sichereAnzahl(K);
  const innen = { ...ctx, mult: ctx.mult * geschaetzteAnzahl(anzahl) };
  return mitEingaengen(neu(K, 'controls_repeat_ext'), { TIMES: anzahl, DO: koerper(K, tiefe - 1, innen) });
}

function zaehlschleife(K, tiefe, ctx) {
  const v = einZiel(K, 'Zahl');
  if (!v) return null;
  const von = K.z.wahr(0.6) ? zahlBlock(K, K.z.wahl([0, 1, 1, 2, 5, 3, -2, 1.9])) : sichereAnzahl(K);
  const bis = sichereAnzahl(K);
  const schritt = zahlBlock(K, K.z.wahl([1, 1, 1, 2, 3, 0, -1, 0.5, 1.5]));
  const innen = { ...ctx, mult: ctx.mult * 4 };
  return mitEingaengen(neu(K, 'codelia_for', { fields: { VAR: { id: v.id } } }), { VON: von, BIS: bis, SCHRITT: schritt, DO: koerper(K, tiefe - 1, innen) });
}

/**
 * „solange“ mit eigenem Zähler, damit es sicher endet: setze z auf 0, solange z < k, … ändere z um 1.
 * Der Zähler ist reserviert und wird sonst nirgends beschrieben. Rückgabe sind zwei Blöcke in einer Kette.
 */
function solange(K, tiefe, ctx) {
  const zaehler = neueVariable(K, 'Zahl', { reserviert: true, klein: true });
  const grenze = K.z.zwischen(1, 3);
  const bis = K.z.wahr(0.5);
  const bedingungBlock = mitEingaengen(
    neu(K, 'logic_compare', { fields: { OP: bis ? 'GTE' : K.z.wahl(['LT', 'LTE']) } }),
    { A: lesen(K, zaehler), B: zahlBlock(K, grenze) },
  );
  const innen = { ...ctx, mult: ctx.mult * (grenze + 1) };
  const inhalt = koerper(K, tiefe - 1, innen);
  const weiter = mitEingaengen(neu(K, 'codelia_var_number_change', { fields: { VAR: { id: zaehler.id } } }), { DELTA: zahlBlock(K, 1) });
  const schleife = mitEingaengen(
    neu(K, 'controls_whileUntil', { fields: { MODE: bis ? 'UNTIL' : 'WHILE' } }),
    { BOOL: bedingungBlock, DO: kette([inhalt, weiter]) },
  );
  const setzeNull = mitEingaengen(neu(K, 'codelia_var_number_set', { fields: { VAR: { id: zaehler.id } } }), { VALUE: zahlBlock(K, 0) });
  return kette([setzeNull, schleife]);
}

function listeAnhaengen(K) {
  const l = einZiel(K, 'Liste');
  if (!l) return null;
  return mitEingaengen(neu(K, 'codelia_list_append'), { LISTE: lesen(K, l), WERT: listenWert(K, l) });
}

function listeSetzen(K) {
  const l = einZiel(K, 'Liste');
  if (!l) return null;
  return mitEingaengen(neu(K, 'codelia_list_set'), { LISTE: lesen(K, l), INDEX: indexAusdruck(K, 2), WERT: listenWert(K, l) });
}

function listeEntfernen(K) {
  const l = einZiel(K, 'Liste');
  if (!l) return null;
  return mitEingaengen(neu(K, 'codelia_list_remove'), { LISTE: lesen(K, l), INDEX: indexAusdruck(K, 2) });
}

/** Ein Wert, den die Liste laut Plan aufnimmt. */
function listenWert(K, l) {
  if (K.z.wahr(K.opt.leer)) return undefined;
  const art = l.elem === 'Gemischt' ? K.z.gewichtet([[5, 'Number'], [4, 'String'], [2, 'Boolean']]) : l.elem;
  return ausdruck(K, art, Math.min(K.opt.tiefe, 2));
}

function aufruf(K, ctx) {
  const moegliche = ctx.aufrufbar.filter((f) => K.kosten + ctx.mult * Math.max(1, f.kosten) <= KOSTENGRENZE);
  if (!moegliche.length) return null;
  const f = K.z.wahl(moegliche);
  K.kosten += ctx.mult * Math.max(0, f.kosten);
  f.aufgerufen = true;
  return neu(K, 'procedures_callnoreturn', { extraState: { name: f.name } });
}

/** Eine kurze Kette von Anweisungen (Körper einer Bedingung oder Schleife); leer ist erlaubt. */
function koerper(K, tiefe, ctx) {
  const n = K.z.gewichtet([[1, 0], [6, 1], [4, 2], [2, 3]]);
  const bloecke = [];
  for (let i = 0; i < n; i++) {
    const b = anweisung(K, tiefe, ctx);
    if (b) bloecke.push(b);
  }
  return kette(bloecke);
}

// ---------- Programm ----------

/**
 * Baut ein Zufallsprogramm. Rückgabe ist ein Blockly-Arbeitsraum (JSON), den
 * `Blockly.serialization.workspaces.load` lädt. Dasselbe (seed, index, optionen) ergibt immer dasselbe Programm.
 */
export function erzeugeProgramm(seed, index = 0, optionen = {}) {
  const K = new Kontext(mische(seed, index), optionen);
  const z = K.z;

  // Variablen: mindestens eine Zahl, damit es etwas zu rechnen gibt.
  const anzahl = { Zahl: z.zwischen(1, 3), Text: z.zwischen(0, 2), Wahrheitswert: z.zwischen(0, 2), Liste: z.zwischen(0, 2), Farbe: z.wahr(0.25) ? 1 : 0 };
  for (const [art, n] of Object.entries(anzahl)) {
    for (let i = 0; i < n; i++) neueVariable(K, art, art === 'Zahl' ? { klein: z.wahr(0.5) } : {});
  }

  // Eigene Funktionen: Funktion i darf nur Funktionen mit größerer Nummer aufrufen, so enden sie sicher.
  const ohneFunktionen = K.opt.ohne?.has('procedures_defnoreturn') || K.opt.ohne?.has('procedures_callnoreturn');
  const nF = ohneFunktionen ? 0 : z.zwischen(K.opt.funktionen[0], K.opt.funktionen[1]);
  for (let i = 0; i < nF; i++) {
    let name = z.wahl(FUNKTIONSNAMEN);
    while (K.namen.has('f:' + name.toLowerCase())) name = `${name} ${i + 2}`;
    K.namen.add('f:' + name.toLowerCase());
    K.funktionen.push({ name, index: i, kosten: 0, aufgerufen: false, rumpf: undefined });
  }
  for (let i = nF - 1; i >= 0; i--) {
    const f = K.funktionen[i];
    const vorher = K.kosten;
    const ctx = { mult: 1, aufrufbar: K.funktionen.slice(i + 1) };
    const bloecke = [];
    const n = z.zwischen(0, 4);
    for (let k = 0; k < n; k++) { const b = anweisung(K, 2, ctx); if (b) bloecke.push(b); }
    f.rumpf = kette(bloecke);
    f.kosten = K.kosten - vorher;
  }

  // Hauptprogramm. Eine Funktion, die niemand aufruft, ist erlaubt, aber meist soll es Aufrufe geben.
  const hauptCtx = { mult: 1, aufrufbar: K.funktionen };
  const haupt = [];
  const n = z.zwischen(K.opt.anweisungen[0], K.opt.anweisungen[1]);
  for (let k = 0; k < n; k++) { const b = anweisung(K, 3, hauptCtx); if (b) haupt.push(b); }
  for (const f of K.funktionen) {
    if (!f.aufgerufen && z.wahr(0.8)) haupt.splice(z.zwischen(0, haupt.length), 0, neu(K, 'procedures_callnoreturn', { extraState: { name: f.name } }));
  }

  // Abschluss: der Endstand jeder Variablen geht in die Ausgabe. Ein Endblock (Wiederholung) bleibt der letzte.
  // (Ist ein dafür nötiger Block per `ohne` ausgenommen, fällt der Abschluss oder die Endlosschleife weg.)
  if (K.opt.abschluss) {
    try {
      const ende = haupt.length && ENDBLOECKE.has(letzterBlock(haupt[haupt.length - 1]).type) ? haupt.pop() : null;
      haupt.push(...abschluss(K));
      if (ende) haupt.push(ende);
    } catch (fehler) { if (!(fehler instanceof Ausgeschlossen)) throw fehler; }
  }

  if (z.wahr(K.opt.endlos) && haupt.length) {
    try {
      const innen = kette([
        mitEingaengen(neu(K, 'codelia_display_number'), { NUM: eingang(K, 'Number', 2) }),
        mitEingaengen(neu(K, 'codelia_wait'), { TIME: zahlBlock(K, 100) }),
      ]);
      haupt.push(mitEingaengen(neu(K, 'codelia_forever'), { DO: innen }));
    } catch (fehler) { if (!(fehler instanceof Ausgeschlossen)) throw fehler; }
  }

  // Deklarationen: jede Variable bekommt ihren Startwert. Meist darf er nur auf früher deklarierte
  // Variablen zeigen; selten auf spätere (dann sind sie auf dem Board None, im Simulator undefined).
  const reihenfolge = z.mische(K.vars);
  const vorwaerts = z.wahr(0.03);
  K.sichtbar = vorwaerts ? null : new Set();
  const deklarationen = [];
  for (const v of reihenfolge) {
    deklarationen.push(deklaration(K, v));
    if (K.sichtbar) K.sichtbar.add(v.id);
  }
  K.sichtbar = null;

  const start = neu(K, 'codelia_on_start', { x: 20, y: 20 });
  const ersterDekl = kette(deklarationen);
  if (ersterDekl) start.inputs = { DECLARATIONS: wert(ersterDekl) };
  const ersterBlock = kette(haupt);
  if (ersterBlock) start.next = { block: ersterBlock };

  const funktionsBloecke = K.funktionen.map((f, i) => neu(K, 'procedures_defnoreturn', {
    x: 420, y: 20 + 180 * i, fields: { NAME: f.name },
    ...(f.rumpf ? { inputs: { STACK: wert(f.rumpf) } } : {}),
  }));

  return {
    variables: K.vars.map((v) => ({ name: v.name, id: v.id, type: v.typ })),
    blocks: { languageVersion: 0, blocks: [start, ...funktionsBloecke] },
  };
}

function letzterBlock(b) {
  while (b.next) b = b.next.block;
  return b;
}

function deklaration(K, v) {
  const z = K.z;
  let startWert;
  if (v.typ === 'Zahl') {
    startWert = v.reserviert ? zahlBlock(K, 0) : v.klein ? zahlBlock(K, z.zwischen(0, 5)) : ausdruck(K, 'Number', z.wahr(0.3) ? 2 : 0);
  } else if (v.typ === 'Text') {
    startWert = ausdruck(K, 'String', z.wahr(0.3) ? 2 : 0);
  } else if (v.typ === 'Wahrheitswert') {
    startWert = ausdruck(K, 'Boolean', z.wahr(0.3) ? 2 : 0);
  } else if (v.typ === 'Farbe') {
    startWert = farbAusdruck(K);
  } else {
    startWert = z.wahr(0.3) ? neu(K, 'lists_create_empty') : listeMit(K, v.elem, 1);
  }
  return mitEingaengen(neu(K, VARIABLEN_ARTEN[v.typ].deklarieren, { fields: { VAR: { id: v.id } } }), { VALUE: startWert });
}

/** Gibt den Endstand aller Variablen aus; Listen nur als Länge und erstes/letztes Element (siehe README). */
function abschluss(K) {
  const bloecke = [];
  const gibAus = (b) => mitEingaengen(neu(K, 'codelia_print'), { VALUE: b });
  for (const v of K.vars) {
    if (v.reserviert) continue;
    if (v.typ === 'Farbe') {
      bloecke.push(mitEingaengen(neu(K, 'codelia_rgb_all'), { FARBE: lesen(K, v) }));
    } else if (v.typ === 'Liste') {
      bloecke.push(gibAus(mitEingaengen(neu(K, 'codelia_list_length'), { LISTE: lesen(K, v) })));
      const nichtLeer = mitEingaengen(neu(K, 'logic_negate'), { BOOL: mitEingaengen(neu(K, 'codelia_list_is_empty'), { LISTE: lesen(K, v) }) });
      const element = (index) => mitEingaengen(neu(K, 'codelia_list_get'), { LISTE: lesen(K, v), INDEX: zahlBlock(K, index) });
      bloecke.push(mitEingaengen(neu(K, 'controls_if'), { IF0: nichtLeer, DO0: kette([gibAus(element(0)), gibAus(element(-1))]) }));
    } else {
      bloecke.push(gibAus(lesen(K, v)));
    }
  }
  return bloecke;
}

// ---------- Hilfen für Auswertung und Verkleinerer ----------

/** Besucht alle Blöcke eines Arbeitsraums in Tiefensuche. */
export function alleBloecke(arbeitsraum, besuch) {
  const lauf = (b) => {
    if (!b || typeof b !== 'object') return;
    if (typeof b.type === 'string') besuch(b);
    for (const e of Object.values(b.inputs ?? {})) { lauf(e.block); lauf(e.shadow); }
    if (b.next) lauf(b.next.block);
  };
  for (const b of arbeitsraum.blocks?.blocks ?? []) lauf(b);
}

export function zaehleBloecke(arbeitsraum) {
  let n = 0;
  alleBloecke(arbeitsraum, () => { n++; });
  return n;
}

export function blockTypen(arbeitsraum) {
  const typen = new Set();
  alleBloecke(arbeitsraum, (b) => typen.add(b.type));
  return typen;
}
