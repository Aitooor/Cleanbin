import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const MAX_CACHE_ENTRIES = 64;
const COMPRESS_MIN_BYTES = 256;

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg']);

export interface CachedStaticAsset {
  raw: Uint8Array<ArrayBuffer>;
  brotli: Uint8Array<ArrayBuffer> | null;
  gzip: Uint8Array<ArrayBuffer> | null;
  etag: string;
  contentType: string;
  immutable: boolean;
  compressible: boolean;
}

const toBytes = (buf: Buffer): Uint8Array<ArrayBuffer> =>
  new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);

const assetCache = new Map<string, CachedStaticAsset>();

function rememberAsset(key: string, value: CachedStaticAsset): void {
  if (assetCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = assetCache.keys().next().value;
    if (oldest !== undefined) assetCache.delete(oldest);
  }
  assetCache.set(key, value);
}

export function resetStaticCacheForTests(): void {
  assetCache.clear();
}

export async function getStaticAsset(rootDir: string, urlPath: string): Promise<CachedStaticAsset | null> {
  const safeRel = path.posix.normalize(urlPath).replace(/^\/+/, '');
  if (!safeRel || safeRel.includes('..')) return null;

  const resolvedRoot = path.resolve(rootDir);
  const fullPath = path.resolve(resolvedRoot, safeRel);
  if (!fullPath.startsWith(resolvedRoot + path.sep)) return null;

  const cached = assetCache.get(fullPath);
  if (cached) return cached;

  try {
    const stat = await fs.stat(fullPath);
    if (!stat.isFile()) return null;
    const body = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const compressible = COMPRESSIBLE_EXTS.has(ext) && body.byteLength >= COMPRESS_MIN_BYTES;
    const etag = `"${crypto.createHash('sha1').update(body).digest('base64url').slice(0, 16)}"`;

    let brotli: Uint8Array<ArrayBuffer> | null = null;
    let gzip: Uint8Array<ArrayBuffer> | null = null;
    if (compressible) {
      const brBuf = zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } });
      if (brBuf.byteLength < body.byteLength) brotli = toBytes(brBuf);
      const gzBuf = zlib.gzipSync(body, { level: 6 });
      if (gzBuf.byteLength < body.byteLength) gzip = toBytes(gzBuf);
    }

    const entry: CachedStaticAsset = {
      raw: toBytes(body),
      brotli,
      gzip,
      etag,
      contentType: MIME_BY_EXT[ext] || 'application/octet-stream',
      immutable: safeRel.startsWith('assets/'),
      compressible,
    };
    rememberAsset(fullPath, entry);
    return entry;
  } catch {
    return null;
  }
}
