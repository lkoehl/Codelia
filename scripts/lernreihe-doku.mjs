// Erzeugt docs/LERNREIHE.md aus den Texten der Lernreihe (src/project/lernreihe.ts) und den
// Hinweisen für Lehrkräfte (scripts/lernreihe-hinweise.mjs). So können beide nicht auseinanderlaufen:
// npm run check:regressions vergleicht die Datei mit einer frisch erzeugten.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lernreihe } from '../src/project/lernreihe.ts';
import { HINWEISE } from './lernreihe-hinweise.mjs';

export function baueDoku() {
  const zeilen = [];
  const z = (...t) => zeilen.push(...t);
  z('<!-- Diese Datei wird erzeugt: npm run docs:lernreihe. Texte ändern in src/project/lernreihe.ts oder scripts/lernreihe-hinweise.mjs. -->', '');
  z('# Lernreihe: Begleitblatt für Lehrkräfte', '');
  z('Elf kleine Programme für den Calliope mini 3, geschrieben für Klasse 9 und 10 ohne Vorkenntnisse. Sie bauen aufeinander auf, jedes hat eine Aufgabenkarte in Codelia (Ziel, Schritte, Zusatzaufgabe).', '');
  z('**Richtwerte, noch nicht im Unterricht erprobt:** Pro Programm sind 10 bis 20 Minuten gedacht. Sie brauchen keinen Calliope: Alles lässt sich im Simulator lösen; mit Gerät kommt das Übertragen dazu (Chrome oder Edge am Computer, sonst die .hex-Datei auf das Laufwerk „MINI“).', '');
  z('So öffnen Schülerinnen und Schüler ein Programm: **Projekte → Beispiele → Lernreihe → Öffnen**. Es entsteht ein eigenes Projekt, das Startprogramm lässt sich über „Zurücksetzen“ in der Aufgabenkarte jederzeit wiederherstellen. Wer ein Programm schon begonnen hat, kommt beim erneuten Öffnen zu seinem Stand zurück.', '');
  z('Programme „mit Lücke“ enthalten absichtlich einen leeren Block, der ergänzt werden soll. Die Lösungen stehen unten; sie sind nicht in Codelia selbst hinterlegt.', '');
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
  z('- Texte, die auf der LED-Matrix laufen, ohne Umlaute und ß schreiben: Die Matrix kann sie nicht zeigen.');
  z('- Unter dem Simulator zeigt eine Leiste alle Variablen mit Typ und Wert. Mit „Tempo → Schritt für Schritt“ lässt sich jeder Block einzeln ausführen; bei einem Fehler bleibt der betroffene Block markiert.');
  z('- Die Beamer-Ansicht (Symbol in der Kopfleiste) vergrößert Oberfläche und Blöcke für die Projektion.');
  z('- Eigene Aufgaben mit eingeschränktem Werkzeugkasten: siehe docs/EINRICHTUNG-LEHRKRAEFTE.md.');
  z('');
  return zeilen.join('\n');
}

// Aufruf von der Kommandozeile: schreibt die Datei.
if (process.argv[2] === '--schreiben') {
  // npm führt Skripte im Projektordner aus.
  writeFileSync(join(process.cwd(), 'docs', 'LERNREIHE.md'), baueDoku());
  console.log('docs/LERNREIHE.md geschrieben.');
}
