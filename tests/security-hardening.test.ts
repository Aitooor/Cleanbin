import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app.js';
import { getDb, resetDbForTests } from '../src/server/db/index.js';
import { resetRateLimitsForTests } from '../src/server/middleware/rateLimit.js';
import { createSessionToken } from '../src/server/services/auth.js';
import { createUserSession } from '../src/server/services/sessions.js';
import { createUser } from '../src/server/services/users.js';
import { renderSafeMarkdown, sanitizeMarkdownHtml } from '../src/client/utils/markdown.js';

let tempDir: string;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanbin-sec-'));
  process.env.DATA_DIR = tempDir;
  process.env.DATABASE__SAVE_TYPE = 'SQLite';
  process.env.DATABASE__SQLITE_DB_PATH = path.join(tempDir, 'pastes.db');
  process.env.AUTH_SECRET = 'test-secret-for-cleanbin-security-hardening-32b';
  process.env.ADMIN_EMAIL = 'admin@example.com';
  process.env.ADMIN_PASSWORD = 'StrongAdminPassword!';
  process.env.COOKIE_SECURE = '0';
  process.env.RATE_LIMIT_AUTH_PER_5MIN = '3';
  process.env.RATE_LIMIT_2FA_PER_5MIN = '3';
  process.env.RATE_LIMIT_PASTE_PER_MIN = '5';
  resetRateLimitsForTests();
  await getDb();
});

afterEach(async () => {
  await resetDbForTests();
  await fs.rm(tempDir, { recursive: true, force: true });
});

describe('HTTP Security Headers & CSP', () => {
  it('sets strict CSP, COOP/CORP, and conditional HSTS headers', async () => {
    const app = createApp();

    const plainRes = await app.request('/api/settings');
    expect(plainRes.status).toBe(200);
    const csp = plainRes.headers.get('content-security-policy') || '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(plainRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(plainRes.headers.get('x-frame-options')).toBe('DENY');
    expect(plainRes.headers.get('referrer-policy')).toBe('same-origin');
    expect(plainRes.headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(plainRes.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(plainRes.headers.get('x-permitted-cross-domain-policies')).toBe('none');
    expect(plainRes.headers.get('strict-transport-security')).toBeNull();

    const tlsRes = await app.request('/api/settings', {
      headers: { 'x-forwarded-proto': 'https' },
    });
    expect(tlsRes.headers.get('strict-transport-security')).toBe(
      'max-age=31536000; includeSubDomains'
    );
  });
});

describe('Rate limiting on sensitive endpoints', () => {
  it('rate-limits POST /api/tokens per browser session IP', async () => {
    const app = createApp();
    await createUser({
      email: 'alice@example.com',
      password: 'AliceStrongPassword123',
      role: 'user',
      permanentDeleteLimit: 5,
    });
    const session = await createUserSession('alice@example.com', 'user', 'vitest');
    const cookie = `auth-token=${createSessionToken('alice@example.com', 'user', session.id)}`;

    for (let i = 0; i < 3; i += 1) {
      const res = await app.request('/api/tokens', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
        },
        body: JSON.stringify({ name: `cli-${i}` }),
      });
      expect(res.status).toBe(201);
    }

    const throttled = await app.request('/api/tokens', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({ name: 'cli-overflow' }),
    });
    expect(throttled.status).toBe(429);
    expect(Number(throttled.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
  });
});

describe('Markdown XSS & DoS Sanitization', () => {
  it('strips dangerous tags, event handlers, and obfuscated script URIs', () => {
    const payloads = [
      '<script>alert(1)</script>',
      '<svg onload="alert(1)"><circle /></svg>',
      '<iframe src="https://evil.test"></iframe>',
      '<img src=x onerror=alert(1)>',
      '[click](javascript:alert(1))',
      '[click](java&#x09;script:alert(1))',
      '[click](&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;:alert(1))',
      '[click](data:text/html,<script>alert(1)</script>)',
      '[click](//evil.example/phish)',
      '<input type="text" value="pwn" />',
      '<!-- secret comment --><p>Hello</p>',
    ];

    for (const payload of payloads) {
      const html = renderSafeMarkdown(payload);
      expect(html.toLowerCase()).not.toContain('<script');
      expect(html.toLowerCase()).not.toContain('<svg');
      expect(html.toLowerCase()).not.toContain('<iframe');
      expect(html.toLowerCase()).not.toContain('onerror');
      expect(html.toLowerCase()).not.toContain('onload');
      expect(html.toLowerCase()).not.toContain('javascript:');
      expect(html.toLowerCase()).not.toContain('data:text/html');
      expect(html.toLowerCase()).not.toContain('type="text"');
      expect(html).not.toContain('secret comment');
    }
  });

  it('does not throw RangeError on out-of-range numeric HTML entities in hrefs', () => {
    expect(() => renderSafeMarkdown('[bad](&#9999999999;)')).not.toThrow();
    expect(() => sanitizeMarkdownHtml('<a href="&#xFFFFFFFF;">x</a>')).not.toThrow();
    const out = sanitizeMarkdownHtml('<a href="&#9999999999;">x</a>');
    expect(out).toBe('<a>x</a>');
  });

  it('keeps safe links and task checkboxes intact', () => {
    const html = renderSafeMarkdown('- [x] Done\n\n[Docs](https://cleanbin.xyz/about.html)');
    expect(html).toContain('<input type="checkbox" disabled="" checked="" />');
    expect(html).toContain('href="https://cleanbin.xyz/about.html"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
  });
});
