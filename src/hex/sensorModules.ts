// Zusatzdateien, die nur dann in die .hex kommen, wenn ein entsprechender
// Sensorblock benutzt wird. Der normale Speicher bleibt dadurch frei.
// Beide Treiber verwenden die offizielle Pinbelegung des Calliope mini 3.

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

export const sensorModules: Record<string, string> = {
  "scd40.py": scd40,
  "ultraschallsensor.py": ultraschallsensor,
};
