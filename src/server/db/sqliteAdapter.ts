import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { SqlAdapter, SqlRunResult } from './adapterTypes.js';

const require = createRequire(import.meta.url);

interface SyncSqliteDriver {
  exec(sql: string): void;
  queryAll(sql: string, params: unknown[]): Record<string, unknown>[];
  queryGet(sql: string, params: unknown[]): Record<string, unknown> | undefined;
  run(sql: string, params: unknown[]): { changes: number };
  close(): void;
}

function openSqliteDriver(sqlitePath: string): SyncSqliteDriver {
  fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
  let db: { exec(s: string): void; prepare(s: string): { all(...p: unknown[]): unknown[]; get(...p: unknown[]): unknown; run(...p: unknown[]): { changes?: unknown } }; close(): void };
  try {
    const BetterSqlite3 = require('better-sqlite3');
    db = new BetterSqlite3(sqlitePath);
  } catch {
    const { DatabaseSync } = require('node:sqlite');
    db = new DatabaseSync(sqlitePath);
  }
  return {
    exec: (sql) => db.exec(sql),
    queryAll: (sql, params) => db.prepare(sql).all(...params) as Record<string, unknown>[],
    queryGet: (sql, params) => db.prepare(sql).get(...params) as Record<string, unknown> | undefined,
    run: (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes ?? 0) }),
    close: () => db.close(),
  };
}

export function createSqliteAdapter(sqlitePath: string): SqlAdapter {
  const driver = openSqliteDriver(sqlitePath);
  for (const pragma of ['auto_vacuum = INCREMENTAL', 'journal_mode = WAL', 'synchronous = NORMAL', 'foreign_keys = ON', 'busy_timeout = 5000']) {
    driver.exec(`PRAGMA ${pragma};`);
  }
  let txLock: Promise<void> = Promise.resolve();
  const withLock = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    let release!: () => void;
    const prev = txLock;
    txLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const baseAdapter: SqlAdapter = {
    dialect: 'sqlite',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      return driver.queryAll(sql, params) as T[];
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      return (driver.queryGet(sql, params) as T | undefined) ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<SqlRunResult> {
      if (params.length === 0 && !/^(INSERT|UPDATE|DELETE)/i.test(sql.trim())) {
        driver.exec(sql);
        return { changes: 0 };
      }
      return driver.run(sql, params);
    },
    transaction: (fn) =>
      withLock(async () => {
        driver.exec('BEGIN IMMEDIATE');
        try {
          const txAdapter: SqlAdapter = { ...baseAdapter, transaction: (nested) => nested(txAdapter) };
          const out = await fn(txAdapter);
          driver.exec('COMMIT');
          return out;
        } catch (error) {
          try { driver.exec('ROLLBACK'); } catch { /* already rolled back */ }
          throw error;
        }
      }),
    async backup(destinationPath: string): Promise<void> {
      fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
      if (fs.existsSync(destinationPath)) fs.unlinkSync(destinationPath);
      driver.exec(`VACUUM INTO '${destinationPath.replace(/'/g, "''")}'`);
    },
    vacuum: () => withLock(() => { driver.exec('PRAGMA wal_checkpoint(TRUNCATE); PRAGMA auto_vacuum = INCREMENTAL; VACUUM; PRAGMA wal_checkpoint(TRUNCATE);'); }),
    reclaimPages: () => withLock(() => { try { driver.exec('PRAGMA incremental_vacuum; PRAGMA wal_checkpoint(TRUNCATE);'); } catch { /* best-effort */ } }),
    async fileSizeBytes(): Promise<number> {
      return [sqlitePath, `${sqlitePath}-wal`].reduce((sum, f) => {
        try { const st = fs.statSync(f); return st.isFile() ? sum + st.size : sum; } catch { return sum; }
      }, 0);
    },
    close: () => withLock(() => driver.close()),
  };
  return baseAdapter;
}
