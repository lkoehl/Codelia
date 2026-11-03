// Erzeugt docs/LERNREIHE.md aus den Texten der Lernreihe (src/project/lernreihe.ts) und den
// Hinweisen für Lehrkräfte (scripts/lernreihe-hinweise.mjs). So können beide nicht auseinanderlaufen:
// npm run check:regressions vergleicht die Datei mit einer frisch erzeugten.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lernreihe } from '../src/project/lernreihe.ts';
import { HINWEISE } from './lernreihe-hinweise.mjs';

// Die Absätze, die in jedem Begleitblatt gleich bleiben. Als eigene Listen, damit scripts/textcheck.mjs auch
// die Namen darin gegen die Oberfläche prüfen kann.
export const EINLEITUNG = [
  'Elf kleine Programme für den Calliope mini 3, geschrieben für Klasse 9 und 10 ohne Vorkenntnisse. Sie bauen aufeinander auf, jedes hat eine Aufgabenkarte in Codelia (Ziel, Schritte, Zusatzaufgabe).',
  '**Richtwerte, noch nicht im Unterricht erprobt:** Pro Programm sind 10 bis 20 Minuten gedacht. Sie brauchen keinen Calliope: Fast alles lässt sich im Simulator lösen. Die eine Ausnahme ist die Zusatzaufgabe von Programm 3 (A und B zusammen drücken): Die Maus hält nur eine Taste. Am Computer lässt sie sich im Simulator nicht ausprobieren, am Tablet wahrscheinlich mit zwei Fingern (nicht geprüft), am Calliope sicher. Mit Gerät kommt das Übertragen dazu (Chrome oder Edge am Computer, sonst die .hex-Datei auf das Laufwerk „MINI“).',
  '**Am Gerät noch nicht geprüft:** Die Programme wurden am Rechner getestet (Simulator und Python-Test), aber noch nicht auf einem echten Calliope mini 3. Das gilt besonders für Programm 5 (Schütteln), Programm 6 (bunte LEDs und Lichtmessung mit der Matrix) und Programm 10 (Funk, dafür braucht man zwei Calliope). Bitte diese drei vor der Stunde einmal ausprobieren.',
  'So öffnen Schülerinnen und Schüler ein Programm: **Projekte → Beispiele → Lernreihe → Öffnen**. Es entsteht ein eigenes Projekt, das Startprogramm lässt sich über „Zurücksetzen“ in der Aufgabenkarte jederzeit wiederherstellen. Wer ein Programm schon begonnen hat, kommt beim erneuten Öffnen zu seinem Stand zurück.',
  'Programme „mit Lücke“ enthalten absichtlich einen leeren Block, der ergänzt werden soll. Die Lösungen stehen unten; sie sind nicht in Codelia selbst hinterlegt.',
];

export const ALLGEMEINE_HINWEISE = [
  'Texte, die auf der LED-Matrix laufen, ohne Umlaute und ß schreiben: Die Matrix kann sie nicht zeigen.',
  'Unter dem Simulator zeigt eine Leiste alle Variablen mit Typ und Wert; sie erscheint, sobald das Programm gestartet wurde. Mit „Tempo“ auf „Schritt für Schritt“ und der Schaltfläche „Weiter“ lässt sich jeder Block einzeln ausführen; bei einem Fehler bleibt der betroffene Block markiert.',
  'Text und Zahlen laufen Spalte für Spalte über die Matrix, und das Programm wartet, bis sie durch sind. Im Simulator braucht eine Ziffer etwa 1,5 Sekunden, ein Satz 7 bis 14 Sekunden. In dieser Zeit merkt sich das Programm höchstens einen Tastendruck oder ein Schütteln: Mehrere schnelle Drücke zählen als einer. Am Calliope vermutlich ebenso (nicht am Gerät geprüft).',
  'Die Beamer-Ansicht (Symbol in der Kopfleiste) vergrößert Oberfläche und Blöcke für die Projektion.',
  'Eigene Aufgaben mit eingeschränktem Werkzeugkasten: siehe docs/EINRICHTUNG-LEHRKRAEFTE.md.',
];

export function baueDoku() {
  const zeilen = [];
  const z = (...t) => zeilen.push(...t);
  z('<!-- Diese Datei wird erzeugt: npm run docs:lernreihe. Texte ändern in src/project/lernreihe.ts oder scripts/lernreihe-hinweise.mjs. -->', '');
  z('# Lernreihe: Begleitblatt für Lehrkräfte', '');
  for (const absatz of EINLEITUNG) z(absatz, '');
  z('## Überblick', '', '| Nr. | Programm | Kern | Voraussetzung |', '|---|---|---|---|');
  for (const b of lernreihe) {
    const h = HINWEISE[b.id];
    z(`| ${b.reihe.nummer} | ${b.name}${b.reihe.luecke ? ' (mit Lücke)' : ''} | ${h.begriffe.join(', ')} | ${h.voraussetzung} |`);
  }
  z('');
  for (const b of lernreihe) {
    const h = HINWEISE[b.id];
    z(`## ${b.reihe.nummer}. ${b.name}${b.reihe.luecke ? ' (mit Lücke)' : ''}`, '');
    z(`**Ziel:** ${b.reihe.ziel}`, '');
    z(`**Voraussetzung:** ${h.voraussetzung}. **Stufe in Codelia:** ${b.stufe === 'einsteiger' ? 'Einsteiger' : 'Standard'}.`, '');
    z('**Aufgaben für die Klasse:**', '');
    b.reihe.schritte.forEach((s, i) => z(`${i + 1}. ${s}`));
    z('');
    if (b.reihe.zusatz) z(`**Zusatzaufgabe:** ${b.reihe.zusatz}`, '');
    z(`**Erwartetes Ergebnis:** ${h.erwartet}`, '');
    z('**Typische Stolpersteine:**', '');
    h.stolpersteine.forEach((s) => z(`- ${s}`));
    z('');
    z(`**Lösung:** ${h.loesung}`, '');
    z(`**Differenzierung:** ${h.differenzierung}`, '');
  }
  z('## Hinweise für alle Programme', '');
  for (const hinweis of ALLGEMEINE_HINWEISE) z(`- ${hinweis}`);
  z('');
  return zeilen.join('\n');
}

// Aufruf von der Kommandozeile: schreibt die Datei.
if (process.argv[2] === '--schreiben') {
  // npm führt Skripte im Projektordner aus.
  writeFileSync(join(process.cwd(), 'docs', 'LERNREIHE.md'), baueDoku());
  console.log('docs/LERNREIHE.md geschrieben.');
}
