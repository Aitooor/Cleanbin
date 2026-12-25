import { verifyAuthChallenge } from '../services/auth.js';
import { resolveInviteEmail } from '../services/users.js';

export async function resolveSetupTarget(
  body: Record<string, unknown>
): Promise<{ ok: true; email: string; challengeJti?: string } | { ok: false; status: 400 | 410; message: string }> {
  const { token, challenge } = body;
  if (typeof token === 'string' && token) {
    const email = await resolveInviteEmail(token);
    return email
      ? { ok: true, email }
      : { ok: false, status: 410, message: 'This invitation is invalid or has expired' };
  }
  if (typeof challenge === 'string' && challenge) {
    const payload = verifyAuthChallenge(challenge, 'setup');
    return payload
      ? { ok: true, email: payload.email, challengeJti: payload.jti }
      : { ok: false, status: 400, message: 'This setup session has expired. Sign in again.' };
  }
  return { ok: false, status: 400, message: 'A token or challenge is required' };
}
