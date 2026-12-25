import crypto from 'node:crypto';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const MAX_CHALLENGES = 500;
const USER_ID_BYTES = 32;

const challenges = new Map<string, { challenge: string; expiresAt: number }>();

export function toBase64Url(input: Buffer | Uint8Array): string {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(input: string): Uint8Array<ArrayBuffer> {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const decoded = Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
  const bytes = new Uint8Array(decoded.length);
  bytes.set(decoded);
  return bytes;
}

export function getUserID(email: string): string {
  return toBase64Url(crypto.createHash('sha256').update(email.trim().toLowerCase()).digest().subarray(0, USER_ID_BYTES));
}

function purgeExpiredChallenges(now: number): void {
  for (const [key, entry] of challenges) {
    if (entry.expiresAt <= now) challenges.delete(key);
  }
  while (challenges.size >= MAX_CHALLENGES) {
    const oldestKey = challenges.keys().next().value;
    if (!oldestKey) break;
    challenges.delete(oldestKey);
  }
}

export function saveChallenge(key: string, challenge: string): void {
  const now = Date.now();
  purgeExpiredChallenges(now);
  challenges.set(key, { challenge, expiresAt: now + CHALLENGE_TTL_MS });
}

export function consumeChallenge(key: string): string | null {
  const now = Date.now();
  purgeExpiredChallenges(now);
  const entry = challenges.get(key);
  if (!entry) return null;
  challenges.delete(key);
  return entry.challenge;
}
