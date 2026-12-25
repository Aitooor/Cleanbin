import type { PasteRecord, StorageStats } from '../../../shared/types.js';
import { normalizeEmail } from '../../../shared/validation.js';
import type { SqlAdapter } from '../../db/adapter.js';
import { getDb } from '../../db/index.js';
import { deleteExpiredPastes } from './crud.js';
import { decodeRow, type PasteRow } from './model.js';

export async function getAllPastes(): Promise<PasteRecord[]> {
  const db = await getDb();
  await deleteExpiredPastes();
  return Promise.all((await db.query<PasteRow>('SELECT * FROM pastes ORDER BY created_at DESC')).map(decodeRow));
}

export async function getPastesPage(page: number, limit: number): Promise<{ total: number; items: PasteRecord[] }> {
  const db = await getDb();
  await deleteExpiredPastes();
  const countRow = await db.queryOne<{ total: number | string }>('SELECT COUNT(*) AS total FROM pastes');
  const rows = await db.query<PasteRow>('SELECT * FROM pastes ORDER BY created_at DESC LIMIT ? OFFSET ?', [limit, Math.max(0, (page - 1) * limit)]);
  return { total: Number(countRow?.total ?? 0), items: await Promise.all(rows.map(decodeRow)) };
}

export async function getUserPasteUsage(email: string): Promise<{ pasteCount: number; rawBytes: number; storedBytes: number }> {
  const normalized = normalizeEmail(email);
  if (!normalized) return { pasteCount: 0, rawBytes: 0, storedBytes: 0 };
  const row = await (await getDb()).queryOne<{ paste_count: number | string; raw_bytes: number | string; stored_bytes: number | string }>(
    'SELECT COUNT(*) AS paste_count, COALESCE(SUM(raw_bytes), 0) AS raw_bytes, COALESCE(SUM(stored_bytes), 0) AS stored_bytes FROM pastes WHERE owner = ? AND (permanent = 1 OR expires_at IS NULL OR expires_at > ?)',
    [normalized, Date.now()]
  );
  return { pasteCount: Number(row?.paste_count ?? 0), rawBytes: Number(row?.raw_bytes ?? 0), storedBytes: Number(row?.stored_bytes ?? 0) };
}

export async function getAllUsersPasteUsage(): Promise<Map<string, { pasteCount: number; storedBytes: number }>> {
  const rows = await (await getDb()).query<{ owner: string; paste_count: number | string; stored_bytes: number | string }>(
    'SELECT owner, COUNT(*) AS paste_count, COALESCE(SUM(stored_bytes), 0) AS stored_bytes FROM pastes WHERE owner IS NOT NULL AND (permanent = 1 OR expires_at IS NULL OR expires_at > ?) GROUP BY owner',
    [Date.now()]
  );
  const out = new Map<string, { pasteCount: number; storedBytes: number }>();
  for (const r of rows) {
    if (r.owner) out.set(normalizeEmail(r.owner), { pasteCount: Number(r.paste_count ?? 0), storedBytes: Number(r.stored_bytes ?? 0) });
  }
  return out;
}

export async function getUserVisibilityCounts(email: string): Promise<{ publicCount: number; privateCount: number }> {
  const normalized = normalizeEmail(email);
  if (!normalized) return { publicCount: 0, privateCount: 0 };
  const row = await (await getDb()).queryOne<{ private_count: number | string; total: number | string }>(
    'SELECT COALESCE(SUM(CASE WHEN is_private = 1 THEN 1 ELSE 0 END), 0) AS private_count, COUNT(*) AS total FROM pastes WHERE owner = ? AND (permanent = 1 OR expires_at IS NULL OR expires_at > ?)',
    [normalized, Date.now()]
  );
  const total = Number(row?.total ?? 0);
  const privateCount = Number(row?.private_count ?? 0);
  return { publicCount: Math.max(0, total - privateCount), privateCount };
}

export async function getStorageStats(adapter?: SqlAdapter): Promise<StorageStats> {
  const db = adapter ?? (await getDb());
  const row = await db.queryOne<{ paste_count: number | string; raw_bytes: number | string; stored_bytes: number | string }>(
    'SELECT COUNT(*) AS paste_count, COALESCE(SUM(raw_bytes), 0) AS raw_bytes, COALESCE(SUM(stored_bytes), 0) AS stored_bytes FROM pastes'
  );
  const rawBytes = Number(row?.raw_bytes ?? 0);
  const storedBytes = Number(row?.stored_bytes ?? 0);
  return {
    pasteCount: Number(row?.paste_count ?? 0),
    rawBytes,
    storedBytes,
    dbFileBytes: db.fileSizeBytes ? await db.fileSizeBytes() : null,
    savingsPercent: rawBytes > 0 ? Math.max(0, Math.round((1 - storedBytes / rawBytes) * 1000) / 10) : 0,
  };
}
