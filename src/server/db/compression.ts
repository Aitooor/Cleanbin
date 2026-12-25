import zlib from 'node:zlib';
import { getConfig, type SqlEngineType } from '../config.js';
import {
  BIN_TAG_BROTLI,
  BIN_TAG_GZIP,
  BIN_TAG_RAW,
  brotliCompressAsync,
  brotliDecompressAsync,
  type CompactCompressedPayload,
  compressPayload,
  type DecodedPayloadResult,
  decompressBufferAuto,
  decompressPayload,
  gunzipAsync,
  gzipAsync,
  measureStoredBytes,
} from './compressionLegacy.js';

export type { CompactCompressedPayload, DecodedPayloadResult };
export { compressPayload, decompressBufferAuto, decompressPayload, measureStoredBytes };

async function compressSqlite(raw: Buffer, type: string, quality: number): Promise<CompactCompressedPayload> {
  const rawBytes = raw.length;
  const rawBlob = Buffer.concat([Buffer.from([BIN_TAG_RAW]), raw]);
  if (type === 'none' || rawBytes <= 12) return { payload: rawBlob, rawBytes, storedBytes: rawBlob.length };
  if (type === 'gzip') {
    const gzBlob = Buffer.concat([Buffer.from([BIN_TAG_GZIP]), await gzipAsync(raw, { level: zlib.constants.Z_BEST_COMPRESSION })]);
    const chosen = gzBlob.length < rawBlob.length ? gzBlob : rawBlob;
    return { payload: chosen, rawBytes, storedBytes: chosen.length };
  }
  const br = await brotliCompressAsync(raw, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: quality,
      [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: rawBytes,
    },
  });
  const brBlob = Buffer.concat([Buffer.from([BIN_TAG_BROTLI]), br]);
  const chosen = brBlob.length < rawBlob.length ? brBlob : rawBlob;
  return { payload: chosen, rawBytes, storedBytes: chosen.length };
}

async function compressText(content: string, raw: Buffer, type: string, quality: number): Promise<CompactCompressedPayload> {
  const rawBytes = raw.length;
  const rawTagged = `u0:${content}`;
  const rawTaggedBytes = Buffer.byteLength(rawTagged, 'utf-8');
  if (type === 'none' || rawBytes <= 18) return { payload: rawTagged, rawBytes, storedBytes: rawTaggedBytes };
  if (type === 'gzip') {
    const gzTagged = `gz:${(await gzipAsync(raw, { level: zlib.constants.Z_BEST_COMPRESSION })).toString('base64')}`;
    const gzBytes = Buffer.byteLength(gzTagged, 'utf-8');
    return gzBytes < rawTaggedBytes ? { payload: gzTagged, rawBytes, storedBytes: gzBytes } : { payload: rawTagged, rawBytes, storedBytes: rawTaggedBytes };
  }
  const br = await brotliCompressAsync(raw, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: quality,
      [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: rawBytes,
    },
  });
  const b11Tagged = `b11:${br.toString('base64')}`;
  const b11Bytes = Buffer.byteLength(b11Tagged, 'utf-8');
  return b11Bytes < rawTaggedBytes ? { payload: b11Tagged, rawBytes, storedBytes: b11Bytes } : { payload: rawTagged, rawBytes, storedBytes: rawTaggedBytes };
}

export async function compressContentCompact(content: string, dialect: SqlEngineType = 'sqlite'): Promise<CompactCompressedPayload> {
  const { compression } = getConfig();
  const raw = Buffer.from(content, 'utf-8');
  return dialect === 'sqlite'
    ? compressSqlite(raw, compression.type, compression.quality)
    : compressText(content, raw, compression.type, compression.quality);
}

export async function decompressRowContent(stored: string | Buffer | Uint8Array | null | undefined): Promise<DecodedPayloadResult> {
  if (!stored) return { content: '', isCompact: true };
  if (Buffer.isBuffer(stored) || stored instanceof Uint8Array) {
    const buf = Buffer.isBuffer(stored) ? stored : Buffer.from(stored);
    if (buf.length === 0) return { content: '', isCompact: true };
    if (buf[0] === BIN_TAG_RAW) return { content: buf.subarray(1).toString('utf-8'), isCompact: true };
    if (buf[0] === BIN_TAG_BROTLI) return { content: (await brotliDecompressAsync(buf.subarray(1))).toString('utf-8'), isCompact: true };
    if (buf[0] === BIN_TAG_GZIP) return { content: (await gunzipAsync(buf.subarray(1))).toString('utf-8'), isCompact: true };
    const parsed = JSON.parse(await decompressBufferAuto(buf)) as Record<string, unknown>;
    return { content: typeof parsed.content === 'string' ? parsed.content : '', isCompact: false, legacyMeta: parsed };
  }
  if (stored.startsWith('u0:')) return { content: stored.slice(3), isCompact: true };
  if (stored.startsWith('b11:')) return { content: (await brotliDecompressAsync(Buffer.from(stored.slice(4), 'base64'))).toString('utf-8'), isCompact: true };
  if (stored.startsWith('gz:')) return { content: (await gunzipAsync(Buffer.from(stored.slice(3), 'base64'))).toString('utf-8'), isCompact: true };
  const parsed = JSON.parse(await decompressPayload(stored)) as Record<string, unknown>;
  return { content: typeof parsed.content === 'string' ? parsed.content : '', isCompact: false, legacyMeta: parsed };
}
