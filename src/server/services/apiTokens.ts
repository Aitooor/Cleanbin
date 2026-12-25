import crypto from 'node:crypto';
import type { ApiTokenInfo, UserRole } from '../../shared/types.js';
import { normalizeEmail } from '../../shared/validation.js';
import { getDb } from '../db/index.js';
import {
  ApiTokenLimitError,
  type ApiTokenRow,
  ApiTokenValidationError,
  hashApiToken,
  tokenRowToInfo,
} from './apiTokenModel.js';
import { getAccountState } from './users.js';

export { ApiTokenLimitError, ApiTokenValidationError };
export const MAX_API_TOKENS_PER_USER = 20;
export const MAX_API_TOKEN_NAME_LENGTH = 80;

export async function listApiTokens(email: string): Promise<ApiTokenInfo[]> {
  const normalized = normalizeEmail(email);
  if (!normalized) return [];
  const rows = await (await getDb()).query<ApiTokenRow>(
    'SELECT * FROM api_tokens WHERE email = ? ORDER BY created_at DESC',
    [normalized]
  );
  return rows.map(tokenRowToInfo);
}

export async function createApiToken(
  email: string,
  rawName: string
): Promise<{ token: string; item: ApiTokenInfo }> {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new ApiTokenValidationError('Valid account email is required');
  const name = rawName.trim();
  if (!name) throw new ApiTokenValidationError('Token label is required');
  if (name.length > MAX_API_TOKEN_NAME_LENGTH) {
    throw new ApiTokenValidationError(`Token label cannot exceed ${MAX_API_TOKEN_NAME_LENGTH} characters`);
  }
  const rawToken = `cb_${crypto.randomBytes(24).toString('base64url')}`;
  const tokenPrefix = rawToken.slice(0, 10);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const db = await getDb();
  await db.transaction(async (tx) => {
    const countRow = await tx.queryOne<{ total: number | string }>(
      'SELECT COUNT(*) AS total FROM api_tokens WHERE email = ?',
      [normalized]
    );
    if (Number(countRow?.total ?? 0) >= MAX_API_TOKENS_PER_USER) {
      throw new ApiTokenLimitError(`Maximum of ${MAX_API_TOKENS_PER_USER} active API tokens reached`);
    }
    await tx.execute(
      'INSERT INTO api_tokens (id, email, name, token_prefix, token_hash, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, NULL)',
      [id, normalized, name, tokenPrefix, hashApiToken(rawToken), createdAt]
    );
  });
  return { token: rawToken, item: { id, name, tokenPrefix, createdAt, lastUsedAt: null } };
}

export async function revokeApiToken(email: string, id: string): Promise<boolean> {
  const normalized = normalizeEmail(email);
  if (!normalized || !id) return false;
  return (await (await getDb()).execute('DELETE FROM api_tokens WHERE id = ? AND email = ?', [id, normalized])).changes > 0;
}

export async function revokeUserApiTokens(email: string): Promise<void> {
  const normalized = normalizeEmail(email);
  if (normalized) await (await getDb()).execute('DELETE FROM api_tokens WHERE email = ?', [normalized]);
}

export async function authenticateApiToken(
  rawToken: string
): Promise<{ email: string; role: UserRole; tokenId: string } | null> {
  const trimmed = rawToken.trim();
  if (!trimmed.startsWith('cb_') || trimmed.length < 20 || trimmed.length > 128) return null;
  const db = await getDb();
  const row = await db.queryOne<ApiTokenRow>('SELECT * FROM api_tokens WHERE token_hash = ?', [hashApiToken(trimmed)]);
  if (!row) return null;
  const account = await getAccountState(row.email);
  if (account?.status !== 'active') return null;
  const nowMs = Date.now();
  const lastMs = row.last_used_at ? Date.parse(row.last_used_at) : 0;
  if (!lastMs || Number.isNaN(lastMs) || nowMs - lastMs >= 60_000) {
    await db.execute('UPDATE api_tokens SET last_used_at = ? WHERE id = ?', [new Date(nowMs).toISOString(), row.id]).catch(() => {});
  }
  return { email: account.email, role: account.role, tokenId: row.id };
}
