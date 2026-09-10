# Firmware

## calliope-v3.hex

MicroPython-Firmware für den Calliope mini 3. **Nicht selbst gebaut, sondern übernommen.**

- Herkunft: `calliope-edu/calliope-mini-python-editor`, Pfad `src/micropython/main/calliope-v3.hex`
- Firmware-Version laut `src/micropython/micropython.ts`: **2.1.2b**
- Gebaut aus: `calliope-edu/micropython-calliope-mini-v3`, Branch `oct24-mini3`
- CODAL-Target: `calliope-edu/codal-microbit-v2`, Branch `v0.2.67-calliope-rc1_b`
- Board-ID für microbit-fs: `0x9903`
- Größe: 1.247.702 Bytes, Dateisystembereich 20.480 Bytes
- Lizenz: MIT

Es gibt **keine** Release-Artefakte in den Calliope-Repos. Diese Datei ist die einzige
uns bekannte fertig gebaute Firmware. Sie wird bewusst mit eingecheckt, damit das Projekt
ohne ARM-Toolchain baubar und offline lauffähig ist.

Selbst bauen ist möglich (Branch `oct24-mini3`, `make -C src`, braucht
`arm-none-eabi-gcc` 10.3 und CMake) — nur nötig, wenn Änderungen an der Firmware
gewünscht sind, etwa zusätzliche eingefrorene Module.
