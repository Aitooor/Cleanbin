import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { SessionRole } from '../../shared/types.js';
import { getConfig } from '../config.js';
import { type AuthChallengePayload, type AuthChallengePurpose, clearChallengeState, createAuthChallenge, createSessionToken, recordChallengeFailure, SESSION_TTL_SECONDS, type SessionPayload, verifyAuthChallenge, verifySessionToken } from './authTokens.js';
export type { AuthChallengePayload, AuthChallengePurpose, SessionPayload };
export { clearChallengeState, createAuthChallenge, createSessionToken, recordChallengeFailure, SESSION_TTL_SECONDS, verifyAuthChallenge, verifySessionToken };

export const SESSION_COOKIE_NAME = 'auth-token';

export function resolveHost(c: Context): string {
  if (getConfig().trustProxy) {
    const forwardedHost = c.req.header('x-forwarded-host')?.split(',')[0]?.trim();
    if (forwardedHost) return forwardedHost;
  }
  const hostHeader = c.req.header('host')?.trim();
  if (hostHeader) return hostHeader;
  try {
    return new URL(c.req.url).host || 'localhost';
  } catch {
    return 'localhost';
  }
}

export function resolveOrigin(c: Context): string {
  const configured = process.env.PASSKEY_ORIGIN?.trim();
  if (configured) return configured;
  const forwardedProto = getConfig().trustProxy
    ? c.req.header('x-forwarded-proto')?.split(',')[0]?.trim()
    : undefined;
  let proto = forwardedProto;
  if (!proto) {
    try {
      proto = new URL(c.req.url).protocol.replace(':', '') || 'http';
    } catch {
      proto = 'http';
    }
  }
  return `${proto}://${resolveHost(c)}`;
}

export function resolveRpID(c: Context): string {
  return process.env.PASSKEY_RP_ID?.trim() || resolveHost(c).split(':')[0];
}

export function getClientIp(c: Context): string {
  if (getConfig().trustProxy) {
    const cfIp = c.req.header('cf-connecting-ip')?.trim();
    if (cfIp) return cfIp;
    const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
    if (forwarded) return forwarded;
  }
  return c.req.header('x-real-ip')?.trim() || 'local';
}

function shouldUseSecureCookie(c: Context): boolean {
  if (process.env.COOKIE_SECURE === '0') return false;
  if (process.env.COOKIE_SECURE === '1') return true;
  const host = resolveHost(c).split(':')[0].toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') return false;
  return getConfig().nodeEnv === 'production' || resolveOrigin(c).startsWith('https://');
}

export function setSessionCookie(c: Context, email: string, role: SessionRole, sid: string): void {
  setCookie(c, SESSION_COOKIE_NAME, createSessionToken(email, role, sid), {
    httpOnly: true,
    secure: shouldUseSecureCookie(c),
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: shouldUseSecureCookie(c),
    sameSite: 'Lax',
    path: '/',
  });
}

export const getRawSessionToken = (c: Context) => getCookie(c, SESSION_COOKIE_NAME);
