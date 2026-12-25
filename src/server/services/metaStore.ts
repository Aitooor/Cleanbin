import { getDb } from '../db/index.js';

export async function getMetaValue(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.queryOne<{ meta_value: string }>(
    'SELECT meta_value FROM cleanbin_meta WHERE meta_key = ?',
    [key]
  );
  return row ? row.meta_value : null;
}

export async function setMetaValue(key: string, value: string): Promise<void> {
  const db = await getDb();
  const existing = await db.queryOne<{ meta_key: string }>(
    'SELECT meta_key FROM cleanbin_meta WHERE meta_key = ?',
    [key]
  );
  if (existing) {
    await db.execute('UPDATE cleanbin_meta SET meta_value = ? WHERE meta_key = ?', [value, key]);
  } else {
    await db.execute('INSERT INTO cleanbin_meta (meta_key, meta_value) VALUES (?, ?)', [key, value]);
  }
}
