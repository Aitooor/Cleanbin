import type { Context } from 'hono';
import { requireBrowserSession } from '../middleware/auth.js';
import {
  clearChallengeState,
  recordChallengeFailure,
  setSessionCookie,
  verifyAuthChallenge,
} from '../services/auth.js';
import { createUserSession } from '../services/sessions.js';
import { buildOtpAuthUrl, groupSecret } from '../services/totp.js';
import { disableTotp, enableTotp, getAccountState, startTotpSetup, verifyAndConsumeTotp } from '../services/users.js';

export async function handleTotpLoginVerify(c: Context): Promise<Response> {
  const { challenge, code } = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  if (typeof challenge !== 'string' || typeof code !== 'string') {
    return c.json({ message: 'Challenge and code are required' }, 400);
  }
  const payload = verifyAuthChallenge(challenge, 'totp');
  if (!payload) return c.json({ message: 'This challenge has expired. Sign in again.' }, 400);
  if (!(await verifyAndConsumeTotp(payload.email, code))) {
    recordChallengeFailure(payload.jti);
    return c.json({ message: 'Invalid verification code' }, 401);
  }
  const account = await getAccountState(payload.email);
  if (!account) return c.json({ message: 'Invalid verification code' }, 401);
  clearChallengeState(payload.jti);
  const session = await createUserSession(account.email, account.role, c.req.header('user-agent') ?? '');
  setSessionCookie(c, account.email, account.role, session.id);
  return c.json({ message: 'Login successful', email: account.email, role: account.role });
}

export async function handleTotpSelfStart(c: Context): Promise<Response> {
  const session = await requireBrowserSession(c);
  if (session instanceof Response) return session;
  if ((await getAccountState(session.email))?.totpEnabled) {
    return c.json({ message: 'Two-factor authentication is already enabled.' }, 400);
  }
  const secret = await startTotpSetup(session.email);
  return c.json({ secret, groupedSecret: groupSecret(secret), otpauthUrl: buildOtpAuthUrl(session.email, secret) });
}

export async function handleTotpSelfEnable(c: Context): Promise<Response> {
  const session = await requireBrowserSession(c);
  if (session instanceof Response) return session;
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  if (!/^\d{6}$/.test(code)) return c.json({ message: 'A valid 6-digit verification code is required' }, 400);
  if (!(await enableTotp(session.email, code))) return c.json({ message: 'Invalid verification code' }, 401);
  return c.json({ totpEnabled: true });
}

export async function handleTotpSelfDisable(c: Context): Promise<Response> {
  const session = await requireBrowserSession(c);
  if (session instanceof Response) return session;
  if (session.role === 'admin') {
    return c.json({ message: 'Two-factor authentication is mandatory for administrators.' }, 403);
  }
  await disableTotp(session.email);
  return c.json({ totpEnabled: false });
}
