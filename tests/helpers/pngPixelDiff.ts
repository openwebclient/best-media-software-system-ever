import zlib from 'node:zlib';

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** Decoded 8-bit RGBA PNG pixel buffer and dimensions. */
export interface DecodedPng {
  width: number;
  height: number;
  rgba: Uint8Array;
}

/** Clean-room zero-dependency PNG decoder (8-bit RGB/RGBA, filters 0–4) -> RGBA Uint8Array. */
export function decodePngBuffer(buffer: Buffer | Uint8Array): DecodedPng {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG buffer: signature mismatch.');
  }
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks: Buffer[] = [];

  while (pos + 12 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? 0;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const raw = new Uint8Array(height * stride);

  for (let y = 0; y < height; y += 1) {
    const filter = inflated[y * (stride + 1)];
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const val = inflated[srcOff + x] ?? 0;
      const left = x >= bpp ? (raw[dstOff + x - bpp] ?? 0) : 0;
      const up = y > 0 ? (raw[dstOff - stride + x] ?? 0) : 0;
      const upLeft = x >= bpp && y > 0 ? (raw[dstOff - stride + x - bpp] ?? 0) : 0;
      if (filter === 0) raw[dstOff + x] = val;
      else if (filter === 1) raw[dstOff + x] = (val + left) & 0xff;
      else if (filter === 2) raw[dstOff + x] = (val + up) & 0xff;
      else if (filter === 3) raw[dstOff + x] = (val + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) raw[dstOff + x] = (val + paethPredictor(left, up, upLeft)) & 0xff;
      else throw new Error(`Unsupported PNG filter type ${filter}`);
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, p = 0; i < width * height; i += 1, p += bpp) {
    rgba[i * 4] = raw[p] ?? 0;
    rgba[i * 4 + 1] = raw[p + 1] ?? 0;
    rgba[i * 4 + 2] = raw[p + 2] ?? 0;
    rgba[i * 4 + 3] = bpp === 4 ? (raw[p + 3] ?? 255) : 255;
  }
  return { width, height, rgba };
}

/** Tolerance thresholds for RGBA pixel-diff comparison. */
export interface ComparePngOptions {
  channelThreshold?: number;
  maxDiffRatio?: number;
}

/** Summary report produced by comparing two decoded PNG frames. */
export interface ComparePngResult {
  width: number;
  height: number;
  totalPixels: number;
  diffPixels: number;
  diffRatio: number;
  passed: boolean;
  reason?: string;
}

/** Exact per-pixel RGBA visual regression comparator for headless Chromium PNG screenshots. */
export function comparePngBuffers(
  actualBuf: Buffer | Uint8Array,
  expectedBuf: Buffer | Uint8Array,
  { channelThreshold = 8, maxDiffRatio = 0.015 }: ComparePngOptions = {},
): ComparePngResult {
  const a = decodePngBuffer(actualBuf);
  const b = decodePngBuffer(expectedBuf);
  if (a.width !== b.width || a.height !== b.height) {
    return {
      width: a.width,
      height: a.height,
      totalPixels: a.width * a.height,
      diffPixels: a.width * a.height,
      diffRatio: 1,
      passed: false,
      reason: `Dimension mismatch: ${a.width}x${a.height} vs ${b.width}x${b.height}`,
    };
  }
  const totalPixels = a.width * a.height;
  let diffPixels = 0;
  for (let i = 0; i < totalPixels * 4; i += 4) {
    const dr = Math.abs((a.rgba[i] ?? 0) - (b.rgba[i] ?? 0));
    const dg = Math.abs((a.rgba[i + 1] ?? 0) - (b.rgba[i + 1] ?? 0));
    const db = Math.abs((a.rgba[i + 2] ?? 0) - (b.rgba[i + 2] ?? 0));
    const da = Math.abs((a.rgba[i + 3] ?? 0) - (b.rgba[i + 3] ?? 0));
    if (dr > channelThreshold || dg > channelThreshold || db > channelThreshold || da > channelThreshold) {
      diffPixels += 1;
    }
  }
  const diffRatio = totalPixels > 0 ? Number((diffPixels / totalPixels).toFixed(6)) : 0;
  return {
    width: a.width,
    height: a.height,
    totalPixels,
    diffPixels,
    diffRatio,
    passed: diffRatio <= maxDiffRatio,
  };
}

function crc32Buf(buf: Buffer | Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i] ?? 0;
    for (let j = 0; j < 8; j += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32Buf(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/** Generates a valid solid-color RGBA PNG buffer for unit-testing pixel-diff assertions. */
export function buildSolidPng(
  width: number,
  height: number,
  rgba: readonly [number, number, number, number] = [15, 23, 42, 255],
): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 4);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      raw[row + 1 + x * 4] = rgba[0];
      raw[row + 1 + x * 4 + 1] = rgba[1];
      raw[row + 1 + x * 4 + 2] = rgba[2];
      raw[row + 1 + x * 4 + 3] = rgba[3];
    }
  }
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}
