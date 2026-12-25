import type { PasteRecord, PasteTtlOption, PasteVisibility } from '../../../shared/types.js';
import { normalizeEmail } from '../../../shared/validation.js';
import { getConfig } from '../../config.js';
import { decompressRowContent } from '../../db/compression.js';

export interface PasteRow {
  id: string;
  name: string;
  payload: string | Buffer | Uint8Array;
  permanent: number | string;
  burn_after_read?: number | string;
  sliding_ttl?: number | string;
  raw_bytes?: number | string;
  stored_bytes?: number | string;
  is_private?: number | string;
  tags?: string;
  created_at: number | string;
  updated_at: number | string;
  expires_at: number | string | null;
  owner: string | null;
  shared_with: string;
  version: number | string;
}

export interface PasteMetadata {
  id: string;
  name: string;
  permanent: boolean;
  burnAfterRead: boolean;
  visibility: PasteVisibility;
  tags: string[];
  rawBytes: number;
  storedBytes: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
  owner: string | null;
  sharedWith: string[];
  version: number;
}

export interface CreatePasteOptions { ttl?: PasteTtlOption; visibility?: PasteVisibility; tags?: string[]; burnAfterRead?: boolean; sharedWith?: string[]; }
export interface UpdatePastePatch { name?: string; content?: string; tags?: string[]; owner?: string | null; sharedWith?: string[]; expectedVersion?: number; }
export type UpdatePasteResult = { status: 'ok'; paste: PasteRecord } | { status: 'not_found' } | { status: 'conflict'; paste: PasteRecord };
export interface PasteStatePatch { visibility?: PasteVisibility; ttl?: PasteTtlOption; owner?: string | null; }
export type PasteStateResult = { status: 'ok'; paste: PasteRecord } | { status: 'not_found' } | { status: 'invalid'; message: string };

export const TTL_MS_BY_OPTION: Record<'1h' | '24h' | '7d' | '30d', number> = {
  '1h': 3600_000,
  '24h': 86400_000,
  '7d': 7 * 86400_000,
  '30d': 30 * 86400_000,
};

export const computeDefaultExpiryMs = (nowMs = Date.now()) =>
  nowMs + getConfig().pasteExpirationDays * 86400_000;

export function parseSharedWith(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((e) => normalizeEmail(String(e))).filter(Boolean) : [];
  } catch { return []; }
}

export function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try { const p = JSON.parse(raw); return Array.isArray(p) ? p.map(String).filter(Boolean).slice(0, 5) : []; } catch { return []; }
}

export function isRowExpired(row: Pick<PasteRow, 'permanent' | 'expires_at'>, nowMs = Date.now()): boolean {
  if (Number(row.permanent) === 1 || row.expires_at === null || row.expires_at === undefined) return false;
  const exp = Number(row.expires_at);
  return Number.isFinite(exp) && exp > 0 && exp <= nowMs;
}

export async function decodeRow(row: PasteRow): Promise<PasteRecord> {
  const decoded = await decompressRowContent(row.payload);
  const legacy = decoded.legacyMeta ?? {};
  const permanent = Number(row.permanent) === 1;
  const createdAtMs = Number(row.created_at) || Date.now();
  const expiresAtMs = !permanent && row.expires_at !== null ? Number(row.expires_at) : null;
  return {
    id: row.id,
    content: decoded.content,
    name: row.name || (typeof legacy.name === 'string' ? legacy.name : ''),
    permanent,
    visibility: Number(row.is_private ?? 0) === 1 ? 'private' : 'public',
    tags: parseTags(row.tags),
    burnAfterRead: Number(row.burn_after_read ?? 0) === 1 || legacy.burnAfterRead === true,
    slidingTtl: row.sliding_ttl !== undefined ? Number(row.sliding_ttl) !== 0 && legacy.slidingTtl !== false : legacy.slidingTtl !== false,
    createdAt: new Date(createdAtMs).toISOString(),
    updatedAt: new Date(Number(row.updated_at) || createdAtMs).toISOString(),
    expiresAt: expiresAtMs ? new Date(expiresAtMs).toISOString() : null,
    owner: row.owner ? normalizeEmail(row.owner) : null,
    sharedWith: parseSharedWith(row.shared_with),
    version: Number(row.version) || 1,
  };
}
