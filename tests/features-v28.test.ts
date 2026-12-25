import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decryptPastePayload, encryptPastePayload } from '../src/client/utils/e2ee.js';
import { createApp } from '../src/server/app.js';
import { getDb, resetDbForTests } from '../src/server/db/index.js';
import { resetRateLimitsForTests } from '../src/server/middleware/rateLimit.js';

let tempDir: string;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanbin-v28-'));
  process.env.DATA_DIR = tempDir;
  process.env.DATABASE__SAVE_TYPE = 'SQLite';
  process.env.DATABASE__SQLITE_DB_PATH = path.join(tempDir, 'pastes.db');
  process.env.AUTH_SECRET = 'test-secret-for-cleanbin-v28-suite-32bytes';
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

describe('Cleanbin v2.8.0 features', () => {
  it('reuses existing E2EE #k= key with a fresh random IV on edit', async () => {
    const first = await encryptPastePayload({ name: 'Secret', content: 'v1 body' });
    const second = await encryptPastePayload({ name: 'Secret', content: 'v2 body' }, first.keyB64Url);

    expect(second.keyB64Url).toBe(first.keyB64Url);
    expect(second.payload).not.toBe(first.payload);
    const decrypted = await decryptPastePayload(second.payload, first.keyB64Url);
    expect(decrypted).toEqual({ name: 'Secret', content: 'v2 body' });
  });

  it('protects burn-after-read pastes with confirmBurn=0 while keeping /raw/:id direct', async () => {
    const app = createApp();

    const created = await app.request('/api/paste', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'one-shot-browser', ttl: 'burn' }),
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };

    // GET without touch=1 does not peek or burn
    const peekNoTouch = await app.request(`/api/paste/${id}`);
    expect(peekNoTouch.status).toBe(200);
    const peekNoTouchBody = (await peekNoTouch.json()) as { requiresReveal: boolean; content: string; burned: boolean };
    expect(peekNoTouchBody.requiresReveal).toBe(true);
    expect(peekNoTouchBody.content).toBe('');
    expect(peekNoTouchBody.burned).toBe(false);

    // GET with confirmBurn=0 does not burn
    const peekConfirm0 = await app.request(`/api/paste/${id}?touch=1&confirmBurn=0`);
    expect(peekConfirm0.status).toBe(200);
    const peekConfirm0Body = (await peekConfirm0.json()) as { requiresReveal: boolean; content: string; burned: boolean };
    expect(peekConfirm0Body.requiresReveal).toBe(true);
    expect(peekConfirm0Body.content).toBe('');
    expect(peekConfirm0Body.burned).toBe(false);

    // Real reveal burns atomically
    const revealed = await app.request(`/api/paste/${id}?touch=1`);
    expect(revealed.status).toBe(200);
    const revealedBody = (await revealed.json()) as { content: string; burned: boolean };
    expect(revealedBody.content).toBe('one-shot-browser');
    expect(revealedBody.burned).toBe(true);

    // Second open returns 404
    const afterBurn = await app.request(`/api/paste/${id}?touch=1`);
    expect(afterBurn.status).toBe(404);

    // /raw/:id still returns direct plain text in 1 call and burns it
    const rawCreated = await app.request('/raw', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', 'X-TTL': 'burn' },
      body: 'one-shot-curl',
    });
    expect(rawCreated.status).toBe(201);
    const rawId = (await rawCreated.text()).trim().split('/').pop()!;
    const rawRead = await app.request(`/raw/${rawId}`);
    expect(rawRead.status).toBe(200);
    expect(await rawRead.text()).toBe('one-shot-curl');
    expect((await app.request(`/raw/${rawId}`)).status).toBe(404);
  });
});
