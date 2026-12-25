import crypto from 'node:crypto';
import type { SessionRole } from '../../shared/types.js';

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const CHALLENGE_TTL_S = 5 * 60;
const MAX_FAILURES = 5;

export type AuthChallengePurpose = 'totp' | 'setup';
export interface SessionPayload { email: string; role: SessionRole; sid: string; exp: number; isApiToken?: boolean; }
export interface AuthChallengePayload { jti: string; email: string; purpose: AuthChallengePurpose; exp: number; }

const failures = new Map<string, { count: number; expiresAt: number }>();
const b64u = (v: Buffer | string) => Buffer.from(v).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (v: string) => Buffer.from(v.replace(/-/g, '+').replace(/_/g, '/') + (v.length % 4 === 0 ? '' : '='.repeat(4 - (v.length % 4))), 'base64');

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET is not configured');
  return secret;
}

const sign = (encoded: string) => b64u(crypto.createHmac('sha256', getAuthSecret()).update(encoded).digest());

function verifySigned(token: string | undefined | null): string | null {
  if (!token) return null;
  let secret: string;
  try { secret = getAuthSecret(); } catch { return null; }
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = crypto.createHmac('sha256', secret).update(parts[0]).digest();
  try {
    const provided = fromB64u(parts[1]);
    return provided.length === expected.length && crypto.timingSafeEqual(provided, expected) ? parts[0] : null;
  } catch { return null; }
}

export function createSessionToken(email: string, role: SessionRole, sid: string): string {
  const enc = b64u(JSON.stringify({ email, role, sid, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS }));
  return `${enc}.${sign(enc)}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  const enc = verifySigned(token);
  if (!enc) return null;
  try {
    const p = JSON.parse(fromB64u(enc).toString('utf-8')) as SessionPayload;
    return p && typeof p.exp === 'number' && typeof p.sid === 'string' && p.exp >= Math.floor(Date.now() / 1000) ? p : null;
  } catch { return null; }
}

export function createAuthChallenge(email: string, purpose: AuthChallengePurpose): string {
  const enc = b64u(JSON.stringify({ jti: crypto.randomUUID(), email, purpose, exp: Math.floor(Date.now() / 1000) + CHALLENGE_TTL_S }));
  return `${enc}.${sign(enc)}`;
}

const pruneFailures = (now: number) => {
  for (const [k, e] of failures) if (e.expiresAt <= now) failures.delete(k);
};

export function verifyAuthChallenge(token: string | undefined | null, purpose?: AuthChallengePurpose): AuthChallengePayload | null {
  const enc = verifySigned(token);
  if (!enc) return null;
  try {
    const p = JSON.parse(fromB64u(enc).toString('utf-8')) as AuthChallengePayload;
    if (!p || typeof p.email !== 'string' || typeof p.exp !== 'number' || p.exp < Math.floor(Date.now() / 1000)) return null;
    if (purpose && p.purpose !== purpose) return null;
    if (p.jti) {
      pruneFailures(Date.now());
      const fail = failures.get(p.jti);
      if (fail && fail.count >= MAX_FAILURES) return null;
    }
    return p;
  } catch { return null; }
}

export function recordChallengeFailure(jti: string | undefined): void {
  if (!jti) return;
  const now = Date.now();
  pruneFailures(now);
  const current = failures.get(jti);
  if (current) current.count += 1;
  else failures.set(jti, { count: 1, expiresAt: now + CHALLENGE_TTL_S * 1000 });
}

export function clearChallengeState(jti: string | undefined): void {
  if (jti) failures.set(jti, { count: MAX_FAILURES, expiresAt: Date.now() + CHALLENGE_TTL_S * 1000 });
}
