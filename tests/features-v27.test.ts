import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { computeLineDiff } from '../src/client/utils/lineDiff.js';
import { createApp } from '../src/server/app.js';
import { getDb, resetDbForTests } from '../src/server/db/index.js';
import { resetRateLimitsForTests } from '../src/server/middleware/rateLimit.js';
import { createApiToken } from '../src/server/services/apiTokens.js';
import { createUser } from '../src/server/services/users.js';
import { isValidCustomSlug, normalizeTags } from '../src/shared/validation.js';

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

describe('Cleanbin v2.7.0 features', () => {
  it('normalizes tags and reserves edit/diff slugs', () => {
    expect(normalizeTags(' Ops, DEPLOY!, ops, a, b, c, d, e ')).toEqual(['ops', 'deploy', 'a', 'b', 'c']);
    expect(normalizeTags(['TypeScript', 'ts!', '   ', 'node_22'])).toEqual(['typescript', 'ts', 'node_22']);
    expect(isValidCustomSlug('edit')).toBe(false);
    expect(isValidCustomSlug('diff')).toBe(false);
  });

  it('computes line diffs accurately', () => {
    const res = computeLineDiff('a\nb\nc', 'a\nx\nc\nd');
    expect(res.stats).toEqual({ added: 2, removed: 1 });
    expect(res.lines.map((l) => `${l.type}:${l.text}`)).toEqual(['same:a', 'del:b', 'add:x', 'same:c', 'add:d']);
  });

  it('supports tags, in-place edits, 5-revision history cap, privacy, and cleanup on delete', async () => {
    const app = createApp();
    await createUser({ email: 'dev@example.com', password: 'DevStrongPassword123', role: 'user', permanentDeleteLimit: 2 });
    const { token } = await createApiToken('dev@example.com', 'cli');
    const authHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    const created = await app.request('/api/paste', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ content: 'v1 text', name: 'Release Notes', slug: 'rel-notes', tags: ['ops', 'v2'], visibility: 'private' }),
    });
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { id: string; tags: string[] };
    expect(createdBody.id).toBe('rel-notes');
    expect(createdBody.tags).toEqual(['ops', 'v2']);

    // Filter by tag in dashboard API
    const filtered = await app.request('/api/pastes?scope=mine&filter=ops&filterField=tags', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(filtered.status).toBe(200);
    const filteredBody = (await filtered.json()) as { items: Array<{ id: string }> };
    expect(filteredBody.items.map((i) => i.id)).toEqual(['rel-notes']);

    // Edit content 6 times -> keeps latest 5 revisions only
    for (let i = 2; i <= 7; i += 1) {
      const patched = await app.request('/api/paste/rel-notes', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ content: `v${i} text`, tags: ['ops', `v${i}`] }),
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
