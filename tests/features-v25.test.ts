import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app.js';
import { getDb, resetDbForTests } from '../src/server/db/index.js';
import {
  decryptPasteWithPassword,
  encryptPasteWithPassword,
  isPasswordEncryptedContent,
} from '../src/client/utils/e2eePassword.js';
import { resolveDownloadFilename } from '../src/client/utils/pasteDownload.js';
import { buildShareQrSvg } from '../src/client/utils/qrShare.js';

let tempDir: string;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanbin-v25-'));
  process.env.DATA_DIR = tempDir;
  process.env.DATABASE__SAVE_TYPE = 'SQLite';
  process.env.DATABASE__SQLITE_DB_PATH = path.join(tempDir, 'pastes.db');
  process.env.AUTH_SECRET = 'test-secret-for-cleanbin-v25-suite-32bytes';
  process.env.ADMIN_EMAIL = 'admin@example.com';
  process.env.ADMIN_PASSWORD = 'StrongAdminPassword!';
  process.env.COOKIE_SECURE = '0';
  await getDb();
});

afterEach(async () => {
  await resetDbForTests();
  await fs.rm(tempDir, { recursive: true, force: true });
});

describe('Cleanbin v2.5.0 features', () => {
  it('exposes GET /api/health with database status and uptime', async () => {
    const app = createApp();
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; database: string; uptimeSec: number };
    expect(body.status).toBe('ok');
    expect(body.database).toBe('ok');
    expect(typeof body.uptimeSec).toBe('number');
    expect(body.uptimeSec).toBeGreaterThanOrEqual(0);
  });

  it('encrypts and decrypts pastes with password-based PBKDF2 + AES-256-GCM', async () => {
    const payload = await encryptPasteWithPassword(
      { name: 'secret.env', content: 'TOKEN=abc123' },
      'CorrectHorseBatteryStaple'
    );
    expect(isPasswordEncryptedContent(payload)).toBe(true);
    expect(payload).not.toContain('TOKEN=abc123');

    const decrypted = await decryptPasteWithPassword(payload, 'CorrectHorseBatteryStaple');
    expect(decrypted).toEqual({ name: 'secret.env', content: 'TOKEN=abc123' });

    await expect(decryptPasteWithPassword(payload, 'wrong-password')).rejects.toThrow();
    await expect(decryptPasteWithPassword('cb-e2ee:v2p:bad', 'pw')).rejects.toThrow();
    await expect(encryptPasteWithPassword({ name: '', content: 'x' }, '')).rejects.toThrow();
  });

  it('resolves safe download filenames from name or detected language', () => {
    expect(resolveDownloadFilename('notes.md', 'abc', 'markdown')).toBe('notes.md');
    expect(resolveDownloadFilename('my/weird:name*', 'abc', 'typescript')).toBe('my_weird_name_.ts');
    expect(resolveDownloadFilename('', 'xyz123', 'python')).toBe('paste-xyz123.py');
    expect(resolveDownloadFilename('', 'xyz123', 'plaintext')).toBe('paste-xyz123.txt');
  });

  it('builds an inline SVG QR code for sharing links', () => {
    const svg = buildShareQrSvg('https://cleanbin.xyz/abc123#k=test');
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
  });
});
