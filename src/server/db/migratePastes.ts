import fs from 'node:fs/promises';
import path from 'node:path';
import { isValidPasteId, normalizeEmail } from '../../shared/validation.js';
import type { SqlAdapter } from './adapter.js';
import { compressContentCompact, decompressBufferAuto, decompressPayload } from './compression.js';
import { getMeta, setMeta, toTimestampMs } from './migrateMeta.js';

export async function backfillLegacyPastesRows(adapter: SqlAdapter): Promise<void> {
  if (await getMeta(adapter, 'pastes_v2_backfill')) return;
  const legacyRows = await adapter.query<{ id: string; payload: string }>(
    'SELECT id, payload FROM pastes WHERE created_at = 0'
  );
  if (legacyRows.length > 0) {
    await adapter.transaction(async (tx) => {
      for (const row of legacyRows) {
        try {
          const d = JSON.parse(await decompressPayload(row.payload)) as Record<string, unknown>;
          const now = Date.now();
          const createdAt = toTimestampMs(d.createdAt, now);
          const updatedAt = toTimestampMs(d.updatedAt, createdAt);
          const permanent = d.permanent === true || d.permanent === 'true' ? 1 : 0;
          const expiresAt = !permanent && d.expiresAt ? toTimestampMs(d.expiresAt, now + 30 * 86400_000) : null;
          const owner = typeof d.owner === 'string' && d.owner.trim() ? normalizeEmail(d.owner) : null;
          const shared = Array.isArray(d.sharedWith) ? JSON.stringify(d.sharedWith.map((e) => normalizeEmail(String(e))).filter(Boolean)) : '[]';
          await tx.execute(
            'UPDATE pastes SET name = ?, permanent = ?, created_at = ?, updated_at = ?, expires_at = ?, owner = ?, shared_with = ?, version = ? WHERE id = ?',
            [typeof d.name === 'string' ? d.name : '', permanent, createdAt, updatedAt, expiresAt, owner, shared, typeof d.version === 'number' && d.version > 0 ? d.version : 1, row.id]
          );
        } catch {
          // Leave unreadable rows untouched
        }
      }
    });
  }
  await setMeta(adapter, 'pastes_v2_backfill', '1');
}

export async function migrateJsonPasteFiles(adapter: SqlAdapter, dataDir: string): Promise<void> {
  const pastesDir = path.join(dataDir, 'pastes');
  let files: string[];
  try {
    files = (await fs.readdir(pastesDir)).filter((f) => f.endsWith('.json') && !f.startsWith('.'));
  } catch {
    return;
  }
  for (const file of files) {
    try {
      const p = JSON.parse(await decompressBufferAuto(await fs.readFile(path.join(pastesDir, file)))) as Record<string, unknown>;
      const id = typeof p.id === 'string' ? p.id : file.slice(0, -5);
      if (!isValidPasteId(id) || (await adapter.queryOne('SELECT id FROM pastes WHERE id = ?', [id]))) continue;
      const now = Date.now();
      const createdAt = toTimestampMs(p.createdAt, now);
      const permanent = p.permanent === true || p.permanent === 'true' ? 1 : 0;
      const expiresAt = !permanent && p.expiresAt ? toTimestampMs(p.expiresAt, now + 30 * 86400_000) : null;
      const compact = await compressContentCompact(typeof p.content === 'string' ? p.content : '', adapter.dialect);
      const shared = Array.isArray(p.sharedWith) ? p.sharedWith.map((e) => normalizeEmail(String(e))).filter(Boolean) : [];
      await adapter.execute(
        'INSERT INTO pastes (id, name, payload, permanent, sliding_ttl, raw_bytes, stored_bytes, created_at, updated_at, expires_at, owner, shared_with, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [id, typeof p.name === 'string' ? p.name : '', compact.payload, permanent, permanent === 1 ? 0 : 1, compact.rawBytes, compact.storedBytes, createdAt, toTimestampMs(p.updatedAt, createdAt), expiresAt, typeof p.owner === 'string' && p.owner.trim() ? normalizeEmail(p.owner) : null, JSON.stringify(shared), typeof p.version === 'number' && p.version > 0 ? p.version : 1]
      );
    } catch {
      // Skip unreadable file
    }
  }
}
