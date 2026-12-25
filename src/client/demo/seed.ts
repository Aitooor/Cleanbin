import { type DemoPaste, demoState, type DemoUser } from './state';

export function resetDemoState(): void {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

  demoState.currentUser = { email: 'demo@example.com', role: 'admin', permanentDeleteLimit: null };
  demoState.registrationMode = 'invite';
  demoState.requireEmailVerification = false;
  demoState.defaultDeleteLimit = 2;
  demoState.maxPastesPerUser = 100;
  demoState.maxPublicPastesPerUser = 0;
  demoState.maxPrivatePastesPerUser = 25;
  demoState.maxStorageMbPerUser = 10;
  demoState.tokens = [{ id: 'demo-tok-1', name: 'workstation-cli', tokenPrefix: 'cb_9xK2mPq', createdAt: iso(-5 * 86400_000), lastUsedAt: iso(-1800_000) }];
  demoState.users = new Map<string, DemoUser>([
    ['demo@example.com', { email: 'demo@example.com', role: 'admin', status: 'active', permanentDeleteLimit: 0, totpEnabled: true, invitePending: false, hasPasskey: false, immutable: true, createdAt: iso(-14 * 86400_000) }],
    ['alex@example.com', { email: 'alex@example.com', role: 'user', status: 'active', permanentDeleteLimit: 5, totpEnabled: true, invitePending: false, hasPasskey: true, immutable: false, createdAt: iso(-7 * 86400_000) }],
    ['sam@example.com', { email: 'sam@example.com', role: 'user', status: 'invited', permanentDeleteLimit: 3, totpEnabled: false, invitePending: true, hasPasskey: false, immutable: false, createdAt: iso(-86400_000) }],
  ]);
  demoState.sessions = [
    { id: 'demo-sess-current', email: 'demo@example.com', role: 'admin', userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Mozilla/5.0 Chrome/136.0', createdAt: iso(-600_000), lastSeenAt: iso(0), current: true },
    { id: 'demo-sess-laptop', email: 'demo@example.com', role: 'admin', userAgent: 'Mozilla/5.0 Firefox/135.0', createdAt: iso(-2 * 86400_000), lastSeenAt: iso(-3600_000), current: false },
  ];
  const seed: DemoPaste[] = [
    {
      id: 'hono-rate-limiter',
      name: 'Hono sliding-window rate limiter',
      content: "import type { Context, MiddlewareHandler } from 'hono';\nexport function slidingWindowLimiter(maxRequests: number, windowMs: number): MiddlewareHandler {\n  const buckets = new Map<string, number[]>();\n  return async (c: Context, next) => {\n    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1';\n    const now = Date.now();\n    const list = (buckets.get(ip) ?? []).filter((t) => t > now - windowMs);\n    if (list.length >= maxRequests) return c.text('Too many requests', 429);\n    buckets.set(ip, [...list, now]);\n    await next();\n  };\n}",
      permanent: true, createdAt: iso(-3 * 86400_000), updatedAt: iso(-3600_000), owner: 'demo@example.com', sharedWith: ['alex@example.com'], version: 2,
    },
    {
      id: 'sqlite-hot-backup',
      name: 'SQLite online VACUUM INTO backup',
      content: "import Database from 'better-sqlite3';\nexport function snapshotDatabase(dbPath: string, target: string): void {\n  const db = new Database(dbPath, { readonly: true });\n  db.exec(\"VACUUM INTO '\" + target.replace(/'/g, \"''\") + \"'\");\n  db.close();\n}",
      permanent: true, createdAt: iso(-2 * 86400_000), updatedAt: iso(-2 * 86400_000), owner: 'demo@example.com', sharedWith: [], version: 1,
    },
    {
      id: 'docker-compose-sql',
      name: 'Production compose stack (PostgreSQL)',
      content: "services:\n  web:\n    image: ghcr.io/aitooor/cleanbin:latest\n    restart: unless-stopped\n    ports:\n      - \"127.0.0.1:3000:3000\"",
      permanent: true, createdAt: iso(-86400_000), updatedAt: iso(-86400_000), owner: 'alex@example.com', sharedWith: ['demo@example.com'], version: 1,
    },
    {
      id: 'expiring-debug-log',
      name: 'Temporary build trace',
      content: '[02:14:09] Cleanbin listening on http://0.0.0.0:3000 (sqlite)',
      permanent: false, createdAt: iso(-26 * 86400_000), updatedAt: iso(-26 * 86400_000), expiresAt: iso(3 * 86400_000), owner: null, sharedWith: [], version: 1,
    },
    {
      id: 'release-notes-md',
      name: 'RELEASE.md',
      content: '# Cleanbin v2.5 Highlights\n\n- **Password E2EE**: PBKDF2 + AES-256-GCM in browser\n- **QR Share & Download**: Share links as SVG QR codes or download as file\n- **Drag & Drop Import**: Drop code or log files directly into the editor',
      permanent: true, createdAt: iso(-6 * 3600_000), updatedAt: iso(-6 * 3600_000), owner: 'demo@example.com', sharedWith: [], version: 1,
    },
  ];
  demoState.pastes = new Map(seed.map((p) => [p.id, p]));
}
