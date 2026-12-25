import { Hono } from 'hono';
import { getOptionalActiveSession, requireAdmin } from '../middleware/auth.js';
import { isMailerConfigured } from '../services/mailer.js';
import { compactAllPastes, getStorageStats } from '../services/pastes.js';
import { invalidateCache } from '../services/pastesCache.js';
import { getServerSettings, updateServerSettings } from '../services/settings.js';
import { parseSettingsPatch } from './settingsValidation.js';

export const settingsRoutes = new Hono();

settingsRoutes.get('/api/settings', async (c) => {
  const [settings, session] = await Promise.all([
    getServerSettings(),
    getOptionalActiveSession(c),
  ]);
  if (session?.role === 'admin' && !session.isApiToken) {
    return c.json({ ...settings, mailerConfigured: isMailerConfigured(), storage: await getStorageStats() });
  }
  return c.json({
    registrationMode: settings.registrationMode,
    requireEmailVerification: settings.requireEmailVerification && isMailerConfigured(),
  });
});

settingsRoutes.patch('/api/settings', async (c) => {
  const admin = await requireAdmin(c);
  if (admin instanceof Response) return admin;
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = parseSettingsPatch(body ?? {});
  if (!parsed.ok) return c.json({ message: parsed.message }, 400);
  const updated = await updateServerSettings(parsed.patch);
  return c.json({ ...updated, mailerConfigured: isMailerConfigured(), storage: await getStorageStats() });
});

settingsRoutes.post('/api/settings/compact', async (c) => {
  const admin = await requireAdmin(c);
  if (admin instanceof Response) return admin;
  const storage = await compactAllPastes();
  invalidateCache();
  return c.json({ storage });
});
