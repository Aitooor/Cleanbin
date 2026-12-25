import {
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyRegistrationResponse,
  type WebAuthnCredential,
} from '@simplewebauthn/server';
import type { Context } from 'hono';
import { requireBrowserSession } from '../middleware/auth.js';
import { resolveOrigin, resolveRpID } from '../services/auth.js';
import {
  consumeChallenge,
  deletePasskey,
  fromBase64Url,
  getPasskey,
  getUserID,
  type PasskeyRecord,
  saveChallenge,
  savePasskey,
  toBase64Url,
} from '../services/passkeys.js';

export async function handlePasskeyRegisterOptions(c: Context): Promise<Response> {
  const session = await requireBrowserSession(c);
  if (session instanceof Response) return session;
  const rpID = resolveRpID(c);
  const existing = await getPasskey(session.email, rpID);
  const options = await generateRegistrationOptions({
    rpName: 'Cleanbin',
    rpID,
    userName: session.email,
    userID: fromBase64Url(getUserID(session.email)),
    attestationType: 'none',
    excludeCredentials: existing
      ? [{ id: existing.credentialID, transports: existing.transports as WebAuthnCredential['transports'] }]
      : [],
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
  });
  saveChallenge(`registration:${rpID}:${session.email}`, options.challenge);
  return c.json(options);
}

export async function handlePasskeyRegister(c: Context): Promise<Response> {
  const session = await requireBrowserSession(c);
  if (session instanceof Response) return session;
  const body = await c.req.json().catch(() => ({}));
  const response = (body?.response ?? body) as RegistrationResponseJSON | undefined;
  if (!response || typeof response !== 'object' || typeof response.id !== 'string') {
    return c.json({ message: 'Missing registration response' }, 400);
  }
  const rpID = resolveRpID(c);
  const expectedChallenge = consumeChallenge(`registration:${rpID}:${session.email}`);
  if (!expectedChallenge) return c.json({ message: 'Registration challenge expired. Please try again.' }, 400);
  try {
    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge,
      expectedOrigin: resolveOrigin(c),
      expectedRPID: rpID,
      requireUserVerification: false,
    });
    if (!verification.verified || !verification.registrationInfo) {
      return c.json({ message: 'Passkey registration could not be verified' }, 400);
    }
    const { credential } = verification.registrationInfo;
    const record: PasskeyRecord = {
      credentialID: credential.id,
      credentialPublicKey: toBase64Url(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ?? [],
      userID: getUserID(session.email),
      email: session.email,
      rpID,
      createdAt: new Date().toISOString(),
    };
    await savePasskey(record);
    return c.json({ verified: true, passwordLoginDisabled: true, totpRemoved: false });
  } catch {
    return c.json({ message: 'Passkey registration failed' }, 400);
  }
}

export async function handlePasskeyDelete(c: Context): Promise<Response> {
  const session = await requireBrowserSession(c);
  if (session instanceof Response) return session;
  const rpID = resolveRpID(c);
  if (!(await getPasskey(session.email, rpID))) {
    return c.json({ message: 'No passkey is registered for this account on this domain' }, 404);
  }
  await deletePasskey(session.email, rpID);
  return c.json({ message: 'Passkey removed' });
}
