/** Reads the MicroPython region table and the filesystem records from a Calliope mini 3 HEX. */
export interface BluetoothFlashImage {
  dalHash: Uint8Array;
  codeStart: number;
  packets: { address: number; segment: number; data: Uint8Array }[];
}

function crc32(bytes: number[]): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function little16(read: (address: number) => number, address: number): number {
  return read(address) | (read(address + 1) << 8);
}

function little32(read: (address: number) => number, address: number): number {
  return (little16(read, address) | (little16(read, address + 2) << 16)) >>> 0;
}

export function parseBluetoothHex(hex: string): BluetoothFlashImage {
  const memory = new Map<number, number>();
  const records: { address: number; data: Uint8Array }[] = [];
  let segment = 0;
  let headerAddress: number | null = null;

  for (const line of hex.split(/\r?\n/)) {
    if (!line) continue;
    if (!/^:[0-9a-f]+$/i.test(line)) throw new Error("Die HEX-Datei enthält eine ungültige Zeile.");
    const bytes = Uint8Array.from(line.slice(1).match(/.{2}/g)!.map((pair) => parseInt(pair, 16)));
    const size = bytes[0];
    if (bytes.length !== size + 5 || (bytes.reduce((sum, byte) => sum + byte, 0) & 0xff) !== 0) {
      throw new Error("Die HEX-Datei enthält eine beschädigte Zeile.");
    }
    const offset = (bytes[1] << 8) | bytes[2];
    const kind = bytes[3];
    const data = bytes.slice(4, 4 + size);
    if (kind === 4) {
      if (size !== 2) throw new Error("Ungültige HEX-Adresse.");
      segment = ((data[0] << 8) | data[1]) << 16;
    } else if (kind === 0 || kind === 0x0d) {
      const address = segment + offset;
      for (let index = 0; index < size; index++) memory.set(address + index, data[index]);
      records.push({ address, data });
      for (let index = 0; index <= size - 16; index++) {
        if (data[index] === 0xfe && data[index + 1] === 0x30 && data[index + 2] === 0x7f && data[index + 3] === 0x59 &&
            data[index + 12] === 0x9d && data[index + 13] === 0xd7 && data[index + 14] === 0xb1 && data[index + 15] === 0xc1) {
          headerAddress = address + index;
        }
      }
    }
  }

  if (headerAddress === null) throw new Error("Die HEX-Datei hat keine MicroPython-Regionstabelle.");
  const read = (address: number) => memory.get(address) ?? 0xff;
  const version = little16(read, headerAddress + 4);
  const tableLength = little16(read, headerAddress + 6);
  const regionCount = little16(read, headerAddress + 8);
  const pageLog2 = little16(read, headerAddress + 10);
  if (version !== 1 || regionCount < 2 || regionCount > 16 || tableLength !== regionCount * 16 || pageLog2 !== 12) {
    throw new Error("Unbekannte MicroPython-Regionstabelle.");
  }

  let dalHash: Uint8Array | null = null;
  let codeStart = -1;
  let codeLength = 0;
  const tableStart = headerAddress - tableLength;
  for (let index = 0; index < regionCount; index++) {
    const address = tableStart + index * 16;
    const id = read(address);
    const hashType = read(address + 1);
    if (id === 2) {
      if (hashType === 1) {
        dalHash = Uint8Array.from({ length: 8 }, (_, i) => read(address + 8 + i));
      } else if (hashType === 2) {
        const hashPointer = little32(read, address + 8);
        const versionBytes: number[] = [];
        for (let i = 0; i < 100; i++) {
          const byte = memory.get(hashPointer + i);
          if (byte === undefined || byte === 0) break;
          versionBytes.push(byte);
        }
        if (!versionBytes.length) throw new Error("Firmware-Hash kann nicht gelesen werden.");
        const hash = crc32(versionBytes);
        dalHash = Uint8Array.of(hash & 0xff, (hash >>> 8) & 0xff, (hash >>> 16) & 0xff, (hash >>> 24) & 0xff, 0, 0, 0, 0);
      }
    } else if (id === 3) {
      codeStart = little16(read, address + 2) << pageLog2;
      codeLength = little32(read, address + 4);
    }
  }
  if (!dalHash || codeStart < 0 || codeLength < 16 || codeLength > 0x10000) {
    throw new Error("Die HEX-Datei unterstützt kein sicheres Bluetooth-Teilflashen.");
  }

  const codeEnd = codeStart + codeLength;
  const packets = records
    .filter((record) => record.address >= codeStart && record.address + record.data.length <= codeEnd)
    .filter((record) => record.data.some((byte) => byte !== 0xff))
    .map((record) => {
      if (record.data.length > 16 || record.address % 16 !== 0) {
        throw new Error("Unbekanntes Format des MicroPython-Dateisystems.");
      }
      // Die letzte MicroPython-Markierung kann eine einzelne Byte-Zeile sein.
      // Die Calliope-App sendet die Originallänge dieses Datensatzes.
      return { address: record.address & 0xffff, segment: record.address >>> 16, data: record.data };
    });
  if (packets.length === 0 || packets.length > 2000 || packets[0].address + (packets[0].segment << 16) !== codeStart) {
    throw new Error("Das Programm kann nicht teilweise übertragen werden.");
  }
  return { dalHash, codeStart, packets };
}
