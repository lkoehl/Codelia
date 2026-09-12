# Calliope mini 3 — Hardware- und API-Referenz

Stand: 2026-09-10. Diese Datei ist die Faktenbasis für den Entwurf der Blöcke.
Alle Pin-Angaben stammen aus dem Quellcode des CODAL-Targets, gegen das die von uns
verwendete Firmware gebaut wurde — nicht aus Marketingmaterial.

**Quelle Pin-Mapping:** `calliope-edu/codal-microbit-v2`, Branch `v0.2.67-calliope-rc1_b`,
Datei `model/MicroBitIO.h`. Gegengeprüft gegen Branch `calliope` (Stand 2026-04-30):
die Pin-Defines sind identisch.

**Quelle MicroPython-Pinobjekte:** `calliope-edu/micropython-calliope-mini-v3`,
Branch `oct24-mini3`, Dateien `src/codal_port/microbit_pin.c` und `modmicrobit.c`.

> ⚠️ Der **master**-Branch von `micropython-calliope-mini-v3` ist NICHT der Calliope-Port.
> Er zeigt auf das micro:bit-v2-Target und enthält keine Calliope-Pins. Immer `oct24-mini3`
> als Referenz nehmen.

## Chips

| Rolle | Chip | Details |
|---|---|---|
| Anwendungsprozessor | Nordic nRF52833 | Cortex-M4F, 64 MHz, 512 KB Flash, 128 KB RAM |
| USB-Interface | Nordic nRF52820 | erzeugt das USB-Massenspeicher-Laufwerk und CMSIS-DAP |

Anschluss: USB-C. Board-ID gegenüber DAPLink/microbit-fs: **`0x9903`** (identisch mit micro:bit v2).

Am USB meldet sich der mini 3 als DAPLink-Gerät mit **VID `0x0D28`, PID `0x0204`** —
ebenfalls dieselbe Kennung wie beim micro:bit v2. Das ist der Filter für
`navigator.usb.requestDevice()`. Geprüft gegen `calliope-edu/CalliopeWebUSBFlasher`.
Die älteren mini 1 und 2 nutzen stattdessen einen Segger J-Link (`0x1366`) mit einem
anderen Protokoll; sie sind hier bewusst nicht unterstützt.

## Pins, die aus MicroPython erreichbar sind

Import: `from calliopemini import *`

> ⚠️ **Korrektur (2026-09-10, gegen den Firmware-Quellcode verifiziert):** Das
> Hauptmodul der mini-3-Firmware heißt **`calliopemini`**, nicht `microbit`.
> Belege: `modmicrobit.c` registriert `MP_REGISTER_MODULE(MP_QSTR_calliopemini, …)`,
> `main.c` importiert bei fehlender `main.py` mit
> `mp_import_all(… MP_QSTR_calliopemini …)`, und das eingefrorene
> `modules/neopixel.py` nutzt `from calliopemini import ws2812_write`.
> Ein `microbit`-Alias existiert nicht. Programme mit
> `from microbit import *` werfen auf dem Board einen ImportError.

| MicroPython-Name | logisch | nRF52833 | Funktion auf dem Board | Besonderheit |
|---|---|---|---|---|
| `pin0` | P0 | P0.02 | Bananenstecker 0 | Touch, analog |
| `pin1` | P1 | P0.03 | Bananenstecker 1 | Touch, analog |
| `pin2` | P2 | P0.04 | Bananenstecker 2 | Touch, analog |
| `pin3` | P3 | **P1.03** | Bananenstecker 3 | Touch. **Calliope-Abweichung** (micro:bit: P0.31) |
| `pin4` | P4 | P0.28 | Pinleiste | analog, **= COL_1 der LED-Matrix** |
| `pin5` | P5 | P0.14 | Taste A | |
| `pin6` | P6 | P1.05 | Pinleiste | **= COL_4** |
| `pin7` | P7 | P0.11 | Pinleiste | **= COL_2** |
| `pin8` | P8 | P0.10 | Pinleiste | frei |
| `pin9` | P9 | P0.09 | Pinleiste | frei |
| `pin10` | P10 | P0.30 | Pinleiste | analog, **= COL_5** |
| `pin11` | P11 | P0.23 | Taste B | |
| `pin12` | P12 | P0.12 | Pinleiste | frei |
| `pin13` | P13 | P0.17 | Pinleiste | SPI SCK |
| `pin14` | P14 | P0.01 | Pinleiste | SPI MISO |
| `pin15` | P15 | P0.13 | Pinleiste | SPI MOSI |
| `pin_A1_RX` | P16 | **P0.29** | Grove-Buchse A1 | analog. **Calliope-Abweichung**, Name folgt MakeCode |
| `pin_A1_TX` | P17 | P1.02 | Grove-Buchse A1 | **Calliope-Zusatz** |
| `pin18` | P18 | P0.31 | | **= COL_3**, Anzeigemodus |
| `pin_A0_SCL` | P19 | P0.26 | Grove-Buchse A0 | externes I2C SCL |
| `pin_A0_SDA` | P20 | P1.00 | Grove-Buchse A0 | externes I2C SDA |
| `pin_logo` | 30 | P1.04 | Touch-Fläche | nur Touch |
| `pin_speaker` | 31 | P0.00 | Piezo-Lautsprecher MLT-8530 | |
| `pin_RGB` | 21 | P0.07 | Datenleitung der 3 RGB-LEDs | **Calliope-Zusatz** |
| `pin_M0_DIR` | 22 | P1.01 | Motor A IN1 | **Calliope-Zusatz** |
| `pin_M0_SPEED` | 23 | P0.27 | Motor A IN2 | **Calliope-Zusatz** |
| `pin_M1_DIR` | 24 | P1.07 | Motor B IN1 | **Calliope-Zusatz** |
| `pin_M1_SPEED` | 25 | P1.09 | Motor B IN2 | **Calliope-Zusatz** |
| `pin_M_MODE` | 26 | P1.06 | DRV8835 MODE-Leitung | **Calliope-Zusatz** |

### Konflikt LED-Matrix ↔ Pins

`pin4`, `pin6`, `pin7`, `pin10` und `pin18` liegen auf Spaltenleitungen der LED-Matrix.
Wer sie als GPIO benutzt, muss vorher `display.off()` aufrufen, sonst flackert es oder
die Werte sind Müll. **Blöcke, die diese Pins anbieten, müssen das automatisch mitgenerieren
oder den Nutzer warnen.**

## Fest verdrahtet, nicht als Pin-Objekt erreichbar

| Funktion | nRF52833 |
|---|---|
| LED-Matrix Zeilen ROW1–5 | P0.21, P0.22, P0.15, P0.24, P0.19 |
| LED-Matrix Spalten COL1–5 | P0.28, P0.11, P0.31, P1.05, P0.30 |
| Internes I2C (Lage-/Kompasssensor) | SDA P0.16, SCL P0.08, DataReady P0.25 |
| Mikrofon | MIC_IN P0.05, RUN_MIC P0.20 |
| UART | TX P0.06, RX P1.08 |

## Verfügbare MicroPython-Module

Bestätigt durch Dateiliste in `src/codal_port/` des Branches `oct24-mini3`.
Die API ist die von **micro:bit MicroPython 2.x** — die offizielle micro:bit-Python-Doku gilt
damit auch hier, bis auf die Calliope-Zusatzpins oben.

| Modul | Wichtigste Aufrufe |
|---|---|
| `display` | `show()`, `scroll()`, `set_pixel()`, `get_pixel()`, `clear()`, `on()`, `off()`, `read_light_level()`, `rotate()` |
| `Image` | Konstanten (`Image.HEART`, `Image.HAPPY`, …) und eigene Bilder aus Strings |
| `button_a` / `button_b` | `is_pressed()`, `was_pressed()`, `get_presses()` |
| Pin-Objekte | `read_digital()`, `write_digital()`, `read_analog()`, `write_analog()`, `set_analog_period()`, `is_touched()`, `set_touch_mode()`, `touch_calibrate()` |
| `accelerometer` | `get_x/y/z()`, `get_values()`, `current_gesture()`, `is_gesture()`, `was_gesture()` |
| `compass` | `heading()`, `get_x/y/z()`, `calibrate()`, `is_calibrated()` |
| `microphone` | `sound_level()`, `sound_level_db()`, `current_event()`, `was_event()`, `set_threshold()` |
| `music` | `play()`, `pitch()`, `set_tempo()`, eingebaute Melodien |
| `audio` | `play()`, `Sound.*`, `AudioFrame` |
| `speech` | `say()`, `sing()`, `pronounce()` |
| `radio` | `on()`, `off()`, `config()`, `send()`, `receive()` |
| `neopixel` | `NeoPixel(pin, anzahl)` — als eingefrorenes Modul vorhanden (`modules/neopixel.py`) |
| `log` | Datenlogger auf den Massenspeicher |
| `machine`, `os`, `power`, `utime` | System |
| global | `sleep()`, `running_time()`, `temperature()`, `panic()`, `reset()` |

## Welche Python-Module es wirklich gibt

Gegen `src/codal_port/mpconfigport.h` und `manifest.py` des Branches `oct24-mini3` geprüft.

**Vorhanden:** `calliopemini` (Hauptmodul), `audio`, `music`, `speech`, `radio`, `neopixel`
(einziges eingefrorenes Modul), `machine`, `os`, `power`, `log`, `time`/`utime`, `random`.

**Nicht vorhanden:** alles andere aus der CPython-Standardbibliothek — insbesondere
**`numbers`**, `collections`, `json`, `re`. `math` ist ungeprüft: In `mpconfigport.h`
steht kein `MICROPY_PY_MATH`, der Wert kommt also aus den Port-Vorgaben. Vor dem Bau
eines Wurzel- oder Sinus-Blocks am Gerät nachsehen.

> ⚠️ **Falle mit Blockly-Standardblöcken.** Manche erzeugen Importe, die es nur in
> CPython gibt. Der Block „ändere Variable um" schreibt von Haus aus
> `from numbers import Number` an den Programmanfang — auf dem Board bricht das
> Programm damit sofort mit einem ImportError ab, bevor irgendetwas sichtbar wird.
> `src/blocks/generator.ts` überschreibt diesen Block deshalb und prüft zusätzlich
> jede erzeugte Importzeile gegen die obige Liste.

## Rezepte für die Calliope-Zusatzhardware

Diese beiden sind aus dem Quellcode **abgeleitet, aber noch nicht am Gerät verifiziert.**
Vor dem Entwurf der zugehörigen Blöcke am echten mini 3 prüfen.

### RGB-LEDs (3 Stück, WS2812)

```python
from calliopemini import *
import neopixel

rgb = neopixel.NeoPixel(pin_RGB, 3)
rgb[0] = (255, 0, 0)
rgb.show()
```

Das eingefrorene `neopixel.py` bietet `fill()`, `clear()`, `write()` und `show()`
(`show` ist ein Alias auf `write`), dazu Indexzugriff und `len()`.

### Motoren (TI DRV8835)

Der DRV8835 kennt zwei Betriebsarten. Die Benennung `_DIR` / `_SPEED` in der Firmware legt
den PHASE/ENABLE-Modus nahe: `MODE` auf 1, `DIR` gibt digital die Richtung vor, `SPEED`
bekommt ein PWM-Signal.

```python
from calliopemini import *

pin_M_MODE.write_digital(1)      # PHASE/ENABLE-Modus
pin_M0_DIR.write_digital(0)      # Richtung
pin_M0_SPEED.write_analog(512)   # Tempo 0..1023
```

**Zu verifizieren:** ob `MODE` wirklich 1 sein muss, ob `DIR` 0/1 vorwärts/rückwärts ist,
und ob die PWM-Frequenz (`set_analog_period()`) angepasst werden muss, damit die Motoren
nicht pfeifen.

Die Motorblöcke des Editors gehen von genau dieser Annahme aus. Ihr Tempo kommt als
0 bis 100 herein und wird über eine erzeugte Hilfsfunktion auf 0 bis 1023 gespreizt und
dabei begrenzt — `write_analog()` wirft außerhalb dieses Bereichs einen ValueError, was
das Programm auf dem Board sofort beenden würde. Stellt sich die Betriebsart als anders
heraus, ist nur `codelia_motor_fahren` in `src/blocks/generator.ts` zu ändern.

### ServoBoard (4 Servos, 2 Gleichstrommotoren)

Das Calliope mini ServoBoard wird rückseitig auf die Pinleiste gesteckt. Sein
4×AAA-Batteriefach versorgt Board und Calliope; für die Servos ist **VCC** die
Standardstellung des Schalters, **VM** nur bei zu langsamen Servos. Die Pfeile
an den Buchsen zeigen auf GND: dort gehört das braune bzw. schwarze Servokabel
hin, rot ist Versorgung und orange/gelb das Signal.

| Buchse am ServoBoard | MicroPython-Pin | Lage bei Blick auf die Buchsenseite |
|---|---|---|
| Servo | `pin15` / C15 | links oben |
| Servo | `pin14` / C14 | links unten |
| Servo | `pin9` / C9 | rechts oben |
| Servo | `pin8` / C8 | rechts unten |
| Gleichstrommotor M0 | `pin_M0_DIR`, `pin_M0_SPEED` | Schraubklemme M0 |
| Gleichstrommotor M1 | `pin_M1_DIR`, `pin_M1_SPEED` | Schraubklemme M1 |

Der Codelia-Treiber setzt für jeden Servo-Pin eine PWM-Periode von 20 ms und
verwendet zunächst 500–2500 µs für 0–180°. Bei Rundum-Servos bedeutet 1500 µs
Stopp, 1000 bzw. 2000 µs volle Drehung. Diese Werte sind übliche Startwerte;
Endlagen und Neutralstellung müssen mit den mitgelieferten Servos noch am Gerät
bestätigt werden. Das ServoBoard erlaubt höchstens vier gleichzeitig bewegte
Aktoren (Servos und Gleichstrommotoren zusammen).

## Ungeklärt

- **Lichtsensor:** Der mini 3 hat keinen eigenen. `display.read_light_level()` nutzt die
  LED-Matrix als Sensor — sollte funktionieren, am Gerät prüfen.
- **Temperatur:** `temperature()` liefert die Chiptemperatur des nRF52833, nicht die
  Raumtemperatur. Im Block-Text ehrlich benennen.
- **Gyroskop:** Die Herstellerdoku nennt eines, die MicroPython-API bietet keinen Zugriff.
  Für Blöcke vorerst ignorieren.
- **Jacdac:** Keine MicroPython-Unterstützung. Ignorieren.
