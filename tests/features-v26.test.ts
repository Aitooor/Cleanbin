import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app.js';
import { getDb, resetDbForTests } from '../src/server/db/index.js';
import { resetRateLimitsForTests } from '../src/server/middleware/rateLimit.js';
import { createApiToken } from '../src/server/services/apiTokens.js';
import { createUser } from '../src/server/services/users.js';
import { isValidCustomSlug, normalizeCustomSlug } from '../src/shared/validation.js';

let tempDir: string;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanbin-v26-'));
  process.env.DATA_DIR = tempDir;
  process.env.DATABASE__SAVE_TYPE = 'SQLite';
  process.env.DATABASE__SQLITE_DB_PATH = path.join(tempDir, 'pastes.db');
  process.env.AUTH_SECRET = 'test-secret-for-cleanbin-v26-suite-32bytes';
  process.env.ADMIN_EMAIL = 'admin@example.com';
  process.env.ADMIN_PASSWORD = 'StrongAdminPassword!';
  process.env.COOKIE_SECURE = '0';
  resetRateLimitsForTests();
  await getDb();
});

afterEach(async () => {
  await resetDbForTests();
  await fs.rm(tempDir, { recursive: true, force: true });
});

describe('Cleanbin v2.6.0 features', () => {
  it('validates custom slugs and blocks reserved paths', () => {
    expect(isValidCustomSlug(normalizeCustomSlug('  My-Slug_1 '))).toBe(true);
    expect(isValidCustomSlug('ab')).toBe(false);
    expect(isValidCustomSlug('api')).toBe(false);
    expect(isValidCustomSlug('health')).toBe(false);
    expect(isValidCustomSlug('openapi')).toBe(false);
    expect(isValidCustomSlug('bad slug!')).toBe(false);
  });

  it('serves valid OpenAPI 3.1 JSON at GET /api/openapi.json', async () => {
    const app = createApp();
    const res = await app.request('/api/openapi.json');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { openapi: string; info: { version: string }; paths: Record<string, unknown> };
    expect(body.openapi).toBe('3.1.0');
    expect(body.info.version).toBe('2.8.0');
    expect(body.paths['/api/health']).toBeDefined();
    expect(body.paths['/raw']).toBeDefined();
    expect(body.paths['/api/paste']).toBeDefined();
  });

  it('enforces auth, validation, and collision checks on custom slugs', async () => {
    const app = createApp();
    await createUser({ email: 'dev@example.com', password: 'DevStrongPassword123', role: 'user', permanentDeleteLimit: 2 });
    const { token } = await createApiToken('dev@example.com', 'cli');

    const anon = await app.request('/api/paste', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'hello', slug: 'my-link' }),
    });
    expect(anon.status).toBe(401);

    const reserved = await app.request('/api/paste', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ content: 'hello', slug: 'dashboard' }),
    });
    expect(reserved.status).toBe(400);

    const ok = await app.request('/api/paste', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ content: 'hello slug', name: 'My Link', slug: 'my-link' }),
    });
    expect(ok.status).toBe(201);
    expect((await ok.json()).id).toBe('my-link');

    const dup = await app.request('/raw', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'X-Slug': 'my-link', 'Content-Type': 'text/plain' },
      body: 'collision',
    });
    expect(dup.status).toBe(409);

    const rawOk = await app.request('/raw', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'X-Slug': 'cli-slug-1', 'Content-Type': 'text/plain' },
      body: 'from cli',
    });
    expect(rawOk.status).toBe(201);
    expect(await rawOk.text()).toContain('/cli-slug-1');
  });
});
