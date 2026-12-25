import path from 'node:path';
import { Hono } from 'hono';
import { serveStaticOrSpa } from './http/staticFiles.js';
import { getOptionalActiveSession } from './middleware/auth.js';
import { securityHeaders } from './middleware/security.js';
import { authRoutes } from './routes/auth.js';
import { healthRoutes } from './routes/health.js';
import { openapiRoutes } from './routes/openapi.js';
import { passkeyRoutes } from './routes/passkey.js';
import { pasteRoutes } from './routes/paste.js';
import { pastesRoutes } from './routes/pastes.js';
import { sessionsRoutes } from './routes/sessions.js';
import { settingsRoutes } from './routes/settings.js';
import { setupRoutes } from './routes/setup.js';
import { tokensRoutes } from './routes/tokens.js';
import { usersRoutes } from './routes/users.js';

export interface CreateAppOptions {
  clientDistDir?: string;
}

export function createApp(options: CreateAppOptions = {}): Hono {
  const app = new Hono();
  const clientDistDir = options.clientDistDir ?? path.resolve(process.cwd(), 'dist/client');
  const publicDir = path.resolve(process.cwd(), 'public');

  app.use('*', securityHeaders);

  app.route('/', healthRoutes);
  app.route('/', openapiRoutes);
  app.route('/', pasteRoutes);
  app.route('/', pastesRoutes);
  app.route('/', authRoutes);
  app.route('/', passkeyRoutes);
  app.route('/', setupRoutes);
  app.route('/', usersRoutes);
  app.route('/', sessionsRoutes);
  app.route('/', settingsRoutes);
  app.route('/', tokensRoutes);

  app.all('/api/*', (c) => c.json({ error: 'Not found', message: 'API route not found' }, 404));

  const requireDashboardSession = async (c: Parameters<typeof getOptionalActiveSession>[0], next: () => Promise<void>) => {
    const session = await getOptionalActiveSession(c);
    if (!session || session.isApiToken) return c.redirect('/login', 302);
    await next();
  };
  app.use('/dashboard', requireDashboardSession);
  app.use('/dashboard/*', requireDashboardSession);

  app.get('*', (c) => serveStaticOrSpa(c, clientDistDir, publicDir));
  return app;
}
