import { Hono } from 'hono';
import { isValidEmail } from '../../shared/validation.js';
import { getConfig } from '../config.js';
import { getOptionalActiveSession } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { createAuthChallenge, resolveOrigin, resolveRpID, setSessionCookie } from '../services/auth.js';
import { buildSetupUrl } from '../services/invites.js';
import { isMailerConfigured, sendRegistrationVerificationEmail } from '../services/mailer.js';
import { hasPasskey } from '../services/passkeys.js';
import { createUserSession } from '../services/sessions.js';
import { getServerSettings } from '../services/settings.js';
import { createUser, deleteUser, getAccountState, getPermanentDeleteLimit, SETUP_PASSWORD_MIN_LENGTH, UserExistsError, UserValidationError, verifyUserCredentials } from '../services/users.js';
import { handleTotpLoginVerify, handleTotpSelfDisable, handleTotpSelfEnable, handleTotpSelfStart } from './authTotp.js';

export const authRoutes = new Hono();

const loginLimiter = rateLimit({ name: 'auth-login', windowMs: 5 * 60_000, limit: () => getConfig().rateLimit.authPer5Min });
const totpLimiter = rateLimit({ name: 'auth-2fa', windowMs: 5 * 60_000, limit: () => getConfig().rateLimit.totpPer5Min });

authRoutes.get('/api/auth', async (c) => {
  const session = await getOptionalActiveSession(c);
  if (!session) return c.json({ authenticated: false, email: null, role: null, totpEnabled: false, permanentDeleteLimit: null });
  const [limit, account] = await Promise.all([
    session.role === 'admin' ? Promise.resolve(null) : getPermanentDeleteLimit(session.email),
    getAccountState(session.email),
  ]);
  return c.json({
    authenticated: true,
    email: session.email,
    role: session.role,
    totpEnabled: Boolean(account?.totpEnabled),
    permanentDeleteLimit: typeof limit === 'number' && Number.isFinite(limit) ? limit : null,
  });
});

authRoutes.post('/api/auth', loginLimiter, async (c) => {
  const { email, password } = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 128) {
    return c.json({ message: 'Invalid credentials' }, 401);
  }
  if (await hasPasskey(email, resolveRpID(c))) {
    return c.json({ message: 'Password login is disabled on this domain because a passkey is registered. Use the passkey or remove it from the dashboard.' }, 403);
  }
  const account = await getAccountState(email);
  if (account?.status === 'invited') {
    return c.json({ message: 'This account is pending activation. Finish the invitation from the setup link.' }, 403);
  }
  const auth = await verifyUserCredentials(email, password);
  if (!auth) return c.json({ message: 'Invalid credentials' }, 401);
  if (account?.totpEnabled) return c.json({ totpRequired: true, challenge: createAuthChallenge(auth.email, 'totp') });
  if (auth.role === 'admin') return c.json({ setupRequired: true, challenge: createAuthChallenge(auth.email, 'setup') });
  const session = await createUserSession(auth.email, auth.role, c.req.header('user-agent') ?? '');
  setSessionCookie(c, auth.email, auth.role, session.id);
  return c.json({ authenticated: true, message: 'Login successful', email: auth.email, role: auth.role });
});

authRoutes.post('/api/auth/register', loginLimiter, async (c) => {
  const settings = await getServerSettings();
  if (settings.registrationMode !== 'open') {
    return c.json({ message: 'Public registration is disabled. Ask an administrator for an invitation.' }, 403);
  }
  const { email, password } = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  if (!isValidEmail(email)) return c.json({ message: 'A valid email is required' }, 400);
  if (typeof password !== 'string' || password.length < SETUP_PASSWORD_MIN_LENGTH || password.length > 128) {
    return c.json({ message: `Password must be between ${SETUP_PASSWORD_MIN_LENGTH} and 128 characters.` }, 400);
  }
  try {
    const mustVerify = settings.requireEmailVerification && isMailerConfigured();
    const { user, inviteToken } = await createUser({ email, password, role: 'user', permanentDeleteLimit: settings.defaultUserDeleteLimit, requireInviteVerification: mustVerify });
    if (mustVerify && inviteToken) {
      const delivery = await sendRegistrationVerificationEmail(user.email, `${buildSetupUrl(inviteToken, resolveOrigin(c))}&verified=1`);
      if (!delivery.sent) { await deleteUser(user.email).catch(() => {}); return c.json({ message: 'Could not send verification email right now. Please try again later.' }, 502); }
      return c.json({ verificationEmailSent: true, email: user.email }, 201);
    }
    const session = await createUserSession(user.email, user.role, c.req.header('user-agent') ?? '');
    setSessionCookie(c, user.email, user.role, session.id);
    return c.json({ authenticated: true, email: user.email, role: user.role }, 201);
  } catch (error) {
    if (error instanceof UserExistsError) return c.json({ message: 'An account with this email already exists.' }, 409);
    if (error instanceof UserValidationError) return c.json({ message: error.message }, 400);
    return c.json({ message: 'Registration failed.' }, 500);
  }
});

authRoutes.post('/api/auth/2fa', totpLimiter, handleTotpLoginVerify);
authRoutes.post('/api/auth/totp/start', handleTotpSelfStart);
authRoutes.post('/api/auth/totp/enable', handleTotpSelfEnable);
authRoutes.delete('/api/auth/totp', handleTotpSelfDisable);
