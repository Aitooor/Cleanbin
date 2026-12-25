import crypto from 'node:crypto';
import type { ApiTokenInfo } from '../../shared/types.js';

export interface ApiTokenRow {
  id: string;
  email: string;
  name: string;
  token_prefix: string;
  token_hash: string;
  created_at: string;
  last_used_at: string | null;
}

export class ApiTokenValidationError extends Error {}
export class ApiTokenLimitError extends Error {}

export function hashApiToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function tokenRowToInfo(row: ApiTokenRow): ApiTokenInfo {
  return {
    id: row.id,
    name: row.name,
    tokenPrefix: row.token_prefix,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at ?? null,
  };
}
