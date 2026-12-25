import type { SqlAdapter } from './adapter.js';
import {
  createIndexSafe,
  upgradeExistingSqliteSchema,
  upgradeNonSqlitePastesColumns,
} from './schemaMigrations.js';

export async function ensureSchema(adapter: SqlAdapter): Promise<void> {
  const payloadType = adapter.dialect === 'mysql' ? 'LONGTEXT' : 'TEXT';

  await adapter.execute(`
    CREATE TABLE IF NOT EXISTS cleanbin_meta (
      meta_key VARCHAR(128) PRIMARY KEY,
      meta_value TEXT NOT NULL
    )
  `);

  await adapter.execute(`
    CREATE TABLE IF NOT EXISTS pastes (
      id VARCHAR(64) PRIMARY KEY,
      name TEXT NOT NULL,
      payload ${payloadType} NOT NULL,
      permanent INTEGER NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL DEFAULT 0,
      expires_at BIGINT NULL,
      owner VARCHAR(255) NULL,
      shared_with TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      burn_after_read INTEGER NOT NULL DEFAULT 0,
      sliding_ttl INTEGER NOT NULL DEFAULT 1,
      raw_bytes INTEGER NOT NULL DEFAULT 0,
      stored_bytes INTEGER NOT NULL DEFAULT 0,
      is_private INTEGER NOT NULL DEFAULT 0,
      tags TEXT NOT NULL DEFAULT '[]'
    )
  `);

  await upgradeExistingSqliteSchema(adapter);
  await upgradeNonSqlitePastesColumns(adapter);

  await createIndexSafe(adapter, 'idx_pastes_expires_at', 'pastes', 'expires_at');
  await createIndexSafe(adapter, 'idx_pastes_created_at', 'pastes', 'created_at');
  await createIndexSafe(adapter, 'idx_pastes_owner', 'pastes', 'owner');

  await adapter.execute(`CREATE TABLE IF NOT EXISTS paste_revisions (id VARCHAR(64) PRIMARY KEY, paste_id VARCHAR(64) NOT NULL, version INTEGER NOT NULL, name TEXT NOT NULL, payload ${payloadType} NOT NULL, created_at BIGINT NOT NULL DEFAULT 0)`);
  await createIndexSafe(adapter, 'idx_paste_revisions_paste_id', 'paste_revisions', 'paste_id, version');

  await adapter.execute(`CREATE TABLE IF NOT EXISTS users (email VARCHAR(255) PRIMARY KEY, password_hash TEXT NOT NULL, role VARCHAR(16) NOT NULL, permanent_delete_limit INTEGER NOT NULL DEFAULT 0, created_at VARCHAR(64) NOT NULL, status VARCHAR(16) NOT NULL, totp_secret TEXT NULL, totp_enabled_at VARCHAR(64) NULL, last_totp_step BIGINT NULL, invite_token_hash VARCHAR(128) NULL, invite_expires_at VARCHAR(64) NULL)`);

  await adapter.execute(`
    CREATE TABLE IF NOT EXISTS sessions (
      id VARCHAR(64) PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      role VARCHAR(16) NOT NULL,
      user_agent VARCHAR(512) NOT NULL,
      created_at VARCHAR(64) NOT NULL,
      last_seen_at VARCHAR(64) NOT NULL,
      revoked_at VARCHAR(64) NULL
    )
  `);
  await createIndexSafe(adapter, 'idx_sessions_email', 'sessions', 'email');

  await adapter.execute(`
    CREATE TABLE IF NOT EXISTS passkeys (
      email VARCHAR(255) NOT NULL,
      rp_id VARCHAR(255) NOT NULL DEFAULT '',
      credential_id VARCHAR(512) NOT NULL UNIQUE,
      credential_public_key TEXT NOT NULL,
      counter BIGINT NOT NULL,
      transports TEXT NOT NULL,
      user_id VARCHAR(128) NOT NULL,
      created_at VARCHAR(64) NOT NULL,
      PRIMARY KEY (email, rp_id)
    )
  `);

  await adapter.execute(`
    CREATE TABLE IF NOT EXISTS api_tokens (
      id VARCHAR(64) PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      name VARCHAR(120) NOT NULL,
      token_prefix VARCHAR(20) NOT NULL,
      token_hash VARCHAR(128) NOT NULL UNIQUE,
      created_at VARCHAR(64) NOT NULL,
      last_used_at VARCHAR(64) NULL
    )
  `);
  await createIndexSafe(adapter, 'idx_api_tokens_email', 'api_tokens', 'email');
}
