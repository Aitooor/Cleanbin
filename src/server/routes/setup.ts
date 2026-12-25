import { Hono } from 'hono';
import { getConfig } from '../config.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { clearChallengeState, recordChallengeFailure, setSessionCookie } from '../services/auth.js';
import { createUserSession } from '../services/sessions.js';
import { buildOtpAuthUrl, groupSecret } from '../services/totp.js';
import {
  activateUserWithoutTotp,
  enableTotp,
  getAccountState,
  hasStoredPassword,
  SETUP_PASSWORD_MIN_LENGTH,
  setUserPassword,
  startTotpSetup,
  UserNotFoundError,
  UserValidationError,
} from '../services/users.js';
import { resolveSetupTarget } from './setupTarget.js';

export const setupRoutes = new Hono();

const setupLimiter = rateLimit({
  name: 'setup',
  windowMs: 5 * 60_000,
  limit: () => getConfig().rateLimit.authPer5Min,
});

setupRoutes.post('/api/setup/start', setupLimiter, async (c) => {
  try {
    const body = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
    const target = await resolveSetupTarget(body);
    if (!target.ok) return c.json({ message: target.message }, target.status);

    if (typeof body.token === 'string' && body.token) {
      const hasPassword = await hasStoredPassword(target.email);
      if (typeof body.password === 'string' && body.password.length > 0) {
        if (body.password.length < SETUP_PASSWORD_MIN_LENGTH) {
          return c.json({ message: `Password must be at least ${SETUP_PASSWORD_MIN_LENGTH} characters` }, 400);
        }
        await setUserPassword(target.email, body.password);
      } else if (!hasPassword) {
        return c.json({ needsPassword: true, message: `Password must be at least ${SETUP_PASSWORD_MIN_LENGTH} characters` }, 400);
      }
    }

    const [secret, account] = await Promise.all([startTotpSetup(target.email), getAccountState(target.email)]);
    const role = account?.role ?? 'user';
    return c.json({
      email: target.email,
      role,
      totpOptional: role !== 'admin',
      secret,
      groupedSecret: groupSecret(secret),
      otpauthUrl: buildOtpAuthUrl(target.email, secret),
    });
  } catch (error) {
    if (error instanceof UserValidationError) return c.json({ message: error.message }, 400);
    if (error instanceof UserNotFoundError) return c.json({ message: error.message }, 404);
    return c.json({ message: 'Could not start the setup' }, 500);
  }
});

setupRoutes.post('/api/setup/complete', setupLimiter, async (c) => {
  const body = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  if (body.skipTotp !== true && typeof body.code !== 'string') {
    return c.json({ message: 'A verification code is required' }, 400);
  }
  const target = await resolveSetupTarget(body);
  if (!target.ok) return c.json({ message: target.message }, target.status);

  let state = null;
  if (body.skipTotp === true) {
    try {
      state = await activateUserWithoutTotp(target.email);
    } catch (error) {
      if (error instanceof UserValidationError) return c.json({ message: error.message }, 403);
      throw error;
    }
    if (!state) return c.json({ message: 'Account not found' }, 404);
  } else {
    state = await enableTotp(target.email, String(body.code));
    if (!state) {
      recordChallengeFailure(target.challengeJti);
      return c.json({ message: 'Invalid verification code' }, 401);
    }
  }

  clearChallengeState(target.challengeJti);
  const session = await createUserSession(state.email, state.role, c.req.header('user-agent') ?? '');
  setSessionCookie(c, state.email, state.role, session.id);
  return c.json({
    message: state.totpEnabled ? 'Two-factor authentication enabled' : 'Account activated',
    email: state.email,
    role: state.role,
  });
});
