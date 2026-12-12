// Minimal PNG encoder for raw RGB/RGBA image buffers, with no external
// dependencies. Used to persist ExecuTorch's raw ImageBuffer output (which
// has no built-in file-encoding helper) as keyframe images on disk.
//
// Produces valid PNGs using uncompressed ("stored") DEFLATE blocks, since
// a real DEFLATE compressor isn't available here either and PNG requires
// the IDAT stream to be a valid zlib/DEFLATE stream regardless of whether
// it's actually compressed.

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

function makeCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}
const CRC_TABLE = makeCrcTable();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]!) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

function concat(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function u32be(value: number): Uint8Array {
  return new Uint8Array([
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ]);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new Uint8Array(type.split('').map(c => c.charCodeAt(0)));
  const typeAndData = concat([typeBytes, data]);
  return concat([u32be(data.length), typeAndData, u32be(crc32(typeAndData))]);
}

// Wraps raw bytes in a minimal valid zlib stream using only uncompressed
// ("stored") DEFLATE blocks (max 65535 bytes each).
function zlibStore(raw: Uint8Array): Uint8Array {
  const blocks: Uint8Array[] = [];
  const MAX_BLOCK = 65535;
  let offset = 0;
  if (raw.length === 0) {
    blocks.push(new Uint8Array([1, 0, 0, 0xff, 0xff]));
  }
  while (offset < raw.length) {
    const remaining = raw.length - offset;
    const size = Math.min(MAX_BLOCK, remaining);
    const isFinal = offset + size >= raw.length;
    const len = size;
    const nlen = ~len & 0xffff;
    const header = new Uint8Array([
      isFinal ? 1 : 0,
      len & 0xff,
      (len >>> 8) & 0xff,
      nlen & 0xff,
      (nlen >>> 8) & 0xff,
    ]);
    blocks.push(header, raw.subarray(offset, offset + size));
    offset += size;
  }
  const zlibHeader = new Uint8Array([0x78, 0x01]);
  const checksum = u32be(adler32(raw));
  return concat([zlibHeader, ...blocks, checksum]);
}

export type EncodeRgbaToPngOptions = {
  /** Number of channels in `data`: 3 for RGB, 4 for RGBA. */
  channels: 3 | 4;
};

/**
 * Encodes a raw HWC pixel buffer (RGB or RGBA, 8-bit per channel) as a PNG
 * file's bytes.
 */
export function encodeRgbaToPng(
  data: Uint8Array,
  width: number,
  height: number,
  options: EncodeRgbaToPngOptions,
): Uint8Array {
  const { channels } = options;
  const colorType = channels === 4 ? 6 : 2;

  const ihdr = concat([
    u32be(width),
    u32be(height),
    new Uint8Array([8, colorType, 0, 0, 0]),
  ]);

  const stride = width * channels;
  const raw = new Uint8Array(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + stride);
    raw[rowStart] = 0; // filter type: None
    raw.set(data.subarray(y * stride, y * stride + stride), rowStart + 1);
  }

  const idatData = zlibStore(raw);

  return concat([
    PNG_SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', idatData),
    chunk('IEND', new Uint8Array(0)),
  ]);
}
