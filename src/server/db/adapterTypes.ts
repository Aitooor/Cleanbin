import type { SqlEngineType } from '../config.js';

export interface SqlRunResult {
  changes: number;
}

export interface SqlAdapter {
  readonly dialect: SqlEngineType;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<SqlRunResult>;
  transaction<T>(fn: (tx: SqlAdapter) => Promise<T>): Promise<T>;
  backup?(destinationPath: string): Promise<void>;
  vacuum?(): Promise<void>;
  reclaimPages?(): Promise<void>;
  fileSizeBytes?(): Promise<number>;
  close(): Promise<void>;
}

export function toPostgresPlaceholders(sql: string): string {
  let index = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i += 1;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
      continue;
    }
    if (ch === '?' && !inSingleQuote) {
      index += 1;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }
  return out;
}
