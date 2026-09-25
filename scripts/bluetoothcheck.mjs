import assert from 'node:assert/strict';
import { buildHex } from '../src/hex/buildHex.ts';
import { parseBluetoothHex } from '../src/device/bluetoothHex.ts';
import { CalliopeBluetooth } from '../src/device/bluetooth.ts';

const first = buildHex('from calliopemini import *\ndisplay.show(Image.HEART)\n').hex;
const second = buildHex('from calliopemini import *\ndisplay.show(Image.SQUARE)\n').hex;
const image = parseBluetoothHex(first);
const nextImage = parseBluetoothHex(second);
assert.equal(image.codeStart, 0x6d000);
assert.deepEqual(image.dalHash, nextImage.dalHash);
assert.notDeepEqual(image.packets[0].data, nextImage.packets[0].data);
assert.ok(image.packets.length > 0 && image.packets.length < 2000);
assert.throws(() => parseBluetoothHex(first.replace(':10000000', ':10000001')), /beschädigte Zeile/);

const writes = [];
class Characteristic extends EventTarget {
  value;
  packetCount = 0;
  hashMismatch = false;
  async startNotifications() { return this; }
  async writeValueWithoutResponse(value) {
    const data = Uint8Array.from(value);
    writes.push(data);
    const notify = (bytes) => queueMicrotask(() => {
      this.value = new DataView(Uint8Array.from(bytes).buffer);
      this.dispatchEvent(new Event('characteristicvaluechanged'));
    });
    if (data[0] === 0xee) notify([0xee, 0, 0]);
    if (data[0] === 0 && data[1] === 1) notify([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, ...(this.hashMismatch ? new Array(8).fill(0) : image.dalHash)]);
    if (data[0] === 0 && data[1] === 0) notify([0, 0, ...new Array(16).fill(0)]);
    if (data[0] === 0 && data[1] === 2) notify([0, 2, 0, 6, 0xd0, 0, ...new Array(12).fill(0)]);
    if (data[0] === 1 && ++this.packetCount % 4 === 0) notify([1, 0xff]);
  }
}
const characteristic = new Characteristic();
class Device extends EventTarget {
  name = 'Calliope mini 3';
  gatt = {
    connected: false,
    connect: async () => {
      this.gatt.connected = true;
      return { getPrimaryService: async () => ({ getCharacteristic: async () => characteristic }) };
    },
    disconnect: () => { this.gatt.connected = false; },
  };
}
const device = new Device();
globalThis.window = { isSecureContext: true, setTimeout, clearTimeout };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { bluetooth: { requestDevice: async () => device } } });
const statuses = [];
const errors = [];
const progress = [];
const ble = new CalliopeBluetooth({ onStatus: (value) => statuses.push(value), onProgress: (value) => progress.push(value), onError: (error) => errors.push(error) });
await ble.verbinden();
assert.equal(statuses.at(-1), 'verbunden');
assert.equal(await ble.uebertragen(first), true);
assert.equal(errors.length, 0);
assert.equal(progress.at(-1), 1);
assert.deepEqual(writes.slice(0, 4).map((data) => Array.from(data)), [[0xee], [0, 1], [0, 0], [0, 2]]);
assert.equal(writes.at(-1)[0], 2);
assert.equal(writes.filter((data) => data[0] === 1).length, Math.ceil(image.packets.length / 4) * 4);
assert.equal(writes.find((data) => data[0] === 1 && data[4] === 0xfd)?.length, 5);
assert.equal(await ble.uebertragen(second), true);
characteristic.hashMismatch = true;
const packetCountBeforeMismatch = writes.filter((data) => data[0] === 1).length;
assert.equal(await ble.uebertragen(first), false);
assert.match(errors.at(-1), /Firmware.*passt nicht/);
assert.equal(writes.filter((data) => data[0] === 1).length, packetCountBeforeMismatch);
ble.trennen();
console.log('Bluetooth-HEX und Teilflash-Protokoll geprüft.');
