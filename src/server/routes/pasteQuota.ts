import type { Context } from 'hono';
import type { PasteTtlOption, PasteVisibility, SessionRole } from '../../shared/types.js';
import { compressContentCompact } from '../db/compression.js';
import { getDb } from '../db/index.js';
import { getUserPasteUsage, getUserVisibilityCounts, type PasteMetadata } from '../services/pastes.js';
import { getServerSettings } from '../services/settings.js';
import { getAccountState } from '../services/users.js';

export const VALID_TTL_OPTIONS = new Set<PasteTtlOption>(['1h', '24h', '7d', '30d', 'burn', 'permanent']);

export function hasExplicitBearerHeader(c: Context): boolean {
  const header = c.req.header('authorization');
  return Boolean(header && /^Bearer\s+/i.test(header));
}

export function parseVisibility(raw: unknown): PasteVisibility | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toLowerCase();
  return value === 'private' || value === 'public' ? value : null;
}

export async function checkQuotaBeforeCreate(
  ownerEmail: string | null,
  role: SessionRole | null,
  content: string,
  visibility: PasteVisibility
): Promise<string | null> {
  if (!ownerEmail || role === 'admin') return null;
  const [settings, usage, counts, db] = await Promise.all([
    getServerSettings(),
    getUserPasteUsage(ownerEmail),
    getUserVisibilityCounts(ownerEmail),
    getDb(),
  ]);
  if (settings.maxPastesPerUser > 0 && usage.pasteCount >= settings.maxPastesPerUser) {
    return `Paste limit reached (${settings.maxPastesPerUser} pastes max). Delete unused pastes first.`;
  }
  if (visibility === 'private' && settings.maxPrivatePastesPerUser > 0 && counts.privateCount >= settings.maxPrivatePastesPerUser) {
    return `Private paste limit reached (${settings.maxPrivatePastesPerUser} max). Make one public or delete it first.`;
  }
  if (visibility === 'public' && settings.maxPublicPastesPerUser > 0 && counts.publicCount >= settings.maxPublicPastesPerUser) {
    return `Public paste limit reached (${settings.maxPublicPastesPerUser} max). Make one private or delete it first.`;
  }
  if (settings.maxStorageMbPerUser > 0) {
    const compact = await compressContentCompact(content, db.dialect);
    if (usage.storedBytes + compact.storedBytes > Math.round(settings.maxStorageMbPerUser * 1024 * 1024)) {
      return `Disk quota reached (${settings.maxStorageMbPerUser} MB max on disk).`;
    }
  }
  return null;
}

export async function checkQuotaBeforeVisibilityChange(
  ownerEmail: string | null,
  next: PasteVisibility
): Promise<string | null> {
  if (!ownerEmail) return null;
  const account = await getAccountState(ownerEmail);
  if (!account || account.role === 'admin') return null;
  const [settings, counts] = await Promise.all([getServerSettings(), getUserVisibilityCounts(ownerEmail)]);
  if (next === 'private' && settings.maxPrivatePastesPerUser > 0 && counts.privateCount >= settings.maxPrivatePastesPerUser) {
    return `Private paste limit reached (${settings.maxPrivatePastesPerUser} max).`;
  }
  if (next === 'public' && settings.maxPublicPastesPerUser > 0 && counts.publicCount >= settings.maxPublicPastesPerUser) {
    return `Public paste limit reached (${settings.maxPublicPastesPerUser} max).`;
  }
  return null;
}

export async function checkQuotaBeforeUpdate(meta: PasteMetadata, content: string): Promise<string | null> {
  if (!meta.owner) return null;
  const ownerState = await getAccountState(meta.owner);
  if (!ownerState || ownerState.role === 'admin') return null;
  const [settings, usage, db] = await Promise.all([getServerSettings(), getUserPasteUsage(meta.owner), getDb()]);
  if (settings.maxStorageMbPerUser > 0) {
    const compact = await compressContentCompact(content, db.dialect);
    const maxBytes = Math.round(settings.maxStorageMbPerUser * 1024 * 1024);
    if (Math.max(0, usage.storedBytes - meta.storedBytes) + compact.storedBytes > maxBytes) {
      return `Disk quota reached (${settings.maxStorageMbPerUser} MB max on disk).`;
    }
  }
  return null;
}
