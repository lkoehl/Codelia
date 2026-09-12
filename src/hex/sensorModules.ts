// Zusatzdateien, die nur dann in die .hex kommen, wenn ein entsprechender
// Sensor- oder Aktorblock benutzt wird. Der normale Speicher bleibt dadurch
// frei. Alle Treiber verwenden die offizielle Pinbelegung des Calliope mini 3.

const scd40 = `# SCD40 am Grove A0 (I2C)
from calliopemini import *
import time

_ADRESSE = 0x62
_co2 = 0
_temperatur = 0
_luftfeuchtigkeit = 0
_letzte_messung = 0

def _befehl(wert):
    i2c.write(_ADRESSE, bytes(((wert >> 8) & 255, wert & 255)), False)

def _woerter(anzahl):
    daten = i2c.read(_ADRESSE, anzahl * 3)
    if len(daten) < anzahl * 3:
        return []
    return [int.from_bytes(daten[index * 3:index * 3 + 2], 'big') for index in range(anzahl)]

def _bereit():
    _befehl(0xE4B8)
    time.sleep_ms(1)
    daten = i2c.read(_ADRESSE, 3)
    return len(daten) == 3 and (int.from_bytes(daten[:2], 'big') & 0x07ff) > 0

def _messen():
    global _co2, _temperatur, _luftfeuchtigkeit, _letzte_messung
    jetzt = running_time()
    if jetzt - _letzte_messung < 5000 or not _bereit():
        return
    _letzte_messung = jetzt
    _befehl(0xEC05)
    time.sleep_ms(1)
    werte = _woerter(3)
    if len(werte) != 3:
        return
    _co2 = werte[0]
    _temperatur = round(-45 + 175 * werte[1] / 65536, 1)
    _luftfeuchtigkeit = round(100 * werte[2] / 65536, 1)

def get_co2():
    _messen()
    return _co2

def get_temperature():
    _messen()
    return _temperatur

def get_relative_humidity():
    _messen()
    return _luftfeuchtigkeit

_befehl(0x21B1)
`;

const ultraschallsensor = `# Grove-Ultraschallsensor am Grove A1 (C16/RX)
from calliopemini import *
import machine
import time

_letzter_abstand = 20

def measure_in_cm(pin):
    global _letzter_abstand
    pin.write_digital(0)
    time.sleep_us(2)
    pin.write_digital(1)
    time.sleep_us(20)
    pin.write_digital(0)
    dauer = machine.time_pulse_us(pin, 1, 50000)
    if dauer > 0:
        _letzter_abstand = round(dauer * 0.01758)
    time.sleep_ms(50)
    return _letzter_abstand
`;

// Calliope mini ServoBoard: C15, C14, C9 und C8 liegen an den vier
// dreipoligen Servo-Buchsen. Ein Servo erwartet alle 20 ms einen Puls; der
// Calliope-PWM-Wert beschreibt dessen Tastverhältnis auf 0..1023.
const servoboard = `# Calliope mini ServoBoard
from calliopemini import *

_PERIODE_US = 20000
_NEUTRAL_US = 1500
_WINKEL_MIN_US = 500
_WINKEL_MAX_US = 2500
_DREHUNG_US = 500

_pins = {
    15: pin15,
    14: pin14,
    9: pin9,
    8: pin8,
}

def _pin(anschluss):
    return _pins.get(anschluss, pin15)

def _puls(anschluss, mikrosekunden):
    # set_analog_period erwartet Millisekunden; begrenzen schützt zugleich
    # gegen ungültige Benutzereingaben und gegen write_analog-Fehler.
    wert = int(max(0, min(_PERIODE_US, mikrosekunden)) * 1023 // _PERIODE_US)
    pin = _pin(anschluss)
    pin.set_analog_period(20)
    pin.write_analog(wert)

def angle(anschluss, grad):
    grad = int(max(0, min(180, grad)))
    _puls(anschluss, _WINKEL_MIN_US + grad * (_WINKEL_MAX_US - _WINKEL_MIN_US) // 180)

def rotate(anschluss, richtung, prozent):
    prozent = int(max(0, min(100, prozent)))
    richtung = 1 if richtung >= 0 else -1
    _puls(anschluss, _NEUTRAL_US + richtung * prozent * _DREHUNG_US // 100)

def stop(anschluss):
    _puls(anschluss, _NEUTRAL_US)
`;

export const sensorModules: Record<string, string> = {
  "scd40.py": scd40,
  "ultraschallsensor.py": ultraschallsensor,
  "servoboard.py": servoboard,
};
