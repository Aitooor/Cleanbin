import type { Context } from 'hono';
import { type CachedStaticAsset, getStaticAsset } from './staticCache.js';

function matchesIfNoneMatch(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  return header.split(',').some((token) => {
    const trimmed = token.trim();
    return trimmed === '*' || trimmed === etag || trimmed === `W/${etag}`;
  });
}

function sendAsset(c: Context, asset: CachedStaticAsset, forceNoCache = false): Response {
  c.header('Content-Type', asset.contentType);
  c.header('ETag', asset.etag);
  c.header('Cache-Control', !forceNoCache && asset.immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
  if (asset.compressible) c.header('Vary', 'Accept-Encoding');

  if (matchesIfNoneMatch(c.req.header('if-none-match'), asset.etag)) {
    return c.body(null, 304);
  }

  const accept = (c.req.header('accept-encoding') || '').toLowerCase();
  if (asset.brotli && accept.includes('br')) {
    c.header('Content-Encoding', 'br');
    return c.body(asset.brotli);
  }
  if (asset.gzip && accept.includes('gzip')) {
    c.header('Content-Encoding', 'gzip');
    return c.body(asset.gzip);
  }
  return c.body(asset.raw);
}

export async function serveStaticOrSpa(
  c: Context,
  clientDistDir: string,
  publicDir: string
): Promise<Response> {
  const reqPath = c.req.path;

  if (reqPath !== '/') {
    const fromDist = await getStaticAsset(clientDistDir, reqPath);
    if (fromDist) return sendAsset(c, fromDist);

    const fromPublic = await getStaticAsset(publicDir, reqPath);
    if (fromPublic) return sendAsset(c, fromPublic, true);
  }

  const indexFile = await getStaticAsset(clientDistDir, 'index.html');
  if (indexFile) return sendAsset(c, indexFile, true);

  return c.text('Cleanbin frontend build not found. Run `npm run build` first.', 503);
}
