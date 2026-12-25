import type { SqlAdapter } from './adapter.js';

const SQLITE_PASTE_COLUMNS: Array<[string, string]> = [
  ['name', "TEXT NOT NULL DEFAULT ''"],
  ['permanent', 'INTEGER NOT NULL DEFAULT 0'],
  ['created_at', 'BIGINT NOT NULL DEFAULT 0'],
  ['updated_at', 'BIGINT NOT NULL DEFAULT 0'],
  ['expires_at', 'BIGINT NULL'],
  ['owner', 'TEXT NULL'],
  ['shared_with', "TEXT NOT NULL DEFAULT '[]'"],
  ['version', 'INTEGER NOT NULL DEFAULT 1'],
  ['burn_after_read', 'INTEGER NOT NULL DEFAULT 0'],
  ['sliding_ttl', 'INTEGER NOT NULL DEFAULT 1'],
  ['raw_bytes', 'INTEGER NOT NULL DEFAULT 0'],
  ['stored_bytes', 'INTEGER NOT NULL DEFAULT 0'],
  ['is_private', 'INTEGER NOT NULL DEFAULT 0'],
];

const EXTRA_PASTE_COLUMNS: Array<[string, string]> = [
  ['burn_after_read', 'INTEGER NOT NULL DEFAULT 0'],
  ['sliding_ttl', 'INTEGER NOT NULL DEFAULT 1'],
  ['raw_bytes', 'INTEGER NOT NULL DEFAULT 0'],
  ['stored_bytes', 'INTEGER NOT NULL DEFAULT 0'],
  ['is_private', 'INTEGER NOT NULL DEFAULT 0'],
];

export async function createIndexSafe(
  adapter: SqlAdapter,
  indexName: string,
  tableName: string,
  columnsSql: string
): Promise<void> {
  if (adapter.dialect === 'mysql') {
    try {
      await adapter.execute(`CREATE INDEX ${indexName} ON ${tableName} (${columnsSql})`);
    } catch (error) {
      const err = error as { code?: string; errno?: number } | undefined;
      if (err?.code === 'ER_DUP_KEYNAME' || err?.errno === 1061) return;
      throw error;
    }
    return;
  }
  await adapter.execute(`CREATE INDEX IF NOT EXISTS ${indexName} ON ${tableName} (${columnsSql})`);
}

export async function upgradeExistingSqliteSchema(adapter: SqlAdapter): Promise<void> {
  if (adapter.dialect !== 'sqlite') return;
  const pasteCols = await adapter.query<{ name: string }>('PRAGMA table_info(pastes)');
  if (pasteCols.length === 0) return;
  const existing = new Set(pasteCols.map((c) => c.name));
  for (const [col, def] of SQLITE_PASTE_COLUMNS) {
    if (!existing.has(col)) await adapter.execute(`ALTER TABLE pastes ADD COLUMN ${col} ${def}`);
  }
  if (existing.has('tags')) {
    await adapter.execute('ALTER TABLE pastes DROP COLUMN tags');
  }
}

export async function upgradeNonSqlitePastesColumns(adapter: SqlAdapter): Promise<void> {
  if (adapter.dialect === 'postgres') {
    for (const [col, def] of EXTRA_PASTE_COLUMNS) {
      await adapter.execute(`ALTER TABLE pastes ADD COLUMN IF NOT EXISTS ${col} ${def}`);
    }
  } else if (adapter.dialect === 'mysql') {
    for (const [col, def] of EXTRA_PASTE_COLUMNS) {
      const cols = await adapter.query('SHOW COLUMNS FROM pastes LIKE ?', [col]);
      if (cols.length === 0) await adapter.execute(`ALTER TABLE pastes ADD COLUMN ${col} ${def}`);
    }
  }
}
