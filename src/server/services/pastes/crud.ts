import type { PasteRecord } from '../../../shared/types.js';
import { normalizeEmail } from '../../../shared/validation.js';
import { compressContentCompact } from '../../db/compression.js';
import { getDb } from '../../db/index.js';
import { computeDefaultExpiryMs, type CreatePasteOptions, decodeRow, isRowExpired, type PasteMetadata, type PasteRow, parseSharedWith, parseTags, TTL_MS_BY_OPTION, type UpdatePastePatch, type UpdatePasteResult } from './model.js';
import { deletePasteRevisions, deletePasteRevisionsForIds, savePasteRevision } from './revisions.js';

export async function createPaste(id: string, content: string, name: string, permanent: boolean, owner: string | null = null, sharedWithOrOptions?: string[] | CreatePasteOptions): Promise<PasteRecord> {
  const opts: CreatePasteOptions = Array.isArray(sharedWithOrOptions) ? { sharedWith: sharedWithOrOptions } : sharedWithOrOptions ?? {};
  const burnAfterRead = !permanent && (opts.burnAfterRead === true || opts.ttl === 'burn');
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let expiresAtMs: number | null = null;
  let slidingTtl = false;
  if (!permanent) {
    if (opts.ttl === '1h' || opts.ttl === '24h' || opts.ttl === '7d') expiresAtMs = nowMs + TTL_MS_BY_OPTION[opts.ttl];
    else if (burnAfterRead) expiresAtMs = nowMs + TTL_MS_BY_OPTION['7d'];
    else { expiresAtMs = computeDefaultExpiryMs(nowMs); slidingTtl = true; }
  }
  const normalizedOwner = owner ? normalizeEmail(owner) : null;
  const shared = (opts.sharedWith ?? []).map((e) => normalizeEmail(e)).filter(Boolean);
  const isPrivate = Boolean(normalizedOwner) && opts.visibility === 'private';
  const tags = opts.tags ?? [];
  const db = await getDb();
  const compact = await compressContentCompact(content, db.dialect);
  await db.execute(
    'INSERT INTO pastes (id, name, payload, permanent, burn_after_read, sliding_ttl, raw_bytes, stored_bytes, created_at, updated_at, expires_at, owner, shared_with, is_private, tags, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
    [id, name, compact.payload, permanent ? 1 : 0, burnAfterRead ? 1 : 0, slidingTtl ? 1 : 0, compact.rawBytes, compact.storedBytes, nowMs, nowMs, expiresAtMs, normalizedOwner, JSON.stringify(shared), isPrivate ? 1 : 0, JSON.stringify(tags)]
  );
  return { id, content, name, permanent, visibility: isPrivate ? 'private' : 'public', tags, burnAfterRead, slidingTtl, createdAt: nowIso, updatedAt: nowIso, expiresAt: expiresAtMs ? new Date(expiresAtMs).toISOString() : null, owner: normalizedOwner, sharedWith: shared, version: 1 };
}

export async function getPaste(id: string, options: { touch?: boolean } = {}): Promise<PasteRecord | null> {
  const db = await getDb();
  const nowMs = Date.now();
  if (!options.touch) {
    const row = await db.queryOne<PasteRow>('SELECT * FROM pastes WHERE id = ?', [id]);
    if (!row) return null;
    if (isRowExpired(row, nowMs)) { await db.execute('DELETE FROM pastes WHERE id = ?', [id]); await db.reclaimPages?.(); return null; }
    return decodeRow(row);
  }
  const outcome = await db.transaction(async (tx) => {
    const row = await tx.queryOne<PasteRow>('SELECT * FROM pastes WHERE id = ?', [id]);
    if (!row) return { record: null as PasteRecord | null, deleted: false };
    if (isRowExpired(row, nowMs)) { await deletePasteRevisions(tx, id); await tx.execute('DELETE FROM pastes WHERE id = ?', [id]); return { record: null as PasteRecord | null, deleted: true }; }
    const decoded = await decodeRow(row);
    if (decoded.burnAfterRead) { await deletePasteRevisions(tx, id); await tx.execute('DELETE FROM pastes WHERE id = ?', [id]); return { record: { ...decoded, burned: true, expiresAt: null }, deleted: true }; }
    if (decoded.permanent || decoded.slidingTtl === false) return { record: decoded, deleted: false };
    const newExpiresMs = computeDefaultExpiryMs(nowMs);
    await tx.execute('UPDATE pastes SET expires_at = ? WHERE id = ?', [newExpiresMs, id]);
    return { record: { ...decoded, expiresAt: new Date(newExpiresMs).toISOString() }, deleted: false };
  });
  if (outcome.deleted) await db.reclaimPages?.();
  return outcome.record;
}

export async function getPasteMetadata(id: string): Promise<PasteMetadata | null> {
  const db = await getDb();
  const row = await db.queryOne<Omit<PasteRow, 'payload'>>('SELECT id, name, permanent, burn_after_read, raw_bytes, stored_bytes, is_private, tags, created_at, updated_at, expires_at, owner, shared_with, version FROM pastes WHERE id = ?', [id]);
  if (!row) return null;
  if (isRowExpired(row)) { await deletePasteRevisions(db, id); await db.execute('DELETE FROM pastes WHERE id = ?', [id]); await db.reclaimPages?.(); return null; }
  const permanent = Number(row.permanent) === 1;
  const createdMs = Number(row.created_at) || Date.now();
  return { id: row.id, name: row.name, permanent, burnAfterRead: Number(row.burn_after_read ?? 0) === 1, visibility: Number(row.is_private ?? 0) === 1 ? 'private' : 'public', tags: parseTags(row.tags), rawBytes: Number(row.raw_bytes ?? 0), storedBytes: Number(row.stored_bytes ?? 0), createdAt: new Date(createdMs).toISOString(), updatedAt: new Date(Number(row.updated_at) || createdMs).toISOString(), expiresAt: !permanent && row.expires_at !== null ? new Date(Number(row.expires_at)).toISOString() : null, owner: row.owner ? normalizeEmail(row.owner) : null, sharedWith: parseSharedWith(row.shared_with), version: Number(row.version) || 1 };
}

export async function updatePaste(id: string, patch: UpdatePastePatch): Promise<UpdatePasteResult> {
  return (await getDb()).transaction(async (tx) => {
    const row = await tx.queryOne<PasteRow>('SELECT * FROM pastes WHERE id = ?', [id]);
    if (!row) return { status: 'not_found' };
    if (isRowExpired(row)) { await tx.execute('DELETE FROM pastes WHERE id = ?', [id]); return { status: 'not_found' }; }
    const current = await decodeRow(row);
    if (patch.expectedVersion !== undefined && patch.expectedVersion !== current.version) return { status: 'conflict', paste: current };
    const nowMs = Date.now();
    const next: PasteRecord = { ...current, name: patch.name ?? current.name, content: patch.content ?? current.content, tags: patch.tags !== undefined ? patch.tags : (current.tags ?? []), owner: patch.owner !== undefined ? (patch.owner ? normalizeEmail(patch.owner) : null) : current.owner, sharedWith: patch.sharedWith !== undefined ? patch.sharedWith.map((e) => normalizeEmail(e)).filter(Boolean) : current.sharedWith, version: current.version + 1, updatedAt: new Date(nowMs).toISOString() };
    if (patch.content !== undefined && patch.content !== current.content) {
      await savePasteRevision(tx, id, current.version, current.name, row.payload, Number(row.updated_at) || Number(row.created_at) || nowMs);
      const compact = await compressContentCompact(next.content, tx.dialect);
      await tx.execute('UPDATE pastes SET name = ?, payload = ?, raw_bytes = ?, stored_bytes = ?, tags = ?, updated_at = ?, owner = ?, shared_with = ?, version = ? WHERE id = ?', [next.name, compact.payload, compact.rawBytes, compact.storedBytes, JSON.stringify(next.tags ?? []), nowMs, next.owner, JSON.stringify(next.sharedWith), next.version, id]);
    } else {
      await tx.execute('UPDATE pastes SET name = ?, tags = ?, updated_at = ?, owner = ?, shared_with = ?, version = ? WHERE id = ?', [next.name, JSON.stringify(next.tags ?? []), nowMs, next.owner, JSON.stringify(next.sharedWith), next.version, id]);
    }
    return { status: 'ok', paste: next };
  });
}

export async function deletePaste(id: string): Promise<void> {
  const db = await getDb();
  await deletePasteRevisions(db, id);
  await db.execute('DELETE FROM pastes WHERE id = ?', [id]);
  await db.reclaimPages?.();
}

export async function deleteExpiredPastes(): Promise<string[]> {
  const db = await getDb();
  const nowMs = Date.now();
  const rows = await db.query<{ id: string }>('SELECT id FROM pastes WHERE expires_at IS NOT NULL AND expires_at <= ?', [nowMs]);
  if (rows.length > 0) { const ids = rows.map((r) => r.id); await deletePasteRevisionsForIds(db, ids); await db.execute('DELETE FROM pastes WHERE expires_at IS NOT NULL AND expires_at <= ?', [nowMs]); await db.reclaimPages?.(); }
  return rows.map((r) => r.id);
}
