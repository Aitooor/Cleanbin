import type { Context } from 'hono';
import type { UserRole } from '../../shared/types.js';
import { revokeUserApiTokens } from '../services/apiTokens.js';
import { resolveOrigin } from '../services/auth.js';
import { buildSetupUrl } from '../services/invites.js';
import { sendInvitationEmail, sendPasswordResetEmail } from '../services/mailer.js';
import { deletePasskey } from '../services/passkeys.js';
import { revokeUserSessions } from '../services/sessions.js';
import {
  disableTotp,
  issueInviteToken,
  issuePasswordResetToken,
  PASSWORD_MIN_LENGTH,
  type UpdateUserPatch,
  updateUser,
} from '../services/users.js';

export const parseRole = (v: unknown): UserRole | null => (v === 'admin' || v === 'user' ? v : null);
export const parseLimit = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isInteger(n) && n >= 0 ? n : null;
};

export async function handleUserPatch(c: Context, email: string, body: Record<string, unknown>): Promise<Response> {
  const { action, role, permanentDeleteLimit, password } = body;
  if (action === 'resend-invite') {
    const url = buildSetupUrl(await issueInviteToken(email), resolveOrigin(c));
    const delivery = await sendInvitationEmail(email, url);
    return c.json({ emailSent: delivery.sent, ...(delivery.sent ? {} : { setupUrl: url }) });
  }
  if (action === 'remove-passkey') {
    await deletePasskey(email);
    return c.json({ message: 'Passkey removed' });
  }
  if (action === 'reset-password') {
    const token = await issuePasswordResetToken(email);
    await Promise.all([disableTotp(email), deletePasskey(email), revokeUserSessions(email), revokeUserApiTokens(email)]);
    const url = buildSetupUrl(token, resolveOrigin(c));
    const delivery = await sendPasswordResetEmail(email, url);
    return c.json({ emailSent: delivery.sent, ...(delivery.sent ? {} : { setupUrl: url }) });
  }
  if (action === 'reset-2fa') {
    await disableTotp(email);
    return c.json({ message: 'Two-factor authentication reset' });
  }

  const patch: UpdateUserPatch = {};
  if (role !== undefined) {
    const r = parseRole(role);
    if (!r) return c.json({ message: 'Role must be "admin" or "user"' }, 400);
    patch.role = r;
  }
  if (permanentDeleteLimit !== undefined) {
    const l = parseLimit(permanentDeleteLimit);
    if (l === null) return c.json({ message: 'permanentDeleteLimit must be an integer greater than or equal to 0' }, 400);
    patch.permanentDeleteLimit = l;
  }
  if (password !== undefined) {
    if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
      return c.json({ message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` }, 400);
    }
    patch.password = password;
  }
  if (Object.keys(patch).length === 0) return c.json({ message: 'No changes provided' }, 400);
  return c.json(await updateUser(email, patch));
}
