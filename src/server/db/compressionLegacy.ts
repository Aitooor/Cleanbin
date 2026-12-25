import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { getConfig } from '../config.js';

export const brotliCompressAsync = promisify(zlib.brotliCompress);
export const brotliDecompressAsync = promisify(zlib.brotliDecompress);
export const gzipAsync = promisify(zlib.gzip);
export const gunzipAsync = promisify(zlib.unzip);

export const BIN_TAG_RAW = 0x00;
export const BIN_TAG_BROTLI = 0x01;
export const BIN_TAG_GZIP = 0x02;

export interface CompactCompressedPayload {
  payload: string | Buffer;
  rawBytes: number;
  storedBytes: number;
}

export interface DecodedPayloadResult {
  content: string;
  isCompact: boolean;
  legacyMeta?: Record<string, unknown>;
}

export function measureStoredBytes(stored: string | Buffer | Uint8Array | null | undefined): number {
  if (!stored) return 0;
  if (Buffer.isBuffer(stored) || stored instanceof Uint8Array) return stored.byteLength;
  return Buffer.byteLength(stored, 'utf-8');
}

export async function compressPayload(json: string): Promise<string> {
  const { compression } = getConfig();
  const raw = Buffer.from(json, 'utf-8');
  if (compression.type === 'none') return raw.toString('base64');
  if (compression.type === 'gzip') return (await gzipAsync(raw)).toString('base64');
  const compressed = await brotliCompressAsync(raw, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: compression.quality,
      [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
    },
  });
  return compressed.toString('base64');
}

export async function decompressBufferAuto(buf: Buffer): Promise<string> {
  if (buf.length === 0) return '{}';
  const first = buf[0];
  if (first === 0x7b || first === 0x20 || first === 0x0a || first === 0x0d) {
    try {
      const text = buf.toString('utf-8');
      JSON.parse(text);
      return text;
    } catch {
      // Fall through to decompression attempts
    }
  }
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    return (await gunzipAsync(buf)).toString('utf-8');
  }
  try {
    return (await brotliDecompressAsync(buf)).toString('utf-8');
  } catch {
    return (await gunzipAsync(buf)).toString('utf-8');
  }
}

export async function decompressPayload(encoded: string): Promise<string> {
  return decompressBufferAuto(Buffer.from(encoded, 'base64'));
}
