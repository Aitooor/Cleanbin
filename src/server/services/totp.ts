import crypto from 'node:crypto';
import { decodeBase32, encodeBase32, normalizeBase32Secret } from './base32.js';

const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_WINDOW = 1;
const SECRET_BYTES = 20;

export const TOTP_ISSUER = 'Cleanbin';

export function generateTotpSecret(): string {
  return encodeBase32(crypto.randomBytes(SECRET_BYTES));
}

function hotp(secret: Buffer, counter: number): string {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', secret).update(counterBuffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return (binary % 10 ** TOTP_DIGITS).toString().padStart(TOTP_DIGITS, '0');
}

export function generateTotp(secret: string, timestampMs: number = Date.now()): string {
  return hotp(decodeBase32(secret), Math.floor(timestampMs / 1000 / TOTP_PERIOD_SECONDS));
}

function safeEqualCodes(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export function verifyTotpStep(
  secret: string,
  code: string,
  window: number = TOTP_WINDOW,
  nowMs: number = Date.now()
): number | null {
  const normalized = String(code).replace(/\s/g, '');
  if (!/^\d{6}$/.test(normalized)) return null;
  let key: Buffer;
  try {
    key = decodeBase32(secret);
  } catch {
    return null;
  }
  const counter = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
  for (let offset = -window; offset <= window; offset += 1) {
    if (safeEqualCodes(hotp(key, counter + offset), normalized)) return counter + offset;
  }
  return null;
}

export function verifyTotp(secret: string, code: string, window: number = TOTP_WINDOW): boolean {
  return verifyTotpStep(secret, code, window) !== null;
}

export function groupSecret(secret: string): string {
  return normalizeBase32Secret(secret).replace(/(.{4})/g, '$1 ').trim();
}

export function buildOtpAuthUrl(email: string, secret: string): string {
  const label = encodeURIComponent(`${TOTP_ISSUER}:${email}`);
  const params = new URLSearchParams({
    secret: normalizeBase32Secret(secret),
    issuer: TOTP_ISSUER,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
