import type { StorageStats } from '../../../shared/types.js';
import { normalizeEmail } from '../../../shared/validation.js';
import type { SqlAdapter } from '../../db/adapter.js';
import { compressContentCompact, decompressRowContent, measureStoredBytes } from '../../db/compression.js';
import { getDb } from '../../db/index.js';
import { computeDefaultExpiryMs, decodeRow, isRowExpired, type PasteRow, type PasteStatePatch, type PasteStateResult, TTL_MS_BY_OPTION } from './model.js';
import { getStorageStats } from './queries.js';

export async function compactAllPastes(adapter?: SqlAdapter): Promise<StorageStats> {
  const db = adapter ?? (await getDb());
  await db.execute('DELETE FROM pastes WHERE expires_at IS NOT NULL AND expires_at <= ?', [Date.now()]);
  const rows = await db.query<PasteRow>('SELECT * FROM pastes');
  const updates: Array<{ id: string; payload: string | Buffer; slidingTtl: number; rawBytes: number; storedBytes: number }> = [];
  for (const row of rows) {
    try {
      const decoded = await decompressRowContent(row.payload);
      const legacy = decoded.legacyMeta ?? {};
      const permanent = Number(row.permanent) === 1;
      const slidingTtl = permanent ? 0 : row.sliding_ttl !== undefined ? (Number(row.sliding_ttl) !== 0 && legacy.slidingTtl !== false ? 1 : 0) : legacy.slidingTtl === false ? 0 : 1;
      const compact = await compressContentCompact(decoded.content, db.dialect);
      const curStored = measureStoredBytes(row.payload);
      if (!decoded.isCompact || compact.storedBytes < curStored || Number(row.raw_bytes ?? 0) !== compact.rawBytes || Number(row.stored_bytes ?? 0) !== Math.min(curStored, compact.storedBytes)) {
        const useNew = !decoded.isCompact || compact.storedBytes <= curStored;
        updates.push({ id: row.id, payload: useNew ? compact.payload : (row.payload as string | Buffer), slidingTtl, rawBytes: compact.rawBytes, storedBytes: useNew ? compact.storedBytes : curStored });
      }
    } catch { /* leave unreadable row untouched */ }
  }
  if (updates.length > 0) {
    await db.transaction(async (tx) => {
      for (const u of updates) await tx.execute('UPDATE pastes SET payload = ?, sliding_ttl = ?, raw_bytes = ?, stored_bytes = ? WHERE id = ?', [u.payload, u.slidingTtl, u.rawBytes, u.storedBytes, u.id]);
    });
  }
  await db.vacuum?.();
  return getStorageStats(db);
}

export async function updatePasteState(id: string, patch: PasteStatePatch): Promise<PasteStateResult> {
  return (await getDb()).transaction(async (tx): Promise<PasteStateResult> => {
    const row = await tx.queryOne<PasteRow>('SELECT * FROM pastes WHERE id = ?', [id]);
    if (!row) return { status: 'not_found' };
    if (isRowExpired(row)) { await tx.execute('DELETE FROM pastes WHERE id = ?', [id]); return { status: 'not_found' }; }
    const current = await decodeRow(row);
    const nowMs = Date.now();
    const owner = patch.owner !== undefined ? (patch.owner ? normalizeEmail(patch.owner) : null) : current.owner;
    const isPrivate = patch.visibility ? patch.visibility === 'private' : current.visibility === 'private';
    if (isPrivate && !owner) return { status: 'invalid', message: 'Private pastes must belong to an account.' };
    let permanent = current.permanent;
    let burn = Boolean(current.burnAfterRead);
    let sliding = current.slidingTtl !== false;
    let expiresAtMs: number | null = current.expiresAt ? Date.parse(current.expiresAt) : null;
    if (patch.ttl) {
      if (patch.ttl === 'permanent') {
        if (!owner) return { status: 'invalid', message: 'Only pastes owned by an account can be permanent.' };
        if (!current.name.trim()) return { status: 'invalid', message: 'Name is required for permanent pastes.' };
        permanent = true; burn = false; sliding = false; expiresAtMs = null;
      } else {
        permanent = false; burn = patch.ttl === 'burn';
        if (patch.ttl === '1h' || patch.ttl === '24h' || patch.ttl === '7d') { expiresAtMs = nowMs + TTL_MS_BY_OPTION[patch.ttl]; sliding = false; }
        else if (burn) { expiresAtMs = nowMs + TTL_MS_BY_OPTION['7d']; sliding = false; }
        else { expiresAtMs = computeDefaultExpiryMs(nowMs); sliding = true; }
      }
    }
    if (permanent && !owner) return { status: 'invalid', message: 'Permanent pastes must belong to an account.' };
    await tx.execute('UPDATE pastes SET permanent = ?, burn_after_read = ?, sliding_ttl = ?, expires_at = ?, owner = ?, is_private = ?, updated_at = ? WHERE id = ?', [permanent ? 1 : 0, burn ? 1 : 0, sliding ? 1 : 0, expiresAtMs, owner, isPrivate ? 1 : 0, nowMs, id]);
    return { status: 'ok', paste: { ...current, permanent, burnAfterRead: burn, slidingTtl: sliding, visibility: isPrivate ? 'private' : 'public', owner, expiresAt: expiresAtMs ? new Date(expiresAtMs).toISOString() : null, updatedAt: new Date(nowMs).toISOString() } };
  });
}
