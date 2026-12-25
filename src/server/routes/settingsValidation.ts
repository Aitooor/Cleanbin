import type { RegistrationMode } from '../../shared/types.js';
import { isMailerConfigured } from '../services/mailer.js';
import type { ServerSettings } from '../services/settings.js';

export function parseSettingsPatch(
  body: Record<string, unknown>
): { ok: true; patch: Partial<ServerSettings> } | { ok: false; message: string } {
  const patch: Partial<ServerSettings> = {};
  for (const [raw, field] of [
    [body.maxPublicPastesPerUser, 'maxPublicPastesPerUser'],
    [body.maxPrivatePastesPerUser, 'maxPrivatePastesPerUser'],
    [body.maxPastesPerUser, 'maxPastesPerUser'],
  ] as const) {
    if (raw === undefined) continue;
    const parsed = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isInteger(parsed) || parsed < 0) {
      return { ok: false, message: `${field} must be an integer >= 0 (0 = unlimited)` };
    }
    patch[field] = parsed;
  }
  if (body.registrationMode !== undefined) {
    if (body.registrationMode !== 'invite' && body.registrationMode !== 'open') {
      return { ok: false, message: 'registrationMode must be "invite" or "open"' };
    }
    patch.registrationMode = body.registrationMode as RegistrationMode;
  }
  if (body.requireEmailVerification !== undefined) {
    if (typeof body.requireEmailVerification !== 'boolean') {
      return { ok: false, message: 'requireEmailVerification must be a boolean' };
    }
    if (body.requireEmailVerification && !isMailerConfigured()) {
      return { ok: false, message: 'Email delivery (RESEND_API_KEY + MAIL_FROM) must be configured before requiring email verification.' };
    }
    patch.requireEmailVerification = body.requireEmailVerification;
  }
  if (body.defaultUserDeleteLimit !== undefined) {
    const parsed = typeof body.defaultUserDeleteLimit === 'number' ? body.defaultUserDeleteLimit : Number(body.defaultUserDeleteLimit);
    if (!Number.isInteger(parsed) || parsed < 0) return { ok: false, message: 'defaultUserDeleteLimit must be an integer >= 0' };
    patch.defaultUserDeleteLimit = parsed;
  }
  if (body.maxStorageMbPerUser !== undefined) {
    const parsed = typeof body.maxStorageMbPerUser === 'number' ? body.maxStorageMbPerUser : Number(body.maxStorageMbPerUser);
    if (!Number.isFinite(parsed) || parsed < 0) return { ok: false, message: 'maxStorageMbPerUser must be a number >= 0 (0 = unlimited)' };
    patch.maxStorageMbPerUser = parsed;
  }
  return { ok: true, patch };
}
