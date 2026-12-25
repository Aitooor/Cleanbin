import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import type { AppConfig, CompressionType, SqlEngineType } from './configTypes.js';

export type { AppConfig, CompressionType, SqlEngineType };

function toInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getDataDir(): string {
  const dir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(process.cwd(), 'data');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolveDataPath(
  value: string | undefined,
  fallback: string,
  dataDir = getDataDir()
): string {
  const raw = value?.trim() ? value.trim() : fallback;
  if (path.isAbsolute(raw)) return raw;
  return path.join(dataDir, raw.replace(/^\.\//, '').replace(/^data[\\/]/, ''));
}

function resolveSqlEngine(raw: string | undefined): SqlEngineType {
  const n = (raw || 'SQLite').trim().toLowerCase();
  if (n === 'postgres' || n === 'postgresql' || n === 'pg') return 'postgres';
  if (n === 'mysql' || n === 'mariadb') return 'mysql';
  return 'sqlite';
}

function resolveCompressionType(raw: string | undefined): CompressionType {
  const n = (raw || 'brotli').trim().toLowerCase();
  if (n === 'gzip' || n === 'none') return n;
  return 'brotli';
}

function toBrotliQuality(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.min(11, Math.max(0, parsed)) : fallback;
}

export function getConfig(): AppConfig {
  const dataDir = getDataDir();
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: toInt(process.env.PORT, 3000),
    dataDir,
    trustProxy: process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true',
    pasteExpirationDays: toInt(process.env.PASTE_EXPIRATION_DAYS, 30),
    database: {
      engine: resolveSqlEngine(process.env.DATABASE__SAVE_TYPE),
      sqlitePath: resolveDataPath(process.env.DATABASE__SQLITE_DB_PATH, 'pastes.db', dataDir),
      postgresUri: process.env.DATABASE__POSTGRES_URI?.trim() || undefined,
      mysqlUri: (process.env.DATABASE__MARIADB_URI || process.env.DATABASE__MYSQL_URI)?.trim() || undefined,
    },
    compression: {
      type: resolveCompressionType(process.env.COMPRESSION_TYPE || process.env.COMPRESSION__TYPE),
      quality: toBrotliQuality(process.env.COMPRESSION_QUALITY || process.env.COMPRESSION__QUALITY, 11),
    },
    rateLimit: {
      pastePerMin: toInt(process.env.RATE_LIMIT_PASTE_PER_MIN, 30),
      authPer5Min: toInt(process.env.RATE_LIMIT_AUTH_PER_5MIN, 10),
      totpPer5Min: toInt(process.env.RATE_LIMIT_2FA_PER_5MIN, 6),
    },
  };
}
