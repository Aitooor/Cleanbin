import crypto from 'node:crypto';
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type WebAuthnCredential,
} from '@simplewebauthn/server';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { resolveOrigin, resolveRpID, setSessionCookie } from '../services/auth.js';
import {
  consumeChallenge,
  findPasskeyByCredentialId,
  fromBase64Url,
  getPasskey,
  listCredentialIds,
  saveChallenge,
  savePasskey,
} from '../services/passkeys.js';
import { createUserSession } from '../services/sessions.js';
import { getAccountState } from '../services/users.js';

const CEREMONY_COOKIE = 'passkey-ceremony';

export async function handlePasskeyLoginOptions(c: Context): Promise<Response> {
  const rpID = resolveRpID(c);
  const body = await c.req.json().catch(() => ({}));
  const requestedEmail = typeof body?.email === 'string' ? body.email.trim() : '';

  let allowCredentials: { id: string; transports?: WebAuthnCredential['transports'] }[] | undefined;
  if (requestedEmail) {
    const passkey = await getPasskey(requestedEmail, rpID);
    allowCredentials = passkey
      ? [{ id: passkey.credentialID, transports: passkey.transports as WebAuthnCredential['transports'] }]
      : [];
  } else {
    const creds = await listCredentialIds(rpID);
    allowCredentials = creds.length > 0 ? creds.map((cr) => ({ id: cr.id, transports: cr.transports as WebAuthnCredential['transports'] })) : undefined;
  }

  const options = await generateAuthenticationOptions({ rpID, allowCredentials, userVerification: 'preferred' });
  const ceremonyId = crypto.randomUUID();
  saveChallenge(`authentication:${ceremonyId}`, options.challenge);
  setCookie(c, CEREMONY_COOKIE, ceremonyId, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: 300 });
  return c.json(options);
}

export async function handlePasskeyLogin(c: Context): Promise<Response> {
  const body = await c.req.json().catch(() => ({}));
  const response = (body?.response ?? body) as AuthenticationResponseJSON | undefined;
  if (!response || typeof response !== 'object' || typeof response.id !== 'string') {
    return c.json({ message: 'Missing authentication response' }, 400);
  }
  const passkey = await findPasskeyByCredentialId(response.id);
  if (!passkey) return c.json({ message: 'Unknown passkey' }, 401);

  const ceremonyId = getCookie(c, CEREMONY_COOKIE);
  deleteCookie(c, CEREMONY_COOKIE, { path: '/' });
  const expectedChallenge = ceremonyId ? consumeChallenge(`authentication:${ceremonyId}`) : null;
  if (!expectedChallenge) return c.json({ message: 'Authentication challenge expired. Please try again.' }, 400);

  const credential: WebAuthnCredential = {
    id: passkey.credentialID,
    publicKey: fromBase64Url(passkey.credentialPublicKey),
    counter: passkey.counter,
    transports: passkey.transports as WebAuthnCredential['transports'],
  };
  try {
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: resolveOrigin(c),
      expectedRPID: resolveRpID(c),
      credential,
      requireUserVerification: false,
    });
    if (!verification.verified) return c.json({ message: 'Passkey authentication failed' }, 401);
    await savePasskey({ ...passkey, counter: verification.authenticationInfo.newCounter });
    const role = (await getAccountState(passkey.email))?.role ?? 'user';
    const session = await createUserSession(passkey.email, role, c.req.header('user-agent') ?? '');
    setSessionCookie(c, passkey.email, role, session.id);
    return c.json({ message: 'Login successful', email: passkey.email, role });
  } catch {
    return c.json({ message: 'Passkey authentication failed' }, 401);
  }
}
