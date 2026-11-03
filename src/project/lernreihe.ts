// Die Lernreihe: elf kleine Programme, die aufeinander aufbauen — von der ersten
// Anweisung bis zur eigenen Funktion. Jedes bringt seine Aufgabenkarte mit (Ziel, Schritte,
// Zusatzaufgabe). Bei einigen fehlt absichtlich ein Stück, das ergänzt werden soll.
//
// Texte für die LED-Matrix enthalten keine Umlaute: Die Matrix kann sie nicht zeigen.
// Die Begleitblätter für Lehrkräfte entstehen aus diesen Daten (npm run docs:lernreihe).
//
// Was in den Karten in „…“ steht, muss genau so auf dem Bildschirm stehen (Blöcke, Bereiche, Schaltflächen,
// Regler, Namen aus dem Programm). scripts/textcheck.mjs prüft das. Jeder Schritt, jedes Ziel und jede
// Zusatzaufgabe darf höchstens 600 Zeichen lang sein, sonst verliert ein gesichertes Projekt seine Karte
// (src/project/aufgabe.ts).
import type { Beispielprogramm } from "./examples";
import {
  aendereZahl,
  alleLeds,
  arbeitsraum,
  arbeitsraumMitFunktionen,
  arbeitsraumMitVariablen,
  bild,
  block,
  dauerhaft,
  deklariereListe,
  deklariereText,
  deklariereZahl,
  funkGruppe,
  funkSenden,
  funktionAufruf,
  funktionDefinition,
  geschuettelt,
  kette,
  licht,
  listeMit,
  listenElement,
  listenLaenge,
  listenVariable,
  rechne,
  setzeZahl,
  taste,
  text,
  textVariable,
  verbinde,
  vergleiche,
  warte,
  wenn,
  wennLeer,
  wennSonst,
  zahl,
  zahlAusText,
  zahlVariable,
  zaehleSchleife,
  zeigeText,
  zeigeZahl,
  zufallszahl,
} from "./bausteine";

export const lernreihe: readonly Beispielprogramm[] = [
  {
    id: "reihe-01-hallo",
    name: "Hallo Calliope",
    beschreibung: "Ein Text und ein Bild: Blöcke laufen von oben nach unten.",
    stufe: "einsteiger",
    reihe: {
      nummer: 1,
      ziel: "Du weißt, dass ein Programm die Blöcke von oben nach unten ausführt.",
      schritte: [
        "Klicke auf „Ausprobieren“ und schau auf die LED-Matrix.",
        "Ändere den Text „Hallo!“, sodass dein Name dort steht. Schreibe ohne Umlaute (ä, ö, ü): Die Matrix kann sie nicht anzeigen.",
        "Tausche die beiden Blöcke unter „Beim Start“. Was ändert sich? Tipp: Stelle „Tempo“ auf „Schritt für Schritt“, klicke auf „Ausprobieren“ und dann auf „Weiter“. So siehst du, was jeder Block macht.",
      ],
      zusatz: "Zeige hinter deinem Namen noch ein zweites Bild. Tipp: Zwischen den beiden Bildern muss das Programm warten, sonst siehst du nur das zweite. Den Block „Warte“ findest du im Bereich „Kontrolle“.",
    },
    workspace: arbeitsraum(
      block("codelia_on_start", "hallo-start"),
      zeigeText("hallo-text", "Hallo!"),
      bild("hallo-bild", "HEART"),
    ),
  },
  {
    id: "reihe-02-herz-blinkt",
    name: "Das Herz blinkt",
    beschreibung: "Eine Endlosschleife mit Warten: ein Bild geht an und aus.",
    stufe: "einsteiger",
    reihe: {
      nummer: 2,
      ziel: "Du kennst „Wiederhole endlos“ und „Warte“ und weißt, was sie bewirken.",
      schritte: [
        "Probiere das Programm aus.",
        "Ändere beide Wartezeiten auf 100. Was siehst du?",
        "Mache das Herz länger an, als es aus ist.",
      ],
      zusatz: "Lass abwechselnd zwei verschiedene Bilder blinken.",
    },
    workspace: arbeitsraum(
      block("codelia_on_start", "blink-start"),
      dauerhaft(
        "blink-immer",
        bild("blink-an", "HEART"),
        warte("blink-warte-an", 500),
        block("codelia_display_clear", "blink-aus"),
        warte("blink-warte-aus", 500),
      ),
    ),
  },
  {
    id: "reihe-03-tasten",
    name: "Tasten A und B",
    beschreibung: "Mit „wenn“ auf Tasten reagieren. Bei Taste B fehlt noch etwas.",
    stufe: "einsteiger",
    reihe: {
      nummer: 3,
      ziel: "Du reagierst mit „wenn“ auf eine Taste.",
      schritte: [
        "Klicke auf „Ausprobieren“. Klicke dann im Simulator auf Taste A. Was passiert?",
        "Bei Taste B fehlt noch etwas hinter „dann“. Ergänze ein Bild.",
        "Tausche beide Bilder gegen andere.",
      ],
      zusatz: "Lass etwas Besonderes passieren, wenn du A und B zusammen drückst. Du brauchst dafür den Block „und“ im Bereich „Logik“. Mit der Maus geht das im Simulator nicht, weil du nur eine Taste halten kannst. Am Tablet klappt es vielleicht mit zwei Fingern, am Calliope sicher.",
      luecke: true,
    },
    workspace: arbeitsraum(
      block("codelia_on_start", "tasten-start"),
      dauerhaft(
        "tasten-immer",
        wenn("tasten-wenn-a", taste("tasten-a", "a"), bild("tasten-ja", "YES")),
        wennLeer("tasten-wenn-b", taste("tasten-b", "b")),
        warte("tasten-pause", 30),
      ),
    ),
  },
  {
    id: "reihe-04-zaehler",
    name: "Zähler",
    beschreibung: "Eine Variable merkt sich, wie oft du A gedrückt hast. Bei B fehlt etwas.",
    stufe: "einsteiger",
    reihe: {
      nummer: 4,
      ziel: "Du benutzt eine Variable, die sich merkt, wie oft du gedrückt hast.",
      schritte: [
        "Klicke auf „Ausprobieren“. Drücke mehrmals Taste A. Warte jedes Mal, bis die Zahl durchgelaufen ist. Schau auf die Zahl und auf die Variable „Punkte“ unter dem Simulator.",
        "Zähle in 5er-Schritten statt in 1er-Schritten.",
        "Bei Taste B fehlt noch etwas: Setze „Punkte“ wieder auf 0.",
      ],
      zusatz: "Zeige „Gewonnen!“, sobald „Punkte“ 10 erreicht. Den Vergleich dafür findest du im Bereich „Logik“.",
      luecke: true,
    },
    workspace: arbeitsraumMitVariablen(
      [{ id: "zaehler-punkte", name: "Punkte", type: "Zahl" }],
      [deklariereZahl("zaehler-decl", "zaehler-punkte", 0)],
      block("codelia_on_start", "zaehler-start"),
      dauerhaft(
        "zaehler-immer",
        wenn(
          "zaehler-wenn-a",
          taste("zaehler-a", "a"),
          kette(
            aendereZahl("zaehler-plus", "zaehler-punkte", 1),
            zeigeZahl("zaehler-zeige", zahlVariable("zaehler-lies", "zaehler-punkte")),
          ),
        ),
        wennLeer("zaehler-wenn-b", taste("zaehler-b", "b")),
        warte("zaehler-pause", 30),
      ),
    ),
  },
  {
    id: "reihe-05-wuerfel",
    name: "Würfel",
    beschreibung: "Schütteln würfelt eine Zahl von 1 bis 6.",
    stufe: "standard",
    reihe: {
      nummer: 5,
      ziel: "Du erzeugst Zufallszahlen und merkst sie dir in einer Variablen.",
      schritte: [
        "Klicke auf „Ausprobieren“. Zuerst läuft der Text „Schuettle mich“ durch; im Simulator dauert das gut 10 Sekunden. Schüttle dann den Calliope (im Simulator: Knopf „Schütteln“).",
        "Mache einen Würfel mit 10 Seiten.",
        "Würfle 20-mal und zähle: Wie oft kommt die höchste Zahl? Warte jedes Mal, bis die Zahl durchgelaufen ist.",
      ],
      zusatz: "Zeige bei einer 6 zusätzlich ein Herz. Du brauchst dafür „wenn“ und einen Vergleich aus dem Bereich „Logik“.",
    },
    workspace: arbeitsraumMitVariablen(
      [{ id: "wuerfel-wurf", name: "Wurf", type: "Zahl" }],
      [deklariereZahl("wuerfel-decl", "wuerfel-wurf", 0)],
      block("codelia_on_start", "wuerfel-start"),
      zeigeText("wuerfel-hinweis", "Schuettle mich"),
      dauerhaft(
        "wuerfel-immer",
        wenn(
          "wuerfel-wenn",
          geschuettelt("wuerfel-geste"),
          kette(
            setzeZahl("wuerfel-setze", "wuerfel-wurf", zufallszahl("wuerfel-zufall", zahl("wuerfel-von", 1), zahl("wuerfel-bis", 6))),
            zeigeZahl("wuerfel-zeige", zahlVariable("wuerfel-lies", "wuerfel-wurf")),
          ),
        ),
        warte("wuerfel-pause", 30),
      ),
    ),
  },
  {
    id: "reihe-06-nachtlicht",
    name: "Nachtlicht",
    beschreibung: "Bei Dunkelheit gehen die LEDs an. Im Teil „sonst“ fehlt etwas.",
    stufe: "standard",
    reihe: {
      nummer: 6,
      ziel: "Du entscheidest mit „wenn“ und „sonst“ anhand eines Sensorwerts.",
      schritte: [
        "Klicke auf „Ausprobieren“. Stelle im Simulator den Regler „Umgebungslicht (%)“ auf dunkel. Was passiert?",
        "Im Teil „sonst“ fehlt etwas: Schalte die bunten LEDs aus, wenn es hell ist. Den Block „LEDs aus“ findest du im Bereich „LEDs“.",
        "Ändere die Grenze von 30 auf 60.",
      ],
      zusatz: "Zeige bei Dunkelheit zusätzlich das Bild „Schläft“.",
      luecke: true,
    },
    workspace: arbeitsraum(
      block("codelia_on_start", "nacht-start"),
      dauerhaft(
        "nacht-immer",
        wennSonst(
          "nacht-wenn",
          vergleiche("nacht-vergleich", "LT", licht("nacht-licht"), zahl("nacht-grenze", 30)),
          alleLeds("nacht-an", "#ffffff"),
          null,
        ),
        warte("nacht-pause", 100),
      ),
    ),
  },
  {
    id: "reihe-07-countdown",
    name: "Countdown",
    beschreibung: "Eine Zählschleife zählt von 5 bis 1 herunter.",
    stufe: "standard",
    reihe: {
      nummer: 7,
      ziel: "Du wiederholst Blöcke mit einer Zählschleife.",
      schritte: [
        "Probiere das Programm aus und beobachte die Variable „Sekunde“.",
        "Zähle von 10 bis 1.",
        "Zähle nur jede zweite Zahl (Schritt 2).",
      ],
      zusatz: "Spiele nach dem Countdown einen Ton. Den Bereich „Ton“ schaltest du unter „Erweiterungen“ ein.",
    },
    workspace: arbeitsraumMitVariablen(
      [{ id: "count-sekunde", name: "Sekunde", type: "Zahl" }],
      [deklariereZahl("count-decl", "count-sekunde", 0)],
      block("codelia_on_start", "count-start"),
      zaehleSchleife(
        "count-schleife",
        "count-sekunde",
        5,
        1,
        1,
        kette(
          zeigeZahl("count-zeige", zahlVariable("count-lies", "count-sekunde")),
          warte("count-warte", 500),
        ),
      ),
      zeigeText("count-los", "Los!"),
    ),
  },
  {
    id: "reihe-08-text-zahl",
    name: "Text und Zahl",
    beschreibung: "Variablen vom Typ Text und Zahl, und die Umwandlung dazwischen.",
    stufe: "standard",
    reihe: {
      nummer: 8,
      ziel: "Du unterscheidest Text und Zahl und wandelst zwischen beiden um.",
      schritte: [
        "Klicke auf „Ausprobieren“. Schau dann auf die drei Variablen unter dem Simulator. Welchen Typ hat jede?",
        "Ersetze „Mia“ und das Alter durch deine Angaben.",
        "Setze „Eingabe“ auf „abc“ und probiere es aus. Was meldet der Simulator, und warum? Die Meldung kommt erst, wenn beide Sätze über die Matrix gelaufen sind. Das dauert gut 20 Sekunden.",
      ],
      zusatz: "Rechne dein Alter in Monate um.",
    },
    workspace: arbeitsraumMitVariablen(
      [
        { id: "tz-name", name: "Name", type: "Text" },
        { id: "tz-alter", name: "Alter", type: "Zahl" },
        { id: "tz-eingabe", name: "Eingabe", type: "Text" },
      ],
      [
        deklariereText("tz-decl-name", "tz-name", "Mia"),
        deklariereZahl("tz-decl-alter", "tz-alter", 14),
        deklariereText("tz-decl-eingabe", "tz-eingabe", "41"),
      ],
      block("codelia_on_start", "tz-start"),
      zeigeText("tz-zeige-name", verbinde("tz-join-name", text("tz-name-a", "Ich bin "), textVariable("tz-name-lies", "tz-name"))),
      zeigeText(
        "tz-zeige-alter",
        verbinde("tz-join-alter", text("tz-alter-a", "Ich bin "), zahlVariable("tz-alter-lies", "tz-alter"), text("tz-alter-b", " Jahre alt")),
      ),
      zeigeZahl(
        "tz-zeige-summe",
        rechne("tz-summe", "ADD", zahlAusText("tz-umwandeln", textVariable("tz-eingabe-lies", "tz-eingabe")), zahl("tz-eins", 1)),
      ),
    ),
  },
  {
    id: "reihe-09-orakel",
    name: "Orakel",
    beschreibung: "Eine Liste mit Antworten; Taste A wählt eine zufällig aus.",
    stufe: "standard",
    reihe: {
      nummer: 9,
      ziel: "Du speicherst mehrere Werte in einer Liste und greifst über die Position darauf zu.",
      schritte: [
        "Klicke auf „Ausprobieren“. Warte, bis der Text „Frag mich“ durchgelaufen ist, und drücke dann A: Der Calliope antwortet zufällig. Warte vor dem nächsten Druck, bis die Antwort durchgelaufen ist.",
        "Füge der Liste eine weitere Antwort hinzu. Klicke am Block „erzeuge Liste mit“ auf das Zahnrad und füge ein Feld hinzu. Ziehe aus dem Bereich „Text“ einen Textblock in das neue Feld und schreibe die Antwort hinein. Muss dafür noch etwas anderes im Programm geändert werden?",
        "Warum steht im Programm „Länge der Liste“ minus 1? Tipp: Die erste Position in einer Liste ist die 0.",
      ],
      zusatz: "Zeige zusätzlich die Nummer der Antwort an.",
    },
    workspace: arbeitsraumMitVariablen(
      [
        { id: "orakel-antworten", name: "Antworten", type: "Liste" },
        { id: "orakel-nummer", name: "Nummer", type: "Zahl" },
      ],
      [
        deklariereListe("orakel-decl-liste", "orakel-antworten", listeMit("orakel-liste", "Ja", "Nein", "Vielleicht", "Frag spaeter")),
        deklariereZahl("orakel-decl-nummer", "orakel-nummer", 0),
      ],
      block("codelia_on_start", "orakel-start"),
      zeigeText("orakel-hinweis", "Frag mich"),
      dauerhaft(
        "orakel-immer",
        wenn(
          "orakel-wenn",
          taste("orakel-a", "a"),
          kette(
            setzeZahl(
              "orakel-setze",
              "orakel-nummer",
              zufallszahl(
                "orakel-zufall",
                zahl("orakel-von", 0),
                rechne("orakel-minus", "MINUS", listenLaenge("orakel-laenge", listenVariable("orakel-liste-lies", "orakel-antworten")), zahl("orakel-eins", 1)),
              ),
            ),
            zeigeText(
              "orakel-zeige",
              listenElement("orakel-element", listenVariable("orakel-liste-lies2", "orakel-antworten"), zahlVariable("orakel-nummer-lies", "orakel-nummer")),
            ),
          ),
        ),
        warte("orakel-pause", 30),
      ),
    ),
  },
  {
    id: "reihe-10-funk",
    name: "Funk-Nachrichten",
    beschreibung: "A schickt eine Nachricht per Funk; angekommene Nachrichten erscheinen auf der Matrix.",
    stufe: "standard",
    reihe: {
      nummer: 10,
      ziel: "Du verschickst und empfängst Nachrichten per Funk.",
      schritte: [
        "Beide Calliope brauchen dieselbe Funkgruppe. Im Simulator hilft der „Funk-Testpartner“. Er steht unten im Simulator, sobald das Programm Funkblöcke hat. Stelle dort dieselbe „Gruppe“ ein wie im Programm.",
        "Klicke auf „Ausprobieren“ und drücke A: Die Nachricht geht an alle in der Gruppe.",
        "Ändere die Nachricht und wähle eine eigene Gruppe, damit sich nicht alle stören. Stelle sie auch beim „Funk-Testpartner“ ein.",
      ],
      zusatz: "Schicke mit Taste B eine zweite Nachricht.",
    },
    workspace: arbeitsraum(
      block("codelia_on_start", "funk-start"),
      funkGruppe("funk-gruppe", 1),
      zeigeText("funk-hinweis", "Funk"),
      dauerhaft(
        "funk-immer",
        wenn("funk-wenn-a", taste("funk-a", "a"), kette(funkSenden("funk-senden", "Hallo!"), bild("funk-ja", "YES"))),
        wenn("funk-wenn-da", block("codelia_radio_available", "funk-da"), zeigeText("funk-zeige", block("codelia_radio_receive", "funk-lies"))),
        warte("funk-pause", 30),
      ),
    ),
  },
  {
    id: "reihe-11-funktion",
    name: "Eigene Funktion",
    beschreibung: "Eine Funktion fasst Blöcke zusammen, die mehrfach gebraucht werden.",
    stufe: "standard",
    reihe: {
      nummer: 11,
      ziel: "Du fasst Blöcke zu einer eigenen Funktion zusammen und rufst sie mehrmals auf.",
      schritte: [
        "Probiere das Programm aus. Der Block „Herzschlag“ steht dreimal unter „Beim Start“, aber nur einmal in der Funktion.",
        "Ändere die Wartezeiten in der Funktion. Alle drei Aufrufe verhalten sich dann anders.",
        "Ersetze die drei Aufrufe durch eine Schleife. Tipp: Den Block „wiederhole“ findest du im Bereich „Kontrolle“.",
      ],
      zusatz: "Baue eine zweite Funktion „Aus“, die das Bild löscht und die bunten LEDs ausschaltet.",
    },
    workspace: arbeitsraumMitFunktionen(
      [
        funktionDefinition(
          "funktion-def",
          "Herzschlag",
          20,
          300,
          bild("funktion-klein", "HEART_SMALL"),
          warte("funktion-warte-klein", 200),
          bild("funktion-gross", "HEART"),
          warte("funktion-warte-gross", 200),
        ),
      ],
      block("codelia_on_start", "funktion-start"),
      zeigeText("funktion-los", "Los"),
      funktionAufruf("funktion-aufruf-1", "Herzschlag"),
      funktionAufruf("funktion-aufruf-2", "Herzschlag"),
      funktionAufruf("funktion-aufruf-3", "Herzschlag"),
    ),
  },
];
