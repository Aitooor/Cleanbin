import crypto from 'node:crypto';
import type { PasteRevisionDetail, PasteRevisionSummary } from '../../../shared/types.js';
import type { SqlAdapter } from '../../db/adapterTypes.js';
import { decompressRowContent } from '../../db/compression.js';
import { getDb } from '../../db/index.js';

export const MAX_PASTE_REVISIONS = 5;

interface RevisionRow {
  id: string;
  paste_id: string;
  version: number | string;
  name: string;
  payload: string | Buffer | Uint8Array;
  created_at: number | string;
}

export async function savePasteRevision(
  tx: SqlAdapter,
  pasteId: string,
  version: number,
  name: string,
  payload: string | Buffer | Uint8Array,
  createdAtMs: number
): Promise<void> {
  const id = crypto.randomUUID();
  await tx.execute(
    'INSERT INTO paste_revisions (id, paste_id, version, name, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [id, pasteId, version, name, payload, createdAtMs]
  );
  const rows = await tx.query<{ id: string }>(
    'SELECT id FROM paste_revisions WHERE paste_id = ? ORDER BY version DESC, created_at DESC',
    [pasteId]
  );
  if (rows.length > MAX_PASTE_REVISIONS) {
    for (const stale of rows.slice(MAX_PASTE_REVISIONS)) {
      await tx.execute('DELETE FROM paste_revisions WHERE id = ?', [stale.id]);
    }
  }
}

export async function listPasteRevisions(pasteId: string): Promise<PasteRevisionSummary[]> {
  const db = await getDb();
  const rows = await db.query<Omit<RevisionRow, 'payload'>>(
    'SELECT id, paste_id, version, name, created_at FROM paste_revisions WHERE paste_id = ? ORDER BY version DESC, created_at DESC',
    [pasteId]
  );
  return rows.map((r) => ({
    version: Number(r.version) || 1,
    name: r.name || '',
    createdAt: new Date(Number(r.created_at) || Date.now()).toISOString(),
  }));
}

export async function getPasteRevision(
  pasteId: string,
  version: number
): Promise<PasteRevisionDetail | null> {
  const db = await getDb();
  const row = await db.queryOne<RevisionRow>(
    'SELECT id, paste_id, version, name, payload, created_at FROM paste_revisions WHERE paste_id = ? AND version = ?',
    [pasteId, version]
  );
  if (!row) return null;
  const decoded = await decompressRowContent(row.payload);
  return {
    version: Number(row.version) || version,
    name: row.name || '',
    content: decoded.content,
    createdAt: new Date(Number(row.created_at) || Date.now()).toISOString(),
  };
}

export async function deletePasteRevisions(db: SqlAdapter, pasteId: string): Promise<void> {
  await db.execute('DELETE FROM paste_revisions WHERE paste_id = ?', [pasteId]);
}

export async function deletePasteRevisionsForIds(db: SqlAdapter, ids: string[]): Promise<void> {
  for (const id of ids) {
    await db.execute('DELETE FROM paste_revisions WHERE paste_id = ?', [id]);
  }
}
