import { parseBluetoothHex } from "./bluetoothHex";

const SERVICE = "e97dd91d-251d-470a-a062-fa1922dfa9a8";
const CHARACTERISTIC = "e97d3b10-251d-470a-a062-fa1922dfa9a8";

type BluetoothStatus = "getrennt" | "verbindet" | "verbunden" | "uebertraegt";

interface BleCharacteristic extends EventTarget {
  value?: DataView;
  startNotifications(): Promise<BleCharacteristic>;
  writeValueWithoutResponse(value: BufferSource): Promise<void>;
}
interface BleDevice extends EventTarget {
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<{ getPrimaryService(uuid: string): Promise<{ getCharacteristic(uuid: string): Promise<BleCharacteristic> }> }>;
    disconnect(): void;
  };
}
interface BleApi {
  requestDevice(options: { filters: { namePrefix: string }[]; optionalServices: string[] }): Promise<BleDevice>;
}

export function webBluetoothUnterstuetzt(): boolean {
  return typeof navigator !== "undefined" && Boolean((navigator as Navigator & { bluetooth?: BleApi }).bluetooth) && window.isSecureContext;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export class CalliopeBluetooth {
  private device: BleDevice | null = null;
  private characteristic: BleCharacteristic | null = null;
  private pending: { predicate: (bytes: Uint8Array) => boolean; resolve: (bytes: Uint8Array) => void; reject: (error: Error) => void; timer: number } | null = null;
  private busy = false;
  private expectedDisconnect = false;

  constructor(private callbacks: {
    onStatus: (status: BluetoothStatus) => void;
    onProgress: (progress: number) => void;
    onError: (message: string) => void;
  }) {}

  async verbinden(): Promise<void> {
    if (!webBluetoothUnterstuetzt()) return;
    this.callbacks.onStatus("verbindet");
    try {
      // requestDevice must run directly from the click handler.
      const api = (navigator as Navigator & { bluetooth: BleApi }).bluetooth;
      const device = await api.requestDevice({
        filters: [
          { namePrefix: "Calliope" }, { namePrefix: "CALLIOPE" }, { namePrefix: "calliope" },
          { namePrefix: "BBC micro:bit" }, { namePrefix: "micro:bit" },
        ],
        optionalServices: [SERVICE],
      });
      if (!device.gatt) throw new Error("Das gewählte Gerät bietet keine Bluetooth-Dienste an.");
      this.device = device;
      this.expectedDisconnect = false;
      device.addEventListener("gattserverdisconnected", this.onDisconnected);
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(SERVICE);
      const characteristic = await service.getCharacteristic(CHARACTERISTIC);
      this.characteristic = await characteristic.startNotifications();
      this.characteristic.addEventListener("characteristicvaluechanged", this.onNotification);
      this.callbacks.onStatus("verbunden");
    } catch (error) {
      this.trennen();
      if (error instanceof DOMException && error.name === "NotFoundError") return;
      this.callbacks.onError(error instanceof Error ? `Bluetooth-Verbindung fehlgeschlagen: ${error.message}` : "Bluetooth-Verbindung fehlgeschlagen.");
    }
  }

  trennen(): void {
    this.rejectPending(new Error("Die Bluetooth-Verbindung wurde getrennt."));
    this.characteristic?.removeEventListener("characteristicvaluechanged", this.onNotification);
    this.characteristic = null;
    this.device?.removeEventListener("gattserverdisconnected", this.onDisconnected);
    this.device?.gatt?.disconnect();
    this.device = null;
    this.busy = false;
    this.callbacks.onStatus("getrennt");
  }

  private onDisconnected = (): void => {
    const expected = this.expectedDisconnect;
    this.trennen();
    if (!expected) this.callbacks.onError("Bluetooth-Verbindung unterbrochen. Starte den Bluetooth-Modus mit dreimal Reset und verbinde erneut.");
  };

  private onNotification = (event: Event): void => {
    const characteristic = event.target as BleCharacteristic;
    if (!characteristic.value || !this.pending) return;
    const bytes = new Uint8Array(characteristic.value.buffer, characteristic.value.byteOffset, characteristic.value.byteLength);
    if (!this.pending.predicate(bytes)) return;
    const pending = this.pending;
    this.pending = null;
    clearTimeout(pending.timer);
    pending.resolve(bytes.slice());
  };

  private rejectPending(error: Error): void {
    if (!this.pending) return;
    const pending = this.pending;
    this.pending = null;
    clearTimeout(pending.timer);
    pending.reject(error);
  }

  private async command(bytes: Uint8Array, predicate: (response: Uint8Array) => boolean, timeout = 5000): Promise<Uint8Array> {
    if (!this.characteristic) throw new Error("Der Calliope ist nicht verbunden.");
    if (this.pending) throw new Error("Eine Bluetooth-Anfrage läuft bereits.");
    const response = new Promise<Uint8Array>((resolve, reject) => {
      const timer = window.setTimeout(() => this.rejectPending(new Error("Keine Antwort vom Calliope über Bluetooth.")), timeout);
      this.pending = { predicate, resolve, reject, timer };
    });
    try {
      await this.characteristic.writeValueWithoutResponse(bytes);
    } catch (error) {
      this.rejectPending(error instanceof Error ? error : new Error("Bluetooth-Schreiben fehlgeschlagen."));
    }
    return response;
  }

  async uebertragen(hexDatei: string): Promise<boolean> {
    if (this.busy || !this.characteristic) return false;
    this.busy = true;
    this.expectedDisconnect = false;
    this.callbacks.onStatus("uebertraegt");
    this.callbacks.onProgress(0);
    try {
      const image = parseBluetoothHex(hexDatei);
      const status = await this.command(Uint8Array.of(0xee), (bytes) => bytes[0] === 0xee && bytes.length >= 3);
      if (status[2] !== 0) throw new Error("Der Calliope ist nicht im Bluetooth-Modus. Drücke dreimal Reset und verbinde erneut.");
      const dal = await this.command(Uint8Array.of(0, 1), (bytes) => bytes[0] === 0 && bytes[1] === 1 && bytes.length >= 18);
      if (hex(dal.slice(10, 18)) !== hex(image.dalHash)) {
        throw new Error("Die Firmware auf dem Calliope passt nicht zur Codelia-Datei. Übertrage einmal per USB oder mit der offiziellen Calliope-App.");
      }
      await this.command(Uint8Array.of(0, 0), (bytes) => bytes[0] === 0 && bytes[1] === 0 && bytes.length >= 18);
      const program = await this.command(Uint8Array.of(0, 2), (bytes) => bytes[0] === 0 && bytes[1] === 2 && bytes.length >= 18);
      const deviceStart = ((program[2] << 24) | (program[3] << 16) | (program[4] << 8) | program[5]) >>> 0;
      if (deviceStart !== image.codeStart) {
        throw new Error("Der Programmbereich des Calliope passt nicht. Übertrage einmal per USB oder mit der offiziellen Calliope-App.");
      }

      for (let start = 0; start < image.packets.length; start += 4) {
        const block = image.packets.slice(start, start + 4);
        const segment = block[block.length - 1].segment;
        while (block.length < 4) block.push({ address: 0, segment, data: new Uint8Array(16).fill(0xff) });
        let acknowledged = false;
        for (let attempt = 0; attempt < 3 && !acknowledged; attempt++) {
          // The firmware acknowledges one complete block of four 20-byte packets.
          const ack = new Promise<Uint8Array>((resolve, reject) => {
            const timer = window.setTimeout(() => this.rejectPending(new Error("Bluetooth-Übertragung hat nicht geantwortet.")), 7000);
            this.pending = { predicate: (bytes) => bytes[0] === 1 && bytes.length >= 2, resolve, reject, timer };
          });
          try {
            for (let index = 0; index < 4; index++) {
              const packet = block[index];
              const address = index === 1 ? segment : packet.address;
              const payload = Uint8Array.of(1, address >>> 8, address & 0xff, (start + index) & 0xff, ...packet.data);
              await this.characteristic.writeValueWithoutResponse(payload);
            }
          } catch (error) {
            this.rejectPending(error instanceof Error ? error : new Error("Bluetooth-Schreiben fehlgeschlagen."));
          }
          const answer = await ack;
          if (answer[1] === 0xff) acknowledged = true;
          else if (answer[1] !== 0xaa) throw new Error("Der Calliope hat die Übertragung abgelehnt.");
        }
        if (!acknowledged) throw new Error("Der Calliope hat einen Datenblock mehrfach abgelehnt.");
        this.callbacks.onProgress(Math.min((start + 4) / image.packets.length, 1));
      }
      this.expectedDisconnect = true;
      await this.characteristic.writeValueWithoutResponse(Uint8Array.of(2));
      this.callbacks.onProgress(1);
      return true;
    } catch (error) {
      this.expectedDisconnect = false;
      this.callbacks.onError(error instanceof Error ? error.message : "Bluetooth-Übertragung fehlgeschlagen.");
      return false;
    } finally {
      this.busy = false;
      if (this.device?.gatt?.connected) this.callbacks.onStatus("verbunden");
    }
  }
}
