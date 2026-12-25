import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { computeLineDiff } from '../src/client/utils/lineDiff.js';
import { createApp } from '../src/server/app.js';
import { getDb, resetDbForTests } from '../src/server/db/index.js';
import { upgradeExistingSqliteSchema } from '../src/server/db/schemaMigrations.js';
import { resetRateLimitsForTests } from '../src/server/middleware/rateLimit.js';
import { createApiToken } from '../src/server/services/apiTokens.js';
import { createUser } from '../src/server/services/users.js';
import { isValidCustomSlug } from '../src/shared/validation.js';

let tempDir: string;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanbin-v27-'));
  process.env.DATA_DIR = tempDir;
  process.env.DATABASE__SAVE_TYPE = 'SQLite';
  process.env.DATABASE__SQLITE_DB_PATH = path.join(tempDir, 'pastes.db');
  process.env.AUTH_SECRET = 'test-secret-for-cleanbin-v27-suite-32bytes';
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

describe('Cleanbin v2.7.x features', () => {
  it('reserves edit/diff slugs and drops legacy tags column on SQLite migration', async () => {
    expect(isValidCustomSlug('edit')).toBe(false);
    expect(isValidCustomSlug('diff')).toBe(false);

    const db = await getDb();
    await db.execute("ALTER TABLE pastes ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'");
    let cols = await db.query<{ name: string }>('PRAGMA table_info(pastes)');
    expect(cols.some((c) => c.name === 'tags')).toBe(true);

    await upgradeExistingSqliteSchema(db);
    cols = await db.query<{ name: string }>('PRAGMA table_info(pastes)');
    expect(cols.some((c) => c.name === 'tags')).toBe(false);
  });

  it('computes line diffs accurately', () => {
    const res = computeLineDiff('a\nb\nc', 'a\nx\nc\nd');
    expect(res.stats).toEqual({ added: 2, removed: 1 });
    expect(res.lines.map((l) => `${l.type}:${l.text}`)).toEqual(['same:a', 'del:b', 'add:x', 'same:c', 'add:d']);
  });

  it('supports in-place edits, 5-revision history cap, privacy, and cleanup on delete', async () => {
    const app = createApp();
    await createUser({ email: 'dev@example.com', password: 'DevStrongPassword123', role: 'user', permanentDeleteLimit: 2 });
    const { token } = await createApiToken('dev@example.com', 'cli');
    const authHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    const created = await app.request('/api/paste', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ content: 'v1 text', name: 'Release Notes', slug: 'rel-notes', visibility: 'private' }),
    });
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { id: string };
    expect(createdBody.id).toBe('rel-notes');

    // Edit content 6 times -> keeps latest 5 revisions only
    for (let i = 2; i <= 7; i += 1) {
      const patched = await app.request('/api/paste/rel-notes', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ content: `v${i} text` }),
      });
      expect(patched.status).toBe(200);
    }

    // Anonymous cannot view revisions of private paste (returns 404)
    const anonRev = await app.request('/api/paste/rel-notes/revisions');
    expect(anonRev.status).toBe(404);

    const revList = await app.request('/api/paste/rel-notes/revisions', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(revList.status).toBe(200);
    const { revisions } = (await revList.json()) as { revisions: Array<{ version: number }> };
    expect(revisions.map((r) => r.version)).toEqual([6, 5, 4, 3, 2]);

    const rev6 = await app.request('/api/paste/rel-notes/revisions/6', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(rev6.status).toBe(200);
    expect(((await rev6.json()) as { revision: { content: string } }).revision.content).toBe('v6 text');

    // Delete paste cascades revisions cleanup
    const del = await app.request('/api/paste/rel-notes', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    expect(del.status).toBe(200);
    const db = await getDb();
    const leftover = await db.query('SELECT id FROM paste_revisions WHERE paste_id = ?', ['rel-notes']);
    expect(leftover).toHaveLength(0);
  });
});
