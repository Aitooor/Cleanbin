import { Hono } from 'hono';
import { getConfig } from '../config.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { resolveRpID } from '../services/auth.js';
import { hasAnyPasskey, hasPasskey } from '../services/passkeys.js';
import { handlePasskeyLogin, handlePasskeyLoginOptions } from './passkeyLogin.js';
import {
  handlePasskeyDelete,
  handlePasskeyRegister,
  handlePasskeyRegisterOptions,
} from './passkeyRegister.js';

export const passkeyRoutes = new Hono();

const passkeyLoginLimiter = rateLimit({
  name: 'passkey-login',
  windowMs: 5 * 60_000,
  limit: () => getConfig().rateLimit.authPer5Min,
});

passkeyRoutes.get('/api/auth/passkey/status', async (c) => {
  const rpId = resolveRpID(c);
  const email = (c.req.query('email') || '').trim();
  const registered = await hasAnyPasskey(rpId);
  return email ? c.json({ registered, hasPasskey: await hasPasskey(email, rpId) }) : c.json({ registered });
});

passkeyRoutes.post('/api/auth/passkey/login-options', passkeyLoginLimiter, handlePasskeyLoginOptions);
passkeyRoutes.post('/api/auth/passkey/login', passkeyLoginLimiter, handlePasskeyLogin);
passkeyRoutes.post('/api/auth/passkey/register-options', handlePasskeyRegisterOptions);
passkeyRoutes.post('/api/auth/passkey/register', handlePasskeyRegister);
passkeyRoutes.delete('/api/auth/passkey', handlePasskeyDelete);
