/**
 * Zero-dependency PKZIP STORE writer and STORE/DEFLATE reader for Music Bundles (.zip).
 * Audio files (MP3/M4A/OGG/OPUS) are already compressed, so STORE is fast and lossless.
 */

export interface ZipInputEntry {
  name: string;
  data: Uint8Array;
}

export interface ZipParsedEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function buildZip(entries: ZipInputEntry[]): Uint8Array {
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression: STORE
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, data);

    // Central directory header (46 bytes + name)
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    centralChunks.push(central);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const chunk of localChunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const chunk of centralChunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  out.set(eocd, cursor);
  return out;
}

export interface ZipParseLimits {
  maxEntries?: number;
  maxEntryBytes?: number;
  maxTotalBytes?: number;
}

const DEFAULT_ZIP_MAX_ENTRIES = 256;
const DEFAULT_ZIP_MAX_ENTRY_BYTES = 64 * 1024 * 1024;
const DEFAULT_ZIP_MAX_TOTAL_BYTES = 256 * 1024 * 1024;

function assertSafeZipEntryName(name: string): void {
  if (!name || name.startsWith('/') || name.includes('\\') || name.includes('\0')) {
    throw new Error(`Unsafe ZIP entry name: ${name}`);
  }
  const segments = name.split('/');
  if (segments.some((seg) => seg === '..')) {
    throw new Error(`Unsafe ZIP entry path traversal: ${name}`);
  }
}

async function inflateRaw(compressed: Uint8Array, maxBytes: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Deflate decompression is not supported in this browser');
  }
  const stream = new Blob([compressed as unknown as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel('ZIP entry exceeds maximum uncompressed size');
        throw new Error('ZIP entry exceeds maximum uncompressed size');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function parseZip(buffer: ArrayBuffer, limits: ZipParseLimits = {}): Promise<ZipParsedEntry[]> {
  const maxEntries = limits.maxEntries ?? DEFAULT_ZIP_MAX_ENTRIES;
  const maxEntryBytes = limits.maxEntryBytes ?? DEFAULT_ZIP_MAX_ENTRY_BYTES;
  const maxTotalBytes = limits.maxTotalBytes ?? DEFAULT_ZIP_MAX_TOTAL_BYTES;

  const bytes = new Uint8Array(buffer);
  if (bytes.length < 22) {
    throw new Error('Invalid ZIP file (too small)');
  }
  const view = new DataView(buffer);

  // Locate End of Central Directory (scan backwards from end)
  let eocdPos = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) throw new Error('Invalid ZIP file (missing EOCD)');

  const totalEntries = view.getUint16(eocdPos + 10, true);
  if (totalEntries > maxEntries) {
    throw new Error('ZIP archive exceeds maximum entry count');
  }
  const centralOffset = view.getUint32(eocdPos + 16, true);
  if (centralOffset > bytes.length) {
    throw new Error('Invalid ZIP central directory offset');
  }

  const results: ZipParsedEntry[] = [];
  let ptr = centralOffset;
  let totalUncompressed = 0;

  for (let i = 0; i < totalEntries; i += 1) {
    if (ptr + 46 > bytes.length) {
      throw new Error('Truncated ZIP central directory header');
    }
    if (view.getUint32(ptr, true) !== 0x02014b50) {
      throw new Error('Invalid ZIP central directory header');
    }
    const method = view.getUint16(ptr + 10, true);
    const expectedCrc = view.getUint32(ptr + 16, true);
    const compSize = view.getUint32(ptr + 20, true);
    const expectedUncompSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    if (ptr + 46 + nameLen + extraLen + commentLen > bytes.length) {
      throw new Error('Truncated ZIP central directory entry');
    }
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    assertSafeZipEntryName(name);
    if (name.endsWith('/')) continue;

    if (localOffset + 30 > bytes.length) {
      throw new Error('Truncated ZIP local file header');
    }
    if (view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error('Invalid ZIP local file header');
    }
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    if (dataStart > bytes.length || dataStart + compSize > bytes.length) {
      throw new Error('Truncated ZIP entry data');
    }
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

    const remainingBudget = maxTotalBytes - totalUncompressed;
    const entryBudget = Math.min(maxEntryBytes, remainingBudget);

    let data: Uint8Array;
    if (method === 0) {
      if (compSize > entryBudget) {
        throw new Error('ZIP entry exceeds maximum uncompressed size');
      }
      data = rawSlice.slice();
    } else if (method === 8) {
      data = await inflateRaw(rawSlice, entryBudget);
    } else {
      throw new Error(`Unsupported ZIP compression method ${method}`);
    }
    if (data.byteLength !== expectedUncompSize) {
      throw new Error(`ZIP entry size mismatch for ${name}`);
    }
    if (crc32(data) !== expectedCrc) {
      throw new Error(`ZIP entry CRC-32 mismatch for ${name}`);
    }
    totalUncompressed += data.byteLength;
    results.push({ name, data });
  }

  return results;
}
