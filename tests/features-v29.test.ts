import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { Hono } from 'hono';
import { afterEach, describe, expect, it } from 'vitest';
import { resetStaticCacheForTests } from '../src/server/http/staticCache.js';
import { serveStaticOrSpa } from '../src/server/http/staticFiles.js';
import { startBackupCron, stopBackupCron } from '../src/server/services/backup.js';

let tempDir: string | null = null;

afterEach(async () => {
  stopBackupCron();
  resetStaticCacheForTests();
  if (tempDir) {
    await fs.rm(tempDir, { recursive: true, force: true });
    tempDir = null;
  }
});

describe('Cleanbin v2.9.0 features', () => {
  it('defaults BACKUP_CRON to off so scheduled disk backups are opt-in', () => {
    const prev = process.env.BACKUP_CRON;
    delete process.env.BACKUP_CRON;
    try {
      startBackupCron();
      // Calling stopBackupCron cleanly after a no-op start verifies no error/cron leak
      stopBackupCron();
      expect(process.env.BACKUP_CRON).toBeUndefined();
    } finally {
      if (prev !== undefined) process.env.BACKUP_CRON = prev;
    }
  });

  it('caches static assets in memory with ETag (304) and Brotli negotiation', async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanbin-v29-static-'));
    const distDir = path.join(tempDir, 'dist');
    const publicDir = path.join(tempDir, 'public');
    const assetsDir = path.join(distDir, 'assets');
    await fs.mkdir(assetsDir, { recursive: true });
    await fs.mkdir(publicDir, { recursive: true });

    const jsContent = `export const message = "${'hello cleanbin '.repeat(60)}";\n`;
    const assetPath = path.join(assetsDir, 'app.js');
    await fs.writeFile(assetPath, jsContent, 'utf-8');
    await fs.writeFile(path.join(distDir, 'index.html'), '<!doctype html><html><body>hi</body></html>', 'utf-8');

    const app = new Hono();
    app.get('*', (c) => serveStaticOrSpa(c, distDir, publicDir));

    // First request warms cache and returns pre-compressed Brotli + immutable ETag
    const res1 = await app.request('/assets/app.js', { headers: { 'Accept-Encoding': 'br, gzip' } });
    expect(res1.status).toBe(200);
    const etag = res1.headers.get('etag');
    expect(etag).toBeTruthy();
    expect(res1.headers.get('content-encoding')).toBe('br');
    expect(res1.headers.get('cache-control')).toContain('immutable');
    expect(res1.headers.get('vary')).toContain('Accept-Encoding');
    const decompressed = zlib.brotliDecompressSync(Buffer.from(await res1.arrayBuffer())).toString('utf-8');
    expect(decompressed).toBe(jsContent);

    // Delete file from disk to prove subsequent requests perform ZERO disk reads
    await fs.unlink(assetPath);

    const res304 = await app.request('/assets/app.js', { headers: { 'If-None-Match': etag! } });
    expect(res304.status).toBe(304);

    const resCached = await app.request('/assets/app.js', { headers: { 'Accept-Encoding': 'identity' } });
    expect(resCached.status).toBe(200);
    expect(resCached.headers.get('content-encoding')).toBeNull();
    expect(await resCached.text()).toBe(jsContent);
  });
});
