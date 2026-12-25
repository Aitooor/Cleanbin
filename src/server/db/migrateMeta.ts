import fs from 'node:fs/promises';
import type { SqlAdapter } from './adapter.js';

export async function getMeta(adapter: SqlAdapter, key: string): Promise<string | null> {
  const row = await adapter.queryOne<{ meta_value: string }>(
    'SELECT meta_value FROM cleanbin_meta WHERE meta_key = ?',
    [key]
  );
  return row?.meta_value ?? null;
}

export async function setMeta(adapter: SqlAdapter, key: string, value: string): Promise<void> {
  const existing = await getMeta(adapter, key);
  if (existing !== null) {
    await adapter.execute('UPDATE cleanbin_meta SET meta_value = ? WHERE meta_key = ?', [value, key]);
  } else {
    await adapter.execute('INSERT INTO cleanbin_meta (meta_key, meta_value) VALUES (?, ?)', [key, value]);
  }
}

export function toTimestampMs(iso: unknown, fallback: number): number {
  if (typeof iso === 'number' && Number.isFinite(iso)) return iso;
  if (typeof iso === 'string' && iso) {
    const parsed = Date.parse(iso);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

export async function readJsonFileOrNull(filePath: string): Promise<unknown | null> {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf-8'));
  } catch {
    return null;
  }
}
