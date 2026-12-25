import fs from 'node:fs/promises';
import path from 'node:path';
import type { Context } from 'hono';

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

interface StaticAsset {
  body: Buffer;
  contentType: string;
  immutable: boolean;
}

async function tryServeFile(rootDir: string, urlPath: string): Promise<StaticAsset | null> {
  const safeRel = path.posix.normalize(urlPath).replace(/^\/+/, '');
  if (!safeRel || safeRel.includes('..')) return null;

  const fullPath = path.resolve(rootDir, safeRel);
  const resolvedRoot = path.resolve(rootDir);
  if (!fullPath.startsWith(resolvedRoot + path.sep)) return null;

  try {
    const stat = await fs.stat(fullPath);
    if (!stat.isFile()) return null;
    const body = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    return {
      body,
      contentType: MIME_BY_EXT[ext] || 'application/octet-stream',
      immutable: safeRel.startsWith('assets/'),
    };
  } catch {
    return null;
  }
}

export async function serveStaticOrSpa(
  c: Context,
  clientDistDir: string,
  publicDir: string
): Promise<Response> {
  const reqPath = c.req.path;

  if (reqPath !== '/') {
    const fromDist = await tryServeFile(clientDistDir, reqPath);
    if (fromDist) {
      c.header('Content-Type', fromDist.contentType);
      if (fromDist.immutable) {
        c.header('Cache-Control', 'public, max-age=31536000, immutable');
      }
      return c.body(new Uint8Array(fromDist.body));
    }

    const fromPublic = await tryServeFile(publicDir, reqPath);
    if (fromPublic) {
      c.header('Content-Type', fromPublic.contentType);
      return c.body(new Uint8Array(fromPublic.body));
    }
  }

  const indexFile = await tryServeFile(clientDistDir, 'index.html');
  if (indexFile) {
    c.header('Content-Type', 'text/html; charset=utf-8');
    c.header('Cache-Control', 'no-cache');
    return c.body(new Uint8Array(indexFile.body));
  }

  return c.text('Cleanbin frontend build not found. Run `npm run build` first.', 503);
}
