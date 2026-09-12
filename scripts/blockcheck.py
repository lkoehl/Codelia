"""Syntaxprüfung für den von Blockly erzeugten Code.

Liest das Ergebnis von blockcheck.mjs von der Standardeingabe und lässt jeden
erzeugten Code von Pythons eigenem Compiler prüfen. Namen müssen dafür nicht
existieren — geprüft wird ausschließlich die Syntax, und genau darum geht es:
ein Syntaxfehler bricht auf dem Board sofort ab, noch bevor irgendetwas
sichtbar wird.
"""

import json
import sys

daten = json.load(sys.stdin)
fehlerhaft = []

for typ, code in sorted(daten["programme"].items()):
    try:
        compile(code, f"<{typ}>", "exec")
    except SyntaxError as fehler:
        fehlerhaft.append((typ, f"Zeile {fehler.lineno}: {fehler.msg}"))

erzeugungsfehler = daten.get("fehler", [])
simfehler = daten.get("simFehler", [])
anzahl = len(daten["programme"])

print(f"{anzahl} Blöcke und Beispiele geprüft")
if daten.get("uebersprungen"):
    print(f"übersprungen (weder Anweisung noch Wert): {', '.join(daten['uebersprungen'])}")

if erzeugungsfehler:
    print(f"\n{len(erzeugungsfehler)} Block/Blöcke erzeugen gar keinen Code:")
    for eintrag in erzeugungsfehler:
        print(f"  {eintrag['typ']}: {eintrag['meldung']}")

if fehlerhaft:
    print(f"\n{len(fehlerhaft)} Block/Blöcke erzeugen ungültiges Python:")
    for typ, meldung in fehlerhaft:
        print(f"  {typ}: {meldung}")

if simfehler:
    print(f"\n{len(simfehler)} Block/Blöcke erzeugen keinen gültigen Simulatorcode:")
    for eintrag in simfehler:
        print(f"  {eintrag['typ']}: {eintrag['meldung']}")

if erzeugungsfehler or fehlerhaft or simfehler:
    sys.exit(1)

print("Alle erzeugen gültiges Python und gültigen Simulatorcode.")
